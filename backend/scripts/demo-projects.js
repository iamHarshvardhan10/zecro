// Adds sample projects to an organization so the Projects page has something to show,
// or removes them again. Samples are recognised by the marker at the end of their description.
//
//   node scripts/demo-projects.js            add samples to the first organization
//   node scripts/demo-projects.js --remove   delete the samples (real projects are untouched)

import prisma from '../src/libs/prisma.js'

const MARKER = '(Sample project)'
const DAY = 24 * 60 * 60 * 1000
const date = (offsetDays) => new Date(new Date(new Date().toISOString().slice(0, 10)).getTime() + offsetDays * DAY)

// [name, department, client, status, progress, start (days from today), due, accent, description]
const SAMPLES = [
  ['Acme website redesign', 'Design', 'Acme Studio', 'active', 65, -40, 25, 'purple', 'New look and page layouts for the marketing site.'],
  ['Brand identity refresh', 'Design', 'GreenLeaf Foods', 'planning', 10, 7, 60, 'lime', 'Logo, colours and brand guidelines.'],
  ['Mobile app UI kit', 'Design', 'PrintPilot', 'completed', 100, -90, -10, 'blue', 'Reusable components for the iOS and Android apps.'],
  ['Customer portal', 'Development', 'BuildFlow', 'active', 48, -60, 30, 'blue', 'Login, invoices and support tickets for BuildFlow customers.'],
  ['Inventory API integration', 'Development', 'Vertex Systems', 'active', 82, -75, -3, 'purple', 'Sync stock levels between Vertex ERP and the online store.'],
  ['E-commerce checkout', 'Development', 'Petal Market', 'on_hold', 30, -30, 45, 'lime', 'Faster checkout with saved cards. Paused until the client signs off the payment provider.'],
  ['CloudBridge migration', 'Development', 'CloudBridge', 'planning', 5, 14, 90, 'blue', 'Move hosting to the new cloud setup.'],
  ['SEO & content strategy', 'Digital', 'Horizon', 'active', 40, -20, 40, 'lime', 'Keyword research and a 3-month blog plan.'],
  ['Social media campaign', 'Digital', 'Pulse Health', 'active', 70, -15, 10, 'purple', 'Instagram and LinkedIn launch campaign.'],
  ['Google Ads setup', 'Digital', 'Acme Studio', 'completed', 100, -50, -20, 'blue', 'Search campaigns and conversion tracking.'],
  ['Internal tools cleanup', null, null, 'planning', 0, null, null, 'purple', 'Tidy up shared drives and project templates.'],
]

const remove = process.argv.includes('--remove')

const org = await prisma.organization.findFirst({ orderBy: { createdAt: 'asc' }, select: { id: true, name: true } })
if (!org) throw new Error('No organization found')

if (remove) {
  const { count } = await prisma.project.deleteMany({ where: { organizationId: org.id, description: { endsWith: MARKER } } })
  console.log(`Removed ${count} sample project${count === 1 ? '' : 's'} from ${org.name}.`)
} else {
  const existing = await prisma.project.count({ where: { organizationId: org.id, description: { endsWith: MARKER } } })
  if (existing) {
    console.log(`${org.name} already has ${existing} sample projects. Run with --remove first to recreate them.`)
  } else {
    const users = await prisma.user.findMany({ where: { organizationId: org.id, isActive: true }, select: { id: true }, orderBy: { createdAt: 'asc' } })
    for (const [i, [name, department, client, status, progress, start, due, accent, description]] of SAMPLES.entries()) {
      // Spread leads and teams over the members there are.
      const lead = users.length ? users[i % users.length] : null
      // Most projects get the whole team; every third one just its lead.
      const team = i % 3 === 2 ? (lead ? [lead] : []) : users
      await prisma.project.create({
        data: {
          organizationId: org.id,
          name,
          department,
          clientName: client,
          status,
          progress,
          startDate: start == null ? null : date(start),
          dueDate: due == null ? null : date(due),
          accent,
          description: `${description}\n\n${MARKER}`,
          leadId: lead?.id ?? null,
          team: { connect: team.map((u) => ({ id: u.id })) },
        },
      })
    }
    console.log(`Added ${SAMPLES.length} sample projects to ${org.name}. Remove them with: node scripts/demo-projects.js --remove`)
  }
}

await prisma.$disconnect()
