import { describe, expect, test } from 'bun:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { Avatar, AVATAR_ART } from '@/components/Avatar'
import { ALL_BACKGROUNDS, ANIMAL_AVATARS, AVATAR_GROUPS, AVATAR_IDS, BACKGROUNDS, DEFAULT_AVATAR, DEFAULT_BG, groupOfAvatar, isLegacyAvatar, LEGACY_AVATARS, LEGACY_BACKGROUNDS, LUCK_AVATARS, PIG_AVATARS, SYMBOL_AVATARS, backgroundColor, loadProfile, profileKey } from '@/lib/profile'
import { sanitizeIdentity } from '@/lib/groupProfiles'

describe('avatar set', () => {
  test('24 pictures in four groups of 8, 6, 6 and 4', () => {
    expect([PIG_AVATARS.length, LUCK_AVATARS.length, ANIMAL_AVATARS.length, SYMBOL_AVATARS.length]).toEqual([8, 6, 6, 4])
    expect(AVATAR_GROUPS.map((g) => g.ids.length)).toEqual([8, 6, 6, 4])
    const current = AVATAR_GROUPS.flatMap((g) => [...g.ids])
    expect(current).toHaveLength(24)
    expect(new Set(current).size).toBe(24)
  })

  test('the earlier 14 pictures are kept, and no new picture reuses their ids', () => {
    expect(LEGACY_AVATARS).toHaveLength(14)
    for (const id of LEGACY_AVATARS) {
      expect(AVATAR_IDS).toContain(id)
      expect(isLegacyAvatar(id)).toBe(true)
      expect(groupOfAvatar(id)).toBe('legacy')
    }
    expect(new Set(AVATAR_IDS).size).toBe(38)
    expect(AVATAR_GROUPS.flatMap((g) => g.ids as readonly string[]).filter((id) => (LEGACY_AVATARS as readonly string[]).includes(id))).toEqual([])
    expect(groupOfAvatar('pig-basic')).toBe('pigs')
    expect(groupOfAvatar('diamond')).toBe('symbols')
  })

  test('the default is the basic pink piggy', () => {
    expect(DEFAULT_AVATAR).toBe('pig-basic')
    expect(PIG_AVATARS[0]).toBe('pig-basic')
  })

  test('eight background colours, with the earlier ones still valid', () => {
    expect(BACKGROUNDS.map((b) => b.id)).toEqual(['navy', 'teal', 'gold', 'orange', 'pink', 'purple', 'red', 'gray'])
    expect(new Set(BACKGROUNDS.map((b) => b.color)).size).toBe(8)
    expect(DEFAULT_BG).toBe('gold')
    expect(ALL_BACKGROUNDS).toHaveLength(8 + LEGACY_BACKGROUNDS.length)
    expect(backgroundColor('mint')).toBe('#6EE7B7')
    expect(backgroundColor('navy')).toBe('#2A3D7A')
  })
})

describe('what people already saved keeps working', () => {
  const store = (v: unknown) => ({ getItem: (k: string) => (k === profileKey('0xabc') ? JSON.stringify(v) : null) })
  test('an earlier picture and colour stay exactly as chosen', () => {
    expect(loadProfile('0xabc', store({ name: 'Lan', avatar: 'pig-crown', bg: 'peach' }))).toEqual({ name: 'Lan', avatar: 'pig-crown', bg: 'peach' })
    expect(loadProfile('0xabc', store({ name: 'Lan', avatar: 'rocket', bg: 'slate' }))).toEqual({ name: 'Lan', avatar: 'rocket', bg: 'slate' })
  })
  test('a new picture and colour are accepted, an unknown one falls back to the default', () => {
    expect(loadProfile('0xabc', store({ name: 'Lan', avatar: 'frog-coin', bg: 'purple' }))).toEqual({ name: 'Lan', avatar: 'frog-coin', bg: 'purple' })
    expect(loadProfile('0xabc', store({ name: 'Lan', avatar: 'nope', bg: 'nope' }))).toEqual({ name: 'Lan', avatar: 'pig-basic', bg: 'gold' })
  })
  test('group names accept new pictures too', () => {
    expect(sanitizeIdentity({ name: 'Lan', avatar: 'trophy', bg: 'red' })).toEqual({ name: 'Lan', avatar: 'trophy', bg: 'red' })
    expect(sanitizeIdentity({ name: 'Lan', avatar: 'bear', bg: 'sky' })).toEqual({ name: 'Lan', avatar: 'bear', bg: 'sky' })
  })
})

describe('the drawings', () => {
  test('every picture has a drawing and nothing else', () => {
    expect(Object.keys(AVATAR_ART).sort()).toEqual([...AVATAR_IDS].sort())
  })

  test('drawn inline: no outside images, links, scripts or fonts', () => {
    for (const id of AVATAR_IDS) {
      const svg = renderToStaticMarkup(createElement(Avatar, { id, bg: 'navy', size: 96 }))
      expect(svg.startsWith('<svg')).toBe(true)
      expect(svg).not.toMatch(/<image|<script|<foreignObject|href=|xlink|https?:|url\((?!#)|@import|font-family/i)
      // The 24 current pictures use no text at all (nothing depends on a font); only one of the earlier ones does.
      if (!isLegacyAvatar(id)) expect(svg).not.toContain('<text')
      // A real drawing, not an empty circle.
      expect(svg.length).toBeGreaterThan(isLegacyAvatar(id) ? 400 : 1000)
    }
  })

  test('a picture only decorates unless it is given a spoken name', () => {
    expect(renderToStaticMarkup(createElement(Avatar, { id: 'trophy', size: 32 }))).toContain('aria-hidden="true"')
    expect(renderToStaticMarkup(createElement(Avatar, { id: 'trophy', size: 32, label: 'Cúp vàng' }))).toContain('role="img"')
  })
})
