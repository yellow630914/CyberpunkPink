import { describe, it, expect } from 'vitest'
import { LOOK_GROUPS, BUILD_FIGURE, BODY_DETAILS, FIGURES, DETAIL_NONE } from './creation'

const field = (k: string) => LOOK_GROUPS.flatMap(g => g.fields).find(f => f.k === k)!

describe('建角外觀選項', () => {
  it('每一格的選項不重複、不是空的', () => {
    for (const f of LOOK_GROUPS.flatMap(g => g.fields)) {
      expect(f.opts.length, f.k).toBeGreaterThan(1)
      expect(new Set(f.opts).size, f.k).toBe(f.opts.length)
    }
  })
  it('沒有「身體的細節」大類、沒有身材帶與舊的臉型那兩格', () => {
    expect(LOOK_GROUPS.map(g => g.id)).toEqual(['body', 'face', 'hair'])
    const keys = LOOK_GROUPS.flatMap(g => g.fields).map(f => f.k)
    for (const k of ['figure', 'face', 'chest', 'waist', 'hips', 'legs', 'feet', 'hands', 'privates']) expect(keys, k).not.toContain(k)
    for (const k of ['lips', 'voice', 'eyeShape', 'eyes', 'mark']) expect(field(k).opts.length).toBeGreaterThanOrEqual(6)
  })
  it('身體的細節：每部位一份、第一項「（不寫）」、只留特徵類（不講大小與形狀）', () => {
    expect(BODY_DETAILS.map(d => d.k)).toEqual(['chest', 'waist', 'hips', 'legs', 'feet', 'hands'])
    for (const d of BODY_DETAILS) {
      expect(d.opts[0], d.k).toBe(DETAIL_NONE)
      expect(new Set(d.opts).size, d.k).toBe(d.opts.length)
    }
    const all = BODY_DETAILS.flatMap(d => d.opts)
    for (const w of ['手背有刺青', '腳底有厚繭', '趾甲塗了顏色', '手背有舊疤', '戴著好幾枚粗戒指']) expect(all, w).toContain(w)
    for (const w of ['小而挺', '很大', '圓而翹', '細而直', '小巧勻稱', '指節分明、手指細長']) expect(all, w).not.toContain(w)
  })
  it('髮型分短、中長、長三組，各至少 8 個，opts 是攤平的結果', () => {
    const h = field('hair')
    expect(h.groups!.map(g => g.group)).toEqual(['短髮', '中長髮', '長髮'])
    for (const g of h.groups!) expect(g.items.length).toBeGreaterThanOrEqual(8)
    expect(h.opts).toEqual(h.groups!.flatMap(g => g.items))
    for (const w of ['莫霍克', '狼尾', '公主切', '丸子頭', '半紮（半丸子）', '側剃（一邊剃到頭皮）']) expect(h.opts.some(o => o.includes(w)), w).toBe(true)
  })
  it('髮色有漸層、雙色與街頭色；眼色拆開了「淺色」', () => {
    const c = field('hairColor').opts
    expect(c.some(o => o.startsWith('漸層'))).toBe(true)
    expect(c.some(o => o.startsWith('雙色'))).toBe(true)
    for (const w of ['螢光綠', '白金', '紫紅']) expect(c).toContain(w)
    const e = field('eyes').opts
    expect(e).not.toContain('淺色')
    for (const w of ['琥珀', '灰綠', '淺藍']) expect(e).toContain(w)
  })
  it('體型六種，每一種都對得到身材帶', () => {
    const b = field('build').opts
    expect(b).toHaveLength(6)
    for (const o of b) expect(FIGURES).toContain(BUILD_FIGURE[o])
  })
  it('詞庫不收幼態的字', () => {
    const bad = /幼|稚|蘿|童|少女|未成年|學生/
    for (const o of [...LOOK_GROUPS.flatMap(g => g.fields).flatMap(f => f.opts), ...BODY_DETAILS.flatMap(d => d.opts)]) expect(bad.test(o), o).toBe(false)
  })
})
