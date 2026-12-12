import prisma from '../src/libs/prisma.js'

// Subscription plans. Safe to re-run: existing plans are updated in place.
const PLANS = [
  {
    code: 'free',
    name: 'Free',
    description: 'For small teams getting started.',
    priceMonthly: 0,
    maxMembers: 5,
    sortOrder: 1,
    features: ['Up to 5 members', 'All modules', 'Custom roles & permissions', 'Email support'],
  },
  {
    code: 'pro',
    name: 'Pro',
    description: 'For growing businesses that need more seats.',
    priceMonthly: 999,
    maxMembers: 25,
    sortOrder: 2,
    features: ['Up to 25 members', 'Everything in Free', 'Priority support'],
  },
  {
    code: 'business',
    name: 'Business',
    description: 'For larger organizations with no limits.',
    priceMonthly: 2999,
    maxMembers: null,
    sortOrder: 3,
    features: ['Unlimited members', 'Everything in Pro', 'Dedicated account manager'],
  },
]

async function main() {
  for (const plan of PLANS) {
    await prisma.plan.upsert({ where: { code: plan.code }, update: plan, create: plan })
  }
  console.log(`Seeded ${PLANS.length} plans`)
}

main()
  .catch((err) => {
    console.error(err)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
