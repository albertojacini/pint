// Relevance as dots, one per level reached out of four; none filled when the
// record has not been judged yet.

interface RelevanceDotsProps {
  /** 1–4; null when not judged yet. */
  level: number | null
  size?: 'sm' | 'md'
}

function getLevelColor(level: number | null): string {
  if (level === null) return 'hsl(var(--neutral-light))'
  if (level >= 3) return 'hsl(var(--positive))'
  if (level === 2) return 'hsl(var(--warning))'
  return 'hsl(var(--negative))'
}

export function RelevanceDots({ level, size = 'sm' }: RelevanceDotsProps) {
  const filledDots = level ?? 0
  const fillColor = getLevelColor(level)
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
