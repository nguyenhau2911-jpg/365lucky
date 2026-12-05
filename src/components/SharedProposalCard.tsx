import { BadgeCheck, CheckCircle2, Clock, TimerOff, XCircle, type LucideIcon } from 'lucide-react'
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

  return (
    <li className="inner p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-bold" style={{ color, background: 'var(--surface-muted)', border: `1px solid ${color}` }}>
          <Icon className="size-3.5" aria-hidden /> {t(`sv.p.state.${p.state}` as MessageKey)}
        </span>
        <span className="text-xs font-semibold tabular-nums" style={{ color: 'var(--muted)' }}>
          #{proposal.id.toString()} · {t('sv.p.approvals', { n: p.currentApprovals, k: vault.threshold })}
        </span>
      </div>
      <p className="mt-2 text-sm font-semibold">{what}</p>
      <div className="mt-1 flex flex-wrap items-center gap-x-2 text-xs" style={{ color: 'var(--muted)' }}>
        {kind === KIND.Withdraw && <ShortHex value={p.to} kind="address" />}
        {(kind === KIND.AddMember || kind === KIND.RemoveMember) && <ShortHex value={p.memberArg} kind="address" />}
      </div>
      {p.reason && (
        <p className="mt-2 break-words text-sm" style={{ color: 'var(--ink-2)' }}>
          {t('sv.p.reasonLabel')}: {p.reason}
        </p>
      )}
      <p className="mt-2 flex flex-wrap items-center gap-x-2 text-xs" style={{ color: 'var(--subtle)' }}>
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
