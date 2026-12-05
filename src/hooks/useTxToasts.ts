import { useEffect, useRef } from 'react'
import { useI18n } from '@/i18n'
import type { TxStatus } from '@/hooks/useTxRunner'
import { FAUCET_URL } from '@/lib/links'
import { toast, type ToastAction } from '@/lib/toast'

interface Args {
  tx: TxStatus
  /** One toast per scope: it moves from processing to its result in place. */
  scope: string
  onRetry: () => void
}

/**
 * Shows a transaction as one notification: waiting for your wallet, processing, then success (with a
 * link) or an error that stays until you close it, with Try again and, when USDC is short, the faucet.
 */
export function useTxToasts({ tx, scope, onRetry }: Args): void {
  const { t } = useI18n()
  // Read the latest text and handler without restarting the notification's timers.
  const latest = useRef({ t, onRetry })
  useEffect(() => {
    latest.current = { t, onRetry }
  })

  useEffect(() => {
    const { t: tr, onRetry: retry } = latest.current
    if (tx.phase === 'idle') {
      toast.dismiss(scope)
    } else if (tx.phase === 'wallet') {
      toast.show({ id: scope, tone: 'loading', title: tr('tx.confirmWallet'), body: tx.label })
    } else if (tx.phase === 'confirming') {
      toast.show({ id: scope, tone: 'loading', title: tr('tx.waiting'), body: tr('tx.waitingDetail', { label: tx.label }), hash: tx.hash })
    } else if (tx.phase === 'success') {
      toast.show({ id: scope, tone: 'success', title: tr('tx.confirmed'), body: tx.label, hash: tx.hash })
    } else {
      const actions: ToastAction[] = []
      if (tx.kind === 'funds') actions.push({ label: tr('fn.getUsdc'), href: FAUCET_URL })
      if (tx.retryable !== false) actions.push({ label: tr('fn.retry'), onClick: retry })
      toast.show({
        id: scope,
        tone: 'error',
        title: tx.cancelled ? tr('tx.cancelled') : tr('tx.error'),
        body: [tx.message, tx.hint].filter(Boolean).join(' '),
        hash: tx.hash,
        actions,
      })
    }
  }, [tx, scope])
}
