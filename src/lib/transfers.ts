import { getAddress, isAddress, zeroAddress, type Address, type Hex } from 'viem'
import { USDC_ADDRESS } from '@/lib/savings'
import { parseUsdc } from '@/onchain-money'

/**
 * USDC kept in the wallet when you press Max. On Arc, gas is paid in the same USDC balance,
 * and a USDC transfer costs a fraction of a cent, so 0.02 USDC leaves a wide safety margin.
 */
export const GAS_RESERVE = parseUsdc('0.02')

export type RecipientCheck = 'empty' | 'format' | 'checksum' | 'zero' | 'self' | 'usdc' | 'ok'

export function checkRecipient(value: string, own: Address | undefined): RecipientCheck {
  const v = value.trim()
  if (v === '') return 'empty'
  if (!isAddress(v, { strict: false })) return 'format'
  if (!isAddress(v, { strict: true })) return 'checksum'
  const address = getAddress(v)
  if (address === zeroAddress) return 'zero'
  if (own && address === getAddress(own)) return 'self'
  if (address === getAddress(USDC_ADDRESS)) return 'usdc'
  return 'ok'
}

/** Parses a USDC amount typed by the user; null if empty, invalid or zero. */
export function parseSendAmount(text: string): bigint | null {
  const v = text.trim()
  if (v === '') return null
  try {
    const value = parseUsdc(v)
    return value > 0n ? value : null
  } catch {
    return null
  }
}

export interface TransferRecord {
  hash: Hex
  to: Address
  /** Raw USDC units as a decimal string. */
  amount: string
  /** Milliseconds since the epoch. */
  at: number
  ok: boolean
  /** A note you can add or edit later. It lives in this browser only, not on the blockchain. */
  note?: string
}

/** Longest note you can save for a transfer. */
export const MAX_TRANSFER_NOTE = 200

const MAX_RECORDS = 100
const key = (user: string) => `lucky365-transfers:${user.toLowerCase()}`

/** One saved transfer, or null when the saved data was damaged or edited (so the history shows nothing wrong instead of failing). */
function cleanTransfer(item: unknown): TransferRecord | null {
  if (!item || typeof item !== 'object') return null
  const r = item as Record<string, unknown>
  if (typeof r.hash !== 'string' || !/^0x[0-9a-fA-F]{64}$/.test(r.hash)) return null
  if (typeof r.to !== 'string' || !/^0x[0-9a-fA-F]{40}$/.test(r.to)) return null
  if (typeof r.amount !== 'string' || !/^\d{1,40}$/.test(r.amount)) return null
  if (typeof r.at !== 'number' || !Number.isFinite(r.at)) return null
  if (typeof r.ok !== 'boolean') return null
  const clean: TransferRecord = { hash: r.hash as Hex, to: r.to as Address, amount: r.amount, at: r.at, ok: r.ok }
  if (typeof r.note === 'string') clean.note = r.note
  return clean
}

export function loadTransfers(user: string | undefined): TransferRecord[] {
  if (!user) return []
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(key(user)) ?? '[]')
    return Array.isArray(parsed) ? parsed.flatMap((item) => cleanTransfer(item) ?? []) : []
  } catch {
    return []
  }
}

export function saveTransfers(user: string, records: TransferRecord[]): void {
  try {
    localStorage.setItem(key(user), JSON.stringify(records.slice(0, MAX_RECORDS)))
  } catch {
    /* storage unavailable */
  }
}

/** Builds a history entry stamped with the current time. */
export function newTransferRecord(hash: Hex, to: Address, amount: bigint, ok: boolean): TransferRecord {
  return { hash, to, amount: amount.toString(), at: Date.now(), ok }
}
