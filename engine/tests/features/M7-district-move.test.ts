// 驗收測試：dev/work/M7-district-move.md（cpp-feature）。區域狀態接到移動：封橋（硬闖、付錢）、移動時間的倍率、不能開車與叫車、停電時接入艙不能用。
// 規格：DOWNTIME 6.2 節（封鎖、戒嚴、沙暴、抗議、斷電）；DISTRICTS 1.2 節；dev/adr/0025；不變式 1509～1511。
// 假世界的橋：閘門 tw_gate（kind bridge，屬於蜂巢 tw_hive）；塔下 E2 通往它、院子（鏽帶 tw_rust）E1 也通往它，所以兩區的橋都是它。
// 內容用測試自帶的最小假資料（weight 不寫＝不會被每週隨機抽到）；狀態用核心的變更 district.add 直接加上去（每一筆從現在起 72 小時）。
// 做完搬到 engine/tests/features/M7-district-move.test.ts（import 的相對路徑不變）。

import { describe, expect, it } from 'vitest'
import type { ContentPack, GameState, Kernel, ReportDraft } from '../../src'
import { toMinutes } from '../../src'
import { arrive, bridgeClosed, forceBridge, payBridge, worldOf, worldView } from '../../src/features/world'
import { stepMinutes } from '../../src/features/world'
import { taxiBlock, taxiQuote } from '../../src/features/transit'
import { driveBlock } from '../../src/features/vehicles'
import { diveOptions } from '../../src/features/dive'
import { CITY_PC, STRONG_PC, makeWorldGame, walkTo } from '../../src/testkit'

type Rec = Record<string, unknown>
const ST = (id: string, name: string, more: Rec): Rec => ({ id, name, text: `${name}的一句話。`, days: [1, 5], ...more })
const STATES: ContentPack = {
  id: 'ds_move',
  content: {
    district_state: [
      ST('t_block', '封鎖', { bridges: { close: 1, dc: 16, fee: [50, 200] } }),
      ST('t_law', '戒嚴', { bridges: { close: 'all' } }),
      ST('t_martial', '戒嚴（不收錢）', { bridges: { close: 'all', dc: 20, fee: null } }),
      ST('t_law_open', '戒嚴（開南門）', { bridges: { close: 'all', open: ['tw_gate'] } }),
      ST('t_easy', '鬆的封鎖', { bridges: { close: 1, dc: 5, fee: [0, 0] } }),
      ST('t_storm', '沙暴', { travel_mult: 2 }),
      ST('t_protest', '抗議', { no_drive: true }),
      ST('t_dark', '斷電', { power_out: true }),
    ] as never,
  },
}

type G = ReturnType<typeof makeWorldGame>['game']
const mk = (o: { pc?: Rec; block?: string; at?: string } = {}): G => {
  const { game } = makeWorldGame({ content: [STATES], pc: (o.pc ?? CITY_PC) as never, patch: { money: { cred: 1000, cash: 300 } } })
  game.commit(arrive(game.k, game.state, o.block ?? 'tw_tower', o.at ?? 'E1'))
  return game
}
const put = (g: { k: Kernel; state: GameState }, state: string, district: string, o: { hours?: number; blocks?: string[] } = {}): void => {
  const from = toMinutes(g.state.time)
  g.k.changes.applyAll(g.state, [{ op: 'district.add', inst: { state, district, from, until: from + (o.hours ?? 72) * 60, source: 'test', ...(o.blocks ? { blocks: o.blocks } : {}) } }])
}
const commitAll = (g: G, drafts: ReportDraft[]): void => { for (const d of drafts) g.commit(d) }

describe('M7-district-move：封橋（1509）', () => {
  it('bridgeClosed：沒有狀態是 null；一區的封鎖封住它的橋（橋屬於這一區，或這一區的街區有出口通往它）', () => {
    const g = mk()
    expect(bridgeClosed(g.k, g.state, 'tw_gate')).toBeNull()
    put(g, 't_block', 'tw_rust')
    expect(bridgeClosed(g.k, g.state, 'tw_gate')).toMatchObject({ id: 't_block', name: '封鎖' })
    const h = mk()
    put(h, 't_block', 'tw_hive')
    expect(bridgeClosed(h.k, h.state, 'tw_gate')?.id).toBe('t_block')
  })

  it('close all 封住全部、open 寫的那幾座照開；限定街區（blocks）的封鎖只封那幾座', () => {
    const g = mk()
    put(g, 't_law_open', 'tw_hive')
    expect(bridgeClosed(g.k, g.state, 'tw_gate')).toBeNull()
    put(g, 't_law', 'tw_hive')
    expect(bridgeClosed(g.k, g.state, 'tw_gate')?.id).toBe('t_law')
    const h = mk()
    put(h, 't_block', 'tw_hive', { blocks: ['tw_market'] })
    expect(bridgeClosed(h.k, h.state, 'tw_gate')).toBeNull()
    put(h, 't_block', 'tw_hive', { blocks: ['tw_gate'] })
    expect(bridgeClosed(h.k, h.state, 'tw_gate')?.id).toBe('t_block')
  })

  it('走上通往封住的橋的出口：不換街區，人停在出口上，報告的摘要寫「<狀態>：<橋名>封住了」', () => {
    const g = mk()
    put(g, 't_block', 'tw_hive')
    const reps = walkTo(g as never, 'E2')
    expect(g.state.location.block).toBe('tw_tower')
    expect(reps.map((r) => r.outcome.summary).join('')).toContain('封鎖：閘門封住了')
    const h = mk()
    walkTo(h as never, 'E2')
    expect(h.state.location.block).toBe('tw_gate')
  })

  it('worldView 的出口帶 closed：原因、狀態、DC（沒寫是 16）、付錢的價（在 fee 範圍裡、同一筆狀態固定）', () => {
    const g = mk()
    expect(worldView(g.k, g.state).exits.find((x) => x.marker === 'E2')?.closed).toBeNull()
    put(g, 't_block', 'tw_hive')
    const c = worldView(g.k, g.state).exits.find((x) => x.marker === 'E2')!.closed!
    expect(c).toMatchObject({ reason: '封鎖：閘門封住了。', state: 't_block', dc: 16 })
    expect(c.fee).toBeGreaterThanOrEqual(50)
    expect(c.fee).toBeLessThanOrEqual(200)
    expect(worldView(g.k, g.state).exits.find((x) => x.marker === 'E2')!.closed!.fee).toBe(c.fee)
    const h = mk()
    put(h, 't_law', 'tw_hive')
    expect(worldView(h.k, h.state).exits.find((x) => x.marker === 'E2')!.closed).toMatchObject({ dc: 16, fee: expect.any(Number) })
  })

  it('付錢過：扣 closed.fee（帳戶），然後到橋上', () => {
    const g = mk({ at: 'E2' })
    put(g, 't_block', 'tw_hive')
    const fee = worldView(g.k, g.state).exits.find((x) => x.marker === 'E2')!.closed!.fee as number
    const cred = g.state.money.cred
    const drafts = payBridge(g.k, g.state, 'E2', 'cred')
    expect(drafts[0]!.action).toBe('world.pay')
    commitAll(g, drafts)
    expect(g.state.money.cred).toBe(cred - fee)
    expect(g.state.location.block).toBe('tw_gate')
  })

  it('付錢過：錢不夠、出口沒封都擋下（ActionBlocked）', () => {
    const g = mk({ at: 'E2' })
    expect(() => payBridge(g.k, g.state, 'E2', 'cred')).toThrow()
    put(g, 't_block', 'tw_hive')
    g.state.money.cred = 0
    expect(() => payBridge(g.k, g.state, 'E2', 'cred')).toThrow(/不夠/)
  })

  it('fee 是 null（戒嚴，使用者 2026-12-04）：closed.fee 是 null、DC 20；這一格不列付錢過、只列硬闖；payBridge 擋下「<狀態名>：這座橋不收錢，只能硬闖。」不扣錢；硬闖照 DC 20', () => {
    const g = mk({ at: 'E2', pc: STRONG_PC as Rec })
    put(g, 't_martial', 'tw_hive')
    expect(worldView(g.k, g.state).exits.find((x) => x.marker === 'E2')!.closed).toMatchObject({ state: 't_martial', dc: 20, fee: null })
    const ids = (g.gridView()?.here.uses ?? []).map((u) => u.id)
    expect(ids).toContain('world.go')
    expect(ids).toContain('world.force')
    expect(ids).not.toContain('world.pay')
    const cred = g.state.money.cred
    const cash = g.state.money.cash
    for (const pay of ['cred', 'cash'] as const) {
      try { payBridge(g.k, g.state, 'E2', pay); expect.unreachable() } catch (e) { expect((e as { reason?: string }).reason).toBe('戒嚴（不收錢）：這座橋不收錢，只能硬闖。') }
    }
    expect(g.state.money).toMatchObject({ cred, cash })
    expect(g.state.location.block).toBe('tw_tower')
    const drafts = forceBridge(g.k, g.state, 'E2', 'intimidate')
    expect(drafts[0]!.timeline[0]!.data).toMatchObject({ dc: 20, state: 't_martial' })
    // 有收錢的封鎖照舊列付錢過
    const h = mk({ at: 'E2' })
    put(h, 't_block', 'tw_hive')
    expect((h.gridView()?.here.uses ?? []).map((u) => u.id)).toContain('world.pay')
  })

  it('硬闖：威嚇或交涉對 DC；第一份報告 world.force 的 timeline 帶擲骰；過了才到橋上', () => {
    for (const skill of ['intimidate', 'negotiate'] as const) {
      const g = mk({ at: 'E2', pc: STRONG_PC as Rec })
      put(g, 't_block', 'tw_hive')
      const drafts = forceBridge(g.k, g.state, 'E2', skill)
      expect(drafts[0]!.action).toBe('world.force')
      const data = drafts[0]!.timeline[0]!.data as Rec
      expect(data).toMatchObject({ bridge: 'tw_gate', state: 't_block', dc: 16, skill })
      const passed = data.degree === 'success' || data.degree === 'critical'
      expect(drafts).toHaveLength(passed ? 2 : 1)
      commitAll(g, drafts)
      expect(g.state.location.block).toBe(passed ? 'tw_gate' : 'tw_tower')
    }
  })

  it('硬闖：出口沒封、不是威嚇或交涉都擋下', () => {
    const g = mk({ at: 'E2' })
    expect(() => forceBridge(g.k, g.state, 'E2', 'intimidate')).toThrow()
    put(g, 't_easy', 'tw_hive')
    expect(() => forceBridge(g.k, g.state, 'E2', 'stealth' as never)).toThrow()
  })
})

describe('M7-district-move：移動時間與禁止開車（1510）', () => {
  it('走一格的時間乘那一塊街區所在的區的 travel_mult（向上取整）', () => {
    const g = mk({ block: 'tw_market', at: 'E1' })
    put(g, 't_storm', 'tw_hive')
    const t0 = toMinutes(g.state.time)
    const s0 = worldOf(g.state).steps
    walkTo(g as never, [6, 3])
    const steps = worldOf(g.state).steps - s0
    expect(steps).toBeGreaterThan(0)
    const per = stepMinutes(g.k, g.k.content.get('block', 'tw_market') as never)
    expect(toMinutes(g.state.time) - t0).toBe(steps * Math.ceil(per * 2))
  })

  it('計程車的分鐘數乘出發那一區的 travel_mult（向上取整）', () => {
    const g = mk()
    const base = taxiQuote(g.k, g.state, 'tw_yard:F1')!.minutes
    put(g, 't_storm', 'tw_hive')
    expect(taxiQuote(g.k, g.state, 'tw_yard:F1')!.minutes).toBe(Math.ceil(base * 2))
  })

  it('no_drive：出發地或目的地在那一區，叫計程車與開車都擋下，原因是「<狀態>：<一句話>」（排在有沒有車、去沒去過之前）', () => {
    const g = mk()
    put(g, 't_protest', 'tw_hive')
    expect(taxiBlock(g.k, g.state, 'tw_yard:F1')).toBe('抗議：抗議的一句話。')
    expect(driveBlock(g.k, g.state, 'tw_yard')).toBe('抗議：抗議的一句話。')
    const h = mk()
    put(h, 't_protest', 'tw_rust')
    expect(taxiBlock(h.k, h.state, 'tw_yard:F1')).toBe('抗議：抗議的一句話。')
    expect(driveBlock(h.k, h.state, 'tw_yard')).toBe('抗議：抗議的一句話。')
  })
})

describe('M7-district-move：停電（1511）', () => {
  it('power_out 的區：潛艙店的接入艙不能用，原因「<狀態>：接入艙沒電。」', () => {
    const g = mk({ block: 'tw_tower', at: 'F3' })
    expect(diveOptions(g.k, g.state).blocks.join('')).not.toContain('接入艙沒電')
    put(g, 't_dark', 'tw_hive')
    expect(diveOptions(g.k, g.state).blocks).toContain('斷電：接入艙沒電。')
    expect(diveOptions(g.k, g.state).ok).toBe(false)
  })
})
