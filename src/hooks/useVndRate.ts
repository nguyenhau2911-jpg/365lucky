import { useReadContract } from 'wagmi'
import { savingsAbi } from '@/abi/savings'
import { CHAIN_ID, SAVINGS_ADDRESS } from '@/lib/savings'

/** Fixed VND per USDC rate stored in the savings contract (undefined until loaded). */
export function useVndRate(): bigint | undefined {
  const { data } = useReadContract({
    address: SAVINGS_ADDRESS,
    abi: savingsAbi,
    chainId: CHAIN_ID,
    functionName: 'vndPerUsdc',
    query: { staleTime: Infinity },
  })
  return data
}
