import env from '../../config/env.js'

// Shared email design, matching the app's UI (frontend/app/globals.css):
//   - Inter, near-black ink (#141414) on a warm off-white surface (#f4f4f2)
//   - white cards with a soft border and large radius, the "Zecroo" wordmark above them
//   - pastel accent chips (purple, lime, blue, pink…) like the status pills and calendar events
//   - black pill buttons like the app's primary buttons
// Everything is inline-styled tables so it renders in Gmail, Outlook and Apple Mail.

export const escapeHtml = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
export const multiline = (s) => escapeHtml(s).replace(/\r?\n/g, '<br />')

// ---------- Tokens ----------

export const COLORS = {
  ink: '#141414',
  inkMuted: '#5f5f5f',
  inkSubtle: '#9a9a9a',
  surface: '#f4f4f2',
  surfaceStrong: '#ebebe8',
  border: '#e8e8e5',
  white: '#ffffff',
}

/** Accent tones: soft background, strong edge, readable text. Same palette as the UI chips. */
export const TONES = {
  purple: { soft: '#efe1fd', edge: '#c48cf5', text: '#6b3fa0' },
  lime: { soft: '#f1fbcf', edge: '#d4f36b', text: '#55700a' },
  blue: { soft: '#e3efff', edge: '#8ab8f7', text: '#2f5f9e' },
  pink: { soft: '#fde8f4', edge: '#f6a8d8', text: '#9d2f72' },
  amber: { soft: '#fffbeb', edge: '#fbbf24', text: '#92400e' },
  slate: { soft: '#f1f5f9', edge: '#94a3b8', text: '#475569' },
  red: { soft: '#fef2f2', edge: '#f87171', text: '#b91c1c' },
}

// The page around the purple panel. PAGE_THEME picks one.
const PAGE_THEMES = {
  lavender: {
    bg: '#f3edfc',
    bgImage: 'linear-gradient(180deg,#f6f1fd 0%,#efe6fc 100%)',
    text: '#141414',
    muted: '#6b6578',
    footerBg: '#ffffff',
    footerBorder: '#e7dcf8',
    footerText: '#8f889c',
    navInverted: false,
  },
  ink: {
    bg: '#141414',
    bgImage: 'linear-gradient(180deg,#1c1a20 0%,#121212 100%)',
    text: '#ffffff',
    muted: '#a1a1a1',
    footerBg: '#1f1e22',
    footerBorder: '#2e2c33',
    footerText: '#8a8a8a',
    navInverted: true,
  },
}
export const PAGE_THEME = env.EMAIL_THEME === 'lavender' ? 'lavender' : 'ink'

const FONT = "Inter,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif"

// ---------- Pieces (each returns an HTML string) ----------

/** A small rounded chip, like the app's status pills. */
export const badge = (label, tone = 'purple') => {
  const t = TONES[tone] ?? TONES.purple
  return `<span style="display:inline-block;padding:4px 12px;border-radius:999px;background:${t.soft};color:${t.text};font-size:12px;font-weight:500;line-height:16px;">${escapeHtml(label)}</span>`
}

/** A white pill with a coloured dot, for the top of the purple panel (a tinted chip would vanish there). */
const heroBadge = (label, tone = 'purple') => {
  const t = TONES[tone] ?? TONES.purple
  return `<span style="display:inline-block;padding:5px 14px 5px 10px;border-radius:999px;background:${COLORS.white};color:${COLORS.ink};font-size:13px;font-weight:500;line-height:18px;box-shadow:0 4px 12px rgba(154,91,224,0.15);"><span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${t.edge};margin-right:8px;vertical-align:middle;position:relative;top:-1px;"></span>${escapeHtml(label)}</span>`
}

/** The home page's "→ Try for free" pill: black, with a white round arrow badge. */
export const button = ({ label, url }, size = 'md', inverted = false) => {
  const big = size === 'md'
  const fg = inverted ? COLORS.ink : COLORS.white
  const bg = inverted ? COLORS.white : COLORS.ink
  const dot = big ? 24 : 20
  return `<a href="${escapeHtml(url)}" style="display:inline-block;background:${bg};color:${fg};text-decoration:none;font-weight:500;font-size:${big ? 15 : 13}px;line-height:${dot}px;padding:${big ? '7px 20px 7px 7px' : '5px 14px 5px 5px'};border-radius:999px;white-space:nowrap;"><span style="display:inline-block;width:${dot}px;height:${dot}px;line-height:${dot}px;border-radius:50%;background:${fg};color:${bg};text-align:center;font-size:${big ? 14 : 12}px;margin-right:${big ? 10 : 8}px;vertical-align:top;">&rarr;</span>${escapeHtml(label)}</a>`
}

/** The home page's "Contact us" pill: soft grey, for a second action. */
export const secondaryButton = ({ label, url }) =>
  `<a href="${escapeHtml(url)}" style="display:inline-block;background:${COLORS.surface};color:${COLORS.ink};text-decoration:none;font-weight:500;font-size:15px;line-height:24px;padding:7px 20px;border-radius:999px;white-space:nowrap;">${escapeHtml(label)}</a>`

// ---------- Brand decorations (the floating shapes and mascot from the home page) ----------
// Gradients show in Apple Mail, iOS and Gmail; clients without gradient support get the flat colour.

const shape = (style) => `<span aria-hidden="true" style="display:inline-block;${style}"></span>`
const SHAPES = {
  orb: shape(
    'width:16px;height:16px;border-radius:50%;background-color:#8ab8f7;background-image:radial-gradient(circle at 30% 30%,#ffffff,#8ab8f7 60%,#5b8fe0);box-shadow:0 6px 14px rgba(91,143,224,0.35);',
  ),
  sphere: shape(
    'width:52px;height:52px;border-radius:50%;background-color:#f6a8d8;background-image:radial-gradient(circle at 30% 30%,#fde2f3,#f6a8d8 40%,#c48cf5 90%);box-shadow:0 10px 24px rgba(196,140,245,0.45);',
  ),
  diamond: shape(
    'width:18px;height:18px;border-radius:5px;background-color:#a8e070;background-image:linear-gradient(135deg,#d4f36b,#5ed17a);transform:rotate(45deg);box-shadow:0 6px 14px rgba(94,209,122,0.35);',
  ),
  pill: shape(
    'width:20px;height:32px;border-radius:999px;background-color:#c48cf5;background-image:radial-gradient(circle at 30% 25%,#f3e6ff,#c48cf5 60%,#9a5be0);box-shadow:0 8px 18px rgba(154,91,224,0.4);',
  ),
}
const mascot = () =>
  `<img src="${escapeHtml(`${env.CLIENT_URL}/email/mascot.png`)}" width="58" height="63" alt="" style="display:inline-block;border:0;outline:none;" />`

/** A coloured card with a thick left edge, like an event on the calendar. */
export const highlight = ({ title, subtitle, tone = 'purple' }) => {
  const t = TONES[tone] ?? TONES.purple
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:separate;">
              <tr><td style="background:${t.soft};border-left:4px solid ${t.edge};border-radius:12px;padding:14px 18px;">
                <p style="margin:0;font-size:16px;font-weight:500;line-height:24px;color:${COLORS.ink};">${escapeHtml(title)}</p>
                ${subtitle ? `<p style="margin:2px 0 0;font-size:13px;line-height:20px;color:${COLORS.inkMuted};">${escapeHtml(subtitle)}</p>` : ''}
              </td></tr>
            </table>`
}

/** Label/value rows on the surface colour, like the app's detail panels. */
export const details = (rows) =>
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${COLORS.surface};border-radius:14px;border-collapse:separate;">
              ${rows
                .map(
                  ([label, value], i) => `<tr>
                <td style="padding:12px 0 12px 18px;width:130px;font-size:13px;line-height:20px;color:${COLORS.inkSubtle};vertical-align:top;${i ? `border-top:1px solid ${COLORS.border};` : ''}">${escapeHtml(label)}</td>
                <td style="padding:12px 18px 12px 12px;font-size:14px;line-height:20px;color:${COLORS.ink};vertical-align:top;${i ? `border-top:1px solid ${COLORS.border};` : ''}">${escapeHtml(value)}</td>
              </tr>`,
                )
                .join('')}
            </table>`

/** Small stat tiles in a row, like the StatCards at the top of a page. */
export const stats = (items) =>
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:separate;border-spacing:8px 0;margin:0 -8px;">
              <tr>${items
                .map(
                  ([label, value]) => `
                <td style="background:${COLORS.surface};border-radius:14px;padding:12px 16px;vertical-align:top;">
                  <p style="margin:0;font-size:12px;line-height:16px;color:${COLORS.inkMuted};">${escapeHtml(label)}</p>
                  <p style="margin:4px 0 0;font-size:15px;font-weight:500;line-height:22px;color:${COLORS.ink};">${escapeHtml(value)}</p>
                </td>`,
                )
                .join('')}
              </tr>
            </table>`

const paragraph = (html, { size = 15, color = COLORS.inkMuted } = {}) =>
  `<p style="margin:0;font-size:${size}px;line-height:1.6;color:${color};">${html}</p>`


// ---------- Page ----------

/**
 * The whole email, in the style of the home page: the wordmark and a "→" pill on top, a soft
 * purple gradient panel with the floating shapes and the mascot around a centred heading, a white
 * card inside it holding the details, and the site-style footer card.
 *
 * @param organizationName shown in the footer
 * @param preheader        inbox preview text (hidden in the email)
 * @param badge            { label, tone } chip above the heading
 * @param heading          the title
 * @param intro            line under the heading (plain text)
 * @param highlight        { title, subtitle, tone } coloured card
 * @param stats            [[label, value]] tiles
 * @param rows             [[label, value]] detail rows
 * @param body             extra paragraph (plain text, line breaks kept)
 * @param bodyLabel        small heading above body, e.g. "Reason"
 * @param content          raw HTML block (already escaped), e.g. a list
 * @param button           { label, url } primary action
 * @param secondary        { label, url } second action
 * @param link             a URL to show in full under the buttons ("Or paste this link…")
 * @param signature        plain text sign-off
 * @param footer           small print in the footer card
 * @param brand            white-label: show this name (the organization) instead of the app's, with
 *                         no link into the app and no mascot, for people outside the organization
 */
export const layout = ({
  organizationName,
  preheader,
  badge: chip,
  heading,
  intro,
  highlight: card,
  stats: tiles,
  rows,
  body,
  bodyLabel,
  content,
  button: primary,
  secondary,
  link,
  signature,
  footer,
  brand,
}) => {
  const app = escapeHtml(brand ?? env.APP_NAME)
  const page = PAGE_THEMES[PAGE_THEME]
  const actions = [primary && button(primary), secondary && secondaryButton(secondary)].filter(Boolean).join('&nbsp;&nbsp;')
  const bodyHtml = body
    ? `${bodyLabel ? `<p style="margin:0 0 6px;font-size:12px;line-height:16px;color:${COLORS.inkSubtle};">${escapeHtml(bodyLabel)}</p>` : ''}${paragraph(multiline(body), { color: COLORS.ink })}`
    : ''

  // Blocks inside the white card, each spaced from the one before.
  const blocks = [
    card && highlight(card),
    tiles && stats(tiles),
    rows?.length && details(rows),
    bodyHtml,
    content,
    actions && `<div style="padding-top:8px;">${actions}</div>`,
    link &&
      paragraph(
        `Or paste this link into your browser:<br /><a href="${escapeHtml(link)}" style="color:${COLORS.ink};word-break:break-all;">${escapeHtml(link)}</a>`,
        { size: 13 },
      ),
    signature && paragraph(multiline(signature), { size: 14, color: COLORS.ink }),
  ].filter(Boolean)
  const inner = blocks
    .map((html, i) => `<tr><td style="padding:${i ? 16 : 0}px 0 0;">${html}</td></tr>`)
    .join('')

  return `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="color-scheme" content="light only" />
    <meta name="supported-color-schemes" content="light" />
    <title>${escapeHtml(heading)}</title>
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&display=swap" rel="stylesheet" />
    <style>
      @media (max-width: 520px) {
        .z-side { display: none !important; width: 0 !important; }
        .z-pad { padding-left: 16px !important; padding-right: 16px !important; }
        .z-h1 { font-size: 26px !important; }
      }
    </style>
  </head>
  <body style="margin:0;padding:0;background:${page.bg};font-family:${FONT};color:${COLORS.ink};-webkit-font-smoothing:antialiased;">
    ${preheader ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${escapeHtml(preheader)}</div>` : ''}
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:${page.bg};background-image:${page.bgImage};">
      <tr><td align="center" style="padding:24px 12px 32px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;">

          <!-- Top bar: wordmark + pill, like the site navbar -->
          <tr><td style="padding:0 6px 20px;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
              <td style="font-size:20px;font-weight:600;letter-spacing:-0.02em;color:${page.text};">${app}</td>
              <td align="right">${brand ? '' : button({ label: `Open ${env.APP_NAME}`, url: `${env.CLIENT_URL}/dashboard` }, 'sm', page.navInverted)}</td>
            </tr></table>
          </td></tr>

          <!-- Purple panel, like the product preview frame on the home page -->
          <tr><td style="background-color:#e6d1fc;background-image:linear-gradient(165deg,#f7f0ff 0%,#ead9fd 40%,#d3abf8 100%);border-radius:28px;padding:24px 20px 20px;" class="z-pad">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
              <tr>
                <td class="z-side" width="76" valign="top" align="left" style="padding-top:18px;">
                  ${brand ? '' : mascot()}
                  <div style="padding:34px 0 0 18px;">${SHAPES.diamond}</div>
                </td>
                <td align="center" valign="top" style="padding:0 8px 24px;">
                  <div style="padding-bottom:14px;">${SHAPES.orb}</div>
                  ${chip ? `<div style="padding-bottom:14px;">${heroBadge(chip.label, chip.tone)}</div>` : ''}
                  <h1 class="z-h1" style="margin:0;font-size:30px;font-weight:500;line-height:1.2;letter-spacing:-0.02em;color:${COLORS.ink};">${escapeHtml(heading)}</h1>
                  ${intro ? `<p style="margin:12px 0 0;font-size:15px;line-height:1.6;color:${COLORS.inkMuted};">${escapeHtml(intro)}</p>` : ''}
                </td>
                <td class="z-side" width="76" valign="top" align="right" style="padding-top:8px;">
                  ${SHAPES.sphere}
                  <div style="padding:30px 14px 0 0;">${SHAPES.pill}</div>
                </td>
              </tr>
              ${
                inner
                  ? `<tr><td colspan="3" style="background:${COLORS.white};border-radius:20px;padding:24px;box-shadow:0 12px 32px rgba(154,91,224,0.18);">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${inner}</table>
              </td></tr>`
                  : ''
              }
            </table>
          </td></tr>

          <!-- Footer card, like the site footer -->
          <tr><td style="padding-top:16px;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${page.footerBg};border:1px solid ${page.footerBorder};border-radius:24px;border-collapse:separate;">
              <tr><td style="padding:20px 24px;">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
                  <td valign="top" style="font-size:16px;font-weight:600;letter-spacing:-0.02em;color:${page.text === COLORS.white ? COLORS.white : COLORS.ink};">${app}</td>
                  <td align="right" valign="top" style="font-size:13px;color:${page.muted};">${brand ? '' : escapeHtml(organizationName ?? '')}</td>
                </tr></table>
                ${footer ? `<p style="margin:12px 0 0;font-size:12px;line-height:1.6;color:${page.footerText};">${escapeHtml(footer)}</p>` : ''}
              </td></tr>
            </table>
            <p style="margin:14px 6px 0;font-size:12px;color:${page.muted};">&copy; ${new Date().getFullYear()} ${app}. All rights reserved.</p>
          </td></tr>

        </table>
      </td></tr>
    </table>
  </body>
</html>`
}
