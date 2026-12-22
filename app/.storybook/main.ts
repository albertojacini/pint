import type { StorybookConfig } from '@storybook/nextjs'

// Storybook holds the shipped components (stories beside them in components/),
// the lab (src/lab) and its archive (src/lab/_archive).
const config: StorybookConfig = {
  stories: ['../src/components/**/*.stories.@(ts|tsx)', '../src/lab/**/*.stories.@(ts|tsx)'],
  // Docs (autodocs, on in preview.tsx) shows each variant's idea line.
  addons: ['@storybook/addon-docs'],
  // The navbar makes a Supabase client: it only needs these to exist.
  env: (config) => ({
    ...config,
    NEXT_PUBLIC_SUPABASE_URL: 'http://localhost:54321',
    NEXT_PUBLIC_SUPABASE_ANON_KEY: 'storybook',
  }),
  // The Provision icons' logos (public/icons/logos) are served as in the app.
  staticDirs: ['../public'],
  framework: {
    name: '@storybook/nextjs',
    options: {},
  },
}

export default config
