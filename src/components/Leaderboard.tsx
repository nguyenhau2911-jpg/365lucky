import { useMemo, useState } from 'react'
import { AlertTriangle, Award, Crown, EyeOff, Loader2, Medal, RefreshCw, Trophy, User } from 'lucide-react'
import { useAccount } from 'wagmi'
import { FriendlyTime } from '@/components/FriendlyTime'
import { SettingRow } from '@/components/SettingRow'
import { ShortHex } from '@/components/ShortHex'
import { useLeaderboard } from '@/hooks/useLeaderboard'
import { useNow } from '@/hooks/useNow'
import { useI18n } from '@/i18n'
import type { MessageKey } from '@/i18n/en'
import { buildBoard, type BoardMetric, type BoardRow, type BoardWindow } from '@/lib/leaderboard'
import { useHideFromBoard } from '@/lib/prefs'

const METRICS: { id: BoardMetric; label: MessageKey }[] = [
  { id: 'streak', label: 'rank.tab.streak' },
  { id: 'progress', label: 'rank.tab.progress' },
  { id: 'days', label: 'rank.tab.days' },
]
const WINDOWS: { id: BoardWindow; label: MessageKey }[] = [
  { id: 'week', label: 'rank.win.week' },
  { id: 'month', label: 'rank.win.month' },
  { id: 'all', label: 'rank.win.all' },
]
const TOP_ROWS = 50

/** Top three get a crown, silver and bronze medal; each is an icon plus its number, never colour alone. */
function RankBadge({ rank }: { rank: number }) {
  const medal = rank === 1 ? { Icon: Crown, color: 'var(--accent)' } : rank === 2 ? { Icon: Medal, color: 'var(--muted)' } : rank === 3 ? { Icon: Award, color: 'var(--pending)' } : null
  return (
    <span className="flex w-11 shrink-0 flex-col items-center leading-none" aria-hidden>
      {medal && <medal.Icon className="mb-0.5 size-4" style={{ color: medal.color }} />}
      <span className="display text-lg font-bold tabular-nums" style={{ color: medal ? medal.color : 'var(--ink-2)' }}>
        {rank}
      </span>
    </span>
  )
}

function Row({ row, metric, mine }: { row: BoardRow; metric: BoardMetric; mine: boolean }) {
  const { t } = useI18n()
  const top = row.rank <= 3
  const value = metric === 'progress' ? t('rank.unit.pct', { n: row.value.toLocaleString(undefined, { maximumFractionDigits: 1 }) }) : t('rank.unit.days', { n: row.value })
  return (
    <li
      className="flex items-center gap-3 rounded-xl p-3"
      style={{
        background: top ? 'var(--surface-strong)' : 'var(--surface-muted)',
        border: mine ? '2px solid var(--today)' : top ? '1px solid var(--accent)' : '1px solid transparent',
      }}
      aria-label={t('rank.rowAria', { rank: row.rank, addr: row.user, value })}
    >
      <RankBadge rank={row.rank} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <ShortHex value={row.user} kind="address" />
          {mine && (
            <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold" style={{ background: 'var(--today)', color: 'var(--on-status)' }}>
              <User className="size-3" aria-hidden /> {t('rank.you')}
            </span>
          )}
        </div>
        {metric === 'progress' && (
          <div role="presentation" className="mt-2 h-2 w-full overflow-hidden rounded-full" style={{ background: 'var(--surface-muted)' }}>
            <div className="h-full rounded-full" style={{ width: `${row.value}%`, background: 'var(--accent)' }} />
          </div>
        )}
      </div>
      <span className="shrink-0 text-right text-base font-bold tabular-nums" style={{ color: 'var(--ink)' }}>
        {value}
      </span>
    </li>
  )
}

/** Public leaderboard from the contract's DrawRevealed events. Ranks days and streaks, never money. */
export function Leaderboard({ onGoDraw }: { onGoDraw: () => void }) {
  const { t } = useI18n()
  const { address } = useAccount()
  const data = useLeaderboard()
  const { hidden, setHidden } = useHideFromBoard(address)
  const nowMs = useNow(60)
  const [metric, setMetric] = useState<BoardMetric>('streak')
  const [window, setWindow] = useState<BoardWindow>('all')

  const me = address?.toLowerCase()
  const rows = useMemo(
    () => buildBoard(data.draws, metric, window, Math.floor(nowMs / 1000), { hide: hidden ? me : undefined }),
    [data.draws, metric, window, nowMs, hidden, me],
  )
  const shown = rows.slice(0, TOP_ROWS)
  const myRow = me ? rows.find((r) => r.user === me) : undefined
  const myBelow = myRow && myRow.rank > shown[shown.length - 1]?.rank ? myRow : undefined
  const loadingFirst = data.scanning && data.draws.length === 0 && data.error === null
  const left = data.progress ? Math.max(0, data.progress.total - data.progress.done) : 0
  const empty = !data.scanning && data.error === null && rows.length === 0

  return (
    <div className="space-y-5">
      <section className="card p-5 sm:p-6">
        <h2 className="display flex items-center gap-2 text-lg font-bold">
          <Trophy className="size-5" style={{ color: 'var(--accent)' }} aria-hidden /> {t('rank.title')}
        </h2>
        <p className="mt-1 text-sm" style={{ color: 'var(--muted)' }}>
          {t('rank.intro')}
        </p>

        <div className="inner mt-4 grid grid-cols-3 gap-1 p-1" role="tablist" aria-label={t('rank.title')}>
          {METRICS.map((m) => (
            <button
              key={m.id}
              type="button"
              role="tab"
              aria-selected={metric === m.id}
              onClick={() => setMetric(m.id)}
              className="min-h-[44px] rounded-xl px-1 text-center text-xs font-semibold leading-tight transition-colors sm:text-sm"
              style={{ background: metric === m.id ? 'var(--accent)' : 'transparent', color: metric === m.id ? 'var(--on-accent)' : 'var(--ink-2)' }}
            >
              {t(m.label)}
            </button>
          ))}
        </div>

        <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label={t('rank.filter')}>
          {WINDOWS.map((w) => (
            <button
              key={w.id}
              type="button"
              aria-pressed={window === w.id}
              onClick={() => setWindow(w.id)}
              className="inline-flex min-h-[44px] items-center rounded-full px-4 text-sm font-semibold"
              style={{
                background: window === w.id ? 'var(--accent)' : 'var(--surface-muted)',
                color: window === w.id ? 'var(--on-accent)' : 'var(--ink-2)',
                border: '1px solid var(--border)',
              }}
            >
              {t(w.label)}
            </button>
          ))}
        </div>
      </section>

      <section className="card p-5 sm:p-6" aria-live="polite">
        {/* Reading the chain: say how far along it is, never "up to date" while behind. */}
        {data.scanning && data.progress && (
          <div className="inner mb-4 p-3" role="status">
            <p className="flex items-center gap-2 text-sm font-semibold">
              <Loader2 className="size-4 animate-spin" aria-hidden />
              {loadingFirst ? t('rank.loading') : t('rank.refreshing', { left: left.toLocaleString() })}
            </p>
            <div
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={data.progress.total > 0 ? Math.round((data.progress.done / data.progress.total) * 100) : 0}
              aria-label={t('rank.loading')}
              className="mt-2 h-2 w-full overflow-hidden rounded-full"
              style={{ background: 'var(--surface-muted)' }}
            >
              <div className="h-full rounded-full transition-[width] duration-300" style={{ width: `${data.progress.total > 0 ? (data.progress.done / data.progress.total) * 100 : 0}%`, background: 'var(--accent)' }} />
            </div>
            <p className="mt-1.5 text-xs tabular-nums" style={{ color: 'var(--muted)' }}>
              {t('rank.progress', { done: data.progress.done.toLocaleString(), total: data.progress.total.toLocaleString(), left: left.toLocaleString() })}
            </p>
          </div>
        )}
        {data.scanning && !data.progress && data.draws.length === 0 && (
          <p className="mb-4 flex items-center gap-2 text-sm font-semibold" role="status">
            <Loader2 className="size-4 animate-spin" aria-hidden /> {t('rank.loading')}
          </p>
        )}

        {data.error !== null && (
          <div role="alert" className="mb-4 rounded-xl p-3" style={{ background: 'var(--danger-bg)', border: '1px solid var(--danger)' }}>
            <p className="flex items-start gap-2 text-sm font-semibold" style={{ color: 'var(--danger)' }}>
              <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden /> {t('rank.error')}
            </p>
            <p className="mt-1 text-xs" style={{ color: 'var(--ink-2)' }}>
              {t('rank.errorHint')}
            </p>
            <button type="button" className="btn-ghost mt-2 inline-flex items-center gap-2" onClick={() => void data.refresh()}>
              <RefreshCw className="size-4" aria-hidden /> {t('rank.retry')}
            </button>
          </div>
        )}

        {hidden && (
          <p className="mb-3 flex items-start gap-2 text-sm" style={{ color: 'var(--muted)' }}>
            <EyeOff className="mt-0.5 size-4 shrink-0" aria-hidden /> {t('rank.hiddenBanner')}
          </p>
        )}

        {empty && (
          <div className="py-8 text-center">
            <Trophy className="mx-auto size-10" style={{ color: 'var(--subtle)' }} aria-hidden />
            <p className="mt-3 text-base font-semibold">{t('rank.empty')}</p>
            <button type="button" className="btn-primary mx-auto mt-4 !w-auto px-6" onClick={onGoDraw}>
              {t('rank.emptyCta')}
            </button>
          </div>
        )}

        {shown.length > 0 && (
          <ol className="space-y-2" aria-label={t('rank.list')}>
            {shown.map((row) => (
              <Row key={row.user} row={row} metric={metric} mine={row.user === me} />
            ))}
          </ol>
        )}
        {myBelow && (
          <div className="mt-3">
            <p className="label mb-2">{t('rank.yourRank')}</p>
            <ol>
              <Row row={myBelow} metric={metric} mine />
            </ol>
          </div>
        )}
        {address && !hidden && !myRow && rows.length > 0 && (
          <p className="mt-3 text-sm" style={{ color: 'var(--muted)' }}>
            {t('rank.notInList')}
          </p>
        )}

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs" style={{ color: 'var(--subtle)' }}>
          <span>
            {data.updatedAt !== null && (
              <>
                {t('rank.updated')} <FriendlyTime at={data.updatedAt} />
              </>
            )}
          </span>
          <button
            type="button"
            className="inline-flex min-h-[44px] items-center gap-1.5 px-2 text-sm font-semibold disabled:opacity-60"
            style={{ color: 'var(--link)' }}
            disabled={data.scanning}
            onClick={() => void data.refresh()}
          >
            <RefreshCw className={`size-4 ${data.scanning ? 'animate-spin' : ''}`} aria-hidden /> {t('rank.refresh')}
          </button>
        </div>
        {data.limited && (
          <p className="mt-1 text-xs" style={{ color: 'var(--pending)' }}>
            {t('rank.limited')}
          </p>
        )}
      </section>

      <section className="card space-y-3 p-5 sm:p-6">
        <SettingRow
          icon={EyeOff}
          title={t('rank.hide')}
          caption={!address ? t('rank.hideConnect') : hidden ? t('rank.hideOn') : t('rank.hideOff')}
          checked={hidden}
          onChange={setHidden}
          switchLabel={t('rank.hide')}
        />
        <p className="text-xs" style={{ color: 'var(--subtle)' }}>
          {t('rank.hideNote')}
        </p>
        <p className="text-xs" style={{ color: 'var(--subtle)' }}>
          {t('rank.basis')}
        </p>
      </section>
    </div>
  )
}
