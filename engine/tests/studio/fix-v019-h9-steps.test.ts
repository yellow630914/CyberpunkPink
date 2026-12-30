// v0.1.9 H9：編輯器加任務點時，預設做完上一步才開放。
// 不變式 5172：在編輯器裡加、複製任務點，新的一步預設等上一步做完（上一步每一種做完的結果都立同一個旗標）；拿掉、換順序時先後跟著改；分岔與玩家自己寫的條件一字不動。
// 不變式 5173：編輯器裡從新的一條加到三步的任務，不用填任何條件就能進遊戲，一步一步開放、走到完成；中間那一步失敗也走得完。
import { describe, expect, it, vi } from 'vitest'
import { FIELD_TABLES } from '../../data/schemas'
import * as engine from '../../src'
import { blankItem, changeSteps, checkEntryInPack, copyEntry, editStep, formModel, newEntry, stepFlag, stepFlagNames } from '../../src'
import type { ContentEntry, Game, WorldContext, WorldPack } from '../../src'
import { DEFAULT_PREFIXES } from '../../src/features/quest/model'
import { actNode, openNode } from '../../src/features/quest/run'
import { readStore } from '../../src/features/quest/model'
import { commitChanges, closeEvents, pass, packContent } from '../helpers/0cs-pack'
import { PACK, playSeries, worldCtx } from '../helpers/series-design'

vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 })
type Rec = Record<string, any>
const Q = 'oth_t'
const end = { complete: true }
const n = (id: string, more: Rec = {}): Rec => ({ id, title: `步${id}`, kind: 'story', success: {}, ...more })
const add = (l: Rec[], x: Rec): Rec[] => changeSteps(Q, l, [...l, x]) as Rec[]
const chain = (k: number): Rec[] => { let l = [n('1', { success: end })]; for (let i = 2; i <= k; i++) l = add(l, n(String(i))); return l }
const order = (l: Rec[], ids: string): Rec[] => changeSteps(Q, l, [...ids].map((id) => l.find((x) => x.id === id)!)) as Rec[]
/** 每一步等誰：照旗標找回立它的那幾步。 */
const waits = (l: Rec[]): string[] => l.map((x) => `${x.id}<${((x.requires?.flags ?? []) as string[]).map((f) => l.filter((y) => JSON.stringify({ ...y, requires: 0 }).includes(`"${f}"`)).map((y) => y.id).join('+')).join('&')}`)

describe('任務點的先後：加、複製、拿掉、換順序', () => {
  it('加一步：接在上一步後面，結束在最後一步；三步之後再加也一樣', () => {
    expect(chain(3)).toEqual([
      n('1', { success: { set_flags: ['oth_t_1'] } }),
      n('2', { success: { set_flags: ['oth_t_2'] }, requires: { flags: ['oth_t_1'] } }),
      n('3', { success: end, requires: { flags: ['oth_t_2'] } }),
    ])
  })
  it('拿掉：中間的，後面接到再前一步；第一步拿掉，下一步不等誰；再加旗標不撞', () => {
    const l = chain(4)
    expect(waits(order(l, '134'))).toEqual(['1<', '3<1', '4<3'])
    expect(order(l, '234')[0]!.requires).toBeUndefined()
    expect(waits(order(l, '123'))).toEqual(['1<', '2<1', '3<2'])
    expect(order(l, '123')[2]!.success.complete).toBe(true)
    expect(waits(add(order(l, '123'), n('4')))).toEqual(['1<', '2<1', '3<2', '4<3'])
  })
  it('改接之後沒有人等的旗標跟著拿掉；玩家自己取名的留著', () => {
    const l = chain(3)
    expect(order(l, '12')).toEqual(chain(2))
    expect(order(l, '132')[2]!.success).toEqual(end)
    const own = add([n('1', { success: { set_flags: ['met'] } }), n('2', { success: end, requires: { flags: ['met'] } })], n('3'))
    expect(order(own, '1')[0]!.success).toEqual({ ...end, set_flags: ['met'] })
  })
  it('換順序：先後照新的順序，步驟自己的別的條件留著', () => {
    const l = chain(3)
    expect(waits(order(l, '213'))).toEqual(['2<', '1<2', '3<1'])
    expect(waits(order(l, '132'))).toEqual(['1<', '3<1', '2<3'])
    expect(order(l, '132')[2]!.success.complete).toBe(true)
    expect(waits(order(order(l, '132'), '123'))).toEqual(waits(l))
    const own = l.map((x) => (x.id === '2' ? { ...x, requires: { affinity: { npc_lian: { min: 20 } }, ...x.requires } } : x))
    expect(order(own, '213')[0]!.requires).toEqual({ affinity: { npc_lian: { min: 20 } } })
  })
  it('複製：接在原本的後面，後面的改接它；最後一步複製也接上', () => {
    const l = chain(3)
    const copy = (i: number): Rec[] => changeSteps(Q, l, [...l.slice(0, i + 1), { ...structuredClone(l[i]!), id: '4' }, ...l.slice(i + 1)]) as Rec[]
    expect(waits(copy(0))).toEqual(['1<', '4<1', '2<4', '3<2'])
    expect(waits(copy(1))).toEqual(['1<', '2<1', '4<2', '3<4'])
    expect(waits(copy(2))).toEqual(['1<', '2<1', '3<2', '4<3'])
    expect(copy(2).map((x) => x.success.complete)).toEqual([undefined, undefined, undefined, true])
  })
  it('上一步有好幾種做完的結果：每一種都立；可以再試的、走到結局的不立', () => {
    const opts = [{ label: 'a', success: { text: '好' }, fail: { text: '糟' } }, { label: 'b' }, { label: 'c', success: { complete: 'bad' } }, { label: 'd', goes: 'alt', alt: {}, fail: { retry: true } }]
    const l = add([n('1', { kind: 'choice', options: opts, success: undefined }), n('2', { success: end })].slice(0, 1), n('2'))
    const f = [stepFlag(Q, '1')]
    expect(l[0]!.options).toEqual([
      { label: 'a', success: { text: '好', set_flags: f }, fail: { text: '糟', set_flags: f } }, { label: 'b', success: { set_flags: f } }, opts[2],
      { label: 'd', goes: 'alt', alt: { set_flags: f }, fail: { retry: true } },
    ])
    const lost = add([n('1', { kind: 'check', success: end, fail: { text: '沒成' } })], n('2'))
    expect(lost[0]!.fail).toEqual({ text: '沒成', set_flags: f })
  })
  it('接好之後才改上一步：寫了失敗、多了選項也接得上；改成可以再試就拿掉；清空失敗回到可以再試', () => {
    const l = chain(2)
    const edit = (from: Rec[], x: Rec): Rec[] => editStep(from, from.map((y) => (y.id === '1' ? x : y)), 0) as Rec[]
    const check = edit(l, { ...l[0], kind: 'check' })
    const lost = edit(check, { ...check[0], fail: { text: '沒成' } })
    expect(lost[0]!.fail).toEqual({ text: '沒成', set_flags: ['oth_t_1'] })
    expect(edit(lost, { ...lost[0], fail: { ...lost[0]!.fail, retry: true } })[0]!.fail).toEqual({ text: '沒成', retry: true })
    expect(edit(lost, { ...lost[0], fail: { set_flags: ['oth_t_1'] } })[0]!.fail).toBeUndefined()
    const pick = edit(l, { ...l[0], kind: 'choice' })
    expect(edit(pick, { ...pick[0], options: [{ label: 'a' }, { label: 'b' }] })[0]!.options.map((o: Rec) => o.success)).toEqual([{ set_flags: ['oth_t_1'] }, { set_flags: ['oth_t_1'] }])
    // 玩家自己拿掉的不補
    const mine = edit(lost, { ...lost[0], fail: { text: '沒成' } })
    expect(mine[0]!.fail).toEqual({ text: '沒成' })
    expect(edit(mine, { ...mine[0], text: '改字' })[0]!.fail).toEqual({ text: '沒成' })
  })
  it('分岔、玩家自己寫的條件不動；加的那一步照接', () => {
    const fork = [n('1', { success: { set_flags: ['x'] } }), n('2', { requires: { flags: ['x'] } }), n('3', { requires: { flags: ['x'] }, success: end })]
    expect(order(fork, '23').map((x) => x.requires)).toEqual([{ flags: ['x'] }, { flags: ['x'] }])
    expect(order(fork, '213').map((x) => x.requires)).toEqual([{ flags: ['x'] }, undefined, { flags: ['x'] }])
    const five = add(fork, n('4'))
    expect(five.slice(0, 2)).toEqual(fork.slice(0, 2))
    expect(waits(five)[3]).toBe('4<3')
    const free = chain(3).map((x) => (x.id === '2' ? n('2', { success: x.success }) : x))
    expect(waits(order(free, '213'))).toEqual(['2<', '1<', '3<2'])
    // 上一步做完線就結束（指定結局）：沒有東西可以接
    const last = [n('1', { success: { complete: 'good' } })]
    expect(add(last, n('2'))).toEqual([last[0], n('2')])
  })
  it('正式包的任務：加一步只動最後一步與新的一步，換回來原樣', () => {
    for (const q of packContent().quest as unknown as Rec[]) {
      const next = changeSteps(q.id, q.nodes, [...q.nodes, n('zz')]) as Rec[]
      expect(next.slice(0, -2), q.id).toEqual(q.nodes.slice(0, -1))
    }
  })
  it('旗標寫成一句話：標題一樣的加第幾步，沒寫標題的寫第幾步', () => {
    const l = chain(4)
    l[0]!.title = l[1]!.title = '去看看'; l[2]!.title = ''
    expect(stepFlagNames(l)).toEqual([{ id: 'oth_t_1', name: '做完『去看看』（第 1 步）' }, { id: 'oth_t_2', name: '做完『去看看』（第 2 步）' }, { id: 'oth_t_3', name: '做完第 3 步' }])
  })
})

/** 照編輯器的「新增」與「加一筆」做一條，只填名稱。 */
function made(edit: (l: Rec[]) => Rec[] = (l) => l): Rec {
  const table = FIELD_TABLES.quest!, item = formModel(table)!.fields.find((f) => f.key === 'nodes')!.item!
  const q = newEntry(table, new Set(), { tag: 'h9' }) as Rec
  for (let i = 0; i < 2; i++) q.nodes = changeSteps(q.id, q.nodes, [...q.nodes, blankItem(table, item, q.nodes)])
  q.title = '三步'
  q.nodes = edit(q.nodes.map((x: Rec, i: number) => ({ ...x, title: `第${i + 1}步` })))
  return q
}
const tryOpen = (g: Game, q: string, id: string): boolean => { try { openNode(g.k, g.state, q, id); return true } catch { return false } }
/** 打開一步並做完它（純劇情的一步打開就做完了）。 */
function play(g: Game, q: string, id: string): void {
  g.commit(openNode(g.k, g.state, q, id))
  if (readStore(g.state).window) g.commit(actNode(g.k, g.state))
  closeEvents(g)
}
const done = (g: Game, q: string): boolean => q in readStore(g.state).done

describe('進遊戲玩', () => {
  const start = (q: Rec): Game => {
    const g = playSeries([{ kind: 'quest', entry: q as ContentEntry }] as never)
    pass(g, 1440); closeEvents(g)
    commitChanges(g, [{ op: 'map.at', to: null }] as never)
    return g
  }
  it('三步依序開放、走到完成', () => {
    const q = made(), ids = q.nodes.map((x: Rec) => x.id) as string[]
    const g = start(q)
    ids.forEach((id, i) => {
      expect(ids.map((x) => tryOpen(g, q.id, x)), `第 ${i + 1} 步`).toEqual(ids.map((_, j) => j === i))
      expect(done(g, q.id)).toBe(false)
      play(g, q.id, id)
    })
    expect(done(g, q.id)).toBe(true)
  })
  it('中間那一步檢定失敗、寫了失敗的字：照樣走到第三步', () => {
    const q = made((l) => editStep(l, l.map((x, i) => (i === 1 ? { ...x, kind: 'check', check: { attr: 'body', skill: 'negotiate', dc: 60 }, fail: { text: '沒談成。' } } : x)), 1) as Rec[])
    const ids = q.nodes.map((x: Rec) => x.id) as string[]
    const g = start(q)
    for (const id of ids) play(g, q.id, id)
    expect(JSON.stringify(g.state.reports)).toContain('沒談成。')
    expect(done(g, q.id)).toBe(true)
  })
})

// 不變式 5174：編輯器裡改任務的分組，代號的前綴跟著換；這條任務自動取的旗標、包裡用到它的地方一起換，玩家自己取的名字不動。
describe('改分組', () => {
  const regroup = (e: Rec, line: string, taken: string[] = []): Rec => (engine as Rec).regroupQuest(e, line, DEFAULT_PREFIXES, new Set(taken))
  const q = (): Rec => { const m = made(); m.nodes[0].success.set_flags.push('my_own'); m.exclusive = [[`${m.id}_1`, 'my_own']]; m.nodes[2].requires.quest = { quest: m.id, state: 'active' }; m.nodes[2].requires.all = [{ kind: 'flag', key: `story:${m.id}_2` }]; return m }
  it('代號、旗標、引用自己的地方一起換；自己取的旗標不動；來回換不變', () => {
    const e = q(), r = regroup(e, 'faction')
    expect(r).toMatchObject({ id: 'fc_h9', line: 'faction' })
    expect(JSON.stringify(r)).not.toContain('oth_')
    expect(r.nodes[0].success.set_flags).toEqual(['fc_h9_1', 'my_own'])
    expect(r.nodes[2].requires.quest.quest).toBe('fc_h9')
    expect(r.nodes[2].requires.all[0].key).toBe('story:fc_h9_2')
    expect(regroup(r, 'other')).toEqual(e)
    expect(regroup(e, 'faction', ['fc_h9']).id).toBe('fc_h9_2')
    expect(regroup(regroup(e, 'legend'), 'other')).toEqual(e)
  })
  it('前綴本來就對得上的只改分組（中間人的日常）', () => {
    expect(regroup({ ...q(), id: 'fd_x', line: 'other' }, 'fixer').id).toBe('fd_x')
  })
  it('每一個分組、複製出來的：遊戲都收', () => {
    const quest = made(), ctx = worldCtx() as WorldContext
    const copy = copyEntry(FIELD_TABLES.quest!, regroup(quest, 'faction') as ContentEntry, new Set())
    for (const e of [...['origin', 'path', 'fixer', 'partner', 'rogue', 'faction', 'other', 'bond', 'legend'].map((l) => regroup(quest, l)), regroup(copy, 'partner')]) {
      expect(checkEntryInPack(ctx, PACK, 'quest', e).self.filter((p) => p.level === 'error').map((p) => p.msg), e.id).toEqual([])
    }
  })
  it('整個包一起換：別筆用到它的也換，別的不動', () => {
    const e = q(), other = { id: 'event_a', requires: [{ kind: 'quest', quest: e.id }, { kind: 'flag', key: `story:${e.id}_1` }] }, far = { id: 'event_b', text: `${e.id}x` }
    const pack = { format: 'cpp-worldpack', id: PACK, name: 'x', version: 1, role: 'player', content: { quest: [e], event: [other, far] } } as unknown as WorldPack
    const got = (engine as Rec).regroupInPack(pack, e, 'faction', DEFAULT_PREFIXES, new Set([e.id]))
    expect(got.entry.id).toBe('fc_h9')
    expect(got.others).toBe(1)
    expect(got.pack.content.quest.map((x: Rec) => x.id)).toEqual(['fc_h9'])
    expect(got.pack.content.event).toEqual([{ id: 'event_a', requires: [{ kind: 'quest', quest: 'fc_h9' }, { kind: 'flag', key: 'story:fc_h9_1' }] }, far])
    expect(pack.content.quest![0]!.id).toBe('oth_h9')
  })
  it('對不上時的訊息是白話、指到分組那一格', () => {
    const p = checkEntryInPack(worldCtx(), PACK, 'quest', { ...made(), line: 'faction' }).self.find((x) => x.level === 'error')!
    expect(p.at).toBe('line')
    expect(p.msg).toContain('其他')
    expect(p.msg).toContain('勢力')
  })
})

// 不變式 5175：自動取名的接續旗標沒人讀時不提醒；玩家自己取的照舊提醒。
describe('沒有人讀的旗標', () => {
  it('自動取名的不提醒，自己取的提醒', () => {
    const e = made()
    delete e.nodes[1].requires
    e.nodes[1].success.set_flags.push(`${e.id}_mine`)
    const said = checkEntryInPack(worldCtx(), PACK, 'quest', e).self.map((p) => p.msg).join()
    expect(said).not.toContain(`旗標 ${e.id}_1`)
    expect(said).toContain(`旗標 ${e.id}_mine`)
  })
})
