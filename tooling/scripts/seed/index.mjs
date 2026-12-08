#!/usr/bin/env node

/**
 * Main database seeding orchestrator
 * Coordinates the execution of all seeders in the correct order
 */

import 'dotenv/config'
import { createDbClient, createSupabaseClient, testConnection } from './config/database.mjs'
import { logger } from './utils/logger.mjs'
import { createIdMaps } from './utils/id-maps.mjs'
import { SEED_CONFIG } from './config/environment.mjs'
import { loadData } from './utils/data-loader.mjs'
import { loadProvisions } from './utils/inventory.mjs'
import { assertSeedIntegrity } from './utils/integrity.mjs'

// Import all domain seeders
import { seedAuthDomain } from './seeders/auth-domain.mjs'
import { seedEntities } from './seeders/entities.mjs'
import { seedTaxonomy } from './seeders/taxonomy.mjs'
import { seedAdministrations } from './seeders/administrations.mjs'
import { seedIdeas } from './seeders/ideas.mjs'
import { seedProvisions } from './seeders/provisions.mjs'
import { seedKnowledge } from './seeders/knowledge.mjs'
import { seedDiscussions } from './seeders/discussions.mjs'
import { seedVoterBudget } from './seeders/voter-budget.mjs'

/**
 * Check the seed data before writing anything (see utils/integrity.mjs).
 * Throws, and so stops the whole run, when the data is inconsistent.
 */
async function checkSeedData(client) {
  // The provisions as they will be seeded: the seed data merged with the Inventories.
  const provisions = await loadProvisions()
  const [
    { initiatives },
    { changes },
    { events },
    { politicalEntities },
    { administrations },
  ] = await Promise.all(
    [
      'initiatives-data.mjs',
      'changes-data.mjs',
      'events-data.mjs',
      'political-entities-data.mjs',
      'administrations-data.mjs',
    ].map(loadData)
  )

  // Provision types are created by the migrations, not by the seed data.
  const { rows } = await client.query('SELECT code FROM gov_provision_types')

  assertSeedIntegrity(
    {
      provisions,
      initiatives,
      changes,
      events,
      entities: politicalEntities,
      administrations,
      provisionTypeCodes: rows.map((row) => row.code),
    },
    new Date().toISOString().slice(0, 10)
  )
}

/**
 * Main seeding function
 */
async function runSeed() {
  logger.start()

  // Create database client
  const client = createDbClient()
  const supabase = createSupabaseClient()

  try {
    // Connect to database
    await client.connect()

    // Test connection
    if (!(await testConnection(client))) {
      throw new Error('Failed to connect to database')
    }

    logger.connectionSuccess()

    await checkSeedData(client)

    // Initialize ID maps for cross-references
    const idMaps = createIdMaps()

    // Define seeding order (respects foreign key constraints)
    const seeders = [
      // Independent domains (no foreign key dependencies)
      { name: 'auth-domain', fn: seedAuthDomain },
      { name: 'taxonomy', fn: seedTaxonomy },
      { name: 'entities', fn: seedEntities },

      // Dependent domains (require data from previous domains)
      { name: 'administrations', fn: seedAdministrations }, // needs: entities
      { name: 'ideas', fn: seedIdeas }, // needs: taxonomy
      { name: 'provisions', fn: seedProvisions }, // needs: ideas, entities, administrations; also seeds initiatives, events, changes
      { name: 'knowledge', fn: seedKnowledge }, // needs: provisions
      { name: 'discussions', fn: seedDiscussions }, // needs: provisions
      { name: 'voter-budget', fn: seedVoterBudget }, // needs: entities
    ]

    // Execute seeders in order
    for (const seeder of seeders) {
      if (SEED_CONFIG.verbose) {
        console.log(`\nRunning seeder: ${seeder.name}`)
      }

      try {
        await seeder.fn(client, supabase, idMaps)
      } catch (error) {
        logger.error(`Seeder ${seeder.name} failed:`, error)

        // Optionally continue with other seeders or stop
        if (process.env.STOP_ON_ERROR === 'true') {
          throw error
        }
      }
    }

    // Debug: Print ID maps if verbose mode
    if (SEED_CONFIG.verbose || SEED_CONFIG.debugUUIDs) {
      idMaps.debug()
    }

    logger.complete()

  } catch (error) {
    logger.error('Seeding failed:', error)
    process.exit(1)
  } finally {
    await client.end()
  }
}

// Run the seeding process
runSeed().catch(error => {
  console.error('Unexpected error:', error)
  process.exit(1)
})