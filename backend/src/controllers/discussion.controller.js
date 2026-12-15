import * as discussionService from '../services/discussion.service.js'
import { buildDiscussionWorkbook } from '../services/discussionExport.service.js'

export const exportExcel = async (req, res) => {
  const { workbook, filename } = await buildDiscussionWorkbook(req, req.validated.query)
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`)
  await workbook.xlsx.write(res)
  res.end()
}

export const getDay = async (req, res) => {
  res.json({ day: await discussionService.getDay(req, req.validated.params.date) })
}

export const listAssignees = async (req, res) => {
  res.json({ members: await discussionService.listAssignees(req.orgId) })
}

export const listMembers = async (req, res) => {
  res.json({ members: await discussionService.listMembers(req.orgId) })
}

export const setScribe = async (req, res) => {
  res.json({ day: await discussionService.setScribe(req, req.validated.params.date, req.body.userId) })
}

export const addPoint = async (req, res) => {
  res.status(201).json({ day: await discussionService.addPoint(req, req.validated.params.date, req.body) })
}

export const updatePoint = async (req, res) => {
  res.json({ day: await discussionService.updatePoint(req, req.validated.params.id, req.body) })
}

export const deletePoint = async (req, res) => {
  res.json({ day: await discussionService.deletePoint(req, req.validated.params.id) })
}

export const sendSummary = async (req, res) => {
  res.json(await discussionService.sendSummary(req, req.validated.params.date))
}
