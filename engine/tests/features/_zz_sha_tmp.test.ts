// 驗收測試：dev/work/M3-netrun.md（cpp-feature）。features/netrun：網內地圖上的一趟行程（活動 face.net 與 netrun，同一份實作）。
// 規格：CYBERSPACE 8.1 節（生成的規則、節點、密度表、休息點、探索不算脫離戰鬥）、8.3 節（追蹤度在生成的子網裡）、6.8、6.10 節；NETRUNNING 第 3～5 節；
// COMMISSIONS 2.3 節；UI 第 5 節；dev/adr/0018 第五～七、九、十節與 N2、N5、N6、N13、N15、N22、N24、N26。
// 內容是測試自帶的最小假資料：幾筆 net_region（小一點的密度）、兩個假蕾絲與一個白蕾絲（enemy_pick 挑得到）、TEST_NET_COMBAT 的攻擊；不讀 engine/data。
// 副本用「假的 commission 活動」代替（只為了確認 face.net.start 與 commit:netrun. 在委託副本裡放行）。

import { describe, expect, it } from 'vitest'
import type { Change, ContentPack, Feature, GridUse, Launch, Origin, ReportDraft } from '../../src'
import { ActionBlocked, Sheet, clone, effectCtx, endActivity, gridHere, meterOf, openMap } from '../../src'
import { enemiesFeature } from '../../src/features/enemies'
import { exploreFeature } from '../../src/features/explore'
import { usesAt } from '../../src/features/explore/uses'
import {
  ACT_FACE, ACT_NET, DEFAULT_REGIONS, NETRUN_ALLOW, descend, encounterAfter, gateDc, layerSpec, logout, netExt, netrunFeature, netrunRules, netrunView, nodeUses, readRun, regionOf, regionProblems, ruleProblems, useNode,
} from '../../src/features/netrun'
import { onBattleEnd, reinforceOf, sneakDraft } from '../../src/features/netrun/fight'
import { generateSheet, seedRand } from '../../src'
import { TEST_ACTIVITY, TEST_NET_COMBAT, makeActor, makeGame, netWeapon, playOut } from '../../src/testkit'

type Rec = Record<string, unknown>

// ===================================================================================================================
// 假資料
// ===================================================================================================================

const SKILLS = ['firearms', 'brawl', 'composure', 'interface', 'sync', 'stealth'].map((id) => ({ id, name: id, attr: id === 'composure' ? 'resolve' : id === 'stealth' || id === 'firearms' ? 'reflex' : id === 'interface' ? 'intellect' : 'body', desc: `${id}。` }))
const lace = (id: string, rank: string, color: string, more: Rec = {}): Rec => ({
  id, name: `測試${id}`, desc: '測試用的網內敵人。', faction: 'f_a', rank, grades: [1, 5], kind: 'lace', color,
  position: { prefer: [2, 3], cover_use: 0.5 }, ai: { prefer: 'overloaded', focus: 1, flee_below: 0 }, ...more,
})

/** 小一點的子網：9 × 7；自己去的那一趟一場遭遇、休息點一個；委託的階段只有那一場。這一份測的是本體，沒有陷阱（陷阱踩上去會停下來，第二張 M3-netrun-nodes 才測）。 */
const TINY = {
  id: 'tiny', name: '小子網', map_kind: 'subnet', size: [9, 7], carve: [16, 22], sight: 2, pressure: 'trace', cover: 'medium', dc: [10, 13, 16, 19, 22],
  layer: { foe: [1, 1], patrol: [0, 0], archive: [0, 1], trap: [0, 0], rest: [1, 1], safe: [0, 0], control: [0, 0], person: [0, 0] },
  commission: { foe: [1, 1], patrol: [0, 0], archive: [0, 0], trap: [0, 0], rest: [1, 1], safe: [0, 0], control: [0, 0], person: [0, 0] },
}
/** 單向與會斷的鏈路都多（挖完再打通幾處讓路成環）。 */
const TWISTY = { ...TINY, id: 'twisty', name: '彎彎曲曲的網', size: [11, 9], carve: [30, 40], oneway: 1, fragile: 1, loops: 3, layer: { ...TINY.layer, foe: [0, 0] } }
/** 沒有壓力條的區。 */
const CALM = { ...TINY, id: 'calm', name: '平靜的網', pressure: 'none', safe: true }

const PACK: ContentPack = {
  id: 'netrun_test',
  content: {
    skill: SKILLS,
    battle_status: (['weapon', 'defense', 'tool'] as const).map((s) => ({ id: `jam_${s}`, name: `${s}構裝停用`, desc: '被干擾。', until: 'own_turn_end', turns: 1, kind: 'debuff' })),
    faction: [{ id: 'f_a', name: '甲公司', short: '甲', class: 'corp' }, { id: 'f_empty', name: '空公司', short: '空', class: 'corp' }],
    net_region: [TINY, CALM, TWISTY],
    ...(process.env.SHA_CHANCE0 ? { netrun_rule: [{ id: 'default', blind_spot_chance: 0 }] } : {}),
    enemy: [lace('en_pink_m', 'minion', 'pink'), lace('en_pink_e', 'elite', 'pink'), lace('en_white', 'minion', 'white', { position: { prefer: [4] } }), lace('en_boss', 'boss', 'black', { grades: [1, 5] })],
    special_map: [{
      id: 'map_real', kind: 'block', size: [5, 3],
      sheets: [{ id: 's', name: '街', size: [5, 3], layout: ['#####', '#E..#', '#####'], cells: [{ id: 'E1', at: [1, 1], mark: 'E', name: '入口' }] }],
    }],
  },
} as unknown as ContentPack

/** 測試自己的衍生數值：甲板等級（角色的 ext.testdeck）、追蹤度起始值的加減（ext.tstart）。 */
const STATS: Feature = {
  id: 'netrun_test_stats',
  install(k) {
    k.stats.defineStat({ id: 'deck_grade', owner: 'netrun_test_stats', name: '甲板', base: (state, actor) => (state.actors[actor]?.ext.testdeck ? 1 : 0) })
    k.stats.defineStat({ id: 'net_trace_start', owner: 'netrun_test_stats', name: '追蹤度的起始加減', base: (state, actor) => Number(state.actors[actor]?.ext.tstart ?? 0), min: -100, max: 100 })
  },
}

/** 內海的武器構裝（很強，讓程式代打一定贏）與一個「拔線」的行動（和 netcombat 的一樣：setOut 成 jacked_out）。 */
const COMBAT: Feature = {
  id: 'netrun_test_combat',
  install(k) {
    k.battle.loadout('netrun_test_combat', (_s, _a, mode) => (mode === 'net' ? { weapons: [netWeapon(40, 14)] } : undefined))
    k.battle.action({
      id: 'test.net.jack', owner: 'netrun_test_combat', name: '拔線', desc: '自己登出。', group: 'system', icon: 'flee', modes: ['net'], target: 'none', order: 9,
      cost: () => ({ ap: 1 }),
      run: (run, u) => void run.setOut(u, 'jacked_out'),
    })
  },
}

/** 記下每一次 activity.end（kind、outcome、result、origin）。 */
const ENDS: Array<{ kind: string; id: string; outcome: string; result: Rec; origin: Origin }> = []
const SPY: Feature = {
  id: 'netrun_test_spy',
  install(k) {
    k.hooks.on('activity.end', 'netrun_test_spy', ({ kind, id, outcome, result, origin }) => {
      ENDS.push({ kind, id, outcome, result: clone(result), origin: clone(origin) })
    })
  },
}

/** 假的委託副本：state.ext.fake_commission 有值時進行中；放行什麼由 netrun 自己登記（k.activity.allow('commission', …)）。 */
const FAKE_COMMISSION: Feature = {
  id: 'netrun_test_commission',
  install(k) {
    k.activity.define({
      kind: 'commission', owner: 'netrun_test_commission', order: 90,
      active: (s) => (s.ext.fake_commission ? { id: 'c1', label: '假的副本' } : null),
      allow: ['commit:fake.', 'battle.', 'commit:battle.', 'chain:battle_end', 'grid.', 'commit:grid.', 'commit:defeat.'],
      reason: () => '副本進行中。',
    })
  },
}

/** 之後的區：回答 netrun.round（每個探索回合一個計數）與 netrun.close（記下怎麼結束的、加一句話）。 */
const HOOKS: Feature = {
  id: 'netrun_test_hooks',
  install(k) {
    k.hooks.on('netrun.round', 'netrun_test_hooks', ({ run }) => [{ op: 'counter', key: 'ticks', delta: 1 }, { op: 'counter', key: `round_${run.round}`, delta: 1 }])
    k.hooks.on('netrun.close', 'netrun_test_hooks', ({ outcome, run }) => ({ changes: [{ op: 'flag', key: 'closed', value: `${outcome}:${run.id}` }], lines: [`收尾（${outcome}）。`] }))
  },
}

const FEATURES = [enemiesFeature, exploreFeature, netrunFeature, TEST_NET_COMBAT, STATS, COMBAT, SPY, TEST_ACTIVITY, FAKE_COMMISSION]

const ORIGIN: Origin = { by: 'commission', ref: 'c1', ext: { commission: 'c1', stage: 1, face: 'net' } }
const SETUP = { region: 'tiny', grade: 1, faction: 'f_a', layer: 'staff', encounter: ['minion', 'minion', 'elite'], seed: 11, commission: 'c1', stage: 1, face: 'net' }

interface Opts {
  seed?: number
  /** 隊員：幾個人（主角加同伴）；每個人都有甲板 */
  party?: number
  deck?: boolean
  pc?: Rec
  more?: Feature[]
  commission?: boolean
}
type G = ReturnType<typeof makeGame>['game']

function setup(o: Opts = {}) {
  const pc = { ext: { ...(o.deck === false ? {} : { testdeck: 1 }) }, attrs: { resolve: 14 }, ...(o.pc ?? {}) }
  const actors = Array.from({ length: (o.party ?? 2) - 1 }, (_, i) => makeActor({ id: `c${i + 1}`, name: `同伴${i + 1}`, role: 'companion', ext: o.deck === false ? {} : { testdeck: 1 } }))
  const t = makeGame({ seed: o.seed ?? 5, features: [...FEATURES, ...(o.more ?? [])], content: [PACK], pc: pc as never, actors })
  if (o.commission) commit(t.game, [{ op: 'ext', key: 'fake_commission', value: 1 }])
  return t
}

const commit = (g: G, changes: Change[], action = 'netrun.test'): ReturnType<G['commit']> => g.commit({ kind: 'system', action, location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' } })
const launch = (g: G, kind: string = ACT_FACE, setup: Rec = SETUP, origin: Origin = ORIGIN) => g.launch(kind, setup, origin)
const run = (g: G) => readRun(g.state)!
const ext = (g: G) => netExt(g.state, run(g).map)!
const here = (g: G) => gridHere(g.k, g.state)!
const at = (g: G): [number, number] => [g.state.maps.at!.x, g.state.maps.at!.y]
const trace = (g: G) => meterOf(g.k, g.state, 'trace', run(g).map)
const ends = (kind?: string) => ENDS.filter((e) => !kind || e.kind === kind)

/** 第一個讓 want 成立的種子（種子不同，地圖與骰面都不同）。 */
function seedWhere(opts: Opts, want: (g: G) => boolean, start = 1): number {
  for (let seed = start; seed < start + 120; seed++) {
    try {
      if (want(setup({ ...opts, seed }).game)) return seed
    } catch {
      // 這個種子開不成，換下一個
    }
  }
  throw new Error('找不到合適的種子')
}

// ---- 看地圖 ----

const key = (p: [number, number]) => `${p[0]},${p[1]}`
/** 現在這一層的格子（套上改過的）。 */
const sheetOf = (g: G): Sheet => here(g).sheet
const markerOfKind = (g: G, mark: string) => (sheetOf(g).def.cells ?? []).filter((m) => m.mark === mark)
const nodes = (g: G) => ext(g).graph[g.state.maps.at!.sheet]!.nodes
const isNode = (g: G, p: [number, number]) => nodes(g).some((n) => key(n.at) === key(p))
/** 現在站的位置走得到的格子（不含上了鎖的）。 */
const reachable = (g: G): Set<string> => sheetOf(g).reachable({ x: at(g)[0], y: at(g)[1] })
/** 走到某一格：成功才回傳。 */
function go(g: G, p: [number, number]): void {
  const r = g.gridMove(p)
  if (r.status !== 'applied') throw new Error(`走不到 ${key(p)}：${r.reason}`)
}
/** 站在遭遇節點旁邊（走得到的那一側）。 */
function standByFoe(g: G): { foe: ReturnType<typeof markerOfKind>[number]; spot: [number, number] } {
  const foe = markerOfKind(g, 'f')[0]!
  const reach = reachable(g)
  const spot = ([[0, -1], [1, 0], [0, 1], [-1, 0]] as const).map(([dx, dy]) => [foe.at[0] + dx, foe.at[1] + dy] as [number, number]).find((p) => reach.has(key(p)))
  if (!spot) throw new Error('走不到遭遇節點的旁邊')
  go(g, spot)
  return { foe, spot }
}
const draftOf = (g: G, id: string, markerId?: string): ReportDraft => useNode(g.k, g.state, id, markerId)
const uses = (g: G): GridUse[] => nodeUses(g.k, g.state)


import { createHash } from 'node:crypto'
import { writeFileSync } from 'node:fs'

/** 委託的內海段的報告逐位元組比對用（暫時的檔案，比完就刪）：走過一串固定的動作，回傳全部報告的 sha256。 */
function drive(seed: number, regionId: string, layers: string[], withFight: boolean): string {
  const t = setup({ seed, commission: true })
  const g = t.game
  try {
    g.launch(ACT_FACE, { ...SETUP, region: regionId, layers, seed: seed + 100, encounter: ['minion', 'elite'] }, ORIGIN)
  } catch (e) {
    return `launch-fail:${(e as Error).message}`
  }
  const trail: string[] = []
  const nodesIn = (): Array<[number, number]> => {
    const reach = reachable(g)
    return nodes(g).map((n) => n.at as [number, number]).filter((p) => reach.has(key(p)) && key(p) !== key(at(g))).sort((a, b) => (a[1] - b[1]) || (a[0] - b[0]))
  }
  for (let step = 0; step < 14; step++) {
    const list = nodesIn()
    if (!list.length) break
    const p = list[step % list.length]!
    const r = g.gridMove(p)
    trail.push(`${key(p)}:${r.status}`)
    if (g.battle) {
      playOut(g)
      trail.push('battle')
    }
    if (!readRun(g.state)) break
  }
  if (readRun(g.state) && withFight) {
    try {
      standByFoe(g)
      const d = useNode(g.k, g.state, 'fight', markerOfKind(g, 'f')[0]!.id)
      g.commit(d)
      if (g.battle) playOut(g)
    } catch (e) {
      trail.push(`fightfail:${(e as Error).message}`)
    }
  }
  if (readRun(g.state)) {
    try {
      g.commit(useNode(g.k, g.state, 'wipe'))
    } catch (e) {
      trail.push(`wipefail:${(e as Error).message}`)
    }
  }
  if (readRun(g.state)) {
    try {
      g.commit(logout(g.k, g.state))
    } catch (e) {
      trail.push(`logoutfail:${(e as Error).message}`)
    }
  }
  return createHash('sha256').update(JSON.stringify(g.state.reports, process.env.SHA_NOTRACED ? (k, v) => (k === 'traced' ? undefined : v) : undefined)).update(trail.join('|')).digest('hex')
}

describe('sha capture (temporary)', () => {
  it('capture', () => {
    const out: Record<string, string> = {}
    for (const region of ['tiny', 'subnet']) {
      for (let seed = 1; seed <= 12; seed++) {
        out[`${region}/${seed}/1`] = drive(seed, region, ['staff'], seed % 2 === 0)
        out[`${region}/${seed}/3`] = drive(seed, region, ['guest', 'staff', 'core'], seed % 2 === 1)
      }
    }
    writeFileSync(process.env.SHA_OUT ?? '/tmp/sha.json', JSON.stringify(out, null, 1))
    expect(Object.keys(out).length).toBeGreaterThan(10)
  })
})
