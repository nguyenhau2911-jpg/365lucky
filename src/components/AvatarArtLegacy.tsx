import type { ReactNode } from 'react'
import type { LEGACY_AVATARS } from '@/lib/profile'

/** The first set of pictures, kept exactly as they were so nobody loses the one they picked. */
const PIG_EARS = (
  <>
    <path d="M14 22 L10 9 L24 16 Z" fill="#F472B6" />
    <path d="M50 22 L54 9 L40 16 Z" fill="#F472B6" />
  </>
)
const PIG_BODY = (
  <>
    {PIG_EARS}
    <ellipse cx="32" cy="36" rx="25" ry="21" fill="#F9A8D4" />
    <ellipse cx="32" cy="41" rx="10" ry="7.5" fill="#F472B6" />
    <circle cx="28" cy="41" r="1.8" fill="#9D174D" />
    <circle cx="36" cy="41" r="1.8" fill="#9D174D" />
  </>
)
const PIG_EYES = (
  <>
    <circle cx="21" cy="31" r="2.6" fill="#1F2937" />
    <circle cx="43" cy="31" r="2.6" fill="#1F2937" />
    <circle cx="20.2" cy="30.2" r="0.9" fill="#fff" />
    <circle cx="42.2" cy="30.2" r="0.9" fill="#fff" />
  </>
)
const SMILE = <path d="M26 49 Q32 54 38 49" fill="none" stroke="#9D174D" strokeWidth="1.6" strokeLinecap="round" />
const PIG_SLOT = <rect x="25" y="14" width="14" height="4" rx="2" fill="#BE185D" />
/** The pig is drawn at 64 wide and shrunk a little so it fits inside the round background. */
const pig = (extra: ReactNode, eyes: ReactNode = PIG_EYES, slot: boolean = true) => (
  <g transform="translate(6.4 8) scale(0.8)">
    {PIG_BODY}
    {slot && PIG_SLOT}
    {eyes}
    {SMILE}
    {extra}
  </g>
)

export const LEGACY_ART: Record<(typeof LEGACY_AVATARS)[number], ReactNode> = {
  'pig-classic': pig(null),
  'pig-crown': pig(<path d="M20 15 L24 5 L29 12 L32 3 L35 12 L40 5 L44 15 Z" fill="#FBBF24" stroke="#B45309" strokeWidth="1.2" />, PIG_EYES, false),
  'pig-sleepy': pig(
    <text x="46" y="14" fontSize="11" fontWeight="700" fill="#6B7280">
      z
    </text>,
    <>
      <path d="M17.5 31 Q21 34 24.5 31" fill="none" stroke="#1F2937" strokeWidth="2" strokeLinecap="round" />
      <path d="M39.5 31 Q43 34 46.5 31" fill="none" stroke="#1F2937" strokeWidth="2" strokeLinecap="round" />
    </>,
  ),
  'pig-cool': pig(null, <path d="M13 27 H51 V33 Q51 38 45 38 H38 Q33 38 33 33 H31 Q31 38 26 38 H19 Q13 38 13 33 Z" fill="#111827" />),
  'pig-heart': pig(
    <path d="M32 13 C28 7 20 10 24 16 L32 22 L40 16 C44 10 36 7 32 13 Z" fill="#EF4444" />,
    PIG_EYES,
    false,
  ),
  'pig-party': pig(
    <>
      <path d="M32 -2 L22 16 H42 Z" fill="#60A5FA" stroke="#1D4ED8" strokeWidth="1" />
      <circle cx="32" cy="-2" r="2.5" fill="#FBBF24" />
      <circle cx="9" cy="14" r="2" fill="#FBBF24" />
      <circle cx="56" cy="22" r="2" fill="#34D399" />
      <circle cx="6" cy="40" r="1.8" fill="#F87171" />
    </>,
    PIG_EYES,
    false,
  ),
  'cat-lucky': (
    <g>
      <path d="M14 26 L16 8 L28 18 Z" fill="#FCD34D" stroke="#B45309" strokeWidth="1.2" />
      <path d="M50 26 L48 8 L36 18 Z" fill="#FCD34D" stroke="#B45309" strokeWidth="1.2" />
      <ellipse cx="32" cy="35" rx="20" ry="17" fill="#FEF3C7" stroke="#B45309" strokeWidth="1.2" />
      <circle cx="24" cy="32" r="2.4" fill="#1F2937" />
      <circle cx="40" cy="32" r="2.4" fill="#1F2937" />
      <path d="M30 38 H34 L32 41 Z" fill="#F472B6" />
      <path d="M32 41 Q29 45 26 43 M32 41 Q35 45 38 43" fill="none" stroke="#1F2937" strokeWidth="1.3" strokeLinecap="round" />
      <path d="M8 36 H18 M8 41 H18 M46 36 H56 M46 41 H56" stroke="#92400E" strokeWidth="1.1" strokeLinecap="round" />
      <rect x="22" y="48" width="20" height="5" rx="2.5" fill="#DC2626" />
      <circle cx="32" cy="55" r="3.2" fill="#FBBF24" stroke="#B45309" strokeWidth="1" />
    </g>
  ),
  bear: (
    <g>
      <circle cx="17" cy="17" r="8" fill="#A16207" />
      <circle cx="47" cy="17" r="8" fill="#A16207" />
      <circle cx="17" cy="17" r="4" fill="#FCD9A8" />
      <circle cx="47" cy="17" r="4" fill="#FCD9A8" />
      <circle cx="32" cy="34" r="22" fill="#B45309" />
      <ellipse cx="32" cy="41" rx="10" ry="8" fill="#FCD9A8" />
      <circle cx="23" cy="30" r="2.6" fill="#1F2937" />
      <circle cx="41" cy="30" r="2.6" fill="#1F2937" />
      <ellipse cx="32" cy="38" rx="3.5" ry="2.5" fill="#1F2937" />
      <path d="M32 40 V44 M28 45 Q32 48 36 45" fill="none" stroke="#1F2937" strokeWidth="1.4" strokeLinecap="round" />
    </g>
  ),
  bunny: (
    <g>
      <ellipse cx="22" cy="14" rx="6" ry="14" fill="#F3F4F6" stroke="#9CA3AF" strokeWidth="1" />
      <ellipse cx="42" cy="14" rx="6" ry="14" fill="#F3F4F6" stroke="#9CA3AF" strokeWidth="1" />
      <ellipse cx="22" cy="15" rx="2.6" ry="9" fill="#FBCFE8" />
      <ellipse cx="42" cy="15" rx="2.6" ry="9" fill="#FBCFE8" />
      <ellipse cx="32" cy="40" rx="19" ry="17" fill="#F9FAFB" stroke="#9CA3AF" strokeWidth="1" />
      <circle cx="25" cy="38" r="2.4" fill="#1F2937" />
      <circle cx="39" cy="38" r="2.4" fill="#1F2937" />
      <path d="M30 43 H34 L32 45.5 Z" fill="#F472B6" />
      <path d="M32 45.5 Q29 49 26 47 M32 45.5 Q35 49 38 47" fill="none" stroke="#1F2937" strokeWidth="1.2" strokeLinecap="round" />
    </g>
  ),
  coin: (
    <g>
      <circle cx="32" cy="32" r="22" fill="#FBBF24" stroke="#B45309" strokeWidth="2.5" />
      <circle cx="32" cy="32" r="16" fill="none" stroke="#B45309" strokeWidth="1.5" />
      <text x="32" y="39" textAnchor="middle" fontSize="20" fontWeight="800" fill="#92400E">
        $
      </text>
    </g>
  ),
  clover: (
    <g>
      <circle cx="24" cy="22" r="9" fill="#22C55E" />
      <circle cx="40" cy="22" r="9" fill="#16A34A" />
      <circle cx="24" cy="38" r="9" fill="#16A34A" />
      <circle cx="40" cy="38" r="9" fill="#22C55E" />
      <path d="M32 30 Q36 48 30 58" fill="none" stroke="#166534" strokeWidth="3" strokeLinecap="round" />
    </g>
  ),
  star: <path d="M32 6 L39 24 L58 25 L43 37 L48 56 L32 45 L16 56 L21 37 L6 25 L25 24 Z" fill="#FBBF24" stroke="#B45309" strokeWidth="2" strokeLinejoin="round" />,
  rocket: (
    <g>
      <path d="M32 6 C44 16 46 32 42 46 H22 C18 32 20 16 32 6 Z" fill="#F3F4F6" stroke="#6B7280" strokeWidth="1.5" />
      <circle cx="32" cy="26" r="6" fill="#38BDF8" stroke="#0369A1" strokeWidth="1.5" />
      <path d="M22 38 L12 50 L22 46 Z M42 38 L52 50 L42 46 Z" fill="#EF4444" />
      <path d="M27 46 Q32 62 37 46 Z" fill="#FB923C" />
    </g>
  ),
  flower: (
    <g>
      {[0, 72, 144, 216, 288].map((deg) => (
        <ellipse key={deg} cx="32" cy="17" rx="8" ry="11" fill="#F472B6" transform={`rotate(${deg} 32 30)`} />
      ))}
      <circle cx="32" cy="30" r="8" fill="#FBBF24" />
      <path d="M32 40 V58" stroke="#16A34A" strokeWidth="3" strokeLinecap="round" />
    </g>
  ),
}
