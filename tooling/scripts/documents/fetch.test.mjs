/**
 * Fetching against a web server started here: no outside network, no database.
 */

import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { fetchText, textOfFile } from './fetch.mjs'
import { startSite, pdfOf, PAGE_TEXT } from './test-site.mjs'

let site

before(async () => {
  site = await startSite()
})

after(() => site.close())

test('a page that refuses plain fetchers is read as a browser would', async () => {
  const plain = await fetch(`${site.url}/area-c`)
  assert.equal(plain.status, 403)

  const page = await fetchText(`${site.url}/area-c`)
  assert.equal(page.type, 'html')
  assert.equal(page.title, 'Area C – Comune')
})

test('the text of a page is what a reader sees, without markup, scripts or styles', async () => {
  const { text } = await fetchText(`${site.url}/area-c`)
  assert.equal(text, PAGE_TEXT)
})

test('a PDF is stored as its text', async () => {
  const pdf = await fetchText(`${site.url}/bilancio.pdf`)
  assert.equal(pdf.type, 'pdf')
  assert.match(pdf.text, /Programma triennale delle opere pubbliche/)
})

// Postgres refuses the character U+0000 in a text.
test('null characters in the text of a PDF or a page are left out', async () => {
  const pdf = await textOfFile('piano.pdf', pdfOf('Piano\\000 Aria e Clima'))
  assert.equal(pdf.text, 'Piano Aria e Clima')
  const page = await textOfFile('piano.html', Buffer.from('<head><title>Pi\0ano</title></head><p>Aria\0 e&#0; Clima</p>'))
  assert.deepEqual([page.title, page.text], ['Piano', 'Aria e Clima'])
})

test('a binary file of a kind not read here is refused, not stored as text', async () => {
  const doc = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0, 0, 0x50, 0])
  const answer = () => Promise.resolve(new Response(doc, { headers: { 'content-type': 'application/msword' } }))
  await assert.rejects(fetchText('https://example.org/protocollo.doc', answer), /protocollo\.doc is a binary file \(application\/msword\)/)
  await assert.rejects(textOfFile('protocollo.doc', doc), /protocollo\.doc is a binary file/)
})

test('an address that does not answer with a page fails, saying how it answered', async () => {
  await assert.rejects(fetchText(`${site.url}/missing`), /404/)
})

test('an address that redirects to another page fails, naming where it led', async () => {
  // An old address that now leads to the home page is not that address's text.
  site.redirect('/celav', '/area-c')
  await assert.rejects(fetchText(`${site.url}/celav`), new RegExp(`redirects to ${site.url}/area-c`))
})

test('an address that redirects to itself, spelled otherwise, is read', async () => {
  site.redirect('/area-c/', '/area-c')
  const { text } = await fetchText(`${site.url}/area-c/`)
  assert.equal(text, PAGE_TEXT)
})

// The Comune's sites, played by the local one: each address is served from
// /<host><path> there. Like the real site, any http address leads to the home page.
const comune = (url, init) => {
  const u = new URL(url)
  if (u.protocol === 'http:') return Promise.resolve(new Response(null, { status: 301, headers: { location: 'https://www.comune.milano.it/' } }))
  return fetch(`${site.url}/${u.hostname}${u.pathname}`, init)
}
const NEW = 'https://www.comune.milano.it'
const OLD = 'https://www2.comune.milano.it'

test('a moved page is named at its new address, though the site redirects through http', async () => {
  site.serve('/www.comune.milano.it/', site.page)
  site.redirect('/www.comune.milano.it/aree-tematiche/pums', 'http://www.comune.milano.it/argomenti/pums')
  site.serve('/www.comune.milano.it/argomenti/pums', site.page)
  await assert.rejects(fetchText(`${NEW}/aree-tematiche/pums`, comune), {
    name: 'Error',
    message: new RegExp(`redirects to ${NEW}/argomenti/pums:`),
  })
})

test("the Comune's /-/ and /w/ news addresses are one page", async () => {
  site.redirect('/www.comune.milano.it/-/taxi', `${NEW}/w/taxi`)
  site.serve('/www.comune.milano.it/w/taxi', site.page)
  assert.equal((await fetchText(`${NEW}/-/taxi`, comune)).text, PAGE_TEXT)

  site.redirect('/www.comune.milano.it/-/rimossa', `${NEW}/`)
  await assert.rejects(fetchText(`${NEW}/-/rimossa`, comune), new RegExp(`redirects to ${NEW}/:`))
})

test('a news page gone from the Comune is named on its old site, when it is there', async () => {
  site.serve('/www2.comune.milano.it/w/stalli-rosa', site.page)
  await assert.rejects(fetchText(`${NEW}/w/stalli-rosa`, comune), new RegExp(`404.*collect ${OLD}/w/stalli-rosa$`))
  assert.equal((await fetchText(`${OLD}/w/stalli-rosa`, comune)).text, PAGE_TEXT)
})

test('a missing page answered 200 is not a page', async () => {
  site.serve('/www2.comune.milano.it/w/inventata', '<html><head><title>404 Pagina non trovata - Comune di Milano</title></head><body>Menu</body></html>')
  await assert.rejects(fetchText(`${OLD}/w/inventata`, comune), /there is no such page/)
  await assert.rejects(fetchText(`${NEW}/w/inventata`, comune), /answered 404 Not Found$/)
})

test('an address that does not answer at all fails, saying so', async () => {
  await assert.rejects(fetchText('http://127.0.0.1:1/'), /did not answer/)
})

// Wikipedia, answering each request with the next of `answers`.
const wikipedia = (...answers) => {
  const asked = []
  const request = async (url, { headers }) => {
    asked.push({ url, agent: headers['User-Agent'] })
    const { status = 200, body = '', ...rest } = answers.shift()
    return new Response(status === 307 ? null : body, { status, headers: { 'content-type': 'text/html', ...rest } })
  }
  return { asked, request }
}
const API = 'https://it.wikipedia.org/api/rest_v1/page/html'

test("a Wikipedia article is read through Wikipedia's API, saying what we are", async () => {
  const { asked, request } = wikipedia({
    body: `<html><head><title>Linea M5</title></head><body><table data-mw='{"wt":"<ref name=\\"a\\">x</ref>"}'><tr><td>Apertura</td><td>2013</td></tr></table></body></html>`,
  })
  const page = await fetchText('https://it.wikipedia.org/wiki/Linea_M5_(Milano)', request)
  assert.deepEqual(asked, [{ url: `${API}/Linea_M5_(Milano)`, agent: 'document-fetcher/1.0' }])
  assert.deepEqual(page, { type: 'html', title: 'Linea M5', text: 'Apertura 2013' })
})

test('a Wikipedia name that redirects gives the article it leads to; a category is read on the site', async () => {
  const renamed = wikipedia({ status: 307, location: '/w/rest.php/v1/page/ATM/html' }, { body: '<p>ATM</p>' })
  assert.equal((await fetchText('https://it.wikipedia.org/wiki/Atm_Milano', renamed.request)).text, 'ATM')
  const category = wikipedia({ body: '<p>Voci</p>' })
  await fetchText('https://it.wikipedia.org/wiki/Categoria:Trasporti_a_Milano', category.request)
  assert.equal(category.asked[0].url, 'https://it.wikipedia.org/wiki/Categoria:Trasporti_a_Milano')
})

test('when Wikipedia answers 429 it is asked again after the wait it names, twice at most', async () => {
  const waits = []
  const wait = async (seconds) => void waits.push(seconds)
  const busy = { status: 429 }
  const later = wikipedia({ ...busy, 'retry-after': '7' }, busy, { body: '<p>M5</p>' })
  assert.equal((await fetchText('https://it.wikipedia.org/wiki/M5', later.request, wait)).text, 'M5')
  assert.deepEqual(waits, [7, 15])
  await assert.rejects(fetchText('https://it.wikipedia.org/wiki/M5', wikipedia(busy, busy, busy).request, wait), /wiki\/M5 answered 429/)
})

test('the JSON of an API is stored one value per line, accents as written', async () => {
  const api = async () => new Response('{"nome":"Citt\\u00e0 Studi","anno":2024}', { headers: { 'content-type': 'application/json' } })
  assert.deepEqual(await fetchText('https://dati.example.org/api', api), { type: 'other', text: '{\n  "nome": "Città Studi",\n  "anno": 2024\n}' })
})

test('an address that breaks off while answering fails, saying so', async () => {
  const broken = async () => new Response(new ReadableStream({ start: (c) => c.error(new Error('terminated')) }))
  await assert.rejects(fetchText('https://example.org/', broken), /broke off while answering: terminated/)
})

test('a file read from disk gets its text the same way, by its kind', async () => {
  const html = await textOfFile('page.html', Buffer.from(site.page))
  assert.deepEqual(html, { type: 'html', title: 'Area C – Comune', text: PAGE_TEXT })
  const pdf = await textOfFile('bilancio.pdf', site.pdf)
  assert.equal(pdf.type, 'pdf')
  assert.match(pdf.text, /Programma triennale/)
  const plain = await textOfFile('copied.txt', Buffer.from('  Testo copiato dal browser\n'))
  assert.deepEqual(plain, { type: 'other', text: 'Testo copiato dal browser' })
})
