import React from 'react'
import type { Preview } from '@storybook/nextjs'
import '../src/app/globals.css'
import { NextIntlClientProvider } from 'next-intl'
import { PHONE } from '../src/lab/frame'
import messages from '../messages/en.json'

const preview: Preview = {
  // A Docs page per question, showing each variant's idea line (its story description).
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    options: {
      // Components, then Lab, then Archive (newest first). Storybook evaluates
      // this function's source on its own, as plain JS: no types, nothing from
      // outside it.
      // @ts-expect-error the parameters are untyped on purpose (see above)
      storySort: (a, b) => {
        const groups = ['Components', 'Lab', 'Archive']
        const ga = groups.indexOf(a.title.split('/')[0])
        const gb = groups.indexOf(b.title.split('/')[0])
        if (ga !== gb) return ga - gb
        if (a.title === b.title) return 0
        return ga === 2 ? b.title.localeCompare(a.title) : a.title.localeCompare(b.title)
      },
    },
    viewport: {
      // `phone` is the size every Compare · Phone column uses.
      options: {
        phone: { name: 'Phone', styles: { width: `${PHONE.width}px`, height: `${PHONE.height}px` }, type: 'mobile' },
      },
    },
  },
  decorators: [
    (Story) => {
      // Load Geist Mono, the app's font (next/font is not available outside Next.js).
      if (typeof document !== 'undefined' && !document.getElementById('geist-mono-font')) {
        const link = document.createElement('link')
        link.id = 'geist-mono-font'
        link.rel = 'stylesheet'
        link.href = 'https://fonts.googleapis.com/css2?family=Geist+Mono:wght@400..700&display=swap'
        document.head.appendChild(link)
        document.documentElement.style.setProperty('--font-geist-mono', '"Geist Mono"')
      }
      // Components use next-intl (its Link, translations): English, as on the site.
      return (
        <NextIntlClientProvider locale="en" messages={messages}>
          <Story />
        </NextIntlClientProvider>
      )
    },
  ],
}

export default preview
