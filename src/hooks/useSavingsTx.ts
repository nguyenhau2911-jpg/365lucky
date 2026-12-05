import { useCallback } from 'react'
import { erc20Abi, type Hex } from 'viem'
import { useAccount, useWriteContract } from 'wagmi'
import { savingsAbi } from '@/abi/savings'
import { recordDepositTx } from '@/lib/txlog'
import { useI18n } from '@/i18n'
import { useTxRunner } from '@/hooks/useTxRunner'
import { CHAIN_ID, SAVINGS_ADDRESS, USDC_ADDRESS, createCommit, saveSecret } from '@/lib/savings'
import { announceWithdrawal } from '@/lib/mascot'

export type { TxPhase, TxStatus } from '@/hooks/useTxRunner'

const base = { address: SAVINGS_ADDRESS, abi: savingsAbi, chainId: CHAIN_ID } as const

/** Sends one contract transaction at a time and reports honest wallet and chain states. */
export function useSavingsTx(onConfirmed: () => Promise<void> | void) {
  const { address } = useAccount()
  const { writeContractAsync } = useWriteContract()
  const { t } = useI18n()
  const { tx, busy, exec, retry, dismiss } = useTxRunner(onConfirmed, 'savings')

  /** Starts a plan with its first secret committed, so the first draw needs no signature of its own. */
  const startPlan = useCallback(async () => {
    if (!address) return false
    const { secret, commitment } = createCommit(address)
    // Save before sending, so a reload mid-flight never strands the secret.
    saveSecret(address, commitment, secret)
    return exec(t('label.start'), () => writeContractAsync({ ...base, functionName: 'startPlan', args: [commitment] }))
  }, [address, exec, writeContractAsync, t])

  /** Records the drawn number on chain (no USDC moves). From then on it must be paid, even on a later day. */
  const lockNumber = useCallback(
    async (input: { secret: Hex; anchorBlock: bigint }) => {
      if (!address) return false
      const next = createCommit(address)
      saveSecret(address, next.commitment, next.secret)
      return exec(t('label.lock'), () =>
        writeContractAsync({ ...base, functionName: 'lockNumber', args: [input.secret, input.anchorBlock, next.commitment] }),
      )
    },
    [address, exec, writeContractAsync, t],
  )

  /** Pays the amount owed for the number that was locked. */
  const deposit = useCallback(
    async (meta: { planId: bigint; number: number }) => {
      if (!address) return false
      return exec(t('label.deposit'), async () => {
        const hash = await writeContractAsync({ ...base, functionName: 'deposit' })
        // Remember the transaction so the history can link to it.
        recordDepositTx(address, meta.planId, meta.number, hash)
        return hash
      })
    },
    [address, exec, writeContractAsync, t],
  )

  /** Replaces a lost secret with a fresh commitment. */
  const recommit = useCallback(async () => {
    if (!address) return false
    const { secret, commitment } = createCommit(address)
    saveSecret(address, commitment, secret)
    return exec(t('label.recommit'), () => writeContractAsync({ ...base, functionName: 'recommit', args: [commitment] }))
  }, [address, exec, writeContractAsync, t])

  const approveUsdc = useCallback(
    (amount: bigint) =>
      exec(t('label.approve'), () =>
        writeContractAsync({
          address: USDC_ADDRESS,
          abi: erc20Abi,
          chainId: CHAIN_ID,
          functionName: 'approve',
          args: [SAVINGS_ADDRESS, amount],
        }),
      ),
    [exec, writeContractAsync, t],
  )

  const cancelPlan = useCallback(
    () => exec(t('label.cancel'), () => writeContractAsync({ ...base, functionName: 'cancelPlan' })).then(announceWithdrawal),
    [exec, writeContractAsync, t],
  )

  const withdraw = useCallback(
    () => exec(t('label.withdraw'), () => writeContractAsync({ ...base, functionName: 'withdraw' })).then(announceWithdrawal),
    [exec, writeContractAsync, t],
  )

  const setInstantDraws = useCallback(
    (enabled: boolean) =>
      exec(t('label.instant'), () => writeContractAsync({ ...base, functionName: 'setInstantDraws', args: [enabled] })),
    [exec, writeContractAsync, t],
  )

  /** Takes all your savings out and ends the plan; a finished plan is withdrawn, an unfinished one is cancelled. */
  const withdrawAll = useCallback(
    (completed: boolean) =>
      exec(t('label.withdrawAll'), () =>
        writeContractAsync({ ...base, functionName: completed ? 'withdraw' : 'cancelPlan' }),
      ).then(announceWithdrawal),
    [exec, writeContractAsync, t],
  )

  return { tx, busy, dismiss, retry, startPlan, lockNumber, deposit, recommit, approveUsdc, cancelPlan, withdraw, withdrawAll, setInstantDraws }
}
