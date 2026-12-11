// 白箱測試（M6 收尾・丙）：features/colony（群落與渡口；dev/work/M6-colony.md、M6-wall-colony.md；CYBERSPACE 8.7、8.8 節；DATA net_site 的 colony 欄位）。
// 補的是覆蓋率報告上沒走到的分支：colony 欄位每一處壞掉、存檔裡壞掉的 visit、同一份草稿裡最後寫的 visit、戰鬥中的每一個「現在不行」。純函式（假的狀態）。

import { describe, expect, it } from 'vitest'
import type { GameState } from '../../src'
import { colonyChange, colonyDefProblems, readColony, visitAfter } from '../../src/features/colony/model'
import { diveBlock, restBlock, stallBlock, unplugBlock } from '../../src/features/colony/ferry'

type Rec = Record<string, unknown>

describe('colonyDefProblems（DATA net_site 的 colony：四軸的群落或渡口）', () => {
  it('對照：群落與渡口寫對的沒有問題', () => {
    expect(colonyDefProblems({ axis: 'relation', name: '門町', map: 'sm_col', doors: [{ cell: 'D1', zone: 'welcome' }], residents: [{ cell: 'R1', rogue: 'rg_a' }] })).toEqual([])
    expect(colonyDefProblems({ wall: true, name: '渡口', map: 'sm_ferry' })).toEqual([])
    expect(colonyDefProblems({ deep: true, name: '無燈海', map: 'sm_abyss', residents: [{ cell: 'R1', rogue: 'rg_a' }] })).toEqual([])   // 0ct
  })

  const cases: Array<[string, unknown, string]> = [
    ['不是物件', 'x', 'colony 要是 { axis, name, map, doors?, residents? }、渡口的 { wall: true, name, map } 或無燈海的 { deep: true, name, map, residents? }'],
    // 0ct：無燈海（deep: true）
    ['deep 寫 false（也沒寫 axis）', { deep: false, name: 'n', map: 'm' }, 'colony.deep 只能寫 true（無燈海）|colony.axis 要是'],
    ['wall 與 deep 都寫', { wall: true, deep: true, name: 'n', map: 'm' }, 'colony.wall 與 colony.deep 只能寫一個'],
    ['無燈海寫了 axis、doors', { deep: true, name: 'n', map: 'm', axis: 'relation', doors: [] }, '無燈海（colony.deep）不寫 axis|無燈海（colony.deep）不寫 doors'],
    ['無燈海不認得的欄位', { deep: true, name: 'n', map: 'm', size: 3 }, 'colony.size 不是這個欄位（deep、name、map、residents）'],
    ['wall 寫 false（也沒寫 axis）', { wall: false, name: 'n', map: 'm' }, 'colony.wall 只能寫 true（渡口）|colony.axis 要是'],
    ['渡口寫了 axis、doors、residents', { wall: true, name: 'n', map: 'm', axis: 'relation', doors: [], residents: [] }, '渡口（colony.wall）不寫 axis|渡口（colony.wall）不寫 doors|渡口（colony.wall）不寫 residents'],
    ['沒有名字與地圖', { axis: 'relation' }, 'colony.name 要是群落的名字|colony.map 要是地圖的 id（special_map）'],
    ['doors 不是陣列', { axis: 'relation', name: 'n', map: 'm', doors: {} }, 'colony.doors 要是 { cell, zone } 的陣列'],
    ['doors 多了一個鍵', { axis: 'relation', name: 'n', map: 'm', doors: [{ cell: 'D1', zone: 'ZONE', note: 'x' }] }, 'colony.doors[0].note 不是這個欄位（cell、zone）'],
    ['residents 不是陣列', { axis: 'relation', name: 'n', map: 'm', residents: 'rg_a' }, 'colony.residents 要是 { cell, rogue } 的陣列'],
    ['residents 的一筆缺 rogue；另一筆多了鍵', { axis: 'relation', name: 'n', map: 'm', residents: [{ cell: 'R1' }, { cell: 'R2', rogue: 'rg', mood: 1 }] }, 'colony.residents[0] 要是 { cell: 標記的 id, rogue: 流竄 AI 的 id }|colony.residents[1].mood 不是這個欄位（cell、rogue）'],
    ['不認得的欄位（群落與渡口各一）', { axis: 'relation', name: 'n', map: 'm', size: 3 }, 'colony.size 不是這個欄位（axis、name、map、doors、residents）'],
    ['渡口不認得的欄位', { wall: true, name: 'n', map: 'm', size: 3 }, 'colony.size 不是這個欄位（wall、name、map）'],
  ]
  for (const [name, raw, want] of cases) {
    it(name, () => {
      // doors 的 zone 要用真的區名：ZONE 換成 welcome（四種之一）
      const p = colonyDefProblems(JSON.parse(JSON.stringify(raw).replace('"ZONE"', '"welcome"')))
      const lines = want.split('|')
      expect(p.length, JSON.stringify(p)).toBe(lines.length)
      lines.forEach((w, i) => expect(p[i]!.startsWith(w), p[i]).toBe(true))
    })
  }
})

describe('存檔裡的 colony（readColony、colonyChange、visitAfter）', () => {
  const visit = (more: Rec = {}): Rec => ({ id: 'v1', site: 'ns_col', map: 'm1', axis: 'relation', origin: { by: 'deep' }, ...more })

  it('壞的 visit 整個不讀（沒有 axis 也不是渡口、origin 沒有 by）；seq 是負的當 0', () => {
    expect(readColony({ ext: { colony: { seq: -1, visit: visit({ axis: 'zz' }) } } })).toEqual({ seq: 0 })
    expect(readColony({ ext: { colony: { seq: 2, visit: visit({ origin: {} }) } } })).toEqual({ seq: 2 })
    expect(readColony({ ext: { colony: 'x' } })).toEqual({ seq: 0 })
  })

  it('visit 裡壞的欄位各自拿掉：since 負的當 0、ais 只留字串、from 與 out 的位置要合法、go 要有 fixed；origin 的 ref 與 ext 照留', () => {
    const v = readColony({ ext: { colony: { seq: 1, visit: visit({
      since: -5, ais: ['rg_a', 3, ''], slept: 'yes', from: { map: 'm', sheet: 's', x: -1, y: 0 }, go: { fixed: '' },
      out: { at: { map: 'm', sheet: 's', x: 1, y: 2 }, fixed: 3 }, origin: { by: 'deep', ref: 'r', ext: { a: 1 } },
    }) } } }).visit!
    expect(v.since).toBe(0)
    expect(v.ais).toEqual(['rg_a'])
    expect(v.slept).toBeUndefined()
    expect(v.from).toBeUndefined()
    expect(v.go).toBeUndefined()
    expect(v.out).toEqual({ at: { map: 'm', sheet: 's', x: 1, y: 2 } })
    expect(v.origin).toEqual({ by: 'deep', ref: 'r', ext: { a: 1 } })
  })

  it('渡口的 visit：沒有 axis、wall: true 照讀', () => {
    expect(readColony({ ext: { colony: { seq: 1, visit: visit({ axis: undefined, wall: true, unplugFailed: true }) } } }).visit).toMatchObject({ wall: true, unplugFailed: true })
  })

  it('colonyChange：沒有 visit 而且沒開過是清掉（null）；visitAfter 取同一份草稿最後寫的，沒有寫過用現在的', () => {
    expect(colonyChange({ seq: 0 })).toEqual({ op: 'ext', key: 'colony', value: null })
    expect(colonyChange({ seq: 3 }).value).toEqual({ seq: 3 })
    const state = { ext: { colony: { seq: 1 } } } as unknown as GameState
    expect(visitAfter(state, [])).toEqual({ seq: 1 })
    expect(visitAfter(state, [{ op: 'ext', key: 'colony', value: { seq: 4 } }, { op: 'ext', key: 'other', value: 1 }, { op: 'ext', key: 'colony', value: { seq: 5 } }] as never)).toEqual({ seq: 5 })
  })
})

describe('渡口的「現在不行」（M6-wall-colony）：戰鬥中', () => {
  const fighting = { ext: {}, battle: { id: 'b1' } } as unknown as GameState
  const BUSY = '正在戰鬥，先把這一場打完。'
  const k = { activity: { get: () => ({}) }, content: { hasKind: () => false } } as never
  it('睡一覺、看攤子、潛入深海、拔線都回「正在戰鬥」', () => {
    expect(restBlock(fighting)).toBe(BUSY)
    expect(stallBlock(k, fighting, 'ns_ferry')).toBe(BUSY)
    expect(diveBlock(k, fighting)).toBe(BUSY)
    expect(unplugBlock(fighting)).toBe(BUSY)
  })

  it('睡過了先說睡過了（比戰鬥先）；拔線失敗過先看戰鬥', () => {
    const slept = { ext: { colony: { seq: 1, visit: { id: 'v', site: 's', map: 'm', wall: true, slept: true, origin: { by: 'deep' } } } }, battle: { id: 'b' } } as unknown as GameState
    expect(restBlock(slept)).not.toBe(BUSY)
    const failed = { ext: { colony: { seq: 1, visit: { id: 'v', site: 's', map: 'm', wall: true, unplugFailed: true, origin: { by: 'deep' } } } }, battle: { id: 'b' } } as unknown as GameState
    expect(unplugBlock(failed)).toBe(BUSY)
    expect(unplugBlock({ ...failed, battle: null } as GameState)).not.toBeNull()
  })
})
