import { ALL_BACKGROUNDS, AVATAR_IDS, DEFAULT_AVATAR, DEFAULT_BG, validateName, type AvatarId, type BackgroundId, type NameError, type Profile } from '@/lib/profile'
import type { FineRecord } from '@/lib/groupFund'

/**
 * Names and pictures inside a group fund. They are kept outside the chain: nothing here is ever written to the contract.
 *
 * The shared directory that would let members see each other's names does not exist yet. For now it is a MOCK kept in this
 * browser: your own choice is saved, and everyone else is shown as their wallet address unless the "simulated members"
 * demo is switched on. Swap `directory` for a real service later without touching the screens.
 */
export interface PublicIdentity {
  name: string
  avatar: AvatarId
  bg: BackgroundId
}

/** What you chose to show in one group. Until you agree to something else, only the short wallet address shows. */
export type GroupChoice = { mode: 'address' } | { mode: 'profile' } | { mode: 'custom'; identity: PublicIdentity }
export type ChoiceMode = GroupChoice['mode']
export const CHOICE_MODES: readonly ChoiceMode[] = ['address', 'profile', 'custom']
export const DEFAULT_CHOICE: GroupChoice = { mode: 'address' }

/** Accepts only a well-formed identity with a valid name. Anything else (including names from other people) counts as "not shared". */
export function sanitizeIdentity(value: unknown): PublicIdentity | null {
  if (!value || typeof value !== 'object') return null
  const v = value as Partial<PublicIdentity>
  if (typeof v.name !== 'string') return null
  const checked = validateName(v.name)
  if (!checked.ok) return null
  return {
    name: checked.name,
    avatar: AVATAR_IDS.includes(v.avatar as AvatarId) ? (v.avatar as AvatarId) : DEFAULT_AVATAR,
    bg: ALL_BACKGROUNDS.some((b) => b.id === v.bg) ? (v.bg as BackgroundId) : DEFAULT_BG,
  }
}

/** The identity a choice shows right now. A "use my profile" choice follows the profile, so renaming it updates every such group. */
export function choiceIdentity(choice: GroupChoice, profile: Profile | null): PublicIdentity | null {
  if (choice.mode === 'profile') return profile ? { name: profile.name, avatar: profile.avatar, bg: profile.bg } : null
  if (choice.mode === 'custom') return sanitizeIdentity(choice.identity)
  return null
}

/* ---------------------------------------------------------------- storage (this browser only) */

type ReadStore = Pick<Storage, 'getItem'>
type WriteStore = Pick<Storage, 'setItem' | 'removeItem'>

const lower = (a: string) => a.toLowerCase()
export const choiceKey = (me: string, fundId: number) => `lucky365-group-identity:${lower(me)}:${fundId}`
export const directoryKey = (fundId: number) => `lucky365-mock-directory:${fundId}`
export const reportsKey = (me: string) => `lucky365-name-reports:${lower(me)}`

export function loadChoice(me: string, fundId: number, store: ReadStore = localStorage): GroupChoice {
  try {
    const raw = JSON.parse(store.getItem(choiceKey(me, fundId)) ?? 'null') as { mode?: string; identity?: unknown } | null
    if (raw?.mode === 'profile') return { mode: 'profile' }
    if (raw?.mode === 'custom') {
      const identity = sanitizeIdentity(raw.identity)
      return identity ? { mode: 'custom', identity } : DEFAULT_CHOICE
    }
  } catch {
    /* damaged data counts as "not decided" */
  }
  return DEFAULT_CHOICE
}

export function saveChoice(me: string, fundId: number, choice: GroupChoice, store: WriteStore = localStorage): void {
  try {
    if (choice.mode === 'address') store.removeItem(choiceKey(me, fundId))
    else store.setItem(choiceKey(me, fundId), JSON.stringify(choice))
  } catch {
    /* storage unavailable */
  }
}

/** Everyone's published identity in one fund (mock directory). Entries that fail the checks are dropped. */
export function readDirectory(fundId: number, store: ReadStore = localStorage): Record<string, PublicIdentity> {
  const out: Record<string, PublicIdentity> = {}
  try {
    const raw = JSON.parse(store.getItem(directoryKey(fundId)) ?? '{}') as Record<string, unknown>
    for (const [address, value] of Object.entries(raw)) {
      const identity = sanitizeIdentity(value)
      if (identity) out[lower(address)] = identity
    }
  } catch {
    /* damaged data counts as empty */
  }
  return out
}

/** Shares (or stops sharing, with null) your identity in one fund. */
export function publishIdentity(fundId: number, address: string, identity: PublicIdentity | null, store: ReadStore & WriteStore = localStorage): void {
  try {
    const all = readDirectory(fundId, store)
    if (identity) all[lower(address)] = identity
    else delete all[lower(address)]
    if (Object.keys(all).length === 0) store.removeItem(directoryKey(fundId))
    else store.setItem(directoryKey(fundId), JSON.stringify(all))
  } catch {
    /* storage unavailable */
  }
}

/* ---------------------------------------------------------------- reports about names */

export const REPORT_REASONS = ['impersonation', 'offensive', 'scam', 'other'] as const
export type ReportReason = (typeof REPORT_REASONS)[number]
export const REPORT_NOTE_MAX = 100

export interface NameReport {
  fundId: number
  target: string
  reason: ReportReason
  note?: string
  at: number
}

export function loadReports(me: string, store: ReadStore = localStorage): NameReport[] {
  try {
    const raw = JSON.parse(store.getItem(reportsKey(me)) ?? '[]') as unknown
    if (!Array.isArray(raw)) return []
    return (raw as Partial<NameReport>[]).filter(
      (r): r is NameReport => !!r && typeof r.fundId === 'number' && typeof r.target === 'string' && REPORT_REASONS.includes(r.reason as ReportReason) && typeof r.at === 'number',
    )
  } catch {
    return []
  }
}

export const isReported = (reports: readonly NameReport[], fundId: number, target: string) => reports.some((r) => r.fundId === fundId && lower(r.target) === lower(target))

/** Records a report. This mock keeps it on this device and hides that member's name for you; nothing is sent anywhere. */
export function addReport(me: string, report: Omit<NameReport, 'at'>, now: number, store: ReadStore & WriteStore = localStorage): NameReport[] {
  const list = loadReports(me, store)
  if (isReported(list, report.fundId, report.target)) return list
  const note = report.note?.trim().slice(0, REPORT_NOTE_MAX)
  const next = [...list, { ...report, ...(note ? { note } : {}), at: now }]
  try {
    store.setItem(reportsKey(me), JSON.stringify(next))
  } catch {
    /* storage unavailable */
  }
  return next
}

/** Undo: show the name again. */
export function removeReport(me: string, fundId: number, target: string, store: ReadStore & WriteStore = localStorage): NameReport[] {
  const next = loadReports(me, store).filter((r) => !(r.fundId === fundId && lower(r.target) === lower(target)))
  try {
    store.setItem(reportsKey(me), JSON.stringify(next))
  } catch {
    /* storage unavailable */
  }
  return next
}

/* ---------------------------------------------------------------- what a screen shows */

export interface MemberView {
  address: string
  /** The name and picture to show, or null for "address only". */
  identity: PublicIdentity | null
  isMe: boolean
  isDemo: boolean
  /** You reported this name, so it is hidden for you. */
  hiddenByReport: boolean
}

export interface ResolveInput {
  address: string
  me: string | undefined
  myChoice: GroupChoice
  myProfile: Profile | null
  directory: Record<string, PublicIdentity>
  reports: readonly NameReport[]
  fundId: number
  demo: boolean
}

export function resolveMember(input: ResolveInput): MemberView {
  const { address, me, fundId } = input
  const isMe = me !== undefined && lower(address) === lower(me)
  const demoIdentity = input.demo ? demoIdentityOf(address) : undefined
  const isDemo = demoIdentity !== undefined
  const shared = isMe ? choiceIdentity(input.myChoice, input.myProfile) : isDemo ? sanitizeIdentity(demoIdentity) : (input.directory[lower(address)] ?? null)
  const hiddenByReport = !isMe && shared !== null && isReported(input.reports, fundId, address)
  return { address, identity: hiddenByReport ? null : shared, isMe, isDemo, hiddenByReport }
}

/* ---------------------------------------------------------------- simulated members (demo only) */

/** Made-up members for trying the screens. These addresses are not real wallets. */
export const DEMO_MEMBERS: readonly { address: string; identity: unknown; stats: { deposit: bigint; fines: number } }[] = [
  { address: '0xDE00000000000000000000000000000000000001', identity: { name: 'Lan Heo 🐷', avatar: 'pig-hat', bg: 'navy' }, stats: { deposit: 120_000_000n, fines: 3 } },
  { address: '0xDE00000000000000000000000000000000000002', identity: { name: 'Minh Béo', avatar: 'panda-coin', bg: 'teal' }, stats: { deposit: 80_000_000n, fines: 1 } },
  { address: '0xDE00000000000000000000000000000000000003', identity: null, stats: { deposit: 50_000_000n, fines: 2 } },
  { address: '0xDE00000000000000000000000000000000000004', identity: { name: 'Vịt Bầu', avatar: 'duck-umbrella', bg: 'purple' }, stats: { deposit: 40_000_000n, fines: 0 } },
  { address: '0xDE00000000000000000000000000000000000005', identity: { name: 'Thần Tài', avatar: 'cat-wave', bg: 'orange' }, stats: { deposit: 30_000_000n, fines: 0 } },
  // A name someone else made up that breaks the naming rules: it is refused and only the address shows.
  { address: '0xDE00000000000000000000000000000000000006', identity: { name: 'Admin Support', avatar: 'star-gold', bg: 'red' }, stats: { deposit: 20_000_000n, fines: 0 } },
]

const demoByAddress = new Map(DEMO_MEMBERS.map((m) => [lower(m.address), m.identity]))
export const isDemoAddress = (address: string) => demoByAddress.has(lower(address))
export const demoIdentityOf = (address: string): unknown => demoByAddress.get(lower(address))

export const DEMO_RULE_NAMES: Record<number, string> = { 900: 'Đi muộn (mô phỏng)', 901: 'Bùng kèo (mô phỏng)' }

/** Finished wheel results of the simulated members, for the hall of fame and shame. */
export function demoFines(fundId: number, now: number): FineRecord[] {
  const day = 86_400
  const rows: [number, number, number, bigint, string][] = [
    [1, 900, 40, 30_000_000n, 'trễ 30 phút'],
    [1, 901, 36, 50_000_000n, 'bùng kèo cà phê'],
    [1, 900, 31, 20_000_000n, 'trễ 15 phút'],
    [2, 900, 28, 40_000_000n, 'trễ cả buổi'],
    [3, 901, 20, 60_000_000n, 'không báo trước'],
    [3, 900, 12, 0n, 'trễ 20 phút'],
    [3, 900, 5, 25_000_000n, 'trễ 20 phút'],
  ]
  return rows.map(([who, ruleId, daysAgo, fine, reason], i) => ({
    fundId,
    caseId: 9000 + i,
    accused: DEMO_MEMBERS[who - 1].address,
    ruleId,
    reason,
    fine,
    outcome: i % 8,
    waived: fine === 0n,
    ts: Math.floor(now / 1000) - daysAgo * day,
  }))
}

/* ---------------------------------------------------------------- the choice form */


/** What the "Dùng tên và hình này trong nhóm?" form holds while you are filling it in. */
export interface ChoiceDraft {
  mode: ChoiceMode
  name: string
  avatar: AvatarId
  bg: BackgroundId
}

export const DEFAULT_DRAFT: ChoiceDraft = { mode: 'address', name: '', avatar: DEFAULT_AVATAR, bg: DEFAULT_BG }

export function draftFromChoice(choice: GroupChoice, profile: Profile | null): ChoiceDraft {
  if (choice.mode === 'custom') return { mode: 'custom', ...choice.identity }
  // Start a custom name from the profile when there is one, so it is quick to adjust.
  return { mode: choice.mode, name: profile?.name ?? '', avatar: profile?.avatar ?? DEFAULT_AVATAR, bg: profile?.bg ?? DEFAULT_BG }
}

export function draftToChoice(draft: ChoiceDraft, profile: Profile | null): { ok: true; choice: GroupChoice } | { ok: false; error: NameError | 'noProfile' } {
  if (draft.mode === 'address') return { ok: true, choice: DEFAULT_CHOICE }
  if (draft.mode === 'profile') return profile ? { ok: true, choice: { mode: 'profile' } } : { ok: false, error: 'noProfile' }
  const checked = validateName(draft.name)
  if (!checked.ok) return { ok: false, error: checked.error }
  return { ok: true, choice: { mode: 'custom', identity: { name: checked.name, avatar: draft.avatar, bg: draft.bg } } }
}
