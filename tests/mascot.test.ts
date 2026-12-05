import { describe, expect, test } from 'bun:test'
import { afterSpeaking, chooseSpontaneous, DEADLINE_HOURS, EMPTY_STATE, loadState, MASCOT_FREQUENCIES, MASCOT_TONES, MESSAGES, MIN_GAP_MS, pickMessage, reactionAllowed, saveState, type MascotLang, type MascotSituation } from '@/lib/mascot'

const all: { lang: MascotLang; situation: MascotSituation; tone: string; text: string }[] = []
for (const lang of ['vi', 'en'] as const)
  for (const [situation, tones] of Object.entries(MESSAGES[lang]))
    for (const [tone, list] of Object.entries(tones)) for (const text of list) all.push({ lang, situation: situation as MascotSituation, tone, text })

describe('mascot sentences', () => {
  test('every situation has every tone with at least two variants for fun and serious', () => {
    for (const lang of ['vi', 'en'] as const)
      for (const situation of Object.keys(MESSAGES.vi) as MascotSituation[])
        for (const tone of MASCOT_TONES) expect(MESSAGES[lang][situation][tone].length).toBeGreaterThanOrEqual(2)
    expect(all.length).toBeGreaterThan(60)
  })

  test('at most two short sentences, and no blank except the hours number', () => {
    for (const m of all) {
      expect(m.text.length).toBeLessThanOrEqual(100)
      expect(m.text.replace('{n}', '3').split(/[.!?:]+\s/).length).toBeLessThanOrEqual(3)
      expect((m.text.match(/[.!?]/g) ?? []).length).toBeLessThanOrEqual(2)
      expect(m.text.replace('{n}', '')).not.toMatch(/[{}]/)
    }
  })

  test('encouragement only: no investment or financial advice', () => {
    const banned = /đầu tư|lãi suất|lợi nhuận|cổ phiếu|tiền mã hóa|crypto|bitcoin|\bmua\b|\bbán\b|nên (gửi|rút|đầu)|khuyên|invest|profit|interest|stock|\bbuy\b|\bsell\b|advice|you should|returns?\b|yield/i
    for (const m of all) expect(m.text).not.toMatch(banned)
  })

  test('withdrawal notes never scold', () => {
    const scold = /đừng|không nên|tiếc|lãng phí|sao lại|hối|đáng tiếc|don't|do not|shouldn't|waste|pity|sorry|regret|why did/i
    for (const m of all.filter((x) => x.situation === 'withdraw')) expect(m.text).not.toMatch(scold)
  })

  test('picks within the pool, fills the hours, and avoids repeating', () => {
    const pool = MESSAGES.vi.deadline.fun
    const first = pickMessage({ situation: 'deadline', tone: 'fun', lang: 'vi', random: () => 0, hours: 2.4 })
    expect(first).toBe(pool[0].replace('{n}', '2'))
    const again = pickMessage({ situation: 'deadline', tone: 'fun', lang: 'vi', random: () => 0, hours: 2, avoid: pool[0] })
    expect(again).not.toBe(pool[0])
    expect(pool.map((p) => p.replace('{n}', '2'))).toContain(again)
    for (let i = 0; i < 20; i++) expect(pickMessage({ situation: 'idle', tone: 'minimal', lang: 'en', random: Math.random })).toBeTruthy()
    expect(pickMessage({ situation: 'deadline', tone: 'minimal', lang: 'en', random: () => 0.99, hours: 0.2 })).toContain('1')
  })
})

describe('when the mascot speaks', () => {
  const now = new Date(2026, 10, 15, 20, 0, 0).getTime()
  const base = { now, frequency: 'normal' as const, hoursLeft: 10, doneToday: false }

  test('reactions: milestones always, withdrawals unless the rate is rare', () => {
    expect(MASCOT_FREQUENCIES.map((f) => reactionAllowed('milestone', f))).toEqual([true, true, true])
    expect(MASCOT_FREQUENCIES.map((f) => reactionAllowed('withdraw', f))).toEqual([true, true, false])
  })

  test('deadline note only inside the window, once a day', () => {
    expect(chooseSpontaneous({ ...base, hoursLeft: 5 }, EMPTY_STATE)).toBe('idle')
    expect(chooseSpontaneous({ ...base, hoursLeft: 2.5 }, EMPTY_STATE)).toBe('deadline')
    expect(chooseSpontaneous({ ...base, frequency: 'often', hoursLeft: 5 }, EMPTY_STATE)).toBe('deadline')
    expect(chooseSpontaneous({ ...base, frequency: 'rare', hoursLeft: 2 }, afterSpeaking(EMPTY_STATE, 'idle', 'x', now - 60_000))).toBeNull()
    expect(chooseSpontaneous({ ...base, frequency: 'rare', hoursLeft: 0.5 }, EMPTY_STATE)).toBe('deadline')
    const spoke = afterSpeaking(EMPTY_STATE, 'deadline', 'x', now - 60_000)
    expect(chooseSpontaneous({ ...base, hoursLeft: 2 }, spoke)).toBeNull()
    expect(chooseSpontaneous({ ...base, now: now + 24 * 3_600_000, hoursLeft: 2 }, spoke)).toBe('deadline')
    expect(DEADLINE_HOURS.rare).toBeLessThan(DEADLINE_HOURS.normal)
  })

  test('done note once a day and never in rare mode; nothing right after another note', () => {
    expect(chooseSpontaneous({ ...base, doneToday: true }, EMPTY_STATE)).toBe('done')
    expect(chooseSpontaneous({ ...base, frequency: 'rare', doneToday: true }, afterSpeaking(EMPTY_STATE, 'idle', 'x', now - 1000))).toBeNull()
    expect(chooseSpontaneous({ ...base, doneToday: true }, afterSpeaking(EMPTY_STATE, 'done', 'x', now - 3_600_000))).toBeNull()
    expect(chooseSpontaneous({ ...base, doneToday: true }, afterSpeaking(EMPTY_STATE, 'idle', 'x', now - (MIN_GAP_MS - 1)))).toBeNull()
  })

  test('general word follows the chosen rate', () => {
    const spoke = (ago: number) => afterSpeaking(EMPTY_STATE, 'idle', 'x', now - ago)
    const h = 3_600_000
    expect(chooseSpontaneous({ ...base, frequency: 'often', hoursLeft: null }, spoke(5 * h))).toBe('idle')
    expect(chooseSpontaneous({ ...base, frequency: 'often', hoursLeft: null }, spoke(2 * h))).toBeNull()
    expect(chooseSpontaneous({ ...base, frequency: 'normal', hoursLeft: null }, spoke(12 * h))).toBeNull()
    expect(chooseSpontaneous({ ...base, frequency: 'normal', hoursLeft: null }, spoke(25 * h))).toBe('idle')
    expect(chooseSpontaneous({ ...base, frequency: 'rare', hoursLeft: null }, spoke(48 * h))).toBeNull()
    expect(chooseSpontaneous({ ...base, frequency: 'rare', hoursLeft: null }, spoke(73 * h))).toBe('idle')
  })

  test('state survives storage and bad data', () => {
    const memory: Record<string, string> = {}
    const store = { getItem: (k: string) => memory[k] ?? null, setItem: (k: string, v: string) => void (memory[k] = v) }
    const s = afterSpeaking(EMPTY_STATE, 'done', 'hi', now)
    saveState(s, store)
    expect(loadState(store)).toEqual(s)
    memory['lucky365-mascot-state'] = '{not json'
    expect(loadState(store)).toEqual(EMPTY_STATE)
  })
})

describe('mascot code stays private and offline', () => {
  const files = ['src/lib/mascot.ts', 'src/hooks/useMascot.ts', 'src/components/Mascot.tsx', 'src/components/MascotSettings.tsx']
  test('no network calls, no keys, and no access to notes or amounts', async () => {
    for (const f of files) {
      // Comments may talk about notes and addresses; only the code counts.
      const text = (await Bun.file(`/home/user/app/${f}`).text()).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
      expect(text).not.toMatch(/fetch\(|XMLHttpRequest|WebSocket|sendBeacon|api[_-]?key|VITE_[A-Z_]*KEY|process\.env|import\.meta\.env/i)
      expect(text).not.toMatch(/useFree|freeHistory|entries|\.note\b|useSavings\(|useAccount|address/i)
    }
  })
})
