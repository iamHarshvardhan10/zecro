import { z } from 'zod'
import { DOWNLOAD_KEYS, SECTION_KEYS } from '../services/reports.service.js'

const month = z.string().regex(/^20\d{2}-(0[1-9]|1[0-2])$/, 'Enter a month as YYYY-MM')

export const monthsQuery = z.object({ from: month.optional(), to: month.optional() })
export const sectionParam = z.object({ section: z.enum(SECTION_KEYS) })
export const downloadParam = z.object({ key: z.enum(DOWNLOAD_KEYS) })
