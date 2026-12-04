// 驗收測試（pending）：dev/work/M7-gaps-feature.md（cpp-feature）。M6 留下的雜項・功能那一半：
//   1 標記的 name、used、kind（sites、netrun 的 MarkerView）  2 sites.loot、sites.rest 的 auto  3 questMarkers 只問街區時帶設施上的任務點（at 是 F 格）
//   4 大修的逐件價 Filled.price  5 永晝園散場的結算資料（max_layer、sink、got、lost）  6 機甲部位的 hint.desc（hull.parts）
//   7 器靈：每回合第一次換彈不花行動點  8 自訂難度的公關點偏移（rules.prOffset）
// 規格：dev/work/M7-gaps-feature.md「要做的」與「驗收條件」；ITEMS 14.2；CRAFTING 15.5、15.7；CYBERSPACE 8.9；BALANCE 7.2、7.3；dev/adr/0023 P4；
//       dev/adr/0024 文末「實作補記：M7-gaps-core」（核心給的 GridUse.auto、BattleHull.parts、SaveRules.prOffset）。
// 寫的人：cpp-architect（M7-gaps-core 第 5 項）。開工時把這個檔搬到 engine/tests/features/M7-gaps-feature.test.ts，必須全部通過。
// 跑法（搬之前）：npx vitest run --config vitest.pending.config.ts M7-gaps-feature
//
// 讀法（照這幾條寫的測試；工單的字面沒寫死的地方）：
// - 「報告的 data」：Report 沒有 data 欄位。這裡讀的是報告裡 tag 等於報告 action 的那一拍 timeline 的 data（evergleam 的 draftOf 本來就放一拍 tag 是 action 的）。
// - 「lines 接三句」：evergleam 的報告把 lines 放在 narration.results、summary 是 lines 接起來的；這裡看 summary。
// - 永晝園「走到第 3 層後用出口鈴離開」：預設只有層 1、2 有出口鈴，這裡用測試世界的規則表把 bells 改成 [1, 2, 3]（m6World() 改了再給）。
// - 戰敗的那一場：把我方全部 setOut('down')（測試直接改戰鬥的工作副本），之後照一般的流程結算、回應戰敗事件、接受戰敗。
//   丟掉的東西：測試先用一份 netrun.* 的報告把一件東西放進背包、記成這一趟的 goal 戰利品（netrun 戰敗時 goal 一定丟）。
// - sink 的 from：按「推開園門」（evergleam.enter）之前的沉溺（進場的那一刻；netrun.enter 的 +5 之後才算在這一趟裡）。
// - 器靈的換彈：用 combat 的換彈（行動 id reload；TEST_COMBAT 的換彈是 test.reload，沒有 reload 這個標籤）。actionTags 本來就帶行動的 id，
//   所以 costTags 回 ['reload'] 之前 tags 裡也已經有 reload；costTags 是函式（BattleActionDef.costTags(view, unit, input)），不是陣列。
// 讀不出來、沒寫成測試的條件：
// - 「介面不必再逐一問每個設施」「M7-gaps-ui 會改成直接讀視圖」：介面那一張的事。
// - 「預設表的 custom: 0 留著、註解寫明」：讀程式的事。
// - 「存檔多出來的欄位在 readEvergleam 裡夾值」：只寫了「沒有 sink0 不會崩」那一條（壞的值怎麼夾由寫的人照 readEvergleam 的慣例決定）。
// 注意（不是這個檔的條件，但搬進主套件後要一起改的既有測試）：
// - tests/features/M6-fix-views.test.ts「markersOfSheet」那一條用 toEqual 比整個標記：多了 used、kind（看過的還有 name）之後要跟著改。
// - tests/features/M6-areas.test.ts「藏貨 L」那幾條用 toEqual 比 sites.loot 的用途：多了 auto: true 之後要跟著改。

import { describe, expect, it } from 'vitest'
import type { BattleRun, BattleUnit, Change, ContentPack, Feature, ItemStack, MarkerDef, Report, ReportDraft } from '../../src'
import { BattleRun as Run, battleOptions, beginTurn, clone, gridHere, gridView, performAction, sanitizeRules, setupBattle, toMinutes } from '../../src'
import { billsFeature } from '../../src/features/bills'
import { combatFeature } from '../../src/features/combat'
import { hullPartPick } from '../../src/features/combat/attack'
import { acceptDefeat } from '../../src/features/defeat'
import { chooseOption, eventView } from '../../src/features/director'
import { evergleamFeature, readEvergleam } from '../../src/features/evergleam'
import { HULL_PARTS, hullPartDesc, mechFeature, overhaulQuote } from '../../src/features/mech'
import type { MechUnit } from '../../src/features/mech'
import { netrunView, readRun, useNode } from '../../src/features/netrun'
import { opinionView } from '../../src/features/opinion'
import { questMarkers } from '../../src/features/quest'
import { areaView, sitesFeature } from '../../src/features/sites'
import {
  M6_BLOCKS, M6_CHUTE, M6_SETUPS, METER_CONTENT, OPINION_SETUPS, TEST_COMBAT, clearNetLayer, doStep6, enemyUnit, makeGame, meterFeature, m6World, playOut, standAt, testMeter, walkNet,
} from '../../src/testkit'
import type { Game } from '../../src/shell/game'
import { arena, duel, foe, one, raw } from '../helpers/battle'

type Rec = Record<string, any>
type Cell = [number, number]

const sys = (changes: Change[], action = 'test.step'): ReportDraft => ({ kind: 'system', action, location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' } })
const cellsHere = (g: Game): MarkerDef[] => gridHere(g.k, g.state)!.sheet.def.cells ?? []
const legendKind = (g: Game, mark: string): string => {
  const sheet = gridHere(g.k, g.state)!.sheet
  return sheet.kindAt(...(cellsHere(g).find((m) => m.mark === mark)!.at as Cell))
}

// ===================================================================================================================
// 1、2：標記的 name、used、kind；sites.loot、sites.rest 的 auto
// ===================================================================================================================

/** 垃圾滑道（M6 測試世界的區域）：從巷子的 F2 走進去，站在第 1 層的入口。 */
function inChute(): Game {
  const { game: g } = M6_SETUPS.chute()
  standAt(g, M6_BLOCKS.alley, 'F2')
  g.commit(sitesFeature.useHere(g.k, g.state, `sites.area:${M6_CHUTE}`))
  return g
}
const markerAt = (g: Game, at: Cell): MarkerDef => cellsHere(g).find((m) => m.at[0] === at[0] && m.at[1] === at[1])!

describe('1：sites 的標記帶 name、used、kind', () => {
  it('看過的標記：name 是格子定義的名字、kind 是圖例的種類、used 照這一層的格子狀態；翻過的藏貨 used: true', async () => {
    const g = inChute()
    // 第 1 層的藏貨 L（版面每次進場會洗過，位置照格子定義找）
    const lootAt = cellsHere(g).find((m) => m.mark === 'L')!.at as Cell
    await walkNet(g, lootAt)
    const before = areaView(g.k, g.state)!.markers.find((m) => m.id === markerAt(g, lootAt).id) as Rec
    expect(before).toMatchObject({ mark: 'L', name: markerAt(g, lootAt).name, used: false, kind: legendKind(g, 'L') })
    expect(before.kind).toBe('cache')
    g.commit(sitesFeature.useHere(g.k, g.state, 'sites.loot'))
    const after = areaView(g.k, g.state)!.markers.find((m) => m.id === markerAt(g, lootAt).id) as Rec
    expect(after).toMatchObject({ used: true, kind: 'cache', name: markerAt(g, lootAt).name })
    // 入口：看過、沒用過
    const entry = areaView(g.k, g.state)!.markers.find((m) => m.mark === 'E') as Rec
    expect(entry).toMatchObject({ kind: 'entry', used: false })
    expect(typeof entry.name).toBe('string')
  })

  it('沒看過的標記：只有 kind: unknown、used: false，沒有 name（不洩漏內容）', () => {
    const g = inChute()
    const hidden = areaView(g.k, g.state)!.markers.filter((m) => m.mark === 'unknown') as Rec[]
    expect(hidden.length).toBeGreaterThan(0)
    for (const m of hidden) {
      expect(m.kind).toBe('unknown')
      expect(m.used).toBe(false)
      expect('name' in m).toBe(false)
    }
  })
})

describe('2：sites.loot、sites.rest 帶 auto: true（用不了的照樣標）', () => {
  it('站上藏貨 L：sites.loot 有 auto；翻過之後灰掉了也還是 auto', async () => {
    const g = inChute()
    await walkNet(g, cellsHere(g).find((m) => m.mark === 'L')!.at as Cell)
    const loot = () => gridView(g.k, g.state)!.here.uses.find((u) => u.id === 'sites.loot')
    expect(loot()).toEqual({ id: 'sites.loot', name: '翻找', block: null, auto: true })
    g.commit(sitesFeature.useHere(g.k, g.state, 'sites.loot'))
    expect(loot()).toMatchObject({ block: '已經翻過了。', auto: true })
  })

  it('站上安全點 R：sites.rest 有 auto', async () => {
    const g = inChute()
    await walkNet(g, cellsHere(g).find((m) => m.mark === 'R')!.at as Cell)
    expect(gridView(g.k, g.state)!.here.uses.find((u) => u.id === 'sites.rest')).toEqual({ id: 'sites.rest', name: '短休', block: null, auto: true })
  })
})

describe('1：netrun 的標記帶 name、used、kind（kind 照 NET_LEGEND[mark] ?? floor）', () => {
  it('打贏的遭遇節點 used: true、kind net_foe、name 是格子定義的名字；沒看過的只有 kind unknown', async () => {
    const { game: g } = M6_SETUPS.evergleam_door({ seed: 3 })
    g.commit(evergleamFeature.useHere(g.k, g.state, 'evergleam.enter:welcome'))
    const f = cellsHere(g).find((m) => m.mark === 'f')!
    await fightNode(g, f)
    expect(playOut(g).outcome).toBe('win')
    await g.finishBattle()
    const v = netrunView(g.k, g.state)!
    const m = v.markers.find((x) => x.id === f.id) as Rec
    expect(m).toMatchObject({ mark: 'f', kind: 'net_foe', used: true, name: f.name })
    const entry = v.markers.find((x) => x.mark === 'E') as Rec
    expect(entry).toMatchObject({ kind: 'entry', used: false })
    const hidden = v.markers.filter((x) => x.mark === 'unknown') as Rec[]
    expect(hidden.length).toBeGreaterThan(0)
    for (const x of hidden) {
      expect(x).toMatchObject({ kind: 'unknown', used: false })
      expect('name' in x).toBe(false)
    }
  })
})

/** 網內：走到遭遇節點旁邊（路上撞上的戰鬥照打）、開這一場。 */
async function fightNode(g: Game, f: MarkerDef): Promise<void> {
  const here = gridHere(g.k, g.state)!
  const reach = here.sheet.reachable({ x: g.state.maps.at!.x, y: g.state.maps.at!.y })
  const spot = ([[0, -1], [1, 0], [0, 1], [-1, 0]] as const).map(([dx, dy]) => [f.at[0] + dx, f.at[1] + dy] as Cell).find((p) => reach.has(`${p[0]},${p[1]}`))
  if (!spot) throw new Error(`旁邊走不到遭遇 ${f.id}`)
  await walkNet(g, spot)
  if (!g.battle) g.commit(useNode(g.k, g.state, 'fight', f.id))
}

// ===================================================================================================================
// 3：questMarkers 只問街區時帶設施上的任務點
// ===================================================================================================================

describe('3：questMarkers 只問街區（不給 facility）時，設施上的任務點也一起回，at 是那個 F 格', () => {
  it('quest_demo 的回報點在巷弄的 F2：問街區拿得到、at 和問設施時一樣（是 F2 那一格）', async () => {
    const { game: g } = M6_SETUPS.quest_demo()
    await doStep6(g, 'quest_talk')
    const byFacility = questMarkers(g.k, g.state, { block: M6_BLOCKS.lane, facility: 'F2' }).filter((m) => m.role === 'report')
    expect(byFacility.length).toBeGreaterThan(0)
    const byBlock = questMarkers(g.k, g.state, { block: M6_BLOCKS.lane }).filter((m) => m.role === 'report')
    for (const m of byFacility) {
      const same = byBlock.find((x) => x.quest === m.quest && x.node === m.node)
      expect(same, `${m.quest}:${m.node}`).toBeDefined()
      expect(same!.at).toEqual(m.at)
    }
    // at 是街區圖上 F2 那一格
    standAt(g, M6_BLOCKS.lane, 'F2')
    const f2 = cellsHere(g).find((c) => c.id === 'F2')!
    expect(byBlock.find((x) => x.quest === byFacility[0]!.quest)!.at).toMatchObject({ x: f2.at[0], y: f2.at[1] })
    // 別的街區照舊沒有
    expect(questMarkers(g.k, g.state, { block: M6_BLOCKS.cafe }).filter((m) => m.role === 'report')).toEqual([])
  })
})

// ===================================================================================================================
// 4：大修的逐件價
// ===================================================================================================================

const GUN = { id: 'mw_gun', name: '雙聯機槍', class: 'lmg', grade: 1, dice: 4, type: 'physical', range: [1, 6], mag: 4, cover_mult: 1, traits: ['sweep'], price: 1000 }
const BLADE = { id: 'mw_blade', name: '刃臂', class: 'melee', grade: 1, dice: 4, type: 'physical', range: [1, 1], cover_mult: 0, traits: ['melee'], price: 500 }
const MUSTANG3 = { id: 'mf_mustang_3', name: '野馬', grade: 3, durability: 55, armor_bonus: 4, ap_bonus: 2, duration: '2+sync', hardpoints: [2, 3, 4], backlash: [10, 20, 30, 50], stock: ['mw_gun', 'mw_blade'], brand: 'f_alpha', frame_price: 9000, repair_coef: 0.7 }
const part = (id: string, type: string, grade: number, price: number) => ({ id, name: `${type}${grade}`, type, material: 'mech', brand: 'f_alpha', grade, price, legal: 'free', cells: 1, size: 1, state: 'new', weight: 0, stats: {} })
/** 致動器有 II 級（用得到）；電源有 II、III、IV 三件（最便宜的是 III 的 250：價錢故意不照等級排）；機械神經元只有 I 級（補不上 II 的缺）；板材 II 級兩件。 */
const PARTS = [
  part('ac_2', 'actuator', 2, 200), part('pw_2', 'power', 2, 300), part('pw_3', 'power', 3, 250), part('pw_4', 'power', 4, 400),
  part('nr_1', 'neuron', 1, 100), part('pl_2', 'plate', 2, 120), part('pl_3', 'plate', 3, 90),
]
const SCRAP = { id: 'mech_scrap_mf_mustang_3', name: '野馬殘件', desc: '一件機甲殘件。', category: 'misc', grade: 3, size: 1, legal: 'free', kind: 'mech_scrap', frame: 'mf_mustang_3', price: 1500 }
const GARAGE_RULE = { id: 'default', repair_base: [150, 500, 1600, 6000, 19000], elite_hp: [110, 130, 167, 207, 250], locked_brands: ['f_beta'] }
const GARAGE_PACK: ContentPack = {
  id: 'gaps_garage',
  content: { mech_weapon: [GUN, BLADE], mech_frame: [MUSTANG3], mech_rule: [GARAGE_RULE], part: PARTS, item: [SCRAP], facility_type: [{ id: 'fac_shop', name: '卡麥隆修車廠', mech_service: 'shop' }] } as unknown as ContentPack['content'],
}
const GARAGE_STUBS: Feature = {
  id: 'garage_stubs',
  install(k) {
    k.content.defineKind({ kind: 'facility_type', owner: 'garage_stubs', validate: () => [] })
    k.conditions.register({ kind: 'at_facility', owner: 'garage_stubs', validate: () => [], test: (c, { state }) => state.ext.test_here !== undefined && (c.types as string[]).includes(String(state.ext.test_here)) })
    k.conditions.register({ kind: 'in_roster', owner: 'garage_stubs', validate: () => [], test: () => false })
  },
}
const GARAGE_METERS = meterFeature(
  testMeter({ kind: 'hostility', owner: 'security', name: '敵對值', keyed: 'faction' }),
  testMeter({ kind: 'rep', owner: 'fixer', name: '街頭信譽', min: 0, max: 100, start: 0, keyed: 'none' }),
  testMeter({ kind: 'affinity', owner: 'roster', name: '親密度', min: -100, max: 100, start: 0, keyed: 'npc' }),
)
const BILL_PACK: ContentPack = { id: 'bills_test', content: { bill_rule: [{ id: 'default', debt_faction: 'f_alpha', debt_rate: 0.1 }] } as unknown as ContentPack['content'] }
const wrecked = (): MechUnit => ({
  id: 'm1', frame: 'mf_mustang_3', grade: 3, core: 'core_1', pilot: 'pc', where: 'carried', overhauled: false, durability_now: 0, state: 'wrecked',
  mounts: { weapons: [null, 'mw_blade'], plates: [null, null, null], aux: [null, null, null, null] }, broken: ['mw_gun'], upkeep_owed: 0, since: 0,
} as MechUnit)
function garage(inventory: ItemStack[], pack: ContentPack = GARAGE_PACK): Game {
  const { game } = makeGame({
    features: [GARAGE_STUBS, GARAGE_METERS, TEST_COMBAT, mechFeature, billsFeature], content: [METER_CONTENT, BILL_PACK, pack], seed: 11,
    pc: { skills: { mechanics: 3, sync: 3, negotiate: 3 } } as never,
    patch: { time: { day: 3, hour: 10, minute: 0 }, money: { cred: 100000, cash: 0 }, ext: { mech: { units: { m1: wrecked() }, seq: 1 }, test_here: 'fac_shop' }, inventory: clone(inventory) },
  })
  return game
}
/** 缺的那一格的參考價：種類相同、等級夠（牌子鎖的話牌子也要對）的零件裡，目錄價最便宜的；沒有就是 undefined。 */
const cheapest = (need: Rec, parts = PARTS): number | undefined => {
  const ok = parts.filter((p) => p.type === need.type && p.grade >= need.grade && (!need.brand || p.brand === need.brand)).map((p) => p.price)
  return ok.length ? Math.min(...ok) : undefined
}
const priceOf = (id: string): number | undefined => (id === SCRAP.id ? SCRAP.price : PARTS.find((p) => p.id === id)?.price)

describe('4：overhaulQuote 的每一件有 price（顯示用，總價不變）', () => {
  it('用零件的是那件零件的目錄價、用殘件的是殘件的目錄價、缺的是能補上的最便宜那件；缺而且內容裡沒有能補的不給 price', () => {
    const g = garage([{ id: 'ac_2', qty: 1 }, { id: SCRAP.id, qty: 1 }])
    const q = overhaulQuote(g.k, g.state, 'm1')!
    for (const col of [q.self, q.shop]) {
      const parts = col.parts as Rec[]
      expect(parts.map((p) => p.by)).toEqual(expect.arrayContaining(['part', 'scrap', null]))
      for (const f of parts) {
        if (f.by === 'part' || f.by === 'scrap') expect(f.price, `${f.by} ${f.id}`).toBe(priceOf(f.id))
        else if (cheapest(f.need) === undefined) expect('price' in f, `缺 ${f.need.type}`).toBe(false)
        else expect(f.price, `缺 ${f.need.type}`).toBe(cheapest(f.need))
      }
    }
    // 機械神經元只有 I 級：缺的那一格沒有 price
    const neuron = (q.shop.parts as Rec[]).find((f) => f.need.type === 'neuron')!
    if (neuron.by === null) expect('price' in neuron).toBe(false)
    // 電源（如果是缺的）：最便宜的是 III 級的 250，不是等級最低的 II 級 300
    const power = (q.shop.parts as Rec[]).find((f) => f.need.type === 'power')!
    if (power.by === null) expect(power.price).toBe(250)
  })

  it('總價和現在一樣：修車廠 55 點 × 89.6 × 2 ＝ 9,856，加壞掉的雙聯機槍 1000 × 0.2 ＝ 200', () => {
    const g = garage([{ id: 'ac_2', qty: 1 }, { id: 'pw_2', qty: 1 }, { id: 'nr_1', qty: 1 }, { id: 'pl_2', qty: 3 }])
    const q = overhaulQuote(g.k, g.state, 'm1')!
    expect(q.shop.money).toBe(9856 + 200)
    expect(q.self.money).toBe(4928 + 200)
  })
})

// ===================================================================================================================
// 5：永晝園散場的結算資料
// ===================================================================================================================

const useEv = (g: Game, id: string): Report[] => g.commit(evergleamFeature.useHere(g.k, g.state, id))
const sinksOf = (g: Game): Record<string, number> => Object.fromEntries(g.state.party.map((id) => [id, g.state.actors[id]!.sink]))
/** 報告的結算資料：tag 等於報告 action 的那一拍的 data（見檔頭）。 */
const endData = (r: Report): Rec => (r.timeline.find((b) => b.tag === r.action)?.data ?? {}) as Rec
const lastOf = (g: Game, action: string): Report => [...g.state.reports].reverse().find((r) => r.action === action)!
/** 每個人的沉溺：從進場到散場。 */
function expectSink(g: Game, data: Rec, from: Record<string, number>): void {
  expect(data.sink).toEqual(g.state.party.map((id) => ({ id, name: g.state.actors[id]!.name, from: from[id], to: g.state.actors[id]!.sink })))
}

describe('5：永晝園的 evergleam.close／evergleam.end 帶 { how, layer, max_layer, sink, got, lost }', () => {
  it('走到第 3 層後用出口鈴離開：close 的 max_layer 是 3，每個人的 from、to 對；got 有這一趟帶走的；summary 接「沉溺：」「帶走：」', async () => {
    const world = m6World()
    ;(world.content as unknown as { evergleam_rule: Rec[] }).evergleam_rule[0]!.bells = [1, 2, 3]
    const { game: g } = M6_SETUPS.evergleam_door({ world })
    const from = sinksOf(g)
    const inv0 = clone(g.state.inventory)
    useEv(g, 'evergleam.enter:welcome')
    await clearNetLayer(g)
    await clearNetLayer(g)
    expect(readEvergleam(g.state).run!.layer).toBe(3)
    const bell = cellsHere(g).find((m) => m.mark === 'b')!
    await walkNet(g, bell.at as Cell)
    useEv(g, 'evergleam.bell')
    const r = lastOf(g, 'evergleam.close')
    const data = endData(r)
    expect(data).toMatchObject({ how: 'bell', layer: 3, max_layer: 3 })
    expectSink(g, data, from)
    // 帶走的：散場時還在、這一趟加進背包的（和進場前比多出來的）
    const gained = g.state.inventory.filter((s) => s.qty > (inv0.find((x) => x.id === s.id)?.qty ?? 0))
    expect((data.got as Rec[]).map((x) => x.item).sort()).toEqual(gained.map((s) => s.id).sort())
    for (const x of data.got as Rec[]) expect(x).toMatchObject({ item: expect.any(String), name: expect.any(String), qty: expect.any(Number) })
    expect(data.lost).toEqual([])
    expect(r.outcome.summary).toContain('沉溺：')
    if ((data.got as Rec[]).length) expect(r.outcome.summary).toContain('帶走：')
    expect(r.outcome.summary).not.toContain('丟掉：')
  }, 120_000)

  it('通關（打贏接待員散場）：evergleam.end 一樣帶 max_layer 4 與每個人的沉溺', async () => {
    const { game: g } = M6_SETUPS.evergleam_door()
    const from = sinksOf(g)
    useEv(g, 'evergleam.enter:welcome')
    for (let l = 1; l <= 4 && readEvergleam(g.state).run; l++) await clearNetLayer(g, l === 4)
    const data = endData(lastOf(g, 'evergleam.end'))
    expect(data).toMatchObject({ how: 'clear', layer: 4, max_layer: 4 })
    expectSink(g, data, from)
    expect(Array.isArray(data.got)).toBe(true)
    expect(data.lost).toEqual([])
  }, 120_000)

  it('戰敗：lost 有丟掉的東西（netrun 戰敗丟的，加 evergleam 補丟的），summary 接「丟掉：」', async () => {
    const { game: g } = M6_SETUPS.evergleam_door({ seed: 3 })
    useEv(g, 'evergleam.enter:welcome')
    // 這一趟拿到一件（netrun 的 goal 戰利品：戰敗一定丟）
    const run = readRun(g.state)!
    const name = g.k.content.get<{ id: string; name: string }>('item', 'it_tw6_o')!.name
    g.commit(sys([{ op: 'item', id: 'it_tw6_o', qty: 1 } as Change, { op: 'ext', key: 'netrun', value: { ...clone(run), loot: [...run.loot, { kind: 'item', id: 'it_tw6_o', qty: 1, name, goal: true }] } } as Change], 'netrun.test_loot'))
    await fightNode(g, cellsHere(g).find((m) => m.mark === 'f')!)
    const br = new Run(g.k, g.state, g.state.battle!)
    for (const u of Object.values(g.state.battle!.units)) if (u.side === 'ally') br.setOut(u, 'down')
    expect(playOut(g).outcome).toBe('lose')
    await g.finishBattle()
    for (let i = 0; i < 6 && eventView(g.k, g.state); i++) g.commit(chooseOption(g.k, g.state, eventView(g.k, g.state)!.options[0]!.id))
    g.commit(acceptDefeat(g.k, g.state))
    const r = lastOf(g, 'evergleam.close')
    const data = endData(r)
    expect(data).toMatchObject({ how: 'defeat', layer: 1, max_layer: 1 })
    expect(data.lost).toEqual(expect.arrayContaining([{ item: 'it_tw6_o', name, qty: 1 }]))
    expect((data.got as Rec[]).some((x) => x.item === 'it_tw6_o')).toBe(false)
    expect(r.outcome.summary).toContain('丟掉：')
  }, 120_000)

  it('舊的 run 沒有 sink0、max_layer：不會崩，sink 是空的、max_layer 用 layer', async () => {
    const { game: g } = M6_SETUPS.evergleam_door()
    useEv(g, 'evergleam.enter:welcome')
    const ev = g.state.ext.evergleam as Rec
    delete ev.run.sink0
    delete ev.run.max_layer
    const bell = cellsHere(g).find((m) => m.mark === 'b')!
    await walkNet(g, bell.at as Cell)
    useEv(g, 'evergleam.bell')
    const data = endData(lastOf(g, 'evergleam.close'))
    expect(data).toMatchObject({ how: 'bell', layer: 1, max_layer: 1 })
    expect(data.sink).toEqual([])
  }, 60_000)
})

// ===================================================================================================================
// 6：機甲部位的說明
// ===================================================================================================================

const MECH_GUN = { id: 'mw_gun', name: '雙聯機槍', class: 'lmg', grade: 1, dice: 4, type: 'physical', range: [1, 6], mag: 4, cover_mult: 1, traits: ['sweep'] }
const MECH_BLADE = { id: 'mw_blade', name: '刃臂', class: 'melee', grade: 1, dice: 4, type: 'physical', range: [1, 1], cover_mult: 0, traits: ['melee'] }
const STD = { id: 'mf_std_1', name: '標準機', grade: 1, durability: 33, armor_bonus: 4, ap_bonus: 2, duration: '2+sync', hardpoints: [2, 2, 1], backlash: [10, 20, 30, 50], stock: ['mw_gun', 'mw_blade'] }
const MECH_PACK: ContentPack = { id: 'gaps_mech', content: { mech_weapon: [MECH_GUN, MECH_BLADE], mech_frame: [STD] } as unknown as ContentPack['content'] }
const ready = (o: Rec = {}) => ({ frame: 'mf_std_1', grade: 1, sync: 3, source: 'own', ...o })

/** combat 的行動加 mech：我方一個拿狙擊槍的人（瞄準過的射擊）＋一個機師；敵方一具機甲（啟動了）與一個普通人。 */
function aimArena() {
  const a = arena(duel(
    [one({ weapon: 'sniper', skills: { firearms: 2 } }), one({ skills: { firearms: 2, piloting: 3, sync: 3 }, ext: { mech_ready: ready() } }, 2)],
    [foe('elite', { armor: 0, hp: { now: 300, max: 300 }, ext: { mech_ready: ready({ source: 'enemy' }) } }), foe('minion', { armor: 0 })],
  ), [combatFeature, mechFeature])
  a.k.content.loadPack(MECH_PACK)
  for (const u of [a.foe(1), a.ally(2)]) {
    a.battle.turn = a.battle.order.indexOf(u.id)
    performAction(a.run(), u, a.k.battle.getAction('mech.activate')!, null, { action: 'mech.activate' })
  }
  a.battle.turn = a.battle.order.indexOf('a1')
  return a
}

describe('6：機甲部位的說明（hull.parts → hullPartPick 的 hint.desc）', () => {
  it('mech 掛上機體時寫 hull.parts：四個部位的 id、name 和 HULL_PARTS 一樣，desc 是 hullPartDesc；己方、敵方都寫', () => {
    const a = aimArena()
    const want = HULL_PARTS.map(([id, name]) => ({ id, name, desc: hullPartDesc(a.k, id) }))
    expect(a.foe(1).hull!.parts).toEqual(want)
    expect(a.ally(2).hull!.parts).toEqual(want)
  })

  it('瞄準機甲時，每個部位的選項有 hint.desc（讀第一個目標的 hull.parts，和 hullPartDesc 一樣）', () => {
    const a = aimArena()
    const shoot = battleOptions(a.k, { ...a.state, battle: a.battle })!.actions.find((x) => x.id === 'shoot')!
    const pick = shoot.picks.find((p) => p.key === 'hull_part')!
    expect(pick.options.map((o) => o.value)).toEqual(['arm', 'leg', 'sensor', 'link'])
    for (const o of pick.options) expect(o.hint).toEqual({ desc: hullPartDesc(a.k, String(o.value)) })
    // 直接問 hullPartPick 也一樣
    const direct = hullPartPick(a.run(), a.ally(1))!
    expect(direct.options.every((o) => typeof o.hint?.desc === 'string')).toBe(true)
  })

  it('目標的機體沒有 parts（別的功能直接掛上的）：選項沒有 hint；沒有帶機體的敵人時沒有部位的選項（照舊）', () => {
    const a = aimArena()
    delete a.foe(1).hull!.parts
    const shoot = battleOptions(a.k, { ...a.state, battle: a.battle })!.actions.find((x) => x.id === 'shoot')!
    expect(shoot.picks.find((p) => p.key === 'hull_part')!.options.every((o) => o.hint === undefined)).toBe(true)
    const none = arena(duel([one({ weapon: 'sniper' })], [foe('elite')]), [combatFeature, mechFeature])
    none.battle.turn = none.battle.order.indexOf('a1')
    expect(battleOptions(none.k, { ...none.state, battle: none.battle })!.actions.find((x) => x.id === 'shoot')!.picks.find((p) => p.key === 'hull_part')).toBeUndefined()
  })
})

// ===================================================================================================================
// 7：器靈：每回合第一次換彈不花行動點
// ===================================================================================================================

const SWORD = { id: 'mf_sword_3', name: '御劍', grade: 3, durability: 55, armor_bonus: 4, ap_bonus: 2, duration: '2+sync', hardpoints: [2, 3, 4], backlash: [10, 20, 30, 50], stock: ['mw_gun', 'mw_blade'], brand: 'kunlun', frame_price: 120000, traits: ['spirit'] }
const PLAIN = { ...SWORD, id: 'mf_kl_plain_3', name: '崑崙樸機', traits: [] }
const SPIRIT_PACK: ContentPack = { id: 'gaps_spirit', content: { mech_weapon: [MECH_GUN, MECH_BLADE], mech_frame: [SWORD, PLAIN], mech_rule: [{ id: 'default' }] } as unknown as ContentPack['content'] }
const SPIRIT_BILLS: ContentPack = { id: 'bills_test', content: { bill_rule: [{ id: 'default', debt_faction: 'kunlun', debt_rate: 0.1 }] } as unknown as ContentPack['content'] }
const ROSTER: Feature = {
  id: 'spirit_stubs',
  install(k) { k.conditions.register({ kind: 'in_roster', owner: 'spirit_stubs', validate: () => [], test: () => false }) },
}
const sword = (o: Partial<MechUnit> = {}): MechUnit => ({
  id: 'm1', frame: 'mf_sword_3', grade: 3, core: 'core_1', pilot: 'pc', where: 'carried', overhauled: true, durability_now: 55, state: 'intact',
  mounts: { weapons: ['mw_gun', 'mw_blade'], plates: [null, null, null], aux: [null, null, null, null] }, broken: [], upkeep_owed: 0, since: toMinutes({ day: 3, hour: 10, minute: 0 }), ...o,
} as MechUnit)
function spiritGame(m: MechUnit): Game {
  const { game } = makeGame({
    features: [ROSTER, meterFeature(testMeter({ kind: 'hostility', owner: 'security', name: '敵對值', keyed: 'faction' })), combatFeature, mechFeature, billsFeature],
    content: [METER_CONTENT, SPIRIT_BILLS, SPIRIT_PACK], seed: 11, pc: { skills: { piloting: 3, sync: 3, firearms: 2 } } as never,
    patch: { time: { day: 3, hour: 10, minute: 0 }, money: { cred: 0, cash: 0 }, ext: { mech: { units: { m1: m }, seq: 1 } } },
  })
  return game
}
/** 開一場不經過提交的戰鬥，替 pc 啟動機甲；foes 可以換成帶器靈骨架的敵方機師。 */
function activated(g: Game, foes: unknown[] = [raw(enemyUnit('elite', 1))]): { run: BattleRun; u: BattleUnit } {
  const setup = { mode: 'meat', grade: 1, cover: { ally: [0, 0, 0, 0], foe: [0, 0, 0, 0] }, allies: [{ from: 'actor', id: 'pc' }], foes, origin: { escapable: true } }
  const battle = clone(setupBattle(g.k, g.state, setup as never).battle)
  const run = new Run(g.k, g.state, battle)
  const u = battle.units.a1!
  u.ap.now = 6
  battle.turn = battle.order.indexOf(u.id)
  performAction(run, u, g.k.battle.getAction('mech.activate')!, null, { action: 'mech.activate' })
  return { run, u }
}
/** 把手上那一把打空、換一次彈：回傳花了幾點行動點。 */
function reloadCost(run: BattleRun, u: BattleUnit): number {
  const w = u.weapons[u.wield ?? 0]!
  w.mag!.now = 0
  u.ap.now = Math.max(u.ap.now, 4)
  const before = u.ap.now
  run.battle.turn = run.battle.order.indexOf(u.id)
  performAction(run, u, run.k.battle.getAction('reload')!, null, { action: 'reload' })
  return before - u.ap.now
}

describe('7：器靈：每回合第一次換彈不花行動點（ITEMS 14.2；訂閱沒付時跟著失效，暫定）', () => {
  it('帶器靈的機甲啟動中：第一次換彈 0 點，同一回合第二次照價（1 點）；下一個回合又是 0 點', () => {
    const { run, u } = activated(spiritGame(sword()))
    expect(u.hull?.owner).toBe('mech')
    expect(reloadCost(run, u)).toBe(0)
    expect(reloadCost(run, u)).toBe(1)
    beginTurn(run, u)
    expect(reloadCost(run, u)).toBe(0)
  })

  it('訂閱斷了：照價', () => {
    const { run, u } = activated(spiritGame(sword({ spirit_owed: 1 } as Partial<MechUnit>)))
    expect(reloadCost(run, u)).toBe(1)
  })

  it('停機、開艙、骨架沒有器靈的招牌：照價', () => {
    const stalled = activated(spiritGame(sword()))
    stalled.run.patchHull(stalled.u, { stalled: true })
    expect(reloadCost(stalled.run, stalled.u)).toBe(1)
    const open = activated(spiritGame(sword()))
    open.run.patchHull(open.u, { open: true })
    expect(reloadCost(open.run, open.u)).toBe(1)
    const plain = activated(spiritGame(sword({ frame: 'mf_kl_plain_3' })))
    expect(reloadCost(plain.run, plain.u)).toBe(1)
  })

  it('敵方的器靈骨架（沒有訂閱，當作有付）：0 點', () => {
    const g = spiritGame(sword())
    const pilotFoe = raw(enemyUnit('elite', 1, { ext: { mech_ready: { frame: 'mf_sword_3', grade: 3, sync: 3, source: 'enemy' } } } as never))
    const { run } = activated(g, [pilotFoe])
    const f = run.battle.units.f1!
    f.ap.now = 6
    run.battle.turn = run.battle.order.indexOf(f.id)
    performAction(run, f, g.k.battle.getAction('mech.activate')!, null, { action: 'mech.activate' })
    expect(f.hull?.owner).toBe('mech')
    expect(reloadCost(run, f)).toBe(0)
  })
})

// ===================================================================================================================
// 8：自訂難度的公關點偏移
// ===================================================================================================================

describe('8：opinion 的對手公關點：自訂難度讀 rules.prOffset；其餘照 pr_by_difficulty', () => {
  const prWith = (rules: Rec, strength = 2): number => {
    const t = OPINION_SETUPS.basic()
    const g = t.game
    g.commit(sys([{ op: 'rules', patch: rules } as Change], 'test.rules'))
    g.launch('opinion', { ...t.setup!, strength }, { by: 'shell' })
    return (opinionView(g.k, g.state) as { foe: { pr: number } }).foe.pr
  }

  it('自訂難度、prOffset +2：對手每回合多 2 點（強度 2：4 → 6）', () => {
    expect(sanitizeRules({ difficulty: 'custom', prOffset: 2 }).prOffset).toBe(2)
    expect(prWith({ difficulty: 'custom', prOffset: 2 })).toBe(6)
    expect(prWith({ difficulty: 'custom', prOffset: -1 })).toBe(3)
  })

  it('最少 1 點照舊：自訂 −3、強度 1（2 − 3）→ 1', () => {
    expect(prWith({ difficulty: 'custom', prOffset: -3 }, 1)).toBe(1)
  })

  it('普通難度照表（+0）；困難照表（+1）', () => {
    expect(prWith({ difficulty: 'normal' })).toBe(4)
    expect(prWith({ difficulty: 'hard' })).toBe(5)
  })
})

