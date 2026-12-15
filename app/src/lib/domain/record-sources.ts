// A record's sources: the Documents a Provision or an Initiative was found in
// (GLOSSARY.md, "Document"), as the pages list them. Read from the product
// link table gov_record_documents, never from the Inventory's tables.
// This file has no imports so it can run under `node --test` as is.

export type RecordSource = {
  id: string
  title: string | null
  url: string | null
  // The Publisher's name; null when the Document has none.
  publisher: string | null
  // ISO 'YYYY-MM-DD' of the day it was fetched; null on Documents from before
  // the Inventory.
  fetchedOn: string | null
}

// What a reader sees as the Document's name: its title, else its address
// without scheme and "www.". Null when it has neither.
export function sourceLabel(source: { title: string | null; url: string | null }): string | null {
  const title = source.title?.trim()
  if (title) return title
  if (!source.url) return null
  return source.url.replace(/^[a-z]+:\/\//i, '').replace(/^www\./i, '')
}
