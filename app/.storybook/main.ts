import type { StorybookConfig } from '@storybook/nextjs'

// Storybook holds the shipped components (stories beside them in components/),
// the lab (src/lab) and its archive (src/lab/_archive).
const config: StorybookConfig = {
  stories: ['../src/components/**/*.stories.@(ts|tsx)', '../src/lab/**/*.stories.@(ts|tsx)'],
  // Docs (autodocs, on in preview.tsx) shows each variant's idea line.
  addons: ['@storybook/addon-docs'],
  // The Provision icons' logos (public/icons/logos) are served as in the app.
  staticDirs: ['../public'],
  framework: {
    name: '@storybook/nextjs',
    options: {},
  },
}

export default config
