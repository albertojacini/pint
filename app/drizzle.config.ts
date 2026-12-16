import { defineConfig } from 'drizzle-kit'

export default defineConfig({
  // schema.ts is what the app's client knows; the pipelines' and research's
  // tables are not in it (see schema/index.ts), so drizzle-kit is given them here.
  schema: [
    './src/lib/db/schema.ts',
    './src/lib/db/schema/inventory.ts',
    './src/lib/db/schema/research.ts',
    './src/lib/db/schema/enrichment.ts',
  ],
  out: './drizzle',
  dialect: 'postgresql',
  dbCredentials: {
    url: process.env.DATABASE_URL!,
  },
  migrations: {
    prefix: 'supabase',
  },
  verbose: true,
  strict: true,
})
