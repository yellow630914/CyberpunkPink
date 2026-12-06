// M7-small-11：使用者 2026-12-06 的三項裁決（dev/work/M7-small-11.md、dev/adr/0066；不變式 2663～2665）。
// - S10-2：服裝一律自由。物品 `category: clothing`、設計圖 `kind: armor` 而且基礎護甲 `armor: 0`（ITEMS 3.3 節「護甲 0 的衣服、面具、帽子是日用品」）沒寫 legal 的補 free；寫了的照寫的。
// - S10-1：帶防掃描的外皮照共通的等級表，II 級是 free（不是外皮那一節原本寫的登記）。
// - D1：傀儡的「改打誰」只能選敵方（picks to 的 kind foe）；說明跟著改。
// 內容用測試自帶的最小資料。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import abilitiesJson from '../../data/rules/abilities.json'
import { CLOTHING_ITEM_CATEGORY, blueprintDefaultLegal, blueprintIsClothing, itemDefaultLegal, itemIsClothing, partDefaultLegal, productOf, stackLegal } from '../../src/core'
import type { ContentPack } from '../../src'
import { fenceable, goodsOf, productItem } from '../../src/features/trade'
import { makeGame } from '../../src/testkit'
import { NETRUNNER } from '../fixtures/skills'

type Rec = Record<string, unknown>

// ---- 測試自帶的內容（legal 都沒寫，除了 *_set） ----

const item = (id: string, category: string, grade: number, more: Rec = {}): Rec => ({ id, name: id, desc: `${id}。`, category, grade, size: 1, price: 100, ...more })
const ITEMS = [
  item('it_s11_wear3', 'clothing', 3), item('it_s11_wear4', 'clothing', 4), item('it_s11_wear5', 'clothing', 5),
  item('it_s11_wear_set', 'clothing', 3, { legal: 'register' }),
  item('it_s11_acc3', 'accessory', 3), item('it_s11_toy4', 'toy', 4), item('it_s11_armor3', 'armor', 3), item('it_s11_misc3', 'misc', 3),
]

const part = (id: string, type: string, grade: number, over: Rec = {}): Rec => ({ id, name: id, type, material: 'mech', brand: 'hz', grade, cells: 1, ...over })
const PARTS = [
  part('pt_s11_fiber3', 'fiber', 3), part('pt_s11_fiber_bio3', 'fiber', 3, { material: 'bio' }),
  part('pt_s11_skin3', 'skin', 3), part('pt_s11_skin_bio3', 'skin', 3, { material: 'bio' }),
  part('pt_s11_skin_block1', 'skin', 1, { stats: { scan_block: 1 } }),
  part('pt_s11_skin_block2', 'skin', 2, { stats: { scan_block: 1 } }),
  part('pt_s11_skin_proof2', 'skin', 2, { traits: ['scan_proof'] }),
  part('pt_s11_skin_immune2', 'skin', 2, { traits: ['scan_immune'] }),
  part('pt_s11_skin_block2_set', 'skin', 2, { stats: { scan_block: 1 }, legal: 'register' }),
]

const armorBp = (id: string, grade: number, armor: 0 | 1, over: Rec = {}): Rec => ({
  id, kind: 'armor', name: id, brand: 'hz', grade, armor, covers: ['upper', 'lower'], weight_class: 'light',
  require: [{ type: 'fiber' }, { type: 'skin' }], optional: [{ type: 'plate' }], ...over,
})
const BLUEPRINTS = [
  armorBp('bp_s11_wear3', 3, 0), armorBp('bp_s11_wear4', 4, 0), armorBp('bp_s11_wear5', 5, 0),
  armorBp('bp_s11_mask4', 4, 0, { covers: ['face'] }),
  armorBp('bp_s11_vest3', 3, 1, { covers: ['armor'], weight_class: 'medium' }), armorBp('bp_s11_vest4', 4, 1, { covers: ['armor'], weight_class: 'medium' }),
  armorBp('bp_s11_maid3', 3, 1, { weight_class: 'medium' }),
  armorBp('bp_s11_wear_set', 3, 0, { legal: 'permit' }),
  { id: 'bp_s11_cyb3', kind: 'cyberware', name: 'c', brand: 'hz', grade: 3, slot: 'arm', require: [{ type: 'plate', material: 'mech' }] },
  // 服裝的設計圖（III，補成自由）裝了 III 級的機械纖維（許可）：成品照最嚴的，是許可
  armorBp('bp_s11_wear_mech', 3, 0, { stock: { fiber: 'pt_s11_fiber3', skin: 'pt_s11_skin3' } }),
  // 同一張換生體的纖維與外皮：成品全生體，自由（ITEMS 7.1 節「III 級的成品用蜜腺的生體纖維」）
  armorBp('bp_s11_wear_bio', 3, 0, { stock: { fiber: 'pt_s11_fiber_bio3', skin: 'pt_s11_skin_bio3' } }),
]

const PACK = { id: 'small11', content: { item: ITEMS, part: PARTS, blueprint: BLUEPRINTS } } as unknown as ContentPack
const mk = (inv: Rec[] = []) => makeGame({ content: [PACK], patch: { inventory: inv as never } }).game
type G = ReturnType<typeof mk>
const legalOf = (g: G, kind: string, id: string): unknown => (g.k.content.get(kind, id) as { legal?: unknown } | undefined)?.legal

describe('不變式 2663：服裝一律自由——物品 category clothing、設計圖 kind armor 而且基礎護甲 0；寫了的照寫的；成品照舊取最嚴', () => {
  it('怎麼認服裝：itemIsClothing 只認 category clothing；blueprintIsClothing 只認 kind armor 且 armor 0', () => {
    expect(CLOTHING_ITEM_CATEGORY).toBe('clothing')
    expect(itemIsClothing({ category: 'clothing' })).toBe(true)
    for (const c of ['accessory', 'toy', 'armor', 'misc', undefined, 'Clothing']) expect(itemIsClothing({ category: c }), String(c)).toBe(false)
    expect(blueprintIsClothing({ kind: 'armor', armor: 0 })).toBe(true)
    expect(blueprintIsClothing({ kind: 'armor', armor: 1 })).toBe(false)
    expect(blueprintIsClothing({ kind: 'armor' })).toBe(false)
    expect(blueprintIsClothing({ kind: 'armor', armor: '0' })).toBe(false)
    expect(blueprintIsClothing({ kind: 'weapon', armor: 0 })).toBe(false)
    expect(blueprintIsClothing({ kind: 'cyberware', armor: 0 })).toBe(false)
  })

  it('直接呼叫：III～V 級的服裝是 free；同等級的其他東西照等級', () => {
    expect([3, 4, 5].map((grade) => itemDefaultLegal({ category: 'clothing', grade }))).toEqual(['free', 'free', 'free'])
    // 飾品也自由（ITEMS 7.2 節；總指揮 2026-12-06，S11-1）；其他類別照等級
    expect([3, 4, 5].map((grade) => itemDefaultLegal({ category: 'accessory', grade }))).toEqual(['free', 'free', 'free'])
    expect([3, 4, 5].map((grade) => itemDefaultLegal({ category: 'tool', grade }))).toEqual(['permit', 'banned', 'banned'])
    expect([3, 4, 5].map((grade) => blueprintDefaultLegal({ kind: 'armor', armor: 0, grade }))).toEqual(['free', 'free', 'free'])
    expect([3, 4, 5].map((grade) => blueprintDefaultLegal({ kind: 'armor', armor: 1, grade }))).toEqual(['permit', 'banned', 'banned'])
  })

  it('物品：服裝與飾品沒寫 legal 的補 free；成人道具、物品的 armor 類、雜物照等級；寫了的不動', () => {
    const g = mk()
    expect(['it_s11_wear3', 'it_s11_wear4', 'it_s11_wear5'].map((id) => legalOf(g, 'item', id))).toEqual(['free', 'free', 'free'])
    expect(legalOf(g, 'item', 'it_s11_wear_set')).toBe('register')
    expect(legalOf(g, 'item', 'it_s11_acc3')).toBe('free') // 飾品也自由（ITEMS 7.2；S11-1）
    expect(legalOf(g, 'item', 'it_s11_toy4')).toBe('banned')
    expect(legalOf(g, 'item', 'it_s11_armor3')).toBe('permit')
    expect(legalOf(g, 'item', 'it_s11_misc3')).toBe('permit')
  })

  it('設計圖：基礎護甲 0 的護甲設計圖（衣服、面具）補 free；基礎護甲 1 的（防彈衣、裝甲制服）、武器、義體照等級；寫了的不動', () => {
    const g = mk()
    expect(['bp_s11_wear3', 'bp_s11_wear4', 'bp_s11_wear5', 'bp_s11_mask4'].map((id) => legalOf(g, 'blueprint', id))).toEqual(['free', 'free', 'free', 'free'])
    expect(['bp_s11_vest3', 'bp_s11_vest4', 'bp_s11_maid3'].map((id) => legalOf(g, 'blueprint', id))).toEqual(['permit', 'banned', 'permit'])
    expect(legalOf(g, 'blueprint', 'bp_s11_wear_set')).toBe('permit')
    expect(legalOf(g, 'blueprint', 'bp_s11_cyb3')).toBe('permit')
    expect(blueprintDefaultLegal({ kind: 'weapon', grade: 3 })).toBe('permit')
  })

  it('成品：服裝的設計圖自由，但裝了許可的纖維就是許可（設計圖與零件取最嚴）；全生體的自由', () => {
    const g = mk()
    expect(productOf(g.k.content, 'bp_s11_wear_mech', undefined)!.legal).toBe('permit')
    expect(productOf(g.k.content, 'bp_s11_wear_bio', undefined)!.legal).toBe('free')
    expect(productItem(g.k, 'bp_s11_wear_mech')!.legal).toBe('permit')
  })

  it('讀的人讀同一個值：stackLegal、trade 的 goodsOf；IV 級的服裝黑市不收（fenceable 是 false）', () => {
    const g = mk([{ id: 'it_s11_wear4', qty: 1 }])
    expect(stackLegal(g.k.content, { id: 'it_s11_wear4', qty: 1 })).toBe('free')
    expect(g.k.conditions.test({ kind: 'has_item', legal: 'free' } as never, { state: g.state, stats: g.k.stats, timeRules: g.k.timeRules })).toBe(true)
    const wear = goodsOf(g.k, g.state, 'it_s11_wear4', 'buy')!
    expect(wear.legal).toBe('free')
    expect(fenceable(wear)).toBe(false)
  })
})

describe('不變式 2664：帶防掃描的外皮照共通的等級表，II 級是 free（使用者 2026-12-06 S10-1）', () => {
  it('直接呼叫：帶防掃描的外皮 I、II 級 free（三種防掃描的寫法都一樣），III 級 permit', () => {
    expect([1, 2, 3, 4].map((grade) => partDefaultLegal({ type: 'skin', material: 'mech', grade, stats: { scan_block: 1 } }))).toEqual(['free', 'free', 'permit', 'banned'])
    expect(partDefaultLegal({ type: 'skin', material: 'mech', grade: 2, traits: ['scan_proof'] })).toBe('free')
    expect(partDefaultLegal({ type: 'skin', material: 'mech', grade: 2, traits: ['scan_immune'] })).toBe('free')
  })

  it('載入：II 級帶防掃描的外皮補 free，不是 register；寫了 register 的照寫的', () => {
    const g = mk()
    expect(['pt_s11_skin_block1', 'pt_s11_skin_block2', 'pt_s11_skin_proof2', 'pt_s11_skin_immune2'].map((id) => legalOf(g, 'part', id))).toEqual(['free', 'free', 'free', 'free'])
    expect(legalOf(g, 'part', 'pt_s11_skin_block2_set')).toBe('register')
  })
})

describe('不變式 2665：傀儡的「改打誰」只能選敵方（使用者 2026-12-06 D1）', () => {
  const PUPPET = 'sk_netrunner_puppet'
  const formal = (abilitiesJson as unknown as Rec[]).find((a) => a.id === PUPPET)!
  const fixture = NETRUNNER.abilities.find((a) => a.id === PUPPET)!
  const note = NETRUNNER.notes.find((n) => n.id === PUPPET)!

  it('正式資料與夾具：內海的 picks 只有一個 to，kind 是 foe；兩邊一字不差', () => {
    const picks = (formal.net as Rec).picks as Rec[]
    expect(picks).toEqual([{ key: 'to', label: '改打誰', kind: 'foe', required: true }])
    expect(formal.net).toEqual(fixture.net)
  })

  it('說明：夾具的原文與說明、SKILL_TREES 的內海欄都寫只能指定敵方，沒有「我方」', () => {
    expect(note.text).toContain('只能指定你的敵方')
    expect(note.note).toContain('只能選敵方')
    expect(`${note.text}${note.note}`).not.toContain('我方')
    const doc = readFileSync(fileURLToPath(new URL('../../../docs/content/SKILL_TREES.md', import.meta.url)), 'utf8')
    const row = doc.split('\n').find((l) => l.startsWith('| 傀儡 |'))!
    expect(row).toContain(note.text)
    expect(row).not.toContain('我方')
  })
})
