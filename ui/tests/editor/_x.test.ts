import { it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useEditor } from '../../src/stores/editor'
import { formModel, listEntries } from '@engine/src'
it('x', () => {
  setActivePinia(createPinia())
  const ed = useEditor()
  for (const t of ed.allTabs) for (const k of t.kinds) {
    const p = listEntries(ed.view, k.kind, { tables: ed.tables, pageSize: 1 })
    const m = ed.tables[k.kind] ? formModel(ed.tables[k.kind]!) : null
    const cond: string[] = []; const nul: string[] = []
    const walk = (fs: any[]) => { for (const f of fs) { if (f.onlyWhen) cond.push('only:' + f.path); if (f.requiredWhen) cond.push('req:' + f.path); if (f.nullable) nul.push(f.path); if (f.fields) walk(f.fields) } }
    if (m) walk(m.fields)
    if (k.count) console.log(t.id, k.kind, k.edit, k.count, p.groupable.join('/'), cond.join(','), nul.join(','))
  }
})
