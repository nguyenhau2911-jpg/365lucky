import { describe, expect, test } from 'bun:test'
import { depositRowsFromEvents, loadAttempts, mergeDeposits, recordAttempt, updateAttempt, type DepositAttempt, type DepositEvent } from '@/lib/groupDeposits'

const A = '0xAAaaAAaaAAaaAAaaAAaaAAaaAAaaAAaaAAaaAAaa'
const B = '0xBBbbBBbbBBbbBBbbBBbbBBbbBBbbBBbbBBbbBBbb'
const hash = (n: number) => `0x${n.toString(16).padStart(64, '0')}` as `0x${string}`

const ev = (n: number, fundId: number, member: string, received: string, type = 'Deposited'): DepositEvent => ({ type, fundId, args: { member, received, depositBalance: received }, block: 100 + n, logIndex: 0, ts: 1_700_000_000 + n * 60, tx: hash(n) })

function memoryStore() {
  const data = new Map<string, string>()
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) }
}

const attempt = (n: number, status: DepositAttempt['status'], fundId = 1): DepositAttempt => ({ fundId, hash: hash(n), member: A, amount: '5000000', at: 1_800_000_000_000 + n, status })

describe('deposit rows from the chain', () => {
  test('only Deposited events of that fund count, newest first, in USDC base units', () => {
    const rows = depositRowsFromEvents([ev(1, 1, A, '10000000'), ev(2, 2, B, '3000000'), ev(3, 1, B, '2500000'), ev(4, 1, A, '1', 'MemberLeft')], 1)
    expect(rows.map((r) => r.amount)).toEqual([2_500_000n, 10_000_000n])
    expect(rows.every((r) => r.status === 'success')).toBe(true)
    expect(rows[0].member).toBe(B.toLowerCase())
    expect(rows[0].at).toBe((1_700_000_000 + 3 * 60) * 1000)
  })

  test('a join that pays nothing is not a deposit', () => {
    expect(depositRowsFromEvents([ev(1, 1, A, '0')], 1)).toEqual([])
  })

  test('joining a fund (which also emits MemberJoined) shows once', () => {
    const joined: DepositEvent = { ...ev(1, 1, A, '7000000', 'MemberJoined'), logIndex: 1 }
    const rows = depositRowsFromEvents([ev(1, 1, A, '7000000'), joined], 1)
    expect(rows).toHaveLength(1)
  })

  test('a broken amount is skipped, not shown', () => {
    expect(depositRowsFromEvents([ev(1, 1, A, 'not a number')], 1)).toEqual([])
  })
})

describe('merging with the deposits this browser sent', () => {
  test('waiting and failed deposits are added, the chain keeps the successes', () => {
    const onchain = depositRowsFromEvents([ev(1, 1, A, '10000000')], 1)
    const rows = mergeDeposits(onchain, [attempt(9, 'pending'), attempt(8, 'failed')], 1)
    expect(rows.map((r) => r.status).sort()).toEqual(['failed', 'pending', 'success'])
  })

  test('a sent deposit the chain already shows is not repeated', () => {
    const onchain = depositRowsFromEvents([ev(1, 1, A, '10000000')], 1)
    const rows = mergeDeposits(onchain, [attempt(1, 'pending')], 1)
    expect(rows).toHaveLength(1)
    expect(rows[0].status).toBe('success')
  })

  test('deposits to other funds stay out', () => {
    expect(mergeDeposits([], [attempt(5, 'failed', 2)], 1)).toEqual([])
  })

  test('newest first', () => {
    const rows = mergeDeposits(depositRowsFromEvents([ev(1, 1, A, '1000000')], 1), [attempt(2, 'pending')], 1)
    expect(rows[0].status).toBe('pending')
  })
})

describe('remembering what this browser sent', () => {
  test('record, update and read back, once per hash', () => {
    const store = memoryStore()
    recordAttempt(store, A, attempt(1, 'pending'))
    recordAttempt(store, A, attempt(1, 'pending'))
    expect(loadAttempts(store, A)).toHaveLength(1)
    updateAttempt(store, A, hash(1), 'failed')
    expect(loadAttempts(store, A)[0].status).toBe('failed')
  })

  test('each wallet has its own list', () => {
    const store = memoryStore()
    recordAttempt(store, A, attempt(1, 'pending'))
    expect(loadAttempts(store, B)).toEqual([])
  })

  test('damaged storage reads as empty', () => {
    const store = memoryStore()
    store.setItem(`lucky365-group-deposits:${A.toLowerCase()}`, '{oops')
    expect(loadAttempts(store, A)).toEqual([])
    store.setItem(`lucky365-group-deposits:${A.toLowerCase()}`, JSON.stringify([{ nope: true }, attempt(1, 'pending')]))
    expect(loadAttempts(store, A)).toHaveLength(1)
  })

  test('updating an unknown hash changes nothing', () => {
    const store = memoryStore()
    recordAttempt(store, A, attempt(1, 'pending'))
    updateAttempt(store, A, hash(7), 'failed')
    expect(loadAttempts(store, A)[0].status).toBe('pending')
  })
})
