// 驗收測試：dev/work/0dc-partner-kit.md 第三節（待修清單第 3 項的資料那一半；B120 的 B4）。不變式 2899。
//   十二位固定夥伴進名冊時帶著起始裝備（npc.kit，和出身的 kit_free 同形）：一把 I～II 級、現實用的遠程槍。
//   gear 掛 report.after：報告裡有 roster.join、這個人的 npc.kit 有寫、而且沒給過（旗標 kit_given:<npc>）時，回一份 gear.kit 報告：
//   東西放進背包（設計圖的成品帶原廠零件、每件各一個 uid），能帶的放進這個夥伴的攜帶格（只放空的格，不蓋掉已經有的），立旗標；重新進名冊不會再給。
//   B120：commission-defeat 那種情境（夥伴空手 1d+0，打不穿護甲 1，雙方都打不動對方）不再卡死：夥伴打得穿護甲 1、分得出勝負。
// 規格：NPCS 第 4 節（夥伴的起始裝備）；DATA 第 8 節（npc.kit）；EQUIPMENT 第 3 節（夥伴的穿著格與攜帶格）；CORE_RULES 6.3 節。
// 資料的部分讀正式包，或用環境變數 CPP_0DC_PACK 指到暫存包（重建之前用暫存包驗）；引擎的部分用正式包加上這份測試自己寫進去的 kit（不依賴重建）。
// 跑法：npx vitest run tests/features/0dc-partner-kit.test.ts

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import { Game } from '../../src'
import type { Report } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { buildCreationReport, creationLimits } from '../../src/features/creation'
import type { CreationDraft } from '../../src/features/creation'
import { gearOf, stockFacts } from '../../src/features/gear'
import { actorOf, npcEntryProblems } from '../../src/features/npcs'
import { join, leave, muster, readRoster } from '../../src/features/roster'
import { enemyUnit, playOut } from '../../src/testkit'

type Rec = Record<string, any>
vi.setConfig({ testTimeout: 180_000, hookTimeout: 180_000 })

/** 十二位固定夥伴的起始裝備（NPCS 第 4 節「夥伴的起始裝備」那張表；轉換器讀它寫進 npc.kit）。 */
const KIT: Record<string, string> = {
  npc_xiaomai: 'wpn_generic_pistol_frame_v1', npc_jo: 'wpn_m2_issue_pistol', npc_zero: 'wpn_generic_pistol_frame_v1', npc_cheng: 'wpn_generic_pistol_frame_v1',
  npc_penny: 'wpn_generic_pistol_frame_v1', npc_nana: 'wpn_m1_issue_pistol', npc_amber: 'wpn_generic_pistol_frame_v1', npc_akari: 'wpn_generic_pistol_frame_v1',
  npc_mashiro: 'wpn_m1_issue_pistol', npc_ray: 'wpn_m1_issue_pistol', npc_yuzu: 'wpn_generic_pistol_frame_v1', npc_shiori: 'wpn_generic_pistol_frame_v1',
}

const FORMAL_PATH = fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url))
const DATA_PATH = process.env.CPP_0DC_PACK ?? FORMAL_PATH
const readPack = (path: string) => JSON.parse(readFileSync(path, 'utf8')) as { content: Record<string, Rec[]> }

// ===================================================================================================================
// 資料（正式包或 CPP_0DC_PACK）
// ===================================================================================================================

describe('資料：十二位夥伴各有一份起始裝備（npc.kit）', () => {
  const C = readPack(DATA_PATH).content
  const npc = new Map(C.npc!.map((n) => [n.id as string, n]))
  const bp = new Map(C.blueprint!.map((b) => [b.id as string, b]))

  it('十二位固定夥伴都寫了 kit，內容照 NPCS 第 4 節的表；其餘的人（含傳奇人物）沒有 kit', () => {
    for (const [id, weapon] of Object.entries(KIT)) {
      expect(npc.get(id)?.kind, id).toBe('runner')
      // 0g1：槍之後接著一套基本衣物（細節在 0g1-partner-wear.test.ts）
      expect(npc.get(id)!.kit![0], id).toEqual({ id: weapon })
    }
    // 不是夥伴的三位潛網者只帶內海的構裝（fix-r52 E4）
    for (const n of C.npc!) if (!(n.id in KIT)) expect(((n.kit ?? []) as Rec[]).filter((e) => !String(e.id).startsWith('cs_')), n.id).toEqual([])
  })

  it('kit 的每一件都是現成的武器設計圖：I～II 級、不限出身、現實用的手槍（射程從 1 起，打得到任何一格）', () => {
    for (const [id, n] of npc) for (const e of (n.kit ?? []) as Array<{ id: string; qty?: number }>) {
      if (e.id.startsWith('wear_') || e.id.startsWith('cs_')) continue // 0g1：衣物（見 0g1-partner-wear.test.ts）；構裝見 fix-r52-E4.test.ts
      const b = bp.get(e.id)
      expect(b, `${id} 的 ${e.id}`).toBeDefined()
      expect(b!.kind).toBe('weapon')
      expect(b!.grade).toBeLessThanOrEqual(2)
      expect(b!.available).toBeUndefined()
      expect(b!.class).toBe('pistol')
      expect(b!.stock, `${e.id} 要有完整的原廠組合`).toBeDefined()
    }
  })

  it('每個出身開場名冊上的夥伴都有 kit', () => {
    for (const o of C.origin!) for (const id of (o.roster ?? []) as string[]) expect(npc.get(id)?.kit, `${o.id} 的 ${id}`).toBeDefined()
  })
})

// ===================================================================================================================
// 格式
// ===================================================================================================================

describe('npc.kit 的格式（npcEntryProblems）', () => {
  const base = { id: 'npc_x', name: 'X', kind: 'runner', age: 25, paths: [{ path: 'gunner', slot: 'main', tier: 2 }] }
  it('[{ id, qty? }] 收；不是陣列、沒有 id、qty 不是 1 以上的整數都擋，訊息點名 kit', () => {
    expect(npcEntryProblems({ ...base, kit: [{ id: 'wpn_x' }, { id: 'wpn_y', qty: 2 }] })).toEqual([])
    for (const bad of ['wpn_x', [{ qty: 1 }], [{ id: '' }], [{ id: 'wpn_x', qty: 0 }], [{ id: 'wpn_x', qty: 1.5 }], [42]]) {
      const p = npcEntryProblems({ ...base, kit: bad })
      expect(p.length, JSON.stringify(bad)).toBeGreaterThan(0)
      expect(p.join('；')).toContain('kit')
    }
  })
})

// ===================================================================================================================
// 引擎：進名冊時給起始裝備
// ===================================================================================================================

const FORMAL = readPack(FORMAL_PATH)
/** 正式包加上這份測試自己寫的 kit（不依賴資料包重建）。extra：測試要多改的筆。 */
function content(extra: (c: Record<string, Rec[]>) => void = () => {}): Record<string, Rec[]> {
  const c = JSON.parse(JSON.stringify(FORMAL.content)) as Record<string, Rec[]>
  for (const n of c.npc!) if (KIT[n.id as string]) n.kit = [{ id: KIT[n.id as string] }]
  extra(c)
  return c
}
const newGame = (c: Record<string, Rec[]> = content()): Game => new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: c }] as never, strict: true, ai: { ai: 0 } } as never)

const ATTRS = ['body', 'reflex', 'intellect', 'charm', 'resolve', 'tech'] as const
function draftFor(g: Game, origin: string): CreationDraft {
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
  const o = g.k.content.get<{ id: string; favor?: { choose_one?: string[] } }>('origin', origin)
  const favor = o?.favor?.choose_one?.[0]
  return { name: '露', gender: 'female', age: 24, origin, ...(favor ? { originChoice: { favor } } : {}), attrPick, attrBonus, skills: {}, perks: [] }
}
function started(origin: string, c = content()): Game {
  const g = newGame(c)
  const draft = draftFor(g, origin)
  g.newGame({ seed: 20261121, setup: (state, k) => buildCreationReport(k, state, draft) })
  return g
}
const carried = (g: Game, id: string): string[] => Object.values(gearOf(g.state, id).carry).filter((x): x is string => typeof x === 'string')
const stacks = (g: Game, bpId: string) => g.state.inventory.filter((s) => s.id === bpId)
const kitReports = (g: Game): Report[] => g.state.reports.filter((r) => r.action === 'gear.kit')
const draftOf = (_g: Game, action: string, changes: unknown[]) => ({ kind: 'system', action, location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: action } }) as never

describe('引擎：夥伴進名冊時帶著起始裝備', () => {
  it('蜂巢出身開場：小麥與雷在名冊上，各帶著自己的槍；槍是背包裡的成品、帶在攜帶格（副武器）', () => {
    const g = started('hive')
    for (const id of ['npc_xiaomai', 'npc_ray']) {
      expect(Object.keys(readRoster(g.state).members), id).toContain(id)
      const uids = carried(g, id)
      expect(uids, id).toHaveLength(1)
      const stack = g.state.inventory.find((s) => (s.data as { uid?: string } | undefined)?.uid === uids[0])
      expect(stack?.id, id).toBe(KIT[id])
      expect(gearOf(g.state, id).carry.side).toBe(uids[0])
    }
    // 主角自己的東西不受影響：主角的攜帶格沒被借走
    expect(carried(g, 'pc')).not.toEqual(carried(g, 'npc_xiaomai'))
    expect(g.state.flags['kit_given:npc_xiaomai']).toBeTruthy()
    expect(g.state.flags['kit_given:npc_ray']).toBeTruthy()
  })

  it('每一位夥伴一份 gear.kit 報告，寫出誰帶著什麼；七個出身開場的夥伴都有槍', () => {
    for (const [origin, id] of [['hive', 'npc_xiaomai'], ['corp', 'npc_penny'], ['nomad', 'npc_mashiro'], ['pleasure', 'npc_amber'], ['oldport', 'npc_nana'], ['sakura', 'npc_akari'], ['under', 'npc_zero']] as const) {
      const g = started(origin)
      const rs = kitReports(g)
      expect(rs.length, origin).toBe(2)
      const mine = rs.find((r) => r.timeline.some((t) => t.text.includes(g.state.actors[id]!.name)))
      expect(mine, `${origin} 的 ${id}`).toBeDefined()
      expect(mine!.timeline.map((t) => t.text).join('')).toMatch(/帶著/)
      expect(carried(g, id), origin).toHaveLength(1)
      expect(carried(g, 'npc_ray'), origin).toHaveLength(1)
    }
  })

  it('槍的數字：3 顆骰以上、射程從 1 起，打得穿護甲 1', () => {
    const g = started('hive')
    for (const id of new Set(Object.values(KIT))) {
      const w = stockFacts(g.k, g.state, id).weapon!
      expect(w.dice, id).toBeGreaterThanOrEqual(3)
      expect(w.range[0], id).toBe(1)
      expect(w.type).toBe('physical')
    }
  })

  it('離開名冊再進來不會再給一份（旗標）；背包裡只有一把', () => {
    const g = started('hive')
    expect(stacks(g, KIT.npc_xiaomai!)).toHaveLength(1 + (KIT.npc_ray === KIT.npc_xiaomai ? 1 : 0))
    const before = stacks(g, KIT.npc_xiaomai!).length
    g.commit(leave(g.state, 'npc_xiaomai'))
    g.commit(join(g.k, g.state, 'npc_xiaomai', { fixed: true }))
    expect(stacks(g, KIT.npc_xiaomai!)).toHaveLength(before)
    expect(kitReports(g)).toHaveLength(2)
  })

  it('之後才進名冊的夥伴（喬）也帶著自己的槍；沒有 kit 的人進名冊什麼都不給', () => {
    const g = started('hive')
    // 喬：先變成角色（認識）再進名冊
    g.commit(draftOf(g, 'test.meet', actorOf(g.k, g.state, 'npc_jo')))
    g.commit(join(g.k, g.state, 'npc_jo'))
    expect(carried(g, 'npc_jo')).toHaveLength(1)
    expect(g.state.inventory.some((s) => s.id === 'wpn_m2_issue_pistol')).toBe(true)
    // 阿蓮不是夥伴、沒有 kit：進名冊不會有報告也不會有東西
    const stackCount = g.state.inventory.length
    const reports = kitReports(g).length
    g.commit(draftOf(g, 'test.meet', actorOf(g.k, g.state, 'npc_lian')))
    g.commit(join(g.k, g.state, 'npc_lian'))
    expect(kitReports(g)).toHaveLength(reports)
    expect(g.state.inventory).toHaveLength(stackCount)
    expect(carried(g, 'npc_lian')).toEqual([])
  })

  it('已經有東西的攜帶格不蓋掉：東西留在背包、旗標照立', () => {
    const g = newGame()
    const draft = draftFor(g, 'hive')
    g.newGame({ seed: 7, setup: (state, k) => buildCreationReport(k, state, draft) })
    // 先讓小麥離開、把她的格子裝上別的槍，再進名冊
    g.commit(leave(g.state, 'npc_xiaomai'))
    g.commit(draftOf(g, 'test.give', [
      { op: 'item', id: 'wpn_m3_issue_pistol', qty: 1, data: { uid: 'own1', parts: structuredClone((FORMAL.content.blueprint!.find((b) => b.id === 'wpn_m3_issue_pistol') as Rec).stock), state: 'new' } },
      { op: 'gear.slot', id: 'npc_xiaomai', group: 'carry', slot: 'side', item: 'own1' },
      { op: 'flag', key: 'kit_given:npc_xiaomai', value: null },
    ]))
    g.commit(join(g.k, g.state, 'npc_xiaomai', { fixed: true }))
    expect(gearOf(g.state, 'npc_xiaomai').carry.side).toBe('own1')
  })

  it('kit 寫了不存在的東西：略過，不丟例外、不給報告', () => {
    const g = started('hive', content((c) => { c.npc!.find((n) => n.id === 'npc_xiaomai')!.kit = [{ id: 'wpn_no_such_thing' }] }))
    expect(carried(g, 'npc_xiaomai')).toEqual([])
    expect(kitReports(g)).toHaveLength(1)
    expect(carried(g, 'npc_ray')).toHaveLength(1)
  })
})

// ===================================================================================================================
// B120：夥伴打得穿護甲 1、分得出勝負
// ===================================================================================================================

describe('B120：commission-defeat 那種情境（夥伴上場、對面護甲 1 又不還手）打得完', () => {
  it('夥伴的戰鬥單位帶著槍（不是空手）', () => {
    const g = started('hive')
    g.commit(muster(g.k, g.state, { party: ['npc_xiaomai', 'npc_ray'], tagalong: [] }))
    g.startBattle({ allies: [{ from: 'actor', id: 'npc_xiaomai' }, { from: 'actor', id: 'npc_ray' }], foes: [{ from: 'unit', unit: enemyUnit('minion', 1, { name: '鐵皮', armor: 1, weapons: [] }) }] })
    const units = Object.values((g.state as unknown as { battle: { units: Record<string, { side: string; weapons: Array<{ id: string; dice: number; range: number[] }> }> } }).battle.units)
    const allies = units.filter((u) => u.side === 'ally')
    expect(allies).toHaveLength(2)
    for (const u of allies) {
      expect(u.weapons.length).toBeGreaterThan(0)
      expect(u.weapons[0]!.id).not.toBe('unarmed')
      expect(u.weapons[0]!.dice).toBeGreaterThanOrEqual(3)
    }
  })

  it('只有夥伴上場，對面三個護甲 1、不攻擊的人：自動戰鬥分得出勝負（空手的時候打不穿，會卡到步數上限）', () => {
    const g = started('hive')
    g.startBattle({
      allies: [{ from: 'actor', id: 'npc_xiaomai' }, { from: 'actor', id: 'npc_ray' }],
      foes: [0, 1, 2].map((i) => ({ from: 'unit', unit: enemyUnit('minion', 1, { name: `鐵皮${i}`, armor: 1, weapons: [], ai: { focus: 1, floor: 1, mode: 'lethal', fleeBelow: 0, prefer_slots: [1], coverUse: 0.5 } }) })),
      cover: 'dense',
    })
    const r = playOut(g, 600)
    expect(r.outcome).toBe('win')
  })
})
