import { BadgeCheck, Crown, Gavel, Loader2, ReceiptText, RefreshCw, Scale, Skull, Trophy } from 'lucide-react'
import { FriendlyTime } from '@/components/FriendlyTime'
import { GroupEmpty, GroupTitle } from '@/components/GroupUi'
import { MemberIdentity } from '@/components/MemberIdentity'
import type { GroupEvents } from '@/hooks/useGroupEvents'
import { useGroupIdentities } from '@/hooks/useGroupIdentity'
import type { GroupFundData } from '@/hooks/useGroupFund'
import { useMoney } from '@/hooks/useMoney'
import { useNow } from '@/hooks/useNow'
import { useI18n } from '@/i18n'
import { buildHall } from '@/lib/groupFund'
import { DEMO_MEMBERS, DEMO_RULE_NAMES, demoFines, type MemberView } from '@/lib/groupProfiles'
import type { FundTexts } from '@/lib/groupText'

interface Props {
  fundId: number
  /** Your wallet address, to show your own name. */
  me: string | undefined
  data: GroupFundData
  texts: FundTexts
  events: GroupEvents
}

const short = (a: string) => `${a.slice(0, 6)}...${a.slice(-4)}`

/** Who was fined the most, who never was, fines per rule and every wheel result. */
export function GroupHall({ fundId, me, data, texts, events }: Props) {
  const { t } = useI18n()
  const money = useMoney()
  const now = useNow(60)
  const { resolve, demo } = useGroupIdentities(fundId, me)
  const fund = data.fund
  if (!fund) return null
  // With the simulated members switched on, their made-up fines are added so the rankings can be tried.
  const records = demo ? [...texts.fines, ...demoFines(fundId, now)] : texts.fines
  const everyone = demo ? [...fund.members, ...DEMO_MEMBERS.map((d) => d.address)] : fund.members
  const hall = buildHall(records, everyone)
  const ruleName = (id: number) => DEMO_RULE_NAMES[id] ?? texts.rules.get(id)?.name ?? `#${id}`
  const nameOf = (view: MemberView) => view.identity?.name ?? short(view.address)
  const empty = hall.history.length === 0
  // When the history could not be read and nothing is cached, the page must not claim that nobody was ever fined.
  const unreadable = Boolean(events.error) && events.events.length === 0

  return (
    <div className="space-y-5">
      {demo && (
        <p role="note" className="text-xs font-semibold" style={{ color: 'var(--pending)' }}>
          {t('gi.demoBanner')}
        </p>
      )}
      {events.error && (
        <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl p-3 text-sm" style={{ color: 'var(--danger)', background: 'var(--danger-bg)' }}>
          <span className="min-w-0 flex-1">{t('sv.h.error')}</span>
          <button type="button" className="btn-ghost inline-flex items-center gap-1" onClick={() => void events.refresh()}>
            <RefreshCw className="size-4" aria-hidden /> {t('sv.h.retry')}
          </button>
        </div>
      )}
      {events.scanning && events.progress && events.progress.total > 0 && (
        <div role="status" className="card p-4">
          <p className="flex items-center gap-2 text-sm" style={{ color: 'var(--muted)' }}>
            <Loader2 className="size-4 animate-spin" aria-hidden /> {t('sv.h.loading', { done: events.progress.done.toLocaleString(), total: events.progress.total.toLocaleString() })}
          </p>
          <div className="sw-track mt-2" aria-hidden>
            <div className="sw-fill" style={{ width: `${Math.min(100, (events.progress.done / events.progress.total) * 100)}%` }} />
          </div>
        </div>
      )}
      {unreadable ? null : empty ? (
        <section className="card space-y-4 p-5 sm:p-6">
          <GroupTitle icon={Trophy}>{t('gf.h.title')}</GroupTitle>
          {events.scanning && events.events.length === 0 ? (
            <ul className="space-y-3" aria-hidden>
              {[0, 1, 2].map((i) => (
                <li key={i} className="inner h-16 motion-safe:animate-pulse" style={{ opacity: 1 - i * 0.22 }} />
              ))}
            </ul>
          ) : (
            <GroupEmpty icon={ReceiptText}>{t('gf.h.empty')}</GroupEmpty>
          )}
          {events.scanning && events.events.length === 0 && <p className="text-sm" style={{ color: 'var(--muted)' }}>{t('gf.h.loading')}</p>}
          {hall.goldList.length > 0 && <GoldList members={hall.goldList} title={t('gf.h.gold')} resolve={resolve} />}
        </section>
      ) : (
        <div className="sw-grid">
          <div className="sw-col sw-left">
            <section className="card sw-o5 p-5 sm:p-6" aria-label={t('gf.h.history')}>
              <GroupTitle icon={ReceiptText} aside={<span className="chip tabular-nums">{hall.history.length}</span>}>
                {t('gf.h.history')}
              </GroupTitle>
              <ul className="sw-timeline mt-4 space-y-3" role="list">
                {hall.history.map((r) => {
                  const color = r.waived ? 'var(--paid)' : 'var(--danger)'
                  const Icon = r.waived ? BadgeCheck : Gavel
                  return (
                    <li key={`${r.caseId}-${r.ts}`} className="inner flex items-start gap-3 p-3">
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-full" style={{ color, background: `color-mix(in srgb, ${color} 16%, transparent)`, border: `1px solid color-mix(in srgb, ${color} 45%, transparent)` }}>
                        <Icon className="size-4" aria-hidden />
                      </span>
                      <div className="min-w-0 flex-1 text-sm">
                        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                          <span className="min-w-0 font-semibold">
                            <MemberIdentity view={resolve(r.accused)} size={28} /> · {ruleName(r.ruleId)}
                          </span>
                          <span className="font-bold tabular-nums" style={{ color }}>
                            {r.waived ? t('gf.k.waived') : money.both(r.fine)}
                          </span>
                        </div>
                        {r.reason && (
                          <p className="mt-1 break-words" style={{ color: 'var(--ink-2)' }}>
                            “{r.reason}”
                          </p>
                        )}
                        <p className="mt-1 text-xs" style={{ color: 'var(--subtle)' }}>
                          <FriendlyTime at={r.ts * 1000} />
                        </p>
                      </div>
                    </li>
                  )
                })}
              </ul>
            </section>
          </div>

          <div className="sw-col sw-right">
            {hall.blacklist[0] && hall.kingRule !== undefined && (
              <section className="card-hero sw-o1 flex items-center gap-3 p-5" aria-label={t('gf.h.title')}>
                <Crown className="size-8 shrink-0" style={{ color: 'var(--accent)' }} aria-hidden />
                <p className="display text-lg font-bold">{t('gf.h.king', { rule: ruleName(hall.kingRule), who: nameOf(resolve(hall.blacklist[0].member)) })}</p>
              </section>
            )}

            <section className="card sw-o2 p-5 sm:p-6" aria-label={t('gf.h.black')}>
              <GroupTitle icon={Skull} color="var(--danger)">
                {t('gf.h.black')}
              </GroupTitle>
              <ol className="mt-3 space-y-2" role="list">
                {hall.blacklist.map((m, i) => (
                  <li key={m.member} className="inner flex flex-wrap items-center justify-between gap-x-3 gap-y-1 p-3">
                    <span className="flex items-center gap-2 font-semibold">
                      <span className="grid size-7 place-items-center rounded-full text-xs font-bold tabular-nums" style={{ background: 'var(--surface-muted)' }}>
                        {i + 1}
                      </span>
                      <MemberIdentity view={resolve(m.member)} size={32} />
                    </span>
                    <span className="text-sm tabular-nums" style={{ color: 'var(--danger)' }}>
                      {t('gf.h.fines', { n: m.fines, amount: money.both(m.total) })}
                    </span>
                  </li>
                ))}
              </ol>
            </section>

            <section className="card sw-o3 p-5 sm:p-6" aria-label={t('gf.h.gold')}>
              {hall.goldList.length > 0 ? (
                <GoldList members={hall.goldList} title={t('gf.h.gold')} resolve={resolve} />
              ) : (
                <p className="text-sm" style={{ color: 'var(--muted)' }}>
                  {t('gf.h.noGold')}
                </p>
              )}
            </section>

            <section className="card sw-o4 p-5 sm:p-6" aria-label={t('gf.h.perRule')}>
              <GroupTitle icon={Scale}>{t('gf.h.perRule')}</GroupTitle>
              <ul className="mt-3 space-y-2" role="list">
                {hall.perRule.map((r) => (
                  <li key={r.ruleId} className="inner flex flex-wrap items-center justify-between gap-x-3 gap-y-1 p-3 text-sm">
                    <span className="font-semibold">{ruleName(r.ruleId)}</span>
                    <span className="tabular-nums" style={{ color: 'var(--ink-2)' }}>
                      {t('gf.h.fines', { n: r.count, amount: money.both(r.total) })}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </div>
      )}
    </div>
  )
}

function GoldList({ members, title, resolve }: { members: string[]; title: string; resolve: (address: string) => MemberView }) {
  return (
    <div className="mt-3">
      <h3 className="label flex items-center gap-2">
        <BadgeCheck className="size-4" style={{ color: 'var(--paid)' }} aria-hidden /> {title}
      </h3>
      <ul className="mt-2 flex flex-wrap gap-2" role="list">
        {members.map((m) => (
          <li key={m} className="inner flex items-center gap-1.5 px-3 py-2 text-sm font-semibold">
            <BadgeCheck className="size-4" style={{ color: 'var(--paid)' }} aria-hidden /> <MemberIdentity view={resolve(m)} size={28} />
          </li>
        ))}
      </ul>
    </div>
  )
}
