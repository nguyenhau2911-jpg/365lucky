import { CheckCircle2, ExternalLink, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { Hex } from 'viem'
import { ShortHex } from '@/components/ShortHex'
import { useMoney } from '@/hooks/useMoney'
import { useI18n } from '@/i18n'
import { MASKED, useHideBalance, useLongToasts } from '@/lib/prefs'
import { CHAIN_ID } from '@/lib/savings'
import { buildTxExplorerUrl } from '@/onchain-facts'

interface Props {
  /** Raw USDC just deposited. */
  amount: bigint
  /** Milliseconds since the epoch when it was confirmed. */
  at: number
  hash: Hex | undefined
  /** What the savings wallet holds now. */
  total: bigint | undefined
  onMore: () => void
  onHistory: () => void
  /** Closes the card: from the X button, or by itself after a few seconds. */
  onClose: () => void
}

/** The card hides itself after this long (doubled by "Keep notifications longer"). */
const AUTO_HIDE_MS = 6_000

/** Shown after a deposit goes through: what was sent, when, the new total and the transaction. */
export function FreeReceipt({ amount, at, hash, total, onMore, onHistory, onClose }: Props) {
  const { t, locale } = useI18n()
  const money = useMoney()
  const { hidden } = useHideBalance()
  const { longer } = useLongToasts()
  // The countdown waits while you hover over the card, focus inside it, or have the tab in the background.
  const [hold, setHold] = useState(false)
  const [tabHidden, setTabHidden] = useState(() => document.hidden)
  useEffect(() => {
    const onChange = () => setTabHidden(document.hidden)
    document.addEventListener('visibilitychange', onChange)
    return () => document.removeEventListener('visibilitychange', onChange)
  }, [])
  const paused = hold || tabHidden
  // The parent re-renders often (live data), so keep the latest close handler in a ref and the timer undisturbed.
  const closeRef = useRef(onClose)
  useEffect(() => {
    closeRef.current = onClose
  })
  useEffect(() => {
    if (paused) return
    const id = setTimeout(() => closeRef.current(), AUTO_HIDE_MS * (longer ? 2 : 1))
    return () => clearTimeout(id)
  }, [paused, longer])
  const when = new Date(at).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' })
  const explorer = hash ? buildTxExplorerUrl(CHAIN_ID, hash) : null

  return (
    <section
      className="rounded-2xl p-4"
      style={{ background: 'var(--success-bg)', border: '1px solid var(--success)' }}
      role="status"
      aria-live="polite"
      aria-label={t('receipt.title')}
      onMouseEnter={() => setHold(true)}
      onMouseLeave={() => setHold(false)}
      onFocusCapture={() => setHold(true)}
      onBlurCapture={() => setHold(false)}
      onPointerDown={() => setHold(true)}
      onPointerUp={() => setHold(false)}
    >
      <div className="flex items-start gap-3">
        <CheckCircle2 className="mt-0.5 size-6 shrink-0" style={{ color: 'var(--success)' }} aria-hidden />
        <div className="min-w-0 flex-1">
          <h3 className="display text-lg font-bold leading-tight">{t('receipt.title')}</h3>
          <p className="mt-0.5 text-sm" style={{ color: 'var(--ink-2)' }}>
            {t('receipt.sub')}
          </p>
        </div>
        <button
          type="button"
          className="-mr-1.5 -mt-1.5 inline-flex size-11 shrink-0 items-center justify-center rounded-xl"
          style={{ color: 'var(--muted)' }}
          onClick={onClose}
          aria-label={t('toast.close')}
        >
          <X className="size-4" aria-hidden />
        </button>
      </div>

      <dl className="mt-3 divide-y text-sm" style={{ borderColor: 'var(--border)' }}>
        <div className="flex items-baseline justify-between gap-3 py-2">
          <dt style={{ color: 'var(--muted)' }}>{t('receipt.amount')}</dt>
          <dd className="text-right font-semibold tabular-nums">{money.vndFirst(amount)}</dd>
        </div>
        <div className="flex items-baseline justify-between gap-3 py-2">
          <dt style={{ color: 'var(--muted)' }}>{t('receipt.time')}</dt>
          <dd className="text-right tabular-nums">{when}</dd>
        </div>
        <div className="flex items-baseline justify-between gap-3 py-2">
          <dt style={{ color: 'var(--muted)' }}>{t('receipt.total')}</dt>
          <dd className="text-right font-semibold tabular-nums">
            {total === undefined ? '...' : hidden ? MASKED : money.vndFirst(total)}
          </dd>
        </div>
        {hash && (
          <div className="flex flex-wrap items-center justify-between gap-x-3 py-1">
            <dt style={{ color: 'var(--muted)' }}>{t('receipt.tx')}</dt>
            <dd className="flex items-center gap-2">
              <ShortHex value={hash} kind="tx" />
              {explorer && (
                <a
                  className="inline-flex min-h-[44px] items-center gap-1 text-xs font-semibold sm:min-h-0"
                  style={{ color: 'var(--link)' }}
                  href={explorer}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {t('receipt.view')} <ExternalLink className="size-3.5" aria-hidden />
                </a>
              )}
            </dd>
          </div>
        )}
      </dl>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <button className="btn-primary" onClick={onMore}>
          {t('receipt.more')}
        </button>
        <button className="btn-ghost" onClick={onHistory}>
          {t('receipt.history')}
        </button>
      </div>
    </section>
  )
}
