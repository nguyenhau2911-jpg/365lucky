import { useState } from 'react'
import { AlertTriangle, Crown, Link2, LogOut, ShieldAlert } from 'lucide-react'
import { useReadContracts } from 'wagmi'
import { AmountField } from '@/components/AmountField'
import { copyInviteLink } from '@/components/GroupFundCreate'
import { GroupIdentityCard } from '@/components/GroupIdentityCard'
import { MemberIdentity } from '@/components/MemberIdentity'
import { NameReportButton } from '@/components/NameReportButton'
import { groupFundAbi } from '@/abi/groupFund'
import { GROUP_ADDRESS } from '@/hooks/useGroupEvents'
import { useGroupIdentities } from '@/hooks/useGroupIdentity'
import type { GroupFundData, GroupWallet } from '@/hooks/useGroupFund'
import { useMoney } from '@/hooks/useMoney'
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
}

const ZERO_HASH = '0x0000000000000000000000000000000000000000000000000000000000000000' as const

/** The fund at a glance: totals, members, deposits, leaving, and the admin's tools. */
export function GroupOverview({ fundId, data, wallet, texts }: Props) {
  const { t } = useI18n()
  const money = useMoney()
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

  return (
    <div className="space-y-5">
      <section className="card space-y-3 p-5 sm:p-6" aria-label={t('gf.o.total')}>
        <p className="label">{t('gf.o.total')}</p>
        <p className="display text-3xl font-bold tabular-nums">{money.both(total)}</p>
        <div>
          <div className="flex items-center justify-between text-xs" style={{ color: 'var(--muted)' }}>
            <span>{t('gf.o.goal', { name: texts.goalName || '-' })}</span>
            <span className="tabular-nums">{pct >= 100 ? t('gf.o.reached') : `${pct}%`}</span>
          </div>
          <div className="mt-1 h-3 overflow-hidden rounded-full" style={{ background: 'var(--surface-muted)' }} role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-full rounded-full" style={{ width: `${pct}%`, background: 'linear-gradient(90deg, var(--accent), var(--accent-2))' }} />
          </div>
          <p className="mt-1 text-xs tabular-nums" style={{ color: 'var(--muted)' }}>
            {money.both(BigInt(fund.goalAmount))}
          </p>
        </div>
        <div className="grid grid-cols-2 gap-3 text-sm">
          <div className="inner p-3">
            <p className="label">{t('gf.o.pool')}</p>
            <p className="font-bold tabular-nums">{money.both(BigInt(fund.pool))}</p>
          </div>
          <div className="inner p-3">
            <p className="label">{t('gf.o.deposits')}</p>
            <p className="font-bold tabular-nums">{money.both(BigInt(fund.totalDeposits))}</p>
          </div>
        </div>
        {!open && (
          <p role="note" className="text-sm font-semibold" style={{ color: 'var(--pending)' }}>
            {t('gf.o.closedNote')}
          </p>
        )}
        {!data.isMember && (
          <p role="note" className="text-sm" style={{ color: 'var(--muted)' }}>
            {t('gf.o.notMember')}
          </p>
        )}
      </section>

      {data.isMember && wallet.address && <GroupIdentityCard fundId={Number(fundId)} me={wallet.address} allFundIds={wallet.fundIds.map(Number)} />}

      <section className="card p-5 sm:p-6" aria-label={t('gf.o.members')}>
        <h3 className="label">
          {t('gf.o.members')} ({members.length}/{Number(fund.maxMembers)})
        </h3>
        {demo && (
          <p role="note" className="mt-2 text-xs font-semibold" style={{ color: 'var(--pending)' }}>
            {t('gi.demoBanner')}
          </p>
        )}
        <ul className="mt-3 space-y-2" role="list">
          {members.map((m, i) => {
            const v = memberQ.data?.[i]?.status === 'success' ? (memberQ.data[i].result) : undefined
            const view = resolve(m)
            return (
              <li key={m} className="inner p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="flex flex-wrap items-center gap-2">
                    <MemberIdentity view={view} />
                    {m.toLowerCase() === fund.admin.toLowerCase() && (
                      <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold" style={{ background: 'var(--accent)', color: 'var(--on-accent)' }}>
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
                  <p className="mt-1 text-xs tabular-nums" style={{ color: 'var(--muted)' }}>
                    {t('gf.o.share')}: {money.both(v.deposit)} · {t('gf.o.contributed')}: {money.both(v.contributed)}
                    {v.fineCount > 0n && ` · ${t('gf.o.fines', { n: Number(v.fineCount), amount: money.both(v.finesPaid) })}`}
                    {v.debt > 0n && <span style={{ color: 'var(--danger)' }}> · {t('gf.o.debt', { amount: money.both(v.debt) })}</span>}
                  </p>
                )}
                {wallet.address && <NameReportButton fundId={Number(fundId)} me={wallet.address} view={view} />}
              </li>
            )
          })}
          {demo &&
            DEMO_MEMBERS.map((d) => {
              const view = resolve(d.address)
              return (
                <li key={d.address} className="inner p-3">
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

      {data.isMember && open && (
        <section className="card space-y-3 p-5 sm:p-6" aria-label={t('gf.o.depositTitle')}>
          <h3 className="label">{t('gf.o.depositTitle')}</h3>
          {debt > 0n && (
            <p role="note" className="flex items-start gap-2 text-sm" style={{ color: 'var(--danger)' }}>
              <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden /> {t('gf.o.debtFirst')} ({money.both(debt)})
            </p>
          )}
          <AmountField label={t('gf.o.depositTitle')} value={depositText} onChange={setDepositText} />
          {depositRaw !== null && depositRaw > 0n && <p className="text-xs" style={{ color: 'var(--muted)' }}>{t('gf.o.only', { amount: money.both(depositRaw) })}</p>}
          <p className="flex items-start gap-2 text-xs" style={{ color: 'var(--pending)' }}>
            <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden /> {t('gf.irreversible')}
          </p>
          <button type="button" className="btn-primary" disabled={wallet.busy || depositRaw === null || depositRaw <= 0n} onClick={() => void deposit()}>
            {t('gf.o.depositBtn')}
          </button>
        </section>
      )}

      {data.isMember && (
        <section className="card space-y-3 p-5 sm:p-6" aria-label={t('gf.o.leave')}>
          <p className="text-sm" style={{ color: 'var(--muted)' }}>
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
        <section className="card space-y-4 p-5 sm:p-6" aria-label={t('gf.o.admin')}>
          <h3 className="label">{t('gf.o.admin')}</h3>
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

          <div className="space-y-2">
            <p className="text-xs" style={{ color: 'var(--pending)' }}>
              {t('gf.o.closeWarn')}
            </p>
            <button type="button" className="btn-ghost" disabled={wallet.busy} onClick={() => twice('close', () => void wallet.closeFund(fundId))}>
              {confirm === 'close' ? t('gf.o.closeConfirm') : t('gf.o.close')}
            </button>
          </div>
        </section>
      )}
    </div>
  )
}
