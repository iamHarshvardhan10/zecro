import HTMLtoDOCX from '@turbodocx/html-to-docx'
import puppeteer from 'puppeteer'
import { DEFAULT_PAGE, hasContent, pageDimensions } from '../utils/documentHtml.js'
import { fontFacesFor } from './documentFonts.service.js'

// Turns a document (sanitized HTML body / header / footer + page layout) into PDF and DOCX files.
//
// PDF: a shared headless Chrome prints the page. Each render gets its own incognito context with
// JavaScript off and every network request blocked (images and web fonts are embedded as data: URLs),
// so a document can't make the server fetch anything. The header and footer repeat on every page and
// may show page numbers.
//
// DOCX: html-to-docx with browserLayout, which keeps CSS spacing, table layout and page-number fields.
//
// DOCUMENT_CSS must stay in step with the editor's page styles (frontend/components/dashboard/modules/documents/editor/document.css).

export const DOCUMENT_CSS = `
.doc { font-family: Arial, 'Liberation Sans', Helvetica, sans-serif; font-size: 11pt; line-height: 1.5; color: #1a1a1a; overflow-wrap: break-word; }
.doc p { margin: 0 0 6pt; min-height: 1em; }
.doc h1, .doc h2, .doc h3, .doc h4 { font-weight: 700; line-height: 1.25; margin: 12pt 0 6pt; }
.doc h1 { font-size: 22pt; }
.doc h2 { font-size: 16pt; }
.doc h3 { font-size: 13pt; }
.doc h4 { font-size: 11pt; }
.doc > :first-child { margin-top: 0; }
.doc ul, .doc ol { margin: 0 0 6pt; padding-left: 22pt; }
.doc li > p { margin: 0; }
.doc blockquote { margin: 0 0 6pt; padding-left: 10pt; border-left: 3px solid #d0d0d0; color: #555; }
.doc hr { border: none; border-top: 1px solid #c8c8c8; margin: 8pt 0; }
.doc a { color: #1d4ed8; }
.doc img { max-width: 100%; height: auto; }
.doc table { border-collapse: collapse; width: 100%; table-layout: fixed; margin: 0 0 8pt; }
.doc td, .doc th { border: 1px solid #c8c8c8; padding: 4pt 6pt; vertical-align: top; }
.doc th { background-color: #f3f3f3; font-weight: 700; text-align: left; }
.doc td > p, .doc th > p { margin: 0; }
.doc tr { break-inside: avoid; }
.doc [data-type="page-break"] { break-after: page; page-break-after: always; height: 0; margin: 0; border: 0; }
`

const BASE_FONT = "Arial, 'Liberation Sans', Helvetica, sans-serif"

// ---------- Browser ----------

let browserPromise = null
const MAX_PARALLEL = 2
let running = 0
const queue = []

const getBrowser = async () => {
  if (browserPromise) {
    const browser = await browserPromise.catch(() => null)
    if (browser?.connected) return browser
  }
  browserPromise = puppeteer.launch({
    headless: 'shell',
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--font-render-hinting=none'],
  })
  const browser = await browserPromise
  browser.on('disconnected', () => {
    browserPromise = null
  })
  return browser
}

/** Runs fn with at most MAX_PARALLEL renders at once, so a burst of exports can't exhaust memory. */
const limited = async (fn) => {
  if (running >= MAX_PARALLEL) await new Promise((resolve) => queue.push(resolve))
  running++
  try {
    return await fn()
  } finally {
    running--
    queue.shift()?.()
  }
}

export const closeRenderer = async () => {
  const browser = await browserPromise?.catch(() => null)
  browserPromise = null
  await browser?.close().catch(() => {})
}

// ---------- PDF ----------

const mm = (n) => `${Math.max(0, Number(n) || 0)}mm`

const bodyHtml = (doc, fontFaces) => `<!DOCTYPE html>
<html><head><meta charset="utf-8" />
<style>
  ${fontFaces}
  html, body { margin: 0; padding: 0; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  ${DOCUMENT_CSS}
</style></head>
<body><div class="doc">${doc.content || '<p></p>'}</div></body></html>`

// Chrome's header/footer templates: page numbers go in <span class="pageNumber|totalPages">.
const headerFooterTemplate = (html, page, edge, fontFaces) => {
  if (!hasContent(html)) return '<span></span>'
  const withPageNumbers = html
    .replace(/<span data-field="page"[^>]*>.*?<\/span>/g, '<span class="pageNumber"></span>')
    .replace(/<span data-field="numpages"[^>]*>.*?<\/span>/g, '<span class="totalPages"></span>')
  const pad = edge === 'top' ? `padding-top:${mm(Math.min(page.margins.top / 2, 10))}` : `padding-bottom:${mm(Math.min(page.margins.bottom / 2, 10))}`
  return `<style>
    ${fontFaces}
    html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    ${DOCUMENT_CSS}
  </style>
  <div class="doc" style="width:100%;box-sizing:border-box;padding-left:${mm(page.margins.left)};padding-right:${mm(page.margins.right)};${pad};font-family:${BASE_FONT};font-size:11pt;">${withPageNumbers}</div>`
}

/** PDF of a document, as a Buffer. */
export const renderPdf = async (doc) => {
  const fontFaces = await fontFacesFor(doc.content, doc.header, doc.footer)
  return limited(async () => {
    const browser = await getBrowser()
    const context = await browser.createBrowserContext()
    try {
      const tab = await context.newPage()
      await tab.setJavaScriptEnabled(false)
      await tab.setRequestInterception(true)
      tab.on('request', (request) => {
        const url = request.url()
        if (url.startsWith('data:') || url === 'about:blank') request.continue()
        else request.abort()
      })
      await tab.setContent(bodyHtml(doc, fontFaces), { waitUntil: 'load', timeout: 20000 })

      const page = doc.page ?? DEFAULT_PAGE
      const { width, height } = pageDimensions(page)
      const header = hasContent(doc.header)
      const footer = hasContent(doc.footer)
      const pdf = await tab.pdf({
        width: mm(width),
        height: mm(height),
        margin: {
          top: mm(page.margins.top),
          right: mm(page.margins.right),
          bottom: mm(page.margins.bottom),
          left: mm(page.margins.left),
        },
        printBackground: true,
        displayHeaderFooter: header || footer,
        headerTemplate: headerFooterTemplate(doc.header, page, 'top', fontFaces),
        footerTemplate: headerFooterTemplate(doc.footer, page, 'bottom', fontFaces),
        timeout: 30000,
      })
      return Buffer.from(pdf)
    } finally {
      await context.close().catch(() => {})
    }
  })
}

// ---------- DOCX ----------

const TWIP_PER_MM = 1440 / 25.4
const twip = (millimetres) => Math.round(millimetres * TWIP_PER_MM)

// html-to-docx reads the styles on the elements, not a stylesheet: carry the editor's defaults
// (heading sizes, table borders) onto the elements that don't set their own.
const inlineDefaults = (html) =>
  html
    // Page-number fields: Word shows the cached text until it lays the page out, so cache a number.
    .replace(/<span data-field="(page|numpages)"([^>]*)>.*?<\/span>/g, '<span data-field="$1"$2>1</span>')
    .replace(/<td(?=[\s>])(?![^>]*border)([^>]*)>/g, (m, attrs) =>
      withStyle('td', attrs, 'border:1px solid #c8c8c8;padding:4pt 6pt;vertical-align:top'),
    )
    .replace(/<th(?=[\s>])(?![^>]*border)([^>]*)>/g, (m, attrs) =>
      withStyle('th', attrs, 'border:1px solid #c8c8c8;padding:4pt 6pt;vertical-align:top;background-color:#f3f3f3;font-weight:bold'),
    )

const withStyle = (tag, attrs, css) => {
  const match = /style="([^"]*)"/.exec(attrs)
  if (!match) return `<${tag}${attrs} style="${css}">`
  return `<${tag}${attrs.replace(match[0], `style="${css};${match[1]}"`)}>`
}

/** Word file of a document, as a Buffer. */
export const renderDocx = async (doc) => {
  const page = doc.page ?? DEFAULT_PAGE
  const { width, height } = pageDimensions(page)
  const header = hasContent(doc.header)
  const footer = hasContent(doc.footer)
  const result = await HTMLtoDOCX(
    `<!DOCTYPE html><html><body>${inlineDefaults(doc.content || '<p></p>')}</body></html>`,
    header ? inlineDefaults(doc.header) : null,
    {
      title: doc.title,
      orientation: page.orientation,
      pageSize: { width: twip(width), height: twip(height) },
      margins: {
        top: twip(page.margins.top),
        right: twip(page.margins.right),
        bottom: twip(page.margins.bottom),
        left: twip(page.margins.left),
        header: twip(Math.min(page.margins.top / 2, 10)),
        footer: twip(Math.min(page.margins.bottom / 2, 10)),
        gutter: 0,
      },
      header,
      footer,
      font: 'Arial',
      fontSize: 22, // half-points: 11pt
      browserLayout: true,
      table: { row: { cantSplit: true } },
      decodeUnicode: true,
    },
    footer ? inlineDefaults(doc.footer) : null,
  )
  return Buffer.isBuffer(result) ? result : Buffer.from(await result.arrayBuffer())
}
