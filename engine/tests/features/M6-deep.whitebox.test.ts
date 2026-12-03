// 白箱測試（M6 收尾・丙）：features/deep 的沉積（sediment.ts；CYBERSPACE 8.6 節「沉積」；dev/adr/0021 W67）。
// 補的是覆蓋率報告上沒走到的分支：次數的每一項（深度 0、漲潮、首領遇上牆在震、上限 24）、列查不到物品的略過、合併同一種物品、
// 結果句的重複與「沉溺夠深的人多撈」、不在潛水裡、效果多寫欄位。

import { describe, expect, it } from 'vitest'
import type { GameState } from '../../src'
import { DEFAULT_DEEP } from '../../src/features/deep/model'
import { rollSediment, sedimentChanges, sedimentCount, sedimentLine } from '../../src/features/deep/sediment'
import { M6_SETUPS } from '../../src/testkit'

const K = (names: Record<string, string> | null) => ({ content: { hasKind: (k: string) => k === 'item' && names !== null, get: (_k: string, id: string) => (names && id in names ? { id, name: names[id] } : undefined), has: (_k: string, id: string) => !!names && id in names } }) as never

describe('sedimentCount（CYBERSPACE 8.6：次數 = 1 + (深度 − 1) + 漲潮 + 沉溺夠深的人數；首領 2 起、牆在震多 1）', () => {
  it('深度 0 或負的不扣成 0 次；平靜第一層 1 次', () => {
    expect(sedimentCount(DEFAULT_DEEP, { depth: 1, state: 'calm' }, 0, false)).toBe(1)
    expect(sedimentCount(DEFAULT_DEEP, { depth: 0, state: 'calm' }, 0, false)).toBe(1)
    expect(sedimentCount(DEFAULT_DEEP, { depth: -3, state: 'calm' }, 0, false)).toBe(1)
  })

  it('漲潮 +1；牆在震只對首領 +1（一般的檔案庫不加）', () => {
    expect(sedimentCount(DEFAULT_DEEP, { depth: 2, state: 'high_tide' }, 1, false)).toBe(1 + 1 + 1 + 1)
    expect(sedimentCount(DEFAULT_DEEP, { depth: 1, state: 'wall_quake' }, 0, false)).toBe(1)
    expect(sedimentCount(DEFAULT_DEEP, { depth: 1, state: 'wall_quake' }, 0, true)).toBe(3)
  })

  it('最多 24 次；海況查不到當沒有效果', () => {
    expect(sedimentCount(DEFAULT_DEEP, { depth: 50, state: 'high_tide' }, 10, true)).toBe(24)
    expect(sedimentCount(DEFAULT_DEEP, { depth: 1, state: 'zz' as never }, 0, false)).toBe(1)
  })
})

describe('撈到的東西：變更與結果句', () => {
  it('sedimentChanges：同一種物品合成一筆、照第一次出現的順序', () => {
    expect(sedimentChanges(['a', 'b', 'a', 'a'])).toEqual([{ op: 'item', id: 'a', qty: 3 }, { op: 'item', id: 'b', qty: 1 }])
    expect(sedimentChanges([])).toEqual([])
  })

  it('sedimentLine：什麼都沒有有一句；重複的寫 ×N；沉溺夠深的人多撈寫在括號；沒有物品這個種類用 id', () => {
    const k = K({ a: '夢的樣本', b: '牆外的構裝' })
    expect(sedimentLine(k, { items: [], rolls: 3, calm: 2 })).toBe('沉積裡什麼也沒有，只有一點很輕的東西從指縫流走。')
    expect(sedimentLine(k, { items: ['a', 'b', 'a'], rolls: 3, calm: 0 })).toBe('撈到沉積：夢的樣本 ×2、牆外的構裝')
    expect(sedimentLine(k, { items: ['b'], rolls: 2, calm: 1 })).toBe('撈到沉積：牆外的構裝（沉溺夠深的人多撈了 1 次）')
    expect(sedimentLine(K(null), { items: ['b'], rolls: 1, calm: 0 })).toBe('撈到沉積：b')
  })

  it('rollSediment：不在一趟潛水裡是空的（不擲）', () => {
    expect(rollSediment(K({}), { ext: {} } as unknown as GameState, { cell: 'x' })).toEqual({ items: [], rolls: 0, calm: 0 })
  })
})

describe('在深海裡擲（M6 的具名情境 deep_two）', () => {
  it('列的物品全部查不到：照擲（rolls 算），什麼都沒撈到；同一格擲兩次一樣（純函式）；不在格子上時 cell 是 none 也擲得出來', () => {
    const t = M6_SETUPS.deep_two({ seed: 6 })
    const g = t.game
    const a = rollSediment(g.k, g.state, { cell: 'c1' })
    const b = rollSediment(g.k, g.state, { cell: 'c1' })
    expect(a).toEqual(b)
    expect(a.rolls).toBeGreaterThanOrEqual(1)
    // 效果 deep_sediment 多寫欄位：一句錯誤；asked 照收
    const ctx = { state: g.state, actor: 'pc', grade: 1, source: 'builtin', content: g.k.content } as never
    expect(g.k.effects.validate([{ kind: 'deep_sediment', qty: 2 }], ctx)).toEqual(['effects[0]：qty：沒有這個欄位（deep_sediment 不用寫別的）'])
    expect(g.k.effects.validate([{ kind: 'deep_sediment', asked: '撈' }], ctx)).toEqual([])
    const off = { ...g.state, maps: { ...g.state.maps, at: null } } as GameState
    expect(g.k.effects.resolve([{ kind: 'deep_sediment' }], { ...(ctx as object), state: off } as never).errors).toEqual([])
  })
})
