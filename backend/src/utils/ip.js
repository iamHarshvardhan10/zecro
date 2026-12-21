import net from 'node:net'
import env from '../config/env.js'

// IP helpers for the attendance office-network check.

/** "::ffff:203.0.113.7" → "203.0.113.7"; strips an IPv6 zone ("fe80::1%eth0"); null if not an IP. */
export const normalizeIp = (value) => {
  if (!value) return null
  let ip = String(value).trim().toLowerCase()
  if (ip.startsWith('[') && ip.includes(']')) ip = ip.slice(1, ip.indexOf(']')) // "[2001:db8::1]:443"
  ip = ip.split('%')[0]
  if (ip.startsWith('::ffff:') && net.isIPv4(ip.slice(7))) ip = ip.slice(7)
  if (net.isIP(ip)) return ip
  // "203.0.113.7:51234" (some proxies add the port)
  const v4WithPort = /^(\d{1,3}(?:\.\d{1,3}){3}):\d+$/.exec(ip)
  return v4WithPort && net.isIPv4(v4WithPort[1]) ? v4WithPort[1] : null
}

/**
 * The member's public IP address as seen by the server.
 *
 * Never trusts what the browser could send itself: X-Forwarded-For is read only from the right,
 * skipping as many entries as there are trusted proxies (TRUST_PROXY_HOPS), and CLIENT_IP_HEADER
 * must be a header the edge proxy always overwrites. With neither set, the TCP peer is used.
 */
export const getClientIp = (req) => {
  if (env.CLIENT_IP_HEADER) {
    const fromHeader = normalizeIp(String(req.headers[env.CLIENT_IP_HEADER] ?? '').split(',')[0])
    if (fromHeader) return fromHeader
  }
  if (env.TRUST_PROXY_HOPS > 0) {
    const chain = String(req.headers['x-forwarded-for'] ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
    const entry = chain[chain.length - env.TRUST_PROXY_HOPS]
    const ip = normalizeIp(entry)
    if (ip) return ip
  }
  return normalizeIp(req.socket?.remoteAddress)
}

export const isLoopback = (ip) => ip === '::1' || (net.isIPv4(ip) && ip.startsWith('127.'))

// Addresses that only exist inside a local network (a router hands them to devices on the Wi-Fi).
// A server on the internet never sees them, so as office networks they usually never match.
const PRIVATE = new net.BlockList()
PRIVATE.addSubnet('10.0.0.0', 8, 'ipv4')
PRIVATE.addSubnet('172.16.0.0', 12, 'ipv4')
PRIVATE.addSubnet('192.168.0.0', 16, 'ipv4')
PRIVATE.addSubnet('169.254.0.0', 16, 'ipv4')
PRIVATE.addSubnet('100.64.0.0', 10, 'ipv4') // carrier-grade NAT
PRIVATE.addSubnet('fc00::', 7, 'ipv6')
PRIVATE.addSubnet('fe80::', 10, 'ipv6')

/** True for loopback and private (LAN) addresses or ranges, e.g. "192.168.1.38" or "10.0.0.0/16". */
export const isLocalAddress = (ipOrCidr) => {
  const ip = String(ipOrCidr).split('/')[0]
  if (isLoopback(ip)) return true
  try {
    return PRIVATE.check(ip, net.isIPv4(ip) ? 'ipv4' : 'ipv6')
  } catch {
    return false
  }
}

// Shortest prefixes accepted, so nobody allows "the whole internet" by mistake.
const MIN_PREFIX = { 4: 16, 6: 32 }
const MAX_PREFIX = { 4: 32, 6: 128 }

/**
 * Parses "203.0.113.7", "203.0.113.0/24" or "2001:db8::/48".
 * Returns { cidr, address, prefix, family } with cidr normalized, or { error }.
 */
export const parseCidr = (input) => {
  const [rawAddress, rawPrefix, extra] = String(input).trim().split('/')
  if (extra !== undefined) return { error: 'Enter one IP address or range, e.g. 203.0.113.7 or 203.0.113.0/24' }
  const address = normalizeIp(rawAddress)
  if (!address) return { error: 'Enter a valid IPv4 or IPv6 address, e.g. 203.0.113.7' }
  const family = net.isIPv4(address) ? 4 : 6
  const prefix = rawPrefix === undefined ? MAX_PREFIX[family] : Number(rawPrefix)
  if (!Number.isInteger(prefix) || !/^\d+$/.test(rawPrefix ?? String(prefix)) || prefix > MAX_PREFIX[family]) {
    return { error: `The range after "/" must be a number up to ${MAX_PREFIX[family]}` }
  }
  if (prefix < MIN_PREFIX[family]) {
    return {
      error: `That range is too wide. Use /${MIN_PREFIX[family]} or narrower (a single address is safest).`,
    }
  }
  // Store the network address, so "203.0.113.9/24" and "203.0.113.0/24" are the same entry.
  const network = family === 4 ? maskV4(address, prefix) : maskV6(address, prefix)
  return { cidr: `${network}/${prefix}`, address: network, prefix, family }
}

const maskV4 = (ip, prefix) => {
  const n = ip.split('.').reduce((acc, o) => (acc << 8n) | BigInt(o), 0n)
  const mask = prefix === 0 ? 0n : ((1n << 32n) - 1n) ^ ((1n << BigInt(32 - prefix)) - 1n)
  const masked = n & mask
  return [24n, 16n, 8n, 0n].map((s) => String((masked >> s) & 255n)).join('.')
}

const expandV6 = (ip) => {
  // Embedded IPv4 tail ("::ffff:1.2.3.4" forms are already turned into IPv4 by normalizeIp).
  let text = ip
  const v4 = /(\d{1,3}(?:\.\d{1,3}){3})$/.exec(text)
  if (v4) {
    const o = v4[1].split('.').map(Number)
    text = text.slice(0, -v4[1].length) + `${((o[0] << 8) | o[1]).toString(16)}:${((o[2] << 8) | o[3]).toString(16)}`
  }
  const [head, tail] = text.split('::')
  const h = head ? head.split(':') : []
  const t = tail !== undefined && tail ? tail.split(':') : []
  const fill = tail === undefined ? [] : Array(8 - h.length - t.length).fill('0')
  return [...h, ...fill, ...t].map((g) => BigInt(`0x${g || '0'}`))
}

const maskV6 = (ip, prefix) => {
  const n = expandV6(ip).reduce((acc, g) => (acc << 16n) | g, 0n)
  const mask = prefix === 0 ? 0n : ((1n << 128n) - 1n) ^ ((1n << BigInt(128 - prefix)) - 1n)
  const masked = n & mask
  const groups = []
  for (let s = 112n; s >= 0n; s -= 16n) groups.push(((masked >> s) & 0xffffn).toString(16))
  // Compress the longest run of zero groups, as in the standard IPv6 text form.
  let best = [-1, 0]
  for (let i = 0; i < 8; ) {
    if (groups[i] !== '0') { i += 1; continue }
    let j = i
    while (j < 8 && groups[j] === '0') j += 1
    if (j - i > best[1] && j - i > 1) best = [i, j - i]
    i = j
  }
  if (best[0] < 0) return groups.join(':')
  return `${groups.slice(0, best[0]).join(':')}::${groups.slice(best[0] + best[1]).join(':')}`
}

/** Display form: a single address without "/32" or "/128". */
export const displayCidr = (cidr) => cidr.replace(cidr.includes(':') ? /\/128$/ : /\/32$/, '')

/** The first network (from a list of { cidr }) that contains ip, or null. */
export const findMatchingNetwork = (ip, networks) => {
  if (!ip) return null
  const family = net.isIPv4(ip) ? 'ipv4' : 'ipv6'
  for (const network of networks) {
    const [address, prefix] = network.cidr.split('/')
    const list = new net.BlockList()
    try {
      list.addSubnet(address, Number(prefix), net.isIPv4(address) ? 'ipv4' : 'ipv6')
    } catch {
      continue
    }
    if (list.check(ip, family)) return network
  }
  return null
}
