import type { Config } from 'tailwindcss'

const config: Config = {
  darkMode: ['class'],
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
    './src/lab/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    container: {
      center: true,
      padding: '1rem',
      screens: {
        '2xl': '1350px',
      },
    },
    extend: {
      // One face for everything: Geist Mono, set by app/[locale]/layout.tsx (Storybook: preview.tsx).
      fontFamily: {
        sans: ['var(--font-geist-mono)', 'ui-monospace', 'Menlo', 'Consolas', 'monospace'],
        mono: ['var(--font-geist-mono)', 'ui-monospace', 'Menlo', 'Consolas', 'monospace'],
      },
      colors: {
        border: 'hsl(var(--border))',
        input: 'hsl(var(--input))',
        ring: 'hsl(var(--ring))',
        background: 'hsl(var(--background))',
        foreground: 'hsl(var(--foreground))',
        primary: {
          DEFAULT: 'hsl(var(--primary))',
          foreground: 'hsl(var(--primary-foreground))',
        },
        secondary: {
          DEFAULT: 'hsl(var(--secondary))',
          foreground: 'hsl(var(--secondary-foreground))',
        },
        destructive: {
          DEFAULT: 'hsl(var(--destructive))',
          foreground: 'hsl(var(--destructive-foreground))',
        },
        muted: {
          DEFAULT: 'hsl(var(--muted))',
          foreground: 'hsl(var(--muted-foreground))',
        },
        accent: {
          DEFAULT: 'hsl(var(--accent))',
          foreground: 'hsl(var(--accent-foreground))',
        },
        popover: {
          DEFAULT: 'hsl(var(--popover))',
          foreground: 'hsl(var(--popover-foreground))',
        },
        card: {
          DEFAULT: 'hsl(var(--card))',
          foreground: 'hsl(var(--card-foreground))',
        },
        positive: {
          DEFAULT: 'hsl(var(--positive))',
          light: 'hsl(var(--positive-light))',
        },
        negative: {
          DEFAULT: 'hsl(var(--negative))',
          light: 'hsl(var(--negative-light))',
        },
        warning: {
          DEFAULT: 'hsl(var(--warning))',
          light: 'hsl(var(--warning-light))',
        },
        neutral: {
          DEFAULT: 'hsl(var(--neutral))',
          light: 'hsl(var(--neutral-light))',
        },
        notice: 'hsl(var(--notice))',
        link: 'hsl(var(--link))',
        rule: 'hsl(var(--rule))',
        tag: {
          purple: 'hsl(var(--tag-purple))',
          blue: 'hsl(var(--tag-blue))',
          cyan: 'hsl(var(--tag-cyan))',
          teal: 'hsl(var(--tag-teal))',
          green: 'hsl(var(--tag-green))',
          orange: 'hsl(var(--tag-orange))',
          pink: 'hsl(var(--tag-pink))',
          slate: 'hsl(var(--tag-slate))',
        },
      },
      borderRadius: {
        lg: 'var(--radius)',
        md: 'calc(var(--radius) - 2px)',
        sm: 'calc(var(--radius) - 4px)',
      },
      keyframes: {
        'accordion-down': {
          from: { height: '0' },
          to: { height: 'var(--radix-accordion-content-height)' },
        },
        'accordion-up': {
          from: { height: 'var(--radix-accordion-content-height)' },
          to: { height: '0' },
        },
      },
      animation: {
        'accordion-down': 'accordion-down 0.2s ease-out',
        'accordion-up': 'accordion-up 0.2s ease-out',
      },
    },
  },
  plugins: [require('tailwindcss-animate'), require('@tailwindcss/typography')],
}

export default config
