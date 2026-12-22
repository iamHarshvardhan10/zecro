import * as projectService from '../services/project.service.js'

export const list = async (req, res) => {
  res.json(await projectService.list(req))
}

export const members = async (req, res) => {
  res.json({ members: await projectService.members(req) })
}

export const clients = async (req, res) => {
  res.json({ clients: await projectService.clients(req) })
}

export const create = async (req, res) => {
  res.status(201).json({ project: await projectService.create(req, req.body) })
}

export const update = async (req, res) => {
  res.json({ project: await projectService.update(req, req.validated.params.id, req.body) })
}

export const remove = async (req, res) => {
  await projectService.remove(req, req.validated.params.id)
  res.status(204).end()
}
