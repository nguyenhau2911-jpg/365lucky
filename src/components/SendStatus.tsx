import { CheckCircle2, ExternalLink, Loader2, RotateCcw, X, XCircle } from 'lucide-react'
import { TxDetail } from '@/components/TxDetail'
import { ShortHex } from '@/components/ShortHex'
import type { TxStatus } from '@/hooks/useTxRunner'
import { useI18n } from '@/i18n'
import { FAUCET_URL } from '@/lib/links'
import { CHAIN_ID } from '@/lib/savings'
import { buildTxExplorerUrl } from '@/onchain-facts'

interface Props {
  tx: TxStatus
  onRetry: () => void
  onClose: () => void
}

/**
 * Where the transfer stands, in one strip next to the form: waiting for the wallet, processing, sent, or
 * failed with what to do next. It shows the same state and the same text as the notification.
 */
export function SendStatus({ tx, onRetry, onClose }: Props) {
  const { t } = useI18n()
  if (tx.phase === 'idle') return null

  const tone: 'pending' | 'success' | 'danger' = tx.phase === 'success' ? 'success' : tx.phase === 'error' ? 'danger' : 'pending'
  const title =
    tx.phase === 'wallet' ? t('tx.confirmWallet') : tx.phase === 'confirming' ? t('tx.waiting') : tx.phase === 'success' ? t('tx.confirmed') : tx.cancelled ? t('tx.cancelled') : t('tx.error')
  const body =
    tx.phase === 'confirming'
      ? t('tx.waitingDetail', { label: tx.label })
      : tx.phase === 'error'
        ? [tx.message, tx.hint].filter(Boolean).join(' ')
        : tx.label
  const color = tone === 'success' ? 'var(--success)' : tone === 'danger' ? 'var(--danger)' : 'var(--pending)'
  const bg = tone === 'success' ? 'var(--success-bg)' : tone === 'danger' ? 'var(--danger-bg)' : 'var(--warn-bg)'
  const Icon = tone === 'success' ? CheckCircle2 : tone === 'danger' ? XCircle : Loader2
  const finished = tx.phase === 'success' || tx.phase === 'error'
  const explorer = tx.hash ? buildTxExplorerUrl(CHAIN_ID, tx.hash) : null
  const showFaucet = tx.phase === 'error' && tx.kind === 'funds'
  const showRetry = tx.phase === 'error' && tx.retryable !== false

  return (
    <section
      className="rounded-[20px] p-4"
      style={{ background: bg, border: `1px solid ${color}` }}
      role={tone === 'danger' ? 'alert' : 'status'}
      aria-live={tone === 'danger' ? 'assertive' : 'polite'}
      aria-busy={!finished}
      data-testid="send-status"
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
          <TxDetail tx={tx} />
          {tx.hash && (
            <div className="mt-1 flex flex-wrap items-center gap-x-3 text-xs" style={{ color: 'var(--muted)' }}>
              <ShortHex value={tx.hash} kind="tx" />
              {explorer && (
                <a className="inline-flex min-h-[44px] items-center gap-1 font-semibold" style={{ color: 'var(--link)' }} href={explorer} target="_blank" rel="noopener noreferrer">
                  {t('tx.viewExplorer')} <ExternalLink className="size-3.5" aria-hidden />
                </a>
              )}
            </div>
          )}
          {(showRetry || showFaucet) && (
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1">
              {showRetry && (
                <button type="button" className="btn-ghost !min-h-[44px]" onClick={onRetry}>
                  <RotateCcw className="size-4" aria-hidden /> {t('tx.retry')}
                </button>
              )}
              {showFaucet && (
                <a className="inline-flex min-h-[44px] items-center gap-1 text-sm font-semibold" style={{ color: 'var(--link)' }} href={FAUCET_URL} target="_blank" rel="noopener noreferrer">
                  {t('fn.getUsdc')} <ExternalLink className="size-3.5" aria-hidden />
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
