import { useState } from 'react'
import { Ban, CheckCircle2, Clock, HandCoins, Info, Plus, Wallet, XCircle } from 'lucide-react'
import { isAddress } from 'viem'
import { AmountField } from '@/components/AmountField'
import { GroupBallot } from '@/components/GroupBallot'
import { GroupEmpty, GroupTitle } from '@/components/GroupUi'
import { ShortHex } from '@/components/ShortHex'
import { GROUP_ADDRESS } from '@/hooks/useGroupEvents'
import { useMoney } from '@/hooks/useMoney'
import { MASKED, useHideBalance } from '@/lib/prefs'
import type { GroupFundData, GroupWallet } from '@/hooks/useGroupFund'
import { useI18n } from '@/i18n'
import type { MessageKey } from '@/i18n/en'
import { byteLength, FUND_STATUS, MAX_TEXT_BYTES, SPEND_STATUS, VOTE_KIND } from '@/lib/groupFund'
import type { FundTexts } from '@/lib/groupText'
import { amountTextToRaw } from '@/lib/sharedVault'

interface Props {
  fundId: bigint
  data: GroupFundData
  wallet: GroupWallet
  texts: FundTexts
}

const field = 'inner mt-1 min-h-[48px] w-full bg-transparent px-3 text-base outline-none'

/** Spending the fund (for example an outing): propose, vote, execute. Fines are used first. */
export function GroupSpend({ fundId, data, wallet, texts }: Props) {
  const { t } = useI18n()
  const money = useMoney()
  const { hidden } = useHideBalance()
  const unit = money.showVnd ? 'VND' : 'USDC'
  const fund = data.fund
  const [open, setOpen] = useState(false)
  const [to, setTo] = useState('')
  const [amountText, setAmountText] = useState('')
  const [reason, setReason] = useState('')
  const [touched, setTouched] = useState(false)
  if (!fund) return null

  const me = wallet.address?.toLowerCase()
  const total = BigInt(fund.pool) + BigInt(fund.totalDeposits)
  const inDebt = (data.member?.debt ?? 0n) > 0n
  const canAct = data.isMember && fund.status === FUND_STATUS.Open && !inDebt
  const amountRaw = amountTextToRaw(amountText, unit, money.rate, 'down')
  const reasonLen = byteLength(reason.trim())
  let error: string | null = null
  if (!isAddress(to, { strict: false }) || to.toLowerCase() === GROUP_ADDRESS.toLowerCase()) error = t('gf.s.err.to')
  else if (amountRaw === null || amountRaw > total) error = t('gf.s.err.amount')
  else if (reasonLen < 1 || reasonLen > MAX_TEXT_BYTES) error = t('gf.s.err.reason')

  const submit = async () => {
    setTouched(true)
    if (error || amountRaw === null) return
    const ok = await wallet.proposeSpend(fundId, amountRaw, to as `0x${string}`, reason)
    if (ok) {
      setOpen(false)
      setTo('')
      setAmountText('')
      setReason('')
      setTouched(false)
    }
  }

  const STATUS_VIEW = {
    [SPEND_STATUS.Pending]: { Icon: Clock, color: 'var(--pending)' },
    [SPEND_STATUS.Executed]: { Icon: CheckCircle2, color: 'var(--paid)' },
    [SPEND_STATUS.Rejected]: { Icon: XCircle, color: 'var(--danger)' },
    [SPEND_STATUS.Cancelled]: { Icon: Ban, color: 'var(--muted)' },
  } as const

  return (
    <div className="sw-grid">
      <div className="sw-col sw-left">
        <section className="card sw-o2 p-5 sm:p-6" aria-label={t('gf.s.title')}>
          <GroupTitle icon={HandCoins} aside={<span className="chip tabular-nums">{t('gf.s.count', { n: data.totals.spends })}</span>}>
            {t('gf.s.title')}
          </GroupTitle>
          {data.spends.length === 0 ? (
            <div className="mt-4">
              <GroupEmpty icon={HandCoins}>{t('gf.s.empty')}</GroupEmpty>
            </div>
          ) : (
            <ul className="mt-4 space-y-3" role="list">
              {data.spends.map(({ id, view }) => {
                if (!view) return null
                const pending = view.status === SPEND_STATUS.Pending
                const ready = pending && view.ballot.yes >= view.ballot.needed
                const mine = view.proposer.toLowerCase() === me
                const { Icon, color } = STATUS_VIEW[view.status as 0 | 1 | 2 | 3] ?? STATUS_VIEW[0]
                return (
                  <li key={id} className="inner p-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <p className="display text-xl font-bold tabular-nums">{money.both(view.amount)}</p>
                      <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-bold" style={{ color, background: 'var(--surface-muted)', border: `1px solid ${color}` }}>
                        <Icon className="size-3.5" aria-hidden /> {t(`gf.s.status.${view.status}` as MessageKey)}
                      </span>
                    </div>
                    <p className="mt-1 flex flex-wrap items-center gap-x-2 text-xs" style={{ color: 'var(--muted)' }}>
                      → <ShortHex value={view.recipient} kind="address" />
                    </p>
                    {texts.reasons.get(id) && (
                      <p className="mt-2 break-words rounded-xl p-3 text-sm" style={{ color: 'var(--ink-2)', background: 'var(--surface-muted)' }}>
                        {texts.reasons.get(id)}
                      </p>
                    )}
                    <GroupBallot
                      ballot={view.ballot}
                      open={pending}
                      canVote={canAct}
                      voted={texts.votedSpends.has(id)}
                      busy={wallet.busy}
                      onYes={() => void wallet.voteSpend(fundId, BigInt(id), true)}
                      onNo={() => void wallet.voteSpend(fundId, BigInt(id), false)}
                      onClose={() => void wallet.closeExpired(fundId, VOTE_KIND.Spend, BigInt(id))}
                    />
                    {pending && (
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        {ready && data.isMember && fund.status === FUND_STATUS.Open && (
                          <button type="button" className="btn-primary !w-auto px-5" disabled={wallet.busy} onClick={() => void wallet.executeSpend(fundId, BigInt(id))}>
                            {t('gf.s.execute')}
                          </button>
                        )}
                        {mine && (
                          <button type="button" className="btn-ghost" disabled={wallet.busy} onClick={() => void wallet.cancelSpend(fundId, BigInt(id))}>
                            {t('gf.s.cancel')}
                          </button>
                        )}
                        {ready && (
                          <span className="text-xs font-semibold" style={{ color: 'var(--paid)' }}>
                            {t('gf.s.ready')}
                          </span>
                        )}
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      </div>

      <div className="sw-col sw-right">
        <section className="card sw-o1 space-y-4 p-5 sm:p-6" aria-label={t('gf.s.formTitle')}>
          <GroupTitle icon={Wallet}>{t('gf.s.available')}</GroupTitle>
          <div>
            <div className="flex flex-wrap items-baseline gap-x-2">
              <span className="display text-3xl font-bold leading-none tabular-nums">{hidden ? MASKED : money.num(total)}</span>
              <span className="text-sm font-semibold" style={{ color: 'var(--accent)' }}>
                USDC
              </span>
            </div>
            {money.showVnd && (
              <p className="mt-1 text-sm font-semibold tabular-nums" style={{ color: 'var(--ink-2)' }}>
                ≈ {hidden ? MASKED : (money.vndOf(total) ?? '...')}
              </p>
            )}
          </div>
          <p className="flex items-start gap-2 text-pretty text-xs" style={{ color: 'var(--muted)' }}>
            <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden /> {t('gf.s.intro')}
          </p>
          {inDebt && data.isMember && (
            <p role="alert" className="rounded-xl p-3 text-sm" style={{ color: 'var(--danger)', background: 'var(--danger-bg)' }}>
              {t('gf.s.debt')}
            </p>
          )}
          {canAct && (
            <button type="button" className={open ? 'btn-ghost w-full' : 'btn-primary'} aria-expanded={open} onClick={() => setOpen((v) => !v)}>
              <Plus className="size-4" aria-hidden /> {t('gf.s.new')}
            </button>
          )}

          {open && canAct && (
            <div className="inner space-y-4 p-4">
              <label className="block">
                <span className="label">{t('gf.s.to')}</span>
                <input value={to} onChange={(e) => setTo(e.target.value.trim())} placeholder="0x..." spellCheck={false} className={`${field} font-mono text-sm`} style={{ color: 'var(--ink)' }} />
              </label>
              <AmountField label={t('gf.s.amount')} value={amountText} onChange={setAmountText} />
              <label className="block">
                <span className="label">{t('gf.s.reason')}</span>
                <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={3} placeholder={t('gf.s.reasonPh')} className={`${field} py-2 text-sm`} style={{ color: 'var(--ink)' }} />
                <span className="mt-1 block text-right text-xs tabular-nums" style={{ color: reasonLen > MAX_TEXT_BYTES ? 'var(--danger)' : 'var(--subtle)' }}>
                  {reasonLen}/{MAX_TEXT_BYTES}
                </span>
              </label>
              {touched && error && (
                <p role="alert" className="rounded-xl p-3 text-sm" style={{ color: 'var(--danger)', background: 'var(--danger-bg)' }}>
                  {error}
                </p>
              )}
              <button type="button" className="btn-primary" disabled={wallet.busy} onClick={() => void submit()}>
                {t('gf.s.submit')}
              </button>
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
