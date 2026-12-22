// What the variants share: the font, which the app does not load yet.
import { useEffect } from 'react'

const GEIST_MONO = 'https://fonts.googleapis.com/css2?family=Geist+Mono:wght@400..700&display=swap'
export const MONO = '"Geist Mono", ui-monospace, Menlo, Consolas, monospace'

export function useGeistMono() {
  useEffect(() => {
    if (document.getElementById('geist-mono')) return
    document.head.append(Object.assign(document.createElement('link'), { id: 'geist-mono', rel: 'stylesheet', href: GEIST_MONO }))
  }, [])
}
