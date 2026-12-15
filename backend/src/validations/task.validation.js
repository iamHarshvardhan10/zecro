import { z } from 'zod'
import { optionalText } from './common.validation.js'

const isoDate = z.iso.date({ error: 'Invalid date, expected YYYY-MM-DD' })
const status = z.enum(['backlog', 'todo', 'in_progress', 'review', 'done'], { error: 'Invalid status' })
const priority = z.enum(['low', 'medium', 'high', 'urgent'], { error: 'Invalid priority' })

export const dayQuery = z.object({
  date: isoDate,
  // The page is showing the user's current day: unfinished tasks from earlier days move onto it first.
  today: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
})

const title = z
  .string({ error: 'Give the task a title' })
  .trim()
  .min(1, 'Give the task a title')
  .max(200, 'Keep the title under 200 characters')

const tagList = z.array(z.string().trim().min(1).max(30)).max(10, 'At most 10 tags')
const tags = tagList.default([])

export const createTaskSchema = z.object({
  title,
  description: optionalText(5000),
  date: isoDate,
  // Left out: the task is assigned to whoever creates it.
  assigneeId: z.uuid({ error: 'Invalid member' }).nullish(),
  status: status.default('todo'),
  priority: priority.default('medium'),
  tags,
})

// Every field optional; only those sent are changed.
export const updateTaskSchema = z
  .object({
    title,
    description: optionalText(5000),
    date: isoDate,
    assigneeId: z.uuid({ error: 'Invalid member' }),
    status,
    priority,
    tags: tagList,
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, { error: 'Nothing to update' })
