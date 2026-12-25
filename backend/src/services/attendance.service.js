import env from '../config/env.js'
import prisma from '../libs/prisma.js'
import ApiError from '../utils/ApiError.js'
import { displayCidr, findMatchingNetwork, getClientIp, isLocalAddress, isLoopback, parseCidr } from '../utils/ip.js'
import { logActivity } from './activity.service.js'
import { holidayOn } from './holiday.service.js'

// Attendance from the office network.
//
// The organization lists the public IP addresses (or ranges) of its office internet connections
// (OfficeNetwork). A member can check in, and later check out, from the website only while their
// request comes from one of those addresses, i.e. while they are on the office Wi-Fi / LAN.
// Each member checks in once and checks out once per day; the day is the calendar day in the
// organization's time zone. A member on approved full-day leave can't check in that day.
// On a holiday nobody is expected, but whoever comes in can still check in.
//
// Who can do what:
//   every member        checks in / out and sees their own attendance
//   attendance.view     sees everyone's attendance for a day
//   attendance.manage   adds and removes office networks, sets the office time zone

const VIEW = 'attendance.view'
const MANAGE = 'attendance.manage'

const toDbDate = (iso) => new Date(`${iso}T00:00:00Z`)
const toIsoDate = (d) => d.toISOString().slice(0, 10)

/** "2026-12-21": the calendar day of `at` in time zone tz. */
const dayIn = (tz, at = new Date()) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(at)

/** "9:42 AM" in time zone tz, for error messages. */
const timeIn = (tz, at) => new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: 'numeric', minute: '2-digit' }).format(at)

// Read fresh rather than from the cached session, so a time zone change applies at once.
const orgTimeZone = async (organizationId) =>
  (await prisma.organization.findUnique({ where: { id: organizationId }, select: { timeZone: true } }))?.timeZone ??
  'Asia/Kolkata'

const minutesBetween = (from, to) => Math.max(0, Math.round((to.getTime() - from.getTime()) / 60000))

const serializeRecord = (r) => ({
  id: r.id,
  date: toIsoDate(r.date),
  checkInAt: r.checkInAt,
  checkInIp: r.checkInIp,
  checkInNetwork: r.checkInNetwork,
  checkOutAt: r.checkOutAt,
  checkOutIp: r.checkOutIp,
  checkOutNetwork: r.checkOutNetwork,
  workedMinutes: r.checkOutAt ? minutesBetween(r.checkInAt, r.checkOutAt) : null,
})

// ---------- Office network check ----------

const listNetworks = (organizationId) =>
  prisma.officeNetwork.findMany({ where: { organizationId }, include: { addedBy: true }, orderBy: { createdAt: 'asc' } })

// In production a loopback address means the app sees its own proxy instead of the member:
// TRUST_PROXY_HOPS / CLIENT_IP_HEADER are not set up, so the check would be meaningless.
const ipNotice = (ip) =>
  env.isProduction && (!ip || isLoopback(ip))
    ? 'The server cannot see members’ real IP addresses yet. Set TRUST_PROXY_HOPS or CLIENT_IP_HEADER on the backend.'
    : null

/** Where the request comes from and whether that is an office network. */
const networkStatus = async (req) => {
  const ip = getClientIp(req)
  const networks = await listNetworks(req.orgId)
  const match = findMatchingNetwork(ip, networks)
  return {
    ip,
    configured: networks.length > 0,
    allowed: !!match && !ipNotice(ip),
    networkLabel: match?.label ?? null,
    notice: ipNotice(ip),
  }
}

const assertOnOfficeNetwork = async (req) => {
  const status = await networkStatus(req)
  if (status.notice) throw new ApiError(503, `Attendance is not available right now. ${status.notice}`)
  if (!status.configured) {
    throw new ApiError(
      403,
      'Your organization hasn’t added its office network yet. Ask an admin to add the office IP under Attendance → Office network.',
    )
  }
  if (!status.allowed) {
    throw new ApiError(
      403,
      `You’re not on the office network (your IP address is ${status.ip ?? 'unknown'}). Connect to the office Wi-Fi and try again.`,
    )
  }
  return status
}

// ---------- Leave ----------

/** Approved leave of these members covering a day, keyed by user id. */
const leavesOn = async (organizationId, userIds, day) => {
  const date = toDbDate(day)
  const leaves = await prisma.leaveRequest.findMany({
    where: { organizationId, userId: { in: userIds }, status: 'approved', from: { lte: date }, to: { gte: date } },
    select: { userId: true, type: true, duration: true, halfDayPeriod: true },
  })
  return new Map(leaves.map((l) => [l.userId, l]))
}

// ---------- Member ----------

const monthRange = (month) => {
  const [y, m] = month.split('-').map(Number)
  return { gte: new Date(Date.UTC(y, m - 1, 1)), lt: new Date(Date.UTC(y, m, 1)) }
}

/** Today's status, the office-network check and the member's attendance for a month. */
export const getMine = async (req, month) => {
  const timeZone = await orgTimeZone(req.orgId)
  const today = dayIn(timeZone)
  const selectedMonth = month ?? today.slice(0, 7)

  const [network, todayRecord, records, leave, holiday] = await Promise.all([
    networkStatus(req),
    prisma.attendanceRecord.findUnique({ where: { userId_date: { userId: req.user.id, date: toDbDate(today) } } }),
    prisma.attendanceRecord.findMany({
      where: { organizationId: req.orgId, userId: req.user.id, date: monthRange(selectedMonth) },
      orderBy: { date: 'desc' },
    }),
    leavesOn(req.orgId, [req.user.id], today).then((m) => m.get(req.user.id) ?? null),
    holidayOn(req.orgId, today),
  ])

  const serialized = records.map(serializeRecord)
  return {
    timeZone,
    today,
    month: selectedMonth,
    network,
    todayRecord: todayRecord ? serializeRecord(todayRecord) : null,
    leaveToday: leave,
    holidayToday: holiday,
    records: serialized,
    summary: {
      daysPresent: serialized.length,
      workedMinutes: serialized.reduce((sum, r) => sum + (r.workedMinutes ?? 0), 0),
      missingCheckOuts: serialized.filter((r) => !r.checkOutAt && r.date !== today).length,
    },
    canView: req.permissions.has(VIEW),
    canManage: req.permissions.has(MANAGE),
  }
}

export const checkIn = async (req) => {
  const network = await assertOnOfficeNetwork(req)
  const timeZone = await orgTimeZone(req.orgId)
  const today = dayIn(timeZone)

  const leave = (await leavesOn(req.orgId, [req.user.id], today)).get(req.user.id)
  if (leave?.duration === 'full_day') {
    throw new ApiError(400, 'You’re on approved leave today, so you can’t check in. Ask HR to cancel the leave if you’re working.')
  }

  try {
    const record = await prisma.attendanceRecord.create({
      data: {
        organizationId: req.orgId,
        userId: req.user.id,
        date: toDbDate(today),
        checkInAt: new Date(),
        checkInIp: network.ip,
        checkInNetwork: network.networkLabel,
      },
    })
    return serializeRecord(record)
  } catch (err) {
    if (err.code !== 'P2002') throw err
    const existing = await prisma.attendanceRecord.findUnique({
      where: { userId_date: { userId: req.user.id, date: toDbDate(today) } },
    })
    throw new ApiError(409, `You already checked in today at ${timeIn(timeZone, existing.checkInAt)}.`)
  }
}

export const checkOut = async (req) => {
  const network = await assertOnOfficeNetwork(req)
  const timeZone = await orgTimeZone(req.orgId)
  const today = dayIn(timeZone)

  const record = await prisma.attendanceRecord.findUnique({
    where: { userId_date: { userId: req.user.id, date: toDbDate(today) } },
  })
  if (!record) throw new ApiError(400, 'You haven’t checked in today. Check in first.')
  if (record.checkOutAt) throw new ApiError(409, `You already checked out today at ${timeIn(timeZone, record.checkOutAt)}.`)

  // Only the first check-out counts, even if two arrive at the same moment.
  const now = new Date()
  const { count } = await prisma.attendanceRecord.updateMany({
    where: { id: record.id, checkOutAt: null },
    data: { checkOutAt: now, checkOutIp: network.ip, checkOutNetwork: network.networkLabel },
  })
  if (!count) throw new ApiError(409, 'You already checked out today.')
  return serializeRecord({ ...record, checkOutAt: now, checkOutIp: network.ip, checkOutNetwork: network.networkLabel })
}

// ---------- Team ----------

/** Every active member and their attendance on a day (attendance.view). */
export const teamDay = async (req, date) => {
  const timeZone = await orgTimeZone(req.orgId)
  const today = dayIn(timeZone)
  const day = date ?? today

  const members = await prisma.user.findMany({
    where: { organizationId: req.orgId, isActive: true },
    select: { id: true, name: true, email: true, profile: { select: { designation: true, department: true } } },
    orderBy: { name: 'asc' },
  })
  const userIds = members.map((m) => m.id)
  const [records, leaves, holiday] = await Promise.all([
    prisma.attendanceRecord.findMany({ where: { organizationId: req.orgId, date: toDbDate(day) } }),
    leavesOn(req.orgId, userIds, day),
    holidayOn(req.orgId, day),
  ])
  const byUser = new Map(records.map((r) => [r.userId, r]))

  const rows = members.map((m) => {
    const record = byUser.get(m.id)
    const leave = leaves.get(m.id) ?? null
    const status = record
      ? record.checkOutAt
        ? 'checked_out'
        : 'checked_in'
      : holiday
        ? 'holiday'
        : leave?.duration === 'full_day'
          ? 'on_leave'
          : 'absent'
    return {
      member: {
        id: m.id,
        name: m.name,
        email: m.email,
        designation: m.profile?.designation ?? null,
        department: m.profile?.department ?? null,
      },
      status,
      leave,
      record: record ? serializeRecord(record) : null,
    }
  })

  const count = (s) => rows.filter((r) => r.status === s).length
  return {
    date: day,
    today,
    timeZone,
    // The holiday's name, if the office is closed that day.
    holiday,
    members: rows,
    summary: {
      total: rows.length,
      checkedIn: count('checked_in'),
      checkedOut: count('checked_out'),
      onLeave: count('on_leave'),
      holiday: count('holiday'),
      absent: count('absent'),
    },
  }
}

// ---------- Office networks (attendance.manage) ----------

const serializeNetwork = (n) => ({
  id: n.id,
  label: n.label,
  cidr: n.cidr,
  display: displayCidr(n.cidr),
  // A LAN address (192.168.x.x…) that the server normally never sees: warn the admin.
  isLocal: isLocalAddress(n.cidr),
  addedBy: n.addedBy ? { id: n.addedBy.id, name: n.addedBy.name } : null,
  createdAt: n.createdAt,
})

/** The office networks, the time zone, and the IP the admin is using right now (to add it in one click). */
export const getNetworks = async (req) => {
  const [networks, timeZone, status] = await Promise.all([listNetworks(req.orgId), orgTimeZone(req.orgId), networkStatus(req)])
  return {
    networks: networks.map(serializeNetwork),
    timeZone,
    currentIp: status.ip,
    // Running locally: every request comes through the Next.js rewrite on this machine.
    currentIpIsLoopback: !!status.ip && isLoopback(status.ip),
    notice: status.notice,
  }
}

export const addNetwork = async (req, { label, address }) => {
  const parsed = parseCidr(address)
  if (parsed.error) throw new ApiError(400, parsed.error)
  if (env.isProduction && isLoopback(parsed.address)) {
    throw new ApiError(400, 'That is the server’s own address, not an office connection.')
  }

  try {
    const network = await prisma.officeNetwork.create({
      data: { organizationId: req.orgId, label, cidr: parsed.cidr, addedById: req.user.id },
      include: { addedBy: true },
    })
    await logActivity({
      organizationId: req.orgId,
      actorId: req.user.id,
      action: 'added the office network',
      target: `${label} (${displayCidr(parsed.cidr)})`,
    })
    return serializeNetwork(network)
  } catch (err) {
    if (err.code === 'P2002') throw new ApiError(409, `${displayCidr(parsed.cidr)} is already on the list`)
    throw err
  }
}

export const removeNetwork = async (req, id) => {
  const network = await prisma.officeNetwork.findFirst({ where: { id, organizationId: req.orgId } })
  if (!network) throw new ApiError(404, 'Office network not found')
  await prisma.officeNetwork.delete({ where: { id: network.id } })
  await logActivity({
    organizationId: req.orgId,
    actorId: req.user.id,
    action: 'removed the office network',
    target: `${network.label} (${displayCidr(network.cidr)})`,
  })
}

export const updateSettings = async (req, { timeZone }) => {
  await prisma.organization.update({ where: { id: req.orgId }, data: { timeZone } })
  await logActivity({ organizationId: req.orgId, actorId: req.user.id, action: 'set the office time zone to', target: timeZone })
  return { timeZone }
}
