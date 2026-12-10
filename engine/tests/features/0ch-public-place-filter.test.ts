// 0ch（dev/work/0ch-public-place-filter.md）：題材開關「公開場合」關掉時，明寫 place_kind: public 的成人場景選項也不出現。
// 不變式 2876。判斷在引擎（題材表 places、掛點 scene.start_block），介面只傳開關。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import { Game } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { buildCreationReport, creationLimits } from '../../src/features/creation'
import type { CreationDraft } from '../../src/features/creation'
import { chooseOption, eventView } from '../../src/features/director'
import { startProblems } from '../../src/features/scene'
import { PLACE_KINDS } from '../../src/features/scene/skills'
import { THEMES, placeKindOff, themeOffTags } from '../../src/features/lure/themes'
import { ActionBlocked } from '../../src/core'

type Rec = Record<string, any>
vi.setConfig({ testTimeout: 180_000 })
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }

const ATTRS = ['body', 'reflex', 'intellect', 'charm', 'resolve', 'tech'] as const
function draftFor(g: Game): CreationDraft {
  const lim = creationLimits(g.k, g.state)
  const arr = [...lim.attrArray].sort((a, b) => b - a)
  const attrPick: CreationDraft['attrPick'] = {}
  ATTRS.forEach((a, i) => { attrPick[a] = arr[i] ?? 0 })
  const attrBonus: CreationDraft['attrBonus'] = {}
  let free = lim.attrFree
  for (let i = 0; free > 0 && i < 60; i++) {
    const a = ATTRS[i % ATTRS.length]!
    if ((attrPick[a] ?? 0) + (attrBonus[a] ?? 0) + 1 > lim.attrMax) continue
    attrBonus[a] = (attrBonus[a] ?? 0) + 1
    free--
  }
  const o = g.k.content.get('origin', 'hive') as { favor?: { choose_one?: string[] } } | undefined
  const favor = o?.favor?.choose_one?.[0]
  return { name: '露', gender: 'female', age: 24, origin: 'hive', ...(favor ? { originChoice: { favor } } : {}), attrPick, attrBonus, skills: {}, perks: [] } as CreationDraft
}

function clearEvents(g: Game): void {
  for (let i = 0; i < 20 && eventView(g.k, g.state); i++) {
    const o = eventView(g.k, g.state)!.options.find((x) => !x.locked)
    if (!o) break
    g.commit(chooseOption(g.k, g.state, o.id))
  }
}

function formalGame(seed: number): Game {
  const g = new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never, strict: true, ai: { ai: 0 } } as never)
  g.newGame({ seed, setup: (state, k) => buildCreationReport(k, state, draftFor(g)) })
  clearEvents(g)
  return g
}

/** 介面「公開場合」那一列關掉時寫進 contentOff 的（ui/src/lib/engineView.ts 的 filterPublic）：public 加題材「暴露」的各種寫法。 */
const publicOff = (): string[] => ['public', ...themeOffTags(THEMES.find((t) => t.id === 'tg_exposure')!)].sort()
const themeOff = (id: string): string[] => themeOffTags(THEMES.find((t) => t.id === id)!).sort()

/** 開事件、回傳那一刻的選項 id（開不起來是 null）。 */
function optionsOf(seed: number, event: string, contentOff: string[]): string[] | null {
  const g = formalGame(seed)
  g.state.rules.contentOff = contentOff
  try { g.launch('event', { event }) } catch { return null }
  const v = eventView(g.k, g.state)
  return v ? v.options.map((o) => o.id) : null
}

const CASES = [
  { event: 'ev_ad_venue_overload_floor', scene: 'o3', rest: ['o1', 'o2'] },
  { event: 'ev_ad_out_oldport_provoke', scene: 'o4', rest: ['o1', 'o2', 'o3'] },
] as const

describe('0ch 正式包的兩個事件', () => {
  for (const c of CASES) {
    it(`${c.event}：place_kind 明寫 public（前提）`, () => {
      const e = FORMAL.content.event!.find((x) => x.id === c.event)!
      const o = (e.versions.default.options as Rec[]).find((x) => x.id === c.scene)!
      expect(o.adult_scene.place_kind).toBe('public')
    })
    it(`${c.event}：開著時全部選項都在`, () => {
      const got = optionsOf(1, c.event, [])
      expect(got).toEqual([...c.rest, c.scene])
    })
    it(`${c.event}：關掉「公開場合」時場景那個選項不出現、其他選項照常`, () => {
      const got = optionsOf(1, c.event, publicOff())
      expect(got).toEqual([...c.rest])
    })
    it(`${c.event}：只寫內容自己的 public 也擋；別的題材關掉不影響`, () => {
      expect(optionsOf(1, c.event, ['public'])).toEqual([...c.rest])
      for (const id of ['tg_sub', 'tg_bind', 'tg_outdoor', 'tg_ntr']) expect(optionsOf(1, c.event, themeOff(id)), id).toEqual([...c.rest, c.scene])
      expect(optionsOf(1, c.event, ['restraint', 'ntr', 'contract_dom', 'male_partner'])).toEqual([...c.rest, c.scene])
    })
    it(`${c.event}：被擋的選項選不了（現在沒有這個選項），別的選項可以選`, () => {
      const g = formalGame(1)
      g.state.rules.contentOff = publicOff()
      g.launch('event', { event: c.event })
      expect(() => chooseOption(g.k, g.state, c.scene)).toThrow(ActionBlocked)
      expect(() => chooseOption(g.k, g.state, c.rest[0])).not.toThrow()
    })
  }
})

describe('0ch placeKindOff 與題材表', () => {
  it('public 擋；private、outside、沒寫不擋；開著不擋', () => {
    expect(placeKindOff(publicOff(), 'public')).toBe(true)
    expect(placeKindOff(['public'], 'public')).toBe(true)
    expect(placeKindOff(['tg_exposure'], 'public')).toBe(true)
    expect(placeKindOff(['tendency:暴露'], 'public')).toBe(true)
    expect(placeKindOff(publicOff(), 'private')).toBe(false)
    expect(placeKindOff(publicOff(), 'outside')).toBe(false)
    // 使用者 2026-12-10：「野外」比照，擋 outside、不擋 public
    expect(placeKindOff(themeOff('tg_outdoor'), 'outside')).toBe(true)
    expect(placeKindOff([], 'public')).toBe(false)
    expect(placeKindOff(themeOff('tg_outdoor'), 'public')).toBe(false)
  })
  it('題材表的 places 都是場景認得的地點', () => {
    for (const t of THEMES) for (const p of (t as { places?: readonly string[] }).places ?? []) expect(PLACE_KINDS as readonly string[], t.id).toContain(p)
  })
})

describe('0ch 開場景這一層（任務、AI 場景等其他入口）', () => {
  it('setup 明寫 place_kind: public：關掉時開不起來、開著開得起來；沒寫、private 不受影響', () => {
    const g = formalGame(1)
    const npc = Object.keys(g.state.actors).find((id) => id !== g.state.pc)
    if (!npc) throw new Error('no npc')
    const setup = (extra: Rec) => ({ with: [npc], nature: 'mutual', ...extra })
    const base = startProblems(g.k, g.state, setup({})).problems
    // 這個狀態下本來就開不起來（例：沒有雙方都會的體位）就沒有可比的，跳過
    if (base.length > 0) throw new Error(base.join('/'))
    expect(startProblems(g.k, g.state, setup({ place_kind: 'public' })).problems).toEqual([])
    g.state.rules.contentOff = publicOff()
    const blocked = startProblems(g.k, g.state, setup({ place_kind: 'public' })).problems
    expect(blocked.join('')).toMatch(/公開場合/)
    expect(startProblems(g.k, g.state, setup({ place_kind: 'private' })).problems).toEqual([])
    expect(startProblems(g.k, g.state, setup({ place_kind: 'outside' })).problems).toEqual([])
    expect(startProblems(g.k, g.state, setup({})).problems).toEqual([])
    g.state.rules.contentOff = themeOff('tg_outdoor')
    expect(startProblems(g.k, g.state, setup({ place_kind: 'outside' })).problems.join('')).toMatch(/野外/)
    expect(startProblems(g.k, g.state, setup({ place_kind: 'public' })).problems).toEqual([])
  })
})
