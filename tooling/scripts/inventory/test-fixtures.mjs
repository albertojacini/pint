/**
 * Shared by the tests that approve Sweeps on seeded Entities.
 */

/** Remove the Sweeps a run started, with the coverage their approval left. */
export async function removeSweeps(db, by) {
  await db.query(
    `DELETE FROM gov_coverage c USING inventory_sweeps s
     WHERE s.started_by = $1 AND s.approved_at IS NOT NULL AND c.entity_id = s.entity_id AND c.category_id = s.category_id`,
    [by]
  )
  await db.query(`DELETE FROM inventory_sweeps WHERE started_by = $1`, [by])
}
