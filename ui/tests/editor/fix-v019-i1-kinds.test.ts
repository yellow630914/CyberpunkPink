// v0.1.9-hotfix I1（不變式 5191，同 engine/tests/studio/fix-v019-i1-kinds.test.ts）：照表單的按法換種類、加選項
import { createPinia, setActivePinia } from 'pinia'
import type { Pinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'
import { memoryStorage } from '../../src/lib/packStore'
import { memoryDesigns } from '../../src/lib/designStore'
import { useEditor } from '../../src/stores/editor'
import { useEngine } from '../../src/stores/engine'
import FieldRow from '../../src/components/editor/FieldRow.vue'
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

describe('換任務點的種類', () => {
  it('改成選擇、按兩次加選項：兩個都走得到結局；改回劇情，結局還在', () => {
    ed.setField(['nodes', 0, 'title'], '去看看')
    addStep('回報')
    ed.setField(['nodes', 1, 'success', 'text'], '好。')
    ed.setField(['nodes', 1, 'kind'], 'choice')
    const f = field().item!.fields!.find((x) => x.key === 'options')!
    for (const label of ['說實話', '說謊']) {
      const m = mountHeadless(FieldRow, { field: f, at: ['nodes', 1, 'options'], value: nodes()[1]!.options, parent: nodes()[1]! }, [pinia])
      m.setup().addItem()
      m.unmount()
      ed.setField(['nodes', 1, 'options', nodes()[1]!.options.length - 1, 'label'], label)
    }
    expect(nodes()[1]!.options).toEqual([{ label: '說實話', success: { text: '好。', complete: true } }, { label: '說謊', success: { complete: true } }])
    expect(nodes()[1]!.success).toBeUndefined()
    expect(ed.save()!.self.filter((p) => p.level === 'error' || p.code === 'unread')).toEqual([])
    ed.setField(['nodes', 1, 'kind'], 'story')
    expect(nodes()[1]!.success).toEqual({ text: '好。', complete: true })
  })
})
