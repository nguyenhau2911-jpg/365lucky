import { useState } from 'react'
import { AlertTriangle, ArrowLeft, CheckCircle2, Info, Users } from 'lucide-react'
import { AmountField } from '@/components/AmountField'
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

  return (
    <section className="card space-y-5 p-5 sm:p-6">
      {back}
      <h2 className="display flex items-center gap-2 text-lg font-bold">
        <Users className="size-5" style={{ color: 'var(--accent)' }} aria-hidden /> {t('gf.j.title')}: {texts.name || `#${fundId}`}
      </h2>
      <p className="text-sm" style={{ color: 'var(--muted)' }}>
        {t('gf.card.members', { n: Number(fund.memberCount), max: Number(fund.maxMembers) })} · {t('gf.j.min', { amount: money.both(minDeposit) })} · {t('gf.j.cap', { amount: money.both(fund.fineCap) })}
      </p>

      {notice ? (
        <p role="note" className="flex items-start gap-2 text-sm font-semibold" style={{ color: 'var(--pending)' }}>
          <Info className="mt-0.5 size-4 shrink-0" aria-hidden /> {notice}
        </p>
      ) : (
        <>
          <div>
            <h3 className="label">{t('gf.j.rules')}</h3>
            <ul className="mt-2 space-y-2" role="list">
              {data.rules.map((r, i) =>
                r && r.active ? (
                  <li key={i} className="inner p-3">
                    <p className="font-semibold">{texts.rules.get(i)?.name ?? `#${i}`}</p>
                    <p className="text-sm" style={{ color: 'var(--ink-2)' }}>
                      {texts.rules.get(i)?.description}
                    </p>
                    <p className="mt-1 text-xs tabular-nums" style={{ color: 'var(--muted)' }}>
                      {t('gf.j.range', { min: money.both(r.minFine), max: money.both(r.maxFine) })}
                    </p>
                  </li>
                ) : null,
              )}
            </ul>
          </div>

          {!canEnter && (
            <div>
              <p role="note" className="flex items-start gap-2 text-sm" style={{ color: 'var(--pending)' }}>
                <Info className="mt-0.5 size-4 shrink-0" aria-hidden /> {t('gf.j.notInvited')}
              </p>
              <label className="mt-2 block">
                <span className="label">{t('gf.j.code')}</span>
                <input value={codeText} onChange={(e) => setCodeText(e.target.value)} placeholder="0x..." spellCheck={false} className="inner mt-1 min-h-[48px] w-full bg-transparent px-3 font-mono text-sm outline-none" style={{ color: 'var(--ink)' }} />
              </label>
            </div>
          )}

          {canEnter && (
            <>
              <IdentityChoice draft={identity} onChange={setIdentity} profile={profile} address={wallet.address} error={identityError} />
              <AmountField label={t('gf.j.deposit')} value={depositText} onChange={setDepositText} placeholder={minDeposit > 0n ? money.usdc(minDeposit) : '0'} />
              <label className="flex min-h-[44px] items-start gap-3 text-sm font-semibold">
                <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-0.5 size-5" />
                {t('gf.j.agree')}
              </label>
              {touched && error && (
                <p role="alert" className="flex items-start gap-2 text-sm" style={{ color: 'var(--danger)' }}>
                  <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden /> {error}
                </p>
              )}
              <p className="flex items-start gap-2 text-xs" style={{ color: 'var(--pending)' }}>
                <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden /> {t('gf.irreversible')}
              </p>
              <button type="button" className="btn-primary inline-flex items-center justify-center gap-2" disabled={wallet.busy} onClick={() => void submit()}>
                <CheckCircle2 className="size-5" aria-hidden /> {t('gf.j.button')}
              </button>
            </>
          )}
        </>
      )}
    </section>
  )
}

