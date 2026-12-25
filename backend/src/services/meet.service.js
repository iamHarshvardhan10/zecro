import { createHash, randomBytes, randomInt } from 'node:crypto'
import env from '../config/env.js'
import prisma from '../libs/prisma.js'
import { sendMail } from '../mail/mailer.js'
import { describeMeetingTime, meetingCancelEmail, meetingInviteEmail } from '../mail/templates/meeting.js'
import ApiError from '../utils/ApiError.js'
import { buildIcs } from '../utils/ics.js'
import { logActivity } from './activity.service.js'
import { canSeeClient, meetingClients, recordActivity } from './crm.service.js'
import { closeVisit, markAdmitted, send, setGoneHandler } from './meetRealtime.js'
import { appendChunk, recordingFile, removeRecording } from './meetStorage.js'
import { notify } from './notification.service.js'

// Zecroo Meet (see the Meeting model).
//
// Who can do what:
//   every member      starts and schedules meetings; sees the meetings they host, created, were
//                     invited to or joined, with their attendance, chat, transcript and recordings
//   meetings.all      sees every meeting in the organization
//   host / creator    (and meetings.all) edits, reschedules, cancels and deletes a meeting
//   anyone with the link   asks to join; members of the organization go straight in, guests wait in
//                     the lobby (unless the host turned it off) until someone from the team lets them in
//
// Linking a client needs crm.view and follows the CRM's visibility (crm.all). A meeting with a client
// shows up in the CRM: as a follow-up while scheduled, then as a held meeting with its duration.

const ALL = 'meetings.all'
const MAX_CHUNK = 20 * 1024 * 1024
export { MAX_CHUNK }

const hash = (s) => createHash('sha256').update(s).digest('hex')
const person = (u) => (u ? { id: u.id, name: u.name } : null)
export const meetingUrl = (code) => `${env.CLIENT_URL}/m/${code}`

// ---------- Notifications (members only; guests get emails) ----------

/** One key per meeting time and reminder, shared with the reminder job so nobody hears it twice. */
export const meetingKey = (m, minutes) => `meet:${m.code}:${m.scheduledStart?.toISOString() ?? 'now'}:${minutes}`

const notifyInvited = (req, meeting, invitees) =>
  notify(req.orgId, invitees.map((i) => i.userId), {
    kind: 'meeting',
    title: `Meeting: ${meeting.title}`,
    body: meeting.scheduledStart && meeting.status !== 'live' ? `${req.user.name} invited you · ${describeMeetingTime(meeting)}` : `${req.user.name} is inviting you to join now`,
    href: meeting.scheduledStart && meeting.status !== 'live' ? `/dashboard/meet/${meeting.id}` : `/m/${meeting.code}`,
    tag: `meet:${meeting.code}`,
    except: req.user.id,
  })

const memberIdsOf = async (meeting) => [
  meeting.hostId,
  ...(await prisma.meetingInvitee.findMany({ where: { meetingId: meeting.id, userId: { not: null } }, select: { userId: true } })).map((i) => i.userId),
]

const notifyChanged = async (req, meeting, title, body) =>
  notify(req.orgId, await memberIdsOf(meeting), {
    kind: 'meeting',
    title,
    body,
    href: `/dashboard/meet/${meeting.id}`,
    tag: `meet:${meeting.code}`,
    except: req.user.id,
  })

/** The first person is in: tell the others. Counts as the "starting now" reminder. */
const notifyStarted = async (meeting, first) =>
  notify(meeting.organizationId, await memberIdsOf(meeting), {
    kind: 'meeting',
    title: `${meeting.title} has started`,
    body: `${first.name} is in the meeting · click to join`,
    href: `/m/${meeting.code}`,
    tag: `meet:${meeting.code}`,
    dedupeKey: meetingKey(meeting, 0),
    except: first.userId,
    ttl: 10 * 60,
  })

/** A guest is in the lobby and nobody from the team is in the room to let them in. */
const notifyWaiting = async (meeting, guest) => {
  const staff = await prisma.meetingParticipant.count({ where: { meetingId: meeting.id, userId: { not: null }, joinedAt: { not: null }, leftAt: null } })
  if (staff) return
  await notify(meeting.organizationId, [meeting.hostId ?? meeting.createdById], {
    kind: 'meeting',
    title: `${guest.name} is waiting to join`,
    body: `${meeting.title} · click to let them in`,
    href: `/m/${meeting.code}`,
    tag: `meet:${meeting.code}`,
    // Anyone with the link can knock, so at most one of these every five minutes.
    dedupeKey: `knock:${meeting.id}:${Math.floor(Date.now() / 300_000)}`,
    ttl: 10 * 60,
  })
}

// "abc-defg-hij" without look-alike letters.
const LETTERS = 'abcdefghjkmnpqrstuvwxyz'
const part = (n) => Array.from({ length: n }, () => LETTERS[randomInt(LETTERS.length)]).join('')
const newCode = () => `${part(3)}-${part(4)}-${part(3)}`

const seesAll = (req) => req.permissions.has(ALL)
export const accessWhere = (req) =>
  seesAll(req)
    ? { organizationId: req.orgId }
    : {
        organizationId: req.orgId,
        OR: [
          { hostId: req.user.id },
          { createdById: req.user.id },
          { invitees: { some: { userId: req.user.id } } },
          { participants: { some: { userId: req.user.id } } },
        ],
      }
const canManage = (req, m) => m.hostId === req.user.id || m.createdById === req.user.id || seesAll(req)

// ---------- Reading ----------

const summaryInclude = {
  host: { select: { id: true, name: true } },
  client: { select: { id: true, name: true } },
  deal: { select: { id: true, title: true } },
  _count: { select: { invitees: true, recordings: true, transcript: true, messages: true } },
  participants: { where: { joinedAt: { not: null } }, select: { name: true, userId: true, email: true } },
}

const summaryOut = (req, m) => ({
  id: m.id,
  code: m.code,
  url: meetingUrl(m.code),
  title: m.title,
  status: m.status,
  scheduledStart: m.scheduledStart,
  scheduledEnd: m.scheduledEnd,
  timeZone: m.timeZone,
  startedAt: m.startedAt,
  endedAt: m.endedAt,
  durationSeconds: m.durationSeconds,
  host: person(m.host),
  client: m.client,
  deal: m.deal,
  invitees: m._count.invitees,
  attendees: new Set(m.participants.map((p) => p.userId ?? p.email ?? p.name)).size,
  recordings: m._count.recordings,
  transcriptLines: m._count.transcript,
  chatMessages: m._count.messages,
  canManage: canManage(req, m),
})

export const list = async (req, { filter = 'upcoming', clientId, q }) => {
  const now = new Date()
  const where = {
    ...accessWhere(req),
    ...(clientId ? { clientId } : {}),
    ...(q ? { title: { contains: q, mode: 'insensitive' } } : {}),
    ...(filter === 'upcoming'
      ? { status: { in: ['scheduled', 'live'] } }
      : filter === 'past'
        ? { status: { in: ['ended', 'cancelled'] } }
        : filter === 'recorded'
          ? { recordings: { some: { status: 'ready' } } }
          : {}),
  }
  const rows = await prisma.meeting.findMany({
    where,
    include: summaryInclude,
    orderBy:
      filter === 'upcoming'
        ? [{ status: 'asc' }, { scheduledStart: { sort: 'asc', nulls: 'first' } }, { createdAt: 'desc' }]
        : [{ endedAt: { sort: 'desc', nulls: 'last' } }, { createdAt: 'desc' }],
    take: 200,
  })
  const meetings = rows.map((m) => summaryOut(req, m))
  // A scheduled meeting nobody joined, long past its end, is "missed" rather than upcoming.
  return meetings.map((m) => ({
    ...m,
    missed: m.status === 'scheduled' && !!m.scheduledEnd && new Date(m.scheduledEnd) < new Date(now.getTime() - 60 * 60000),
  }))
}

export const options = async (req) => {
  const [members, clients] = await Promise.all([
    prisma.user.findMany({
      where: { organizationId: req.orgId, isActive: true },
      select: { id: true, name: true, email: true, profile: { select: { designation: true } } },
      orderBy: { name: 'asc' },
    }),
    req.permissions.has('crm.view') ? meetingClients(req) : [],
  ])
  return {
    members: members.map((m) => ({ id: m.id, name: m.name, email: m.email, designation: m.profile?.designation ?? null })),
    clients: clients.map((c) => ({ id: c.id, name: c.name, contacts: c.contacts, deals: c.leads })),
    canLinkClients: req.permissions.has('crm.view'),
  }
}

const findMeeting = async (req, id) => {
  const m = await prisma.meeting.findFirst({ where: { id, ...accessWhere(req) } })
  if (!m) throw new ApiError(404, 'Meeting not found')
  return m
}

const findManaged = async (req, id) => {
  const m = await findMeeting(req, id)
  if (!canManage(req, m)) throw new ApiError(403, 'Only the host can change this meeting')
  return m
}

/** Attendance by person: every visit merged (rejoining after a drop counts once). */
const attendanceOf = (participants, endFallback) => {
  const byPerson = new Map()
  for (const p of participants.filter((x) => x.joinedAt)) {
    const key = p.userId ?? (p.email ? `e:${p.email.toLowerCase()}` : `n:${p.name.toLowerCase()}`)
    const end = p.leftAt ?? endFallback ?? new Date()
    const row = byPerson.get(key) ?? { name: p.name, email: p.email, userId: p.userId, role: p.role, firstJoinedAt: p.joinedAt, lastLeftAt: p.leftAt, seconds: 0, visits: 0, present: false }
    row.seconds += Math.max(0, Math.round((end - p.joinedAt) / 1000))
    row.visits += 1
    if (p.joinedAt < row.firstJoinedAt) row.firstJoinedAt = p.joinedAt
    if (!p.leftAt) row.present = true
    else if (!row.lastLeftAt || p.leftAt > row.lastLeftAt) row.lastLeftAt = p.leftAt
    if (p.role === 'host') row.role = 'host'
    byPerson.set(key, row)
  }
  return [...byPerson.values()].sort((a, b) => a.firstJoinedAt - b.firstJoinedAt)
}

export const get = async (req, id) => {
  const m = await findMeeting(req, id)
  const full = await prisma.meeting.findUnique({
    where: { id },
    include: {
      host: { select: { id: true, name: true, email: true } },
      client: { select: { id: true, name: true } },
      deal: { select: { id: true, title: true } },
      invitees: { include: { user: { select: { id: true, name: true } } }, orderBy: { createdAt: 'asc' } },
      participants: { orderBy: { requestedAt: 'asc' } },
      messages: { orderBy: { createdAt: 'asc' } },
      transcript: { orderBy: [{ offsetMs: 'asc' }, { createdAt: 'asc' }] },
      recordings: { include: { startedBy: { select: { id: true, name: true } } }, orderBy: { startedAt: 'asc' } },
    },
  })
  const attendance = attendanceOf(full.participants, full.endedAt)
  const joined = new Set(attendance.flatMap((a) => [a.userId, a.email?.toLowerCase()].filter(Boolean)))
  return {
    ...summaryOut(req, { ...full, _count: { invitees: full.invitees.length, recordings: full.recordings.length, transcript: full.transcript.length, messages: full.messages.length } }),
    description: full.description,
    notes: full.notes,
    lobby: full.lobby,
    crmActivityId: full.crmActivityId,
    createdAt: full.createdAt,
    inviteesList: full.invitees.map((i) => ({
      id: i.id,
      userId: i.userId,
      name: i.user?.name ?? i.name ?? i.email,
      email: i.email,
      isMember: !!i.userId,
      emailedAt: i.emailedAt,
      attended: joined.has(i.userId) || joined.has(i.email.toLowerCase()),
    })),
    attendance,
    lobbyLog: full.participants
      .filter((p) => p.role === 'guest' && !p.admittedAt)
      .map((p) => ({ name: p.name, email: p.email, requestedAt: p.requestedAt, denied: !!p.deniedAt })),
    messages: full.messages.map((x) => ({ id: x.id, name: x.name, body: x.body, createdAt: x.createdAt })),
    transcript: full.transcript.map((t) => ({ id: t.id, speaker: t.speaker, text: t.text, offsetMs: t.offsetMs, createdAt: t.createdAt })),
    recordingsList: full.recordings.map((r) => ({
      id: r.id,
      status: r.status,
      size: r.size,
      durationSeconds: r.durationSeconds,
      startedAt: r.startedAt,
      endedAt: r.endedAt,
      startedBy: person(r.startedBy),
      url: `/api/meetings/recordings/${r.id}/file`,
    })),
    canManage: canManage(req, m),
  }
}

// ---------- Scheduling, invites, calendar, CRM ----------

/** The shape buildIcs expects. */
const icsEvent = (m, sequence = 0) => ({
  id: m.id,
  title: m.title,
  type: 'meeting',
  description: m.description,
  startsAt: m.scheduledStart,
  endsAt: m.scheduledEnd ?? new Date(m.scheduledStart.getTime() + 30 * 60000),
  allDay: false,
  timeZone: m.timeZone,
  recurrence: 'none',
  meetingUrl: meetingUrl(m.code),
  reminders: [10],
  sequence,
})

const emailInvitees = async (req, meeting, invitees, { updated = false } = {}) => {
  const host = meeting.hostId ? await prisma.user.findUnique({ where: { id: meeting.hostId }, select: { name: true, email: true } }) : req.user
  const client = meeting.clientId ? await prisma.client.findUnique({ where: { id: meeting.clientId }, select: { name: true } }) : null
  const url = meetingUrl(meeting.code)
  let sent = 0
  for (const inv of invitees) {
    const ok = await sendMail({
      to: inv.email,
      replyTo: host?.email,
      fromName: req.org.name,
      ...meetingInviteEmail({ organizationName: req.org.name, hostName: host?.name ?? req.user.name, meeting: { ...meeting, client }, url, recipientName: inv.name, updated }),
      ...(meeting.scheduledStart
        ? {
            icalEvent: {
              method: 'REQUEST',
              filename: 'invite.ics',
              // No "Open in Zecroo" link and the organization as the product: guests only see the meeting.
              content: buildIcs(icsEvent(meeting, updated ? Math.floor(Date.now() / 1000) : 0), { method: 'REQUEST', organizerEmail: host?.email, attendeeEmail: inv.email, productName: req.org.name }),
            },
          }
        : {}),
    })
    if (ok) {
      sent += 1
      await prisma.meetingInvitee.update({ where: { id: inv.id }, data: { emailedAt: new Date() } })
    }
  }
  return sent
}

/** Each member's own Scheduling entry for the meeting (host and invited members). */
const calendarData = (m) => ({
  title: m.title,
  type: 'meeting',
  description: m.description,
  meetingUrl: meetingUrl(m.code),
  startsAt: m.scheduledStart,
  endsAt: m.scheduledEnd ?? new Date(m.scheduledStart.getTime() + 30 * 60000),
  timeZone: m.timeZone,
  reminders: [10],
  sendInvite: false,
})

const syncCalendar = async (meeting) => {
  const invitees = await prisma.meetingInvitee.findMany({ where: { meetingId: meeting.id, userId: { not: null } } })
  if (!meeting.scheduledStart || meeting.status === 'cancelled') {
    const ids = [meeting.eventId, ...invitees.map((i) => i.eventId)].filter(Boolean)
    if (ids.length) await prisma.calendarEvent.deleteMany({ where: { id: { in: ids } } })
    await prisma.meetingInvitee.updateMany({ where: { meetingId: meeting.id }, data: { eventId: null } })
    if (meeting.eventId) await prisma.meeting.update({ where: { id: meeting.id }, data: { eventId: null } })
    return
  }
  const data = calendarData(meeting)
  const upsertFor = async (userId, eventId) => {
    if (eventId) {
      const ok = await prisma.calendarEvent.updateMany({ where: { id: eventId }, data })
      if (ok.count) return eventId
    }
    const e = await prisma.calendarEvent.create({ data: { ...data, organizationId: meeting.organizationId, createdById: userId } })
    return e.id
  }
  if (meeting.hostId) {
    const id = await upsertFor(meeting.hostId, meeting.eventId)
    if (id !== meeting.eventId) await prisma.meeting.update({ where: { id: meeting.id }, data: { eventId: id } })
  }
  for (const inv of invitees) {
    if (inv.userId === meeting.hostId) continue
    const id = await upsertFor(inv.userId, inv.eventId)
    if (id !== inv.eventId) await prisma.meetingInvitee.update({ where: { id: inv.id }, data: { eventId: id } })
  }
}

/** The CRM side: a follow-up while scheduled, a held meeting (with duration) once it happened. */
const syncCrm = async (meetingId) => {
  const m = await prisma.meeting.findUnique({
    where: { id: meetingId },
    include: { participants: { where: { joinedAt: { not: null } } } },
  })
  if (!m) return
  if (!m.clientId && !m.dealId) {
    if (m.crmActivityId) {
      await prisma.crmActivity.deleteMany({ where: { id: m.crmActivityId } })
      await prisma.meeting.update({ where: { id: m.id }, data: { crmActivityId: null } })
    }
    return
  }
  if (m.status === 'cancelled') {
    if (m.crmActivityId) await prisma.crmActivity.deleteMany({ where: { id: m.crmActivityId, doneAt: null } })
    await prisma.meeting.update({ where: { id: m.id }, data: { crmActivityId: null } })
    return
  }
  const held = m.status === 'ended' || m.status === 'live'
  const people = attendanceOf(m.participants, m.endedAt).map((a) => a.name)
  const minutes = m.durationSeconds ? Math.max(1, Math.round(m.durationSeconds / 60)) : null
  const body = held
    ? [
        `Video meeting${minutes ? ` · ${minutes} min` : ''}${people.length ? ` · with ${people.join(', ')}` : ''}`,
        m.notes ? `\nNotes:\n${m.notes}` : null,
        `\nRecord: ${env.CLIENT_URL}/dashboard/meet/${m.id}`,
      ]
        .filter(Boolean)
        .join('\n')
    : [m.description, `Join: ${meetingUrl(m.code)}`].filter(Boolean).join('\n\n')
  const data = {
    type: 'meeting',
    subject: `Meeting: ${m.title}`.slice(0, 200),
    body,
    clientId: m.clientId,
    dealId: m.dealId,
    ...(held ? { doneAt: m.endedAt ?? m.startedAt ?? new Date(), dueAt: m.scheduledStart ?? m.startedAt } : { dueAt: m.scheduledStart ?? new Date(), doneAt: null, assigneeId: m.hostId }),
  }
  const existing = m.crmActivityId ? await prisma.crmActivity.findUnique({ where: { id: m.crmActivityId } }) : null
  if (existing) {
    await prisma.crmActivity.update({ where: { id: existing.id }, data })
  } else if (held || m.scheduledStart) {
    const a = await recordActivity(m.organizationId, { ...data, createdById: m.hostId })
    // recordActivity marks it done when there's no dueAt; set both explicitly.
    await prisma.crmActivity.update({ where: { id: a.id }, data: { doneAt: data.doneAt ?? null, dueAt: data.dueAt ?? null, assigneeId: held ? null : m.hostId } })
    await prisma.meeting.update({ where: { id: m.id }, data: { crmActivityId: a.id } })
  }
}

const checkLinks = async (req, { clientId, dealId }) => {
  if (!clientId && !dealId) return
  if (dealId && !clientId) throw new ApiError(400, 'Choose the client for that deal')
  if (!(await canSeeClient(req, clientId, dealId))) throw new ApiError(400, 'That client (or deal) is not one you can see in the CRM')
}

const resolveInvitees = async (req, { memberIds = [], guests = [] }) => {
  const members = memberIds.length
    ? await prisma.user.findMany({ where: { id: { in: memberIds }, organizationId: req.orgId, isActive: true }, select: { id: true, name: true, email: true } })
    : []
  const rows = new Map()
  for (const m of members) rows.set(m.email.toLowerCase(), { userId: m.id, email: m.email.toLowerCase(), name: m.name })
  for (const g of guests) {
    const email = g.email.toLowerCase()
    if (!rows.has(email)) rows.set(email, { userId: null, email, name: g.name ?? null })
  }
  // A guest email that belongs to a member becomes that member.
  const known = await prisma.user.findMany({
    where: { organizationId: req.orgId, isActive: true, email: { in: [...rows.keys()] } },
    select: { id: true, email: true, name: true },
  })
  for (const k of known) rows.set(k.email.toLowerCase(), { userId: k.id, email: k.email.toLowerCase(), name: k.name })
  return [...rows.values()]
}

export const create = async (req, input) => {
  await checkLinks(req, input)
  const invitees = (await resolveInvitees(req, input)).filter((i) => i.userId !== req.user.id)
  let meeting
  for (let attempt = 0; attempt < 5 && !meeting; attempt++) {
    try {
      meeting = await prisma.meeting.create({
        data: {
          organizationId: req.orgId,
          code: newCode(),
          title: input.title,
          description: input.description ?? null,
          clientId: input.clientId ?? null,
          dealId: input.dealId ?? null,
          scheduledStart: input.scheduledStart ? new Date(input.scheduledStart) : null,
          scheduledEnd: input.scheduledEnd ? new Date(input.scheduledEnd) : null,
          timeZone: input.timeZone,
          lobby: input.lobby,
          hostId: req.user.id,
          createdById: req.user.id,
          invitees: { create: invitees },
        },
      })
    } catch (err) {
      if (err.code !== 'P2002') throw err
    }
  }
  if (!meeting) throw new ApiError(500, 'Could not create a meeting link, please try again')

  if (meeting.scheduledStart && input.addToCalendar) await syncCalendar(meeting)
  await syncCrm(meeting.id)
  notifyInvited(req, meeting, invitees)
  const emailed = input.sendInvites ? await emailInvitees(req, meeting, await prisma.meetingInvitee.findMany({ where: { meetingId: meeting.id } })) : 0
  logActivity({ organizationId: req.orgId, actorId: req.user.id, action: meeting.scheduledStart ? 'scheduled the meeting' : 'started the meeting', target: meeting.title })
  return { meeting: await get(req, meeting.id), emailed }
}

export const update = async (req, id, input) => {
  const before = await findManaged(req, id)
  if (before.status === 'cancelled') throw new ApiError(409, 'This meeting was cancelled')
  const links = { clientId: input.clientId !== undefined ? input.clientId : before.clientId, dealId: input.dealId !== undefined ? input.dealId : before.dealId }
  if (input.clientId !== undefined || input.dealId !== undefined) await checkLinks(req, links)
  const data = {
    ...(input.title !== undefined ? { title: input.title } : {}),
    ...(input.description !== undefined ? { description: input.description } : {}),
    ...(input.clientId !== undefined ? { clientId: input.clientId } : {}),
    ...(input.dealId !== undefined ? { dealId: input.dealId } : {}),
    ...(input.scheduledStart !== undefined ? { scheduledStart: input.scheduledStart ? new Date(input.scheduledStart) : null } : {}),
    ...(input.scheduledEnd !== undefined ? { scheduledEnd: input.scheduledEnd ? new Date(input.scheduledEnd) : null } : {}),
    ...(input.timeZone !== undefined ? { timeZone: input.timeZone } : {}),
    ...(input.lobby !== undefined ? { lobby: input.lobby } : {}),
  }
  if (data.clientId === null) data.dealId = null
  const meeting = await prisma.meeting.update({ where: { id }, data })
  const timeChanged = (before.scheduledStart?.getTime() ?? null) !== (meeting.scheduledStart?.getTime() ?? null) || (before.scheduledEnd?.getTime() ?? null) !== (meeting.scheduledEnd?.getTime() ?? null)
  if (meeting.status === 'scheduled' && (timeChanged || before.title !== meeting.title || before.description !== meeting.description)) await syncCalendar(meeting)
  await syncCrm(id)
  if (timeChanged && meeting.scheduledStart && meeting.status === 'scheduled') {
    notifyChanged(req, meeting, `Meeting moved: ${meeting.title}`, `Now ${describeMeetingTime(meeting)}`).catch(() => {})
  }
  let emailed = 0
  if (input.notifyInvitees && (timeChanged || before.title !== meeting.title)) {
    emailed = await emailInvitees(req, meeting, await prisma.meetingInvitee.findMany({ where: { meetingId: id } }), { updated: true })
  }
  if (input.lobby !== undefined) send(id, 'all', { type: 'settings', lobby: meeting.lobby })
  return { meeting: await get(req, id), emailed }
}

export const addInvitees = async (req, id, input) => {
  const meeting = await findManaged(req, id)
  const existing = new Set((await prisma.meetingInvitee.findMany({ where: { meetingId: id }, select: { email: true } })).map((i) => i.email))
  const fresh = (await resolveInvitees(req, input)).filter((i) => !existing.has(i.email) && i.userId !== meeting.hostId)
  if (fresh.length) await prisma.meetingInvitee.createMany({ data: fresh.map((i) => ({ ...i, meetingId: id })), skipDuplicates: true })
  const created = await prisma.meetingInvitee.findMany({ where: { meetingId: id, email: { in: fresh.map((i) => i.email) } } })
  if (meeting.scheduledStart && meeting.status === 'scheduled') await syncCalendar(meeting)
  if (meeting.status === 'scheduled' || meeting.status === 'live') notifyInvited(req, meeting, created)
  const emailed = input.sendInvites ? await emailInvitees(req, meeting, created) : 0
  return { meeting: await get(req, id), emailed }
}

export const removeInvitee = async (req, id, inviteeId) => {
  await findManaged(req, id)
  const inv = await prisma.meetingInvitee.findFirst({ where: { id: inviteeId, meetingId: id } })
  if (!inv) throw new ApiError(404, 'Invitee not found')
  if (inv.eventId) await prisma.calendarEvent.deleteMany({ where: { id: inv.eventId } })
  await prisma.meetingInvitee.delete({ where: { id: inv.id } })
  return get(req, id)
}

export const resendInvites = async (req, id) => {
  const meeting = await findManaged(req, id)
  if (meeting.status === 'cancelled') throw new ApiError(409, 'This meeting was cancelled')
  return { emailed: await emailInvitees(req, meeting, await prisma.meetingInvitee.findMany({ where: { meetingId: id } })) }
}

export const cancel = async (req, id, { notify }) => {
  const meeting = await findManaged(req, id)
  if (meeting.status === 'live') throw new ApiError(409, 'The meeting is going on right now. End it from the meeting first.')
  if (meeting.status !== 'scheduled') throw new ApiError(409, `This meeting is already ${meeting.status}`)
  const cancelled = await prisma.meeting.update({ where: { id }, data: { status: 'cancelled' } })
  await syncCalendar(cancelled)
  await syncCrm(id)
  notifyChanged(req, meeting, `Meeting cancelled: ${meeting.title}`, [`By ${req.user.name}`, describeMeetingTime(meeting)].filter(Boolean).join(' · ')).catch(() => {})
  if (notify) {
    const host = await prisma.user.findUnique({ where: { id: meeting.hostId ?? req.user.id }, select: { name: true, email: true } })
    for (const inv of await prisma.meetingInvitee.findMany({ where: { meetingId: id } })) {
      await sendMail({
        to: inv.email,
        fromName: req.org.name,
        ...meetingCancelEmail({ organizationName: req.org.name, hostName: host?.name ?? req.user.name, meeting, recipientName: inv.name }),
        ...(meeting.scheduledStart
          ? { icalEvent: { method: 'CANCEL', filename: 'cancel.ics', content: buildIcs(icsEvent(meeting, Math.floor(Date.now() / 1000)), { method: 'CANCEL', organizerEmail: host?.email, attendeeEmail: inv.email, productName: req.org.name }) } }
          : {}),
      })
    }
  }
  logActivity({ organizationId: req.orgId, actorId: req.user.id, action: 'cancelled the meeting', target: meeting.title })
  return get(req, id)
}

export const remove = async (req, id) => {
  const meeting = await findManaged(req, id)
  if (meeting.status === 'live') throw new ApiError(409, 'End the meeting before deleting it')
  const recordings = await prisma.meetingRecording.findMany({ where: { meetingId: id }, select: { fileKey: true } })
  await prisma.meeting.update({ where: { id }, data: { status: 'cancelled' } })
  await syncCalendar({ ...meeting, status: 'cancelled' })
  if (meeting.crmActivityId) await prisma.crmActivity.deleteMany({ where: { id: meeting.crmActivityId, doneAt: null } })
  await prisma.meeting.delete({ where: { id } })
  await Promise.all(recordings.map((r) => removeRecording(r.fileKey).catch(() => {})))
  logActivity({ organizationId: req.orgId, actorId: req.user.id, action: 'deleted the meeting', target: meeting.title })
}

export const updateNotes = async (req, id, { notes }) => {
  await findMeeting(req, id)
  await prisma.meeting.update({ where: { id }, data: { notes } })
  await syncCrm(id)
  return { notes }
}

export const transcriptText = async (req, id) => {
  const m = await findMeeting(req, id)
  const lines = await prisma.meetingTranscriptLine.findMany({ where: { meetingId: id }, orderBy: [{ offsetMs: 'asc' }, { createdAt: 'asc' }] })
  const stamp = (ms) => {
    const s = Math.floor(ms / 1000)
    return `${String(Math.floor(s / 3600)).padStart(2, '0')}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
  }
  const header = [m.title, describeMeetingTime(m) ?? m.startedAt?.toISOString() ?? '', ''].join('\n')
  return { name: `${m.title.replace(/[^\w -]+/g, '').trim() || 'meeting'} transcript.txt`, content: header + lines.map((l) => `[${stamp(l.offsetMs)}] ${l.speaker}: ${l.text}`).join('\n') + '\n' }
}

// ---------- Recordings (members in the meeting) ----------

const liveMeeting = async (req, id) => {
  const m = await findMeeting(req, id)
  if (m.status !== 'live') throw new ApiError(409, 'Recording works while the meeting is going on')
  const here = await prisma.meetingParticipant.findFirst({ where: { meetingId: id, userId: req.user.id, admittedAt: { not: null }, leftAt: null } })
  if (!here) throw new ApiError(403, 'Join the meeting to record it')
  return m
}

export const startRecording = async (req, id) => {
  await liveMeeting(req, id)
  const running = await prisma.meetingRecording.findFirst({ where: { meetingId: id, status: 'recording' }, include: { startedBy: { select: { name: true } } } })
  if (running) throw new ApiError(409, `${running.startedBy?.name ?? 'Someone'} is already recording this meeting`)
  const recording = await prisma.meetingRecording.create({ data: { meetingId: id, startedById: req.user.id, fileKey: 'pending' } })
  const fileKey = `${recording.id}.webm`
  await prisma.meetingRecording.update({ where: { id: recording.id }, data: { fileKey } })
  send(id, 'all', { type: 'recording', on: true, by: person(req.user), recordingId: recording.id })
  return { id: recording.id }
}

const findRecording = async (req, meetingId, recordingId) => {
  const r = await prisma.meetingRecording.findFirst({ where: { id: recordingId, meetingId } })
  if (!r) throw new ApiError(404, 'Recording not found')
  if (r.startedById !== req.user.id) throw new ApiError(403, 'Only the person recording can add to it')
  return r
}

export const addChunk = async (req, meetingId, recordingId, seq, buffer) => {
  await findMeeting(req, meetingId)
  const r = await findRecording(req, meetingId, recordingId)
  if (r.status !== 'recording') throw new ApiError(409, 'This recording has finished')
  if (!buffer?.length) return { chunks: r.chunks }
  if (seq < r.chunks) return { chunks: r.chunks } // a retry of a piece already saved
  if (seq > r.chunks) throw new ApiError(409, `Expected piece ${r.chunks}`)
  await appendChunk(r.fileKey, buffer)
  const updated = await prisma.meetingRecording.update({ where: { id: r.id }, data: { chunks: { increment: 1 }, size: { increment: buffer.length } } })
  return { chunks: updated.chunks }
}

const finishRecordingRow = async (r, durationSeconds) => {
  const file = await recordingFile(r.fileKey)
  const updated = await prisma.meetingRecording.update({
    where: { id: r.id },
    data: {
      status: file?.size ? 'ready' : 'failed',
      size: file?.size ?? 0,
      endedAt: new Date(),
      durationSeconds: durationSeconds ?? Math.round((Date.now() - r.startedAt.getTime()) / 1000),
    },
  })
  send(r.meetingId, 'all', { type: 'recording', on: false, recordingId: r.id })
  return updated
}

export const finishRecording = async (req, meetingId, recordingId, { durationSeconds }) => {
  await findMeeting(req, meetingId)
  const r = await findRecording(req, meetingId, recordingId)
  if (r.status !== 'recording') return { status: r.status }
  const done = await finishRecordingRow(r, durationSeconds)
  return { status: done.status }
}

export const recordingForDownload = async (req, recordingId) => {
  const r = await prisma.meetingRecording.findUnique({ where: { id: recordingId }, include: { meeting: true } })
  if (!r || r.meeting.organizationId !== req.orgId) throw new ApiError(404, 'Recording not found')
  await findMeeting(req, r.meetingId)
  const file = await recordingFile(r.fileKey)
  if (!file) throw new ApiError(404, 'The recording file is missing')
  return { ...file, contentType: r.contentType, name: `${r.meeting.title.replace(/[^\w -]+/g, '').trim() || 'meeting'} ${r.startedAt.toISOString().slice(0, 10)}.webm` }
}

export const deleteRecording = async (req, recordingId) => {
  const r = await prisma.meetingRecording.findUnique({ where: { id: recordingId }, include: { meeting: true } })
  if (!r || r.meeting.organizationId !== req.orgId) throw new ApiError(404, 'Recording not found')
  await findManaged(req, r.meetingId)
  if (r.status === 'recording') throw new ApiError(409, 'Stop the recording first')
  await prisma.meetingRecording.delete({ where: { id: r.id } })
  await removeRecording(r.fileKey).catch(() => {})
}

// ---------- The meeting room (anyone with the link) ----------

const roomInclude = { organization: { select: { id: true, name: true } }, host: { select: { id: true, name: true } } }

const findByCode = async (code) => {
  const m = await prisma.meeting.findUnique({ where: { code }, include: roomInclude })
  if (!m) throw new ApiError(404, 'There is no meeting at this link. Check the link and try again.')
  return m
}

/** Who is opening the link: a member of the meeting's organization (signed in), or a guest. */
const memberOf = (user, m) => (user && user.isActive && user.organizationId === m.organizationId ? user : null)

export const preview = async (user, code) => {
  const m = await findByCode(code)
  const member = memberOf(user, m)
  const inRoom = await prisma.meetingParticipant.count({ where: { meetingId: m.id, admittedAt: { not: null }, joinedAt: { not: null }, leftAt: null } })
  return {
    meeting: {
      title: m.title,
      status: m.status,
      organizationName: m.organization.name,
      hostName: m.host?.name ?? null,
      scheduledStart: m.scheduledStart,
      scheduledEnd: m.scheduledEnd,
      timeZone: m.timeZone,
      lobby: m.lobby,
      inRoom,
      id: member ? m.id : undefined,
    },
    me: member ? { name: member.name, email: member.email, member: true, isHost: m.hostId === member.id } : null,
    iceServers: env.MEET_ICE_SERVERS,
  }
}

const participantOut = (p) => ({ id: p.id, name: p.name, role: p.role, userId: p.userId, media: p.media ?? {}, joinedAt: p.joinedAt })

export const join = async (user, code, { name, email }) => {
  const m = await findByCode(code)
  if (m.status === 'cancelled') throw new ApiError(410, 'This meeting was cancelled')
  const member = memberOf(user, m)
  const waiting = await prisma.meetingParticipant.count({ where: { meetingId: m.id, admittedAt: null, deniedAt: null, leftAt: null } })
  if (!member && waiting >= 20) throw new ApiError(429, 'Too many people are waiting to join. Try again in a moment.')
  const token = randomBytes(24).toString('base64url')
  const role = member ? (m.hostId === member.id ? 'host' : 'member') : 'guest'
  const admitted = !!member || !m.lobby
  const participant = await prisma.meetingParticipant.create({
    data: {
      meetingId: m.id,
      userId: member?.id ?? null,
      name: member?.name ?? name,
      email: member?.email ?? email ?? null,
      role,
      tokenHash: hash(token),
      admittedAt: admitted ? new Date() : null,
      media: {},
    },
  })
  if (!admitted) send(m.id, 'staff', { type: 'knock', participant: { id: participant.id, name: participant.name, email: participant.email, requestedAt: participant.requestedAt } })
  if (!admitted) notifyWaiting(m, participant).catch(() => {})
  return { participantId: participant.id, token, role, admitted, meetingId: member ? m.id : undefined }
}

/** The visit making the call, checked against its secret. */
export const visit = async (code, participantId, token) => {
  if (!participantId || !token) throw new ApiError(401, 'Join the meeting first')
  const p = await prisma.meetingParticipant.findUnique({ where: { id: participantId }, include: { meeting: { include: roomInclude } } })
  if (!p || p.meeting.code !== code || p.tokenHash !== hash(token)) throw new ApiError(401, 'Join the meeting first')
  if (p.deniedAt) throw new ApiError(403, 'You were not let into this meeting')
  return p
}

const assertInRoom = (p) => {
  if (!p.admittedAt) throw new ApiError(403, 'Wait until someone lets you in')
  if (p.leftAt) throw new ApiError(409, 'You left this meeting. Join again to continue.')
}
const assertStaff = (p) => {
  assertInRoom(p)
  if (p.role === 'guest') throw new ApiError(403, 'Only people from the organization can do this')
}

const inRoom = (meetingId) =>
  prisma.meetingParticipant.findMany({ where: { meetingId, admittedAt: { not: null }, joinedAt: { not: null }, leftAt: null }, orderBy: { joinedAt: 'asc' } })

/** After the stream is open and the visit is let in: take a seat, get the room as it is. */
export const enter = async (p) => {
  assertInRoom(p)
  const now = new Date()
  const firstSeat = !p.joinedAt
  if (firstSeat) await prisma.meetingParticipant.update({ where: { id: p.id }, data: { joinedAt: now } })
  const m = p.meeting
  if (m.status !== 'live') {
    await prisma.meeting.update({ where: { id: m.id }, data: { status: 'live', startedAt: m.startedAt ?? now, endedAt: null } })
    // Meetings started on the spot already told their invitees when they were created.
    if (!m.startedAt && m.scheduledStart) notifyStarted(m, p).catch(() => {})
    // The CRM follow-up becomes a held meeting.
    syncCrm(m.id).catch(() => {})
  }
  const [others, messages, lobby, recording, fresh] = await Promise.all([
    inRoom(m.id).then((list) => list.filter((x) => x.id !== p.id)),
    prisma.meetingMessage.findMany({ where: { meetingId: m.id }, orderBy: { createdAt: 'asc' }, take: 200 }),
    p.role === 'guest' ? [] : prisma.meetingParticipant.findMany({ where: { meetingId: m.id, admittedAt: null, deniedAt: null, leftAt: null } }),
    prisma.meetingRecording.findFirst({ where: { meetingId: m.id, status: 'recording' }, include: { startedBy: { select: { id: true, name: true } } } }),
    prisma.meeting.findUnique({ where: { id: m.id } }),
  ])
  const me = { ...p, joinedAt: p.joinedAt ?? now }
  if (firstSeat) send(m.id, 'all', { type: 'joined', participant: participantOut(me) })
  return {
    me: participantOut(me),
    participants: others.map(participantOut),
    messages: messages.map((x) => ({ id: x.id, name: x.name, participantId: x.participantId, body: x.body, createdAt: x.createdAt })),
    lobby: lobby.map((x) => ({ id: x.id, name: x.name, email: x.email, requestedAt: x.requestedAt })),
    recording: recording ? { on: true, by: person(recording.startedBy), recordingId: recording.id } : { on: false },
    transcribing: fresh.transcribing,
    lobbyOn: fresh.lobby,
    startedAt: fresh.startedAt,
    meetingId: p.role === 'guest' ? undefined : m.id,
  }
}

export const relaySignal = async (p, { to, data }) => {
  assertInRoom(p)
  send(p.meetingId, [to], { type: 'signal', from: p.id, data })
}

export const setMedia = async (p, media) => {
  assertInRoom(p)
  const next = { ...(p.media ?? {}), ...media }
  await prisma.meetingParticipant.update({ where: { id: p.id }, data: { media: next } })
  send(p.meetingId, 'all', { type: 'media', participantId: p.id, media: next })
}

export const chat = async (p, { body }) => {
  assertInRoom(p)
  const message = await prisma.meetingMessage.create({ data: { meetingId: p.meetingId, participantId: p.id, name: p.name, body } })
  send(p.meetingId, 'all', { type: 'chat', message: { id: message.id, name: message.name, participantId: p.id, body: message.body, createdAt: message.createdAt } })
}

export const caption = async (p, { text, final }) => {
  assertInRoom(p)
  const m = await prisma.meeting.findUnique({ where: { id: p.meetingId }, select: { transcribing: true, startedAt: true } })
  if (!m.transcribing) return
  if (final) {
    await prisma.meetingTranscriptLine.create({
      data: { meetingId: p.meetingId, participantId: p.id, speaker: p.name, text, offsetMs: Math.max(0, Date.now() - (m.startedAt?.getTime() ?? Date.now())) },
    })
  }
  send(p.meetingId, 'all', { type: 'caption', participantId: p.id, name: p.name, text, final })
}

export const react = async (p, { emoji }) => {
  assertInRoom(p)
  send(p.meetingId, 'all', { type: 'reaction', participantId: p.id, name: p.name, emoji })
}

export const setTranscribing = async (p, { on }) => {
  assertStaff(p)
  await prisma.meeting.update({ where: { id: p.meetingId }, data: { transcribing: on } })
  send(p.meetingId, 'all', { type: 'transcribing', on, by: p.name })
}

export const setLobby = async (p, { on }) => {
  assertStaff(p)
  await prisma.meeting.update({ where: { id: p.meetingId }, data: { lobby: on } })
  send(p.meetingId, 'all', { type: 'settings', lobby: on })
}

export const admit = async (p, { participantId, allow }) => {
  assertStaff(p)
  const guest = await prisma.meetingParticipant.findFirst({ where: { id: participantId, meetingId: p.meetingId } })
  if (!guest || guest.admittedAt || guest.deniedAt) return
  await prisma.meetingParticipant.update({ where: { id: guest.id }, data: allow ? { admittedAt: new Date() } : { deniedAt: new Date(), leftAt: new Date() } })
  if (allow) markAdmitted(guest.id)
  send(p.meetingId, [guest.id], { type: allow ? 'admitted' : 'denied', by: p.name })
  send(p.meetingId, 'staff', { type: 'lobby-handled', participantId: guest.id, allowed: allow, by: p.name })
  if (!allow) closeVisit(guest.id)
}

/** Takes someone out of the meeting (staff only; can't remove the host). */
export const removeParticipant = async (p, { participantId }) => {
  assertStaff(p)
  const target = await prisma.meetingParticipant.findFirst({ where: { id: participantId, meetingId: p.meetingId } })
  if (!target || target.leftAt) return
  if (target.role === 'host' && p.role !== 'host') throw new ApiError(403, 'The host can’t be removed')
  send(p.meetingId, [target.id], { type: 'removed', by: p.name })
  await leaveVisit(target.id)
  closeVisit(target.id)
}

/** The visit ends (left, removed, or its stream was gone for good). Ends the meeting when the room empties. */
const leaveVisit = async (participantId) => {
  const p = await prisma.meetingParticipant.findUnique({ where: { id: participantId } })
  if (!p || p.leftAt) return
  await prisma.meetingParticipant.update({ where: { id: p.id }, data: { leftAt: new Date() } })
  if (p.joinedAt) send(p.meetingId, 'all', { type: 'left', participantId: p.id })
  else if (!p.admittedAt) send(p.meetingId, 'staff', { type: 'lobby-handled', participantId: p.id, allowed: false })
  // A recording whose recorder left is finished with what was uploaded.
  if (p.userId) {
    const rec = await prisma.meetingRecording.findFirst({ where: { meetingId: p.meetingId, startedById: p.userId, status: 'recording' } })
    if (rec) await finishRecordingRow(rec)
  }
  if (!(await inRoom(p.meetingId)).length) await endMeeting(p.meetingId)
}
setGoneHandler((id) => leaveVisit(id).catch((err) => console.error('[meet] leave failed:', err.message)))

export const leave = async (p) => leaveVisit(p.id)

/** Total time anyone was in the room (overlapping visits counted once). */
const roomSeconds = (participants, end) => {
  const spans = participants
    .filter((p) => p.joinedAt)
    .map((p) => [p.joinedAt.getTime(), (p.leftAt ?? end).getTime()])
    .sort((a, b) => a[0] - b[0])
  let total = 0
  let cur = null
  for (const [s, e] of spans) {
    if (!cur || s > cur[1]) {
      if (cur) total += cur[1] - cur[0]
      cur = [s, e]
    } else cur[1] = Math.max(cur[1], e)
  }
  if (cur) total += cur[1] - cur[0]
  return Math.round(total / 1000)
}

const endMeeting = async (meetingId) => {
  const m = await prisma.meeting.findUnique({ where: { id: meetingId }, include: { participants: true } })
  if (!m || m.status !== 'live') return
  const now = new Date()
  await prisma.meetingParticipant.updateMany({ where: { meetingId, leftAt: null }, data: { leftAt: now } })
  const participants = await prisma.meetingParticipant.findMany({ where: { meetingId } })
  await prisma.meeting.update({
    where: { id: meetingId },
    data: { status: 'ended', endedAt: now, transcribing: false, durationSeconds: roomSeconds(participants, now) },
  })
  for (const rec of await prisma.meetingRecording.findMany({ where: { meetingId, status: 'recording' } })) await finishRecordingRow(rec)
  send(meetingId, 'all', { type: 'ended' })
  // People still waiting in the lobby are told too.
  const waiting = participants.filter((x) => !x.admittedAt && !x.deniedAt).map((x) => x.id)
  if (waiting.length) send(meetingId, waiting, { type: 'ended' })
  await syncCrm(meetingId)
}

/** The host (or anyone from the team with meetings.all) ends it for everyone. */
export const endForAll = async (p, user) => {
  assertStaff(p)
  const allowed = p.role === 'host' || p.meeting.hostId === p.userId || (user && memberOf(user, p.meeting) && p.meeting.createdById === user.id)
  if (!allowed) throw new ApiError(403, 'Only the host can end the meeting for everyone')
  await endMeeting(p.meetingId)
}
