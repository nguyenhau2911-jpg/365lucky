import { describe, expect, test } from 'bun:test'
import { AVATAR_IDS, BACKGROUNDS, clearProfile, cleanName, displayName, graphemeCount, loadProfile, looksOfficial, profileKey, saveProfile, shortAddress, validateName } from '@/lib/profile'

const A = '0xe9df08285a3c9be40b52c95710cd5b71f507525a'
const B = '0x1111111111111111111111111111111111111111'
const err = (s: string) => {
  const r = validateName(s)
  return r.ok ? 'ok' : r.error
}

describe('display name', () => {
  test('accepts Vietnamese, emoji, digits and simple punctuation', () => {
    for (const n of ['Lan', 'Nguyễn Văn A', 'Đặng Thị Mỹ', 'Heo Đất 🐷', '🐷🐷', 'Bé Na_01', "O'Neil", 'Ngọc-Anh', 'Mai 👩🏽‍🚀', '🇻🇳 Việt']) expect(err(n)).toBe('ok')
  })

  test('counts what people see: emoji sequences and flags are one character', () => {
    expect(graphemeCount('👩🏽‍🚀')).toBe(1)
    expect(graphemeCount('🇻🇳')).toBe(1)
    expect(graphemeCount('Việt')).toBe(4)
    expect(err('👩🏽‍🚀')).toBe('short')
    expect(err('A')).toBe('short')
    expect(err('')).toBe('short')
    expect(err('   ')).toBe('short')
    expect(err('a'.repeat(20))).toBe('ok')
    expect(err('a'.repeat(21))).toBe('long')
    expect(err('🐷'.repeat(20))).toBe('ok')
    expect(err('🐷'.repeat(21))).toBe('long')
    // Decomposed accents count the same as composed ones.
    expect(validateName('Vie\u0323\u0302t Nam')).toEqual({ ok: true, name: 'Việt Nam' })
  })

  test('blocks names that look like a wallet address', () => {
    for (const n of ['0x', '0xAb12', '0X1234abcd', '  0xdead', '0xe9df08285a3c9be40b52c95710cd5b71f507525a']) expect(err(n)).toBe('address')
    expect(err('A0x')).toBe('ok')
  })

  test('blocks impersonation of staff, support and the app', () => {
    const blocked = ['admin', 'Admin', 'ADMIN', 'Adm1n', 'Ađmin', 'Ädmin', 'a d m i n', 'a.d.m.i.n', 'admin01', 'admin_vn', 'adminvn', 'Admin 👑', 'support', 'Support Team', 'support123', 'Hỗ trợ', 'ho tro', 'Hotro_VN', 'Arc', 'ARC', '4rc', 'arc official', 'Arc_', 'Chủ app', 'chu app', 'ChuApp', 'Quản trị viên', 'quan tri', 'Circle', 'owner', 'App Owner', 'official', 'Moderator', '365 Lucky', 'lucky365', 'CSKH', 'Nhân viên', 'sys7em', 'r00t']
    for (const n of blocked) expect([n, err(n)]).toEqual([n, 'reserved'])
  })

  test('does not block ordinary names that merely contain those letters', () => {
    for (const n of ['Marc', 'Arctic', 'Parc Lê', 'Ownership', 'Lan Anh', 'Kim Chi', 'Carcia', 'Hoàng Mod', 'Botanic']) {
      // Only whole words, or the glued forms for admin/support, are blocked.
      const r = err(n)
      if (n === 'Hoàng Mod') expect(r).toBe('reserved')
      else expect([n, r]).toEqual([n, 'ok'])
    }
  })

  test('rejects other scripts, symbols, controls and invisible text', () => {
    for (const n of ['Аdmin1', 'Ανδρέας', '田中太郎', 'a<b>c', 'a\u200Bb', '\u200D\u200D', '..', '--', '___', 'hi!', 'a@b', 'x/y']) expect([n, err(n)]).toEqual([n, 'chars'])
  })

  test('line breaks and tabs become one space', () => {
    expect(validateName('ab\ncd')).toEqual({ ok: true, name: 'ab cd' })
    expect(validateName('ab\t\tcd')).toEqual({ ok: true, name: 'ab cd' })
  })

  test('names that only differ from "support" by a tone mark are blocked too', () => {
    expect(err('Hồ Trợ')).toBe('reserved')
    expect(err('Adminh')).toBe('reserved')
  })

  test('cleans spaces', () => {
    expect(cleanName('  Lan   Anh  ')).toBe('Lan Anh')
    expect(validateName('  Lan   Anh  ')).toEqual({ ok: true, name: 'Lan Anh' })
    expect(looksOfficial('Lan Anh')).toBe(false)
  })
})

describe('avatars and storage', () => {
  test('has at least 12 distinct avatars and some backgrounds', () => {
    expect(AVATAR_IDS.length).toBeGreaterThanOrEqual(12)
    expect(new Set(AVATAR_IDS).size).toBe(AVATAR_IDS.length)
    expect(AVATAR_IDS.filter((a) => a.startsWith('pig')).length).toBeGreaterThanOrEqual(4)
    expect(BACKGROUNDS.length).toBeGreaterThanOrEqual(6)
  })

  const memory = () => {
    const m: Record<string, string> = {}
    return { m, store: { getItem: (k: string) => m[k] ?? null, setItem: (k: string, v: string) => void (m[k] = v), removeItem: (k: string) => void delete m[k] } }
  }

  test('saves per wallet, ignores case, and can be cleared', () => {
    const { m, store } = memory()
    saveProfile(A, { name: 'Lan', avatar: 'cat-lucky', bg: 'mint' }, store)
    expect(Object.keys(m)).toEqual([profileKey(A)])
    expect(loadProfile(A.toUpperCase().replace('0X', '0x'), store)).toEqual({ name: 'Lan', avatar: 'cat-lucky', bg: 'mint' })
    expect(loadProfile(B, store)).toBeNull()
    saveProfile(B, { name: 'Minh', avatar: 'star', bg: 'sky' }, store)
    clearProfile(A, store)
    expect(loadProfile(A, store)).toBeNull()
    expect(loadProfile(B, store)?.name).toBe('Minh')
  })

  test('damaged or forbidden saved data counts as no profile, unknown art falls back', () => {
    const { m, store } = memory()
    m[profileKey(A)] = '{bad json'
    expect(loadProfile(A, store)).toBeNull()
    m[profileKey(A)] = JSON.stringify({ name: 'admin', avatar: 'star', bg: 'sky' })
    expect(loadProfile(A, store)).toBeNull()
    m[profileKey(A)] = JSON.stringify({ name: 'Lan', avatar: 'nope', bg: 'nope' })
    expect(loadProfile(A, store)).toEqual({ name: 'Lan', avatar: 'pig-basic', bg: 'gold' })
  })

  test('shows the short address when there is no name', () => {
    expect(shortAddress(A)).toBe('0xe9df...525a')
    expect(displayName(A, null)).toBe('0xe9df...525a')
    expect(displayName(A, { name: 'Lan', avatar: 'star', bg: 'sky' })).toBe('Lan')
  })
})
