import type { ReactNode } from 'react'
import { Art, GOLD, GOLD_DARK, GOLD_LIGHT, PINK_DARK, PigHead, Sparkle, Zed } from '@/components/AvatarArtKit'
import type { PIG_AVATARS } from '@/lib/profile'

const wrap = (children: ReactNode) => <Art>{children}</Art>

/** Group 1: eight piggy banks. */
export const PIG_ART: Record<(typeof PIG_AVATARS)[number], ReactNode> = {
  // 1. The basic pink piggy: round eyes, rosy cheeks.
  'pig-basic': wrap(<PigHead />),

  // 2. A yellow hat.
  'pig-hat': wrap(
    <>
      <PigHead slot={false} />
      <path d="M17 24 Q16 5 32 5 Q48 5 47 24 Z" fill={GOLD} />
      <rect x="11" y="20" width="42" height="7" rx="3.5" fill={GOLD_DARK} />
      <rect x="17" y="15.5" width="30" height="4.5" rx="2" fill="#D97706" stroke="none" />
      <path d="M23 11 Q26 8 30 8" fill="none" stroke="#fff" strokeWidth="1.8" opacity="0.7" />
    </>,
  ),

  // 3. Sunglasses.
  'pig-shades': wrap(
    <>
      <PigHead
        eyes={
          <g>
            <rect x="12" y="28" width="17.5" height="11" rx="5" fill="#1F2A44" />
            <rect x="34.5" y="28" width="17.5" height="11" rx="5" fill="#1F2A44" />
            <path d="M29.5 32 H34.5" fill="none" />
            <path d="M15.5 31.5 L19.5 31.5 M38 31.5 L42 31.5" stroke="#9FB4E8" strokeWidth="1.6" fill="none" />
          </g>
        }
      />
    </>,
  ),

  // 4. Hugging a gold coin.
  'pig-coin': wrap(
    <>
      <g transform="translate(4.8 -2) scale(0.85)">
        <PigHead />
      </g>
      <circle cx="32" cy="49" r="11.5" fill={GOLD} />
      <circle cx="32" cy="49" r="7.6" fill="none" stroke={GOLD_DARK} strokeWidth="1.8" />
      <path d="M28.5 45.5 Q30 43.8 32 43.8" fill="none" stroke="#fff" strokeWidth="1.8" opacity="0.8" />
      <ellipse cx="20.5" cy="50" rx="5" ry="3.6" fill={PINK_DARK} />
      <ellipse cx="43.5" cy="50" rx="5" ry="3.6" fill={PINK_DARK} />
    </>,
  ),

  // 5. A superhero cape and a small star badge.
  'pig-hero': wrap(
    <>
      <path d="M12 34 Q-3 48 2 63 Q32 57 62 63 Q67 48 52 34 Z" fill="#EF4444" />
      <path d="M12 40 Q6 50 6 58 M52 40 Q58 50 58 58" fill="none" stroke="#B91C1C" strokeWidth="1.8" />
      <g transform="translate(3.2 -5) scale(0.9)">
        <PigHead />
      </g>
      <circle cx="32" cy="51" r="4.2" fill={GOLD} />
      <path d="M32 48.2 L33.1 50.2 L35.3 50.5 L33.7 52 L34.1 54.2 L32 53.1 L29.9 54.2 L30.3 52 L28.7 50.5 L30.9 50.2 Z" fill="#fff" stroke="none" />
    </>,
  ),

  // 6. A graduation cap with a gold tassel.
  'pig-grad': wrap(
    <>
      <PigHead slot={false} />
      <path d="M21 22 V30 Q32 37 43 30 V22 Z" fill="#33477F" />
      <path d="M6 20 L32 8 L58 20 L32 32 Z" fill="#1F2A44" />
      <path d="M32 20 L52 21.5 V34" fill="none" stroke={GOLD} strokeWidth="2.2" />
      <circle cx="52" cy="36.5" r="3" fill={GOLD} />
      <path d="M17 18 L30 12" fill="none" stroke="#9FB4E8" strokeWidth="1.6" opacity="0.8" />
    </>,
  ),

  // 7. Fast asleep, with z z z.
  'pig-zzz': wrap(
    <>
      <g transform="translate(-7 8) scale(0.88)">
        <PigHead
          mouth="none"
          eyes={
            <g fill="none" strokeWidth="2.4">
              <path d="M17.5 34 Q22 38.5 26.5 34" />
              <path d="M37.5 34 Q42 38.5 46.5 34" />
            </g>
          }
        />
        <path d="M29.5 49.5 Q32 51 34.5 49.5" fill="none" />
      </g>
      <Zed x={44} y={27} s={5} />
      <Zed x={47.5} y={17} s={6.5} />
      <Zed x={43} y={5.5} s={8} />
    </>,
  ),

  // 8. A big smile and sparkles.
  'pig-happy': wrap(
    <>
      <PigHead
        mouth="open"
        eyes={
          <g fill="none" strokeWidth="2.6">
            <path d="M17.5 36 Q22 29.5 26.5 36" />
            <path d="M37.5 36 Q42 29.5 46.5 36" />
          </g>
        }
      />
      <path d="M29 53 Q32 51.5 35 53" fill={PINK_DARK} stroke="none" />
      <Sparkle x={9} y={14} r={6} />
      <Sparkle x={56} y={13} r={5} fill={GOLD} />
      <Sparkle x={54} y={52} r={4} />
      <circle cx="13" cy="54" r="1.8" fill={GOLD_LIGHT} stroke="none" />
    </>,
  ),
}

