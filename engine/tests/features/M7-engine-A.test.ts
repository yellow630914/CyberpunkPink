// 驗收測試：dev/work/M7-engine-A.md（cpp-architect）。不變式 2300～2311（dev/invariants.md「M7-engine-A」）。
// 規格：EVENTS 2.1（cast）、2.2（條件 content_on）、2.3（選項與檢定）、第 6 節（內容篩選）；DATA 第 1、4、5 節、14.7 節、第 10 節 terrain；
// dev/adr/0040；AUDIT-events E3、E7、E8、E12；AUDIT-quests Q5／AJ3；AUDIT-skills AQ13；IMP-18 AP1。
// 內容一律用測試自帶的最小假資料。登場角色用替身（cast_spy：記下 director.cast 的 payload，回答 npc_<代號>）；
// 生成照性別、職業、財力、年齡的那幾條用真的 npcs。日子的列 `_$self`（2308）的推演、倒影依深度（2310）的戰鬥各在
// tests/features/M6-npc-life.test.ts、tests/features/M6-deep-seas.test.ts 有一條（用那兩個檔的現成假資料），這裡測純函式。

import { describe, expect, it } from 'vitest'
import type { ContentPack, Feature, GameState, Kernel } from '../../src'
import { ActionBlocked, ContentError, PARTNER_TAG, fillPlaceholders, usesPlaceholder } from '../../src'
import {
  GEN_AGE, MAX_CAST, TRIGGER_TAG_PREFIX, castOpen, castSpecFor, checkTags, chooseOption, directorFeature, eligibleEvents, eventOpenable, eventRunFeature, eventVersion, eventView, genderFor,
  openEventOf, openVersions, scopeOf,
} from '../../src/features/director'
import { fillSeam } from '../../src/features/director/seams'
import { deepMirrorFoeAt, deepTerrainRuleProblems } from '../../src/features/deep'
import { GENDER_TAG, generateNpc, npcOf, npcsFeature } from '../../src/features/npcs'
import { usesSelf, withSelf } from '../../src/features/npcs/lifeRows'
import { makeActor, makeGame } from '../../src/testkit'
import eventSchema from '../../data/schemas/event.json'
import contentOnTable from '../../data/schemas/params/condition/content_on.json'

type Rec = Record<string, unknown>
type Content = Record<string, Rec[]>

// ---- 替身 ----

/** 登場角色：記下每一次 director.cast 的代號與 spec，回答 npc_<代號>（名字照 NAMES）。 */
const NAMES: Record<string, string> = { a: '小麥', b: '阿布', c: '晴', d: '老杜' }
const asked: Array<{ role: string; spec: Rec }> = []
const castSpy: Feature = {
  id: 'cast_spy',
  install(k: Kernel) {
    k.hooks.on('director.cast', 'cast_spy', ({ role, spec }) => {
      asked.push({ role, spec: structuredClone(spec) })
      const id = `npc_${role}`
      return { actor: id, changes: [{ op: 'actor.add', actor: makeActor({ id, name: NAMES[role] ?? role, role: 'npc' }) }] }
    })
  },
}

/** 別的功能的內容種類（npcs 讀區）：區、街區、路數。 */
const KINDS: Feature = {
  id: 'test_kinds',
  install(k: Kernel) {
    for (const kind of ['district', 'block', 'path']) k.content.defineKind({ kind, owner: 'test', validate: () => [] })
  },
}

// ---- 假資料 ----

const SCOPES = [{ id: 'street', triggers: { enter_block: 1 }, cooldown_hours: 0, repeat_days: 0, lost: 'drop' }]
const flag = (key: string): Rec => ({ kind: 'flag', key, value: true })
const opt = (id: string, text: string, o: Rec = {}): Rec => ({ id, text, outcomes: { any: [] }, ...o })
const ev = (id: string, body: Rec): Rec => ({ id, scope: 'street', triggers: ['enter_block'], ...body })
/** 三個版本都寫了的事件（每一版的選項 id 不一樣，看得出開的是哪一版）。 */
const threeVersions = (id: string, more: Rec = {}): Rec => ev(id, {
  versions: {
    default: { text: '一般。', options: [opt('d', '一般的。')] },
    masc: { text: '被動。', options: [opt('m', '男性版的。')] },
    yuri: { text: '百合。', options: [opt('y', '百合版的。')] },
  },
  ...more,
})

interface Opts {
  events: Rec[]
  pc?: Rec
  contentOff?: string[]
  seed?: number
  flags?: Rec
  npcs?: boolean
  features?: Feature[]
}
const NPC_CONTENT: Content = {
  district: [{ id: 'd_t', name: '測試區', grade: 1 }],
  block: [],
  path: [],
  name_pool: [{ id: 'np', family: ['陸', '周', '王', '李'], given: ['守仁', '曉雯', '志明', '小芬', '大偉', '佳怡'] }],
  npc_gen: [{ id: 'ng_t', district: 'd_t', citizens: 0, runners: 0, occupations: [['工人', 1]], factions: [], names: ['np'] }],
}
const make = (o: Opts) => {
  asked.length = 0
  const content: Content = { event_scope: SCOPES, event: o.events, ...(o.npcs ? NPC_CONTENT : {}) }
  const pack: ContentPack = { id: 'engine_a_test', content: content as unknown as ContentPack['content'] }
  return makeGame({
    features: o.npcs ? [KINDS, directorFeature, eventRunFeature, npcsFeature, ...(o.features ?? [])] : [directorFeature, eventRunFeature, castSpy, ...(o.features ?? [])],
    content: [pack], seed: o.seed ?? 7, pc: (o.pc ?? {}) as never,
    patch: {
      time: { day: 3, hour: 10, minute: 0 }, ...(o.npcs ? { location: { district: 'd_t' } } : {}),
      ...(o.contentOff ? { rules: { contentOff: o.contentOff } as never } : {}), ...(o.flags ? { flags: o.flags as never } : {}),
    },
  }).game
}
type G = ReturnType<typeof make>
const open = (g: G, event: string, extra: Rec = {}) => g.launch('event', { event, ...extra }, { by: 'caller', ref: 'x1' })
const pick = (g: G, id: string) => g.commit(chooseOption(g.k, g.state, id))
const optionIds = (g: G): string[] => eventView(g.k, g.state)!.options.map((x) => x.id)
const versionOf = (g: G): string => openEventOf(g.state)!.version
const castOf = (g: G): Record<string, string> => openEventOf(g.state)!.cast
const specOf = (role: string): Rec => asked.find((x) => x.role === role)!.spec

// =====================================================================================================================

describe('2300 登場角色 0～4 位', () => {
  const four = [{ role: 'a', gen: { name: '甲' } }, { role: 'b', gen: { name: '乙' } }, { role: 'c', gen: { name: '丙' } }, { role: 'd', gen: { name: '丁' } }]

  it('4 位載入得了、四位都問 director.cast；$a～$d（整個與結尾）都換得到；5 位擋，訊息說 0～4 位；欄位表 maxItems 4', () => {
    expect(MAX_CAST).toBe(4)
    const g = make({ events: [ev('ev_four', { text: '四個人。', cast: four, options: [opt('go', '好。', { outcomes: { any: [flag('met_$a'), flag('met_$b'), flag('met_$c'), flag('met_$d'), { kind: 'flag', key: '$d', value: 'caller' }] } })] })] })
    open(g, 'ev_four')
    expect(asked.map((x) => x.role)).toEqual(['a', 'b', 'c', 'd'])
    expect(castOf(g)).toEqual({ a: 'npc_a', b: 'npc_b', c: 'npc_c', d: 'npc_d' })
    expect(eventView(g.k, g.state)!.cast.map((c) => c.name)).toEqual(['小麥', '阿布', '晴', '老杜'])
    pick(g, 'go')
    for (const r of ['a', 'b', 'c', 'd']) expect(g.state.flags[`met_npc_${r}`]).toBe(true)
    expect(g.state.flags.npc_d).toBe('caller')

    const five = [...four, { role: 'e', gen: { name: '戊' } }]
    expect(() => make({ events: [ev('ev_five', { text: '五個人。', cast: five, options: [opt('go', '好。')] })] })).toThrow(/0～4 位/)
    expect((eventSchema as { properties: { cast: { maxItems: number } } }).properties.cast.maxItems).toBe(4)
  })
})

describe('2301 沒給版本時照主角的性別抽', () => {
  it('男 → masc；給了 version 照給的；同一個狀態抽到同一版、不推進亂數', () => {
    const g = make({ events: [threeVersions('ev_v')], pc: { gender: 'male' } })
    const rng = structuredClone(g.state.rng)
    open(g, 'ev_v')
    expect(versionOf(g)).toBe('masc')
    expect(optionIds(g)).toEqual(['m'])
    expect(g.state.rng).toEqual(rng)

    const h = make({ events: [threeVersions('ev_v')], pc: { gender: 'male' } })
    open(h, 'ev_v', { version: 'yuri' })
    expect(versionOf(h)).toBe('yuri')

    // 純函式：同一個狀態同一版
    const entry = threeVersions('ev_v') as never
    expect(eventVersion(g.state, entry, ['default', 'masc', 'yuri'])).toBe(eventVersion(g.state, entry, ['default', 'masc', 'yuri']))
  })

  it('女：抽得到 default 與 yuri（七比三）；女性對象被關掉時 yuri 不成立；只開得了的版本才抽', () => {
    const g = make({ events: [threeVersions('ev_v')], pc: { gender: 'female' } })
    const entry = threeVersions('ev_v') as never
    const at = (seed: number, off: string[] = []): GameState => ({ ...g.state, rng: { ...g.state.rng, seed }, rules: { ...g.state.rules, contentOff: off } })
    const seen = new Set<string>()
    for (let s = 1; s <= 80; s++) seen.add(eventVersion(at(s), entry, ['default', 'masc', 'yuri']))
    expect([...seen].sort()).toEqual(['default', 'yuri'])
    for (let s = 1; s <= 80; s++) expect(eventVersion(at(s, ['female_partner']), entry, ['default', 'masc', 'yuri'])).toBe('default')
    for (let s = 1; s <= 30; s++) expect(eventVersion(at(s), entry, ['yuri'])).toBe('yuri')
  })
})

describe('2302 版本先定再生人：gen.gender 照版本', () => {
  const cast = [
    { role: 'a', gen: { gender: { default: 'female', masc: ['male', 'femboy'] }, occupation: '酒保' } },
    { role: 'b', gen: { gender: 'futa' } },
    { role: 'c', gen: { name: '路人' } },
  ]

  it('問 director.cast 的 payload 是那一版的陣列（沒寫那一版用 default）；沒寫性別的不帶；其餘的鍵原樣', () => {
    const g = make({ events: [threeVersions('ev_g', { cast })] })
    open(g, 'ev_g', { version: 'masc' })
    expect(specOf('a')).toEqual({ gen: { gender: ['male', 'femboy'], occupation: '酒保' } })
    expect(specOf('b')).toEqual({ gen: { gender: ['futa'] } })
    expect(specOf('c')).toEqual({ gen: { name: '路人' } })

    const h = make({ events: [threeVersions('ev_g', { cast })] })
    open(h, 'ev_g', { version: 'yuri' })
    expect(specOf('a')).toEqual({ gen: { gender: ['female'], occupation: '酒保' } })
  })

  it('純函式：genderFor 照版本取格、castSpecFor 拿掉被關掉的', () => {
    expect(genderFor({ default: 'female', masc: ['male'] }, 'masc')).toEqual(['male'])
    expect(genderFor({ default: 'female', masc: ['male'] }, 'yuri')).toEqual(['female'])
    expect(genderFor({ masc: 'male' }, 'default')).toBeUndefined()
    expect(genderFor(['female', 'female', 'futa'], 'default')).toEqual(['female', 'futa'])
    expect(castSpecFor({ gen: { gender: ['female', 'futa'] } }, 'default', { contentOff: ['futa_partner'] })).toEqual({ gen: { gender: ['female'] } })
    expect(castSpecFor({ npc: 'npc_x' }, 'masc', { contentOff: [] })).toEqual({ npc: 'npc_x' })
  })

  it('真的 npcs：照這一版生成的人是那個性別', () => {
    const g = make({ npcs: true, events: [threeVersions('ev_n', { cast: [{ role: 'a', gen: { kind: 'citizen', gender: { default: 'female', masc: 'male' } } }] })] })
    open(g, 'ev_n', { version: 'masc' })
    expect(npcOf(g.k, g.state, castOf(g).a!)!.gender).toBe('male')
    const h = make({ npcs: true, events: [threeVersions('ev_n', { cast: [{ role: 'a', gen: { kind: 'citizen', gender: { default: 'female', masc: 'male' } } }] })] })
    open(h, 'ev_n', { version: 'default' })
    expect(npcOf(h.k, h.state, castOf(h).a!)!.gender).toBe('female')
  })
})

describe('2303 登場角色的性別被內容篩選關掉', () => {
  const byVersion = [{ role: 'a', gen: { gender: { default: 'female', masc: 'male', yuri: 'female' } } }]

  it('一個版本的性別全被關掉 → 那版不抽（男主角改走 default）', () => {
    const g = make({ events: [threeVersions('ev_c', { cast: byVersion })], pc: { gender: 'male' }, contentOff: ['male_partner'] })
    open(g, 'ev_c')
    expect(versionOf(g)).toBe('default')
    expect(specOf('a')).toEqual({ gen: { gender: ['female'] } })
    expect(openVersions({ contentOff: ['male_partner'] }, threeVersions('ev_c', { cast: byVersion }) as never)).toEqual(['default', 'yuri'])
    expect(castOpen({ contentOff: ['male_partner'] }, byVersion, 'masc')).toBe(false)
  })

  it('全部版本都開不了 → 走 fallback；沒有 fallback 就開不成', () => {
    const males = [{ role: 'a', gen: { gender: 'male' } }]
    const alt = ev('ev_alt', { text: '替代的。', options: [opt('alt', '替代。')] })
    const g = make({ events: [ev('ev_m', { text: '只有男性。', cast: males, fallback: 'ev_alt', options: [opt('x', '甲。')] }), alt], contentOff: ['male_partner'] })
    open(g, 'ev_m')
    expect(openEventOf(g.state)!.event).toBe('ev_alt')
    expect(optionIds(g)).toEqual(['alt'])

    const h = make({ events: [ev('ev_m', { text: '只有男性。', cast: males, options: [opt('x', '甲。')] })], contentOff: ['male_partner'] })
    expect(() => open(h, 'ev_m')).toThrow(ActionBlocked)
    expect(() => open(h, 'ev_m')).toThrow(/不會發生/)
  })

  it('導演不把它當候選（eventOpenable）', () => {
    const males = [{ role: 'a', gen: { gender: ['male', 'femboy'] } }]
    const e = ev('ev_m', { text: '男性或偽娘。', cast: males, options: [opt('x', '甲。')] })
    const on = make({ events: [e] })
    const off = make({ events: [e], contentOff: ['male_partner', 'femboy_partner'] })
    const ids = (g: G) => eligibleEvents(g.k, g.state, scopeOf(g.k, 'street')!, 'enter_block').map((x) => x.id)
    expect(ids(on)).toEqual(['ev_m'])
    expect(ids(off)).toEqual([])
    expect(eventOpenable({ contentOff: ['male_partner'] }, e as never)).toBe(true)
    expect(eventOpenable({ contentOff: ['male_partner', 'femboy_partner'] }, e as never)).toBe(false)
  })

  it('給了 setup.version：不改走 fallback，那一版的性別全被關掉時只拿掉 gender（放寬）', () => {
    const g = make({ events: [threeVersions('ev_c', { cast: byVersion })], contentOff: ['male_partner'] })
    open(g, 'ev_c', { version: 'masc' })
    expect(versionOf(g)).toBe('masc')
    expect(specOf('a')).toEqual({ gen: {} })
  })
})

describe('2304 gen 的格式', () => {
  const load = (gen: Rec) => () => make({ events: [ev('ev_f', { text: '一個人。', cast: [{ role: 'a', gen }], options: [opt('x', '甲。')] })] })

  it('錯的載入擋', () => {
    for (const gen of [
      { gender: 'robot' }, { gender: [] }, { gender: ['female', 'robot'] }, { gender: {} }, { gender: { fem: 'female' } }, { gender: { masc: [] } },
      { occupation: '' }, { occupation: 3 }, { wealth_min: 6 }, { wealth_min: -1 }, { wealth_min: 1.5 },
      { age: 17 }, { age: 76 }, { age: [30, 20] }, { age: [18, 80] }, { age: [20] },
    ]) expect(load(gen), JSON.stringify(gen)).toThrow(ContentError)
  })

  it('對的過得了；GEN_AGE 是 18～75', () => {
    expect(GEN_AGE).toEqual([18, 75])
    for (const gen of [
      { gender: 'female' }, { gender: ['female', 'futa'] }, { gender: { default: 'female', masc: ['male', 'femboy'] } }, { gender: { yuri: 'trans_f' } },
      { occupation: '酒保' }, { wealth_min: 0 }, { wealth_min: 5 }, { age: 18 }, { age: [40, 40] }, { age: [18, 75] }, { kind: 'runner', faction: 'f_x', anything: 1 },
    ]) expect(load(gen), JSON.stringify(gen)).not.toThrow()
  })
})

describe('2305 generateNpc 照 genders、occupation、wealthMin、age', () => {
  const g = make({ npcs: true, events: [] })
  const keys = Array.from({ length: 40 }, (_, i) => `k${i}`)

  it('什麼都沒給時和給空的選項一樣（舊的生成不變）', () => {
    for (const key of keys) expect(generateNpc(g.k, g.state, 'd_t', key, {})).toEqual(generateNpc(g.k, g.state, 'd_t', key))
  })

  it('性別只從指定的幾種抽；被篩選關掉的不生；全被關掉時照沒指定（還是不生被關掉的）', () => {
    for (const key of keys) expect(generateNpc(g.k, g.state, 'd_t', key, { genders: ['futa'] })!.gender).toBe('futa')
    const off = { ...g.state, rules: { ...g.state.rules, contentOff: ['male_partner'] } }
    for (const key of keys) expect(generateNpc(g.k, off, 'd_t', key, { genders: ['female', 'male'] })!.gender).toBe('female')
    for (const key of keys) expect(generateNpc(g.k, off, 'd_t', key, { genders: ['male'] })!.gender).not.toBe('male')
  })

  it('職業照給的；財富至少 wealthMin；年齡固定或在範圍裡（夾在 npc_rule.age）', () => {
    for (const key of keys) {
      expect(generateNpc(g.k, g.state, 'd_t', key, { occupation: '酒保' })!.occupation).toBe('酒保')
      expect(generateNpc(g.k, g.state, 'd_t', key, { wealthMin: 4 })!.wealth).toBeGreaterThanOrEqual(4)
      expect(generateNpc(g.k, g.state, 'd_t', key, { age: 40 })!.age).toBe(40)
      expect(generateNpc(g.k, g.state, 'd_t', key, { age: 90 })!.age).toBe(75)
      const a = generateNpc(g.k, g.state, 'd_t', key, { age: [50, 53] })!.age
      expect(a).toBeGreaterThanOrEqual(50)
      expect(a).toBeLessThanOrEqual(53)
    }
    expect(generateNpc(g.k, g.state, 'd_t', 'k0')!.occupation).toBe('工人')
  })

  it('事件的 cast 一路帶到生成：性別、職業、財富、年齡', () => {
    const h = make({ npcs: true, events: [ev('ev_bar', { text: '吧台後面的人。', cast: [{ role: 'a', gen: { kind: 'citizen', gender: 'futa', occupation: '酒保', wealth_min: 5, age: [50, 55] } }], options: [opt('x', '點一杯。')] })] })
    open(h, 'ev_bar', { version: 'default' })
    const n = npcOf(h.k, h.state, castOf(h).a!)!
    expect(n).toMatchObject({ gender: 'futa', occupation: '酒保', wealth: 5 })
    expect(n.age).toBeGreaterThanOrEqual(50)
    expect(n.age).toBeLessThanOrEqual(55)
  })
})

describe('2306 條件 content_on { tag }', () => {
  const ntr = ev('ev_ntr', {
    text: '她看著你。',
    options: [
      opt('on', '讓她去。', { need: { kind: 'content_on', tag: 'ntr' }, show_locked: false }),
      opt('off', '帶她走。', { need: { kind: 'not', of: { kind: 'content_on', tag: 'ntr' } }, show_locked: false }),
      opt('any', '走開。'),
    ],
  })

  it('標籤開著成立、關掉不成立；not 的替代選項反過來', () => {
    const on = make({ events: [ntr] })
    open(on, 'ev_ntr')
    expect(optionIds(on)).toEqual(['on', 'any'])
    const off = make({ events: [ntr], contentOff: ['ntr'] })
    open(off, 'ev_ntr')
    expect(optionIds(off)).toEqual(['off', 'any'])
    expect(() => pick(off, 'on')).toThrow(ActionBlocked)
  })

  it('格式擋沒有 tag；說明句用篩選的名字；有參數表', () => {
    const g = make({ events: [] })
    expect(g.k.conditions.validate({ kind: 'content_on' })).not.toEqual([])
    expect(g.k.conditions.validate({ kind: 'content_on', tag: ' ' })).not.toEqual([])
    expect(g.k.conditions.validate({ kind: 'content_on', tag: 'blacktape' })).toEqual([])
    const off = { ...g.state, rules: { ...g.state.rules, contentOff: ['ntr', 'my_tag'] } }
    const ctx = { state: off, stats: g.k.stats, timeRules: g.k.timeRules }
    expect(g.k.conditions.explain({ kind: 'content_on', tag: 'ntr' }, ctx)).toBe('要開著內容篩選的「NTR」')
    expect(g.k.conditions.explain({ kind: 'content_on', tag: 'my_tag' }, ctx)).toBe('要開著內容篩選的「my_tag」')
    expect(g.k.conditions.test({ kind: 'content_on', tag: 'blacktape' }, ctx)).toBe(true)
    expect(contentOnTable).toMatchObject({ of: 'condition', kind: 'content_on', required: ['tag'] })
  })
})

describe('2307 旗標名結尾的代號', () => {
  it('效果的 x_$a 換成 x_<id>；換不到的（x_$zz）整筆略過、不擋；$pc 結尾也換', () => {
    const e = ev('ev_s', {
      text: '她答應了。', cast: [{ role: 'a', gen: { name: '小麥' } }],
      options: [opt('yes', '好。', { outcomes: { any: [flag('ntr_kuga_accept_$a'), flag('lost_$zz'), flag('seen_$pc'), { kind: 'flag', key: 'who', value: '$a' }] } })],
    })
    const g = make({ events: [e] })
    open(g, 'ev_s')
    pick(g, 'yes')
    expect(g.state.flags.ntr_kuga_accept_npc_a).toBe(true)
    expect(g.state.flags.who).toBe('npc_a')
    expect(g.state.flags[`seen_${g.state.pc}`]).toBe(true)
    expect(Object.keys(g.state.flags).some((k) => k.includes('$'))).toBe(false)
  })

  it('選項的 need 也換（登場角色、$pc）：她自己的旗標讀得到', () => {
    const e = ev('ev_n', {
      text: '她在等。', cast: [{ role: 'a', gen: { name: '小麥' } }],
      options: [opt('again', '再一次。', { need: { kind: 'flag', key: 'ntr_kuga_accept_$a' }, show_locked: false }), opt('leave', '走開。')],
    })
    const before = make({ events: [e] })
    open(before, 'ev_n')
    expect(optionIds(before)).toEqual(['leave'])
    const after = make({ events: [e], flags: { ntr_kuga_accept_npc_a: true } })
    open(after, 'ev_n')
    expect(optionIds(after)).toEqual(['again', 'leave'])
    pick(after, 'again')
  })

  it('核心 fillPlaceholders／usesPlaceholder；feed、later 的 fillSeam：鍵與值的結尾換 id，句子裡的換名字', () => {
    const ids = { a: 'npc_mugi', pc: 'pc' }
    expect(fillPlaceholders({ kind: 'later', flags: { ntr_kuga_guilt_$a: false, $a: 1 }, key: 'x_$a', list: ['$a', 'y_$b', '$500 元'] }, ids)).toEqual({
      kind: 'later', flags: { ntr_kuga_guilt_npc_mugi: false, $a: 1 }, key: 'x_npc_mugi', list: ['npc_mugi', 'y_$b', '$500 元'],
    })
    expect(usesPlaceholder({ flags: { guilt_$a: true } })).toBe(true)
    expect(usesPlaceholder(['$a 笑了', '$500'])).toBe(false)
    expect(usesPlaceholder({ key: 'x_$a' }, 'a')).toBe(true)
    expect(usesPlaceholder({ key: 'x_$a' }, 'b')).toBe(false)
    const seam = fillSeam({ kind: 'feed', who: '$a', text: '$a 笑了。', flags: { guilt_$a: true } }, ids, { a: '小麥' })
    expect(seam).toEqual({ kind: 'feed', who: 'npc_mugi', text: '小麥 笑了。', flags: { guilt_npc_mugi: true } })
  })
})

describe('2308 日子的列 _$self（純函式；推演見 M6-npc-life）', () => {
  it('withSelf 換整個與結尾；usesSelf 認得兩種', () => {
    expect(withSelf({ kind: 'flag', key: 'nl:met_$self' }, 'npc_nana')).toEqual({ kind: 'flag', key: 'nl:met_npc_nana' })
    expect(withSelf({ kind: 'affinity', key: '$self', amount: 2 }, 'npc_nana')).toEqual({ kind: 'affinity', key: 'npc_nana', amount: 2 })
    expect(withSelf('nl:met_$self', 'npc_x')).toBe('nl:met_npc_x')
    expect(usesSelf({ kind: 'flag', key: 'nl:met_$self' })).toBe(true)
    expect(usesSelf({ kind: 'flag', key: '$self' })).toBe(true)
    expect(usesSelf({ kind: 'flag', key: 'nl:met' })).toBe(false)
  })
})

describe('2309 事件檢定的標籤', () => {
  it('event＋tags＋category＋trigger:<觸發點>（導演放行的才有觸發點）', () => {
    const entry = { id: 'e', tags: ['blacktape'], category: 'rumor' } as never
    expect(checkTags({ entry, open: { origin: { by: 'director', ext: { scope: 'street', trigger: 'stage' } } } as never })).toEqual(['event', 'blacktape', 'rumor', `${TRIGGER_TAG_PREFIX}stage`])
    expect(checkTags({ entry, open: { origin: { by: 'caller' } } as never })).toEqual(['event', 'blacktape', 'rumor'])
    expect(checkTags({ entry: { id: 'e' } as never, open: { origin: { by: 'director', ext: {} } } as never })).toEqual(['event'])
  })

  it('特質寫 rumor 的在 category: rumor 的事件吃得到（擲骰的 parts 有那一筆）；別的類型沒有', () => {
    const RUMOR_PERK: Feature = {
      id: 'rumor_perk',
      install(k: Kernel) {
        k.stats.addCheckModifier('rumor_perk', (_s, _a, ctx) => (ctx.tags?.includes('rumor') ? [{ label: '消息可靠', value: 2, source: 'perk' }] : []))
      },
    }
    const asking = (category: string) => ev(`ev_${category}`, { category, text: '打聽。', options: [opt('ask', '問問看。', { check: ['negotiate', 'charm', 10] })] })
    const g = make({ events: [asking('rumor'), asking('trade')], features: [RUMOR_PERK] })
    open(g, 'ev_rumor')
    const view = eventView(g.k, g.state)!.options[0]!.check!
    const parts = (cat: string) => {
      const h = make({ events: [asking('rumor'), asking('trade')], features: [RUMOR_PERK] })
      open(h, `ev_${cat}`)
      const r = pick(h, 'ask').flatMap((rep) => rep.timeline).find((b) => b.roll)!.roll!
      return r.parts.map((p) => p.label)
    }
    expect(parts('rumor')).toContain('消息可靠')
    expect(parts('trade')).not.toContain('消息可靠')
    expect(view.bonus).toBeGreaterThanOrEqual(2)
  })
})

describe('2310 mirror_foe 依深度（純函式；戰鬥見 M6-deep-seas）', () => {
  it('字串每個深度都是它；陣列：深度 1 用第 1 項、更深用最後一項；格式擋空陣列與非文字', () => {
    expect(deepMirrorFoeAt({ mirror_foe: 'en_deep_reflection' }, 9)).toBe('en_deep_reflection')
    const list = { mirror_foe: ['en_deep_reflection', 'en_deep_reflection', 'en_deep_reflection_v'] }
    expect([1, 2, 3, 4, 9].map((d) => deepMirrorFoeAt(list, d))).toEqual(['en_deep_reflection', 'en_deep_reflection', 'en_deep_reflection_v', 'en_deep_reflection_v', 'en_deep_reflection_v'])
    expect(deepMirrorFoeAt(list, 0)).toBe('en_deep_reflection')
    expect(deepTerrainRuleProblems({ mirror_foe: list.mirror_foe })).toEqual([])
    expect(deepTerrainRuleProblems({ mirror_foe: [] })[0]).toMatch(/mirror_foe/)
    expect(deepTerrainRuleProblems({ mirror_foe: ['en_x', ''] })[0]).toMatch(/mirror_foe/)
    expect(deepTerrainRuleProblems({ mirror_foe: 3 })[0]).toMatch(/mirror_foe/)
  })
})

describe('2311 PARTNER_TAG', () => {
  it('五種性別 → 篩選標籤；npcs 的 GENDER_TAG 就是它', () => {
    expect(PARTNER_TAG).toEqual({ female: 'female_partner', male: 'male_partner', femboy: 'femboy_partner', trans_f: 'trans_partner', futa: 'futa_partner' })
    expect(GENDER_TAG).toBe(PARTNER_TAG)
  })
})
