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

test('a file read from disk gets its text the same way, by its kind', async () => {
  const html = await textOfFile('page.html', Buffer.from(site.page))
  assert.deepEqual(html, { type: 'html', title: 'Area C – Comune', text: PAGE_TEXT })
  const pdf = await textOfFile('bilancio.pdf', site.pdf)
  assert.equal(pdf.type, 'pdf')
  assert.match(pdf.text, /Programma triennale/)
  const plain = await textOfFile('copied.txt', Buffer.from('  Testo copiato dal browser\n'))
  assert.deepEqual(plain, { type: 'other', text: 'Testo copiato dal browser' })
})
