import { useId } from 'react'
import { LEGACY_ART } from '@/components/AvatarArtLegacy'
import { LUCK_ART } from '@/components/AvatarArtLuck'
import { ANIMAL_ART, SYMBOL_ART } from '@/components/AvatarArtMore'
import { PIG_ART } from '@/components/AvatarArtPigs'
import { backgroundColor, DEFAULT_AVATAR, DEFAULT_BG, type AvatarId, type BackgroundId } from '@/lib/profile'

/** Every picture in the app, drawn as inline SVG. Nothing is loaded from outside. */
export const AVATAR_ART = { ...PIG_ART, ...LUCK_ART, ...ANIMAL_ART, ...SYMBOL_ART, ...LEGACY_ART }

interface Props {
  id?: AvatarId
  bg?: BackgroundId
  /** Pixel size of the round picture. */
  size?: number
  className?: string
  /** Spoken name of the picture; leave out when the picture only decorates a name shown next to it. */
  label?: string
}

/** A round avatar from the fixed set, on a coloured background. The drawing is clipped to the circle. */
export function Avatar({ id = DEFAULT_AVATAR, bg = DEFAULT_BG, size = 36, className, label }: Props) {
  // React ids contain colons; plain letters and digits are safer inside url(#...).
  const clip = `avatar-${useId().replace(/[^a-zA-Z0-9]/g, '')}`
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} className={`shrink-0 rounded-full ${className ?? ''}`} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true} focusable="false">
      <defs>
        <clipPath id={clip}>
          <circle cx="32" cy="32" r="32" />
        </clipPath>
      </defs>
      <circle cx="32" cy="32" r="32" fill={backgroundColor(bg)} />
      <g clipPath={`url(#${clip})`}>{AVATAR_ART[id]}</g>
    </svg>
  )
}
