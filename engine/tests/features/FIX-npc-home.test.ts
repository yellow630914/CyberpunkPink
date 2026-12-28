// 驗收測試（FIX-npc-home 完成後從 tests/pending 搬來）：dev/work/FIX-npc-home.md（cpp-feature）。待修清單 0z 與使用者 2026-12-09 的裁決（固定 NPC 不佔名額）。
// 規格：NPC_SYSTEM 3.1（表下第一句）、3.2、5.2 節；dev/adr/0078；不變式 2716～2720（dev/invariants.md「FIX-npc-home」）。
//
// 測試世界：testkit 的 testWorld（蜂巢 tw_hive：市場 tw_market、塔下 tw_tower；鏽帶 tw_rust：院子 tw_yard）。這個檔多加：
//   通勤的阿霜 npc_fh_commuter  住鏽帶（home tw_rust／tw_yard），出沒表只有蜂巢的市場（街上、整天）：住處那一區沒走進去也要在市場看得到她
//   院子的老吳 npc_fh_local     住鏽帶，出沒表在院子
//   鏽帶的 npc_gen              街坊 2、行者 1
// 蜂巢的固定 NPC 是 testWorld 原本的三位（攤主阿柯、街坊小周、中間人老周，都是街坊）；蜂巢的 npc_gen 是街坊 3、行者 2。

import { describe, expect, it } from 'vitest'
import type { Change, ContentPack, ReportDraft } from '../../src'
import { openExt } from '../../src'
import { cityIds, meetChanges, npcOf, npcsHere, readNpcs, ridersOf, whereNow } from '../../src/features/npcs'
import type { Game } from '../../src/shell/game'
import { makeWorldGame, passTime, personOf, roundTrip, standAt, stateHash, testWorld } from '../../src/testkit'

type Rec = Record<string, unknown>

const COMMUTER = 'npc_fh_commuter'
const LOCAL = 'npc_fh_local'
const HIVE_FIXED = ['npc_tw_fixer', 'npc_tw_friend', 'npc_tw_vendor']
const EXTRA_NPCS: Rec[] = [
  { id: COMMUTER, name: '通勤的阿霜', kind: 'citizen', age: 33, gender: 'female', guard: 14, wealth: 1, home: { district: 'tw_rust', block: 'tw_yard' }, haunts: [{ district: 'tw_hive', block: 'tw_market' }] },
  { id: LOCAL, name: '院子的老吳', kind: 'citizen', age: 60, gender: 'male', guard: 12, wealth: 1, haunts: [{ district: 'tw_rust', block: 'tw_yard' }] },
]
const GEN_RUST: Rec = { id: 'ng_tw_rust', district: 'tw_rust', citizens: 2, runners: 1, occupations: [['農工', 1]], factions: [['none', 1]], names: ['np_tw'], haunts: [{ block: 'tw_yard' }] }
/** 名單事件每 3 天一定發生、只有「搬走」（只在 churn 那一條用）。 */
const LEAVE_ONLY: Rec = { id: 'default', roster: { chance: 1, weights: { join: 0, leave: 1, move: 0, trouble: 0 } } }

function world(o: { leaveOnly?: boolean } = {}): ContentPack {
  const w = testWorld()
  const c = w.content as unknown as Record<string, Rec[]>
  c.npc = [...(c.npc ?? []), ...EXTRA_NPCS]
  c.npc_gen = [...(c.npc_gen ?? []), GEN_RUST]
  if (o.leaveOnly) c.npc_life_rule = [LEAVE_ONLY]
  return w
}
const mk = (o: { leaveOnly?: boolean } = {}): Game => makeWorldGame({ world: world(o) }).game
/** 站在蜂巢的市場（第一次走進蜂巢：建蜂巢的名單；鏽帶沒建）。 */
const atMarket = (o: { leaveOnly?: boolean } = {}): Game => {
  const g = mk(o)
  standAt(g, 'tw_market', 'E1')
  return g
}
const sys = (g: Game, changes: Change[], action = 'test.fix'): void => {
  g.commit({ kind: 'system', action, location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '（測試）' } } as ReportDraft)
}
const rosterOf = (g: Game, d: string): string[] => readNpcs(g.state).rosters[d]?.ids ?? []
const builtOf = (g: Game, d: string): boolean => readNpcs(g.state).rosters[d]?.built === true
const genIn = (g: Game, d: string, kind: string): string[] => rosterOf(g, d).filter((id) => { const n = npcOf(g.k, g.state, id); return n?.source === 'gen' && n.kind === kind })
/** 內容裡住在這一區的固定 NPC（照 id 排；makeWorldGame 依裝的功能可能多幾位，例：內海的掮客阿網）。 */
const fixedOf = (g: Game, d: string): string[] => g.k.content.list('npc').map((e) => e.id).filter((id) => npcOf(g.k, g.state, id)?.home.district === d).sort()
const here = (g: Game, id: string): boolean => npcsHere(g.k, g.state).some((n) => n.id === id)
const cond = (g: Game, c: Rec): boolean => g.k.conditions.test(c as never, { state: g.state, stats: g.k.stats, timeRules: g.k.timeRules })

// =================================================================================================================================

describe('不變式 2716：固定 NPC 不等住處那一區的名單，照出沒表出現在任何街區', () => {
  it('住鏽帶、出沒在蜂巢市場的人：只走進蜂巢（鏽帶的名單沒建），站在市場的格子上看得到她；npcsHere、npc_here、whereNow 一致', () => {
    const g = atMarket()
    expect(builtOf(g, 'tw_hive')).toBe(true)
    expect(readNpcs(g.state).rosters.tw_rust, '鏽帶沒走進去，名單不該建').toBeUndefined()
    const p = personOf(g, COMMUTER)
    expect(p, '通勤的阿霜應該站在市場的格子上').toBeDefined()
    expect(p).toMatchObject({ id: COMMUTER, name: '通勤的阿霜', role: 'npc', by: 'npcs' })
    expect(here(g, COMMUTER)).toBe(true)
    expect(cond(g, { kind: 'npc_here', npc: COMMUTER })).toBe(true)
    expect(whereNow(g.k, g.state, COMMUTER)).toMatchObject({ district: 'tw_hive', block: 'tw_market' })
    // 住鏽帶、出沒也在鏽帶的老吳：站在市場看不到（不是整個城的固定 NPC 都跑出來）
    expect(personOf(g, LOCAL)).toBeUndefined()
  })

  it('城裡的人（cityIds）＝名單上的人＋住處那一區還沒建名單的固定 NPC（照 id 排在後面、不重複）；算它不改狀態、不建名單、存檔沒有新欄位', () => {
    const g = atMarket()
    const before = stateHash(g.state)
    const keys = Object.keys(readNpcs(g.state)).sort()
    const ids = cityIds(g.k, g.state)
    expect(ids.slice(0, rosterOf(g, 'tw_hive').length)).toEqual(rosterOf(g, 'tw_hive'))
    expect(ids.slice(rosterOf(g, 'tw_hive').length)).toEqual([COMMUTER, LOCAL])
    expect(new Set(ids).size).toBe(ids.length)
    personOf(g, COMMUTER)
    npcsHere(g.k, g.state)
    expect(stateHash(g.state)).toBe(before)
    expect(Object.keys(readNpcs(g.state)).sort()).toEqual(keys)
    expect(readNpcs(g.state).rosters.tw_rust).toBeUndefined()
  })

  it('不在格子圖上的退路（hauntHere）與車上的乘客（transit.passengers 的回答 ridersOf）也算她', () => {
    const g = atMarket()
    const riders = ridersOf(g.k, { state: g.state, line: 'tw_metro', trip: 'fh_trip', stop: 0, districts: ['tw_hive'], count: 99 }).map((r) => r.id)
    expect(riders).toContain(COMMUTER)
    sys(g, [{ op: 'map.at', to: null } as Change], 'test.off')
    expect(here(g, COMMUTER), '不在格子圖上時照出沒表比對位置').toBe(true)
  })

  it('被捕、躲風頭這類缺席照舊：住處沒建名單的固定 NPC 被捕就不照出沒表，放出來又出現', () => {
    const g = atMarket()
    sys(g, meetChanges(g.k, g.state, COMMUTER))
    sys(g, [{ op: 'actor.condition', id: COMMUTER, condition: 'arrested' } as Change])
    expect(personOf(g, COMMUTER)).toBeUndefined()
    expect(whereNow(g.k, g.state, COMMUTER)).toBeNull()
    sys(g, [{ op: 'actor.condition', id: COMMUTER, condition: 'arrested', remove: true } as Change])
    expect(personOf(g, COMMUTER)).toBeDefined()
  })
})

describe('不變式 2717：住處那一區建名單時照舊進名單，之後名單事件作用在他身上', () => {
  it('走進鏽帶：她和老吳排在鏽帶名單的最前面（照 id）；市場照樣看得到她，城裡的人不重複', () => {
    const g = atMarket()
    standAt(g, 'tw_yard', 'E1')
    expect(builtOf(g, 'tw_rust')).toBe(true)
    expect(rosterOf(g, 'tw_rust').slice(0, 2)).toEqual([COMMUTER, LOCAL])
    standAt(g, 'tw_market', 'E1')
    expect(personOf(g, COMMUTER)).toBeDefined()
    const ids = cityIds(g.k, g.state)
    expect(ids.filter((x) => x === COMMUTER)).toHaveLength(1)
  })

  it('搬走（npcs.life.leave left）、死了（died）：離開鏽帶的名單之後哪裡都不再出現', () => {
    for (const why of ['left', 'died'] as const) {
      const g = atMarket()
      standAt(g, 'tw_yard', 'E1')
      sys(g, [{ op: 'npcs.life.leave', npc: COMMUTER, district: 'tw_rust', why, drop: false } as Change])
      standAt(g, 'tw_market', 'E1')
      expect(personOf(g, COMMUTER), `${why} 之後不該出現`).toBeUndefined()
      expect(cityIds(g.k, g.state)).not.toContain(COMMUTER)
      if (why === 'died') expect(npcOf(g.k, g.state, COMMUTER)!.flags).toContain('dead')
    }
  })

  it('被名單事件移出名單的人（搬走、死了；固定的與生成的）：whereNow 回 null，不再照出沒表報位置（總指揮裁決 2026-12-09）', () => {
    for (const why of ['left', 'died'] as const) {
      const g = atMarket()
      standAt(g, 'tw_yard', 'E1')
      expect(whereNow(g.k, g.state, COMMUTER), '還在名單上時照出沒表').toMatchObject({ district: 'tw_hive', block: 'tw_market' })
      const gen = genIn(g, 'tw_hive', 'citizen')[0]!
      expect(whereNow(g.k, g.state, gen)).not.toBeNull()
      sys(g, [
        { op: 'npcs.life.leave', npc: COMMUTER, district: 'tw_rust', why, drop: false } as Change,
        { op: 'npcs.life.leave', npc: gen, district: 'tw_hive', why, drop: false } as Change,
      ])
      expect(whereNow(g.k, g.state, COMMUTER), `固定的人 ${why} 之後`).toBeNull()
      expect(whereNow(g.k, g.state, gen), `生成的人 ${why} 之後`).toBeNull()
    }
  })

  it('搬去另一區（npcs.life.move）：進新那一區的名單、住處跟著換，照出沒表出現', () => {
    const g = atMarket()
    standAt(g, 'tw_yard', 'E1')
    sys(g, [{ op: 'npcs.life.move', npc: COMMUTER, from: 'tw_rust', to: 'tw_hive' } as Change])
    expect(rosterOf(g, 'tw_hive')).toContain(COMMUTER)
    expect(rosterOf(g, 'tw_rust')).not.toContain(COMMUTER)
    expect(npcOf(g.k, g.state, COMMUTER)!.home.district).toBe('tw_hive')
    standAt(g, 'tw_market', 'E1')
    expect(personOf(g, COMMUTER)).toBeDefined()
  })

  it('名單事件只擲建好的名單：鏽帶沒建時過 36 天（每 3 天一定有人搬走）她還在市場；走進鏽帶之後再過 36 天，鏽帶的人搬光，她也不再出現', () => {
    const g = atMarket({ leaveOnly: true })
    for (let i = 0; i < 12; i++) passTime(g, 3 * 1440)
    expect(readNpcs(g.state).rosters.tw_rust).toBeUndefined()
    expect(personOf(g, COMMUTER), '鏽帶的名單沒建，名單事件不會挑到她').toBeDefined()
    standAt(g, 'tw_yard', 'E1')
    expect(rosterOf(g, 'tw_rust')).toContain(COMMUTER)
    for (let i = 0; i < 12; i++) passTime(g, 3 * 1440)
    expect(rosterOf(g, 'tw_rust')).toEqual([])
    standAt(g, 'tw_market', 'E1')
    expect(personOf(g, COMMUTER), '鏽帶的名單事件讓她搬走了').toBeUndefined()
  })
})

describe('不變式 2718：固定 NPC 不佔名額（使用者 2026-12-09）', () => {
  it('蜂巢：住蜂巢的固定 NPC 排最前面（照 id）、不算名額；生成的街坊 3、行者 2，和 npc_gen 一樣', () => {
    const g = atMarket()
    const fixed = fixedOf(g, 'tw_hive')
    expect(fixed).toEqual(expect.arrayContaining(HIVE_FIXED))
    const ids = rosterOf(g, 'tw_hive')
    expect(ids.slice(0, fixed.length)).toEqual(fixed)
    expect(genIn(g, 'tw_hive', 'citizen')).toHaveLength(3)
    expect(genIn(g, 'tw_hive', 'runner')).toHaveLength(2)
    expect(ids).toHaveLength(fixed.length + 5)
  })

  it('鏽帶：住在那裡的兩位固定 NPC 不算，生成的街坊 2、行者 1', () => {
    const g = atMarket()
    standAt(g, 'tw_yard', 'E1')
    expect(genIn(g, 'tw_rust', 'citizen')).toHaveLength(2)
    expect(genIn(g, 'tw_rust', 'runner')).toHaveLength(1)
    expect(rosterOf(g, 'tw_rust')).toHaveLength(2 + 3)
  })

  it('名單建好之前就在那一區名單上的生成的人（搬進來的）照舊算名額：鏽帶只再生成 1 位街坊', () => {
    const g = atMarket()
    const mover = genIn(g, 'tw_hive', 'citizen')[0]!
    sys(g, [{ op: 'npcs.life.move', npc: mover, from: 'tw_hive', to: 'tw_rust' } as Change])
    expect(builtOf(g, 'tw_rust')).toBe(false)
    standAt(g, 'tw_yard', 'E1')
    const citizens = genIn(g, 'tw_rust', 'citizen')
    expect(citizens).toContain(mover)
    expect(citizens).toHaveLength(2)
    expect(genIn(g, 'tw_rust', 'runner')).toHaveLength(1)
  })
})

describe('不變式 2719：存檔相容（沒有新欄位；舊存檔照同一條規則）', () => {
  it('存讀前後狀態一樣；讀進來之後住處沒建名單的固定 NPC 照樣出現', () => {
    const g = atMarket()
    // 第一次讀檔：工廠做的主角沒有走建角，別的功能可能補欄位（save.loaded）；之後存讀前後要一模一樣
    expect(g.load(g.save())).toBeNull()
    roundTrip(g, '固定 NPC 不等名單')
    expect(personOf(g, COMMUTER)).toBeDefined()
    const g2 = mk()
    expect(g2.load(g.save())).toBeNull()
    expect(personOf(g2, COMMUTER)).toBeDefined()
  })

  it('舊存檔（照舊規則建的名單：鏽帶建好了、她已經搬走、名額被固定的人佔掉）：讀進來不補生成、不把搬走的人加回來', () => {
    const g = atMarket()
    standAt(g, 'tw_yard', 'E1')
    // 做成舊規則下的樣子：她搬走了（不在任何名單）、鏽帶只生成了 1 位街坊
    openExt(g.state, 'npcs')
    const s = readNpcs(g.state)
    const extraCitizen = genIn(g, 'tw_rust', 'citizen')[1]!
    s.rosters.tw_rust!.ids = s.rosters.tw_rust!.ids.filter((id) => id !== COMMUTER && id !== extraCitizen)
    delete s.gen[extraCitizen]
    const oldRust = [...s.rosters.tw_rust!.ids]
    const oldHive = [...rosterOf(g, 'tw_hive')]
    const g2 = mk()
    expect(g2.load(g.save())).toBeNull()
    standAt(g2, 'tw_yard', 'E1')
    standAt(g2, 'tw_market', 'E1')
    expect(rosterOf(g2, 'tw_rust')).toEqual(oldRust)
    expect(rosterOf(g2, 'tw_hive')).toEqual(oldHive)
    expect(personOf(g2, COMMUTER), '已經建好的區照名單：搬走的人不回來').toBeUndefined()
  })
})

describe('不變式 2720：npcs.patch 改住處不會讓還沒進名單的固定 NPC 消失', () => {
  it('她還不在任何名單上（鏽帶沒建），住處改成已經建好的蜂巢：先放進蜂巢的名單，市場照樣看得到她', () => {
    const g = atMarket()
    sys(g, [{ op: 'npcs.patch', npc: COMMUTER, patch: { home: { district: 'tw_hive', block: 'tw_market' } } } as Change])
    expect(rosterOf(g, 'tw_hive')).toContain(COMMUTER)
    expect(personOf(g, COMMUTER)).toBeDefined()
  })

  it('改的不是住處、或她已經在名單上：名單不動', () => {
    const g = atMarket()
    const before = JSON.stringify(readNpcs(g.state).rosters)
    sys(g, [{ op: 'npcs.patch', npc: COMMUTER, patch: { occupation: '通勤的會計' } } as Change])
    expect(JSON.stringify(readNpcs(g.state).rosters)).toBe(before)
    standAt(g, 'tw_yard', 'E1')
    const rust = rosterOf(g, 'tw_rust')
    sys(g, [{ op: 'npcs.patch', npc: COMMUTER, patch: { home: { district: 'tw_hive' } } } as Change])
    expect(rosterOf(g, 'tw_rust')).toEqual(rust)
    expect(rosterOf(g, 'tw_hive')).not.toContain(COMMUTER)
  })
})
