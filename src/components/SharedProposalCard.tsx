import { ArrowUpFromLine, BadgeCheck, CheckCircle2, Clock, SlidersHorizontal, TimerOff, UserMinus, UserPlus, XCircle, type LucideIcon } from 'lucide-react'
import { useAccount, useReadContract } from 'wagmi'
import { sharedSavingsAbi } from '@/abi/sharedSavings'
import { FriendlyTime } from '@/components/FriendlyTime'
import { ShortHex } from '@/components/ShortHex'
import { useMoney } from '@/hooks/useMoney'
import { SHARED_ADDRESS } from '@/hooks/useSharedEvents'
import type { SharedWallets, VaultData, VaultProposal } from '@/hooks/useSharedWallets'
import { useI18n } from '@/i18n'
import type { MessageKey } from '@/i18n/en'
import { CHAIN_ID } from '@/lib/savings'
import { KIND, PROPOSAL_STATE } from '@/lib/sharedVault'

const STATE: Record<number, { Icon: LucideIcon; color: string }> = {
  [PROPOSAL_STATE.Waiting]: { Icon: Clock, color: 'var(--pending)' },
  [PROPOSAL_STATE.Ready]: { Icon: CheckCircle2, color: 'var(--paid)' },
  [PROPOSAL_STATE.Executed]: { Icon: BadgeCheck, color: 'var(--paid)' },
  [PROPOSAL_STATE.Cancelled]: { Icon: XCircle, color: 'var(--danger)' },
  [PROPOSAL_STATE.Expired]: { Icon: TimerOff, color: 'var(--muted)' },
}

/** The icon of what a proposal asks for (display only). */
const KIND_ICON: Record<number, LucideIcon> = {
  [KIND.Withdraw]: ArrowUpFromLine,
  [KIND.AddMember]: UserPlus,
  [KIND.RemoveMember]: UserMinus,
  [KIND.SetThreshold]: SlidersHorizontal,
}

interface Props {
  vaultId: bigint
  proposal: VaultProposal
  vault: VaultData
  wallets: SharedWallets
}

/** One proposal: what it asks for, its state (icon plus words), signatures so far, and the buttons you may press. */
export function SharedProposalCard({ vaultId, proposal, vault, wallets }: Props) {
  const { t } = useI18n()
  const money = useMoney()
  const { address } = useAccount()
  const p = proposal.view
  const me = address?.toLowerCase()
  const isMember = me ? vault.members.some((m) => m.toLowerCase() === me) : false
  const approvedQ = useReadContract({
    address: SHARED_ADDRESS,
    abi: sharedSavingsAbi,
    chainId: CHAIN_ID,
    functionName: 'approvedBy',
    args: [vaultId, proposal.id, address ?? '0x0000000000000000000000000000000000000000'],
    query: { enabled: Boolean(address), refetchInterval: 6000 },
  })
  const approvedByMe = approvedQ.data === true
  const { Icon, color } = STATE[p.state] ?? STATE[0]
  const pending = p.status === 0
  const isProposer = me === p.proposer.toLowerCase()
  const kind = p.kind

  const what =
    kind === KIND.Withdraw
      ? t('sv.p.desc.0', { amount: money.both(p.amount) })
      : kind === KIND.SetThreshold
        ? t('sv.p.desc.3', { k: p.newThreshold })
        : t(kind === KIND.AddMember ? 'sv.p.desc.1' : 'sv.p.desc.2')

  // Vote progress: one segment per signature the wallet asks for, filled for each one given so far (display only).
  const needed = vault.threshold
  const given = Number(p.currentApprovals)
  const open = pending && p.state !== PROPOSAL_STATE.Expired
  const missing = Math.max(0, needed - given)
  const KindIcon = KIND_ICON[kind] ?? ArrowUpFromLine
  const segColor = p.state === PROPOSAL_STATE.Cancelled ? 'var(--danger)' : p.state === PROPOSAL_STATE.Expired ? 'var(--subtle)' : p.state === PROPOSAL_STATE.Waiting ? 'var(--accent)' : 'var(--paid)'

  return (
    <li className="inner p-4" data-state={p.state}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex min-w-0 items-center gap-2 text-xs font-semibold" style={{ color: 'var(--muted)' }}>
          <span className="flex size-8 shrink-0 items-center justify-center rounded-full" style={{ background: 'var(--surface-muted)', color: 'var(--ink)' }}>
            <KindIcon className="size-4" aria-hidden />
          </span>
          <span className="min-w-0 truncate">{t(`sv.p.kind.${kind}` as MessageKey)}</span>
          <span className="tabular-nums" style={{ color: 'var(--subtle)' }}>
            #{proposal.id.toString()}
          </span>
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-bold" style={{ color, background: 'var(--surface-muted)', border: `1px solid ${color}` }}>
          <Icon className="size-3.5" aria-hidden /> {t(`sv.p.state.${p.state}` as MessageKey)}
        </span>
      </div>

      <p className="mt-3 break-words text-base font-semibold">{what}</p>
      <div className="mt-1 flex flex-wrap items-center gap-x-2 text-xs" style={{ color: 'var(--muted)' }}>
        {kind === KIND.Withdraw && <ShortHex value={p.to} kind="address" />}
        {(kind === KIND.AddMember || kind === KIND.RemoveMember) && <ShortHex value={p.memberArg} kind="address" />}
      </div>
      {p.reason && (
        <p className="mt-3 break-words rounded-xl px-3 py-2 text-sm" style={{ color: 'var(--ink-2)', background: 'var(--surface-muted)' }}>
          {t('sv.p.reasonLabel')}: {p.reason}
        </p>
      )}

      <div className="mt-3">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs font-semibold tabular-nums">
          <span style={{ color: 'var(--ink-2)' }}>{t('sv.p.approvals', { n: p.currentApprovals, k: needed })}</span>
          {open && (
            <span style={{ color: missing === 0 ? 'var(--paid)' : 'var(--muted)' }}>{missing === 0 ? t('sw.p.enough') : t('sw.p.need', { n: missing })}</span>
          )}
        </div>
        <div
          className="mt-1.5 flex gap-1"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={needed}
          aria-valuenow={Math.min(given, needed)}
          aria-label={t('sv.p.approvals', { n: p.currentApprovals, k: needed })}
        >
          {Array.from({ length: Math.max(1, needed) }, (_, i) => (
            <span key={i} className="h-2 min-w-0 flex-1 rounded-full" style={{ background: i < given ? segColor : 'var(--surface-muted)', border: '1px solid var(--border)' }} />
          ))}
        </div>
      </div>

      <p className="mt-3 flex flex-wrap items-center gap-x-2 text-xs" style={{ color: 'var(--subtle)' }}>
        <span>{t('sv.p.by')}</span>
        <ShortHex value={p.proposer} kind="address" />
        {pending && p.state !== PROPOSAL_STATE.Expired && (
          <span>
            · {t('sv.p.expires')} <FriendlyTime at={Number(p.expiresAt) * 1000} />
          </span>
        )}
      </p>

      {pending && (
        <div className="mt-3 flex flex-wrap gap-2">
          {isMember && p.state === PROPOSAL_STATE.Waiting && !approvedByMe && (
            <button type="button" className="btn-primary !w-auto px-5" disabled={wallets.busy} onClick={() => void wallets.approveProposal(vaultId, proposal.id)}>
              {t('sv.p.approve')}
            </button>
          )}
          {isMember && p.state === PROPOSAL_STATE.Waiting && approvedByMe && (
            <span className="inline-flex min-h-[44px] items-center gap-1.5 px-1 text-sm font-semibold" style={{ color: 'var(--paid)' }}>
              <CheckCircle2 className="size-4" aria-hidden /> {t('sv.p.youApproved')}
            </span>
          )}
          {isMember && p.state === PROPOSAL_STATE.Ready && (
            <button type="button" className="btn-primary !w-auto px-5" disabled={wallets.busy} onClick={() => void wallets.executeProposal(vaultId, proposal.id)}>
              {t('sv.p.execute')}
            </button>
          )}
          {isProposer && (
            <button type="button" className="btn-ghost" disabled={wallets.busy} onClick={() => void wallets.cancelProposal(vaultId, proposal.id)}>
              {t('sv.p.cancel')}
            </button>
          )}
        </div>
      )}
    </li>
  )
}
