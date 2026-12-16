import * as scheduleService from '../services/schedule.service.js'

export const list = async (req, res) => {
  res.json({ events: await scheduleService.list(req, req.validated.query) })
}

export const upcoming = async (req, res) => {
  res.json(await scheduleService.upcoming(req, req.validated.query))
}

export const get = async (req, res) => {
  res.json({ event: await scheduleService.get(req, req.validated.params.id) })
}

export const create = async (req, res) => {
  res.status(201).json(await scheduleService.create(req, req.body))
}

export const update = async (req, res) => {
  res.json(await scheduleService.update(req, req.validated.params.id, req.body))
}

export const complete = async (req, res) => {
  res.json({ event: await scheduleService.complete(req, req.validated.params.id, req.body.completed) })
}

export const remove = async (req, res) => {
  res.json(await scheduleService.remove(req, req.validated.params.id, req.validated.query.notify))
}
