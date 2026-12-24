import prisma from '../libs/prisma.js'
import ApiError from '../utils/ApiError.js'
import { fillFields } from '../utils/documentHtml.js'
import { logActivity } from './activity.service.js'
import { checklistOut, findUser, isoDate, loadSettings, orgToday, startChecklist, taskInclude, toDbDate } from './hr.service.js'
import { notify } from './notification.service.js'
import { getSettings as payrollSettings } from './payroll.service.js'
import { amountInWords, money, salarySlip } from './payrollCalc.js'

// People (HR): joining / leaving checklists, files kept on an employee's record, and HR letters made
// from document templates.

// ---------- Checklists ----------

const checklistInclude = {
  tasks: { include: taskInclude, orderBy: { position: 'asc' } },
  user: { select: { id: true, name: true, profile: { select: { designation: true } } } },
  createdBy: { select: { id: true, name: true } },
}

export const listChecklists = async (req, { kind, status }) => {
  const rows = await prisma.hrChecklist.findMany({
    where: {
      organizationId: req.orgId,
      ...(kind ? { kind } : {}),
      ...(status === 'done' ? { completedAt: { not: null } } : status === 'open' ? { completedAt: null } : {}),
    },
    include: checklistInclude,
    orderBy: [{ completedAt: { sort: 'desc', nulls: 'first' } }, { anchorDate: 'asc' }],
    take: 200,
  })
  return rows.map(checklistOut)
}

const findChecklist = async (organizationId, id) => {
  const c = await prisma.hrChecklist.findFirst({ where: { id, organizationId }, include: checklistInclude })
  if (!c) throw new ApiError(404, 'Checklist not found')
  return c
}

const reload = async (req, id) => checklistOut(await findChecklist(req.orgId, id))

export const createChecklist = async (req, { userId, kind }) => {
  const c = await startChecklist(req, userId, kind)
  return reload(req, c.id)
}

/** A checklist is complete when every task is done; undoing a task reopens it. */
const syncCompletion = async (checklistId) => {
  const tasks = await prisma.hrChecklistTask.findMany({ where: { checklistId }, select: { doneAt: true } })
  const allDone = tasks.length > 0 && tasks.every((t) => t.doneAt)
  const c = await prisma.hrChecklist.findUnique({ where: { id: checklistId }, select: { completedAt: true } })
  if (allDone && !c.completedAt) await prisma.hrChecklist.update({ where: { id: checklistId }, data: { completedAt: new Date() } })
  if (!allDone && c.completedAt) await prisma.hrChecklist.update({ where: { id: checklistId }, data: { completedAt: null } })
}

const findTask = async (organizationId, taskId) => {
  const task = await prisma.hrChecklistTask.findFirst({ where: { id: taskId, checklist: { organizationId } } })
  if (!task) throw new ApiError(404, 'Task not found')
  return task
}

const checkAssignee = async (organizationId, assigneeId) => {
  if (!assigneeId) return
  const u = await prisma.user.findFirst({ where: { id: assigneeId, organizationId, isActive: true } })
  if (!u) throw new ApiError(400, 'Choose an active member')
}

const notifyAssigned = (req, assigneeId, title) =>
  notify(req.orgId, [assigneeId], {
    kind: 'task',
    title: `Checklist item for you: ${title}`,
    body: `From ${req.user.name}`,
    href: '/dashboard',
    except: req.user.id,
  })

export const updateTask = async (req, taskId, data) => {
  const task = await findTask(req.orgId, taskId)
  await checkAssignee(req.orgId, data.assigneeId)
  await prisma.hrChecklistTask.update({
    where: { id: taskId },
    data: {
      ...(data.title !== undefined ? { title: data.title } : {}),
      ...(data.assigneeId !== undefined ? { assigneeId: data.assigneeId } : {}),
      ...(data.dueDate !== undefined ? { dueDate: toDbDate(data.dueDate) } : {}),
      ...(data.note !== undefined ? { note: data.note } : {}),
      ...(data.done !== undefined ? (data.done ? { doneAt: task.doneAt ?? new Date(), doneById: task.doneById ?? req.user.id } : { doneAt: null, doneById: null }) : {}),
    },
  })
  if (data.assigneeId && data.assigneeId !== task.assigneeId) notifyAssigned(req, data.assigneeId, data.title ?? task.title)
  if (data.done !== undefined) await syncCompletion(task.checklistId)
  return reload(req, task.checklistId)
}

export const addTask = async (req, checklistId, data) => {
  const c = await findChecklist(req.orgId, checklistId)
  await checkAssignee(req.orgId, data.assigneeId)
  await prisma.hrChecklistTask.create({
    data: {
      checklistId,
      title: data.title,
      owner: data.owner,
      assigneeId: data.assigneeId ?? null,
      dueDate: toDbDate(data.dueDate ?? null),
      position: c.tasks.length,
    },
  })
  if (data.assigneeId) notifyAssigned(req, data.assigneeId, data.title)
  await syncCompletion(checklistId)
  return reload(req, checklistId)
}

export const removeTask = async (req, taskId) => {
  const task = await findTask(req.orgId, taskId)
  await prisma.hrChecklistTask.delete({ where: { id: taskId } })
  await syncCompletion(task.checklistId)
  return reload(req, task.checklistId)
}

export const removeChecklist = async (req, id) => {
  const c = await findChecklist(req.orgId, id)
  await prisma.hrChecklist.delete({ where: { id: c.id } })
}

// ---------- Files ----------

export const FILE_TYPES = {
  'application/pdf': 'pdf',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/msword': 'doc',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
}
export const MAX_FILE_BYTES = 10 * 1024 * 1024
const MAX_FILES_PER_EMPLOYEE = 100

// First bytes of each allowed type, so a file can't claim to be a PDF while being something else.
const MAGIC = {
  pdf: [[0x25, 0x50, 0x44, 0x46]],
  jpg: [[0xff, 0xd8, 0xff]],
  png: [[0x89, 0x50, 0x4e, 0x47]],
  webp: [[0x52, 0x49, 0x46, 0x46]],
  doc: [[0xd0, 0xcf, 0x11, 0xe0]],
  docx: [[0x50, 0x4b, 0x03, 0x04]],
}
const looksLike = (buffer, ext) => MAGIC[ext].some((sig) => sig.every((b, i) => buffer[i] === b))

export const uploadFile = async (req, userId, { name, category, note, contentType }, buffer) => {
  await findUser(req.orgId, userId)
  const ext = FILE_TYPES[contentType]
  if (!ext) throw new ApiError(400, 'Upload a PDF, JPG, PNG, WEBP or Word file')
  if (!buffer?.length) throw new ApiError(400, 'The file is empty')
  if (buffer.length > MAX_FILE_BYTES) throw new ApiError(400, 'Files can be at most 10 MB')
  if (!looksLike(buffer, ext)) throw new ApiError(400, `This file doesn’t look like a ${ext.toUpperCase()} file`)
  if ((await prisma.employeeFile.count({ where: { userId } })) >= MAX_FILES_PER_EMPLOYEE) {
    throw new ApiError(400, `At most ${MAX_FILES_PER_EMPLOYEE} files per employee. Delete some old ones first.`)
  }
  const file = await prisma.employeeFile.create({
    data: { organizationId: req.orgId, userId, name, category, note: note ?? null, contentType, size: buffer.length, data: buffer, uploadedById: req.user.id },
    select: { id: true, name: true, category: true, contentType: true, size: true, note: true, createdAt: true },
  })
  return { ...file, uploadedBy: req.user.name }
}

const findFile = async (organizationId, id) => {
  const file = await prisma.employeeFile.findFirst({ where: { id, organizationId } })
  if (!file) throw new ApiError(404, 'File not found')
  return file
}

export const downloadFile = async (req, id) => {
  const file = await findFile(req.orgId, id)
  return { filename: file.name, contentType: file.contentType, content: Buffer.from(file.data) }
}

export const removeFile = async (req, id) => {
  await findFile(req.orgId, id)
  await prisma.employeeFile.delete({ where: { id } })
}

// ---------- Letters ----------

const longDate = (iso) =>
  iso ? new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }) : ''

const TYPE_LABEL = { full_time: 'Full-time', part_time: 'Part-time', intern: 'Intern', contract: 'Contract', consultant: 'Consultant' }

// Template fields an HR letter fills in. The starter offer letter's own keys (candidate_name…) are
// filled too, so it works for employees as well as candidates.
export const LETTER_FIELDS = [
  ['employee_name', 'Employee name'],
  ['employee_first_name', 'Employee first name'],
  ['employee_email', 'Employee email'],
  ['employee_id', 'Employee ID'],
  ['designation', 'Designation'],
  ['department', 'Department'],
  ['employment_type', 'Employment type'],
  ['date_of_joining', 'Date of joining'],
  ['reporting_manager', 'Reporting manager'],
  ['work_location', 'Work location'],
  ['probation_end_date', 'Probation end date'],
  ['probation_months', 'Probation (months)'],
  ['confirmation_date', 'Confirmation date'],
  ['notice_period_days', 'Notice period (days)'],
  ['resignation_date', 'Resignation date'],
  ['last_working_day', 'Last working day'],
  ['employee_address', 'Employee address'],
  ['annual_ctc', 'Annual CTC'],
  ['annual_ctc_words', 'Annual CTC in words'],
  ['monthly_gross', 'Monthly gross salary'],
]

const letterValues = async (req, user, settings) => {
  const p = user.profile
  const e = user.employment
  const org = await prisma.organization.findUnique({ where: { id: req.orgId } })
  const doj = isoDate(p?.dateOfJoining)
  const values = {
    'org.name': org.name,
    'org.address': org.address ?? '',
    'org.phone': org.phone ?? '',
    'org.website': org.website ?? '',
    'sender.name': req.user.name,
    'sender.email': req.user.email,
    today: longDate(await orgToday(req.orgId)),
    employee_name: user.name,
    employee_first_name: user.name.split(' ')[0],
    employee_email: user.email,
    employee_id: user.salary?.employeeCode ?? '',
    designation: p?.designation ?? '',
    department: p?.department ?? '',
    employment_type: e ? TYPE_LABEL[e.employmentType] : '',
    date_of_joining: longDate(doj),
    reporting_manager: p?.reportsTo?.name ?? '',
    work_location: p?.location ?? '',
    probation_end_date: longDate(isoDate(e?.probationEndDate)),
    probation_months: String(settings.probationMonths),
    confirmation_date: longDate(isoDate(e?.confirmationDate)),
    notice_period_days: String(e?.noticePeriodDays ?? settings.noticePeriodDays),
    resignation_date: longDate(isoDate(e?.resignationDate)),
    last_working_day: longDate(isoDate(e?.lastWorkingDay)),
  }
  // Address and pay only for those allowed to see them; otherwise they stay as fields to fill.
  if (req.permissions.has('hr.manage') && e?.currentAddress) values.employee_address = e.currentAddress
  if (req.permissions.has('payroll.view') && user.salary?.amounts) {
    const { components } = await payrollSettings(req)
    const gross = salarySlip({ components, amounts: user.salary.amounts, lop: { days: 0, workingDays: 0 } }).grossEarnings
    if (gross > 0) {
      values.monthly_gross = money(gross)
      values.annual_ctc = money(gross * 12)
      values.annual_ctc_words = amountInWords(gross * 12)
    }
  }
  // The starter offer letter's keys.
  values.candidate_name = values.employee_name
  values.joining_date = values.date_of_joining
  if (values.employee_address) values.candidate_address = values.employee_address
  return values
}

const KIND_TITLE = {
  offer: 'Offer letter',
  appointment: 'Appointment letter',
  confirmation: 'Confirmation letter',
  relieving: 'Relieving letter',
  experience: 'Experience certificate',
  other: 'Letter',
}

/** Makes a letter for an employee from a template; it opens in the Documents editor to check and send. */
export const generateLetter = async (req, userId, { kind, templateId }) => {
  const user = await findUser(req.orgId, userId)
  const settings = await loadSettings(req.orgId)
  const id = templateId ?? settings.letterTemplates?.[kind]
  if (!id) throw new ApiError(400, `Choose a template for the ${KIND_TITLE[kind].toLowerCase()} (People → Settings → Letters)`)
  const template = await prisma.documentTemplate.findFirst({ where: { id, organizationId: req.orgId } })
  if (!template) throw new ApiError(400, 'That template no longer exists. Choose another in People → Settings → Letters.')

  const values = await letterValues(req, user, settings)
  // Fields with no value yet (e.g. a relieving date not set) stay as fields to fill in the editor.
  const filled = Object.fromEntries(Object.entries(values).filter(([, v]) => v !== ''))
  // The document keeps only the fields still left to fill: the template's own, plus any employee field
  // inserted from the designer's chips that had no value (e.g. the CTC without payroll access).
  const remaining = (template.fields ?? []).filter((f) => !(f.key in filled))
  const AUTO = /^(org\.|sender\.|today$|page$|numpages$)/
  for (const html of [template.content, template.header, template.footer]) {
    for (const [, key, label] of (html ?? '').matchAll(/<span data-field="([^"]+)"(?:[^>]*?data-label="([^"]*)")?/g)) {
      if (key in filled || AUTO.test(key) || remaining.some((f) => f.key === key)) continue
      remaining.push({ key, label: label || key, type: 'text', defaultValue: '' })
    }
  }

  const letter = await prisma.$transaction(async (tx) => {
    const doc = await tx.document.create({
      data: {
        organizationId: req.orgId,
        templateId: template.id,
        title: `${KIND_TITLE[kind]} – ${user.name}`.slice(0, 150),
        category: template.category,
        content: fillFields(template.content, filled),
        header: fillFields(template.header, filled),
        footer: fillFields(template.footer, filled),
        page: template.page,
        fields: remaining,
        status: 'draft',
        createdById: req.user.id,
      },
    })
    return tx.employeeLetter.create({ data: { organizationId: req.orgId, userId, kind, documentId: doc.id, createdById: req.user.id } })
  })
  logActivity({ organizationId: req.orgId, actorId: req.user.id, action: `made the ${KIND_TITLE[kind].toLowerCase()} for`, target: user.name })
  return { id: letter.id, documentId: letter.documentId, unfilled: remaining.map((f) => f.label) }
}

export const removeLetter = async (req, id) => {
  const letter = await prisma.employeeLetter.findFirst({ where: { id, organizationId: req.orgId } })
  if (!letter) throw new ApiError(404, 'Letter not found')
  await prisma.document.delete({ where: { id: letter.documentId } }) // cascades to the letter
}
