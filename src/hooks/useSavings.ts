import { useCallback, useMemo } from 'react'
import { erc20Abi } from 'viem'
import { useAccount, useBlockNumber, useReadContracts } from 'wagmi'
import { savingsAbi } from '@/abi/savings'
import {
  CHAIN_ID,
  DrawState,
  PlanStatus,
  SAVINGS_ADDRESS,
  USDC_ADDRESS,
  type DrawStateValue,
} from '@/lib/savings'

/** Small things that change with every action: read together every few seconds. */
const LIGHT_POLL_MS = 5000
/** The two 365-entry lists. They only change when you act (and then they are read again at once), so they are read less often. */
const HEAVY_POLL_MS = 30_000

/** Everything the UI needs, read live from the contract and the USDC token. */
export function useSavings() {
  const { address } = useAccount()
  const enabled = Boolean(address)
  const user = address ?? '0x0000000000000000000000000000000000000000'
  const base = { address: SAVINGS_ADDRESS, abi: savingsAbi, chainId: CHAIN_ID } as const

  // One multicall for the light reads instead of five separate calls, and one for the long lists.
  const lightQ = useReadContracts({
    contracts: [
      { ...base, functionName: 'getPlan', args: [user] },
      { ...base, functionName: 'getDrawState', args: [user] },
      { ...base, functionName: 'instantDraws', args: [user] },
      { address: USDC_ADDRESS, abi: erc20Abi, chainId: CHAIN_ID, functionName: 'balanceOf', args: [user] },
      { address: USDC_ADDRESS, abi: erc20Abi, chainId: CHAIN_ID, functionName: 'allowance', args: [user, SAVINGS_ADDRESS] },
    ] as const,
    // One failed read fails the whole group, so a hiccup keeps the old answer and is tried again, instead of looking like "no plan".
    allowFailure: false,
    query: { enabled, refetchInterval: LIGHT_POLL_MS },
  })
  const heavyQ = useReadContracts({
    contracts: [
      { ...base, functionName: 'getDraws', args: [user] },
      { ...base, functionName: 'getRemainingNumbers', args: [user] },
    ] as const,
    allowFailure: false,
    query: { enabled, refetchInterval: HEAVY_POLL_MS },
  })
  // Values that never change are read once and kept.
  const constantsQ = useReadContracts({
    contracts: [
      { ...base, functionName: 'vndPerUsdc' },
      { ...base, functionName: 'totalPlanTargetUsdc' },
    ] as const,
    allowFailure: false,
    query: { staleTime: Infinity, gcTime: Infinity },
  })
  const { data: blockNumber } = useBlockNumber({ chainId: CHAIN_ID, watch: true })

  // A disconnected wallet has no data. (A manual refetch ignores `enabled`, so never trust the query data alone.)
  const light = enabled ? lightQ.data : undefined
  const heavy = enabled ? heavyQ.data : undefined
  const planTuple = light?.[0]
  const stateTuple = light?.[1]
  const drawsData = heavy?.[0]
  const remainingData = heavy?.[1]
  const planId = planTuple ? planTuple[0] : 0n
  const plan = planTuple ? (planTuple[1]) : undefined
  const planLive = plan !== undefined && (plan.status === PlanStatus.Active || plan.status === PlanStatus.Completed)
  // A withdrawn or cancelled plan starts over: no draws are shown for it.
  const draws = useMemo(() => (drawsData && planLive ? [...drawsData] : []), [drawsData, planLive])
  const drawState = (stateTuple ? Number(stateTuple[0]) : DrawState.NoPlan) as DrawStateValue
  const commitBlock = stateTuple ? stateTuple[1] : 0n
  const nextDayStart = stateTuple ? Number(stateTuple[2]) : 0

  const remainingList = useMemo(() => (remainingData ?? []).map((n) => Number(n)), [remainingData])
  const remainingSet = useMemo(() => new Set((remainingData ?? []).map((n) => Number(n))), [remainingData])

  const { refetch: refetchLight } = lightQ
  const { refetch: refetchHeavy } = heavyQ
  const refetchAll = useCallback(async () => {
    if (!enabled) return
    await Promise.all([refetchLight(), refetchHeavy()])
  }, [enabled, refetchLight, refetchHeavy])

  return {
    address,
    planId,
    plan,
    draws,
    drawState,
    instantDraws: light?.[2] ?? false,
    commitBlock,
    nextDayStart,
    remainingList,
    remainingSet,
    vndPerUsdc: constantsQ.data?.[0],
    targetRaw: constantsQ.data?.[1],
    balance: light?.[3],
    allowance: light?.[4],
    blockNumber,
    isLoading: enabled && lightQ.isLoading,
    isError: lightQ.isError,
    /** Fresh data is on its way while the old data stays on screen. */
    isFetching: enabled && !lightQ.isLoading && (lightQ.isFetching || heavyQ.isFetching),
    refetchAll,
  }
}

export type SavingsView = ReturnType<typeof useSavings>
