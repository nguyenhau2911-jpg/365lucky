import { useEffect, useSyncExternalStore } from 'react'
import { usePublicClient } from 'wagmi'
import { loadAttempts, recordAttempt, updateAttempt, type DepositAttempt, type DepositStatus } from '@/lib/groupDeposits'
import { CHAIN_ID } from '@/lib/savings'

/** The group deposits this browser sent (waiting, failed, done), kept in local storage and shared by every screen that shows them. */
const listeners = new Set<() => void>()
const EMPTY: DepositAttempt[] = []
let cached: { key: string; raw: string | null; list: DepositAttempt[] } | null = null

const keyOf = (address: string) => `lucky365-group-deposits:${address.toLowerCase()}`

function snapshot(address: string): DepositAttempt[] {
  const key = keyOf(address)
  let raw: string | null = null
  try {
    raw = localStorage.getItem(key)
  } catch {
    /* storage unavailable */
  }
  // The same text gives the same list object, so the screen only redraws when something really changed.
  if (cached && cached.key === key && cached.raw === raw) return cached.list
  cached = { key, raw, list: loadAttempts(localStorage, address) }
  return cached.list
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}
const notify = () => {
  for (const listener of listeners) listener()
}

/** Remember a deposit the moment the wallet has sent it. */
export function trackDeposit(address: string, attempt: DepositAttempt): void {
  try {
    recordAttempt(localStorage, address, attempt)
  } catch {
    /* storage unavailable */
  }
  notify()
}

/** Record how a remembered deposit ended. */
export function settleDeposit(address: string, hash: string, status: DepositStatus): void {
  try {
    updateAttempt(localStorage, address, hash, status)
  } catch {
    /* storage unavailable */
  }
  notify()
}

/** A sent deposit that has not shown up on the chain for this long is treated as dropped. */
const DROPPED_AFTER_MS = 30 * 60 * 1000
/** Wait a little before asking the chain, so a deposit that is just being confirmed is not asked about twice. */
const CHECK_AFTER_MS = 20 * 1000

/**
 * The deposits this browser sent, with the waiting ones checked against the chain: a confirmed one becomes a success, a
 * reverted one a failure, and one that never appeared for half an hour a failure too.
 */
export function useDepositAttempts(address: string | undefined): DepositAttempt[] {
  const list = useSyncExternalStore(subscribe, () => (address ? snapshot(address) : EMPTY))
  const client = usePublicClient({ chainId: CHAIN_ID })
  useEffect(() => {
    if (!address || !client) return
    const now = Date.now()
    for (const a of list) {
      if (a.status !== 'pending' || now - a.at < CHECK_AFTER_MS) continue
      client
        .getTransactionReceipt({ hash: a.hash })
        .then((receipt) => settleDeposit(address, a.hash, receipt.status === 'success' ? 'success' : 'failed'))
        .catch(() => {
          if (Date.now() - a.at > DROPPED_AFTER_MS) settleDeposit(address, a.hash, 'failed')
        })
    }
  }, [list, address, client])
  return list
}
