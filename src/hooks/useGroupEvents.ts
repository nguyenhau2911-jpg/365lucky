import { useCallback, useEffect, useRef, useState } from 'react'
import { decodeEventLog, type AbiEvent, type Log, type PublicClient } from 'viem'
import { usePublicClient } from 'wagmi'
import { groupFundAbi } from '@/abi/groupFund'
import { blockTimes, LOG_CHUNK, pool, readAdaptive, splitRanges } from '@/lib/chainScan'
import { CHAIN_ID } from '@/lib/savings'

const raw = import.meta.env.VITE_GROUP_FUND_CONTRACT as string | undefined
export const GROUP_ADDRESS = (raw ?? '') as `0x${string}`
const rawBlock = import.meta.env.VITE_GROUP_FUND_DEPLOY_BLOCK as string | undefined
const DEPLOY_BLOCK = rawBlock && /^\d+$/.test(rawBlock) ? Number(rawBlock) : null
const FALLBACK_LOOKBACK = 30_000
const CACHE_KEY = `lucky365-group-events:${GROUP_ADDRESS.toLowerCase()}`

/** One thing that happened in a group fund, read from the contract's event log. Every argument is kept as text. */
export interface GroupEvent {
  type: string
  fundId: number
  /** Case, proposal or spend id when the event has one. */
  itemId?: number
  args: Record<string, string>
  block: number
  logIndex: number
  ts: number
  tx: `0x${string}`
}

interface Cache {
  v: 1
  lastBlock: number
  events: GroupEvent[]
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

const SKIP = new Set(['Initialized', 'OwnershipTransferStarted', 'OwnershipTransferred', 'Upgraded', 'UpgradeScheduled', 'UpgradeCancelled'])
const OWN_EVENTS = (groupFundAbi.filter((x) => x.type === 'event') as unknown as AbiEvent[]).filter((e) => !SKIP.has(e.name))
const OWN_NAMES = new Set(OWN_EVENTS.map((e) => e.name))

/** Reads a raw log with the contract's ABI. Logs that are not one of the group fund's own events (upgrades, ownership) are dropped. */
function decode(log: Log): (Log & { eventName: string; args: unknown }) | null {
  try {
    const d = decodeEventLog({ abi: groupFundAbi, data: log.data, topics: log.topics })
    if (!OWN_NAMES.has(d.eventName)) return null
    return { ...log, eventName: d.eventName, args: d.args }
  } catch {
    return null
  }
}

interface State {
  events: GroupEvent[]
  scanning: boolean
  error: string | null
  progress: { done: number; total: number } | null
}

const text = (v: unknown): string => (typeof v === 'string' ? v : typeof v === 'bigint' || typeof v === 'number' || typeof v === 'boolean' ? String(v) : '')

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

    const read = async (from: number, to: number): Promise<GroupEvent[]> => {
      const out: GroupEvent[] = []
      {
        // One request per range: with no event filter the node has no limit on signatures, and the contract's own logs are few.
        const logs = await client.getLogs({ address: GROUP_ADDRESS, fromBlock: BigInt(from), toBlock: BigInt(to) })
        for (const raw of logs) {
          const log = decode(raw)
          if (!log || log.blockNumber === null || log.logIndex === null || !log.transactionHash) continue
          const a = ((log as { args?: unknown }).args ?? {}) as Record<string, unknown>
          const args: Record<string, string> = {}
          for (const [k, v] of Object.entries(a)) {
            if (v !== null && typeof v === 'object') {
              for (const [k2, v2] of Object.entries(v as Record<string, unknown>)) args[`${k}.${k2}`] = text(v2)
            } else args[k] = text(v)
          }
          const itemId = args.caseId ?? args.proposalId ?? args.spendId ?? args.itemId
          out.push({
            type: (log as { eventName?: string }).eventName ?? '',
            fundId: Number(args.fundId ?? 0),
            itemId: itemId === undefined ? undefined : Number(itemId),
            args,
            block: Number(log.blockNumber),
            logIndex: Number(log.logIndex),
            ts: 0,
            tx: log.transactionHash,
          })
        }
      }
      return out
    }

    const ranges = splitRanges(start, head, LOG_CHUNK)
    for (let i = 0; i < ranges.length; i += 6) {
      const batch = ranges.slice(i, i + 6)
      const found: GroupEvent[] = []
      await pool(batch, 3, async (r) => {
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

/** Every event of the group fund contract, kept in this browser. Later visits only read new blocks. */
export function useGroupEvents() {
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

export type GroupEvents = ReturnType<typeof useGroupEvents>
