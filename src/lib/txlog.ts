import type { Address, Hex } from 'viem'
import { SAVINGS_ADDRESS } from '@/lib/savings'

/**
 * The contract does not store transaction hashes, so deposit transactions sent from this browser are
 * remembered here and linked from the history. Draws made elsewhere simply have no saved link.
 */
const key = (user: Address) => `lucky365-deposit-txs:${SAVINGS_ADDRESS.toLowerCase()}:${user.toLowerCase()}`
const entryKey = (planId: bigint, number: number) => `${planId}:${number}`
const HASH = /^0x[0-9a-fA-F]{64}$/

/** Keeps only real transaction hashes. Saved data that was damaged or edited (an array, a number, a null) counts as "nothing saved". */
function cleanHashes(parsed: unknown): Record<string, Hex> {
  const out: Record<string, Hex> = {}
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return out
  for (const [k, v] of Object.entries(parsed)) if (typeof v === 'string' && HASH.test(v)) out[k] = v as Hex
  return out
}

export function recordDepositTx(user: Address, planId: bigint, number: number, hash: Hex): void {
  try {
    const all = loadDepositTxs(user)
    all[entryKey(planId, number)] = hash
    localStorage.setItem(key(user), JSON.stringify(all))
  } catch {
    // Storage can be unavailable (private mode); the history just won't have the link.
  }
}

export function loadDepositTxs(user: Address): Record<string, Hex> {
  try {
    const raw = localStorage.getItem(key(user))
    return raw ? cleanHashes(JSON.parse(raw)) : {}
  } catch {
    return {}
  }
}

export function depositTxFor(saved: Record<string, Hex>, planId: bigint, number: number): Hex | undefined {
  return saved[entryKey(planId, number)]
}

/* ---------- splurge wallet ---------- */

/** Splurge wallet transactions sent from this browser, keyed by the position of the entry in your history. */
const freeKey = (user: Address) => `lucky365-free-txs:${user.toLowerCase()}`

export function recordFreeTx(user: Address, entryIndex: bigint, hash: Hex): void {
  try {
    const all = loadFreeTxs(user)
    all[String(entryIndex)] = hash
    localStorage.setItem(freeKey(user), JSON.stringify(all))
  } catch {
    // Storage can be unavailable (private mode); the history just won't have the link.
  }
}

export function loadFreeTxs(user: Address): Record<string, Hex> {
  try {
    const raw = localStorage.getItem(freeKey(user))
    return raw ? cleanHashes(JSON.parse(raw)) : {}
  } catch {
    return {}
  }
}
