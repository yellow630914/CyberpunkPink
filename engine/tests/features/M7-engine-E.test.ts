// 驗收測試：dev/work/M7-engine-E.md（cpp-architect）。區與街區的常駐修正 mods：districtStatesAt 在最前面放常駐的項目，讀效果的人都不用改。
// 規格：DOWNTIME 6.3 節；DISTRICTS 1.1 節末尾與各區的「區域規則」；SITES 1.2 節；DATA 第 12 節；dev/adr/0045；不變式 2430～2435。
// 內容用測試世界（testkit 的 testWorld：蜂巢 tw_hive 有市場 tw_market、塔下 tw_tower、閘門 tw_gate；鏽帶 tw_rust 有院子 tw_yard），各測試自己加 mods；
// 有期限的區域狀態用測試自帶的最小假資料（weight 不寫＝不會被每週隨機抽到），用核心的變更 district.add 直接加上去。

import { describe, expect, it } from 'vitest'
import type { ContentPack, Effect, GameState, Kernel, ReportDraft } from '../../src'
import {
  DISTRICT_SOURCE_STANDING, STANDING_MOD_KEYS, checkParts, cityStateView, districtMods, districtStateProblems, districtStateText, districtStateView,
  districtStates, districtStatesAt, effectCtx, isStandingState, meterOf, musicContextOf, standingModKeys, standingModsProblems, toMinutes,
} from '../../src'
import { FIELD_TABLES } from '../../data/schemas'
import { arrive, walkStepMinutes } from '../../src/features/world'
import type { BlockEntry } from '../../src/features/world'
import { board } from '../../src/features/transit'
import { eventWeight } from '../../src/features/director'
import { livePreview } from '../../src/features/live'
import { quote } from '../../src/features/trade'
import { makeWorldGame, testWorld } from '../../src/testkit'

type Rec = Record<string, unknown>
const ST = (id: string, name: string, more: Rec): Rec => ({ id, name, text: `${name}的一句話。`, days: [1, 5], ...more })
const STATES: ContentPack = {
  id: 'ds_engine_e',
  content: {
    district_state: [
      ST('t_check', '臨檢', { scan: 1 }),
      ST('t_fest', '祭典', { fame_mult: 1.5 }),
      ST('t_war', '火拼', { trade: { weapon: 1.5 } }),
    ] as never,
  },
}

/** 測試世界，照 mods 改區與街區（鍵是區或街區的 id）。 */
function worldWith(mods: Record<string, Rec>): ContentPack {
  const w = testWorld()
  for (const kind of ['district', 'block'] as const) {
    for (const e of w.content[kind] as unknown as Rec[]) if (mods[e.id as string]) e.mods = mods[e.id as string]
  }
  return w
}

type G = ReturnType<typeof makeWorldGame>['game']
const mk = (mods: Record<string, Rec> = {}, o: { at?: [string, string]; hour?: number; pc?: Rec } = {}): G => {
  const { game, dropped } = makeWorldGame({
    content: [STATES], world: worldWith(mods), ...(o.pc ? { pc: o.pc as never } : {}),
    patch: { money: { cred: 500, cash: 300 }, ...(o.hour !== undefined ? { time: { day: 3, hour: o.hour, minute: 0 } } : {}) },
  })
  expect(dropped).toEqual([])
  const [block, marker] = o.at ?? ['tw_market', 'E1']
  game.commit(arrive(game.k, game.state, block, marker))
  return game
}
const put = (g: { k: Kernel; state: GameState }, state: string, district: string, hours = 72): void => {
  const from = toMinutes(g.state.time)
  g.k.changes.applyAll(g.state, [{ op: 'district.add', inst: { state, district, from, until: from + hours * 60, source: 'test' } }])
}
const apply = (g: G, effects: Effect[]): void => {
  const ctx = effectCtx(g.k, g.state, { source: 'builtin' })
  expect(g.k.effects.validate(effects, ctx)).toEqual([])
  const res = g.k.effects.resolve(effects, ctx)
  expect(res.errors).toEqual([])
  g.commit({ kind: 'system', action: 'test.effect', location: {}, party: [], timeline: [], changes: res.changes, outcome: { result: 'ok', summary: '效果。' } } as ReportDraft)
}
const launchOf = (d: ReportDraft) => (d as ReportDraft & { launch?: Array<{ kind: string; setup: Rec }> }).launch?.[0]

describe('M7-engine-E：格式（2430）', () => {
  it('收的鍵：區 11 個、街區 10 個（街區沒有 fame_mult；0kq-AN 加 angel_bill）', () => {
    expect([...STANDING_MOD_KEYS].sort()).toEqual(['angel_bill', 'checks', 'events', 'fame_mult', 'goods', 'live_audience', 'reach_mult', 'scan', 'trade', 'travel_mult', 'work_mult'])
    expect(standingModKeys('district')).toEqual(STANDING_MOD_KEYS)
    expect(standingModKeys('block')).toEqual(STANDING_MOD_KEYS.filter((k) => k !== 'fame_mult'))
  })

  it('沒寫是沒問題；寫齊每一個鍵也沒問題', () => {
    expect(standingModsProblems(undefined, 'district')).toEqual([])
    const all = {
      events: [{ mult: 1.5, categories: ['favor'], when: 'night' }], checks: [{ amount: -2, tags: ['hack'] }], fame_mult: 1.5, live_audience: 0.01, reach_mult: 0.01,
      work_mult: 1.2, travel_mult: 1.5, scan: 2, trade: { weapon: 1.3 }, goods: [{ mult: 1.2, legal: ['banned'] }],
    }
    expect(standingModsProblems(all, 'district')).toEqual([])
    const { fame_mult: _f, ...rest } = all
    expect(standingModsProblems(rest, 'block')).toEqual([])
  })

  it('每個鍵的檢查和區域狀態同一組：訊息一樣，前面加 mods.', () => {
    const bad = { scan: 0, fame_mult: 11, trade: { weapon: 0 }, goods: [{ mult: 1.2, legal: ['nope'] }], events: [{ mult: 11, when: 'noon' }], checks: [{ amount: 0, foo: 1 }] }
    const state = districtStateProblems({ id: 'x', name: '名', text: '一句話。', days: [1, 2], ...bad })
    const standing = standingModsProblems(bad, 'district')
    expect(standing.length).toBeGreaterThan(0)
    for (const m of standing) expect(state).toContain(m.replace(/^mods\./, ''))
    expect(standing).toEqual(expect.arrayContaining([
      'mods.scan 要是 −3～+3 的整數（不是 0）', 'mods.fame_mult 要是大於 0、最多 10 的倍率', 'mods.trade.weapon 要是大於 0、最多 10 的倍率',
      'mods.goods[0].legal 只能寫 free、register、permit、banned', 'mods.events[0].mult 要是 0～10 的倍率', 'mods.events[0].when 只能是 day 或 night',
      'mods.checks[0].amount 要是 −5～+5 的整數（不是 0）',
    ]))
    expect(standing.some((m) => m.startsWith('mods.checks[0].foo：沒有這個欄位'))).toBe(true)
  })

  it('擋：不是物件、空的、trade 的 $變數、不認得的鍵、只有區域狀態收的鍵、hostility_mult、街區的 fame_mult（訊息說寫在哪）', () => {
    expect(standingModsProblems([], 'district')).toEqual(['mods 要是一個物件 { 修正: 值 }（區域狀態效果欄位的子集；DOWNTIME 6.3 節）'])
    expect(standingModsProblems({}, 'block')).toEqual(['mods 至少要寫一個修正（不要就整個不寫）'])
    expect(standingModsProblems({ trade: { $category: 1.5 } }, 'district')).toEqual(['mods.trade.$category：常駐修正沒有變數，要寫貿易類別的 id'])
    expect(standingModsProblems({ foo: 1 }, 'district')[0]).toMatch(/^mods\.foo：沒有這個欄位（可以寫的：/)
    for (const key of ['power_out', 'no_drive', 'sink_check', 'shops', 'bridges', 'malware_mult', 'clean_fee']) {
      expect(standingModsProblems({ [key]: true }, 'district')).toContain(`mods.${key}：只有區域狀態收（有期限的事），常駐修正不收`)
    }
    expect(standingModsProblems({ hostility_mult: 2 }, 'district')[0]).toMatch(/^mods\.hostility_mult：常駐修正不收；敵對值的倍率寫在區自己的 hostility_mult/)
    expect(standingModsProblems({ fame_mult: 1.5 }, 'block')).toEqual(['mods.fame_mult：街區的常駐修正不收；豔名照區記，寫在區的 mods'])
    expect(standingModsProblems({ fame_mult: 1.5 }, 'district')).toEqual([])
  })

  it('載入：world 的 validate 擋，訊息是 district/<id>：mods…、block/<id>：mods…', () => {
    const g = mk()
    const d = { ...(g.k.content.get('district', 'tw_hive') as Rec), mods: { scan: 9 } }
    expect(g.k.content.validate('district', [d])).toEqual(['district/tw_hive：mods.scan 要是 −3～+3 的整數（不是 0）'])
    const b = { ...(g.k.content.get('block', 'tw_market') as Rec), mods: { fame_mult: 2 } }
    expect(g.k.content.validate('block', [b])).toEqual(['block/tw_market：mods.fame_mult：街區的常駐修正不收；豔名照區記，寫在區的 mods'])
    expect(g.k.content.validate('block', [{ ...b, mods: { events: [{ mult: 2, categories: ['favor'] }] } }])).toEqual([])
  })
})

describe('M7-engine-E：讀法（2431）', () => {
  const MODS = { tw_hive: { scan: -1 }, tw_market: { travel_mult: 1.5 }, tw_yard: { work_mult: 2 } }

  it('最前面是區的、再來街區的常駐項目：source standing、standing:<種類>:<id>、「名字（常駐）」；街區的那一筆帶 blocks', () => {
    const g = mk(MODS)
    put(g, 't_check', 'tw_hive')
    const all = districtStatesAt(g.k, g.state)
    expect(all.map((s) => s.id)).toEqual(['standing:district:tw_hive', 'standing:block:tw_market', 't_check'])
    const [d, b] = all
    expect(d).toMatchObject({ key: 'standing:district:tw_hive', keys: ['standing:district:tw_hive'], name: '蜂巢（常駐）', district: 'tw_hive', source: DISTRICT_SOURCE_STANDING, vars: {} })
    expect(d!.blocks).toBeUndefined()
    expect(d!.def).toMatchObject({ id: 'standing:district:tw_hive', scan: -1 })
    expect(b).toMatchObject({ name: '市場（常駐）', blocks: ['tw_market'], source: 'standing' })
    expect(b!.def.travel_mult).toBe(1.5)
    expect(isStandingState(d!)).toBe(true)
    expect(isStandingState(all[2]!)).toBe(false)
    expect(d!.until).toBe(Number.MAX_SAFE_INTEGER)
    expect(d!.left).toBeGreaterThan(0)
  })

  it('街區照「只在幾塊街區生效的狀態」同一條規則：給了區、沒給街區只算區的；給了街區要屬於這一區', () => {
    const g = mk(MODS)
    expect(districtStatesAt(g.k, g.state, { district: 'tw_hive' }).map((s) => s.id)).toEqual(['standing:district:tw_hive'])
    expect(districtStatesAt(g.k, g.state, { district: 'tw_hive', block: 'tw_market' }).map((s) => s.id)).toEqual(['standing:district:tw_hive', 'standing:block:tw_market'])
    // 院子是鏽帶的：查蜂巢時不算它；查鏽帶時算
    expect(districtStatesAt(g.k, g.state, { district: 'tw_hive', block: 'tw_yard' }).map((s) => s.id)).toEqual(['standing:district:tw_hive'])
    expect(districtStatesAt(g.k, g.state, { district: 'tw_rust', block: 'tw_yard' }).map((s) => s.id)).toEqual(['standing:block:tw_yard'])
    // 塔下沒寫 mods
    expect(districtStatesAt(g.k, g.state, { district: 'tw_hive', block: 'tw_tower' }).map((s) => s.id)).toEqual(['standing:district:tw_hive'])
  })

  it('沒寫 mods 的世界：清單和以前一樣', () => {
    const g = mk()
    put(g, 't_check', 'tw_hive')
    expect(districtStatesAt(g.k, g.state).map((s) => s.id)).toEqual(['t_check'])
    expect(districtMods(g.k, g.state).scan).toBe(1)
  })
})

describe('M7-engine-E：合起來（2432）', () => {
  it('scan 相加：區的 −1 加臨檢 +1 是 0；倍率相乘：區的 travel_mult × 街區的', () => {
    const g = mk({ tw_hive: { scan: -1, travel_mult: 2 }, tw_market: { travel_mult: 1.5 } })
    expect(districtMods(g.k, g.state).scan).toBe(-1)
    put(g, 't_check', 'tw_hive')
    expect(districtMods(g.k, g.state).scan).toBe(0)
    expect(districtMods(g.k, g.state).travel_mult).toBe(3)
    expect(districtMods(g.k, g.state, { district: 'tw_hive' }).travel_mult).toBe(2)
  })

  it('豔名：區的 fame_mult 1.5 × 祭典 1.5', () => {
    const g = mk({ tw_hive: { fame_mult: 1.5 } })
    apply(g, [{ kind: 'fame', key: 'tw_hive', amount: 2 }])
    expect(meterOf(g.k, g.state, 'fame', 'tw_hive')).toBe(3)
    put(g, 't_fest', 'tw_hive')
    apply(g, [{ kind: 'fame', key: 'tw_hive', amount: 4 }])
    expect(meterOf(g.k, g.state, 'fame', 'tw_hive')).toBe(12)
  })
})

describe('M7-engine-E：讀者不用改（2433）', () => {
  it('豔名：別區的常駐不乘；往下不乘', () => {
    const g = mk({ tw_rust: { fame_mult: 0.5 } })
    apply(g, [{ kind: 'fame', key: 'tw_hive', amount: 2 }])
    expect(meterOf(g.k, g.state, 'fame', 'tw_hive')).toBe(2)
    apply(g, [{ kind: 'fame', key: 'tw_rust', amount: 4 }])
    expect(meterOf(g.k, g.state, 'fame', 'tw_rust')).toBe(2)
    apply(g, [{ kind: 'fame', key: 'tw_rust', amount: -1 }])
    expect(meterOf(g.k, g.state, 'fame', 'tw_rust')).toBe(1)
  })

  it('事件權重：街區的 categories 白天 ×2；when night 那一筆只在夜裡（黃金時段與深夜）再乘；ids 對上的乘', () => {
    const mods = { tw_market: { events: [{ categories: ['opportunity'], mult: 2 }, { when: 'night', categories: ['opportunity'], mult: 1.5 }, { ids: ['ev_tw_scene'], mult: 3 }] } }
    for (const [hour, factor] of [[12, 2], [21, 3]] as const) {
      const g0 = mk({}, { hour })
      const g = mk(mods, { hour })
      const street = g.k.content.get('event', 'ev_tw_street') as never
      const scene = g.k.content.get('event', 'ev_tw_scene') as never
      expect(eventWeight(g0.k, g0.state, street)).toBeGreaterThan(0)
      expect(eventWeight(g.k, g.state, street)).toBeCloseTo(eventWeight(g0.k, g0.state, street) * factor, 9)
      expect(eventWeight(g.k, g.state, scene)).toBeCloseTo(eventWeight(g0.k, g0.state, scene) * 3, 9)
    }
  })

  it('事件權重：走到別塊街區就不乘那一塊的', () => {
    const mods = { tw_market: { events: [{ categories: ['opportunity'], mult: 2 }] } }
    const g0 = mk({}, { at: ['tw_tower', 'E1'] })
    const g = mk(mods, { at: ['tw_tower', 'E1'] })
    const street = g.k.content.get('event', 'ev_tw_street') as never
    expect(eventWeight(g.k, g.state, street)).toBe(eventWeight(g0.k, g0.state, street))
  })

  it('檢定：鏽帶的 checks（tags hack）−2；來源 district、名字「區域狀態：鏽帶（常駐）」；沒帶 hack 的檢定不算', () => {
    const g = mk({ tw_rust: { checks: [{ tags: ['hack'], amount: -2 }] } }, { at: ['tw_yard', 'E1'] })
    const pc = g.state.pc!
    const hack = checkParts(g.k.stats, g.state, pc, { attr: 'intellect', skill: 'interface', tags: ['explore', 'hack'] })
    expect(hack).toContainEqual({ label: '區域狀態：鏽帶（常駐）', value: -2, source: 'district' })
    const plain = checkParts(g.k.stats, g.state, pc, { attr: 'intellect', skill: 'interface', tags: ['explore'] })
    expect(plain.some((p) => p.source === 'district')).toBe(false)
    // 回到蜂巢就不算
    const h = mk({ tw_rust: { checks: [{ tags: ['hack'], amount: -2 }] } })
    expect(checkParts(h.k.stats, h.state, h.state.pc!, { attr: 'intellect', skill: 'interface', tags: ['hack'] }).some((p) => p.source === 'district')).toBe(false)
  })

  it('閘門的掃描：站所在街區的 scan 2；區的 scan −1 加臨檢 +1 不掃', () => {
    const go = (g: G) => board(g.k, g.state, { line: 'tw_metro', pay: 'cred' })
    const g = mk({ tw_market: { scan: 2 } }, { at: ['tw_market', 'F3'] })
    expect(launchOf(go(g))).toMatchObject({ kind: 'scan', setup: { strength: 2 } })
    const h = mk({ tw_hive: { scan: -1 } }, { at: ['tw_market', 'F3'] })
    put(h, 't_check', 'tw_hive')
    expect(launchOf(go(h))).toBeUndefined()
  })

  it('物價：街區的 trade 在報價多一步「區域狀態：市場（常駐）」；和火拼合成一步、倍率相乘', () => {
    const g0 = mk()
    const before = quote(g0.k, g0.state, 's_tw_stall', 'i_tw_pistol', 'buy')
    const g = mk({ tw_market: { trade: { weapon: 1.3 } } })
    const q = quote(g.k, g.state, 's_tw_stall', 'i_tw_pistol', 'buy')
    expect(q.steps.find((s) => s.id === 'district_state')).toMatchObject({ name: '區域狀態：市場（常駐）', mult: 1.3 })
    expect(q.price).toBeGreaterThan(before.price)
    put(g, 't_war', 'tw_hive')
    const both = quote(g.k, g.state, 's_tw_stall', 'i_tw_pistol', 'buy').steps.find((s) => s.id === 'district_state')
    expect(both?.name).toBe('區域狀態：市場（常駐）、火拼')
  })

  it('走一格：鏽帶 step_minutes 2 × 區的 travel_mult 1.5 ＝ 3 分鐘', () => {
    const g = mk({ tw_rust: { travel_mult: 1.5 } })
    const yard = g.k.content.get('block', 'tw_yard') as BlockEntry
    expect(walkStepMinutes(g.k, g.state, yard)).toBe(3)
    expect(walkStepMinutes(mk().k, mk().state, yard)).toBe(2)
  })

  it('直播：開播前的 district_mult 乘主角所在街區的 live_audience', () => {
    const g = mk({ tw_market: { live_audience: 0.5 } })
    expect(livePreview(g.k, g.state).district_mult).toBe(0.5)
    expect(livePreview(mk().k, mk().state).district_mult).toBe(1)
  })
})

describe('M7-engine-E：不列的（2434）', () => {
  it('條件 district_state、區資訊、城市地圖、{{district_state}}、音樂情境都沒有常駐的項目', () => {
    const g = mk({ tw_hive: { scan: -1 }, tw_market: { travel_mult: 1.5 } })
    expect(districtStatesAt(g.k, g.state)).toHaveLength(2)
    expect(districtStates(g.k, g.state)).toEqual([])
    expect(g.k.conditions.test({ kind: 'district_state' }, { state: g.state, stats: g.k.stats, timeRules: g.k.timeRules })).toBe(false)
    expect(districtStateView(g.k, g.state).rows).toEqual([])
    expect(cityStateView(g.k, g.state).every((d) => d.rows.length === 0)).toBe(true)
    expect(districtStateText(g.k, g.state)).toBe('')
    expect(musicContextOf(g.k, g.state).district_states).toEqual([])
    put(g, 't_check', 'tw_hive')
    expect(districtStates(g.k, g.state).map((s) => s.id)).toEqual(['t_check'])
    expect(musicContextOf(g.k, g.state).district_states).toEqual(['t_check'])
  })
})

describe('M7-engine-E：欄位表（2435）', { tags: ['code'] }, () => {
  const tableOf = (kind: string) => FIELD_TABLES[kind] as unknown as { properties: Record<string, { properties?: Record<string, unknown> }>; examples: Rec[] }

  it('district.json、block.json 有 mods；街區的沒有 fame_mult；鍵和 standingModKeys 一樣', () => {
    expect(Object.keys(tableOf('district').properties.mods!.properties!).sort()).toEqual([...standingModKeys('district')].sort())
    expect(Object.keys(tableOf('block').properties.mods!.properties!).sort()).toEqual([...standingModKeys('block')].sort())
  })

  it('完整的例子寫了 mods，而且過得了常駐修正的檢查', () => {
    for (const kind of ['district', 'block'] as const) {
      const mods = tableOf(kind).examples[1]!.mods
      expect(mods).toBeDefined()
      expect(standingModsProblems(mods, kind)).toEqual([])
    }
  })
})
