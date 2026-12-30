// v0.1.9 E2c：條件的選單、任務的最後一步、牌子與勢力的名字、代號平常不露、「?」不佔 Tab。
// 不變式 5156：編輯器的表單裡「?」不在 Tab 的順序裡、移過去不自己彈；其他畫面的「?」照舊。
import { createPinia, setActivePinia } from 'pinia'
import type { Pinia } from 'pinia'
import { createSSRApp, h } from 'vue'
import type { Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { createMemoryHistory, createRouter } from 'vue-router'
import { beforeEach, describe, expect, it } from 'vitest'
import type { ContentEntry, WorldPack } from '@engine/src'
import { memoryStorage } from '../../src/lib/packStore'
import { memoryDesigns } from '../../src/lib/designStore'
import { condsText } from '../../src/lib/condKinds'
import { useEditor } from '../../src/stores/editor'
import { useEngine } from '../../src/stores/engine'
import Hint from '../../src/components/Hint.vue'
import CondList from '../../src/components/editor/CondList.vue'
import FieldGroup from '../../src/components/editor/FieldGroup.vue'
import FieldRow from '../../src/components/editor/FieldRow.vue'
import FormHints from '../../src/components/editor/FormHints.vue'
import { mountHeadless } from '../helpers/headlessMount'

const REQ = { flags: ['a'], affinity: { npc_lian: { min: 20 } }, hours: [20, 2], at_home: false }
const Q = { id: 'q_x', name: '一條', kind: 'side', nodes: [{ id: '1', title: '一', kind: 'story', text: 'x', requires: REQ, success: { complete: true } }] } as unknown as ContentEntry
const ITEM = { id: 'it_x', name: '東西', category: 'misc', price: 1, brand_doc: 'zz' } as unknown as ContentEntry
const EV = { id: 'ev_x', name: '事件', category: 'street', scope: 'street', triggers: ['walk'], text: 'x', requires: [{ kind: 'any', of: [{ kind: 'flag', key: 'a' }, { kind: 'not', of: { kind: 'money', min: 30 } }] }], options: [] } as unknown as ContentEntry
const PACK: WorldPack = { format: 'cpp-worldpack', id: 'mine', name: 'mine', version: 1, role: 'player', content: { quest: [Q], item: [ITEM], event: [EV] } }
let pinia: Pinia
let ed: ReturnType<typeof useEditor>
beforeEach(async () => {
  pinia = createPinia()
  setActivePinia(pinia)
  useEngine().newGame({ seed: 3 })
  ed = useEditor()
  const st = memoryStorage()
  await st.put(structuredClone(PACK))
  ed.useStorage(st)
  ed.useDesignStorage(memoryDesigns())
  await ed.load()
  await ed.open('mine')
  ed.setShowAll(false)
})
async function html(c: Component, props: Record<string, unknown> = {}): Promise<string> {
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:x(.*)*', component: { template: '<i/>' } }] })
  return renderToString(createSSRApp(c, props).use(pinia).use(router))
}
const row = (key: string): Promise<string> => html(FieldRow, { field: ed.model!.fields.find((f) => f.key === key)!, at: [key], value: ed.draft![key], parent: ed.draft! })
const nodes = (): Array<Record<string, any>> => ed.draft!.nodes as never

describe('條件的選單', () => {
  it('事件：任一條的一串畫成兩列，種類是選單、有「不成立」，沒有 JSON 格', async () => {
    ed.setKind('event'); ed.select('event', 'ev_x')
    const out = await row('requires')
    expect(out).toContain('data-cond-list')
    expect(out.match(/data-cond-row/g)).toHaveLength(2)
    expect(out).toMatch(/<select[^>]*value="any"[^>]*data-cond-join/)
    expect(out).toContain('data-path="requires[0].of[1].of"')
    expect(out).toContain('常用')
    expect(out).not.toContain('<textarea')
    expect(condsText('either', ed.draft!.requires, ed.nameOf)).toContain(' 或 不成立：')
  })
  it('讀不懂的留 JSON 格，原樣', async () => {
    ed.setKind('event'); ed.select('event', 'ev_x')
    ed.setField(['requires'], 7)
    const out = await row('requires')
    expect(out).toContain('<textarea')
    expect(out).not.toContain('data-cond-list')
  })
  it('任務線的鍵值物件：一個鍵一列；重點寫名字不寫代號', async () => {
    const out = await html(CondList, { form: 'story', at: ['nodes', 0, 'requires'], value: REQ })
    expect(out.match(/data-cond-row/g)).toHaveLength(4)
    expect(out).toContain('data-pair')
    const text = condsText('story', REQ, ed.nameOf)
    expect(text).not.toContain('npc_lian')
    expect(text).toContain('20 以上')
    expect(text).toContain('20～2')
    expect(text).toContain('不成立：')
  })
  it('加、換、拿掉：寫回去的是引擎組的', async () => {
    const got: unknown[] = []
    const m = mountHeadless(CondList, { form: 'story', at: ['nodes', 0, 'requires'], value: REQ, onCommit: (v: unknown) => got.push(v) }, [pinia])
    m.setup().setKind(3, 'immersion')
    m.setup().add()
    m.unmount()
    expect(got[0]).toEqual({ flags: ['a'], affinity: REQ.affinity, hours: [20, 2], immersion: {} })
    expect(Object.keys(got[1] as object).slice(0, 4)).toEqual(Object.keys(REQ))
    expect(Object.keys(got[1] as object)).toHaveLength(5)
  })
})

describe('任務的最後一步', () => {
  it('加一步：結束移到新的最後一步，不用手改', () => {
    ed.setKind('quest'); ed.select('quest', 'q_x')
    const m = mountHeadless(FieldRow, { field: ed.model!.fields.find((f) => f.key === 'nodes')!, at: ['nodes'], value: ed.draft!.nodes, parent: ed.draft! }, [pinia])
    m.setup().addItem()
    m.unmount()
    expect(nodes()).toHaveLength(2)
    expect(nodes()[0]!.success).toEqual({ set_flags: ['q_x_1'] })
    expect(nodes()[1]!.success).toEqual({ complete: true })
    expect(nodes()[0]!.requires).toEqual(REQ)
  })
})

describe('名字與代號', () => {
  it('設計圖的牌子寫名字（無牌、有勢力那筆的）', async () => {
    ed.setKind('blueprint'); ed.add()
    ed.setField(['brand'], 'generic')
    expect(await row('brand')).toContain('無牌')
    ed.setField(['brand'], 'hizakura')
    expect(await row('brand')).toContain(ed.nameOf(['faction'], 'hizakura')!)
  })
  it('敵人沒有勢力寫中文', async () => {
    ed.setKind('enemy'); ed.add()
    ed.setField(['faction'], 'none')
    expect(await row('faction')).toContain('沒有勢力')
  })
  it('物品：沒進表單的代號平常不寫，全部顯示才寫；值原樣留著', async () => {
    ed.setKind('item'); ed.select('item', 'it_x')
    const form = (): Promise<string> => html(FieldGroup, { fields: ed.model!.fields, layout: ed.model!.layout, at: [], value: ed.draft! })
    expect(await form()).not.toContain('brand_doc')
    ed.setField(['price'], 2)
    expect(ed.draft).toMatchObject({ brand_doc: 'zz' })
    ed.setShowAll(true)
    expect(await form()).toContain('brand_doc')
  })
})

describe('說明「?」', () => {
  it('表單裡不佔 Tab；別的畫面照舊', async () => {
    expect(await html({ render: () => h(FormHints, null, () => h(Hint, { text: '說明' })) })).toMatch(/class="hint"[^>]*tabindex="-1"|tabindex="-1"[^>]*class="hint"/)
    expect(await html(Hint, { text: '說明' })).not.toContain('tabindex')
  })
})
