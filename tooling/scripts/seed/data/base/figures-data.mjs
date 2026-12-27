/**
 * Figures - BASE dataset
 *
 * One number with a unit about a Provision or an Initiative ("Figure" in
 * GLOSSARY.md). Field meanings: gov_figures in the schema.
 *
 * - provision / initiative: the record, by title; one of the two.
 * - standing: observed (day: as of, required) or intended (day: due, optional).
 * - position: the place of its label among the record's, 0 first; the same on
 *   every Figure of the label.
 * - document: the title of the Document it was read in (knowledge-data.mjs).
 *   Optional.
 *
 * Sample numbers for development, not kept true.
 */

const AREA_C = { provision: 'Pedaggi urbani', document: 'Area C Annual Report 2023' }
const ATM = { provision: 'Partecipazione ATM', document: 'ATM Annual Report 2023' }
const METRO = { provision: 'Metropolitana', document: 'Metropolitane: la rete e i prolungamenti' }
const M1 = { initiative: 'Prolungamento M1 Monza-Bettola', document: 'Metropolitane: la rete e i prolungamenti' }
const QUARTIERI = { initiative: 'Piano Quartieri 2026-2028', document: 'Piano Quartieri: le piazze' }

export const figures = [
  // The fare rose: the older Figure stays.
  { ...AREA_C, label: 'Tariffa Area C', value: 5, unit: '€', standing: 'observed', day: '2012-01-16', position: 0 },
  { ...AREA_C, label: 'Tariffa Area C', value: 7.5, unit: '€', standing: 'observed', day: '2023-10-30', position: 0 },
  { ...AREA_C, label: 'Varchi elettronici', value: 43, unit: 'varchi', standing: 'observed', day: '2023-12-31', position: 1 },
  { ...AREA_C, label: 'Entrate annuali', value: 30, unit: 'milioni di €', standing: 'observed', day: '2023-12-31', position: 2 },
  { ...ATM, label: 'Quota del Comune', value: 100, unit: '%', standing: 'observed', day: '2023-12-31', position: 0 },
  { ...ATM, label: 'Comuni serviti', value: 96, unit: 'comuni', standing: 'observed', day: '2023-12-31', position: 1 },
  { ...METRO, label: 'Linee', value: 5, unit: 'linee', standing: 'observed', day: '2026-12-10', position: 0 },
  { ...M1, label: 'Nuove stazioni', value: 3, unit: 'stazioni', standing: 'intended', day: '2029-12-31', position: 0 },
  // A later promise below the first one: the scope is reduced before delivery.
  { ...QUARTIERI, label: 'Piazze riqualificate', value: 15, unit: 'piazze', standing: 'intended', day: '2028-12-31', position: 0 },
  { ...QUARTIERI, label: 'Piazze riqualificate', value: 12, unit: 'piazze', standing: 'intended', day: '2029-06-30', position: 0 },
  // Delivered in full.
  { initiative: 'MIND Milano Innovation District - Fase 1', label: 'Superficie', value: 1_000_000, unit: 'm²', standing: 'intended', day: '2025-12-31', position: 0 },
  { initiative: 'MIND Milano Innovation District - Fase 1', label: 'Superficie', value: 1_000_000, unit: 'm²', standing: 'observed', day: '2025-12-31', position: 0 },
]
