import { useState } from 'react'
import { ArrowUpFromLine, Plus, SlidersHorizontal, UserMinus, UserPlus, Vote, type LucideIcon } from 'lucide-react'
import { isAddress } from 'viem'
import { SharedProposalCard } from '@/components/SharedProposalCard'
import { useMoney } from '@/hooks/useMoney'
import { SHARED_ADDRESS } from '@/hooks/useSharedEvents'
import type { ProposalKind, SharedWallets, VaultData, VaultProposal } from '@/hooks/useSharedWallets'
import { useI18n } from '@/i18n'
import type { MessageKey } from '@/i18n/en'
import { amountTextToRaw, byteLength, KIND, MAX_MEMBERS, MAX_REASON_BYTES, MIN_MEMBERS, PROPOSAL_STATE, thresholdOptions } from '@/lib/sharedVault'

const field = 'inner mt-1 min-h-[48px] w-full bg-transparent px-3 text-base outline-none'
/** The icon of each kind of proposal, in contract order (display only). */
const KIND_ICONS: Record<0 | 1 | 2 | 3, LucideIcon> = { 0: ArrowUpFromLine, 1: UserPlus, 2: UserMinus, 3: SlidersHorizontal }
const ZERO = '0x0000000000000000000000000000000000000000'

interface FormProps {
  vaultId: bigint
  vault: VaultData
  wallets: SharedWallets
  onDone: () => void
}

/** Create a proposal: withdraw, add or remove a member, or change the threshold. */
function ProposeForm({ vaultId, vault, wallets, onDone }: FormProps) {
  const { t } = useI18n()
  const money = useMoney()
  const [kind, setKind] = useState<ProposalKind>(0)
  const [to, setTo] = useState('')
  const [amountText, setAmountText] = useState('')
  const [member, setMember] = useState('')
  const [newThreshold, setNewThreshold] = useState(0)
  const [reason, setReason] = useState('')
  const [touched, setTouched] = useState(false)

  const unit = money.showVnd ? 'VND' : 'USDC'
  const n = vault.members.length
  const options = thresholdOptions(n).filter((k) => k !== vault.threshold)
  const chosen = options.includes(newThreshold) ? newThreshold : (options[0] ?? 0)
  const amountRaw = amountTextToRaw(amountText, unit, money.rate, 'down')
  const reasonLen = byteLength(reason.trim())
  const isMemberAddr = (a: string) => vault.members.some((m) => m.toLowerCase() === a.toLowerCase())

  let error: string | null = null
  if (reasonLen < 1 || reasonLen > MAX_REASON_BYTES) error = t('sv.p.err.reason')
  if (kind === KIND.Withdraw) {
    if (!isAddress(to, { strict: false })) error = t('sv.p.err.to')
    else if (to.toLowerCase() === SHARED_ADDRESS.toLowerCase()) error = t('sv.p.err.self')
    else if (amountRaw === null) error = t('sv.p.err.amount')
    else if (amountRaw > vault.balance) error = t('sv.p.err.balance', { balance: money.both(vault.balance) })
  } else if (kind === KIND.AddMember) {
    if (!isAddress(member, { strict: false })) error = t('sv.p.err.member')
    else if (isMemberAddr(member)) error = t('sv.p.err.already')
    else if (n >= MAX_MEMBERS) error = t('sv.p.err.count')
  } else if (kind === KIND.RemoveMember) {
    if (!isAddress(member, { strict: false })) error = t('sv.p.err.member')
    else if (!isMemberAddr(member)) error = t('sv.p.err.notMember')
    else if (n <= MIN_MEMBERS || vault.threshold > n - 1) error = t('sv.p.err.count')
  } else if (chosen === 0) error = t('sv.p.err.threshold')

  const submit = async () => {
    setTouched(true)
    if (error) return
    const target = (kind === KIND.Withdraw ? to : kind === KIND.SetThreshold ? ZERO : member) as `0x${string}`
    const amount = kind === KIND.Withdraw ? (amountRaw ?? 0n) : kind === KIND.SetThreshold ? BigInt(chosen) : 0n
    const ok = await wallets.propose(vaultId, kind, target, amount, reason)
    if (ok) {
      setTo('')
      setAmountText('')
      setMember('')
      setReason('')
      setTouched(false)
      onDone()
    }
  }

  return (
    <div className="inner mt-4 space-y-4 p-4">
      <p className="text-pretty text-sm" style={{ color: 'var(--muted)' }}>
        {t('sw.p.newHelp', { k: vault.threshold })}
      </p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="tablist" aria-label={t('sv.p.new')}>
        {([0, 1, 2, 3] as const).map((k) => {
          const KindIcon = KIND_ICONS[k]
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
              <span className="min-w-0 break-words">{t(`sv.p.kind.${k}` as MessageKey)}</span>
            </button>
          )
        })}
      </div>

      {kind === KIND.Withdraw && (
        <>
          <label className="block">
            <span className="label">{t('sv.p.to')}</span>
            <input value={to} onChange={(e) => setTo(e.target.value.trim())} placeholder="0x..." spellCheck={false} className={`${field} font-mono text-sm`} style={{ color: 'var(--ink)' }} />
          </label>
          <label className="block">
            <span className="label">
              {t('sv.p.amount')} ({unit === 'VND' ? 'VNĐ' : 'USDC'})
            </span>
            <input
              inputMode={unit === 'VND' ? 'numeric' : 'decimal'}
              value={unit === 'VND' && amountText ? Number(amountText).toLocaleString('vi-VN') : amountText}
              onChange={(e) => setAmountText(unit === 'VND' ? e.target.value.replace(/\D/g, '').slice(0, 12) : e.target.value.replace(/[^\d.,]/g, '').slice(0, 16))}
              className={`${field} font-semibold tabular-nums`}
              style={{ color: 'var(--ink)' }}
            />
            {unit === 'VND' && amountRaw !== null && (
              <span className="mt-1 block text-sm tabular-nums" style={{ color: 'var(--ink-2)' }}>
                ≈ {money.usdc(amountRaw)}
              </span>
            )}
          </label>
        </>
      )}
      {(kind === KIND.AddMember || kind === KIND.RemoveMember) && (
        <label className="block">
          <span className="label">{t('sv.p.member')}</span>
          <input value={member} onChange={(e) => setMember(e.target.value.trim())} placeholder="0x..." spellCheck={false} className={`${field} font-mono text-sm`} style={{ color: 'var(--ink)' }} />
        </label>
      )}
      {kind === KIND.SetThreshold && (
        <div>
          <span className="label">{t('sv.p.newThreshold')}</span>
          <div className="mt-1 flex flex-wrap gap-2" role="radiogroup" aria-label={t('sv.p.newThreshold')}>
            {options.map((k) => (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={chosen === k}
                onClick={() => setNewThreshold(k)}
                className="inline-flex min-h-[44px] min-w-[64px] items-center justify-center rounded-xl px-4 text-sm font-bold tabular-nums"
                style={{ background: chosen === k ? 'var(--accent)' : 'var(--surface-muted)', color: chosen === k ? 'var(--on-accent)' : 'var(--ink-2)', border: '1px solid var(--border)' }}
              >
                {k}/{n}
              </button>
            ))}
          </div>
        </div>
      )}

      <label className="block">
        <span className="label">{t('sv.p.reason')}</span>
        <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={2} placeholder={t('sv.p.reasonPh')} className={`${field} py-2 text-sm`} style={{ color: 'var(--ink)' }} />
        <span className="mt-1 block text-right text-xs tabular-nums" style={{ color: reasonLen > MAX_REASON_BYTES ? 'var(--danger)' : 'var(--subtle)' }}>
          {reasonLen}/{MAX_REASON_BYTES}
        </span>
      </label>

      {touched && error && (
        <p role="alert" className="rounded-xl p-3 text-sm" style={{ color: 'var(--danger)', background: 'var(--danger-bg)' }}>
          {error}
        </p>
      )}
      <button type="button" className="btn-primary" disabled={wallets.busy} onClick={() => void submit()}>
        {t('sv.p.submit')}
      </button>
    </div>
  )
}

interface Props {
  vaultId: bigint
  vault: VaultData
  proposals: VaultProposal[]
  isMember: boolean
  wallets: SharedWallets
}

/** The proposals of one wallet, with the form to create a new one (members only). */
export function SharedProposals({ vaultId, vault, proposals, isMember, wallets }: Props) {
  const { t } = useI18n()
  const [open, setOpen] = useState(false)
  // Which proposals are listed (display only): all, those still waiting for a decision, or those already closed.
  const [filter, setFilter] = useState<'all' | 'open' | 'closed'>('all')
  const isOpen = (p: VaultProposal) => p.view.status === 0 && p.view.state !== PROPOSAL_STATE.Expired
  const openCount = proposals.filter(isOpen).length
  const counts = { all: proposals.length, open: openCount, closed: proposals.length - openCount }
  const shown = proposals.filter((p) => filter === 'all' || (filter === 'open' ? isOpen(p) : !isOpen(p)))
  return (
    <section className="card p-5 sm:p-6" aria-label={t('sv.p.title')}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="label">{t('sv.p.title')}</h3>
        {isMember && (
          <button type="button" className="btn-ghost" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
            <Plus className="size-4" aria-hidden /> {t('sv.p.new')}
          </button>
        )}
      </div>
      {open && isMember && <ProposeForm vaultId={vaultId} vault={vault} wallets={wallets} onDone={() => setOpen(false)} />}
      {proposals.length > 0 && (
        <div role="group" aria-label={t('sv.p.title')} className="mt-4 flex flex-wrap gap-2">
          {(['all', 'open', 'closed'] as const).map((key) => (
            <button
              key={key}
              type="button"
              aria-pressed={filter === key}
              className="inner min-h-[44px] px-4 text-sm font-semibold tabular-nums"
              style={{ background: filter === key ? 'var(--accent)' : undefined, color: filter === key ? 'var(--on-accent)' : 'var(--ink-2)', borderColor: filter === key ? 'var(--accent)' : undefined }}
              onClick={() => setFilter(key)}
            >
              {t(`sw.p.${key}` as MessageKey)} ({counts[key]})
            </button>
          ))}
        </div>
      )}
      {proposals.length === 0 ? (
        <div className="mt-4 flex flex-col items-center gap-3 rounded-2xl px-4 py-8 text-center" style={{ background: 'var(--surface-strong)', border: '1px dashed var(--border-strong)' }}>
          <span className="flex size-12 items-center justify-center rounded-full" style={{ background: 'var(--surface-muted)', color: 'var(--ink)' }}>
            <Vote className="size-6" aria-hidden />
          </span>
          <p className="max-w-sm text-pretty text-sm" style={{ color: 'var(--ink-2)' }}>
            {t('sv.p.empty')}
          </p>
        </div>
      ) : shown.length === 0 ? (
        <p className="mt-4 text-sm" style={{ color: 'var(--muted)' }}>
          {t('sw.p.emptyFilter')}
        </p>
      ) : (
        <ul className="mt-4 space-y-3" role="list">
          {shown.map((p) => (
            <SharedProposalCard key={p.id.toString()} vaultId={vaultId} proposal={p} vault={vault} wallets={wallets} />
          ))}
        </ul>
      )}
    </section>
  )
}
