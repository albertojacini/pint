// The contact sheet of icon Edits: for each leaf Category, its Provisions with
// their icon now and the one proposed, at 16 and 40px, drawn by the same
// component the app uses. Rendered to static HTML at the approval of a Pass of
// Enrichment (tooling/scripts/enrichment/contact-sheet.mjs); no hooks, inline
// styles only, since no app stylesheet is loaded there.
import type { ProvisionIconSpec } from '../../lib/icons/spec'
import { ProvisionIcon } from './provision-icon'

export type IconSheetRow = {
  /** The Provision's. */
  id: string
  title: string
  root: string | null
  current: ProvisionIconSpec | null
  /** The icon a pending Edit proposes, if any. */
  proposed: ProvisionIconSpec | null
  /** The Edit, so the user can name it when deciding. */
  editId: string | null
  confidence: number | null
  warnings: string[]
}

export type IconSheetGroup = { category: string; rows: IconSheetRow[] }

type Props = { title: string; groups: IconSheetGroup[]; logoBase?: string }

const SIZES = [16, 40]
const cell = { padding: '8px 16px 8px 0', verticalAlign: 'middle' } as const
const muted = { color: '#6b7280', fontSize: 12 } as const

function Sizes({ icon, root, logoBase }: { icon: ProvisionIconSpec | null; root: string | null; logoBase?: string }) {
  if (!icon) return <span style={muted}>none</span>
  return (
    <span style={{ display: 'inline-flex', alignItems: 'flex-end', gap: 12 }}>
      {SIZES.map((size) => (
        <ProvisionIcon key={size} icon={icon} root={root} size={size} logoBase={logoBase} />
      ))}
    </span>
  )
}

/** A 16px row as the app's lists show it, to judge a proposal among its siblings. */
function InRow({ row, logoBase }: { row: IconSheetRow; logoBase?: string }) {
  const icon = row.proposed ?? row.current
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '2px 0', fontSize: 12 }}>
      {icon ? <ProvisionIcon icon={icon} root={row.root} size={16} logoBase={logoBase} /> : <span style={{ width: 16, height: 16, borderRadius: 4, background: '#e5e7eb' }} />}
      <span>{row.title}</span>
    </div>
  )
}

export function ProvisionIconSheet({ title, groups, logoBase }: Props) {
  return (
    <div style={{ fontFamily: 'system-ui, sans-serif', padding: 32, color: '#111827' }}>
      <h1 style={{ fontSize: 20, margin: '0 0 4px' }}>{title}</h1>
      <p style={muted}>Proposed icons next to their siblings&apos; current ones, one leaf Category at a time.</p>
      {groups.map((group) => (
        <section key={group.category} style={{ marginTop: 32 }}>
          <h2 style={{ fontSize: 15, margin: '0 0 8px' }}>{group.category}</h2>
          <div style={{ display: 'flex', gap: 48, alignItems: 'flex-start' }}>
            <table style={{ borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr style={{ textAlign: 'left', ...muted }}>
                  <th style={cell}>Provision</th>
                  <th style={cell}>Now</th>
                  <th style={cell}>Proposed</th>
                  <th style={cell}>Edit</th>
                </tr>
              </thead>
              <tbody>
                {group.rows.map((row) => (
                  <tr key={row.id} style={{ borderTop: '1px solid #e5e7eb', background: row.proposed ? '#fffbeb' : undefined }}>
                    <td style={cell}>{row.title}</td>
                    <td style={cell}>
                      <Sizes icon={row.current} root={row.root} logoBase={logoBase} />
                    </td>
                    <td style={cell}>{row.proposed ? <Sizes icon={row.proposed} root={row.root} logoBase={logoBase} /> : null}</td>
                    <td style={{ ...cell, ...muted }}>
                      {row.editId && (
                        <>
                          <code>{row.editId}</code>
                          {row.confidence !== null && <> · {row.confidence}</>}
                        </>
                      )}
                      {row.warnings.map((w) => (
                        <div key={w} style={{ color: '#b45309' }}>
                          {w}
                        </div>
                      ))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div style={{ border: '1px solid #e5e7eb', borderRadius: 8, padding: 12, minWidth: 200 }}>
              <div style={{ ...muted, marginBottom: 6 }}>As a 16px list</div>
              {group.rows.map((row) => (
                <InRow key={row.title} row={row} logoBase={logoBase} />
              ))}
            </div>
          </div>
        </section>
      ))}
    </div>
  )
}
