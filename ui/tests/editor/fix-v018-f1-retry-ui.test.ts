// v0.1.8 F1（dev/work/triage-r55.md A1）：任務點失敗之後「可以再試」還是「算做完」，在設計面板選得到，和失敗的句子分開。

import { describe, expect, it } from 'vitest'
import { createSSRApp, h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import type { DesignerNode } from '@engine/src'
import DesignSide from '../../src/components/editor/DesignSide.vue'
import { mountHeadless } from '../helpers/headlessMount'

const CATALOG = { attrs: [{ id: 'charm', name: '魅力', note: '' }], skills: [{ id: 'negotiate', name: '交涉', note: '' }], enemies: [], defeats: [] }
const node = (o: Partial<DesignerNode> = {}): DesignerNode =>
  ({ key: 'ask', text: '', check: { attr: 'charm', skill: 'negotiate', dc: 13 }, fight: { foes: [], defeat: '' }, options: [], success: '', fail: '', ends: '', fail_ends: '', ...o })
const props = (side: DesignerNode) => ({ side, endings: [{ key: 'lost', title: '沒找到', summary: '', failed: true }], catalog: CATALOG })
/** 面板上的「失敗之後」：現在是哪一個，和選了別的、改了句子之後交回的稿。 */
function open(side: DesignerNode) {
  let last: DesignerNode | null = null
  const m = mountHeadless(DesignSide as never, { ...props(side), onChange: (v: DesignerNode) => { last = v } }, [])
  const s = m.setup()
  return { now: s.after as string, again: s.AGAIN as string, choose: (v: string) => { s.setAfter(v); return [last!.retry, last!.fail_ends] }, setFail: (v: string) => { s.setFail(v); return [last!.retry, last!.fail] } }
}

describe('不變式 5096：失敗之後「可以再試」「算做完」「結局」選得到，和失敗的句子分開', () => {
  it('三種都列出來；沒有檢定也沒有戰鬥的沒有這一格', async () => {
    const html = async (side: DesignerNode) => renderToString(createSSRApp({ render: () => h(DesignSide as never, props(side) as never) }))
    const x = await html(node())
    for (const w of ['可以再試', '算做完，接著做下去', '結局：沒找到']) expect(x).toContain(w)
    expect(await html(node({ check: { attr: '', skill: '', dc: 0 } }))).not.toContain('可以再試')
  })
  it('舊的稿照原本的意思：失敗沒寫是可以再試，寫了是算做完', () => {
    const { again } = open(node())
    expect([open(node()).now, open(node({ fail: '他搖頭。' })).now, open(node({ fail_ends: 'lost' })).now, open(node({ fail: '他搖頭。', retry: true })).now]).toEqual([again, '', 'lost', again])
  })
  it('選了交回那兩格；改句子不會變掉選好的', () => {
    const p = open(node({ fail: '他搖頭。' }))
    expect([p.choose(p.again), p.choose(''), p.choose('lost')]).toEqual([[true, ''], [false, ''], [false, 'lost']])
    expect([p.setFail(''), open(node()).setFail('他搖頭。')]).toEqual([[false, ''], [true, '他搖頭。']])
  })
})
