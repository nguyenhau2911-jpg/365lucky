import { Check, CheckCircle2, ExternalLink, Loader2, RotateCcw, X, XCircle } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { Hex } from 'viem'
import { ShortHex } from '@/components/ShortHex'
import { useMoney } from '@/hooks/useMoney'
import type { FreeStep } from '@/hooks/useFreeToasts'
import type { TxStatus } from '@/hooks/useTxRunner'
import { useI18n } from '@/i18n'
import type { MessageKey } from '@/i18n/en'
import { TxDetail } from '@/components/TxDetail'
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
      className="rounded-[20px] p-5"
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
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full" style={{ background: 'var(--success)', color: 'var(--on-status)' }}>
          <Check className="size-5" strokeWidth={3} aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="display text-lg font-bold leading-tight">{t('receipt.title')}</h3>
          <p className="mt-0.5 text-sm" style={{ color: 'var(--ink-2)' }}>
            {t('receipt.sub')}
          </p>
        </div>
        <button
          type="button"
          className="-mr-2 -mt-2 inline-flex size-11 shrink-0 items-center justify-center rounded-xl"
          style={{ color: 'var(--muted)' }}
          onClick={onClose}
          aria-label={t('toast.close')}
        >
          <X className="size-4" aria-hidden />
        </button>
      </div>

      <div className="mt-4 rounded-2xl px-4 py-3" style={{ background: 'var(--surface-strong)', border: '1px solid var(--border)' }}>
        <div className="text-xs font-medium" style={{ color: 'var(--muted)' }}>
          {t('receipt.amount')}
        </div>
        <div className="display mt-0.5 break-words text-2xl font-bold tabular-nums">{money.vndFirst(amount)}</div>
      </div>

      <dl className="mt-2 divide-y text-sm" style={{ borderColor: 'var(--border)' }}>
        <div className="flex items-baseline justify-between gap-3 py-2.5">
          <dt style={{ color: 'var(--muted)' }}>{t('receipt.time')}</dt>
          <dd className="text-right tabular-nums">{when}</dd>
        </div>
        <div className="flex items-baseline justify-between gap-3 py-2.5">
          <dt className="min-w-0 text-pretty" style={{ color: 'var(--muted)' }}>
            {t('receipt.total')}
          </dt>
          <dd className="text-right font-semibold tabular-nums">{total === undefined ? '...' : hidden ? MASKED : money.vndFirst(total)}</dd>
        </div>
        {hash && (
          <div className="flex flex-wrap items-center justify-between gap-x-3 py-1.5">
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
        <button className="btn-ghost !min-h-[48px] !rounded-2xl" onClick={onHistory}>
          {t('receipt.history')}
        </button>
      </div>
    </section>
  )
}

interface StatusProps {
  tx: TxStatus
  /** What the last action was trying to do, and how much. */
  step: FreeStep
  amount: bigint
  onRetry: () => void
  onClose: () => void
}

/**
 * What the last action is doing right now, in one strip: waiting for the wallet, processing, done (allow or
 * withdraw), or failed with what to do next. A deposit that went through shows the receipt card instead.
 */
export function FreeTxStatus({ tx, step, amount, onRetry, onClose }: StatusProps) {
  const { t } = useI18n()
  const money = useMoney()
  const { hidden } = useHideBalance()
  const amountText = hidden ? MASKED : money.vndFirst(amount)
  const explorer = tx.hash ? buildTxExplorerUrl(CHAIN_ID, tx.hash) : null

  let tone: 'pending' | 'success' | 'danger' = 'pending'
  let title = ''
  let body = ''
  if (tx.phase === 'wallet') {
    title = t('fn.wallet.title')
    body = t(`fn.wallet.${step}` as MessageKey, { amount: amountText })
  } else if (tx.phase === 'confirming') {
    title = t('fn.processing.title')
    body = t('fn.processing.body')
  } else if (tx.phase === 'success') {
    tone = 'success'
    title = step === 'approve' ? t('fn.approved.title') : t('fn.success.withdraw.title', { amount: amountText })
    body = step === 'approve' ? t('fn.approved.body', { amount: amountText }) : t('fn.success.withdraw.bodyPlain')
  } else if (tx.phase === 'error') {
    tone = 'danger'
    title = tx.cancelled ? t('fn.rejected.title') : t('fn.err.title')
    body = tx.cancelled ? t('fn.rejected.body') : (tx.message ?? '')
  } else {
    return null
  }

  const color = tone === 'success' ? 'var(--success)' : tone === 'danger' ? 'var(--danger)' : 'var(--pending)'
  const bg = tone === 'success' ? 'var(--success-bg)' : tone === 'danger' ? 'var(--danger-bg)' : 'var(--warn-bg)'
  const Icon = tone === 'success' ? CheckCircle2 : tone === 'danger' ? XCircle : Loader2
  const finished = tx.phase === 'success' || tx.phase === 'error'

  return (
    <section
      className="rounded-[20px] p-4"
      style={{ background: bg, border: `1px solid ${color}` }}
      role={tone === 'danger' ? 'alert' : 'status'}
      aria-live={tone === 'danger' ? 'assertive' : 'polite'}
      aria-busy={!finished}
    >
      <div className="flex items-start gap-3">
        <Icon className={`mt-0.5 size-6 shrink-0 ${tone === 'pending' ? 'animate-spin' : ''}`} style={{ color }} aria-hidden />
        <div className="min-w-0 flex-1">
          <h3 className="display text-base font-bold leading-snug">{title}</h3>
          {body && (
            <p className="mt-0.5 break-words text-pretty text-sm" style={{ color: 'var(--ink-2)' }}>
              {body}
            </p>
          )}
          {tone === 'danger' && tx.hint && (
            <p className="mt-1 text-pretty text-xs" style={{ color: 'var(--muted)' }}>
              {tx.hint}
            </p>
          )}
          {tone === 'danger' && <TxDetail tx={tx} />}
          {(explorer || (tone === 'danger' && tx.retryable !== false)) && (
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1">
              {tone === 'danger' && tx.retryable !== false && (
                <button type="button" className="btn-ghost !min-h-[44px]" onClick={onRetry}>
                  <RotateCcw className="size-4" aria-hidden /> {t('tx.retry')}
                </button>
              )}
              {explorer && (
                <a className="inline-flex min-h-[44px] items-center gap-1 text-xs font-semibold" style={{ color: 'var(--link)' }} href={explorer} target="_blank" rel="noopener noreferrer">
                  {t('tx.viewExplorer')} <ExternalLink className="size-3.5" aria-hidden />
                </a>
              )}
            </div>
          )}
        </div>
        {finished && (
          <button type="button" className="-mr-2 -mt-2 inline-flex size-11 shrink-0 items-center justify-center rounded-xl" style={{ color: 'var(--muted)' }} onClick={onClose} aria-label={t('tx.close')}>
            <X className="size-4" aria-hidden />
          </button>
        )}
      </div>
    </section>
  )
}
