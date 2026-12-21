import * as attendanceService from '../services/attendance.service.js'

export const getMine = async (req, res) => {
  res.json(await attendanceService.getMine(req, req.validated.query.month))
}

export const checkIn = async (req, res) => {
  res.status(201).json({ record: await attendanceService.checkIn(req) })
}

export const checkOut = async (req, res) => {
  res.json({ record: await attendanceService.checkOut(req) })
}

export const teamDay = async (req, res) => {
  res.json(await attendanceService.teamDay(req, req.validated.query.date))
}

export const getNetworks = async (req, res) => {
  res.json(await attendanceService.getNetworks(req))
}

export const addNetwork = async (req, res) => {
  res.status(201).json({ network: await attendanceService.addNetwork(req, req.body) })
}

export const removeNetwork = async (req, res) => {
  await attendanceService.removeNetwork(req, req.validated.params.id)
  res.status(204).end()
}

export const updateSettings = async (req, res) => {
  res.json(await attendanceService.updateSettings(req, req.body))
}
