import { ArrowDownToLine, BadgeCheck, CheckCircle2, FileText, Loader2, ReceiptText, RefreshCw, SlidersHorizontal, UserMinus, UserPlus, Wallet, XCircle, type LucideIcon } from 'lucide-react'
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

/** One icon and one colour per kind of activity, so the list can be read by shape and not only by words. */
const KIND: Record<VaultEvent['type'], { Icon: LucideIcon; color: string }> = {
  VaultCreated: { Icon: Wallet, color: 'var(--accent)' },
  Deposited: { Icon: ArrowDownToLine, color: 'var(--paid)' },
  ProposalCreated: { Icon: FileText, color: 'var(--today)' },
  ProposalApproved: { Icon: CheckCircle2, color: 'var(--paid)' },
  ProposalExecuted: { Icon: BadgeCheck, color: 'var(--paid)' },
  ProposalCancelled: { Icon: XCircle, color: 'var(--danger)' },
  MemberAdded: { Icon: UserPlus, color: 'var(--today)' },
  MemberRemoved: { Icon: UserMinus, color: 'var(--pending)' },
  ThresholdChanged: { Icon: SlidersHorizontal, color: 'var(--violet)' },
}

const SHOWN = 40

/** What happened in one shared wallet, newest first, read from the contract's event log. */
export function SharedHistory({ vaultId, events, scanning, error, progress, onRetry }: Props) {
  const { t } = useI18n()
  const money = useMoney()
  const all = events.filter((e) => e.vaultId === Number(vaultId)).sort((a, b) => b.block - a.block || b.logIndex - a.logIndex)
  const mine = all.slice(0, SHOWN)

  const line = (e: VaultEvent): string => {
    const addr = `${e.actor.slice(0, 6)}...${e.actor.slice(-4)}`
    return t(`sv.h.${e.type}` as MessageKey, {
      addr,
      amount: e.amount ? money.both(BigInt(e.amount)) : '',
      id: e.proposalId ?? 0,
      k: e.type === 'ThresholdChanged' ? Number(e.amount ?? 0) : 0,
    })
  }

  const pct = progress && progress.total > 0 ? Math.min(100, Math.round((progress.done / progress.total) * 100)) : null

  return (
    <section className="card p-5 sm:p-6" aria-label={t('sv.h.title')} aria-busy={scanning}>
      <h3 className="label">{t('sv.h.title')}</h3>
      {scanning && (
        <div role="status" className="mt-3">
          <p className="flex items-center gap-2 text-sm" style={{ color: 'var(--muted)' }}>
            <Loader2 className="size-4 shrink-0 motion-safe:animate-spin" aria-hidden />
            <span className="min-w-0">{progress ? t('sv.h.loading', { done: progress.done.toLocaleString(), total: progress.total.toLocaleString() }) : t('sv.loading')}</span>
          </p>
          {pct !== null && (
            <div className="sw-track mt-2" aria-hidden>
              <div className="sw-fill" style={{ width: `${pct}%` }} />
            </div>
          )}
        </div>
      )}
      {error && (
        <div role="alert" className="mt-3 flex flex-wrap items-center gap-3 rounded-xl p-3 text-sm" style={{ color: 'var(--danger)', background: 'var(--danger-bg)' }}>
          <span className="min-w-0 flex-1">{t('sv.h.error')}</span>
          <button type="button" className="btn-ghost inline-flex items-center gap-1" onClick={onRetry}>
            <RefreshCw className="size-4" aria-hidden /> {t('sv.h.retry')}
          </button>
        </div>
      )}
      {mine.length === 0 && !scanning && !error ? (
        <div className="mt-3 flex flex-col items-center gap-3 rounded-2xl px-4 py-10 text-center" style={{ background: 'var(--surface-strong)', border: '1px dashed var(--border-strong)' }}>
          <span className="flex size-12 items-center justify-center rounded-full" style={{ background: 'var(--surface-muted)', color: 'var(--ink)' }}>
            <ReceiptText className="size-6" aria-hidden />
          </span>
          <p className="max-w-sm text-pretty text-sm" style={{ color: 'var(--ink-2)' }}>
            {t('sv.h.empty')}
          </p>
        </div>
      ) : mine.length === 0 && scanning ? (
        <ul className="mt-3 space-y-3" aria-hidden>
          {[0, 1, 2].map((i) => (
            <li key={i} className="inner h-16 motion-safe:animate-pulse" style={{ opacity: 1 - i * 0.22 }} />
          ))}
        </ul>
      ) : (
        <ul className="sw-timeline mt-4 space-y-3" role="list">
          {mine.map((e) => {
            const { Icon, color } = KIND[e.type]
            return (
              <li key={`${e.block}:${e.logIndex}`} className="inner flex items-start gap-3 p-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-full" style={{ color, background: `color-mix(in srgb, ${color} 16%, transparent)`, border: `1px solid color-mix(in srgb, ${color} 45%, transparent)` }}>
                  <Icon className="size-4" aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                    <span className="text-xs font-bold uppercase tracking-wide" style={{ color }}>
                      {t(`sw.h.type.${e.type}` as MessageKey)}
                    </span>
                    <span className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-semibold" style={{ color: 'var(--paid)' }}>
                      <CheckCircle2 className="size-3.5" aria-hidden /> {t('tx.confirmed')}
                    </span>
                  </div>
                  <p className="mt-0.5 break-words text-pretty text-sm">{line(e)}</p>
                  <p className="mt-1 flex flex-wrap items-center gap-x-3 text-xs" style={{ color: 'var(--subtle)' }}>
                    <FriendlyTime at={e.ts * 1000} />
                    <ShortHex value={e.tx} kind="tx" />
                  </p>
                </div>
              </li>
            )
          })}
        </ul>
      )}
      {all.length > SHOWN && (
        <p className="mt-3 text-xs" style={{ color: 'var(--muted)' }}>
          {t('sw.h.more', { n: SHOWN, total: all.length })}
        </p>
      )}
    </section>
  )
}
