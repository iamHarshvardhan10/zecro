import * as documentService from '../services/document.service.js'

// ---------- Templates ----------

export const listTemplates = async (req, res) => {
  res.json({ templates: await documentService.listTemplates(req, req.validated?.query ?? {}) })
}

export const getTemplate = async (req, res) => {
  res.json({ template: await documentService.getTemplate(req, req.validated.params.id) })
}

export const createTemplate = async (req, res) => {
  res.status(201).json({ template: await documentService.createTemplate(req, req.body) })
}

export const updateTemplate = async (req, res) => {
  res.json({ template: await documentService.updateTemplate(req, req.validated.params.id, req.body) })
}

export const duplicateTemplate = async (req, res) => {
  res.status(201).json({ template: await documentService.duplicateTemplate(req, req.validated.params.id) })
}

export const removeTemplate = async (req, res) => {
  await documentService.removeTemplate(req, req.validated.params.id)
  res.status(204).end()
}

// ---------- Documents ----------

export const listDocuments = async (req, res) => {
  res.json({ documents: await documentService.listDocuments(req, req.validated?.query ?? {}) })
}

export const getDocument = async (req, res) => {
  res.json({ document: await documentService.getDocument(req, req.validated.params.id) })
}

export const createDocument = async (req, res) => {
  res.status(201).json({ document: await documentService.createDocument(req, req.body) })
}

export const updateDocument = async (req, res) => {
  res.json({ document: await documentService.updateDocument(req, req.validated.params.id, req.body) })
}

export const duplicateDocument = async (req, res) => {
  res.status(201).json({ document: await documentService.duplicateDocument(req, req.validated.params.id) })
}

export const removeDocument = async (req, res) => {
  await documentService.removeDocument(req, req.validated.params.id)
  res.status(204).end()
}

export const send = async (req, res) => {
  res.json(await documentService.send(req, req.validated.params.id, req.body))
}

// ---------- Files ----------

/** GET …/:id/pdf or …/:id/docx: kind is "document" or "template". */
export const download = (kind, format) => async (req, res) => {
  const file = await documentService.exportFile(req, kind, req.validated.params.id, format)
  res.setHeader('Content-Type', file.contentType)
  res.setHeader('Content-Disposition', `attachment; filename="${file.filename}"`)
  res.setHeader('Cache-Control', 'no-store')
  res.send(file.content)
}
