import type { ReactNode } from 'react'

/**
 * Shared pieces for the avatar drawings. Every picture is plain SVG drawn in this app (no outside images):
 * round shapes, one soft outline, a small set of warm colours that sit well on navy and gold.
 */
export const INK = '#4A2A4F'
export const PINK = '#FFA6C9'
export const PINK_DARK = '#FF7FB0'
export const PINK_SNOUT = '#FF8DB8'
export const BERRY = '#A8325F'
export const GOLD = '#FBBF24'
export const GOLD_DARK = '#F59E0B'
export const GOLD_LIGHT = '#FDE68A'
export const NAVY = '#26376E'
export const CREAM = '#FFF3DC'

/** Wraps a drawing with the shared outline: round joins, round caps, 2 units wide (1px at 32px size). */
export function Art({ children, ink = INK, width = 2 }: { children: ReactNode; ink?: string; width?: number }) {
  return (
    <g stroke={ink} strokeWidth={width} strokeLinejoin="round" strokeLinecap="round">
      {children}
    </g>
  )
}

/** A four-point sparkle centred on (x, y), `r` units from the middle to a tip. */
export function Sparkle({ x, y, r = 5, fill = GOLD_LIGHT }: { x: number; y: number; r?: number; fill?: string }) {
  const k = r * 0.28
  return <path d={`M${x} ${y - r} Q${x + k} ${y - k} ${x + r} ${y} Q${x + k} ${y + k} ${x} ${y + r} Q${x - k} ${y + k} ${x - r} ${y} Q${x - k} ${y - k} ${x} ${y - r} Z`} fill={fill} stroke="none" />
}

/** A little "z" drawn as a path (no font needed), top-left corner at (x, y), `s` units wide. */
export function Zed({ x, y, s = 7, color = '#E0E7FF' }: { x: number; y: number; s?: number; color?: string }) {
  const d = `M${x} ${y} H${x + s} L${x} ${y + s} H${x + s}`
  const w = Math.max(1.8, s / 3.2)
  // A dark edge under a light stroke, so the letter shows on every background colour.
  return (
    <g fill="none" strokeLinejoin="round" strokeLinecap="round">
      <path d={d} stroke={INK} strokeWidth={w + 2.2} />
      <path d={d} stroke={color} strokeWidth={w} />
    </g>
  )
}

/** The five-petal flower used on the blossom branch. */
export function Blossom({ x, y, r = 5, petal = '#FFD84D', heart = GOLD_DARK }: { x: number; y: number; r?: number; petal?: string; heart?: string }) {
  return (
    <g>
      {[0, 72, 144, 216, 288].map((deg) => (
        <circle key={deg} cx={x} cy={y - r * 0.9} r={r * 0.62} fill={petal} transform={`rotate(${deg} ${x} ${y})`} />
      ))}
      <circle cx={x} cy={y} r={r * 0.38} fill={heart} stroke="none" />
    </g>
  )
}

/** The head used by every piggy bank: round, pink, with ears, a snout and rosy cheeks. Hats and extras go on top. */
export function PigHead({ eyes, mouth = 'smile', slot = true, cheeks = true }: { eyes?: ReactNode; mouth?: 'smile' | 'open' | 'none'; slot?: boolean; cheeks?: boolean }) {
  return (
    <g>
      <path d="M13 28 Q8 12 24 17 Q29 19 28 26 Z" fill={PINK_DARK} />
      <path d="M51 28 Q56 12 40 17 Q35 19 36 26 Z" fill={PINK_DARK} />
      <ellipse cx="32" cy="37" rx="22" ry="18" fill={PINK} />
      {slot && <rect x="26" y="19.5" width="12" height="3.6" rx="1.8" fill={BERRY} stroke="none" />}
      {cheeks && (
        <g stroke="none" opacity="0.55" fill="#FF5C93">
          <circle cx="16" cy="41.5" r="3.6" />
          <circle cx="48" cy="41.5" r="3.6" />
        </g>
      )}
      <ellipse cx="32" cy="42" rx="9.5" ry="6.5" fill={PINK_SNOUT} />
      <ellipse cx="28.8" cy="42" rx="1.4" ry="2.1" fill={BERRY} stroke="none" />
      <ellipse cx="35.2" cy="42" rx="1.4" ry="2.1" fill={BERRY} stroke="none" />
      {eyes ?? (
        <g stroke="none">
          <circle cx="22" cy="34" r="2.9" fill="#3B1F3F" />
          <circle cx="42" cy="34" r="2.9" fill="#3B1F3F" />
          <circle cx="21" cy="33" r="1" fill="#fff" />
          <circle cx="41" cy="33" r="1" fill="#fff" />
        </g>
      )}
      {mouth === 'smile' && <path d="M28.5 49 Q32 52 35.5 49" fill="none" />}
      {mouth === 'open' && <path d="M26.5 48 Q32 58 37.5 48 Z" fill={BERRY} />}
    </g>
  )
}
