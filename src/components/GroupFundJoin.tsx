import { useState } from 'react'
import { AlertTriangle, ArrowLeft, CheckCircle2, Gavel, Info, Lock, Scale, Target, Users, Wallet } from 'lucide-react'
import { AmountField } from '@/components/AmountField'
import { GroupStat, GroupStep, GroupTitle } from '@/components/GroupUi'
import { IdentityChoice } from '@/components/IdentityChoice'
import type { GroupEvents } from '@/hooks/useGroupEvents'
import { useGroupFund, type GroupWallet } from '@/hooks/useGroupFund'
import { saveGroupChoice } from '@/hooks/useGroupIdentity'
import { useProfile } from '@/hooks/useProfile'
import { useMoney } from '@/hooks/useMoney'
import { useI18n } from '@/i18n'
import { FUND_STATUS, inviteHashOf } from '@/lib/groupFund'
import { DEFAULT_DRAFT, draftToChoice, type ChoiceDraft } from '@/lib/groupProfiles'
import type { NameError } from '@/lib/profile'
import { fundTexts } from '@/lib/groupText'
import { amountTextToRaw } from '@/lib/sharedVault'

interface Props {
  fundId: number
  /** Invite code from the link, if any. */
  code?: `0x${string}`
  wallet: GroupWallet
  events: GroupEvents
  onBack: () => void
  onJoined: () => void
}

/** The join screen: read every rule, tick "I agree" (recorded onchain with the rules fingerprint), deposit, join. */
export function GroupFundJoin({ fundId, code, wallet, events, onBack, onJoined }: Props) {
  const { t } = useI18n()
  const money = useMoney()
  const data = useGroupFund(BigInt(fundId), { rules: true })
  const texts = fundTexts(events.events, fundId, wallet.address)
  const [agree, setAgree] = useState(false)
  const [depositText, setDepositText] = useState('')
  const [codeText, setCodeText] = useState('')
  const [touched, setTouched] = useState(false)
  // What to show in the group: the wallet address only, until you agree to more.
  const { profile } = useProfile(wallet.address)
  const [identity, setIdentity] = useState<ChoiceDraft>(DEFAULT_DRAFT)
  const [identityError, setIdentityError] = useState<NameError | 'noProfile' | null>(null)

  const fund = data.fund
  const unit = money.showVnd ? 'VND' : 'USDC'
  const typedCode = (code ?? (codeText.trim() as `0x${string}`)) || undefined
  const codeOk = typedCode !== undefined && fund !== undefined && fund.inviteHash !== '0x0000000000000000000000000000000000000000000000000000000000000000' && inviteHashOf(typedCode) === fund.inviteHash
  const canEnter = texts.invited || codeOk
  const depositRaw = depositText === '' ? 0n : amountTextToRaw(depositText, unit, money.rate, 'up')
  const minDeposit = fund?.minDeposit ?? 0n
  const balance = wallet.walletBalance ?? 0n

  const back = (
    <button type="button" onClick={onBack} className="inline-flex min-h-[44px] items-center gap-1 pr-2 text-sm font-semibold" style={{ color: 'var(--link)' }}>
      <ArrowLeft className="size-4" aria-hidden /> {t('gf.back')}
    </button>
  )
  if (data.isLoading || !fund) {
    return (
      <section className="card space-y-3 p-5" aria-busy="true">
        {back}
        <div className="h-8 w-2/3 animate-pulse rounded-lg" style={{ background: 'var(--surface-muted)' }} />
        <p className="sr-only">{t('gf.loading')}</p>
      </section>
    )
  }
  const notice = data.isMember ? t('gf.j.already') : fund.status === FUND_STATUS.Closed ? t('gf.j.closed') : Number(fund.memberCount) >= Number(fund.maxMembers) ? t('gf.j.full') : null

  let error: string | null = null
  if (!agree) error = t('gf.j.agree')
  else if (depositRaw === null || depositRaw < minDeposit || depositRaw > balance) error = t('gf.c.err.deposit')

  const submit = async () => {
    setTouched(true)
    const picked = draftToChoice(identity, profile)
    setIdentityError(picked.ok ? null : picked.error)
    if (!picked.ok || error || depositRaw === null) return
    if (depositRaw > 0n && (wallet.allowance ?? 0n) < depositRaw && !(await wallet.approveUsdc(depositRaw))) return
    const ok = typedCode && codeOk && !texts.invited ? await wallet.joinWithCode(BigInt(fundId), typedCode, fund.rulesHash, depositRaw) : await wallet.join(BigInt(fundId), fund.rulesHash, depositRaw)
    if (ok) {
      if (wallet.address) saveGroupChoice(wallet.address, fundId, picked.choice)
      onJoined()
    }
  }

  const total = BigInt(fund.pool) + BigInt(fund.totalDeposits)
  const activeRules = data.rules.map((r, i) => ({ r, i })).filter((x) => x.r && x.r.active)
  const open = fund.status === FUND_STATUS.Open
  const full = Number(fund.memberCount) >= Number(fund.maxMembers)
  const chip = !open ? { cls: 'chip', Icon: Lock, text: t('gf.closedChip') } : full ? { cls: 'chip', Icon: Users, text: t('gf.j.fullChip') } : { cls: 'chip chip-mint', Icon: CheckCircle2, text: t('gf.st.open') }
  const typed = typedCode !== undefined
  const access = texts.invited ? t('gf.j.invited') : codeOk ? t('gf.j.codeOk') : typed ? t('gf.j.codeBad') : null

  return (
    <div className="space-y-5">
      <div>
        {back}
        <h2 className="display flex items-center gap-2 text-2xl font-bold">
          <Users className="size-6 shrink-0" style={{ color: 'var(--accent)' }} aria-hidden /> <span className="min-w-0 break-words">{t('gf.j.title')}</span>
        </h2>
      </div>

      <div className="sw-grid">
        <div className="sw-col sw-left">
          <section className="card-hero sw-o1 p-5 sm:p-6" aria-label={t('gf.j.about')}>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="label">{t('gf.j.about')}</p>
                <h3 className="display mt-1 break-words text-2xl font-bold">{texts.name || `#${fundId}`}</h3>
                <p className="text-xs tabular-nums" style={{ color: 'var(--subtle)' }}>
                  {t('gf.card.id', { id: String(fundId) })}
                </p>
              </div>
              <span className={`${chip.cls} shrink-0`}>
                <chip.Icon className="size-3.5" aria-hidden />
                {chip.text}
              </span>
            </div>
            <div className="mt-5 grid grid-cols-2 gap-2 sm:gap-3">
              <GroupStat icon={Users} label={t('gf.o.members')} value={t('gf.card.members', { n: Number(fund.memberCount), max: Number(fund.maxMembers) })} />
              <GroupStat icon={Wallet} label={t('gf.card.total')} value={money.both(total)} />
              <GroupStat icon={Target} label={t('gf.o.goal', { name: texts.goalName || '-' })} value={money.both(BigInt(fund.goalAmount))} className="col-span-2" />
              <GroupStat icon={Wallet} label={t('gf.j.minLabel')} value={money.both(minDeposit)} />
              <GroupStat icon={Gavel} label={t('gf.j.capLabel')} value={money.both(fund.fineCap)} />
            </div>
          </section>

          {!notice && (
            <section className="card sw-o3 p-5 sm:p-6" aria-label={t('gf.j.rules')}>
              <GroupTitle icon={Scale} aside={<span className="chip">{t('gf.j.rulesCount', { n: activeRules.length })}</span>}>
                {t('gf.j.rules')}
              </GroupTitle>
              <ul className="mt-3 space-y-2" role="list">
                {activeRules.map(({ r, i }) => (
                  <li key={i} className="inner p-3">
                    <p className="font-semibold">{texts.rules.get(i)?.name ?? `#${i}`}</p>
                    <p className="text-sm" style={{ color: 'var(--ink-2)' }}>
                      {texts.rules.get(i)?.description}
                    </p>
                    <p className="mt-1 text-xs tabular-nums" style={{ color: 'var(--muted)' }}>
                      {t('gf.j.range', { min: money.both(r!.minFine), max: money.both(r!.maxFine) })}
                    </p>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <div className="sw-col sw-right sw-stretch">
          {notice ? (
            <section className="card sw-o2 p-5 sm:p-6">
              <p role="note" className="flex items-start gap-2 text-sm font-semibold" style={{ color: 'var(--pending)' }}>
                <Info className="mt-0.5 size-4 shrink-0" aria-hidden /> {notice}
              </p>
            </section>
          ) : (
            <section className="card sw-o2 sw-sticky space-y-5 p-5 sm:p-6" aria-label={t('gf.j.button')}>
              <div className="space-y-3">
                <GroupStep n={1} title={t('gf.j.step1')} />
                {canEnter ? (
                  <p className="inner flex items-start gap-2 p-3 text-sm font-semibold" style={{ color: 'var(--paid)' }}>
                    <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden /> {access ?? t('gf.j.codeOk')}
                  </p>
                ) : (
                  <div>
                    <p role="note" className="flex items-start gap-2 text-sm" style={{ color: 'var(--pending)' }}>
                      <Info className="mt-0.5 size-4 shrink-0" aria-hidden /> {t('gf.j.notInvited')}
                    </p>
                    <label className="mt-2 block">
                      <span className="label">{t('gf.j.code')}</span>
                      <input value={codeText} onChange={(e) => setCodeText(e.target.value)} placeholder="0x..." spellCheck={false} className="inner mt-1 min-h-[48px] w-full bg-transparent px-3 font-mono text-sm outline-none" style={{ color: 'var(--ink)' }} />
                    </label>
                    {access && (
                      <p role="alert" className="mt-2 text-sm" style={{ color: 'var(--danger)' }}>
                        {access}
                      </p>
                    )}
                  </div>
                )}
              </div>

              {canEnter && (
                <>
                  <div className="space-y-3">
                    <GroupStep n={2} title={t('gf.j.step2')} />
                    <IdentityChoice draft={identity} onChange={setIdentity} profile={profile} address={wallet.address} error={identityError} />
                    <AmountField label={t('gf.j.deposit')} value={depositText} onChange={setDepositText} placeholder={minDeposit > 0n ? money.usdc(minDeposit) : '0'} />
                    <p className="chip max-w-full" style={{ whiteSpace: 'normal' }}>
                      <Wallet className="size-3.5 shrink-0" aria-hidden />
                      <span className="min-w-0">
                        {t('gf.c.balance')}
                        <span className="ml-1.5 font-bold tabular-nums" style={{ color: 'var(--ink)' }}>
                          {wallet.walletBalance === undefined ? '...' : money.usdc(balance)}
                        </span>
                      </span>
                    </p>
                  </div>
                  <div className="space-y-3">
                    <GroupStep n={3} title={t('gf.j.step3')} />
                    <label className="inner flex min-h-[48px] items-start gap-3 px-3 py-3 text-sm font-semibold">
                      <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-0.5 size-5 shrink-0" />
                      {t('gf.j.agree')}
                    </label>
                    {touched && error && (
                      <p role="alert" className="flex items-start gap-2 rounded-xl p-3 text-sm" style={{ color: 'var(--danger)', background: 'var(--danger-bg)' }}>
                        <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden /> {error}
                      </p>
                    )}
                    <p className="flex items-start gap-2 text-xs" style={{ color: 'var(--pending)' }}>
                      <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden /> {t('gf.irreversible')}
                    </p>
                    <button type="button" className="btn-primary inline-flex items-center justify-center gap-2" disabled={wallet.busy} onClick={() => void submit()}>
                      <CheckCircle2 className="size-5" aria-hidden /> {t('gf.j.button')}
                    </button>
                  </div>
                </>
              )}
            </section>
          )}
        </div>
      </div>
    </div>
  )
}
