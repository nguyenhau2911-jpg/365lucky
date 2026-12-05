import { BadgeCheck, Crown, Skull } from 'lucide-react'
import { FriendlyTime } from '@/components/FriendlyTime'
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

  return (
    <div className="space-y-5">
      {demo && (
        <p role="note" className="text-xs font-semibold" style={{ color: 'var(--pending)' }}>
          {t('gi.demoBanner')}
        </p>
      )}
      {empty ? (
        <section className="card p-5 sm:p-6">
          <h3 className="label">{t('gf.h.title')}</h3>
          <p className="mt-3 text-sm" style={{ color: 'var(--muted)' }}>
            {events.scanning && events.events.length === 0 ? t('gf.h.loading') : t('gf.h.empty')}
          </p>
          {hall.goldList.length > 0 && <GoldList members={hall.goldList} title={t('gf.h.gold')} resolve={resolve} />}
        </section>
      ) : (
        <>
          {hall.blacklist[0] && hall.kingRule !== undefined && (
            <section className="card flex items-center gap-3 p-5" aria-label={t('gf.h.title')}>
              <Crown className="size-8 shrink-0" style={{ color: 'var(--accent)' }} aria-hidden />
              <p className="display text-lg font-bold">{t('gf.h.king', { rule: ruleName(hall.kingRule), who: nameOf(resolve(hall.blacklist[0].member)) })}</p>
            </section>
          )}

          <section className="card p-5 sm:p-6" aria-label={t('gf.h.black')}>
            <h3 className="label flex items-center gap-2">
              <Skull className="size-4" style={{ color: 'var(--danger)' }} aria-hidden /> {t('gf.h.black')}
            </h3>
            <ol className="mt-3 space-y-2" role="list">
              {hall.blacklist.map((m, i) => (
                <li key={m.member} className="inner flex items-center justify-between gap-3 p-3">
                  <span className="flex items-center gap-2 font-semibold">
                    <span className="grid size-7 place-items-center rounded-full text-xs font-bold" style={{ background: 'var(--surface-muted)' }}>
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

          <section className="card p-5 sm:p-6" aria-label={t('gf.h.gold')}>
            {hall.goldList.length > 0 ? (
              <GoldList members={hall.goldList} title={t('gf.h.gold')} resolve={resolve} />
            ) : (
              <p className="text-sm" style={{ color: 'var(--muted)' }}>
                {t('gf.h.noGold')}
              </p>
            )}
          </section>

          <section className="card p-5 sm:p-6" aria-label={t('gf.h.perRule')}>
            <h3 className="label">{t('gf.h.perRule')}</h3>
            <ul className="mt-3 space-y-2" role="list">
              {hall.perRule.map((r) => (
                <li key={r.ruleId} className="inner flex items-center justify-between gap-3 p-3 text-sm">
                  <span className="font-semibold">{ruleName(r.ruleId)}</span>
                  <span className="tabular-nums" style={{ color: 'var(--ink-2)' }}>
                    {t('gf.h.fines', { n: r.count, amount: money.both(r.total) })}
                  </span>
                </li>
              ))}
            </ul>
          </section>

          <section className="card p-5 sm:p-6" aria-label={t('gf.h.history')}>
            <h3 className="label">{t('gf.h.history')}</h3>
            <ul className="mt-3 space-y-2" role="list">
              {hall.history.map((r) => (
                <li key={`${r.caseId}-${r.ts}`} className="inner p-3 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold">
                      <MemberIdentity view={resolve(r.accused)} size={28} /> · {ruleName(r.ruleId)}
                    </span>
                    <span className="font-bold tabular-nums" style={{ color: r.waived ? 'var(--paid)' : 'var(--danger)' }}>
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
                </li>
              ))}
            </ul>
          </section>
        </>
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
