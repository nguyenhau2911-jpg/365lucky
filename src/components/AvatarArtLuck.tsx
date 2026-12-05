import type { ReactNode } from 'react'
import { Art, Blossom, CREAM, GOLD, GOLD_DARK, Sparkle } from '@/components/AvatarArtKit'
import type { LUCK_AVATARS } from '@/lib/profile'

const wrap = (children: ReactNode, ink?: string) => <Art ink={ink}>{children}</Art>

/** Group 2: money and good luck. */
export const LUCK_ART: Record<(typeof LUCK_AVATARS)[number], ReactNode> = {
  // 9. A gold coin with a happy face.
  'coin-smile': wrap(
    <>
      <circle cx="32" cy="32" r="24" fill={GOLD} />
      <circle cx="32" cy="32" r="18" fill="#FCD34D" stroke={GOLD_DARK} strokeWidth="1.8" />
      <g stroke="none">
        <ellipse cx="25.5" cy="28" rx="2.2" ry="3" fill="#3B1F3F" />
        <ellipse cx="38.5" cy="28" rx="2.2" ry="3" fill="#3B1F3F" />
        <circle cx="24.8" cy="26.8" r="0.8" fill="#fff" />
        <circle cx="37.8" cy="26.8" r="0.8" fill="#fff" />
        <circle cx="20.5" cy="35" r="3" fill="#FF8A65" opacity="0.5" />
        <circle cx="43.5" cy="35" r="3" fill="#FF8A65" opacity="0.5" />
      </g>
      <path d="M25 36 Q32 44 39 36" fill="none" strokeWidth="2.4" />
      <path d="M15 22 Q18 15 25 12.5" fill="none" stroke="#fff" strokeWidth="2.4" opacity="0.75" />
    </>,
  ),

  // 10. A cream lucky cat waving a paw. Orange ear patch, green collar with a gold bell: drawn from scratch.
  'cat-wave': wrap(
    <>
      <path d="M12 28 L13 9 L28 19 Z" fill="#F6B26B" />
      <path d="M42 19 L53 12 L52 28 Z" fill="#F6B26B" transform="translate(-8 0)" />
      <ellipse cx="29" cy="38" rx="20" ry="17" fill={CREAM} />
      <path d="M13 31 Q16 24 24 24 Q22 31 16 36 Z" fill="#F6B26B" stroke="none" />
      <g fill="none" strokeWidth="2.4">
        <path d="M19 37 Q22.5 33 26 37" />
        <path d="M32 37 Q35.5 33 39 37" />
      </g>
      <path d="M26.5 41.5 H31.5 L29 44.2 Z" fill="#FF7FB0" />
      <path d="M29 44.2 Q26.5 47.5 23.5 45.5 M29 44.2 Q31.5 47.5 34.5 45.5" fill="none" strokeWidth="1.8" />
      <g stroke="none" fill="#FF8A65" opacity="0.45">
        <circle cx="16.5" cy="43" r="3.2" />
        <circle cx="41.5" cy="43" r="3.2" />
      </g>
      <path d="M10 41 H4 M10 46 H5" fill="none" strokeWidth="1.5" opacity="0.8" />
      <rect x="17" y="51" width="24" height="6" rx="3" fill="#34D399" />
      <circle cx="29" cy="59" r="3.4" fill={GOLD} />
      <rect x="45" y="21" width="10" height="19" rx="5" fill={CREAM} />
      <circle cx="50" cy="34" r="2.3" fill="#FF7FB0" stroke="none" />
      <path d="M58 12 Q62 17 58 22 M54 9 Q57 12 55 16" fill="none" strokeWidth="1.8" />
    </>,
  ),

  // 11. A small blossom branch (apricot blossom, the yellow Tet flower).
  blossom: wrap(
    <>
      <path d="M6 56 Q20 52 28 40 Q34 31 46 24" fill="none" stroke="#7B4B2A" strokeWidth="5" />
      <path d="M6 56 Q20 52 28 40 Q34 31 46 24" fill="none" stroke="#A9754A" strokeWidth="2.2" />
      <path d="M27 42 Q22 34 24 27" fill="none" stroke="#7B4B2A" strokeWidth="3.4" />
      <path d="M38 30 Q44 33 50 31" fill="none" stroke="#7B4B2A" strokeWidth="3" />
      <Blossom x={46} y={22} r={9} />
      <Blossom x={24} y={26} r={7.5} />
      <Blossom x={50} y={36} r={6.5} />
      <Blossom x={14} y={46} r={5} petal="#FFE98A" />
      <circle cx="34" cy="14" r="3.2" fill="#FFD84D" />
      <circle cx="12" cy="30" r="2.8" fill="#FFD84D" />
      <Sparkle x={10} y={14} r={4} />
    </>,
  ),

  // 12. A pot of gold coins.
  'gold-pot': wrap(
    <>
      <g fill={GOLD}>
        <circle cx="21" cy="29" r="7.5" />
        <circle cx="43" cy="29" r="7.5" />
        <circle cx="32" cy="24" r="8.5" />
        <circle cx="26" cy="19" r="6.2" />
        <circle cx="39" cy="19" r="6.2" />
      </g>
      <g fill="none" stroke={GOLD_DARK} strokeWidth="1.6">
        <circle cx="32" cy="24" r="4.8" />
        <circle cx="21" cy="29" r="4" />
        <circle cx="43" cy="29" r="4" />
      </g>
      <path d="M11 34 Q9 57 32 57 Q55 57 53 34 Z" fill="#6D5BB0" />
      <ellipse cx="32" cy="34" rx="21.5" ry="5.2" fill="#8C7AD0" />
      <path d="M15 42 Q16 52 25 54" fill="none" stroke="#C9BDF5" strokeWidth="2" opacity="0.9" />
      <path d="M11 38 Q3 38 4 46" fill="none" strokeWidth="2.6" />
      <path d="M53 38 Q61 38 60 46" fill="none" strokeWidth="2.6" />
      <Sparkle x={52} y={13} r={5} />
      <Sparkle x={11} y={19} r={3.6} fill="#fff" />
    </>,
  ),

  // 13. A four-leaf clover.
  'lucky-clover': wrap(
    <>
      <path d="M33 33 Q38 47 29 59" fill="none" stroke="#14532D" strokeWidth="6" />
      <path d="M33 33 Q38 47 29 59" fill="none" stroke="#22C55E" strokeWidth="2.6" />
      {[45, 135, 225, 315].map((deg, i) => (
        <path key={deg} d="M0 0 C-12 -8 -15 -21 -7 -23.5 C-3 -24.6 0 -21 0 -18.5 C0 -21 3 -24.6 7 -23.5 C15 -21 12 -8 0 0 Z" transform={`translate(32 30) rotate(${deg})`} fill={i % 2 ? '#4ADE80' : '#22C55E'} />
      ))}
      <circle cx="32" cy="30" r="3" fill={GOLD} />
      <path d="M22 19 Q24 16 27 15.5" fill="none" stroke="#fff" strokeWidth="1.8" opacity="0.7" />
    </>,
    '#14532D',
  ),

  // 14. A bold lucky 7 on a red badge.
  'lucky-seven': wrap(
    <>
      <circle cx="32" cy="32" r="25" fill="#E11D48" />
      <circle cx="32" cy="32" r="20.5" fill="none" stroke="#FDA4AF" strokeWidth="1.6" strokeDasharray="1 4.5" />
      <path d="M20 19 H44 L28.5 47" fill="none" stroke="#4A2A4F" strokeWidth="12.5" />
      <path d="M20 19 H44 L28.5 47" fill="none" stroke={GOLD} strokeWidth="8.5" />
      <path d="M22 19 H35" fill="none" stroke="#fff" strokeWidth="2" opacity="0.75" />
      <Sparkle x={52} y={12} r={5.5} />
      <Sparkle x={11} y={50} r={4} fill="#fff" />
    </>,
  ),
}
