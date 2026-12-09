// FIX-start-bed（dev/work/FIX-start-bed.md；dev/adr/0083；不變式 2753～2757）：開局送一張床，擺在家裡。
//   出身多一個選填欄位 start_furniture: [{ id, room? }]；建角提交時，home 在 report.before 把它擺進家（主室第一個放得下的位置）；
//   放不下、沒有家、家被別人寫過：那一件放進背包，不丟錯；不是家具的 id 略過。check-pack 擋不是家具的 id。
//   七個出身用正式包的長測試在 tests/long/formal-home-sleep.test.ts；這裡用測試自帶的小世界（五格寬的內建版面）與正式包的 check-pack。
// 內容：核心包（CORE_PACK：七個出身）加一塊街區、一個標了 start 的住處（沒寫 layouts，用內建的一級版面：主室 m、浴廁 b）與幾件假的家具。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { ContentPack } from '../../src'
import { Game } from '../../src'
import { CORE_PACK, RULES_PACK } from '../../data'
import { FIELD_TABLES } from '../../data/schemas'
import { allFeatures } from '../../src/features'
import type { CreationDraft } from '../../src/features/creation'
import { buildCreationReport } from '../../src/features/creation'
import { readHome, roomsView, startFurnitureOf } from '../../src/features/home'
import { checkWorld } from '../../src/studio'

type Rec = Record<string, any>

const STREET: Rec = {
  id: 'm_tb_street', kind: 'street', size: [10, 5],
  sheets: [{
    id: 'street', name: '街', size: [10, 5], layout: ['##########', '#F.......#', 'E.1....2.E', '#........#', '##########'],
    cells: [{ id: 'F1', at: [1, 1], mark: 'F', name: '住處' }, { id: 'E1', at: [0, 2], mark: 'E', name: '西口' }, { id: 'E2', at: [9, 2], mark: 'E', name: '東口' }],
    spots: [{ id: '!1', at: [2, 2], cover: 'sparse' }, { id: '!2', at: [7, 2], cover: 'dense' }],
  }],
}

const furn = (id: string, name: string, f: Rec): Rec => ({ id, name, desc: `${name}。`, category: 'misc', grade: 1, size: 1, legal: 'free', price: 10, tags: ['furniture'], furniture: f })
const ITEMS: Rec[] = [
  furn('fu_tb_bed', '測試床', { function: 'bed', comfort: 1, size: [1, 2], beds: 1 }),
  furn('fu_tb_box', '測試箱', { function: 'storage', comfort: 0, size: [1, 1], storage: 4 }),
  furn('fu_tb_huge', '放不下的大家具', { function: 'decor', comfort: 0, size: [12, 12] }),
  { id: 'it_tb_tool', name: '扳手', desc: '一把扳手。', category: 'tool', grade: 1, size: 1, legal: 'free' },
]

const HOME_WORLD: ContentPack = {
  id: 'tb_world',
  content: {
    special_map: [STREET],
    district: [{ id: 'tb_hive', name: '蜂巢', grade: 1, blocks: ['b_tb_tower'] }],
    block: [{ id: 'b_tb_tower', district: 'tb_hive', name: '塔的街', kind: 'block', map: 'm_tb_street', exits: {}, facilities: { F1: { type: 'hotel', name: '四號塔的單位' } } }],
    residence: [{ id: 'r_tb_tower', name: '塔的單位', district: 'tb_hive', block: 'b_tb_tower', level: 1, max_level: 2, rent: 150, start: true, facility: 'F1' }],
    item: ITEMS,
  } as unknown as ContentPack['content'],
}
/** 沒有任何住處的世界：只有家具的物品。 */
const NO_HOME_WORLD: ContentPack = { id: 'tb_nohome', content: { item: ITEMS } as unknown as ContentPack['content'] }

/** 核心包的蜂巢出身多寫 start_furniture（就是正式包轉進來的那一欄）。 */
const corePack = (startFurniture: unknown): ContentPack => ({
  ...CORE_PACK,
  content: {
    ...CORE_PACK.content,
    origin: (CORE_PACK.content.origin as unknown as Rec[]).map((o) => (o.id === 'hive' ? { ...o, ...(startFurniture === undefined ? {} : { start_furniture: startFurniture }) } : o)),
  } as unknown as ContentPack['content'],
})

const draft = (): CreationDraft => ({
  name: '露', gender: 'female', age: 22, origin: 'hive', originChoice: { favor: 'lonestar' },
  attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 },
  attrBonus: { tech: -4, reflex: 3, resolve: 3 },
  skills: { streetwise: 3, perform: 3, mechanics: 2, stealth: 2 },
  perks: [],
} as CreationDraft)

/** 開新局並建角；tweak 可以在報告送進引擎之前改它（例：加一筆別人寫的家）。 */
const started = (startFurniture: unknown, world: ContentPack = HOME_WORLD, tweak?: (changes: Rec[]) => void): Game => {
  const g = new Game({ features: allFeatures(), content: [corePack(startFurniture), world] })
  g.newGame({
    seed: 16,
    setup: (st, k) => {
      const d = buildCreationReport(k, st, draft())
      tweak?.(d.changes as Rec[])
      return d
    },
  })
  return g
}
const count = (g: Game, id: string): number => g.state.inventory.filter((s) => s.id === id).reduce((n, s) => n + s.qty, 0)
const homeOf = (g: Game) => readHome(g.state).bases[readHome(g.state).main!]!

describe('不變式 2753：開局的家具擺進家的主室，第一個放得下的位置（左上角起一格一格找，先不轉再轉），不進背包', () => {
  it('一張 1×2 的床：擺在主室左上角 (1,1)，轉向 0；背包裡沒有它；主室列得出它', () => {
    const g = started([{ id: 'fu_tb_bed' }])
    const b = homeOf(g)
    expect(b.furniture.map((r) => [r.item, r.sheet, r.x, r.y, r.rot])).toEqual([['fu_tb_bed', b.furniture[0]!.sheet, 1, 1, 0]])
    expect(b.furniture[0]!.uid).toBe('f1')
    expect(readHome(g.state).seq).toBe(1)
    expect(count(g, 'fu_tb_bed')).toBe(0)
    expect(b.pending).toEqual([])
    const main = roomsView(g.k, g.state, b.id).find((r) => r.zone === 'm')
    expect(main?.name).toBe('主室')
    expect(main?.furniture.map((f) => f.item)).toEqual(['fu_tb_bed'])
  })

  it('兩件：都在主室、不疊在一起，uid 依序 f1、f2；用 room 指定別間房（浴廁 b）就擺在那一間', () => {
    const g = started([{ id: 'fu_tb_bed' }, { id: 'fu_tb_box' }, { id: 'fu_tb_box', room: 'b' }])
    const b = homeOf(g)
    expect(b.furniture.map((r) => r.uid)).toEqual(['f1', 'f2', 'f3'])
    const rooms = roomsView(g.k, g.state, b.id)
    expect(rooms.find((r) => r.zone === 'm')?.furniture.map((f) => f.item)).toEqual(['fu_tb_bed', 'fu_tb_box'])
    expect(rooms.find((r) => r.zone === 'b')?.furniture.map((f) => f.item)).toEqual(['fu_tb_box'])
    const cells = b.furniture.map((r) => `${r.x},${r.y}`)
    expect(new Set(cells).size).toBe(cells.length)
    expect(count(g, 'fu_tb_bed') + count(g, 'fu_tb_box')).toBe(0)
  })

  it('沒寫 start_furniture 的出身：家裡沒有家具（行為和以前一樣）', () => {
    const g = started(undefined)
    expect(homeOf(g).furniture).toEqual([])
  })
})

describe('不變式 2754：放不下、沒有家、家被別人寫過、房間不存在：那一件放進背包，不丟錯', () => {
  it('放不下（12×12 的家具）：進背包一件，家裡沒有家具；其他放得下的照擺', () => {
    const g = started([{ id: 'fu_tb_huge' }, { id: 'fu_tb_bed' }])
    expect(count(g, 'fu_tb_huge')).toBe(1)
    expect(homeOf(g).furniture.map((r) => r.item)).toEqual(['fu_tb_bed'])
    expect(count(g, 'fu_tb_bed')).toBe(0)
  })

  it('沒有任何住處：家具進背包，開局照常（沒有家）', () => {
    const g = started([{ id: 'fu_tb_bed' }], NO_HOME_WORLD)
    expect(Object.keys(readHome(g.state).bases)).toEqual([])
    expect(count(g, 'fu_tb_bed')).toBe(1)
  })

  it('這份報告裡別人寫了家：不動那份家，家具進背包', () => {
    const g = started([{ id: 'fu_tb_bed' }], HOME_WORLD, (changes) => { changes.push({ op: 'ext', key: 'home', value: { bases: {}, main: null, seq: 0, inside: null } }) })
    expect(Object.keys(readHome(g.state).bases)).toEqual([])
    expect(count(g, 'fu_tb_bed')).toBe(1)
  })

  it('room 指到版面沒有的房間：那一件進背包', () => {
    const g = started([{ id: 'fu_tb_bed', room: 'z' }])
    expect(homeOf(g).furniture).toEqual([])
    expect(count(g, 'fu_tb_bed')).toBe(1)
  })
})

describe('不變式 2755：只收有 furniture 欄位的物品；查不到、不是家具、格式不對的項目略過（不進背包也不丟錯）', () => {
  it('startFurnitureOf 只留家具；別的略過', () => {
    const g = new Game({ features: allFeatures(), content: [corePack([{ id: 'fu_tb_bed', room: 'm' }, { id: 'it_tb_tool' }, { id: 'no_such_item' }, 'fu_tb_box', { id: '' }, { id: 'fu_tb_box', room: 7 }]), HOME_WORLD] })
    expect(startFurnitureOf(g.k, 'hive')).toEqual([{ id: 'fu_tb_bed', room: 'm' }, { id: 'fu_tb_box' }])
    expect(startFurnitureOf(g.k, 'corp')).toEqual([])
    expect(startFurnitureOf(g.k, undefined)).toEqual([])
  })

  it('開局：工具、不存在的 id 不進背包也不擺', () => {
    const g = started([{ id: 'it_tb_tool' }, { id: 'no_such_item' }, { id: 'fu_tb_bed' }])
    expect(homeOf(g).furniture.map((r) => r.item)).toEqual(['fu_tb_bed'])
    expect(count(g, 'it_tb_tool')).toBe(0)
  })

  it('start_furniture 不是陣列：略過', () => {
    const g = started({ id: 'fu_tb_bed' })
    expect(homeOf(g).furniture).toEqual([])
    expect(count(g, 'fu_tb_bed')).toBe(0)
  })
})

describe('不變式 2756：check-pack——出身的 start_furniture 的 id 要是有 furniture 欄位的物品', () => {
  const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }
  const C = FORMAL.content
  const ctxOf = (origin: Rec) => ({
    tables: FIELD_TABLES, features: allFeatures(),
    builtin: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: { ...FORMAL.content, origin: C.origin!.map((o) => (o.id === 'hive' ? origin : o)) } }] as unknown as ContentPack[],
    packs: [],
  })
  const errors = (v: unknown): string[] => {
    const hive = { ...C.origin!.find((o) => o.id === 'hive')!, start_furniture: v }
    return checkWorld(ctxOf(hive), { trial: false, schema: ['base'] }).problems.filter((p) => p.path.startsWith('start_furniture')).map((p) => `${p.path}：${p.msg}`)
  }
  it('正式包七個出身的 start_furniture 都過（0 個錯）', () => {
    for (const o of C.origin!) {
      const r = checkWorld(ctxOf(o), { trial: false, schema: ['base'] })
      expect(r.problems.filter((p) => p.path.startsWith('start_furniture')), o.id).toEqual([])
      expect(o.start_furniture, o.id).toHaveLength(1)
    }
  })
  it('家具可以；沒寫 start_furniture 也可以', () => {
    expect(errors([{ id: 'fu_mattress' }, { id: 'fu_box', room: 'm' }])).toEqual([])
    expect(errors(undefined)).toEqual([])
  })
  it('不是家具的物品、設計圖、查不到的 id 報錯，路徑指到那一項', () => {
    const errs = errors([{ id: 'fu_mattress' }, { id: 'tool_board' }, { id: 'arm_body_armor_1' }, { id: 'no_such_thing' }])
    expect(errs).toHaveLength(3)
    expect(errs[0]).toContain('start_furniture[1].id')
    expect(errs[0]).toContain('不是家具')
    expect(errs[1]).toContain('start_furniture[2].id')
    expect(errs[1]).toContain('blueprint')
    expect(errs[2]).toContain('start_furniture[3].id')
    expect(errs[2]).toContain('查不到')
  })
  it('格式不對：不是陣列、項目不是 { id }、room 不是字串', () => {
    expect(errors({ id: 'fu_mattress' })).toHaveLength(1)
    const errs = errors(['fu_mattress', { id: 'fu_mattress', room: 7 }])
    expect(errs.map((e) => e.split('：')[0])).toEqual(['start_furniture[0]', 'start_furniture[1].room'])
  })
})
