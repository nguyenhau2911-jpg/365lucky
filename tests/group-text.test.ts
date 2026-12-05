import { describe, expect, test } from 'bun:test'
import { fundTexts, type TextEvent } from '@/lib/groupText'

const ME = '0xAaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'
const OTHER = '0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb'
let n = 0
const ev = (type: string, fundId: number, args: Record<string, string>, itemId?: number): TextEvent => ({ type, fundId, itemId, args, block: ++n, logIndex: 0, ts: 1000 + n, tx: '0x' })

describe('group fund texts from events', () => {
  test('reads names, rules, notes, reasons, votes and fines', () => {
    const events = [
      ev('FundCreated', 1, { creator: OTHER, name: 'Hội cà phê', goalName: 'Đi Đà Lạt' }),
      ev('RuleDefined', 1, { ruleId: '0', name: 'Đi muộn', description: 'Trễ quá 15 phút' }),
      ev('RuleDefined', 1, { ruleId: '0', name: 'Đi muộn (mới)', description: 'Trễ quá 10 phút' }),
      ev('RuleProposed', 1, { proposalId: '2', 'rule.name': 'Bùng kèo', 'rule.description': 'Không báo trước' }, 2),
      ev('RuleVoted', 1, { proposalId: '2', voter: ME.toLowerCase(), support: 'true' }, 2),
      ev('CaseReported', 1, { caseId: '1', accused: ME, reporter: OTHER, ruleId: '0', note: 'trễ 30 phút' }, 1),
      ev('CaseVoted', 1, { caseId: '1', voter: ME, support: 'false' }, 1),
      ev('CaseConfirmed', 1, { caseId: '1', confirmer: OTHER }, 1),
      ev('SpinFinalized', 1, { caseId: '1', outcome: '3', fine: '12000000', fallbackUsed: 'false' }, 1),
      ev('SpendProposed', 1, { spendId: '4', proposer: OTHER, recipient: ME, amount: '5000000', reason: 'Tiền cà phê' }, 4),
      ev('SpendVoted', 1, { spendId: '4', voter: ME, support: 'true' }, 4),
      ev('MemberInvited', 1, { member: ME }),
      ev('FundCreated', 2, { creator: ME, name: 'Quỹ khác', goalName: 'x' }),
    ]
    const t = fundTexts(events, 1, ME)
    expect(t.name).toBe('Hội cà phê')
    expect(t.goalName).toBe('Đi Đà Lạt')
    expect(t.creator).toBe(OTHER.toLowerCase())
    expect(t.rules.get(0)).toEqual({ name: 'Đi muộn (mới)', description: 'Trễ quá 10 phút' })
    expect(t.proposals.get(2)).toEqual({ name: 'Bùng kèo', description: 'Không báo trước' })
    expect(t.notes.get(1)).toBe('trễ 30 phút')
    expect(t.reasons.get(4)).toBe('Tiền cà phê')
    expect([...t.votedRules]).toEqual([2])
    expect([...t.votedCases]).toEqual([1])
    expect([...t.votedSpends]).toEqual([4])
    expect(t.invited).toBe(true)
    expect(t.caseTimes.get(1)?.confirmed).toBeGreaterThan(0)
    expect(t.fines).toHaveLength(1)
    expect(t.fines[0]).toMatchObject({ caseId: 1, accused: ME, ruleId: 0, reason: 'trễ 30 phút', fine: 12_000_000n, waived: false })
    expect(fundTexts(events, 2, ME).name).toBe('Quỹ khác')
    const joined = fundTexts([...events, ev('MemberJoined', 1, { member: ME })], 1, ME)
    expect(joined.invited).toBe(false)
  })
})
