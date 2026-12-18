// 給下游的驗收測試（寫好、現在會失敗）：dev/work/M6-people.md 寅組（cpp-feature）。網內的人節點與渡口的流竄 AI 是站在格子上的人：相鄰才能做、
// 站在標記上不再從格子動作列；匿名的人與流竄 AI 不在 npcsHere 裡。規格：dev/adr/0023 P13；不變式 1342（寅組寫）。
// （寅組做完，已從 tests/pending 搬到 tests/features。）
//
// 測試世界：
//   子網的人節點  測試自帶的最小一份（照 M3-netrun-nodes 的寫法）：11 × 9 的生成子網、一層一個人節點（區的 person: [1, 1]）；主角會交涉、有主控（快駭）。
//                 testkit 的子網（worldNet、m6 的 nm_tw6_cell）都沒有 p 節點，所以這裡用區的數量生一個，不改 testkit 的內容。
//   渡口          testkit 的 M6 世界（M6_SETUPS.reef_wall 之後開 colony { from: wall }）：入口 (1,1)，三位流竄 AI 依序站 $1 (3,1)、$2 (5,1)、$3 (7,1)。

import { describe, expect, it } from 'vitest'
import type { ContentPack, Feature, MarkerDef } from '../../src'
import { ActionBlocked, chebyshev, gridHere } from '../../src'
import { colonyFeature, readVisit } from '../../src/features/colony'
import { enemiesFeature } from '../../src/features/enemies'
import { exploreFeature } from '../../src/features/explore'
import { ACT_NET, netExt, netrunFeature, nodeUses, readRun, useNode } from '../../src/features/netrun'
import { npcsHere } from '../../src/features/npcs'
import type { Game } from '../../src/shell/game'
import { FERRY_CELLS, M6_SETUPS, TEST_ACTIVITY, TEST_NET_COMBAT, makeActor, makeGame, meet, netWeapon, peopleOf, personOf, standOn } from '../../src/testkit'

type Rec = Record<string, unknown>

// =================================================================================================================================
// 子網的人節點（測試自帶的最小一份）
// =================================================================================================================================

const SKILLS = ['firearms', 'composure', 'interface', 'stealth', 'negotiate'].map((id) => ({
  id, name: id, desc: `${id}。`, attr: id === 'composure' ? 'resolve' : id === 'stealth' || id === 'firearms' ? 'reflex' : id === 'interface' ? 'intellect' : 'charm',
}))
const COUNTS0 = { foe: [0, 0], patrol: [0, 0], archive: [0, 0], trap: [0, 0], rest: [0, 0], safe: [0, 0], control: [0, 0], person: [0, 0] }
/** 11 × 9 的子網，一層一個人節點。more 蓋掉區的欄位（handled……）。 */
const NX = (more: Rec = {}): Rec => ({
  id: 'nx_people', name: '人節點測試網', map_kind: 'subnet', size: [11, 9], carve: [30, 40], sight: 3, pressure: 'trace', cover: 'medium', dc: [10, 13, 16, 19, 22],
  layer: { ...COUNTS0, person: [1, 1] }, ...more,
})
const PACK: ContentPack = {
  id: 'people_net_test',
  content: {
    skill: SKILLS,
    battle_status: (['weapon', 'defense', 'tool'] as const).map((s) => ({ id: `jam_${s}`, name: `${s}構裝停用`, desc: '被干擾。', until: 'own_turn_end', turns: 1, kind: 'debuff' })),
    faction: [{ id: 'f_a', name: '甲公司', short: '甲', class: 'corp' }],
    net_region: [NX()],
    enemy: [{ id: 'en_pink_m', name: '測試蕾絲', desc: '測試用。', faction: 'f_a', rank: 'minion', grades: [1, 5], kind: 'lace', color: 'pink', position: { prefer: [2, 3], cover_use: 0.5 }, ai: { prefer: 'overloaded', focus: 1, flee_below: 0 } }],
  },
} as unknown as ContentPack
const STATS: Feature = { id: 'people_net_stats', install: (k) => k.stats.defineStat({ id: 'deck_grade', owner: 'people_net_stats', name: '甲板', base: (state, actor) => (state.actors[actor]?.ext.testdeck ? 1 : 0) }) }
const COMBAT: Feature = { id: 'people_net_combat', install: (k) => k.battle.loadout('people_net_combat', (_s, _a, mode) => (mode === 'net' ? { weapons: [netWeapon(40, 14)] } : undefined)) }

/** 開一趟（自己去的那一趟）；回傳這一層的人節點。region 蓋掉區的欄位。 */
function dive(seed = 5, region: Rec = {}): { g: Game; person: MarkerDef; sheet: string } {
  const g = makeGame({
    seed, features: [enemiesFeature, exploreFeature, netrunFeature, TEST_NET_COMBAT, STATS, COMBAT, TEST_ACTIVITY], content: [PACK],
    pc: { attrs: { intellect: 14, charm: 14, resolve: 14, reflex: 14 }, skills: { interface: 4, negotiate: 4, stealth: 3 }, ext: { testdeck: 1, paths: [{ path: 'netrunner', tier: 2 }] } } as never,
    actors: [makeActor({ id: 'c1', name: '同伴1', role: 'companion', skills: { interface: 1 }, ext: { testdeck: 1 } })],
  }).game
  g.launch(ACT_NET, { region: NX(region), seed: 11, grade: 1, faction: 'f_a', encounter: [] }, { by: 'core' })
  const here = gridHere(g.k, g.state)!
  const person = (here.sheet.def.cells ?? []).find((m) => m.mark === 'p')
  if (!person) throw new Error('這一層沒有人節點（區的 person: [1, 1]）')
  return { g, person, sheet: g.state.maps.at!.sheet }
}
const pid = (sheet: string, m: MarkerDef): string => `netrun:${sheet}/${m.id}`
/** 一格離 at 剛好 n 格（切比雪夫）、走得上去的格子。 */
function cellAway(g: Game, at: readonly [number, number], n: number): [number, number] {
  const sheet = gridHere(g.k, g.state)!.sheet
  for (let y = 0; y < sheet.h; y++) for (let x = 0; x < sheet.w; x++) if (chebyshev([x, y], at) === n && sheet.walkable(x, y)) return [x, y]
  throw new Error(`離 ${at.join(',')} 剛好 ${n} 格的地方沒有走得上去的格子`)
}

describe('寅 1、2：子網的人節點是一個站在格子上的人', () => {
  it('寅 1：人節點是 presence（id netrun:<層>/<標記>、by netrun、role net、ref 是標記 id、在那一格、名字是標記的名字）', () => {
    const { g, person, sheet } = dive()
    const p = personOf(g, pid(sheet, person))
    expect(p, '人節點要是一個站在格子上的人').toBeDefined()
    expect(p).toMatchObject({ name: person.name, at: person.at, role: 'net', ref: person.id, by: 'netrun' })
    expect(p!.uses!.map((u) => u.id)).toEqual(['talk', 'hack_person'])
  })

  it('寅 2：兩格外：uses 的原因是核心的「要站到<名字>旁邊才行。」，useNode(talk, 標記) 丟「要站到對方旁邊才行。」', () => {
    const { g, person, sheet } = dive()
    standOn(g, ...cellAway(g, person.at, 2))
    const p = personOf(g, pid(sheet, person))
    expect(p, '人節點要是一個站在格子上的人').toBeDefined()
    expect(p!.near).toBe(false)
    expect(p!.uses!.map((u) => u.block)).toEqual([`要站到${person.name}旁邊才行。`, `要站到${person.name}旁邊才行。`])
    expect(() => useNode(g.k, g.state, 'talk', person.id)).toThrow(ActionBlocked)
    expect(() => useNode(g.k, g.state, 'talk', person.id)).toThrow('要站到對方旁邊才行。')
  })

  it('寅 2：站在旁邊交涉（useNode(talk, 標記)）成立；成功之後拿到憑證，uses 的原因是「他已經給過憑證了。」', () => {
    // 找一個交涉會成功的種子（檢定的骰面由狀態的亂數導出）
    let win: number | null = null
    for (let seed = 1; seed <= 40 && win === null; seed++) {
      try {
        const { g, person, sheet } = dive(seed)
        meet(g, pid(sheet, person))
        if (useNode(g.k, g.state, 'talk', person.id).outcome.result === 'talk') win = seed
      } catch { /* 人節點還不是 presence、或「用」還不收標記：這個種子不算 */ }
    }
    expect(win, '站在旁邊交涉要做得到（四十個種子裡至少一個成功）').not.toBeNull()
    const { g, person, sheet } = dive(win!)
    const p = meet(g, pid(sheet, person))
    expect(p.dist).toBeGreaterThan(0)
    g.commit(useNode(g.k, g.state, 'talk', person.id))
    expect(netExt(g.state, readRun(g.state)!.map)!.keys).toEqual([`${sheet}/${person.id}`])
    expect(personOf(g, pid(sheet, person))!.uses!.map((u) => u.block)).toEqual(['他已經給過憑證了。', '他已經給過憑證了。'])
  })

  it('寅 2：斜角相鄰也算相鄰（切比雪夫 1）：uses 沒有被核心換成原因；站在斜角上 useNode 帶標記 id 不被擋在距離上', () => {
    const { g, person, sheet } = dive()
    const sh = gridHere(g.k, g.state)!.sheet
    let diag: [number, number] | null = null
    for (const [dx, dy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const) {
      const c: [number, number] = [person.at[0] + dx, person.at[1] + dy]
      if (sh.inBounds(c[0], c[1]) && sh.walkable(c[0], c[1])) diag = c
    }
    if (!diag) throw new Error("種子 5 的人節點斜角沒有走得上去的格子：換種子或改這條測試")
    standOn(g, diag[0], diag[1])
    expect(personOf(g, pid(sheet, person))).toMatchObject({ near: true, dist: 1 })
    expect(() => useNode(g.k, g.state, 'talk', person.id)).not.toThrow(ActionBlocked)
  })

  it('寅 2：站在節點上：格子動作（nodeUses）不再列交涉與快駭；gridPeople 有他而且 near', () => {
    const { g, person, sheet } = dive()
    standOn(g, person.at[0], person.at[1])
    expect(nodeUses(g.k, g.state).map((u) => u.id)).not.toContain('talk')
    expect(nodeUses(g.k, g.state).map((u) => u.id)).not.toContain('hack_person')
    expect(personOf(g, pid(sheet, person)), '人節點要是一個站在格子上的人').toMatchObject({ near: true, dist: 0 })
  })

  it('寅 1：區寫了 handled: [p]（例：沉船帶的接縫）的人節點不是 netrun 的 presence', () => {
    const { g } = dive(5, { handled: ['p'] })
    expect(peopleOf(g).filter((p) => p.by === 'netrun')).toEqual([])
  })
})

// =================================================================================================================================
// 渡口的流竄 AI
// =================================================================================================================================

/** reef_wall 之後開渡口（從牆過來）：人在入口 (1,1)。 */
function ferry(): Game {
  const g = M6_SETUPS.reef_wall().game
  g.launch('colony', { from: 'wall' }, { by: 'wreck', ref: 'wall' })
  return g
}
const ais = (g: Game): string[] => (readVisit(g.state) as unknown as { ais: string[] }).ais
type UseHere = (k: Game['k'], state: Game['state'], id: string, at?: string) => ReturnType<typeof colonyFeature.useHere>
const useHere = colonyFeature.useHere as unknown as UseHere

describe('寅 3：渡口的流竄 AI 站在格子上', () => {
  it('寅 3：第 i 位站第 i 個 rogue_spot（by colony、role rogue、ref 是標記 id、uses 是 colony.talk「搭話」）', () => {
    const g = ferry()
    const list = ais(g)
    expect(list).toHaveLength(3)
    const first = personOf(g, list[0]!)
    expect(first, '流竄 AI 要是站在格子上的人').toBeDefined()
    expect(first).toMatchObject({ at: [...FERRY_CELLS.spots[0]], role: 'rogue', ref: '$1', by: 'colony' })
    expect(first!.uses!.map((u) => [u.id, u.name])).toEqual([['colony.talk', '搭話']])
    expect(list.map((id) => personOf(g, id)?.at)).toEqual(FERRY_CELLS.spots.map((c) => [...c]))
  })

  it('寅 3：兩格外被擋（核心的原因句）；相鄰可以搭話（useHere 帶標記 id）', () => {
    const g = ferry()
    const id = ais(g)[0]!
    // 入口 (1,1) 離 $1 (3,1) 兩格
    const far = personOf(g, id)
    expect(far, '流竄 AI 要是站在格子上的人').toBeDefined()
    expect(far!.uses![0]!.block).toBe(`要站到${far!.name}旁邊才行。`)
    expect(() => useHere(g.k, g.state, 'colony.talk', '$1')).toThrow(ActionBlocked)
    meet(g, id)
    expect(personOf(g, id)!.uses![0]!.block).toBeNull()
    const [r] = g.commit(useHere(g.k, g.state, 'colony.talk', '$1'))
    expect(r!.action).toBe('colony.talk')
  })

  it('寅 3：站在 rogue_spot 上，格子動作不再列「搭話」；流竄 AI 不在 npcsHere 裡', () => {
    const g = ferry()
    const r = g.gridMove([FERRY_CELLS.spots[0][0], FERRY_CELLS.spots[0][1]])
    expect(r.status).toBe('applied')
    expect(g.gridView()!.here.uses.map((u) => u.id).filter((id) => id.startsWith('colony.talk'))).toEqual([])
    const ids = new Set(npcsHere(g.k, g.state).map((n) => n.id))
    for (const id of ais(g)) expect(ids.has(id), id).toBe(false)
  })

  it('寅 3：子網的匿名人節點不在 npcsHere 裡（npcs 認不得 netrun: 開頭的 id）', () => {
    const g = ferry()
    expect(npcsHere(g.k, g.state).some((n) => n.id.startsWith('netrun:'))).toBe(false)
  })
})
