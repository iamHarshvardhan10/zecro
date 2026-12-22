import * as crm from '../services/crm.service.js'

const id = (req) => req.validated.params.id
const noContent = (res) => res.status(204).end()

export const overview = async (req, res) => res.json(await crm.overview(req))
export const members = async (req, res) => res.json({ members: await crm.members(req) })

export const listClients = async (req, res) => res.json({ clients: await crm.listClients(req) })
export const getClient = async (req, res) => res.json({ client: await crm.getClient(req, id(req)) })
export const createClient = async (req, res) => res.status(201).json({ client: await crm.createClient(req, req.body) })
export const updateClient = async (req, res) => res.json({ client: await crm.updateClient(req, id(req), req.body) })
export const removeClient = async (req, res) => {
  await crm.removeClient(req, id(req))
  noContent(res)
}

export const addContact = async (req, res) => res.status(201).json({ client: await crm.addContact(req, id(req), req.body) })
export const updateContact = async (req, res) => res.json({ client: await crm.updateContact(req, id(req), req.body) })
export const removeContact = async (req, res) => res.json({ client: await crm.removeContact(req, id(req)) })

export const listDeals = async (req, res) => res.json({ deals: await crm.listDeals(req, req.validated.query) })
export const getDeal = async (req, res) => res.json({ deal: await crm.getDeal(req, id(req)) })
export const createDeal = async (req, res) => res.status(201).json(await crm.createDeal(req, req.body))
export const updateDeal = async (req, res) => res.json(await crm.updateDeal(req, id(req), req.body))
export const removeDeal = async (req, res) => {
  await crm.removeDeal(req, id(req))
  noContent(res)
}

export const listActivities = async (req, res) => res.json({ activities: await crm.listActivities(req, req.validated.query) })
export const createActivity = async (req, res) => res.status(201).json({ activity: await crm.createActivity(req, req.body) })
export const updateActivity = async (req, res) => res.json({ activity: await crm.updateActivity(req, id(req), req.body) })
export const removeActivity = async (req, res) => {
  await crm.removeActivity(req, id(req))
  noContent(res)
}
