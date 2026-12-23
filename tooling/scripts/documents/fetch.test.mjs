/**
 * Fetching against a web server started here: no outside network, no database.
 */

import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { fetchText, textOfFile } from './fetch.mjs'
import { startSite, PAGE_TEXT } from './test-site.mjs'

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
