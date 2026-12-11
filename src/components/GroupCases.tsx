import { useState } from 'react'
import { AlertTriangle, BadgeCheck, CircleHelp, Flag, Gavel, Info, Loader2, XCircle, type LucideIcon } from 'lucide-react'
import { FriendlyTime } from '@/components/FriendlyTime'
import { GroupBallot } from '@/components/GroupBallot'
import { GroupEmpty, GroupTitle } from '@/components/GroupUi'
import { MemberIdentity } from '@/components/MemberIdentity'
import { useGroupIdentities } from '@/hooks/useGroupIdentity'
import { useMoney } from '@/hooks/useMoney'
import type { GroupFundData, GroupWallet } from '@/hooks/useGroupFund'
import { useI18n } from '@/i18n'
import type { MessageKey } from '@/i18n/en'
import { byteLength, CASE_STATUS, FUND_STATUS, MAX_TEXT_BYTES, VOTE_KIND } from '@/lib/groupFund'
import type { FundTexts } from '@/lib/groupText'

const STATUS: Record<number, { Icon: LucideIcon; color: string }> = {
  [CASE_STATUS.Voting]: { Icon: Gavel, color: 'var(--pending)' },
  [CASE_STATUS.Confirmed]: { Icon: AlertTriangle, color: 'var(--danger)' },
  [CASE_STATUS.Rejected]: { Icon: XCircle, color: 'var(--muted)' },
  [CASE_STATUS.Spinning]: { Icon: Loader2, color: 'var(--today)' },
  [CASE_STATUS.Fined]: { Icon: BadgeCheck, color: 'var(--paid)' },
}

interface Props {
  fundId: bigint
  data: GroupFundData
  wallet: GroupWallet
  texts: FundTexts
  onGoSpin: () => void
}

const field = 'inner mt-1 min-h-[48px] w-full bg-transparent px-3 text-base outline-none'

/** Report a violation, vote on reports, confess, and follow each case from voting to the wheel. */
export function GroupCases({ fundId, data, wallet, texts, onGoSpin }: Props) {
  const { t } = useI18n()
  const money = useMoney()
  const fund = data.fund
  const me = wallet.address?.toLowerCase()
  const { resolve } = useGroupIdentities(Number(fundId), wallet.address)
  const [accused, setAccused] = useState('')
  const [ruleId, setRuleId] = useState('')
  const [note, setNote] = useState('')
  const [touched, setTouched] = useState(false)
  if (!fund) return null

  const open = fund.status === FUND_STATUS.Open
  const others = fund.members.filter((m) => m.toLowerCase() !== me)
  const rules = data.rules.map((r, i) => ({ r, i })).filter((x) => x.r?.active)
  const pickedAccused = others.some((m) => m === accused) ? accused : (others[0] ?? '')
  const pickedRule = rules.some((x) => String(x.i) === ruleId) ? ruleId : String(rules[0]?.i ?? '')
  const noteLen = byteLength(note.trim())
  const bad = !pickedAccused || pickedRule === '' || noteLen < 1 || noteLen > MAX_TEXT_BYTES

  const submit = async () => {
    setTouched(true)
    if (bad) return
    const ok = await wallet.report(fundId, pickedAccused as `0x${string}`, BigInt(pickedRule), note)
    if (ok) {
      setNote('')
      setTouched(false)
    }
  }

  const canReport = data.isMember && open

  const reportCard = canReport && (
    <section className="card sw-o1 space-y-4 p-5 sm:p-6" aria-label={t('gf.k.title')}>
      <GroupTitle icon={Flag}>{t('gf.k.title')}</GroupTitle>
      {others.length === 0 ? (
        <p className="text-sm" style={{ color: 'var(--muted)' }}>
          {t('gf.k.noOthers')}
        </p>
      ) : (
        <>
          <div className="grid gap-3">
            <label className="block">
              <span className="label">{t('gf.k.accused')}</span>
              <select value={pickedAccused} onChange={(e) => setAccused(e.target.value)} className={`${field} font-mono text-sm`} style={{ color: 'var(--ink)' }}>
                {others.map((m) => (
                  <option key={m} value={m}>
                    {m.slice(0, 6)}...{m.slice(-4)}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="label">{t('gf.k.rule')}</span>
              <select value={pickedRule} onChange={(e) => setRuleId(e.target.value)} className={field} style={{ color: 'var(--ink)' }}>
                {rules.map(({ i }) => (
                  <option key={i} value={i}>
                    {texts.rules.get(i)?.name ?? `#${i}`}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label className="block">
            <span className="label">{t('gf.k.note')}</span>
            <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} placeholder={t('gf.k.notePh')} className={`${field} py-2 text-sm`} style={{ color: 'var(--ink)' }} />
            <span className="mt-1 block text-right text-xs tabular-nums" style={{ color: noteLen > MAX_TEXT_BYTES ? 'var(--danger)' : 'var(--subtle)' }}>
              {noteLen}/{MAX_TEXT_BYTES}
            </span>
          </label>
          <p className="flex items-start gap-2 text-xs" style={{ color: 'var(--subtle)' }}>
            <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden /> {t('gf.k.cooldown')}
          </p>
          {touched && bad && (
            <p role="alert" className="rounded-xl p-3 text-sm" style={{ color: 'var(--danger)', background: 'var(--danger-bg)' }}>
              {noteLen < 1 ? t('gf.k.err.note') : t('gf.k.err.pick')}
            </p>
          )}
          <button type="button" className="btn-primary" disabled={wallet.busy} onClick={() => void submit()}>
            {t('gf.k.submit')}
          </button>
        </>
      )}
    </section>
  )

  const list = (
    <section className="card sw-o2 p-5 sm:p-6" aria-label={t('gf.k.list')}>
      <GroupTitle icon={Gavel} aside={<span className="chip tabular-nums">{t('gf.k.counts', { n: data.totals.cases })}</span>}>
        {t('gf.k.list')}
      </GroupTitle>
      {data.cases.length === 0 ? (
        <div className="mt-4">
          <GroupEmpty icon={Gavel}>{t('gf.k.empty')}</GroupEmpty>
        </div>
      ) : (
        <ul className="mt-4 space-y-3" role="list">
          {data.cases.map(({ id, view }) => {
            if (!view) return null
            const { Icon, color } = STATUS[view.status] ?? STATUS[0]
            const voting = view.status === CASE_STATUS.Voting
            const isAccused = view.accused.toLowerCase() === me
            const reportedAt = texts.caseTimes.get(id)?.reported
            return (
              <li key={id} className="inner p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-bold" style={{ color, background: 'var(--surface-muted)', border: `1px solid ${color}` }}>
                    <Icon className={`size-3.5 ${view.status === CASE_STATUS.Spinning ? 'animate-spin' : ''}`} aria-hidden /> {t(`gf.k.s.${view.status}` as MessageKey)}
                  </span>
                  <span className="text-xs tabular-nums" style={{ color: 'var(--muted)' }}>
                    #{id}
                    {reportedAt ? (
                      <>
                        {' · '}
                        {t('gf.k.reported')} <FriendlyTime at={reportedAt * 1000} />
                      </>
                    ) : null}
                  </span>
                </div>
                <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-semibold">
                  <MemberIdentity view={resolve(view.accused)} size={32} />
                  <span style={{ color: 'var(--ink-2)' }}>· {texts.rules.get(Number(view.ruleId))?.name ?? `#${view.ruleId}`}</span>
                </p>
                {texts.notes.get(id) && (
                  <p className="mt-2 break-words rounded-xl p-3 text-sm" style={{ color: 'var(--ink-2)', background: 'var(--surface-muted)' }}>
                    “{texts.notes.get(id)}”
                  </p>
                )}
                <p className="mt-2 flex flex-wrap items-center gap-x-2 text-xs" style={{ color: 'var(--subtle)' }}>
                  {t('gf.k.by')} <MemberIdentity view={resolve(view.reporter)} size={20} />
                </p>
                {view.status === CASE_STATUS.Fined && (
                  <p className="mt-2 text-sm font-bold tabular-nums" style={{ color: view.fine === 0n ? 'var(--paid)' : 'var(--danger)' }}>
                    {view.fine === 0n ? t('gf.k.waived') : t('gf.k.fined', { amount: money.both(view.fine) })}
                  </p>
                )}
                {voting && (
                  <>
                    <GroupBallot
                      ballot={view.ballot}
                      open
                      canVote={data.isMember && open && !isAccused}
                      voted={texts.votedCases.has(id)}
                      busy={wallet.busy}
                      onYes={() => void wallet.voteCase(fundId, BigInt(id), true)}
                      onNo={() => void wallet.voteCase(fundId, BigInt(id), false)}
                      onClose={() => void wallet.closeExpired(fundId, VOTE_KIND.Case, BigInt(id))}
                    />
                    {isAccused && open && (
                      <button type="button" className="btn-ghost mt-2 inline-flex items-center gap-1.5" disabled={wallet.busy} onClick={() => void wallet.confess(fundId, BigInt(id))}>
                        <CircleHelp className="size-4" aria-hidden /> {t('gf.k.confess')}
                      </button>
                    )}
                  </>
                )}
                {(view.status === CASE_STATUS.Confirmed || view.status === CASE_STATUS.Spinning) && (
                  <button type="button" className="btn-primary mt-3 !w-auto px-5" onClick={onGoSpin}>
                    {t('gf.k.toSpin')}
                  </button>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )

  if (!canReport) return list
  return (
    <div className="sw-grid">
      <div className="sw-col sw-left">{list}</div>
      <div className="sw-col sw-right">{reportCard}</div>
    </div>
  )
}
