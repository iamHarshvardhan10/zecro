import * as hr from '../services/hr.service.js'
import * as records from '../services/hrRecords.service.js'

const id = (req) => req.validated.params.id
const userId = (req) => req.validated.params.userId

export const dashboard = async (req, res) => res.json(await hr.dashboard(req))
export const getSettings = async (req, res) => res.json({ settings: await hr.getSettings(req) })
export const updateSettings = async (req, res) => res.json({ settings: await hr.updateSettings(req, req.body) })
export const letterFields = async (req, res) =>
  res.json({ fields: records.LETTER_FIELDS.map(([key, label]) => ({ key, label })) })

export const listEmployees = async (req, res) => res.json({ employees: await hr.listEmployees(req) })
export const getEmployee = async (req, res) => res.json({ employee: await hr.getEmployee(req, id(req)) })
export const updateEmployee = async (req, res) => res.json({ employee: await hr.updateEmployee(req, id(req), req.body) })
export const confirm = async (req, res) => res.json({ employee: await hr.confirm(req, id(req), req.body) })
export const startExit = async (req, res) => res.json({ employee: await hr.startExit(req, id(req), req.body) })
export const withdrawExit = async (req, res) => res.json({ employee: await hr.withdrawExit(req, id(req)) })
export const completeExit = async (req, res) => res.json({ employee: await hr.completeExit(req, id(req), req.body) })

export const listChecklists = async (req, res) => res.json({ checklists: await records.listChecklists(req, req.validated.query) })
export const createChecklist = async (req, res) => res.status(201).json({ checklist: await records.createChecklist(req, req.body) })
export const removeChecklist = async (req, res) => {
  await records.removeChecklist(req, id(req))
  res.status(204).end()
}
export const addTask = async (req, res) => res.json({ checklist: await records.addTask(req, id(req), req.body) })
export const updateTask = async (req, res) => res.json({ checklist: await records.updateTask(req, id(req), req.body) })
export const removeTask = async (req, res) => res.json({ checklist: await records.removeTask(req, id(req)) })

export const uploadFile = async (req, res) =>
  res.status(201).json({
    file: await records.uploadFile(req, userId(req), { ...req.validated.query, contentType: req.get('X-File-Type') }, req.body),
  })
export const downloadFile = async (req, res) => {
  const file = await records.downloadFile(req, id(req))
  res.setHeader('Content-Type', file.contentType)
  res.setHeader('Content-Disposition', `attachment; filename="${file.filename}"`)
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Cache-Control', 'no-store')
  res.send(file.content)
}
export const removeFile = async (req, res) => {
  await records.removeFile(req, id(req))
  res.status(204).end()
}

export const generateLetter = async (req, res) => res.status(201).json(await records.generateLetter(req, userId(req), req.body))
export const removeLetter = async (req, res) => {
  await records.removeLetter(req, id(req))
  res.status(204).end()
}
