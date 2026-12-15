/**
 * Policy Classification Domain Seeder
 * Seeds hierarchical categories and unified tags
 * Dependencies: None
 */

import { loadData } from '../utils/data-loader.mjs'
import { logger } from '../utils/logger.mjs'
import { generateUUID } from '../utils/uuid.mjs'
import { hasData, insertQuery } from '../utils/db-helpers.mjs'
import { syncCategories, findCategories } from '../../categories/categories.mjs'
import { categoriesTree } from '../../categories/tree.mjs'

/**
 * Seed policy classification domain
 * @param {import('pg').Client} client - PostgreSQL client
 * @param {import('@supabase/supabase-js').SupabaseClient} supabase - Supabase client (unused here)
 * @param {object} idMaps - ID mapping object for foreign key references
 */
export async function seedTaxonomy(client, supabase, idMaps) {
  const { tagsData } = await loadData('tags-data.mjs')

  // ===== CATEGORIES =====
  // Not a fixture: the real tree, kept in git and written the same way to
  // every database (`pnpm categories sync`).
  logger.startSection('categories')
  await syncCategories(client, categoriesTree)
  const categories = await findCategories(client)
  // Other seeders refer to a Category by its title (categories) or its key
  // (categoryKeys).
  for (const category of categories) {
    idMaps.categories.set(category.title, category.id)
    idMaps.categoryKeys.set(category.key, category.id)
  }
  logger.endSection('categories', categories.length)

  // ===== TAGS =====
  logger.startSection('tags')

  if (await hasData(client, 'tax_tags')) {
    logger.skipSection('Tags')
  } else {
    // Insert each tag
    for (const tag of tagsData) {
      const tagId = generateUUID()

      await insertQuery(client, {
        table: 'tax_tags',
        columns: ['id', 'name', 'slug', 'description', 'category'],
        values: [
          tagId,
          tag.name,
          tag.slug,
          tag.description || null,
          tag.category
        ]
      })

      // Store ID mapping for later reference (by slug)
      idMaps.tags.set(tag.slug, tagId)
    }

    logger.endSection('tags', tagsData.length)
    logger.info(`  └─ ${tagsData.filter(t => t.category === 'policy-topic').length} policy topics`)
    logger.info(`  └─ ${tagsData.filter(t => t.category === 'geographic').length} geographic tags`)
    logger.info(`  └─ ${tagsData.filter(t => t.category === 'impact-area').length} impact areas`)
    logger.info(`  └─ ${tagsData.filter(t => t.category === 'maturity').length} maturity levels`)
  }

  return idMaps
}
