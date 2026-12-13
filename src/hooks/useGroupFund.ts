import { useCallback, useMemo } from 'react'
import { keepPreviousData, useQueryClient } from '@tanstack/react-query'
import { erc20Abi, type ContractFunctionReturnType } from 'viem'
import { useAccount, usePublicClient, useReadContract, useReadContracts, useWriteContract } from 'wagmi'
import { groupFundAbi } from '@/abi/groupFund'
import { settleDeposit, trackDeposit } from '@/hooks/useDepositAttempts'
import { GROUP_ADDRESS } from '@/hooks/useGroupEvents'
import { useTxRunner } from '@/hooks/useTxRunner'
import { useI18n } from '@/i18n'
import type { MessageKey } from '@/i18n/en'
import { newestIds } from '@/lib/paging'
import { CHAIN_ID, USDC_ADDRESS } from '@/lib/savings'

const base = { address: GROUP_ADDRESS, abi: groupFundAbi, chainId: CHAIN_ID } as const
const ZERO = '0x0000000000000000000000000000000000000000' as const
const POLL = 8000

type Fn<N extends 'getFund' | 'getMember' | 'getRule' | 'getCase' | 'getRuleProposal' | 'getSpend'> = ContractFunctionReturnType<typeof groupFundAbi, 'view', N>
export type FundView = Fn<'getFund'>
export type MemberView = Fn<'getMember'>
export type RuleView = Fn<'getRule'>
export type CaseView = Fn<'getCase'>
export type RuleProposalView = Fn<'getRuleProposal'>
export type SpendView = Fn<'getSpend'>

export interface RuleInput {
  name: string
  description: string
  minFine: bigint
  maxFine: bigint
}

export interface CreateParams {
  name: string
  goalName: string
  goalAmount: bigint
  maxMembers: number
  allowWaive: boolean
  minDeposit: bigint
  fineCap: bigint
  inviteHash: `0x${string}`
}

/** Your funds, your USDC, and every action you can take (each one is a signed transaction). */
export function useGroupWallet() {
  const { address } = useAccount()
  const { t } = useI18n()
  const queryClient = useQueryClient()
  const configured = GROUP_ADDRESS !== ('' as string)
  const enabled = Boolean(address) && configured
  const user = address ?? ZERO

  const idsQ = useReadContract({ ...base, functionName: 'fundsOfPage', args: [user, 0n, 50n], query: { enabled, refetchInterval: POLL } })
  const allowanceQ = useReadContract({ address: USDC_ADDRESS, abi: erc20Abi, chainId: CHAIN_ID, functionName: 'allowance', args: [user, GROUP_ADDRESS], query: { enabled, refetchInterval: POLL } })
  const walletQ = useReadContract({ address: USDC_ADDRESS, abi: erc20Abi, chainId: CHAIN_ID, functionName: 'balanceOf', args: [user], query: { enabled, refetchInterval: POLL } })

  /** Reload everything that reads the group contract or your USDC. */
  const refetchAll = useCallback(async () => {
    await queryClient.invalidateQueries({
      predicate: (q) => {
        const key = q.queryKey[1] as { address?: string } | undefined
        const a = key?.address?.toLowerCase()
        return a === GROUP_ADDRESS.toLowerCase() || a === USDC_ADDRESS.toLowerCase()
      },
    })
  }, [queryClient])

  const runner = useTxRunner(refetchAll, 'group')
  const { writeContractAsync } = useWriteContract()
  const { exec } = runner
  // The calls below are built from names and argument lists, so the typed signature is relaxed once here.
  const rawWrite = writeContractAsync as unknown as (request: Record<string, unknown>) => Promise<`0x${string}`>

  const publicClient = usePublicClient({ chainId: CHAIN_ID })

  /**
   * Sends one transaction. For a deposit, `track` also remembers it in this browser so the fund's deposit history can show it
   * as waiting and then as done or failed (the chain only lists the ones that went through).
   */
  const send = useCallback(
    async (label: MessageKey, functionName: string, args: readonly unknown[], track?: { fundId: bigint; amount: bigint }) => {
      let sent: `0x${string}` | undefined
      const ok = await exec(t(label), async () => {
        const hash = await rawWrite({ ...base, functionName, args })
        if (track && address && track.amount > 0n) {
          sent = hash
          trackDeposit(address, { fundId: Number(track.fundId), hash, member: address.toLowerCase(), amount: track.amount.toString(), at: Date.now(), status: 'pending' })
        }
        return hash
      })
      if (sent && address) {
        if (ok) settleDeposit(address, sent, 'success')
        else {
          // It was sent but did not succeed: ask the chain whether it reverted or is still on its way.
          const receipt = await publicClient?.getTransactionReceipt({ hash: sent }).catch(() => undefined)
          if (receipt) settleDeposit(address, sent, receipt.status === 'success' ? 'success' : 'failed')
        }
      }
      return ok
    },
    [exec, rawWrite, t, address, publicClient],
  )

  const actions = useMemo(
    () => ({
      approveUsdc: (amount: bigint) =>
        exec(t('gf.label.approveUsdc'), () => writeContractAsync({ address: USDC_ADDRESS, abi: erc20Abi, chainId: CHAIN_ID, functionName: 'approve', args: [GROUP_ADDRESS, amount] })),
      createFund: (p: CreateParams, rules: RuleInput[], invitees: `0x${string}`[], amount: bigint) => send('gf.label.create', 'createFund', [p, rules, invitees, amount]),
      join: (id: bigint, rulesHash: `0x${string}`, amount: bigint) => send('gf.label.join', 'join', [id, rulesHash, amount], { fundId: id, amount }),
      joinWithCode: (id: bigint, code: `0x${string}`, rulesHash: `0x${string}`, amount: bigint) => send('gf.label.join', 'joinWithCode', [id, code, rulesHash, amount], { fundId: id, amount }),
      deposit: (id: bigint, amount: bigint) => send('gf.label.deposit', 'deposit', [id, amount], { fundId: id, amount }),
      leave: (id: bigint) => send('gf.label.leave', 'leave', [id]),
      kick: (id: bigint, who: `0x${string}`) => send('gf.label.kick', 'kick', [id, who]),
      closeFund: (id: bigint) => send('gf.label.close', 'closeFund', [id]),
      transferAdmin: (id: bigint, to: `0x${string}`) => send('gf.label.admin', 'transferAdmin', [id, to]),
      setInviteCode: (id: bigint, hash: `0x${string}`) => send('gf.label.invite', 'setInviteCode', [id, hash]),
      proposeRule: (id: bigint, kind: number, ruleId: bigint, rule: RuleInput) => send('gf.label.proposeRule', 'proposeRule', [id, kind, ruleId, rule]),
      voteRule: (id: bigint, pid: bigint, support: boolean, name: string, description: string) => send('gf.label.vote', 'voteRule', [id, pid, support, name, description]),
      report: (id: bigint, accused: `0x${string}`, ruleId: bigint, note: string) => send('gf.label.report', 'reportViolation', [id, accused, ruleId, note.trim()]),
      voteCase: (id: bigint, cid: bigint, support: boolean) => send('gf.label.vote', 'voteCase', [id, cid, support]),
      confess: (id: bigint, cid: bigint) => send('gf.label.confess', 'confess', [id, cid]),
      commitSpin: (id: bigint, cid: bigint) => send('gf.label.spin', 'commitSpin', [id, cid]),
      finalizeSpin: (id: bigint, cid: bigint) => send('gf.label.finalize', 'finalizeSpin', [id, cid]),
      proposeSpend: (id: bigint, amount: bigint, to: `0x${string}`, reason: string) => send('gf.label.proposeSpend', 'proposeSpend', [id, amount, to, reason.trim()]),
      voteSpend: (id: bigint, sid: bigint, support: boolean) => send('gf.label.vote', 'voteSpend', [id, sid, support]),
      executeSpend: (id: bigint, sid: bigint) => send('gf.label.executeSpend', 'executeSpend', [id, sid]),
      cancelSpend: (id: bigint, sid: bigint) => send('gf.label.cancelSpend', 'cancelSpend', [id, sid]),
      closeExpired: (id: bigint, kind: number, itemId: bigint) => send('gf.label.closeExpired', 'closeExpired', [id, kind, itemId]),
    }),
    [exec, send, t, writeContractAsync],
  )

  // Newest first.
  const fundIds = useMemo(() => [...(idsQ.data ?? [])].reverse(), [idsQ.data])

  return {
    address,
    configured,
    fundIds,
    isLoading: enabled && idsQ.isLoading,
    allowance: allowanceQ.data,
    walletBalance: walletQ.data,
    refetchAll,
    tx: runner.tx,
    busy: runner.busy,
    dismiss: runner.dismiss,
    retry: runner.retry,
    ...actions,
  }
}

export type GroupWallet = ReturnType<typeof useGroupWallet>

/** Which parts of a fund to read. Nothing is read for a part that is not asked for, so a tab only loads what it shows. */
export interface FundParts {
  /** Read every rule (a fund has at most 40). */
  rules?: boolean
  /** How many of the newest cases, rule proposals and spends to read (0 or missing: none). */
  cases?: number
  proposals?: number
  spends?: number
}

/** One kind of item (cases, proposals...) read as a single multicall. The old list stays on screen while a new one loads. */
function usePart<T>(functionName: 'getRule' | 'getCase' | 'getRuleProposal' | 'getSpend', id: bigint, ids: readonly number[], enabled: boolean) {
  const q = useReadContracts({
    contracts: ids.map((n) => ({ ...base, functionName, args: [id, BigInt(n)] })) as unknown as readonly never[],
    // One failed read fails the whole list, so a hiccup keeps the old list and is tried again (an empty list would look like "no rules").
    allowFailure: false,
    query: { enabled: enabled && ids.length > 0, refetchInterval: POLL, placeholderData: keepPreviousData },
  })
  const rows = (q.data ?? []) as readonly unknown[]
  const items = ids.map((n, i) => ({ id: n, view: rows[i] as T | undefined }))
  return { items, isLoading: enabled && ids.length > 0 && q.isLoading, isFetching: q.isFetching, error: q.error }
}

/**
 * Everything onchain about one fund: its settings and your membership always, and the rules, cases, rule proposals and
 * spends only when `parts` asks for them (the open tab decides). Lists are read newest first, one page at a time.
 */
export function useGroupFund(fundId: bigint | null, parts: FundParts = {}) {
  const { address } = useAccount()
  const enabled = fundId !== null && GROUP_ADDRESS !== ('' as string)
  const id = fundId ?? 0n
  const fundQ = useReadContract({ ...base, functionName: 'getFund', args: [id], query: { enabled, refetchInterval: POLL } })
  const memberQ = useReadContract({ ...base, functionName: 'getMember', args: [id, address ?? ZERO], query: { enabled: enabled && Boolean(address), refetchInterval: POLL } })
  const fund = fundQ.data

  const totals = {
    rules: Number(fund?.ruleCount ?? 0),
    cases: Number(fund?.caseCount ?? 0),
    proposals: Number(fund?.ruleProposalCount ?? 0),
    spends: Number(fund?.spendCount ?? 0),
  }
  const ready = enabled && fund !== undefined
  const ruleIds = useMemo(() => (parts.rules ? Array.from({ length: totals.rules }, (_, i) => i) : []), [parts.rules, totals.rules])
  const caseIds = useMemo(() => newestIds(totals.cases, parts.cases ?? 0), [totals.cases, parts.cases])
  const proposalIds = useMemo(() => newestIds(totals.proposals, parts.proposals ?? 0), [totals.proposals, parts.proposals])
  const spendIds = useMemo(() => newestIds(totals.spends, parts.spends ?? 0), [totals.spends, parts.spends])

  const rulesP = usePart<RuleView>('getRule', id, ruleIds, ready)
  const casesP = usePart<CaseView>('getCase', id, caseIds, ready)
  const proposalsP = usePart<RuleProposalView>('getRuleProposal', id, proposalIds, ready)
  const spendsP = usePart<SpendView>('getSpend', id, spendIds, ready)

  const me = address?.toLowerCase()
  return {
    fund,
    member: memberQ.data,
    isMember: Boolean(memberQ.data?.joined),
    isAdmin: Boolean(fund && me && fund.admin.toLowerCase() === me),
    rules: rulesP.items.map((r) => r.view),
    cases: casesP.items,
    proposals: proposalsP.items,
    spends: spendsP.items,
    /** How many exist in total, to show "x of y" and "show more". */
    totals,
    /** The fund itself is loading for the first time. */
    isLoading: enabled && fundQ.isLoading,
    /** One of the requested lists is loading for the first time (a refresh keeps the old list on screen). */
    partsError: rulesP.error ?? casesP.error ?? proposalsP.error ?? spendsP.error ?? null,
    /** A list could not be read and there is no older copy to show. */
    partsFailed: Boolean(rulesP.error ?? casesP.error ?? proposalsP.error ?? spendsP.error) && [rulesP, casesP, proposalsP, spendsP].some((p) => p.error && p.items.length > 0 && p.items.every((x) => x.view === undefined)),
    partsLoading: rulesP.isLoading || casesP.isLoading || proposalsP.isLoading || spendsP.isLoading,
    error: fundQ.error ?? null,
  }
}

export type GroupFundData = ReturnType<typeof useGroupFund>
