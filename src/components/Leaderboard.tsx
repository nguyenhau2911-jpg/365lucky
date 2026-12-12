import { useMemo, useState } from 'react'
import { AlertTriangle, Award, Crown, EyeOff, Loader2, Medal, RefreshCw, Trophy, User, Users } from 'lucide-react'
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
  const medal = rank === 1 ? { Icon: Crown, color: 'var(--accent)' } : rank === 2 ? { Icon: Medal, color: 'var(--muted)' } : rank === 3 ? { Icon: Award, color: 'var(--flame)' } : null
  return (
    <span className="flex w-11 shrink-0 flex-col items-center leading-none" aria-hidden>
      {medal && <medal.Icon className="mb-0.5 size-4" style={{ color: medal.color }} />}
      <span className="display text-lg font-bold tabular-nums" style={{ color: medal ? 'var(--ink)' : 'var(--ink-2)' }}>
        {rank}
      </span>
    </span>
  )
}

/** The number a row ends with, in the unit of the chosen ranking. */
function useValueText() {
  const { t } = useI18n()
  return (metric: BoardMetric, value: number) =>
    metric === 'progress' ? t('rank.unit.pct', { n: value.toLocaleString(undefined, { maximumFractionDigits: 1 }) }) : t('rank.unit.days', { n: value })
}

function Row({ row, metric, mine }: { row: BoardRow; metric: BoardMetric; mine: boolean }) {
  const { t } = useI18n()
  const valueText = useValueText()
  const top = row.rank <= 3
  const value = valueText(metric, row.value)
  const goldMix = row.rank === 1 ? 20 : 10
  return (
    <li
      className="flex items-center gap-3 rounded-2xl p-3"
      style={{
        background: mine ? 'var(--mint-bg)' : top ? `linear-gradient(90deg, color-mix(in srgb, var(--accent) ${goldMix}%, transparent), transparent 75%), var(--surface-strong)` : 'var(--surface-strong)',
        border: mine ? '2px solid var(--mint)' : top ? '1px solid color-mix(in srgb, var(--accent) 55%, transparent)' : '1px solid var(--border)',
      }}
      aria-label={t('rank.rowAria', { rank: row.rank, addr: row.user, value })}
    >
      <RankBadge rank={row.rank} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <ShortHex value={row.user} kind="address" />
          {mine && (
            <span className="chip chip-mint !py-0.5 !text-xs font-bold">
              <User className="size-3" aria-hidden /> {t('rank.you')}
            </span>
          )}
        </div>
        {metric === 'progress' && (
          <div role="presentation" className="mt-2 h-2 w-full overflow-hidden rounded-full" style={{ background: 'color-mix(in srgb, var(--ink) 9%, transparent)' }}>
            <div className="h-full rounded-full" style={{ width: `${row.value}%`, background: 'var(--mint-gradient)' }} />
          </div>
        )}
      </div>
      <span className="shrink-0 text-right text-base font-bold tabular-nums" style={{ color: 'var(--ink)' }}>
        {value}
      </span>
    </li>
  )
}

/** A small number with its caption, used in the position card. */
function Mini({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="stat !p-3.5">
      <span className="label">{label}</span>
      <span className="display text-lg font-bold tabular-nums">{children}</span>
    </div>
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
  const valueText = useValueText()
  const metricLabel = t(METRICS.find((m) => m.id === metric)?.label ?? 'rank.tab.streak')
  const windowLabel = t(WINDOWS.find((w) => w.id === window)?.label ?? 'rank.win.all')
  const leader = rows[0]

  return (
    <div className="splurge-grid">
      <div className="splurge-col splurge-left">
        {/* Filters: the same three rankings and three time ranges as before. */}
        <div className="splurge-action">
          <section className="card p-5 sm:p-6" aria-label={t('rank.title')}>
            <h2 className="display flex items-center gap-2 text-lg font-bold">
              <Trophy className="size-5" style={{ color: 'var(--accent)' }} aria-hidden /> {t('rank.title')}
            </h2>
            <p className="mt-1 max-w-prose text-pretty text-sm" style={{ color: 'var(--muted)' }}>
              {t('rank.intro')}
            </p>

            <div className="mt-4 grid grid-cols-3 gap-1 rounded-2xl p-1" role="tablist" aria-label={t('rank.title')} style={{ background: 'var(--surface-muted)' }}>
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
                    background: window === w.id ? 'var(--accent)' : 'var(--surface-strong)',
                    color: window === w.id ? 'var(--on-accent)' : 'var(--ink-2)',
                    border: `1px solid ${window === w.id ? 'var(--accent)' : 'var(--border)'}`,
                  }}
                >
                  {t(w.label)}
                </button>
              ))}
            </div>
          </section>
        </div>

        {/* The board. */}
        <div className="splurge-stats">
          <section className="card p-5 sm:p-6" aria-live="polite" aria-busy={loadingFirst}>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h2 className="label">{t('rank.list')}</h2>
              <button
                type="button"
                className="btn-ghost !min-h-[44px] disabled:opacity-60"
                disabled={data.scanning}
                onClick={() => void data.refresh()}
              >
                <RefreshCw className={`size-4 ${data.scanning ? 'animate-spin' : ''}`} aria-hidden /> {t('rank.refresh')}
              </button>
            </div>

            {/* Reading the chain: say how far along it is, never "up to date" while behind. */}
            {data.scanning && data.progress && (
              <div className="mb-4 rounded-2xl p-3.5" role="status" style={{ background: 'var(--warn-bg)', border: '1px solid var(--pending)' }}>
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
                  style={{ background: 'color-mix(in srgb, var(--ink) 12%, transparent)' }}
                >
                  <div className="h-full rounded-full transition-[width] duration-300" style={{ width: `${data.progress.total > 0 ? (data.progress.done / data.progress.total) * 100 : 0}%`, background: 'var(--accent-gradient)' }} />
                </div>
                <p className="mt-1.5 text-xs tabular-nums" style={{ color: 'var(--ink-2)' }}>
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
              <div role="alert" className="mb-4 rounded-2xl p-3.5" style={{ background: 'var(--danger-bg)', border: '1px solid var(--danger)' }}>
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

            {loadingFirst && shown.length === 0 && (
              <ul className="space-y-2" aria-hidden>
                {[0, 1, 2, 3, 4].map((i) => (
                  <li key={i} className="inner h-16 motion-safe:animate-pulse" style={{ opacity: 1 - i * 0.16 }} />
                ))}
              </ul>
            )}

            {empty && (
              <div className="flex flex-col items-center gap-3 rounded-2xl px-4 py-10 text-center" style={{ background: 'var(--surface-strong)', border: '1px dashed var(--border-strong)' }}>
                <span className="flex size-12 items-center justify-center rounded-full" style={{ background: 'var(--surface-muted)', color: 'var(--ink)' }}>
                  <Trophy className="size-6" aria-hidden />
                </span>
                <p className="max-w-sm text-pretty text-base font-semibold">{t('rank.empty')}</p>
                <button type="button" className="btn-primary !w-auto px-6" onClick={onGoDraw}>
                  {t('rank.emptyCta')}
                </button>
              </div>
            )}

            {shown.length > 0 && (
              <>
                <div className="mb-2 flex items-center gap-3 px-3 text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--subtle)' }} aria-hidden>
                  <span className="w-11 shrink-0 text-center">{t('rank.colRank')}</span>
                  <span className="min-w-0 flex-1">{t('rank.colWallet')}</span>
                  <span className="shrink-0 text-right">{metricLabel}</span>
                </div>
                <ol className="space-y-2" aria-label={t('rank.list')}>
                  {shown.map((row) => (
                    <Row key={row.user} row={row} metric={metric} mine={row.user === me} />
                  ))}
                </ol>
              </>
            )}
            {myBelow && (
              <div className="mt-4">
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
            </div>
            {data.limited && (
              <p className="mt-2 flex items-start gap-2 text-xs" style={{ color: 'var(--pending)' }}>
                <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden /> {t('rank.limited')}
              </p>
            )}
          </section>
        </div>
      </div>

      <div className="splurge-col splurge-right">
        {/* Where you stand. */}
        <div className="splurge-hero">
          <section className="card-hero flex flex-col p-5 sm:p-6" aria-label={t('rank.yourRank')}>
            <h2 className="label flex items-center gap-2">
              <Crown className="size-4" style={{ color: 'var(--accent)' }} aria-hidden /> {t('rank.yourRank')}
            </h2>
            <div className="py-5">
              {!address ? (
                <p className="text-pretty text-base font-semibold" style={{ color: 'var(--ink-2)' }}>
                  {t('rank.connectPrompt')}
                </p>
              ) : hidden ? (
                <p className="flex items-start gap-2 text-pretty text-sm" style={{ color: 'var(--ink-2)' }}>
                  <EyeOff className="mt-0.5 size-4 shrink-0" aria-hidden /> {t('rank.hiddenBanner')}
                </p>
              ) : loadingFirst ? (
                <span className="inline-block h-12 w-32 rounded-xl motion-safe:animate-pulse" style={{ background: 'var(--surface-muted)' }} role="status" aria-label={t('rank.loading')} />
              ) : myRow ? (
                <>
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <span className="display text-5xl font-bold leading-none tabular-nums 2xl:text-6xl">#{myRow.rank}</span>
                    <span className="text-lg font-bold tabular-nums" style={{ color: 'var(--mint-ink)' }}>
                      {valueText(metric, myRow.value)}
                    </span>
                  </div>
                  <p className="mt-2 text-sm" style={{ color: 'var(--muted)' }}>
                    {metricLabel} · {windowLabel}
                  </p>
                </>
              ) : (
                <>
                  <span className="display text-5xl font-bold leading-none" style={{ color: 'var(--subtle)' }}>
                    —
                  </span>
                  {rows.length > 0 && (
                    <p className="mt-2 text-pretty text-sm" style={{ color: 'var(--muted)' }}>
                      {t('rank.notInList')}
                    </p>
                  )}
                </>
              )}
            </div>
            <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2">
              <Mini label={t('rank.participants')}>
                <span className="flex items-center gap-1.5">
                  <Users className="size-4" style={{ color: 'var(--subtle)' }} aria-hidden /> {loadingFirst ? '…' : rows.length.toLocaleString()}
                </span>
              </Mini>
              <Mini label={t('rank.leader')}>{leader ? valueText(metric, leader.value) : '—'}</Mini>
            </div>
          </section>
        </div>

        {/* The hide switch and how the board is read. */}
        <div className="splurge-goals">
          <section className="card space-y-3 p-5 sm:p-6">
            <SettingRow
              icon={EyeOff}
              title={t('rank.hide')}
              caption={!address ? t('rank.hideConnect') : hidden ? t('rank.hideOn') : t('rank.hideOff')}
              checked={hidden}
              onChange={setHidden}
              switchLabel={t('rank.hide')}
            />
            <p className="text-pretty text-xs" style={{ color: 'var(--subtle)' }}>
              {t('rank.hideNote')}
            </p>
            <p className="text-pretty text-xs" style={{ color: 'var(--subtle)' }}>
              {t('rank.basis')}
            </p>
          </section>
        </div>
      </div>
    </div>
  )
}
