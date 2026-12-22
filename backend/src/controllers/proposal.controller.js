import * as proposals from '../services/proposal.service.js'

const id = (req) => req.validated.params.id
const token = (req) => req.validated.params.token
const noContent = (res) => res.status(204).end()

export const list = async (req, res) => res.json(await proposals.list(req))
export const options = async (req, res) => res.json(await proposals.options(req))
export const get = async (req, res) => res.json({ proposal: await proposals.get(req, id(req)) })
export const create = async (req, res) => res.status(201).json({ proposal: await proposals.create(req, req.body) })
export const update = async (req, res) => res.json({ proposal: await proposals.update(req, id(req), req.body) })
export const remove = async (req, res) => {
  await proposals.remove(req, id(req))
  noContent(res)
}
export const revise = async (req, res) => res.json({ proposal: await proposals.revise(req, id(req)) })
export const send = async (req, res) => res.json(await proposals.send(req, id(req), req.body))
export const markSent = async (req, res) => res.json({ proposal: await proposals.markSent(req, id(req)) })
export const outcome = async (req, res) => res.json({ proposal: await proposals.recordOutcome(req, id(req), req.body) })

export const getSettings = async (req, res) => res.json({ settings: await proposals.getSettings(req) })
export const updateSettings = async (req, res) => res.json({ settings: await proposals.updateSettings(req, req.body) })

export const listSections = async (req, res) => res.json({ sections: await proposals.listSections(req) })
export const createSection = async (req, res) => res.status(201).json({ section: await proposals.createSection(req, req.body) })
export const updateSection = async (req, res) => res.json({ section: await proposals.updateSection(req, id(req), req.body) })
export const removeSection = async (req, res) => {
  await proposals.removeSection(req, id(req))
  noContent(res)
}

// The client's link (no sign-in)
export const publicView = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  // ?preview=1 is the team looking at it: not counted as the client opening it.
  res.json(await proposals.publicView(token(req), { record: req.query.preview !== '1' }))
}
export const publicPdf = async (req, res) => {
  const file = await proposals.publicPdf(token(req))
  res.setHeader('Content-Type', file.contentType)
  res.setHeader('Content-Disposition', `attachment; filename="${file.filename}"`)
  res.setHeader('Cache-Control', 'no-store')
  res.send(file.content)
}
export const publicAccept = async (req, res) => res.json(await proposals.publicAccept(token(req), req.body, req.ip))
export const publicDecline = async (req, res) => res.json(await proposals.publicDecline(token(req), req.body))
