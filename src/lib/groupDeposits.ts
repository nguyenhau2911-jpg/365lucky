/**
 * The deposit history of a group fund.
 *
 * Deposits that are on the chain come from the contract's `Deposited` events: every one of them is a success, and it
 * covers the deposit made when joining or creating a fund too (the contract emits it for each). A transaction that was
 * only sent, or that failed, leaves nothing on the chain, so those two states come from the deposits THIS browser sent,
 * kept in local storage. Nothing here is written to the chain.
 */
export type DepositStatus = 'pending' | 'success' | 'failed'

export interface DepositRow {
  key: string
  /** Lower-case wallet address of the member who paid. */
  member: string
  /** USDC base units. */
  amount: bigint
  /** When it happened, in milliseconds. */
  at: number
  status: DepositStatus
  tx: `0x${string}`
}

/** A deposit this browser sent. The amount is a decimal string because local storage holds text. */
export interface DepositAttempt {
  fundId: number
  hash: `0x${string}`
  member: string
  amount: string
  at: number
  status: DepositStatus
}

/** The event shape needed here (matches GroupEvent). */
export interface DepositEvent {
  type: string
  fundId: number
  args: Record<string, string>
  block: number
  logIndex: number
  /** Block time in seconds. */
  ts: number
  tx: string
}

const MAX_ATTEMPTS = 100

/** Every successful deposit of one fund, newest first. A deposit of nothing (joining without paying) is not a deposit. */
export function depositRowsFromEvents(events: readonly DepositEvent[], fundId: number): DepositRow[] {
  const rows: (DepositRow & { block: number; logIndex: number })[] = []
  for (const e of events) {
    if (e.type !== 'Deposited' || e.fundId !== fundId) continue
    let amount = 0n
    try {
      amount = BigInt(e.args.received ?? '0')
    } catch {
      continue
    }
    if (amount <= 0n) continue
    rows.push({ key: `${e.tx}:${e.logIndex}`, member: (e.args.member ?? '').toLowerCase(), amount, at: e.ts * 1000, status: 'success', tx: e.tx as `0x${string}`, block: e.block, logIndex: e.logIndex })
  }
  return rows.sort((a, b) => b.block - a.block || b.logIndex - a.logIndex).map(({ block: _b, logIndex: _l, ...row }) => row)
}

/**
 * The on-chain rows plus the deposits this browser sent that the chain has not shown yet (waiting) or never will (failed).
 * A sent deposit that the chain already lists is not repeated. Newest first.
 */
export function mergeDeposits(onchain: readonly DepositRow[], attempts: readonly DepositAttempt[], fundId: number): DepositRow[] {
  const seen = new Set(onchain.map((r) => r.tx.toLowerCase()))
  const extra: DepositRow[] = []
  for (const a of attempts) {
    if (a.fundId !== fundId || seen.has(a.hash.toLowerCase())) continue
    let amount = 0n
    try {
      amount = BigInt(a.amount)
    } catch {
      continue
    }
    extra.push({ key: `local:${a.hash}`, member: a.member.toLowerCase(), amount, at: a.at, status: a.status, tx: a.hash })
  }
  return [...extra, ...onchain].sort((a, b) => b.at - a.at)
}

interface KeyValueStore {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

export const attemptsKey = (address: string): string => `lucky365-group-deposits:${address.toLowerCase()}`

const STATUSES = new Set<string>(['pending', 'success', 'failed'])

function isAttempt(value: unknown): value is DepositAttempt {
  if (typeof value !== 'object' || value === null) return false
  const a = value as Record<string, unknown>
  return (
    typeof a.fundId === 'number' &&
    typeof a.hash === 'string' &&
    /^0x[0-9a-fA-F]{64}$/.test(a.hash) &&
    typeof a.member === 'string' &&
    typeof a.amount === 'string' &&
    typeof a.at === 'number' &&
    typeof a.status === 'string' &&
    STATUSES.has(a.status)
  )
}

export function loadAttempts(store: KeyValueStore, address: string): DepositAttempt[] {
  try {
    const parsed: unknown = JSON.parse(store.getItem(attemptsKey(address)) ?? '[]')
    if (!Array.isArray(parsed)) return []
    return (parsed as unknown[]).filter(isAttempt)
  } catch {
    return []
  }
}

function saveAttempts(store: KeyValueStore, address: string, list: readonly DepositAttempt[]): void {
  try {
    store.setItem(attemptsKey(address), JSON.stringify(list.slice(0, MAX_ATTEMPTS)))
  } catch {
    /* storage unavailable or full: the history just keeps the chain's rows */
  }
}

/** Remembers a deposit that was just sent (newest first, the same hash is kept once). */
export function recordAttempt(store: KeyValueStore, address: string, attempt: DepositAttempt): DepositAttempt[] {
  const list = [attempt, ...loadAttempts(store, address).filter((a) => a.hash.toLowerCase() !== attempt.hash.toLowerCase())]
  saveAttempts(store, address, list)
  return list.slice(0, MAX_ATTEMPTS)
}

/** Sets how a remembered deposit ended. Unknown hashes and an unchanged status do nothing. */
export function updateAttempt(store: KeyValueStore, address: string, hash: string, status: DepositStatus): DepositAttempt[] {
  const list = loadAttempts(store, address)
  let changed = false
  const next = list.map((a) => {
    if (a.hash.toLowerCase() !== hash.toLowerCase() || a.status === status) return a
    changed = true
    return { ...a, status }
  })
  if (changed) saveAttempts(store, address, next)
  return next
}
