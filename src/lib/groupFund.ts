import { bytesToHex, isHex, keccak256, type Hex } from 'viem'

/** Rules, labels and small calculations for the group fund ("Quỹ nhóm"). Display and input checks only; the contract enforces everything. */

export const MIN_MEMBERS = 2
export const MAX_MEMBERS = 10
export const MAX_RULES = 20
export const MAX_NAME_BYTES = 40
export const MAX_TEXT_BYTES = 140
/** The contract refuses any single fine above this (100 USDC, 6 decimals). */
export const MAX_FINE_CAP = 100_000_000n
export const SLOTS = 8
export const CASE_VOTE_SECONDS = 48 * 3600
export const SPIN_GRACE_SECONDS = 72 * 3600

export const FUND_STATUS = { Open: 0, Closed: 1 } as const
/** Order of the contract's CaseStatus enum. */
export const CASE_STATUS = { Voting: 0, Confirmed: 1, Rejected: 2, Spinning: 3, Fined: 4 } as const
export const SPEND_STATUS = { Pending: 0, Executed: 1, Rejected: 2, Cancelled: 3 } as const
export const PROPOSAL_STATUS = { Pending: 0, Applied: 1, Rejected: 2 } as const
export const RULE_KIND = { Add: 0, Edit: 1, Remove: 2 } as const
export const VOTE_KIND = { Case: 0, Rule: 1, Spend: 2 } as const

export const byteLength = (text: string): number => new TextEncoder().encode(text).length

/** More than half of the eligible voters. */
export const neededVotes = (eligible: number): number => Math.floor(eligible / 2) + 1

export interface Slot {
  /** USDC base units. */
  amount: bigint
  /** True for the optional "no fine this time" slot. */
  waive: boolean
}

/**
 * The wheel's slots, in the contract's order: eight amounts from min to max in equal steps
 * (min + (max - min) * i / 7, rounded down) and, only when the fund allows it, a ninth "waive" slot.
 */
export function wheelSlots(minFine: bigint, maxFine: bigint, allowWaive: boolean): Slot[] {
  const slots: Slot[] = []
  for (let i = 0; i < SLOTS; i++) slots.push({ amount: minFine + ((maxFine - minFine) * BigInt(i)) / BigInt(SLOTS - 1), waive: false })
  if (allowWaive) slots.push({ amount: 0n, waive: true })
  return slots
}

/** A fresh secret invite code and the hash the contract stores (keccak256 of the code bytes). */
export function newInviteCode(): { code: Hex; hash: Hex } {
  const bytes = new Uint8Array(16)
  crypto.getRandomValues(bytes)
  const code = bytesToHex(bytes)
  return { code, hash: keccak256(code) }
}

export const inviteHashOf = (code: Hex): Hex => keccak256(code)

/** The link a member sends to a friend: it opens the app on the join screen for that fund. */
export function buildInviteLink(base: string, fundId: number | bigint, code?: Hex): string {
  const url = new URL(base)
  url.searchParams.set('quy', String(fundId))
  if (code) url.searchParams.set('ma', code)
  return url.toString()
}

export interface InviteParams {
  fundId: number
  code?: Hex
}

/** Reads ?quy=ID&ma=CODE from a URL search string. Returns null when it is not an invite link. */
export function parseInviteParams(search: string): InviteParams | null {
  const p = new URLSearchParams(search)
  const id = p.get('quy')
  if (!id || !/^\d{1,9}$/.test(id) || Number(id) < 1) return null
  const code = p.get('ma')
  return { fundId: Number(id), code: code && isHex(code) && code.length >= 34 && code.length <= 130 ? (code) : undefined }
}

/** The fund's goal shown as a share of the current total (pool plus deposits), 0 to 100 with one decimal. */
export function goalPct(total: bigint, goal: bigint): number {
  if (goal <= 0n) return 0
  const tenths = (total * 1000n) / goal
  return Number(tenths > 1000n ? 1000n : tenths) / 10
}

/* ---------------------------------------------------------------- hall of fame and shame */

export interface FineRecord {
  fundId: number
  caseId: number
  accused: string
  ruleId: number
  reason: string
  /** Fine charged, USDC base units (0 when waived). */
  fine: bigint
  outcome: number
  waived: boolean
  ts: number
}

export interface MemberStat {
  member: string
  fines: number
  total: bigint
}

export interface Hall {
  /** Most fined first. */
  blacklist: MemberStat[]
  /** Members who have never been fined, in the order given. */
  goldList: string[]
  /** Total fined per rule id, USDC base units, most fined first. */
  perRule: { ruleId: number; total: bigint; count: number }[]
  /** Newest first. */
  history: FineRecord[]
  /** Rule id the top member was fined for most often. */
  kingRule?: number
}

/** Aggregates the finished spins of one fund. `members` are the current members, used for the "never fined" list. */
export function buildHall(records: readonly FineRecord[], members: readonly string[]): Hall {
  const byMember = new Map<string, MemberStat>()
  const byRule = new Map<number, { ruleId: number; total: bigint; count: number }>()
  const ruleCountByMember = new Map<string, Map<number, number>>()
  for (const r of records) {
    if (r.waived) continue
    const who = r.accused.toLowerCase()
    const m = byMember.get(who) ?? { member: r.accused, fines: 0, total: 0n }
    m.fines += 1
    m.total += r.fine
    byMember.set(who, m)
    const rule = byRule.get(r.ruleId) ?? { ruleId: r.ruleId, total: 0n, count: 0 }
    rule.total += r.fine
    rule.count += 1
    byRule.set(r.ruleId, rule)
    const rc = ruleCountByMember.get(who) ?? new Map<number, number>()
    rc.set(r.ruleId, (rc.get(r.ruleId) ?? 0) + 1)
    ruleCountByMember.set(who, rc)
  }
  const blacklist = [...byMember.values()].sort((a, b) => b.fines - a.fines || (a.total < b.total ? 1 : a.total > b.total ? -1 : 0))
  const goldList = members.filter((m) => !byMember.has(m.toLowerCase()))
  const perRule = [...byRule.values()].sort((a, b) => (a.total < b.total ? 1 : a.total > b.total ? -1 : b.count - a.count))
  const history = [...records].sort((a, b) => b.ts - a.ts || b.caseId - a.caseId)
  let kingRule: number | undefined
  if (blacklist[0]) {
    const counts = ruleCountByMember.get(blacklist[0].member.toLowerCase())
    if (counts) kingRule = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]?.[0]
  }
  return { blacklist, goldList, perRule, history, kingRule }
}
