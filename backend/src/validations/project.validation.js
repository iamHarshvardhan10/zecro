import { z } from 'zod'
import { optionalText } from './common.validation.js'

const isoDate = z.iso.date({ error: 'Invalid date, expected YYYY-MM-DD' })

export const projectSchema = z
  .object({
    name: z.string({ error: 'Give the project a name' }).trim().min(2, 'Give the project a name').max(150, 'Keep the name under 150 characters'),
    description: optionalText(5000),
    department: optionalText(100),
    // A CRM client, or a new client's name (added to the CRM).
    clientId: z.uuid({ error: 'Choose a client' }).nullish(),
    newClientName: optionalText(150),
    // The won deal this project came from (creating only).
    dealId: z.uuid({ error: 'Invalid deal' }).nullish(),
    leadId: z.uuid({ error: 'Choose a project lead from the team' }).nullish(),
    teamIds: z.array(z.uuid({ error: 'Invalid team member' })).max(100, 'At most 100 people on a project').default([]),
    status: z.enum(['planning', 'active', 'on_hold', 'completed'], { error: 'Choose a status' }).default('planning'),
    progress: z.coerce.number({ error: 'Progress is a number from 0 to 100' }).int().min(0).max(100).default(0),
    startDate: isoDate.nullish(),
    dueDate: isoDate.nullish(),
    accent: z.enum(['purple', 'blue', 'lime']).default('purple'),
  })
  .refine((v) => !v.startDate || !v.dueDate || v.startDate <= v.dueDate, {
    error: 'The due date must be on or after the start date',
    path: ['dueDate'],
  })
