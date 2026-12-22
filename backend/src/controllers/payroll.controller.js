import * as payroll from '../services/payroll.service.js'

export const getSettings = async (req, res) => res.json({ settings: await payroll.getSettings(req) })
export const updateSettings = async (req, res) => res.json({ settings: await payroll.updateSettings(req, req.body) })

export const listSalaries = async (req, res) => res.json({ salaries: await payroll.listSalaries(req) })
export const setSalary = async (req, res) =>
  res.json({ salary: await payroll.setSalary(req, req.validated.params.userId, req.body) })

export const run = async (req, res) => res.json(await payroll.run(req, req.validated.query))
export const generate = async (req, res) => res.json(await payroll.generate(req, req.body))
export const send = async (req, res) => res.json(await payroll.send(req, req.validated.params.id, req.body))
export const remove = async (req, res) => {
  await payroll.remove(req, req.validated.params.id)
  res.status(204).end()
}

export const mine = async (req, res) => res.json({ payslips: await payroll.mine(req) })

export const download = (format) => async (req, res) => {
  const file = await payroll.exportFile(req, req.validated.params.id, format)
  res.setHeader('Content-Type', file.contentType)
  res.setHeader('Content-Disposition', `attachment; filename="${file.filename}"`)
  res.setHeader('Cache-Control', 'no-store')
  res.send(file.content)
}
