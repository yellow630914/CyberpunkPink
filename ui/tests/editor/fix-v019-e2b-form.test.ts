// v0.1.9 E2b：編輯器的表單與分類。資料用真的基本世界與欄位表；畫面用伺服器端渲染看 HTML。
// 不變式 5152：表單收起來的欄位一個都沒有少：攤開的加上「更多欄位」找得到的，等於欄位表裡現在能寫的每一格。
// 不變式 5153：打開任何一筆、什麼都沒改，內容一個字也不變；讀不懂的留 JSON 格。
import { createPinia, setActivePinia } from 'pinia'
import type { Pinia } from 'pinia'
import { createSSRApp } from 'vue'
import type { Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { createMemoryHistory, createRouter } from 'vue-router'
import { beforeEach, describe, expect, it } from 'vitest'
import { FIELD_TABLES } from '@engine/data/schemas'
import type { ContentEntry, FormField, WorldPack } from '@engine/src'
import { formModel, splitFields } from '@engine/src'
import { memoryStorage } from '../../src/lib/packStore'
import { memoryDesigns } from '../../src/lib/designStore'
import { cardHead, findMore, formShow, isUnder, primFrom, stepUnder, summaryOf } from '../../src/lib/formShow'
import { useEditor } from '../../src/stores/editor'
import { useEngine } from '../../src/stores/engine'
import EntryList from '../../src/components/editor/EntryList.vue'
import FieldGroup from '../../src/components/editor/FieldGroup.vue'
import FieldRow from '../../src/components/editor/FieldRow.vue'
import ItemList from '../../src/components/editor/ItemList.vue'
import KindPicker from '../../src/components/editor/KindPicker.vue'
import MapList from '../../src/components/editor/MapList.vue'
import { mountHeadless } from '../helpers/headlessMount'

const ODD = { id: 'ev_odd', name: '怪事件', category: 'street', scope: 'street', triggers: ['walk'], text: 'x', options: [{ id: 'a', text: '推', check: [1, 2, 3, 4], outcomes: { any: ['奇怪', { kind: 'no_such_kind', a: 1 }] } }] } as unknown as ContentEntry
const PACK: WorldPack = { format: 'cpp-worldpack', id: 'mine', name: 'mine', version: 1, role: 'player', content: { event: [ODD], tuning: [{ id: 'tn_x', name: '自己的' } as unknown as ContentEntry] } }
let pinia: Pinia
let ed: ReturnType<typeof useEditor>
beforeEach(async () => {
  pinia = createPinia()
  setActivePinia(pinia)
  useEngine().newGame({ seed: 3 })
  ed = useEditor()
  const st = memoryStorage()
  await st.put(PACK)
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
const form = (): Promise<string> => html(FieldGroup, { fields: ed.model!.fields, layout: ed.model!.layout, at: [], value: ed.draft! })
const row = (key: string, extra: Record<string, unknown> = {}): Promise<string> => html(FieldRow, { field: ed.model!.fields.find((f) => f.key === key)!, at: [key], value: ed.draft![key], parent: ed.draft!, ...extra })
const field = (kind: string, path: string): FormField => path.split('.').reduce<FormField>((f, k) => (k === '[]' ? f.item! : (f.fields ?? []).find((x) => x.key === k)!), { fields: formModel((FIELD_TABLES as never)[kind])!.fields } as unknown as FormField)

describe('表單：先看到常用的，其餘找得到', () => {
  it('新增 NPC 第一眼只有常用的 8 格；收著的加起來一格不少；全部顯示就全部寫出來', async () => {
    ed.setKind('npc'); ed.add()
    const m = ed.model!
    const s = splitFields(m.fields, m.layout, ed.draft!)
    expect(s.shown.map((f) => f.key)).toEqual(m.layout.common)
    const usable = m.fields.filter((f) => f.onlyWhen === undefined).map((f) => f.key)
    const all = [...s.shown, ...s.more.flatMap((g) => g.fields)].map((f) => f.key)
    expect(usable.filter((k) => !all.includes(k))).toEqual([])
    const out = await form()
    expect(out).not.toContain('data-path="appearance"')
    expect(out).not.toContain('data-field-key')
    expect(out).toContain('data-more-fields')
    ed.setShowAll(true)
    const full = await form()
    expect(usable.filter((k) => !full.includes(`data-path="${k}"`))).toEqual([])
    expect(full).toContain('data-field-key')
    ed.setShowAll(false)
  })
  it('按出來的留著、照分層的順序；沒打字不列別的種類才用的組，打字找得到', () => {
    const m = field('quest', 'nodes.[]')
    const split = splitFields(m.fields!, m.layout!, { kind: 'story' })
    const shown = formShow(split, m.layout!, new Set(['deadline'])).shown.map((f) => f.key)
    expect(shown).toContain('deadline')
    const more = formShow(split, m.layout!, new Set(['deadline'])).more
    expect(more.flatMap((g) => g.fields).some((f) => f.key === 'deadline')).toBe(false)
    expect(findMore(more, '').some((g) => g.off)).toBe(false)
    expect(findMore(more, 'netfight').flatMap((g) => g.fields.map((f) => f.key))).toContain('netfight')
  })
  it('有錯的欄位自己出現', async () => {
    ed.setKind('npc'); ed.add()
    ed.setField(['sink'], -5); ed.setField(['name'], 'x')
    ed.save()
    expect(await form()).toContain('data-path="sink"')
  })
})

describe('形狀固定的不留 JSON 格', () => {
  it('屬性六格、基本功逐項、出沒表一筆一張卡；打開時先收成一行重點', async () => {
    ed.setKind('npc'); ed.select('npc', 'npc_lian')
    const attrs = ed.model!.fields.find((f) => f.key === 'attrs')!
    expect(summaryOf(attrs, { body: 10, reflex: 9 }, ed.nameOf)).toBe('體格 10・反應 9')
    const shut = await form()
    expect(shut.match(/data-gist/g)!.length).toBeGreaterThanOrEqual(3)
    expect(shut).toContain('體格 10')
    expect(shut).not.toContain('aria-label="JSON"')
    const six = await row('attrs')
    expect(six.match(/data-map-key/g)).toHaveLength(6)
    expect(await row('skills')).toContain('data-map-add')
    const haunts = await row('haunts')
    expect(haunts).toContain('data-card-head'); expect(haunts).not.toContain('aria-label="JSON"')
    expect(field('npc', 'haunts.[].time').item!.options!.map((o) => o.label)).toContain('清晨')
  })
  it('加一項用空白值、拿掉就沒有那個鍵', () => {
    const got: unknown[] = []
    const f = field('npc', 'skills')
    const m = mountHeadless(MapList, { field: f, at: ['skills'], value: { brawl: 2 }, onCommit: (v: unknown) => got.push(v) }, [pinia])
    m.setup().add('firearms'); m.setup().drop('brawl')
    expect(got).toEqual([{ brawl: 2, firearms: 0 }, {}])
    m.unmount()
  })
  it('一個值或一串：收數字的寫成數字，收字的不動', () => {
    expect(primFrom('12', ['number', 'string'])).toBe(12)
    expect(primFrom('12', ['string'])).toBe('12')
    expect(primFrom('true', ['boolean', 'string'])).toBe(true)
    expect(primFrom('tier*2', ['number', 'string'])).toBe('tier*2')
  })
  it('整組住處沒寫時「區」不標必填，寫了其中一格才標', async () => {
    ed.setKind('npc'); ed.add()
    expect((await row('home')).includes('title="必填"')).toBe(false)
    ed.setField(['home'], { block: 'b_hive_atrium' })
    expect((await row('home')).includes('title="必填"')).toBe(true)
  })
})

describe('選單與讀不懂的內容', () => {
  it('讀不懂的檢定、不認得的效果留 JSON 格；打開不改內容', async () => {
    ed.select('event', 'ev_odd')
    const before = JSON.stringify(ed.draft)
    const opt = field('event', 'options.[]')
    const v = (ed.draft!.options as Record<string, unknown>[])[0]!
    const out = await html(FieldRow, { field: opt, at: ['options', 0], value: v, parent: {}, bare: true })
    expect(out).not.toContain('data-check-skill')
    expect(out.match(/data-effect-json/g)).toHaveLength(2)
    expect(JSON.stringify(ed.draft)).toBe(before)
    expect(ed.dirty).toBe(false)
  })
  it('檢定先只有基本功，選了才有屬性與難度；效果選了種類才有那一種的格子', async () => {
    const opt = field('event', 'options.[]')
    const draw = (v: Record<string, unknown>): Promise<string> => html(FieldRow, { field: opt, at: ['options', 0], value: v, parent: {}, bare: true })
    const none = await draw({ id: 'a', text: 'x' })
    expect(none).toContain('data-check-skill'); expect(none).not.toContain('data-check-dc')
    const some = await draw({ id: 'a', text: 'x', check: ['brawl', 'normal'], outcomes: { success: [{ kind: 'cash', amount: 5 }] } })
    expect(some).toContain('data-check-dc'); expect(some).toContain('格鬥')
    expect(some).toContain('data-path="options[0].outcomes.success[0].amount"')
  })
})

describe('一張一張收著的清單', () => {
  it('收著時看得到標題與重點，內容不先畫；移動時打開的還是同一張', async () => {
    const f = field('event', 'options')
    const two = [{ id: 'a', text: '推開他', check: ['brawl', 'hard'] }, { id: 'b', text: '走開' }]
    expect(cardHead(f.item!, two[0], ed.nameOf)).toEqual({ title: '推開他', notes: ['格鬥 困難'] })
    const out = await html(ItemList, { field: f, at: ['options'], value: two })
    expect(out).toContain('推開他'); expect(out).not.toContain('data-check')
    const got: unknown[][] = []
    const m = mountHeadless(ItemList, { field: f, at: ['options'], value: two, onCommit: (v: unknown[]) => got.push(v) }, [pinia])
    const s = m.setup()
    const first = (s.ids.value ?? s.ids)[0]
    s.toggle(first); s.move(0, 1)
    expect(got[0]!.map((x) => (x as { id: string }).id)).toEqual(['b', 'a'])
    expect((s.ids.value ?? s.ids)[1]).toBe(first)
    s.remove(0); expect(got).toHaveLength(1)
    s.remove(0); expect(got).toHaveLength(2)
    m.unmount()
  })
  it('路徑：在不在這一格底下', () => {
    expect(stepUnder(['nodes'], 'nodes[2].title')).toBe(2)
    expect(stepUnder([], 'home.block')).toBe('home')
    expect(isUnder(['nodes', 1], 'nodes[2].title')).toBe(false)
    expect(isUnder(['nodes', 2], 'nodes[2]')).toBe(true)
  })
})

describe('分類與清單', () => {
  it('平常只列常用的；進階裡自己包寫過的、正在看的照樣列；每一種都找得到', async () => {
    const all = [...ed.kindRows.common, ...ed.kindRows.more].flatMap((g) => g.kinds.map((k) => k.kind))
    expect(all.sort()).toEqual(ed.allTabs.flatMap((t) => t.kinds.map((k) => k.kind)).sort())
    const out = await html(KindPicker, { modelValue: true })
    expect(out).toContain('data-kind="npc"')
    expect(out).toContain('data-kind="tuning"')
    expect(out).not.toContain('data-kind="vehicle_rule"')
    const m = mountHeadless(KindPicker, { modelValue: true }, [pinia])
    const s = m.setup(); (s.q.value === undefined ? (s.q = 'vehicle_rule') : (s.q.value = 'vehicle_rule'))
    expect(JSON.stringify(s.more.value ?? s.more)).toContain('vehicle_rule')
    m.unmount()
  })
  it('還沒存的那一筆：沒打名字寫「未命名」，打了就是那個名字', async () => {
    ed.setKind('npc'); ed.add()
    expect(ed.draftTitle).toBe('未命名')
    expect(await html(EntryList)).toContain('未命名')
    ed.setField(['name'], '小測')
    expect(await html(EntryList)).toContain('小測')
  })
  it('引用查不到當場標；$ 開頭的不標', async () => {
    ed.setKind('npc'); ed.add()
    ed.setField(['faction'], 'no_such')
    expect(await row('faction')).toContain('data-ref-lost')
    ed.setField(['faction'], '$a')
    expect(await row('faction')).not.toContain('data-ref-lost')
  })
})
