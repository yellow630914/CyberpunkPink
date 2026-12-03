// 白箱測試（M6 收尾・丙）：features/sites 的載入檢查（要地 site、區域 area 的單筆格式）。
// 規格：DATA 第 15 節（site：floors、entries 的 from／land／requires／fight、guards、memory；area：entrance、light、refresh、encounters、traps、caches）；
// dev/work/M6-sites.md、M6-areas.md。照 DATA 的慣例：壞資料各弄壞一處，問題句要指得到是哪一個欄位。
// 補的是覆蓋率報告上沒走到的分支（model.ts 的 fromProblems、fightProblems、guards；areas.ts 的 recordProblems、trapProblems、cacheProblems）。純函式。

import { describe, expect, it } from 'vitest'
import type { Kernel } from '../../src'
import { siteProblems } from '../../src/features/sites/model'
import { areaProblems } from '../../src/features/sites/areas'

type Rec = Record<string, unknown>
const K = { conditions: { validate: (c: unknown, at: string) => (c && typeof c === 'object' && (c as Rec).kind === 'flag' ? [] : [`${at}：條件不對`]) } } as unknown as Pick<Kernel, 'conditions'>

const SITE: Rec = {
  id: 's_tower', name: '高塔', district: 'd_a', grade: 2, map: 'sm_tower',
  floors: [{ id: 'f1', name: '一樓' }, { id: 'f2', name: '二樓' }],
  entries: [{ id: 'front', name: '正門', from: { block: 'b_a', facility: 'door' }, land: { floor: 1, at: 'E1' } }],
}
const site = (patch: Rec): Rec => ({ ...structuredClone(SITE), ...patch })
const entry = (patch: Rec): Rec => site({ entries: [{ ...(SITE.entries as Rec[])[0], ...patch }] })

describe('siteProblems（DATA 第 15 節 site）每一處壞掉', () => {
  it('對照：寫對的沒有問題', () => {
    expect(siteProblems(K, SITE)).toEqual([])
    expect(siteProblems(K, entry({ from: { site: 's_other', floor: 'f2', at: 'T1' }, requires: [{ kind: 'flag', key: 'x' }], fight: { foes: [{ from: 'enemy_pick' }], faction: 'f_a', cover: { a: 1 } } }))).toEqual([])
  })

  const cases: Array<[string, Rec, string]> = [
    ['沒有 name、district、map，grade 6、owner 是數字', site({ name: '', district: 3, map: '', grade: 6, owner: 3 }), '要有 name|要有 district（區的 id）|grade 要是 1～5 的整數|owner 要是勢力的 id|要有 map（地圖的 id，special_map）'],
    ['floors 是空的', site({ floors: [] }), 'floors 要是樓層的陣列，至少一層'],
    ['floors 的一筆沒有 name；id 重複', site({ floors: [{ id: 'f1' }, { id: 'f1', name: '一樓' }] }), 'floors[0] 要是 { id（圖的 id）, name, access? }|floors 的 id 不能重複'],
    ['entries 是空的', site({ entries: [] }), 'entries 要是入口的陣列，至少一個'],
    ['entries 的一筆不是物件', site({ entries: ['front'] }), 'entries[0]：要是 { id, name, from, land, requires?, fight? }'],
    ['入口 id 重複', site({ entries: [(SITE.entries as Rec[])[0], (SITE.entries as Rec[])[0]] }), 'entries 的 id 不能重複'],
    ['入口沒有 id 與名字', entry({ id: '', name: 3 }), 'entries[0].id 要是入口的 id|entries[0].name 要是入口的名字'],
    ['from 不是物件', entry({ from: 'b_a' }), 'entries[0].from：要是 { block, facility }（街上的設施）或 { site, floor, at }（另一處要地的一層一格）'],
    ['from 是空的物件', entry({ from: {} }), 'entries[0].from：要是 { block, facility }（街上的設施）或 { site, floor, at }（另一處要地的一層一格）'],
    ['from 兩種寫在一起', entry({ from: { block: 'b_a', facility: 'door', site: 's_x' } }), 'entries[0].from：block、facility 與 site、floor、at 不能一起寫'],
    ['from 街上缺 facility', entry({ from: { block: 'b_a' } }), 'entries[0].from.facility 要是非空字串'],
    ['from 地道：floor 是 0、at 是空的', entry({ from: { site: 's_x', floor: 0, at: '' } }), 'entries[0].from.floor 要是樓層（整數第幾層或圖的 id）|entries[0].from.at 要是非空字串'],
    ['land 缺 at', entry({ land: { floor: 1 } }), 'entries[0].land 要是 { floor, at }（at 是那一層的 E 標記）'],
    ['requires 的一個條件不對（陣列）', entry({ requires: [{ kind: 'flag' }, { kind: 'zz' }] }), 'entries[0].requires[1]：條件不對'],
    ['fight 不是物件', entry({ fight: 'gang' }), 'entries[0].fight：要是 { foes, faction?, cover? }'],
    ['fight.foes 是空的', entry({ fight: { foes: [] } }), 'entries[0].fight.foes 要是敵人的陣列（每一筆 { from, ... }）'],
    ['fight.foes 的一筆沒有 from；faction 是數字；cover 是數字', entry({ fight: { foes: [{ grade: 1 }], faction: 3, cover: 3 } }), 'entries[0].fight.foes[0] 要是 { from, ... }|entries[0].fight.faction 要是勢力的 id|entries[0].fight.cover 要是遮蔽配置的名字或逐格的寫法'],
    ['guards 不是物件', site({ guards: [] }), 'guards 要是 { <圖的 id>: { <G 標記的 id>: { foes, faction? } } }'],
    ['guards 的一層不是物件', site({ guards: { f1: 3 } }), 'guards.f1 要是 { <G 標記的 id>: { foes, faction? } }'],
    ['guards 的一個崗哨不是物件', site({ guards: { f1: { G1: 'x' } } }), 'guards.f1.G1 要是 { foes, faction? }'],
    ['guards 的崗哨沒有 foes、faction 是空的', site({ guards: { f1: { G1: { faction: '' } } } }), 'guards.f1.G1.foes 要是敵人的陣列（每一筆 { from, ... }）|guards.f1.G1.faction 要是勢力的 id'],
    ['memory 有不是字串的', site({ memory: ['a', 3] }), 'memory 要是記憶旗標的名字（字串）的陣列'],
  ]
  for (const [name, e, want] of cases) {
    it(name, () => {
      expect(siteProblems(K, e)).toEqual(want.split('|'))
    })
  }
})

const AREA: Rec = {
  id: 'a_chute', name: '滑道', district: 'd_a', grade: 1, map: 'sm_chute', entrance: { block: 'b_a', facility: 'hatch' }, light: 'dark', refresh: { mode: 'leave' },
}
const area = (patch: Rec): Rec => ({ ...structuredClone(AREA), ...patch })

describe('areaProblems（DATA 第 15 節 area）每一處壞掉', () => {
  it('對照：寫對的沒有問題（traps 帶 check、caches 的 give 與 table）', () => {
    expect(areaProblems(K, AREA)).toEqual([])
    expect(areaProblems(K, area({
      refresh: { mode: 'days', days: 3 },
      encounters: { m1: { foes: [{ from: 'enemy_pick' }] } },
      traps: { p1: { name: '絆線', check: { attr: 'reflex', skill: 'athletics', dc: 12 }, fail: [], fight: 'm1' } },
      caches: { l1: { give: [] }, l2: { table: [{ weight: 1, give: [] }] } },
    }))).toEqual([])
  })

  const cases: Array<[string, Rec, string]> = [
    ['沒有 name、district、map，grade 0', area({ name: '', district: '', map: '', grade: 0 }), '要有 name|要有 district（區的 id）|grade 要是 1～5 的整數|要有 map（地圖的 id，special_map）'],
    ['entrance 缺 facility', area({ entrance: { block: 'b_a' } }), 'entrance 要是 { block, facility }（街上的入口設施）'],
    ['requires 不是條件', area({ requires: { kind: 'zz' } }), 'requires：條件不對'],
    ['light 不認得', area({ light: 'dim' }), ''],
    ['refresh 不是物件', area({ refresh: 'leave' }), ''],
    ['refresh days 沒寫 days', area({ refresh: { mode: 'days' } }), 'refresh.days 要是 1 以上的整數（mode 是 days 時要寫）'],
    ['refresh leave 寫了 days', area({ refresh: { mode: 'leave', days: 2 } }), 'refresh.days 只能和 mode: days 一起寫'],
    ['encounters 不是物件', area({ encounters: [] }), 'encounters 要是 { <鍵>: ... }'],
    ['traps 的一筆不是物件', area({ traps: { p1: 3 } }), 'traps.p1 要是 { name?, check?, fail, fight? }'],
    ['trap：name 空、check 的 attr 不認得、fail 不是陣列、fight 是數字', area({ traps: { p1: { name: '', check: { attr: 'luck', skill: 'x' }, fail: {}, fight: 3 } } }), 'traps.p1.name 要是非空字串|PREFIX traps.p1.check 要是 { attr|traps.p1.fail 要是效果的陣列（可以是空的）|traps.p1.fight 要是 encounters 的鍵'],
    ['trap：check 的 dc 超出 40', area({ traps: { p1: { check: { attr: 'reflex', skill: 'x', dc: 41 }, fail: [] } } }), 'PREFIX traps.p1.check 要是 { attr'],
    ['cache 不是物件', area({ caches: { l1: 'x' } }), 'caches.l1 要是 { give } 或 { table }'],
    ['cache 兩種都寫', area({ caches: { l1: { give: [], table: [] } } }), 'caches.l1：give 與 table 只能寫一個'],
    ['cache 兩種都沒寫', area({ caches: { l1: {} } }), 'caches.l1：要寫 give（固定給的）或 table（照權重擲一次）'],
    ['cache give 不是陣列', area({ caches: { l1: { give: {} } } }), 'caches.l1.give 要是效果的陣列'],
    ['cache table 是空的', area({ caches: { l1: { table: [] } } }), 'caches.l1.table 要是 [{ weight, give }] 的陣列，至少一筆'],
    ['cache table 的一列不是物件、權重 0、give 不是陣列', area({ caches: { l1: { table: ['x', { weight: 0, give: 'x' }] } } }), 'caches.l1.table[0] 要是 { weight, give }|caches.l1.table[1].weight 要是大於 0 的數字|caches.l1.table[1].give 要是效果的陣列'],
  ]
  for (const [name, e, want] of cases) {
    it(name, () => {
      const p = areaProblems(K, e)
      if (want === '') return void expect(p.length, JSON.stringify(p)).toBe(1)
      const lines = want.split('|')
      expect(p.length, JSON.stringify(p)).toBe(lines.length)
      lines.forEach((w, i) => (w.startsWith('PREFIX ') ? expect(p[i]!.startsWith(w.slice(7)), p[i]).toBe(true) : expect(p[i]).toBe(w)))
    })
  }
})
