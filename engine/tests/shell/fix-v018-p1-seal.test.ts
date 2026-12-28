// v0.1.8 P1（越玩越慢，剩下的）；dev/adr/0146。不變式 5057～5061：
// 1. 任務鏈與功能用 k.sealed.ext 登錄的 ext 欄位（npcs、media、fixer、quest）每提交一份報告就收成凍結共用的一塊：複製整份狀態時放同一份；沒動到它的提交不換；
//    動到的整份換新的，之前複製的那一份不變；直接改會丟 TypeError。
// 2. 變更要原地改之前用 openExt（npcs 是 ensureNpcs）換成可以改的一份；同一批之內只換一次。
// 3. 存檔的文字、讀檔之後接著玩、回退，都和沒有凍結時一樣。
// 4. peekSealed 的唯讀讀法（素材的 peekMedia、任務的 peekStore）和重讀一次內容一樣，同一塊只讀一次，改它丟 TypeError。
// 5. 時間往前沒跨過週一時，調校的每週不問沉溺每週加多少（不從頭算主角的被動效果）。

import { describe, expect, it } from 'vitest'
import type { Change, Game, ReportDraft } from '../../src'
import { clone, openExt } from '../../src'
import { SealRegistry } from '../../src/core/state/sealed'
import { isShared, structuredCopy } from '../../src/core/util/clone'
import { FEATURES } from '../../src/features'
import { readFixer } from '../../src/features/fixer/model'
import { mediaValue, peekMedia, readMedia } from '../../src/features/media/model'
import { ensureNpcs, readNpcs } from '../../src/features/npcs/model'
import { peekStore, readStore, storeChange } from '../../src/features/quest/model'
import { weeklyDrafts } from '../../src/features/tuning/weekly'
import { makeGame } from '../../src/testkit'

type Rec = Record<string, any>
const SEALED = ['npcs', 'media', 'fixer', 'quest']
const draft = (changes: Change[] = [], action = 'test.act'): ReportDraft => ({
  kind: 'action', action, location: { district: 'test' }, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '一件事。' },
})
const ch = (o: Rec): Change => o as unknown as Change
const slot = (id: string, floor: number): Change => ch({ op: 'chain', slot: { id, floor, detail: { chain: 'x', text: `細節 ${id}` } } })
const record = (label: string): Change => ch({ op: 'media.add', record: { at: 10, label, source: { kind: 'event' }, by: null, grade: 0, type: 'daily', involves: { factions: [], people: [] }, marks: [], exclusive: true, miss: 'none', pov: { kind: 'self_pov' }, unconsented: [] } })
const memory = (text: string): Change => ch({ op: 'npcs.memory.add', text, who: [] })

/** 任務線的進度記一筆「提過」（told），其餘照現在的。 */
const told = (g: Game, id: string): Change => storeChange({ ...readStore(g.state), told: { [id]: 1 } })

/** 每一塊都有東西的一局（主角帶著橋：不然讀檔會多一份修復的報告）。 */
function full(): Game {
  const { game } = makeGame({ features: Object.values(FEATURES) })
  game.commit(draft([ch({ op: 'actor.ext', id: 'pc', key: 'bridge', value: { sensitivity: 30, tolerance: 30, craving: 30, docility: 30 } }), slot('c1', 1), record('第一則'), memory('第一筆'), ch({ op: 'ext', key: 'fixer', value: { ...readFixer(game.state), seq: 3 } }), told(game, 'q1')]))
  return game
}
const blocks = (s: Game['state']): Rec => ({ chains: s.chains, ...Object.fromEntries(SEALED.map((k) => [k, s.ext[k]])) })

describe('整塊凍結、共用同一份（不變式 5057）', () => {
  it('四個功能登錄了自己的欄位；同一個欄位登錄兩次丟錯', () => {
    expect(full().k.sealed.list().sort()).toEqual([...SEALED].sort())
    const r = new SealRegistry()
    r.ext('x', 'a')
    expect(() => r.ext('x', 'b')).toThrow(/ext\.x/)
  })

  it('提交之後每一塊都凍結；複製整份狀態、畫面快照、沒動到它的提交都放同一份；直接改丟 TypeError', () => {
    const g = full()
    const was = blocks(g.state)
    for (const [k, v] of Object.entries(was)) expect(isShared(v), k).toBe(true)
    const copies = [clone(g.state), structuredCopy(g.state)]
    g.commit(draft())
    for (const s of [...copies, g.state]) for (const [k, v] of Object.entries(blocks(s))) expect(v, k).toBe(was[k])
    expect(() => { g.state.chains.push({ id: 'z', floor: 9 }) }).toThrow(TypeError)
    expect(() => { (g.state.chains[0]!.detail as Rec).text = 'x' }).toThrow(TypeError)
    expect(() => { (g.state.ext.media as Rec).records.rc1.label = 'x' }).toThrow(TypeError)
    expect(() => { readNpcs(g.state).memories!.push({} as never) }).toThrow(TypeError)
    expect(() => { (g.state.ext.fixer as Rec).seq = 9 }).toThrow(TypeError)
    expect(() => { (g.state.ext.quest as Rec).told.q1 = 9 }).toThrow(TypeError)
  })

  it('動到的整份換新的，之前複製的那一份一字不差', () => {
    const g = full()
    const old = structuredCopy(g.state), text = JSON.stringify(old), was = blocks(g.state)
    g.commit(draft([slot('c1', 1), slot('c2', 2), record('第二則'), memory('第二筆'), ch({ op: 'ext', key: 'fixer', value: { ...readFixer(g.state), seq: 4 } }), told(g, 'q2')]))
    for (const [k, v] of Object.entries(blocks(g.state))) { expect(v, k).not.toBe(was[k]); expect(isShared(v), k).toBe(true) }
    expect(JSON.stringify(old)).toBe(text)
    expect(g.state.chains.map((c) => c.id)).toEqual(['c1', 'c2'])
    expect(readNpcs(g.state).memories!.map((m) => m.text)).toEqual(['第一筆', '第二筆'])
    expect(Object.values(readMedia(g.state).records).map((r) => r.label)).toEqual(['第一則', '第二則'])
  })

  it('任務鏈：五樓以外的只留結果（欄位的順序照舊）；沒被清的那幾筆還是同一個物件', () => {
    const g = full()
    for (let f = 2; f <= 7; f++) g.commit(draft([slot(`c${f}`, f)]))
    expect(JSON.stringify(g.state.chains.slice(0, 2))).toBe('[{"id":"c1","floor":1,"cleaned":true},{"id":"c2","floor":2,"cleaned":true}]')
    expect(g.state.chains.slice(2).every((c) => c.detail && !c.cleaned)).toBe(true)
    expect(g.state.seq.floor).toBe(7)
  })
})

describe('要改之前先換成可以改的一份（不變式 5058）', () => {
  it('openExt：凍結的換成內容一樣、可以改的；本來就可以改的不動、沒有的不建', () => {
    const g = full()
    const s = clone(g.state), was = s.ext.npcs
    openExt(s, 'npcs'); openExt(s, 'nope')
    expect(s.ext.npcs).not.toBe(was)
    expect(s.ext.npcs).toEqual(was)
    expect('nope' in s.ext).toBe(false)
    const mine = s.ext.npcs
    openExt(s, 'npcs')
    expect(s.ext.npcs).toBe(mine)
  })

  it('ensureNpcs：回傳的可以改、不動到別人手上的那一份；同一批裡第二次拿到的子表是同一個', () => {
    const g = full()
    const s = clone(g.state)
    ensureNpcs(s).gen.x = { id: 'x' } as never
    ensureNpcs(s).memories![0]!.text = '改寫'
    expect(Object.keys(readNpcs(s).gen)).toContain('x')
    expect(readNpcs(g.state).memories![0]!.text).toBe('第一筆')
    expect(readNpcs(g.state).gen.x).toBeUndefined()
    expect(ensureNpcs(s).gen).toBe(ensureNpcs(s).gen)
  })
})

describe('存檔、讀檔、回退照舊（不變式 5059）', () => {
  it('存檔文字和 JSON.stringify 逐字相同；讀回來接著玩、回退，和沒有中斷的一樣', () => {
    const g = full()
    const text = g.save('manual', '2026-12-28')
    expect(text).toBe(JSON.stringify(JSON.parse(text)))
    expect((JSON.parse(text) as Rec).state).toEqual(JSON.parse(JSON.stringify(g.state)))
    const b = makeGame({ features: Object.values(FEATURES) }).game
    expect(b.load(text)).toBeNull()
    const step = [slot('c2', 2), record('讀檔之後'), memory('讀檔之後')]
    g.commit(draft(step)); b.commit(draft(step))
    expect(JSON.stringify(b.state)).toBe(JSON.stringify(g.state))
    expect(b.undoSteps(1)).toBe(true)
    expect(b.state.chains.map((c) => c.id)).toEqual(['c1'])
    b.commit(draft(step))
    expect(isShared(b.state.chains)).toBe(true)
    expect(readNpcs(b.state).memories!.map((m) => m.text)).toEqual(['第一筆', '讀檔之後'])
  })
})

describe('唯讀的讀法：同一塊只讀一次（不變式 5060）', () => {
  it('peekMedia：內容和 readMedia 一樣；同一塊回同一個物件、凍結的；寫過之後是新的；沒有凍結的照舊每次讀', () => {
    const g = full()
    const m = peekMedia(g.state)
    expect(m).toEqual(readMedia(g.state))
    expect(peekMedia(clone(g.state))).toBe(m)
    expect(() => { m.placed.push({} as never) }).toThrow(TypeError)
    expect(readMedia(g.state)).not.toBe(readMedia(g.state))
    g.commit(draft([record('第二則')]))
    expect(peekMedia(g.state)).not.toBe(m)
    expect(Object.keys(peekMedia(g.state).records)).toHaveLength(Object.keys(m.records).length + 1)
    const loose = { ext: { media: mediaValue(readMedia(g.state)) } }
    expect(peekMedia(loose)).not.toBe(peekMedia(loose))
    expect(peekMedia({ ext: {} })).toEqual(readMedia({ ext: {} }))
  })
  it('peekStore：內容和 readStore 一樣；同一塊回同一個物件、凍結的；寫過之後是新的；沒有進度的存檔照舊是空的', () => {
    const g = full()
    const s = peekStore(g.state)
    expect(s).toEqual(readStore(g.state))
    expect(peekStore(clone(g.state))).toBe(s)
    expect(() => { s.told!.q9 = 1 }).toThrow(TypeError)
    g.commit(draft([told(g, 'q2')]))
    expect(peekStore(g.state).told).toEqual({ q2: 1 })
    expect(s.told).toEqual({ q1: 1 })
    const loose = { ext: { quest: readStore(g.state) } } as never
    expect(peekStore(loose)).not.toBe(peekStore(loose))
    expect(peekStore({ ext: {} })).toEqual(readStore({ ext: {} }))
  })
})

describe('調校的每週：沒跨過週一就不算（不變式 5061）', () => {
  it('同一天之內不問任何衍生數值；跨過週一照舊出一份', () => {
    const { game: g } = makeGame({ features: Object.values(FEATURES) })
    const stats = g.k.stats as { stat: typeof g.k.stats.stat }, real = stats.stat
    let asked = 0
    stats.stat = (s, a, id) => { asked++; return id === 'sink_weekly_gain' ? 1 : real.call(g.k.stats, s, a, id) }
    const at = (day: number, hour: number) => ({ day, hour, minute: 0 })
    expect(weeklyDrafts(g.k, g.state, at(3, 9), at(3, 10))).toEqual([])
    expect(asked).toBe(0)
    expect(weeklyDrafts(g.k, g.state, at(6, 12), at(8, 12)).map((d) => d.action)).toEqual(['tuning.week'])
    expect(asked).toBeGreaterThan(0)
  })
})
