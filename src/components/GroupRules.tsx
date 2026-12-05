import { useState } from 'react'
import { Plus } from 'lucide-react'
import { AmountField } from '@/components/AmountField'
import { GroupBallot } from '@/components/GroupBallot'
import { useMoney } from '@/hooks/useMoney'
import type { GroupFundData, GroupWallet } from '@/hooks/useGroupFund'
import { useI18n } from '@/i18n'
import type { MessageKey } from '@/i18n/en'
import { byteLength, FUND_STATUS, MAX_NAME_BYTES, MAX_TEXT_BYTES, PROPOSAL_STATUS, RULE_KIND, VOTE_KIND } from '@/lib/groupFund'
import type { FundTexts } from '@/lib/groupText'
import { amountTextToRaw } from '@/lib/sharedVault'

interface Props {
  fundId: bigint
  data: GroupFundData
  wallet: GroupWallet
  texts: FundTexts
}

const field = 'inner mt-1 min-h-[48px] w-full bg-transparent px-3 text-base outline-none'

/** The group rules, the proposals to change them and the form to propose a change. */
export function GroupRules({ fundId, data, wallet, texts }: Props) {
  const { t } = useI18n()
  const money = useMoney()
  const unit = money.showVnd ? 'VND' : 'USDC'
  const fund = data.fund
  const [open, setOpen] = useState(false)
  const [kind, setKind] = useState<number>(RULE_KIND.Add)
  const [ruleId, setRuleId] = useState(0)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [min, setMin] = useState('')
  const [max, setMax] = useState('')
  const [touched, setTouched] = useState(false)
  if (!fund) return null

  const active = data.rules.map((r, i) => ({ r, i })).filter((x) => x.r?.active)
  const chosen = active.some((x) => x.i === ruleId) ? ruleId : (active[0]?.i ?? 0)
  const minRaw = amountTextToRaw(min, unit, money.rate, 'up')
  const maxRaw = amountTextToRaw(max, unit, money.rate, 'up')
  const needsText = kind !== RULE_KIND.Remove
  const bad =
    needsText &&
    (byteLength(name.trim()) < 1 || byteLength(name.trim()) > MAX_NAME_BYTES || byteLength(description.trim()) < 1 || byteLength(description.trim()) > MAX_TEXT_BYTES || minRaw === null || maxRaw === null || minRaw > maxRaw || maxRaw > fund.fineCap)
  const canAct = data.isMember && fund.status === FUND_STATUS.Open

  const submit = async () => {
    setTouched(true)
    if (bad) return
    const rule = needsText ? { name: name.trim(), description: description.trim(), minFine: minRaw ?? 0n, maxFine: maxRaw ?? 0n } : { name: '', description: '', minFine: 0n, maxFine: 0n }
    const ok = await wallet.proposeRule(fundId, kind, BigInt(kind === RULE_KIND.Add ? 0 : chosen), rule)
    if (ok) {
      setOpen(false)
      setName('')
      setDescription('')
      setMin('')
      setMax('')
      setTouched(false)
    }
  }

  return (
    <div className="space-y-5">
      <section className="card p-5 sm:p-6" aria-label={t('gf.r.title')}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="label">{t('gf.r.title')}</h3>
          <span className="text-xs" style={{ color: 'var(--muted)' }}>
            {t('gf.r.cap', { amount: money.both(fund.fineCap) })}
          </span>
        </div>
        <ul className="mt-3 space-y-2" role="list">
          {active.map(({ r, i }) => (
            <li key={i} className="inner p-3">
              <p className="font-semibold">{texts.rules.get(i)?.name ?? `#${i}`}</p>
              <p className="text-sm" style={{ color: 'var(--ink-2)' }}>
                {texts.rules.get(i)?.description}
              </p>
              <p className="mt-1 text-xs tabular-nums" style={{ color: 'var(--muted)' }}>
                {t('gf.r.range', { min: money.both(r!.minFine), max: money.both(r!.maxFine) })} · {t('gf.r.stats', { n: Number(r!.timesFined), amount: money.both(r!.totalFined) })}
              </p>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs" style={{ color: 'var(--subtle)' }}>
          {t('gf.r.majority')}
        </p>
      </section>

      <section className="card p-5 sm:p-6" aria-label={t('gf.r.propose')}>
        <div className="flex items-center justify-between gap-2">
          <h3 className="label">{t('gf.r.pending')}</h3>
          {canAct && (
            <button type="button" className="inline-flex min-h-[44px] items-center gap-1 px-2 text-sm font-semibold" style={{ color: 'var(--link)' }} aria-expanded={open} onClick={() => setOpen((v) => !v)}>
              <Plus className="size-4" aria-hidden /> {t('gf.r.propose')}
            </button>
          )}
        </div>

        {open && canAct && (
          <div className="inner mt-3 space-y-3 p-3">
            <div className="grid grid-cols-3 gap-1" role="tablist" aria-label={t('gf.r.propose')}>
              {([0, 1, 2] as const).map((k) => (
                <button key={k} type="button" role="tab" aria-selected={kind === k} onClick={() => setKind(k)} className="min-h-[44px] rounded-xl px-2 text-xs font-semibold sm:text-sm" style={{ background: kind === k ? 'var(--accent)' : 'var(--surface-muted)', color: kind === k ? 'var(--on-accent)' : 'var(--ink-2)' }}>
                  {t(`gf.r.kind.${k}` as MessageKey)}
                </button>
              ))}
            </div>
            {kind !== RULE_KIND.Add && (
              <label className="block">
                <span className="label">{t('gf.r.pickRule')}</span>
                <select value={chosen} onChange={(e) => setRuleId(Number(e.target.value))} className={field} style={{ color: 'var(--ink)' }}>
                  {active.map(({ i }) => (
                    <option key={i} value={i}>
                      {texts.rules.get(i)?.name ?? `#${i}`}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {needsText && (
              <>
                <input value={name} onChange={(e) => setName(e.target.value)} placeholder={t('gf.c.ruleName')} aria-label={t('gf.c.ruleName')} className={`${field} !mt-0 font-semibold`} style={{ color: 'var(--ink)' }} />
                <input value={description} onChange={(e) => setDescription(e.target.value)} placeholder={t('gf.c.ruleDesc')} aria-label={t('gf.c.ruleDesc')} className={`${field} !mt-0 text-sm`} style={{ color: 'var(--ink)' }} />
                <div className="grid gap-3 sm:grid-cols-2">
                  <AmountField label={t('gf.c.ruleMin')} value={min} onChange={setMin} />
                  <AmountField label={t('gf.c.ruleMax')} value={max} onChange={setMax} />
                </div>
              </>
            )}
            {touched && bad && (
              <p role="alert" className="text-sm" style={{ color: 'var(--danger)' }}>
                {t('gf.r.err', { cap: money.both(fund.fineCap) })}
              </p>
            )}
            <button type="button" className="btn-primary" disabled={wallet.busy} onClick={() => void submit()}>
              {t('gf.r.submit')}
            </button>
          </div>
        )}

        {data.proposals.length === 0 ? (
          <p className="mt-3 text-sm" style={{ color: 'var(--muted)' }}>
            {t('gf.r.empty')}
          </p>
        ) : (
          <ul className="mt-3 space-y-3" role="list">
            {data.proposals.map(({ id, view }) => {
              if (!view) return null
              const text = texts.proposals.get(id)
              const pending = view.status === PROPOSAL_STATUS.Pending
              const kindLabel = t(`gf.r.kind.${view.kind}` as MessageKey)
              const ruleName = view.kind === RULE_KIND.Add ? text?.name : texts.rules.get(Number(view.ruleId))?.name
              return (
                <li key={id} className="inner p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-semibold">
                      {kindLabel}: {ruleName ?? `#${view.ruleId}`}
                    </p>
                    <span className="rounded-full px-2.5 py-0.5 text-xs font-bold" style={{ background: 'var(--surface-muted)', color: view.status === PROPOSAL_STATUS.Applied ? 'var(--paid)' : view.status === PROPOSAL_STATUS.Rejected ? 'var(--danger)' : 'var(--pending)' }}>
                      {t(`gf.r.status.${view.status}` as MessageKey)}
                    </span>
                  </div>
                  {view.kind !== RULE_KIND.Remove && (
                    <p className="mt-1 text-sm" style={{ color: 'var(--ink-2)' }}>
                      {text?.description} · {t('gf.r.range', { min: money.both(view.rule.minFine), max: money.both(view.rule.maxFine) })}
                    </p>
                  )}
                  <GroupBallot
                    ballot={view.ballot}
                    open={pending}
                    canVote={canAct}
                    voted={texts.votedRules.has(id)}
                    busy={wallet.busy}
                    onYes={() => void wallet.voteRule(fundId, BigInt(id), true, text?.name ?? '', text?.description ?? '')}
                    onNo={() => void wallet.voteRule(fundId, BigInt(id), false, text?.name ?? '', text?.description ?? '')}
                    onClose={() => void wallet.closeExpired(fundId, VOTE_KIND.Rule, BigInt(id))}
                  />
                </li>
              )
            })}
          </ul>
        )}
      </section>
    </div>
  )
}
