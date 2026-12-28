// 待修 0w（dev/work/0w-names.md）：FIX-ui-1 只在介面做的兩件事，搬回引擎的根。
// 不變式 2781：變更 item 的摘要（k.changes.describe）寫內容的名字，查不到才寫 id。
// 不變式 2783：名字的找法 ContentRegistry.stackName（背包種類先、再照註冊的順序看其他種類、規則表不看）。
// 不變式 2782：附近的人（nearbyPeople）不列無名路人（near、folded 都不列，相鄰的也不列）；格子上（gridPeople、gridView.people）照有。
// 不變式 2784（介面那一半）在 ui/tests/people/M6-people-ui.test.ts。describe 的標題以「不變式 <號碼>」開頭。

import { describe, expect, it } from 'vitest'
import type { ContentPack } from '../../src'
import { ChangeRegistry, Probe, createKernel, gridView, registerCoreChanges } from '../../src/core'
import * as npcs from '../../src/features/npcs'
import type { Game } from '../../src/shell/game'
import { M6_HEBO, M6_SETUPS, m6World, makeState, meet, peopleOf, personOf } from '../../src/testkit'

type Rec = Record<string, any>

const item = (id: string, name: string): Rec => ({ id, name, desc: `${name}。`, category: 'misc', grade: 1, size: 1, legal: 'free' })

describe('不變式 2781：物品變動的摘要寫名稱（待修 0w）', () => {
  it('得到、失去都寫內容的名字；查不到的 id 照寫 id；數量照舊', () => {
    const k = createKernel()
    k.content.load('item', [item('it_named', '有名字的東西')])
    const s = makeState()
    expect(k.changes.describe(s, [
      { op: 'item', id: 'it_named', qty: 2 },
      { op: 'item', id: 'it_named', qty: -1 },
      { op: 'item', id: 'zz_none', qty: -3 },
    ])).toEqual(['得到 有名字的東西 ×2', '失去 有名字的東西 ×1', '失去 zz_none ×3'])
  })

  it('只有變更登錄表、沒給內容（單獨測變更）：照寫 id', () => {
    const reg = new ChangeRegistry(new Probe())
    registerCoreChanges(reg)
    expect(reg.describe(makeState(), [{ op: 'item', id: 'it_named', qty: 4 }])).toEqual(['得到 it_named ×4'])
  })
})

describe('不變式 2783：背包裡一疊東西的名字 stackName（待修 0w）', () => {
  const kernel = () => {
    const k = createKernel()
    k.content.load('item', [item('it_named', '有名字的東西'), item('dup', '背包裡的那一筆')])
    return k
  }

  it('不是背包種類、但會進背包的（設計圖做成的成品、甲板、機甲武器這類）：照註冊的順序找名字；規則表不看', () => {
    const k = kernel()
    k.content.defineKind({ kind: 'test_held', owner: 'test', validate: () => [] })
    k.content.load('test_held', [{ id: 'held_a', name: '成品甲' }, { id: 'dup', name: '不是背包的那一筆' }])
    k.content.defineKind({ kind: 'test_rule', owner: 'test', overridable: true, validate: () => [] })
    k.content.load('test_rule', [{ id: 'rule_x', name: '規則表的名字' }])
    const s = makeState()
    expect(k.changes.describe(s, [{ op: 'item', id: 'held_a', qty: 1, data: { uid: 'u1' } }])).toEqual(['得到 成品甲 ×1'])
    // 背包種類先找：同一個 id 兩種都有時寫背包的那一筆
    expect(k.content.stackName('dup')).toBe('背包裡的那一筆')
    // 規則表不當成背包裡的東西
    expect(k.content.stackName('rule_x')).toBe('rule_x')
  })

  it('背包種類後註冊的也比非背包種類先；背包那一筆沒寫名字才往下找', () => {
    const k = createKernel()
    k.content.defineKind({ kind: 'test_held', owner: 'test', validate: () => [] })
    k.content.load('test_held', [{ id: 'x1', name: '非背包' }, { id: 'x2', name: '非背包二' }])
    k.content.defineKind({ kind: 'test_bag', owner: 'test', validate: () => [], bag: true })
    k.content.load('test_bag', [{ id: 'x1', name: '背包的' }, { id: 'x2' }])
    expect(k.content.stackName('x1')).toBe('背包的')
    expect(k.content.stackName('x2')).toBe('非背包二')
    expect(k.content.stackName('x3')).toBe('x3')
  })
})

// ---- 附近的人：M6 的測試世界（四號塔的巷子，何伯在 F1），路人規則換成每個時段都 3 位 ----

const SEGMENTS = ['dawn', 'morning', 'noon', 'afternoon', 'prime', 'late'] as const
const EVERY = (n: [number, number]): Record<string, [number, number]> => Object.fromEntries(SEGMENTS.map((s) => [s, n]))
function world(rule: Rec): ContentPack {
  const w = m6World()
  const c = w.content as unknown as Record<string, Rec[]>
  c.npc_street_rule = [{ id: 'default', name: '測試的路人規則', ...rule }]
  return w
}
const lane = (rule: Rec): Game => M6_SETUPS.quest_demo({ world: world(rule) }).game
const passers = (g: Game) => peopleOf(g).filter((p) => p.role === npcs.PASSER_ROLE)

describe('不變式 2782：附近的人不列無名路人（待修 0w）', () => {
  it('站在路人旁邊：格子上有他（相鄰），附近的人 near、folded 都沒有路人；其他看得到的人一個不少', () => {
    const g = lane({ passers: { count: EVERY([3, 3]), pool: [{ id: 'p1', name: '路人甲', doing: ['在等人。'] }] } })
    expect(passers(g)).toHaveLength(3)
    const target = passers(g)[0]!
    meet(g, target.id)
    expect(personOf(g, target.id)).toMatchObject({ role: 'passerby', near: true, seen: true })
    const view = npcs.nearbyPeople(g.k, g.state)
    const all = [...view.near, ...view.folded]
    expect(all.filter((p) => p.role === npcs.PASSER_ROLE)).toEqual([])
    // 列出來的就是格子上看得到、不是路人的那幾位，加上任務要找的人（何伯有開頭等著；v0.1.7 視野外也列）
    const seen = peopleOf(g).filter((p) => (p.seen || p.id === 'npc_tw6_hebo') && p.role !== npcs.PASSER_ROLE).map((p) => p.id).sort()
    expect(all.map((p) => p.id).sort()).toEqual(seen)
  })

  it('地圖照畫：站到路人旁邊之後，gridView.people 裡有他', () => {
    const g = lane({ passers: { count: EVERY([3, 3]), pool: [{ id: 'p1', name: '路人甲' }] } })
    const target = passers(g)[0]!
    meet(g, target.id)
    expect((gridView(g.k, g.state)?.people ?? []).find((p) => p.id === target.id)).toMatchObject({ role: 'passerby', near: true })
    expect(npcs.nearbyPeople(g.k, g.state).folded.concat(npcs.nearbyPeople(g.k, g.state).near).some((p) => p.id === target.id)).toBe(false)
  })

  it('0in：passersHere 列出看得到的路人與他們現在在做什麼（只讀、沒有互動），沒有的人不在裡面', () => {
    const g = lane({ passers: { count: EVERY([3, 3]), pool: [{ id: 'p1', name: '路人甲', doing: ['在等人。'] }] } })
    const target = passers(g)[0]!
    meet(g, target.id)
    const list = npcs.passersHere(g.k, g.state)
    expect(list.length).toBe(passers(g).filter((p) => p.seen).length)
    expect(list.find((p) => p.id === target.id)).toMatchObject({ name: '路人甲', near: true, dist: 1, doing: '在等人。' })
    expect(list.every((p) => p.id.startsWith('passerby:'))).toBe(true)
  })

  it('具名的人照列：站到何伯旁邊，他在附近的人裡（路人在旁邊也一樣）', () => {
    const g = lane({ passers: { count: EVERY([3, 3]), pool: [{ id: 'p1', name: '路人甲' }] } })
    meet(g, M6_HEBO)
    const view = npcs.nearbyPeople(g.k, g.state)
    expect([...view.near, ...view.folded].some((p) => p.id === M6_HEBO)).toBe(true)
  })

  it('沒有路人的街：附近的人和改之前一樣（只看得到的人照距離排）', () => {
    const g = lane({})
    expect(passers(g)).toEqual([])
    const view = npcs.nearbyPeople(g.k, g.state)
    const all = [...view.near, ...view.folded]
    expect(all.map((p) => p.id).sort()).toEqual(peopleOf(g).filter((p) => p.seen).map((p) => p.id).sort())
  })
})
