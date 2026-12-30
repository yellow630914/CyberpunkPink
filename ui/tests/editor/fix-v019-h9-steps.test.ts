// v0.1.9 H9：編輯器加任務點，條件自動接上、看得懂（不變式 5176：表單上接續用的條件寫「做完『哪一步』」，不露旗標名；存的照舊是旗標）。
import { createPinia, setActivePinia } from 'pinia'
import type { Pinia } from 'pinia'
import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { createMemoryHistory, createRouter } from 'vue-router'
import { beforeEach, describe, expect, it } from 'vitest'
import { stepFlagNames } from '@engine/src'
import { memoryStorage } from '../../src/lib/packStore'
import { memoryDesigns } from '../../src/lib/designStore'
import { condsText } from '../../src/lib/condKinds'
import { useEditor } from '../../src/stores/editor'
import { useEngine } from '../../src/stores/engine'
import CondList from '../../src/components/editor/CondList.vue'
import FieldRow from '../../src/components/editor/FieldRow.vue'
import ItemList from '../../src/components/editor/ItemList.vue'
import { mountHeadless } from '../helpers/headlessMount'

let pinia: Pinia
let ed: ReturnType<typeof useEditor>
beforeEach(async () => {
  pinia = createPinia()
  setActivePinia(pinia)
  useEngine().newGame({ seed: 3 })
  ed = useEditor()
  ed.useStorage(memoryStorage())
  ed.useDesignStorage(memoryDesigns())
  await ed.load()
  await ed.create('mine')
  ed.setKind('quest')
  ed.add()
  ed.setField(['title'], '一條')
})
const field = () => ed.model!.fields.find((f) => f.key === 'nodes')!
const nodes = (): Array<Record<string, any>> => ed.draft!.nodes as never
function addStep(title: string): void {
  const m = mountHeadless(FieldRow, { field: field(), at: ['nodes'], value: ed.draft!.nodes, parent: ed.draft! }, [pinia])
  m.setup().addItem()
  m.unmount()
  ed.setField(['nodes', nodes().length - 1, 'title'], title)
}
/** 按清單上的按鈕（上移、下移、複製、拿掉） */
function press(go: (s: any) => void): void {
  const m = mountHeadless(ItemList, { field: field(), at: ['nodes'], value: ed.draft!.nodes as unknown[], onCommit: (v: unknown[]) => ed.setField(['nodes'], v) }, [pinia])
  go(m.setup())
  m.unmount()
}
const text = (i: number): string => condsText('story', nodes()[i]!.requires, ed.nameOf, stepFlagNames(nodes()))
const seen = (): string[] => nodes().map((n, i) => `${n.title}：${text(i)}`)

describe('加任務點', () => {
  beforeEach(() => { ed.setField(['nodes', 0, 'title'], '去看看'); addStep('敲門'); addStep('回報') })
  it('新的一步寫「做完上一步」；存得進去、遊戲收', () => {
    expect(seen()).toEqual(['去看看：', '敲門：做完『去看看』', '回報：做完『敲門』'])
    expect(ed.save()!.self.filter((p) => p.level === 'error')).toEqual([])
  })
  it('下移、複製、拿掉：先後跟著改', () => {
    press((s) => s.move(1, 1))
    expect(seen()).toEqual(['去看看：', '回報：做完『去看看』', '敲門：做完『回報』'])
    press((s) => s.copy(1))
    expect(seen()).toEqual(['去看看：', '回報：做完『去看看』', '回報：做完『回報』（第 2 步）', '敲門：做完『回報』（第 3 步）'])
    press((s) => { s.remove(0); s.remove(0) })
    expect(seen().slice(0, 2)).toEqual(['回報：', '回報：做完『回報』（第 1 步）'])
    expect(nodes().map((n) => n.success?.complete)).toEqual([undefined, undefined, true])
  })
  it('打開條件：格子裡是名字；拿掉條件就和上一步同時開放，不會自己長回來', async () => {
    const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:x(.*)*', component: { template: '<i/>' } }] })
    const out = await renderToString(createSSRApp(CondList, { form: 'story', at: ['nodes', 1, 'requires'], value: nodes()[1]!.requires }).use(pinia).use(router))
    expect(out).toContain('value="做完『去看看』"')
    expect(out).not.toContain(`value="${nodes()[1]!.requires.flags[0]}"`)
    ed.setField(['nodes', 1, 'requires'], undefined)
    ed.setField(['nodes', 1, 'text'], '改字')
    addStep('最後')
    expect(seen()).toEqual(['去看看：', '敲門：', '回報：做完『敲門』', '最後：做完『回報』'])
  })
  it('接好之後上一步改成檢定、寫了失敗：失敗也接得下去', () => {
    ed.setField(['nodes', 0, 'kind'], 'check')
    ed.setField(['nodes', 0, 'fail', 'text'], '沒成')
    expect(nodes()[0]!.fail).toEqual({ text: '沒成', set_flags: nodes()[1]!.requires.flags })
  })
})

describe('改分組', () => {
  const id = (): string => String(ed.draft!.id)
  const line = (v: string): void => ed.setField(['line'], v)
  beforeEach(() => { ed.setField(['nodes', 0, 'title'], '去看看'); addStep('敲門') })
  it('還沒存的：代號和旗標跟著換，存得進去；自己打的代號不動', () => {
    line('faction')
    expect(id()).toMatch(/^fc_/)
    expect(ed.sel!.id).toBe(id())
    expect(seen()[1]).toBe('敲門：做完『去看看』')
    expect(JSON.stringify(ed.draft)).not.toContain('oth_')
    expect(ed.save()!.self.filter((p) => p.level === 'error')).toEqual([])
    ed.add(); ed.setField(['id'], 'oth_mine'); line('faction')
    expect(id()).toBe('oth_mine')
    expect(ed.regroup).toBeNull()
  })
  it('複製一份再改：照樣跟著換', () => {
    ed.save(); ed.copy(); line('partner')
    expect(id()).toMatch(/^cp_.*_copy$/)
  })
  it('已經存過的：先問；不換就什麼都不動，換了整個包一起換', () => {
    ed.save()
    const was = id()
    ed.applyEntries([{ kind: 'event', entry: { id: 'event_a', name: 'a', requires: [{ kind: 'quest', quest: was }] } as never }])
    line('faction')
    expect(ed.regroup).toMatchObject({ others: 1 })
    expect(ed.draft).toMatchObject({ id: was, line: 'other' })
    ed.keepGroup()
    expect(ed.regroup).toBeNull()
    line('faction'); ed.changeGroup()
    expect(id()).toMatch(/^fc_/)
    expect(ed.sel!.id).toBe(id())
    expect(ed.pack.content.quest!.map((q) => q.id)).toEqual([id()])
    expect(JSON.stringify(ed.pack.content.event)).toContain(id())
    expect(ed.dirty).toBe(false)
  })
  it('內建的任務：不能換，請玩家複製一份', () => {
    ed.save()
    ed.select('quest', 'oth_blast'); line('faction')
    expect(ed.regroup).toMatchObject({ builtin: true })
    expect(ed.draft!.line).toBe('other')
    ed.copyToGroup()
    expect(id()).toMatch(/^fc_.*_copy$/)
    expect(ed.isNew).toBe(true)
  })
  it('自己打了代號：旗標跟著，步驟照樣接得上', () => {
    ed.setField(['id'], 'oth_mine')
    expect(JSON.stringify(ed.draft)).not.toMatch(/oth_(?!mine)/)
    expect(seen()[1]).toBe('敲門：做完『去看看』')
  })
  it('AI 起草換了線的種類、拿掉舊的：別筆的引用一起換', () => {
    ed.save()
    const old = JSON.parse(JSON.stringify(ed.draft)), quest = { ...old, id: 'fc_new', line: 'faction' }
    ed.applyEntries([{ kind: 'event', entry: { id: 'event_a', name: 'a', requires: [{ kind: 'quest', quest: old.id }] } as never }])
    ed.designPlaced = old
    ed.design = { id: old.id, quest } as never
    expect(ed.placeDesign(true)).toBe(true)
    expect(ed.pack.content.quest!.map((q) => q.id)).toEqual(['fc_new'])
    expect(JSON.stringify(ed.pack.content.event)).toContain('fc_new')
  })
})
