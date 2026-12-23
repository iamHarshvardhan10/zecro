import * as overviewService from '../services/overview.service.js'

export const overview = async (req, res) => res.json(await overviewService.overview(req))
