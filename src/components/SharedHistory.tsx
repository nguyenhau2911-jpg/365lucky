import { Loader2, RefreshCw } from 'lucide-react'
import { FriendlyTime } from '@/components/FriendlyTime'
import { ShortHex } from '@/components/ShortHex'
import { useMoney } from '@/hooks/useMoney'
import type { VaultEvent } from '@/hooks/useSharedEvents'
import { useI18n } from '@/i18n'
import type { MessageKey } from '@/i18n/en'

interface Props {
  vaultId: bigint
  events: VaultEvent[]
  scanning: boolean
  error: string | null
  progress: { done: number; total: number } | null
  onRetry: () => void
}

/** What happened in one shared wallet, newest first, read from the contract's event log. */
export function SharedHistory({ vaultId, events, scanning, error, progress, onRetry }: Props) {
  const { t } = useI18n()
  const money = useMoney()
  const mine = events
    .filter((e) => e.vaultId === Number(vaultId))
    .sort((a, b) => b.block - a.block || b.logIndex - a.logIndex)
    .slice(0, 40)

  const line = (e: VaultEvent): string => {
    const addr = `${e.actor.slice(0, 6)}...${e.actor.slice(-4)}`
    return t(`sv.h.${e.type}` as MessageKey, {
      addr,
      amount: e.amount ? money.both(BigInt(e.amount)) : '',
      id: e.proposalId ?? 0,
      k: e.type === 'ThresholdChanged' ? Number(e.amount ?? 0) : 0,
    })
  }

  return (
    <section className="card p-5 sm:p-6" aria-label={t('sv.h.title')}>
      <h3 className="label">{t('sv.h.title')}</h3>
      {scanning && (
        <p role="status" className="mt-2 flex items-center gap-2 text-sm" style={{ color: 'var(--muted)' }}>
          <Loader2 className="size-4 animate-spin" aria-hidden />
          {progress ? t('sv.h.loading', { done: progress.done.toLocaleString(), total: progress.total.toLocaleString() }) : t('sv.loading')}
        </p>
      )}
      {error && (
        <div role="alert" className="mt-2 flex flex-wrap items-center gap-3 text-sm" style={{ color: 'var(--danger)' }}>
          <span>{t('sv.h.error')}</span>
          <button type="button" className="btn-ghost inline-flex items-center gap-1" onClick={onRetry}>
            <RefreshCw className="size-4" aria-hidden /> {t('sv.h.retry')}
          </button>
        </div>
      )}
      {mine.length === 0 && !scanning && !error ? (
        <p className="mt-3 text-sm" style={{ color: 'var(--muted)' }}>
          {t('sv.h.empty')}
        </p>
      ) : (
        <ul className="mt-3 space-y-2" role="list">
          {mine.map((e) => (
            <li key={`${e.block}:${e.logIndex}`} className="inner flex flex-wrap items-center justify-between gap-x-3 gap-y-1 p-3">
              <span className="min-w-0 break-words text-sm">{line(e)}</span>
              <span className="flex items-center gap-2 text-xs" style={{ color: 'var(--subtle)' }}>
                <FriendlyTime at={e.ts * 1000} />
                <ShortHex value={e.tx} kind="tx" />
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
