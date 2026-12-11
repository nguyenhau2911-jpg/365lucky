import { useState } from 'react'
import { CheckCircle2, Clock, Gavel, Info, Pencil, Plus, Scale, Trash2, Vote, XCircle } from 'lucide-react'
import { AmountField } from '@/components/AmountField'
import { GroupBallot } from '@/components/GroupBallot'
import { GroupEmpty, GroupTitle } from '@/components/GroupUi'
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

  const STATUS_VIEW = {
    [PROPOSAL_STATUS.Pending]: { Icon: Clock, color: 'var(--pending)' },
    [PROPOSAL_STATUS.Applied]: { Icon: CheckCircle2, color: 'var(--paid)' },
    [PROPOSAL_STATUS.Rejected]: { Icon: XCircle, color: 'var(--danger)' },
  } as const
  const KIND_VIEW = { [RULE_KIND.Add]: Plus, [RULE_KIND.Edit]: Pencil, [RULE_KIND.Remove]: Trash2 } as const

  return (
    <div className="sw-grid">
      <div className="sw-col sw-left">
        <section className="card sw-o1 p-5 sm:p-6" aria-label={t('gf.r.title')}>
          <GroupTitle icon={Scale} aside={<span className="chip">{t('gf.j.rulesCount', { n: active.length })}</span>}>
            {t('gf.r.title')}
          </GroupTitle>
          <p className="chip mt-3 max-w-full" style={{ whiteSpace: 'normal' }}>
            <Gavel className="size-3.5 shrink-0" aria-hidden />
            <span className="min-w-0 tabular-nums">{t('gf.r.cap', { amount: money.both(fund.fineCap) })}</span>
          </p>
          <ul className="mt-4 space-y-3" role="list">
            {active.map(({ r, i }) => (
              <li key={i} className="inner p-4">
                <p className="font-bold">{texts.rules.get(i)?.name ?? `#${i}`}</p>
                <p className="mt-0.5 text-pretty text-sm" style={{ color: 'var(--ink-2)' }}>
                  {texts.rules.get(i)?.description}
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-2 text-xs tabular-nums">
                  <span className="chip chip-gold">{t('gf.r.range', { min: money.both(r!.minFine), max: money.both(r!.maxFine) })}</span>
                  <span style={{ color: 'var(--muted)' }}>{t('gf.r.stats', { n: Number(r!.timesFined), amount: money.both(r!.totalFined) })}</span>
                </div>
              </li>
            ))}
          </ul>
          <p className="mt-4 flex items-start gap-2 text-xs" style={{ color: 'var(--subtle)' }}>
            <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden /> {t('gf.r.majority')}
          </p>
        </section>
      </div>

      <div className="sw-col sw-right">
        <section className="card sw-o2 p-5 sm:p-6" aria-label={t('gf.r.propose')}>
          <GroupTitle
            icon={Vote}
            aside={
              canAct && (
                <button type="button" className="inline-flex min-h-[44px] items-center gap-1 px-2 text-sm font-semibold" style={{ color: 'var(--link)' }} aria-expanded={open} onClick={() => setOpen((v) => !v)}>
                  <Plus className="size-4" aria-hidden /> {t('gf.r.propose')}
                </button>
              )
            }
          >
            {t('gf.r.pending')}
          </GroupTitle>

          {open && canAct && (
            <div className="inner mt-4 space-y-4 p-4">
              <div className="grid grid-cols-3 gap-2" role="tablist" aria-label={t('gf.r.propose')}>
                {([0, 1, 2] as const).map((k) => {
                  const KindIcon = KIND_VIEW[k]
                  return (
                    <button
                      key={k}
                      type="button"
                      role="tab"
                      aria-selected={kind === k}
                      onClick={() => setKind(k)}
                      className="flex min-h-[56px] flex-col items-center justify-center gap-1 rounded-xl px-2 py-1.5 text-center text-xs font-semibold leading-tight"
                      style={{ background: kind === k ? 'var(--accent)' : 'var(--surface-muted)', color: kind === k ? 'var(--on-accent)' : 'var(--ink-2)', border: '1px solid var(--border)' }}
                    >
                      <KindIcon className="size-4 shrink-0" aria-hidden />
                      <span className="min-w-0 break-words">{t(`gf.r.kind.${k}` as MessageKey)}</span>
                    </button>
                  )
                })}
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
                <p role="alert" className="rounded-xl p-3 text-sm" style={{ color: 'var(--danger)', background: 'var(--danger-bg)' }}>
                  {t('gf.r.err', { cap: money.both(fund.fineCap) })}
                </p>
              )}
              <button type="button" className="btn-primary" disabled={wallet.busy} onClick={() => void submit()}>
                {t('gf.r.submit')}
              </button>
            </div>
          )}

          {data.proposals.length === 0 ? (
            <div className="mt-4">
              <GroupEmpty icon={Vote}>{t('gf.r.empty')}</GroupEmpty>
            </div>
          ) : (
            <ul className="mt-4 space-y-3" role="list">
              {data.proposals.map(({ id, view }) => {
                if (!view) return null
                const text = texts.proposals.get(id)
                const pending = view.status === PROPOSAL_STATUS.Pending
                const kindLabel = t(`gf.r.kind.${view.kind}` as MessageKey)
                const ruleName = view.kind === RULE_KIND.Add ? text?.name : texts.rules.get(Number(view.ruleId))?.name
                const { Icon, color } = STATUS_VIEW[view.status as 0 | 1 | 2] ?? STATUS_VIEW[0]
                return (
                  <li key={id} className="inner p-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <p className="min-w-0 break-words font-bold">
                        {kindLabel}: {ruleName ?? `#${view.ruleId}`}
                      </p>
                      <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-bold" style={{ color, background: 'var(--surface-muted)', border: `1px solid ${color}` }}>
                        <Icon className="size-3.5" aria-hidden /> {t(`gf.r.status.${view.status}` as MessageKey)}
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
    </div>
  )
}
