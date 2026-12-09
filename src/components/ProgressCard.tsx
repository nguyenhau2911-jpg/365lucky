import { useState, type ReactNode } from 'react'
import { MASKED, useHideBalance } from '@/lib/prefs'
import { BalanceToggle } from '@/components/BalanceToggle'
import { ProgressRing } from '@/components/ProgressRing'
import { CheckCircle2, ChevronDown, CircleX, Flame, Loader2, Sparkles, Wallet } from 'lucide-react'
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
  const pctText = `${stats.pct.toFixed(stats.pct >= 10 ? 0 : 1)}%`

  return (
    <section className="card progress-shell flex h-full flex-col p-5 sm:p-6">
      <div className="flex items-center justify-between gap-3">
        <h2 className="label m-0 flex items-center gap-1 !text-xs">
          {t('progress.saved')}
          <BalanceToggle className="-my-2 sm:!size-11" />
        </h2>
        <span className={`chip ${plan?.status === PlanStatus.Completed ? 'chip-mint' : plan?.status === PlanStatus.Active ? 'chip-gold' : ''}`}>{statusLabel(plan?.status, t)}</span>
      </div>

      {/* The headline: what you have deposited against the goal, and the ring that shows how close you are. */}
      <div className="mt-1 flex items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="display text-4xl font-bold leading-none tabular-nums sm:text-[2.5rem]">
            {hidden ? MASKED : m.num(stats.savedRaw)}
            <span className="ml-1.5 text-base font-semibold" style={{ color: 'var(--subtle)' }}>
              USDC
            </span>
          </div>
          {m.showVnd && (
            <div className="mt-1.5 text-sm font-semibold tabular-nums" style={{ color: 'var(--ink-2)' }}>
              ≈ {hidden ? MASKED : (m.vndOf(stats.savedRaw) ?? '...')}
            </div>
          )}
          <div className="mt-1 text-sm tabular-nums" style={{ color: 'var(--muted)' }}>
            {t('stats.ofTarget', { amount: targetRaw !== undefined ? m.both(targetRaw) : '...' })}
          </div>
        </div>
        <ProgressRing pct={stats.pct} label={t('progress.saved')} center={pctText} />
      </div>

      <dl className="mt-4 grid grid-cols-3 gap-2">
        <Tile
          label={t('stats.streakShort')}
          value={live ? String(stats.streak) : dash}
          unit={live ? t('stats.unitDays') : undefined}
          icon={<Flame className="size-3.5" style={{ color: stats.streak > 0 ? 'var(--flame)' : 'var(--subtle)' }} aria-hidden />}
        />
        <Tile label={t('stats.turnsLeft')} value={String(stats.turnsLeft)} icon={<Sparkles className="size-3.5" style={{ color: 'var(--accent)' }} aria-hidden />} />
        <Tile
          label={t('stats.missed')}
          value={live ? String(stats.missed) : dash}
          tone={stats.missed > 0 ? 'danger' : undefined}
          icon={stats.missed > 0 ? <CircleX className="size-3.5" style={{ color: 'var(--danger)' }} aria-hidden /> : undefined}
        />
      </dl>

      {stats.owedRaw !== null && live && (
        <p className="mt-3 flex flex-wrap items-baseline justify-between gap-x-3 text-sm tabular-nums">
          <span style={{ color: 'var(--muted)' }}>{t('stats.owed')}</span>
          <span className="font-semibold">
            {m.usdc(stats.owedRaw)}
            {m.showVnd && <span className="ml-2 font-normal" style={{ color: 'var(--muted)' }}>≈ {m.vndOf(stats.owedRaw) ?? '...'}</span>}
          </span>
        </p>
      )}

      <button
        type="button"
        className="mt-2 flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl text-sm font-semibold transition-colors hover:bg-[var(--surface-muted)]"
        style={{ color: 'var(--link)' }}
        aria-expanded={expanded}
        aria-controls="stats-more"
        onClick={() => setExpanded((v) => !v)}
      >
        {expanded ? t('stats.less') : t('stats.more')}
        <ChevronDown className="size-4 transition-transform" style={{ transform: expanded ? 'rotate(180deg)' : 'none' }} aria-hidden />
      </button>

      {expanded && (
        <dl id="stats-more" className="grid grid-cols-3 gap-2">
          <Tile label={t('stats.smallest')} value={stats.smallestLeft !== null ? String(stats.smallestLeft) : dash} />
          <Tile label={t('stats.largest')} value={stats.largestLeft !== null ? String(stats.largestLeft) : dash} />
          <Tile label={t('stats.finish')} value={finishText} small hint={stats.daysToFinish !== null ? t('stats.finishHint', { n: stats.daysToFinish }) : undefined} />
        </dl>
      )}

      {/* Withdrawing: what you can take out, and the button. The rule did not change. */}
      <div className="mt-auto pt-4">
        <div className="flex items-center justify-between gap-3">
          <p className="min-w-0 text-pretty text-xs" style={{ color: blocked ? 'var(--warn)' : canWithdraw ? 'var(--mint-ink)' : 'var(--subtle)' }}>
            {blocked ? (
              t('settings.cancelBlocked')
            ) : live && plan !== undefined && plan.totalDeposited > 0n ? (
              <span className="inline-flex items-start gap-1.5 font-medium">
                <CheckCircle2 className="mt-px size-3.5 shrink-0" aria-hidden />
                {t('progress.canWithdraw', { amount: m.both(plan.totalDeposited) })}
              </span>
            ) : (
              t('progress.nothingToWithdraw')
            )}
          </p>
          <button
            type="button"
            className="btn-ghost shrink-0 !min-h-[48px] !px-4"
            disabled={!canWithdraw}
            aria-expanded={confirming}
            onClick={() => setConfirming(true)}
          >
            {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Wallet className="size-4" aria-hidden />}
            {t('progress.withdraw')}
          </button>
        </div>
        {confirming && canWithdraw && plan && (
          <div className="inner mt-3 space-y-3 p-4">
            <p className="text-pretty text-sm">{t('progress.withdrawConfirm', { amount: m.both(plan.totalDeposited, true) })}</p>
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
      </div>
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
}: {
  label: string
  value: string
  unit?: string
  hint?: string
  icon?: ReactNode
  tone?: 'danger'
  small?: boolean
}) {
  return (
    <div className="stat">
      <dt className="flex items-start gap-1 text-xs font-medium leading-tight" style={{ color: 'var(--muted)' }}>
        {icon && <span className="mt-px shrink-0">{icon}</span>}
        <span className="min-w-0">{label}</span>
      </dt>
      <dd>
        <span className={`display block font-bold tabular-nums ${small ? 'text-base' : 'text-xl'}`} style={{ color: tone === 'danger' ? 'var(--danger)' : undefined }}>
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
