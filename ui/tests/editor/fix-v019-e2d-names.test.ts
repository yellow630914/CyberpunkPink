// v0.1.9 E2d：表單上看得到的是名字、存的照舊是代號（不變式 5165）。觸發點、開放字彙、NPC 日子的 $self、這件委託自己取的連動。
import { createPinia, setActivePinia } from 'pinia'
import type { Pinia } from 'pinia'
import { createSSRApp } from 'vue'
import type { Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { createMemoryHistory, createRouter } from 'vue-router'
import { beforeEach, describe, expect, it } from 'vitest'
import type { ContentEntry, WorldPack } from '@engine/src'
import { memoryStorage } from '../../src/lib/packStore'
import { memoryDesigns } from '../../src/lib/designStore'
import { localRefs, withLocalNames } from '../../src/lib/localRefs'
import { primFrom, primText, wordIn, wordOut } from '../../src/lib/formShow'
import { useEditor } from '../../src/stores/editor'
import { useEngine } from '../../src/stores/engine'
import FieldRow from '../../src/components/editor/FieldRow.vue'
import PassiveList from '../../src/components/editor/PassiveList.vue'
import PlainInput from '../../src/components/editor/PlainInput.vue'
import RefInput from '../../src/components/editor/RefInput.vue'
import { mountHeadless } from '../helpers/headlessMount'

const EV = { id: 'ev_x', name: '事件', category: 'favor', scope: 'street', triggers: ['walk', 'my_point'], where: { district: ['hive'], my_key: 'abc' }, text: 'x', options: [] }
const SCOPE = { id: 'mine_scope', name: '自己的範圍', triggers: { my_point: 1, other: 0.5 }, trigger_names: { my_point: '我的時機' } }
const MAP = { id: 'map_x', name: '圖', kind: 'my_kind', fits: ['steal_data', 'my_job'], sheets: [{ id: 'one', name: '一樓', layout: [], links: [{ to: 'two' }] }, { id: 'two', name: '二樓', layout: [] }] }
const LIFE = { id: 'nl_x', name: '日子', requires: [{ kind: 'affinity', key: '$self', min: 20 }] }
const PACK = { format: 'cpp-worldpack', id: 'mine', name: 'mine', version: 1, role: 'player', content: { event: [EV], event_scope: [SCOPE], special_map: [MAP], npc_life: [LIFE] } } as unknown as WorldPack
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
const field = (key: string) => ed.model!.fields.find((f) => f.key === key)!
const row = (key: string, draft: ContentEntry = ed.draft!): Promise<string> => html(FieldRow, { field: field(key), at: [key], value: draft[key], parent: draft })

describe('觸發點的名字', () => {
  it('選項寫名字、代號在提示裡；沒取名字的顯示原字；換成自己的範圍用那個範圍取的名字', async () => {
    ed.setKind('event'); ed.select('event', 'ev_x')
    const out = await row('triggers')
    expect(out).toMatch(/title="walk"[^>]*>在街區裡走動</)
    expect(out).toMatch(/title="my_point"[^>]*>my_point</)
    const mine = await row('triggers', { ...ed.draft!, scope: 'mine_scope' } as ContentEntry)
    expect(mine).toMatch(/title="my_point"[^>]*>我的時機</)
    expect(mine).toMatch(/title="other"[^>]*>other</)
  })
})

describe('開放字彙與引用', () => {
  it('地圖的種類、適合的委託：認得的寫名字，自己取的照原字、不標找不到', async () => {
    ed.setKind('special_map'); ed.select('special_map', 'map_x')
    const kind = await row('kind')
    expect(kind).toContain('value="my_kind"')
    expect(kind).not.toContain('data-ref-lost')
    const fits = await row('fits')
    expect(fits).toContain('value="竊密（資料）"')
    expect(fits).toContain('value="my_job"')
    expect(fits).not.toContain('data-ref-lost')
  })
  it('選名字存代號；自己打的字照存；數字與是非照舊是數字與是非', async () => {
    ed.setKind('special_map'); ed.select('special_map', 'map_x')
    const m = mountHeadless(RefInput, { value: undefined, extra: [{ id: 'warehouse', name: '倉庫' }] }, [pinia])
    const s = m.setup() as { idOf: (t: string) => string | undefined }
    expect(s.idOf('倉庫')).toBe('warehouse')
    expect(s.idOf('我的廠房')).toBe('我的廠房')
    m.unmount()
    expect(primText(true)).toBe('是')
    expect(primFrom('是', ['boolean', 'string'])).toBe(true)
    expect(primFrom('是', ['string'])).toBe('是')
    const p = await html(PlainInput, { field: { key: 'v', label: '值', widget: 'json', node: { type: ['boolean', 'number', 'string'] } }, value: false })
    expect(p).toContain('value="否"')
  })
  it('觸發點帶的條件：名字與值都照那一個名字顯示，自己的照原字', async () => {
    ed.setKind('event'); ed.select('event', 'ev_x')
    const out = await html(FieldRow, { field: field('where'), at: ['where'], value: ed.draft!.where, parent: ed.draft! })
    expect(out).toMatch(/title="district"[^>]*>區</)
    expect(out).toContain('value="蜂巢"')
    expect(out).toMatch(/title="my_key"[^>]*>my_key</)
    expect(out).toContain('value="abc"')
  })
  it('別處自己取的編號：地圖的另一張圖、委託的連動用自己的名字', () => {
    const f = (key: string) => ({ key, widget: 'text' }) as never
    expect(localRefs(f('to'), {}, 'special_map', MAP, () => null)).toEqual([{ id: 'one', name: '一樓' }, { id: 'two', name: '二樓' }])
    expect(localRefs(f('gives'), {}, 'commission', { links: { a: { name: '找到了' }, b: {} } }, () => null)).toEqual([{ id: 'a', name: '找到了' }])
    expect(localRefs(f('name'), {}, 'commission', {}, () => null)).toBeNull()
    // 系列的分段列的是自己的成員；收著的卡也寫名字，那一筆本身不動
    const series = { members: [{ type: 'commission', id: 'c_a' }, { type: 'event', id: 'e_b' }] }
    expect(localRefs({ key: 'members', widget: 'tags' } as never, {}, 'series', series, (_k, id) => (id === 'c_a' ? { id, name: '收租' } : null) as never)).toEqual([{ id: 'c_a', name: '收租' }, { id: 'e_b', name: 'e_b' }])
    const link = { to: 'two', at: 'd1' }
    expect(withLocalNames([f('to'), f('at')], link, 'special_map', MAP, () => null)).toEqual({ to: '二樓', at: 'd1' })
    expect(link.to).toBe('two')
  })
  it('狀態的種類寫名字、打名字存代號', () => {
    const w = [{ id: 'mark', name: '標記' }]
    expect(wordIn(w, 'mark')).toBe('標記')
    expect(wordOut(w, '標記')).toBe('mark')
    expect(wordOut(w, 'tag:x')).toBe('tag:x')
  })
  it('被動效果：修正、屬性、衍生數值、基本功都寫名字', async () => {
    ed.setKind('perk')
    const out = await html(PassiveList, { at: ['effects'], value: [{ mod: 'evade', amount: 1 }, { attr: 'body', amount: 1 }, { stat: 'net_load_decay', amount: 1 }, { check: { skills: ['stealth'], tags: ['place:hive', 'mine'] }, amount: 1 }] })
    for (const n of ['迴避', '體格', '內海感載消退', '在蜂巢', 'mine']) expect(out).toContain(`value="${n}"`)
    expect(out).not.toContain('data-ref-lost')
  })
})

describe('NPC 日子裡的那個人自己', () => {
  it('$self 顯示「那個人自己」，選回來存 $self；別的種類不列', async () => {
    ed.setKind('npc_life')
    expect(await html(RefInput, { value: '$self', kinds: ['npc'] })).toContain('value="那個人自己"')
    const m = mountHeadless(RefInput, { value: '$self', kinds: ['npc'] }, [pinia])
    expect((m.setup() as { idOf: (t: string) => string | undefined }).idOf('那個人自己')).toBe('$self')
    m.unmount()
    ed.setKind('event')
    expect(await html(RefInput, { value: '$self', kinds: ['npc'] })).toContain('value="$self"')
  })
})
