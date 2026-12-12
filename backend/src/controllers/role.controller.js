import * as roleService from '../services/role.service.js'
import { PERMISSION_GROUPS } from '../config/permissions.js'

export const getPermissionCatalog = (req, res) => {
  res.json({ groups: PERMISSION_GROUPS })
}

export const listRoles = async (req, res) => {
  res.json({ roles: await roleService.listRoles(req.orgId) })
}

export const createRole = async (req, res) => {
  res.status(201).json({ role: await roleService.createRole(req, req.body) })
}

export const updateRole = async (req, res) => {
  res.json({ role: await roleService.updateRole(req, req.validated.params.id, req.body) })
}

export const deleteRole = async (req, res) => {
  await roleService.deleteRole(req, req.validated.params.id)
  res.status(204).end()
}
