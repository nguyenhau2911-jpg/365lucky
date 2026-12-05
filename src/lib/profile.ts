/**
 * The profile ("Hồ sơ"): a display name, an avatar picked from a fixed set and a background colour.
 * It lives only in this browser, kept separately for each wallet address, and is never written onchain.
 */
export const NAME_MIN = 2
export const NAME_MAX = 20

/** The 24 pictures offered today, in four groups. */
export const PIG_AVATARS = ['pig-basic', 'pig-hat', 'pig-shades', 'pig-coin', 'pig-hero', 'pig-grad', 'pig-zzz', 'pig-happy'] as const
export const LUCK_AVATARS = ['coin-smile', 'cat-wave', 'blossom', 'gold-pot', 'lucky-clover', 'lucky-seven'] as const
export const ANIMAL_AVATARS = ['fox-hat', 'panda-coin', 'owl-glasses', 'duck-umbrella', 'turtle', 'frog-coin'] as const
export const SYMBOL_AVATARS = ['star-gold', 'rocket-up', 'trophy', 'diamond'] as const
/** The first set of pictures. They stay valid so nobody who picked one loses it. */
export const LEGACY_AVATARS = ['pig-classic', 'pig-crown', 'pig-sleepy', 'pig-cool', 'pig-heart', 'pig-party', 'cat-lucky', 'bear', 'bunny', 'coin', 'clover', 'star', 'rocket', 'flower'] as const

export const AVATAR_GROUPS = [
  { id: 'pigs', ids: PIG_AVATARS },
  { id: 'luck', ids: LUCK_AVATARS },
  { id: 'animals', ids: ANIMAL_AVATARS },
  { id: 'symbols', ids: SYMBOL_AVATARS },
] as const
export type AvatarGroupId = (typeof AVATAR_GROUPS)[number]['id'] | 'legacy'

export const AVATAR_IDS = [...PIG_AVATARS, ...LUCK_AVATARS, ...ANIMAL_AVATARS, ...SYMBOL_AVATARS, ...LEGACY_AVATARS] as const
export type AvatarId = (typeof AVATAR_IDS)[number]
export const isLegacyAvatar = (id: AvatarId): boolean => (LEGACY_AVATARS as readonly string[]).includes(id)

/** The group a picture belongs to (the old pictures form their own small group). */
export const groupOfAvatar = (id: AvatarId): AvatarGroupId => AVATAR_GROUPS.find((g) => (g.ids as readonly string[]).includes(id))?.id ?? 'legacy'

/** The eight background colours offered today. */
export const BACKGROUNDS = [
  { id: 'navy', color: '#2A3D7A' },
  { id: 'teal', color: '#2DD4BF' },
  { id: 'gold', color: '#F7C65A' },
  { id: 'orange', color: '#FB923C' },
  { id: 'pink', color: '#F9A8D4' },
  { id: 'purple', color: '#A78BFA' },
  { id: 'red', color: '#F87171' },
  { id: 'gray', color: '#94A3B8' },
] as const
/** Colours from the first set. They stay valid so a saved choice keeps its look. */
export const LEGACY_BACKGROUNDS = [
  { id: 'mint', color: '#6EE7B7' },
  { id: 'sky', color: '#7DD3FC' },
  { id: 'lilac', color: '#C4B5FD' },
  { id: 'coral', color: '#FDA4AF' },
  { id: 'peach', color: '#FDBA74' },
  { id: 'lime', color: '#BEF264' },
  { id: 'slate', color: '#CBD5E1' },
] as const
export const ALL_BACKGROUNDS = [...BACKGROUNDS, ...LEGACY_BACKGROUNDS] as const
export type BackgroundId = (typeof ALL_BACKGROUNDS)[number]['id']
export const isLegacyBackground = (id: BackgroundId): boolean => LEGACY_BACKGROUNDS.some((b) => b.id === id)

export interface Profile {
  name: string
  avatar: AvatarId
  bg: BackgroundId
}

/** What shows before anyone picks: the basic pink piggy. */
export const DEFAULT_AVATAR: AvatarId = 'pig-basic'
export const DEFAULT_BG: BackgroundId = 'gold'

export const backgroundColor = (id: BackgroundId): string => ALL_BACKGROUNDS.find((b) => b.id === id)?.color ?? BACKGROUNDS[2].color

/* ---------------------------------------------------------------- the name */

export type NameError = 'short' | 'long' | 'address' | 'reserved' | 'chars'
export type NameResult = { ok: true; name: string } | { ok: false; error: NameError }

type SegmenterConstructor = new (locale?: string, options?: { granularity: 'grapheme' }) => { segment(text: string): Iterable<unknown> }
const SegmenterImpl = (Intl as unknown as { Segmenter?: SegmenterConstructor }).Segmenter
const segmenter = SegmenterImpl ? new SegmenterImpl(undefined, { granularity: 'grapheme' }) : null

/** Counts what a person sees as one character: an emoji with a skin tone or a flag counts once. */
export function graphemeCount(text: string): number {
  return segmenter ? [...segmenter.segment(text)].length : Array.from(text).length
}

/** Trims, joins accented letters into their usual form and turns any run of spaces into one space. */
export function cleanName(raw: string): string {
  return raw.normalize('NFC').replace(/\s+/gu, ' ').trim()
}

const ALLOWED = /^[\p{Script=Latin}\p{Nd}\p{M}\p{Extended_Pictographic}\p{Emoji_Modifier}\p{Regional_Indicator} ._'\-\u200D\uFE0F\u20E3]$/u
const HAS_VISIBLE = /[\p{L}\p{Nd}\p{Extended_Pictographic}\p{Regional_Indicator}]/u

/** Words that would let someone pass for the app, its makers or its staff. Compared after removing accents and look-alike digits. */
const RESERVED_WORDS = ['admin', 'administrator', 'support', 'moderator', 'official', 'arc', 'circle', 'owner', 'staff', 'system', 'root', 'bot', 'mod', 'lucky365', '365lucky']
/** For these the word may also be glued to something else (adminvn, support01). */
const RESERVED_GLUED = ['admin', 'administrator', 'support', 'moderator', 'official']
/** Phrases with spaces removed, matched anywhere in the name. */
const RESERVED_PHRASES = ['chuapp', 'quantri', 'hotro', 'cskh', 'nhanvien', 'chusohuu', 'appowner', 'ownerapp', 'bophan', 'doingu', 'boquantri', 'dichvu']

const LEET: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', $: 's', '!': 'i' }

/** A plain lowercase form without accents, joiners or look-alike symbols, for comparing against the reserved list. */
function skeleton(name: string): string {
  return name
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/[\u200B-\u200D\uFEFF\u2060]/g, '')
}

function tokenForms(token: string): string[] {
  const deleet = [...token].map((c) => LEET[c] ?? c).join('')
  const noDigits = token.replace(/\d+/g, '')
  const deleetNoDigits = deleet.replace(/\d+/g, '')
  return [...new Set([token, deleet, noDigits, deleetNoDigits])].filter(Boolean)
}

/** True when the name could pass for the app, an admin, support or the owner. */
export function looksOfficial(name: string): boolean {
  const flat = skeleton(name)
  const tokens = flat.split(/[^a-z0-9@$!]+/).filter(Boolean)
  const joined = flat.replace(/[^a-z0-9@$!]/g, '')
  const candidates = new Set<string>()
  for (const token of tokens) for (const f of tokenForms(token)) candidates.add(f)
  for (const f of tokenForms(joined)) candidates.add(f)
  for (const c of candidates) if (RESERVED_WORDS.includes(c)) return true
  for (const c of candidates) {
    for (const word of RESERVED_GLUED) {
      if (c.length <= word.length + 6 && (c.startsWith(word) || c.endsWith(word))) return true
    }
  }
  const joinedForms = tokenForms(joined)
  return RESERVED_PHRASES.some((p) => joinedForms.some((f) => f.includes(p)))
}

export function validateName(raw: string): NameResult {
  const name = cleanName(raw)
  if (/^0x/i.test(name)) return { ok: false, error: 'address' }
  for (const ch of name) if (!ALLOWED.test(ch)) return { ok: false, error: 'chars' }
  if (name.length > 0 && !HAS_VISIBLE.test(name)) return { ok: false, error: 'chars' }
  const count = graphemeCount(name)
  if (count < NAME_MIN) return { ok: false, error: 'short' }
  if (count > NAME_MAX) return { ok: false, error: 'long' }
  if (looksOfficial(name)) return { ok: false, error: 'reserved' }
  return { ok: true, name }
}

/* ---------------------------------------------------------------- showing it */

export const shortAddress = (address: string): string => (address.length > 12 ? `${address.slice(0, 6)}...${address.slice(-4)}` : address)

/** The name to show: the chosen name, or the shortened wallet address when none was set. */
export const displayName = (address: string, profile: Profile | null): string => profile?.name ?? shortAddress(address)

/* ---------------------------------------------------------------- saving it in this browser */

const KEY = 'lucky365-profile'
export const profileKey = (address: string): string => `${KEY}:${address.toLowerCase()}`

type ReadStore = Pick<Storage, 'getItem'>
type WriteStore = Pick<Storage, 'setItem' | 'removeItem'>

/** Reads a saved profile. Anything damaged or no longer valid is treated as "no profile". */
export function loadProfile(address: string, store: ReadStore = localStorage): Profile | null {
  try {
    const raw = JSON.parse(store.getItem(profileKey(address)) ?? 'null') as Partial<Profile> | null
    if (!raw || typeof raw !== 'object' || typeof raw.name !== 'string') return null
    const checked = validateName(raw.name)
    if (!checked.ok) return null
    return {
      name: checked.name,
      avatar: AVATAR_IDS.includes(raw.avatar as AvatarId) ? (raw.avatar as AvatarId) : DEFAULT_AVATAR,
      bg: ALL_BACKGROUNDS.some((b) => b.id === raw.bg) ? (raw.bg as BackgroundId) : DEFAULT_BG,
    }
  } catch {
    return null
  }
}

export function saveProfile(address: string, profile: Profile, store: WriteStore = localStorage): void {
  try {
    store.setItem(profileKey(address), JSON.stringify(profile))
  } catch {
    /* storage unavailable */
  }
}

export function clearProfile(address: string, store: WriteStore = localStorage): void {
  try {
    store.removeItem(profileKey(address))
  } catch {
    /* storage unavailable */
  }
}
