import { useMemo, useState } from 'react'
import { ArrowDownToLine, Check, CircleX, Clock, ExternalLink, ReceiptText } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { GroupEmpty, GroupTitle } from '@/components/GroupUi'
import { MemberIdentity } from '@/components/MemberIdentity'
import { useDepositAttempts } from '@/hooks/useDepositAttempts'
import type { GroupEvents } from '@/hooks/useGroupEvents'
import { useGroupIdentities } from '@/hooks/useGroupIdentity'
import { useMoney } from '@/hooks/useMoney'
import { useI18n } from '@/i18n'
import type { MessageKey } from '@/i18n/en'
import { depositRowsFromEvents, mergeDeposits, type DepositRow, type DepositStatus } from '@/lib/groupDeposits'
import { shortHexValue } from '@/lib/format'
import { nextLimit } from '@/lib/paging'
import { CHAIN_ID } from '@/lib/savings'
import { buildTxExplorerUrl } from '@/onchain-facts'

interface Props {
  fundId: number
  me: string | undefined
  events: GroupEvents
}

/** How many deposits show at first, and how many more each "show more" adds. */
const PAGE = 10

const STATUS: Record<DepositStatus, { label: MessageKey; icon: LucideIcon; className: string; style?: { color: string; background: string } }> = {
  success: { label: 'gf.dh.s.success', icon: Check, className: 'chip chip-mint' },
  pending: { label: 'gf.dh.s.pending', icon: Clock, className: 'chip chip-gold' },
  failed: { label: 'gf.dh.s.failed', icon: CircleX, className: 'chip', style: { color: 'var(--danger)', background: 'var(--danger-bg)' } },
}

/**
 * Every deposit into this fund, newest first: who paid, how much, when, how it ended and the transaction on the explorer.
 * Deposits that went through are read from the chain (everyone's). Waiting and failed ones are the ones you sent from this browser.
 */
export function GroupDepositHistory({ fundId, me, events }: Props) {
  const { t, locale } = useI18n()
  const money = useMoney()
  const { resolve } = useGroupIdentities(fundId, me)
  const attempts = useDepositAttempts(me)
  const [limit, setLimit] = useState(PAGE)

  const rows = useMemo(() => mergeDeposits(depositRowsFromEvents(events.events, fundId), attempts, fundId), [events.events, attempts, fundId])
  const shown = rows.slice(0, limit)
  const loading = events.scanning && rows.length === 0
  const failed = !events.scanning && events.error !== null && rows.length === 0
  const percent = events.progress && events.progress.total > 0 ? Math.min(99, Math.round((events.progress.done / events.progress.total) * 100)) : null

  return (
    <section className="card sw-row2 sw-o3 dh-shell space-y-4 p-5 sm:p-6" aria-label={t('gf.dh.title')}>
      <GroupTitle icon={ReceiptText} aside={rows.length > 0 ? <span className="chip tabular-nums">{rows.length}</span> : undefined}>
        {t('gf.dh.title')}
      </GroupTitle>

      {rows.length === 0 ? (
        <GroupEmpty icon={ArrowDownToLine}>
          {loading ? (
            <span role="status">{percent !== null ? `${t('gf.dh.loading')} ${percent}%` : t('gf.dh.loading')}</span>
          ) : failed ? (
            <span className="flex flex-col items-center gap-3">
              <span role="alert">{t('gf.dh.error')}</span>
              <button type="button" className="btn-ghost" onClick={() => void events.refresh()}>
                {t('tx.retry')}
              </button>
            </span>
          ) : (
            t('gf.dh.empty')
          )}
        </GroupEmpty>
      ) : (
        <>
          <div className="dh-head label" aria-hidden>
            <span>{t('gf.dh.member')}</span>
            <span className="text-right">{t('gf.dh.amount')}</span>
            <span>{t('gf.dh.time')}</span>
            <span>{t('gf.dh.status')}</span>
            <span>{t('gf.dh.tx')}</span>
          </div>
          <ul className="flex flex-col gap-2" role="list">
            {shown.map((row) => (
              <DepositItem key={row.key} row={row} locale={locale} amountText={money.usdc(row.amount)} exactText={money.usdc(row.amount, true)} view={resolve(row.member)} />
            ))}
          </ul>
          {rows.length > shown.length && (
            <button type="button" className="btn-ghost w-full" onClick={() => setLimit((n) => nextLimit(n, rows.length, PAGE))}>
              {t('history.more', { n: rows.length - shown.length })}
            </button>
          )}
          <p className="text-pretty text-xs" style={{ color: 'var(--muted)' }}>
            {t('gf.dh.note')}
          </p>
        </>
      )}
    </section>
  )
}

function DepositItem({ row, locale, amountText, exactText, view }: { row: DepositRow; locale: string; amountText: string; exactText: string; view: ReturnType<ReturnType<typeof useGroupIdentities>['resolve']> }) {
  const { t } = useI18n()
  const status = STATUS[row.status]
  const Icon = status.icon
  // Day first, then the time of day, the same way in both languages (13/12/2026 02:03).
  const date = new Date(row.at)
  const when = `${date.toLocaleDateString(locale, { day: '2-digit', month: '2-digit', year: 'numeric' })} ${date.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })}`
  return (
    <li className="inner dh-row p-3" data-status={row.status}>
      <span className="dh-member min-w-0">
        <MemberIdentity view={view} size={32} />
      </span>
      <span className="dh-amount display text-base font-bold tabular-nums" title={exactText} style={{ color: row.status === 'success' ? 'var(--mint-ink)' : row.status === 'failed' ? 'var(--muted)' : 'var(--ink)' }}>
        {amountText}
      </span>
      <time className="dh-time text-sm tabular-nums" dateTime={new Date(row.at).toISOString()} style={{ color: 'var(--ink-2)' }}>
        {when}
      </time>
      <span className="dh-status">
        <span className={`${status.className} shrink-0`} style={status.style}>
          <Icon className="size-3.5" aria-hidden />
          {t(status.label)}
        </span>
      </span>
      <a
        className="dh-tx inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold tabular-nums"
        style={{ color: 'var(--link)' }}
        href={buildTxExplorerUrl(CHAIN_ID, row.tx)}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`${t('gf.dh.viewTx')}: ${shortHexValue(row.tx, 10, 8)}`}
      >
        {shortHexValue(row.tx, 10, 8)}
        <ExternalLink className="size-3.5 shrink-0" aria-hidden />
      </a>
    </li>
  )
}
