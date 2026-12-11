// 驗收測試：dev/work/0bh-move-lag-2.md。走一步卡頓第二輪（規則表快取與任務條件快取），「結果不能變」：
//   (1) 七個規則表讀取（sink／cyberware／medical／tuning／reef／wreck／npcs street）：同一份內容問到同一個凍結的物件；
//       沒有那一筆時共用一份和內建預設一樣的凍結物件；內建預設自己不被凍結、不被改；寫了的欄位蓋掉預設、沒寫的照預設；不同的筆各算各的。
//   (2) 任務條件說明（flagText，合併過的旗標表）：先任務線的順序、再任務點的順序，第一個；任務線的清單換了（增、刪、取代）要重算。
//   (3) 任務開頭條件（startRequiresWhy 的轉換結果照內容那一筆快取）：和每次重轉的算法一樣，擋住的原因句不變。
//   (4) whereIs 回傳的出沒表（含 time／weekday 陣列）是複本：改它不會動到內容或之後的回答。
// 效能的數字不在這裡斷言（機器相關），在 tests/bench/move-lag.bench.test.ts。
// 內容是測試自帶的最小假資料。

import { describe, expect, it } from 'vitest'
import type { ContentPack, Feature } from '../../src'
import type { QuestEntry } from '../../src/features/quest'
import { cyberRules } from '../../src/features/cyberware'
import { medicalRules } from '../../src/features/medical'
import { sinkRules } from '../../src/features/sink'
import { tuningRules } from '../../src/features/tuning'
import { reefRules, wreckRules } from '../../src/features/wreck'
import * as npcs from '../../src/features/npcs'
import { convertRequires, questFeature } from '../../src/features/quest'
import { storyFlag } from '../../src/features/quest'
import { requiresWhy } from '../../src/features/quest/convert'
import { startBlock, startRequiresWhy } from '../../src/features/quest/start'
import { DEFAULT_CYBER_RULES } from '../../src/features/cyberware'
import { DEFAULT_MEDICAL_RULES } from '../../src/features/medical'
import { M6_BLOCKS, M6_DISTRICT, M6_SETUPS, m6World, makeGame } from '../../src/testkit'
import type { Game } from '../../src/shell/game'

type Rec = Record<string, unknown>

// ===================================================================================================================
// (1) 規則表：七個讀取
// ===================================================================================================================

/** 規則表讀取只問 k.content（有沒有這一種、取 default 那一筆）：用假的內容登錄表就夠（有沒有那一筆由測試決定）。 */
const stubK = (entry: Rec | undefined): never => ({ content: { hasKind: () => true, get: () => entry } }) as never
const frozenDeep = (v: unknown): boolean => v === null || typeof v !== 'object' || (Object.isFrozen(v) && Object.values(v).every(frozenDeep))

const READERS: Array<{ name: string; read: (k: never) => unknown; override: Rec; field: (r: never) => unknown; expected: unknown }> = [
  { name: 'sinkRules', read: (k) => sinkRules(k), override: { afterglow_carry: { amount: 3 } }, field: (r) => (r as { afterglow_carry: { amount: number } }).afterglow_carry.amount, expected: 3 },
  { name: 'cyberRules', read: (k) => cyberRules(k), override: { slots: { eye: 1 } }, field: (r) => (r as { slots: Rec }).slots.eye, expected: 1 },
  { name: 'medicalRules', read: (k) => medicalRules(k), override: { treated_minutes: 60 }, field: (r) => (r as { treated_minutes: number }).treated_minutes, expected: 60 },
  { name: 'tuningRules', read: (k) => tuningRules(k), override: { slots: 4 }, field: (r) => (r as { slots: number }).slots, expected: 4 },
  { name: 'reefRules', read: (k) => reefRules(k), override: { chart_days: 5 }, field: (r) => (r as { chart_days: number }).chart_days, expected: 5 },
  { name: 'streetRules', read: (k) => npcs.streetRules(k), override: { walk: { range: 3 } }, field: (r) => (r as { walk: { range: number } }).walk.range, expected: 3 },
]

describe('0bh：規則表照內容那一筆快取', () => {
  for (const r of READERS) {
    describe(r.name, () => {
      it('沒有那一筆：同一個凍結的物件（跨內核共用）', () => {
        const a = r.read(stubK(undefined))
        expect(r.read(stubK(undefined))).toBe(a)
        expect(frozenDeep(a)).toBe(true)
      })
      it('有那一筆：同一筆同一個凍結的物件；空的一筆和預設的內容一樣；寫了的欄位蓋掉預設', () => {
        const e = { id: 'default', ...r.override }
        const a = r.read(stubK(e)) as Rec
        expect(r.read(stubK(e))).toBe(a)
        expect(frozenDeep(a)).toBe(true)
        expect(r.field(a as never)).toBe(r.expected)
        // 空的一筆：內容和沒有那一筆一樣，但是各自的物件
        const blank = { id: 'default' }
        expect(r.read(stubK(blank))).toEqual(r.read(stubK(undefined)))
        expect(r.read(stubK(blank))).not.toBe(r.read(stubK(undefined)))
        // 另一筆（另一個物件）各算各的，不被前一筆影響
        const other = { id: 'default', ...r.override }
        expect(r.read(stubK(other))).not.toBe(a)
        expect(r.read(stubK(other))).toEqual(a)
        // 內容那一筆自己沒被凍結、沒被改到
        expect(Object.isFrozen(e)).toBe(false)
        expect(e).toEqual({ id: 'default', ...r.override })
      })
      it('回傳的物件唯讀：改它會丟錯', () => {
        const a = r.read(stubK(undefined)) as Rec
        expect(() => { a.__x = 1 }).toThrow()
      })
    })
  }

  it('wreckRules：沒有那一筆共用凍結的預設、有那一筆照物件身分快取、內容不被改到', () => {
    const a = wreckRules(stubK(undefined))
    expect(wreckRules(stubK(undefined))).toBe(a)
    expect(frozenDeep(a)).toBe(true)
    const e = { id: 'default' }
    const b = wreckRules(stubK(e))
    expect(wreckRules(stubK(e))).toBe(b)
    expect(b).toEqual(a)
    expect(b).not.toBe(a)
    expect(e).toEqual({ id: 'default' })
  })

  it('內建預設自己沒被凍結、沒被改（凍結的是複製出來的那一份）', () => {
    cyberRules(stubK(undefined))
    medicalRules(stubK(undefined))
    expect(Object.isFrozen(DEFAULT_CYBER_RULES) || Object.isFrozen(DEFAULT_CYBER_RULES.slots)).toBe(false)
    expect(Object.isFrozen(DEFAULT_MEDICAL_RULES)).toBe(false)
    expect(cyberRules(stubK(undefined))).toEqual(DEFAULT_CYBER_RULES)
    expect(medicalRules(stubK(undefined))).toEqual(DEFAULT_MEDICAL_RULES)
  })

  it('格式不對的欄位忽略、照預設（和快取前一樣）', () => {
    const bad = medicalRules(stubK({ id: 'default', treated_minutes: 'many' }))
    expect(bad.treated_minutes).toBe(DEFAULT_MEDICAL_RULES.treated_minutes)
    const badCyber = cyberRules(stubK({ id: 'default', slots: { eye: 99, ear_throat: 1 } }))
    expect(badCyber.slots.eye).toBe(DEFAULT_CYBER_RULES.slots.eye)
  })
})

// ===================================================================================================================
// (2)(3) 任務：旗標說明（合併過）與開頭條件
// ===================================================================================================================

const quest = (id: string, nodes: Rec[], extra: Rec = {}): Rec => ({
  id, title: id, summary: id, line: 'fixer', start: { kind: 'npc', npc: 'npc_lian' }, nodes, endings: [{ id: 'good', title: '好' }], ...extra,
})
const STUBS: Feature = {
  id: 'bh_stubs',
  install(k) {
    for (const kind of ['enemy', 'commission', 'block', 'district', 'event']) k.content.defineKind({ kind, owner: 'bh_stubs', validate: () => [] as string[] })
    k.meters.define({ kind: 'affinity', owner: 'bh_stubs', name: '親密度', min: -100, max: 100, start: 0, keyed: 'npc' })
  },
}
const SUPPORT: ContentPack = { id: 'bh_support', content: { npc: [{ id: 'npc_lian', name: '連' }] } as unknown as ContentPack['content'] }
const questGame = (quests: Rec[]): Game =>
  makeGame({ features: [STUBS, questFeature], content: [SUPPORT, { id: 'bh_quests', content: { quest: quests } } as unknown as ContentPack] }).game
const textOf = (g: Game, flag: string): string | undefined => {
  const c = convertRequires(g.k, { flags: [flag] }, { refs: false }).conditions[0] as { text?: string } | undefined
  return c?.text
}
const writes = (...flags: string[]): Rec => ({ success: { set_flags: flags, complete: 'good' } })

describe('0bh：任務條件說明（合併過的旗標表）', () => {
  const build = (): Game =>
    questGame([
      quest('fx_a', [{ id: 'a1', title: 'A 一', kind: 'story', ...writes('f_one', 'f_shared') }]),
      quest('fx_b', [{ id: 'b1', title: 'B 一', kind: 'story', ...writes('f_shared', 'f_b') }]),
    ])

  it('先任務線的順序、再任務點的順序，第一個；沒人寫的不補', () => {
    const g = build()
    expect(textOf(g, 'f_one')).toBe('要先完成『A 一』')
    expect(textOf(g, 'f_b')).toBe('要先完成『B 一』')
    expect(textOf(g, 'f_shared')).toBe('要先完成『A 一』')
    expect(textOf(g, 'f_nobody')).toBeUndefined()
    // 問第二次（走快取）一樣
    expect(textOf(g, 'f_shared')).toBe('要先完成『A 一』')
  })

  it('任務線的清單換了就重算：取代一條、新增一條、拿掉一條', () => {
    const g = build()
    expect(textOf(g, 'f_shared')).toBe('要先完成『A 一』')
    expect(textOf(g, 'f_late')).toBeUndefined()
    // 取代 fx_a：不再寫 f_shared，第一個變成 fx_b
    g.k.content.setEntry('quest', quest('fx_a', [{ id: 'a1', title: 'A 新', kind: 'story', ...writes('f_one') }]) as never, 'test')
    expect(textOf(g, 'f_shared')).toBe('要先完成『B 一』')
    expect(textOf(g, 'f_one')).toBe('要先完成『A 新』')
    // 新增一條：寫了新旗標
    g.k.content.setEntry('quest', quest('fx_c', [{ id: 'c1', title: 'C 一', kind: 'story', ...writes('f_late') }]) as never, 'test')
    expect(textOf(g, 'f_late')).toBe('要先完成『C 一』')
    // 拿掉 fx_b：f_b 不再有人寫
    g.k.content.removeEntry('quest', 'fx_b', 'test')
    expect(textOf(g, 'f_b')).toBeUndefined()
    expect(textOf(g, 'f_shared')).toBeUndefined()
  })

  it('兩個遊戲各算各的（快取不串）', () => {
    const g1 = build()
    const g2 = questGame([quest('fx_z', [{ id: 'z1', title: 'Z 一', kind: 'story', ...writes('f_shared') }])])
    expect(textOf(g1, 'f_shared')).toBe('要先完成『A 一』')
    expect(textOf(g2, 'f_shared')).toBe('要先完成『Z 一』')
    expect(textOf(g1, 'f_shared')).toBe('要先完成『A 一』')
  })
})

describe('0bh：任務開頭條件（轉換結果照內容那一筆快取）', () => {
  const g = questGame([
    quest('fx_sa', [{ id: 'a1', title: 'A 一', kind: 'story', ...writes('f_ready') }]),
    quest('fx_sgate', [{ id: 'g1', title: 'G 一', kind: 'story', ...writes('f_g') }], { start: { kind: 'npc', npc: 'npc_lian', requires: { flags: ['f_ready'] } } }),
  ])
  // 寫壞的開頭條件載入時會被擋下；執行中用 setEntry 寫進去（不驗證）模擬資料壞了
  g.k.content.setEntry('quest', quest('fx_sbad', [{ id: 'b1', title: 'B 一', kind: 'story', ...writes('f_b') }], { start: { kind: 'npc', npc: 'npc_lian', requires: { flags: 7 } } }) as never, 'test')
  const entry = (id: string) => g.k.content.get<QuestEntry>('quest', id)!

  it('擋住的原因句和每次重轉的算法一樣（含旗標補的名字）', () => {
    const e = entry('fx_sgate') as unknown as { start: { requires: unknown } }
    const fresh = convertRequires(g.k, e.start.requires, { path: 'start.requires' })
    const want = requiresWhy(g.k, g.state, fresh.conditions, '開頭的條件還沒有成立。')
    expect(want).not.toBeNull()
    expect(startRequiresWhy(g.k, g.state, entry('fx_sgate'))).toBe(want)
    expect(startRequiresWhy(g.k, g.state, entry('fx_sgate'))).toBe(want)
    expect(startBlock(g.k, g.state, 'fx_sgate')).toBe(want)
  })

  it('沒有 requires：成立（null）；寫壞的：擋住並說資料壞了', () => {
    expect(startRequiresWhy(g.k, g.state, entry('fx_sa'))).toBeNull()
    expect(startRequiresWhy(g.k, g.state, entry('fx_sbad'))).toBe('這條任務線的開頭條件寫壞了，開不了。')
    expect(startRequiresWhy(g.k, g.state, entry('fx_sbad'))).toBe('這條任務線的開頭條件寫壞了，開不了。')
  })

  it('旗標成立之後放行（條件看狀態、不被快取住）', () => {
    const g2 = questGame([
      quest('fx_sa', [{ id: 'a1', title: 'A 一', kind: 'story', ...writes('f_ready') }]),
      quest('fx_sgate', [{ id: 'g1', title: 'G 一', kind: 'story', ...writes('f_g') }], { start: { kind: 'npc', npc: 'npc_lian', requires: { flags: ['f_ready'] } } }),
    ])
    const e = g2.k.content.get<QuestEntry>('quest', 'fx_sgate')!
    expect(startRequiresWhy(g2.k, g2.state, e)).not.toBeNull()
    g2.commit({ kind: 'system', action: 'test.flag', location: {}, party: [], timeline: [], changes: [{ op: 'flag', key: storyFlag('f_ready'), value: true }], outcome: { result: 'ok', summary: '測試用。' } } as never)
    expect(startRequiresWhy(g2.k, g2.state, e)).toBeNull()
  })
})

// ===================================================================================================================
// (4) whereIs：回傳的出沒表是複本（含 time、weekday 陣列）
// ===================================================================================================================

describe('0bh：whereIs 回傳的出沒表是複本', () => {
  const NPC = { id: 'npc_bh_a', name: '甲', kind: 'citizen', age: 30, gender: 'female', guard: 12, wealth: 1, haunts: [{ district: M6_DISTRICT, block: M6_BLOCKS.lane, time: ['dawn', 'morning', 'noon', 'afternoon', 'prime', 'late'], weekday: [0, 1, 2, 3, 4, 5, 6] }] }
  const make = (): Game => {
    const w = m6World()
    const c = w.content as unknown as Record<string, Rec[]>
    c.npc = [...(c.npc ?? []), NPC]
    return M6_SETUPS.quest_demo({ world: w }).game
  }

  it('改回傳的 time、weekday、district 不動到內容或下一次的回答', () => {
    const g = make()
    const h = npcs.whereIs(g.k, g.state, 'npc_bh_a')
    expect(h).not.toBeNull()
    expect(h!.time?.length).toBe(6)
    h!.time!.length = 0
    h!.weekday!.length = 0
    h!.district = 'changed'
    const again = npcs.whereIs(g.k, g.state, 'npc_bh_a')!
    expect(again.time?.length).toBe(6)
    expect(again.weekday?.length).toBe(7)
    expect(again.district).toBe(M6_DISTRICT)
    expect(npcs.npcOf(g.k, g.state, 'npc_bh_a')!.haunts[0]!.time?.length).toBe(6)
    expect(g.k.content.get<Rec & { id: string; haunts: Array<{ time: string[] }> }>('npc', 'npc_bh_a')!.haunts[0]!.time.length).toBe(6)
  })
})
