// 驗收測試：dev/work/0ci-scale-reach-target.md 第三節（待修清單第 18 項，FIX-reach 問題 1）。不變式 2885。
//   委託生成（features/fixer/gen.ts）只挑走得通的組合：每個現實面的階段，分支的入口、保全崗、（決定性那一步的）目標都在同一片走得到的地方。
//   走法和載入時的可達性警告（reach.ts）同一套：上鎖的門算過得去（憑證、撬鎖、破門、接管），連接格換圖，其餘不能走的格當牆。
//   封住的入口、崗、目標不挑；一張圖每個階段都至少要有一組走得通的才放進籤筒；fits 的圖全部走不通時，這一次不成立、給一句讀得懂的原因
//   （重抽別的類型或少給一件，不卡死）。玩家匯入的圖照收、不改，只是生成時不挑走不通的組合（最高準則：這不是審核）。
//   每個入口都走得到每個崗與目標的圖，生成的結果和以前一模一樣（亂數用法不變）。
// 規格：COMMISSIONS 第 9 節；COMMISSION_MAPS 第 1 節；dev/adr/0076、0090（草稿）。
// 內容用示意世界（testkit 的 testWorld）加測試自己畫的幾張小圖，不讀 engine/data 與正式包。
// 跑法：npx vitest run tests/features/0ci-gen-reach.test.ts

import { describe, expect, it } from 'vitest'
import type { FixerEntry, GenTrace } from '../../src/features/fixer'
import { generateTrace, offersFor } from '../../src/features/fixer'
import { makeWorldGame, testWorld } from '../../src/testkit'

type Rec = Record<string, any>

/** 一張圖：版面照字串，標記寫在 cells（id、at、mark），兩個遭遇點 !1、!2（版面上的 1、2）。 */
function mapOf(id: string, layout: string[], marks: Array<[string, number, number]>, spots: Array<[number, number]>): Rec {
  const size = [layout[0]!.length, layout.length]
  return {
    id, name: `測試圖 ${id}`, kind: 'room', size, fits: ['t_tw_hit'],
    sheets: [{
      id: 'main', name: `${id} 的主廳`, size, layout,
      cells: marks.map(([mid, x, y]) => ({ id: mid, at: [x, y], mark: mid.replace(/\d+$/, ''), name: `標記 ${mid}` })),
      spots: spots.map(([x, y], i) => ({ id: `!${i + 1}`, at: [x, y], cover: i === 0 ? 'dense' : 'medium' })),
    }],
  }
}

// 注意：核心載入時（core/grid/model.ts 的 sheetProblems）要求每一格地板都從「某個」入口或連接格走得到，崗與目標不會整個封死；
// 會卡住的是入口被封在口袋裡（口袋自己從那個入口走得到，所以載入照收）。所以「全部走不通」只會出現在崗與目標要靠別張圖的連接格才進得去的圖。

/** 東門 E3 被牆封在右邊的口袋裡（口袋裡沒有崗與目標）；北門 E1、西門 E2 走得到崗 G1 與目標 T1。 */
const PARTIAL = mapOf('tw_partial', ['####E####', '#..1G..##', 'E...T.#.E', '#..2..#.#', '###X#####'],
  [['E1', 4, 0], ['E2', 0, 2], ['E3', 8, 2], ['G1', 4, 1], ['T1', 4, 2], ['X1', 3, 4]], [[3, 1], [3, 3]])
/** 中間一道牆隔成兩半，各有自己的入口、崗、目標：同一個階段不能混兩邊的。 */
const SPLIT = mapOf('tw_split', ['#########', 'E.1G#G..E', '#..T#.T2#', '#...#...#', '#########'],
  [['E1', 0, 1], ['E2', 8, 1], ['G1', 3, 1], ['G2', 5, 1], ['T1', 3, 2], ['T2', 6, 2]], [[2, 1], [7, 2]])
/**
 * 第一張圖頁（main）的入口 E1 封在左邊的小間；右邊的大廳（崗 G1、目標 T1）只有從樓上（up）的樓梯下來才進得去。
 * 載入照收（大廳從連接格走得到），但第一個現實面的階段用 main：從它的入口走不到崗。第二張以後用 up（走得通）。
 */
const SEALED: Rec = {
  id: 'tw_sealed', name: '測試圖 tw_sealed', kind: 'room', size: [9, 4], fits: ['t_tw_hit'],
  sheets: [
    {
      id: 'main', name: '封住的小間與大廳', size: [9, 4], layout: ['#########', '#E.#..G.#', '#..#1.T2#', '#########'],
      cells: [{ id: 'E1', at: [1, 1], mark: 'E', name: '小間的門' }, { id: 'G1', at: [6, 1], mark: 'G', name: '守衛的位置' }, { id: 'T1', at: [6, 2], mark: 'T', name: '目標' }],
      spots: [{ id: '!1', at: [4, 2], cover: 'dense' }, { id: '!2', at: [7, 2], cover: 'medium' }],
      links: [{ at: [[4, 1]], to: 'up' }],
    },
    {
      id: 'up', name: '樓上', size: [9, 4], layout: ['#########', '#..E.G..#', '#.3.T.4.#', '#########'],
      cells: [{ id: 'E1', at: [3, 1], mark: 'E', name: '樓上的門' }, { id: 'G1', at: [5, 1], mark: 'G', name: '樓上的崗' }, { id: 'T1', at: [4, 2], mark: 'T', name: '樓上的目標' }],
      spots: [{ id: '!3', at: [2, 2], cover: 'dense' }, { id: '!4', at: [6, 2], cover: 'medium' }],
      links: [{ at: [[1, 1]], to: 'main', land: [5, 1] }],
    },
  ],
}
/** 隔牆是上鎖的門：憑證、撬鎖、破門、接管都過得去，算走得通。 */
const LOCKED = mapOf('tw_locked', ['#########', 'E.1.%G..#', '#..2%.T.#', '#########'],
  [['E1', 0, 1], ['G1', 5, 1], ['T1', 6, 2]], [[2, 1], [3, 2]])

/** 示意世界：原本 fits t_tw_hit 的 tw_room 拿掉 fits，換成這幾張。 */
function world(maps: Rec[], o: { office?: boolean } = {}) {
  const pack = testWorld() as unknown as { content: Record<string, Rec[]> }
  for (const m of pack.content.special_map!) {
    if (m.id === 'tw_room') m.fits = []
    if (o.office && m.id === 'tw_office') m.fits = ['t_tw_hit']
  }
  pack.content.special_map!.push(...maps)
  const g = makeWorldGame({ world: pack as never }).game
  const fixer = g.k.content.get<FixerEntry>('fixer', 'fx_tw_broker')!
  return { g, fixer }
}

const traces = (maps: Rec[], n = 30, o: { office?: boolean } = {}): GenTrace[] => {
  const { g, fixer } = world(maps, o)
  return Array.from({ length: n }, (_, i) => generateTrace(g.k, g.state, { fixer, seed: `ci/${i}` }))
}
/** 一件委託每個現實面的階段：圖、崗、分支的入口、目標。 */
function meatStages(t: GenTrace): Array<{ map: string; post: string; entries: string[]; goal?: string }> {
  return (t.offer?.commission.stages ?? []).flatMap((s) => {
    const m = (s.faces as Rec).meat as Rec | undefined
    return m ? [{ map: m.map, post: m.post, entries: (m.branches as Rec[]).map((b) => b.entry).filter((x) => x !== undefined), ...(m.goal?.at ? { goal: m.goal.at } : {}) }] : []
  })
}

describe('委託生成只挑走得通的入口、崗、目標', () => {
  it('部分封住的圖：封在口袋裡的入口 E3 一次都不挑；崗是 G1、目標是 T1', () => {
    const all = traces([PARTIAL])
    expect(all.every((t) => t.offer)).toBe(true)
    for (const t of all) {
      for (const st of meatStages(t)) {
        expect(st.map).toBe('tw_partial')
        expect(st.post).toBe('G1')
        for (const e of st.entries) expect(['E1', 'E2']).toContain(e)
        if (st.goal) expect(st.goal).toBe('T1')
      }
    }
  })

  it('隔成兩半的圖：同一個階段的入口、崗、目標都在同一邊；兩邊都會被用到', () => {
    const half = (id: string): 'L' | 'R' => (['E1', 'G1', 'T1'].includes(id) ? 'L' : 'R')
    const seen = new Set<string>()
    for (const t of traces([SPLIT], 40)) {
      expect(t.offer).not.toBeNull()
      for (const st of meatStages(t)) {
        const side = half(st.post)
        seen.add(side)
        for (const e of st.entries) expect(half(e), `${st.post} 與入口 ${e}`).toBe(side)
        if (st.goal) expect(half(st.goal), `${st.post} 與目標 ${st.goal}`).toBe(side)
      }
    }
    expect([...seen].sort()).toEqual(['L', 'R'])
  })

  it('上鎖的門算走得通（和載入時的警告同一套）：照常放這張圖', () => {
    const all = traces([LOCKED], 10)
    expect(all.every((t) => t.offer && meatStages(t).every((s) => s.map === 'tw_locked' && s.post === 'G1'))).toBe(true)
  })

  it('圖都照收（不是審核）；封死的圖和走得通的圖都 fits：一律挑走得通的那一張', () => {
    const { g } = world([PARTIAL, SPLIT, SEALED, LOCKED])
    expect(g.k.content.list('special_map').map((m) => m.id)).toEqual(expect.arrayContaining(['tw_partial', 'tw_split', 'tw_sealed', 'tw_locked']))
    for (const t of traces([SEALED, LOCKED], 20)) {
      expect(t.offer).not.toBeNull()
      for (const st of meatStages(t)) expect(st.map).toBe('tw_locked')
    }
  })

  it('fits 的圖全部走不通：這一件不成立，原因說得出是哪一張圖、走不到崗或目標；不丟例外', () => {
    const t = traces([SEALED], 1)[0]!
    expect(t.offer).toBeNull()
    const why = t.tries.filter((x): x is string => typeof x === 'string')
    expect(why.length).toBeGreaterThan(0)
    expect(why[0]).toContain('tw_sealed')
    expect(why[0]).toContain('走不到')
  })

  it('看板照常回答：全部走不通時那一天少給，不卡住', () => {
    const { g, fixer } = world([SEALED])
    expect(() => offersFor(g.k, g.state, fixer, 0)).not.toThrow()
    expect(offersFor(g.k, g.state, fixer, 0)).toEqual([])
  })

  it('每個入口都走得到每個崗與目標的圖（示意世界的辦公室）：生成的結果和以前一模一樣（亂數用法不變）', () => {
    const snap = traces([], 12, { office: true }).map((t) => meatStages(t).map((s) => [s.map, s.post, s.entries.join(','), s.goal ?? '-'].join('|')).join(' / '))
    // 改之前（0ci 開工時）的同一組種子生成的結果
    const before = [
      'tw_office|G1|E2,E3,E1|- / tw_office|G2|E2,E1,E3,E2,E1|- / tw_office|G1|E3,E2,E1,E3|T1',
      'tw_office|G1|E3,E2,E1|- / tw_office|G1|E3,E2,E1,E3,E2|- / tw_office|G1|E2,E3,E1,E2|T3',
      'tw_office|G1|E1,E2,E3,E1|- / tw_office|G1|E1,E3,E2,E1|- / tw_office|G1|E3,E2,E1,E3|T2',
      'tw_office|G2|E3,E2,E1|- / tw_office|G1|E1,E2,E3,E1|- / tw_office|G1|E1,E3,E2,E1,E3|T1',
      'tw_office|G1|E2,E1,E3,E2|- / tw_office|G1|E2,E3,E1,E2|- / tw_office|G2|E3,E1,E2,E3|T3',
      'tw_office|G1|E3,E1,E2|- / tw_office|G2|E3,E2,E1,E3|- / tw_office|G1|E1,E2,E3,E1,E2|T2',
      'tw_office|G2|E1,E3,E2|- / tw_office|G1|E3,E2,E1,E3|- / tw_office|G1|E3,E2,E1,E3,E2|T1',
      'tw_office|G2|E2,E3,E1,E2|- / tw_office|G1|E2,E1,E3,E2|- / tw_office|G1|E2,E3,E1,E2|T1',
      'tw_office|G2|E2,E1,E3,E2|- / tw_office|G2|E3,E1,E2,E3,E1|- / tw_office|G1|E1,E2,E3|T2',
      'tw_office|G2|E3,E1,E2|- / tw_office|G1|E3,E2,E1,E3,E2|- / tw_office|G2|E3,E1,E2,E3|T2',
      'tw_office|G2|E3,E2,E1|- / tw_office|G1|E3,E2,E1,E3|- / tw_office|G1|E2,E3,E1,E2,E3|T3',
      'tw_office|G1|E2,E1,E3|- / tw_office|G1|E1,E3,E2,E1,E3|- / tw_office|G2|E1,E2,E3,E1|T3',
    ]
    // 0ew-3 起生成先挑入口不在守衛視線裡的（洗牌的亂數用法不變，洗完把看得到的排後面、只留看不到的；SITES 12.5「被看到」）：
    // 示意辦公室的 E1（窗）在 G1 的正前方，被看到，所以入口只剩 E2、E3、照原來洗出的順序輪流用。崗、目標、洗牌順序都和以前一模一樣。
    // 期待值因此是「以前的結果拿掉 E1、剩下的照順序循環補滿」，不是重錄一份快照（重錄會把亂數用法有沒有變蓋掉）
    const SIGHTED = ['E1']
    const unseenCycle = (entries: string[]): string => {
      const order = [...new Set(entries)].filter((e) => !SIGHTED.includes(e))
      return entries.map((_, n) => order[n % order.length]).join(',')
    }
    const expected = before.map((row) => row.split(' / ').map((st) => {
      const [map, post, entries, goal] = st.split('|') as [string, string, string, string]
      return [map, post, unseenCycle(entries.split(',')), goal].join('|')
    }).join(' / '))
    // 0hf-0hk：同一張圖連著用兩段時，後一段的崗與第一個入口要和前一段不同（不再「沿用」前一段）。
    // 所以不能逐字比對：第一段、各段目標照舊一模一樣（亂數用法沒變），後面的段只要求「和前一段的崗不同、第一個入口不同」
    const cut = (row: string): string[][] => row.split(' / ').map((st) => st.split('|'))
    snap.forEach((row, n) => {
      const got = cut(row)
      const want = cut(expected[n]!)
      expect(got[0]).toEqual(want[0]) // 第一段完全不變
      got.forEach((st, i) => {
        expect(st[3]).toBe(want[i]![3]) // 目標不變
        if (i > 0) {
          expect(st[1]).not.toBe(got[i - 1]![1]) // 崗和前一段不同
          expect(st[2]!.split(',')[0]).not.toBe(got[i - 1]![2]!.split(',')[0]) // 第一個入口和前一段不同
        }
      })
    })
    // 沒有任何一個階段的入口是被看到的 E1
    for (const row of snap) expect(row).not.toMatch(/\bE1\b/)
  })
})
