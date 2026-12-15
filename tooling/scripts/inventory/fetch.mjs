/**
 * The text of one address, or of a file, for a Document. No database: the
 * store keeps what this returns (collectDocument and supplyDocument in
 * store.mjs).
 *
 * Government sites refuse clients that do not look like a browser
 * (comune.milano.it answers 403 to a plain fetcher, 200 to a browser), so
 * every request goes out as one.
 */

import { extname } from 'node:path'
import { extractText, getDocumentProxy } from 'unpdf'

const BROWSER_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
  Accept: 'text/html,application/xhtml+xml,application/pdf;q=0.9,*/*;q=0.8',
  'Accept-Language': 'it-IT,it;q=0.9,en;q=0.8',
}

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', egrave: 'è', eacute: 'é', agrave: 'à', ograve: 'ò', ugrave: 'ù', igrave: 'ì', euro: '€', laquo: '«', raquo: '»', rsquo: '’', lsquo: '‘', hellip: '…' }

const decode = (s) =>
  s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (whole, name) => ENTITIES[name.toLowerCase()] ?? whole)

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
  const lines = decode(body)
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
  return { title: title && decode(title).replace(/\s+/g, ' ').trim(), text: lines.join('\n') }
}

/** The text of a PDF, pages one after the other. */
export async function pdfToText(bytes) {
  const pdf = await getDocumentProxy(new Uint8Array(bytes))
  const { text } = await extractText(pdf, { mergePages: false })
  return text
    .map((page) => page.trim())
    .filter(Boolean)
    .join('\n\n')
}

// An address as a page: host without www, path without its trailing slash,
// and the query. Scheme and fragment do not make another page.
const pageOf = (address) => {
  const u = new URL(address)
  return `${u.hostname.toLowerCase().replace(/^www\./, '')}${u.pathname.replace(/\/+$/, '')}${u.search}`
}

/**
 * Fetch one address as a browser would and give its text.
 * Throws when the address does not answer with a page (any status but 2xx),
 * naming the status: the caller leaves the Checklist entry unavailable, or
 * gets the page another way. Throws too when it redirects to another page
 * (a moved or removed page often leads to the home page), naming where it
 * led: that text is not this address's. A redirect that only changes the
 * scheme, a leading www or a trailing slash is followed.
 * @returns {Promise<{ type: 'html'|'pdf'|'other', title?: string, text: string }>}
 */
export async function fetchText(url) {
  const response = await fetch(url, { headers: BROWSER_HEADERS, redirect: 'follow' })
  if (!response.ok) throw new Error(`${url} answered ${response.status} ${response.statusText}`)
  if (response.redirected && pageOf(response.url) !== pageOf(url)) {
    throw new Error(`${url} redirects to ${response.url}: collect that address if it is the place, or leave the entry unavailable`)
  }
  const contentType = response.headers.get('content-type') ?? ''
  if (/pdf/i.test(contentType) || /\.pdf($|\?)/i.test(url)) {
    return { type: 'pdf', text: await pdfToText(Buffer.from(await response.arrayBuffer())) }
  }
  const body = await response.text()
  if (/html/i.test(contentType)) return { type: 'html', ...htmlToText(body) }
  return { type: 'other', text: body.trim() }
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
  return { type: 'other', text: bytes.toString('utf8').trim() }
}
