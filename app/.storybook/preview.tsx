import React from 'react'
import type { Preview } from '@storybook/nextjs'
import '../src/app/globals.css'
import { PHONE } from '../src/lab/frame'

const preview: Preview = {
  // A Docs page per question, showing each variant's idea line (its story description).
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    viewport: {
      // `phone` is the size every Compare · Phone column uses.
      options: {
        phone: { name: 'Phone', styles: { width: `${PHONE.width}px`, height: `${PHONE.height}px` }, type: 'mobile' },
      },
    },
  },
  decorators: [
    (Story) => {
      // Load Noto Sans, the app's font (next/font is not available outside Next.js).
      if (typeof document !== 'undefined' && !document.getElementById('noto-sans-font')) {
        const link = document.createElement('link')
        link.id = 'noto-sans-font'
        link.rel = 'stylesheet'
        link.href = 'https://fonts.googleapis.com/css2?family=Noto+Sans:ital,wght@0,400;0,500;0,600;0,700;1,400&display=swap'
        document.head.appendChild(link)
      }
      return <Story />
    },
  ],
}

export default preview
