import { useState, type ReactNode } from 'react'
import { MASKED, useHideBalance } from '@/lib/prefs'
import { BalanceToggle } from '@/components/BalanceToggle'
import { ChevronDown, CircleX, Flame, Loader2, Wallet } from 'lucide-react'
import { useI18n, type TFunction } from '@/i18n'
import { useMoney } from '@/hooks/useMoney'
import { PlanStatus, type DrawRecord, type PlanData } from '@/lib/savings'
import { computeSavingsStats } from '@/lib/stats'

interface Props {
  plan: PlanData | undefined
  draws: readonly DrawRecord[]
  remainingSet: ReadonlySet<number>
  /** Current UTC day index (chain time), 0 while loading. */
  todayDay: number
  targetRaw: bigint | undefined
  vndPerUsdc: bigint | undefined
  /** True while a transaction is in flight. */
  busy: boolean
  /** Takes out all savings and starts over; true when the plan is already complete. */
  onWithdrawAll: (completed: boolean) => void
}

export function ProgressCard({ plan, draws, remainingSet, todayDay, targetRaw, vndPerUsdc, busy, onWithdrawAll }: Props) {
  const { t, locale } = useI18n()
  const m = useMoney()
  const { hidden } = useHideBalance()
  const [confirming, setConfirming] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const stats = computeSavingsStats({ plan, draws, remainingSet, targetRaw, vndPerUsdc, todayDay })
  const live = stats.active
  const blocked = live && plan !== undefined && plan.pendingNumber > 0
  const canWithdraw = live && plan !== undefined && plan.totalDeposited > 0n && !blocked && !busy
  const dash = '—'
  const finishText =
    stats.finishDay === null
      ? live
        ? t('stats.finishDone')
        : dash
      : new Date(stats.finishDay * 86_400_000).toLocaleDateString(locale, { dateStyle: 'medium', timeZone: 'UTC' })

  return (
    <section className="card p-5 sm:p-6">
      <div className="flex items-center justify-between gap-3">
        <div className="label flex items-center gap-1">
          {t('progress.saved')}
          <BalanceToggle />
        </div>
        <div className="flex items-center gap-2">
          <span className="inner px-2.5 py-1 text-xs font-semibold">{statusLabel(plan?.status, t)}</span>
          <button
            type="button"
            className="inner flex min-h-[44px] items-center gap-1.5 px-3 text-xs font-semibold transition-colors hover:bg-[var(--surface-muted)] disabled:cursor-not-allowed disabled:opacity-45"
            disabled={!canWithdraw}
            aria-expanded={confirming}
            onClick={() => setConfirming(true)}
          >
            {busy ? <Loader2 className="size-3.5 animate-spin" /> : <Wallet className="size-3.5" />}
            {t('progress.withdraw')}
          </button>
        </div>
      </div>

      {/* The headline: what you have deposited against the goal. */}
      <div className="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="display text-4xl font-bold leading-none tabular-nums sm:text-5xl">
          {hidden ? MASKED : m.num(stats.savedRaw)}
          <span className="ml-1.5 text-lg font-semibold" style={{ color: 'var(--subtle)' }}>
            USDC
          </span>
        </span>
        <span className="text-sm tabular-nums" style={{ color: 'var(--muted)' }}>
          {t('stats.ofTarget', { amount: targetRaw !== undefined ? m.both(targetRaw) : '...' })}
        </span>
        <span className="rounded-full px-2.5 py-0.5 text-xs font-bold tabular-nums" style={{ background: 'var(--accent-gradient)', color: 'var(--on-accent)' }}>
          {t('stats.percent', { pct: stats.pct.toFixed(1) })}
        </span>
      </div>
      {m.showVnd && (
        <div className="mt-1 text-sm font-semibold tabular-nums" style={{ color: 'var(--ink-2)' }}>
          ≈ {hidden ? MASKED : (m.vndOf(stats.savedRaw) ?? '...')}
        </div>
      )}

      <div role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={stats.pct} aria-label={t('progress.saved')} className="progress-track mt-4">
        <div className="progress-fill" style={{ width: `${stats.pct}%` }} />
        {/* Quarter marks, so the bar reads as 25, 50 and 75 percent of the way. */}
        {[25, 50, 75].map((mark) => (
          <span key={mark} className="absolute inset-y-0 w-px" style={{ left: `${mark}%`, background: 'var(--bg)', opacity: 0.6 }} aria-hidden />
        ))}
      </div>

      <dl className="mt-4 grid grid-cols-3 gap-2">
        <Tile label={t('stats.days')} value={live ? String(stats.daysElapsed) : dash} unit={live ? t('stats.unitDays') : undefined} />
        <Tile label={t('stats.turnsLeft')} value={String(stats.turnsLeft)} />
        <Tile
          label={t('stats.missed')}
          value={live ? String(stats.missed) : dash}
          tone={stats.missed > 0 ? 'danger' : undefined}
          icon={stats.missed > 0 ? <CircleX className="size-3.5" style={{ color: 'var(--danger)' }} aria-hidden /> : undefined}
        />
      </dl>

      <button
        type="button"
        className="mt-2 flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl text-sm font-semibold transition-colors hover:bg-[var(--surface-muted)]"
        style={{ color: 'var(--link)' }}
        aria-expanded={expanded}
        aria-controls="stats-more"
        onClick={() => setExpanded((v) => !v)}
      >
        {expanded ? t('stats.less') : t('stats.more')}
        <ChevronDown className="size-4 transition-transform" style={{ transform: expanded ? 'rotate(180deg)' : 'none' }} />
      </button>

      {expanded && (
        <div id="stats-more" className="space-y-2">
      <dl className="grid grid-cols-2 gap-2">
        <Tile label={t('stats.smallest')} value={stats.smallestLeft !== null ? String(stats.smallestLeft) : dash} />
        <Tile label={t('stats.largest')} value={stats.largestLeft !== null ? String(stats.largestLeft) : dash} />
      </dl>

      <dl>
        <Tile
          label={t('stats.owed')}
          value={stats.owedRaw !== null && live ? m.usdc(stats.owedRaw) : dash}
          hint={
            stats.owedRaw !== null && live
              ? `${m.showVnd ? `≈ ${m.vndOf(stats.owedRaw) ?? '...'} · ` : ''}${t('stats.owedHint', { n: stats.turnsLeft })}`
              : undefined
          }
          wide
        />
      </dl>

      <dl className="grid grid-cols-2 gap-2">
        <Tile
          label={t('stats.streak')}
          value={live ? String(stats.streak) : dash}
          unit={live ? t('stats.unitDays') : undefined}
          icon={<Flame className="size-3.5" style={{ color: stats.streak > 0 ? 'var(--warn)' : 'var(--subtle)' }} />}
        />
        <Tile
          label={t('stats.finish')}
          value={finishText}
          small
          hint={stats.daysToFinish !== null ? t('stats.finishHint', { n: stats.daysToFinish }) : undefined}
        />
      </dl>

        </div>
      )}

      {blocked && (
        <p className="mt-3 text-pretty text-xs" style={{ color: 'var(--warn)' }}>
          {t('settings.cancelBlocked')}
        </p>
      )}
      {confirming && canWithdraw && plan && (
        <div className="inner mt-3 space-y-3 p-4">
          <p className="text-pretty text-sm">
            {t('progress.withdrawConfirm', { amount: m.both(plan.totalDeposited, true) })}
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button className="btn-ghost" onClick={() => setConfirming(false)}>
              {t('progress.withdrawNo')}
            </button>
            <button
              className="btn-primary !min-h-[44px]"
              onClick={() => {
                setConfirming(false)
                onWithdrawAll(plan.status === PlanStatus.Completed)
              }}
            >
              {t('progress.withdrawYes')}
            </button>
          </div>
        </div>
      )}
    </section>
  )
}

function statusLabel(status: number | undefined, t: TFunction): string {
  switch (status) {
    case PlanStatus.Active:
      return t('status.active')
    case PlanStatus.Completed:
      return t('status.complete')
    case PlanStatus.Withdrawn:
      return t('status.withdrawn')
    case PlanStatus.Cancelled:
      return t('status.cancelled')
    default:
      return t('status.notStarted')
  }
}

function Tile({
  label,
  value,
  unit,
  hint,
  icon,
  tone,
  small,
  wide,
}: {
  label: string
  value: string
  unit?: string
  hint?: string
  icon?: ReactNode
  tone?: 'danger'
  small?: boolean
  wide?: boolean
}) {
  return (
    <div className={`inner p-3 ${wide ? 'flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5' : ''}`}>
      <dt className="label flex items-center gap-1">
        {icon}
        {label}
      </dt>
      <dd className={wide ? 'flex flex-wrap items-baseline gap-x-2' : ''}>
        <span
          className={`display mt-0.5 block font-bold tabular-nums ${small ? 'text-base' : 'text-xl'} ${wide ? '!mt-0' : ''}`}
          style={{ color: tone === 'danger' ? 'var(--danger)' : undefined }}
        >
          {value}
          {unit && (
            <span className="ml-1 text-xs font-normal" style={{ color: 'var(--subtle)' }}>
              {unit}
            </span>
          )}
        </span>
        {hint && (
          <span className="mt-0.5 block text-pretty text-xs tabular-nums" style={{ color: 'var(--muted)' }}>
            {hint}
          </span>
        )}
      </dd>
    </div>
  )
}
