/**
 * For tests: a web server on this machine standing in for a government site.
 * Like comune.milano.it it refuses whoever does not look like a browser.
 */

import { createServer } from 'node:http'

export const PAGE = `<!doctype html><html><head><title>Area C &ndash; Comune</title>
<style>p { color: red }</style><script>track("x < y")</script></head>
<body><nav>Menu</nav><h1>Area C</h1><p>Si paga per entrare<br>nella Cerchia dei&nbsp;Bastioni.</p></body></html>`

export const PAGE_TEXT = 'Menu\nArea C\nSi paga per entrare\nnella Cerchia dei Bastioni.'

/** A one-page PDF showing `line`, built by hand with a correct cross-reference table. */
export function pdfOf(line) {
  const stream = `BT /F1 12 Tf 72 720 Td (${line}) Tj ET`
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ]
  let body = '%PDF-1.4\n'
  const offsets = objects.map((object, i) => {
    const offset = body.length
    body += `${i + 1} 0 obj\n${object}\nendobj\n`
    return offset
  })
  const xref = body.length
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`
  body += offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')
  body += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`
  return Buffer.from(body, 'latin1')
}

/**
 * Start the site on a free port. Routes: /area-c (PAGE), /bilancio.pdf, /missing
 * (404), any path given to `serve`, and any path given to `redirect` (301).
 * @returns {Promise<{ url: string, page: string, pdf: Buffer,
 *   serve: (path: string, html: string) => void,
 *   redirect: (from: string, to: string) => void, close: () => void }>}
 */
export async function startSite() {
  const pdf = pdfOf('Programma triennale delle opere pubbliche 2025-2027')
  const pages = new Map([['/area-c', PAGE]])
  const redirects = new Map()
  const server = createServer((request, response) => {
    if (!/Mozilla/.test(request.headers['user-agent'] ?? '')) return response.writeHead(403).end('Forbidden')
    if (redirects.has(request.url)) return response.writeHead(301, { location: redirects.get(request.url) }).end()
    if (request.url === '/bilancio.pdf') return response.writeHead(200, { 'content-type': 'application/pdf' }).end(pdf)
    const page = pages.get(request.url)
    if (!page) return response.writeHead(404).end('Not found')
    response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(page)
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  return {
    url: `http://127.0.0.1:${server.address().port}`,
    page: PAGE,
    pdf,
    serve: (path, html) => pages.set(path, html),
    redirect: (from, to) => redirects.set(from, to),
    close: () => server.close(),
  }
}
