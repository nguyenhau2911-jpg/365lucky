import { useCallback, useEffect, useRef, useState } from 'react'
import type { Hex } from 'viem'
import { useAccount, usePublicClient, useSwitchChain } from 'wagmi'
import { useI18n } from '@/i18n'
import { parseTxError, type ErrorKind } from '@/lib/errors'
import { clearPending, loadPending, savePending, type PendingTx } from '@/lib/pending'
import { CHAIN_ID } from '@/lib/savings'

/** The four states every action goes through: waiting for the wallet, processing, success, error. */
export type TxPhase = 'idle' | 'wallet' | 'confirming' | 'success' | 'error'

export interface TxStatus {
  phase: TxPhase
  label: string
  hash?: Hex
  message?: string
  /** What to do next, shown under the message. */
  hint?: string
  kind?: ErrorKind
  cancelled?: boolean
  /** False for rule errors where trying the same thing again cannot help. */
  retryable?: boolean
  /** The wallet's own words for an error the app does not recognise. */
  detail?: string
}

const IDLE: TxStatus = { phase: 'idle', label: '' }
/** How long to wait for a transaction that was sent before you left the page. */
const RESUME_TIMEOUT_MS = 5 * 60_000

/**
 * Runs one transaction at a time with honest wallet, processing, success and error states, and can run
 * the last one again. The hash of a sent transaction is saved in this browser, so after you come back to
 * the page the state is read again from the chain: still processing, confirmed, or failed.
 */
export function useTxRunner(
  onConfirmed: () => Promise<void> | void,
  /** Names this runner's saved transaction, for example "savings" or "send". */
  scope = 'tx',
  /** Called when a transaction that was sent before you left the page finishes. */
  onResume?: (rec: PendingTx, ok: boolean) => void,
) {
  const { address, chainId: walletChainId } = useAccount()
  const publicClient = usePublicClient({ chainId: CHAIN_ID })
  const { switchChainAsync } = useSwitchChain()
  const { t } = useI18n()
  const [tx, setTx] = useState<TxStatus>(IDLE)
  const lastAttempt = useRef<{ label: string; send: () => Promise<Hex>; meta?: Record<string, string> } | null>(null)
  const phaseRef = useRef<TxPhase>('idle')
  const settling = useRef<Set<string>>(new Set())
  const latest = useRef({ onConfirmed, onResume, t })
  useEffect(() => {
    phaseRef.current = tx.phase
    latest.current = { onConfirmed, onResume, t }
  })

  const exec = useCallback(
    async (label: string, send: () => Promise<Hex>, meta?: Record<string, string>): Promise<boolean> => {
      if (!publicClient) return false
      lastAttempt.current = { label, send, meta }
      let sentHash: Hex | undefined
      try {
        if (walletChainId !== CHAIN_ID) await switchChainAsync({ chainId: CHAIN_ID })
        setTx({ phase: 'wallet', label })
        const hash = await send()
        sentHash = hash
        // Remember it right away: if you leave the page now, the chain can still tell us how it ended.
        savePending(scope, address, { hash, label, at: Date.now(), meta })
        setTx({ phase: 'confirming', label, hash })
        const receipt = await publicClient.waitForTransactionReceipt({ hash })
        clearPending(scope, address)
        if (receipt.status !== 'success') {
          setTx({ phase: 'error', label, hash, message: t('tx.reverted'), hint: t('errhint.reverted'), kind: 'reverted', retryable: true })
          return false
        }
        setTx({ phase: 'success', label, hash })
        await onConfirmed()
        return true
      } catch (error) {
        const parsed = parseTxError(error, t)
        // If it never left the wallet there is nothing to resume. If it was sent, keep it: we do not know the outcome yet.
        if (sentHash === undefined) clearPending(scope, address)
        setTx((prev) => ({
          phase: 'error',
          label,
          hash: prev.hash,
          message: parsed.message,
          hint: parsed.hint,
          kind: parsed.kind,
          cancelled: parsed.cancelled,
          retryable: parsed.retryable,
          detail: parsed.detail,
        }))
        return false
      }
    },
    [publicClient, walletChainId, switchChainAsync, onConfirmed, t, scope, address],
  )

  /** Reads a remembered transaction back from the chain and shows where it stands. */
  const settle = useCallback(
    async (rec: PendingTx) => {
      if (!publicClient || settling.current.has(rec.hash)) return
      settling.current.add(rec.hash)
      const { t: tr } = latest.current
      try {
        let receipt = await publicClient.getTransactionReceipt({ hash: rec.hash }).catch(() => undefined)
        if (!receipt) {
          // Not mined yet: show it as processing and wait for it.
          setTx({ phase: 'confirming', label: rec.label, hash: rec.hash })
          receipt = await publicClient.waitForTransactionReceipt({ hash: rec.hash, timeout: RESUME_TIMEOUT_MS }).catch(() => undefined)
        }
        clearPending(scope, address)
        if (!receipt) {
          setTx({ phase: 'error', label: rec.label, hash: rec.hash, message: tr('tx.unconfirmed'), hint: tr('errhint.network'), kind: 'network', retryable: false })
          return
        }
        const ok = receipt.status === 'success'
        if (ok) setTx({ phase: 'success', label: rec.label, hash: rec.hash })
        else setTx({ phase: 'error', label: rec.label, hash: rec.hash, message: tr('tx.reverted'), hint: tr('errhint.reverted'), kind: 'reverted', retryable: false })
        latest.current.onResume?.(rec, ok)
        if (ok) await latest.current.onConfirmed()
      } finally {
        settling.current.delete(rec.hash)
      }
    },
    [publicClient, scope, address],
  )

  // Coming back to the page (or switching accounts): pick up a transaction that was still in flight.
  useEffect(() => {
    const rec = loadPending(scope, address)
    if (rec && phaseRef.current !== 'confirming' && phaseRef.current !== 'wallet') void settle(rec)
  }, [scope, address, settle])

  // Returning to the tab after the wallet app: look again.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return
      const rec = loadPending(scope, address)
      if (rec && phaseRef.current !== 'confirming' && phaseRef.current !== 'wallet') void settle(rec)
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [scope, address, settle])

  /** Runs the last action again. */
  const retry = useCallback(async () => {
    const last = lastAttempt.current
    return last ? exec(last.label, last.send, last.meta) : false
  }, [exec])

  /** Shows an error that happened before anything was sent. */
  const fail = useCallback((label: string, message: string) => {
    setTx({ phase: 'error', label, message, kind: 'other', retryable: false })
  }, [])

  const dismiss = useCallback(() => setTx(IDLE), [])
  const busy = tx.phase === 'wallet' || tx.phase === 'confirming'

  return { tx, busy, exec, retry, fail, dismiss }
}
