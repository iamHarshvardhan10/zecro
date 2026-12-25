import * as holidayService from '../services/holiday.service.js'
import * as leaveService from '../services/leave.service.js'

export const listHolidays = async (req, res) => {
  res.json(await holidayService.list(req, req.validated.query.year ?? new Date().getUTCFullYear()))
}

export const addHolidays = async (req, res) => {
  res.status(201).json(await holidayService.add(req, req.body))
}

export const updateHoliday = async (req, res) => {
  res.json(await holidayService.update(req, req.validated.params.id, req.body))
}

export const removeHoliday = async (req, res) => {
  res.json(await holidayService.remove(req, req.validated.params.id))
}

export const getMine = async (req, res) => {
  res.json(await leaveService.getMine(req, req.validated.query.year))
}

export const apply = async (req, res) => {
  res.status(201).json(await leaveService.apply(req, req.body))
}

export const cancel = async (req, res) => {
  res.json({ request: await leaveService.cancel(req, req.validated.params.id) })
}

export const listRequests = async (req, res) => {
  res.json({ requests: await leaveService.listRequests(req, req.validated.query) })
}

export const review = async (req, res) => {
  res.json({ request: await leaveService.review(req, req.validated.params.id, req.body) })
}

export const listAllowances = async (req, res) => {
  res.json(await leaveService.listAllowances(req, req.validated.query.year))
}

export const setAllowance = async (req, res) => {
  res.json({ balance: await leaveService.setAllowance(req, req.validated.params.userId, req.body) })
}
