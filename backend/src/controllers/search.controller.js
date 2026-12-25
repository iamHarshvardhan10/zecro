import * as searchService from '../services/search.service.js'

export const search = async (req, res) => res.json(await searchService.search(req, req.validated.query.q))
