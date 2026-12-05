import type { FineRecord } from '@/lib/groupFund'

/** The minimal event shape needed here (matches GroupEvent). */
export interface TextEvent {
  type: string
  fundId: number
  itemId?: number
  args: Record<string, string>
  block: number
  logIndex: number
  ts: number
  tx: string
}

export interface RuleText {
  name: string
  description: string
}

export interface FundTexts {
  name: string
  goalName: string
  creator: string
  /** Latest text of every rule, by rule id. */
  rules: Map<number, RuleText>
  /** Text of every rule proposal (what a member votes on), by proposal id. */
  proposals: Map<number, RuleText>
  /** Note of every case, by case id. */
  notes: Map<number, string>
  /** Reason of every spend, by spend id. */
  reasons: Map<number, string>
  /** Case ids this address already voted on, rule proposal ids, spend ids. */
  votedCases: Set<number>
  votedRules: Set<number>
  votedSpends: Set<number>
  /** This address was invited (and has not joined since). */
  invited: boolean
  /** When each case was reported / confirmed / spun (unix seconds). */
  caseTimes: Map<number, { reported?: number; confirmed?: number; committed?: number; finalized?: number }>
  /** Finished spins, ready for the hall of fame. */
  fines: FineRecord[]
}

const order = (a: TextEvent, b: TextEvent) => a.block - b.block || a.logIndex - b.logIndex

/** Reads everything the screens need that the contract keeps only in events (names, rule texts, notes, reasons, votes). */
export function fundTexts(events: readonly TextEvent[], fundId: number, me?: string): FundTexts {
  const mine = me?.toLowerCase()
  const list = events.filter((e) => e.fundId === fundId).sort(order)
  const t: FundTexts = {
    name: '', goalName: '', creator: '', rules: new Map(), proposals: new Map(), notes: new Map(), reasons: new Map(),
    votedCases: new Set(), votedRules: new Set(), votedSpends: new Set(), invited: false, caseTimes: new Map(), fines: [],
  }
  const caseInfo = new Map<number, { accused: string; ruleId: number; note: string; confirmed?: boolean; commitTs?: number }>()
  const spins = new Map<number, { outcome: number; fine: bigint }>()
  for (const e of list) {
    const a = e.args
    const times = (id: number) => {
      const cur = t.caseTimes.get(id) ?? {}
      t.caseTimes.set(id, cur)
      return cur
    }
    switch (e.type) {
      case 'FundCreated':
        t.name = a.name ?? ''
        t.goalName = a.goalName ?? ''
        t.creator = (a.creator ?? '').toLowerCase()
        break
      case 'RuleDefined':
        t.rules.set(Number(a.ruleId), { name: a.name ?? '', description: a.description ?? '' })
        break
      case 'RuleProposed':
        if (e.itemId !== undefined) t.proposals.set(e.itemId, { name: a['rule.name'] ?? '', description: a['rule.description'] ?? '' })
        break
      case 'RuleVoted':
        if (a.voter?.toLowerCase() === mine && e.itemId !== undefined) t.votedRules.add(e.itemId)
        break
      case 'CaseReported':
        if (e.itemId !== undefined) {
          t.notes.set(e.itemId, a.note ?? '')
          caseInfo.set(e.itemId, { accused: a.accused ?? '', ruleId: Number(a.ruleId ?? 0), note: a.note ?? '' })
          times(e.itemId).reported = e.ts
          if (a.reporter?.toLowerCase() === mine) t.votedCases.add(e.itemId)
        }
        break
      case 'CaseVoted':
        if (a.voter?.toLowerCase() === mine && e.itemId !== undefined) t.votedCases.add(e.itemId)
        break
      case 'CaseConfirmed':
        if (e.itemId !== undefined) times(e.itemId).confirmed = e.ts
        break
      case 'SpinCommitted':
        if (e.itemId !== undefined) times(e.itemId).committed = e.ts
        break
      case 'SpinFinalized':
        if (e.itemId !== undefined) {
          times(e.itemId).finalized = e.ts
          spins.set(e.itemId, { outcome: Number(a.outcome ?? 0), fine: BigInt(a.fine ?? '0') })
          const info = caseInfo.get(e.itemId)
          t.fines.push({
            fundId,
            caseId: e.itemId,
            accused: info?.accused ?? '',
            ruleId: info?.ruleId ?? 0,
            reason: info?.note ?? '',
            fine: BigInt(a.fine ?? '0'),
            outcome: Number(a.outcome ?? 0),
            waived: BigInt(a.fine ?? '0') === 0n,
            ts: e.ts,
          })
        }
        break
      case 'SpendProposed':
        if (e.itemId !== undefined) t.reasons.set(e.itemId, a.reason ?? '')
        break
      case 'SpendVoted':
        if (a.voter?.toLowerCase() === mine && e.itemId !== undefined) t.votedSpends.add(e.itemId)
        break
      case 'MemberInvited':
        if (a.member?.toLowerCase() === mine) t.invited = true
        break
      case 'MemberJoined':
        if (a.member?.toLowerCase() === mine) t.invited = false
        break
      default:
    }
  }
  return t
}
