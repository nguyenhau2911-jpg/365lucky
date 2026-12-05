import type { ReactNode } from 'react'
import { Art, CREAM, GOLD, GOLD_DARK, GOLD_LIGHT, PINK_DARK, Sparkle } from '@/components/AvatarArtKit'
import type { ANIMAL_AVATARS, SYMBOL_AVATARS } from '@/lib/profile'

const wrap = (children: ReactNode, ink?: string) => <Art ink={ink}>{children}</Art>

/** A pair of small round eyes with a shine, for the animals. */
const Eyes = ({ lx, rx, y, r = 2.6, color = '#2A1B3D' }: { lx: number; rx: number; y: number; r?: number; color?: string }) => (
  <g stroke="none">
    <circle cx={lx} cy={y} r={r} fill={color} />
    <circle cx={rx} cy={y} r={r} fill={color} />
    <circle cx={lx - r * 0.35} cy={y - r * 0.35} r={r * 0.36} fill="#fff" />
    <circle cx={rx - r * 0.35} cy={y - r * 0.35} r={r * 0.36} fill="#fff" />
  </g>
)

/** Group 3: funny animals. */
export const ANIMAL_ART: Record<(typeof ANIMAL_AVATARS)[number], ReactNode> = {
  // 15. An orange fox in a teal hat.
  'fox-hat': wrap(
    <>
      <path d="M9 34 L10 13 L27 24 Z" fill="#F97316" />
      <path d="M55 34 L54 13 L37 24 Z" fill="#F97316" />
      <path d="M13 29 L14 19 L22 25 Z" fill="#7C2D12" stroke="none" opacity="0.55" />
      <path d="M51 29 L50 19 L42 25 Z" fill="#7C2D12" stroke="none" opacity="0.55" />
      <path d="M10 38 Q10 25 32 25 Q54 25 54 38 Q54 56 32 57 Q10 56 10 38 Z" fill="#FB923C" />
      <path d="M12 44 Q22 41 32 50 Q42 41 52 44 Q48 56 32 57 Q16 56 12 44 Z" fill="#FFF7ED" />
      <Eyes lx={22.5} rx={41.5} y={38} />
      <ellipse cx="32" cy="47" rx="3.2" ry="2.5" fill="#2A1B3D" stroke="none" />
      <path d="M32 49.5 Q29.5 53.5 26.5 51.5 M32 49.5 Q34.5 53.5 37.5 51.5" fill="none" strokeWidth="1.8" />
      <path d="M17 26 Q17 9 32 9 Q47 9 47 26 Q32 21 17 26 Z" fill="#38BDF8" />
      <path d="M17 25 Q32 20 47 25" fill="none" stroke="#0369A1" strokeWidth="2.2" />
      <circle cx="32" cy="8" r="3.8" fill="#fff" />
    </>,
  ),

  // 16. A panda hugging a coin.
  'panda-coin': wrap(
    <>
      <circle cx="15.5" cy="16" r="7" fill="#2D2440" />
      <circle cx="48.5" cy="16" r="7" fill="#2D2440" />
      <ellipse cx="32" cy="30" rx="20" ry="17" fill="#fff" />
      <ellipse cx="23" cy="29" rx="5.4" ry="7" fill="#2D2440" transform="rotate(18 23 29)" />
      <ellipse cx="41" cy="29" rx="5.4" ry="7" fill="#2D2440" transform="rotate(-18 41 29)" />
      <g stroke="none">
        <circle cx="23.5" cy="28.5" r="2.1" fill="#fff" />
        <circle cx="40.5" cy="28.5" r="2.1" fill="#fff" />
        <circle cx="24" cy="29" r="1.1" fill="#2D2440" />
        <circle cx="40" cy="29" r="1.1" fill="#2D2440" />
      </g>
      <ellipse cx="32" cy="36" rx="3.4" ry="2.5" fill="#2D2440" />
      <path d="M28.5 40 Q32 43 35.5 40" fill="none" />
      <circle cx="32" cy="52" r="10.5" fill={GOLD} />
      <circle cx="32" cy="52" r="6.8" fill="none" stroke={GOLD_DARK} strokeWidth="1.8" />
      <path d="M28.5 48.5 Q30 47 32 47" fill="none" stroke="#fff" strokeWidth="1.6" opacity="0.8" />
      <ellipse cx="19" cy="50" rx="5.6" ry="4" fill="#2D2440" />
      <ellipse cx="45" cy="50" rx="5.6" ry="4" fill="#2D2440" />
    </>,
  ),

  // 17. An owl in round glasses.
  'owl-glasses': wrap(
    <>
      <path d="M11 27 L10 9 L25 17 Z" fill="#8B5A33" />
      <path d="M53 27 L54 9 L39 17 Z" fill="#8B5A33" />
      <ellipse cx="32" cy="37" rx="22" ry="21" fill="#B67B4A" />
      <ellipse cx="32" cy="46" rx="12.5" ry="11" fill="#F3D9A4" stroke="none" />
      <path d="M26 44 Q28 46 30 44 M34 44 Q36 46 38 44 M29 50 Q31 52 33 50" fill="none" stroke="#B67B4A" strokeWidth="1.5" />
      <circle cx="22.5" cy="31" r="9" fill="#fff" stroke="#1F2A44" strokeWidth="3" />
      <circle cx="41.5" cy="31" r="9" fill="#fff" stroke="#1F2A44" strokeWidth="3" />
      <path d="M31.5 31 H32.5" stroke="#1F2A44" strokeWidth="3" />
      <g stroke="none">
        <circle cx="23.5" cy="32" r="3.8" fill="#2A1B3D" />
        <circle cx="40.5" cy="32" r="3.8" fill="#2A1B3D" />
        <circle cx="22.4" cy="30.8" r="1.2" fill="#fff" />
        <circle cx="39.4" cy="30.8" r="1.2" fill="#fff" />
      </g>
      <path d="M28.5 39.5 H35.5 L32 45 Z" fill={GOLD} />
    </>,
  ),

  // 18. A yellow duck holding a small umbrella.
  'duck-umbrella': wrap(
    <>
      <path d="M32 24 V37" fill="none" strokeWidth="2.6" />
      <ellipse cx="30" cy="47" rx="19" ry="13" fill="#FDE047" />
      <path d="M27 33 Q30 28 33 33" fill="none" strokeWidth="2" />
      <ellipse cx="47" cy="49" rx="6.5" ry="4.6" fill="#FACC15" transform="rotate(-20 47 49)" />
      <Eyes lx={22} rx={37} y={42} r={2.5} />
      <ellipse cx="29.5" cy="49.5" rx="8.5" ry="4.6" fill="#FB923C" />
      <path d="M26 49.5 H33" fill="none" strokeWidth="1.5" opacity="0.7" />
      <g stroke="none" opacity="0.5" fill="#FF8A65">
        <circle cx="15.5" cy="48" r="2.8" />
        <circle cx="44" cy="48" r="2.8" />
      </g>
      <path d="M6 25 Q6 6 32 6 Q58 6 58 25 Q50 20 45 25 Q38.5 20 32 25 Q25.5 20 19 25 Q14 20 6 25 Z" fill="#60A5FA" />
      <path d="M32 6 V24 M19 8.5 Q15 16 19 25 M45 8.5 Q49 16 45 25" fill="none" stroke="#1D4ED8" strokeWidth="1.5" opacity="0.8" />
      <path d="M13 14 Q17 9 24 8" fill="none" stroke="#fff" strokeWidth="1.8" opacity="0.7" />
    </>,
  ),

  // 19. A green turtle: slow and steady.
  turtle: wrap(
    <>
      <ellipse cx="17" cy="53" rx="6.5" ry="4.6" fill="#86EFAC" />
      <ellipse cx="36" cy="53" rx="6.5" ry="4.6" fill="#86EFAC" />
      <path d="M5 49 L9 52" fill="none" strokeWidth="2.2" />
      <circle cx="49" cy="36" r="9.5" fill="#86EFAC" />
      <Eyes lx={52} rx={52} y={33.5} r={2.3} />
      <path d="M47 41 Q50 43.5 53.5 41" fill="none" strokeWidth="1.8" />
      <circle cx="46" cy="39" r="2" fill="#FF8A65" stroke="none" opacity="0.5" />
      <path d="M6 50 Q5 20 28 20 Q47 20 46 50 Z" fill="#22C55E" />
      <g fill="none" stroke="#14532D" strokeWidth="1.8">
        <path d="M16 34 L22 29 H32 L38 34 L32 40 H22 Z" />
        <path d="M22 29 L19 22 M32 29 L35 22 M16 34 L9 36 M38 34 L44 36 M22 40 L19 49 M32 40 L35 49" />
      </g>
      <path d="M13 28 Q15 24 20 22.5" fill="none" stroke="#fff" strokeWidth="2" opacity="0.65" />
    </>,
  ),

  // 20. A green frog sitting on a gold coin.
  'frog-coin': wrap(
    <g transform="translate(0 -3)">
      <ellipse cx="32" cy="55" rx="23" ry="7" fill={GOLD_DARK} />
      <ellipse cx="32" cy="52" rx="23" ry="7.5" fill={GOLD} />
      <ellipse cx="32" cy="52" rx="15.5" ry="4.2" fill="none" stroke={GOLD_DARK} strokeWidth="1.6" />
      <ellipse cx="32" cy="36" rx="17" ry="14" fill="#4ADE80" />
      <circle cx="21.5" cy="22.5" r="8" fill="#4ADE80" />
      <circle cx="42.5" cy="22.5" r="8" fill="#4ADE80" />
      <circle cx="21.5" cy="22.5" r="5.2" fill="#fff" />
      <circle cx="42.5" cy="22.5" r="5.2" fill="#fff" />
      <g stroke="none">
        <circle cx="22.5" cy="23" r="2.6" fill="#2A1B3D" />
        <circle cx="41.5" cy="23" r="2.6" fill="#2A1B3D" />
        <circle cx="21.7" cy="22" r="0.9" fill="#fff" />
        <circle cx="40.7" cy="22" r="0.9" fill="#fff" />
      </g>
      <ellipse cx="32" cy="43.5" rx="10.5" ry="6.5" fill="#BBF7D0" stroke="none" />
      <path d="M22.5 38.5 Q32 47.5 41.5 38.5" fill="none" strokeWidth="2.2" />
      <g stroke="none" opacity="0.5" fill="#FF8A65">
        <circle cx="18" cy="38" r="2.6" />
        <circle cx="46" cy="38" r="2.6" />
      </g>
      <ellipse cx="19.5" cy="49.5" rx="5.2" ry="3.2" fill="#4ADE80" />
      <ellipse cx="44.5" cy="49.5" rx="5.2" ry="3.2" fill="#4ADE80" />
    </g>,
  ),
}

/** Group 4: symbols. */
export const SYMBOL_ART: Record<(typeof SYMBOL_AVATARS)[number], ReactNode> = {
  // 21. A golden star with a sweet face.
  'star-gold': wrap(
    <>
      <path d="M32 5 L39.5 22 L58 23.5 L44 35.5 L48.5 54 L32 44.2 L15.5 54 L20 35.5 L6 23.5 L24.5 22 Z" fill={GOLD} strokeWidth="3.4" />
      <path d="M32 11 L37.5 24 L50.5 25.2 L40.5 33.6 L43.6 46.5 L32 39.6" fill="none" stroke={GOLD_LIGHT} strokeWidth="2.4" opacity="0.7" />
      <Eyes lx={26} rx={38} y={32} r={2.3} />
      <path d="M28.5 37.5 Q32 41 35.5 37.5" fill="none" strokeWidth="2" />
      <circle cx="22.5" cy="37" r="2.4" fill="#FF8A65" stroke="none" opacity="0.55" />
      <circle cx="41.5" cy="37" r="2.4" fill="#FF8A65" stroke="none" opacity="0.55" />
    </>,
  ),

  // 22. A rocket taking off.
  'rocket-up': wrap(
    <g transform="rotate(38 32 32)">
      <path d="M32 54 Q24 66 32 68 Q40 66 32 54 Z" fill="#FB923C" />
      <path d="M32 55 Q29 62 32 64 Q35 62 32 55 Z" fill="#FDE047" stroke="none" />
      <path d="M20 40 L10 52 L22 48 Z" fill="#EF4444" />
      <path d="M44 40 L54 52 L42 48 Z" fill="#EF4444" />
      <path d="M32 3 Q47 15 44 44 Q44 52 32 54 Q20 52 20 44 Q17 15 32 3 Z" fill="#F8FAFC" />
      <path d="M32 3 Q42 11 44 22 H20 Q22 11 32 3 Z" fill="#EF4444" />
      <circle cx="32" cy="32" r="6.6" fill="#38BDF8" strokeWidth="2.4" />
      <path d="M29.5 29.5 Q31 28 33 28.2" fill="none" stroke="#fff" strokeWidth="1.6" opacity="0.8" />
    </g>,
  ),

  // 23. A gold trophy.
  trophy: wrap(
    <>
      <path d="M17 16 Q4 15 7 28 Q9 36 19 36" fill="none" strokeWidth="8" />
      <path d="M47 16 Q60 15 57 28 Q55 36 45 36" fill="none" strokeWidth="8" />
      <path d="M17 16 Q4 15 7 28 Q9 36 19 36" fill="none" stroke={GOLD} strokeWidth="3.6" />
      <path d="M47 16 Q60 15 57 28 Q55 36 45 36" fill="none" stroke={GOLD} strokeWidth="3.6" />
      <path d="M15 8 H49 V26 Q49 43 32 43 Q15 43 15 26 Z" fill={GOLD} />
      <path d="M21 13 V26 Q21 34 26 38" fill="none" stroke="#fff" strokeWidth="2.6" opacity="0.7" />
      <path d="M32 17 L34 22.3 L39.6 22.7 L35.3 26.3 L36.7 31.8 L32 28.8 L27.3 31.8 L28.7 26.3 L24.4 22.7 L30 22.3 Z" fill="#fff" stroke="none" opacity="0.9" />
      <rect x="28" y="43" width="8" height="8" rx="2" fill={GOLD_DARK} />
      <rect x="17" y="50" width="30" height="9" rx="4" fill={GOLD} />
      <rect x="22" y="52.6" width="20" height="3" rx="1.5" fill={PINK_DARK} stroke="none" />
    </>,
  ),

  // 24. A blue diamond.
  diamond: wrap(
    <>
      <path d="M17 11 H47 L58 26 L32 57 L6 26 Z" fill="#38BDF8" strokeWidth="3" />
      <path d="M6 26 H58 L47 11 L32 26 L17 11 Z" fill="#7DD3FC" strokeWidth="2" />
      <path d="M32 26 L47 11 L58 26 Z" fill="#0EA5E9" strokeWidth="2" />
      <path d="M32 26 L32 57 M20 26 L32 57 M44 26 L32 57" fill="none" strokeWidth="1.8" opacity="0.75" />
      <path d="M13 24 L18 16" fill="none" stroke="#fff" strokeWidth="2.4" opacity="0.8" />
      <Sparkle x={54} y={10} r={6} fill="#fff" />
      <Sparkle x={9} y={48} r={4} fill={CREAM} />
    </>,
  ),
}
