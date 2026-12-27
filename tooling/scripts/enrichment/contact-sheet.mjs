/**
 * Draws what a Pass proposes to show (approval.mjs, iconSheet and
 * artifactSheet: JSON on stdin) into an HTML file, with the app's own
 * components rendered to static markup. Arguments: which sheet (icons or
 * artifacts), and the file's path. Run with tsx (approval.mjs, drawSheet),
 * which compiles the components; React is the app's, so it is loaded from there.
 */

import { createRequire } from 'node:module'
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { ProvisionIconSheet } from '../../../app/src/components/provisions/provision-icon-sheet.tsx'
import { ArtifactSheet } from '../../../app/src/components/custom-ui/artifact-sheet.tsx'

const path = (relative) => fileURLToPath(new URL(`../../../app/${relative}`, import.meta.url))
const app = createRequire(path('package.json'))
const { createElement } = app('react')
const { renderToStaticMarkup } = app('react-dom/server')

const SHEETS = {
  // The logo files, where the app serves them from.
  icons: (sheet) => createElement(ProvisionIconSheet, { ...sheet, logoBase: pathToFileURL(path('public/icons/logos/')).href }),
  // Worded as on the pages, in the Entity's language when the app speaks it.
  artifacts: (sheet) => {
    const locale = sheet.locale.startsWith('it') ? 'it' : 'en'
    const { artifacts: labels, recordSources } = JSON.parse(readFileSync(path(`messages/${locale}.json`), 'utf8'))
    return createElement(ArtifactSheet, { ...sheet, locale, labels: { ...labels, untitled: recordSources.untitled } })
  },
}

const [kind, file] = process.argv.slice(2)
const sheet = JSON.parse(readFileSync(0, 'utf8'))
const body = renderToStaticMarkup(SHEETS[kind](sheet))
const escape = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
writeFileSync(file, `<!doctype html><html><head><meta charset="utf-8"><title>${escape(sheet.title)}</title></head><body style="margin:0">${body}</body></html>\n`)
