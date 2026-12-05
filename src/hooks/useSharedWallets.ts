import { useCallback, useMemo } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { erc20Abi } from 'viem'
import { useAccount, useReadContract, useWriteContract } from 'wagmi'
import { sharedSavingsAbi } from '@/abi/sharedSavings'
import { SHARED_ADDRESS } from '@/hooks/useSharedEvents'
import { useTxRunner } from '@/hooks/useTxRunner'
import { useI18n } from '@/i18n'
import { CHAIN_ID, USDC_ADDRESS } from '@/lib/savings'

const base = { address: SHARED_ADDRESS, abi: sharedSavingsAbi, chainId: CHAIN_ID } as const
const ZERO = '0x0000000000000000000000000000000000000000' as const
const POLL = 6000

/** Proposal kinds, in contract order. */
export type ProposalKind = 0 | 1 | 2 | 3

/** The wallets you belong to, your USDC, and every action you can take (each one is a signed transaction). */
export function useSharedWallets() {
  const { address } = useAccount()
  const { t } = useI18n()
  const queryClient = useQueryClient()
  const enabled = Boolean(address) && SHARED_ADDRESS !== ('' as string)
  const user = address ?? ZERO

  const idsQ = useReadContract({ ...base, functionName: 'vaultsOfPage', args: [user, 0n, 50n], query: { enabled, refetchInterval: POLL } })
  const allowanceQ = useReadContract({ address: USDC_ADDRESS, abi: erc20Abi, chainId: CHAIN_ID, functionName: 'allowance', args: [user, SHARED_ADDRESS], query: { enabled, refetchInterval: POLL } })
  const walletQ = useReadContract({ address: USDC_ADDRESS, abi: erc20Abi, chainId: CHAIN_ID, functionName: 'balanceOf', args: [user], query: { enabled, refetchInterval: POLL } })
  const ownerQ = useReadContract({ ...base, functionName: 'owner', query: { enabled: SHARED_ADDRESS !== ('' as string), staleTime: 60_000 } })
  const pendingQ = useReadContract({ ...base, functionName: 'pendingUpgrade', query: { enabled: SHARED_ADDRESS !== ('' as string), refetchInterval: 30_000 } })

  /** Reload everything that reads the shared contract or your USDC. */
  const refetchAll = useCallback(async () => {
    await queryClient.invalidateQueries({
      predicate: (q) => {
        const key = q.queryKey[1] as { address?: string } | undefined
        const a = key?.address?.toLowerCase()
        return a === SHARED_ADDRESS.toLowerCase() || a === USDC_ADDRESS.toLowerCase()
      },
    })
  }, [queryClient])

  const runner = useTxRunner(refetchAll, 'shared')
  const { writeContractAsync } = useWriteContract()
  const { exec } = runner

  const createVault = useCallback(
    (name: string, goalName: string, goalAmount: bigint, members: readonly `0x${string}`[], threshold: number) =>
      exec(t('sv.label.create'), () => writeContractAsync({ ...base, functionName: 'createVault', args: [name.trim(), goalName.trim(), goalAmount, [...members], threshold] })),
    [exec, writeContractAsync, t],
  )
  const approveUsdc = useCallback(
    (amount: bigint) => exec(t('sv.label.approveUsdc'), () => writeContractAsync({ address: USDC_ADDRESS, abi: erc20Abi, chainId: CHAIN_ID, functionName: 'approve', args: [SHARED_ADDRESS, amount] })),
    [exec, writeContractAsync, t],
  )
  const deposit = useCallback(
    (vaultId: bigint, amount: bigint) => exec(t('sv.label.deposit'), () => writeContractAsync({ ...base, functionName: 'deposit', args: [vaultId, amount] })),
    [exec, writeContractAsync, t],
  )
  const propose = useCallback(
    (vaultId: bigint, kind: ProposalKind, target: `0x${string}`, amount: bigint, reason: string) =>
      exec(t('sv.label.propose'), () => writeContractAsync({ ...base, functionName: 'propose', args: [vaultId, kind, target, amount, reason.trim()] })),
    [exec, writeContractAsync, t],
  )
  const approveProposal = useCallback(
    (vaultId: bigint, proposalId: bigint) => exec(t('sv.label.approve'), () => writeContractAsync({ ...base, functionName: 'approve', args: [vaultId, proposalId] })),
    [exec, writeContractAsync, t],
  )
  const executeProposal = useCallback(
    (vaultId: bigint, proposalId: bigint) => exec(t('sv.label.execute'), () => writeContractAsync({ ...base, functionName: 'execute', args: [vaultId, proposalId] })),
    [exec, writeContractAsync, t],
  )
  const cancelProposal = useCallback(
    (vaultId: bigint, proposalId: bigint) => exec(t('sv.label.cancel'), () => writeContractAsync({ ...base, functionName: 'cancel', args: [vaultId, proposalId] })),
    [exec, writeContractAsync, t],
  )

  // Newest first.
  const vaultIds = useMemo(() => [...(idsQ.data ?? [])].reverse(), [idsQ.data])
  const pending = pendingQ.data

  return {
    address,
    vaultIds,
    isLoading: enabled && idsQ.isLoading,
    allowance: allowanceQ.data,
    walletBalance: walletQ.data,
    owner: ownerQ.data,
    pendingUpgrade: pending && pending[0] !== ZERO ? { implementation: pending[0], readyAt: Number(pending[1]) } : null,
    refetchAll,
    tx: runner.tx,
    busy: runner.busy,
    dismiss: runner.dismiss,
    retry: runner.retry,
    createVault,
    approveUsdc,
    deposit,
    propose,
    approveProposal,
    executeProposal,
    cancelProposal,
  }
}

export type SharedWallets = ReturnType<typeof useSharedWallets>

/** One wallet and its latest proposals. */
export function useSharedVault(vaultId: bigint | null) {
  const { address } = useAccount()
  const enabled = vaultId !== null && SHARED_ADDRESS !== ('' as string)
  const id = vaultId ?? 0n
  const vaultQ = useReadContract({ ...base, functionName: 'getVault', args: [id], query: { enabled, refetchInterval: POLL } })
  const countQ = useReadContract({ ...base, functionName: 'proposalCount', args: [id], query: { enabled, refetchInterval: POLL } })
  const count = countQ.data ?? 0n
  const offset = count > 50n ? count - 50n : 0n
  const proposalsQ = useReadContract({ ...base, functionName: 'getProposals', args: [id, offset, 50n], query: { enabled: enabled && countQ.data !== undefined, refetchInterval: POLL } })

  const vault = vaultQ.data
  const me = address?.toLowerCase()
  const myIndex = vault && me ? vault.members.findIndex((m) => m.toLowerCase() === me) : -1
  // Newest proposal first, each paired with its id.
  const proposals = useMemo(() => (proposalsQ.data ?? []).map((p, i) => ({ id: offset + BigInt(i), view: p })).reverse(), [proposalsQ.data, offset])

  return {
    vault,
    isMember: myIndex >= 0,
    myContribution: vault && myIndex >= 0 ? vault.contributions[myIndex] : 0n,
    proposals,
    proposalCount: count,
    isLoading: enabled && (vaultQ.isLoading || proposalsQ.isLoading),
    error: vaultQ.error ?? proposalsQ.error ?? null,
  }
}

export type VaultProposal = ReturnType<typeof useSharedVault>['proposals'][number]
export type VaultData = NonNullable<ReturnType<typeof useSharedVault>['vault']>
