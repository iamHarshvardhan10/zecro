import crypto from 'node:crypto'

export const slugify = (text) =>
  text
    .toString()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || 'org'

// Slug that doesn't exist yet, e.g. "acme" or "acme-3f9a".
export const uniqueSlug = async (prisma, name) => {
  const base = slugify(name)
  if (!(await prisma.organization.findUnique({ where: { slug: base }, select: { id: true } }))) return base
  for (let i = 0; i < 5; i++) {
    const candidate = `${base}-${crypto.randomBytes(2).toString('hex')}`
    if (!(await prisma.organization.findUnique({ where: { slug: candidate }, select: { id: true } }))) {
      return candidate
    }
  }
  return `${base}-${crypto.randomBytes(4).toString('hex')}`
}
