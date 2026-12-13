import { useI18n } from '@/i18n'
import type { TxStatus } from '@/hooks/useTxRunner'

/**
 * For an error the app has no plain-words answer for: the wallet's own message, folded away until you open it,
 * so it can be read out or copied into a report.
 */
export function TxDetail({ tx }: { tx: TxStatus }) {
  const { t } = useI18n()
  if (tx.phase !== 'error' || !tx.detail) return null
  return (
    <details className="mt-2 text-xs" style={{ color: 'var(--muted)' }}>
      <summary className="inline-flex min-h-[44px] cursor-pointer items-center font-semibold" style={{ color: 'var(--link)' }}>
        {t('tx.details')}
      </summary>
      <p className="select-all break-words rounded-lg p-2 font-mono text-[12px] leading-snug" style={{ background: 'var(--surface-muted)', color: 'var(--ink-2)' }}>
        {tx.detail}
      </p>
    </details>
  )
}
