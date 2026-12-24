/**
 * The text of one address, or of a file, for a Document. No database: the
 * store keeps what this returns (collectDocument and supplyDocument in
 * store.mjs).
 *
 * Government sites refuse clients that do not look like a browser
 * (comune.milano.it answers 403 to a plain fetcher, 200 to a browser), so
 * every request goes out as one. Wikimedia's sites are the opposite: they
 * have an API, and refuse clients that pose as a browser (429), so there we
 * use the API and say what we are.
 */

import { extname } from 'node:path'
import { extractText, getDocumentProxy } from 'unpdf'

const BROWSER_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
  Accept: 'text/html,application/xhtml+xml,application/pdf;q=0.9,*/*;q=0.8',
  'Accept-Language': 'it-IT,it;q=0.9,en;q=0.8',
}

const API_HEADERS = { ...BROWSER_HEADERS, 'User-Agent': 'document-fetcher/1.0' }

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', egrave: 'è', eacute: 'é', agrave: 'à', ograve: 'ò', ugrave: 'ù', igrave: 'ì', euro: '€', laquo: '«', raquo: '»', rsquo: '’', lsquo: '‘', hellip: '…' }

const decode = (s) =>
  s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (whole, name) => ENTITIES[name.toLowerCase()] ?? whole)

// Without the null characters some PDFs and pages carry among good text:
// Postgres refuses them.
const withoutNulls = (s) => s.replaceAll('\0', '')

// Bytes read as plain text. A null character there means a binary file (an old
// .doc, an image): decoded, it is noise, not the text of a Document.
function plainText(bytes, name, contentType) {
  const text = new TextDecoder().decode(bytes)
  if (text.includes('\0')) throw new FetchFailed(`${name} is a binary file${contentType ? ` (${contentType})` : ''}: save it as text or PDF and supply that`)
  return text.trim()
}

/**
 * What a reader sees of an HTML page: no markup, scripts or styles, one line
 * per block, no blank lines. Two fetches of a page that differ only in markup
 * give the same text, which is what tells a changed page from an unchanged one.
 * @returns {{ title: string | undefined, text: string }}
 */
export function htmlToText(html) {
  const title = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1]
  const body = html
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style|noscript|template|svg|head)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<(br|\/p|\/div|\/li|\/tr|\/h[1-6]|\/section|\/article|\/nav|\/header|\/footer|\/ul|\/ol|\/table|\/dd|\/dt)\b[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
  const lines = withoutNulls(decode(body))
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
  return { title: title && withoutNulls(decode(title)).replace(/\s+/g, ' ').trim(), text: lines.join('\n') }
}

/** The text of a PDF, pages one after the other. */
export async function pdfToText(bytes) {
  const pdf = await getDocumentProxy(new Uint8Array(bytes))
  const { text } = await extractText(pdf, { mergePages: false })
  return text
    .map((page) => withoutNulls(page).trim())
    .filter(Boolean)
    .join('\n\n')
}

/**
 * An address that gave no page of its own: how it answered, in one line. The
 * command lines print the message alone (../db/command-line.mjs).
 */
export class FetchFailed extends Error {}

const siteOf = (u) => u.hostname.toLowerCase().replace(/^www\./, '')

// comune.milano.it has each news page at two addresses, .../-/<slug> and
// .../w/<slug>: the first redirects to the second.
const COMUNE = 'comune.milano.it'
const COMUNE_OLD_SITE = 'www2.comune.milano.it'
const NEWS = /\/(-|w)\//

// An address as a page: host without www, path without its trailing slash,
// and the query. Scheme and fragment do not make another page.
const pageOf = (address) => {
  const u = new URL(address)
  const site = siteOf(u)
  const path = site === COMUNE || site.endsWith(`.${COMUNE}`) ? u.pathname.replace('/-/', '/w/') : u.pathname
  return `${site}${path.replace(/\/+$/, '')}${u.search}`
}

const isWikimedia = (u) => /(^|\.)(wikipedia|wikidata|wikimedia)\.org$/.test(u.hostname.toLowerCase())

// The API address of a Wikipedia article: its HTML, infobox and tables
// included (the API's plain text drops them). null for anything else: a
// category too, whose members the API's HTML leaves out.
function wikipediaApi(url) {
  const u = new URL(url)
  const title = /^\/wiki\/(.+)$/.exec(u.pathname)?.[1]
  if (!/^[a-z-]+\.wikipedia\.org$/.test(u.hostname.toLowerCase()) || !title || u.search) return null
  if (/^(categoria|category|speciale|special):/i.test(decodeURIComponent(title))) return null
  return `${u.origin}/api/rest_v1/page/html/${encodeURIComponent(decodeURIComponent(title))}`
}

const pause = (seconds) => new Promise((resolve) => setTimeout(resolve, seconds * 1000))

// Ask Wikimedia, waiting as long as it says (else 5, then 15 seconds) when it
// answers 429, twice at most. A wait over a minute is not worth it.
async function askWikimedia(href, init, request, wait) {
  for (const fallback of [5, 15]) {
    const response = await request(href, init)
    if (response.status !== 429) return response
    const seconds = Number(response.headers.get('retry-after')) || fallback
    if (seconds > 60) return response
    await response.body?.cancel()
    await wait(seconds)
  }
  return request(href, init)
}

const MAX_REDIRECTS = 10

// Follow an address to where it answers, one redirect at a time. An https
// address stays on https within its site, as in a browser that knows the site
// is https only: comune.milano.it redirects moved pages to the http form of
// their new address, and answers every http address with its home page.
async function follow(url, request, wait = pause) {
  let at = new URL(url)
  for (let i = 0; i <= MAX_REDIRECTS; i++) {
    const answer = isWikimedia(at)
      ? askWikimedia(at.href, { headers: API_HEADERS, redirect: 'manual' }, request, wait)
      : request(at.href, { headers: BROWSER_HEADERS, redirect: 'manual' })
    const response = await answer.catch((error) => {
      throw new FetchFailed(`${at.href} did not answer: ${error.cause?.code ?? error.cause?.message ?? error.message}`, { cause: error })
    })
    const location = response.status >= 300 && response.status < 400 && response.headers.get('location')
    if (!location) return { response, at: at.href }
    await response.body?.cancel()
    const next = new URL(location, at)
    if (at.protocol === 'https:' && next.protocol === 'http:' && siteOf(next) === siteOf(at)) next.protocol = 'https:'
    at = next
  }
  throw new FetchFailed(`${url} redirects more than ${MAX_REDIRECTS} times`)
}

async function read({ response, at }) {
  const contentType = response.headers.get('content-type') ?? ''
  const bytes = Buffer.from(
    await response.arrayBuffer().catch((error) => {
      throw new FetchFailed(`${at} broke off while answering: ${error.cause?.code ?? error.message}`, { cause: error })
    })
  )
  if (/pdf/i.test(contentType) || /\.pdf($|\?)/i.test(at)) {
    return { type: 'pdf', text: await pdfToText(bytes) }
  }
  const body = new TextDecoder().decode(bytes)
  // Wikipedia's API keeps the source of each template in an attribute, with ">" in it.
  if (/html/i.test(contentType)) return { type: 'html', ...htmlToText(body.replace(/ data-(mw|parsoid)=("[^"]*"|'[^']*')/g, '')) }
  // One value per line and no \u escapes, so that a quote can be found in it.
  if (/json/i.test(contentType)) return { type: 'other', text: JSON.stringify(JSON.parse(body), null, 2) }
  return { type: 'other', text: plainText(bytes, at, contentType) }
}

// A missing page answered 200 all the same, told by its title: the Comune's
// old site says "404 Pagina non trovata".
const isMissingPage = (page) => page.type === 'html' && /^404\b/.test(page.title ?? '')

// The address on the Comune's old site of a news page the new one no longer
// has, when the old site still has it.
async function onOldSite(url, request) {
  const old = new URL(url)
  if (siteOf(old) !== COMUNE || !NEWS.test(old.pathname)) return null
  old.hostname = COMUNE_OLD_SITE
  const answer = await follow(old.href, request)
  const there = answer.response.ok && pageOf(answer.at) === pageOf(old.href) && !isMissingPage(await read(answer))
  return there ? old.href : null
}

/**
 * Fetch one address as a browser would and give its text.
 * Throws FetchFailed when the address does not answer with a page (any status
 * but 2xx, or a page titled "404 ..."), naming the status: the caller leaves
 * the Checklist entry unavailable, or gets the page another way. When a news
 * page gone from comune.milano.it is still on its old site, the message names
 * that address. Throws too when it redirects to another page (a moved or
 * removed page often leads to the home page), naming where it led: that text
 * is not this address's. A redirect that only changes the scheme, a leading
 * www or a trailing slash, or the Comune's /-/ to /w/, is followed.
 * A Wikipedia article is read through Wikipedia's API; a name that redirects
 * to another article gives that article, as on the site.
 * @param {typeof fetch} [request]  what fetches, for tests.
 * @param {(seconds: number) => Promise<void>} [wait]  for tests.
 * @returns {Promise<{ type: 'html'|'pdf'|'other', title?: string, text: string }>}
 */
export async function fetchText(url, request = fetch, wait = pause) {
  const api = wikipediaApi(url)
  const { response, at } = await follow(api ?? url, request, wait)
  if (response.status === 404) {
    const old = await onOldSite(url, request)
    if (old) throw new FetchFailed(`${url} answered 404, but the old site still has the page: collect ${old}`)
  }
  if (!response.ok) throw new FetchFailed(`${url} answered ${response.status} ${response.statusText}${api || pageOf(at) === pageOf(url) ? '' : ` (at ${at})`}`)
  const page = await read({ response, at })
  if (isMissingPage(page)) throw new FetchFailed(`${url} answered ${response.status} with a page titled "${page.title}": there is no such page`)
  if (!api && pageOf(at) !== pageOf(url)) {
    throw new FetchFailed(`${url} redirects to ${at}: collect that address if it is the place, or leave the entry unavailable`)
  }
  return page
}

/**
 * The text of a file obtained another way (a page saved or read through the
 * user's browser, a file the user supplies), by its extension: .html and .htm
 * as a page, .pdf as a PDF, anything else as text already.
 * @param {string} name  the file's name, for its extension.
 * @param {Buffer} bytes
 * @returns {Promise<{ type: 'html'|'pdf'|'other', title?: string, text: string }>}
 */
export async function textOfFile(name, bytes) {
  const extension = extname(name).toLowerCase()
  if (extension === '.pdf') return { type: 'pdf', text: await pdfToText(bytes) }
  if (extension === '.html' || extension === '.htm') return { type: 'html', ...htmlToText(bytes.toString('utf8')) }
  return { type: 'other', text: plainText(bytes, name) }
}
