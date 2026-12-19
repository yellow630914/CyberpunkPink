// 驗收測試：dev/work/0la-d.md（0la-D；DECISIONS 2026-12-19「方案乙」）。
//   用類型生成的委託：相鄰兩個現實面的階段不落在同一張地圖的同一張圖頁（0la-A 之後同一張圖同一層是接著走、打倒的守衛不再出現，同層崗位少，
//   後面的階段就沒有守衛）。先換層，同一張地圖沒有別層可換就換一張 fits 含這個類型的地圖，都換不了退回原來的（不報錯）。
//   沒有撞到的委託（地圖的層數夠）和以前一模一樣；同一個種子永遠同一個結果。
// 規格：COMMISSIONS 第 9 節（生成）、6.2 節（同一張圖接著走）。
// 內容用示意世界（testkit 的 testWorld）加測試自己畫的幾張小圖，不讀 engine/data 與正式包。
// 跑法：npx vitest run tests/features/0la-d-gen-place.test.ts

import { describe, expect, it } from 'vitest'
import type { FixerEntry, GenTrace } from '../../src/features/fixer'
import { generateTrace } from '../../src/features/fixer'
import { makeWorldGame, testWorld } from '../../src/testkit'

type Rec = Record<string, any>

/** 一張圖頁：入口 E1、崗 G1、（withT 時）目標 T1，兩個遭遇點。spotBase 讓不同圖頁的遭遇點 id 不重複。 */
function sheetOf(id: string, spotBase: number, withT = true): Rec {
  const a = spotBase + 1
  const b = spotBase + 2
  return {
    id, name: `${id} 層`, size: [8, 4], layout: ['########', `E.${a}G...#`, `#..${withT ? 'T' : '.'}${b}..#`, '########'],
    cells: [{ id: 'E1', at: [0, 1], mark: 'E', name: '入口' }, { id: 'G1', at: [3, 1], mark: 'G', name: '崗' }, ...(withT ? [{ id: 'T1', at: [3, 2], mark: 'T', name: '目標' }] : [])],
    spots: [{ id: `!${a}`, at: [2, 1], cover: 'dense' }, { id: `!${b}`, at: [4, 2], cover: 'medium' }],
  }
}

/** 一張地圖：每一層是一張圖頁，tFrom 是從第幾層開始有目標標記 T（預設每一層都有）。fits 含測試的類型。 */
function mapOf(id: string, layers: number, tFrom = 0): Rec {
  return {
    id, name: `測試圖 ${id}`, kind: 'room', size: [8, 4], fits: ['t_tw_hit'],
    sheets: Array.from({ length: layers }, (_, i) => sheetOf(`${id}_l${i + 1}`, i * 2, i >= tFrom)),
  }
}

/** 示意世界：tw_room 拿掉 fits，換成給的圖；scale 是這一局每個信譽階都只給的規模（小 3 階段、中 4、大 5）。 */
function world(maps: Rec[], scale: 'small' | 'medium' | 'large') {
  const pack = testWorld() as unknown as { content: Record<string, Rec[]> }
  for (const m of pack.content.special_map!) if (m.id === 'tw_room') m.fits = []
  pack.content.special_map!.push(...maps)
  const rule = { id: 'default', scales_by_tier: Array.from({ length: 6 }, () => [scale]) }
  const g = makeWorldGame({ world: pack as never, content: [{ id: 'tw_scale', content: { commission_rule: [rule] } } as never] }).game
  return { g, fixer: g.k.content.get<FixerEntry>('fixer', 'fx_tw_broker')! }
}

const traces = (maps: Rec[], scale: 'small' | 'medium' | 'large', n = 40): GenTrace[] => {
  const { g, fixer } = world(maps, scale)
  return Array.from({ length: n }, (_, i) => generateTrace(g.k, g.state, { fixer, seed: `la-d/${i}` }))
}

interface Meat { map: string; sheet: string; post: string; entries: string[]; goal?: string }
/** 一件委託每個現實面的階段（照順序）。 */
function meatOf(t: GenTrace): Meat[] {
  return (t.offer?.commission.stages ?? []).flatMap((s) => {
    const m = (s.faces as Rec).meat as Rec | undefined
    return m ? [{ map: m.map, sheet: m.sheet, post: m.post, entries: (m.branches as Rec[]).map((b) => b.entry).filter((x) => x !== undefined), ...(m.goal?.at ? { goal: m.goal.at } : {}) }] : []
  })
}
const key = (m: Meat): string => `${m.map}/${m.sheet}`
const clashes = (list: Meat[]): number => list.filter((m, i) => i > 0 && key(m) === key(list[i - 1]!)).length

describe('0la-D 生成的委託相鄰兩段不落在同一張圖的同一層', () => {
  it('4279 一張三層的圖：五個階段（大型）相鄰的階段不同層，前三個階段照舊是第 1、2、3 層，都在同一張地圖', () => {
    const all = traces([mapOf('tw_a', 3)], 'large')
    for (const t of all) {
      expect(t.offer).not.toBeNull()
      const st = meatOf(t)
      expect(st).toHaveLength(5)
      expect(clashes(st)).toBe(0)
      expect(st.map((m) => m.sheet).slice(0, 3)).toEqual(['tw_a_l1', 'tw_a_l2', 'tw_a_l3'])
      expect(new Set(st.map((m) => m.map))).toEqual(new Set(['tw_a']))
    }
  })

  it('4279 只有一層的圖不夠換層：換另一張同類的圖（fits 含這個類型），相鄰的階段不同圖；每個階段都用得到的圖', () => {
    for (const scale of ['small', 'medium', 'large'] as const) {
      const all = traces([mapOf('tw_a', 1), mapOf('tw_b', 1)], scale)
      for (const t of all) {
        const st = meatOf(t)
        expect(st.length).toBe(scale === 'small' ? 3 : scale === 'medium' ? 4 : 5)
        expect(clashes(st), `${scale}：${st.map(key).join(' → ')}`).toBe(0)
      }
      // 兩張圖都會被用到（不是永遠第一張）
      expect(new Set(all.flatMap((t) => meatOf(t).map((m) => m.map)))).toEqual(new Set(['tw_a', 'tw_b']))
    }
  })

  it('4279 兩層的圖加一張單層的圖：先換層（同一張圖裡 1、2 層輪著用），換層排不開才換圖；每一個階段都有入口、崗、（最後一個）目標', () => {
    for (const t of traces([mapOf('tw_a', 2), mapOf('tw_b', 1)], 'medium')) {
      const st = meatOf(t)
      expect(clashes(st)).toBe(0)
      for (const m of st) {
        expect(m.entries.every((e) => e === 'E1')).toBe(true)
        expect(m.post).toBe('G1')
      }
      expect(st[st.length - 1]!.goal).toBe('T1')
    }
  })

  it('4279 最後一個階段要有目標標記：只有第 2 層有 T 的圖，最後一個階段不會落在沒有 T 的第 1 層，換別張有 T 的圖', () => {
    for (const t of traces([mapOf('tw_a', 2, 1), mapOf('tw_b', 1)], 'small', 60)) {
      expect(t.offer).not.toBeNull()
      const st = meatOf(t)
      const last = st[st.length - 1]!
      expect(clashes(st)).toBe(0)
      expect(last.goal).toBe('T1')
      expect(last.sheet).not.toBe('tw_a_l1')
    }
  })

  it('4279 地圖的層數夠、本來就沒有撞：生成的結果沒變（三層圖、小型：第 1、2、3 層）', () => {
    for (const t of traces([mapOf('tw_a', 3)], 'small')) expect(meatOf(t).map((m) => m.sheet)).toEqual(['tw_a_l1', 'tw_a_l2', 'tw_a_l3'])
  })

  it('4279 同類的圖只有這一張單層的：換不了，退回原來的圖與層（不報錯、不丟例外）；崗與入口照 0hf 的辦法換', () => {
    for (const t of traces([mapOf('tw_a', 1)], 'medium', 10)) {
      expect(t.offer).not.toBeNull()
      expect(t.tries.every((x) => x === null)).toBe(true)
      const st = meatOf(t)
      expect(new Set(st.map(key))).toEqual(new Set(['tw_a/tw_a_l1']))
    }
  })

  it('4279 同一個種子永遠同一個結果（換圖換層用的亂數是另外一顆，和別的抽籤互不影響）', () => {
    const maps = [mapOf('tw_a', 2), mapOf('tw_b', 1), mapOf('tw_c', 1)]
    const a = traces(maps, 'large', 20)
    const b = traces(maps, 'large', 20)
    expect(a.map((t) => t.offer?.commission)).toEqual(b.map((t) => t.offer?.commission))
  })
})
