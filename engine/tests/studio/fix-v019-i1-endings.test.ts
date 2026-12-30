// v0.1.9-hotfix I1：有指定結局的任務再加一步、事後補寫失敗、事件的觸發時機和地點對不上。
// 不變式 5188：最後一步走到指定結局（AI 起草的都是）的任務，在編輯器加一步，新的一步等原本的最後一步，做完才走到同一個結局；失敗與別的選項寫的結局一個都不少。
// 不變式 5189：事後替一步補寫失敗，照現在的寫法會讓任務走不完時，失敗照同一格的成功接下去；走得完的、玩家自己寫了去處的一字不動。
// 不變式 5190：事件寫的時機在寫的街區都不會發時，編輯器提醒，不算錯；正式包沒有這種事件。
import { describe, expect, it, vi } from 'vitest'
import { changeSteps, checkEntryInPack, editStep } from '../../src'
import type { Game } from '../../src'
import { actNode, openNode } from '../../src/features/quest/run'
import { readStore } from '../../src/features/quest/model'
import { assembleQuest } from '../../src/studio/designer/assemble'
import { checkWorld } from '../../src/studio/world/check'
import { closeEvents, commitChanges, packContent, pass } from '../helpers/0cs-pack'
import { PACK, playSeries, worldCtx } from '../helpers/series-design'

vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 })
type Rec = Record<string, any>
const Q = 'oth_t'
const n = (id: string, more: Rec = {}): Rec => ({ id, title: `步${id}`, kind: 'story', success: {}, ...more })
const ENDS = [{ id: 'good', title: '成' }, { id: 'other', title: '另一個' }, { id: 'bad', title: '敗', failed: true }]
const change = (l: Rec[], after: Rec[]): Rec[] => changeSteps(Q, l, after, ENDS) as Rec[]
const add = (l: Rec[], x: Rec): Rec[] => change(l, [...l, x])
const order = (l: Rec[], ids: string): Rec[] => change(l, [...ids].map((id) => l.find((x) => x.id === id)!))
const at = (id: string): string[] => [`oth_t_${id}`]

describe('有指定結局的任務再加一步', () => {
  // AI 起草的樣子：每一步的失敗照樣接下去，最後一步成功、失敗各走各的結局
  const ai = (): Rec[] => [
    n('1', { success: { text: '進去了。', set_flags: at('1') } }),
    n('2', { kind: 'check', check: { attr: 'body', skill: 'negotiate', dc: 12 }, requires: { flags: at('1') }, success: { text: '談成了。', xp: 5, complete: 'good' }, fail: { text: '談崩了。', complete: 'bad' } }),
  ]
  it('成功那條移到新的最後一步，原本那步立旗標；失敗留在原地', () => {
    const l = add(ai(), n('3'))
    expect(l).toEqual([ai()[0], { ...ai()[1], success: { text: '談成了。', xp: 5, set_flags: at('2') } }, n('3', { requires: { flags: at('2') }, success: { complete: 'good' } })])
    const four = add(l, n('4'))
    expect(four.map((x) => x.success.complete)).toEqual([undefined, undefined, undefined, 'good'])
    expect(four[3]!.requires).toEqual({ flags: at('3') })
  })
  it('拿掉最後一步：結局還給前一步，回到原本的樣子；換順序來回也一樣', () => {
    const l = add(ai(), n('3'))
    expect(order(l, '12')).toEqual(ai())
    const swapped = order(l, '132')
    expect(swapped[1]).toEqual(n('3', { requires: { flags: at('1') }, success: { set_flags: at('3') } }))
    expect(swapped[2]).toMatchObject({ requires: { flags: at('3') }, success: { complete: 'good' }, fail: { complete: 'bad' } })
    expect(order(swapped, '123')).toEqual(l)
  })
  it('複製最後一步：兩步的失敗都留著，成功只有後面那步走到結局', () => {
    const l = add(ai(), { ...structuredClone(ai()[1]!), id: '3' })
    expect(l.map((x) => [x.success.complete, x.fail?.complete])).toEqual([[undefined, undefined], [undefined, 'bad'], ['good', 'bad']])
    expect(l[2]!.requires).toEqual({ flags: at('2') })
  })
  it('選項各走不同結局：第一個不是失敗的接下去，別的照舊在那裡結束；走同一個的一起', () => {
    const opt = (label: string, complete: string): Rec => ({ label, success: { complete } })
    const pick = n('1', { kind: 'choice', success: undefined, options: [opt('a', 'bad'), opt('b', 'good'), opt('c', 'other'), opt('d', 'good')] })
    const l = add([pick], n('2'))
    expect(l[0]!.options.map((o: Rec) => o.success)).toEqual([{ complete: 'bad' }, { set_flags: at('1') }, { complete: 'other' }, { set_flags: at('1') }])
    expect(l[1]).toEqual(n('2', { requires: { flags: at('1') }, success: { complete: 'good' } }))
    expect(order(l, '1')).toEqual([pick])
  })
  it('分岔：兩條各走各的結局，加一步只接最後那條；拿掉任一都開的收尾，兩條都接到它的結局；換順序不搶還有人等的那一步', () => {
    const two = [n('1', { success: { set_flags: ['x'] } }), n('2', { requires: { flags: ['x'] }, success: { complete: 'other' } }), n('3', { requires: { flags: ['x'] }, success: { complete: 'good' } })]
    const l = add(two, n('4'))
    expect(l.slice(0, 2)).toEqual(two.slice(0, 2))
    expect(l.slice(2).map((x) => [x.requires, x.success])).toEqual([[{ flags: ['x'] }, { set_flags: at('3') }], [{ flags: at('3') }, { complete: 'good' }]])
    expect(order(two, '132')).toEqual([two[0], two[2], two[1]])
    const join = [n('1', { success: { set_flags: ['x'] } }), n('2', { success: { set_flags: ['y'] } }), n('3', { requires: { flags_any: ['x', 'y'] }, success: { complete: 'good' } })]
    expect(order(join, '12').map((x) => x.success.complete)).toEqual(['good', 'good'])
    const all = [n('1', { success: { set_flags: ['x'] } }), n('2', { success: { set_flags: ['y'] } }), n('3', { requires: { flags: ['x', 'y'] }, success: { complete: 'good' } })]
    expect(order(all, '132')).toEqual([all[0], all[2], all[1]])
  })
  it('正式包每一條：加一步，寫過的結局一個都不少；最後一步走得到結局的，新的一步都等它', () => {
    const count = (v: unknown, out: Rec = {}): Rec => { if (Array.isArray(v)) v.forEach((x) => count(x, out)); else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) if (k === 'complete') out[String(x)] = 1; else count(x, out); return out }
    for (const q of packContent().quest as unknown as Rec[]) {
      const next = changeSteps(q.id, q.nodes, [...q.nodes, n('zz')], q.endings) as Rec[]
      expect(count(next), q.id).toEqual(count(q.nodes))
      const last = q.nodes.at(-1)!
      const wins = last.kind === 'choice' ? (last.options ?? []).some((o: Rec) => o.success?.complete) : last.success?.complete
      if (wins && !last.variants) { expect(next.at(-1)!.requires?.flags, q.id).toHaveLength(1); expect(next.at(-1)!.success.complete, q.id).toBeTruthy() }
    }
  })
})

/** 起草的一條：一步、成功與失敗各一個結局。 */
function drafted(): Rec {
  const none = { attr: '', skill: '', dc: 0 }
  const beat = { key: 'a', title: '第一步', kind: 'story', gist: '', after: [], who: [], need: 'all', time: [], at: { where: '', id: '', facility: '', floor: 0 } }
  const outline = { title: '起草的一條', summary: '', slug: 'i1', start: { kind: 'auto', npc: '', block: '', facility: '', district: '', text: '' }, beats: [beat], endings: [{ key: 'good', title: '成', summary: '', failed: false }, { key: 'bad', title: '敗', summary: '', failed: true }] }
  const node = { key: 'a', text: '有人敲門。', at: beat.at, check: none, fight: { foes: [], defeat: '' }, success: '開了門。', fail: '', retry: false, ends: 'good', fail_ends: '', options: [] }
  return assembleQuest({ settings: { prefix: 'oth', districts: [], tags: [] }, outline, nodes: [node], rewards: [] } as never, new Set()) as Rec
}

describe('進遊戲玩', () => {
  const done = (g: Game, q: string): boolean => q in readStore(g.state).done
  const play = (g: Game, q: string, id: string): void => { g.commit(openNode(g.k, g.state, q, id)); if (readStore(g.state).window) g.commit(actNode(g.k, g.state)); closeEvents(g) }
  const start = (q: Rec): Game => { const g = playSeries([{ kind: 'quest', entry: q }] as never); pass(g, 1440); closeEvents(g); commitChanges(g, [{ op: 'map.at', to: null }] as never); return g }
  it('AI 起草的一條加一步：第二步做完上一步才開，做完才走到結局', () => {
    const q = drafted()
    expect(q.nodes.at(-1).success.complete).toBe('good')
    q.nodes = changeSteps(q.id, q.nodes, [...q.nodes, n('2')], q.endings)
    expect(checkEntryInPack(worldCtx(), PACK, 'quest', q).self.filter((p) => p.level === 'error')).toEqual([])
    const g = start(q)
    expect(() => openNode(g.k, g.state, q.id, '2')).toThrow()
    play(g, q.id, '1')
    expect(done(g, q.id)).toBe(false)
    play(g, q.id, '2')
    expect(done(g, q.id)).toBe(true)
  })
  it('分岔的一步事後補寫失敗：失敗之後走得完', () => {
    const q = drafted(), dc = { attr: 'body', skill: 'negotiate', dc: 60 }
    const nodes = [n('1', { kind: 'check', check: dc, success: { set_flags: ['i1_x'] } }), n('2', { requires: { flags: ['i1_x'] } }), n('3', { requires: { flags: ['i1_x'] }, success: { complete: 'good' } })]
    q.nodes = editStep(nodes, nodes.map((x, i) => (i === 0 ? { ...x, fail: { text: '沒談成。' } } : x)), 0)
    const g = start(q)
    play(g, q.id, '1')
    play(g, q.id, '3')
    expect(done(g, q.id)).toBe(true)
  })
})

describe('事後補寫失敗', () => {
  const edit = (l: Rec[], id: string, f: (x: Rec) => Rec): Rec[] => editStep(l, l.map((x) => (x.id === id ? f(structuredClone(x)) : x)), l.findIndex((x) => x.id === id)) as Rec[]
  const lose = (x: Rec): Rec => ({ ...x, fail: { text: '糟' } })
  const x = (more: Rec = {}): Rec => ({ requires: { flags: ['x'] }, ...more })
  const win = { complete: 'good' }
  const fork = [n('1', { success: { set_flags: ['x', 'mine'] } }), n('2', x()), n('3', x({ success: win }))]
  it('兩步都等它：失敗立同一個旗標，沒有人等的不立；改成可以再試、清空就拿掉', () => {
    const l = edit(fork, '1', lose)
    expect(l[0]!.fail).toEqual({ text: '糟', set_flags: ['x'] })
    expect(l.slice(1)).toEqual(fork.slice(1))
    expect(edit(l, '1', (s) => ({ ...s, fail: { ...s.fail, retry: true } }))[0]!.fail).toEqual({ text: '糟', retry: true })
    expect(edit(l, '1', (s) => ({ ...s, fail: { set_flags: ['x'] } }))[0]!.fail).toBeUndefined()
    // 玩家自己拿掉的不補
    const mine = edit(l, '1', (s) => ({ ...s, fail: { text: '糟' } }))
    expect(edit(mine, '1', (s) => ({ ...s, text: '改字' }))[0]!.fail).toEqual({ text: '糟' })
  })
  it('要等兩步都做完的、寫成條件的、選項各接各的', () => {
    const both = [n('1', { success: { set_flags: ['x'] } }), n('2', { success: { set_flags: ['y'] } }), n('3', { requires: { flags: ['x', 'y'] }, success: win })]
    expect(edit(both, '1', lose)[0]!.fail.set_flags).toEqual(['x'])
    const cond = [fork[0]!, n('2', { requires: { any: [{ kind: 'flag', key: 'story:x' }] }, success: win })]
    expect(edit(cond, '1', lose)[0]!.fail.set_flags).toEqual(['x'])
    const opts = [n('1', { kind: 'choice', success: undefined, options: [{ label: 'a', success: { set_flags: ['x'] } }, { label: 'b', success: { set_flags: ['y'] } }] }), n('2', x({ success: win })), n('3', { requires: { flags: ['y'] }, success: { complete: 'other' } })]
    const l = edit(opts, '1', (s) => { s.options[1].fail = { text: '糟' }; return s })
    expect(l[0]!.options.map((o: Rec) => o.fail)).toEqual([undefined, { text: '糟', set_flags: ['y'] }])
  })
  it('最後一步：失敗走到同一個結局；玩家改成別的結局照他的', () => {
    const last = [n('1', { success: { set_flags: ['x'] }, fail: { complete: 'bad' } }), n('2', x({ success: win }))]
    const l = edit(last, '2', lose)
    expect(l[1]!.fail).toEqual({ text: '糟', complete: 'good' })
    expect(edit(last, '2', (s) => ({ ...s, fail: { complete: 'bad' } }))[1]!.fail).toEqual({ complete: 'bad' })
    expect(edit(l, '2', (s) => ({ ...s, fail: { text: '糟', complete: 'bad' } }))[1]!.fail).toEqual({ text: '糟', complete: 'bad' })
  })
  it('走得完的不動：任一就開的、另有失敗走的路、可以再試的', () => {
    const any = [n('1', { success: { set_flags: ['x'] } }), n('2', { success: { set_flags: ['y'] } }), n('3', { requires: { flags_any: ['x', 'y'] }, success: win })]
    expect(edit(any, '1', lose)[0]!.fail).toEqual({ text: '糟' })
    const lost = [...fork, n('4', { requires: { flags_none: ['x'] }, success: { complete: 'bad' } })]
    expect(edit(lost, '1', lose)[0]!.fail).toEqual({ text: '糟' })
    expect(edit(fork, '1', (s) => ({ ...s, fail: { text: '糟', retry: true } }))[0]!.fail).toEqual({ text: '糟', retry: true })
  })
})

describe('事件的觸發時機和地點對不上', () => {
  const event = (triggers: string[], block: unknown): Rec => ({ ...structuredClone((packContent().event as unknown as Rec[]).find((e) => e.id === 'ev_st_hive_alian_errand')!), id: 'ev_i1', triggers, where: { block } })
  const said = (e: Rec): Rec[] => checkEntryInPack(worldCtx(), PACK, 'event', e).self.filter((p) => p.code === 'never')
  it('只寫走進街區、地點是橋接區：提醒一次，不算錯；補上就不提醒', () => {
    const p = said(event(['enter_block'], 'br_lantern_alley'))
    expect(p).toHaveLength(1)
    expect(p[0]).toMatchObject({ level: 'warning', path: 'triggers' })
    expect(p[0]!.msg).toContain('走進橋接區')
    expect(p[0]!.msg).not.toMatch(/[a-z_]{3,}/)
    for (const t of [['enter_block', 'enter_bridge'], ['enter_block', 'walk'], ['enter_block', 'lead']]) expect(said(event(t, 'br_lantern_alley')), t.join()).toEqual([])
    expect(said(event(['enter_block'], ['br_lantern_alley', 'b_hive_atrium']))).toEqual([])
  })
  it('反過來、內海的街區也提醒；查不到的街區不管', () => {
    expect(said(event(['enter_bridge'], 'b_hive_atrium'))).toHaveLength(1)
    const net = (packContent().block as unknown as Rec[]).find((b) => b.net_zone)!
    expect(said(event(['enter_block', 'enter_bridge', 'walk'], net.id))).toHaveLength(1)
    expect(said(event(['enter_block'], 'b_nope'))).toEqual([])
  })
  it('正式包一件都沒有', () => {
    expect(checkWorld(worldCtx(), { trial: false }).problems.filter((p) => p.code === 'never').map((p) => `${p.id}：${p.msg}`)).toEqual([])
  })
})
