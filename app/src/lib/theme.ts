// The light/dark theme. Only pages converted to it follow the reader's choice;
// the others stay light, whatever was chosen. Dark is the `dark` class on <html>
// (tokens in globals.css).
export type Theme = 'light' | 'dark'

/** The converted pages, without the locale prefix: an Entity's overview. */
const CONVERTED = /^\/entities\/[^/]+\/?$/

export const isThemed = (pathname: string) => CONVERTED.test(pathname)

/** What the reader chose, or else what their device is set to. */
export const preferredTheme = (): Theme =>
  (localStorage.getItem('theme') as Theme | null) ??
  (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')

/** The same, run in <head>: it sets the class before the first paint. */
export const themeScript = `if (${CONVERTED}.test(location.pathname.replace(/^\\/it(?=\\/)/, '')) && (localStorage.getItem('theme') ?? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')) === 'dark') document.documentElement.classList.add('dark')`
