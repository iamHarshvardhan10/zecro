import sanitizeHtml from 'sanitize-html'

// HTML of document templates and documents (body, header and footer), as written by the editor.
//
// Everything is sanitized on save with an allowlist: it is shown to other members in the editor and
// rendered to PDF by a headless browser, so no scripts, event handlers, iframes, forms or external
// resources may get through. Images are kept only as data: URLs (the editor embeds uploads that way),
// so rendering never fetches anything from the network.
//
// Fields: <span data-field="key" data-label="Label">[Label]</span>
//   - custom keys (client_name, salary…) are declared in the template's `fields` and filled in when a
//     document is created; the remaining ones stay visible in the text until someone fills them.
//   - "page" and "numpages" are the current page number and page count (header and footer only):
//     Chrome fills them in the PDF and html-to-docx turns them into real Word fields.

export const PAGE_FIELDS = ['page', 'numpages']
export const FIELD_KEY = /^[a-z][a-z0-9_]{0,39}(\.[a-z][a-z0-9_]{0,39})?$/

const length = String.raw`-?\d+(\.\d+)?(px|pt|em|rem|%|mm|cm|in)?`
const lengths = new RegExp(String.raw`^(auto|${length})(\s+(auto|${length})){0,3}$`, 'i')
const singleLength = new RegExp(String.raw`^(auto|${length})$`, 'i')
const color = /^(#[0-9a-f]{3,8}|rgba?\(\s*[\d.]+%?\s*,\s*[\d.]+%?\s*,\s*[\d.]+%?\s*(,\s*[\d.]+%?\s*)?\)|[a-z]{3,20})$/i
// Borders: width, style and colour only (no url(), no images).
const border = /^(?!.*url)[a-z0-9\s#().,%-]{1,80}$/i

const STYLES = {
  color: [color],
  'background-color': [color],
  'font-family': [/^[\w\s"',-]{1,120}$/],
  'font-size': [/^\d+(\.\d+)?(px|pt|em|rem|%)$/],
  'font-weight': [/^(normal|bold|bolder|lighter|[1-9]00)$/],
  'font-style': [/^(normal|italic|oblique)$/],
  'text-decoration': [/^[a-z\s-]{1,40}$/],
  'text-decoration-line': [/^[a-z\s-]{1,40}$/],
  'text-align': [/^(left|right|center|justify|start|end)$/],
  'text-indent': [singleLength],
  'line-height': [/^\d+(\.\d+)?(px|pt|em|%)?$/],
  'letter-spacing': [singleLength],
  'vertical-align': [/^(top|middle|bottom|baseline|sub|super)$/],
  'white-space': [/^(normal|nowrap|pre|pre-wrap|pre-line)$/],
  'list-style-type': [/^[a-z-]{1,30}$/],
  width: [singleLength],
  height: [singleLength],
  'min-width': [singleLength],
  'max-width': [singleLength],
  margin: [lengths],
  'margin-top': [singleLength],
  'margin-right': [singleLength],
  'margin-bottom': [singleLength],
  'margin-left': [singleLength],
  padding: [lengths],
  'padding-top': [singleLength],
  'padding-right': [singleLength],
  'padding-bottom': [singleLength],
  'padding-left': [singleLength],
  border: [border],
  'border-top': [border],
  'border-right': [border],
  'border-bottom': [border],
  'border-left': [border],
  'border-color': [border],
  'border-style': [border],
  'border-width': [border],
  'border-collapse': [/^(collapse|separate)$/],
  'table-layout': [/^(auto|fixed)$/],
  'page-break-before': [/^(auto|always|avoid)$/],
  'page-break-after': [/^(auto|always|avoid)$/],
  'break-before': [/^(auto|page|avoid)$/],
  'break-after': [/^(auto|page|avoid)$/],
}

const IMAGE_DATA_URL = /^data:image\/(png|jpe?g|gif|webp|bmp|svg\+xml);base64,[a-z0-9+/=\s]+$/i

const OPTIONS = {
  allowedTags: [
    'p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'strong', 'b', 'em', 'i', 'u', 's', 'del', 'sub', 'sup',
    'span', 'a', 'br', 'hr', 'ul', 'ol', 'li', 'blockquote', 'mark', 'code', 'pre', 'div', 'img',
    'table', 'colgroup', 'col', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td',
  ],
  allowedAttributes: {
    '*': ['style'],
    a: ['href', 'target', 'rel'],
    img: ['src', 'alt', 'width', 'height'],
    span: ['data-field', 'data-label'],
    div: ['data-type'],
    ol: ['start', 'type'],
    td: ['colspan', 'rowspan', 'colwidth'],
    th: ['colspan', 'rowspan', 'colwidth'],
    col: ['span', 'width'],
    mark: ['data-color'],
    table: ['data-no-spacing-after'],
  },
  allowedStyles: { '*': STYLES },
  allowedSchemes: ['http', 'https', 'mailto', 'tel'],
  allowedSchemesByTag: { img: ['data'] },
  allowProtocolRelative: false,
  disallowedTagsMode: 'discard',
  transformTags: {
    a: (tagName, attribs) => ({
      tagName,
      attribs: { ...attribs, target: '_blank', rel: 'noopener noreferrer' },
    }),
  },
  exclusiveFilter: (frame) =>
    // Only embedded raster/vector images; nothing that would be fetched from elsewhere.
    (frame.tag === 'img' && !IMAGE_DATA_URL.test(frame.attribs.src ?? '')) ||
    // A field marker with a malformed key is dropped.
    (frame.tag === 'span' && 'data-field' in frame.attribs && !FIELD_KEY.test(frame.attribs['data-field'])),
}

/** Cleans editor HTML for storage. */
export const sanitizeDocumentHtml = (html) => sanitizeHtml(html ?? '', OPTIONS).trim()

// ---------- Page layout ----------

// Paper sizes in millimetres (portrait).
export const PAPER_SIZES = {
  A4: { width: 210, height: 297 },
  Letter: { width: 215.9, height: 279.4 },
  Legal: { width: 215.9, height: 355.6 },
}

export const DEFAULT_PAGE = {
  size: 'A4',
  orientation: 'portrait',
  margins: { top: 20, right: 20, bottom: 20, left: 20 },
}

/** { width, height } of the page in mm, after orientation. */
export const pageDimensions = (page) => {
  const paper = PAPER_SIZES[page.size] ?? PAPER_SIZES.A4
  return page.orientation === 'landscape' ? { width: paper.height, height: paper.width } : paper
}

/** Whether the HTML has anything other than empty paragraphs. */
export const hasContent = (html) =>
  Boolean(html) && (/<(img|table|hr)\b/i.test(html) || sanitizeHtml(html, { allowedTags: [] }).trim() !== '')

// ---------- Filling fields on the server (payroll) ----------

const escapeText = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])

// A paragraph holding nothing but one field (possibly inside bold/italic/span marks).
const MARK = '(?:strong|b|em|i|u|s|span)'
const BLOCK_FIELD = new RegExp(
  String.raw`<p\b[^>]*>\s*(?:<${MARK}\b(?![^>]*data-field)[^>]*>\s*)*<span data-field="([^"]+)"[^>]*>[^<]*<\/span>(?:\s*<\/${MARK}>)*\s*<\/p>`,
  'g',
)
const INLINE_FIELD = /<span data-field="([^"]+)"[^>]*>[^<]*<\/span>/g

/**
 * Fills fields in sanitized editor HTML.
 *   values: key → plain text (line breaks kept; "" removes the field). Keys not given stay as fields.
 *   blocks: key → HTML that replaces the whole paragraph the field stands alone in (e.g. a table);
 *           elsewhere such a field is removed.
 */
export const fillFields = (html, values, blocks = {}) => {
  if (!html || !html.includes('data-field')) return html
  const out = html
    .replace(BLOCK_FIELD, (match, key) => (key in blocks ? blocks[key] : match))
    .replace(INLINE_FIELD, (match, key) => {
      if (key in blocks) return ''
      if (!(key in values)) return match
      return escapeText(values[key] ?? '').replace(/\r?\n/g, '<br />')
    })
  return sanitizeDocumentHtml(out)
}
