import ExcelJS from 'exceljs'
import { formatTime } from '../mail/templates/discussionSummary.js'
import ApiError from '../utils/ApiError.js'
import { listDaysWithPoints, toDbDate } from './discussion.service.js'

// Excel export of discussion points between two dates.
//   layout "single": every day in one sheet, one row per point with its date
//   layout "daily":  one sheet per day

const BRAND = 'FF6D28D9'
const HEADER_FILL = { type: 'pattern', pattern: 'solid', fgColor: { argb: BRAND } }
const DAY_FILL = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF3E8FF' } }
const BORDER = { bottom: { style: 'thin', color: { argb: 'FFE5E7EB' } } }

const fmt = (date, opts) => date.toLocaleDateString('en-IN', { timeZone: 'UTC', ...opts })
const longDate = (d) => fmt(d, { day: 'numeric', month: 'short', year: 'numeric' })
const weekday = (d) => fmt(d, { weekday: 'long' })
const sentOn = (d) =>
  d ? d.toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : 'Not sent'

const addTitle = (sheet, title, subtitle, width) => {
  sheet.mergeCells(1, 1, 1, width)
  sheet.getCell(1, 1).value = title
  sheet.getCell(1, 1).font = { bold: true, size: 14, color: { argb: BRAND } }
  sheet.mergeCells(2, 1, 2, width)
  sheet.getCell(2, 1).value = subtitle
  sheet.getCell(2, 1).font = { color: { argb: 'FF6B7280' } }
  sheet.addRow([])
}

const styleHeader = (row) => {
  row.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } }
    cell.fill = HEADER_FILL
    cell.alignment = { vertical: 'middle' }
  })
  row.height = 22
}

const styleBody = (row) => {
  row.eachCell({ includeEmpty: true }, (cell) => {
    cell.alignment = { vertical: 'top', wrapText: true }
    cell.border = BORDER
  })
}

const singleSheet = (workbook, days, subtitle, orgName) => {
  const sheet = workbook.addWorksheet('Discussion points', { views: [{ state: 'frozen', ySplit: 4 }] })
  sheet.columns = [
    { key: 'date', width: 14 },
    { key: 'day', width: 12 },
    { key: 'scribe', width: 22 },
    { key: 'no', width: 5 },
    { key: 'time', width: 10 },
    { key: 'point', width: 70 },
    { key: 'assignee', width: 22 },
    { key: 'author', width: 22 },
    { key: 'sent', width: 22 },
  ]
  addTitle(sheet, `${orgName}: discussion points`, subtitle, 9)
  styleHeader(
    sheet.addRow(['Date', 'Day', 'Note-taker', '#', 'Time', 'Discussion point', 'Assigned to', 'Added by', 'Summary emailed']),
  )

  days.forEach((day, dayIndex) => {
    day.points.forEach((p, i) => {
      const row = sheet.addRow({
        date: longDate(day.date),
        day: weekday(day.date),
        scribe: day.scribe?.name ?? '',
        no: i + 1,
        time: formatTime(p.time),
        point: p.content,
        assignee: p.assignee?.name ?? '',
        author: p.author?.name ?? '',
        sent: sentOn(day.summarySentAt),
      })
      styleBody(row)
      // Shade alternate days so each day's block is easy to tell apart.
      if (dayIndex % 2 === 1) row.eachCell({ includeEmpty: true }, (cell) => (cell.fill = DAY_FILL))
    })
  })
  sheet.autoFilter = { from: { row: 4, column: 1 }, to: { row: 4, column: 9 } }
}

const sheetPerDay = (workbook, days, orgName) => {
  for (const day of days) {
    // Sheet names: max 31 characters, no / \ ? * [ ] :
    // Rows 1–4: title, note-taker, summary status, blank. Row 5: header (frozen).
    const sheet = workbook.addWorksheet(longDate(day.date), { views: [{ state: 'frozen', ySplit: 5 }] })
    sheet.columns = [{ width: 5 }, { width: 10 }, { width: 80 }, { width: 22 }, { width: 22 }, { width: 20 }]
    addTitle(sheet, `${orgName}: ${weekday(day.date)}, ${longDate(day.date)}`, `Note-taker: ${day.scribe?.name ?? 'Not assigned'}`, 6)
    sheet.mergeCells(3, 1, 3, 6)
    sheet.getCell(3, 1).value = `Summary emailed: ${sentOn(day.summarySentAt)}`
    sheet.getCell(3, 1).font = { color: { argb: 'FF6B7280' } }
    sheet.addRow([])
    styleHeader(sheet.addRow(['#', 'Time', 'Discussion point', 'Assigned to', 'Added by', 'Added at']))
    day.points.forEach((p, i) => {
      styleBody(
        sheet.addRow([
          i + 1,
          formatTime(p.time),
          p.content,
          p.assignee?.name ?? '',
          p.author?.name ?? '',
          p.createdAt.toLocaleString('en-IN', { hour: 'numeric', minute: '2-digit', day: 'numeric', month: 'short' }),
        ]),
      )
    })
  }
}

export const buildDiscussionWorkbook = async ({ orgId, org }, query) => {
  const days = await listDaysWithPoints(orgId, query.from, query.to)
  if (!days.length) throw new ApiError(404, 'There are no discussion points in this date range')
  return renderWorkbook(days, query, org)
}

// Pure: days (with scribe and points.author) → workbook. Separate from the query for testing.
export const renderWorkbook = (days, { from, to, layout }, org) => {
  const workbook = new ExcelJS.Workbook()
  workbook.creator = org.name
  workbook.created = new Date()

  const pointCount = days.reduce((n, d) => n + d.points.length, 0)
  const subtitle =
    `From ${longDate(toDbDate(from))} to ${longDate(toDbDate(to))} · ` +
    `${days.length} day${days.length === 1 ? '' : 's'} · ${pointCount} point${pointCount === 1 ? '' : 's'}`

  if (layout === 'daily') sheetPerDay(workbook, days, org.name)
  else singleSheet(workbook, days, subtitle, org.name)

  const filename = `discussion-points_${from}_to_${to}${layout === 'daily' ? '_by-day' : ''}.xlsx`
  return { workbook, filename }
}
