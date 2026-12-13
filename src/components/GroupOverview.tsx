import { useState } from 'react'
import { AlertTriangle, ArrowDownToLine, Check, Crown, Eye, Gavel, Link2, LogOut, ShieldAlert, Target, Users, Wallet } from 'lucide-react'
import { useReadContracts } from 'wagmi'
import { AmountField } from '@/components/AmountField'
import { copyInviteLink } from '@/components/GroupFundCreate'
import { GroupDepositHistory } from '@/components/GroupDepositHistory'
import { GroupIdentityCard } from '@/components/GroupIdentityCard'
import { GroupStat, GroupTitle, pctText } from '@/components/GroupUi'
import { MemberIdentity } from '@/components/MemberIdentity'
import { NameReportButton } from '@/components/NameReportButton'
import { groupFundAbi } from '@/abi/groupFund'
import { GROUP_ADDRESS, type GroupEvents } from '@/hooks/useGroupEvents'
import { useGroupIdentities } from '@/hooks/useGroupIdentity'
import type { GroupFundData, GroupWallet } from '@/hooks/useGroupFund'
import { useMoney } from '@/hooks/useMoney'
import { MASKED, useHideBalance } from '@/lib/prefs'
import { useI18n } from '@/i18n'
import { FUND_STATUS, goalPct, inviteHashOf, newInviteCode } from '@/lib/groupFund'
import { DEMO_MEMBERS } from '@/lib/groupProfiles'
import { loadInviteCode, saveInviteCode } from '@/lib/groupInvite'
import type { FundTexts } from '@/lib/groupText'
import { CHAIN_ID } from '@/lib/savings'
import { amountTextToRaw } from '@/lib/sharedVault'

interface Props {
  fundId: bigint
  data: GroupFundData
  wallet: GroupWallet
  texts: FundTexts
  events: GroupEvents
}

const ZERO_HASH = '0x0000000000000000000000000000000000000000000000000000000000000000' as const

/** The fund at a glance: totals, members, deposits, leaving, and the admin's tools. */
export function GroupOverview({ fundId, data, wallet, texts, events }: Props) {
  const { t, locale } = useI18n()
  const money = useMoney()
  const { hidden } = useHideBalance()
  const unit = money.showVnd ? 'VND' : 'USDC'
  const fund = data.fund
  const members = fund?.members ?? []
  const [depositText, setDepositText] = useState('')
  const [confirm, setConfirm] = useState<string | null>(null)
  const [transferTo, setTransferTo] = useState('')
  const [codeVersion, setCodeVersion] = useState(0)
  const { resolve, demo } = useGroupIdentities(Number(fundId), wallet.address)

  const memberQ = useReadContracts({
    contracts: members.map((m) => ({ address: GROUP_ADDRESS, abi: groupFundAbi, chainId: CHAIN_ID, functionName: 'getMember', args: [fundId, m] }) as const),
    query: { enabled: members.length > 0, refetchInterval: 10_000 },
  })
  if (!fund) return null

  const me = wallet.address?.toLowerCase()
  const open = fund.status === FUND_STATUS.Open
  const total = BigInt(fund.pool) + BigInt(fund.totalDeposits)
  const pct = goalPct(total, BigInt(fund.goalAmount))
  const mine = data.member
  const depositRaw = amountTextToRaw(depositText, unit, money.rate, 'up')
  const debt = mine?.debt ?? 0n
  const isAdmin = data.isAdmin
  // The saved code only counts when it still matches what the contract holds.
  void codeVersion
  const savedCode = loadInviteCode(fundId)
  const codeActive = fund.inviteHash !== ZERO_HASH
  const codeUsable = savedCode !== null && codeActive && inviteHashOf(savedCode) === fund.inviteHash

  const deposit = async () => {
    if (depositRaw === null || depositRaw <= 0n || depositRaw > (wallet.walletBalance ?? 0n)) return
    if ((wallet.allowance ?? 0n) < depositRaw && !(await wallet.approveUsdc(depositRaw))) return
    if (await wallet.deposit(fundId, depositRaw)) setDepositText('')
  }
  const newCode = async () => {
    const made = newInviteCode()
    if (await wallet.setInviteCode(fundId, made.hash)) {
      saveInviteCode(fundId, made.code)
      setCodeVersion((v) => v + 1)
    }
  }
  const revoke = async () => {
    if (await wallet.setInviteCode(fundId, ZERO_HASH)) {
      saveInviteCode(fundId, null)
      setCodeVersion((v) => v + 1)
    }
  }
  const twice = (id: string, action: () => void) => {
    if (confirm === id) {
      setConfirm(null)
      action()
    } else setConfirm(id)
  }

  const needsAllow = depositRaw !== null && depositRaw > 0n && (wallet.allowance ?? 0n) < depositRaw
  const tooMuch = depositRaw !== null && depositRaw > (wallet.walletBalance ?? 0n)
  const totalIn = BigInt(fund.totalDeposits)
  const shareOf = (d: bigint) => (totalIn > 0n ? Number((d * 1000n) / totalIn) / 10 : 0)

  return (
    <div className="sw-grid">
      <div className="sw-col sw-left">
        <section className="card sw-o3 p-5 sm:p-6" aria-label={t('gf.o.members')}>
          <GroupTitle icon={Users} aside={<span className="chip tabular-nums">{members.length}/{Number(fund.maxMembers)}</span>}>
            {t('gf.o.members')}
          </GroupTitle>
          {demo && (
            <p role="note" className="mt-2 text-xs font-semibold" style={{ color: 'var(--pending)' }}>
              {t('gi.demoBanner')}
            </p>
          )}
          <ul className="mt-4 space-y-3" role="list">
            {members.map((m, i) => {
              const v = memberQ.data?.[i]?.status === 'success' ? (memberQ.data[i].result) : undefined
              const view = resolve(m)
              const share = v ? shareOf(v.deposit) : 0
              return (
                <li key={m} className="inner p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="flex flex-wrap items-center gap-2">
                      <MemberIdentity view={view} />
                      {m.toLowerCase() === fund.admin.toLowerCase() && (
                        <span className="chip chip-gold">
                          <Crown className="size-3" aria-hidden /> {t('gf.admin')}
                        </span>
                      )}
                    </span>
                    {isAdmin && open && !view.isMe && (
                      <button type="button" className="btn-ghost" disabled={wallet.busy} onClick={() => twice(`kick-${m}`, () => void wallet.kick(fundId, m))}>
                        {confirm === `kick-${m}` ? t('gf.o.kickConfirm') : t('gf.o.kick')}
                      </button>
                    )}
                  </div>
                  {v && (
                    <>
                      <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 text-sm">
                        <div className="min-w-0">
                          <dt className="text-xs" style={{ color: 'var(--muted)' }}>
                            {t('gf.o.share')}
                          </dt>
                          <dd className="font-bold tabular-nums">{hidden ? MASKED : money.both(v.deposit)}</dd>
                        </div>
                        <div className="min-w-0">
                          <dt className="text-xs" style={{ color: 'var(--muted)' }}>
                            {t('gf.o.contributed')}
                          </dt>
                          <dd className="font-bold tabular-nums">{hidden ? MASKED : money.both(v.contributed)}</dd>
                        </div>
                      </dl>
                      <div className="mt-2 flex items-center gap-2 text-xs tabular-nums" style={{ color: 'var(--muted)' }}>
                        <span className="sw-track !h-1.5 flex-1" aria-hidden>
                          <span className="sw-fill block" style={{ width: `${share}%` }} />
                        </span>
                        <span className="shrink-0">{t('gf.o.shareOf', { pct: hidden ? MASKED : pctText(share, locale) })}</span>
                      </div>
                      {(v.fineCount > 0n || v.debt > 0n) && (
                        <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs tabular-nums">
                          {v.fineCount > 0n && <span style={{ color: 'var(--muted)' }}>{t('gf.o.fines', { n: Number(v.fineCount), amount: money.both(v.finesPaid) })}</span>}
                          {v.debt > 0n && (
                            <span className="inline-flex items-center gap-1 font-semibold" style={{ color: 'var(--danger)' }}>
                              <ShieldAlert className="size-3.5" aria-hidden /> {t('gf.o.debt', { amount: money.both(v.debt) })}
                            </span>
                          )}
                        </p>
                      )}
                    </>
                  )}
                  {wallet.address && <NameReportButton fundId={Number(fundId)} me={wallet.address} view={view} />}
                </li>
              )
            })}
            {demo &&
              DEMO_MEMBERS.map((d) => {
                const view = resolve(d.address)
                return (
                  <li key={d.address} className="inner p-3.5">
                    <MemberIdentity view={view} />
                    <p className="mt-1 text-xs tabular-nums" style={{ color: 'var(--muted)' }}>
                      {t('gf.o.share')}: {money.both(d.stats.deposit)}
                      {d.stats.fines > 0 && ` · ${t('gf.o.fines', { n: d.stats.fines, amount: money.both(BigInt(d.stats.fines) * 25_000_000n) })}`}
                    </p>
                    {wallet.address && <NameReportButton fundId={Number(fundId)} me={wallet.address} view={view} />}
                  </li>
                )
              })}
          </ul>
        </section>

        {data.isMember && wallet.address && (
          <div className="sw-o4">
            <GroupIdentityCard fundId={Number(fundId)} me={wallet.address} allFundIds={wallet.fundIds.map(Number)} />
          </div>
        )}
      </div>

      <div className="sw-col sw-right">
        <section className="card sw-o1 space-y-4 p-5 sm:p-6" aria-label={t('gf.o.numbers')}>
          <GroupTitle icon={Wallet}>{t('gf.o.numbers')}</GroupTitle>
          <div className="grid grid-cols-2 gap-2 sm:gap-3">
            <GroupStat icon={Gavel} label={t('gf.o.pool')} value={hidden ? MASKED : money.both(BigInt(fund.pool))} />
            <GroupStat icon={Wallet} label={t('gf.o.deposits')} value={hidden ? MASKED : money.both(BigInt(fund.totalDeposits))} />
            <GroupStat icon={Users} label={t('gf.o.count')} value={`${members.length}/${Number(fund.maxMembers)}`} />
            {mine && data.isMember ? <GroupStat icon={Wallet} label={t('gf.o.mine')} value={hidden ? MASKED : money.both(mine.deposit)} /> : <GroupStat icon={Target} label={t('gf.o.goal', { name: texts.goalName || '-' })} value={hidden ? MASKED : money.both(BigInt(fund.goalAmount))} />}
          </div>
          <p className="text-xs" style={{ color: 'var(--muted)' }}>
            {t('gf.o.goal', { name: texts.goalName || '-' })} · {pct >= 100 ? t('gf.o.reached') : `${pctText(pct, locale)}%`}
          </p>
          {debt > 0n && data.isMember && (
            <p role="note" className="flex items-start gap-2 text-sm font-semibold" style={{ color: 'var(--danger)' }}>
              <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden /> {t('gf.o.debt', { amount: money.both(debt) })}
            </p>
          )}
          {!open && (
            <p role="note" className="text-sm font-semibold" style={{ color: 'var(--pending)' }}>
              {t('gf.o.closedNote')}
            </p>
          )}
          {!data.isMember && (
            <p role="note" className="flex items-start gap-2 text-sm" style={{ color: 'var(--muted)' }}>
              <Eye className="mt-0.5 size-4 shrink-0" aria-hidden /> {t('gf.o.notMember')}
            </p>
          )}
        </section>

        {data.isMember && open && (
          <section className="card sw-o2 space-y-4 p-5 sm:p-6" aria-label={t('gf.o.depositTitle')}>
            <GroupTitle icon={ArrowDownToLine}>{t('gf.o.depositTitle')}</GroupTitle>
            {debt > 0n && (
              <p role="note" className="flex items-start gap-2 text-sm" style={{ color: 'var(--danger)' }}>
                <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden /> {t('gf.o.debtFirst')} ({money.both(debt)})
              </p>
            )}
            <AmountField label={t('gf.o.depositTitle')} value={depositText} onChange={setDepositText} />
            <p className="chip max-w-full" style={{ whiteSpace: 'normal' }}>
              <Wallet className="size-3.5 shrink-0" aria-hidden />
              <span className="min-w-0">
                {t('gf.c.balance')}
                <span className="ml-1.5 font-bold tabular-nums" style={{ color: 'var(--ink)' }}>
                  {hidden ? `${MASKED} USDC` : wallet.walletBalance === undefined ? '...' : money.usdc(wallet.walletBalance)}
                </span>
              </span>
            </p>
            {depositRaw !== null && depositRaw > 0n && (
              <>
                <ol className="inner flex flex-wrap items-center gap-2 p-3 text-xs font-semibold" aria-label={t('gf.o.depositTitle')}>
                  <li className="inline-flex items-center gap-1.5" style={{ color: needsAllow ? 'var(--ink)' : 'var(--paid)' }}>
                    {needsAllow ? null : <Check className="size-4" aria-hidden />} {t('gf.o.step1')}
                  </li>
                  <li aria-hidden style={{ color: 'var(--subtle)' }}>
                    →
                  </li>
                  <li style={{ color: needsAllow ? 'var(--subtle)' : 'var(--ink)' }}>{t('gf.o.step2')}</li>
                </ol>
                <p className="text-xs" style={{ color: 'var(--muted)' }}>
                  {t('gf.o.only', { amount: money.both(depositRaw) })}
                </p>
              </>
            )}
            {tooMuch && (
              <p role="alert" className="rounded-xl p-3 text-sm" style={{ color: 'var(--danger)', background: 'var(--danger-bg)' }}>
                {t('gf.o.errBalance', { balance: money.both(wallet.walletBalance ?? 0n) })}
              </p>
            )}
            <p className="flex items-start gap-2 text-xs" style={{ color: 'var(--pending)' }}>
              <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden /> {t('gf.irreversible')}
            </p>
            <button type="button" className="btn-primary" disabled={wallet.busy || depositRaw === null || depositRaw <= 0n} onClick={() => void deposit()}>
              {t('gf.o.depositBtn')}
            </button>
          </section>
        )}

        {data.isMember && (
          <section className="card sw-o5 space-y-3 p-5 sm:p-6" aria-label={t('gf.o.leave')}>
            <p className="text-pretty text-sm" style={{ color: 'var(--muted)' }}>
              {t('gf.o.leaveNote')}
            </p>
            {isAdmin && open ? (
              <p className="text-sm font-semibold" style={{ color: 'var(--pending)' }}>
                {t('gf.o.leaveBlocked')}
              </p>
            ) : (
              <button type="button" className="btn-ghost inline-flex items-center gap-2" disabled={wallet.busy} onClick={() => twice('leave', () => void wallet.leave(fundId))}>
                <LogOut className="size-4" aria-hidden /> {confirm === 'leave' ? t('gf.o.kickConfirm') : open ? t('gf.o.leave') : t('gf.o.leaveClosed')}
              </button>
            )}
          </section>
        )}

        {isAdmin && open && (
          <section className="card sw-o6 space-y-5 p-5 sm:p-6" aria-label={t('gf.o.admin')}>
            <GroupTitle icon={Crown}>{t('gf.o.admin')}</GroupTitle>
            <p className="text-pretty text-xs" style={{ color: 'var(--muted)' }}>
              {t('gf.o.allowedNote')}
            </p>
            <div className="space-y-2">
              <p className="flex items-center gap-2 text-sm font-semibold">
                <Link2 className="size-4" aria-hidden /> {t('gf.o.inviteLink')}
              </p>
              {!codeActive && (
                <p className="text-sm" style={{ color: 'var(--muted)' }}>
                  {t('gf.o.noCode')}
                </p>
              )}
              {codeActive && !codeUsable && (
                <p className="text-sm" style={{ color: 'var(--muted)' }}>
                  {t('gf.o.codeLost')}
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                {codeUsable && savedCode && (
                  <button type="button" className="btn-primary !w-auto px-5" onClick={() => void copyInviteLink(fundId, savedCode, t('gf.copied'))}>
                    {t('gf.o.copyLink')}
                  </button>
                )}
                <button type="button" className="btn-ghost" disabled={wallet.busy} onClick={() => void newCode()}>
                  {t('gf.o.newCode')}
                </button>
                {codeActive && (
                  <button type="button" className="btn-ghost" disabled={wallet.busy} onClick={() => void revoke()}>
                    {t('gf.o.revoke')}
                  </button>
                )}
              </div>
            </div>

            {members.length > 1 && (
              <div className="space-y-2">
                <label className="block">
                  <span className="label">{t('gf.o.transfer')}</span>
                  <select value={transferTo} onChange={(e) => setTransferTo(e.target.value)} className="inner mt-1 min-h-[48px] w-full bg-transparent px-3 font-mono text-sm outline-none" style={{ color: 'var(--ink)' }}>
                    <option value="">-</option>
                    {members.filter((m) => m.toLowerCase() !== me).map((m) => (
                      <option key={m} value={m}>
                        {m.slice(0, 6)}...{m.slice(-4)}
                      </option>
                    ))}
                  </select>
                </label>
                <button type="button" className="btn-ghost" disabled={wallet.busy || !transferTo} onClick={() => twice('transfer', () => void wallet.transferAdmin(fundId, transferTo as `0x${string}`))}>
                  {confirm === 'transfer' ? t('gf.o.kickConfirm') : t('gf.o.transferBtn')}
                </button>
              </div>
            )}

            <div className="space-y-2 rounded-2xl p-3" style={{ background: 'var(--danger-bg)', border: '1px solid var(--danger)' }}>
              <p className="text-xs" style={{ color: 'var(--ink-2)' }}>
                {t('gf.o.closeWarn')}
              </p>
              <button type="button" className="btn-ghost" disabled={wallet.busy} onClick={() => twice('close', () => void wallet.closeFund(fundId))}>
                {confirm === 'close' ? t('gf.o.closeConfirm') : t('gf.o.close')}
              </button>
            </div>
          </section>
        )}
      </div>

      <GroupDepositHistory fundId={Number(fundId)} me={wallet.address} events={events} />
    </div>
  )
}
