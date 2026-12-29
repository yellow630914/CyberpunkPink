// v0.1.9 E2a：世界編輯器欄位分層的資料與表單模型（dev/work/v019-plan.md「減量方案」、dev/work/v019-editor-ux.md 壞 4）。不變式 5121～5125：
// 每一種表單的每一個欄位（連同巢狀的物件）不是常用就是在某一組裡，沒有漏掉的；載入時必填的在常用。
// 分層只管顯示：任務點寫了別種的欄位，即時檢查的結果和沒有分層時一樣，欄位也照樣看得到。

import { describe, expect, it } from 'vitest'
import type { FieldTable, FormField, FormModel, ParamTable } from '../../src'
import { AUTO_KEYS, blankEntry, blankField, blankItem, checkEntry, fieldTableProblems, formModel, kindCatalog, paramIndex, paramTableProblems, readCheck, splitFields, writeCheck } from '../../src'
import { allFeatures } from '../../src/features'
import { eventBodyProblems } from '../../src/features/director/body'
import { npcEntryProblems } from '../../src/features/npcs/model'
import { makeGame } from '../../src/testkit'
import { CORE_PACK } from '../../data'
import { FIELD_TABLES } from '../../data/schemas'
import { PARAM_TABLES } from '../../data/schemas/params/index'

const MODELS: FormModel[] = Object.values(FIELD_TABLES).map((t) => formModel(t)!)
const model = (kind: string): FormModel => MODELS.find((m) => m.kind === kind)!
const keys = (list: readonly FormField[]): string[] => list.map((f) => f.key)
const at = (list: readonly FormField[], key: string): FormField => list.find((f) => f.key === key)!

/** 表單裡每一格有 fields 的物件（最外層、巢狀、清單的一筆、每一種 variant）。 */
function groupsOf(m: FormModel): Array<{ path: string; fields: FormField[]; layout: FormModel['layout'] | undefined }> {
  const out: ReturnType<typeof groupsOf> = [{ path: m.kind, fields: m.fields, layout: m.layout }]
  const seen = new Set<string>()
  const walk = (f: FormField, path: string): void => {
    if (seen.has(path)) return
    seen.add(path)
    if (f.fields) {
      out.push({ path, fields: f.fields, layout: f.layout })
      for (const c of f.fields) walk(c, `${path}.${c.key}`)
    }
    if (f.item) walk(f.item, `${path}[]`)
    for (const v of f.variants ?? []) for (const c of v.fields) walk(c, `${path}<${v.kind}>.${c.key}`)
  }
  for (const f of m.fields) walk(f, `${m.kind}.${f.key}`)
  return out
}

describe('E2a：每一種表單的分層', () => {
  it('不變式 5121：每一格物件的每一個欄位，不是常用就是在某一組裡，剛好一次；必填的在常用；組名都有字', () => {
    const bad: string[] = []
    let count = 0
    for (const m of MODELS) for (const g of groupsOf(m)) {
      count++
      const listed = [...(g.layout?.common ?? []), ...(g.layout?.more ?? []).flatMap((x) => x.keys)]
      if ([...listed].sort().join() !== keys(g.fields).sort().join()) bad.push(`${g.path}：漏了或多了欄位`)
      for (const f of g.fields) if (f.required && !AUTO_KEYS.includes(f.key) && !g.layout!.common.includes(f.key)) bad.push(`${g.path}.${f.key}：必填的不在常用`)
      for (const x of g.layout?.more ?? []) if (x.label.trim() === '' || x.label.length > 12 || x.keys.length === 0) bad.push(`${g.path}：組名「${x.label}」`)
    }
    expect(bad).toEqual([])
    expect(count).toBeGreaterThan(MODELS.length)
  })

  it('一格超過 10 個欄位的都分了組；一開始看得到的最多 10 格（必填更多的照必填）', () => {
    const bad = MODELS.flatMap(groupsOf).filter((g) => {
      const required = g.fields.filter((f) => f.required).length
      return g.fields.length > 10 && g.layout!.common.length > Math.max(10, required)
    }).map((g) => `${g.path}：${g.layout!.common.length} / ${g.fields.length}`)
    expect(bad).toEqual([])
  })

  it('常用的內容 15～20 種，都是表單編輯的；規則表全部是進階；每一張欄位表都寫了 tier', () => {
    expect(Object.values(FIELD_TABLES).filter((t) => t['x-cpp'].tier === undefined).map((t) => t.kind)).toEqual([])
    const common = MODELS.filter((m) => m.tier === 'common')
    expect(common.length).toBeGreaterThanOrEqual(15)
    expect(common.length).toBeLessThanOrEqual(20)
    expect(common.filter((m) => m.edit !== 'form').map((m) => m.kind)).toEqual([])
    expect(MODELS.filter((m) => m.category === 'rules' && m.tier !== 'advanced').map((m) => m.kind)).toEqual([])
    expect(common.map((m) => m.kind)).toEqual(expect.arrayContaining(['npc', 'item', 'event', 'quest', 'shop', 'enemy', 'faction', 'lore_entry']))
  })

  it('人物的常用：名字、性別、年齡、身分、職業、勢力、住處、個性描述；描述那一段自己一組', () => {
    const m = model('npc')
    expect(m.layout.common).toEqual(['name', 'gender', 'age', 'kind', 'occupation', 'faction', 'home', 'personality'])
    expect(m.layout.more.map((g) => g.label)).toContain(m.descGroup!.label)
  })

  it('欄位表檢查：漏掉、寫兩次、不存在、必填收起來、條件看了別的欄位都說得出來', () => {
    const t = structuredClone(FIELD_TABLES.lead!) as FieldTable
    const layout = t['x-cpp'].layout!
    layout.common = ['hint', 'hint', 'nope', ...layout.common.filter((k) => k !== 'hint' && k !== 'name' && k !== 'truth')]
    layout.more.push({ label: '名字', keys: ['name'] }, { label: '別的', when: { ghost: 'present' }, keys: [] })
    const said = fieldTableProblems(t, 'lead').map((p) => p.msg).join('\n')
    for (const part of ['nope 不是', 'hint 寫了兩次', '漏了：truth', '必填的要在常用：name', 'ghost 不是']) expect(said).toContain(part)
  })
})

describe('E2a：任務點選了哪一種，才攤開那一種的欄位', () => {
  const node = (): FormField => at(model('quest').fields, 'nodes').item!
  const shown = (v: Record<string, unknown>): string[] => keys(splitFields(node().fields!, node().layout!, v).shown)

  it('每一種任務點攤開的都不超過 10 格；別種的收在標了 off 的組，編號不在常用', () => {
    const OWN: Record<string, string[]> = {
      story: ['success'], check: ['check', 'success', 'fail'], choice: ['options'], combat: ['combat', 'success', 'fail'], netfight: ['netfight', 'success', 'fail'],
      opinion: ['opinion', 'success', 'fail'], commission: ['commission', 'variants', 'success', 'fail'],
    }
    const base = ['title', 'kind', 'text', 'at', 'requires']
    expect(at(node().fields!, 'kind').options!.map((o) => o.value).sort()).toEqual(Object.keys(OWN).sort())
    for (const [kind, own] of Object.entries(OWN)) {
      expect(shown({ id: 'n1', kind }), kind).toEqual([...base, ...own])
      const { more } = splitFields(node().fields!, node().layout!, { id: 'n1', kind })
      const off = more.filter((g) => g.off).flatMap((g) => keys(g.fields))
      expect(off, kind).not.toEqual(expect.arrayContaining(own))
      expect(more.filter((g) => !g.off).flatMap((g) => keys(g.fields)), kind).toContain('id')
    }
    expect(splitFields(node().fields!, node().layout!, { kind: 'story' }).more.filter((g) => g.off).map((g) => g.label)).toEqual(expect.arrayContaining(['檢定', '選項', '現實戰鬥', '網內戰鬥', '輿論戰', '委託']))
  })

  it('不變式 5122：寫了不合種類的內容照樣看得到、不刪；即時檢查和沒有分層的欄位表說的一樣', () => {
    const v = { id: 'n1', title: '一', kind: 'story', text: '……', success: { goes: '__end' }, combat: { foes: [] } }
    expect(shown(v)).toContain('combat')
    const bare = JSON.parse(JSON.stringify(FIELD_TABLES.quest!), (k, x: unknown) => (k === 'layout' ? undefined : x)) as FieldTable
    const quest = { ...FIELD_TABLES.quest!.examples[0]!, nodes: [v] }
    const before = structuredClone(quest)
    expect(checkEntry(FIELD_TABLES.quest!, quest)).toEqual(checkEntry(bare, quest))
    expect(quest).toEqual(before)
  })

  it('不變式 5123：攤開的加上收起來的就是全部；只在條件成立時寫、條件不成立又沒填的才藏', () => {
    for (const m of MODELS) for (const ex of FIELD_TABLES[m.kind]!.examples) {
      const { shown: open, more } = splitFields(m.fields, m.layout, ex)
      const all = [...open, ...more.flatMap((g) => g.fields)]
      expect(new Set(keys(all)).size, m.kind).toBe(all.length)
      for (const f of m.fields) if (!all.includes(f)) expect([f.onlyWhen !== undefined, ex[f.key]], `${m.kind}.${f.key}`).toEqual([true, undefined])
      for (const key of Object.keys(ex)) if (!AUTO_KEYS.includes(key) && m.fields.some((f) => f.key === key)) expect(keys(all), `${m.kind}.${key}`).toContain(key)
    }
  })

  it('開頭與期限每一種各有自己的欄位（variants）', () => {
    const start = at(model('quest').fields, 'start')
    expect(start.variants!.length).toBeGreaterThan(1)
    for (const v of start.variants!) {
      expect(v.label.trim(), v.kind).not.toBe('')
      expect(keys(v.fields), v.kind).not.toContain('kind')
    }
  })

  it('加一筆任務點、選項：編號接著編、不重複', () => {
    const t = FIELD_TABLES.quest!
    expect((blankItem(t, node(), []) as { id: string }).id).toBe('1')
    expect((blankItem(t, node(), [{ id: '1' }, { id: '4' }, { id: '2' }]) as { id: string }).id).toBe('5')
    expect((blankItem(t, node(), [{ id: 'n1' }, { id: 'n2' }]) as { id: string }).id).toBe('n3')
    expect({ ...(blankItem(t, node(), []) as object), id: '' }).toEqual({ ...(blankField(t, node()) as object), id: '' })
  })
})

describe('E2a：檢定的三格', () => {
  const optionCheck = (): FormField => at(at(model('event').fields, 'options').item!.fields!, 'check')
  const nodeCheck = (): FormField => at(at(model('quest').fields, 'nodes').item!.fields!, 'check')

  it('事件（陣列）、任務（物件）都給基本功、屬性、難度；難度選單六檔，收名字的給名字、只收數字的給數字', () => {
    for (const f of [optionCheck(), nodeCheck()]) {
      expect(keys(f.check!.fields)).toEqual(['skill', 'attr', 'dc'])
      expect(f.check!.fields[0].ref).toEqual(['skill'])
      expect(f.check!.fields[1].options!.map((o) => o.label)).toEqual(['體格', '反應', '技術', '智識', '意志', '魅力'])
      expect(f.check!.dcs.map((d) => d.dc)).toEqual([10, 13, 16, 19, 22, 25])
    }
    expect(optionCheck().check!.dcs[1]).toEqual({ value: 'normal', label: '普通', dc: 13 })
    expect(nodeCheck().check!.dcs[1]).toEqual({ value: 13, label: '普通', dc: 13 })
  })

  it('讀了再寫回去一樣；物件寫法的其他欄位照留；讀不懂的回 null；沒選基本功就是不擲', () => {
    const tuple = optionCheck().check!
    for (const raw of [['stealth', 'reflex', 'hard'], ['stealth', 14]]) expect(writeCheck(tuple, readCheck('tuple', raw)!, raw)).toEqual(raw)
    const object = nodeCheck().check!
    const raw = { skill: 'stealth', attr: 'reflex', dc: 16, dc_if: [{ requires: {}, dc: 13 }], alt_on: 'fumble' }
    expect(writeCheck(object, readCheck('object', raw)!, raw)).toEqual(raw)
    expect(writeCheck(object, { ...readCheck('object', raw)!, dc: 19 }, raw)).toEqual({ ...raw, dc: 19 })
    expect(readCheck('tuple', ['stealth'])).toBeNull()
    expect(readCheck('tuple', { skill: 'x' })).toBeNull()
    expect(writeCheck(tuple, {}, undefined)).toBeUndefined()
    expect(writeCheck(tuple, { skill: 'stealth' })).toEqual(['stealth', 'normal'])
    expect(writeCheck(object, { skill: 'stealth', attr: 'reflex' })).toEqual({ skill: 'stealth', attr: 'reflex', dc: 13 })
  })

  it('不變式 5124：核心包每一個事件與任務的檢定都讀得懂、寫回去一個字都不差', () => {
    let n = 0
    const walk = (v: unknown, form: 'tuple' | 'object', model: FormField): void => {
      if (Array.isArray(v)) return v.forEach((x) => walk(x, form, model))
      if (typeof v !== 'object' || v === null) return
      for (const [k, x] of Object.entries(v)) {
        if (k === 'check' && (form === 'tuple' ? Array.isArray(x) : typeof x === 'object')) {
          const got = readCheck(form, x)
          expect(got, JSON.stringify(x)).not.toBeNull()
          expect(writeCheck(model.check!, got!, x)).toEqual(x)
          n++
        } else walk(x, form, model)
      }
    }
    const c = CORE_PACK.content as Record<string, unknown[]>
    walk([c.event, c.defeat_event], 'tuple', optionCheck())
    walk((c.quest ?? []).map((q) => (q as { nodes: unknown }).nodes), 'object', nodeCheck())
    expect(n).toBeGreaterThan(20)
  })
})

describe('E2a：事件結果的效果選種類', () => {
  const g = makeGame({ features: allFeatures(), content: [CORE_PACK] } as never).game
  const cat = kindCatalog(g.k, paramIndex(PARAM_TABLES as ParamTable[]))

  it('結果能寫的 = 事件的效果 + 開戰、接事件、開活動；每一種都有參數表的格子；常用的在前、約 20 種', () => {
    expect(cat.outcomes.map((x) => x.kind).sort()).toEqual([...cat.effects.map((x) => x.kind), 'chain', 'fight', 'start'].sort())
    expect(cat.effects.map((x) => x.kind)).not.toContain('fight')
    for (const x of cat.outcomes) {
      expect(x.fields, x.kind).not.toBeNull()
      expect([...x.layout!.common, ...x.layout!.more.flatMap((m) => m.keys)].sort(), x.kind).toEqual(keys(x.fields!).sort())
      expect(x.layout!.common.length, x.kind).toBeLessThanOrEqual(10)
    }
    const common = cat.outcomes.filter((x) => x.common !== undefined)
    expect(common.length).toBeGreaterThanOrEqual(15)
    expect(common.length).toBeLessThanOrEqual(25)
    expect(cat.outcomes.slice(0, common.length)).toEqual(common)
    expect(new Set(common.map((x) => x.common)).size).toBe(common.length)
  })

  it('三種指示的參數表：格式合格；例子和核心包裡寫的，參數表與事件自己的檢查都收', () => {
    const tables = (PARAM_TABLES as ParamTable[]).filter((t) => t.of === 'outcome')
    expect(tables.map((t) => t.kind).sort()).toEqual(['chain', 'fight', 'start'])
    const events = CORE_PACK.content.event as Array<Record<string, unknown>>
    const target = events.find((e) => e.blocking !== false && !JSON.stringify(e).includes('"chain"'))!.id
    for (const t of tables) {
      expect(paramTableProblems(t, t.kind)).toEqual([])
      for (const ex of t.examples!) {
        const line = t.kind === 'chain' ? { ...ex, event: target } : ex
        const e = { text: '一句話。', options: [{ id: 'a', text: '好', outcomes: { any: [line] } }] }
        expect(eventBodyProblems(g.k, e as never, 'ready'), JSON.stringify(ex)).toEqual([])
      }
    }
    let n = 0
    const walk = (v: unknown): void => {
      if (Array.isArray(v)) return v.forEach(walk)
      if (typeof v !== 'object' || v === null) return
      const o = v as Record<string, unknown>
      const t = tables.find((x) => x.kind === o.kind)
      if (t && (t.kind !== 'start' || o.activity !== undefined)) {
        const { kind: _kind, ...args } = o
        expect(checkEntry({ ...t, examples: [] } as unknown as FieldTable, args), JSON.stringify(o)).toEqual([])
        n++
      }
      Object.values(o).forEach(walk)
    }
    const c = CORE_PACK.content as Record<string, unknown[]>
    walk([...(c.event ?? []), ...(c.defeat_event ?? [])].map((e) => { const { options, stages, versions } = e as Record<string, unknown>; return { options, stages, versions } }))
    expect(n).toBeGreaterThan(5)
  })
})

describe('E2a：人物的身分類說實話（壞 4）', () => {
  const t = FIELD_TABLES.npc!

  it('新增的人物是街坊；身分類不再標「只提醒」；其餘只在載入之後查的也不標', () => {
    expect(blankEntry(t).kind).toBe('citizen')
    expect(model('npc').fields.filter((f) => f.lenient !== undefined).map((f) => f.key)).toEqual([])
    expect(at(model('npc').fields, 'kind').default).toBe('citizen')
  })

  it('不變式 5125：即時檢查說缺身分類，剛好是載入時會因為缺它整筆不收的時候', () => {
    const base = { id: 'npc_x', name: '小夜' }
    const cases: Record<string, unknown>[] = [
      {}, { age: 25 }, { attrs: { body: 3 } }, { personality: '溫柔' }, { gender: 'female' }, { occupation: '酒保' }, { faction: 'chrome' }, { home: 'x' }, { nick: '夜' }, { flags: { a: true } }, { sink: 0 }, { kit: {} },
      { deck_bp: 'bp_x' }, { bridge_bp: 'bp_x' }, { guard: 14 }, { wealth: 2 }, { haunts: [] }, { persona: {} }, { tendencies: {} }, { bridge: null }, { paths: {} }, { body: 'x' },
    ]
    for (const extra of cases) {
      const e = { ...base, ...extra }
      const refused = npcEntryProblems(e).some((m) => m.startsWith('kind '))
      expect(checkEntry(t, e).some((p) => p.path === 'kind'), JSON.stringify(extra)).toBe(refused)
    }
    expect(checkEntry(t, { ...base, gender: 'female' }).find((p) => p.path === 'kind')!.msg).toBe('寫了「暱稱」「性別」「體型」等 18 格的任何一格時，要填「身分類」。')
  })
})
