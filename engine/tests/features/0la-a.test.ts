// 0la-A（dev/work/0la-a.md；dev/adr/0133；DECISIONS 2026-12-19「方案甲」，取代 0iw-B「每段重新開一張地圖、守衛每段重放」）：
// 分段委託同一張地圖接著走——下一段和上一段是同一張圖（地圖 id 與開圖的圖頁都一樣）時，人從上一段做完的那一格接著走、
// 前面的段打倒的守衛不再出現、開過的門照開；換了地圖或換了圖頁從入口開始。另外，地圖上的「拿取」只在這一段的目標是拿東西、
// 而且是要拿的那個 T 上才列（探索的 ext.take，由委託開圖時寫）；擲骰目標的格子只留擲骰。
// 不變式4266～0la-A-11：一條一個 it，標題以編號開頭；編號由總指揮排進 dev/invariants.md。
// 前十條用測試自帶的最小假資料（DATA 9.3 節的小辦公室，和 M2-commission-run 同一張）；第十一條用正式包的押金（fx_lian_c_1a）的第 2→3 段
// （0la-C 會把第 1 段改到別的圖；這一條只認第 2、3 段都在 map_office_small，不管第 1 段在哪）。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import type { Change, ContentPack, Report } from '../../src'
import { Game } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import type { GridKernel } from '../../src/core'
import { Sheet, mapDef } from '../../src/core'
import { checkBlock, checkGoal, chooseBranch, chooseFace, commissionFeature, commissionView, readRun, replay } from '../../src/features/commission'
import { buildCreationReport, creationLimits } from '../../src/features/creation'
import type { CreationDraft } from '../../src/features/creation'
import { chooseOption, eventView } from '../../src/features/director'
import { defeatFeature } from '../../src/features/defeat'
import { enemiesFeature } from '../../src/features/enemies'
import { exploreFeature, guardView } from '../../src/features/explore'
import { TEST_COMBAT, clearStage, makeActor, makeGame, testWeapon } from '../../src/testkit'

type Rec = Record<string, any>
type Pt = [number, number]
vi.setConfig({ testTimeout: 300_000 })

// ===================================================================================================================
// 假資料
// ===================================================================================================================

/** DATA 9.3 節的小辦公室：E3 正門 (6,8)；G1 主管室門口 (5,2)（站崗）、G2 接待櫃檯 (6,5)（巡邏）；T1、T2 在主管室（門 (4,2) 鎖著），T3 在茶水間（門 (4,6) 鎖著）；X1 後門 (1,7)。 */
const OFFICE = {
  id: 'office', name: '二樓的辦公室', size: [9, 9],
  layout: ['####=E###', '#TOT#.OS#', '#.2.%G1.#', '#DC.#o.o#', '######+##', '#T&$#.GS#', 'E...%.O.#', '#X..#C.K#', '######E##'],
  zones: ['####bb###', '#ccc#bbb#', '#ccccbbb#', '#ccc#bbb#', '######a##', '#ddd#aaa#', 'dddddaaa#', '#ddd#aaa#', '######a##'],
  zone_names: { a: '接待區', b: '開放座位', c: '主管室', d: '茶水間與後門' },
  cells: [
    { id: 'E1', at: [5, 0], mark: 'E', kind: 'window', name: '二樓的窗' },
    { id: 'E2', at: [0, 6], mark: 'E', kind: 'back', name: '後門（茶水間旁的防火門）' },
    { id: 'E3', at: [6, 8], mark: 'E', kind: 'front', name: '正門' },
    { id: 'T1', at: [1, 1], mark: 'T', name: '牆上的保險櫃' }, { id: 'T2', at: [3, 1], mark: 'T', name: '主管室的辦公桌' }, { id: 'T3', at: [1, 5], mark: 'T', name: '茶水間後面的檔案間' },
    { id: 'D1', at: [1, 3], mark: 'D', name: '主管室的終端下方的網路孔' },
    { id: 'C1', at: [2, 3], mark: 'C', name: '主管室的控制面板' },
    { id: '$1', at: [3, 5], mark: '$', name: '檔案間的小保險箱' },
    { id: '&1', at: [2, 5], mark: '&', name: '檔案間（人質放在這裡）' },
    { id: 'C2', at: [5, 7], mark: 'C', name: '接待區的控制面板' },
    { id: 'K1', at: [7, 7], mark: 'K', name: '接待區的員工外套掛架' },
    { id: 'G1', at: [5, 2], mark: 'G', name: '主管室門口' }, { id: 'G2', at: [6, 5], mark: 'G', name: '接待櫃檯' },
    { id: 'X1', at: [1, 7], mark: 'X', name: '後門' },
    { id: 'S1', at: [7, 1], mark: 'S', name: '開放座位的監視器' }, { id: 'S2', at: [7, 5], mark: 'S', name: '接待區的監視器' },
  ],
  spots: [{ id: '!1', at: [6, 2], cover: 'dense' }, { id: '!2', at: [2, 2], cover: 'one_sided' }],
  controls: [
    { id: 'C1', at: [2, 3], zones: ['c', 'd'], node: 'cn_back_half', devices: ['light', 'safe_lock'] },
    { id: 'C2', at: [5, 7], zones: ['a', 'b'], node: 'cn_front_half', devices: ['door', 'camera'] },
  ],
  patrols: [{ guard: 'G2', route: ['a', 'b', 'a', 'd'] }],
}
const MAP = { id: 'map_office_small', kind: 'office_small', size: [9, 9], sheets: [OFFICE] }
/** 版面一樣、id 不同的另一張圖（換了地圖）。 */
const OTHER = { ...MAP, id: 'map_office_other' }
/** 同一張地圖的第二張圖頁：版面一樣（標記的 id 照版面編，和一樓的相同；委託找標記先找這一段開圖的圖頁）。 */
const FLOOR = { ...OFFICE, id: 'floor', name: '三樓的辦公室' }
const TOWER = { id: 'map_tower', kind: 'office_small', size: [9, 9], sheets: [OFFICE, FLOOR] }

const SKILLS = [
  { id: 'firearms', attr: 'reflex' }, { id: 'brawl', attr: 'body' }, { id: 'composure', attr: 'resolve' }, { id: 'stealth', attr: 'reflex' }, { id: 'negotiate', attr: 'charm' },
  { id: 'seduce', attr: 'charm' }, { id: 'perform', attr: 'charm' }, { id: 'mechanics', attr: 'tech' }, { id: 'interface', attr: 'intellect' }, { id: 'athletics', attr: 'body' },
].map((s) => ({ ...s, name: s.id, desc: `${s.id}。` }))
const WEAPONS = [{ id: 'pistol', name: '手槍', dice: 3, type: 'physical', range: [1, 4], mag: 2, cover_mult: 0.25, pierce: 0, traits: [], attr: 'reflex', skill: 'firearms' }]
const FACTIONS = ['hizakura', 'nora'].map((id) => ({ id, name: id, short: id, class: 'corp' }))
/** 一碰就倒的假兵種。 */
const enemy = (id: string, rank: string): Rec => ({
  id, name: `hizakura的${rank}`, desc: '測試用的敵人。', faction: 'hizakura', rank, grades: [1, 5], kind: 'human', mods: { hp: 0.5, evade: -30, attack: -8 },
  position: { prefer: [1, 2], cover_use: 0.5 }, mode: 'lethal', weapons: [{ class: 'pistol' }], ai: { prefer: 'weakest', focus: 1, flee_below: 0 },
})
const ENEMIES = [enemy('en_la_mook', 'minion'), enemy('en_la_elite', 'elite'), enemy('en_la_boss', 'boss')]

const assault = (entry = 'E3') => [{ id: 'assault', kind: 'assault', entry }]
const fight = (map: string, o: Rec = {}) => ({ faces: { meat: { map, encounter: ['minion'], post: 'G1', branches: assault(), ...o } } })
const goal = (map: string, g: Rec, o: Rec = {}) => ({ faces: { meat: { map, encounter: [], goal: g, branches: assault(), ...o } } })
const COMMON = { kind: 'steal_item', main: 'meat', scale: 'small', grade: 1, target_faction: 'hizakura', district: 'glass_shore', links: {} }
const M = MAP.id

/** 三段都在小辦公室、都要打倒 G1 的守衛。 */
const CM_SAME = { id: 'cm_la_same', name: '同一間辦公室', ...COMMON, stages: [fight(M), fight(M), fight(M)] }
/** 第 1 段小辦公室 → 第 2 段另一張圖 → 第 3 段回到小辦公室。 */
const CM_MIX = { id: 'cm_la_mix', name: '隔一段再回來', ...COMMON, stages: [fight(M), goal(OTHER.id, { kind: 'reach', at: 'T2' }), fight(M)] }
/** 同一張地圖、換圖頁：第 1 段一樓 → 第 2 段三樓 → 第 3 段三樓。 */
const CM_PAGES = {
  id: 'cm_la_pages', name: '一樓到三樓', ...COMMON,
  stages: [goal(TOWER.id, { kind: 'reach', at: 'G1' }), goal(TOWER.id, { kind: 'reach', at: 'G1' }, { sheet: 'floor' }), goal(TOWER.id, { kind: 'reach', at: 'G2' }, { sheet: 'floor' })],
}
/** 兩段都走到 G1：第 2 段一進來就站在 ★ 上。 */
const CM_REACH = { id: 'cm_la_reach', name: '站在原地', ...COMMON, stages: [goal(M, { kind: 'reach', at: 'G1' }), goal(M, { kind: 'reach', at: 'G1' }), goal(M, { kind: 'reach', at: 'G2' })] }
/** 每一種目標各一段（T 的「拿取」只在拿東西的那一段、要拿的那個 T 上）。 */
const CM_GOALS = {
  id: 'cm_la_goals', name: '每一種目標', ...COMMON, scale: 'medium',
  stages: [
    fight(M, { encounter: [] }),
    goal(M, { kind: 'reach', at: 'T1' }),
    goal(M, { kind: 'check', at: 'T2', basic: 'mechanics' }),
    goal(M, { kind: 'take', at: 'T3' }),
  ],
}

const PACK: ContentPack = {
  id: 'cm_0la_a',
  content: {
    skill: SKILLS, weapon_class: WEAPONS, faction: FACTIONS, special_map: [MAP, OTHER, TOWER] as never, enemy: ENEMIES as never,
    commission: [CM_SAME, CM_MIX, CM_PAGES, CM_REACH, CM_GOALS] as never,
  },
}

/** 主角要有武器；檢定強到只有自然 1 會失敗。 */
const GEAR = { id: 'test_gear', install(k: { battle: { loadout(o: string, fn: () => unknown): void } }) { k.battle.loadout('test_gear', () => ({ weapons: [testWeapon('pistol', 5, 30)] })) } }
const STRONG = { attrs: { tech: 20, intellect: 20, body: 20, reflex: 20, charm: 20 }, skills: { mechanics: 5, interface: 5, athletics: 5, stealth: 3, negotiate: 3, firearms: 5 } }
/** 出戰四人（遭遇照模板原樣放，不縮減）。 */
const CREW = [1, 2, 3].map((n) => makeActor({ id: `crew_${n}`, name: `夥伴${n}`, role: 'companion' }))
function setup(seed = 3) {
  return makeGame({ seed, features: [exploreFeature, enemiesFeature, defeatFeature, TEST_COMBAT, GEAR as never, commissionFeature], content: [PACK], pc: STRONG as never, actors: CREW }).game
}
type G = ReturnType<typeof setup> | Game
const ORIGIN = { by: 'fixer', ref: 'fx_1' }
const kx = (g: G) => g.k as unknown as GridKernel
const runOf = (g: G) => readRun(g.state)!
const extOf = (g: G): Rec => (g.state.maps.instances[runOf(g).map!]!.ext ?? {}) as Rec
const here = (g: G): { sheet: string; at: Pt } => ({ sheet: g.state.maps.at!.sheet, at: [g.state.maps.at!.x, g.state.maps.at!.y] })
const commit = (g: G, changes: Change[]) => g.commit({ kind: 'system', action: 'commission.test', location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' } })
/** 測試直接把人放到那一格（不走路、不觸發進格的掛點）。 */
const stand = (g: G, at: Pt, sheet = g.state.maps.at!.sheet) => commit(g, [{ op: 'map.at', to: { map: runOf(g).map!, sheet, x: at[0], y: at[1] } }])
/** 選現實面（還在選面時）、走 assault；回傳選路那一份報告起的每一份。 */
function enterStage(g: G): Report[] {
  if (runOf(g).step === 'face') g.commit(chooseFace(g.k, g.state, 'meat'))
  return g.commit(chooseBranch(g.k, g.state, 'assault'))
}
/** 選路那一份報告寫給玩家看的幾句。 */
const notesOf = (reports: Report[]): string[] => reports.find((r) => r.action === 'commission.branch')?.narration?.results ?? []
/** 一段強攻打到底（testkit 的 clearStage：路上的卡選開戰、打完走到 ★；門擋路就破門），要打贏。 */
async function clear(g: G, between?: () => void): Promise<void> {
  const r = await clearStage(g as Game, between ? { between } : {})
  expect(r.lost).toBeNull()
}
/** 這一段地圖上還站著（沒被打倒）的守衛：崗位 id。 */
const standing = (g: G): string[] => guardView(kx(g), g.state).flatMap((grp) => grp.members).filter((m) => !m.gone).map((m) => m.post)
/** 實例上那一格是什麼（套上實例改過的格子）。 */
function kindHere(g: G, at: Pt): string {
  const inst = g.state.maps.instances[runOf(g).map!]!
  const sheetId = g.state.maps.at!.sheet
  const def = mapDef(kx(g), inst.def).sheets.find((s) => s.id === sheetId)!
  return new Sheet(def, inst.sheets[sheetId]?.cells ?? {}).kindAt(at[0], at[1])
}
const usesHere = (g: G): string[] => (g as Game).gridView()!.here.uses.map((u) => u.name)
const E3: Pt = [6, 8]

// ===================================================================================================================
// 一、接著走、守衛、門
// ===================================================================================================================

describe('0la-A 同一張地圖接著走（假資料）', () => {
  it('4266 下一段和上一段同一張地圖、同一張圖頁：從上一段做完時站的那一格接著走，不從這一條路的入口開始；選路之前的預覽 from 就是那一格；進那一段的日誌寫「接著上一段做完的地方走」', async () => {
    const g = setup()
    g.launch('commission', { def: 'cm_la_same' }, ORIGIN)
    enterStage(g)
    expect(here(g).at, '第 1 段照舊從正門進來').toEqual(E3)
    await clear(g)
    const run = runOf(g)
    expect(run).toMatchObject({ stage: 2, step: 'face' })
    expect(run.last_pos).toMatchObject({ stage: 1, map: M, page: 'office', sheet: 'office' })
    const end = run.last_pos!.at
    expect(end).not.toEqual(E3)
    g.commit(chooseFace(g.k, g.state, 'meat'))
    expect(commissionView(g.k, g.state)!.preview!.from).toEqual({ sheet: 'office', at: end })
    const reports = enterStage(g)
    expect(here(g)).toEqual({ sheet: 'office', at: end })
    expect(notesOf(reports)).toContain('接著上一段做完的地方走，不必從入口重新進來。')
  })

  it('4267 前面的段打倒的守衛不再出現：第 1 段打倒 G1 記進 Run.cleared，第 2 段的守備換到 G2（日誌寫在哪）；兩個崗位都清掉之後的第 3 段不放人（日誌寫這一段沒有新的守備），走到 ★ 就做完', async () => {
    const g = setup()
    g.launch('commission', { def: 'cm_la_same' }, ORIGIN)
    enterStage(g)
    expect(standing(g)).toEqual(['G1'])
    await clear(g)
    expect(runOf(g).cleared).toEqual({ [M]: { office: ['G1'] } })
    // 第 2 段：G1 不放人，守備換到 G2（接待櫃檯）
    const second = enterStage(g)
    expect(standing(g)).toEqual(['G2'])
    expect(notesOf(second)).toContain('前面的階段打倒的守衛不會再出現；這一段的守備在接待櫃檯。')
    await clear(g)
    expect(runOf(g)).toMatchObject({ stage: 3, cleared: { [M]: { office: ['G1', 'G2'] } } })
    // 第 3 段：兩個崗位都清掉了，不放人
    const third = enterStage(g)
    expect(standing(g)).toEqual([])
    expect(notesOf(third)).toContain('這裡的守衛前面的階段已經打倒了，這一段沒有新的守備。')
    await clear(g)
    expect(readRun(g.state), '走到 ★ 就做完了，整件收掉').toBeNull()
  })

  it('4268 開過的門照開（0iw-B 的 Run.doors 照舊）：第 1 段打開主管室的門 (4,2)，接著走的第 2 段那扇門是開的、茶水間的門 (4,6) 照舊鎖著', async () => {
    const g = setup()
    g.launch('commission', { def: 'cm_la_same' }, ORIGIN)
    enterStage(g)
    // 測試直接寫一個「打開了」的補丁（和撬開、破門寫的是同一個）
    commit(g, [{ op: 'map.sheet', map: runOf(g).map!, sheet: 'office', cells: { '4,2': { kind: 'door' } } }])
    await clear(g)
    expect(runOf(g).doors).toEqual({ [M]: { office: ['4,2'] } })
    enterStage(g)
    expect(kindHere(g, [4, 2])).toBe('door')
    expect(kindHere(g, [4, 6])).toBe('door_locked')
  })

  it('4269 換了地圖從入口開始；隔一段再回到前面的地圖也從入口開始，但那張地圖上打倒過的守衛照樣不出現', async () => {
    const g = setup()
    g.launch('commission', { def: 'cm_la_mix' }, ORIGIN)
    enterStage(g)
    await clear(g)
    // 第 2 段：另一張圖（版面一樣、id 不同），從正門進來、Run.cleared 只記小辦公室
    const second = enterStage(g)
    expect(here(g).at).toEqual(E3)
    expect(notesOf(second)).not.toContain('接著上一段做完的地方走，不必從入口重新進來。')
    expect(runOf(g).cleared).toEqual({ [M]: { office: ['G1'] } })
    await clear(g)
    expect(runOf(g).last_pos).toMatchObject({ stage: 2, map: OTHER.id })
    // 第 3 段：回到小辦公室，上一段不在這張圖上 → 從正門進來；G1 打倒過，守備換到 G2
    enterStage(g)
    expect(here(g).at).toEqual(E3)
    expect(standing(g)).toEqual(['G2'])
  })

  it('4270 同一張地圖、不同的圖頁算換了地方：從新圖頁的入口開始；再下一段還是同一張圖頁就接著走（「同一張圖」比地圖 id 加開圖的圖頁）', async () => {
    const g = setup()
    g.launch('commission', { def: 'cm_la_pages' }, ORIGIN)
    enterStage(g)
    expect(here(g)).toEqual({ sheet: 'office', at: E3 })
    await clear(g)
    expect(runOf(g).last_pos).toMatchObject({ stage: 1, map: TOWER.id, page: 'office', sheet: 'office', at: [5, 2] })
    // 第 2 段開在三樓（floor）：從三樓的正門進來，不接著一樓的位置
    g.commit(chooseFace(g.k, g.state, 'meat'))
    expect(commissionView(g.k, g.state)!.preview!.from).toBeUndefined()
    enterStage(g)
    expect(here(g)).toEqual({ sheet: 'floor', at: E3 })
    await clear(g)
    expect(runOf(g).last_pos).toMatchObject({ stage: 2, map: TOWER.id, page: 'floor', sheet: 'floor', at: [5, 2] })
    // 第 3 段也開在三樓：接著走
    enterStage(g)
    expect(here(g)).toEqual({ sheet: 'floor', at: [5, 2] })
  })

  it('4271 同一段裡從撤離點離開再進（replay）從這一條路的入口開始；前面的段打倒的守衛照樣不出現', async () => {
    const g = setup()
    g.launch('commission', { def: 'cm_la_same' }, ORIGIN)
    enterStage(g)
    await clear(g)
    enterStage(g)
    expect(here(g).at).not.toEqual(E3)
    stand(g, [1, 7])
    g.commit(exploreFeature.useHere(kx(g), g.state, 'leave'))
    g.commit(replay(g.k, g.state))
    expect(runOf(g)).toMatchObject({ stage: 2, step: 'play' })
    expect(here(g).at).toEqual(E3)
    expect(standing(g)).toEqual(['G2'])
  })

  it('4272 存檔來回之後照樣接著走（Run.cleared 與 Run.last_pos 跟著存檔走）', async () => {
    const g = setup()
    g.launch('commission', { def: 'cm_la_same' }, ORIGIN)
    enterStage(g)
    await clear(g)
    const before = runOf(g)
    const h = setup()
    expect(h.load(g.save())).toBeNull()
    expect(runOf(h).cleared).toEqual(before.cleared)
    expect(runOf(h).last_pos).toEqual(before.last_pos)
    enterStage(h)
    expect(here(h).at).toEqual(before.last_pos!.at)
    expect(standing(h)).toEqual(['G2'])
  })

  it('4273 新的一件委託不繼承：做完一件、再接同一件，Run 沒有 cleared、last_pos，第 1 段從入口開始、守衛照放在 G1', async () => {
    const g = setup()
    g.launch('commission', { def: 'cm_la_same' }, ORIGIN)
    for (let i = 0; i < 3; i++) {
      enterStage(g)
      await clear(g)
    }
    expect(readRun(g.state)).toBeNull()
    g.launch('commission', { def: 'cm_la_same' }, ORIGIN)
    expect(runOf(g).cleared).toBeUndefined()
    expect(runOf(g).last_pos).toBeUndefined()
    enterStage(g)
    expect(here(g).at).toEqual(E3)
    expect(standing(g)).toEqual(['G1'])
  })

  it('4274 接著走時這一段的目標一進來就已經成立（例：兩段都走到 G1）：選完路就做完這一段（里程碑接在選路後面），不用再走一步', () => {
    const g = setup()
    g.launch('commission', { def: 'cm_la_reach' }, ORIGIN)
    enterStage(g)
    expect(g.gridMove([5, 2]).status).toBe('applied')
    expect(runOf(g)).toMatchObject({ stage: 2, step: 'face', last_pos: { at: [5, 2] } })
    const reports = enterStage(g)
    expect(reports.map((r) => r.action)).toContain('commission.milestone')
    expect(runOf(g)).toMatchObject({ stage: 3, step: 'face' })
  })
})

// ===================================================================================================================
// 二、「拿取」只在拿東西的那一段
// ===================================================================================================================

describe('0la-A 地圖上的「拿取」', () => {
  it('4275 T 的「拿取」只在這一段的目標是拿東西、而且是要拿的那個 T 上列出來（ext.take）；打倒守衛、走到、擲骰的段 T 上沒有「拿取」，硬按丟錯；擲骰的格子只留擲骰（checkGoal）', () => {
    const g = setup()
    g.launch('commission', { def: 'cm_la_goals' }, ORIGIN)
    const Ts: Array<[string, Pt]> = [['T1', [1, 1]], ['T2', [3, 1]], ['T3', [1, 5]]]
    const takeOn = (): string[] => Ts.filter(([, at]) => { stand(g, at); return usesHere(g).includes('拿取') }).map(([id]) => id)
    // 第 1 段：打倒守衛（沒有人）
    enterStage(g)
    expect(extOf(g).take).toBeUndefined()
    expect(takeOn()).toEqual([])
    stand(g, [1, 1])
    expect(() => exploreFeature.useHere(kx(g), g.state, 'take')).toThrow('這一格沒有「拿取」可以做。')
    // 沒有守衛就算打贏了；站到 ★（遭遇點 !1 (6,2)）旁邊就做完
    stand(g, [6, 3])
    expect(runOf(g).stage).toBe(2)
    // 第 2 段：走到 T1（站上 T1 就做完，所以只看另外兩個 T）
    enterStage(g)
    expect(extOf(g).take).toBeUndefined()
    const others = (): string[] => Ts.filter(([id, at]) => id !== 'T1' && (stand(g, at), usesHere(g).includes('拿取'))).map(([id]) => id)
    expect(others()).toEqual([])
    stand(g, [1, 1])
    expect(runOf(g).stage).toBe(3)
    // 第 3 段：擲骰（T2）——格子上只有擲骰，沒有「拿取」
    enterStage(g)
    expect(takeOn()).toEqual([])
    stand(g, [3, 1])
    expect(checkBlock(g.k, g.state)).toBeNull()
    expect(usesHere(g)).not.toContain('拿取')
    for (let i = 0; i < 20 && runOf(g).stage === 3; i++) g.commit(checkGoal(g.k, g.state))
    expect(runOf(g).stage).toBe(4)
    // 第 4 段：拿 T3——只有 T3 有「拿取」
    enterStage(g)
    expect(extOf(g).take).toBe('T3')
    expect(takeOn()).toEqual(['T3'])
    stand(g, [1, 5])
    g.commit(exploreFeature.useHere(kx(g), g.state, 'take'))
    expect(commissionView(g.k, g.state)!.goal).toMatchObject({ at: { marker: 'X1' } })
  })
})

// ===================================================================================================================
// 三、正式包的押金（fx_lian_c_1a）第 2 → 3 段
// ===================================================================================================================

const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }
const ATTRS = ['body', 'reflex', 'intellect', 'charm', 'resolve', 'tech'] as const

/** 蜂巢出身、照建議的裝備與橋建角（和 0eh、0iw-B 的測試同一份）。 */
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
  const o = g.k.content.get('origin', 'hive') as { favor?: { choose_one?: string[] }; suggested?: { gear?: unknown[]; bridge?: string } } | undefined
  const favor = o?.favor?.choose_one?.[0]
  return {
    name: '露', gender: 'female', age: 24, origin: 'hive', ...(favor ? { originChoice: { favor } } : {}), attrPick, attrBonus, skills: {}, perks: [],
    ...(o?.suggested?.gear ? { gear: o.suggested.gear } : {}), ...(o?.suggested?.bridge ? { bridge: o.suggested.bridge } : {}),
  } as CreationDraft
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
/** 押金的第 n 段（現實面）的地圖。 */
const depositMap = (g: Game, n: number): unknown => (g.k.content.get('commission', 'fx_lian_c_1a') as Rec).stages[n - 1].faces.meat.map

describe('0la-A 正式包：押金的第 2 → 3 段', () => {
  it('4276 押金第 2、3 段都在小辦公室：第 3 段從第 2 段做完的地方（主管室的辦公桌旁）接著走；保險櫃（T1）上沒有「拿取」，只有擲骰，擲過就做完', async () => {
    const g = formalGame(11)
    expect(depositMap(g, 2)).toBe(M)
    expect(depositMap(g, 3)).toBe(M)
    g.launch('commission', { def: 'fx_lian_c_1a' }, ORIGIN)
    // 第 1、2 段：強攻一路打到底（第 1 段在哪張圖都可以；0la-C 會改它）
    for (const n of [1, 2]) {
      expect(runOf(g).stage).toBe(n)
      enterStage(g)
      clearEvents(g)
      await clear(g, () => clearEvents(g))
      clearEvents(g)
    }
    const run = runOf(g)
    expect(run).toMatchObject({ stage: 3, step: 'face', last_pos: { stage: 2, map: M } })
    const end = run.last_pos!.at
    const reports = enterStage(g)
    clearEvents(g)
    expect(here(g).at, '第 3 段不從入口開始').toEqual(end)
    expect(notesOf(reports)).toContain('接著上一段做完的地方走，不必從入口重新進來。')
    expect(extOf(g).take).toBeUndefined()
    // 走到保險櫃（主管室的門第 2 段開過，照開）
    const safe = commissionView(g.k, g.state)!.goal!.at!.at as Pt
    expect(g.gridMove(safe).status).toBe('applied')
    clearEvents(g)
    expect(here(g).at).toEqual(safe)
    expect(usesHere(g)).not.toContain('拿取')
    expect(checkBlock(g.k, g.state)).toBeNull()
    for (let i = 0; i < 20 && readRun(g.state)?.stage === 3; i++) {
      g.commit(checkGoal(g.k, g.state))
      clearEvents(g)
    }
    expect(readRun(g.state), '擲過保險櫃，押金做完').toBeNull()
  })
})
