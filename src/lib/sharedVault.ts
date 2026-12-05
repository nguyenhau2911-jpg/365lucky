import { getAddress, isAddress } from 'viem'

/** Rules and helpers for the shared savings wallet ("Ví chung"). Display and input checks only; the contract enforces everything. */

export const MIN_MEMBERS = 2
export const MAX_MEMBERS = 5
export const MAX_NAME_BYTES = 40
export const MAX_REASON_BYTES = 140
export const PROPOSAL_LIFETIME_SECONDS = 7 * 86_400

const SCALE = 1_000_000n // 6-decimal USDC

export const byteLength = (text: string): number => new TextEncoder().encode(text).length

/** The goal typed in VND as USDC base units, rounded up so the goal is never lower than what was typed. */
export function goalUsdcFromVnd(vnd: number, rate: bigint): bigint {
  return (BigInt(Math.ceil(vnd)) * SCALE + rate - 1n) / rate
}

/** A typed amount (USDC or whole VND) as raw USDC units. VND rounds up for a deposit and down for a withdrawal. Null if invalid or zero. */
export function amountTextToRaw(text: string, unit: 'USDC' | 'VND', rate: bigint | undefined, round: 'up' | 'down'): bigint | null {
  const t = text.trim()
  if (unit === 'VND') {
    if (rate === undefined || !/^\d+$/.test(t)) return null
    const raw = (BigInt(t) * SCALE + (round === 'up' ? rate - 1n : 0n)) / rate
    return raw > 0n ? raw : null
  }
  const m = /^(\d+)(?:[.,](\d{0,6}))?$/.exec(t)
  if (!m) return null
  const raw = BigInt(m[1]) * SCALE + BigInt((m[2] ?? '').padEnd(6, '0') || '0')
  return raw > 0n ? raw : null
}

export interface ParsedMembers {
  addresses: `0x${string}`[]
  /** Pieces that are not valid addresses. */
  invalid: string[]
  /** Addresses that appear more than once (case-insensitive). */
  duplicates: `0x${string}`[]
}

/** Splits pasted text (new lines, commas, spaces) into checksummed, unique addresses. */
export function parseMembers(text: string): ParsedMembers {
  const pieces = text.split(/[\s,;]+/).filter(Boolean)
  const addresses: `0x${string}`[] = []
  const invalid: string[] = []
  const duplicates: `0x${string}`[] = []
  const seen = new Set<string>()
  for (const piece of pieces) {
    if (!isAddress(piece, { strict: false })) {
      invalid.push(piece)
      continue
    }
    const checksummed = getAddress(piece)
    const key = checksummed.toLowerCase()
    if (seen.has(key)) {
      if (!duplicates.includes(checksummed)) duplicates.push(checksummed)
      continue
    }
    seen.add(key)
    addresses.push(checksummed)
  }
  return { addresses, invalid, duplicates }
}

export type CreateError = 'name' | 'goalName' | 'goal' | 'members' | 'invalidAddress' | 'duplicate' | 'creator' | 'threshold'

export interface CreateInput {
  name: string
  goalName: string
  goalVnd: number
  members: readonly string[]
  threshold: number
  creator: string
  invalid?: number
  duplicates?: number
}

/** The first problem with the create form, or null. Mirrors the contract's checks so the person sees the reason before signing. */
export function validateCreate(i: CreateInput): CreateError | null {
  const nameLen = byteLength(i.name.trim())
  if (nameLen < 1 || nameLen > MAX_NAME_BYTES) return 'name'
  const goalLen = byteLength(i.goalName.trim())
  if (goalLen < 1 || goalLen > MAX_NAME_BYTES) return 'goalName'
  if (!Number.isInteger(i.goalVnd) || i.goalVnd <= 0) return 'goal'
  if ((i.invalid ?? 0) > 0) return 'invalidAddress'
  if ((i.duplicates ?? 0) > 0) return 'duplicate'
  if (i.members.length < MIN_MEMBERS || i.members.length > MAX_MEMBERS) return 'members'
  if (!i.members.some((m) => m.toLowerCase() === i.creator.toLowerCase())) return 'creator'
  if (i.threshold < MIN_MEMBERS || i.threshold > i.members.length) return 'threshold'
  return null
}

/** Allowed signature thresholds for n members: 2 up to n. */
export const thresholdOptions = (n: number): number[] => (n < MIN_MEMBERS ? [] : Array.from({ length: n - MIN_MEMBERS + 1 }, (_, i) => i + MIN_MEMBERS))

/* Contract enums, in contract order. */
export const KIND = { Withdraw: 0, AddMember: 1, RemoveMember: 2, SetThreshold: 3 } as const
export const PROPOSAL_STATE = { Waiting: 0, Ready: 1, Executed: 2, Cancelled: 3, Expired: 4 } as const

/** Share of the goal reached, 0 to 100 with one decimal. */
export function goalPct(balance: bigint, goal: bigint): number {
  if (goal <= 0n) return 0
  const tenths = (balance * 1000n) / goal
  return Number(tenths > 1000n ? 1000n : tenths) / 10
}
