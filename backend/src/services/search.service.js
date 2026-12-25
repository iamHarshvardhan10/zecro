import prisma from '../libs/prisma.js'
import { clientScope, dealScope } from './crm.service.js'
import { visibleTo as documentScope } from './document.service.js'
import * as hrService from './hr.service.js'
import { accessWhere as meetingScope } from './meet.service.js'
import { scope as proposalScope } from './proposal.service.js'

// The search box at the top of the dashboard.
//
// Each group needs the same permission as its module and shows only the records that module would
// show this member (their own CRM records without crm.all, no salary slips without payroll.view…).

const PER_GROUP = 5
const CANDIDATES = 25 // fetched per group, so names that start with the words can go first

const isoDate = (d) => (d ? d.toISOString().slice(0, 10) : null)
const joined = (...parts) => parts.filter(Boolean).join(' · ') || null
const rupees = (n) => `₹${Number(n).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`
const words = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1).replaceAll('_', ' ') : null)

const GROUPS = [
  {
    key: 'clients',
    label: 'Clients',
    permission: 'crm.view',
    find: (req, has, page) =>
      prisma.client.findMany({
        where: {
          AND: [
            { organizationId: req.orgId, ...clientScope(req) },
            { OR: [{ name: has }, { legalName: has }, { email: has }, { gstin: has }, { contacts: { some: { OR: [{ name: has }, { email: has }] } } }] },
          ],
        },
        select: { id: true, name: true, industry: true, city: true },
        ...page,
      }),
    row: (c) => ({ title: c.name, subtitle: joined(c.industry, c.city), href: `/dashboard/crm?tab=clients&client=${c.id}` }),
  },
  {
    key: 'deals',
    label: 'Deals',
    permission: 'crm.view',
    find: (req, has, page) =>
      prisma.lead.findMany({
        where: {
          AND: [
            { organizationId: req.orgId, ...dealScope(req) },
            { OR: [{ title: has }, { company: has }, { contact: has }, { contactEmail: has }, { client: { name: has } }] },
          ],
        },
        select: { id: true, title: true, company: true, stage: true, value: true, client: { select: { name: true } } },
        ...page,
      }),
    row: (d) => ({ title: d.title, subtitle: joined(d.client?.name ?? d.company, words(d.stage), rupees(d.value)), href: `/dashboard/crm?deal=${d.id}` }),
  },
  {
    key: 'proposals',
    label: 'Proposals',
    permission: 'proposals.view',
    find: (req, has, page) =>
      prisma.proposal.findMany({
        where: {
          AND: [
            { organizationId: req.orgId, ...proposalScope(req) },
            { OR: [{ number: has }, { title: has }, { recipientName: has }, { client: { name: has } }] },
          ],
        },
        select: { id: true, number: true, title: true, status: true, client: { select: { name: true } } },
        ...page,
      }),
    row: (p) => ({ title: `${p.number} ${p.title}`, subtitle: joined(p.client?.name, words(p.status)), href: `/dashboard/proposals?proposal=${p.id}` }),
  },
  {
    key: 'invoices',
    label: 'Invoices',
    permission: 'invoices.view',
    find: (req, has, page) =>
      prisma.invoice.findMany({
        where: { organizationId: req.orgId, OR: [{ number: has }, { title: has }, { client: { name: has } }] },
        select: { id: true, number: true, title: true, status: true, total: true, client: { select: { name: true } } },
        ...page,
      }),
    row: (i) => ({
      title: [i.number ?? 'Draft invoice', i.title].filter(Boolean).join(' '),
      subtitle: joined(i.client.name, i.number ? words(i.status) : null, rupees(i.total)),
      href: `/dashboard/invoices?invoice=${i.id}`,
    }),
  },
  {
    key: 'projects',
    label: 'Projects',
    permission: 'projects.view',
    find: (req, has, page) =>
      prisma.project.findMany({
        where: { organizationId: req.orgId, OR: [{ name: has }, { department: has }, { client: { name: has } }] },
        select: { id: true, name: true, status: true, department: true, client: { select: { name: true } } },
        ...page,
      }),
    row: (p) => ({ title: p.name, subtitle: joined(p.client?.name, p.department, words(p.status)), href: `/dashboard/projects?project=${p.id}` }),
  },
  {
    key: 'tasks',
    label: 'Tasks',
    permission: 'tasks.view',
    find: (req, has, page) =>
      prisma.task.findMany({
        where: { organizationId: req.orgId, OR: [{ title: has }, { project: { name: has } }] },
        select: { id: true, title: true, status: true, dueDate: true, assignee: { select: { name: true } }, project: { select: { name: true } } },
        ...page,
      }),
    row: (t, today) => {
      const due = isoDate(t.dueDate)
      // Unfinished work from earlier days sits on today's board.
      const day = !due || (t.status !== 'done' && due < today) ? today : due
      return { title: t.title, subtitle: joined(t.assignee?.name, t.project?.name, t.status === 'todo' ? 'To do' : words(t.status)), href: `/dashboard/tasks?date=${day}` }
    },
  },
  {
    key: 'people',
    label: 'Team',
    permission: null, // every member can open the team page
    find: (req, has, page) =>
      prisma.user.findMany({
        where: {
          organizationId: req.orgId,
          isActive: true,
          OR: [{ name: has }, { email: has }, { profile: { OR: [{ designation: has }, { department: has }] } }],
        },
        select: { id: true, name: true, email: true, profile: { select: { designation: true, department: true } } },
        ...page,
      }),
    row: (u) => ({ title: u.name, subtitle: joined(u.profile?.designation, u.profile?.department) ?? u.email, href: `/dashboard/team?member=${u.id}` }),
  },
  {
    key: 'documents',
    label: 'Documents',
    permission: 'documents.view',
    find: (req, has, page) =>
      prisma.document.findMany({
        where: { organizationId: req.orgId, ...documentScope(req), title: has },
        select: { id: true, title: true, category: true, status: true },
        ...page,
      }),
    row: (d) => ({ title: d.title, subtitle: joined(words(d.category), words(d.status)), href: `/dashboard/documents/${d.id}` }),
  },
  {
    key: 'inventory',
    label: 'Inventory',
    permission: 'inventory.view',
    find: (req, has, page) =>
      prisma.inventoryItem.findMany({
        where: { organizationId: req.orgId, archived: false, OR: [{ name: has }, { sku: has }, { category: has }] },
        select: { id: true, name: true, sku: true, category: true },
        ...page,
      }),
    row: (i) => ({ title: i.name, subtitle: joined(i.sku, i.category), href: `/dashboard/inventory?tab=items&item=${i.id}` }),
  },
  {
    key: 'meetings',
    label: 'Meetings',
    permission: null, // only meetings they're part of, unless they see all (meetings.all)
    find: (req, has, page) =>
      prisma.meeting.findMany({
        where: { AND: [meetingScope(req), { OR: [{ title: has }, { client: { name: has } }] }] },
        select: { id: true, title: true, status: true, scheduledStart: true, client: { select: { name: true } } },
        ...page,
      }),
    row: (m) => ({ title: m.title, subtitle: joined(m.client?.name, isoDate(m.scheduledStart), words(m.status)), href: `/dashboard/meet/${m.id}` }),
  },
]

/** What the member can see that matches `q`: groups with up to 5 results each, best names first. */
export const search = async (req, q) => {
  const today = await hrService.orgToday(req.orgId)
  // % and _ are wildcards in LIKE: look for them as typed.
  const has = { contains: q.replace(/[\\%_]/g, '\\$&'), mode: 'insensitive' }
  const needle = q.toLowerCase()
  const rank = (title) => {
    const t = title.toLowerCase()
    return t.startsWith(needle) ? 0 : t.includes(` ${needle}`) ? 1 : t.includes(needle) ? 2 : 3
  }
  const groups = await Promise.all(
    GROUPS.filter((g) => !g.permission || req.permissions.has(g.permission)).map(async (g) => {
      try {
        const rows = await g.find(req, has, { orderBy: { updatedAt: 'desc' }, take: CANDIDATES })
        const items = rows
          .map((r) => ({ id: r.id, ...g.row(r, today) }))
          .sort((a, b) => rank(a.title) - rank(b.title))
          .slice(0, PER_GROUP)
        return { key: g.key, label: g.label, items }
      } catch (err) {
        // One module failing doesn't empty the whole search.
        console.error(`[search] ${g.key} failed:`, err.message)
        return { key: g.key, label: g.label, items: [] }
      }
    }),
  )
  return { groups: groups.filter((g) => g.items.length) }
}
