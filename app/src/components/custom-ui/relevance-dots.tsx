// Relevance as dots, one per level reached out of four; none filled when the
// record has not been judged yet.

interface RelevanceDotsProps {
  /** 1–4; null when not judged yet. */
  score: number | null
  size?: 'sm' | 'md'
}

function getScoreColor(score: number | null): string {
  if (score === null) return 'hsl(var(--neutral-light))'
  if (score >= 3) return 'hsl(var(--positive))'
  if (score === 2) return 'hsl(var(--warning))'
  return 'hsl(var(--negative))'
}

export function RelevanceDots({ score, size = 'sm' }: RelevanceDotsProps) {
  const filledDots = score ?? 0
  const fillColor = getScoreColor(score)
  const emptyColor = 'hsl(var(--neutral-light))'
  const dotSize = size === 'md' ? 'w-2 h-2' : 'w-1.5 h-1.5'

  return (
    <div className="flex items-center gap-1" title="Relevance">
      {[1, 2, 3, 4].map((dot) => (
        <div
          key={dot}
          className={`${dotSize} rounded-full transition-colors`}
          style={{
            backgroundColor: dot <= filledDots ? fillColor : emptyColor,
          }}
        />
      ))}
    </div>
  )
}
