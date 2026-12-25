// 驗收測試：dev/work/M7-district-economy.md（cpp-feature）。區域狀態接到交易（物價、店開不開、店的畫面）、打工（時薪）、二手義體的惡意韌體、診所的清除費。
// 規格：DOWNTIME 6.2、6.3 節；TRADE 4.2 節；dev/adr/0025；不變式 1503～1505。核心的查詢在 engine/src/core/rules/district.ts（districtPriceMults、districtShopClosed、districtMods、districtStateView）。
// 內容用測試自帶的最小假資料（七種狀態，weight 不寫＝不會被每週隨機抽到）；狀態用核心的變更 district.add 直接加上去（每一筆從現在起 72 小時）。
// 做完搬到 engine/tests/features/M7-district-economy.test.ts（import 的相對路徑不變）。

import { describe, expect, it } from 'vitest'
import type { ContentPack, Effect, GameState, Kernel, ReportDraft } from '../../src'
import { districtStateView, effectCtx, toMinutes } from '../../src'
import { arrive, worldView } from '../../src/features/world'
import { buyBlock, facilityShut, quote, shopBlock, shopView } from '../../src/features/trade'
import { hourlyWage } from '../../src/features/work'
import { cyberRules, usedMalwareChance } from '../../src/features/cyberware'
import { cleanQuote } from '../../src/features/malware'
import { BODY_DISTRICT, makeBodyGame, makeWorldGame, passTime, testWorld } from '../../src/testkit'

type Rec = Record<string, unknown>
const ST = (id: string, name: string, more: Rec): Rec => ({ id, name, text: `${name}的一句話。`, days: [1, 5], ...more })
const STATES: ContentPack = {
  id: 'ds_economy',
  content: {
    district_state: [
      ST('t_war', '火拼', { trade: { weapon: 1.3 }, work_mult: 0.8 }),
      ST('t_short', '斷貨', { trade: { weapon: 1.5 } }),
      ST('t_dump', '拋售', { goods: [{ mult: 0.5, tags: ['medical'] }] }),
      ST('t_shut', '封店', { shops: [{ close: 1 }] }),
      ST('t_bm', '掃蕩', { shops: [{ close: 1, types: ['black_market'] }] }),
      ST('t_protest', '抗議', { vars: { faction: [{ id: 'f_corp' }, { id: 'f_gang' }] }, shops: [{ close: 1, faction: '$faction' }] }),
      ST('t_fest', '祭典', { work_mult: 1.2 }),
      ST('t_worm', '蠕蟲潮', { malware_mult: 2, clean_fee: 1.5 }),
      ST('t_storm', '大蠕蟲潮', { malware_mult: 10 }),
    ] as never,
  },
}

type G = ReturnType<typeof makeWorldGame>['game']
/** 假世界加上這幾種狀態；站在市場（蜂巢）的西口。 */
const mk = (world?: ContentPack): G => {
  const { game } = makeWorldGame({ content: [STATES], ...(world ? { world } : {}) })
  game.commit(arrive(game.k, game.state, 'tw_market', 'E1'))
  return game
}
/** 加一筆區域狀態：從現在起 hours 小時（核心的變更，不經效果）。 */
const put = (g: { k: Kernel; state: GameState }, state: string, district: string, o: { hours?: number; vars?: Record<string, string>; blocks?: string[] } = {}): void => {
  const from = toMinutes(g.state.time)
  g.k.changes.applyAll(g.state, [{ op: 'district.add', inst: { state, district, from, until: from + (o.hours ?? 72) * 60, source: 'test', ...(o.vars ? { vars: o.vars } : {}), ...(o.blocks ? { blocks: o.blocks } : {}) } }])
}
const stepOf = (q: ReturnType<typeof quote>, id: string) => q.steps.find((s) => s.id === id)

describe('M7-district-economy：交易的報價（1503）', () => {
  it('沒有區域狀態：報價和以前一樣、沒有 district_state 這一步', () => {
    const g = mk()
    for (const side of ['buy', 'sell'] as const) expect(quote(g.k, g.state, 's_tw_stall', 'i_tw_pistol', side).steps.map((s) => s.id)).not.toContain('district_state')
  })

  it('買：類別的行情之後多一步「區域狀態：火拼」×1.3；值是上一步的值 × 1.3 四捨五入；後面的步驟照舊接著算', () => {
    const g = mk()
    const before = quote(g.k, g.state, 's_tw_stall', 'i_tw_pistol', 'buy')
    put(g, 't_war', 'tw_hive')
    const q = quote(g.k, g.state, 's_tw_stall', 'i_tw_pistol', 'buy')
    const ids = q.steps.map((s) => s.id)
    const i = ids.indexOf('district_state' as never)
    expect(i).toBeGreaterThan(0)
    expect(ids[i - 1]).toBe('category')
    expect(q.steps[i]).toMatchObject({ name: '區域狀態：火拼', mult: 1.3 })
    expect(q.steps[i]!.value).toBe(Math.round(q.steps[i - 1]!.value * 1.3))
    expect(q.price).toBeGreaterThan(before.price)
    // 其餘步驟的 id 與順序不變（只多一步）
    expect(ids.filter((x) => x !== 'district_state')).toEqual(before.steps.map((s) => s.id))
  })

  it('賣：同樣在類別的行情之後多一步，倍率一樣', () => {
    const g = mk()
    put(g, 't_war', 'tw_hive')
    const q = quote(g.k, g.state, 's_tw_stall', 'i_tw_pistol', 'sell')
    const ids = q.steps.map((s) => s.id)
    expect(ids[ids.indexOf('district_state' as never) - 1]).toBe('category')
    expect(stepOf(q, 'district_state')).toMatchObject({ mult: 1.3 })
  })

  it('兩個狀態都對上：合成一步，倍率相乘、名字列兩個', () => {
    const g = mk()
    put(g, 't_war', 'tw_hive')
    put(g, 't_short', 'tw_hive')
    const s = stepOf(quote(g.k, g.state, 's_tw_stall', 'i_tw_pistol', 'buy'), 'district_state')!
    expect(s.mult).toBeCloseTo(1.95, 6)
    expect(s.name).toMatch(/^區域狀態：/)
    expect(s.name).toContain('火拼')
    expect(s.name).toContain('斷貨')
  })

  it('goods 的條件（標籤 medical）：急救包 ×0.5，手槍沒有這一步', () => {
    const g = mk()
    put(g, 't_dump', 'tw_hive')
    expect(stepOf(quote(g.k, g.state, 's_tw_stall', 'i_tw_medkit', 'buy'), 'district_state')).toMatchObject({ name: '區域狀態：拋售', mult: 0.5 })
    expect(stepOf(quote(g.k, g.state, 's_tw_stall', 'i_tw_pistol', 'buy'), 'district_state')).toBeUndefined()
  })

  it('別區的狀態、限定在別的街區的狀態不算（店在市場）', () => {
    const g = mk()
    put(g, 't_war', 'tw_rust')
    put(g, 't_short', 'tw_hive', { blocks: ['tw_tower'] })
    expect(stepOf(quote(g.k, g.state, 's_tw_stall', 'i_tw_pistol', 'buy'), 'district_state')).toBeUndefined()
    put(g, 't_war', 'tw_hive', { blocks: ['tw_market'] })
    expect(stepOf(quote(g.k, g.state, 's_tw_stall', 'i_tw_pistol', 'buy'), 'district_state')).toMatchObject({ mult: 1.3 })
  })

  it('行情與區域狀態合起來仍夾在 market_min～market_max：蜂巢武器行情 2、斷貨 ×1.5 → 合起來 2.5，這一步是 2.5 ÷ 2 = 1.25', () => {
    const w = testWorld()
    const hive = (w.content.district as unknown as Rec[]).find((d) => d.id === 'tw_hive')!
    hive.market = { weapon: 2 }
    const g = mk(w)
    put(g, 't_short', 'tw_hive')
    const q = quote(g.k, g.state, 's_tw_stall', 'i_tw_pistol', 'buy')
    expect(stepOf(q, 'category')!.mult).toBe(2)
    expect(stepOf(q, 'district_state')!.mult).toBe(1.25)
  })
})

describe('M7-district-economy：店關門與店的畫面（1504）', () => {
  const SHUT = '封店：市場的商行今天沒開門。'

  it('shops 對上這間店（close 1）：shopBlock、buyBlock、畫面的 closed 都是「<狀態>：<店名>今天沒開門。」', () => {
    const g = mk()
    expect(shopBlock(g.k, g.state, 's_tw_stall')).toBeNull()
    put(g, 't_shut', 'tw_hive')
    expect(shopBlock(g.k, g.state, 's_tw_stall')).toBe(SHUT)
    expect(buyBlock(g.k, g.state, 's_tw_stall', 'i_tw_pistol', 1)).toBe(SHUT)
    expect(shopView(g.k, g.state, 's_tw_stall').closed).toBe(SHUT)
  })

  it('districtShut、facilityShut 只說區域狀態那一句：打烊、被趕出來、沒有店的設施都不算（v0.1.4 L2 指路）', () => {
    const g = mk()
    const stall = g.k.content.get('shop', 's_tw_stall') as never as { block: string; facility: string }
    const where = () => facilityShut(g.k, g.state, stall.block, stall.facility)
    g.k.changes.applyAll(g.state, [{ op: 'meter', kind: 'hostility', key: 'f_corp', set: 90 }])
    expect(shopBlock(g.k, g.state, 's_tw_stall')).not.toBeNull()
    expect(where()).toBeNull()
    put(g, 't_shut', 'tw_hive')
    expect(where()).toBe(SHUT)
    expect(facilityShut(g.k, g.state, stall.block, '沒有這個')).toBeNull()
    // 進門問的掛點（world.enter_facility；fix-v016 L9 ③）回同一句，world 的設施清單也講它
    const answers = (facility: string) => g.k.hooks.run('world.enter_facility', { state: g.state, block: stall.block, facility }).map((h) => h.result).filter(Boolean)
    expect(answers(stall.facility)).toEqual([SHUT])
    expect(answers('沒有這個')).toEqual([])
    expect(worldView(g.k, g.state).facilities.find((f) => f.marker === stall.facility)!.reason).toBe(SHUT)
  })

  it('types 只關那一種設施的店（黑市）：市場的商行（fac_shop）照開', () => {
    const g = mk()
    put(g, 't_bm', 'tw_hive')
    expect(shopBlock(g.k, g.state, 's_tw_stall')).toBeNull()
  })

  it('抗議 $faction：後台勢力是被抗議的那一家才關（名字帶勢力的短名）', () => {
    const g = mk()
    put(g, 't_protest', 'tw_hive', { vars: { faction: 'f_gang' } })
    expect(shopBlock(g.k, g.state, 's_tw_stall')).toBeNull()
    put(g, 't_protest', 'tw_hive', { vars: { faction: 'f_corp' } })
    expect(shopBlock(g.k, g.state, 's_tw_stall')).toBe('抗議（緋櫻）：市場的商行今天沒開門。')
  })

  it('狀態結束之後照開', () => {
    const g = mk()
    put(g, 't_shut', 'tw_hive', { hours: 1 })
    passTime(g, 61)
    expect(shopBlock(g.k, g.state, 's_tw_stall')).toBeNull()
  })

  it('shopView.districtStates：店所在那一區的 districtStateView 的每一列（沒有狀態是空陣列）', () => {
    const g = mk()
    expect(shopView(g.k, g.state, 's_tw_stall').districtStates).toEqual([])
    put(g, 't_war', 'tw_hive')
    put(g, 't_fest', 'tw_rust')
    const rows = shopView(g.k, g.state, 's_tw_stall').districtStates
    expect(rows).toEqual(districtStateView(g.k, g.state, 'tw_hive').rows)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ id: 't_war', name: '火拼', leftText: '剩 3 天' })
  })
})

describe('M7-district-economy：打工、二手義體、清除費（1505）', () => {
  it('時薪乘主角所在的地方的 work_mult，四捨五入成整數', () => {
    const g = mk()
    g.commit(arrive(g.k, g.state, 'tw_market', 'F2'))
    const job = g.k.content.get('job', 'j_tw_porter') as never
    const base = hourlyWage(g.k, g.state, job)
    expect(base).toBeGreaterThan(0)
    put(g, 't_war', 'tw_hive')
    expect(hourlyWage(g.k, g.state, job)).toBe(Math.round(base * 0.8))
    put(g, 't_fest', 'tw_hive')
    expect(hourlyWage(g.k, g.state, job)).toBe(Math.round(base * 0.8 * 1.2))
  })

  it('別區的狀態不改時薪', () => {
    const g = mk()
    g.commit(arrive(g.k, g.state, 'tw_market', 'F2'))
    const job = g.k.content.get('job', 'j_tw_porter') as never
    const base = hourlyWage(g.k, g.state, job)
    put(g, 't_war', 'tw_rust')
    expect(hourlyWage(g.k, g.state, job)).toBe(base)
  })

  it('二手義體種下惡意韌體的機率：規則表的 used_malware × 主角所在的地方的 malware_mult，最多 1', () => {
    const g = mk()
    const base = cyberRules(g.k).used_malware
    expect(usedMalwareChance(g.k, g.state)).toBeCloseTo(base, 9)
    put(g, 't_worm', 'tw_hive')
    expect(usedMalwareChance(g.k, g.state)).toBeCloseTo(Math.min(1, base * 2), 9)
    put(g, 't_storm', 'tw_hive')
    expect(usedMalwareChance(g.k, g.state)).toBe(1)
  })

  it('診所清除的價錢乘診所所在那一區的 clean_fee（四捨五入）', () => {
    const { game: g } = makeBodyGame({ content: [STATES] })
    const ctx = effectCtx(g.k, g.state, { source: 'builtin', actor: 'pc' })
    const fx: Effect[] = [{ kind: 'malware', id: 'mw_tw_worm' }]
    expect(g.k.effects.validate(fx, ctx)).toEqual([])
    const res = g.k.effects.resolve(fx, ctx)
    g.commit({ kind: 'system', action: 'test.plant', location: {}, party: [], timeline: [], changes: res.changes, outcome: { result: 'ok', summary: '種下。' } } as ReportDraft)
    const opts = { actor: 'pc', id: 'mw_tw_worm', via: 'clinic' as const }
    const base = cleanQuote(g.k, g.state, opts)!.price
    expect(base).toBeGreaterThan(0)
    put(g, 't_worm', BODY_DISTRICT)
    expect(cleanQuote(g.k, g.state, opts)!.price).toBe(Math.round(base * 1.5))
  })
})
