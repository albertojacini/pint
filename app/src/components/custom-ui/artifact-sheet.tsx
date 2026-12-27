// The preview of the Artifacts a Pass proposes, each drawn by the component
// the app uses, next to the one it replaces. Rendered to static HTML at the
// approval of a Pass of Enrichment (tooling/scripts/enrichment/contact-sheet.mjs);
// no hooks, inline styles only, since no app stylesheet is loaded there.
import type { Artifact } from '../../lib/domain/artifacts'
import { ArtifactView, type ArtifactLabels } from './artifact-view'

export type ArtifactSheetItem = {
  /** The Edit, so the user can name it when deciding. */
  editId: string
  confidence: number
  /** The title of the Provision or the Initiative. */
  record: string
  proposed: Artifact
  /** The Artifact it replaces, as it is now. */
  current: Artifact | null
}

interface ArtifactSheetProps {
  title: string
  items: ArtifactSheetItem[]
  locale: string
  labels: ArtifactLabels
}

const muted = { color: '#6b7280', fontSize: 12 } as const

export function ArtifactSheet({ title, items, locale, labels }: ArtifactSheetProps) {
  return (
    <main style={{ fontFamily: 'system-ui, sans-serif', color: '#111827', padding: 32, maxWidth: 1000 }}>
      <h1 style={{ fontSize: 20, margin: 0 }}>{title}</h1>
      {items.map(({ editId, confidence, record, proposed, current }) => (
        <section key={editId} style={{ marginTop: 40, paddingTop: 16, borderTop: '1px solid #e5e7eb' }}>
          <h2 style={{ fontSize: 16, margin: 0 }}>{record}</h2>
          <p style={{ ...muted, margin: '2px 0 16px' }}>
            Edit {editId} · {confidence.toFixed(2)}
          </p>
          <ArtifactView artifact={proposed} locale={locale} labels={labels} />
          {current && (
            <details style={{ marginTop: 16 }}>
              <summary style={muted}>Replaces</summary>
              <div style={{ marginTop: 12 }}>
                <ArtifactView artifact={current} locale={locale} labels={labels} />
              </div>
            </details>
          )}
        </section>
      ))}
    </main>
  )
}
