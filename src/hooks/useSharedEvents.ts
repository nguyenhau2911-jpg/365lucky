import { useCallback, useEffect, useRef, useState } from 'react'
import type { AbiEvent, PublicClient } from 'viem'
import { usePublicClient } from 'wagmi'
import { sharedSavingsAbi } from '@/abi/sharedSavings'
import { blockTimes, LOG_CHUNK, pool, readAdaptive, splitRanges } from '@/lib/chainScan'
import { CHAIN_ID } from '@/lib/savings'

const raw = import.meta.env.VITE_SHARED_SAVINGS_CONTRACT as string | undefined
export const SHARED_ADDRESS = (raw ?? '') as `0x${string}`
const rawBlock = import.meta.env.VITE_SHARED_SAVINGS_DEPLOY_BLOCK as string | undefined
const DEPLOY_BLOCK = rawBlock && /^\d+$/.test(rawBlock) ? Number(rawBlock) : null
const FALLBACK_LOOKBACK = 30_000
const CACHE_KEY = `lucky365-shared-events:${SHARED_ADDRESS.toLowerCase()}`

/** One thing that happened in a shared wallet, read from the contract's event log. */
export interface VaultEvent {
  type: 'VaultCreated' | 'Deposited' | 'ProposalCreated' | 'ProposalApproved' | 'ProposalExecuted' | 'ProposalCancelled' | 'MemberAdded' | 'MemberRemoved' | 'ThresholdChanged'
  vaultId: number
  /** Who did it (lowercase address). */
  actor: string
  /** USDC base units as text, or the new threshold for ThresholdChanged. */
  amount?: string
  proposalId?: number
  /** Proposal kind for ProposalCreated: 0 withdraw, 1 add member, 2 remove member, 3 change threshold. */
  kind?: number
  block: number
  logIndex: number
  ts: number
  tx: `0x${string}`
}

interface Cache {
  v: 1
  lastBlock: number
  events: VaultEvent[]
}

function load(): Cache | null {
  try {
    const c = JSON.parse(localStorage.getItem(CACHE_KEY) ?? 'null') as Cache | null
    return c && c.v === 1 && Array.isArray(c.events) ? c : null
  } catch {
    return null
  }
}
function save(c: Cache): void {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(c))
  } catch {
    /* storage unavailable or full */
  }
}

/**
 * Only the contract's own events are requested. Asking for every event in the ABI (15 topics, with the OpenZeppelin ones)
 * is rejected by the Arc Testnet node; the nine below work (tested).
 */
const TYPES = new Set(['VaultCreated', 'Deposited', 'ProposalCreated', 'ProposalApproved', 'ProposalExecuted', 'ProposalCancelled', 'MemberAdded', 'MemberRemoved', 'ThresholdChanged'])

const OWN_EVENTS = (sharedSavingsAbi.filter((x) => x.type === 'event') as unknown as AbiEvent[]).filter((e) => TYPES.has(e.name))

interface State {
  events: VaultEvent[]
  scanning: boolean
  error: string | null
  progress: { done: number; total: number } | null
}

async function scan(client: PublicClient, emit: (u: (s: State) => State) => void): Promise<void> {
  try {
    const head = Number(await client.getBlockNumber())
    const cache = load()
    const start = cache ? cache.lastBlock + 1 : (DEPLOY_BLOCK ?? Math.max(0, head - FALLBACK_LOOKBACK))
    const total = Math.max(0, head - start + 1)
    const known = new Map<number, number>()
    for (const e of cache?.events ?? []) known.set(e.block, e.ts)
    let events = cache?.events ?? []
    let done = 0
    emit((s) => ({ ...s, progress: { done, total } }))

    const read = async (from: number, to: number): Promise<VaultEvent[]> => {
      const logs = await client.getLogs({ address: SHARED_ADDRESS, events: OWN_EVENTS, fromBlock: BigInt(from), toBlock: BigInt(to) })
      return logs.flatMap((log) => {
        const type = (log as { eventName?: string }).eventName ?? ''
        if (!TYPES.has(type) || log.blockNumber === null || log.logIndex === null || !log.transactionHash) return []
        const a = (log as { args: unknown }).args as { creator?: string; member?: string; proposer?: string; executor?: string; vaultId?: bigint; proposalId?: bigint; kind?: number; amount?: bigint; newThreshold?: number }
        const actor = (a.creator ?? a.member ?? a.proposer ?? a.executor ?? '').toLowerCase()
        const amount = type === 'ThresholdChanged' ? a.newThreshold : a.amount
        return [
          {
            type: type as VaultEvent['type'],
            vaultId: Number(a.vaultId),
            actor,
            amount: amount === undefined ? undefined : amount.toString(),
            proposalId: a.proposalId === undefined ? undefined : Number(a.proposalId),
            kind: a.kind === undefined ? undefined : Number(a.kind),
            block: Number(log.blockNumber),
            logIndex: Number(log.logIndex),
            ts: 0,
            tx: log.transactionHash,
          },
        ]
      })
    }

    const ranges = splitRanges(start, head, LOG_CHUNK)
    for (let i = 0; i < ranges.length; i += 8) {
      const batch = ranges.slice(i, i + 8)
      const found: VaultEvent[] = []
      await pool(batch, 4, async (r) => {
        found.push(...(await readAdaptive(r.from, r.to, read)))
        done += r.to - r.from + 1
        emit((s) => ({ ...s, progress: { done, total } }))
      })
      await blockTimes(client, found.map((e) => e.block), known)
      const keys = new Set(events.map((e) => `${e.block}:${e.logIndex}`))
      events = [...events, ...found.map((e) => ({ ...e, ts: known.get(e.block) ?? 0 })).filter((e) => e.ts > 0 && !keys.has(`${e.block}:${e.logIndex}`))]
      save({ v: 1, lastBlock: batch[batch.length - 1].to, events })
      emit((s) => ({ ...s, events }))
    }
    if (ranges.length === 0) save({ v: 1, lastBlock: cache?.lastBlock ?? head, events })
    emit((s) => ({ ...s, scanning: false, progress: null }))
  } catch (err) {
    emit((s) => ({ ...s, scanning: false, error: String((err as { shortMessage?: string }).shortMessage ?? (err as Error).message ?? 'error').slice(0, 200) }))
  }
}

/** Every event of the shared-wallet contract, kept in this browser. Later visits only read new blocks. */
export function useSharedEvents() {
  const client = usePublicClient({ chainId: CHAIN_ID })
  const [state, setState] = useState<State>(() => ({ events: load()?.events ?? [], scanning: true, error: null, progress: null }))
  const running = useRef(false)

  const run = useCallback(async () => {
    if (!client || running.current) return
    running.current = true
    try {
      await scan(client, setState)
    } finally {
      running.current = false
    }
  }, [client])

  useEffect(() => {
    void run()
  }, [run])

  const refresh = useCallback(async () => {
    setState((s) => ({ ...s, scanning: true, error: null }))
    await run()
  }, [run])

  return { ...state, refresh }
}
