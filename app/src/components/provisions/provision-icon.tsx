// A Provision's icon, drawn from its spec (gov_provisions.icon) and its root
// Category, at any size: 16px in rows, 40px on cards. Built from the
// vocabulary (src/lib/icons/vocabulary.mjs): a tile in the root Category's
// color (or the spec's tone) with a white mark, and a badge in the corner
// from 24px up; or a logo, native (its own colors, edge to edge) or knockout
// (white on the Category tile). No hooks and no client code, so the contact
// sheet of Enrichment's approval renders it to static markup.
import type { ProvisionIconSpec, IconMark } from '../../lib/icons/spec'
import { logos, palette, NEUTRAL } from '../../lib/icons/vocabulary.mjs'
import { GLYPHS } from '../../lib/icons/glyphs'

// Lucide glyphs keep ~2/24 of air on each side, so a glyph box of 0.8 draws
// ~0.67 of the tile; text has no such air, so it gets a little more.
const GLYPH = 0.8
const TEXT = 0.86
const RADIUS = 0.22
// Where the logo assets are served (app/public/icons/logos).
const LOGO_BASE = '/icons/logos/'

type Props = {
  icon: ProvisionIconSpec
  /** The key of the Provision's root Category: the tile's color. */
  root: string | null
  size: number
  /** Where logo assets are read from; the contact sheet points it at the files. */
  logoBase?: string
  className?: string
}

/** Draws a mark (glyph or text) to fit a box of `size` px. */
function Mark({ mark, size, color, strokeWidth = 2 }: { mark: IconMark; size: number; color: string; strokeWidth?: number }) {
  if ('glyph' in mark) {
    const Glyph = GLYPHS[mark.glyph]
    // A spec outside the vocabulary is a bug upstream (Edits check icons): fail, never draw nothing.
    if (!Glyph) throw new Error(`No glyph "${mark.glyph}" in the icon vocabulary`)
    // Lucide scales its stroke with the icon; keep it optically constant when small.
    return <Glyph size={size} color={color} strokeWidth={strokeWidth} absoluteStrokeWidth={size < 20} />
  }
  const n = [...mark.text].length
  const fit = n <= 1 ? 0.9 : n === 2 ? 0.64 : n === 3 ? 0.5 : 0.4
  return (
    <span
      style={{
        color,
        fontSize: size * fit,
        lineHeight: 1,
        fontWeight: 800,
        letterSpacing: n > 2 ? '-0.04em' : '-0.02em',
      }}
    >
      {mark.text}
    </span>
  )
}

/** A small mark in the bottom-right corner, ringed in the page background. Hidden under 24px. */
function Badge({ mark, size, color }: { mark: IconMark; size: number; color: string }) {
  if (size < 24) return null
  const d = Math.round(size * 0.46)
  return (
    <span
      style={{
        position: 'absolute',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: '9999px',
        width: d,
        height: d,
        right: -size * 0.1,
        bottom: -size * 0.1,
        background: '#fff',
        boxShadow: `0 0 0 ${Math.max(1.5, size * 0.04)}px hsl(var(--background, 0 0% 100%))`,
      }}
    >
      <Mark mark={mark} size={d * 0.64} color={color} strokeWidth={2.5} />
    </span>
  )
}

export function ProvisionIcon({ icon, root, size, logoBase = LOGO_BASE, className }: Props) {
  const color = (root && palette[root as keyof typeof palette]) || NEUTRAL
  const tile = { width: size, height: size, borderRadius: size * RADIUS, flexShrink: 0 } as const

  if ('logo' in icon) {
    const logo = logos[icon.logo as keyof typeof logos]
    if (!logo) throw new Error(`No logo "${icon.logo}" in the icon vocabulary`)
    const native = logo.treatment === 'native'
    const cover = native && logo.fit === 'cover'
    // Native: edge to edge, the logo's background melting into the tile's.
    // Knockout: the same air as a glyph.
    const inset = native ? 0 : size * 0.08
    return (
      <span
        className={className}
        style={{ ...tile, position: 'relative', display: 'inline-flex', overflow: 'hidden', background: native ? logo.background : color }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- a small static SVG, sized here */}
        <img
          src={`${logoBase}${logo.asset}`}
          alt=""
          style={{
            position: 'absolute',
            inset,
            width: size - 2 * inset,
            height: size - 2 * inset,
            objectFit: cover ? 'cover' : 'contain',
            // A cover logo's own 1px border would show at the tile's edge.
            transform: cover ? 'scale(1.03)' : undefined,
            filter: native ? undefined : 'brightness(0) invert(1)',
          }}
        />
      </span>
    )
  }

  const tone = icon.tone ?? color
  return (
    <span
      className={className}
      style={{ ...tile, position: 'relative', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', background: tone }}
    >
      <Mark mark={icon.mark} size={size * ('glyph' in icon.mark ? GLYPH : TEXT)} color="#fff" />
      {icon.badge && <Badge mark={icon.badge} size={size} color={tone} />}
    </span>
  )
}
