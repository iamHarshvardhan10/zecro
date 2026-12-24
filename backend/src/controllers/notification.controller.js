import * as notifications from '../services/notification.service.js'

const noContent = (res) => res.status(204).end()

export const list = async (req, res) => res.json(await notifications.list(req))
export const markRead = async (req, res) => {
  await notifications.markRead(req, req.body)
  noContent(res)
}
export const getSettings = async (req, res) => res.json({ settings: await notifications.getSettings(req) })
export const updateSettings = async (req, res) => res.json({ settings: await notifications.updateSettings(req, req.body) })
export const subscribe = async (req, res) => {
  await notifications.subscribe(req, req.body)
  noContent(res)
}
export const unsubscribe = async (req, res) => {
  await notifications.unsubscribe(req, req.body)
  noContent(res)
}
export const test = async (req, res) => res.json(await notifications.sendTest(req))
