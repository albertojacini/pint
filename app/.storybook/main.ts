import type { StorybookConfig } from '@storybook/nextjs'

// Storybook is the lab and nothing else: stories are discovered only in src/lab.
const config: StorybookConfig = {
  stories: ['../src/lab/**/*.stories.@(ts|tsx)'],
  // Docs shows each variant's idea line (the story description).
  addons: ['@storybook/addon-docs'],
  framework: {
    name: '@storybook/nextjs',
    options: {},
  },
}

export default config
