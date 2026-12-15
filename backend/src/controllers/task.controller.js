import * as taskService from '../services/task.service.js'

export const getDay = async (req, res) => {
  const { date, today } = req.validated.query
  res.json({ day: await taskService.getDay(req, date, { isToday: today }) })
}

export const listMembers = async (req, res) => {
  res.json({ members: await taskService.listMembers(req.orgId) })
}

export const createTask = async (req, res) => {
  res.status(201).json({ task: await taskService.createTask(req, req.body) })
}

export const updateTask = async (req, res) => {
  res.json({ task: await taskService.updateTask(req, req.validated.params.id, req.body) })
}

export const deleteTask = async (req, res) => {
  await taskService.deleteTask(req, req.validated.params.id)
  res.status(204).end()
}
