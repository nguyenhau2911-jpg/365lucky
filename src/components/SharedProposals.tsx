import { useState } from 'react'
import { Plus } from 'lucide-react'
import { isAddress } from 'viem'
import { SharedProposalCard } from '@/components/SharedProposalCard'
import { useMoney } from '@/hooks/useMoney'
import { SHARED_ADDRESS } from '@/hooks/useSharedEvents'
import type { ProposalKind, SharedWallets, VaultData, VaultProposal } from '@/hooks/useSharedWallets'
import { useI18n } from '@/i18n'
import type { MessageKey } from '@/i18n/en'
import { amountTextToRaw, byteLength, KIND, MAX_MEMBERS, MAX_REASON_BYTES, MIN_MEMBERS, thresholdOptions } from '@/lib/sharedVault'

const field = 'inner mt-1 min-h-[48px] w-full bg-transparent px-3 text-base outline-none'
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
    <div className="inner mt-3 space-y-3 p-3">
      <div className="grid grid-cols-2 gap-1 sm:grid-cols-4" role="tablist" aria-label={t('sv.p.new')}>
        {([0, 1, 2, 3] as const).map((k) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={kind === k}
            onClick={() => setKind(k)}
            className="min-h-[44px] rounded-xl px-2 text-xs font-semibold leading-tight sm:text-sm"
            style={{ background: kind === k ? 'var(--accent)' : 'var(--surface-muted)', color: kind === k ? 'var(--on-accent)' : 'var(--ink-2)' }}
          >
            {t(`sv.p.kind.${k}` as MessageKey)}
          </button>
        ))}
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
        <p role="alert" className="text-sm" style={{ color: 'var(--danger)' }}>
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
  return (
    <section className="card p-5 sm:p-6" aria-label={t('sv.p.title')}>
      <div className="flex items-center justify-between gap-3">
        <h3 className="label">{t('sv.p.title')}</h3>
        {isMember && (
          <button type="button" className="inline-flex min-h-[44px] items-center gap-1 px-2 text-sm font-semibold" style={{ color: 'var(--link)' }} aria-expanded={open} onClick={() => setOpen((v) => !v)}>
            <Plus className="size-4" aria-hidden /> {t('sv.p.new')}
          </button>
        )}
      </div>
      {open && isMember && <ProposeForm vaultId={vaultId} vault={vault} wallets={wallets} onDone={() => setOpen(false)} />}
      {proposals.length === 0 ? (
        <p className="mt-3 text-sm" style={{ color: 'var(--muted)' }}>
          {t('sv.p.empty')}
        </p>
      ) : (
        <ul className="mt-3 space-y-3" role="list">
          {proposals.map((p) => (
            <SharedProposalCard key={p.id.toString()} vaultId={vaultId} proposal={p} vault={vault} wallets={wallets} />
          ))}
        </ul>
      )}
    </section>
  )
}
