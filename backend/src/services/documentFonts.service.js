// Web fonts for rendered documents.
//
// The editor offers a few Google Fonts (frontend/components/dashboard/modules/documents/editor/fonts.ts). For a PDF,
// the families a document uses are downloaded once, kept in memory and embedded as data: URLs, so
// the headless browser never goes to the network (and the header/footer, which can't load anything,
// get them too). Only the latin and latin-ext subsets are kept (latin-ext has the ₹ sign).
// If Google Fonts can't be reached the document falls back to a similar installed font.

export const WEB_FONTS = [
  'Inter',
  'Roboto',
  'Open Sans',
  'Lato',
  'Montserrat',
  'Poppins',
  'Merriweather',
  'Playfair Display',
  'Roboto Mono',
]

// Ask like a current browser so Google serves woff2 (much smaller than ttf).
const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36'
const RETRY_AFTER_MS = 5 * 60 * 1000

const cache = new Map() // family → { css, at } | { promise }

const fetchWithTimeout = async (url, ms = 8000) => {
  const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(ms) })
  if (!res.ok) throw new Error(`${res.status} for ${url}`)
  return res
}

const loadFamily = async (family) => {
  const spec = `${family.replace(/ /g, '+')}:ital,wght@0,400;0,700;1,400;1,700`
  const css = await (await fetchWithTimeout(`https://fonts.googleapis.com/css2?family=${spec}&display=block`)).text()

  // The CSS is a list of "/* subset */ @font-face { … src: url(…) … }" blocks.
  const blocks = [...css.matchAll(/\/\*\s*([\w-]+)\s*\*\/\s*(@font-face\s*{[^}]*})/g)]
    .filter(([, subset]) => subset === 'latin' || subset === 'latin-ext')
    .map(([, , block]) => block)

  const embedded = await Promise.all(
    blocks.map(async (block) => {
      const url = /url\((https:\/\/fonts\.gstatic\.com\/[^)]+)\)/.exec(block)?.[1]
      if (!url) return ''
      const data = Buffer.from(await (await fetchWithTimeout(url)).arrayBuffer()).toString('base64')
      return block.replace(url, `data:font/woff2;base64,${data}`)
    }),
  )
  return embedded.join('\n')
}

const familyCss = (family) => {
  const hit = cache.get(family)
  if (hit?.promise) return hit.promise
  if (hit && (hit.css || Date.now() - hit.at < RETRY_AFTER_MS)) return Promise.resolve(hit.css)

  const promise = loadFamily(family).then(
    (css) => {
      cache.set(family, { css, at: Date.now() })
      return css
    },
    (err) => {
      console.warn(`[documents] Could not load the "${family}" font: ${err.message}`)
      cache.set(family, { css: '', at: Date.now() })
      return ''
    },
  )
  cache.set(family, { promise })
  return promise
}

/** @font-face rules (with embedded font files) for the web fonts used in the given HTML. */
export const fontFacesFor = async (...htmls) => {
  const html = htmls.join(' ').toLowerCase()
  const used = WEB_FONTS.filter((family) => html.includes(family.toLowerCase()))
  return (await Promise.all(used.map(familyCss))).join('\n')
}
