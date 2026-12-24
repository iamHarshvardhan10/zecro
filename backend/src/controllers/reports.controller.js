import * as reports from '../services/reports.service.js'

export const options = async (req, res) => res.json(reports.options(req))

export const section = async (req, res) => res.json(await reports.section(req, req.validated.params.section, req.validated.query))

export const download = async (req, res) => {
  const file = await reports.download(req, req.validated.params.key, req.validated.query)
  res.setHeader('Content-Type', 'text/csv; charset=utf-8')
  res.setHeader('Content-Disposition', `attachment; filename="${file.name}"`)
  res.setHeader('Cache-Control', 'private, no-store')
  res.send(file.content)
}
