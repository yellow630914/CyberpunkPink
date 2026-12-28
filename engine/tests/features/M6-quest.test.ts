// M6-quest：任務線的底座（dev/work/M6-quest.md；DATA 第 14 節；dev/adr/0021 第四節、W20、W21、W35、W38、W86）。
// 內容、條件的替身與量表都用測試自帶的最小假資料（街區、npc、敵人、委託、勢力；量表 rep、affinity、favor、hostility；條件 in_party、in_roster、tendency_tag、npc_here、track）。
// 地點只用 block、bridge、npc（site、area 引擎還沒有）。DATA 14.13 的樣本 fx_lian 改成測試資料。
// 執行器（M6-quest-run）、七種開頭的觸發（M6-quest-start）、傳奇（M6-legend）不在這張：這裡沒有任何一條會自己動起來的任務。

import { describe, expect, it } from 'vitest'
import type { Change, ContentPack, Feature, GameTime } from '../../src'
import { clone, contentWarnings, effectCtx, openExt, segmentWeekdayOf, storyCounter, weekdayOf } from '../../src'
import {
  DEFAULT_COUNTERS, DEFAULT_PREFIXES, EFFECT_ARGS, boardPosts, convertEffect, convertEffects, convertOutcome, convertRequires, counterDefs, orphanChanges, questFeature, questLog, questMarkers, questOf,
  questProblems, questRules, requiresHold, startBlock, storyFlag,
} from '../../src/features/quest'
import { FEATURES } from '../../src/features'
import { makeGame, stateHash } from '../../src/testkit'

type Rec = Record<string, unknown>

// ---- 假資料 ----

const NPCS = [{ id: 'npc_lian', name: '連' }, { id: 'npc_joe', name: '喬' }]
const FACTIONS = [{ id: 'f_hiz', name: '緋櫻會', short: '緋櫻', class: 'corp' }]
const BLOCKS = [
  { id: 'blk_home', name: '老街', facilities: { board: { name: '牆報板' } } },
  { id: 'blk_bridge', name: '橋頭', kind: 'bridge' },
  { id: 'blk_pier', name: '碼頭' },
]
const DISTRICTS = [{ id: 'd_old', name: '舊城' }]
const ENEMIES = [{ id: 'en_thug', name: '打手' }, { id: 'en_lian_guard', name: '連的保鏢', npc: 'npc_lian' }]
const COMMISSIONS = [{ id: 'cm_lian', series: 'fx_lian' }, { id: 'cm_other', series: 'fx_other' }]
const SKILLS = [{ id: 'persuade', name: '說服', attr: 'charm', desc: '說服。' }]
const SUPPORT: ContentPack = { id: 'quest_support', content: { npc: NPCS, faction: FACTIONS, block: BLOCKS, district: DISTRICTS, enemy: ENEMIES, commission: COMMISSIONS, skill: SKILLS, rogue_ai: [{ id: 'rg_lian', name: '小蓮' }, { id: 'rg_joe', name: '小喬' }] } as unknown as ContentPack['content'] }

/** DATA 14.13 的 fx_lian：一個去見的點、一個二選一、一個收尾；結局寫世界旗標與真相計數器。 */
const LIAN: Rec = {
  id: 'fx_lian', title: '連的委託', summary: '中間人連想請你幫個忙。', line: 'fixer',
  start: { kind: 'npc', npc: 'npc_lian', where: { where: 'block', block: 'blk_home' }, requires: { flags_none: ['fx_lian_refuse'] } },
  nodes: [
    { id: 'n1', title: '去見連', kind: 'story', at: { where: 'block', block: 'blk_home' }, success: { set_flags: ['fx_lian_met'], counters: { wall: 1 }, effects: [['cash', 50]] } },
    {
      id: 'n2', title: '選一邊', kind: 'choice', requires: { flags: ['fx_lian_met'] }, allies: ['npc_joe'],
      options: [
        { label: '幫連', success: { set_flags: ['fx_lian_help'], counters: { contract: -1 } } },
        { label: '拒絕', success: { set_flags: ['fx_lian_refuse'] } },
      ],
    },
    { id: 'n3', title: '收尾', kind: 'story', at: { where: 'npc', npc: 'npc_lian' }, requires: { flags_any: ['fx_lian_help', 'fx_lian_refuse'], counters: { wall: { min: 1 } } }, success: { complete: 'good' } },
  ],
  endings: [{ id: 'good', title: '連記得你', reward: { set_flags: ['end_lian_good'], counters: { truth: 1 } } }],
  exclusive: [['fx_lian_help', 'fx_lian_refuse']],
}
/** 換了 nodes 又沒給 exclusive 的，exclusive 一併拿掉（樣本的互斥組指到樣本自己的旗標）。 */
const quest = (o: Rec = {}): Rec => ({ ...clone(LIAN), ...(o.nodes && !('exclusive' in o) ? { exclusive: undefined } : {}), ...o })

// ---- 替身：量表、條件 ----

const INERT = { validate: () => [] as string[] }
const STUBS: Feature = {
  id: 'quest_stubs',
  install(k) {
    for (const kind of ['enemy', 'commission', 'block', 'district', 'event', 'rogue_ai']) k.content.defineKind({ kind, owner: 'quest_stubs', ...INERT })
    k.meters.define({ kind: 'rep', owner: 'quest_stubs', name: '信譽', min: 0, max: 100, start: 0, keyed: 'none' })
    k.meters.define({ kind: 'affinity', owner: 'quest_stubs', name: '親密度', min: -100, max: 100, start: 0, keyed: 'npc' })
    k.meters.define({ kind: 'favor', owner: 'quest_stubs', name: '人情', min: -100, max: 100, start: 0, keyed: 'faction' })
    k.meters.define({ kind: 'hostility', owner: 'quest_stubs', name: '敵意', min: 0, max: 100, start: 0, keyed: 'faction' })
    k.conditions.register({ kind: 'track', owner: 'quest_stubs', ...INERT, test: (c, { state }) => { const v = state.pc ? state.actors[state.pc]?.sink ?? 0 : 0; return v >= ((c.min as number | undefined) ?? -Infinity) && v <= ((c.max as number | undefined) ?? Infinity) } })
    k.conditions.register({ kind: 'in_party', owner: 'quest_stubs', ...INERT, test: (c, { state }) => state.party.includes(String(c.who)) })
    k.conditions.register({ kind: 'in_roster', owner: 'quest_stubs', ...INERT, test: (c, { state }) => Array.isArray(state.ext.t_roster) && (state.ext.t_roster as string[]).includes(String(c.who)) })
    k.conditions.register({ kind: 'npc_here', owner: 'quest_stubs', ...INERT, test: (c, { state }) => state.ext.t_here === c.npc })
    k.conditions.register({
      kind: 'tendency_tag', owner: 'quest_stubs', ...INERT,
      test: (c, { state }) => {
        const v = (state.ext.t_tend as Rec | undefined)?.[String(c.tag)]
        return c.state === 'deep' ? v === 'deep' : v === 'has' || v === 'deep'
      },
    })
  },
}

interface Rig { quests?: Rec[]; extra?: ContentPack[]; features?: Feature[]; patch?: Rec }
function rig(o: Rig = {}) {
  const quests = o.quests ?? [LIAN]
  const content = [SUPPORT, ...(quests.length > 0 ? [{ id: 'quest_data', content: { quest: quests } } as unknown as ContentPack] : []), ...(o.extra ?? [])]
  return makeGame({ features: [STUBS, questFeature, ...(o.features ?? [])], content, ...(o.patch ? { patch: o.patch as never } : {}) }).game
}
type G = ReturnType<typeof rig>

const flag = (g: G, name: string, on = true): void => { g.state.flags[storyFlag(name)] = on as never }
const cv = (g: G, raw: unknown) => convertRequires(g.k, raw)
const holds = (g: G, raw: unknown): boolean => { const c = cv(g, raw); expect(c.problems).toEqual([]); return requiresHold(g.k, g.state, c.conditions) }
/** 陣列寫法的效果先照任務線的轉換轉成 { kind, … }（登錄表只認物件）。 */
const resolve = (g: G, effects: unknown[], source: 'builtin' | 'ai' = 'builtin') => g.k.effects.resolve(effects.map((e) => convertEffect(e).effect), effectCtx(g.k, g.state, { source, clampAsked: true }))
const commit = (g: G, changes: Change[]) => g.commit({ kind: 'event', action: 'event.test', location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' } })
const run = (g: G, effects: unknown[]) => {
  const r = resolve(g, effects)
  expect(r.errors).toEqual([])
  if (r.changes.length > 0) commit(g, r.changes)
  return r
}
const problems = (g: G, e: Rec, phase: 'load' | 'ready' = 'ready'): string[] => questProblems(g.k, e, phase)
const has = (list: string[], re: RegExp): boolean => list.some((m) => re.test(m))
const at = (day: number, hour = 12): GameTime => ({ day, hour, minute: 0 })

// ===================================================================================================================
describe('內容種類與預設（DATA 14.1、14.7、14.8）', () => {
  it('三個內容種類都登錄、都可以整筆覆寫；十六個前綴；四個內建計數器的範圍照 STORY_QUESTS（起始都是 0）', () => {
    const g = rig({ quests: [] })
    for (const kind of ['quest', 'story_rule', 'counter']) { expect(g.k.content.hasKind(kind)).toBe(true); expect(g.k.content.isOverridable(kind)).toBe(true) }
    expect(DEFAULT_PREFIXES).toHaveLength(16)
    expect(DEFAULT_PREFIXES.filter((p) => p.flags_only).map((p) => p.prefix)).toEqual(['lg_'])
    expect(DEFAULT_COUNTERS.map((c) => [c.id, c.min, c.max, c.start])).toEqual([['wall', -6, 12, 0], ['hizakura', -3, 3, 0], ['contract', -3, 3, 0], ['truth', 0, 6, 0]])
    const r = questRules(g.k)
    expect([r.board_text_max, r.retry_hours, r.log_max, r.counter_log_max, r.urgent_days, r.rep_tiers]).toEqual([40, 1, 200, 50, 3, [0, 15, 35, 55, 75, 90]])
  })

  it('story_rule 與 counter 內容蓋掉內建的：前綴是加上去的；counter 同 id 換範圍、新的 id 加進來', () => {
    const g = rig({
      quests: [],
      extra: [{ id: 'rules', content: { story_rule: [{ id: 'default', board_text_max: 20, urgent_days: 5, prefixes: [{ prefix: 'zz_', line: 'other', name: '世界包的' }] }], counter: [{ id: 'wall', name: '牆', min: -6, max: 3 }, { id: 'tide', name: '潮', min: 0, max: 4, start: 2 }] } } as unknown as ContentPack],
    })
    const r = questRules(g.k)
    expect([r.board_text_max, r.urgent_days, r.log_max]).toEqual([20, 5, 200])
    expect(r.prefixes).toHaveLength(17)
    expect(r.prefixes.some((p) => p.prefix === 'zz_')).toBe(true)
    expect(counterDefs(g.k).map((c) => [c.id, c.min, c.max, c.start])).toEqual([['hizakura', -3, 3, 0], ['contract', -3, 3, 0], ['truth', 0, 6, 0], ['wall', -6, 3, 0], ['tide', 0, 4, 2]])
  })

  it('story_rule、counter 的壞資料在載入時整批擋下', () => {
    expect(() => rig({ quests: [], extra: [{ id: 'bad', content: { story_rule: [{ id: 'default', log_max: 0 }] } } as unknown as ContentPack] })).toThrow(/log_max/)
    expect(() => rig({ quests: [], extra: [{ id: 'bad', content: { counter: [{ id: 'x', min: 3, max: 3 }] } } as unknown as ContentPack] })).toThrow(/min 要小於 max/)
    expect(() => rig({ quests: [], extra: [{ id: 'bad', content: { counter: [{ id: 'x', min: 0, max: 3, start: 9 }] } } as unknown as ContentPack] })).toThrow(/start 要在範圍/)
  })
})

// ===================================================================================================================
describe('轉換：requires（DATA 14.5 → 核心條件；W20）', () => {
  it('flags、flags_none、flags_any：story: 加前綴；成立與不成立', () => {
    const g = rig()
    expect(cv(g, { flags: ['a', 'b'] }).conditions).toEqual([{ kind: 'flag', key: 'story:a' }, { kind: 'flag', key: 'story:b' }])
    expect(cv(g, { flags_none: ['a'] }).conditions).toEqual([{ kind: 'not', of: { kind: 'flag', key: 'story:a' } }])
    expect(cv(g, { flags_any: ['a', 'b'] }).conditions).toEqual([{ kind: 'any', of: [{ kind: 'flag', key: 'story:a' }, { kind: 'flag', key: 'story:b' }] }])
    expect(holds(g, { flags: ['a'] })).toBe(false)
    expect(holds(g, { flags_none: ['a'] })).toBe(true)
    expect(holds(g, { flags_any: ['a', 'b'] })).toBe(false)
    flag(g, 'b')
    expect(holds(g, { flags: ['a'] })).toBe(false)
    expect(holds(g, { flags_any: ['a', 'b'] })).toBe(true)
    flag(g, 'a')
    expect(holds(g, { flags: ['a', 'b'] })).toBe(true)
    expect(holds(g, { flags_none: ['a'] })).toBe(false)
  })

  it('旗標名帶 story: 或不是小寫英文數字底線是錯誤', () => {
    const g = rig()
    expect(cv(g, { flags: ['story:a'] }).problems.join()).toMatch(/不寫 story:/)
    expect(cv(g, { flags: ['A b'] }).problems.join()).toMatch(/小寫英文/)
    expect(cv(g, { flags: [] }).problems.join()).toMatch(/至少一個/)
  })

  it('counters：min、max、eq（eq 轉成 min＝max）；counters_any 是其中一組成立；範圍對不上宣告的範圍是錯誤', () => {
    const g = rig()
    expect(cv(g, { counters: { wall: { min: 2, max: 5 } } }).conditions).toEqual([{ kind: 'counter', key: 'story:wall', min: 2, max: 5, text: '牆要在 2 到 5 之間' }])
    expect(cv(g, { counters: { wall: { eq: 3 } } }).conditions).toEqual([{ kind: 'counter', key: 'story:wall', min: 3, max: 3, text: '牆要剛好是 3' }])
    expect(holds(g, { counters: { wall: { min: 1 } } })).toBe(false)
    expect(holds(g, { counters: { wall: { eq: 0 } } })).toBe(true)
    g.state.counters['story:wall'] = 3
    expect(holds(g, { counters: { wall: { eq: 3 } } })).toBe(true)
    expect(holds(g, { counters: { wall: { max: 2 } } })).toBe(false)
    const any = { counters_any: [{ truth: { min: 5 } }, { wall: { min: 3 } }] }
    expect(cv(g, any).conditions).toEqual([{ kind: 'any', of: [{ kind: 'counter', key: 'story:truth', min: 5, text: '真相要在 5 以上' }, { kind: 'counter', key: 'story:wall', min: 3, text: '牆要在 3 以上' }] }])
    expect(holds(g, any)).toBe(true)
    g.state.counters['story:wall'] = 0
    expect(holds(g, any)).toBe(false)
    expect(cv(g, { counters: { wall: { min: 13 } } }).problems.join()).toMatch(/不可能成立（wall 的範圍是 -6～12）/)
    expect(cv(g, { counters: { nope: { min: 1 } } }).problems.join()).toMatch(/沒有宣告這個計數器/)
    expect(cv(g, { counters: { wall: { eq: 1, min: 0 } } }).problems.join()).toMatch(/eq 不能和 min、max 一起寫/)
    expect(cv(g, { counters: { wall: {} } }).problems.join()).toMatch(/要寫 min、max 或 eq/)
  })

  it('rep：階換成信譽值（min 是到那一階要的值、max 是下一階的前一點、最高階沒有上限）；story_rule.rep_tiers 可以改', () => {
    const g = rig()
    expect(cv(g, { rep: { min: 2 } }).conditions).toEqual([{ kind: 'rep', min: 35 }])
    expect(cv(g, { rep: { max: 1 } }).conditions).toEqual([{ kind: 'rep', max: 34 }])
    expect(cv(g, { rep: { min: 1, max: 3 } }).conditions).toEqual([{ kind: 'rep', min: 15, max: 74 }])
    expect(cv(g, { rep: { min: 5, max: 5 } }).conditions).toEqual([{ kind: 'rep', min: 90 }])
    const tiers = [0, 10, 20, 30, 40, 50]
    expect(convertRequires(rig({ quests: [], extra: [{ id: 'r', content: { story_rule: [{ id: 'default', rep_tiers: tiers }] } } as unknown as ContentPack] }).k, { rep: { min: 3 } }).conditions).toEqual([{ kind: 'rep', min: 30 }])
    expect(holds(g, { rep: { max: 1 } })).toBe(true)
    expect(holds(g, { rep: { min: 1 } })).toBe(false)
    g.state.meters.rep = { _: 40 }
    expect(holds(g, { rep: { min: 2 } })).toBe(true)
    expect(holds(g, { rep: { max: 1 } })).toBe(false)
    expect(cv(g, { rep: { min: 6 } }).problems.join()).toMatch(/信譽的階 0～5/)
    expect(cv(g, { rep: { min: 3, max: 1 } }).problems.join()).toMatch(/min 比 max 大/)
  })

  it('immersion → track sink；affinity、favor、hostility → 同名的量表條件（每個鍵一條）', () => {
    const g = rig()
    expect(cv(g, { immersion: { min: 3 } }).conditions).toEqual([{ kind: 'track', track: 'sink', min: 3 }])
    expect(holds(g, { immersion: { min: 3 } })).toBe(false)
    g.state.actors.pc!.sink = 4
    expect(holds(g, { immersion: { min: 3 } })).toBe(true)
    expect(cv(g, { affinity: { npc_lian: { min: 10 }, npc_joe: { max: 5 } } }).conditions).toEqual([{ kind: 'affinity', key: 'npc_lian', min: 10 }, { kind: 'affinity', key: 'npc_joe', max: 5 }])
    expect(cv(g, { favor: { f_hiz: { min: 5 } } }).conditions).toEqual([{ kind: 'favor', key: 'f_hiz', min: 5 }])
    expect(cv(g, { hostility: { f_hiz: { eq: 0 } } }).conditions).toEqual([{ kind: 'hostility', key: 'f_hiz', min: 0, max: 0 }])
    expect(holds(g, { affinity: { npc_lian: { min: 10 } } })).toBe(false)
    g.state.meters.affinity = { npc_lian: 12 }
    expect(holds(g, { affinity: { npc_lian: { min: 10 } } })).toBe(true)
    expect(holds(g, { hostility: { f_hiz: { eq: 0 } } })).toBe(true)
    expect(cv(g, { affinity: { npc_nobody: { min: 1 } } }).problems.join()).toMatch(/查不到人 npc_nobody/)
    expect(cv(g, { favor: { f_nobody: { min: 1 } } }).problems.join()).toMatch(/查不到勢力 f_nobody/)
  })

  it('tendency：無 → not tendency_tag、有 → tendency_tag、深 → tendency_tag state deep；沒有人註冊條件時是錯誤', () => {
    const g = rig()
    expect(cv(g, { tendency: { bondage: '無', exhib: '有', hard: '深' } }).conditions).toEqual([
      { kind: 'not', of: { kind: 'tendency_tag', tag: 'bondage' } }, { kind: 'tendency_tag', tag: 'exhib' }, { kind: 'tendency_tag', tag: 'hard', state: 'deep' },
    ])
    expect(holds(g, { tendency: { bondage: '無' } })).toBe(true)
    expect(holds(g, { tendency: { bondage: '有' } })).toBe(false)
    g.state.ext.t_tend = { bondage: 'has', hard: 'deep' }
    expect(holds(g, { tendency: { bondage: '有' } })).toBe(true)
    expect(holds(g, { tendency: { bondage: '深' } })).toBe(false)
    expect(holds(g, { tendency: { hard: '深' } })).toBe(true)
    expect(holds(g, { tendency: { hard: '有' } })).toBe(true)
    expect(holds(g, { tendency: { bondage: '無' } })).toBe(false)
    expect(cv(g, { tendency: { bondage: '很深' } }).problems.join()).toMatch(/要是 無、有、深/)
  })

  it('weekday → time；hours → hour_range（[from, to)；跨午夜拆成 any 兩段）', () => {
    const g = rig()
    const wd = weekdayOf(at(10), g.k.timeRules)
    g.state.time = at(10)
    expect(cv(g, { weekday: [wd] }).conditions).toEqual([{ kind: 'time', weekday: [wd] }])
    expect(holds(g, { weekday: [wd] })).toBe(true)
    expect(holds(g, { weekday: [(wd + 1) % 7] })).toBe(false)
    expect(segmentWeekdayOf(at(10), g.k.timeRules)).toBe(wd)
    expect(cv(g, { hours: [8, 12] }).conditions).toEqual([{ kind: 'hour_range', from: 8, to: 12 }])
    expect(cv(g, { hours: [20, 2] }).conditions).toEqual([{ kind: 'any', of: [{ kind: 'hour_range', from: 20, to: 24 }, { kind: 'hour_range', from: 0, to: 2 }] }])
    for (const [hour, want] of [[8, true], [11, true], [12, false], [7, false]] as const) { g.state.time = at(10, hour); expect(holds(g, { hours: [8, 12] })).toBe(want) }
    for (const [hour, want] of [[20, true], [23, true], [0, true], [1, true], [2, false], [12, false], [19, false]] as const) { g.state.time = at(10, hour); expect(holds(g, { hours: [20, 2] })).toBe(want) }
    expect(cv(g, { hours: [5, 5] }).problems.join()).toMatch(/起和迄一樣/)
    expect(cv(g, { hours: [8] }).problems.join()).toMatch(/兩個鐘點/)
    expect(cv(g, { weekday: [7] }).problems.join()).toMatch(/0～6/)
  })

  it('allies → 每人一個 in_party；roster → in_roster（false 用 not）', () => {
    const g = rig()
    expect(cv(g, { allies: ['npc_lian', 'npc_joe'] }).conditions).toEqual([{ kind: 'in_party', who: 'npc_lian' }, { kind: 'in_party', who: 'npc_joe' }])
    expect(holds(g, { allies: ['npc_joe'] })).toBe(false)
    g.state.party = ['pc', 'npc_joe'] as never
    expect(holds(g, { allies: ['npc_joe'] })).toBe(true)
    expect(holds(g, { allies: ['npc_joe', 'npc_lian'] })).toBe(false)
    expect(cv(g, { roster: { npc_joe: true, npc_lian: false } }).conditions).toEqual([{ kind: 'in_roster', who: 'npc_joe' }, { kind: 'not', of: { kind: 'in_roster', who: 'npc_lian' } }])
    expect(holds(g, { roster: { npc_joe: true } })).toBe(false)
    g.state.ext.t_roster = ['npc_joe']
    expect(holds(g, { roster: { npc_joe: true, npc_lian: false } })).toBe(true)
    expect(cv(g, { allies: ['npc_nobody'] }).problems.join()).toMatch(/查不到人 npc_nobody/)
  })

  it('city_event、city_event_none：有人註冊 city_event 條件才轉，沒有是錯誤', () => {
    const g = rig()
    expect(cv(g, { city_event: 'ce_riot' }).problems.join()).toMatch(/條件 city_event 還沒有人註冊/)
    const withCity: Feature = { id: 'city_stub', install(k) { k.conditions.register({ kind: 'city_event', owner: 'city_stub', ...INERT, test: (c, { state }) => state.ext.t_city === c.event }) } }
    const h = rig({ features: [withCity] })
    expect(cv(h, { city_event: 'ce_riot' }).conditions).toEqual([{ kind: 'city_event', event: 'ce_riot' }])
    expect(cv(h, { city_event_none: ['ce_riot', 'ce_fire'] }).conditions).toEqual([{ kind: 'not', of: { kind: 'any', of: [{ kind: 'city_event', event: 'ce_riot' }, { kind: 'city_event', event: 'ce_fire' }] } }])
    expect(holds(h, { city_event: 'ce_riot' })).toBe(false)
    h.state.ext.t_city = 'ce_riot'
    expect(holds(h, { city_event: 'ce_riot' })).toBe(true)
    expect(holds(h, { city_event_none: 'ce_riot' })).toBe(false)
  })

  it('all 原樣收；其餘的鍵：物件展開成 { kind: 鍵, ...值 }、true、false（not）；認不得的鍵是錯誤', () => {
    const g = rig()
    expect(cv(g, { all: [{ kind: 'money', cash: 10 }] }).conditions).toEqual([{ kind: 'money', cash: 10 }])
    expect(cv(g, { attr: { attr: 'charm', min: 12 } }).conditions).toEqual([{ kind: 'attr', attr: 'charm', min: 12 }])
    expect(cv(g, { npc_here: { npc: 'npc_lian' } }).conditions).toEqual([{ kind: 'npc_here', npc: 'npc_lian' }])
    expect(cv(g, { npc_here: false }).conditions).toEqual([{ kind: 'not', of: { kind: 'npc_here' } }])
    expect(cv(g, { totally_unknown: { x: 1 } }).problems.join()).toMatch(/requires\.totally_unknown：不認得這個條件/)
    expect(cv(g, { attr: { kind: 'attr', attr: 'charm' } }).problems.join()).toMatch(/不用寫 kind/)
    expect(cv(g, { attr: { attr: 'nope' } }).problems.join()).toMatch(/屬性的 id/)
    expect(cv(g, 'flags').problems.join()).toMatch(/要是鍵值物件/)
    expect(cv(g, undefined)).toEqual({ conditions: [], problems: [] })
  })

  it('條件 quest：沒寫 status 是開過就算；active、done、closed；ending 要完成而且是那個結局', () => {
    const g = rig()
    const store = { active: { fx_a: { since: 0, via: 'npc', nodes: {}, picks: {}, clocks: {}, picked: {} } }, done: { fx_d: { ending: 'good', day: 3, picks: {} } }, closed: { fx_c: { why: 'missed', day: 4 } }, log: [], counter_log: [], orphans: [] }
    g.state.ext.quest = store
    expect(holds(g, { quest: { quest: 'fx_a' } })).toBe(true)
    expect(holds(g, { quest: { quest: 'fx_a', status: 'active' } })).toBe(true)
    expect(holds(g, { quest: { quest: 'fx_a', status: 'done' } })).toBe(false)
    expect(holds(g, { quest: { quest: 'fx_d', status: 'done' } })).toBe(true)
    expect(holds(g, { quest: { quest: 'fx_d', ending: 'good' } })).toBe(true)
    expect(holds(g, { quest: { quest: 'fx_d', ending: 'bad' } })).toBe(false)
    expect(holds(g, { quest: { quest: 'fx_c', status: 'closed' } })).toBe(true)
    expect(holds(g, { quest: { quest: 'fx_zzz' } })).toBe(false)
    expect(g.k.conditions.validate({ kind: 'quest', quest: 'x', status: 'nope' }, 'c').join()).toMatch(/status 只能是/)
    expect(g.k.conditions.validate({ kind: 'quest', quest: 'x', status: 'active', ending: 'e' }, 'c').join()).toMatch(/ending 只有/)
  })
})

// ===================================================================================================================
describe('轉換：效果與結果（DATA 14.6；W20）', () => {
  it('陣列寫法：十幾種逐項對（位置參數表 EFFECT_ARGS；少寫的用預設）', () => {
    const cases: Array<[unknown[], Rec]> = [
      [['cash', 72], { kind: 'cash', amount: 72 }],
      [['cred', -5], { kind: 'cred', amount: -5 }],
      [['time', 2], { kind: 'time', hours: 2 }],
      [['affinity', 'npc_lian', 5], { kind: 'affinity', key: 'npc_lian', amount: 5 }],
      [['favor', 'f_hiz', -3], { kind: 'favor', key: 'f_hiz', amount: -3 }],
      [['hostility_floor', 'f_hiz', 20, 7], { kind: 'hostility_floor', key: 'f_hiz', amount: 20, days: 7 }],
      [['rep', 4], { kind: 'rep', amount: 4 }],
      [['item', 'it_key'], { kind: 'item', id: 'it_key', qty: 1 }],
      [['item', 'it_key', 3], { kind: 'item', id: 'it_key', qty: 3 }],
      [['flag', 'story:x'], { kind: 'flag', key: 'story:x', value: true }],
      [['flag', 'story:x', false], { kind: 'flag', key: 'story:x', value: false }],
      [['bridge', 'sense', 2], { kind: 'bridge', param: 'sense', amount: 2 }],
      [['tendency', 'bondage', 'deep'], { kind: 'tendency', tag: 'bondage', to: 'deep' }],
      [['perk', 'p_tough'], { kind: 'perk', id: 'p_tough' }],
      [['meet', 'npc_lian'], { kind: 'meet', npc: 'npc_lian' }],
      [['npc_known', 'npc_lian', 'name'], { kind: 'npc_known', npc: 'npc_lian', fact: 'name' }],
      [['roster_add', 'npc_joe', 'story'], { kind: 'roster_add', who: 'npc_joe', source: 'story' }],
      [['owed', 'npc_joe', 'small'], { kind: 'owed', who: 'npc_joe', size: 'small' }],
      [['start_quest', 'fx_next'], { kind: 'start_quest', quest: 'fx_next' }],
      [['counters', { wall: 1 }, 'fx_lian.1'], { kind: 'counters', values: { wall: 1 }, source: 'fx_lian.1' }],
      [['relation_tag', { npc: 'npc_lian', tag: 'friend' }], { kind: 'relation_tag', npc: 'npc_lian', tag: 'friend' }],
      [['npc_desc', { npc: 'npc_lian', text: '老了' }], { kind: 'npc_desc', npc: 'npc_lian', text: '老了' }],
      [['dress', { outfit: 'formal' }], { kind: 'dress', outfit: 'formal' }],
    ]
    expect(cases.length).toBeGreaterThanOrEqual(10)
    for (const [raw, want] of cases) expect(convertEffect(raw)).toEqual({ effect: want, problems: [] })
    // 物件寫法原樣收
    expect(convertEffect({ kind: 'cash', amount: 5 }).effect).toEqual({ kind: 'cash', amount: 5 })
    // 表上的每一種都轉得出來
    for (const [kind, spec] of Object.entries(EFFECT_ARGS)) {
      const raw = spec === 'object' ? [kind, { x: 1 }] : [kind, ...spec.map(() => 1)]
      expect(convertEffect(raw).problems, kind).toEqual([])
    }
  })

  it('陣列寫法的錯誤：沒有位置參數的種類、參數太多、物件寫法缺 kind、不是陣列也不是物件', () => {
    expect(convertEffect(['nope_kind', 1]).problems.join()).toMatch(/沒有位置參數的寫法/)
    expect(convertEffect(['cash', 1, 2]).problems.join()).toMatch(/最多 1 個參數/)
    expect(convertEffect(['relation_tag', 1]).problems.join()).toMatch(/第二個是物件/)
    expect(convertEffect({ amount: 1 }).problems.join()).toMatch(/kind/)
    expect(convertEffect('cash').problems.join()).toMatch(/要是 \["種類"/)
    expect(convertEffect([5]).problems.join()).toMatch(/效果的種類/)
  })

  it('convertEffects：種類沒有人註冊是錯誤（只在 refs 時查）；效果自己的參數也問它的 validate', () => {
    const g = rig()
    expect(convertEffects(g.k, [['cash', 5], ['affinity', 'npc_lian', 2]]).problems).toEqual([])
    expect(convertEffects(g.k, [['cash', 5], { kind: 'nope', x: 1 }]).problems.join()).toMatch(/effects\[1\]\.kind：效果 nope 還沒有人註冊/)
    expect(convertEffects(g.k, [{ kind: 'nope' }], { refs: false }).problems).toEqual([])
    expect(convertEffects(g.k, [['cash', 'lots']]).problems.length).toBeGreaterThan(0)
    expect(convertEffects(g.k, 'x').problems.join()).toMatch(/要是效果的陣列/)
  })

  it('結果：set_flags、counters、effects、xp、feed、later、complete、text 轉成內部的 Outcome', () => {
    const g = rig()
    const r = convertOutcome(g.k, { set_flags: ['a'], counters: { wall: 2, truth: -1 }, effects: [['cash', 10], ['flag', 'story:b']], xp: 3, feed: { text: '一則' }, later: [{ in: 1 }], complete: 'good', text: '好了。' })
    expect(r.problems).toEqual([])
    expect(r.outcome).toEqual({ flags: ['a'], counters: { wall: 2, truth: -1 }, effects: [{ kind: 'cash', amount: 10 }, { kind: 'flag', key: 'story:b', value: true }], xp: 3, feed: [{ text: '一則' }], later: [{ in: 1 }], complete: 'good', close: false, text: '好了。' })
    expect(convertOutcome(g.k, { complete: true }).outcome.complete).toBe(true)
    expect(convertOutcome(g.k, undefined).outcome).toEqual({ flags: [], counters: {}, effects: [], xp: 0, feed: [], later: [], complete: null, close: false })
    expect(convertOutcome(g.k, { nope: 1 }).problems.join()).toMatch(/不認得/)
    expect(convertOutcome(g.k, { close: true }).problems.join()).toMatch(/不認得/)
    expect(convertOutcome(g.k, { close: true }, { expire: true }).outcome.close).toBe(true)
    expect(convertOutcome(g.k, { counters: { wall: 0 } }).problems.join()).toMatch(/非 0 的整數/)
    expect(convertOutcome(g.k, { xp: -1 }).problems.join()).toMatch(/xp/)
  })
})

// ===================================================================================================================
describe('載入檢查：DATA 14.12 的每一條錯誤', () => {
  it('樣本 fx_lian 本身沒有錯誤，一次載入就過（load 與 ready 兩段）', () => {
    const g = rig()
    expect(problems(g, LIAN, 'load')).toEqual([])
    expect(problems(g, LIAN)).toEqual([])
    expect(g.k.content.has('quest', 'fx_lian')).toBe(true)
  })

  it('id 的前綴要登記、line 要和前綴對得上、flags_only 的前綴不能當線；訊息點名欄位', () => {
    const g = rig()
    expect(problems(g, quest({ id: 'zz_x' }), 'load').join()).toMatch(/id：前綴要登記在 story_rule\.prefixes/)
    expect(problems(g, quest({ line: 'origin' }), 'load').join()).toMatch(/line：前綴 fx_ 對的是 fixer/)
    expect(problems(g, quest({ id: 'lg_x', line: 'legend' }), 'load').join()).toMatch(/只記旗標/)
    expect(problems(g, quest({ id: 'fx_' }), 'load').join()).toMatch(/前綴後面還要有名字/)
    expect(problems(g, quest({ line: 'nope' }), 'load').join()).toMatch(/line：要是/)
    expect(problems(g, { ...quest(), surprise: 1 }, 'load').join()).toMatch(/surprise：不認得的欄位/)
  })

  it('載入時整批擋下：訊息點名「quest/<id>：」與欄位', () => {
    expect(() => rig({ quests: [quest({ line: 'origin' })] })).toThrow(/quest\/fx_lian[^]*line：前綴 fx_/)
    expect(() => rig({ quests: [quest({ nodes: [] })] })).toThrow(/nodes：要是任務點的陣列/)
  })

  it('任務點：id 唯一、label 唯一、choice 2～4 個選項、kind 對、欄位不認得', () => {
    const g = rig()
    const nodes = (...n: Rec[]) => quest({ nodes: n })
    const story = (id: string, o: Rec = {}): Rec => ({ id, title: id, kind: 'story', success: {}, ...o })
    expect(problems(g, nodes(story('a'), story('a', { success: { complete: 'good' } })), 'load').join()).toMatch(/nodes\[1\]\.id：a 在這條線裡重複/)
    expect(problems(g, nodes(story('Bad Id')), 'load').join()).toMatch(/nodes\[0\]\.id：要是小寫英文/)
    expect(problems(g, nodes(story('a', { kind: 'dance' })), 'load').join()).toMatch(/nodes\[0\]\.kind：要是/)
    expect(problems(g, nodes(story('a', { zzz: 1 })), 'load').join()).toMatch(/nodes\[0\]\.zzz：不認得/)
    const opt = (label: string): Rec => ({ label, success: {} })
    const choice = (...o: Rec[]) => nodes({ id: 'c', title: 'c', kind: 'choice', options: o })
    expect(problems(g, choice(opt('a')), 'load').join()).toMatch(/options：要是 2～4 個選項/)
    expect(problems(g, choice(opt('a'), opt('b'), opt('c'), opt('d'), opt('e')), 'load').join()).toMatch(/options：要是 2～4 個選項/)
    expect(problems(g, choice(opt('a'), opt('b'), opt('c'), opt('d')), 'load').join()).not.toMatch(/options：要是 2～4/)
    expect(problems(g, choice(opt('a'), opt('a')), 'load').join()).toMatch(/options\[1\]\.label：「a」在這一點重複/)
    expect(problems(g, nodes({ id: 'k', title: 'k', kind: 'check', success: {} }), 'load').join()).toMatch(/nodes\[0\]\.check：kind 是 check 的任務點要寫 check/)
    expect(problems(g, nodes(story('s', { check: { attr: 'charm', skill: 'persuade', dc: 5 } })), 'load').join()).toMatch(/kind 是 story 的任務點不用 check/)
    expect(problems(g, nodes(story('s', { success: undefined })), 'load').join()).toMatch(/要寫 success/)
  })

  it('開頭：start.kind、各種開頭要的欄位、npc 與地點查得到、board 的字數上限', () => {
    const g = rig()
    const st = (s: Rec) => quest({ start: s })
    expect(problems(g, st({ kind: 'dance' }), 'load').join()).toMatch(/start\.kind：要是 auto、npc/)
    expect(problems(g, st({ kind: 'npc', npc: 'npc_nobody' })).join()).toMatch(/start\.npc：查不到人 npc_nobody/)
    expect(problems(g, st({ kind: 'npc' }), 'load').join()).toMatch(/start\.npc：要是人的 id/)
    expect(problems(g, st({ kind: 'block', block: 'blk_nowhere' })).join()).toMatch(/查不到街區 blk_nowhere/)
    expect(problems(g, st({ kind: 'block', block: 'blk_home' }))).toEqual([])
    expect(problems(g, st({ kind: 'board', text: '字'.repeat(41), district: 'd_old' }), 'load').join()).toMatch(/start\.text：最多 40 個字/)
    expect(problems(g, st({ kind: 'board', text: '字'.repeat(40), district: 'd_old' }))).toEqual([])
    expect(problems(g, st({ kind: 'board', text: '牆上' }), 'load').join()).toMatch(/district 或 block/)
    expect(problems(g, st({ kind: 'board', text: '牆上', district: 'd_nowhere' })).join()).toMatch(/start\.district：查不到區 d_nowhere/)
    expect(problems(g, st({ kind: 'rogue' }), 'load').join()).toMatch(/start\.rogue：要是流竄 AI 的 id/)
    expect(problems(g, st({ kind: 'auto', zzz: 1 }), 'load').join()).toMatch(/start\.zzz：不認得/)
    expect(problems(g, st({ kind: 'auto' }))).toEqual([])
  })

  it('at：block、bridge、npc 查得到才收；site、area 引擎還沒有，被 placeProblems 擋；訊息點名欄位', () => {
    const g = rig()
    const node = (atx: unknown) => quest({ nodes: [{ id: 'a', title: 'a', kind: 'story', at: atx, success: { complete: 'good' } }] })
    expect(problems(g, node({ where: 'block', block: 'blk_home' }))).toEqual([])
    expect(problems(g, node({ where: 'block', block: 'blk_home', facility: 'board' }))).toEqual([])
    expect(problems(g, node({ where: 'bridge', bridge: 'blk_bridge' }))).toEqual([])
    expect(problems(g, node({ where: 'npc', npc: 'npc_lian' }))).toEqual([])
    expect(problems(g, node({ where: 'block', block: 'blk_nowhere' })).join()).toMatch(/nodes\[0\]\.at：查不到街區 blk_nowhere/)
    expect(problems(g, node({ where: 'block', block: 'blk_home', facility: 'nope' })).join()).toMatch(/沒有設施 nope/)
    expect(problems(g, node({ where: 'bridge', bridge: 'blk_home' })).join()).toMatch(/不是橋接區/)
    expect(problems(g, node({ where: 'npc', npc: 'npc_nobody' })).join()).toMatch(/查不到 NPC npc_nobody/)
    expect(problems(g, node({ where: 'site', site: 's_x' })).join()).toMatch(/要地還沒有實作/)
    expect(problems(g, node({ where: 'area', area: 'a_x' })).join()).toMatch(/任務區域還沒有實作/)
    expect(problems(g, node({ where: 'moon' })).join()).toMatch(/nodes\[0\]\.at：where 要是/)
    expect(problems(g, node('here'), 'load').join()).toMatch(/nodes\[0\]\.at：要是 \{ where/)
  })

  it('動作：combat 的 foes 查得到、帶 npc 欄位的敵人不能當 foes（替身規則）；check、commission、opinion 的欄位', () => {
    const g = rig()
    const combat = (foes: unknown) => quest({ nodes: [{ id: 'a', title: 'a', kind: 'combat', combat: { foes }, success: { complete: 'good' } }] })
    expect(problems(g, combat([{ en: 'en_thug', n: 2 }]))).toEqual([])
    expect(problems(g, combat([{ en: 'en_lian_guard' }])).join()).toMatch(/nodes\[0\]\.combat\.foes\[0\]\.en：en_lian_guard 帶 npc 欄位[^]*替身敵人/)
    expect(problems(g, combat([{ en: 'en_nobody' }])).join()).toMatch(/查不到敵人 en_nobody/)
    expect(problems(g, combat([])).join()).toMatch(/至少一個敵人/)
    expect(problems(g, combat([{ en: 'en_thug', n: 0 }]), 'load').join()).toMatch(/\.n：要是 1 以上的整數/)
    const one = (n: Rec) => quest({ nodes: [{ id: 'a', title: 'a', success: { complete: 'good' }, ...n }] })
    expect(problems(g, one({ kind: 'check', check: { attr: 'charm', skill: 'persuade', dc: 12, dc_if: [{ requires: { flags: ['x'] }, dc: 8 }] } })).join()).not.toMatch(/check/)
    expect(problems(g, one({ kind: 'check', check: { attr: 'luck', skill: 'persuade', dc: 12 } })).join()).toMatch(/check\.attr：要是屬性的 id/)
    expect(problems(g, one({ kind: 'check', check: { attr: 'charm', skill: 'nope', dc: 12 } })).join()).toMatch(/查不到基本功 nope/)
    expect(problems(g, one({ kind: 'check', check: { attr: 'charm', skill: 'persuade' } }), 'load').join()).toMatch(/check\.dc：要是整數/)
    expect(problems(g, one({ kind: 'commission', commission: 'cm_lian' }))).toEqual([])
    expect(problems(g, one({ kind: 'commission', commission: 'cm_other' })).join()).not.toMatch(/series 要是這條線/) // 0cs-3：series 也可以是系列的 id；系列功能沒裝時不擋（DATA 第 9 節）
    expect(problems(g, one({ kind: 'commission', commission: 'cm_nobody' })).join()).toMatch(/查不到委託 cm_nobody/)
  })

  it('requires 與效果：認不得的鍵、沒有人註冊的效果、效果參數壞掉；訊息點名欄位', () => {
    const g = rig()
    const node = (n: Rec) => quest({ nodes: [{ id: 'a', title: 'a', kind: 'story', success: { complete: 'good' }, ...n }] })
    expect(problems(g, node({ requires: { zzz: { a: 1 } } })).join()).toMatch(/nodes\[0\]\.requires\.zzz：不認得這個條件/)
    expect(problems(g, node({ success: { complete: 'good', effects: [{ kind: 'nope' }] } })).join()).toMatch(/nodes\[0\]\.success\.effects\[0\]\.kind：效果 nope 還沒有人註冊/)
    expect(problems(g, node({ success: { complete: 'good', effects: [['cash', 'x']] } })).join()).toMatch(/success\.effects\[0\]/)
    // load 階段不查有沒有人註冊（內容先載入、功能後註冊的順序）
    expect(problems(g, node({ success: { complete: 'good', effects: [{ kind: 'nope' }] } }), 'load')).toEqual([])
    expect(problems(g, node({ requires: { zzz: { a: 1 } } }), 'load').join()).toMatch(/不認得這個條件/)
  })

  it('計數器：delta 超過 2、delta 是 0、沒有宣告的計數器、效果 counters 的 delta 都擋；2 與 −2 可以', () => {
    const g = rig()
    const out = (o: Rec) => quest({ nodes: [{ id: 'a', title: 'a', kind: 'story', success: { complete: 'good', ...o } }] })
    expect(problems(g, out({ counters: { wall: 3 } }), 'load').join()).toMatch(/nodes\[0\]\.success\.counters\.wall：每次的變動最多 2（拿到 3；DATA 14\.8）/)
    expect(problems(g, out({ counters: { wall: -3 } }), 'load').join()).toMatch(/最多 2/)
    expect(problems(g, out({ counters: { wall: 2, contract: -2 } }), 'load')).toEqual([])
    expect(problems(g, out({ counters: { wall: 0 } }), 'load').join()).toMatch(/非 0 的整數/)
    expect(problems(g, out({ counters: { nope: 1 } })).join()).toMatch(/counters\.nope：沒有宣告這個計數器/)
    expect(problems(g, out({ counters: { nope: 1 } }), 'load')).toEqual([])
    expect(problems(g, out({ effects: [['counters', { wall: 3 }]] }), 'load').join()).toMatch(/最多 2/)
    const ending = quest({ endings: [{ id: 'good', reward: { counters: { truth: 3 } } }] })
    expect(problems(g, ending, 'load').join()).toMatch(/endings\[0\]\.reward\.counters\.truth：每次的變動最多 2/)
  })

  it('結局與 complete：complete 指到不存在的結局、沒有任何 complete（走不完）、結局的 reward 不能再 complete、結局 id 重複', () => {
    const g = rig()
    const nodes = (success: Rec) => quest({ nodes: [{ id: 'a', title: 'a', kind: 'story', success }] })
    expect(problems(g, nodes({ complete: 'nope' }), 'load').join()).toMatch(/success\.complete：指到不存在的結局 nope/)
    expect(problems(g, nodes({}), 'load').join()).toMatch(/沒有任何任務點的結果寫了 complete（線走不完）/)
    expect(problems(g, nodes({ complete: true })).join()).not.toMatch(/complete/)
    expect(problems(g, { ...quest({ endings: [{ id: 'a' }, { id: 'b' }] }), nodes: [{ id: 'a', title: 'a', kind: 'story', success: { complete: true } }] }, 'load').join()).toMatch(/要寫結局的 id/)
    expect(problems(g, quest({ endings: [{ id: 'good', reward: { complete: true } }] }), 'load').join()).toMatch(/reward\.complete：結局的報酬不能再結束線/)
    expect(problems(g, quest({ endings: [{ id: 'good' }, { id: 'good' }] }), 'load').join()).toMatch(/endings\[1\]\.id：good 重複/)
    // 沒寫 endings：視為 [{ id: 'done' }]，complete: 'done' 與 true 都行
    const noEnd = { ...quest(), nodes: [{ id: 'a', title: 'a', kind: 'story', success: { complete: 'done' } }] } as Rec
    delete noEnd.endings
    delete noEnd.exclusive
    expect(problems(g, noEnd)).toEqual([])
  })

  it('exclusive 與 missable：旗標要是這條線自己寫得出來的；missable 的 closed_by 要有人寫（ready 才查）', () => {
    const g = rig()
    expect(problems(g, quest({ exclusive: [['fx_lian_help', 'fx_nobody']] }), 'load').join()).toMatch(/exclusive\[0\]：旗標 fx_nobody 不是這條線自己寫得出來的/)
    expect(problems(g, quest({ exclusive: [['fx_lian_help']] }), 'load').join()).toMatch(/exclusive\[0\]：每一組要有 2 個以上/)
    expect(problems(g, quest({ missable: [{ flag: 'fx_lian_met', closed_by: ['fx_lian_refuse'] }] }))).toEqual([])
    expect(problems(g, quest({ missable: [{ flag: 'fx_nobody', closed_by: ['fx_lian_refuse'] }] }), 'load').join()).toMatch(/missable\[0\]\.flag：旗標 fx_nobody 不是這條線自己寫得出來的/)
    expect(problems(g, quest({ missable: [{ node: 'n9', closed_by: ['fx_lian_refuse'] }] }), 'load').join()).toMatch(/missable\[0\]\.node：這條線沒有任務點 n9/)
    expect(problems(g, quest({ missable: [{ flag: 'fx_lian_met', closed_by: ['fx_never_written'] }] })).join()).toMatch(/missable\[0\]\.closed_by：旗標 fx_never_written 沒有任何地方寫得出來/)
    expect(problems(g, quest({ missable: [{ flag: 'fx_lian_met', closed_by: ['fx_never_written'] }] }), 'load')).toEqual([])
    expect(problems(g, quest({ missable: [{ closed_by: ['x'] }] }), 'load').join()).toMatch(/flag 和 node 要寫一個/)
  })

  it('deadline：一條線最多一個任務點、kind 對、on_expire 要寫、city_event 查得到（有定義這個種類時）', () => {
    const g = rig()
    const dl = (d: Rec): Rec => ({ kind: 'days', from: 'fx_lian_met', days: 5, on_expire: 'wait', ...d })
    const two = quest({ nodes: [{ id: 'a', title: 'a', kind: 'story', deadline: dl({}), success: {} }, { id: 'b', title: 'b', kind: 'story', deadline: dl({}), success: { complete: 'good' } }] })
    expect(problems(g, two, 'load').join()).toMatch(/一條線最多一個任務點帶 deadline（拿到 a、b；DATA 14\.5）/)
    const one = (d: unknown) => quest({ nodes: [{ id: 'a', title: 'a', kind: 'story', deadline: d, success: { complete: 'good' } }] })
    expect(problems(g, one(dl({})), 'load')).toEqual([])
    expect(problems(g, one(dl({ kind: 'weeks' })), 'load').join()).toMatch(/deadline\.kind：要是 city_event 或 days/)
    expect(problems(g, one(dl({ days: 0 })), 'load').join()).toMatch(/deadline\.days/)
    expect(problems(g, one({ kind: 'days', from: 'x', days: 3 }), 'load').join()).toMatch(/on_expire：要寫/)
    expect(problems(g, one(dl({ on_expire: { set_flags: ['fx_lian_late'], close: true } })), 'load')).toEqual([])
    expect(problems(g, one(dl({ on_expire: { complete: 'good' } })), 'load')).toEqual([])
    expect(problems(g, one(dl({ on_expire: { zzz: 1 } })), 'load').join()).toMatch(/on_expire\.zzz：不認得/)
    // 沒有 city_event 內容種類時只在警告提醒（W30），不是錯誤
    expect(problems(g, one({ kind: 'city_event', event: 'ce_riot', on_expire: 'wait' }))).toEqual([])
  })

  it('標籤：不認得的標籤擋、ai:／rogue:／tendency: 開頭的收；帶 adult_scene 的要有對應標籤；一條路徑上最多一個成人場景（M7-small-12）', () => {
    const g = rig()
    expect(problems(g, quest({ tags: ['nope_tag'] }), 'load').join()).toMatch(/tags：不認得標籤 nope_tag/)
    expect(problems(g, quest({ tags: ['ntr', 'ai:lain', 'rogue:ember', 'tendency:bondage'] }), 'load')).toEqual([])
    const scene = { when: 'success', nature: 'consensual' }
    const node = (n: Rec, tags?: string[]) => quest({ ...(tags ? { tags } : {}), nodes: [{ id: 'a', title: 'a', kind: 'story', success: { complete: 'good' }, ...n }] })
    expect(problems(g, node({ adult_scene: scene }), 'load').join()).toMatch(/adult_scene：帶成人場景的任務點要有對應的標籤/)
    expect(problems(g, node({ adult_scene: scene, tags: ['ntr'] }), 'load')).toEqual([])
    expect(problems(g, node({ adult_scene: scene }, ['ntr']), 'load')).toEqual([])
    // 選項互斥、只走選中的那一個：任務點沒帶時，每個選項各帶一個照收（M7-small-12；原本「任務點與選項合計一個」擋）
    const opts = [{ label: 'a', adult_scene: scene, success: { complete: 'good' } }, { label: 'b', adult_scene: scene, success: {} }]
    expect(problems(g, quest({ tags: ['ntr'], nodes: [{ id: 'a', title: 'a', kind: 'choice', options: opts }] }), 'load')).toEqual([])
    // 任務點自己帶了，選項就不能再帶（選了那個選項會走到兩個）
    expect(problems(g, quest({ tags: ['ntr'], nodes: [{ id: 'a', title: 'a', kind: 'choice', adult_scene: scene, options: opts }] }), 'load').join()).toMatch(/options\[0\]\.adult_scene：任務點已經帶了成人場景，選項不能再帶/)
  })

  it('傳奇線：不能有 exclusive、missable、deadline、repeatable；variants 的格式', () => {
    const g = rig()
    const legend = (o: Rec = {}): Rec => ({ ...quest({ id: 'end_x', line: 'legend', exclusive: undefined }), ...o })
    expect(problems(g, legend({ exclusive: [['a', 'b']] }), 'load').join()).toMatch(/傳奇線不寫/)
    expect(problems(g, legend({ repeatable: true }), 'load').join()).toMatch(/repeatable：傳奇一律不能重複/)
    expect(problems(g, legend({ nodes: [{ id: 'a', title: 'a', kind: 'story', deadline: { kind: 'days', from: 'x', days: 3, on_expire: 'wait' }, success: { complete: 'good' } }] }), 'load').join()).toMatch(/傳奇線不寫 deadline/)
    const variants = (v: unknown) => legend({ nodes: [{ id: 'a', title: 'a', kind: 'commission', variants: v, success: { complete: 'good' } }] })
    expect(problems(g, variants([{ id: 'v2', when: { flags: ['x'] }, commission: 'cm_lian', ending: 'good' }, { id: 'v1', commission: 'cm_lian', ending: 'good' }]), 'load')).toEqual([])
    expect(problems(g, variants([{ id: 'v1' }]), 'load').join()).toMatch(/variants\[0\]\.commission：要是委託的 id/)
    expect(problems(g, variants([{ id: 'v1', commission: 'c' }, { id: 'v1', commission: 'c' }]), 'load').join()).toMatch(/variants\[1\]\.id：v1 在這一點重複/)
    expect(problems(g, variants([]), 'load').join()).toMatch(/variants/)
    // 版本的涵蓋、預設版的位置、commission 與 ending 查不查得到：M6-legend 的測試（M6-legend.test.ts）
    expect(problems(g, variants([{ id: 'v1', commission: 'cm_lian', ending: 'good' }]))).toEqual([])
  })

  it('可重複的事件（有 repeat_days）帶 counters 在 ready 擋；沒有 repeat_days 或沒有 counters 不擋；event 種類沒定義時略過', () => {
    const ev = (e: Rec): ContentPack => ({ id: 'ev', content: { event: [e] } as unknown as ContentPack['content'] })
    expect(() => rig({ quests: [], extra: [ev({ id: 'ev_a', repeat_days: 3, effects: [['counters', { wall: 1 }]] })] })).toThrow(/event\/ev_a：可以重複的事件（有 repeat_days）不能帶 counters/)
    expect(() => rig({ quests: [], extra: [ev({ id: 'ev_a', repeat_days: 3, outcomes: [{ effects: [{ kind: 'counters', values: { wall: 1 } }] }] })] })).toThrow(/repeat_days/)
    expect(() => rig({ quests: [], extra: [ev({ id: 'ev_a', effects: [['counters', { wall: 1 }]] })] })).not.toThrow()
    expect(() => rig({ quests: [], extra: [ev({ id: 'ev_a', repeat_days: 3, effects: [['cash', 5]] })] })).not.toThrow()
    // event 種類沒有人定義：quest 單獨裝照常
    const g = makeGame({ features: [questFeature], content: [] }).game
    expect(g.k.content.hasKind('event')).toBe(false)
  })
})

// ===================================================================================================================
describe('載入警告（DATA 14.12；W30、W86）：收、但列在 warnings', () => {
  const warn = (g: G): string[] => contentWarnings(g.k)
  const mine = (g: G, id = 'fx_lian'): string[] => warn(g).filter((w) => w.startsWith(`任務線 ${id}：`))

  it('樣本 fx_lian 沒有這條線自己的警告；沒有任何任務線時完全沒有警告', () => {
    expect(mine(rig())).toEqual([])
    expect(warn(rig({ quests: [] }))).toEqual([])
  })

  it('summary 與 title 空：警告', () => {
    const g = rig({ quests: [quest({ summary: '', title: undefined })] })
    expect(has(mine(g), /title 是空的/)).toBe(true)
    expect(has(mine(g), /summary 是空的/)).toBe(true)
  })

  it('讀了沒有人寫的旗標：警告（點名旗標）', () => {
    const g = rig({ quests: [quest({ nodes: [...(LIAN.nodes as Rec[]).slice(0, 2), { id: 'n3', title: '收尾', kind: 'story', requires: { flags_any: ['fx_lian_help', 'fx_lian_refuse'], flags: ['fx_lian_ghost'] }, success: { complete: 'good' } }] })] })
    expect(has(mine(g), /讀了沒有任何地方寫得出來的旗標 fx_lian_ghost/)).toBe(true)
  })

  it('寫了沒有人讀的旗標：警告；結局報酬寫的世界旗標與 end_ 開頭的不算', () => {
    const g = rig({ quests: [quest({ nodes: [{ ...(LIAN.nodes as Rec[])[0], success: { set_flags: ['fx_lian_met', 'fx_lian_unused'], counters: { wall: 1 } } }, ...(LIAN.nodes as Rec[]).slice(1)] })] })
    expect(has(mine(g), /寫了旗標 fx_lian_unused，但沒有任何條件讀它/)).toBe(true)
    expect(has(mine(g), /fx_lian_met，但沒有/)).toBe(false)
    expect(has(mine(g), /end_lian_good/)).toBe(false)
    // 另一條線讀它就不算沒有人讀
    const other = quest({ id: 'fx_other', title: '別條', summary: '別條。', start: { kind: 'auto', requires: { flags: ['fx_lian_unused'] } }, nodes: [{ id: 'a', title: 'a', kind: 'story', success: { complete: 'done' } }], endings: undefined, exclusive: undefined })
    delete other.endings
    delete other.exclusive
    const h = rig({ quests: [(g.k.content.get('quest', 'fx_lian') as Rec), other] })
    expect(has(mine(h), /fx_lian_unused，但沒有/)).toBe(false)
  })

  it('寫了別條線前綴的旗標：警告（W86）', () => {
    const g = rig({ quests: [quest({ nodes: [{ ...(LIAN.nodes as Rec[])[0], success: { set_flags: ['fx_lian_met', 'cp_other_x'], counters: { wall: 1 } } }, ...(LIAN.nodes as Rec[]).slice(1)] })] })
    expect(has(mine(g), /寫了別條線前綴（cp_）的旗標 cp_other_x/)).toBe(true)
  })

  it('任務點永遠開不了（互相等待、沒有入口）：警告；線本身走得完所以不是錯誤', () => {
    const g = rig({
      quests: [quest({
        nodes: [
          { id: 'x', title: 'x', kind: 'story', success: { complete: 'good' } },
          { id: 'a', title: 'a', kind: 'story', requires: { flags: ['fx_lian_b'] }, success: { set_flags: ['fx_lian_a'] } },
          { id: 'b', title: 'b', kind: 'story', requires: { flags: ['fx_lian_a'] }, success: { set_flags: ['fx_lian_b'] } },
        ],
        exclusive: undefined,
      })],
    })
    expect(has(mine(g), /任務點 a 永遠開不了/)).toBe(true)
    expect(has(mine(g), /任務點 b 永遠開不了/)).toBe(true)
    expect(has(mine(g), /任務點 x 永遠開不了/)).toBe(false)
  })

  it('把某個標籤全關掉之後結局走不到：警告', () => {
    const g = rig({
      quests: [quest({
        nodes: [
          { id: 'a', title: 'a', kind: 'choice', options: [{ label: '走 ntr 的路', tags: ['ntr'], success: { complete: 'good' } }, { label: '別的路', success: {} }] },
        ],
        exclusive: undefined,
      })],
    })
    expect(has(mine(g), /把標籤 ntr 全關掉之後，結局走不到/)).toBe(true)
    const ok = rig({
      quests: [quest({
        nodes: [{ id: 'a', title: 'a', kind: 'choice', options: [{ label: '走 ntr 的路', tags: ['ntr'], success: { complete: 'good' } }, { label: '別的路', success: { complete: 'good' } }] }],
        exclusive: undefined,
      })],
    })
    expect(has(mine(ok), /全關掉/)).toBe(false)
  })

  it('計數器：宣告了沒人推、推了沒人讀：警告；一條線推超過範圍一半：警告', () => {
    const g = rig()
    const all = warn(g).join('\n')
    expect(all).toMatch(/計數器 hizakura（緋櫻）被宣告了，但沒有任何任務線或事件推它/)
    expect(all).toMatch(/計數器 contract（契約）有人推它，但沒有任何條件讀它/)
    expect(all).not.toMatch(/計數器 wall（牆）/)
    const big = rig({ quests: [quest({ nodes: [{ id: 'a', title: 'a', kind: 'story', success: { counters: { hizakura: 2 } } }, { id: 'b', title: 'b', kind: 'story', success: { counters: { hizakura: 2 }, complete: 'good' } }], exclusive: undefined })] })
    expect(has(mine(big), /計數器 hizakura 被這條線一路推下去合計 \+4，超過範圍（-3～3）的一半（3）/)).toBe(true)
    expect(has(mine(g), /超過範圍/)).toBe(false)
  })

  it('期限綁城市大事、但沒有人定義城市大事：警告（W30）', () => {
    const g = rig({ quests: [quest({ nodes: [{ id: 'a', title: 'a', kind: 'story', deadline: { kind: 'city_event', event: 'ce_riot', on_expire: 'wait' }, success: { complete: 'good' } }], exclusive: undefined })] })
    expect(has(mine(g), /期限綁在城市的大事上，但沒有人定義城市大事[^]*W30/)).toBe(true)
  })
})

// ===================================================================================================================
describe('計數器（DATA 14.8）：夾值、applied、counter_log', () => {
  it('夾值與 applied：在邊界時 applied 是 0 照記；story_counter 變更與 counter_log 一起出', () => {
    const g = rig()
    const r = run(g, [['counters', { wall: 5 }, 'fx_lian.1']])
    expect(r.changes[0]).toEqual({ op: 'story_counter', id: 'wall', delta: 5, applied: 5, min: -6, max: 12 })
    expect(storyCounter(g.state, 'wall')).toBe(5)
    run(g, [['counters', { wall: 5 }]])
    run(g, [['counters', { wall: 5 }]])
    expect(storyCounter(g.state, 'wall')).toBe(12)
    const store = g.state.ext.quest as { counter_log: Array<{ id: string; applied: number; source: string | null; day: number }> }
    expect(store.counter_log.map((x) => [x.id, x.applied, x.source])).toEqual([['wall', 5, 'fx_lian.1'], ['wall', 5, null], ['wall', 2, null]])
    run(g, [['counters', { wall: 1 }, 'edge']])
    expect(storyCounter(g.state, 'wall')).toBe(12)
    const log = (g.state.ext.quest as typeof store).counter_log
    expect(log[log.length - 1]).toEqual({ id: 'wall', applied: 0, source: 'edge', day: g.state.time.day })
    run(g, [['counters', { hizakura: -9 }]])
    expect(storyCounter(g.state, 'hizakura')).toBe(-3)
    expect((g.state.ext.quest as typeof store).counter_log.at(-1)!.applied).toBe(-3)
  })

  it('一個效果同時推好幾個計數器：照 id 排序，和寫的順序無關', () => {
    const g = rig()
    const a = resolve(g, [['counters', { wall: 1, truth: 1, contract: -1 }]]).changes.filter((c) => c.op === 'story_counter').map((c) => (c as unknown as { id: string }).id)
    const b = resolve(g, [['counters', { truth: 1, contract: -1, wall: 1 }]]).changes.filter((c) => c.op === 'story_counter').map((c) => (c as unknown as { id: string }).id)
    expect(a).toEqual(['contract', 'truth', 'wall'])
    expect(b).toEqual(a)
  })

  it('counter_log 最多 50 筆（舊的先掉）', () => {
    const g = rig()
    for (let i = 0; i < 60; i++) run(g, [['counters', { truth: i % 2 === 0 ? 1 : -1 }, `s${i}`]])
    const log = (g.state.ext.quest as { counter_log: Array<{ source: string }> }).counter_log
    expect(log).toHaveLength(50)
    expect(log[0]!.source).toBe('s10')
    expect(log[49]!.source).toBe('s59')
  })

  it('效果 counters 的格式：空的、0、非整數、沒宣告的計數器、不認得的欄位都整批不收；AI 的來源不能用', () => {
    const g = rig()
    expect(resolve(g, [{ kind: 'counters', values: {} }]).errors.join()).toMatch(/至少一個/)
    expect(resolve(g, [{ kind: 'counters', values: { wall: 0 } }]).errors.join()).toMatch(/非 0 的整數/)
    expect(resolve(g, [{ kind: 'counters', values: { wall: 1.5 } }]).errors.join()).toMatch(/非 0 的整數/)
    expect(resolve(g, [{ kind: 'counters', values: { nope: 1 } }]).errors.join()).toMatch(/沒有宣告這個計數器/)
    expect(resolve(g, [{ kind: 'counters', values: { wall: 1 }, zzz: 1 }]).errors.join()).toMatch(/zzz：不認得的欄位/)
    expect(resolve(g, [{ kind: 'counters', values: { wall: 1 }, source: '' }]).errors.join()).toMatch(/source/)
    expect(resolve(g, [{ kind: 'counters', values: { wall: 1 } }], 'ai').errors.join()).toMatch(/不是 AI 與玩家要的結果可以用的效果/)
    expect(g.k.effects.aiKinds()).not.toContain('counters')
  })

  it('核心的 counter 變更碰不到 story:（只有 story_counter 能改）', () => {
    const g = rig()
    expect(() => commit(g, [{ op: 'counter', key: 'story:wall', delta: 1 }])).toThrow(/劇情計數器只能用效果 counters 改/)
  })

  it('新遊戲（game.new 掛鉤）：起始值不是 0 的計數器寫起始值；是 0 的不寫', () => {
    const g = rig({ quests: [], extra: [{ id: 'c', content: { counter: [{ id: 'tide', name: '潮', min: 0, max: 4, start: 2 }, { id: 'wall', name: '牆', min: -6, max: 12, start: -2 }] } } as unknown as ContentPack] })
    const changes = g.k.hooks.run('game.new', { state: g.state }).flatMap((x) => x.result)
    expect(changes).toEqual([
      { op: 'story_counter', id: 'tide', delta: 2, applied: 2, min: 0, max: 4 },
      { op: 'story_counter', id: 'wall', delta: -2, applied: -2, min: -6, max: 12 },
    ])
    commit(g, changes)
    expect(storyCounter(g.state, 'tide')).toBe(2)
    expect(storyCounter(g.state, 'wall')).toBe(-2)
    expect(storyCounter(g.state, 'truth')).toBe(0)
    expect(Object.keys(g.state.counters).filter((k) => k.startsWith('story:')).sort()).toEqual(['story:tide', 'story:wall'])
    // 已經有存值的不再寫（讀檔、第二次呼叫）
    expect(g.k.hooks.run('game.new', { state: g.state }).flatMap((x) => x.result)).toEqual([])
  })
})

// ===================================================================================================================
describe('旗標（DATA 14.7）', () => {
  it('效果 flag 寫 story:<名>；storyFlag 加前綴；AI 寫不出 story:', () => {
    const g = rig()
    expect(storyFlag('fx_lian_met')).toBe('story:fx_lian_met')
    run(g, [['flag', 'story:fx_lian_met']])
    expect(g.state.flags['story:fx_lian_met']).toBe(true)
    expect(holds(g, { flags: ['fx_lian_met'] })).toBe(true)
    expect(resolve(g, [{ kind: 'flag', key: 'story:fx_lian_x', value: true }], 'ai').errors.join()).toMatch(/AI 寫的旗標要以 ai: 開頭/)
  })
})

// ===================================================================================================================
describe('效果 start_quest 與條件 quest（DATA 14.3、14.10）', () => {
  const started = (g: G, id = 'fx_lian') => questOf(g.state, id)

  it('成立：active 寫 { since, via, nodes, picks, clocks, picked }、log 一筆 start；via 是線自己的開頭種類', () => {
    const g = rig()
    g.state.time = at(3, 9)
    const r = run(g, [['start_quest', 'fx_lian']])
    expect(r.errors).toEqual([])
    const s = g.state.ext.quest as { active: Rec; log: Rec[]; seq: number }
    // 開頭之後執行器（M6-quest-run 的 tick）把「第一次看到」的任務點記成 open：n1 沒有 requires，n2、n3 還不成立
    expect(s.active.fx_lian).toEqual({ since: 2 * 1440 + 9 * 60, via: 'npc', nodes: { n1: 'open' }, picks: {}, clocks: {}, picked: {} })
    expect(s.log).toEqual([{ seq: 1, day: 3, quest: 'fx_lian', node: null, kind: 'start', branch: null, seen: false }])
    expect(started(g)).toMatchObject({ status: 'active', via: 'npc' })
    expect(r.lines.join()).toMatch(/任務：「連的委託」開始了/)
  })

  it('開頭的 requires 不成立：不改狀態、結果留一句「「線名」還沒有開始：<原因>」（0cr；SPEC-0cl 決定 11）；成立之後可以開', () => {
    const g = rig({ quests: [quest({ start: { kind: 'auto', requires: { flags: ['fx_lian_gate'] } } })] })
    const r = resolve(g, [['start_quest', 'fx_lian']])
    expect(r.errors).toEqual([])
    expect(r.changes).toEqual([])
    expect(r.clamps).toEqual([])
    expect(r.lines.join()).toMatch(/^「連的委託」還沒有開始：還沒有發生過.*。$/)
    expect(startBlock(g.k, g.state, 'fx_lian')).toMatch(/還沒有發生過/)
    flag(g, 'fx_lian_gate')
    expect(startBlock(g.k, g.state, 'fx_lian')).toBeNull()
    run(g, [['start_quest', 'fx_lian']])
    expect(started(g)?.status).toBe('active')
  })

  it('已經在進行、已經完成（非 repeatable）、closed、標籤被關：都整筆落空並記原因；repeatable 的完成可以再開', () => {
    const g = rig({ quests: [quest(), quest({ id: 'fx_again', repeatable: true, exclusive: undefined, start: { kind: 'auto' } }), quest({ id: 'fx_adult', tags: ['ntr'], start: { kind: 'auto' } })] })
    run(g, [['start_quest', 'fx_lian']])
    const again = resolve(g, [['start_quest', 'fx_lian']])
    expect(again.changes).toEqual([])
    expect(again.clamps.map((c) => c.notice).join()).toMatch(/已經在進行中了/)
    g.state.ext.quest = { ...(g.state.ext.quest as Rec), active: {}, done: { fx_lian: { ending: 'good', day: 2, picks: {} }, fx_again: { ending: 'good', day: 2, picks: {} } } }
    expect(startBlock(g.k, g.state, 'fx_lian')).toMatch(/已經走完了/)
    expect(startBlock(g.k, g.state, 'fx_again')).toBeNull()
    g.state.ext.quest = { ...(g.state.ext.quest as Rec), done: {}, closed: { fx_lian: { why: 'missed', day: 2 } } }
    expect(startBlock(g.k, g.state, 'fx_lian')).toMatch(/已經錯過了/)
    expect(resolve(g, [['start_quest', 'fx_lian']]).changes).toEqual([])
    g.state.rules.contentOff = ['ntr']
    expect(startBlock(g.k, g.state, 'fx_adult')).toMatch(/內容篩選關掉了/)
    expect(resolve(g, [['start_quest', 'fx_adult']]).changes).toEqual([])
    g.state.rules.contentOff = []
    expect(startBlock(g.k, g.state, 'fx_adult')).toBeNull()
    expect(startBlock(g.k, g.state, 'fx_nobody')).toMatch(/找不到這條任務線/)
  })

  it('格式與來源：quest 不是字串、不認得的欄位、AI 的來源（整批驗證不過）、核心也不收給 AI 用', () => {
    const g = rig()
    expect(resolve(g, [{ kind: 'start_quest' }]).errors.join()).toMatch(/quest 要是任務線的 id/)
    expect(resolve(g, [{ kind: 'start_quest', quest: 'fx_lian', zzz: 1 }]).errors.join()).toMatch(/zzz：不認得的欄位/)
    const ai = resolve(g, [{ kind: 'start_quest', quest: 'fx_lian' }], 'ai')
    expect(ai.errors.join()).toMatch(/不是 AI 與玩家要的結果可以用的效果/)
    expect(ai.changes).toEqual([])
    expect(g.k.effects.aiKinds()).not.toContain('start_quest')
  })

  it('開頭兩次的順序：先開 A 再開 B 各自寫自己的進度，seq 接著往下走', () => {
    const g = rig({ quests: [quest(), quest({ id: 'fx_two', start: { kind: 'auto' }, exclusive: undefined })] })
    run(g, [['start_quest', 'fx_lian'], ['start_quest', 'fx_two']])
    const s = g.state.ext.quest as { active: Rec; log: Array<{ seq: number; quest: string }> }
    expect(Object.keys(s.active).sort()).toEqual(['fx_lian', 'fx_two'])
    expect(s.log.map((x) => [x.seq, x.quest])).toEqual([[1, 'fx_lian'], [2, 'fx_two']])
  })
})

// ===================================================================================================================
describe('存檔與讀檔（DATA 14.10）', () => {
  it('舊存檔沒有 ext.quest：視為空，讀得進來、視圖是空的', () => {
    const g = rig()
    delete g.state.ext.quest
    const raw = g.save()
    expect(g.load(raw)).toBeNull()
    expect(g.state.ext.quest).toBeUndefined()
    expect(questOf(g.state, 'fx_lian')).toBeNull()
    expect(questLog(g.k, g.state)).toEqual([])
    expect(boardPosts(g.k, g.state, { block: 'blk_home' })).toEqual([])
  })

  it('讀檔：進度引用不存在的線整筆搬到 orphans（不崩、不進日誌）；線還在、任務點不在的只搬那一點', () => {
    const g = rig()
    run(g, [['start_quest', 'fx_lian']])
    openExt(g.state, 'quest')
    const s = g.state.ext.quest as { active: Record<string, Rec>; done: Rec; closed: Rec; log: Rec[] }
    s.active.fx_ghost = { since: 5, via: 'auto', nodes: { a: 'open' }, picks: {}, clocks: {}, picked: {} }
    s.active.fx_lian = { ...s.active.fx_lian!, nodes: { n1: 'done', n_gone: 'open' }, picks: { n_gone: '舊選項' } }
    s.done.fx_oldend = { ending: 'good', day: 2, picks: {} }
    s.closed.fx_oldmiss = { why: 'missed', day: 3 }
    const logBefore = clone(s.log)
    const raw = g.save()
    expect(g.load(raw)).toBeNull()
    const after = g.state.ext.quest as { active: Record<string, { nodes: Rec; picks: Rec }>; done: Rec; closed: Rec; orphans: Array<{ from: string; quest: string; node?: string; data: unknown }>; log: Rec[] }
    expect(Object.keys(after.active)).toEqual(['fx_lian'])
    expect(after.active.fx_lian!.nodes).toEqual({ n1: 'done' })
    expect(after.active.fx_lian!.picks).toEqual({})
    expect(after.done).toEqual({})
    expect(after.closed).toEqual({})
    expect(after.orphans.map((o) => [o.from, o.quest, o.node ?? null]).sort()).toEqual([['active', 'fx_ghost', null], ['active', 'fx_lian', 'n_gone'], ['closed', 'fx_oldmiss', null], ['done', 'fx_oldend', null]])
    expect(after.orphans.find((o) => o.node === 'n_gone')!.data).toEqual({ state: 'open', pick: '舊選項' })
    expect(after.orphans.find((o) => o.quest === 'fx_ghost')!.data).toMatchObject({ since: 5, nodes: { a: 'open' } })
    expect(after.log).toEqual(logBefore)
    expect(questLog(g.k, g.state).flatMap((x) => x.quests.map((q) => q.id))).toEqual(['fx_lian'])
  })

  it('沒有孤兒時讀檔不多出報告；orphanChanges 對乾淨的存檔是 []', () => {
    const g = rig()
    run(g, [['start_quest', 'fx_lian']])
    expect(orphanChanges(g.k, g.state)).toEqual([])
    const n = g.state.reports.length
    expect(g.load(g.save())).toBeNull()
    expect(g.state.reports.length).toBe(n)
  })

  it('壞掉的單筆進度略過、不丟錯', () => {
    const g = rig()
    g.state.ext.quest = { active: { fx_lian: 'oops', fx_x: { since: 'nope' } }, done: { fx_lian: { ending: 3 } }, closed: 7, log: [1, { seq: 'x' }], counter_log: 'no', orphans: [null] }
    expect(questOf(g.state, 'fx_lian')).toBeNull()
    expect(() => questLog(g.k, g.state)).not.toThrow()
    expect(startBlock(g.k, g.state, 'fx_lian')).toBeNull()
  })

  it('讀檔：世界包把計數器範圍改小之後，讀進來的舊值重新夾一次，並出一條警告到探針', () => {
    const a = rig()
    run(a, [['counters', { wall: 9 }]])
    expect(storyCounter(a.state, 'wall')).toBe(9)
    const raw = a.save()
    const b = rig({ extra: [{ id: 'narrow', content: { counter: [{ id: 'wall', name: '牆', min: -6, max: 3 }] } } as unknown as ContentPack] })
    b.k.probe.start()
    expect(b.load(raw)).toBeNull()
    const events = b.k.probe.stop()
    expect(storyCounter(b.state, 'wall')).toBe(3)
    expect(events.some((e) => e.source === 'quest' && e.type === 'counter.reclamped' && /計數器 wall 讀進來的值 9 超出現在的範圍 -6～3，已經夾成 3/.test(JSON.stringify(e.data)))).toBe(true)
    // 範圍內的不動
    const c = rig()
    run(c, [['counters', { wall: 2 }]])
    expect(c.load(c.save())).toBeNull()
    expect(storyCounter(c.state, 'wall')).toBe(2)
  })

  it('回退照一般的存檔回退：進度與 log 一起回去；log 只增不改、最多 200 筆', () => {
    const g = rig()
    const snap = g.save()
    run(g, [['start_quest', 'fx_lian']])
    expect(questOf(g.state, 'fx_lian')?.status).toBe('active')
    expect(g.load(snap)).toBeNull()
    expect(questOf(g.state, 'fx_lian')).toBeNull()
    const h = rig({
      quests: Array.from({ length: 3 }, (_, i) => quest({ id: `fx_r${i}`, repeatable: true, start: { kind: 'auto' }, exclusive: undefined })),
      extra: [{ id: 'small', content: { story_rule: [{ id: 'default', log_max: 5 }] } } as unknown as ContentPack],
    })
    for (let i = 0; i < 4; i++) {
      for (let j = 0; j < 3; j++) {
        const id = `fx_r${j}`
        run(h, [['start_quest', id]])
        const s = clone(h.state.ext.quest as { active: Rec; done: Rec })
        delete s.active[id]
        s.done[id] = { ending: 'good', day: 1, picks: {} }
        h.state.ext.quest = s
      }
    }
    const log = (h.state.ext.quest as { log: Array<{ seq: number }> }).log
    expect(log.map((x) => x.seq)).toEqual([8, 9, 10, 11, 12])
  })
})

// ===================================================================================================================
describe('三個視圖（DATA 14.11）：純函式，不洩漏還沒成立的東西', () => {
  const open = (g: G, extra: Rec = {}) => {
    run(g, [['start_quest', 'fx_lian']])
    const s = clone(g.state.ext.quest as Rec) as { active: Record<string, Rec>; log: Rec[] } & Rec
    s.active.fx_lian = { ...s.active.fx_lian!, nodes: { n1: 'done', n2: 'open' }, picks: {}, ...extra }
    s.log.push({ seq: 2, day: 2, quest: 'fx_lian', node: 'n1', kind: 'node', branch: null, seen: true })
    g.state.ext.quest = s
  }

  it('questLog：依 line 分組；進行中的線有 since、new、開著的任務點（title、where、還要帶的隊友）、做完的任務點；不給還沒開著的任務點', () => {
    const g = rig()
    expect(questLog(g.k, g.state)).toEqual([])
    open(g)
    const log = questLog(g.k, g.state)
    expect(log.map((x) => [x.line, x.name])).toEqual([['fixer', '中間人']])
    const q = log[0]!.quests[0]!
    expect(q).toMatchObject({ id: 'fx_lian', title: '連的委託', summary: '中間人連想請你幫個忙。', line: 'fixer', status: 'active', new: true, day: null })
    expect(typeof q.since).toBe('number')
    expect(q.open).toEqual([{ node: 'n2', title: '選一邊', where: null, allies: [{ id: 'npc_joe', name: '喬' }] }])
    expect(q.done).toEqual([{ node: 'n1', title: '去見連', day: 2, branch: null }])
    // 沒有 n3：還沒開著的任務點不給；也沒有旗標、計數器
    expect(JSON.stringify(q)).not.toMatch(/n3|收尾|story:|wall/)
  })

  it('questLog：隊友已經在隊裡的不列；任務點的 where 照 at 解出地名（街區名、橋接區名、跟著 <人名>）', () => {
    const g = rig()
    open(g)
    g.state.party = ['pc', 'npc_joe'] as never
    expect(questLog(g.k, g.state)[0]!.quests[0]!.open[0]!.allies).toBeUndefined()
    const s = g.state.ext.quest as { active: Record<string, { nodes: Rec }> }
    s.active.fx_lian!.nodes = { n1: 'open', n3: 'open' }
    const rows = questLog(g.k, g.state)[0]!.quests[0]!.open
    expect(rows.map((r) => r.where)).toEqual([{ kind: 'block', id: 'blk_home', name: '老街' }, { kind: 'npc', id: 'npc_lian', name: '跟著 連' }])
  })

  it('questLog：完成的線有結局的 title；錯過的線只有 why，沒有任務點的內容；內容篩選關掉的線不出現', () => {
    const g = rig({ quests: [quest(), quest({ id: 'fx_gone', title: '錯過的', start: { kind: 'auto' }, exclusive: undefined, tags: ['ntr'] }), quest({ id: 'fx_dead', title: '死掉的', start: { kind: 'auto' }, exclusive: undefined })] })
    g.state.ext.quest = {
      active: {}, done: { fx_lian: { ending: 'good', day: 4, picks: {} } }, closed: { fx_gone: { why: 'missed', day: 5 }, fx_dead: { why: 'expired', day: 6 } },
      log: [{ seq: 1, day: 2, quest: 'fx_dead', node: 'n1', kind: 'node', branch: '祕密', seen: true }], counter_log: [], orphans: [],
    }
    const flat = () => questLog(g.k, g.state).flatMap((x) => x.quests)
    const byId = (id: string) => flat().find((q) => q.id === id)!
    expect(byId('fx_lian')).toMatchObject({ status: 'done', day: 4, ending: { id: 'good', title: '連記得你' }, since: null, new: false })
    expect(byId('fx_dead')).toMatchObject({ status: 'closed', why: '期限到了，沒趕上', open: [], done: [] })
    expect(byId('fx_gone').why).toBe('已錯過')
    g.state.rules.contentOff = ['ntr']
    expect(flat().map((q) => q.id).sort()).toEqual(['fx_dead', 'fx_lian'])
    // 內容裡沒有的線（孤兒的前身）不給
    g.state.ext.quest = { ...(g.state.ext.quest as Rec), done: { fx_unknown: { ending: 'x', day: 1, picks: {} } } }
    expect(flat().map((q) => q.id)).not.toContain('fx_unknown')
  })

  it('questLog：分組照 LINES 的順序，組內進行中在前、新的在上', () => {
    const g = rig({ quests: [quest({ id: 'fx_a', start: { kind: 'auto' }, exclusive: undefined }), quest({ id: 'fx_b', start: { kind: 'auto' }, exclusive: undefined }), quest({ id: 'org_c', line: 'origin', start: { kind: 'auto' }, exclusive: undefined })] })
    const rec = (since: number) => ({ since, via: 'auto', nodes: {}, picks: {}, clocks: {}, picked: {} })
    g.state.ext.quest = { active: { fx_a: rec(100), fx_b: rec(500), org_c: rec(50) }, done: {}, closed: {}, log: [], counter_log: [], orphans: [] }
    const log = questLog(g.k, g.state)
    expect(log.map((x) => x.line)).toEqual(['origin', 'fixer'])
    expect(log[1]!.quests.map((q) => q.id)).toEqual(['fx_b', 'fx_a'])
  })

  const board = (o: Rec = {}): Rec => quest({ id: 'oth_post', line: 'other', title: '牆上的字', summary: '牆上的。', start: { kind: 'board', text: '找人幫忙搬貨', district: 'd_old', ...o }, exclusive: undefined })
  const boardNodes = { nodes: [{ id: 'a', title: 'a', kind: 'story', success: { complete: true } }] }

  it('boardPosts：start.kind board、requires 成立、沒開頭、沒 closed、tags 沒關；since 是第一次成立的時間；新的在上', () => {
    const g = rig({ quests: [{ ...board({ requires: { flags: ['oth_open'] } }), ...boardNodes, endings: undefined } as Rec, { ...board({ text: '另一張', block: 'blk_home', district: undefined }), id: 'oth_b', ...boardNodes, endings: undefined } as Rec] })
    g.state.time = at(2, 9)
    const here = { district: 'd_old', block: 'blk_pier' }
    expect(boardPosts(g.k, g.state, here)).toEqual([])
    flag(g, 'oth_open')
    const posts = boardPosts(g.k, g.state, here)
    expect(posts).toEqual([{ quest: 'oth_post', text: '找人幫忙搬貨', district: 'd_old', since: 1440 + 9 * 60, block: null }])
    // 寫了 block 的貼文只出現在那一塊
    expect(boardPosts(g.k, g.state, { district: 'd_old', block: 'blk_home' }).map((p) => p.quest)).toEqual(['oth_b', 'oth_post'])
    expect(boardPosts(g.k, g.state, { district: 'd_nowhere' })).toEqual([])
    // 開了頭就撤下
    g.state.ext.quest = { active: { oth_post: { since: 0, via: 'board', nodes: {}, picks: {}, clocks: {}, picked: {} } }, done: {}, closed: {}, log: [], counter_log: [], orphans: [] }
    expect(boardPosts(g.k, g.state, here)).toEqual([])
    g.state.ext.quest = { active: {}, done: {}, closed: { oth_post: { why: 'missed', day: 1 } }, log: [], counter_log: [], orphans: [] }
    expect(boardPosts(g.k, g.state, here)).toEqual([])
    g.state.ext.quest = undefined as never
    delete g.state.ext.quest
    g.state.rules.contentOff = []
    expect(boardPosts(g.k, g.state, here)).toHaveLength(1)
  })

  it('boardPosts：題材被關的貼文不出現；posted 有記就用記的時間，新的在上', () => {
    const g = rig({ quests: [{ ...board({}), tags: ['ntr'], ...boardNodes, endings: undefined } as Rec, { ...board({ text: '舊的' }), id: 'oth_old', ...boardNodes, endings: undefined } as Rec, { ...board({ text: '新的' }), id: 'oth_new', ...boardNodes, endings: undefined } as Rec] })
    g.state.rules.contentOff = ['ntr']
    g.state.ext.quest = { active: {}, done: {}, closed: {}, log: [], counter_log: [], orphans: [], posted: { oth_old: 100, oth_new: 900 } }
    const posts = boardPosts(g.k, g.state, { district: 'd_old' })
    expect(posts.map((p) => [p.quest, p.since])).toEqual([['oth_new', 900], ['oth_old', 100]])
  })

  it('每天 08:00（time.passed）把貼文第一次成立的時間記進 posted；不成立了就清掉；沒變化不出報告', () => {
    const g = rig({ quests: [{ ...board({ requires: { flags: ['oth_open'] } }), ...boardNodes, endings: undefined } as Rec] })
    g.state.time = at(2, 6)
    const advance = (to: GameTime) => g.commit({ kind: 'event', action: 'event.test', location: {}, party: [], timeline: [], changes: [{ op: 'time', minutes: (to.day - g.state.time.day) * 1440 + (to.hour - g.state.time.hour) * 60 } as Change], outcome: { result: 'ok', summary: '過了一會兒。' } })
    const reportsBefore = g.state.reports.length
    advance(at(2, 9))
    expect(g.state.reports.length).toBe(reportsBefore + 1)
    expect(g.state.ext.quest).toBeUndefined()
    flag(g, 'oth_open')
    advance(at(3, 9))
    const posted = (g.state.ext.quest as { posted: Record<string, number> }).posted
    expect(posted.oth_post).toBe(2 * 1440 + 8 * 60)
    expect(g.state.reports.some((r) => r.action === 'quest.posted')).toBe(true)
    const n = g.state.reports.length
    advance(at(4, 9))
    expect(g.state.reports.length).toBe(n + 1)
    expect((g.state.ext.quest as { posted: Record<string, number> }).posted.oth_post).toBe(2 * 1440 + 8 * 60)
    flag(g, 'oth_open', false)
    advance(at(5, 9))
    expect((g.state.ext.quest as { posted: Record<string, number> }).posted.oth_post).toBeUndefined()
  })

  it('questMarkers：開啟點（npc、block、board、rogue）只在成立、在這裡時出現；status available、priority quest、role start', () => {
    const quests = [
      quest({ id: 'fx_n', title: '人給的', start: { kind: 'npc', npc: 'npc_lian', where: { where: 'block', block: 'blk_home' } }, exclusive: undefined }),
      quest({ id: 'fx_h', title: '人在這裡給的', start: { kind: 'npc', npc: 'npc_joe' }, exclusive: undefined }),
      quest({ id: 'fx_b', title: '街區給的', start: { kind: 'block', block: 'blk_pier' }, exclusive: undefined }),
      { ...board({ requires: { flags: ['oth_open'] }, block: 'blk_pier' }), ...boardNodes, endings: undefined } as Rec,
      quest({ id: 'rg_ember', line: 'rogue', title: '流竄的', start: { kind: 'rogue', rogue: 'rg_lian' }, exclusive: undefined }),
    ]
    const g = rig({ quests })
    const ids = (p: Rec) => questMarkers(g.k, g.state, p).map((m) => m.quest)
    expect(ids({ block: 'blk_home', district: 'd_old' })).toEqual(['fx_n'])
    expect(questMarkers(g.k, g.state, { block: 'blk_home' })[0]).toEqual({ quest: 'fx_n', role: 'start', where: { kind: 'block', id: 'blk_home', name: '老街' }, status: 'available', priority: 'quest', title: '人給的' })
    // 沒寫 start.where 的 npc 開頭要靠 npc_here 條件
    g.state.ext.t_here = 'npc_joe'
    expect(ids({ block: 'blk_home' })).toEqual(['fx_h', 'fx_n'])
    expect(ids({ block: 'blk_pier', district: 'd_old' })).toEqual(['fx_b', 'fx_h'])
    // 牆報要 requires 成立
    flag(g, 'oth_open')
    expect(ids({ block: 'blk_pier', district: 'd_old' })).toEqual(['fx_b', 'fx_h', 'oth_post'])
    // 流竄 AI 要在 rogue_doors 裡
    expect(ids({ block: 'blk_pier', rogue_doors: ['rg_lian'] })).toContain('rg_ember')
    expect(ids({ block: 'blk_pier', rogue_doors: ['rg_joe'] })).not.toContain('rg_ember')
    // 開了頭、closed、標籤被關：不給，也不留殘影
    g.state.ext.quest = { active: { fx_b: { since: 0, via: 'block', nodes: {}, picks: {}, clocks: {}, picked: {} } }, done: {}, closed: { fx_h: { why: 'missed', day: 1 } }, log: [], counter_log: [], orphans: [] }
    expect(ids({ block: 'blk_pier', district: 'd_old' })).toEqual(['oth_post'])
  })

  it('questMarkers：設施要對得上；requires 不成立的開啟點不給（不劇透）；內容篩選關掉的不給', () => {
    const g = rig({
      quests: [
        quest({ id: 'fx_f', start: { kind: 'block', block: 'blk_home', facility: 'board', requires: { flags: ['fx_lian_gate'] } }, exclusive: undefined }),
        quest({ id: 'fx_t', tags: ['ntr'], start: { kind: 'block', block: 'blk_home' }, exclusive: undefined }),
      ],
    })
    const ids = (p: Rec) => questMarkers(g.k, g.state, p).map((m) => m.quest)
    expect(ids({ block: 'blk_home', facility: 'board' })).toEqual(['fx_t'])
    flag(g, 'fx_lian_gate')
    expect(ids({ block: 'blk_home', facility: 'board' })).toEqual(['fx_f', 'fx_t'])
    // 只問街區（沒給 facility）：設施上的 fx_f 也回（M7-gaps-feature 第 3 項）
    expect(ids({ block: 'blk_home' })).toEqual(['fx_f', 'fx_t'])
    g.state.rules.contentOff = ['ntr']
    expect(ids({ block: 'blk_home', facility: 'board' })).toEqual(['fx_f'])
  })

  it('三個視圖是純函式：呼叫前後狀態逐位元組相同（包含各種進度）；不洩漏旗標、計數器', () => {
    const g = rig({ quests: [LIAN, board({}) as Rec].map((q, i) => (i === 1 ? ({ ...q, ...boardNodes, endings: undefined } as Rec) : q)) })
    open(g)
    flag(g, 'secret_flag')
    g.state.counters['story:wall'] = 4
    const before = stateHash(g.state)
    const text = JSON.stringify(g.state)
    const out = [questLog(g.k, g.state), boardPosts(g.k, g.state, { district: 'd_old', block: 'blk_home' }), questMarkers(g.k, g.state, { block: 'blk_home', district: 'd_old' })]
    expect(stateHash(g.state)).toBe(before)
    expect(JSON.stringify(g.state)).toBe(text)
    const shown = JSON.stringify(out)
    expect(shown).not.toMatch(/secret_flag|story:|"wall"|counter/)
    // 沒有 ext.quest 的狀態讀完還是沒有
    const h = rig()
    delete h.state.ext.quest
    questLog(h.k, h.state)
    boardPosts(h.k, h.state, { block: 'blk_home' })
    questMarkers(h.k, h.state, { block: 'blk_home' })
    expect(h.state.ext.quest).toBeUndefined()
  })
})

// ===================================================================================================================
describe('拿掉 quest、整套照常；分層', { tags: ['code'] }, () => {
  it('沒裝 quest：事件與委託的內容沒有寫 start_quest／counters 時整套照常（效果與條件不存在、不影響別的）', () => {
    const g = makeGame({ features: [STUBS], content: [SUPPORT] }).game
    expect(g.k.effects.has('counters')).toBe(false)
    expect(g.k.effects.has('start_quest')).toBe(false)
    expect(g.k.conditions.kinds()).not.toContain('quest')
    expect(g.k.content.hasKind('quest')).toBe(false)
    expect(resolve(g, [['cash', 5]]).errors).toEqual([])
    run(g, [['cash', 5]])
    expect(g.state.money.cash).toBe(5)
    expect(g.save().length).toBeGreaterThan(0)
    expect(g.load(g.save())).toBeNull()
    // 寫了 start_quest 的內容在沒裝 quest 時是「沒有人註冊的效果」：整批不收
    expect(resolve(g, [{ kind: 'start_quest', quest: 'x' }]).errors.join()).toMatch(/start_quest/)
  })

  it('FEATURES 總表有 quest；功能 id 是 quest', () => {
    expect(FEATURES.quest).toBe(questFeature)
    expect(questFeature.id).toBe('quest')
  })

  it('整套功能一起裝：預設內建的計數器與效果都在、載入沒有錯誤', () => {
    const g = makeGame({ features: Object.values(FEATURES) }).game
    expect(g.k.effects.has('counters')).toBe(true)
    expect(g.k.effects.has('start_quest')).toBe(true)
    expect(counterDefs(g.k).map((c) => c.id)).toEqual(['wall', 'hizakura', 'contract', 'truth'])
    expect(questRules(g.k).prefixes).toHaveLength(16)
  })
})
