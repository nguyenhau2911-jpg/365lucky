import { useState } from 'react'
import { ArrowLeft } from 'lucide-react'
import { GroupCases } from '@/components/GroupCases'
import { GroupHall } from '@/components/GroupHall'
import { GroupOverview } from '@/components/GroupOverview'
import { GroupRules } from '@/components/GroupRules'
import { GroupSpend } from '@/components/GroupSpend'
import { GroupSpin } from '@/components/GroupSpin'
import type { GroupEvents } from '@/hooks/useGroupEvents'
import { useQueryClient } from '@tanstack/react-query'
import { useGroupFund, type FundParts, type GroupWallet } from '@/hooks/useGroupFund'
import { useI18n } from '@/i18n'
import type { MessageKey } from '@/i18n/en'
import { FUND_STATUS } from '@/lib/groupFund'
import { fundTexts } from '@/lib/groupText'

const TABS = ['overview', 'rules', 'cases', 'spin', 'spend', 'hall'] as const
type Tab = (typeof TABS)[number]

/** What each tab reads onchain, beyond the fund and your membership. */
const PARTS: Record<Tab, FundParts> = {
  overview: {},
  rules: { rules: true, proposals: 20 },
  cases: { rules: true, cases: 30 },
  spin: { cases: 30 },
  spend: { spends: 20 },
  hall: {},
}

interface Props {
  id: number
  wallet: GroupWallet
  events: GroupEvents
  onBack: () => void
}

/** One fund with its tabs: overview, rules, violations, wheel, spending and the hall of fame and shame. */
export function GroupFundDetail({ id, wallet, events, onBack }: Props) {
  const { t } = useI18n()
  const fundId = BigInt(id)
  const [tab, setTab] = useState<Tab>('overview')
  // Only the open tab reads its own lists from the chain; the others are read when you open them (and stay cached).
  const data = useGroupFund(fundId, PARTS[tab])
  const texts = fundTexts(events.events, id, wallet.address)
  const fund = data.fund
  const queryClient = useQueryClient()

  return (
    <div className="space-y-4">
      <button type="button" onClick={onBack} className="inline-flex min-h-[44px] items-center gap-1 pr-2 text-sm font-semibold" style={{ color: 'var(--link)' }}>
        <ArrowLeft className="size-4" aria-hidden /> {t('gf.back')}
      </button>
      <header className="card p-4 sm:p-5">
        <h2 className="display break-words text-xl font-bold">{texts.name || `#${id}`}</h2>
        <p className="mt-1 flex flex-wrap items-center gap-2 text-sm" style={{ color: 'var(--muted)' }}>
          {fund ? t('gf.card.members', { n: Number(fund.memberCount), max: Number(fund.maxMembers) }) : t('gf.loading')}
          {fund?.status === FUND_STATUS.Closed && (
            <span className="rounded-full px-2 py-0.5 text-xs font-bold" style={{ background: 'var(--surface-muted)', color: 'var(--pending)' }}>
              {t('gf.closedChip')}
            </span>
          )}
        </p>
      </header>

      <div className="-mx-1 overflow-x-auto px-1" role="tablist" aria-label={texts.name || `#${id}`}>
        <div className="flex min-w-max gap-1.5">
          {TABS.map((k) => (
            <button
              key={k}
              type="button"
              role="tab"
              id={`gf-tab-${k}`}
              aria-selected={tab === k}
              aria-controls="gf-panel"
              onClick={() => setTab(k)}
              className="min-h-[44px] whitespace-nowrap rounded-xl px-4 text-sm font-semibold"
              style={{ background: tab === k ? 'var(--accent)' : 'var(--surface)', color: tab === k ? 'var(--on-accent)' : 'var(--ink-2)', border: '1px solid var(--border)' }}
            >
              {t(`gf.tab.${k}` as MessageKey)}
            </button>
          ))}
        </div>
      </div>

      <div id="gf-panel" role="tabpanel" aria-labelledby={`gf-tab-${tab}`}>
        {data.isLoading || !fund || data.partsLoading ? (
          <div className="card h-40 animate-pulse" aria-busy="true">
            <span className="sr-only">{t('gf.loading')}</span>
          </div>
        ) : data.partsFailed ? (
          <div className="card p-5 text-sm" role="alert" style={{ color: 'var(--ink-2)' }}>
            <p>{t('gf.loadError')}</p>
            <button type="button" className="btn-primary mt-3 min-h-[44px] px-4" onClick={() => void queryClient.invalidateQueries()}>
              {t('gf.retry')}
            </button>
          </div>
        ) : (
          <>
            {tab === 'overview' && <GroupOverview fundId={fundId} data={data} wallet={wallet} texts={texts} />}
            {tab === 'rules' && <GroupRules fundId={fundId} data={data} wallet={wallet} texts={texts} />}
            {tab === 'cases' && <GroupCases fundId={fundId} data={data} wallet={wallet} texts={texts} onGoSpin={() => setTab('spin')} />}
            {tab === 'spin' && <GroupSpin fundId={fundId} data={data} wallet={wallet} texts={texts} />}
            {tab === 'spend' && <GroupSpend fundId={fundId} data={data} wallet={wallet} texts={texts} />}
            {tab === 'hall' && <GroupHall fundId={id} me={wallet.address} data={data} texts={texts} events={events} />}
          </>
        )}
      </div>
    </div>
  )
}
