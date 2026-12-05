import { describe, expect, test } from 'bun:test'
import { backupFileName, buildBackup, commitmentOf, parseBackup } from '@/lib/backup'
import type { Address, Hex } from 'viem'

const USER = '0x5B12Ce46C7194aD57d143bC22847224047b1Ef42' as Address
const OTHER = '0x000000000000000000000000000000000000dEaD' as Address
const CONTRACT = '0x9d76a8e714eaab0cb5eb2bd75c398cc0ebc5a206'
const secretA = ('0x' + '11'.repeat(32)) as Hex
const secretB = ('0x' + '22'.repeat(32)) as Hex
const secrets = { [commitmentOf(secretA, USER)]: secretA, [commitmentOf(secretB, USER)]: secretB }

describe('secret backup', () => {
  const file = JSON.stringify(buildBackup(USER, CONTRACT, secrets, 1_700_000_000_000))

  test('a file you exported can be imported again', () => {
    const result = parseBackup(file, { address: USER, contract: CONTRACT })
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.count).toBe(2)
      expect(Object.values(result.backup.secrets).sort()).toEqual([secretA, secretB].sort())
    }
  })
  test('refuses another wallet or another contract', () => {
    expect(parseBackup(file, { address: OTHER, contract: CONTRACT })).toEqual({ ok: false, reason: 'address' })
    expect(parseBackup(file, { address: USER, contract: '0x0000000000000000000000000000000000000001' })).toEqual({ ok: false, reason: 'contract' })
  })
  test('refuses damaged, empty and tampered files', () => {
    expect(parseBackup('not json', { address: USER, contract: CONTRACT })).toEqual({ ok: false, reason: 'invalid' })
    expect(parseBackup('{"app":"other"}', { address: USER, contract: CONTRACT })).toEqual({ ok: false, reason: 'invalid' })
    const empty = JSON.stringify(buildBackup(USER, CONTRACT, {}, 1))
    expect(parseBackup(empty, { address: USER, contract: CONTRACT })).toEqual({ ok: false, reason: 'empty' })
    // A secret that does not match its commitment must never be accepted.
    const wrong = JSON.stringify(buildBackup(USER, CONTRACT, { [commitmentOf(secretA, USER)]: secretB }, 1))
    expect(parseBackup(wrong, { address: USER, contract: CONTRACT })).toEqual({ ok: false, reason: 'secret' })
    const bad = JSON.parse(file) as { version: number }
    bad.version = 2
    expect(parseBackup(JSON.stringify(bad), { address: USER, contract: CONTRACT })).toEqual({ ok: false, reason: 'version' })
  })
  test('the file name is readable', () => {
    expect(backupFileName(USER, Date.UTC(2026, 10, 9))).toBe('365lucky-backup-5b12ce-2026-11-09.json')
  })
})
