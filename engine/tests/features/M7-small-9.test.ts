// M7-small-9：條件 has_item 收合法性 legal（dev/work/M7-small-9.md、dev/adr/0064；不變式 2654～2656）。
// 起因：EVENTS_CITY「東門的查貨」（ev_st_bridge_east_inspect）寫 has_item { tag: 違禁 }，但合法性是欄位 legal，不是 tags，永遠不成立。
// 內容用測試自帶的最小資料：四件物品（一件沒寫 legal）、三個零件、一張義體設計圖、一個內嵌的未登錄零件。

import { describe, expect, it } from 'vitest'
import { LEGALITIES, UNREG_STACK_ID, stackLegal } from '../../src/core'
import type { ContentPack } from '../../src/core'
import { checkEntry } from '../../src'
import { makeGame } from '../../src/testkit'
import { PARAM_TABLES } from '../../data/schemas/params'

type Rec = Record<string, unknown>

const item = (id: string, name: string, more: Rec = {}): Rec => ({ id, name, desc: `${name}。`, category: 'misc', grade: 1, size: 1, ...more })
const ITEMS = [
  item('it_gun', '改裝手槍', { legal: 'banned', tags: ['weapon_mod'] }),
  item('it_knife', '彈簧刀', { legal: 'permit', tags: ['weapon_mod'] }),
  item('it_cuffs', '束帶', { legal: 'free', tags: ['restraint'] }),
  // 沒寫 legal：載入時照等級補，I 級是 free（provisional.ts 與 legal.ts；dev/adr/0035、0065）
  item('it_snack', '零食'),
]

const part = (id: string, type: string, over: Rec = {}): Rec => ({
  id, name: id, type, material: 'mech', brand: 'hz', grade: 2, price: 100, legal: 'free', cells: 1, stats: {}, weight: 1, size: 1, state: 'new', ...over,
})
const PARTS = [
  part('pt_plate', 'plate'),
  part('pt_plate_ban', 'plate', { legal: 'banned' }),
  part('pt_act', 'actuator'),
  part('pt_neuron', 'neuron'),
]
const BLUEPRINTS = [
  {
    id: 'bp_arm', kind: 'cyberware', name: '義臂', desc: '一張設計圖。', brand: 'hz', grade: 2, legal: 'register', price: 900, slot: 'arm', invasiveness: 'invasive', sink_cost: 6,
    require: [{ type: 'plate', material: 'mech' }, { type: 'actuator', material: 'mech' }, { type: 'neuron', material: 'any' }], optional: [],
    stock: { plate: 'pt_plate', actuator: 'pt_act', neuron: 'pt_neuron' },
  },
]
const inlineBanned = { name: '無名的板材', type: 'plate', material: 'mech', brand: 'none', grade: 2, price: 600, legal: 'banned', cells: 1, stats: {}, weight: 1, size: 1, state: 'new', unreg: true, uid: 'u1', desc: '街上流傳的一塊板子。' }

const PACK = { id: 'small9', content: { item: ITEMS, part: PARTS, blueprint: BLUEPRINTS } } as unknown as ContentPack
const mk = (inv: Rec[]) => makeGame({ content: [PACK], patch: { inventory: inv as never } }).game
type G = ReturnType<typeof mk>
const ctx = (g: G) => ({ state: g.state, stats: g.k.stats, timeRules: g.k.timeRules })
const has = (g: G, c: Rec): boolean => g.k.conditions.test({ kind: 'has_item', ...c } as never, ctx(g))
const why = (g: G, c: Rec): string | null => g.k.conditions.explain({ kind: 'has_item', ...c } as never, ctx(g))

describe('不變式 2654：has_item 的 legal', () => {
  it('legal 一個值：背包裡有那一種合法性的東西才成立；寫 banned 就是「身上帶著違禁品」', () => {
    const g = mk([{ id: 'it_gun', qty: 1 }, { id: 'it_cuffs', qty: 2 }])
    expect(has(g, { legal: 'banned' })).toBe(true)
    expect(has(g, { legal: 'free', min: 2 })).toBe(true)
    expect(has(g, { legal: 'permit' })).toBe(false)
    expect(has(mk([{ id: 'it_cuffs', qty: 3 }]), { legal: 'banned' })).toBe(false)
    expect(has(mk([]), { legal: 'banned' })).toBe(false)
  })

  it('legal 陣列：任一個合法性都算，件數合計到 min', () => {
    const g = mk([{ id: 'it_gun', qty: 1 }, { id: 'it_knife', qty: 2 }, { id: 'it_cuffs', qty: 5 }])
    expect(has(g, { legal: ['permit', 'banned'], min: 3 })).toBe(true)
    expect(has(g, { legal: ['permit', 'banned'], min: 4 })).toBe(false)
    expect(has(g, { legal: ['register'] })).toBe(false)
  })

  it('和 id、tag 一起寫：寫了的全部要對上', () => {
    const g = mk([{ id: 'it_gun', qty: 1 }, { id: 'it_knife', qty: 1 }, { id: 'it_cuffs', qty: 1 }])
    expect(has(g, { id: 'it_gun', legal: 'banned' })).toBe(true)
    expect(has(g, { id: 'it_knife', legal: 'banned' })).toBe(false)
    expect(has(g, { tag: 'weapon_mod', legal: 'banned' })).toBe(true)
    expect(has(g, { tag: 'weapon_mod', legal: ['permit', 'banned'], min: 2 })).toBe(true)
    expect(has(g, { tag: 'restraint', legal: 'banned' })).toBe(false)
    expect(has(g, { id: 'it_gun', tag: 'restraint', legal: 'banned' })).toBe(false)
  })

  it('沒寫 legal 的物品照載入時補的值（I 級照等級是 free；dev/adr/0065），不是對不上', () => {
    const g = mk([{ id: 'it_snack', qty: 1 }])
    expect((g.k.content.get('item', 'it_snack') as { legal?: string } | undefined)?.legal).toBe('free')
    expect(has(g, { legal: 'free' })).toBe(true)
    expect(has(g, { legal: 'banned' })).toBe(false)
  })
})

describe('不變式 2655：stackLegal 照物品、成品、零件找', () => {
  it('設計圖做成的成品照設計圖與零件裡最嚴的；原廠組合照 stock', () => {
    const g = mk([])
    expect(stackLegal(g.k.content, { id: 'bp_arm', qty: 1, data: { uid: 'a1' } })).toBe('register')
    expect(stackLegal(g.k.content, { id: 'bp_arm', qty: 1, data: { uid: 'a2', parts: { plate: 'pt_plate_ban', actuator: 'pt_act', neuron: 'pt_neuron' } } })).toBe('banned')
    const withBanned = mk([{ id: 'bp_arm', qty: 1, data: { uid: 'a2', parts: { plate: 'pt_plate_ban', actuator: 'pt_act', neuron: 'pt_neuron' } } }])
    expect(has(withBanned, { legal: 'banned' })).toBe(true)
    expect(has(mk([{ id: 'bp_arm', qty: 1, data: { uid: 'a1' } }]), { legal: 'banned' })).toBe(false)
  })

  it('零件：內容的零件照內容，內嵌的未登錄零件照它自己寫的', () => {
    const g = mk([])
    expect(stackLegal(g.k.content, { id: 'pt_plate_ban', qty: 1 })).toBe('banned')
    expect(stackLegal(g.k.content, { id: 'pt_plate', qty: 1 })).toBe('free')
    expect(stackLegal(g.k.content, { id: UNREG_STACK_ID, qty: 1, data: { uid: 'u1', part: inlineBanned } })).toBe('banned')
    expect(has(mk([{ id: 'pt_plate_ban', qty: 1 }]), { legal: 'banned' })).toBe(true)
    expect(has(mk([{ id: UNREG_STACK_ID, qty: 1, data: { uid: 'u1', part: inlineBanned } }]), { legal: 'banned' })).toBe(true)
  })

  it('查不到的東西是 undefined，對不上任何合法性', () => {
    const g = mk([{ id: 'nope', qty: 1 }])
    expect(stackLegal(g.k.content, { id: 'nope', qty: 1 })).toBeUndefined()
    expect(has(g, { legal: ['free', 'register', 'permit', 'banned'] })).toBe(false)
  })
})

describe('不變式 2656：has_item 的格式、說明句與參數表', () => {
  const g = mk([])
  const problems = (c: Rec) => g.k.conditions.validate({ kind: 'has_item', ...c } as never, 'c')

  it('legal 收一個合法性或非空的陣列；id、tag、legal 至少一個', () => {
    expect(problems({ legal: 'banned' })).toEqual([])
    expect(problems({ legal: ['permit', 'banned'] })).toEqual([])
    expect(problems({ tag: 'x', legal: 'free' })).toEqual([])
    expect(problems({ legal: 'illegal' }).join()).toContain('legal')
    expect(problems({ legal: [] }).join()).toContain('legal')
    expect(problems({ legal: ['banned', 'nope'] }).join()).toContain('legal')
    expect(problems({ legal: 3 }).join()).toContain('legal')
    const none = problems({}).join()
    expect(none).toContain('tag')
    expect(none).toContain('legal')
  })

  it('說明句：合法性用中文名接在東西前面', () => {
    expect(why(g, { legal: 'banned' })).toBe('要有違禁的東西')
    expect(why(g, { legal: ['permit', 'banned'], min: 2 })).toBe('要有 2 件許可或違禁的東西')
    expect(why(g, { tag: 'restraint', legal: 'banned' })).toBe('要有帶「restraint」標籤、違禁的東西')
    expect(why(g, { id: 'it_gun', legal: 'banned' })).toBe('要有違禁的改裝手槍')
    // 沒寫 legal 的照舊
    expect(why(g, { id: 'it_gun' })).toBe('要有改裝手槍')
    expect(why(g, { tag: 'restraint' })).toBe('要有帶「restraint」標籤的東西')
  })

  it('參數表 condition/has_item：legal 是一個或陣列（值就是 LEGALITIES），id、tag、legal 三個都沒寫才要求必填', () => {
    const table = PARAM_TABLES.find((t) => t.of === 'condition' && t.kind === 'has_item')!
    const legal = (table.properties as Record<string, { oneOf?: Array<{ enum?: unknown[]; items?: { enum?: unknown[] } }> }>).legal!
    expect(legal.oneOf![0]!.enum).toEqual([...LEGALITIES])
    expect(legal.oneOf![1]!.items!.enum).toEqual([...LEGALITIES])
    const check = (v: Rec) => checkEntry(table as never, v)
    expect(check({ legal: 'banned' })).toEqual([])
    expect(check({ legal: ['permit', 'banned'] })).toEqual([])
    expect(check({ id: 'it_gun', legal: 'banned' })).toEqual([])
    expect(check({ legal: 'nope' }).length).toBeGreaterThan(0)
    expect(check({ legal: [] }).length).toBeGreaterThan(0)
    expect(check({}).map((p) => p.path).sort()).toEqual(['id', 'legal', 'tag'])
    // 例子裡有一筆只寫 legal 的（東門的查貨就是這樣寫）
    expect((table.examples ?? []).some((e) => e.legal === 'banned' && e.id === undefined && e.tag === undefined)).toBe(true)
  })
})
