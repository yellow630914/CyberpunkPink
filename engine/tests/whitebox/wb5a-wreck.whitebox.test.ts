// 白箱第 5a 批（W5a-16～W5a-21）：features/wreck 沒走到的分支（兩張規則表的每一種壞寫法、讀存檔時 ext.wreck 壞掉的部分、水道圖的格式與買的擋法、
// 過礁開始與每一段與事件處理的擋法、沉船帶的動作在別處或收尾時的擋法、效果結算的退路）。
// 不變式：見 dev/work/whitebox-5a.md（4119～4158）。範圍：dev/work/whitebox-plan.md 第 5 批；起點 dev/reports/whitebox/coverage-0.md。
// 規格：CYBERSPACE 8.4 節（找水道、過礁、事件）、8.5 節（沉船帶、大件、牆）與 8.5 末尾「M6 的最小版」；DATA 第 10 節（reef_rule、wreck_rule、reef_chart）；
//       dev/adr/0021 第十節、W59～W63；dev/work/M6-reef-wreck.md。假資料照 tests/features/M6-wreck.whitebox.test.ts 的最小一組。

import { describe, expect, it } from 'vitest'
import type { Change, ContentPack, Feature, GameState, Origin } from '../../src'
import { ActionBlocked } from '../../src'
import { characterFeature } from '../../src/features/character'
import { diveFeature } from '../../src/features/dive'
import { enemiesFeature } from '../../src/features/enemies'
import { exploreFeature } from '../../src/features/explore'
import { netrunFeature } from '../../src/features/netrun'
import { backDraft, buyBlock, buyDraft, chartDefProblems, chooseBlock, legBlock, readWreck, reefStartBlock, reefView, seamDraft, useWreck, wreckFeature, wreckView } from '../../src/features/wreck'
import { reefRuleProblems, wreckChange, wreckRuleProblems } from '../../src/features/wreck/model'
import { resolveEffects, scaleByGrade } from '../../src/features/wreck/util'
import { TEST_NET_COMBAT, makeGame } from '../../src/testkit'

type Rec = Record<string, unknown>

const SKILLS = ['firearms', 'composure', 'interface', 'stealth', 'negotiate'].map((id) => ({ id, name: id, attr: id === 'composure' ? 'resolve' : id === 'stealth' || id === 'firearms' ? 'reflex' : id === 'negotiate' ? 'charm' : 'intellect', desc: `${id}。` }))
const TOLL = { id: 'toll', name: '收費站', text: '收費。', pay: { per_grade: 100, free_sink: 60 }, choose: ['pay', 'give_item', 'fight'], fight: { foes: [{ from: 'enemy', id: 'en_w_min' }] } }
const DRIFT = { id: 'drift', name: '水道搬家', text: '搬家。', effects: [{ kind: 'time', hours: 1 }], void_chart: true }
const six = (ev: Rec): Rec[] => [ev, ev, ev, ev, ev, ev]
const DEBRIS = six({ name: '失落的資料', give: [{ kind: 'cash', amount: [100, 200, 400, 800, 1600] }] })
const lace = (id: string, rank: string): Rec => ({ id, name: `測試${id}`, desc: '測試用。', faction: 'f_a', rank, grades: [1, 5], kind: 'lace', color: 'pink', position: { prefer: [2, 3], cover_use: 0.5 }, ai: { prefer: 'overloaded', focus: 1, flee_below: 0 } })

const PACK: ContentPack = {
  id: 'wb5a_wreck',
  content: {
    skill: SKILLS,
    weapon_class: [{ id: 'smg', name: '衝鋒槍', dice: 3, type: 'physical', range: [2, 5], mag: 3, cover_mult: 0.5, pierce: 0, traits: [], attr: 'reflex', skill: 'firearms' }],
    battle_status: (['weapon', 'defense', 'tool'] as const).map((s) => ({ id: `jam_${s}`, name: `${s}構裝停用`, desc: '被干擾。', until: 'own_turn_end', turns: 1, kind: 'debuff' })),
    faction: [{ id: 'f_a', name: '甲公司', short: '甲', class: 'corp' }],
    enemy: [lace('en_w_min', 'minion'), lace('en_w_elite', 'elite'), lace('en_w_soul', 'boss')],
    item: [{ id: 'it_data', name: '資料片', desc: '一片舊網的資料。', category: 'misc', size: 1, legal: 'free', grade: 1 }],
    facility_type: [{ id: 'fac_stall', name: '蚌殼市水道圖攤', reef_chart: { price: 600, reach: 'wall' } }, { id: 'fac_plain', name: '普通攤' }],
    block: [{ id: 'b_reef', name: '暗礁的水道口', reef: true }, { id: 'b_plain', name: '網內的街' }],
    wreck_rule: [{ id: 'default', ship: { name: '無名的船', layers: ['甲板', '船艙', '底艙', '船心'], minion: ['en_w_min'], elite: ['en_w_elite'], boss: ['en_w_soul'], debris: DEBRIS, drop: [], big: [] } }],
    reef_rule: [{ id: 'default', events: six(TOLL) }],
  } as unknown as ContentPack['content'],
}
const TYPE_AT: Record<string, string> = { F1: 'fac_stall', F2: 'fac_plain' }
const STUBS: Feature = {
  id: 'wb5a_wreck_stubs',
  install(k) {
    k.content.defineKind({ kind: 'facility_type', owner: 'wb5a_wreck_stubs', validate: () => [] })
    k.content.defineKind({ kind: 'block', owner: 'wb5a_wreck_stubs', validate: () => [] })
    k.conditions.register<{ kind: 'at_facility'; types?: string[] }>({
      kind: 'at_facility', owner: 'wb5a_wreck_stubs', validate: () => [],
      test: (c, { state }) => { const t = TYPE_AT[state.location.facility ?? '']; return !!t && (!c.types || c.types.includes(t)) },
    })
    k.stats.defineStat({ id: 'deck_grade', owner: 'wb5a_wreck_stubs', name: '甲板', base: () => 1 })
  },
}
const FEATURES = [characterFeature, enemiesFeature, exploreFeature, netrunFeature, diveFeature, wreckFeature, TEST_NET_COMBAT, STUBS]
type G = ReturnType<typeof makeGame>['game']
const commit = (g: G, changes: Change[]) => g.commit({ kind: 'system', action: 'wreck.test', location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' } })
const DIVE = { op: 'ext', key: 'dive', value: { since: 0, body: { location: { district: 'd1', block: 'b_street' } }, access: { type: 'fac_pod', safe: 1 }, deck: 'own' } } as Change

function setup(o: { at?: string; block?: string; dive?: boolean; cash?: number; wreck?: unknown } = {}): G {
  const { game } = makeGame({ seed: 5, features: FEATURES, content: [PACK], pc: { attrs: { intellect: 14, resolve: 14, reflex: 14, charm: 14 }, skills: { stealth: 3 } } as never })
  commit(game, [
    { op: 'location', to: { district: 'net', block: o.block ?? 'b_reef', ...(o.at ? { facility: o.at } : {}) } } as Change,
    ...(o.dive === false ? [] : [DIVE]),
    ...(o.cash !== undefined ? [{ op: 'cash', delta: o.cash } as Change] : []),
    ...(o.wreck !== undefined ? [{ op: 'ext', key: 'wreck', value: o.wreck } as Change] : []),
  ])
  return game
}
const reason = (fn: () => unknown): string => {
  try { fn() } catch (e) { if (e instanceof ActionBlocked) return e.message; throw e }
  throw new Error('沒有擋')
}
const ORIGIN: Origin = { by: 'core' }

// ===================================================================================================================
describe('W5a-16 規則表 reef_rule、wreck_rule 的每一種壞寫法都列出（DATA 第 10 節；CYBERSPACE 8.4、8.5）', () => {
  const ev = (o: Rec): Rec => ({ id: 'e', name: '事', ...o })
  it.each([
    [{ reach: 1 }, 'reach 要是 { wall:'], [{ reach: { wall: { legs: 7 } } }, 'reach.wall.legs 要是 1～6 的整數'], [{ reach: { wall: { dc: 41 } } }, 'reach.wall.dc 要是 0～40 的整數'],
    [{ reach: { wall: { grade: [3, 2] } } }, 'reach.wall.grade 要是 [最低, 最高]'], [{ reach: { wall: { grade: [1, 6] } } }, 'reach.wall.grade 要是 [最低, 最高]'], [{ reach: { wall: { trace: -1 } } }, 'reach.wall.trace 要是 0～100 的整數'],
    [{ chart_days: 31 }, 'chart_days 要是 1～30 的整數'], [{ assist: 11 }, 'assist 要是 0～10 的整數'], [{ back_dc: 21 }, 'back_dc 要是 −20～20 的整數'],
    [{ events: six(DRIFT).slice(1) }, 'events 要是六列（d6）'], [{ events: [5, ...six(DRIFT).slice(1)] }, 'events[0] 要是一個事件'],
    [{ events: six(ev({ id: '' })) }, 'events[0].id 要有 id'], [{ events: six(ev({ name: 3 })) }, 'events[0].name 要有名字'],
    [{ events: six(ev({ effects: [{}] })) }, 'events[0].effects 要是效果的陣列'], [{ events: six(ev({ choose: ['run'] })) }, 'events[0].choose 要是'],
    [{ events: six(ev({ void_chart: 'yes' })) }, 'events[0].void_chart 要是布林值'], [{ events: six(ev({ check: { dc: 5 } })) }, 'events[0].check 要是 { skill'],
    [{ events: six(ev({ check: { skill: 's', dc: 'hard' } })) }, "events[0].check.dc 要是 'grade' 或 0～40 的整數"], [{ events: six(ev({ check: { skill: 's', dc: 5, who: 'one' } })) }, 'events[0].check.who 要是 party 或 each'],
    [{ events: six(ev({ fail: {} })) }, 'events[0].fail 要和 check 一起寫'], [{ events: six(ev({ check: { skill: 's', dc: 5 }, fail: 3 })) }, 'events[0].fail 要是 {'],
    [{ events: six(ev({ pay: { per_grade: -1 } })) }, 'events[0].pay 要是 { per_grade, free_sink? }'], [{ events: six(ev({ fight: { foes: [] } })) }, 'events[0].fight 要是 { foes:'],
    [{ events: six(ev({ choose: ['fight'] })) }, 'events[0]：choose 有 fight 就要寫 fight'], [{ events: six(ev({ check: { skill: 's', dc: 5 }, fail: { choose: ['pay'] } })) }, 'events[0]：choose 有 pay 就要寫 pay'],
  ])('reef_rule %j → 「%s」', (patch, msg) => {
    expect(reefRuleProblems({ events: six(TOLL), reach: { wall: { legs: 3, dc: 10, grade: [1, 2], trace: 5 } } })).toEqual([])
    expect(reefRuleProblems(patch as Rec).some((p) => p.startsWith(msg))).toBe(true)
  })
  it.each([
    [{ ship: 1 }, 'ship 要是 {'], [{ ship: { name: '' } }, 'ship.name 要有名字'], [{ ship: { layers: [] } }, 'ship.layers 要是一到八個層的名字'],
    [{ ship: { minion: [] } }, 'ship.minion 要是 id 的陣列'], [{ ship: { boss: [1] } }, 'ship.boss 要是 id 的陣列'],
    [{ ship: { debris: [] } }, 'ship.debris 要是六列（d6）'], [{ ship: { debris: [{ give: [] }, ...DEBRIS.slice(1)] } }, 'ship.debris[0] 要是 { name, give }'], [{ ship: { debris: [{ name: 'x', give: 'cash' }, ...DEBRIS.slice(1)] } }, 'ship.debris[0].give 要是效果的陣列'],
    [{ ship: { drop: {} } }, 'ship.drop 要是 { item, qty?, weight?, big? } 的陣列'], [{ ship: { drop: [{ item: 'x', qty: 0 }] } }, 'ship.drop[0] 要是'], [{ ship: { drop: [{ item: 'x', weight: 0 }] } }, 'ship.drop[0] 要是'], [{ ship: { drop: [{ item: 'x', big: 'yes' }] } }, 'ship.drop[0] 要是'],
    [{ ship: { big: [3] } }, 'ship.big 要是物品 id 的陣列'], [{ region: [] }, 'region 要是 net_region 的那一筆'],
    [{ trace: { up: 1 } }, 'trace 要是 { descend?, vortex_trace? }'], [{ trace: { descend: 101 } }, 'trace 要是'], [{ trace: { vortex_trace: -1 } }, 'trace 要是'], [{ trace: 3 }, 'trace 要是'],
    [{ wall: 1 }, 'wall 要是 { sink_min, floor, faction }'], [{ wall: { sink_min: 101 } }, 'wall.sink_min 要是 0～100 的整數'], [{ wall: { floor: -1 } }, 'wall.floor 要是 0～100 的整數'], [{ wall: { faction: '' } }, 'wall.faction 要是勢力的 id'],
  ])('wreck_rule %j → 「%s」', (patch, msg) => {
    expect(wreckRuleProblems({ ship: { name: '船', layers: ['a'], minion: ['m'], debris: DEBRIS, drop: [{ item: 'x', qty: 1, weight: 2, big: true }], big: ['x'] }, region: {}, trace: { descend: 1 }, wall: { sink_min: 50, floor: 10, faction: 'f' } })).toEqual([])
    expect(wreckRuleProblems(patch as Rec).some((p) => p.startsWith(msg))).toBe(true)
  })
})

describe('W5a-17 讀存檔時 ext.wreck 壞掉的部分當成沒有、不丟錯（CYBERSPACE 8.4、8.5；DATA 第 10 節）', () => {
  const read = (raw: unknown) => readWreck({ ext: { wreck: raw } } as never)
  it('不是物件：全空；big、haul 只留字串；水道圖的 reach 不是 wall 或 until 不是整數不讀', () => {
    expect(read('x')).toEqual({ big: [], haul: [] })
    expect(read({ big: ['a', 1, ''], haul: 'x', chart: { reach: 'deep', until: 5 } })).toEqual({ big: ['a'], haul: [] })
    expect(read({ chart: { reach: 'wall', until: 1.5 } }).chart).toBeUndefined()
  })
  it('過礁：少欄位不讀；事件的選項只留認得的、failed 只留字串；fin 只認 true', () => {
    expect(read({ passage: { id: 'p', legs: 3, leg: 0 } }).passage).toBeUndefined()
    expect(read({ passage: { id: 'p', legs: 3, leg: 1, grade: 2, back: 'yes', fin: 1, event: { row: 2, options: ['pay', 'run', 'fight'], failed: ['pc', 3] } } }).passage)
      .toEqual({ id: 'p', back: false, legs: 3, leg: 1, grade: 2, event: { row: 2, options: ['pay', 'fight'], failed: ['pc'] } })
    expect(read({ passage: { id: 'p', legs: 3, leg: 1, grade: 2, event: { row: 'x', options: [] } } }).passage).toEqual({ id: 'p', back: false, legs: 3, leg: 1, grade: 2 })
  })
  it('沉船帶：少欄位不讀；接縫壞了、leaving 不認得的不讀', () => {
    expect(read({ ship: { seed: 1, grade: 2 } }).ship).toBeUndefined()
    expect(read({ ship: { seed: 1, grade: 2, trace: 0, used: [1, 'b1'], pending: 'yes', map: '', seam: { sheet: 's' }, leaving: 'home' } }).ship).toEqual({ seed: 1, grade: 2, trace: 0, used: ['b1'] })
  })
  it('寫回全空是 null（整個拿掉）', () => {
    expect(wreckChange({ big: [], haul: [] })).toEqual({ op: 'ext', key: 'wreck', value: null })
  })
  it('壞掉的狀態讀進來，過礁與沉船帶的畫面不丟錯', () => {
    const g = setup({ wreck: { passage: { id: 'p', legs: 'x' }, ship: { seed: 'x' }, chart: 3 } })
    expect(() => reefView(g.k, g.state)).not.toThrow()
    expect(wreckView(g.k, g.state)).toBeNull()
    expect(legBlock(g.k, g.state)).toBe('現在沒有在過礁。')
  })
})

describe('W5a-18 水道圖的格式與買的擋法（CYBERSPACE 8.4「找水道」；DATA 第 10 節 reef_chart）', () => {
  it('設施種類的 reef_chart 每一種壞寫法都列出', () => {
    expect(chartDefProblems({ price: 600, reach: 'wall' })).toEqual([])
    expect(chartDefProblems([])).toEqual(['reef_chart 要是 { price, reach }'])
    expect(chartDefProblems({ price: -1, reach: 'deep', color: 'red' })).toEqual(['reef_chart.price 要是 0 以上的整數（現金）', "reef_chart.reach 這一版只有 'wall'（貼牆）", 'reef_chart.color 不是這個欄位（price、reach）'])
  })
  it('效果 reef_chart 的格式：reach、days、多寫的欄位都擋', () => {
    const g = setup()
    const v = (e: Rec) => g.k.effects.validate([{ kind: 'reef_chart', ...e }], { state: g.state, actor: 'pc', grade: 1, source: 'builtin', clampAsked: true } as never).join('\n')
    expect(v({ reach: 'wall', days: 3 })).toBe('')
    expect(v({ reach: 'deep', days: 3 })).toContain("reach 這一版只有 'wall'")
    expect(v({ reach: 'wall', days: 31 })).toContain('days 要是 1～30 的整數')
    expect(v({ reach: 'wall', days: 3, price: 1 })).toContain('price：沒有這個欄位（可以寫：reach、days）')
  })
  it('站在普通攤或不在攤位上：不賣；已經有有效的圖、現金不夠：各一句；擋住時現金不動', () => {
    expect(buyBlock(setup({ at: 'F2', cash: 1000 }).k, setup({ at: 'F2', cash: 1000 }).state)).toBe('這裡不賣水道圖（要站在蚌殼市的水道圖攤位上）。')
    const none = setup({ cash: 1000 })
    expect(reason(() => buyDraft(none.k, none.state))).toBe('這裡不賣水道圖（要站在蚌殼市的水道圖攤位上）。')
    const poor = setup({ at: 'F1', cash: 100 })
    expect(reason(() => buyDraft(poor.k, poor.state))).toBe('現金不夠：水道圖要 600。')
    expect(poor.state.money.cash).toBe(100)
    const g = setup({ at: 'F1', cash: 1000 })
    g.commit(buyDraft(g.k, g.state))
    expect(buyBlock(g.k, g.state)).toBe('你手上已經有一張有效的水道圖了。')
  })
})

describe('W5a-19 過礁的擋法（CYBERSPACE 8.4；dev/adr/0021 W60）', () => {
  it('開始：正在戰鬥、不在潛入中、不在水道口、沒有有效的圖：各一句；回程只能由沉船帶開', () => {
    const g = setup({ at: 'F1', cash: 1000 })
    expect(reefStartBlock(g.k, { ...g.state, battle: {} } as GameState)).toBe('正在戰鬥，先把這一場打完。')
    expect(reefStartBlock(g.k, g.state)).toBe('要一張有效的水道圖。')
    expect(reefStartBlock(setup({ dive: false }).k, setup({ dive: false }).state)).toBe('要在潛入中才能過礁：先從接入點潛進內海。')
    const plain = setup({ block: 'b_plain' })
    expect(reefStartBlock(plain.k, plain.state)).toBe('要站在暗礁的水道口才能過礁。')
    expect(reefStartBlock(plain.k, plain.state, { back: true })).toBeNull()
    expect(() => g.launch('reef', { back: true }, ORIGIN)).toThrow('回程只能從沉船帶的錨點或入口走。')
    g.commit(buyDraft(g.k, g.state))
    g.launch('reef', {}, ORIGIN)
    expect(reefStartBlock(g.k, g.state)).toBe('你已經在過礁了。')
  })
  it('每一段：正在戰鬥、眼前有事、最後一段的事還沒了：各一句', () => {
    const base = { id: 'p', legs: 3, leg: 1, grade: 2 }
    const g = setup({ wreck: { passage: base } })
    expect(legBlock(g.k, g.state)).toBeNull()
    expect(legBlock(g.k, { ...g.state, battle: {} } as GameState)).toBe('正在戰鬥，先把這一場打完。')
    expect(legBlock(g.k, setup({ wreck: { passage: { ...base, event: { row: 1, options: ['pay', 'fight'] } } } }).state)).toBe('眼前有事要先處理。')
    expect(legBlock(g.k, setup({ wreck: { passage: { ...base, fin: true } } }).state)).toBe('最後一段的事還沒了：先把戰鬥打完。')
  })
  it('事件的處理：沒有等著選的事、正在戰鬥、沒有這個辦法、現金不夠、沒有撈到的東西可交：各一句；沒指定辦法時只問能不能選', () => {
    const ev = (o: Rec = {}) => ({ passage: { id: 'p', legs: 3, leg: 1, grade: 2, event: { row: 1, options: ['pay', 'give_item'] } }, ...o })
    expect(chooseBlock(setup().k, setup().state, 'pay')).toBe('現在沒有等著選的事。')
    const g = setup({ wreck: ev(), cash: 100 })
    expect(chooseBlock(g.k, { ...g.state, battle: {} } as GameState, 'pay')).toBe('正在戰鬥，先把這一場打完。')
    expect(chooseBlock(g.k, g.state)).toBeNull()
    expect(chooseBlock(g.k, g.state, 'fight')).toBe('這件事沒有這個處理的辦法。')
    expect(chooseBlock(g.k, g.state, 'pay')).toBe('現金不夠：要 200。')
    expect(chooseBlock(g.k, g.state, 'give_item')).toBe('身上沒有這一趟撈到的東西可以交。')
    const rich = setup({ wreck: ev({ haul: ['it_data'] }), cash: 500 })
    commit(rich, [{ op: 'item', id: 'it_data', qty: 1 } as Change])
    expect(chooseBlock(rich.k, rich.state, 'pay')).toBeNull()
    expect(chooseBlock(rich.k, rich.state, 'give_item')).toBeNull()
  })
})

describe('W5a-20 沉船帶的動作在別處或收尾時擋下（CYBERSPACE 8.5；dev/adr/0021 W61、W62）', () => {
  it('不在沉船帶裡：穿過接縫、走回程都擋「現在不在沉船帶裡。」；不認得的事擋並寫出 id', () => {
    const g = setup()
    expect(reason(() => seamDraft(g.k, g.state))).toBe('現在不在沉船帶裡。')
    expect(reason(() => backDraft(g.k, g.state))).toBe('現在不在沉船帶裡。')
    expect(reason(() => useWreck(g.k, g.state, 'wreck.fly'))).toBe('沒有「wreck.fly」這件事。')
  })
  it('這一趟正在收尾（leaving）：兩件都擋「這一趟正在收尾。」，畫面同一句', () => {
    const g = setup({ wreck: { ship: { seed: 1, grade: 2, trace: 0, used: [], leaving: 'back' } } })
    expect(reason(() => useWreck(g.k, g.state, 'wreck.seam'))).toBe('這一趟正在收尾。')
    expect(reason(() => useWreck(g.k, g.state, 'wreck.back'))).toBe('這一趟正在收尾。')
    const v = wreckView(g.k, g.state)!
    expect(v.seam.block).toBe('這一趟正在收尾。')
    expect(v.back.block).toBe('這一趟正在收尾。')
    expect(v.leaving).toBe('back')
  })
})

describe('W5a-21 效果結算的退路（CYBERSPACE 8.5 殘骸表「照等級 I～V」）', () => {
  it('五個數字照等級取一個；巢狀的物件與陣列也換；其他原樣', () => {
    expect(scaleByGrade({ amount: [1, 2, 3, 4, 5], list: [[10, 20, 30, 40, 50], 'x'], n: 3 }, 2)).toEqual({ amount: 2, list: [20, 'x'], n: 3 })
    expect(scaleByGrade([1, 2, 3], 2)).toEqual([1, 2, 3])
    expect(scaleByGrade(null, 2)).toBeNull()
  })
  it('沒有人登記的種類略過並列出；格式錯誤整筆略過並列出原因；都沒有可用的時不出變更', () => {
    const g = setup()
    expect(resolveEffects(g.k, g.state, [{ kind: 'no_such' }])).toEqual({ changes: [], lines: [], skipped: ['no_such'] })
    const bad = resolveEffects(g.k, g.state, [{ kind: 'cash', amount: 'lots' } as never])
    expect(bad.changes).toEqual([])
    expect(bad.skipped.length).toBeGreaterThan(0)
    const ok = resolveEffects(g.k, g.state, [{ kind: 'cash', amount: 50 } as never, { kind: 'nope' }], 'pc', 2)
    expect(ok.changes.length).toBeGreaterThan(0)
    expect(ok.skipped).toEqual(['nope'])
  })
})
