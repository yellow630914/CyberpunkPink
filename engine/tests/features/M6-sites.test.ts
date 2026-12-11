// 驗收測試：dev/work/M6-sites.md（cpp-feature）。規格：SITES 1.3、10、10.1、15 節；DISTRICTS 1.3 節；EVENTS 2.4（move）、3.1（enter_floor）、4.2 節；DATA 14.4 節；
// COMBAT_SYSTEM 第 8 節（戰敗）；dev/adr/0021 W93～W103。
// 內容一律用測試自帶的最小假資料：一塊街區（b_street：F1 是入口設施、F2 沒有入口）加一塊隔壁街區（b_other，戰敗事件把人帶去的地方）、
//   要地 s1 灰塔（三層：lobby、mid、top；兩個街上的入口 vent 要旗標、gate 要先打一場；第 2 層的 E1 是地下通道的這一頭）、
//   要地 s2 地下賭場（兩層：cellar、vault；只有一個從灰塔第 2 層 E1 進來的入口 tunnel）。
//   每一層一條走廊（y = 1），守衛站在走廊旁邊的小凹槽（y = 2）：走過去不會被看到，走進凹槽才開打。
// 戰鬥：贏的敵人一滴血、閃避 -30（和 M2-explore 同一招）；輸的是直接把結果寫成 lose 再結算。

import { describe, expect, it } from 'vitest'
import type { Change, ContentPack, Feature, GameState, GridUse, Report, ReportDraft, SheetDef, SpecialMapEntry } from '../../src'
import { ActionBlocked, ContentError, effectCtx, gridView, markersInLayout, placeOf, placeProblems, validateState } from '../../src'
import { chooseOption, directorFeature, eventRunFeature } from '../../src/features/director'
import { acceptDefeat, defeatFeature, defeatOf } from '../../src/features/defeat'
import { contactAct, contactView, exploreFeature } from '../../src/features/explore'
import { questFeature, questMarkers, questUses, whereOf } from '../../src/features/quest'
import { ENTER_FLOOR, readRun, siteEntries, siteView, sitesFeature } from '../../src/features/sites'
import { arrive, worldFeature } from '../../src/features/world'
import { TEST_COMBAT, enemyUnit, makeGame, playOut, stateHash, testWeapon } from '../../src/testkit'

type Rec = Record<string, unknown>

// ---- 內容 ----------------------------------------------------------------------------------------------------------------------

/** 標記照版面數出來寫進 cells（每一個要有 name）。 */
function withCells(def: Omit<SheetDef, 'cells'>): SheetDef {
  return { ...def, cells: markersInLayout(def as SheetDef).filter((m) => m.mark !== '!').map((m) => ({ id: m.id, at: m.at, mark: m.mark, name: `標記 ${m.id}` })) }
}
const sheet = (id: string, name: string, layout: string[], links: SheetDef['links'] = []): SheetDef =>
  withCells({ id, name, size: [layout[0]!.length, layout.length], layout, links })

// 灰塔：lobby 的 E1 在 (0,1)、G1 在 (1,3)、E2 在 (3,2)、樓梯在 (6,1)；mid 的樓梯在 (0,1) 與 (6,1)、E1 在 (2,1)、T1 在 (4,1)、G1 在 (1,3)；top 的樓梯在 (0,1)、G1 在 (1,3)
const LOBBY = sheet('lobby', '一樓大廳', ['#######', 'E.....<', '#.#E###', '#G#####', '#######'], [{ at: [[6, 1]], to: 'mid' }])
const MID = sheet('mid', '二樓', ['#######', '>.E.T.<', '#.#####', '#G#####', '#######'], [{ at: [[0, 1]], to: 'lobby' }, { at: [[6, 1]], to: 'top' }])
const TOP = sheet('top', '頂樓', ['#######', '>......', '#.#####', '#G#####', '#######'], [{ at: [[0, 1]], to: 'mid' }])
const MAP_S1: SpecialMapEntry = { id: 'map_s1', kind: 'site', size: [7, 4], sheets: [LOBBY, MID, TOP] }
const CELLAR = sheet('cellar', '地下室', ['#######', 'E.....<', '#.#####', '#G#####', '#######'], [{ at: [[6, 1]], to: 'vault' }])
const VAULT = sheet('vault', '金庫', ['#######', '>......', '#.#####', '#G#####', '#######'], [{ at: [[0, 1]], to: 'cellar' }])
const MAP_S2: SpecialMapEntry = { id: 'map_s2', kind: 'site', size: [7, 4], sheets: [CELLAR, VAULT] }

const street = (id: string, name: string): SpecialMapEntry => ({
  id: `m_${id}`, kind: 'block', size: [14, 5],
  sheets: [{
    id: 'street', name, size: [14, 5], layout: ['##############', '#F....F.....##', 'E.1........2.E', '#............#', '##############'],
    cells: [
      { id: 'F1', at: [1, 1], mark: 'F', name: '後巷鐵門' }, { id: 'F2', at: [6, 1], mark: 'F', name: '雜貨店' },
      { id: 'E1', at: [0, 2], mark: 'E', name: '西口' }, { id: 'E2', at: [13, 2], mark: 'E', name: '東口' },
    ],
    spots: [{ id: '!1', at: [2, 2], cover: 'sparse' }, { id: '!2', at: [11, 2], cover: 'dense' }],
  }],
})

const hit = (name: string) => ({ from: 'unit', unit: enemyUnit('minion', 1, { name, hp: { now: 1, max: 45 }, evade: -30 }) as unknown as Rec })
const SITE1 = {
  id: 's1', name: '灰塔', district: 'd1', grade: 2, owner: 'hizakura', map: 'map_s1',
  floors: [{ id: 'lobby', name: '一樓大廳' }, { id: 'mid', name: '二樓辦公室' }, { id: 'top', name: '頂樓' }],
  entries: [
    { id: 'vent', name: '通風口', from: { block: 'b_street', facility: 'F1' }, land: { floor: 1, at: 'E2' }, requires: { kind: 'flag', key: 'site:s1:vent_open' } },
    { id: 'gate', name: '正門', from: { block: 'b_street', facility: 'F1' }, land: { floor: 'lobby', at: 'E1' }, fight: { foes: [hit('門口的保全')], faction: 'hizakura' } },
  ],
  guards: {
    lobby: { G1: { foes: [hit('一層保全')], faction: 'hizakura' } },
    mid: { G1: { foes: [hit('二層保全')], faction: 'hizakura' } },
    top: { G1: { foes: [hit('頂樓保全')], faction: 'hizakura' } },
  },
  memory: ['vent_open'],
}
const SITE2 = {
  id: 's2', name: '地下賭場', district: 'd1', grade: 3, map: 'map_s2',
  floors: [{ id: 'cellar', name: '地下室' }, { id: 'vault', name: '金庫' }],
  entries: [{ id: 'tunnel', name: '地下通道', from: { site: 's1', floor: 2, at: 'E1' }, land: { floor: 'cellar', at: 'E1' } }],
  guards: { cellar: { G1: { foes: [hit('賭場打手')] } }, vault: { G1: { foes: [hit('金庫守衛')] } } },
}

const opt = (id: string, text: string, o: Rec = {}): Rec => ({ id, text, outcomes: { any: [] }, ...o })
const df = (id: string, o: Rec = {}): Rec => ({ id, name: id, kind: 'generic', factions: [], fails_commission: true, versions: { default: { text: `${id}：開頭。`, stages: [{ options: [opt('o1', '繼續。')] }] } }, ...o })

const BASE: Record<string, Rec[]> = {
  special_map: [street('street', '後巷'), street('other', '隔壁'), MAP_S1, MAP_S2] as unknown as Rec[],
  facility_type: [{ id: 'fac_door', name: '門' }],
  district: [{ id: 'd1', name: '舊城', grade: 1, price_mult: 1, blocks: ['b_street', 'b_other'] }],
  block: [
    { id: 'b_street', district: 'd1', name: '後巷', kind: 'block', map: 'm_street', exits: { E2: { to: 'b_other', arrive: 'E1' } }, facilities: { F1: { type: 'fac_door', name: '後巷鐵門' }, F2: { type: 'fac_door', name: '雜貨店' } } },
    { id: 'b_other', district: 'd1', name: '隔壁', kind: 'block', map: 'm_other', exits: { E1: { to: 'b_street', arrive: 'E2' } }, facilities: {} },
  ],
  faction: [{ id: 'hizakura', name: '緋櫻重工', short: '緋櫻', class: 'corp' }],
  event_scope: [{ id: 'street', triggers: { enter_block: 0 }, cooldown_hours: 0, repeat_days: 0, lost: 'drop' }, { id: 'site', triggers: { enter_floor: 0 }, cooldown_hours: 0, repeat_days: 0, lost: 'drop' }],
  enemy: [],
  defeat_event: [df('df_plain', { default: true }), df('df_move', { versions: { default: { text: '你醒來的時候人在隔壁。', stages: [{ options: [opt('o1', '起身。', { outcomes: { any: [{ kind: 'move', block: 'b_other' }] } })] }] } } })],
  site: [SITE1, SITE2],
}

// ---- 替身 ----

const enemyStub: Feature = { id: 'enemy_stub', install: (k) => k.content.defineKind({ kind: 'enemy', owner: 'enemy_stub', validate: () => [] }) }
// 主角要有武器（M1、M2 的探索測試同一招）；檢定要強到只有自然 1 會失敗
const GEAR = { id: 'test_gear', install(k: { battle: { loadout(o: string, fn: () => unknown): void } }) { k.battle.loadout('test_gear', () => ({ weapons: [testWeapon('pistol', 5)] })) } } as unknown as Feature

/** 耳朵：把活動 site 的每一次 activity.end 記下來。 */
interface Heard { kind: string; outcome: string; result: Rec; by: string }
const ears = (log: Heard[]): Feature => ({
  id: 'ears',
  install(k) {
    k.hooks.on('activity.end', 'ears', (p) => {
      if (p.kind === 'site') log.push({ kind: p.kind, outcome: p.outcome, result: p.result, by: p.origin.by })
    })
  },
})

const INERT = { validate: () => [] as string[] }
/** 任務線要的幾個條件與量表（只問「有沒有人註冊」；M6-quest-run 同一招）。 */
const questStubs: Feature = {
  id: 'quest_stubs',
  install(k) {
    k.meters.define({ kind: 'rep', owner: 'quest_stubs', name: '信譽', min: 0, max: 100, start: 0, keyed: 'none' })
    k.meters.define({ kind: 'affinity', owner: 'quest_stubs', name: '親密度', min: -100, max: 100, start: 0, keyed: 'npc' })
    k.meters.define({ kind: 'favor', owner: 'quest_stubs', name: '人情', min: -100, max: 100, start: 0, keyed: 'faction' })
    k.meters.define({ kind: 'hostility', owner: 'quest_stubs', name: '敵意', min: 0, max: 100, start: 0, keyed: 'faction' })
    for (const kind of ['in_party', 'in_roster', 'npc_here', 'tendency_tag', 'track', 'city_event']) k.conditions.register({ kind, owner: 'quest_stubs', ...INERT, test: () => false })
  },
}

interface Rig {
  features?: Feature[]
  content?: Partial<Record<string, Rec[]>>
  extraPacks?: ContentPack[]
  seed?: number
  log?: Heard[]
  noSites?: boolean
  noQuest?: boolean
}

function rig(o: Rig = {}) {
  const features: Feature[] = [
    worldFeature, exploreFeature, TEST_COMBAT, GEAR, enemyStub, directorFeature, eventRunFeature, defeatFeature, ears(o.log ?? []),
    ...(o.noSites ? [] : [sitesFeature]), ...(o.noQuest ? [] : [questStubs, questFeature]), ...(o.features ?? []),
  ]
  const content = o.noSites ? { ...BASE, ...o.content, site: undefined } : { ...BASE, ...o.content }
  for (const key of Object.keys(content)) if (content[key] === undefined) delete content[key]
  const g = makeGame({
    features, content: [{ id: 'sites_test', content: content as unknown as ContentPack['content'] }, ...(o.extraPacks ?? [])], seed: o.seed ?? 3,
    pc: { attrs: { tech: 20, intellect: 20, body: 20 }, skills: { mechanics: 5, interface: 5, athletics: 5 } },
    patch: { money: { cred: 0, cash: 100 }, time: { day: 3, hour: 10, minute: 0 } },
  }).game
  return g
}
type G = ReturnType<typeof rig>

const draftOf = (changes: Change[]): ReportDraft => ({ kind: 'system', action: 'sites.test', location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' } })
const commit = (g: G, changes: Change[]): Report[] => g.commit(draftOf(changes))
const setFlag = (g: G, key: string): Report[] => commit(g, [{ op: 'flag', key, value: true }])
const go = (g: G, block: string, at?: string): Report[] => g.commit(arrive(g.k, g.state, block, at))
const actions = (rs: Report[]): string[] => rs.map((r) => r.action ?? '')
const usesHere = (g: G): GridUse[] => gridView(g.k, g.state)?.here.uses ?? []
const useIds = (g: G): string[] => usesHere(g).map((u) => u.id)
const use = (g: G, id: string): Report[] => g.commit(sitesFeature.useHere(g.k, g.state, id))
const pos = (g: G): [number, number] => [g.state.maps.at!.x, g.state.maps.at!.y]
const at = (g: G) => g.state.maps.at
const run = (g: G) => readRun(g.state)
const instances = (g: G): string[] => Object.values(g.state.maps.instances).map((i) => i.def)
/** 走向守衛站的那一格：先跳遭遇卡（0ew-2），這個檔要測的是開戰之後的事，所以選開戰。 */
function stepIn(g: G, to: [number, number]) {
  const r = g.gridMove(to)
  if (!g.battle && contactView(g.k, g.state)) g.commit(contactAct(g.k, g.state, 'engage'))
  return r
}
const foes = (g: G): string[] => Object.values(g.state.battle!.units).filter((u) => u.side === 'foe').map((u) => u.name)
const loc = (g: G): GameState['location'] => g.state.location

/** 站在街上的 F1，把通風口的旗標立起來，走通風口進去。 */
function enterByVent(g: G): Report[] {
  go(g, 'b_street', 'F1')
  setFlag(g, 'site:s1:vent_open')
  return use(g, 'sites.enter:s1:vent')
}
/** 走樓梯到第 2、3 層（從 lobby 的 E2 出發）。 */
function climb(g: G, floors: 1 | 2): void {
  expect(g.gridMove([6, 1]).status).toBe('applied')
  if (floors === 2) {
    expect(g.gridMove([6, 1]).status).toBe('applied')
  }
}
/** 在站的位置走過去把守衛打贏並結算。 */
async function winFight(g: G): Promise<void> {
  expect(playOut(g).outcome).toBe('win')
  await g.finishBattle()
}
/** 把戰鬥直接寫成輸並結算，再演完戰敗事件、接受。回傳接受那一步的報告。 */
async function loseAndAccept(g: G): Promise<Report[]> {
  g.state.battle!.result = { outcome: 'lose', text: '輸了。' }
  await g.finishBattle()
  g.commit(chooseOption(g.k, g.state, 'o1'))
  return g.commit(acceptDefeat(g.k, g.state))
}

// ================================================================================================================================

describe('街上的入口：站在入口設施的標記上列「進入<要地>：<入口>」', () => {
  it('站在 F1 列兩個入口；要旗標的灰掉、原因句是條件的說明；立了旗標之後能進；F2 與別的標記沒有', () => {
    const g = rig()
    go(g, 'b_street', 'F1')
    const rows = usesHere(g).filter((u) => u.id.startsWith('sites.'))
    expect(rows).toEqual([
      { id: 'sites.enter:s1:vent', name: '進入灰塔：通風口', block: '還沒有發生過需要的那件事' },
      { id: 'sites.enter:s1:gate', name: '進入灰塔：正門', block: null },
    ])
    expect(siteEntries(g.k, g.state)).toEqual([
      { site: 's1', siteName: '灰塔', entry: 'vent', name: '通風口', block: '還沒有發生過需要的那件事' },
      { site: 's1', siteName: '灰塔', entry: 'gate', name: '正門', block: null },
    ])
    setFlag(g, 'site:s1:vent_open')
    expect(usesHere(g).find((u) => u.id === 'sites.enter:s1:vent')!.block).toBeNull()
    go(g, 'b_street', 'F2')
    expect(useIds(g).filter((id) => id.startsWith('sites.'))).toEqual([])
    expect(siteEntries(g.k, g.state)).toEqual([])
  })

  it('灰掉的入口點了也進不去：ActionBlocked，句子和灰掉的原因一樣；狀態不變', () => {
    const g = rig()
    go(g, 'b_street', 'F1')
    const before = stateHash(g.state)
    expect(() => use(g, 'sites.enter:s1:vent')).toThrow(ActionBlocked)
    expect(() => use(g, 'sites.enter:s1:vent')).toThrow('還沒有發生過需要的那件事')
    expect(stateHash(g.state)).toBe(before)
    expect(() => use(g, 'sites.enter:s1:nope')).toThrow(ActionBlocked)
    expect(() => use(g, 'sites.nothing')).toThrow(/沒有/)
  })
})

describe('進去：落在 land 的那一格，placeOf 是要地、location 不動、enter_floor', () => {
  it('通風口：站在 E2、第 1 層；location 和進去之前一樣；兩份報告 sites.go、sites.enter；enter_floor 帶要地、區、層', () => {
    const g = rig()
    go(g, 'b_street', 'F1')
    setFlag(g, 'site:s1:vent_open')
    const before = JSON.stringify(loc(g))
    const rs = use(g, 'sites.enter:s1:vent')
    expect(actions(rs)).toEqual(['sites.go', 'sites.enter'])
    expect(pos(g)).toEqual([3, 2])
    expect(at(g)).toMatchObject({ sheet: 'lobby' })
    expect(placeOf(g.state)).toMatchObject({ where: 'site', id: 's1', floor: 1, sheet: 'lobby' })
    expect(JSON.stringify(loc(g))).toBe(before)
    expect(rs[1]!.triggers).toEqual([{ point: ENTER_FLOOR, where: { place: 'site', site: 's1', district: 'd1', floor: 'lobby' } }])
    expect(rs[0]!.triggers).toBeUndefined()
    const inst = g.state.maps.instances[at(g)!.map]!
    expect(inst).toMatchObject({ def: 'map_s1', owner: 'sites:s1', place: { where: 'site', id: 's1', sheets: ['lobby', 'mid', 'top'] } })
    expect(inst.ext).toMatchObject({ grade: 2, dc_base: 14, origin: { sites: { site: 's1' } }, guards: { G1: { faction: 'hizakura' } } })
    expect(run(g)).toMatchObject({ kind: 'site', id: 's1', entry: 'vent', floor: 'lobby' })
    expect(g.state.ext.sites).toMatchObject({ seq: 1 })
    expect(siteView(g.k, g.state)).toMatchObject({
      site: { id: 's1', name: '灰塔', district: 'd1', grade: 2, owner: 'hizakura' },
      floor: { index: 1, count: 3, id: 'lobby', name: '一樓大廳' }, standing: 'E2',
      entries: [{ id: 'vent', name: '通風口', marker: 'E2', at: [3, 2] }, { id: 'gate', name: '正門', marker: 'E1', at: [0, 1] }],
    })
  })

  it('活動 site 擋住交易（原因句對），放行走格子與戰鬥、這裡的事件；在要地裡 siteView 以外的畫面照 placeOf', () => {
    const g = rig()
    enterByVent(g)
    expect(g.k.activity.active(g.state).map((a) => a.kind)).toEqual(['site'])
    expect(g.blockOf('commit:trade.checkout')).toBe('你在灰塔裡：只能做這裡的事（走、打、這裡的事件）；要出去就走到入口。')
    for (const doing of ['grid.move', 'commit:grid.move', 'battle.start', 'commit:battle.end', 'event.start', 'commit:event.choose', 'commit:sites.leave', 'site.start', 'chain:free_action', 'commit:defeat.accept']) {
      expect(g.blockOf(doing), doing).toBeNull()
    }
    expect(g.blockOf('world.go')).toMatch(/你在灰塔裡/)
  })

  it('沒有人註冊 move 效果以外都不影響進去；已經在別處要先離開：另一處也不行（先離開灰塔）', () => {
    const g = rig()
    enterByVent(g)
    expect(() => g.k.activity.start(g.k, g.state, 'site', { site: 's2', entry: 'tunnel' })).toThrow('先離開灰塔。')
    expect(() => g.k.activity.start(g.k, g.state, 'site', { site: 's1', entry: 'gate' })).toThrow('你已經在灰塔裡了。')
    expect(() => g.k.activity.start(g.k, g.state, 'site', { site: 'nowhere' })).toThrow('沒有「nowhere」這處要地。')
    expect(() => g.k.activity.start(g.k, g.state, 'site', { site: 's1', floor: 9 })).toThrow(ActionBlocked)
    expect(() => g.k.activity.start(g.k, g.state, 'site', {})).toThrow(ActionBlocked)
  })
})

describe('入口要先打一場：贏了才進去', () => {
  it('正門：點了先是 sites.go、sites.gate、開戰（一層的守衛不在）；贏了才進去，落在 E1；輸了、戰敗接受之後人在門外', async () => {
    const g = rig()
    go(g, 'b_street', 'F1')
    const rs = use(g, 'sites.enter:s1:gate')
    expect(actions(rs)).toEqual(['sites.go', 'sites.gate', 'battle.start'])
    expect(run(g)).toBeNull()
    expect(instances(g)).toEqual(['m_street'])
    expect(foes(g)).toEqual(['門口的保全'])
    expect(g.state.battle!.origin).toMatchObject({ escapable: true, place: '正門', faction: 'hizakura', ext: { by: 'sites', ref: 's1', sites: { site: 's1', entry: 'gate', gate: true } } })
    await winFight(g)
    expect(run(g)).toMatchObject({ id: 's1', entry: 'gate', floor: 'lobby' })
    expect(pos(g)).toEqual([0, 1])
    expect(placeOf(g.state)).toMatchObject({ id: 's1', floor: 1 })
  })

  it('輸了：戰敗被接受之後人還在街上的 F1、沒有開地圖、沒有 run', async () => {
    const g = rig()
    go(g, 'b_street', 'F1')
    const street = at(g)!
    use(g, 'sites.enter:s1:gate')
    const rs = await loseAndAccept(g)
    expect(actions(rs)).not.toContain('sites.thrown')
    expect(defeatOf(g.state)).toBeNull()
    expect(run(g)).toBeNull()
    expect(instances(g)).toEqual(['m_street'])
    expect(at(g)).toEqual(street)
    expect(loc(g)).toMatchObject({ block: 'b_street', facility: 'F1' })
  })
})

describe('換層：走樓梯', () => {
  it('走到第 2 層：enter_floor 恰好一次、run.floor 換了、ext.guards 換成第 2 層的、其餘的鍵照舊；一步裡只有這一份觸發點', () => {
    const g = rig()
    enterByVent(g)
    const id = at(g)!.map
    commit(g, [{ op: 'map.ext', map: id, value: { ...g.state.maps.instances[id]!.ext, alarm_note: 'keep' } }])
    const r = g.gridMove([6, 1])
    expect(r.status).toBe('applied')
    expect(at(g)).toMatchObject({ sheet: 'mid', x: 0, y: 1 })
    expect(r.reports.flatMap((x) => x.triggers ?? [])).toEqual([{ point: ENTER_FLOOR, where: { place: 'site', site: 's1', district: 'd1', floor: 'mid' } }])
    expect(run(g)).toMatchObject({ floor: 'mid', map: id })
    const ext = g.state.maps.instances[id]!.ext as Rec
    expect(ext.guards).toEqual(SITE1.guards.mid)
    expect(ext).toMatchObject({ grade: 2, alarm_note: 'keep', origin: { sites: { site: 's1' } } })
    expect(placeOf(g.state)).toMatchObject({ floor: 2, sheet: 'mid' })
    expect(siteView(g.k, g.state)!.floor).toMatchObject({ index: 2, name: '二樓辦公室' })
    // 往回走：第 1 層的守衛換回來、又一次 enter_floor（名字是 lobby）
    g.gridMove([1, 1])
    const back = g.gridMove([0, 1])
    expect(at(g)).toMatchObject({ sheet: 'lobby', x: 6, y: 1 })
    expect(back.reports.flatMap((x) => x.triggers ?? [])).toEqual([{ point: ENTER_FLOOR, where: { place: 'site', site: 's1', district: 'd1', floor: 'lobby' } }])
    expect((g.state.maps.instances[id]!.ext as Rec).guards).toEqual(SITE1.guards.lobby)
    expect(run(g)).toMatchObject({ floor: 'lobby' })
  })

  it('平地走動不發 enter_floor（只有換層才發）', () => {
    const g = rig()
    enterByVent(g)
    const r = g.gridMove([1, 1])
    expect(r.reports.flatMap((x) => x.triggers ?? [])).toEqual([])
  })

  it('裝了探索：第 2 層的 G1 照第 2 層的敵人開打；第 1 層的 G1 是第 1 層的敵人', async () => {
    const g = rig()
    enterByVent(g)
    stepIn(g, [1, 3])
    expect(foes(g)).toEqual(['一層保全'])
    await winFight(g)
    g.gridMove([6, 1])
    expect(at(g)!.sheet).toBe('mid')
    stepIn(g, [1, 3])
    expect(foes(g)).toEqual(['二層保全'])
    expect(g.state.battle!.origin.ext).toMatchObject({ sheet: 'mid', guard: 'G1', sites: { site: 's1' } })
  })
})

describe('離開：站在入口列「離開」，回到街上那一格', () => {
  it('站在 land.at 才列（不是別的入口的）；點了：回到 F1、實例關掉、run 清掉、activity.end 一次；location 沒變', () => {
    const log: Heard[] = []
    const g = rig({ log })
    enterByVent(g)
    expect(usesHere(g).filter((u) => u.id.startsWith('sites.'))).toEqual([{ id: 'sites.leave:vent', name: '離開：通風口', block: null }])
    g.gridMove([0, 1]) // 走到 E1：那是正門的入口
    expect(usesHere(g).filter((u) => u.id.startsWith('sites.'))).toEqual([{ id: 'sites.leave:gate', name: '離開：正門', block: null }])
    g.gridMove([3, 2])
    const before = JSON.stringify(loc(g))
    const rs = use(g, 'sites.leave:vent')
    expect(actions(rs)).toEqual(['sites.leave'])
    expect(at(g)).toMatchObject({ x: 1, y: 1, sheet: 'street' })
    expect(g.state.maps.instances[at(g)!.map]).toMatchObject({ def: 'm_street', owner: 'world' })
    expect(instances(g)).toEqual(['m_street'])
    expect(run(g)).toBeNull()
    expect(g.state.ext.sites).toEqual({ seq: 1 })
    expect(placeOf(g.state)).toBeNull()
    expect(JSON.stringify(loc(g))).toBe(before)
    expect(loc(g)).toMatchObject({ block: 'b_street', facility: 'F1' })
    expect(log).toEqual([{ kind: 'site', outcome: 'left', result: { site: 's1', entry: 'vent' }, by: 'sites' }])
    expect(g.k.activity.active(g.state)).toEqual([])
    expect(siteView(g.k, g.state)).toBeNull()
    expect(g.blockOf('commit:trade.checkout')).toBeNull()
  })

  it('不在入口上不能離開（句子寫出要走到哪）；沒有 world 的 move 效果時列出來但灰掉、點了也不行', () => {
    const g = rig()
    enterByVent(g)
    g.gridMove([6, 1])
    expect(() => use(g, 'sites.leave:vent')).toThrow(ActionBlocked)
    const bare = makeGame({
      features: [exploreFeature, TEST_COMBAT, sitesFeature],
      content: [{ id: 'bare', content: { special_map: BASE.special_map, site: [{ ...SITE2, entries: [{ id: 'door', name: '側門', from: { block: 'nowhere', facility: 'F1' }, land: { floor: 1, at: 'E1' } }] }] } as unknown as ContentPack['content'] }],
    }).game
    // 沒有人定義 block：載入不查 from（沒有街區的種類）；直接開進去
    expect(bare.k.content.hasKind('block')).toBe(false)
    bare.launch('site', { site: 's2', entry: 'door' })
    expect(placeOf(bare.state)).toMatchObject({ id: 's2', floor: 1 })
    expect(usesHere(bare as unknown as G)).toEqual([{ id: 'sites.leave:door', name: '離開：側門', block: '回不到街上（城市的功能沒有裝）。' }])
    expect(() => use(bare as unknown as G, 'sites.leave:door')).toThrow('回不到街上（城市的功能沒有裝）。')
    expect(run(bare as unknown as G)).toMatchObject({ id: 's2' })
  })

  it('每次進去都重開一份：上次打倒的守衛回來了、看過的格子不留', async () => {
    const g = rig()
    enterByVent(g)
    stepIn(g, [1, 3])
    expect(foes(g)).toEqual(['一層保全'])
    await winFight(g)
    const first = at(g)!.map
    expect(g.state.maps.instances[first]!.sheets.lobby!.cells['1,3']).toMatchObject({ used: true })
    g.gridMove([3, 2])
    use(g, 'sites.leave:vent')
    use(g, 'sites.enter:s1:vent')
    const second = at(g)!.map
    expect(second).not.toBe(first)
    expect(g.state.maps.instances[first]).toBeUndefined()
    expect(g.state.ext.sites).toMatchObject({ seq: 2 })
    expect(g.state.maps.instances[second]!.sheets.lobby!.cells['1,3']).toBeUndefined()
    stepIn(g, [1, 3])
    expect(foes(g)).toEqual(['一層保全'])
  })
})

describe('地下通道：另一處要地從這一處的某一層某一格進', () => {
  /** 進灰塔、上到第 2 層、走到 E1（通道的這一頭）。 */
  function atTunnel(log: Heard[] = []): G {
    const g = rig({ log })
    enterByVent(g)
    climb(g, 1)
    g.gridMove([2, 1])
    return g
  }

  it('第 2 層的 E1 列「前往地下賭場：地下通道」（第 1 層的 E 與別的標記沒有）；過去之後 placeOf 是第二處、灰塔的實例關了', () => {
    const log: Heard[] = []
    const g = atTunnel(log)
    expect(usesHere(g).filter((u) => u.id.startsWith('sites.'))).toEqual([{ id: 'sites.cross:s2:tunnel', name: '前往地下賭場：地下通道', block: null }])
    g.gridMove([4, 1])
    expect(useIds(g).filter((id) => id.startsWith('sites.'))).toEqual([])
    g.gridMove([2, 1])
    const rs = use(g, 'sites.cross:s2:tunnel')
    expect(actions(rs)).toEqual(['sites.go', 'sites.enter'])
    expect(placeOf(g.state)).toMatchObject({ where: 'site', id: 's2', floor: 1, sheet: 'cellar' })
    expect(pos(g)).toEqual([0, 1])
    expect(instances(g)).toEqual(['m_street', 'map_s2'])
    expect(run(g)).toMatchObject({ id: 's2', entry: 'tunnel', floor: 'cellar' })
    expect(rs[1]!.triggers).toEqual([{ point: ENTER_FLOOR, where: { place: 'site', site: 's2', district: 'd1', floor: 'cellar' } }])
    expect(log).toEqual([{ kind: 'site', outcome: 'left', result: { site: 's1', entry: 'vent', to: 's2' }, by: 'sites' }])
    expect(g.state.maps.instances[at(g)!.map]!.ext).toMatchObject({ grade: 3, dc_base: 16, guards: { G1: {} } })
  })

  it('從那一頭離開：回到灰塔第 2 層的 E1（第 2 層、run 換回灰塔）；灰塔看得到的是新的一份', () => {
    const log: Heard[] = []
    const g = atTunnel(log)
    use(g, 'sites.cross:s2:tunnel')
    expect(usesHere(g).filter((u) => u.id.startsWith('sites.'))).toEqual([{ id: 'sites.leave:tunnel', name: '離開：地下通道', block: null }])
    const rs = use(g, 'sites.leave:tunnel')
    expect(actions(rs)).toEqual(['sites.leave'])
    expect(placeOf(g.state)).toMatchObject({ id: 's1', floor: 2, sheet: 'mid' })
    expect(pos(g)).toEqual([2, 1])
    expect(run(g)).toMatchObject({ id: 's1', floor: 'mid' })
    expect(instances(g)).toEqual(['m_street', 'map_s1'])
    expect(rs[0]!.triggers).toEqual([{ point: ENTER_FLOOR, where: { place: 'site', site: 's1', district: 'd1', floor: 'mid' } }])
    expect(log.map((x) => [x.outcome, x.result.site])).toEqual([['left', 's1'], ['left', 's2']])
    // 灰塔第 2 層的守衛是第 2 層的
    expect((g.state.maps.instances[at(g)!.map]!.ext as Rec).guards).toEqual(SITE1.guards.mid)
    // 再從灰塔的入口出去：回到街上（灰塔的入口 vent 在第 1 層）
    expect(g.k.activity.active(g.state).map((a) => a.id)).toEqual(['s1'])
  })

  it('不在通道的那一格不能過去（站別的格子 sites.cross 被擋下）；站在別處打開 start 也不行', () => {
    const g = atTunnel()
    g.gridMove([4, 1])
    expect(() => g.k.activity.start(g.k, g.state, 'site', { site: 's2', entry: 'tunnel' })).toThrow('先離開灰塔。')
  })
})

describe('戰敗（W103）', () => {
  it('第 3 層打輸、接受 → 回到這一次入口外面（F1）、sites.thrown、一次 activity.end（thrown）；location 沒變', async () => {
    const log: Heard[] = []
    const g = rig({ log })
    enterByVent(g)
    climb(g, 2)
    expect(placeOf(g.state)).toMatchObject({ floor: 3 })
    stepIn(g, [1, 3])
    expect(foes(g)).toEqual(['頂樓保全'])
    const before = JSON.stringify(loc(g))
    const rs = await loseAndAccept(g)
    expect(actions(rs)).toEqual(['defeat.accept', 'sites.thrown'])
    expect(rs[1]!.outcome).toMatchObject({ result: 'thrown', summary: '你被丟了出來。' })
    expect(run(g)).toBeNull()
    expect(instances(g)).toEqual(['m_street'])
    expect(at(g)).toMatchObject({ sheet: 'street', x: 1, y: 1 })
    expect(JSON.stringify(loc(g))).toBe(before)
    expect(log).toEqual([{ kind: 'site', outcome: 'thrown', result: { site: 's1', entry: 'vent', outside: true }, by: 'sites' }])
    expect(g.k.activity.active(g.state)).toEqual([])
    expect(defeatOf(g.state)).toBeNull()
  })

  it('替身戰敗事件把人帶去隔壁街區（maps.at 換掉）→ 只清掉要地：人在隔壁、沒有 sites.thrown 的搬動（0dq：人一離開那一份地圖，選項那一份報告後面就收掉，不等接受）', async () => {
    const log: Heard[] = []
    const g = rig({ log })
    enterByVent(g)
    // 這一場戰敗用 df_move（選項把人帶去 b_other）
    const id = at(g)!.map
    commit(g, [{ op: 'map.ext', map: id, value: { ...(g.state.maps.instances[id]!.ext as Rec), origin: { sites: { site: 's1' }, defeat_event: 'df_move' } } }])
    stepIn(g, [1, 3])
    g.state.battle!.result = { outcome: 'lose', text: '輸了。' }
    await g.finishBattle()
    const chosen = g.commit(chooseOption(g.k, g.state, 'o1'))
    expect(actions(chosen)).toContain('sites.thrown')
    expect(chosen.find((r) => r.action === 'sites.thrown')!.outcome).toMatchObject({ result: 'cleared' })
    expect(run(g)).toBeNull()
    const rs = g.commit(acceptDefeat(g.k, g.state))
    expect(actions(rs)).toEqual(['defeat.accept'])
    expect(loc(g)).toMatchObject({ block: 'b_other' })
    expect(g.state.maps.instances[at(g)!.map]).toMatchObject({ def: 'm_other' })
    expect(run(g)).toBeNull()
    expect(instances(g).sort()).toEqual(['m_other', 'm_street'])
    expect(log).toEqual([{ kind: 'site', outcome: 'thrown', result: { site: 's1', entry: 'vent', outside: false }, by: 'sites' }])
  })

  it('地下通道裡戰敗：回到那一處（灰塔）第一個在街上的入口外面（F1）', async () => {
    const log: Heard[] = []
    const g = rig({ log })
    enterByVent(g)
    climb(g, 1)
    g.gridMove([2, 1])
    use(g, 'sites.cross:s2:tunnel')
    stepIn(g, [1, 3])
    expect(foes(g)).toEqual(['賭場打手'])
    await loseAndAccept(g)
    expect(at(g)).toMatchObject({ sheet: 'street', x: 1, y: 1 })
    expect(run(g)).toBeNull()
    expect(instances(g)).toEqual(['m_street'])
    expect(log.map((x) => x.outcome)).toEqual(['left', 'thrown'])
  })
})

// ================================================================================================================================
// 事件的 move（director 的 director.move 掛點）
// ================================================================================================================================

const ev = (id: string, move: Rec, o: Rec = {}): Rec => ({ id, scope: 'street', triggers: ['enter_block'], text: `${id}。`, options: [opt('o1', '走。', { outcomes: { any: [move] } })], ...o })
const open = (g: G, event: string): Report[] => g.launch('event', { event }, { by: 'test', ref: 'x1' })
const pick = (g: G, id = 'o1'): Report[] => g.commit(chooseOption(g.k, g.state, id))

/** 替身：回答 area、net 的 move，開出它要的活動（只記下收到的 setup 與 origin）。 */
const moveStub: Feature = {
  id: 'move_stub',
  install(k) {
    for (const kind of ['stub_area', 'stub_net']) {
      k.activity.define({
        kind, owner: 'move_stub', order: 70, active: () => null, allow: [],
        reason: () => '擋住。',
        start: (_k, state, setup, origin) => [{ kind: 'action', action: `${kind}.start`, location: { ...state.location }, party: [], timeline: [], changes: [{ op: 'ext', key: `t_${kind}`, value: { setup, origin } }], outcome: { result: 'open', summary: `${kind} 開了。` } }],
      })
    }
    k.hooks.on('director.move', 'move_stub', ({ move }) => {
      if (typeof move.area === 'string') return move.area === 'a_bad' ? '任務區域 a_bad 查不到' : { kind: 'stub_area', setup: { area: move.area } }
      if (typeof move.net === 'string') return { kind: 'stub_net', setup: { net: move.net } }
      return undefined
    })
  },
}

describe('事件的 move { site, floor?, at? }', () => {
  it('在街上：move { site, floor: 2 } 開進那一處的第 2 層（站在那一層第一個 E）；報告是 sites.enter，enter_floor 的層是 mid', () => {
    const g = rig({ content: { event: [ev('ev_up', { kind: 'move', site: 's1', floor: 2 })] } })
    go(g, 'b_street', 'F1')
    open(g, 'ev_up')
    const rs = pick(g)
    expect(actions(rs).filter((a) => a.startsWith('sites.'))).toEqual(['sites.enter'])
    expect(placeOf(g.state)).toMatchObject({ where: 'site', id: 's1', floor: 2, sheet: 'mid' })
    expect(pos(g)).toEqual([2, 1])
    expect(rs.flatMap((r) => r.triggers ?? [])).toEqual([{ point: ENTER_FLOOR, where: { place: 'site', site: 's1', district: 'd1', floor: 'mid' } }])
    expect(run(g)).toMatchObject({ id: 's1', entry: 'vent', floor: 'mid' })
    expect(loc(g)).toMatchObject({ block: 'b_street', facility: 'F1' })
    expect(g.k.activity.active(g.state).map((a) => a.kind)).toEqual(['site'])
  })

  it('floor 寫圖的 id、at 寫那一層的標記：站在那一格；沒寫 floor 是預設入口的落腳處', () => {
    const g = rig({ content: { event: [ev('ev_t', { kind: 'move', site: 's1', floor: 'mid', at: 'T1' }), ev('ev_d', { kind: 'move', site: 's1' })] } })
    go(g, 'b_street', 'F1')
    open(g, 'ev_t')
    pick(g)
    expect(placeOf(g.state)).toMatchObject({ floor: 2 })
    expect(pos(g)).toEqual([4, 1])
    const h = rig({ content: { event: [ev('ev_d', { kind: 'move', site: 's1' })] } })
    go(h, 'b_street', 'F1')
    open(h, 'ev_d')
    pick(h)
    expect(placeOf(h.state)).toMatchObject({ floor: 1, sheet: 'lobby' })
    expect(pos(h)).toEqual([3, 2])
  })

  it('人在那一處第 1 層時只換層：不重開（同一份實例）、第 1 層打倒守衛的記錄還在、sites.floor、enter_floor 一次；換回去也是', async () => {
    const log: Heard[] = []
    const g = rig({ log, content: { event: [ev('ev_up', { kind: 'move', site: 's1', floor: 2 }), ev('ev_down', { kind: 'move', site: 's1', floor: 1 })] } })
    enterByVent(g)
    stepIn(g, [1, 3])
    await winFight(g)
    const id = at(g)!.map
    open(g, 'ev_up')
    const rs = pick(g)
    expect(actions(rs).filter((a) => a.startsWith('sites.'))).toEqual(['sites.floor'])
    expect(at(g)).toMatchObject({ map: id, sheet: 'mid', x: 2, y: 1 })
    expect(run(g)).toMatchObject({ floor: 'mid', map: id })
    expect(rs.flatMap((r) => r.triggers ?? [])).toEqual([{ point: ENTER_FLOOR, where: { place: 'site', site: 's1', district: 'd1', floor: 'mid' } }])
    expect((g.state.maps.instances[id]!.ext as Rec).guards).toEqual(SITE1.guards.mid)
    open(g, 'ev_down')
    const back = pick(g)
    expect(actions(back).filter((a) => a.startsWith('sites.'))).toEqual(['sites.floor'])
    expect(g.state.maps.instances[id]!.sheets.lobby!.cells['1,3']).toMatchObject({ used: true })
    expect(at(g)).toMatchObject({ map: id, sheet: 'lobby', x: 0, y: 1 })
    expect(instances(g)).toEqual(['m_street', 'map_s1'])
    expect(log).toEqual([])
    expect(g.state.ext.sites).toMatchObject({ seq: 1 })
  })

  it('在別的要地裡：先離開（開不成，整步不成立）', () => {
    const g = rig({ content: { event: [ev('ev_s2', { kind: 'move', site: 's2' })] } })
    enterByVent(g)
    open(g, 'ev_s2')
    expect(() => pick(g)).toThrow('先離開灰塔。')
  })

  it('載入擋下：要地不存在（句子寫出是哪一個）、floor 不是這處的層、at 不是那一層的標記、同時寫 block 和 site', () => {
    const bad = (move: Rec) => () => rig({ content: { event: [ev('ev_bad', move)] } })
    expect(bad({ kind: 'move', site: 's_nope' })).toThrow(ContentError)
    expect(bad({ kind: 'move', site: 's_nope' })).toThrow('查不到要地 s_nope（內容種類 site）')
    expect(bad({ kind: 'move', site: 's1', floor: 9 })).toThrow('要地 s1 沒有「9」這一層（共 3 層：lobby、mid、top）')
    expect(bad({ kind: 'move', site: 's1', floor: 'roof' })).toThrow('要地 s1 沒有「roof」這一層')
    expect(bad({ kind: 'move', site: 's1', floor: 2, at: 'ZZ' })).toThrow('要地 s1 的 mid 上沒有標記 ZZ')
    expect(bad({ kind: 'move', site: 's1', at: 'T1' })).toThrow('要地 s1 的 lobby 上沒有標記 T1')
    expect(bad({ kind: 'move', block: 'b_other', site: 's1' })).toThrow('move 不能同時寫 block 和 site')
    expect(bad({ kind: 'move', site: '' })).toThrow(ContentError)
    // 好的：載得進去；move { block } 照舊是 world 的效果
    expect(() => rig({ content: { event: [ev('ev_ok', { kind: 'move', site: 's1', floor: 'top' }), ev('ev_blk', { kind: 'move', block: 'b_other' })] } })).not.toThrow()
  })

  it('同一個選項的指示（fight、chain、start、move）一組最多一個', () => {
    const two = () => rig({ content: { event: [ev('ev_two', { kind: 'move', site: 's1' }, { options: [opt('o1', '走。', { outcomes: { any: [{ kind: 'move', site: 's1' }, { kind: 'fight', foes: [hit('x')] }] } })] })] } })
    expect(two).toThrow('一組最多一個')
  })

  it('替身回答 area、net：各開出它要的活動（origin 是導演）；回字串就是那一句；拿掉 sites 時 move { site } 的事件載入擋下、其餘事件照常', () => {
    const g = rig({
      features: [moveStub], noSites: false,
      content: { event: [ev('ev_area', { kind: 'move', area: 'a1' }), ev('ev_net', { kind: 'move', net: 'nm1' })] },
    })
    go(g, 'b_street', 'F1')
    open(g, 'ev_area')
    pick(g)
    expect(g.state.ext.t_stub_area).toMatchObject({ setup: { area: 'a1' }, origin: { by: 'director' } })
    open(g, 'ev_net')
    pick(g)
    expect(g.state.ext.t_stub_net).toMatchObject({ setup: { net: 'nm1' }, origin: { by: 'director' } })
    expect(() => rig({ features: [moveStub], content: { event: [ev('ev_a', { kind: 'move', area: 'a_bad' })] } })).toThrow('任務區域 a_bad 查不到')
    // 沒有人答 area（沒裝 move_stub）
    expect(() => rig({ content: { event: [ev('ev_a', { kind: 'move', area: 'a1' })] } })).toThrow('move 到任務區域 a1：沒有功能接得了（要地、任務區域或固定子網的功能沒有裝）。')
    expect(() => rig({ content: { event: [ev('ev_n', { kind: 'move', net: 'nm1' })] } })).toThrow('move 到固定子網 nm1：沒有功能接得了')
    // 拿掉 sites
    expect(() => rig({ noSites: true, noQuest: true, content: { event: [ev('ev_s', { kind: 'move', site: 's1' })] } })).toThrow('move 到要地 s1：沒有功能接得了（要地、任務區域或固定子網的功能沒有裝）。')
    const h = rig({ noSites: true, noQuest: true, content: { event: [ev('ev_blk', { kind: 'move', block: 'b_other' })] } })
    go(h, 'b_street', 'F1')
    open(h, 'ev_blk')
    pick(h)
    expect(loc(h)).toMatchObject({ block: 'b_other' })
  })

  it('執行時沒有人回答（載入時有人接、之後沒有了）就略過：事件照樣結算、不開活動', () => {
    const late: Feature = {
      id: 'late_stub',
      install(k) {
        k.activity.define({ kind: 'late_act', owner: 'late_stub', order: 70, active: () => null, allow: [], reason: () => '擋住。', start: () => { throw new Error('不該被開') } })
        k.hooks.on('director.move', 'late_stub', ({ move, phase }) => (move.area === 'a_late' && phase === 'check' ? { kind: 'late_act', setup: { area: 'a_late' } } : undefined))
      },
    }
    const g = rig({ features: [late], content: { event: [ev('ev_late', { kind: 'move', area: 'a_late' })] } })
    go(g, 'b_street', 'F1')
    open(g, 'ev_late')
    const rs = pick(g)
    expect(actions(rs)).toEqual(['event.close'])
    expect(g.k.activity.active(g.state)).toEqual([])
    expect(loc(g)).toMatchObject({ block: 'b_street', facility: 'F1' })
  })
})

// ================================================================================================================================
// quest 認 site、net 的任務點（whereOf、格子的「任務：…」、questMarkers）
// ================================================================================================================================

const ZZ: Rec = { id: 'zz', title: '終點', kind: 'story', at: { where: 'block', block: 'b_other' }, requires: { flags: ['fx_zz_never'] }, success: { complete: true } }
const story = (id: string, at: Rec, o: Rec = {}): Rec => ({ id, title: `點${id}`, kind: 'story', at, success: { text: '做完了。' }, ...o })
const qline = (nodes: Rec[], o: Rec = {}): Rec => ({
  id: 'fx_t', title: '測試線', summary: '一條測試用的線。', line: 'fixer', start: { kind: 'event' }, nodes: [...nodes, ZZ],
  endings: [{ id: 'good', title: '好結局' }, { id: 'bad', title: '壞結局' }, { id: 'done', title: '完成' }], ...o,
})
const SITE_AT = (floor: unknown, marker?: string): Rec => ({ where: 'site', site: 's1', ...(floor !== undefined ? { floor } : {}), ...(marker ? { marker } : {}) })

/** 一個有網內地名的替身（net_map、net_site；M6-net-maps 與 dive 才是真的）。 */
const netStub: Feature = {
  id: 'net_stub',
  install(k) {
    for (const kind of ['net_map', 'net_site']) k.content.defineKind({ kind, owner: 'net_stub', validate: () => [] })
  },
}
const NETS = { net_map: [{ id: 'nm1', name: '玻璃迷宮', map: 'map_s2' }], net_site: [{ id: 'ns1', name: '群落甲', colony: { map: 'map_s2' } }] }

/** 開始那條線（用效果，和真的一樣），再把人放進灰塔（走通風口）。 */
function questRig(nodes: Rec[], extra: Rec = {}, o: Rig = {}): G {
  const g = rig({ content: { quest: [qline(nodes, extra)], ...o.content }, features: [netStub, ...(o.features ?? [])], ...(o.noSites ? { noSites: true } : {}) })
  go(g, 'b_street', 'F1')
  const r = g.k.effects.resolve([{ kind: 'start_quest', quest: 'fx_t' }], effectCtx(g.k, g.state, { source: 'builtin' }))
  expect(r.errors).toEqual([])
  commit(g, r.changes)
  return g
}
const questNames = (g: G): string[] => usesHere(g).filter((u) => u.name.startsWith('任務：')).map((u) => u.name)

describe('quest：任務點 at 寫 site', () => {
  const content = { net_map: NETS.net_map, net_site: NETS.net_site }

  it('at: { where: site, floor: 2 }：在第 2 層的每個標記上列「任務：…」、第 1 層沒有；人在街上也沒有', () => {
    const g = questRig([story('n1', SITE_AT(2))], {}, { content })
    expect(questNames(g)).toEqual([])
    setFlag(g, 'site:s1:vent_open')
    use(g, 'sites.enter:s1:vent')
    expect(placeOf(g.state)).toMatchObject({ floor: 1 })
    expect(questNames(g)).toEqual([])
    g.gridMove([6, 1])
    g.gridMove([2, 1])
    expect(at(g)).toMatchObject({ sheet: 'mid' })
    expect(questNames(g)).toEqual(['任務：點n1'])
    g.gridMove([4, 1])
    expect(questNames(g)).toEqual(['任務：點n1'])
    // 回第 1 層：沒有
    g.gridMove([0, 1])
    expect(at(g)).toMatchObject({ sheet: 'lobby' })
    expect(questNames(g)).toEqual([])
  })

  it('寫了 marker: E1 時只在那一格；沒寫 floor 的整處每一層都有', () => {
    const g = questRig([story('n1', SITE_AT(2, 'E1'))], {}, { content })
    setFlag(g, 'site:s1:vent_open')
    use(g, 'sites.enter:s1:vent')
    g.gridMove([6, 1])
    g.gridMove([2, 1])
    expect(pos(g)).toEqual([2, 1])
    expect(questNames(g)).toEqual(['任務：點n1'])
    g.gridMove([4, 1])
    expect(questNames(g)).toEqual([])
    const h = questRig([story('n1', SITE_AT(undefined))], {}, { content })
    setFlag(h, 'site:s1:vent_open')
    use(h, 'sites.enter:s1:vent')
    expect(questNames(h)).toEqual(['任務：點n1'])
  })

  it('開任務點的視窗與結算在要地裡放行（quest.start、commit:quest.）；任務點做完了', () => {
    const g = questRig([story('n1', SITE_AT(2))], {}, { content })
    setFlag(g, 'site:s1:vent_open')
    use(g, 'sites.enter:s1:vent')
    g.gridMove([6, 1])
    g.gridMove([2, 1])
    expect(g.blockOf('quest.start')).toBeNull()
    expect(g.blockOf('commit:quest.open')).toBeNull()
    const rs = g.launch('quest', { quest: 'fx_t', node: 'n1' })
    expect(rs.length).toBeGreaterThan(0)
    expect(run(g)).toMatchObject({ id: 's1', floor: 'mid' })
    expect(g.k.activity.active(g.state).map((a) => a.kind)).toContain('site')
  })

  it('block 的任務點在要地裡不列（W95：location 還是門外的街區）；在街上照舊列', () => {
    const g = questRig([story('n_blk', { where: 'block', block: 'b_street' })], {}, { content })
    expect(questNames(g)).toEqual(['任務：點n_blk'])
    setFlag(g, 'site:s1:vent_open')
    use(g, 'sites.enter:s1:vent')
    expect(loc(g)).toMatchObject({ block: 'b_street' })
    expect(questNames(g)).toEqual([])
    g.gridMove([6, 1])
    expect(questNames(g)).toEqual([])
  })

  it('questUses 直接問：marker 參數蓋過現在站的格子；hereMatches 的 marker 也看站的那一格', () => {
    const g = questRig([story('n1', SITE_AT(2, 'T1'))], {}, { content })
    setFlag(g, 'site:s1:vent_open')
    use(g, 'sites.enter:s1:vent')
    g.gridMove([6, 1])
    g.gridMove([2, 1])
    expect(questUses(g.k, g.state, 'site', 'T1').map((u) => u.name)).toEqual(['任務：點n1'])
    expect(questUses(g.k, g.state, 'site', 'E1').map((u) => u.name)).toEqual([])
    expect(questUses(g.k, g.state, 'site').map((u) => u.name)).toEqual([])
    g.gridMove([4, 1])
    expect(questUses(g.k, g.state, 'site').map((u) => u.name)).toEqual(['任務：點n1'])
  })
})

describe('quest：questMarkers 與 whereOf', () => {
  const content = { net_map: NETS.net_map, net_site: NETS.net_site }

  it('questMarkers({ site, floor })：寫了 floor 的要站在那一層；where 帶層名（floors[].name）與 marker；kind 是 site、名字是要地的名字', () => {
    const g = questRig([story('n1', SITE_AT(2, 'E1'))], {}, { content })
    const m = questMarkers(g.k, g.state, { site: 's1', floor: 'mid' })
    expect(m).toEqual([{ quest: 'fx_t', node: 'n1', role: 'report', where: { kind: 'site', id: 's1', name: '灰塔', floor: '二樓辦公室', marker: 'E1' }, status: 'active', priority: 'quest', title: '測試線：點n1', at: { map: 'map_s1', sheet: 'mid', x: 2, y: 1 } }])
    expect(questMarkers(g.k, g.state, { site: 's1', floor: 'lobby' })).toEqual([])
    expect(questMarkers(g.k, g.state, { site: 's1' })).toEqual([])
    expect(questMarkers(g.k, g.state, { site: 's2', floor: 'mid' })).toEqual([])
    expect(questMarkers(g.k, g.state, { block: 'b_street' })).toEqual([])
  })

  it('沒寫 floor：那一處任何一層都標；floor 寫陣列：任一層；整數與圖的 id 都收；沒寫 marker 就沒有 where.marker', () => {
    const g = questRig([story('n1', SITE_AT(undefined))], {}, { content })
    const m = questMarkers(g.k, g.state, { site: 's1', floor: 'top' })
    expect(m).toHaveLength(1)
    expect(m[0]!.where).toEqual({ kind: 'site', id: 's1', name: '灰塔' })
    const h = questRig([story('n1', SITE_AT(['top', 1]))], {}, { content })
    expect(questMarkers(h.k, h.state, { site: 's1', floor: 'lobby' })).toHaveLength(1)
    expect(questMarkers(h.k, h.state, { site: 's1', floor: 'top' })[0]!.where.floor).toBe('頂樓、一樓大廳')
    expect(questMarkers(h.k, h.state, { site: 's1', floor: 'mid' })).toEqual([])
  })

  it('net：固定子網與群落照 site 的做法標（net_map 的 map 的圖名當層名）；網內的街區照舊不標', () => {
    const g = questRig([story('n1', { where: 'net', net: 'nm1', floor: 2 }), story('n2', { where: 'net', net: 'ns1' }), story('n3', { where: 'net', net: 'b_other' })], {}, { content })
    // 一個點開著：第一個（其餘的順序走）
    const all = (place: Rec) => questMarkers(g.k, g.state, place as never).map((x) => [x.node, x.where.kind, x.where.name, x.where.floor])
    expect(all({ net: 'nm1', floor: 'vault' })).toEqual([['n1', 'net', '玻璃迷宮', '金庫']])
    expect(all({ net: 'nm1', floor: 'cellar' })).toEqual([])
    expect(all({ block: 'b_other' })).toEqual([])
  })

  it('whereOf：net 的名字先查 net_map、再 net_site、最後 block；site 的 floor 沒有 floors[].name 時用圖的 name；查不到是 id', () => {
    const g = questRig([story('n1', SITE_AT(2))], {}, { content: { ...content, net_map: [...NETS.net_map, { id: 'b_other', name: '蓋過街區的名字', map: 'map_s2' }] } })
    const w = (at: Rec) => whereOf(g.k, at)
    expect(w({ where: 'net', net: 'nm1', floor: 1, marker: 'E1' })).toEqual({ kind: 'net', id: 'nm1', name: '玻璃迷宮', floor: '地下室', marker: 'E1' })
    expect(w({ where: 'net', net: 'ns1', floor: 'vault' })).toEqual({ kind: 'net', id: 'ns1', name: '群落甲', floor: '金庫' })
    expect(w({ where: 'net', net: 'b_other' })).toEqual({ kind: 'net', id: 'b_other', name: '蓋過街區的名字' })
    expect(w({ where: 'net', net: 'b_street' })).toEqual({ kind: 'net', id: 'b_street', name: '後巷' })
    expect(w({ where: 'net', net: 'nowhere' })).toEqual({ kind: 'net', id: 'nowhere', name: 'nowhere' })
    expect(w({ where: 'site', site: 's2', floor: 2 })).toEqual({ kind: 'site', id: 's2', name: '地下賭場', floor: '金庫' })
    expect(w({ where: 'site', site: 's1', floor: 'top' })).toEqual({ kind: 'site', id: 's1', name: '灰塔', floor: '頂樓' })
    expect(w({ where: 'site', site: 'ghost', floor: 1 })).toEqual({ kind: 'site', id: 'ghost', name: 'ghost' })
    expect(w({ where: 'area', area: 'a1' })).toEqual({ kind: 'area', id: 'a1', name: 'a1' })
    expect(w({ where: 'block', block: 'b_street', facility: 'F1' })).toEqual({ kind: 'block', id: 'b_street', name: '後巷', facility: 'F1' })
  })
})

describe('載入檢查', () => {
  const load = (content: Record<string, Rec[]>) => () => rig({ content })

  it('沒有問題的內容載得進去；內容種類 site 不是 overridable（同 id 重複擋下）', () => {
    expect(load({})).not.toThrow()
    expect(() => rig({ extraPacks: [{ id: 'dup', content: { site: [SITE1] } as unknown as ContentPack['content'] }] })).toThrow(ContentError)
  })

  it('格式：每個欄位錯在哪一筆、哪一個欄位都寫出來', () => {
    const msgs = (patch: Rec) => { try { rig({ content: { site: [{ ...SITE1, ...patch }, SITE2] as Rec[] } }) } catch (e) { return (e as Error).message } return '' }
    expect(msgs({ name: '' })).toContain('要有 name')
    expect(msgs({ grade: 6 })).toContain('grade 要是 1～5 的整數')
    expect(msgs({ floors: [] })).toContain('floors 要是樓層的陣列，至少一層')
    expect(msgs({ entries: [] })).toContain('entries 要是入口的陣列，至少一個')
    expect(msgs({ entries: [{ id: 'a', name: 'x', from: { block: 'b_street' }, land: { floor: 1, at: 'E1' } }] })).toContain('entries[0].from.facility 要是非空字串')
    expect(msgs({ entries: [{ id: 'a', name: 'x', from: { block: 'b_street', facility: 'F1', site: 's2' }, land: { floor: 1, at: 'E1' } }] })).toContain('不能一起寫')
    expect(msgs({ entries: [{ id: 'a', name: 'x', from: { block: 'b_street', facility: 'F1' }, land: { floor: 1, at: 'E1' }, requires: { kind: 'nope_kind' } }] })).toContain('entries[0].requires')
    expect(msgs({ memory: [1] })).toContain('memory 要是記憶旗標的名字')
  })

  it('載入之後：地圖、樓層對得上、land.at 要是那一層的 E、from 查得到、guards 要是 G、敵人的單位來源', () => {
    const msgs = (patch: Rec, more: Rec = {}) => { try { rig({ content: { site: [{ ...SITE1, ...patch }, SITE2] as Rec[], ...more } }) } catch (e) { return (e as Error).message } return '' }
    expect(msgs({ map: 'map_none' })).toContain('site/s1：map map_none 查不到（special_map）')
    expect(msgs({ floors: [{ id: 'mid', name: 'a' }, { id: 'lobby', name: 'b' }, { id: 'top', name: 'c' }] })).toContain('floors（mid、lobby、top）要和地圖 map_s1 的 sheets（lobby、mid、top）一一對應、同順序')
    expect(msgs({ entries: [{ ...SITE1.entries[0], land: { floor: 1, at: 'G1' } }] })).toContain('land.at G1 要是 E（入口）標記（拿到 G）')
    expect(msgs({ entries: [{ ...SITE1.entries[0], land: { floor: 1, at: 'E9' } }] })).toContain('land.at E9 在 lobby 上查不到')
    expect(msgs({ entries: [{ ...SITE1.entries[0], land: { floor: 7, at: 'E1' } }] })).toContain('land.floor 7 不是這處要地的樓層')
    expect(msgs({ entries: [{ ...SITE1.entries[0], from: { block: 'b_nope', facility: 'F1' } }] })).toContain('from.block b_nope 查不到')
    expect(msgs({ entries: [{ ...SITE1.entries[0], from: { block: 'b_street', facility: 'F9' } }] })).toContain('from.facility F9 不是街區 b_street 的設施')
    expect(msgs({ guards: { mid: { G9: { foes: [hit('x')] } } } })).toContain('guards.mid.G9 在 mid 上查不到')
    expect(msgs({ guards: { mid: { T1: { foes: [hit('x')] } } } })).toContain('guards.mid.T1 要是 G（保全崗）標記（拿到 T）')
    expect(msgs({ guards: { roof: { G1: { foes: [hit('x')] } } } })).toContain('guards.roof 不是這處要地的樓層')
    expect(msgs({ guards: { mid: { G1: { foes: [{ from: 'ghost_source' }] } } } })).toContain('沒有「ghost_source」這種單位的來源')
    expect(msgs({ entries: [{ ...SITE1.entries[1], fight: { foes: [{ from: 'ghost_source' }] } }] })).toContain('fight.foes：沒有「ghost_source」這種單位的來源')
    // s2 的 tunnel 從 s1 的第 2 層、不存在的標記走過來
    const tunnel = { ...SITE2, entries: [{ ...SITE2.entries[0], from: { site: 's1', floor: 2, at: 'E7' } }] }
    expect(msgs({}, { site: [SITE1, tunnel] as Rec[] })).toContain('from.at E7 在 s1 的 mid 上查不到')
    expect(msgs({}, { site: [SITE1, { ...tunnel, entries: [{ ...SITE2.entries[0], from: { site: 'sx', floor: 2, at: 'E1' } }] }] as Rec[] })).toContain('from.site sx 查不到')
    expect(msgs({}, { site: [SITE1, { ...SITE2, map: 'm_street' }] as Rec[] })).toContain('的 kind 要是 site')
  })

  it('警告（不擋）：入口少於兩個、每個入口都要先打一場', () => {
    const g = rig()
    const warns = (g.k as unknown as { features: string[] }) && sitesFeature.warnings!(g.k)
    expect(warns).toEqual(['要地 s2（地下賭場）只有 1 個入口：SITES 1.3 要求至少兩種，其中一種不用打。'])
    const h = rig({ content: { site: [{ ...SITE1, entries: SITE1.entries.map((e) => ({ ...e, fight: { foes: [hit('x')] } })) }, SITE2] as Rec[] } })
    expect(sitesFeature.warnings!(h.k)).toEqual(['要地 s1（灰塔）的每個入口都要先打一場：SITES 1.3 要求至少有一種不用打。', '要地 s2（地下賭場）只有 1 個入口：SITES 1.3 要求至少兩種，其中一種不用打。'])
  })

  it('quest 的 at 寫 site：載入時查得到要地、floor、marker；沒有 sites（沒有 site 這個內容種類）時擋下並說清楚', () => {
    const q = (at: Rec, o: Rig = {}) => () => rig({ ...o, content: { quest: [qline([story('n1', at)])] }, features: [netStub] })
    expect(q(SITE_AT(2, 'E1'))).not.toThrow()
    expect(q(SITE_AT(9))).toThrow('floor 9 超出要地 s1 的樓層（1～3）')
    expect(q(SITE_AT('roof'))).toThrow('沒有 roof 這一層')
    expect(q(SITE_AT(2, 'ZZ9'))).toThrow('沒有標記 ZZ9')
    expect(q({ where: 'site', site: 'ghost' })).toThrow('查不到要地 ghost')
    expect(q(SITE_AT(2), { noSites: true })).toThrow('還沒有要地的內容種類（site）')
    expect(placeProblems(rig().k.content, { where: 'site', site: 's2', floor: 2, marker: 'G1' })).toEqual([])
  })
})

describe('拿掉 sites 照樣跑，存檔讀檔', () => {
  it('沒有 sites：世界、探索、導演、任務照常（街上走、開事件、任務點列在街上）；活動 site 不存在', () => {
    const g = rig({ noSites: true, content: { quest: [qline([story('n_blk', { where: 'block', block: 'b_street' })])] } })
    expect(g.k.activity.get('site')).toBeUndefined()
    expect(g.k.content.hasKind('site')).toBe(false)
    go(g, 'b_street', 'F1')
    expect(usesHere(g).map((u) => u.id).filter((id) => id.startsWith('sites.'))).toEqual([])
    const r = g.k.effects.resolve([{ kind: 'start_quest', quest: 'fx_t' }], effectCtx(g.k, g.state, { source: 'builtin' }))
    commit(g, r.changes)
    expect(usesHere(g).map((u) => u.name)).toEqual(['任務：點n_blk'])
    expect(g.gridMove([6, 1]).status).toBe('applied')
  })

  it('在要地裡存檔再讀：run、實例、place 原樣，狀態通過驗證；讀回之後能離開', () => {
    const g = rig()
    enterByVent(g)
    g.gridMove([6, 1])
    const text = g.save('manual', 't')
    const h = rig()
    expect(h.load(text)).toBeNull()
    expect(validateState(JSON.parse(JSON.stringify(h.state)))).toEqual([])
    expect(run(h)).toMatchObject({ id: 's1', floor: 'mid' })
    expect(placeOf(h.state)).toMatchObject({ id: 's1', floor: 2 })
    expect(h.state.ext.sites).toEqual(g.state.ext.sites)
    h.gridMove([1, 1])
    h.gridMove([0, 1])
    expect(at(h)).toMatchObject({ sheet: 'lobby' })
    h.gridMove([3, 2])
    use(h, 'sites.leave:vent')
    expect(run(h)).toBeNull()
    expect(at(h)).toMatchObject({ sheet: 'street', x: 1, y: 1 })
  })

  it('同一個種子、同一串操作 → 狀態一樣（沒有亂數落在要地的結構裡）', () => {
    const play = () => {
      const g = rig({ seed: 11 })
      enterByVent(g)
      g.gridMove([6, 1])
      g.gridMove([2, 1])
      use(g, 'sites.cross:s2:tunnel')
      use(g, 'sites.leave:tunnel')
      return stateHash(g.state)
    }
    expect(play()).toBe(play())
  })
})
