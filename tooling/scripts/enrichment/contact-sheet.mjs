/**
 * Draws the contact sheet of a Pass's icon Edits (approval.mjs, iconSheet:
 * JSON on stdin) into an HTML file, the path given as the only argument, with
 * the app's own icon component rendered to static markup. Run with tsx
 * (approval.mjs, writeIconSheet), which compiles the component; React is the
 * app's, so it is loaded from there.
 */

import { createRequire } from 'node:module'
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { ProvisionIconSheet } from '../../../app/src/components/provisions/provision-icon-sheet.tsx'

const app = createRequire(fileURLToPath(new URL('../../../app/package.json', import.meta.url)))
const { createElement } = app('react')
const { renderToStaticMarkup } = app('react-dom/server')

const sheet = JSON.parse(readFileSync(0, 'utf8'))
// The logo files, where the app serves them from.
const logoBase = pathToFileURL(fileURLToPath(new URL('../../../app/public/icons/logos/', import.meta.url))).href

const body = renderToStaticMarkup(createElement(ProvisionIconSheet, { ...sheet, logoBase }))
const escape = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
writeFileSync(
  process.argv[2],
  `<!doctype html><html><head><meta charset="utf-8"><title>${escape(sheet.title)}</title></head><body style="margin:0">${body}</body></html>\n`
)
