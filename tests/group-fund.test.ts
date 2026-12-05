import { describe, expect, test } from 'bun:test'
import { buildHall, buildInviteLink, goalPct, inviteHashOf, neededVotes, newInviteCode, parseInviteParams, wheelSlots, type FineRecord } from '@/lib/groupFund'

const A = '0x1111111111111111111111111111111111111111'
const B = '0x2222222222222222222222222222222222222222'
const C = '0x3333333333333333333333333333333333333333'

const rec = (caseId: number, accused: string, ruleId: number, fine: bigint, ts: number, waived = false): FineRecord => ({
  fundId: 1, caseId, accused, ruleId, reason: 'x', fine, outcome: 0, waived, ts,
})

describe('group fund helpers', () => {
  test('majority is more than half of the eligible voters', () => {
    expect([1, 2, 3, 4, 5, 9, 10].map(neededVotes)).toEqual([1, 2, 2, 3, 3, 5, 6])
  })

  test('wheel slots follow the contract formula', () => {
    const s = wheelSlots(10_000_000n, 17_000_000n, false)
    expect(s.map((x) => x.amount)).toEqual([10_000_000n, 11_000_000n, 12_000_000n, 13_000_000n, 14_000_000n, 15_000_000n, 16_000_000n, 17_000_000n])
    const w = wheelSlots(1_000_000n, 1_000_003n, true)
    expect(w).toHaveLength(9)
    expect(w[8]).toEqual({ amount: 0n, waive: true })
    expect(w[1].amount).toBe(1_000_000n) // 3 * 1 / 7 rounds down
    expect(w[7].amount).toBe(1_000_003n)
    expect(wheelSlots(5n, 5n, false).every((x) => x.amount === 5n)).toBe(true)
  })

  test('invite codes hash the way the contract does', () => {
    const { code, hash } = newInviteCode()
    expect(code).toMatch(/^0x[0-9a-f]{32}$/)
    expect(inviteHashOf(code)).toBe(hash)
    expect(newInviteCode().code).not.toBe(code)
  })

  test('invite links round trip and reject junk', () => {
    const link = buildInviteLink('https://app.example/path', 7, '0x00112233445566778899aabbccddeeff')
    expect(link).toBe('https://app.example/path?quy=7&ma=0x00112233445566778899aabbccddeeff')
    expect(parseInviteParams(new URL(link).search)).toEqual({ fundId: 7, code: '0x00112233445566778899aabbccddeeff' })
    expect(parseInviteParams('?quy=3')).toEqual({ fundId: 3, code: undefined })
    expect(parseInviteParams('?quy=0')).toBeNull()
    expect(parseInviteParams('?quy=abc')).toBeNull()
    expect(parseInviteParams('')).toBeNull()
    expect(parseInviteParams('?quy=2&ma=notHex')?.code).toBeUndefined()
  })

  test('goal progress is capped', () => {
    expect(goalPct(0n, 100n)).toBe(0)
    expect(goalPct(25n, 100n)).toBe(25)
    expect(goalPct(1n, 3n)).toBe(33.3)
    expect(goalPct(500n, 100n)).toBe(100)
    expect(goalPct(5n, 0n)).toBe(0)
  })

  test('hall of fame and shame', () => {
    const records = [rec(1, A, 0, 5_000_000n, 100), rec(2, A, 0, 7_000_000n, 200), rec(3, B, 1, 9_000_000n, 300), rec(4, C, 1, 0n, 400, true), rec(5, A, 1, 6_000_000n, 500)]
    const h = buildHall(records, [A, B, C])
    expect(h.blacklist.map((m) => [m.member, m.fines, m.total])).toEqual([[A, 3, 18_000_000n], [B, 1, 9_000_000n]])
    expect(h.goldList).toEqual([C]) // a waived spin is not a fine
    expect(h.perRule).toEqual([{ ruleId: 0, total: 12_000_000n, count: 2 }, { ruleId: 1, total: 15_000_000n, count: 2 }].sort((a, b) => (a.total < b.total ? 1 : -1)))
    expect(h.kingRule).toBe(0)
    expect(h.history.map((x) => x.caseId)).toEqual([5, 4, 3, 2, 1])
    expect(buildHall([], [A]).goldList).toEqual([A])
  })
})
