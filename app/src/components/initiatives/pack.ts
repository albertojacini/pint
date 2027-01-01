// Dots on a line of time, piled up from the floor of their lane: the layout of
// the Initiatives timeline.

/** Diameter in pixels by relevance, 1 to 4. */
export type Sizes = [number, number, number, number]

export type Placed<T> = { item: T; x: number; y: number; r: number }

/**
 * Puts each dot at the lowest free place near its day. A dot may move sideways
 * by `drift` pixels, so projects named on the same day make a heap and not a
 * tower. The big ones go first and so lie on the floor. `y` is up from it. No dot
 * crosses `wall` (today): what is past stays past.
 */
export function pack<T>(dots: Array<{ item: T; x: number; r: number }>, width: number, drift: number, wall: number, gap = 1) {
  const placed: Placed<T>[] = []
  for (const dot of [...dots].sort((a, b) => b.r - a.r || a.x - b.x)) {
    const [lo, hi] = dot.x <= wall ? [dot.r, Math.max(dot.r, wall - dot.r)] : [wall + dot.r, width - dot.r]
    let best: { x: number; y: number; cost: number } | null = null
    for (let dx = -drift; dx <= drift; dx++) {
      const x = Math.max(lo, Math.min(hi, dot.x + dx))
      const near = placed.filter((p) => Math.abs(p.x - x) < p.r + dot.r + gap)
      // The heights where it would touch one already there, and the floor.
      const heights = [
        dot.r,
        ...near.map((p) => p.y + Math.sqrt((p.r + dot.r + gap) ** 2 - (p.x - x) ** 2)),
      ].sort((a, b) => a - b)
      const y = heights.find((h) => near.every((p) => Math.hypot(p.x - x, p.y - h) >= p.r + dot.r + gap - 0.01))!
      const cost = y + Math.abs(dx) * 0.5
      if (!best || cost < best.cost) best = { x, y, cost }
    }
    placed.push({ item: dot.item, r: dot.r, x: best!.x, y: best!.y })
  }
  return { placed, height: Math.max(0, ...placed.map((p) => p.y + p.r)) }
}
