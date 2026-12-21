import type { StorybookConfig } from '@storybook/nextjs'

// Storybook is the lab and nothing else: stories are discovered only in src/lab.
const config: StorybookConfig = {
  stories: ['../src/lab/**/*.stories.@(ts|tsx)'],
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
