// 驗收測試：dev/work/M7-engine-followups-6.md（cpp-architect；dev/work/M7-context-ui.md 的 CU1～CU3，總指揮審定照建議）。
//   CU1 描述的中文名（DescribeDef.name、describers()）、CU2 表單帶句數的建議（x-cpp.listSuggest、FormField.listSuggest）、
//   CU3 任務寫不寫正文（PromptTaskInfo.prose）。不變式 2390～2392（2393 是介面，在 ui/tests/followups/M7-engine-followups-6-ui.test.ts）。

import { describe, expect, it } from 'vitest'
import type { DescField, DescribeDef } from '../../src'
import { fieldTableProblems, formModel, promptsCtx, taskLoreOf } from '../../src'
import { FIELD_TABLES } from '../../data/schemas'
import { CORE_PACK } from '../../data'
import { PROMPT_DEFAULTS } from '../../data/prompts'
import { allFeatures } from '../../src/features'
import { makeGame } from '../../src/testkit'

type Rec = Record<string, any>

const full = () => makeGame({ features: allFeatures(), content: [CORE_PACK], promptDefaults: PROMPT_DEFAULTS } as never).game
const F = (id: string, name: string, more: Partial<DescField> = {}): DescField => ({ id, name, suggest: 10, max: 20, ...more })

// =================================================================================================================================
describe('2390：描述的中文名（CU1）', () => {
  const def = (kind: string, more: Partial<DescribeDef> = {}): DescribeDef => ({
    kind, name: '測試', owner: 'test', role: 'place', rank: 1, fields: [F('look', '樣子')], read: () => null, ...more,
  })

  it('沒寫 name、空字串、不是字串都丟錯，訊息點名 kind 與 owner', () => {
    const d = makeGame().game.k.prompts.desc
    const { name: _drop, ...noName } = def('zz_a')
    void _drop
    expect(() => d.define(noName as DescribeDef)).toThrow(/zz_a.*test.*name|name.*zz_a/)
    expect(() => d.define(def('zz_b', { name: '  ' }))).toThrow(/zz_b/)
    expect(() => d.define(def('zz_c', { name: 3 as never }))).toThrow(/zz_c/)
    d.define(def('zz_d', { name: '測試的地方' }))
    expect(d.get('zz_d')!.name).toBe('測試的地方')
  })

  it('全部的功能裝好時，每一個描述都有中文名（八種）', () => {
    const g = full()
    const names = Object.fromEntries(g.k.prompts.desc.list().map((d) => [d.kind, d.name]))
    expect(names).toEqual({
      pc: '主角與夥伴', npc: '人物', faction: '勢力', district: '區', block: '街區', site: '要地', facility_type: '設施', net_region: '網內的區',
    })
  })

  it('describers() 每一筆帶 name（等於登記的）', () => {
    const g = full()
    const list = g.prompts.describers()
    expect(list.length).toBe(8)
    for (const d of list) {
      expect(typeof d.name === 'string' && d.name.trim() !== '', d.kind).toBe(true)
      expect(d.name, d.kind).toBe(g.k.prompts.desc.get(d.kind)!.name)
    }
  })
})

// =================================================================================================================================
describe('2391：表單帶句數的建議（CU2）', () => {
  const table = (meta: Rec) => ({
    kind: 'faction', 'x-cpp': { category: 'world', group: '勢力', label: '勢力', edit: 'form', order: 1 },
    type: 'object', required: ['id', 'name'],
    properties: {
      id: { type: 'string', 'x-cpp': { label: 'id' } },
      name: { $ref: 'cpp:text', 'x-cpp': { label: '名字' } },
      lines: { type: 'array', items: { type: 'string', maxLength: 4000 }, 'x-cpp': { label: '台詞', widget: 'list', desc: true, suggest: 40, ...meta } },
    },
    examples: [{ id: 'f_a', name: 'A' }, { id: 'f_b', name: 'B', lines: ['一句。'] }],
  })

  it('meta-schema 收 listSuggest 正整數；0、小數、字串被擋', () => {
    expect(fieldTableProblems(table({ listSuggest: 4 }))).toEqual([])
    expect(fieldTableProblems(table({ listSuggest: 0 }))).not.toEqual([])
    expect(fieldTableProblems(table({ listSuggest: 1.5 }))).not.toEqual([])
    expect(fieldTableProblems(table({ listSuggest: '4' }))).not.toEqual([])
  })

  it('formModel 照抄 FormField.listSuggest：npc 的台詞 4、認識的人 8；不是陣列的描述欄位沒有', () => {
    const m = formModel(FIELD_TABLES.npc as never)!
    const f = (key: string) => m.fields.find((x) => x.key === key)!
    expect(f('lines').listSuggest).toBe(4)
    expect(f('knows').listSuggest).toBe(8)
    expect(f('appearance').listSuggest).toBeUndefined()
    expect(f('secret').listSuggest).toBeUndefined()
  })

  it('一致性：登記的描述欄位有 list 的，欄位表的 listSuggest 等於 list.suggest；沒有 list 的不寫', () => {
    const g = full()
    for (const d of g.k.prompts.desc.list().filter((x) => x.kind !== 'pc')) {
      const props = (FIELD_TABLES[d.kind] as Rec).properties as Rec
      for (const field of d.fields) {
        const meta = props[field.id]['x-cpp'] as Rec
        if (field.list) expect(meta.listSuggest, `${d.kind}.${field.id}`).toBe(field.list.suggest)
        else expect(meta.listSuggest, `${d.kind}.${field.id}`).toBeUndefined()
      }
    }
  })
})

// =================================================================================================================================
describe('2392：任務寫不寫正文（CU3）', () => {
  it('PromptTaskInfo.prose 等於 TaskDef.prompt.prose === true；narrate、polish 是 true，judge 是 false', () => {
    const g = full()
    const ctx = promptsCtx(g)
    expect(ctx.tasks.get('narrate')!.prose).toBe(true)
    expect(ctx.tasks.get('polish')!.prose).toBe(true)
    expect(ctx.tasks.get('judge')!.prose).toBe(false)
    for (const [id, info] of ctx.tasks) expect(info.prose, id).toBe(g.tasks.get(id)?.prompt?.prose === true)
  })

  it('預設資料與提示詞組都沒寫 form 時，照 prose 給的 form 和組裝一樣：寫正文的是 full、其他是 brief', () => {
    const g = full()
    const ctx = promptsCtx(g)
    const form = (key: string) => taskLoreOf(null, key, { defaults: g.prompts.defaults, prose: ctx.tasks.get(key)!.prose }).form
    // polish 的預設資料沒有 lore（narrate 寫了 form: full，不拿它驗）
    expect((g.prompts.defaults.tasks.polish as Rec | undefined)?.lore).toBeUndefined()
    expect(form('polish')).toBe('full')
    expect(form('judge')).toBe('brief')
  })
})
