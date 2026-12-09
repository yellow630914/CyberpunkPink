// 驗收測試：dev/work/M7-world-gaps.md（cpp-feature；推遲功能補接 第 B11 批）。
// 規格：SITES 1.3 節（守備、增援）、第 11 節（任務區域：刷新、安全點、淹水）、第 15 節（hazard、alarm_minutes）；DISTRICTS 1.3、第 2 節；DOWNTIME 第 2 節（睡一覺）、6.2 節（淹水）；
//   DATA 14.4（要地與任務區域的欄位）、14.12 與 15.3（逐筆剔除）；dev/adr/0021 W100、W104、W108、W109；不變式 1640～1659。
// 內容一律用測試自帶的最小假資料：一塊街區（b_street：F1～F8 是八處入口設施）；
//   要地 s_haz（三層；hazard）、s_alarm（一層，兩個入口：force 寫了 alarm_minutes、quiet 沒寫；reinforce）；
//   任務區域 a_camp（營地）、a_week（每週輪替三張小圖）、a_tide（潮汐，三層）、a_rain（區域狀態淹水）、a_state（區域狀態重擺）、a_regen（整張重新生成）。
// 戰鬥：贏的敵人一滴血、閃避 -30（和 M6-sites、M6-areas 同一招）。

import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { Change, ContentPack, Feature, Report, ReportDraft, SheetDef, SpecialMapEntry } from '../../src'
import { ActionBlocked, ContentError, gridView, instanceDef, markersInLayout, placeOf, sheetProblems, toMinutes, validateState, weekNumberOf, weekStartOf } from '../../src'
import { directorFeature, eventRunFeature } from '../../src/features/director'
import { defeatFeature } from '../../src/features/defeat'
import { exploreFeature } from '../../src/features/explore'
import { questFeature } from '../../src/features/quest'
import {
  DEFAULT_AREA_RULES, alarmLeft, areaMapIdAt, areaOf, areaProblems, areaRuleProblems, areaRules, areaView, areasOf, floodActive, floodBlock, floodedFloors, genSpecOf, hazardOf, hazardProblems,
  readRun, readSites, regenMap, siteProblems, sitesFeature, startArea, startSite, tideHigh,
} from '../../src/features/sites'
import { arrive, worldFeature } from '../../src/features/world'
import { TEST_COMBAT, enemyUnit, makeGame, makePack, playOut, stateHash, testWeapon } from '../../src/testkit'

type Rec = Record<string, unknown>

// ---- 內容 ----------------------------------------------------------------------------------------------------------------------

const KIND_OF: Record<string, string> = { M: 'foe', P: 'trap', L: 'loot' }

/** 標記照版面數出來寫進 cells（每一個要有 name；M、P、L 要有 kind）。 */
function sheetOf(id: string, name: string, layout: string[], o: { links?: SheetDef['links']; dark?: boolean; camp?: string[] } = {}): SheetDef {
  const base = { id, name, size: [layout[0]!.length, layout.length] as [number, number], layout, ...(o.links ? { links: o.links } : {}), ...(o.dark ? { dark: true } : {}) } as SheetDef
  const cells = markersInLayout(base).filter((m) => m.mark !== '!').map((m) => ({
    id: m.id, at: m.at, mark: m.mark, name: `標記 ${m.id}`,
    ...(KIND_OF[m.mark] ? { kind: KIND_OF[m.mark]! } : {}),
    ...(o.camp?.includes(m.id) ? { kind: 'camp' } : {}),
  }))
  return { ...base, cells }
}
const mapOf = (id: string, kind: 'site' | 'area', sheets: SheetDef[]): SpecialMapEntry => ({ id, kind, size: [sheets[0]!.size[0], sheets[0]!.size[1]], sheets })

// 要地：每一層一條走廊（y = 1），E 在 (0,1)、往下的樓梯在 (13,1)、往上的在 (0,1)
const W14 = '##############'
const HZ1 = sheetOf('h1', '一層', [W14, 'E............>', W14], { links: [{ at: [[13, 1]], to: 'h2' }] })
const HZ2 = sheetOf('h2', '二層', [W14, '<............>', W14], { links: [{ at: [[0, 1]], to: 'h1' }, { at: [[13, 1]], to: 'h3' }] })
const HZ3 = sheetOf('h3', '三層', [W14, '<............#', W14], { links: [{ at: [[0, 1]], to: 'h2' }] })
const MAP_HAZ = mapOf('map_haz', 'site', [HZ1, HZ2, HZ3])
const MAP_ALARM = mapOf('map_alarm', 'site', [sheetOf('a1', '大廳', [W14, 'E............#', W14])])

// 任務區域
const LONE = ['#########', 'E.......#', '#.M.P.L.#', '#......R#', '#########']
const MAP_CAMP = mapOf('map_camp', 'area', [sheetOf('c1', '營地一層', ['#########', 'E.......#', '#R.....R#', '#########'], { camp: ['R2'] })])
const MAP_W0 = mapOf('map_w0', 'area', [sheetOf('wa', '週甲', LONE)])
const MAP_W1 = mapOf('map_w1', 'area', [sheetOf('wb', '週乙', LONE)])
const MAP_W2 = mapOf('map_w2', 'area', [sheetOf('wc', '週丙', LONE)])
const T1 = ['#########', 'E.......>', '#......R#', '#########']
const T2 = ['#########', '<.......>', '#R......#', '#########']
const T3 = ['#########', '<.......#', '#R......#', '#########']
const MAP_TIDE = mapOf('map_tide', 'area', [
  sheetOf('t1', '岸邊', T1, { links: [{ at: [[8, 1]], to: 't2' }] }),
  sheetOf('t2', '淹水的下層', T2, { links: [{ at: [[0, 1]], to: 't1' }, { at: [[8, 1]], to: 't3' }] }),
  sheetOf('t3', '最深處', T3, { links: [{ at: [[0, 1]], to: 't2' }] }),
])
const MAP_STATE = mapOf('map_state', 'area', [sheetOf('s1', '一層', LONE)])
// 整張重新生成：兩層 13 × 9
const G1 = ['#############', 'E...........>', '#.M..P..L..R#', '#...........#', '#...........#', '#...........#', '#...........#', '#...........#', '#############']
const G2 = ['#############', '<...........#', '#.M..P..L..R#', '#...........#', '#...........#', '#...........#', '#...........#', '#...........#', '#############']
const MAP_REGEN = mapOf('map_regen', 'area', [
  sheetOf('g1', '生成一層', G1, { links: [{ at: [[12, 1]], to: 'g2' }] }),
  sheetOf('g2', '生成二層', G2, { links: [{ at: [[0, 1]], to: 'g1' }] }),
])

const street = (id: string, name: string): SpecialMapEntry => ({
  id: `m_${id}`, kind: 'block', size: [20, 5],
  sheets: [{
    id: 'street', name, size: [20, 5], layout: ['####################', '#F.F.F.F.F.F.F.F...#', 'E..................E', '#..................#', '####################'],
    cells: [
      ...[1, 3, 5, 7, 9, 11, 13, 15].map((x, i) => ({ id: `F${i + 1}`, at: [x, 1] as [number, number], mark: 'F', name: `入口 ${i + 1}` })),
      { id: 'E1', at: [0, 2], mark: 'E', name: '西口' }, { id: 'E2', at: [19, 2], mark: 'E', name: '東口' },
    ],
  }],
})

const hit = (name: string) => ({ from: 'unit', unit: enemyUnit('minion', 1, { name, hp: { now: 1, max: 45 }, evade: -30 }) as unknown as Rec })
const CASH = (n: number) => [{ kind: 'cash', amount: n }]
const ENCOUNTERS = { foe: { foes: [hit('鼠型無人機')], faction: 'hizakura', cover: 'sparse' } }
const TRAPS = { trap: { name: '漏電的管線', fail: CASH(-20) } }
const CACHES = { loot: { give: CASH(30) } }

const E1 = (floor: number | string = 1) => ({ floor, at: 'E1' })
const SITE_HAZ = {
  id: 's_haz', name: '壓抑塔', district: 'd1', grade: 2, map: 'map_haz',
  floors: [
    { id: 'h1', name: '一層', hazard: { strain_per_stage: 3 } },
    { id: 'h2', name: '二層', hazard: { resist: { attr: 'resolve', dc: 14 }, fail: { immersion: 2, load: 5 } } },
    { id: 'h3', name: '三層' },
  ],
  entries: [{ id: 'door', name: '正門', from: { block: 'b_street', facility: 'F1' }, land: E1() }],
}
const SITE_ALARM = {
  id: 's_alarm', name: '警衛站', district: 'd1', grade: 2, map: 'map_alarm',
  floors: [{ id: 'a1', name: '大廳' }],
  entries: [
    { id: 'force', name: '強闖', from: { block: 'b_street', facility: 'F2' }, land: E1(), alarm_minutes: 5 },
    { id: 'quiet', name: '側門', from: { block: 'b_street', facility: 'F2' }, land: E1() },
  ],
  reinforce: { foes: [hit('增援保全')], faction: 'hizakura' },
}
const SITE_NO_REINFORCE = { ...SITE_ALARM, reinforce: undefined }

const area = (id: string, fac: string, map: string, o: Rec = {}): Rec => ({
  id, name: id, district: 'd1', grade: 2, map, entrance: { block: 'b_street', facility: fac }, light: 'lit', refresh: { mode: 'never' },
  encounters: ENCOUNTERS, traps: TRAPS, caches: CACHES, ...o,
})
const TIDE = { per_day: 2, high_hours: 3 }
const A_CAMP = area('a_camp', 'F3', 'map_camp', { encounters: {}, traps: {}, caches: {} })
const A_WEEK = area('a_week', 'F4', 'map_w0', { rotate: ['map_w1', 'map_w2'], refresh: { mode: 'week' } })
const A_TIDE = area('a_tide', 'F5', 'map_tide', { encounters: {}, traps: {}, caches: {}, flood: { floors: ['t2', 't3'], tide: TIDE } })
const A_RAIN = area('a_rain', 'F6', 'map_tide', { encounters: {}, traps: {}, caches: {}, flood: { floors: ['t2', 't3'], state: 'flooded' } })
const A_STATE = area('a_state', 'F7', 'map_state', { refresh: { mode: 'state', state: 'flooded' } })
const A_REGEN = area('a_regen', 'F8', 'map_regen', { refresh: { mode: 'regen' } })

const opt = (id: string, text: string, o: Rec = {}): Rec => ({ id, text, outcomes: { any: [] }, ...o })
const df = (id: string, o: Rec = {}): Rec => ({ id, name: id, kind: 'generic', factions: [], fails_commission: true, versions: { default: { text: `${id}：開頭。`, stages: [{ options: [opt('o1', '繼續。')] }] } }, ...o })

const BASE: Record<string, Rec[]> = {
  special_map: [street('street', '後巷'), street('other', '隔壁'), MAP_HAZ, MAP_ALARM, MAP_CAMP, MAP_W0, MAP_W1, MAP_W2, MAP_TIDE, MAP_STATE, MAP_REGEN] as unknown as Rec[],
  facility_type: [{ id: 'fac_door', name: '門' }],
  district: [{ id: 'd1', name: '舊城', grade: 1, price_mult: 1, blocks: ['b_street', 'b_other'] }],
  block: [
    {
      id: 'b_street', district: 'd1', name: '後巷', kind: 'block', map: 'm_street', exits: { E2: { to: 'b_other', arrive: 'E1' } },
      facilities: Object.fromEntries(['F1', 'F2', 'F3', 'F4', 'F5', 'F6', 'F7', 'F8'].map((f) => [f, { type: 'fac_door', name: `門${f}` }])),
    },
    { id: 'b_other', district: 'd1', name: '隔壁', kind: 'block', map: 'm_other', exits: { E1: { to: 'b_street', arrive: 'E2' } }, facilities: {} },
  ],
  faction: [{ id: 'hizakura', name: '緋櫻重工', short: '緋櫻', class: 'corp' }],
  event_scope: [
    { id: 'street', triggers: { enter_block: 0 }, cooldown_hours: 0, repeat_days: 0, lost: 'drop' },
    { id: 'site', triggers: { enter_floor: 0 }, cooldown_hours: 0, repeat_days: 0, lost: 'drop' },
    { id: 'area', triggers: { enter_floor: 0, open: 0, rest: 0 }, cooldown_hours: 0, repeat_days: 0, lost: 'drop' },
  ],
  enemy: [],
  district_state: [{ id: 'flooded', name: '淹水', text: '積水漫過了街。', days: [1, 2] }],
  item: [{ id: 'rock', name: '石頭', desc: '一塊石頭。', category: 'misc', size: 1, legal: 'free', tags: [], grade: 1 }],
  defeat_event: [df('df_plain', { default: true })],
  site: [SITE_HAZ, SITE_ALARM],
  area: [A_CAMP, A_WEEK, A_TIDE, A_RAIN, A_STATE, A_REGEN],
}

// ---- 替身 ----

const stub: Feature = {
  id: 'world_gaps_stub',
  install(k) {
    k.content.defineKind({ kind: 'enemy', owner: 'world_gaps_stub', validate: () => [] })
    // 休息做完的掛點：記下是哪一種休息、睡在哪
    k.hooks.on('rest.done', 'world_gaps_stub', ({ kind, spot }) => [
      { op: 'flag', key: `rest_done:${kind}`, value: true }, ...(spot !== undefined ? [{ op: 'flag', key: `rest_spot:${spot}`, value: true }] : []),
    ] as Change[])
  },
}
const GEAR = { id: 'test_gear', install(k: { battle: { loadout(o: string, fn: () => unknown): void } }) { k.battle.loadout('test_gear', () => ({ weapons: [testWeapon('pistol', 5)] })) } } as unknown as Feature

interface Rig {
  content?: Partial<Record<string, Rec[]>>
  seed?: number
  hour?: number
  day?: number
}

function rig(o: Rig = {}) {
  const features: Feature[] = [worldFeature, exploreFeature, TEST_COMBAT, GEAR, stub, directorFeature, eventRunFeature, defeatFeature, sitesFeature]
  const content: Record<string, Rec[] | undefined> = { ...BASE, ...o.content }
  for (const key of Object.keys(content)) if (content[key] === undefined) delete content[key]
  return makeGame({
    features, content: [{ id: 'gaps_test', content: content as unknown as ContentPack['content'] }], seed: o.seed ?? 3,
    pc: { attrs: { tech: 10, intellect: 10, body: 20, resolve: 10 }, skills: {} },
    patch: { money: { cred: 0, cash: 100 }, time: { day: o.day ?? 3, hour: o.hour ?? 10, minute: 0 } },
  }).game
}
type G = ReturnType<typeof rig>

const draftOf = (changes: Change[]): ReportDraft => ({ kind: 'system', action: 'sites.test', location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' } })
const commit = (g: G, changes: Change[]): Report[] => g.commit(draftOf(changes))
const go = (g: G, block: string, at?: string): Report[] => g.commit(arrive(g.k, g.state, block, at))
const usesHere = (g: G) => gridView(g.k, g.state)?.here.uses ?? []
const useIds = (g: G): string[] => usesHere(g).map((u) => u.id)
const use = (g: G, id: string): Report[] => g.commit(sitesFeature.useHere(g.k, g.state, id))
const pos = (g: G): [number, number] => [g.state.maps.at!.x, g.state.maps.at!.y]
const at = (g: G) => g.state.maps.at
const run = (g: G) => readRun(g.state)
const instOf = (g: G) => g.state.maps.instances[at(g)!.map]!
const pc = (g: G) => g.state.actors[g.state.pc!]!
const minutes = (g: G): number => toMinutes(g.state.time)
const text = (rs: Report[]): string => JSON.stringify(rs.map((r) => [r.outcome, r.timeline]))
const tags = (rs: Report[]): string[] => rs.flatMap((r) => r.timeline.map((b) => b.tag ?? ''))
const foes = (g: G): string[] => Object.values(g.state.battle!.units).filter((u) => u.side === 'foe').map((u) => u.name)

function walk(g: G, to: [number, number] | 'north' | 'south' | 'east' | 'west'): Report[] {
  const r = g.gridMove(to)
  expect(r.status, r.reason).toBe('applied')
  return r.reports
}
async function winFight(g: G): Promise<void> {
  expect(playOut(g).outcome).toBe('win')
  await g.finishBattle()
}
const loadCap = (g: G): number | null => (g.k.stats.hasStat('load_cap') ? g.k.stats.stat(g.state, g.state.pc!, 'load_cap') : null)

const enterSite = (g: G, site: string, entry: string, fac: string): Report[] => {
  go(g, 'b_street', fac)
  return use(g, `sites.enter:${site}:${entry}`)
}
const enterArea = (g: G, id: string, fac: string): Report[] => {
  go(g, 'b_street', fac)
  return use(g, `sites.area:${id}`)
}
const leaveArea = (g: G, id: string): Report[] => use(g, `sites.exit:${id}`)

// ================================================================================================================================

describe('要地的層危害 hazard（1640、1641）', () => {
  it('1640 進一層：感載 +strain_per_stage；進來那份報告有 site.hazard 的拍子；沒寫 hazard 的層沒有', () => {
    const g = rig()
    expect(hazardOf(g.k.content.get('site', 's_haz') as never, 'h1')).toEqual({ strain_per_stage: 3 })
    expect(hazardOf(g.k.content.get('site', 's_haz') as never, 'h3')).toBeNull()
    expect(pc(g).load).toBe(0)
    const rs = enterSite(g, 's_haz', 'door', 'F1')
    expect(rs.map((r) => r.action)).toEqual(['sites.go', 'sites.enter'])
    expect(pc(g).load).toBe(3)
    expect(tags(rs)).toContain('site.hazard')
    // 這一層沒有 resist：不擲、不用亂數
    expect(tags(rs)).not.toContain('grid.roll')
  })

  it('1640 感載夾在感載上限 −1：strain_per_stage 寫 100 也只加到上限 −1；已經在上限 −1 就什麼都不加', () => {
    const big = { ...SITE_HAZ, floors: [{ id: 'h1', name: '一層', hazard: { strain_per_stage: 100 } }, SITE_HAZ.floors[1], SITE_HAZ.floors[2]] }
    const g = rig({ content: { site: [big, SITE_ALARM] } })
    const cap = loadCap(g)
    enterSite(g, 's_haz', 'door', 'F1')
    expect(pc(g).load).toBe(cap === null ? 100 : cap - 1)
    if (cap !== null) {
      const before = stateHash(g.state)
      walk(g, [13, 1]) // 往下一層：h2 的感載加 0、擲檢定
      expect(pc(g).load).toBeGreaterThanOrEqual(cap - 1)
      expect(stateHash(g.state)).not.toBe(before)
    }
  })

  it('1640 走樓梯換層：接一份 sites.hazard 報告（followUps）；resist 擲 rollCheck、帶 grid.roll；失敗沉溺 +2、感載 +5，成功什麼都不加；兩種結果都會出現', () => {
    let ok = 0
    let failed = 0
    for (let seed = 1; seed <= 16; seed++) {
      const g = rig({ seed })
      enterSite(g, 's_haz', 'door', 'F1')
      expect(pc(g).load).toBe(3)
      const sink0 = pc(g).sink
      const seq0 = g.state.rng
      const rs = walk(g, [13, 1])
      expect(rs.map((r) => r.action)).toEqual(['grid.move', 'sites.hazard'])
      expect(placeOf(g.state)).toMatchObject({ where: 'site', id: 's_haz', floor: 2, sheet: 'h2' })
      const hz = rs[1]!
      const roll = hz.timeline.find((b) => b.tag === 'grid.roll')!
      expect(roll.roll).toMatchObject({ attr: 'resolve', dc: 14 })
      expect(roll.data).toMatchObject({ site: 's_haz', floor: 'h2', hazard: true })
      const good = roll.roll!.degree === 'critical' || roll.roll!.degree === 'success'
      expect(roll.data!.ok).toBe(good)
      expect(hz.changes.some((c) => c.op === 'rng')).toBe(true)
      expect(g.state.rng).not.toEqual(seq0)
      if (good) {
        ok += 1
        expect(pc(g).load).toBe(3)
        expect(pc(g).sink).toBe(sink0)
        expect(hz.outcome.result).toBe('hazard')
      } else {
        failed += 1
        expect(pc(g).sink).toBe(sink0 + 2)
        expect(pc(g).load).toBe(Math.min(3 + 5, (loadCap(g) ?? 999) - 1))
        expect(hz.outcome.result).toBe('hazard_failed')
        expect(hz.outcome.summary).toMatch(/沒有撐住/)
      }
    }
    expect(ok).toBeGreaterThan(0)
    expect(failed).toBeGreaterThan(0)
  })

  it('1640 同一個存檔同一次進來擲出來一樣（亂數用途是要地、層、第幾次進來）；不同次進來可以不一樣', () => {
    const roll = (seed: number) => {
      const g = rig({ seed })
      enterSite(g, 's_haz', 'door', 'F1')
      return walk(g, [13, 1])[1]!.timeline.find((b) => b.tag === 'grid.roll')!.roll!.natural
    }
    for (const seed of [1, 2, 3, 4]) expect(roll(seed)).toBe(roll(seed))
    expect(new Set([1, 2, 3, 4, 5, 6, 7, 8].map(roll)).size).toBeGreaterThan(1)
  })

  it('1641 同一層裡走動不重算；每換一次層算一次（走回去再走下來，h1、h2 各再算一次）', () => {
    const g = rig({ seed: 2 })
    enterSite(g, 's_haz', 'door', 'F1')
    expect(pc(g).load).toBe(3)
    walk(g, [6, 1])
    walk(g, [2, 1])
    expect(pc(g).load).toBe(3)
    walk(g, [13, 1]) // → h2（resist）
    const afterH2 = pc(g).load
    walk(g, [5, 1])
    walk(g, [8, 1])
    expect(pc(g).load).toBe(afterH2)
    // 走回 h1（0,1 是回去的連接格）：h1 的感載再 +3（夾在上限 −1）
    const rs = walk(g, [0, 1])
    expect(placeOf(g.state)).toMatchObject({ sheet: 'h1' })
    expect(rs.map((r) => r.action)).toEqual(['grid.move', 'sites.hazard'])
    expect(pc(g).load).toBe(Math.min(afterH2 + 3, (loadCap(g) ?? 999) - 1))
  })

  it('1641 沒有 hazard 的層（h3）：走樓梯過去不接報告；事件的 move 換到有 hazard 的那一層：同一份報告帶拍子、感載照加', () => {
    const g = rig({ seed: 4 })
    enterSite(g, 's_haz', 'door', 'F1')
    walk(g, [13, 1])
    walk(g, [13, 1])
    expect(placeOf(g.state)).toMatchObject({ sheet: 'h3' })
    const l3 = pc(g).load
    const drafts = startSite(g.k, g.state, { site: 's_haz', floor: 'h1' })
    expect(drafts).toHaveLength(1)
    expect(drafts[0]!.timeline.some((b) => b.tag === 'site.hazard')).toBe(true)
    g.commit(drafts[0]!)
    expect(placeOf(g.state)).toMatchObject({ sheet: 'h1' })
    expect(pc(g).load).toBe(Math.min(l3 + 3, (loadCap(g) ?? 999) - 1))
    // 換到沒有 hazard 的層（h3）：沒有任何拍子
    const to3 = startSite(g.k, g.state, { site: 's_haz', floor: 'h3' })
    expect(to3[0]!.timeline.map((b) => b.tag)).toEqual(['site.floor'])
  })

  it('1641 不是要地不讀：任務區域與街上不會被 hazard 影響；沒有主角的狀態不算', () => {
    const g = rig()
    enterArea(g, 'a_camp', 'F3')
    expect(pc(g).load).toBe(0)
    expect(readRun(g.state)).toMatchObject({ kind: 'area' })
  })
})

// ================================================================================================================================

describe('要地入口的警報與增援 alarm_minutes、reinforce（1642、1643）', () => {
  it('1642 強闖入口：進來那份報告有 site.alarm 的拍子、run.alarm.at＝進來那一刻＋分鐘、alarmLeft 是 5；側門沒有警報', () => {
    const g = rig()
    const t0 = minutes(g)
    const rs = enterSite(g, 's_alarm', 'force', 'F2')
    expect(tags(rs)).toContain('site.alarm')
    expect(run(g)).toMatchObject({ kind: 'site', id: 's_alarm', entry: 'force', alarm: { at: t0 + 5 } })
    expect(alarmLeft(g.state)).toBe(5)

    const h = rig()
    const rs2 = enterSite(h, 's_alarm', 'quiet', 'F2')
    expect(tags(rs2)).not.toContain('site.alarm')
    expect(run(h)!.alarm).toBeUndefined()
    expect(alarmLeft(h.state)).toBeNull()
    // 沒有警報：走路照舊不花時間
    const t1 = minutes(h)
    walk(h, [10, 1])
    expect(minutes(h)).toBe(t1)
  })

  it('1642 警報進行中每走一步花 1 分鐘（alarm_step_minutes）；alarmLeft 跟著減；時間到了的那一步在那一格開打，origin.ext.sites.reinforce 是 true', async () => {
    const g = rig()
    const t0 = minutes(g)
    enterSite(g, 's_alarm', 'force', 'F2')
    walk(g, [2, 1])
    expect(minutes(g)).toBe(t0 + 2)
    expect(alarmLeft(g.state)).toBe(3)
    expect(g.state.battle).toBeFalsy()
    const rs = walk(g, [10, 1])
    expect(g.state.battle).toBeTruthy()
    expect(pos(g)).toEqual([5, 1])
    expect(foes(g)).toEqual(['增援保全'])
    expect(g.state.battle!.origin.ext).toMatchObject({ sites: { site: 's_alarm', reinforce: true } })
    expect(g.state.battle!.origin.faction).toBe('hizakura')
    expect(minutes(g)).toBe(t0 + 5)
    expect(run(g)!.alarm).toEqual({ at: t0 + 5, done: true })
    expect(alarmLeft(g.state)).toBeNull()
    expect(rs.length).toBeGreaterThan(0)
    // 打贏之後再走：不再響、走路不再花時間
    await winFight(g)
    expect(run(g)).toMatchObject({ kind: 'site' })
    const t1 = minutes(g)
    walk(g, [10, 1])
    expect(minutes(g)).toBe(t1)
    expect(g.state.battle).toBeFalsy()
  })

  it('1643 沒寫 reinforce：時間到了只說「警報響了，不過沒有人趕來。」、不開打；一次警報只響一次', () => {
    const g = rig({ content: { site: [SITE_HAZ, SITE_NO_REINFORCE as Rec] } })
    enterSite(g, 's_alarm', 'force', 'F2')
    const rs = walk(g, [8, 1])
    expect(g.state.battle).toBeFalsy()
    expect(text(rs)).toContain('警報響了，不過沒有人趕來。')
    expect(run(g)!.alarm).toMatchObject({ done: true })
    const t1 = minutes(g)
    const rs2 = walk(g, [12, 1])
    expect(text(rs2)).not.toContain('警報響了')
    expect(minutes(g)).toBe(t1)
  })

  it('1643 載入警告：有入口寫了 alarm_minutes 卻沒寫 reinforce', () => {
    const g = rig({ content: { site: [SITE_HAZ, SITE_NO_REINFORCE as Rec] } })
    expect(sitesFeature.warnings!(g.k)).toContain('要地 s_alarm（警衛站）有入口寫了 alarm_minutes 卻沒寫 reinforce：警報響了也不會有人趕來。')
    const clean = rig()
    expect(sitesFeature.warnings!(clean.k).join('')).not.toMatch(/alarm_minutes 卻沒寫 reinforce/)
  })

  it('1643 area_rule.alarm_step_minutes 是 0：走路不花時間、警報不動；別的活動花掉的時間到了，下一步響', () => {
    const g = rig({ content: { area_rule: [{ id: 'default', alarm_step_minutes: 0 }] } })
    expect(areaRules(g.k).alarm_step_minutes).toBe(0)
    enterSite(g, 's_alarm', 'force', 'F2')
    const t0 = minutes(g)
    walk(g, [10, 1])
    expect(minutes(g)).toBe(t0)
    expect(alarmLeft(g.state)).toBe(5)
    commit(g, [{ op: 'time', minutes: 7 }])
    expect(alarmLeft(g.state)).toBe(0)
    walk(g, [12, 1])
    expect(g.state.battle).toBeTruthy()
    expect(run(g)!.alarm).toMatchObject({ done: true })
  })

  it('1643 離開、重進：警報結束；事件的 move 進來不拉警報；進來之前的 run 重開', () => {
    const g = rig()
    enterSite(g, 's_alarm', 'force', 'F2')
    expect(alarmLeft(g.state)).toBe(5)
    walk(g, [0, 1])
    use(g, 'sites.leave:force')
    expect(run(g)).toBeNull()
    expect(alarmLeft(g.state)).toBeNull()
    enterSite(g, 's_alarm', 'quiet', 'F2')
    expect(run(g)!.alarm).toBeUndefined()

    // 事件的 move：預設入口是 force（第一個從街上來的），但不拉警報
    const h = rig()
    go(h, 'b_street', 'F2')
    for (const d of startSite(h.k, h.state, { site: 's_alarm' })) h.commit(d)
    expect(run(h)).toMatchObject({ kind: 'site', id: 's_alarm' })
    expect(run(h)!.alarm).toBeUndefined()
    expect(alarmLeft(h.state)).toBeNull()
  })
})

// ================================================================================================================================

describe('任務區域的長休與營地（1644、1645）', () => {
  it('1644 第 1 層的 E 列「睡一覺」；站上標了 kind: camp 的 R 也列；一般的 R 只有短休', () => {
    const g = rig()
    enterArea(g, 'a_camp', 'F3')
    expect(usesHere(g).find((u) => u.id === 'sites.camp')).toEqual({ id: 'sites.camp', name: '睡一覺', block: null })
    walk(g, [1, 2]) // R1：一般的安全點
    expect(useIds(g)).toContain('sites.rest')
    expect(useIds(g)).not.toContain('sites.camp')
    walk(g, [7, 2]) // R2：營地
    expect(useIds(g)).toContain('sites.rest')
    expect(usesHere(g).find((u) => u.id === 'sites.camp')).toEqual({ id: 'sites.camp', name: '睡一覺', block: null })
  })

  it('1644 睡一覺：花 480 分鐘、感載與餘韻歸零、生命回上限的一成、發 rest.done（sleep、spot camp）、本週計數器 +1、觸發點 rest；報告 sites.camp', () => {
    const g = rig()
    enterArea(g, 'a_camp', 'F3')
    const week = weekNumberOf(g.state.time, g.k.timeRules)
    commit(g, [{ op: 'actor.track', id: g.state.pc!, track: 'load', delta: 6 }, { op: 'actor.track', id: g.state.pc!, track: 'afterglow', delta: 4 }, { op: 'actor.track', id: g.state.pc!, track: 'hp', delta: -12 }])
    const hp0 = pc(g).hp
    const t0 = minutes(g)
    expect(pc(g).load).toBe(6)
    const rs = use(g, 'sites.camp')
    expect(rs.map((r) => r.action)).toEqual(['sites.camp'])
    expect(rs[0]!.outcome.result).toBe('camped')
    expect(rs[0]!.triggers).toEqual([{ point: 'rest', where: { place: 'area', area: 'a_camp', district: 'd1', floor: 'c1' } }])
    expect(minutes(g)).toBe(t0 + 480)
    expect(pc(g).load).toBe(0)
    expect(pc(g).afterglow).toBe(0)
    const max = g.k.stats.hasStat('max_hp') ? g.k.stats.stat(g.state, g.state.pc!, 'max_hp') : 20 + g.k.stats.effectiveAttr(g.state, g.state.pc!, 'body') * 2
    expect(pc(g).hp).toBe(Math.min(max, hp0 + Math.floor(max * 0.1)))
    expect(g.state.flags['rest_done:sleep']).toBe(true)
    expect(g.state.flags['rest_spot:camp']).toBe(true)
    expect(g.state.counters[`sleeps:${week}`]).toBe(1)
    expect(readSites(g.state).camped).toBe(t0 + 480)
    // 還在區裡、站在原地
    expect(run(g)).toMatchObject({ kind: 'area', id: 'a_camp' })
    expect(pos(g)).toEqual([0, 1])
  })

  it('1644 在營地的 R 睡一覺同樣可以；不是營地（走廊上、一般的 R）丟 ActionBlocked「這裡不是營地」', () => {
    const g = rig()
    enterArea(g, 'a_camp', 'F3')
    walk(g, [3, 1])
    expect(() => use(g, 'sites.camp')).toThrow(ActionBlocked)
    expect(() => use(g, 'sites.camp')).toThrow('這裡不是營地')
    walk(g, [1, 2])
    expect(() => use(g, 'sites.camp')).toThrow('這裡不是營地')
    walk(g, [7, 2])
    expect(use(g, 'sites.camp')[0]!.outcome.result).toBe('camped')
  })

  it('1645 兩次之間至少隔 16 小時（camp_gap_hours）：灰掉、原因句寫出過了幾小時；隔夠了就能睡；睡一次之後的 R 短休不受影響', () => {
    const g = rig()
    enterArea(g, 'a_camp', 'F3')
    use(g, 'sites.camp')
    const u = usesHere(g).find((x) => x.id === 'sites.camp')!
    expect(u.block).toMatch(/剛在營地睡醒，要再過 16 小時才能再睡/)
    expect(() => use(g, 'sites.camp')).toThrow(ActionBlocked)
    commit(g, [{ op: 'time', minutes: 15 * 60 }])
    expect(() => use(g, 'sites.camp')).toThrow(/剛在營地睡醒，要再過 1 小時才能再睡/)
    commit(g, [{ op: 'time', minutes: 60 }])
    expect(usesHere(g).find((x) => x.id === 'sites.camp')!.block).toBeNull()
    expect(use(g, 'sites.camp')[0]!.outcome.result).toBe('camped')
    expect(g.state.counters[`sleeps:${weekNumberOf(g.state.time, g.k.timeRules)}`]).toBeGreaterThanOrEqual(1)
    walk(g, [7, 2])
    expect(use(g, 'sites.rest')[0]!.outcome.result).toBe('rested')
  })

  it('1645 規則表 area_rule 多四欄：camp_minutes、camp_rate、camp_gap_hours、alarm_step_minutes；資料蓋掉預設；格式錯的欄位忽略、有問題句', () => {
    expect(DEFAULT_AREA_RULES).toMatchObject({ camp_minutes: 480, camp_rate: 0.1, camp_gap_hours: 16, alarm_step_minutes: 1 })
    const g = rig({ content: { area_rule: [{ id: 'default', camp_minutes: 60, camp_rate: 0.5, camp_gap_hours: 1 }] } })
    expect(areaRules(g.k)).toMatchObject({ camp_minutes: 60, camp_rate: 0.5, camp_gap_hours: 1, alarm_step_minutes: 1 })
    enterArea(g, 'a_camp', 'F3')
    const t0 = minutes(g)
    use(g, 'sites.camp')
    expect(minutes(g)).toBe(t0 + 60)
    commit(g, [{ op: 'time', minutes: 60 }])
    expect(() => use(g, 'sites.camp')).not.toThrow()
    const bad = areaRuleProblems(g.k, { id: 'default', camp_minutes: 0, camp_rate: 2, camp_gap_hours: -1, alarm_step_minutes: 99 })
    expect(bad.map((m) => m.split(' ')[0]).sort()).toEqual(['alarm_step_minutes', 'camp_gap_hours', 'camp_minutes', 'camp_rate'])
  })
})

// ================================================================================================================================

describe('每週輪替的小圖 refresh.mode: week（1646）', () => {
  const expectDef = (g: G): string => {
    const week = weekNumberOf(g.state.time, g.k.timeRules)
    return ['map_w0', 'map_w1', 'map_w2'][(((week - 1) % 3) + 3) % 3]!
  }

  it('1646 輪替表是 [map, ...rotate]，第 n 週用第 (n−1) mod 長度 張；areaMapIdAt 純函式', () => {
    const g = rig()
    const a = areaOf(g.k, 'a_week')!
    for (let w = 1; w <= 7; w++) {
      const at0 = weekStartOf(w, g.k.timeRules)
      expect(areaMapIdAt(g.k, { time: { day: Math.floor(at0 / 1440) + 1, hour: Math.floor((at0 % 1440) / 60), minute: at0 % 60 } }, a)).toBe(['map_w0', 'map_w1', 'map_w2'][(w - 1) % 3])
    }
    // 不是 week 的區永遠是 map
    expect(areaMapIdAt(g.k, g.state, areaOf(g.k, 'a_regen')!)).toBe('map_regen')
  })

  it('1646 進去開這一週輪到的圖；同一週再進來是同一份（用過的格子留著）；換了一週關掉舊的、開新一週的（不重擺）', () => {
    const g = rig()
    enterArea(g, 'a_week', 'F4')
    expect(instOf(g).def).toBe(expectDef(g))
    expect(instOf(g).ext).toMatchObject({ week: weekNumberOf(g.state.time, g.k.timeRules) })
    const first = at(g)!.map
    const sheetName = instanceDef(g.k, instOf(g)).sheets[0]!.name
    expect(['週甲', '週乙', '週丙']).toContain(sheetName)
    leaveArea(g, 'a_week')
    enterArea(g, 'a_week', 'F4')
    expect(at(g)!.map).toBe(first)
    leaveArea(g, 'a_week')
    // 下一週
    const week = weekNumberOf(g.state.time, g.k.timeRules)
    const next = weekStartOf(week + 1, g.k.timeRules) + 60 - minutes(g)
    commit(g, [{ op: 'time', minutes: next }])
    enterArea(g, 'a_week', 'F4')
    expect(at(g)!.map).not.toBe(first)
    expect(g.state.maps.instances[first]).toBeUndefined()
    expect(instOf(g).def).toBe(expectDef(g))
    expect(instOf(g).ext).toMatchObject({ week: week + 1 })
    expect(areaView(g.k, g.state)).toMatchObject({ refresh: { mode: 'week', nextDay: null } })
  })

  it('1646 連著三週輪完一圈回到第一張', () => {
    const g = rig()
    const seen: string[] = []
    for (let i = 0; i < 4; i++) {
      enterArea(g, 'a_week', 'F4')
      seen.push(instOf(g).def)
      leaveArea(g, 'a_week')
      const week = weekNumberOf(g.state.time, g.k.timeRules)
      commit(g, [{ op: 'time', minutes: weekStartOf(week + 1, g.k.timeRules) + 60 - minutes(g) }])
    }
    expect(seen[3]).toBe(seen[0])
    expect(new Set(seen).size).toBe(3)
  })

  it('1646 rotate 沒寫的 week 區：每週照舊是同一張（不輪替）', () => {
    const g = rig({ content: { area: [{ ...A_WEEK, rotate: undefined }, A_CAMP] } })
    enterArea(g, 'a_week', 'F4')
    expect(instOf(g).def).toBe('map_w0')
  })
})

// ================================================================================================================================

describe('淹水與漲潮 flood（1650、1651）', () => {
  const t = (hour: number, minute = 0) => ({ hour, minute })

  it('1650 tideHigh：每天 per_day 次、每次週期開頭起 high_hours 小時；offset_hours 往後挪', () => {
    const tide = { per_day: 2, high_hours: 3 }
    expect([0, 1, 2].map((h) => tideHigh(tide, t(h)))).toEqual([true, true, true])
    expect(tideHigh(tide, t(2, 59))).toBe(true)
    expect(tideHigh(tide, t(3))).toBe(false)
    expect(tideHigh(tide, t(11, 59))).toBe(false)
    expect(tideHigh(tide, t(12))).toBe(true)
    expect(tideHigh(tide, t(14, 59))).toBe(true)
    expect(tideHigh(tide, t(15))).toBe(false)
    const shifted = { ...tide, offset_hours: 5 }
    expect(tideHigh(shifted, t(4))).toBe(false)
    expect(tideHigh(shifted, t(5))).toBe(true)
    expect(tideHigh(shifted, t(7, 59))).toBe(true)
    expect(tideHigh(shifted, t(8))).toBe(false)
    expect(tideHigh(shifted, t(17))).toBe(true)
    expect(tideHigh({ per_day: 1, high_hours: 6 }, t(23, 59))).toBe(false)
    expect(tideHigh({ per_day: 1, high_hours: 6 }, t(5, 59))).toBe(true)
  })

  it('1650 sink（預設）：退潮時樓梯照走；漲潮時走上往淹水層的樓梯停在樓梯上、說明原因、換層不發生；水退了再走就下得去', () => {
    const g = rig({ hour: 10 })
    enterArea(g, 'a_tide', 'F5')
    expect(areaView(g.k, g.state)).toMatchObject({ flood: { active: false, blocked: [], mode: 'sink' } })
    walk(g, [7, 1])
    commit(g, [{ op: 'time', minutes: 3 * 60 }]) // 13:00：高潮
    expect(floodActive(g.k, g.state, areaOf(g.k, 'a_tide')!)).toBe(true)
    expect(areaView(g.k, g.state)).toMatchObject({ flood: { active: true, blocked: ['t2', 't3'], mode: 'sink' } })
    const rs = walk(g, [8, 1])
    expect(text(rs)).toContain('下面淹水了，水退下去之前過不去。')
    expect(placeOf(g.state)).toMatchObject({ floor: 1, sheet: 't1' })
    expect(pos(g)).toEqual([8, 1])
    expect(run(g)).toMatchObject({ floor: 't1' })
    // 水退（15:30）：走開再踩一次
    commit(g, [{ op: 'time', minutes: 150 }])
    expect(areaView(g.k, g.state)!.flood).toMatchObject({ active: false, blocked: [] })
    walk(g, [7, 1])
    walk(g, [8, 1])
    expect(placeOf(g.state)).toMatchObject({ floor: 2, sheet: 't2' })
    expect(run(g)).toMatchObject({ floor: 't2' })
  })

  it('1650 已經站在淹水層裡的人不受影響：漲潮了仍然可以走回岸邊、也可以往更深一層走；水不會困住人', () => {
    const g = rig({ hour: 10 })
    enterArea(g, 'a_tide', 'F5')
    walk(g, [8, 1]) // → t2
    expect(placeOf(g.state)).toMatchObject({ sheet: 't2' })
    commit(g, [{ op: 'time', minutes: 3 * 60 }]) // 高潮
    expect(floodActive(g.k, g.state, areaOf(g.k, 'a_tide')!)).toBe(true)
    walk(g, [7, 1])
    walk(g, [8, 1]) // t2 → t3（兩層都在淹水的層裡）
    expect(placeOf(g.state)).toMatchObject({ sheet: 't3' })
    walk(g, [1, 1])
    walk(g, [0, 1]) // 回 t2
    expect(placeOf(g.state)).toMatchObject({ sheet: 't2' })
    walk(g, [0, 1]) // 回 t1（出得來）
    expect(placeOf(g.state)).toMatchObject({ sheet: 't1' })
    // 站在 t1 要再下 t2：被擋
    walk(g, [7, 1])
    walk(g, [8, 1])
    expect(placeOf(g.state)).toMatchObject({ sheet: 't1' })
  })

  it('1650 open：只有淹水時才進得去那幾層；平時停在樓梯上、說明原因', () => {
    const open = { ...A_TIDE, flood: { floors: ['t2', 't3'], mode: 'open', tide: TIDE } }
    const g = rig({ hour: 10, content: { area: [open, A_CAMP] } })
    enterArea(g, 'a_tide', 'F5')
    expect(areaView(g.k, g.state)).toMatchObject({ flood: { active: false, blocked: ['t2', 't3'], mode: 'open' } })
    const rs = walk(g, [8, 1])
    expect(text(rs)).toContain('只有淹水的時候才進得去')
    expect(placeOf(g.state)).toMatchObject({ sheet: 't1' })
    walk(g, [7, 1])
    commit(g, [{ op: 'time', minutes: 3 * 60 }])
    expect(areaView(g.k, g.state)!.flood).toMatchObject({ active: true, blocked: [] })
    walk(g, [8, 1])
    expect(placeOf(g.state)).toMatchObject({ sheet: 't2' })
  })

  it('1651 區域狀態淹水（flood.state）：那種狀態在這一區進行中就是淹水；過了期就不是；別的區（街區）不相干', () => {
    const g = rig({ hour: 10 })
    const rain = areaOf(g.k, 'a_rain')!
    expect(floodActive(g.k, g.state, rain)).toBe(false)
    const now = minutes(g)
    commit(g, [{ op: 'district.add', inst: { state: 'flooded', district: 'd1', from: now, until: now + 2 * 1440, source: 'event' } }])
    expect(floodActive(g.k, g.state, rain)).toBe(true)
    // 別區的同一種狀態不算
    expect(floodActive(g.k, g.state, { ...rain, district: 'd_other' })).toBe(false)
    enterArea(g, 'a_rain', 'F6')
    expect(areaView(g.k, g.state)).toMatchObject({ flood: { active: true, blocked: ['t2', 't3'], mode: 'sink' } })
    walk(g, [8, 1])
    expect(placeOf(g.state)).toMatchObject({ sheet: 't1' })
    commit(g, [{ op: 'time', minutes: 3 * 1440 }])
    expect(areaView(g.k, g.state)!.flood).toMatchObject({ active: false, blocked: [] })
    walk(g, [7, 1])
    walk(g, [8, 1])
    expect(placeOf(g.state)).toMatchObject({ sheet: 't2' })
  })

  it('1651 floodBlock／floodedFloors 純函式；沒有 flood 的區 areaView.flood 是 null、floodActive 是 false', () => {
    const g = rig({ hour: 13 })
    const tide = areaOf(g.k, 'a_tide')!
    expect(floodBlock(g.k, g.state, tide, 't2', 't1')).toBe('下面淹水了，水退下去之前過不去。')
    expect(floodBlock(g.k, g.state, tide, 't3', 't1')).toBe('下面淹水了，水退下去之前過不去。')
    expect(floodBlock(g.k, g.state, tide, 't3', 't2')).toBeNull()
    expect(floodBlock(g.k, g.state, tide, 't2', 't2')).toBeNull()
    expect(floodBlock(g.k, g.state, tide, 't1', 't2')).toBeNull()
    expect(floodedFloors(g.k, g.state, tide)).toEqual(['t2', 't3'])
    const camp = areaOf(g.k, 'a_camp')!
    expect(floodActive(g.k, g.state, camp)).toBe(false)
    expect(floodedFloors(g.k, g.state, camp)).toEqual([])
    enterArea(g, 'a_camp', 'F3')
    expect(areaView(g.k, g.state)!.flood).toBeNull()
  })

  it('1651 事件的 move { area, floor } 不擋：漲潮時直接到淹水的那一層', () => {
    const g = rig({ hour: 13 })
    enterArea(g, 'a_tide', 'F5')
    expect(floodActive(g.k, g.state, areaOf(g.k, 'a_tide')!)).toBe(true)
    for (const d of startArea(g.k, g.state, { area: 'a_tide', floor: 't2' })) g.commit(d)
    expect(placeOf(g.state)).toMatchObject({ sheet: 't2' })
    expect(run(g)).toMatchObject({ floor: 't2' })
  })
})

// ================================================================================================================================

describe('區域狀態觸發的重擺 refresh.mode: state（1647）', () => {
  const entered = (rs: Report[]): boolean => rs.flatMap((r) => r.timeline).find((b) => b.tag === 'site.enter')!.data!.shuffled as boolean
  const addState = (g: G, days = 2): void => {
    const now = minutes(g)
    commit(g, [{ op: 'district.add', inst: { state: 'flooded', district: 'd1', from: now, until: now + days * 1440, source: 'event' } }])
  }

  it('1647 第一次進去用作者的版面；那種狀態每新發生一次（key 不同），下一次進去重擺一次；同一次進行中沿用', () => {
    const g = rig()
    expect(entered(enterArea(g, 'a_state', 'F7'))).toBe(false)
    const first = at(g)!.map
    leaveArea(g, 'a_state')
    // 狀態發生：重擺、開新的一份
    addState(g)
    expect(entered(enterArea(g, 'a_state', 'F7'))).toBe(true)
    const second = at(g)!.map
    expect(second).not.toBe(first)
    expect(g.state.maps.instances[first]).toBeUndefined()
    expect(instOf(g).ext).toMatchObject({ state_key: expect.stringMatching(/^a\d+$/) })
    leaveArea(g, 'a_state')
    // 還是同一次：沿用
    expect(entered(enterArea(g, 'a_state', 'F7'))).toBe(false)
    expect(at(g)!.map).toBe(second)
    leaveArea(g, 'a_state')
    // 過期、沒有進行中的：沿用
    commit(g, [{ op: 'time', minutes: 3 * 1440 }])
    expect(entered(enterArea(g, 'a_state', 'F7'))).toBe(false)
    expect(at(g)!.map).toBe(second)
    leaveArea(g, 'a_state')
    // 又發生一次（新的 key）：再重擺
    addState(g)
    expect(entered(enterArea(g, 'a_state', 'F7'))).toBe(true)
    expect(at(g)!.map).not.toBe(second)
  })

  it('1647 第一次進去時狀態已經在了：用作者的版面（不重擺），之後同一次不再擺；下一次新的才擺', () => {
    const g = rig()
    addState(g)
    expect(entered(enterArea(g, 'a_state', 'F7'))).toBe(false)
    const id = at(g)!.map
    leaveArea(g, 'a_state')
    expect(entered(enterArea(g, 'a_state', 'F7'))).toBe(false)
    expect(at(g)!.map).toBe(id)
  })

  it('1647 重擺只動 M、L（遭遇與藏貨）離 E、R 有距離；用過的格子回復', () => {
    const g = rig({ seed: 7 })
    enterArea(g, 'a_state', 'F7')
    leaveArea(g, 'a_state')
    addState(g)
    enterArea(g, 'a_state', 'F7')
    const def = instanceDef(g.k, instOf(g))
    expect(sheetProblems(def.sheets[0]!, def.sheets.map((x) => x.id), { minSpots: 0 })).toEqual([])
    expect(def.sheets[0]!.cells!.filter((m) => m.mark === 'M')).toHaveLength(1)
    expect(def.sheets[0]!.cells!.filter((m) => m.mark === 'E')).toHaveLength(1)
    expect(instOf(g).sheets.s1?.cells ?? {}).toEqual({})
  })
})

// ================================================================================================================================

describe('整張重新生成 refresh.mode: regen（1648、1649）', () => {
  const defOf = (g: G): SpecialMapEntry => instanceDef(g.k, instOf(g))
  const count = (s: SheetDef, mark: string): number => (s.cells ?? []).filter((m) => m.mark === mark).length

  it('1648 第一次進去就生成：每一層 id、名字、大小照樣板；第 1 層恰一個 E、其餘沒有；每層至少一個 R；M／P／L 的 kind 是區資料的鍵；過 sheetProblems；樓梯成對', () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const g = rig({ seed })
      const rs = enterArea(g, 'a_regen', 'F8')
      expect(rs.flatMap((r) => r.timeline).find((b) => b.tag === 'site.enter')!.data!.shuffled).toBe(true)
      const def = defOf(g)
      const tpl = g.k.content.get<SpecialMapEntry>('special_map', 'map_regen')!
      // 真的生成了（不是退回樣板的版面）
      expect(JSON.stringify(def.sheets.map((s) => s.layout))).not.toBe(JSON.stringify([G1, G2]))
      expect(def.sheets.map((s) => [s.id, s.name, s.size])).toEqual(tpl.sheets.map((s) => [s.id, s.name, s.size]))
      def.sheets.forEach((s, i) => {
        expect(sheetProblems(s, def.sheets.map((x) => x.id), { minSpots: 0 }), `seed ${seed} ${s.id}`).toEqual([])
        expect(count(s, 'E')).toBe(i === 0 ? 1 : 0)
        expect(count(s, 'R')).toBeGreaterThanOrEqual(1)
        for (const m of s.cells ?? []) {
          if (m.mark === 'M') expect(m.kind).toBe('foe')
          if (m.mark === 'P') expect(m.kind).toBe('trap')
          if (m.mark === 'L') expect(m.kind).toBe('loot')
        }
      })
      const [s1, s2] = def.sheets as [SheetDef, SheetDef]
      expect(s1.links).toHaveLength(1)
      expect(s1.links![0]!.to).toBe('g2')
      expect(s2.links!.map((l) => l.to)).toEqual(['g1'])
      // 連接格的位置就是版面上的 '>' 與 '<'
      for (const [x, y] of s1.links![0]!.at) expect(s1.layout[y]![x]).toBe('>')
      for (const [x, y] of s2.links![0]!.at) expect(s2.layout[y]![x]).toBe('<')
      // 進去站在入口
      expect(def.sheets[0]!.layout[pos(g)[1]]![pos(g)[0]]).toBe('E')
    }
  })

  it('1648 同一個存檔同一次進去生出來一樣；不同種子生出來不一樣', () => {
    const sig = (seed: number): string => {
      const g = rig({ seed })
      enterArea(g, 'a_regen', 'F8')
      return JSON.stringify(defOf(g).sheets.map((s) => s.layout))
    }
    for (const seed of [1, 2, 3]) expect(sig(seed)).toBe(sig(seed))
    expect(new Set([1, 2, 3, 4, 5, 6].map(sig)).size).toBeGreaterThan(1)
    expect([1, 2, 3, 4, 5, 6].map(sig).every((s) => s !== JSON.stringify([G1, G2]))).toBe(true)
  })

  it('1648 gen 的參數：carve 與 counts 照寫的；P 寫 [0,0] 就不放陷阱', () => {
    const gen = { carve: [20, 24], counts: { M: [2, 2], P: [0, 0], L: [1, 1], R: [1, 1] } }
    const g = rig({ seed: 5, content: { area: [{ ...A_REGEN, gen }, A_CAMP] } })
    enterArea(g, 'a_regen', 'F8')
    for (const s of defOf(g).sheets) {
      expect(count(s, 'M'), s.id).toBe(2)
      expect(count(s, 'P'), s.id).toBe(0)
      expect(count(s, 'L'), s.id).toBe(1)
      expect(count(s, 'R'), s.id).toBe(1)
    }
  })

  it('1648 genSpecOf：區資料沒有對應的鍵（遭遇、陷阱、藏貨）的記號不放；最後一層沒有往下的樓梯；預設數字', () => {
    const sheet = { id: 'x', name: '層', size: [13, 9] as [number, number] }
    const spec = genSpecOf({ encounters: { foe: {} as never }, traps: {}, caches: {} } as never, sheet, 0, 2)
    expect(spec.carve).toEqual([25, 40])
    expect(spec.exit).toBeTruthy()
    const byKind = Object.fromEntries(spec.places.map((p) => [p.kind, p.count]))
    expect(byKind).toEqual({ rest_spot: [1, 1], cache: [0, 0], lurk: [1, 3], snare: [0, 0] })
    const last = genSpecOf({ encounters: {}, traps: {}, caches: { loot: {} as never } } as never, sheet, 1, 2)
    expect(last.exit).toBeUndefined()
    expect(Object.fromEntries(last.places.map((p) => [p.kind, p.count]))).toMatchObject({ cache: [1, 2], lurk: [0, 0] })
  })

  it('1648 regenMap 是純函式：同一個 rand 生出來一樣、不改傳進來的樣板', () => {
    const g = rig()
    const a = areaOf(g.k, 'a_regen')!
    const tpl = g.k.content.get<SpecialMapEntry>('special_map', 'map_regen')!
    const before = JSON.stringify(tpl)
    const mk = () => {
      let s = 12345
      return () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648)
    }
    const one = regenMap(a as never, tpl, mk(), 1)
    const two = regenMap(a as never, tpl, mk(), 1)
    expect(JSON.stringify(one)).toBe(JSON.stringify(two))
    expect(JSON.stringify(tpl)).toBe(before)
  })

  it('1649 隔 days（預設 1）天再進去重生；同一天再進來是同一份；areaView.refresh.nextDay 是開的那一天加 days', () => {
    const g = rig({ seed: 9, day: 3 })
    enterArea(g, 'a_regen', 'F8')
    const first = at(g)!.map
    const layout1 = JSON.stringify(defOf(g).sheets.map((s) => s.layout))
    expect(instOf(g).ext).toMatchObject({ opened: 3 })
    expect(areaView(g.k, g.state)).toMatchObject({ refresh: { mode: 'regen', nextDay: 4 } })
    leaveArea(g, 'a_regen')
    enterArea(g, 'a_regen', 'F8')
    expect(at(g)!.map).toBe(first)
    leaveArea(g, 'a_regen')
    commit(g, [{ op: 'time', minutes: 1440 }])
    const rs = enterArea(g, 'a_regen', 'F8')
    expect(rs.flatMap((r) => r.timeline).find((b) => b.tag === 'site.enter')!.data!.shuffled).toBe(true)
    expect(at(g)!.map).not.toBe(first)
    expect(g.state.maps.instances[first]).toBeUndefined()
    expect(JSON.stringify(defOf(g).sheets.map((s) => s.layout))).not.toBe(layout1)
    expect(areaView(g.k, g.state)).toMatchObject({ refresh: { mode: 'regen', nextDay: 5 } })
  })

  it('1649 refresh.days 寫 3：隔 3 天才重生', () => {
    const g = rig({ seed: 9, content: { area: [{ ...A_REGEN, refresh: { mode: 'regen', days: 3 } }, A_CAMP] } })
    enterArea(g, 'a_regen', 'F8')
    const first = at(g)!.map
    leaveArea(g, 'a_regen')
    commit(g, [{ op: 'time', minutes: 2 * 1440 }])
    enterArea(g, 'a_regen', 'F8')
    expect(at(g)!.map).toBe(first)
    leaveArea(g, 'a_regen')
    commit(g, [{ op: 'time', minutes: 1440 }])
    enterArea(g, 'a_regen', 'F8')
    expect(at(g)!.map).not.toBe(first)
  })

  it('1649 生出來的圖能玩：走到遭遇打一場、離開再進來照常；存檔不崩（validateState）', async () => {
    const g = rig({ seed: 11 })
    enterArea(g, 'a_regen', 'F8')
    expect(validateState(g.state)).toEqual([])
    const def = defOf(g)
    const m = def.sheets[0]!.cells!.find((c) => c.mark === 'M')
    if (m) {
      for (let i = 0; i < 40 && !g.state.battle; i++) {
        const r = g.gridMove(m.at as [number, number])
        if (r.status === 'refused') break
      }
      if (g.state.battle) await winFight(g)
    }
    expect(g.state.battle).toBeFalsy()
    expect(validateState(g.state)).toEqual([])
    expect(Object.values(g.state.maps.instances).some((i) => i.id === at(g)!.map)).toBe(true)
  })
})

// ================================================================================================================================

describe('格式與載入檢查（1652）', () => {
  const g = rig()
  const k = g.k
  const has = (probs: string[], re: RegExp): boolean => probs.some((m) => re.test(m))

  it('1652 hazard：至少寫 strain_per_stage 或 resist；fail 要和 resist 一起；不認得的鍵、範圍外的數字都是格式錯誤', () => {
    expect(hazardProblems({ strain_per_stage: 3 }, 'h')).toEqual([])
    expect(hazardProblems({ resist: { attr: 'body', dc: 10 }, fail: { immersion: 1, load: 2 } }, 'h')).toEqual([])
    expect(has(hazardProblems({}, 'h'), /至少要寫 strain_per_stage（感載）或 resist/)).toBe(true)
    expect(has(hazardProblems({ strain_per_stage: 101 }, 'h'), /strain_per_stage 要是 0～100/)).toBe(true)
    expect(has(hazardProblems({ strain_per_stage: 1, fail: { load: 1 } }, 'h'), /fail 要和 resist/)).toBe(true)
    expect(has(hazardProblems({ strain_per_stage: 1, extra: 1 }, 'h'), /extra 不是 hazard 的欄位/)).toBe(true)
    expect(has(hazardProblems({ resist: { attr: 'luck', dc: 10 } }, 'h'), /resist 要是/)).toBe(true)
    expect(has(hazardProblems({ resist: { attr: 'body', dc: 41 } }, 'h'), /resist 要是/)).toBe(true)
    expect(has(hazardProblems({ resist: { attr: 'body', dc: 10 }, fail: { immersion: 11 } }, 'h'), /fail.immersion 要是 1～10/)).toBe(true)
    expect(has(hazardProblems({ resist: { attr: 'body', dc: 10 }, fail: { load: 0 } }, 'h'), /fail.load 要是 1～100/)).toBe(true)
    expect(has(hazardProblems({ resist: { attr: 'body', dc: 10 }, fail: { stun: 1 } }, 'h'), /fail.stun 不是 fail 的欄位/)).toBe(true)
    // 在 site 裡也一樣
    expect(has(siteProblems(k, { ...SITE_HAZ, floors: [{ id: 'h1', name: '一層', hazard: {} }] }), /floors\[0\]\.hazard：至少要寫/)).toBe(true)
  })

  it('1652 alarm_minutes 1～1440；reinforce 的格式同入口的 fight', () => {
    const entries = (m: unknown) => [{ ...SITE_ALARM.entries[0], alarm_minutes: m }]
    expect(siteProblems(k, { ...SITE_ALARM, entries: entries(10) })).toEqual([])
    for (const bad of [0, 1441, 1.5, '5']) expect(has(siteProblems(k, { ...SITE_ALARM, entries: entries(bad) }), /alarm_minutes 要是 1～1440/)).toBe(true)
    expect(siteProblems(k, { ...SITE_ALARM, reinforce: { foes: [] } }).length).toBeGreaterThan(0)
  })

  it('1652 area 的新欄位：rotate 只和 week、gen 只和 regen、refresh.state 只和 state；flood 要 tide 或 state；tide 的數字要合理', () => {
    const ok = (o: Rec): string[] => areaProblems(k, { ...A_CAMP, ...o })
    expect(ok({})).toEqual([])
    expect(ok({ refresh: { mode: 'week' }, rotate: ['m'] })).toEqual([])
    expect(has(ok({ rotate: ['m'] }), /rotate 只能和 refresh.mode: week 一起寫/)).toBe(true)
    expect(has(ok({ refresh: { mode: 'week' }, rotate: [] }), /rotate 要是地圖 id/)).toBe(true)
    expect(ok({ refresh: { mode: 'regen' }, gen: { carve: [10, 20], counts: { M: [0, 2] } } })).toEqual([])
    expect(has(ok({ gen: {} }), /gen 只能和 refresh.mode: regen 一起寫/)).toBe(true)
    expect(has(ok({ refresh: { mode: 'regen' }, gen: { carve: [0, 5] } }), /gen.carve 要是/)).toBe(true)
    expect(has(ok({ refresh: { mode: 'regen' }, gen: { counts: { X: [1, 1] } } }), /gen.counts.X 不是記號/)).toBe(true)
    expect(has(ok({ refresh: { mode: 'regen' }, gen: { counts: { R: [0, 1] } } }), /gen.counts.R 最少要 1/)).toBe(true)
    expect(has(ok({ refresh: { mode: 'regen' }, gen: { speed: 1 } }), /gen.speed 不是 gen 的欄位/)).toBe(true)
    expect(ok({ refresh: { mode: 'regen', days: 2 } })).toEqual([])
    expect(has(ok({ refresh: { mode: 'regen', days: 0 } }), /refresh.days 要是 1 以上/)).toBe(true)
    expect(ok({ refresh: { mode: 'state', state: 'flooded' } })).toEqual([])
    expect(has(ok({ refresh: { mode: 'state' } }), /refresh.state 要是區域狀態的 id/)).toBe(true)
    expect(has(ok({ refresh: { mode: 'leave', state: 'flooded' } }), /refresh.state 只能和 mode: state 一起寫/)).toBe(true)
    expect(has(ok({ refresh: { mode: 'never', days: 2 } }), /refresh.days 只能和 mode: days 一起寫/)).toBe(true)
    expect(ok({ flood: { floors: ['x'], tide: { per_day: 2, high_hours: 3 } } })).toEqual([])
    expect(ok({ flood: { floors: ['x'], state: 'flooded', mode: 'open' } })).toEqual([])
    expect(has(ok({ flood: { floors: ['x'] } }), /要寫 tide（潮汐）或 state/)).toBe(true)
    expect(has(ok({ flood: { floors: [], state: 's' } }), /flood.floors 要是圖的 id 的陣列/)).toBe(true)
    expect(has(ok({ flood: { floors: ['x'], state: 's', mode: 'deep' } }), /flood.mode 要是 sink/)).toBe(true)
    expect(has(ok({ flood: { floors: ['x'], tide: { per_day: 0, high_hours: 1 } } }), /per_day 要是 1～24/)).toBe(true)
    expect(has(ok({ flood: { floors: ['x'], tide: { per_day: 2, high_hours: 12 } } }), /high_hours 要大於 0、小於一個週期/)).toBe(true)
    expect(has(ok({ flood: { floors: ['x'], tide: { per_day: 2, high_hours: 3, offset_hours: 24 } } }), /offset_hours/)).toBe(true)
    expect(has(ok({ flood: { floors: ['x'], tide: { per_day: 2, high_hours: 3, speed: 1 } } }), /tide.speed 不是 tide 的欄位/)).toBe(true)
    expect(has(ok({ flood: { floors: ['x'], state: 's', depth: 1 } }), /flood.depth 不是 flood 的欄位/)).toBe(true)
  })

  const bad = (area: Rec, re: RegExp): void => {
    expect(() => rig({ content: { area: [area, A_CAMP] } })).toThrow(ContentError)
    expect(() => rig({ content: { area: [area, A_CAMP] } })).toThrow(re)
  }
  it('1652 載入之後的檢查：flood.floors 要是這張地圖的層、不能包含第 1 層；rotate 的地圖要查得到、也要合格；區域狀態要查得到；regen 的參數要能生', () => {
    bad({ ...A_TIDE, flood: { floors: ['nope'], tide: TIDE } }, /flood.floors 的 nope 不是地圖 map_tide 的層/)
    bad({ ...A_TIDE, flood: { floors: ['t1'], tide: TIDE } }, /flood.floors 不能包含第 1 層/)
    bad({ ...A_WEEK, rotate: ['map_missing'] }, /rotate 的地圖 map_missing 查不到/)
    bad({ ...A_WEEK, rotate: ['map_haz'] }, /地圖 map_haz 的 kind 要是 area/)
    bad({ ...A_RAIN, flood: { floors: ['t2'], state: 'no_such_state' } }, /區域狀態 no_such_state 查不到/)
    bad({ ...A_STATE, refresh: { mode: 'state', state: 'no_such_state' } }, /區域狀態 no_such_state 查不到/)
    // 樣板的圖太小（生成器的 size 要 5～41）：載入就擋下
    bad({ ...A_CAMP, id: 'a_small', map: 'map_camp', refresh: { mode: 'regen' } }, /a_small：c1 的生成參數不合格：size 要是/)
  })

  it('1652 資料的 schema：area、site、area_rule 的 JSON schema 與預設表（schemas.test、M6-data-rules 各自照舊驗；這裡確認內建的垃圾滑道 ar_chute 過格式檢查）', () => {
    const file = new URL('../../data/world/areas.json', import.meta.url)
    const list = JSON.parse(readFileSync(file, 'utf8')) as Array<Rec & { id: string }>
    const chute = list.find((a) => a.id === 'ar_chute')!
    expect(chute).toBeTruthy()
    expect(areaProblems(k, chute)).toEqual([])
    expect(areasOf(k).length).toBe(6)
  })
})

// ================================================================================================================================

describe('quest 的逐筆剔除核對（1653）', () => {
  const STUBS: Feature = {
    id: 'quest_stubs',
    install(k) { for (const kind of ['enemy', 'commission', 'block', 'district', 'event', 'rogue_ai']) k.content.defineKind({ kind, owner: 'quest_stubs', validate: () => [] }) },
  }
  const line = (id: string, o: Rec = {}): Rec => ({
    id, title: `線 ${id}`, summary: '一條線。', line: 'fixer', start: { kind: 'auto' },
    nodes: [{ id: 'n1', title: '去看看', kind: 'story', success: { complete: 'end' } }], endings: [{ id: 'end', title: '看過了' }], ...o,
  })
  // 引用不存在的街區：load 階段只查寫法，ready 階段才查得到
  const BAD = (id: string): Rec => line(id, { nodes: [{ id: 'n1', title: '去看看', kind: 'story', at: { block: 'b_ghost' }, success: { complete: 'end' } }] })
  const game = (packs: unknown[], content: ContentPack[] = []) => makeGame({ features: [STUBS, questFeature], content, packs }).game

  it('1653 ready 的錯誤每一條都帶「quest/<線 id>：」；整批擋下的內建內容照舊丟 ContentError', () => {
    const base: ContentPack = { id: 'core', content: { quest: [BAD('fx_bad')] } as never }
    expect(() => game([], [base])).toThrow(ContentError)
    expect(() => game([], [base])).toThrow(/quest\/fx_bad：/)
  })

  it('1653 玩家的包裡寫錯的一條線：只剔除那一條、其他照收、載入報告列出原因（quest/<id>：…）', () => {
    const g = game([makePack('player', { quest: [line('fx_ok1'), BAD('fx_bad'), line('fx_ok2')] }, { id: 'my_quests' })])
    const row = g.loadReport.packs.find((p) => p.id === 'my_quests')!
    expect(row.status).toBe('partial')
    expect(row.applied).toBe(2)
    expect(row.excluded).toHaveLength(1)
    expect(row.excluded[0]).toMatchObject({ kind: 'quest', id: 'fx_bad', op: 'set' })
    expect(row.excluded[0]!.problems.every((m) => m.startsWith('quest/fx_bad：'))).toBe(true)
    expect(g.k.content.has('quest', 'fx_ok1')).toBe(true)
    expect(g.k.content.has('quest', 'fx_ok2')).toBe(true)
    expect(g.k.content.has('quest', 'fx_bad')).toBe(false)
  })

  it('1653 內建的線被玩家的包整條覆寫、新版有錯：排除之後回到內建的版本', () => {
    const base: ContentPack = { id: 'core', content: { quest: [line('fx_core')] } as never }
    const g = game([makePack('player', { quest: [BAD('fx_core')] }, { id: 'over' })], [base])
    expect(g.loadReport.packs.find((p) => p.id === 'over')!.excluded.map((e) => e.id)).toEqual(['fx_core'])
    expect(g.k.content.get('quest', 'fx_core')).toMatchObject({ title: '線 fx_core' })
    expect(g.k.content.originOf('quest', 'fx_core')).toBe('core')
  })
})
