// M7-small-10：沒寫合法性的物品、設計圖、零件，載入時照等級補（dev/work/M7-small-10.md、dev/adr/0065；不變式 2660～2662）。
// 規格：ITEMS 1.1 節「沒寫的照等級：I 自由、II 自由、III 許可、IV 違禁。外皮一律自由，帶防掃描的照等級；生體件一律自由」；V 級的獎勵零件照 IV 級違禁。
// 起因：M7-small-9 的問題 S9-1（原本暫定值一律 free，ADR 0035）。所有讀合法性的地方讀的都是登錄表裡補過的那一個值。
// 內容用測試自帶的最小資料：沒寫 legal 的物品、零件、設計圖各一組，加幾筆寫了 legal 的（照寫的）。

import { describe, expect, it } from 'vitest'
import { GRADE_LEGAL, SCAN_TRAITS, gradeLegal, partAntiScan, partUnscannable, productOf, stackLegal } from '../../src/core'
import type { ContentPack, Effect, ReportDraft } from '../../src'
import { createKernel, effectCtx } from '../../src'
import { allFeatures } from '../../src/features'
import { readHome } from '../../src/features/home'
import { DEFAULT_INTERACT_RULES, giftGain } from '../../src/features/npcs'
import { fenceable, goodsOf, productItem } from '../../src/features/trade'
import { makeCityGame, makeGame } from '../../src/testkit'

type Rec = Record<string, unknown>

// ---- 測試自帶的內容（legal 都沒寫，除了 *_set） ----

const item = (id: string, grade?: number, more: Rec = {}): Rec => ({ id, name: id, desc: `${id}。`, category: 'misc', size: 1, price: 100, ...(grade !== undefined ? { grade } : {}), ...more })
const ITEMS = [
  item('it_s10_g1', 1), item('it_s10_g2', 2), item('it_s10_g3', 3), item('it_s10_g4', 4), item('it_s10_g5', 5), item('it_s10_nog'),
  item('it_s10_set_free', 4, { legal: 'free' }), item('it_s10_set_ban', 1, { legal: 'banned' }),
]

// 零件只寫一定要寫的（id、name、type、material、brand、cells）加等級；其餘載入時補暫定值
const part = (id: string, type: string, grade: number, over: Rec = {}): Rec => ({ id, name: id, type, material: 'mech', brand: 'hz', grade, cells: 1, ...over })
const PARTS = [
  part('pt_s10_g1', 'plate', 1), part('pt_s10_g2', 'plate', 2), part('pt_s10_g3', 'plate', 3), part('pt_s10_g4', 'plate', 4), part('pt_s10_g5', 'plate', 5),
  part('pt_s10_bio4', 'plate', 4, { material: 'bio' }),
  part('pt_s10_skin4', 'skin', 4),
  part('pt_s10_skin_block2', 'skin', 2, { stats: { scan_block: 1 } }),
  part('pt_s10_skin_block3', 'skin', 3, { stats: { scan_block: 1 } }),
  part('pt_s10_skin_block4', 'skin', 4, { stats: { scan_block: 1 } }),
  part('pt_s10_skin_block0', 'skin', 4, { stats: { scan_block: 0 } }),
  part('pt_s10_skin_proof3', 'skin', 3, { traits: ['scan_proof'] }),
  part('pt_s10_skin_immune3', 'skin', 3, { traits: ['scan_immune'] }),
  part('pt_s10_bioskin4', 'skin', 4, { material: 'bio', stats: { scan_block: 1 } }),
  part('pt_s10_plate_block3', 'plate', 3, { stats: { scan_block: 1 } }),
  part('pt_s10_set', 'plate', 4, { legal: 'free' }),
]

const bp = (id: string, grade: number | undefined, over: Rec = {}): Rec => ({
  id, kind: 'cyberware', name: id, brand: 'hz', slot: 'arm', require: [{ type: 'plate', material: 'mech' }], ...(grade !== undefined ? { grade } : {}), ...over,
})
const BLUEPRINTS = [
  bp('bp_s10_g1', 1), bp('bp_s10_g2', 2), bp('bp_s10_g3', 3), bp('bp_s10_g4', 4), bp('bp_s10_g5', 5), bp('bp_s10_nog', undefined),
  // 槽全是生體：做出來一定是全生體，設計圖也是自由
  bp('bp_s10_bio4', 4, { require: [{ type: 'plate', material: 'bio' }], optional: [{ type: 'skin', material: 'bio' }] }),
  // 有一個槽兩種都收（沒寫 material 是 any）：照等級
  bp('bp_s10_mix4', 4, { require: [{ type: 'plate', material: 'bio' }, { type: 'skin' }] }),
  bp('bp_s10_empty3', 3, { require: [] }),
  bp('bp_s10_set', 4, { legal: 'register' }),
  // II 級（自由）的設計圖，原廠組合是 III 級（許可）的板材：成品照最嚴的
  bp('bp_s10_prod', 2, { stock: { plate: 'pt_s10_g3' } }),
]

const PACK = { id: 'small10', content: { item: ITEMS, part: PARTS, blueprint: BLUEPRINTS } } as unknown as ContentPack
const mk = (inv: Rec[] = []) => makeGame({ content: [PACK], patch: { inventory: inv as never } }).game
type G = ReturnType<typeof mk>
const legalOf = (g: G, kind: string, id: string): unknown => (g.k.content.get(kind, id) as { legal?: unknown } | undefined)?.legal
const ctx = (g: G) => ({ state: g.state, stats: g.k.stats, timeRules: g.k.timeRules })
const has = (g: G, c: Rec): boolean => g.k.conditions.test({ kind: 'has_item', ...c } as never, ctx(g))

describe('不變式 2660：沒寫 legal 的物品、設計圖、零件照等級補（I、II 自由，III 許可，IV、V 違禁）；寫了的照寫的', () => {
  it('等級 → 合法性的表與 gradeLegal：I、II free，III permit，IV、V banned；等級不是 1～5 當 I 級', () => {
    expect(GRADE_LEGAL).toEqual(['free', 'free', 'permit', 'banned', 'banned'])
    expect([1, 2, 3, 4, 5].map(gradeLegal)).toEqual(['free', 'free', 'permit', 'banned', 'banned'])
    expect([undefined, 0, 6, -1, 'III', null, Number.NaN].map(gradeLegal)).toEqual(Array(7).fill('free'))
  })

  it('物品：照等級補；沒寫等級（補 I 級）是 free；寫了的不動', () => {
    const g = mk()
    expect(['it_s10_g1', 'it_s10_g2', 'it_s10_g3', 'it_s10_g4', 'it_s10_g5', 'it_s10_nog'].map((id) => legalOf(g, 'item', id))).toEqual(['free', 'free', 'permit', 'banned', 'banned', 'free'])
    expect(legalOf(g, 'item', 'it_s10_set_free')).toBe('free')
    expect(legalOf(g, 'item', 'it_s10_set_ban')).toBe('banned')
  })

  it('設計圖：照等級補（沒寫等級是 free）；寫了的不動', () => {
    const g = mk()
    expect(['bp_s10_g1', 'bp_s10_g2', 'bp_s10_g3', 'bp_s10_g4', 'bp_s10_g5', 'bp_s10_nog'].map((id) => legalOf(g, 'blueprint', id))).toEqual(['free', 'free', 'permit', 'banned', 'banned', 'free'])
    expect(legalOf(g, 'blueprint', 'bp_s10_empty3')).toBe('permit')
    expect(legalOf(g, 'blueprint', 'bp_s10_set')).toBe('register')
  })

  it('零件（機械、不是外皮）：照等級補；寫了的不動', () => {
    const g = mk()
    expect(['pt_s10_g1', 'pt_s10_g2', 'pt_s10_g3', 'pt_s10_g4', 'pt_s10_g5'].map((id) => legalOf(g, 'part', id))).toEqual(['free', 'free', 'permit', 'banned', 'banned'])
    expect(legalOf(g, 'part', 'pt_s10_plate_block3')).toBe('permit')
    expect(legalOf(g, 'part', 'pt_s10_set')).toBe('free')
  })

  it('只補存進登錄表的那一份：傳進 load 的資料不改', () => {
    const k = createKernel(allFeatures())
    const raw = [{ id: 'pt_s10_raw', name: 'x', type: 'plate', material: 'mech', brand: 'hz', grade: 4, cells: 1 }]
    const copy = structuredClone(raw)
    k.content.load('part', raw)
    expect(raw).toEqual(copy)
    expect((k.content.get('part', 'pt_s10_raw') as { legal?: string }).legal).toBe('banned')
  })
})

describe('不變式 2661：生體件一律自由；外皮一律自由、帶防掃描的照等級；設計圖的槽全是生體的自由', () => {
  it('零件：生體件不管等級與防掃描都是 free', () => {
    const g = mk()
    expect(legalOf(g, 'part', 'pt_s10_bio4')).toBe('free')
    expect(legalOf(g, 'part', 'pt_s10_bioskin4')).toBe('free')
  })

  it('零件：外皮沒帶防掃描是 free；帶防掃描（stats.scan_block 大於 0、traits 的 scan_proof 或 scan_immune）照等級', () => {
    const g = mk()
    expect(legalOf(g, 'part', 'pt_s10_skin4')).toBe('free')
    expect(legalOf(g, 'part', 'pt_s10_skin_block0')).toBe('free')
    expect(['pt_s10_skin_block2', 'pt_s10_skin_block3', 'pt_s10_skin_block4'].map((id) => legalOf(g, 'part', id))).toEqual(['free', 'permit', 'banned'])
    expect(legalOf(g, 'part', 'pt_s10_skin_proof3')).toBe('permit')
    expect(legalOf(g, 'part', 'pt_s10_skin_immune3')).toBe('permit')
  })

  it('設計圖：槽（require 與 optional）每一個都只收生體的是 free；有一個兩種都收的照等級', () => {
    const g = mk()
    expect(legalOf(g, 'blueprint', 'bp_s10_bio4')).toBe('free')
    expect(legalOf(g, 'blueprint', 'bp_s10_mix4')).toBe('banned')
  })

  it('partAntiScan：scan_block 大於 0、或 traits 有 SCAN_TRAITS 其中一個；partUnscannable 另外算生體件', () => {
    expect(SCAN_TRAITS).toEqual(['scan_immune', 'scan_proof'])
    expect(partAntiScan({ stats: { scan_block: 1 } })).toBe(true)
    expect(partAntiScan({ stats: { scan_block: 0 } })).toBe(false)
    expect(partAntiScan({ traits: ['scan_proof'] })).toBe(true)
    expect(partAntiScan({ traits: ['scan_immune', 'upkeep'] })).toBe(true)
    expect(partAntiScan({ traits: ['upkeep'], stats: { armor: 2 } })).toBe(false)
    expect(partAntiScan({})).toBe(false)
    expect(partAntiScan({ stats: [1] as never, traits: 'scan_proof' as never })).toBe(false)
    expect(partUnscannable({ material: 'bio' })).toBe(true)
    expect(partUnscannable({ material: 'mech', stats: { scan_block: 1 } })).toBe(true)
    expect(partUnscannable({ material: 'mech', traits: ['silent'] })).toBe(false)
  })
})

describe('不變式 2662：讀合法性的地方讀到的是同一個補過的值（has_item／stackLegal、成品、trade、npcs、home_seize）', () => {
  it('has_item 與 stackLegal：IV 級沒寫 legal 的物品算違禁、III 級的零件算許可', () => {
    const g = mk([{ id: 'it_s10_g4', qty: 1 }, { id: 'pt_s10_g3', qty: 2 }])
    expect(stackLegal(g.k.content, { id: 'it_s10_g4', qty: 1 })).toBe('banned')
    expect(stackLegal(g.k.content, { id: 'pt_s10_g3', qty: 1 })).toBe('permit')
    expect(has(g, { legal: 'banned' })).toBe(true)
    expect(has(g, { legal: 'permit', min: 2 })).toBe(true)
    expect(has(mk([{ id: 'it_s10_g2', qty: 1 }]), { legal: 'banned' })).toBe(false)
    expect(has(mk([{ id: 'it_s10_g2', qty: 1 }]), { legal: 'free' })).toBe(true)
  })

  it('成品：設計圖（II，補成自由）與原廠的板材（III，補成許可）取最嚴；全生體照舊自由', () => {
    const g = mk()
    expect(productOf(g.k.content, 'bp_s10_prod', undefined)!.legal).toBe('permit')
    expect(stackLegal(g.k.content, { id: 'bp_s10_prod', qty: 1, data: { uid: 'x1' } })).toBe('permit')
    expect(productOf(g.k.content, 'bp_s10_bio4', { uid: 'x2', parts: { plate: 'pt_s10_bio4' } })!.legal).toBe('free')
  })

  it('trade：物品、成品、單獨一件零件的 legal 是補過的值；IV 級的物品黑市收（fenceable）', () => {
    const g = mk([{ id: 'pt_s10_g4', qty: 1, data: { uid: 'p1', state: 'new' } }])
    const iv = goodsOf(g.k, g.state, 'it_s10_g4', 'buy')!
    expect(iv.legal).toBe('banned')
    expect(fenceable(iv)).toBe(true)
    expect(fenceable(goodsOf(g.k, g.state, 'it_s10_g2', 'buy')!)).toBe(false)
    expect(productItem(g.k, 'bp_s10_prod')!.legal).toBe('permit')
    expect(goodsOf(g.k, g.state, 'pt_s10_g4', 'sell', 'p1')!.legal).toBe('banned')
  })

  it('npcs：送 IV 級沒寫 legal 的東西給不收違禁品的人是冒犯；II 級的不是', () => {
    const g = mk()
    const npc = { flags: ['no_banned'], wealth: 1 } as never
    expect(giftGain(g.k, DEFAULT_INTERACT_RULES, npc, 'it_s10_g4', 'success')).toBe(DEFAULT_INTERACT_RULES.gift.offend)
    expect(giftGain(g.k, DEFAULT_INTERACT_RULES, npc, 'it_s10_g2', 'success')).not.toBe(DEFAULT_INTERACT_RULES.gift.offend)
  })

  it('home_seize：沒寫 legal 的 IV 級物品照違禁沒收；指定 permit 拿走 III 級的；I 級的不動', () => {
    const ITEM_PACK: ContentPack = { id: 'small10_items', content: { item: ITEMS as never } }
    const { game: g } = makeCityGame({ content: [ITEM_PACK] })
    const h = readHome(g.state)
    h.bases[h.main!]!.stash.b_s10 = [{ id: 'it_s10_g4', qty: 1 }, { id: 'it_s10_g3', qty: 2 }, { id: 'it_s10_g1', qty: 1 }]
    g.state.ext.home = JSON.parse(JSON.stringify(h))
    const apply = (effects: Effect[]): void => {
      const res = g.k.effects.resolve(effects, effectCtx(g.k, g.state, { source: 'builtin' }))
      expect(res.errors).toEqual([])
      g.commit({ kind: 'system', action: 'test.effect', location: {}, party: [], timeline: [], changes: res.changes, outcome: { result: 'ok', summary: '效果。' } } as ReportDraft)
    }
    const stash = () => { const x = readHome(g.state); return x.bases[x.main!]!.stash.b_s10 }
    apply([{ kind: 'home_seize' } as Effect])
    expect(stash()).toEqual([{ id: 'it_s10_g3', qty: 2 }, { id: 'it_s10_g1', qty: 1 }])
    apply([{ kind: 'home_seize', legal: ['permit'] } as Effect])
    expect(stash()).toEqual([{ id: 'it_s10_g1', qty: 1 }])
  })
})
