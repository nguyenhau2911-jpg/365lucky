import { useCallback, useMemo, useRef } from 'react'
import { erc20Abi } from 'viem'
import { useAccount, usePublicClient, useReadContract, useWriteContract } from 'wagmi'
import { freeSavingsAbi } from '@/abi/freeSavings'
import { useI18n } from '@/i18n'
import { useTxRunner } from '@/hooks/useTxRunner'
import { CHAIN_ID, USDC_ADDRESS } from '@/lib/savings'
import { recordFreeTx } from '@/lib/txlog'
import { Amount, gasTokenDecimalsFor, gasTokenToUsdc } from '@/onchain-money'
import { announceWithdrawal } from '@/lib/mascot'

const rawAddress = import.meta.env.VITE_FREE_SAVINGS_CONTRACT as string | undefined
export const FREE_SAVINGS_ADDRESS = (rawAddress ?? '') as `0x${string}`
export const HISTORY_PAGE = 100n
export const MAX_NOTE_BYTES = 200

const base = { address: FREE_SAVINGS_ADDRESS, abi: freeSavingsAbi, chainId: CHAIN_ID } as const

/** Reads and writes for the free-form savings wallet. */
export function useFreeSavings() {
  const { address } = useAccount()
  const { t } = useI18n()
  const enabled = Boolean(address) && FREE_SAVINGS_ADDRESS !== ('' as string)
  const user = address ?? '0x0000000000000000000000000000000000000000'
  const poll = { enabled, refetchInterval: 5000 }

  const balanceQ = useReadContract({ ...base, functionName: 'balanceOf', args: [user], query: poll })
  const countQ = useReadContract({ ...base, functionName: 'entryCount', args: [user], query: poll })
  const count = countQ.data ?? 0n
  const offset = count > HISTORY_PAGE ? count - HISTORY_PAGE : 0n
  const entriesQ = useReadContract({
    ...base,
    functionName: 'getEntries',
    args: [user, offset, HISTORY_PAGE],
    query: { enabled: enabled && countQ.data !== undefined, refetchInterval: 5000 },
  })
  const allowanceQ = useReadContract({
    address: USDC_ADDRESS,
    abi: erc20Abi,
    chainId: CHAIN_ID,
    functionName: 'allowance',
    args: [user, FREE_SAVINGS_ADDRESS],
    query: poll,
  })
  const walletQ = useReadContract({
    address: USDC_ADDRESS,
    abi: erc20Abi,
    chainId: CHAIN_ID,
    functionName: 'balanceOf',
    args: [user],
    query: poll,
  })

  const { refetch: refetchBalance } = balanceQ
  const { refetch: refetchCount } = countQ
  const { refetch: refetchEntries } = entriesQ
  const { refetch: refetchAllowance } = allowanceQ
  const { refetch: refetchWallet } = walletQ

  const refetchAll = useCallback(async () => {
    await Promise.all([refetchBalance(), refetchCount(), refetchEntries(), refetchAllowance(), refetchWallet()])
  }, [refetchBalance, refetchCount, refetchEntries, refetchAllowance, refetchWallet])

  const runner = useTxRunner(refetchAll, 'free')
  const { exec } = runner
  const { writeContractAsync } = useWriteContract()
  const publicClient = usePublicClient({ chainId: CHAIN_ID })

  /** Estimated network fee, in raw USDC, for the next step. Null when it cannot be estimated. */
  const estimateStep = useCallback(
    async (step: 'approve' | 'deposit' | 'withdraw', amount: bigint, note: string): Promise<bigint | null> => {
      if (!publicClient || !address) return null
      try {
        const [gas, fees] = await Promise.all([
          step === 'approve'
            ? publicClient.estimateContractGas({ address: USDC_ADDRESS, abi: erc20Abi, functionName: 'approve', args: [FREE_SAVINGS_ADDRESS, amount], account: address })
            : step === 'withdraw'
              ? publicClient.estimateContractGas({ ...base, functionName: 'withdraw', args: [amount, note], account: address })
              : publicClient.estimateContractGas({ ...base, functionName: 'deposit', args: [amount, note], account: address }),
          publicClient.estimateFeesPerGas(),
        ])
        const perGas = fees.maxFeePerGas ?? fees.gasPrice ?? 0n
        const native = Amount.fromRaw(gas * perGas, gasTokenDecimalsFor(CHAIN_ID))
        return gasTokenToUsdc(CHAIN_ID, native, 'trunc').raw
      } catch {
        return null
      }
    },
    [publicClient, address],
  )

  const approve = useCallback(
    (amount: bigint) =>
      exec(t('free.labelApprove'), () =>
        writeContractAsync({
          address: USDC_ADDRESS,
          abi: erc20Abi,
          chainId: CHAIN_ID,
          functionName: 'approve',
          args: [FREE_SAVINGS_ADDRESS, amount],
        }),
      ),
    [exec, writeContractAsync, t],
  )

  // The hash of the last deposit sent, so the confirmation card can link to it.
  const lastHashRef = useRef<string | undefined>(undefined)

  const deposit = useCallback(
    (amount: bigint, note: string) =>
      exec(t('free.labelDeposit'), async () => {
        const hash = await writeContractAsync({ ...base, functionName: 'deposit', args: [amount, note] })
        lastHashRef.current = hash
        // The new entry takes the next position in your history; remember its transaction.
        if (address) recordFreeTx(address, count, hash)
        return hash
      }),
    [exec, writeContractAsync, t, address, count],
  )

  const withdraw = useCallback(
    (amount: bigint, note: string) =>
      exec(t('free.labelWithdraw'), async () => {
        const hash = await writeContractAsync({ ...base, functionName: 'withdraw', args: [amount, note] })
        if (address) recordFreeTx(address, count, hash)
        return hash
      }).then(announceWithdrawal),
    [exec, writeContractAsync, t, address, count],
  )

  // Newest first for display.
  const entries = useMemo(() => [...(entriesQ.data ?? [])].reverse(), [entriesQ.data])

  return {
    balance: balanceQ.data,
    count,
    entries,
    allowance: allowanceQ.data,
    walletBalance: walletQ.data,
    isLoading: enabled && (balanceQ.isLoading || entriesQ.isLoading),
    tx: runner.tx,
    busy: runner.busy,
    dismiss: runner.dismiss,
    retry: runner.retry,
    lastHash: () => lastHashRef.current as `0x${string}` | undefined,
    estimateStep,
    approve,
    deposit,
    withdraw,
  }
}
