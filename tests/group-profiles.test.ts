import { describe, expect, test } from 'bun:test'
import { draftFromChoice, draftToChoice, addReport, choiceIdentity, DEFAULT_CHOICE, DEMO_MEMBERS, demoFines, isDemoAddress, isReported, loadChoice, loadReports, publishIdentity, readDirectory, removeReport, resolveMember, saveChoice, sanitizeIdentity, type GroupChoice } from '@/lib/groupProfiles'
import { validateName, type Profile } from '@/lib/profile'

const ME = '0xe9df08285a3c9be40b52c95710cd5b71f507525a'
const OTHER = '0x1111111111111111111111111111111111111111'
const profile: Profile = { name: 'Lan Heo', avatar: 'pig-crown', bg: 'gold' }

const memory = () => {
  const m: Record<string, string> = {}
  return { m, store: { getItem: (k: string) => m[k] ?? null, setItem: (k: string, v: string) => void (m[k] = v), removeItem: (k: string) => void delete m[k] } }
}
const input = (over: Partial<Parameters<typeof resolveMember>[0]> = {}) => ({ address: OTHER, me: ME, myChoice: DEFAULT_CHOICE, myProfile: profile, directory: {}, reports: [], fundId: 1, demo: false, ...over })

describe('what you show in a group', () => {
  test('the default shows the wallet address only', () => {
    const { store } = memory()
    expect(loadChoice(ME, 1, store)).toEqual({ mode: 'address' })
    expect(choiceIdentity(DEFAULT_CHOICE, profile)).toBeNull()
    expect(resolveMember(input({ address: ME })).identity).toBeNull()
  })

  test('"use my profile" follows the profile, so renaming it changes every such group', () => {
    const choice: GroupChoice = { mode: 'profile' }
    expect(choiceIdentity(choice, profile)?.name).toBe('Lan Heo')
    expect(choiceIdentity(choice, { ...profile, name: 'Lan Mới' })?.name).toBe('Lan Mới')
    expect(choiceIdentity(choice, null)).toBeNull()
    expect(resolveMember(input({ address: ME, myChoice: choice })).identity?.name).toBe('Lan Heo')
  })

  test('a custom group name stays in that group', () => {
    const { store } = memory()
    saveChoice(ME, 1, { mode: 'custom', identity: { name: 'Heo Nhóm', avatar: 'star', bg: 'sky' } }, store)
    saveChoice(ME, 2, { mode: 'profile' }, store)
    expect(loadChoice(ME, 1, store)).toEqual({ mode: 'custom', identity: { name: 'Heo Nhóm', avatar: 'star', bg: 'sky' } })
    expect(loadChoice(ME, 2, store)).toEqual({ mode: 'profile' })
    expect(loadChoice(ME, 3, store)).toEqual({ mode: 'address' })
    expect(loadChoice(OTHER, 1, store)).toEqual({ mode: 'address' })
    saveChoice(ME, 1, { mode: 'address' }, store)
    expect(loadChoice(ME, 1, store)).toEqual({ mode: 'address' })
  })

  test('damaged or forbidden saved choices fall back to address only', () => {
    const { m, store } = memory()
    m['lucky365-group-identity:' + ME + ':1'] = '{bad'
    expect(loadChoice(ME, 1, store)).toEqual({ mode: 'address' })
    m['lucky365-group-identity:' + ME + ':1'] = JSON.stringify({ mode: 'custom', identity: { name: 'admin', avatar: 'star', bg: 'sky' } })
    expect(loadChoice(ME, 1, store)).toEqual({ mode: 'address' })
  })
})

describe('the mock directory', () => {
  test('publishes and withdraws an identity, per fund, and drops bad entries', () => {
    const { m, store } = memory()
    publishIdentity(1, ME, { name: 'Lan Heo', avatar: 'star', bg: 'sky' }, store)
    publishIdentity(2, OTHER, { name: 'Minh', avatar: 'bear', bg: 'mint' }, store)
    expect(Object.keys(readDirectory(1, store))).toEqual([ME])
    expect(readDirectory(2, store)[OTHER]?.name).toBe('Minh')
    publishIdentity(1, ME, null, store)
    expect(readDirectory(1, store)).toEqual({})
    expect(m['lucky365-mock-directory:1']).toBeUndefined()
    m['lucky365-mock-directory:3'] = JSON.stringify({ [OTHER]: { name: 'Support', avatar: 'star', bg: 'sky' }, [ME]: { name: 'Ngọc', avatar: 'nope', bg: 'nope' } })
    expect(readDirectory(3, store)).toEqual({ [ME]: { name: 'Ngọc', avatar: 'pig-basic', bg: 'gold' } })
  })

  test('other members show only what the directory holds', () => {
    const directory = { [OTHER]: { name: 'Minh Béo', avatar: 'bear' as const, bg: 'sky' as const } }
    expect(resolveMember(input({ directory })).identity?.name).toBe('Minh Béo')
    expect(resolveMember(input()).identity).toBeNull()
    expect(sanitizeIdentity({ name: '0xabc', avatar: 'star', bg: 'sky' })).toBeNull()
    expect(sanitizeIdentity(null)).toBeNull()
  })
})

describe('reports about names', () => {
  const directory = { [OTHER]: { name: 'Minh Béo', avatar: 'bear' as const, bg: 'sky' as const } }

  test('a report is saved once, hides that name for you, and can be undone', () => {
    const { store } = memory()
    let reports = addReport(ME, { fundId: 1, target: OTHER, reason: 'offensive', note: '  xúc phạm  ' }, 1000, store)
    expect(reports).toHaveLength(1)
    expect(reports[0].note).toBe('xúc phạm')
    expect(addReport(ME, { fundId: 1, target: OTHER.toUpperCase().replace('0X', '0x'), reason: 'other' }, 2000, store)).toHaveLength(1)
    expect(isReported(loadReports(ME, store), 1, OTHER)).toBe(true)
    expect(isReported(loadReports(ME, store), 2, OTHER)).toBe(false)
    const view = resolveMember(input({ directory, reports }))
    expect(view.identity).toBeNull()
    expect(view.hiddenByReport).toBe(true)
    reports = removeReport(ME, 1, OTHER, store)
    expect(resolveMember(input({ directory, reports })).identity?.name).toBe('Minh Béo')
    expect(loadReports(OTHER, store)).toEqual([])
  })

  test('long notes are cut and junk is ignored', () => {
    const { m, store } = memory()
    expect(addReport(ME, { fundId: 1, target: OTHER, reason: 'scam', note: 'x'.repeat(300) }, 1, store)[0].note).toHaveLength(100)
    m['lucky365-name-reports:' + ME] = '{"not":"a list"}'
    expect(loadReports(ME, store)).toEqual([])
  })
})

describe('simulated members', () => {
  test('only appear when the demo is on, and stay clearly fake', () => {
    const demo = DEMO_MEMBERS[0].address
    expect(isDemoAddress(demo)).toBe(true)
    expect(isDemoAddress(OTHER)).toBe(false)
    expect(resolveMember(input({ address: demo, demo: false })).identity).toBeNull()
    const on = resolveMember(input({ address: demo, demo: true }))
    expect(on.isDemo).toBe(true)
    expect(on.identity?.name).toBe('Lan Heo 🐷')
    for (const m of DEMO_MEMBERS) expect(m.address).toMatch(/^0xDE0{30}\d{2}$|^0xDE[0-9]{38}$/)
  })

  test('a simulated name that breaks the rules is hidden like any other', () => {
    expect(resolveMember(input({ address: DEMO_MEMBERS[5].address, demo: true })).identity).toBeNull()
    expect(DEMO_MEMBERS.filter((m) => m.identity).length).toBeGreaterThanOrEqual(4)
    expect(DEMO_MEMBERS.some((m) => m.identity === null)).toBe(true)
    for (const m of DEMO_MEMBERS.slice(0, 5)) if (m.identity) expect(validateName((m.identity as { name: string }).name).ok).toBe(true)
  })

  test('demo fines point at demo members', () => {
    const fines = demoFines(7, 1_700_000_000_000)
    expect(fines.length).toBeGreaterThan(4)
    for (const f of fines) {
      expect(isDemoAddress(f.accused)).toBe(true)
      expect(f.fundId).toBe(7)
    }
    expect(fines.some((f) => f.waived)).toBe(true)
  })
})

describe('the choice form', () => {
  test('address only is the starting point and needs nothing', () => {
    expect(draftToChoice({ mode: 'address', name: '', avatar: 'star', bg: 'sky' }, null)).toEqual({ ok: true, choice: { mode: 'address' } })
  })
  test('"use my profile" needs a profile', () => {
    expect(draftToChoice({ mode: 'profile', name: '', avatar: 'star', bg: 'sky' }, null)).toEqual({ ok: false, error: 'noProfile' })
    expect(draftToChoice({ mode: 'profile', name: '', avatar: 'star', bg: 'sky' }, profile)).toEqual({ ok: true, choice: { mode: 'profile' } })
  })
  test('a custom name goes through the same rules as a profile name', () => {
    expect(draftToChoice({ mode: 'custom', name: '  Heo  Nhóm ', avatar: 'star', bg: 'sky' }, null)).toEqual({ ok: true, choice: { mode: 'custom', identity: { name: 'Heo Nhóm', avatar: 'star', bg: 'sky' } } })
    for (const [name, error] of [['A', 'short'], ['0xabc', 'address'], ['Admin', 'reserved'], ['a<b>', 'chars'], ['x'.repeat(21), 'long']] as const) {
      expect(draftToChoice({ mode: 'custom', name, avatar: 'star', bg: 'sky' }, null)).toEqual({ ok: false, error })
    }
  })
  test('an existing choice opens as a draft, and a new custom name starts from the profile', () => {
    expect(draftFromChoice({ mode: 'custom', identity: { name: 'Heo Nhóm', avatar: 'star', bg: 'sky' } }, profile)).toEqual({ mode: 'custom', name: 'Heo Nhóm', avatar: 'star', bg: 'sky' })
    expect(draftFromChoice({ mode: 'address' }, profile)).toEqual({ mode: 'address', name: 'Lan Heo', avatar: 'pig-crown', bg: 'gold' })
    expect(draftFromChoice({ mode: 'address' }, null).name).toBe('')
  })
})
