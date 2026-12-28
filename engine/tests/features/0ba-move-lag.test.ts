// 驗收測試：dev/work/0ba-move-lag.md。走一步卡頓的快取與瘦身，「結果不能變」：
//   (1) npcRules：同一份內容問到同一個（凍結的）物件；內建預設不被改到；兩個遊戲各算各的。
//   (2) 任務條件的說明補名字（flagText）：旗標 → 第一個寫它的任務點標題，照任務線的順序；巢狀的選項、結果裡的寫法一樣找得到。
//   (3) whereIs／cityIds（只讀出沒表與三個欄位，不複製整個人）：和「整個人 npcOf 之後再算」的舊算法逐人逐段一樣，存檔裡的變動（npcs.patch）蓋掉內容時也一樣。
//   (4) interactionGate（附近的人用的，只問擋不擋）：和 interactions 的 some(ok)、第一項原因一樣。
// 效能的數字不在這裡斷言（機器相關），在 tests/bench/move-lag.bench.test.ts。
// 內容是測試自帶的最小假資料（沿用 M6 的測試世界）。

import { describe, expect, it } from 'vitest'
import type { ContentPack, Feature } from '../../src'
import { Rng, hash32, segmentDayOf, segmentOf, segmentWeekdayOf } from '../../src'
import { convertRequires, questFeature } from '../../src/features/quest'
import * as npcs from '../../src/features/npcs'
import { nearBlock } from '../../src/features/npcs/cells'
import { absent } from '../../src/features/npcs/model'
import { interactionGate } from '../../src/features/npcs/interact'
import type { Game } from '../../src/shell/game'
import { M6_BLOCKS, M6_DISTRICT, M6_HEBO, M6_SETUPS, m6World, makeGame, passTime, standOn } from '../../src/testkit'

type Rec = Record<string, unknown>

// ===================================================================================================================
// (1) npcRules
// ===================================================================================================================

/** npcRules 只讀 k.content.get(npc_rule, default)：用一個假的內容登錄表就夠（有沒有那一筆由測試決定）。 */
const stubK = (entry: Rec | undefined): Parameters<typeof npcs.npcRules>[0] => ({ content: { get: () => entry } }) as never
const lane = (world: ContentPack): Game => M6_SETUPS.quest_demo({ world }).game

describe('0ba：npcRules 照內容快取', () => {
  it('沒有規則表那一筆：同一個凍結的物件，內容和內建預設一樣；內建預設自己沒被凍結、沒被改', () => {
    const k = stubK(undefined)
    const a = npcs.npcRules(k)
    expect(npcs.npcRules(k)).toBe(a)
    expect(a).toEqual(npcs.DEFAULT_NPC_RULES)
    expect(Object.isFrozen(a) && Object.isFrozen(a.age) && Object.isFrozen(a.looks)).toBe(true)
    expect(Object.isFrozen(npcs.DEFAULT_NPC_RULES)).toBe(false)
    expect(a).not.toBe(npcs.DEFAULT_NPC_RULES)
  })

  it('有規則表那一筆：逐層蓋掉預設（沒寫的欄位照預設）、同一筆同一個凍結的物件；不同的筆各算各的', () => {
    const e1 = { id: 'default', haunt_count: 5, age: { min: 21 } }
    const e2 = { id: 'default', haunt_count: 3 }
    const r1 = npcs.npcRules(stubK(e1))
    const r2 = npcs.npcRules(stubK(e2))
    expect(npcs.npcRules(stubK(e1))).toBe(r1)
    expect(r1.haunt_count).toBe(5)
    expect(r1.age.min).toBe(21)
    expect(r1.age.max).toBe(npcs.DEFAULT_NPC_RULES.age.max)
    expect(r1.names).toEqual(npcs.DEFAULT_NPC_RULES.names)
    expect(r2.haunt_count).toBe(3)
    expect(r2.age).toEqual(npcs.DEFAULT_NPC_RULES.age)
    expect(Object.isFrozen(r1) && Object.isFrozen(r1.age)).toBe(true)
    expect(() => { (r1 as { haunt_count: number }).haunt_count = 9 }).toThrow()
    expect(npcs.npcRules(stubK(e1)).haunt_count).toBe(5)
    // 內容那一筆自己沒被凍結、沒被改到
    expect(Object.isFrozen(e1) || Object.isFrozen(e1.age)).toBe(false)
    expect(e1).toEqual({ id: 'default', haunt_count: 5, age: { min: 21 } })
  })

  it('真的遊戲：問到的規則表是同一個凍結的物件', () => {
    const g = lane(m6World())
    expect(npcs.npcRules(g.k)).toBe(npcs.npcRules(g.k))
    expect(Object.isFrozen(npcs.npcRules(g.k))).toBe(true)
  })
})

// ===================================================================================================================
// (2) flagText：任務條件的說明補名字
// ===================================================================================================================

const quest = (id: string, nodes: Rec[], endings: Rec[] = []): Rec => ({ id, title: id, summary: id, line: 'fixer', start: { kind: 'npc', npc: 'npc_lian' }, nodes, endings })
const STUBS: Feature = {
  id: 'ba_stubs',
  install(k) {
    for (const kind of ['enemy', 'commission', 'block', 'district', 'event']) k.content.defineKind({ kind, owner: 'ba_stubs', validate: () => [] as string[] })
    k.meters.define({ kind: 'affinity', owner: 'ba_stubs', name: '親密度', min: -100, max: 100, start: 0, keyed: 'npc' })
  },
}
const SUPPORT: ContentPack = { id: 'ba_support', content: { npc: [{ id: 'npc_lian', name: '連' }] } as unknown as ContentPack['content'] }

function questGame(quests: Rec[]): Game {
  return makeGame({ features: [STUBS, questFeature], content: [SUPPORT, { id: 'ba_quests', content: { quest: quests } } as unknown as ContentPack] }).game
}
const textOf = (g: Game, flag: string): string | undefined => {
  const c = convertRequires(g.k, { flags: [flag] }, { refs: false }).conditions[0] as { text?: string } | undefined
  return c?.text
}

describe('0ba：旗標說明補名字（flagText 只掃一次）', () => {
  const g = questGame([
    quest('fx_a', [
      { id: 'a1', title: 'A 一', kind: 'story', success: { set_flags: ['f_one', 'f_shared'] } },
      { id: 'a2', title: 'A 二', kind: 'choice', options: [{ label: '甲', success: { set_flags: ['f_deep'] } }, { label: '乙', success: { set_flags: ['f_other'] } }] },
      { id: 'a3', title: 'A 三', kind: 'story', success: { set_flags: ['f_a_late', 'f_shared'], complete: 'good' } },
    ], [{ id: 'good', title: '好結局', reward: { set_flags: ['f_ending'] } }]),
    quest('fx_b', [{ id: 'b1', title: 'B 一', kind: 'story', success: { set_flags: ['f_shared', 'f_b'], complete: 'good' } }], [{ id: 'good', title: '好' }]),
  ])

  it('旗標寫在任務點結果裡：補「要先完成『標題』」', () => {
    expect(textOf(g, 'f_one')).toBe('要先完成『A 一』')
    expect(textOf(g, 'f_b')).toBe('要先完成『B 一』')
  })
  it('寫在巢狀的選項裡也找得到', () => {
    expect(textOf(g, 'f_deep')).toBe('要先完成『A 二』')
    expect(textOf(g, 'f_other')).toBe('要先完成『A 二』')
  })
  it('好幾處都寫同一個旗標：先照任務線的順序、再照任務點的順序，第一個', () => {
    expect(textOf(g, 'f_shared')).toBe('要先完成『A 一』')
  })
  it('只寫在結局的獎勵、或沒有人寫的旗標：不補（核心的通用句不露鍵名）', () => {
    expect(textOf(g, 'f_ending')).toBeUndefined()
    expect(textOf(g, 'f_nobody')).toBeUndefined()
  })
  it('flags_any 裡每一個旗標各自補', () => {
    const c = convertRequires(g.k, { flags_any: ['f_one', 'f_b'] }, { refs: false }).conditions[0] as unknown as { of: Array<{ text?: string }> }
    expect(c.of.map((x) => x.text)).toEqual(['要先完成『A 一』', '要先完成『B 一』'])
  })
})

// ===================================================================================================================
// (3) whereIs／cityIds：不複製整個人，結果和舊算法一樣
// ===================================================================================================================

/** 舊的 whereIs：整個人 npcOf 出來再挑（沒有「約見面」的狀況時的算法）。 */
function whereIsOld(g: Game, id: string): unknown {
  const npc = npcs.npcOf(g.k, g.state, id)
  if (!npc || absent(g.state, id)) return null
  const segment = segmentOf(g.state.time, g.k.timeRules)
  const weekday = segmentWeekdayOf(g.state.time, g.k.timeRules)
  const day = segmentDayOf(g.state.time, g.k.timeRules)
  const options = npc.haunts.filter((h) => (!h.time || h.time.includes(segment)) && (!h.weekday || h.weekday.includes(weekday)))
  if (options.length === 0) return null
  return new Rng(hash32(g.state.rng.seed, 'npcs/where', id, day)).weighted(options, (h) => h.weight ?? 1)
}
/** 舊的 cityIds 後半段的條件：整個人 npcOf 出來看。 */
function derivedOld(g: Game, id: string): boolean {
  const n = npcs.npcOf(g.k, g.state, id)
  const s = npcs.readNpcs(g.state)
  // 認識的、沒有出沒表的人不看名單（v0.1.8 R1）
  return !!n && n.source === 'fixed' && !!n.home.district && !n.flags.includes('dead') && (s.rosters[n.home.district]?.built !== true || (Object.hasOwn(s.rel, id) && n.haunts.length === 0))
}

const D_DAY = { time: ['dawn', 'morning', 'noon', 'afternoon'], weight: 2 }
const NIGHT = { time: ['prime', 'late'] }
const EXTRA = [
  { id: 'npc_ba_a', name: '甲', kind: 'citizen', age: 30, gender: 'female', guard: 12, wealth: 1, haunts: [{ district: M6_DISTRICT, ...D_DAY }, { district: M6_DISTRICT, block: M6_BLOCKS.lane, ...NIGHT }, { district: M6_DISTRICT, block: M6_BLOCKS.alley, facility: 'F1', weekday: [0, 2, 4] }] },
  { id: 'npc_ba_b', name: '乙', kind: 'citizen', age: 31, gender: 'male', guard: 12, wealth: 1, home: { district: M6_DISTRICT, block: M6_BLOCKS.lane }, haunts: [{ district: M6_DISTRICT }], flags: ['x'] },
  { id: 'npc_ba_dead', name: '丙', kind: 'citizen', age: 32, gender: 'male', guard: 12, wealth: 1, haunts: [{ district: M6_DISTRICT }], flags: ['dead'] },
  { id: 'npc_ba_far', name: '戊', kind: 'citizen', age: 34, gender: 'male', guard: 12, wealth: 1, home: { district: 'ba_far_district' }, haunts: [{ district: M6_DISTRICT, ...D_DAY }] },
  { id: 'npc_ba_far_dead', name: '己', kind: 'citizen', age: 35, gender: 'male', guard: 12, wealth: 1, home: { district: 'ba_far_district' }, haunts: [{ district: M6_DISTRICT }], flags: ['dead'] },
  { id: 'npc_ba_nohome', name: '丁', kind: 'citizen', age: 33, gender: 'male', guard: 12, wealth: 1 },
]

function peopleWorld(): Game {
  const w = m6World()
  const c = w.content as unknown as Record<string, Rec[]>
  c.npc = [...(c.npc ?? []), ...EXTRA]
  // 第二個區：沒有街區、名單永遠沒建（住在那裡的固定 NPC 走「推導進城」那條）
  c.district = [...(c.district ?? []), { id: 'ba_far_district', name: '遠區', grade: 1, price_mult: 1, blocks: ['ba_far_block'], factions: [] }]
  c.block = [...(c.block ?? []), { id: 'ba_far_block', district: 'ba_far_district', name: '遠街', kind: 'block', map: (c.block ?? []).find((b) => b.id === M6_BLOCKS.lane)?.map, exits: {}, facilities: {} }]
  return lane(w)
}
const patch = (g: Game, npc: string, p: Rec): void => {
  g.commit({ kind: 'system', action: 'test.patch', location: {}, party: [], timeline: [], changes: [{ op: 'npcs.patch', npc, patch: p }], outcome: { result: 'ok', summary: '測試用。' } } as never)
}

describe('0ba：whereIs 與城裡的人（cityIds）和整個人複製出來再算的舊算法一樣', () => {
  const sweep = (g: Game): void => {
    const ids = [...new Set([...npcs.cityIds(g.k, g.state), ...g.k.content.list('npc').map((e) => e.id), 'npc_nobody'])]
    expect(ids.length).toBeGreaterThan(5)
    for (let step = 0; step < 14; step++) {
      for (const id of ids) {
        expect(npcs.whereIs(g.k, g.state, id), `${id} 第 ${step} 步`).toEqual(whereIsOld(g, id))
      }
      const derived = g.k.content.list('npc').map((e) => e.id).filter((id) => !npcs.rosterIds(g.state).includes(id) && !(id in npcs.readNpcs(g.state).gen))
      for (const id of derived) expect(npcs.cityIds(g.k, g.state).includes(id), `${id} 進不進城`).toBe(derivedOld(g, id))
      passTime(g, 7 * 60)
    }
  }

  it('固定 NPC：只寫區、寫街區、寫設施與時段星期的出沒表；住處沒寫、dead 旗標、沒有出沒表', () => {
    sweep(peopleWorld())
  })

  it('存檔裡的變動（npcs.patch）蓋掉內容：出沒表、住處、旗標', () => {
    const g = peopleWorld()
    patch(g, 'npc_ba_a', { haunts: [{ district: M6_DISTRICT, block: M6_BLOCKS.lane, weight: 3 }] })
    patch(g, 'npc_ba_far', { flags: ['dead'] })
    patch(g, 'npc_ba_far_dead', { flags: [], home: { district: 'ba_far_district' } })
    patch(g, 'npc_ba_nohome', { home: { district: M6_DISTRICT }, haunts: [{ district: M6_DISTRICT }] })
    sweep(g)
  })

  it('回傳的是複本：改它不會動到內容或存檔裡的出沒表', () => {
    const g = peopleWorld()
    const h = npcs.whereIs(g.k, g.state, 'npc_ba_b')!
    h.district = 'changed'
    expect(npcs.whereIs(g.k, g.state, 'npc_ba_b')!.district).toBe(M6_DISTRICT)
    expect(npcs.npcOf(g.k, g.state, 'npc_ba_b')!.haunts[0]!.district).toBe(M6_DISTRICT)
  })
})

// ===================================================================================================================
// (4) interactionGate
// ===================================================================================================================

describe('0ba：interactionGate（附近的人只問擋不擋）和 interactions 一致', () => {
  const same = (g: Game, id: string): void => {
    const list = npcs.interactions(g.k, g.state, id)
    const gate = interactionGate(g.k, g.state, id)
    expect(gate.ok).toBe(list.some((x) => x.ok))
    if (!gate.ok) expect(gate.reason).toBe(list[0]?.reason)
    // 呼叫的人自己把 nearBlock 傳進來：同一個結果
    const n = npcs.npcOf(g.k, g.state, id)!
    expect(interactionGate(g.k, g.state, id, nearBlock(g.k, g.state, n))).toEqual(gate)
  }

  it('站在何伯旁邊：做得到；退到兩格外：每一項的原因是「在 2 格外」（何伯開了任務話題，話題照舊列、所以整體還是有一項可點）', () => {
    const g = lane(m6World())
    same(g, M6_HEBO)
    expect(interactionGate(g.k, g.state, M6_HEBO).ok).toBe(true)
    standOn(g, 3, 2)
    expect(npcs.interactions(g.k, g.state, M6_HEBO)[0]?.reason).toContain('格外')
    same(g, M6_HEBO)
  })

  it('對方不在這張圖上：全部灰掉，第一項的原因照 interactions', () => {
    const g = peopleWorld()
    const gate = interactionGate(g.k, g.state, 'npc_ba_b')
    expect(gate.ok).toBe(false)
    expect(gate.reason).toContain('不在這裡')
    same(g, 'npc_ba_b')
  })

  it('nearbyPeople 的展開與折疊照舊（站在旁邊展開；走遠折疊並帶原因）', () => {
    const g = lane(m6World())
    const near = npcs.nearbyPeople(g.k, g.state)
    expect(near.near.map((p) => p.id)).toContain(M6_HEBO)
    standOn(g, 3, 2)
    const far = npcs.nearbyPeople(g.k, g.state)
    expect(far.near.map((p) => p.id)).not.toContain(M6_HEBO)
    const folded = far.folded.find((p) => p.id === M6_HEBO)
    expect(folded?.why).toContain('格外')
  })
})
