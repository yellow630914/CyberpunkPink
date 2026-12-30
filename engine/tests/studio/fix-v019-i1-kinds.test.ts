// v0.1.9-hotfix I1：編輯器裡把任務點的種類改來改去，寫過的結果不會悄悄失效。
// 不變式 5191：編輯器換任務點的種類時，寫過的東西一樣都不少；引擎會讀的那一邊接得到原本的結果（旗標、結局、報酬），還沒有選項的等加了第一個選項再接上。
// 不變式 5192：任務點與選項裡寫了、引擎不會讀、載入檢查又不說的結果，編輯器提醒一句，不露代號；換錯種類留下來的動作與選項，錯誤寫成編輯器上的名字。
import { describe, expect, it, vi } from 'vitest'
import { FIELD_TABLES } from '../../data/schemas'
import { changeSteps, checkEntryInPack, checkEntryQuick, editStep } from '../../src'
import type { Game } from '../../src'
import { actNode, openNode } from '../../src/features/quest/run'
import { readStore } from '../../src/features/quest/model'
import { closeEvents, commitChanges, packContent, pass } from '../helpers/0cs-pack'
import { PACK, playSeries, worldCtx } from '../helpers/series-design'

vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 })
type Rec = Record<string, any>
const ENDS = [{ id: 'good', title: '成' }, { id: 'bad', title: '敗', failed: true }]
const n = (id: string, more: Rec = {}): Rec => ({ id, title: `步${id}`, kind: 'story', success: {}, ...more })
const edit = (l: Rec[], id: string, more: Rec): Rec[] => (editStep as any)(l, l.map((x) => (x.id === id ? { ...structuredClone(x), ...more } : x)), l.findIndex((x) => x.id === id), ENDS)
const get = (l: Rec[], id: string): Rec => l.find((x) => x.id === id)!
const DC = { attr: 'body', skill: 'negotiate', dc: 12 }
/** 裡面寫過的每一個字與數字（種類不算） */
const wrote = (v: unknown, out: string[] = []): string[] => { if (Array.isArray(v)) v.forEach((x) => wrote(x, out)); else if (v && typeof v === 'object') Object.entries(v).forEach(([k, x]) => { if (k !== 'kind') wrote(x, out) }); else if (v !== undefined && v !== '') out.push(String(v)); return out }
const chain = (): Rec[] => [
  n('1', { kind: 'check', check: DC, success: { text: '進去了。', xp: 5, effects: [{ kind: 'cash', amount: 100 }], set_flags: ['f1'] }, fail: { text: '被擋下。', set_flags: ['f1'] } }),
  n('2', { requires: { flags: ['f1'] }, success: { text: '到了。', complete: 'good' } }),
]

describe('換種類', () => {
  it('改成選擇：還沒有選項時留在原地，加了第一個選項整份搬過去；第二個選項照樣接得下去', () => {
    const wait = edit(chain(), '1', { kind: 'choice' })
    expect(get(wait, '1').success).toEqual(chain()[0]!.success)
    const one = edit(wait, '1', { options: [{ label: '' }] })
    expect(get(one, '1')).toEqual({ id: '1', title: '步1', kind: 'choice', options: [{ label: '', check: DC, success: chain()[0]!.success, fail: chain()[0]!.fail }] })
    const two = edit(one, '1', { options: [...get(one, '1').options, { label: 'b' }] })
    expect(get(two, '1').options[1]).toEqual({ label: 'b', success: { set_flags: ['f1'] } })
  })
  it('改回來：回到原本的樣子；多寫的選項原樣留著', () => {
    const one = edit(edit(chain(), '1', { kind: 'choice' }), '1', { options: [{ label: '' }] })
    expect(edit(one, '1', { kind: 'check' })).toEqual(chain())
    const two = edit(one, '1', { options: [{ ...get(one, '1').options[0], label: 'a' }, { label: 'b', success: { text: '另一條', set_flags: ['f1'] } }] })
    const back = edit(two, '1', { kind: 'check' })
    expect(get(back, '1')).toEqual({ ...chain()[0], options: [{ label: 'a' }, { label: 'b', success: { text: '另一條', set_flags: ['f1'] } }] })
    expect(edit(back, '1', { kind: 'choice' })).toEqual(two)
  })
  it('改成劇情：只搬成功；失敗與檢定留在選項裡，再改回選擇接得回去', () => {
    const pick = edit(edit(chain(), '1', { kind: 'choice' }), '1', { options: [{ label: 'a' }] })
    const story = edit(pick, '1', { kind: 'story' })
    expect(get(story, '1')).toEqual({ id: '1', title: '步1', kind: 'story', success: chain()[0]!.success, options: [{ label: 'a', check: DC, fail: chain()[0]!.fail }] })
    expect(edit(story, '1', { kind: 'choice' })).toEqual(pick)
  })
  it('最後一步：結局跟著搬；第二個選項走到同一個結局；改回來搬走到不是失敗的那個', () => {
    const one = edit(edit(chain(), '2', { kind: 'choice' }), '2', { options: [{ label: 'a' }] })
    expect(get(one, '2').options).toEqual([{ label: 'a', success: { text: '到了。', complete: 'good' } }])
    const two = edit(one, '2', { options: [...get(one, '2').options, { label: 'b' }] })
    expect(get(two, '2').options[1]).toEqual({ label: 'b', success: { complete: 'good' } })
    const l = [chain()[0]!, n('2', { kind: 'choice', success: undefined, requires: { flags: ['f1'] }, options: [{ label: 'a', success: { complete: 'bad' } }, { label: 'b', success: { complete: 'good' } }] })]
    expect(get(edit(l, '2', { kind: 'story' }), '2')).toMatchObject({ success: { complete: 'good' }, options: [{ label: 'a', success: { complete: 'bad' } }, { label: 'b' }] })
  })
  it('還沒有選項時加一步，結局一樣移到新的最後一步；選項刪光再加，接續與結局還在', () => {
    const wait = edit(chain(), '2', { kind: 'choice' })
    const three = changeSteps('oth_t', wait, [...wait, n('3')], ENDS) as Rec[]
    expect(get(three, '3').success).toEqual({ complete: 'good' })
    const one = edit(three, '2', { options: [{ label: 'a' }] })
    expect(get(one, '2').options[0].success).toEqual({ text: '到了。', set_flags: ['oth_t_2'] })
    const last = edit(wait, '2', { options: [{ label: 'a' }] }), none = edit(last, '2', { options: [] })
    expect(get(edit(none, '2', { options: [{ label: 'x' }] }), '2').options).toEqual([{ label: 'x', success: { complete: 'good' } }])
  })
  it('戰鬥與別的種類：同一種動作一起搬，不同種的留著；等別處做完的不搬', () => {
    const foes = { foes: [{ en: 'x', n: 1 }] }
    const l = [n('1', { kind: 'choice', success: undefined, options: [{ label: 'a', combat: foes, success: { complete: 'good' }, fail: { complete: 'bad' } }, { label: 'b' }] })]
    expect(get(edit(l, '1', { kind: 'combat' }), '1')).toMatchObject({ combat: foes, success: { complete: 'good' }, fail: { complete: 'bad' }, options: [{ label: 'a' }, { label: 'b' }] })
    expect(get(edit(l, '1', { kind: 'check' }), '1').options[0]).toEqual({ label: 'a', combat: foes })
    const w = [n('1', { wait_for: { flags: ['x'], text: '等' }, success: { complete: 'good' } })]
    expect(get(edit(w, '1', { kind: 'choice', options: [{ label: 'a' }] }), '1').success).toEqual({ complete: 'good' })
  })
  it('不是選擇的，留下來的選項拿光之後連「選項」那一格都不留（空的也算錯，表單上沒有鈕清得掉）；選擇的照舊留著', () => {
    const l = [n('1', { options: [{ label: 'a', success: { text: '甲' } }, { label: 'b' }] })]
    const one = edit(l, '1', { options: [{ label: 'b' }] })
    expect(get(one, '1').options).toHaveLength(1)
    expect(get(edit(one, '1', { options: [] }), '1')).toEqual(n('1'))
    expect(get(edit([n('1', { kind: 'choice', options: [{ label: 'a' }] })], '1', { options: [] }), '1').options).toEqual([])
  })
  it('正式包每一個任務點換成每一種再換回來：寫過的東西一樣都不少', () => {
    const kinds = ['story', 'check', 'choice', 'combat', 'netfight', 'opinion', 'commission']
    for (const q of packContent().quest as unknown as Rec[]) q.nodes.forEach((x: Rec, i: number) => {
      const had = wrote(q.nodes).sort()
      for (const kind of kinds) {
        const next = (editStep as any)(q.nodes, q.nodes.map((y: Rec, j: number) => (j === i ? { ...y, kind } : y)), i, q.endings) as Rec[]
        const left = wrote(next)
        for (const w of had) { const at = left.indexOf(w); if (at < 0) throw new Error(`${q.id}/${x.id} 換成 ${kind} 少了 ${w}`); left.splice(at, 1) }
        const back = (editStep as any)(next, next.map((y: Rec, j: number) => (j === i ? { ...y, kind: x.kind } : y)), i, q.endings) as Rec[]
        const again = wrote(back)
        for (const w of had) { const at = again.indexOf(w); if (at < 0) throw new Error(`${q.id}/${x.id} 從 ${kind} 換回來少了 ${w}`); again.splice(at, 1) }
      }
    })
  })
})

const quest = (nodes: Rec[]): Rec => ({ id: 'oth_i1k', title: '換種類', line: 'other', start: { kind: 'auto', notice: '有事。' }, nodes, endings: ENDS })

describe('進遊戲玩', () => {
  it('最後一步改成選擇、加兩個選項：選哪一個都走得到結局', () => {
    const base = [n('1', { success: { set_flags: ['oth_i1k_1'] } }), n('2', { requires: { flags: ['oth_i1k_1'] }, success: { complete: 'good' } })]
    let l = edit(base, '2', { kind: 'choice' })
    for (const label of ['a', 'b']) l = edit(l, '2', { options: [...(get(l, '2').options ?? []), { label }] })
    for (const pick of ['a', 'b']) {
      const g: Game = playSeries([{ kind: 'quest', entry: quest(l) }] as never)
      pass(g, 1440); closeEvents(g); commitChanges(g, [{ op: 'map.at', to: null }] as never)
      g.commit(openNode(g.k, g.state, 'oth_i1k', '1')); closeEvents(g)
      g.commit(openNode(g.k, g.state, 'oth_i1k', '2')); g.commit(actNode(g.k, g.state, pick)); closeEvents(g)
      expect('oth_i1k' in readStore(g.state).done, pick).toBe(true)
    }
  })
})

describe('不會發生的結果', () => {
  const said = (nodes: Rec[]): Rec[] => checkEntryQuick(FIELD_TABLES.quest, quest(nodes)).filter((p) => (p.code as string) === 'unread')
  const opts = [{ label: 'a', success: { complete: 'good' } }, { label: 'b', success: { complete: 'good' } }]
  it('選擇寫在任務點自己的、劇情的失敗、走不到的第三種結果、等別處做完的失敗：各提醒一句', () => {
    const cases: Array<[Rec, string[]]> = [
      [n('1', { kind: 'choice', success: { complete: 'good' }, options: opts }), ['nodes[0].success']],
      [n('1', { fail: { text: '糟' } }), ['nodes[0].fail']],
      [n('1', { kind: 'check', check: DC, alt: { text: '別的' } }), ['nodes[0].alt']],
      [n('1', { kind: 'choice', success: undefined, options: [{ ...opts[0], fail: { text: '糟' } }, { ...opts[1], alt: { text: '別的' } }] }), ['nodes[0].options[0].fail', 'nodes[0].options[1].alt']],
      [n('1', { kind: 'choice', success: undefined, options: [opts[0]!, { label: 'c', goes: 'alt', alt: { text: '別的' }, success: { text: '好' } }] }), ['nodes[0].options[1].success']],
      [n('1', { wait_for: { flags: ['x'], text: '等' }, fail: { text: '糟' } }), ['nodes[0].fail']],
      [n('1', { adult_scene: { when: 'fail' } }), ['nodes[0].adult_scene']],
      [n('1', { grade: 3 }), ['nodes[0].grade']],
    ]
    for (const [x, at] of cases) {
      const got = said([x])
      expect(got.map((p) => p.path)).toEqual(at)
      for (const p of got) { expect(p.level).toBe('warning'); expect(p.msg).toContain('步1'); expect(p.msg).not.toMatch(/[a-z_]{2,}/) }
    }
  })
  it('會發生的不提醒；還沒有選項的不提醒（加了就搬過去）', () => {
    const fine = [
      n('1', { kind: 'check', check: { ...DC, alt_on: 'critical' }, fail: { text: '糟' }, alt: { text: '別的' } }),
      n('1', { kind: 'choice', success: undefined, options: [{ label: 'a', check: DC, fail: { text: '糟' } }, { label: 'b', goes: 'alt', alt: { text: '別的' } }] }),
      n('1', { kind: 'choice', success: { complete: 'good' } }),
      n('1', { fail: {} }),
    ]
    for (const x of fine) expect(said([x])).toEqual([])
  })
  it('換錯種類留下來的動作與選項：錯誤寫成編輯器上的名字，指到那一格', () => {
    const p = checkEntryInPack(worldCtx(), PACK, 'quest', quest([n('1', { check: DC, options: opts, success: { complete: 'good' } })])).self.filter((x) => x.msg.includes('用不到'))
    expect(p.map((x) => [x.level, x.at])).toEqual([['error', 'nodes[0].check'], ['error', 'nodes[0].options']])
    for (const x of p) { expect(x.msg).toContain('「步1」的種類是「劇情」'); expect(x.msg).not.toMatch(/[a-z_]{2,}/) }
  })
  it('正式包一格都沒有', () => {
    expect((packContent().quest as unknown as Rec[]).flatMap((q) => checkEntryQuick(FIELD_TABLES.quest, q).filter((p) => (p.code as string) === 'unread').map((p) => `${q.id}：${p.msg}`))).toEqual([])
  })
})
