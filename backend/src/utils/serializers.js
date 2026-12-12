// Shape DB rows into API responses (never leak password hashes / token hashes).

export const serializePlan = (plan) =>
  plan && {
    id: plan.id,
    code: plan.code,
    name: plan.name,
    description: plan.description,
    priceMonthly: Number(plan.priceMonthly),
    currency: plan.currency,
    maxMembers: plan.maxMembers,
    features: plan.features,
  }

export const serializeRole = (role, extra = {}) =>
  role && {
    id: role.id,
    name: role.name,
    description: role.description,
    permissions: role.permissions,
    isSystem: role.isSystem,
    ...extra,
  }

export const serializeOrganization = (org) =>
  org && {
    id: org.id,
    name: org.name,
    slug: org.slug,
    industry: org.industry,
    size: org.size,
    country: org.country,
    phone: org.phone,
    website: org.website,
    address: org.address,
    subscriptionStatus: org.subscriptionStatus,
    currentPeriodEnd: org.currentPeriodEnd,
    createdAt: org.createdAt,
    plan: org.plan ? serializePlan(org.plan) : undefined,
  }

export const serializeMember = (user) =>
  user && {
    id: user.id,
    name: user.name,
    email: user.email,
    isActive: user.isActive,
    lastLoginAt: user.lastLoginAt,
    createdAt: user.createdAt,
    role: user.role ? { id: user.role.id, name: user.role.name, isSystem: user.role.isSystem } : undefined,
  }

export const serializeInvitation = (inv) => {
  if (!inv) return inv
  const expired = inv.status === 'pending' && inv.expiresAt < new Date()
  return {
    id: inv.id,
    email: inv.email,
    status: expired ? 'expired' : inv.status,
    expiresAt: inv.expiresAt,
    createdAt: inv.createdAt,
    role: inv.role ? { id: inv.role.id, name: inv.role.name } : undefined,
    invitedBy: inv.invitedBy ? { id: inv.invitedBy.id, name: inv.invitedBy.name } : null,
  }
}
