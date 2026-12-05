import type { Hex } from 'viem'

/**
 * A transaction that was sent but not yet confirmed. It is kept in this browser so that, if you leave
 * the page (to approve in a wallet app, or by a reload), the app can ask the chain what happened.
 */
export interface PendingTx {
  hash: Hex
  /** What the transaction does, in the words shown to you. */
  label: string
  /** Milliseconds since the epoch when it was sent. */
  at: number
  /** Extra details a screen needs to finish the job later (for example the recipient of a transfer). */
  meta?: Record<string, string>
}

const key = (scope: string, address: string) => `lucky365-pending:${scope}:${address.toLowerCase()}`

export function loadPending(scope: string, address: string | undefined): PendingTx | null {
  if (!address) return null
  try {
    const raw = localStorage.getItem(key(scope, address))
    if (!raw) return null
    const rec = JSON.parse(raw) as PendingTx
    return typeof rec.hash === 'string' && rec.hash.startsWith('0x') ? rec : null
  } catch {
    return null
  }
}

export function savePending(scope: string, address: string | undefined, rec: PendingTx): void {
  if (!address) return
  try {
    localStorage.setItem(key(scope, address), JSON.stringify(rec))
  } catch {
    /* storage unavailable: the app then just cannot resume after a reload */
  }
}

export function clearPending(scope: string, address: string | undefined): void {
  if (!address) return
  try {
    localStorage.removeItem(key(scope, address))
  } catch {
    /* nothing to clear */
  }
}
