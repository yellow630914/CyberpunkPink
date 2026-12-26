// 驗收測試：dev/work/0ci-scale-reach-target.md 第一節（待修清單第 1 項，FIX-scale 問題 1）。不變式 2883。
//   遭遇的點數與照人數縮減的函式放進核心（core/rules/encounter.ts），委託的現實面（commission）與內海面（netrun）共用同一份；
//   內海面照「進網內的人數」縮減：一般遭遇、閘門前的層主、最後一張的首領戰（生成的子網與固定子網抽出來的）；
//   巡邏、追蹤度叫來的、被定位時的增援、net_map.foes 寫死的、稽核週加的白蕾絲不縮減；縮減過的那一趟，進網的報告多一句。
// 規格：ENEMIES 第 13 節（每少一人 −1.5、至少留一個、四人以上不加）；CYBERSPACE 8.1 節「人數少於四人時，預算照 ENEMIES 第 13 節扣」；dev/adr/0075、0090（草稿）。
// v0.1.7 F2：I 級自己潛入的最後一層改 2 精英＋2 雜兵，這裡原本的案例改用 II 級（照舊是首領戰）；I 級的另外一組在最後。
// 內容用測試自帶的最小假資料（一個網內的區、四種蕾絲、一張固定子網），不讀 engine/data 與正式包。
// 跑法：npx vitest run tests/features/0ci-net-scale.test.ts

import { describe, expect, it } from 'vitest'
import type { ContentPack, Report, SheetDef, UnitRef } from '../../src'
import * as core from '../../src'
import { NET_LEGEND, markersInLayout } from '../../src'
import * as commission from '../../src/features/commission'
import { characterFeature } from '../../src/features/character'
import { diveFeature } from '../../src/features/dive'
import { enemiesFeature } from '../../src/features/enemies'
import { ENEMY_CURVE } from '../../src/features/enemies/curve'
import { exploreFeature } from '../../src/features/explore'
import { ACT_NET, netExt, netrunFeature, readRun } from '../../src/features/netrun'
import { TEST_ACTIVITY, TEST_NET_COMBAT, makeActor, makeGame } from '../../src/testkit'

type Rec = Record<string, unknown>
type G = ReturnType<typeof makeGame>['game']

// ===================================================================================================================
// 一、核心共用的點數與縮減
// ===================================================================================================================

describe('核心：遭遇的點數與照人數縮減（ENEMIES 第 13 節）', () => {
  it('點數表、四人、每少一人 1.5 都在核心；和敵人的目標表（ENEMY_CURVE.points）同一張', () => {
    const c = core as unknown as Rec
    expect(c.RANK_POINTS).toEqual({ minion: 1, elite: 2.5, boss: 5 })
    expect(c.RANK_POINTS).toEqual(ENEMY_CURVE.points)
    expect(c.SQUAD_FULL).toBe(4)
    expect(c.SQUAD_POINTS_PER_MISSING).toBe(1.5)
  })

  it('委託那邊匯出的就是核心的同一份（不是另寫一份）', () => {
    const c = core as unknown as Rec
    const m = commission as unknown as Rec
    for (const name of ['RANK_POINTS', 'SQUAD_FULL', 'SQUAD_POINTS_PER_MISSING', 'encounterPoints', 'squadBudget', 'scaleEncounter']) {
      expect(c[name], name).toBeDefined()
      expect(m[name], name).toBe(c[name])
    }
  })

  it('scaleEncounter：一般遭遇 4 點、層主 6 點、首領戰 8 點照 1～5 人', () => {
    const scale = (core as unknown as { scaleEncounter: (f: Array<{ rank: string }>, base: number, squad: number) => { foes: Array<{ rank: string }>; budget: number } }).scaleEncounter
    const points = (core as unknown as { encounterPoints: (r: string[]) => number }).encounterPoints
    const run = (ranks: string[], squad: number): string[] => scale(ranks.map((rank) => ({ rank })), points(ranks), squad).foes.map((f) => f.rank)
    const plain = ['minion', 'minion', 'minion', 'minion']
    const guard = ['elite', 'elite', 'minion']
    const boss = ['boss', 'minion', 'minion', 'minion']
    expect([1, 2, 3, 4, 5].map((n) => run(plain, n).length)).toEqual([1, 1, 2, 4, 4])
    expect([1, 2, 3, 4, 5].map((n) => run(guard, n))).toEqual([['elite'], ['elite'], ['elite'], guard, guard])
    expect([1, 2, 3, 4, 5].map((n) => run(boss, n))).toEqual([['boss'], ['boss'], ['boss', 'minion'], boss, boss])
  })
})

// ===================================================================================================================
// 二、內海面：生成的子網
// ===================================================================================================================

const SKILLS = ['firearms', 'brawl', 'composure', 'interface', 'sync', 'stealth'].map((id) => ({ id, name: id, attr: id === 'composure' ? 'resolve' : id === 'stealth' || id === 'firearms' ? 'reflex' : id === 'interface' ? 'intellect' : 'body', desc: `${id}。` }))
const lace = (id: string, rank: string, color = 'pink'): Rec => ({
  id, name: `測試${id}`, desc: '測試用的網內敵人。', faction: 'f_a', rank, grades: [1, 5], kind: 'lace', color,
  position: { prefer: [2, 3], cover_use: 0.5 }, ai: { prefer: 'overloaded', focus: 1, flee_below: 0 },
})
const COUNTS = { foe: [3, 3], patrol: [0, 0], archive: [0, 0], trap: [0, 0], rest: [0, 0], safe: [0, 0], control: [0, 0], person: [0, 0] }
/** 一層三場遭遇（一場守閘門、兩場一般的），沒有巡邏、沒有陷阱、沒有壓力條。 */
const REGION = { id: 'r0ci', name: '測試子網', map_kind: 'subnet', size: [11, 9], carve: [30, 40], sight: 2, pressure: 'none', safe: true, cover: 'medium', dc: [10, 13, 16, 19, 22], layer: COUNTS, commission: COUNTS }
/** 同一區，每層一隊巡邏（巡邏不縮減）。 */
const PATROLLED = { ...REGION, id: 'r0ci_patrol', layer: { ...COUNTS, foe: [1, 1], patrol: [1, 1] }, commission: { ...COUNTS, foe: [1, 1], patrol: [1, 1] } }

/** 固定子網：一張圖、寫死三個敵人的遭遇 f1（離入口最近）、兩個靠抽的遭遇（f2 離入口最遠，守閘門，照首領戰的組合；f3 是一般的）。 */
function sheet(id: string, name: string, layout: string[]): SheetDef {
  const def = { id, name, size: [layout[0]!.length, layout.length], layout, legend: { ...NET_LEGEND } } as SheetDef
  return { ...def, cells: markersInLayout(def).filter((m) => m.mark !== '!').map((m) => ({ id: m.id, at: m.at, mark: m.mark, name: `節點 ${m.id}` })) }
}
const FIXED_SHEET = sheet('hall', '主廳', ['###########', '#E.f...f.g#', '#####f#####', '###########'])
const GIVEN = { from: 'enemy', id: 'en_given', grade: 1 }
const NET_MAP = { id: 'nm_0ci', name: '測試固定子網', region: 'r0ci', grade: 2, faction: 'f_a', map: 'map_0ci', foes: { hall: { f1: { foes: [GIVEN, GIVEN, GIVEN] } } } }

const PACK: ContentPack = {
  id: 'ci_net_scale',
  content: {
    skill: SKILLS,
    battle_status: (['weapon', 'defense', 'tool'] as const).map((s) => ({ id: `jam_${s}`, name: `${s}構裝停用`, desc: '被干擾。', until: 'own_turn_end', turns: 1, kind: 'debuff' })),
    faction: [{ id: 'f_a', name: '甲公司', short: '甲', class: 'corp' }],
    net_region: [REGION, PATROLLED],
    enemy: [lace('en_min', 'minion'), lace('en_elite', 'elite'), lace('en_boss', 'boss', 'black'), lace('en_given', 'minion')],
    special_map: [{ id: 'map_0ci', kind: 'subnet', size: [11, 4], sheets: [FIXED_SHEET] }],
    net_map: [NET_MAP, { ...NET_MAP, id: 'nm_0ci_1', grade: 1, foes: undefined }],
  },
} as unknown as ContentPack

const FEATURES = [characterFeature, enemiesFeature, exploreFeature, netrunFeature, diveFeature, TEST_NET_COMBAT, TEST_ACTIVITY]

/** squad 個人進網（主角加 squad − 1 個夥伴；夥伴一出生就在隊上）。 */
function game(squad: number, seed = 7): G {
  const actors = Array.from({ length: squad - 1 }, (_, i) => makeActor({ id: `c${i + 1}`, name: `夥伴${i + 1}`, role: 'companion' }))
  return makeGame({ seed, features: FEATURES, content: [PACK], actors }).game
}

const enter = (g: G, setup: Rec): Report[] => g.launch(ACT_NET, { region: 'r0ci', grade: 2, faction: 'f_a', seed: 11, ...setup })
/** 這一趟每一個遭遇點的位階（照節點 id 排）；寫死的、不是挑出來的寫 id。 */
function foesOf(g: G): Array<{ node: string; gate: boolean; ranks: string[] }> {
  const ext = netExt(g.state, readRun(g.state)!.map)!
  return Object.entries(ext.foes).flatMap(([sh, nodes]) => Object.entries(nodes).map(([node, f]) => ({
    node: `${sh}/${node}`, gate: f.gate === true, ranks: (f.foes as UnitRef[]).map((r) => (r.from === 'enemy_pick' ? String(r.rank) : `id:${String(r.id)}`)),
  }))).sort((a, b) => (a.node < b.node ? -1 : 1))
}
const enterNote = (reports: Report[]): string => {
  const r = reports.find((x) => x.action === 'netrun.enter')!
  return [r.outcome.summary, ...(r.narration?.results ?? [])].join('｜')
}

describe('內海面：生成的子網照進網的人數縮減', () => {
  it('四人：一般遭遇四個雜兵、最後一層守閘門的是首領戰（首領加三個雜兵），原樣', () => {
    const g = game(4)
    enter(g, {})
    const f = foesOf(g)
    expect(f.filter((x) => x.gate).map((x) => x.ranks)).toEqual([['boss', 'minion', 'minion', 'minion']])
    expect(f.filter((x) => !x.gate).map((x) => x.ranks.length)).toEqual([4, 4])
  })

  it('一人：一般遭遇剩一個雜兵、首領戰只剩首領；兩人一樣；三人是兩個雜兵與首領加一個雜兵', () => {
    for (const [squad, plain, gate] of [[1, 1, ['boss']], [2, 1, ['boss']], [3, 2, ['boss', 'minion']]] as const) {
      const g = game(squad)
      enter(g, {})
      const f = foesOf(g)
      expect(f.filter((x) => x.gate).map((x) => x.ranks), `${squad} 人`).toEqual([gate])
      expect(f.filter((x) => !x.gate).map((x) => x.ranks.length), `${squad} 人`).toEqual([plain, plain])
    }
  })

  it('五人不加敵人（和四人一樣）', () => {
    const g = game(5)
    enter(g, {})
    const f = foesOf(g)
    expect(f.filter((x) => x.gate).map((x) => x.ranks)).toEqual([['boss', 'minion', 'minion', 'minion']])
    expect(f.filter((x) => !x.gate).map((x) => x.ranks.length)).toEqual([4, 4])
  })

  it('setup.encounter 指定的守閘門組合也照人數縮減（預算是那一組自己的點數）', () => {
    const g = game(1)
    enter(g, { encounter: ['elite', 'elite', 'minion'] })
    expect(foesOf(g).filter((x) => x.gate).map((x) => x.ranks)).toEqual([['elite']])
  })

  it('連動的少一半、少幾個、蕾絲降一級先算，預算是模板的點數：三人、half 的一般遭遇（剩兩個雜兵、2 點 ≤ 2.5）不再砍', () => {
    const g = game(3)
    enter(g, { fx: { half: true } })
    expect(foesOf(g).filter((x) => !x.gate).map((x) => x.ranks.length)).toEqual([2, 2])
    const g2 = game(2)
    // 蕾絲降一級：首領戰變成精英加三個雜兵（5.5 點），預算 8 − 3 = 5：砍一個雜兵
    enter(g2, { fx: { lace_down: true } })
    expect(foesOf(g2).filter((x) => x.gate).map((x) => x.ranks)).toEqual([['elite', 'minion', 'minion']])
  })

  it('setup.party 限定進網的人：隊上四個人、只有兩個進網，照兩人縮減', () => {
    const g = game(4)
    enter(g, { party: [g.state.pc!, 'c1'] })
    expect(foesOf(g).filter((x) => !x.gate).map((x) => x.ranks.length)).toEqual([1, 1])
  })

  it('縮減過的那一趟，進網的報告多一句人數與幾個減成幾個；四人沒有這一句', () => {
    const solo = enterNote(enter(game(1), {}))
    expect(solo).toContain('隊伍只有 1 人')
    expect(solo).toContain('12 個減成 3 個')
    expect(enterNote(enter(game(4), {}))).not.toContain('隊伍只有')
  })

  it('巡邏不縮減（照規則表的巡邏組合）', () => {
    const g = game(1)
    enter(g, { region: 'r0ci_patrol' })
    const ext = netExt(g.state, readRun(g.state)!.map)!
    expect(ext.patrols.length).toBe(1)
    const p = ext.patrols[0]!.foes.map((r) => String(r.rank))
    // 規則表的巡邏是 [精英] 或 [雜兵, 雜兵]：原樣
    expect([['elite'], ['minion', 'minion']]).toContainEqual(p)
  })
})

describe('內海面：固定子網抽出來的遭遇也縮減，資料寫死的不縮減', () => {
  it('一人：守閘門的（最遠的 f）首領戰只剩首領、一般的剩一個雜兵；net_map.foes 寫死的三個原樣', () => {
    const g = game(1)
    g.launch(ACT_NET, { fixed: 'nm_0ci' })
    const f = foesOf(g)
    expect(f.find((x) => x.node === 'hall/f1')!.ranks).toEqual(['id:en_given', 'id:en_given', 'id:en_given'])
    expect(f.filter((x) => x.gate).map((x) => x.ranks)).toEqual([['boss']])
    expect(f.filter((x) => !x.gate && x.node !== 'hall/f1').map((x) => x.ranks.length)).toEqual([1])
  })

  it('四人：抽出來的原樣', () => {
    const g = game(4)
    g.launch(ACT_NET, { fixed: 'nm_0ci' })
    const f = foesOf(g)
    expect(f.filter((x) => x.gate).map((x) => x.ranks)).toEqual([['boss', 'minion', 'minion', 'minion']])
    expect(f.filter((x) => !x.gate && x.node !== 'hall/f1').map((x) => x.ranks.length)).toEqual([4])
  })
})

describe('I 級自己潛入的最後一層（v0.1.7 F2；CYBERSPACE 8.1 節；不變式 4792）', () => {
  const gate = (g: G): string[][] => foesOf(g).filter((x) => x.gate).map((x) => x.ranks)

  it('生成的子網：四人 2 精英＋2 雜兵、一人剩一個精英，沒有首領；II 級照舊是首領戰', () => {
    const at = (squad: number, grade: number): string[][] => { const g = game(squad); enter(g, { grade }); return gate(g) }
    expect(at(4, 1)).toEqual([['elite', 'elite', 'minion', 'minion']])
    expect(at(1, 1)).toEqual([['elite']])
    expect(at(1, 2)).toEqual([['boss']])
  })

  it('固定子網同一條；setup.encounter 指定的不變', () => {
    const g = game(1)
    g.launch(ACT_NET, { fixed: 'nm_0ci_1' })
    expect(gate(g)).toEqual([['elite']])
    const h = game(1)
    enter(h, { grade: 1, encounter: ['boss'] })
    expect(gate(h)).toEqual([['boss']])
  })
})
