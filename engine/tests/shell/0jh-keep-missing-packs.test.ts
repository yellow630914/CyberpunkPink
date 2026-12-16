// 0jh：讀檔時存檔記的、現在找不到的世界包記錄原樣留著（dev/work/0jh.md；dev/adr/0121；DATA 15.5）。
// 只改記錄方式：包照原樣套、照原樣記，不檢查、不過濾（最高準則）。內容用測試自帶的最小假資料（一個內容種類）。

import { describe, expect, it } from 'vitest'
import type { ContentPack, Feature, GameState } from '../../src'
import { Game, packsAfterLoad, unpackSave } from '../../src'
import { makePack } from '../../src/testkit'

const OWNER = 'pack_0jh'
const KINDS: Feature = {
  id: OWNER,
  install(k) {
    k.content.defineKind({ kind: 't_item', owner: OWNER, validate: (e) => (typeof e.name === 'string' && e.name.trim() ? [] : ['name 要是不空的文字']) })
  },
}
const base = (): ContentPack => ({ id: 'core', content: { t_item: [{ id: 'it_base', name: '基' }] } })
/** 每個包帶一筆自己的物品（it_<id>），看得出有沒有套上 */
const p = (id: string, version = 1) => makePack('player', { t_item: [{ id: `it_${id}`, name: id }] }, { id, version })
const game = (packs: unknown[]): Game => new Game({ features: [KINDS], content: [base()], packs })
const noop = { kind: 'system' as const, action: 'test.noop', location: {}, party: [], timeline: [], changes: [], outcome: { result: 'ok', summary: '測試。' } }
const savedPacks = (raw: string): GameState['packs'] => {
  const r = unpackSave(raw)
  if (!r.ok) throw new Error(r.error)
  return r.file.state.packs
}

describe('不變式 3641：packsAfterLoad（讀檔之後記哪些包）', () => {
  it('照存檔的順序；現在套上的記現在的版本，找不到的原樣留在原位；現在套上、存檔沒記的照疊的順序接在後面', () => {
    expect(packsAfterLoad(
      [{ id: 'a', version: 1 }, { id: 'b', version: 2 }, { id: 'c', version: 1 }],
      [{ id: 'c', version: 1 }, { id: 'd', version: 5 }, { id: 'b', version: 3 }],
    )).toEqual([{ id: 'a', version: 1 }, { id: 'b', version: 3 }, { id: 'c', version: 1 }, { id: 'd', version: 5 }])
  })

  it('存檔沒記、現在也沒套：空的；全都找不到：存檔記的原樣；同一個 id 只留第一筆；不改傳進來的', () => {
    expect(packsAfterLoad(undefined, [])).toEqual([])
    expect(packsAfterLoad([], [{ id: 'x', version: 1 }])).toEqual([{ id: 'x', version: 1 }])
    const saved = [{ id: 'gone', version: 4 }, { id: 'gone', version: 9 }]
    const now = [{ id: 'gone', version: 4 }]
    expect(packsAfterLoad(saved, [])).toEqual([{ id: 'gone', version: 4 }])
    const out = packsAfterLoad(saved, now)
    expect(out).toEqual([{ id: 'gone', version: 4 }])
    expect(out[0]).not.toBe(now[0])
    expect(saved).toEqual([{ id: 'gone', version: 4 }, { id: 'gone', version: 9 }])
  })
})

describe('不變式 3642：讀檔留著找不到的包，再存還記得；匯回來再讀套得回去', () => {
  it('用 a、b 開局 → 只有 b 時讀檔：state.packs 是 [a, b]（a 在原位），Game.packs 與載入報告只有 b；再存還有 a；之後有 a 時讀那份存檔，a 套上、沒有提醒', () => {
    const first = game([p('a'), p('b', 2)])
    first.newGame({ seed: 1 })
    const raw = first.save()
    expect(savedPacks(raw)).toEqual([{ id: 'a', version: 1 }, { id: 'b', version: 2 }])

    // 玩家刪了 a
    const noA = game([p('b', 2)])
    expect(noA.load(raw)).toBeNull()
    expect(noA.loadReport.save).toEqual({ missing: [{ id: 'a', version: 1 }], changed: [] })
    expect(noA.state.packs).toEqual([{ id: 'a', version: 1 }, { id: 'b', version: 2 }])
    // 「現在套上哪些包」不看 state.packs：Game.packs 與載入報告都沒有 a，內容也沒有 a 的
    expect(noA.packs).toEqual([{ id: 'b', version: 2 }])
    expect(noA.loadReport.packs.map((r) => r.id)).toEqual(['core', 'b'])
    expect(noA.k.content.has('t_item', 'it_a')).toBe(false)
    noA.commit(noop)
    const again = noA.save()
    expect(savedPacks(again)).toEqual([{ id: 'a', version: 1 }, { id: 'b', version: 2 }])

    // 再讀一次（a 還是不在）：照舊提醒一次，記錄不變
    const stillNoA = game([p('b', 2)])
    expect(stillNoA.load(again)).toBeNull()
    expect(stillNoA.loadReport.save).toEqual({ missing: [{ id: 'a', version: 1 }], changed: [] })
    expect(stillNoA.state.packs).toEqual([{ id: 'a', version: 1 }, { id: 'b', version: 2 }])

    // 玩家把 a 匯回來（照存檔記的順序疊）：讀檔套得上、沒有提醒
    const back = game([p('a'), p('b', 2)])
    expect(back.load(again)).toBeNull()
    expect(back.loadReport.save).toEqual({ missing: [], changed: [] })
    expect(back.k.content.has('t_item', 'it_a')).toBe(true)
    expect(back.state.packs).toEqual([{ id: 'a', version: 1 }, { id: 'b', version: 2 }])
    expect(back.packs).toEqual(back.state.packs)
  })

  it('現在一個包都沒有時讀檔：存檔記的包全部留著（欄位還在）；存檔沒記、現在也沒有：沒有這個欄位', () => {
    const first = game([p('a', 3)])
    first.newGame({ seed: 2 })
    const raw = first.save()
    const none = game([])
    expect(none.load(raw)).toBeNull()
    expect(none.state.packs).toEqual([{ id: 'a', version: 3 }])
    expect(none.packs).toEqual([])
    expect(savedPacks(none.save())).toEqual([{ id: 'a', version: 3 }])

    const plain = game([])
    plain.newGame({ seed: 3 })
    const rawPlain = plain.save()
    expect('packs' in (JSON.parse(rawPlain) as { state: object }).state).toBe(false)
    const other = game([])
    expect(other.load(rawPlain)).toBeNull()
    expect('packs' in other.state).toBe(false)
  })

  it('順序：存檔記 a、b、c，現在疊 d、b：記成 a、b、c、d（找不到的留在原位，存檔沒記的 d 接在後面）；版本不同的照舊記現在的版本', () => {
    const first = game([p('a'), p('b'), p('c')])
    first.newGame({ seed: 4 })
    const raw = first.save()
    const g = game([p('d'), p('b', 7)])
    expect(g.load(raw)).toBeNull()
    expect(g.loadReport.save).toEqual({ missing: [{ id: 'a', version: 1 }, { id: 'c', version: 1 }], changed: [{ id: 'b', from: 1, to: 7 }] })
    expect(g.state.packs).toEqual([{ id: 'a', version: 1 }, { id: 'b', version: 7 }, { id: 'c', version: 1 }, { id: 'd', version: 1 }])
    expect(g.packs).toEqual([{ id: 'd', version: 1 }, { id: 'b', version: 7 }])
  })

  it('存檔記的包有給、但整包沒套上（每一筆都被剔除）：當成找不到，記錄留著原本的版本', () => {
    const first = game([p('a', 2)])
    first.newGame({ seed: 5 })
    const raw = first.save()
    const broken = makePack('player', { t_item: [{ id: 'it_a', name: '' }] }, { id: 'a', version: 3 })
    const g = game([broken])
    expect(g.loadReport.packs.find((r) => r.id === 'a')!.status).toBe('rejected')
    expect(g.load(raw)).toBeNull()
    expect(g.loadReport.save).toEqual({ missing: [{ id: 'a', version: 2 }], changed: [] })
    expect(g.state.packs).toEqual([{ id: 'a', version: 2 }])
    expect(g.packs).toEqual([])
  })
})

describe('不變式 3643：換包（setPacks）只記現在套上的；回到快照不動記錄', () => {
  it('讀檔留著 a 之後換包：state.packs 只剩這次套上的；比對照舊拿換之前的記錄比', () => {
    const first = game([p('a'), p('b')])
    first.newGame({ seed: 6 })
    const raw = first.save()
    const g = game([p('b')])
    expect(g.load(raw)).toBeNull()
    expect(g.state.packs).toEqual([{ id: 'a', version: 1 }, { id: 'b', version: 1 }])
    expect(g.setPacks([p('b'), p('e')])).toBeNull()
    expect(g.state.packs).toEqual([{ id: 'b', version: 1 }, { id: 'e', version: 1 }])
    expect(g.packs).toEqual(g.state.packs)
    expect(g.loadReport.save).toEqual({ missing: [{ id: 'a', version: 1 }], changed: [] })
    // 換回沒有玩家的包：欄位拿掉（和以前一樣）
    expect(g.setPacks([])).toBeNull()
    expect('packs' in g.state).toBe(false)
  })

  it('換包之後撤退到換包之前留的快照：state.packs 還是換包之後的（不退回快照那一刻），和 Game.packs 一致', () => {
    const g = game([p('p1')])
    g.newGame({ seed: 7 })
    const snap = g.save('snapshot')
    g.commit(noop)
    expect(g.setPacks([p('p2', 4)])).toBeNull()
    expect(g.state.packs).toEqual([{ id: 'p2', version: 4 }])
    expect(g.rewind(snap, { summary: '回到那一刻。' })).toBeNull()
    expect(g.state.packs).toEqual([{ id: 'p2', version: 4 }])
    expect(g.packs).toEqual(g.state.packs)
    // 換成不疊包之後撤退：欄位照舊沒有
    const h = game([p('p1')])
    h.newGame({ seed: 8 })
    const snap2 = h.save('snapshot')
    h.commit(noop)
    expect(h.setPacks([])).toBeNull()
    expect(h.rewind(snap2, { summary: '回到那一刻。' })).toBeNull()
    expect('packs' in h.state).toBe(false)
  })
})
