// M7-core-schema 的驗收（dev/work/M7-core-schema.md；dev/adr/0024 D1、D3 與文末「實作補記：M7-core-schema」；DATA 1.3；engine/schemas/README.md）。
// 文末的「M7-schema-fix」一節：多筆完整的例子、null 型別、requiredWhen 與 onlyWhen（dev/work/M7-schema-fix.md；ADR 0024 文末「實作補記：M7-schema-fix」）。
// 欄位表的格式（meta-schema）、四個函式（fieldTableProblems、checkEntry、blankEntry、formModel）。一致性測試在 tests/data/schemas.test.ts。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import META from '../../schemas/field-table.schema.json'
import { FIELD_TABLES } from '../../data/schemas'
import type { FieldNode, FieldTable } from '../../src'
import {
  ALL_DIALECTS, CATEGORIES, EDIT_MODES, JSON_TYPES, SCHEMA_KEYWORDS, WIDGETS,
  blankEntry, checkEntry, checkNode, eachNode, fieldTableProblems, formModel, pathText, valueAt, walkEntry, whenHolds, widgetOf, withValue,
} from '../../src'
import { outOfList } from '../../src/testkit'

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T

/** 一張小的、合格的假欄位表：每一種關鍵字都用到。 */
function gadget(): FieldTable {
  return clone({
    kind: 'gadget',
    'x-cpp': { category: 'items', group: '測試', label: '小玩意', edit: 'form', prefix: 'gd_', order: 1 },
    type: 'object',
    properties: {
      id: { type: 'string', pattern: '^gd_[a-z0-9_]+$', 'x-cpp': { label: 'id', order: 0 } },
      name: { $ref: 'cpp:text', 'x-cpp': { label: '名字', widget: 'text', order: 1 } },
      size: { type: 'integer', minimum: 0, maximum: 4, 'x-cpp': { label: '大小', order: 3 } },
      color: { type: 'string', enum: ['red', 'blue'], 'x-cpp': { label: '顏色', labels: { red: '紅', blue: '藍' }, order: 2 } },
      price: { type: 'integer', minimum: 0, 'x-cpp': { label: '價錢', readonly: true } },
      traits: { type: 'array', items: { $ref: '#/$defs/trait' }, 'x-cpp': { label: '招牌' } },
      effects: { $ref: 'cpp:effects', 'x-cpp': { label: '效果', dialect: 'battle' } },
      when: { $ref: 'cpp:requires', 'x-cpp': { label: '條件', dialect: 'condition' } },
      amount: {
        oneOf: [
          { type: 'integer', 'x-cpp': { label: '固定的數字' } },
          { type: 'object', properties: { per: { type: 'integer', minimum: 1 } }, required: ['per'], additionalProperties: false, 'x-cpp': { label: '依軌道' } },
        ],
        'x-cpp': { label: '數量' },
      },
      owner: { type: 'string', 'x-cpp': { label: '主人', ref: 'faction' } },
      flags: { type: 'object', additionalProperties: { type: 'boolean' }, 'x-cpp': { label: '旗標' } },
      lit: { type: 'boolean', default: true, 'x-cpp': { label: '亮著' } },
    },
    required: ['id', 'name', 'size'],
    additionalProperties: false,
    $defs: {
      trait: {
        type: 'object',
        properties: { id: { type: 'string', minLength: 1, 'x-cpp': { label: '招牌 id' } }, license_lock: { type: 'boolean', 'x-cpp': { label: '授權鎖' } } },
        required: ['id'],
        additionalProperties: false,
      },
    },
    examples: [
      { id: 'gd_min', name: '最小的', size: 0 },
      {
        id: 'gd_full', name: '完整的', size: 2, color: 'red', price: 10, traits: [{ id: 't1', license_lock: true }], effects: [{ op: 'heal', amount: 1 }],
        when: { kind: 'all', of: [] }, amount: { per: 2 }, owner: 'hizakura', flags: { a: true }, lit: false,
      },
    ],
  }) as FieldTable
}

const msgs = (t: unknown, name?: string): string[] => fieldTableProblems(t, name).map((p) => `${p.path}：${p.msg}`)

describe('欄位表的格式（meta-schema）', () => {
  it('假的欄位表與三張示範都合格', () => {
    expect(msgs(gadget(), 'gadget')).toEqual([])
    for (const [name, t] of Object.entries(FIELD_TABLES)) expect(msgs(t, name), name).toEqual([])
  })

  it('不收的關鍵字：欄位、x-cpp、最外層各有自己的說法；$defs 只能在最外層', () => {
    const t = gadget() as unknown as Record<string, any>
    t.properties.name.format = 'email'
    expect(msgs(t)).toEqual([expect.stringMatching(/^properties\.name\.format：不收關鍵字 format/)])
    const u = gadget() as unknown as Record<string, any>
    u.properties.size['x-cpp'].colour = 'red'
    expect(msgs(u)).toEqual([expect.stringMatching(/^properties\.size\.x-cpp\.colour：x-cpp 不收 colour/)])
    const v = gadget() as unknown as Record<string, any>
    v.allOf = []
    expect(msgs(v)).toEqual([expect.stringMatching(/^allOf：最外層不收 allOf/)])
    const w = gadget() as unknown as Record<string, any>
    w.$defs.trait.$defs = {}
    expect(msgs(w)).toEqual(['$defs.trait.$defs：$defs 只能放在最外層。'])
    const x = gadget() as unknown as Record<string, any>
    x.properties.traits.items.$ref = '#/definitions/trait'
    expect(msgs(x).some((m) => m.startsWith('properties.traits.items.$ref：寫法不對'))).toBe(true)
  })

  it('kind 和檔名不同、category 不在清單裡、edit 與 widget 不在清單裡、examples 少於兩筆', () => {
    expect(msgs(gadget(), 'gizmo')).toEqual(['kind：kind 要和檔名一樣（檔名 gizmo，kind 寫 gadget）。'])
    const t = gadget()
    ;(t['x-cpp'] as { category: string }).category = 'toys'
    expect(msgs(t)).toEqual([expect.stringMatching(/^x-cpp\.category：要是 world、net、.*、rules、system 其中一個（拿到 toys）。$/)])
    const u = gadget()
    ;(u['x-cpp'] as { edit: string }).edit = 'wizard'
    expect(msgs(u)).toEqual([expect.stringMatching(/^x-cpp\.edit：要是 form、json、readonly、hidden 其中一個/)])
    const v = gadget()
    ;(v.properties.size['x-cpp'] as { widget: string }).widget = 'slider'
    expect(msgs(v)).toEqual([expect.stringMatching(/^properties\.size\.x-cpp\.widget：要是 text、/)])
    const w = gadget()
    w.examples = [w.examples[0]!]
    expect(msgs(w)).toEqual(['examples：至少要有 2 筆（現在 1 筆）。'])
    expect(msgs([])).toEqual(['：欄位表要是一個物件。'])
    const x = gadget() as unknown as Record<string, unknown>
    delete x['x-cpp']
    expect(msgs(x)).toEqual(['x-cpp：這一格是必填的。'])
  })

  it('語意的檢查：$ref、required、上下限、pattern、enum、labels、widget、dialect、default、$defs 沒人用、id', () => {
    const cases: Array<[(t: Record<string, any>) => void, string]> = [
      [(t) => { t.properties.traits.items.$ref = '#/$defs/nope' }, 'properties.traits.items.$ref：#/$defs/nope 找不到（$defs 裡沒有這一格）。'],
      [(t) => { t.$defs.loop = { $ref: '#/$defs/loop' }; t.properties.loop = { $ref: '#/$defs/loop' }; t.examples[1].loop = 1 }, '$defs.loop.$ref：#/$defs/loop 繞了一圈又指回自己。'],
      [(t) => { t.$defs.unused = { type: 'string' } }, '$defs.unused：$defs 的 unused 沒有人用。'],
      [(t) => { t.required.push('ghost') }, 'required：required 的 ghost 不在 properties 裡。'],
      [(t) => { t.properties.size.minimum = 5 }, 'properties.size.minimum：minimum（5）比 maximum（4）大。'],
      [(t) => { t.properties.id.pattern = '([' }, 'properties.id.pattern：pattern 寫壞了，編不過：(['],
      [(t) => { t.properties.color.enum = ['red', 'red', 'blue'] }, 'properties.color.enum：enum 的 red 寫了兩次。'],
      [(t) => { t.properties.color.enum = ['red', 'blue', 3] }, 'properties.color.enum：enum 的 3 和 type 對不上。'],
      [(t) => { t.properties.color['x-cpp'].labels.green = '綠' }, 'properties.color.x-cpp：x-cpp.labels 的 green 不在 enum 裡。'],
      [(t) => { t.properties.size['x-cpp'].widget = 'toggle' }, 'properties.size.x-cpp：widget toggle 要配 type: boolean。'],
      [(t) => { t.properties.size['x-cpp'].widget = 'ref' }, 'properties.size.x-cpp：widget ref 要寫 x-cpp.ref（引用哪一個種類）。'],
      [(t) => { delete t.properties.effects['x-cpp'].dialect }, 'properties.effects.x-cpp：用 cpp:effects 要寫 x-cpp.dialect（event、battle 其中一個）。'],
      [(t) => { t.properties.effects['x-cpp'].dialect = 'story' }, 'properties.effects.x-cpp：用 cpp:effects 要寫 x-cpp.dialect（event、battle 其中一個）。'],
      [(t) => { t.properties.size['x-cpp'].dialect = 'event' }, 'properties.size.x-cpp：x-cpp.dialect 只給 $ref: cpp:effects 或 cpp:requires 的欄位寫。'],
      [(t) => { t.properties.lit.default = 'yes' }, 'properties.lit.default：default 不合格：要是true 或 false（拿到 yes）。'],
      [(t) => { delete t.properties.id; t.required = t.required.filter((r: string) => r !== 'id'); t.examples.forEach((e: any) => delete e.id) }, 'properties：要有 id 欄位（每一筆內容都有 id）。'],
      [(t) => { t['x-cpp'].title = 'title' }, 'x-cpp.title：title 寫的 title 不是這一種的欄位。'],
    ]
    for (const [edit, want] of cases) {
      const t = gadget() as unknown as Record<string, any>
      edit(t)
      expect(msgs(t), want).toContain(want)
    }
  })

  it('最外層的 examples：照欄位表合格、id 有前綴、第一筆只寫必填的、第二筆每一個欄位都寫到', () => {
    const t = gadget()
    t.examples[1]!.size = 9
    expect(msgs(t)).toEqual(['examples[1].size：要在 0～4 之間（拿到 9）。'])
    const u = gadget()
    u.examples[0]!.id = 'xx_min'
    expect(msgs(u)).toContain('examples[0].id：寫法不對（要符合 ^gd_[a-z0-9_]+$）（拿到 xx_min）。')
    expect(msgs(u)).toContain('examples[0].id：id 要以 gd_ 開頭（拿到 xx_min）。')
    const v = gadget()
    v.examples[0]!.color = 'red'
    expect(msgs(v)).toEqual(['examples[0]：第一筆是最小的例子，只寫必填的欄位（含條件成立的條件必填；多寫了 color）。'])
    const w = gadget()
    delete w.examples[1]!.owner
    delete (w.examples[1]!.traits as Array<Record<string, unknown>>)[0]!.license_lock
    expect(msgs(w)).toEqual(['examples[1]：完整的例子（第二筆起合起來）沒有寫到：owner。', 'examples[1].traits[0]：完整的例子（第二筆起合起來）沒有寫到：license_lock。'])
    const x = gadget()
    x.examples[1]!.traits = []
    x.examples[1]!.flags = {}
    expect(msgs(x)).toEqual([
      'examples[1].traits：完整的例子要至少寫一筆（不然看不到每一筆長什麼樣）。',
      'examples[1].flags：完整的例子要至少寫一個自己取名的鍵（additionalProperties 的那一格）。',
    ])
  })

  it('meta-schema 的清單和程式的常數是同一份；meta-schema 自己也只用子集的關鍵字', () => {
    const m = META as unknown as { properties: Record<string, FieldNode>; $defs: Record<string, FieldNode> }
    expect(m.$defs.typeName!.enum).toEqual([...JSON_TYPES])
    expect(m.$defs.kindMeta!.properties!.category!.enum).toEqual([...CATEGORIES])
    expect(m.$defs.kindMeta!.properties!.edit!.enum).toEqual([...EDIT_MODES])
    expect(m.$defs.fieldMeta!.properties!.widget!.enum).toEqual([...WIDGETS])
    expect(m.$defs.fieldMeta!.properties!.dialect!.enum).toEqual([...ALL_DIALECTS])
    expect(Object.keys(m.$defs.node!.properties!).sort()).toEqual([...SCHEMA_KEYWORDS.filter((k) => k !== '$defs'), 'x-cpp'].sort())
    expect(Object.keys(m.properties).sort()).toEqual(['$defs', 'additionalProperties', 'description', 'examples', 'kind', 'properties', 'required', 'type', 'x-cpp'].sort())
    const allowed = new Set<string>([...SCHEMA_KEYWORDS, 'x-cpp'])
    const extra: string[] = []
    eachNode(META as unknown as FieldTable, (n, path) => { for (const key of Object.keys(n)) if (!allowed.has(key)) extra.push(`${path}.${key}`) })
    expect(extra).toEqual([])
  })

  it('README 附的完整例子就是 engine/data/schemas/vehicle.json', () => {
    const readme = readFileSync(fileURLToPath(new URL('../../schemas/README.md', import.meta.url)), 'utf8')
    const block = /## 完整的例子[^\n]*\n+```json\n([\s\S]*?)\n```/.exec(readme)?.[1]
    expect(block, 'README 找不到「完整的例子」的 json 區塊').toBeDefined()
    expect(JSON.parse(block!)).toEqual(FIELD_TABLES.vehicle)
  })

  it('遊戲載入不讀欄位表：engine/data 的包（index.ts）不 import schemas（引擎裡不 import studio 由 layers.test.ts 的規則 studio 守）', () => {
    const src = readFileSync(fileURLToPath(new URL('../../data/index.ts', import.meta.url)), 'utf8')
    expect(src).not.toMatch(/from\s+['"]\.\/schemas/)
  })
})

describe('checkEntry：照欄位表驗一筆', () => {
  const t = gadget()
  const ok = (): Record<string, unknown> => clone(t.examples[1]!)
  const check = (patch: (e: Record<string, any>) => void): Array<{ path: string; msg: string }> => {
    const e = ok() as Record<string, any>
    patch(e)
    return checkEntry(t, e)
  }

  it('合格的一筆沒有問題', () => {
    expect(checkEntry(t, ok())).toEqual([])
    expect(checkEntry(t, t.examples[0])).toEqual([])
  })

  it('型別、enum（中文名）、範圍、必填（中文名）', () => {
    expect(check((e) => { e.size = 'big' })).toEqual([{ path: 'size', msg: '要是整數（拿到 big）。' }])
    expect(check((e) => { e.size = 1.5 })).toEqual([{ path: 'size', msg: '要是整數（拿到 1.5）。' }])
    expect(check((e) => { e.color = 'green' })).toEqual([{ path: 'color', msg: '要是 紅（red）、藍（blue） 其中一個（拿到 green）。' }])
    expect(check((e) => { e.size = 9 })).toEqual([{ path: 'size', msg: '要在 0～4 之間（拿到 9）。' }])
    expect(check((e) => { e.price = -1 })).toEqual([{ path: 'price', msg: '至少要是 0（拿到 -1）。' }])
    expect(check((e) => { delete e.name })).toEqual([{ path: 'name', msg: '要填「名字」。' }])
    expect(checkEntry(t, 'x')).toEqual([{ path: '', msg: '要是一個物件（拿到 x）。' }])
  })

  it('additionalProperties: false 擋多的鍵；additionalProperties 是一格時照那一格驗每一個鍵', () => {
    expect(check((e) => { e.colour = 'red' })).toEqual([{ path: 'colour', msg: expect.stringMatching(/^不收這一格（這裡只收 id、name、size/) }])
    expect(check((e) => { e.flags.b = 'yes' })).toEqual([{ path: 'flags.b', msg: '要是true 或 false（拿到 yes）。' }])
  })

  it('$ref 指 $defs；巢狀陣列裡的路徑', () => {
    expect(check((e) => { e.traits.push({ id: 't2', license_lock: 'yes' }) })).toEqual([{ path: 'traits[1].license_lock', msg: '要是true 或 false（拿到 yes）。' }])
    expect(check((e) => { e.traits.push({ license_lock: true }) })).toEqual([{ path: 'traits[1].id', msg: '要填「招牌 id」。' }])
    expect(check((e) => { e.traits[0].note = 'x' })).toEqual([{ path: 'traits[0].note', msg: '不收這一格（這裡只收 id、license_lock）。' }])
  })

  it('共用的 $ref：cpp:text 不能是空的；cpp:effects 照 dialect 查寫法；cpp:requires 的核心條件查形狀', () => {
    expect(check((e) => { e.name = '  ' })).toEqual([{ path: 'name', msg: '要寫一段文字（不能是空的）。' }])
    expect(check((e) => { e.effects = [{ kind: 'heal' }] })).toEqual([{ path: 'effects[0]', msg: '要寫成 { "op": "效果", … }。' }])
    expect(check((e) => { e.effects = 'heal' })).toEqual([{ path: 'effects', msg: '要是效果的陣列。' }])
    expect(check((e) => { e.when = { kind: 'any', of: [{ kind: 'flag' }, {}] } })).toEqual([{ path: 'when.of[1]', msg: '要是一個條件 { "kind": "種類", … }。' }])
    expect(check((e) => { e.when = { kind: 'not', of: 3 } })).toEqual([{ path: 'when.of', msg: '要是一個條件 { "kind": "種類", … }。' }])
  })

  it('oneOf：剛好一種合格才算；只有一種對得上型別時說那一種的問題；都對不上時列出每一種', () => {
    expect(check((e) => { e.amount = 3 })).toEqual([])
    expect(check((e) => { e.amount = { per: 0 } })).toEqual([{ path: 'amount.per', msg: '至少要是 1（拿到 0）。' }])
    expect(check((e) => { e.amount = { per: 1, extra: 1 } })).toEqual([{ path: 'amount.extra', msg: '不收這一格（這裡只收 per）。' }])
    expect(check((e) => { e.amount = 'lots' })).toEqual([{ path: 'amount', msg: '要是這幾種寫法的其中一種：固定的數字；依軌道（拿到 lots）。' }])
    const both: FieldTable = { ...gadget(), properties: { ...gadget().properties, amount: { oneOf: [{ type: 'number', 'x-cpp': { label: '數字' } }, { type: 'integer', 'x-cpp': { label: '整數' } }] } } }
    expect(checkEntry(both, { ...ok(), amount: 3 })).toEqual([{ path: 'amount', msg: '同時符合好幾種寫法（數字、整數），分不出是哪一種。' }])
  })

  it('示範的 quest：深的路徑寫成 nodes[2].options[0].check.dc', () => {
    const q = FIELD_TABLES.quest!
    const e = clone(q.examples[1]!) as Record<string, any>
    e.nodes[2].options[0].check.dc = 'hard'
    e.nodes[1].deadline.days = 0
    expect(checkEntry(q, e)).toEqual([
      { path: 'nodes[1].deadline.days', msg: '至少要是 1（拿到 0）。' },
      { path: 'nodes[2].options[0].check.dc', msg: '要是整數（拿到 hard）。' },
    ])
  })
})

describe('blankEntry：一筆空白的', () => {
  it('必填的欄位與 default；id 是 <prefix>new；空白值過不了的換成最小的例子的值；一定通過 checkEntry', () => {
    const t = gadget()
    const b = blankEntry(t)
    expect(b).toEqual({ id: 'gd_new', name: '最小的', size: 0, lit: true })
    expect(checkEntry(t, b)).toEqual([])
    for (const [name, table] of Object.entries(FIELD_TABLES)) expect(checkEntry(table, blankEntry(table)), name).toEqual([])
    expect(blankEntry(FIELD_TABLES.vehicle!).id).toBe('vh_new')
  })

  it('必填的巢狀物件照它自己的必填欄位補；enum 取第一個、整數取下限', () => {
    const t = gadget() as unknown as Record<string, any>
    t.properties.box = { type: 'object', properties: { w: { type: 'integer', minimum: 2 }, c: { type: 'string', enum: ['x', 'y'] }, note: { type: 'string' } }, required: ['w', 'c'] }
    t.required.push('box')
    t.examples[0].box = { w: 3, c: 'y' }
    t.examples[1].box = { w: 3, c: 'y', note: 'n' }
    expect(fieldTableProblems(t)).toEqual([])
    expect(blankEntry(t as unknown as FieldTable).box).toEqual({ w: 2, c: 'x' })
  })
})

describe('formModel：表單的欄位', () => {
  it('照 order 排（沒寫的照宣告的順序排在後面）；readonly 標好；enum 帶選項與中文名；有 properties 的物件帶底下的欄位', () => {
    const f = formModel(gadget())!
    expect(f).toMatchObject({ kind: 'gadget', label: '小玩意', category: 'items', group: '測試', prefix: 'gd_', title: 'name' })
    expect(f.fields.map((x) => x.key)).toEqual(['id', 'name', 'color', 'size', 'price', 'traits', 'effects', 'when', 'amount', 'owner', 'flags', 'lit'])
    expect(f.fields.find((x) => x.key === 'price')!.readonly).toBe(true)
    expect(f.fields.filter((x) => x.readonly).map((x) => x.key)).toEqual(['price'])
    const byKey = Object.fromEntries(f.fields.map((x) => [x.key, x]))
    expect(byKey.color).toMatchObject({ widget: 'enum', label: '顏色', options: [{ value: 'red', label: '紅' }, { value: 'blue', label: '藍' }] })
    expect(byKey.size).toMatchObject({ widget: 'number', required: true })
    expect(byKey.name).toMatchObject({ widget: 'text', required: true })
    expect(byKey.effects).toMatchObject({ widget: 'effects', dialect: 'battle' })
    expect(byKey.when).toMatchObject({ widget: 'requires', dialect: 'condition' })
    expect(byKey.owner).toMatchObject({ widget: 'ref', ref: ['faction'] })
    expect(byKey.amount!.widget).toBe('json')
    expect(byKey.flags!.widget).toBe('json')
    expect(byKey.lit).toMatchObject({ widget: 'toggle', default: true, required: false })
    expect(byKey.traits).toMatchObject({ widget: 'list', item: { key: '[]', path: 'traits[]', widget: 'group' } })
    expect(byKey.traits!.item!.fields!.map((x) => `${x.path}:${x.widget}:${x.required}`)).toEqual(['traits[].id:text:true', 'traits[].license_lock:toggle:false'])
  })

  it('只有 edit 是 form 的種類才產生；規則表整格唯讀時底下的欄位也唯讀', () => {
    for (const edit of ['json', 'readonly', 'hidden'] as const) {
      const t = gadget()
      t['x-cpp'].edit = edit
      expect(formModel(t)).toBeNull()
    }
    const t = gadget() as unknown as Record<string, any>
    t.properties.traits['x-cpp'].readonly = true
    const f = formModel(t as unknown as FieldTable)!
    const traits = f.fields.find((x) => x.key === 'traits')!
    expect(traits.readonly).toBe(true)
    expect(traits.item!.readonly).toBe(true)
    expect(traits.item!.fields!.every((x) => x.readonly)).toBe(true)
  })

  it('三張示範都有表單；quest 的開頭（oneOf）是 JSON、任務點是一串有欄位的', () => {
    for (const t of Object.values(FIELD_TABLES)) expect(formModel(t)).not.toBeNull()
    const q = formModel(FIELD_TABLES.quest!)!
    expect(q.title).toBe('title')
    const byKey = Object.fromEntries(q.fields.map((x) => [x.key, x]))
    expect(byKey.start!.widget).toBe('json')
    expect(byKey.nodes!.item!.fields!.slice(0, 3).map((x) => x.key)).toEqual(['id', 'title', 'kind'])
  })
})

describe('walkEntry 與路徑的小工具', () => {
  it('走過每一格（oneOf 只走挑中的分支）；valueAt、withValue 不改原本的', () => {
    const t = gadget()
    const seen: string[] = []
    walkEntry(t, t, t.examples[1], (s) => seen.push(pathText(s.at)))
    expect(seen).toEqual(expect.arrayContaining(['', 'traits', 'traits[0]', 'traits[0].license_lock', 'amount', 'amount.per', 'flags.a', 'effects']))
    expect(seen).not.toContain('effects[0]')
    const e = t.examples[1]!
    expect(valueAt(e, ['traits', 0, 'id'])).toBe('t1')
    const cut = withValue(e, ['traits', 0, 'id'], undefined)
    expect(valueAt(cut, ['traits', 0, 'id'])).toBeUndefined()
    expect(valueAt(e, ['traits', 0, 'id'])).toBe('t1')
    expect(withValue(e, ['box', 'w'], 1)).toMatchObject({ box: { w: 1 } })
  })
})

// M7-schema-fix（dev/work/M7-schema-fix.md）：多筆完整的例子合起來覆蓋、type 支援 null 與型別陣列、x-cpp 的 requiredWhen 與 onlyWhen。
describe('M7-schema-fix：多筆例子、null、條件必填', () => {
  /** 一張小的假欄位表：寄法決定地址（郵寄才寫、那時必填）與送件人（親送才寫）；沒寫免運時要寫運費；售價與箱子可以是 null。 */
  function parcel(): FieldTable {
    return clone({
      kind: 'parcel',
      'x-cpp': { category: 'items', group: '測試', label: '包裹', edit: 'form', prefix: 'pc_', order: 2 },
      type: 'object',
      properties: {
        id: { type: 'string', pattern: '^pc_[a-z0-9_]+$', 'x-cpp': { label: 'id' } },
        mode: { type: 'string', enum: ['post', 'hand'], 'x-cpp': { label: '寄法', labels: { post: '郵寄', hand: '親送' } } },
        address: { type: 'string', minLength: 1, 'x-cpp': { label: '地址', requiredWhen: { mode: ['post'] }, onlyWhen: { mode: ['post'] } } },
        courier: { type: 'string', minLength: 1, 'x-cpp': { label: '送件人', onlyWhen: { mode: ['hand'] } } },
        fee: { type: 'integer', minimum: 0, 'x-cpp': { label: '運費', requiredWhen: { free: 'absent' } } },
        free: { type: 'boolean', const: true, 'x-cpp': { label: '免運' } },
        price: { type: ['integer', 'null'], minimum: 0, 'x-cpp': { label: '售價' } },
        box: { type: ['object', 'null'], properties: { w: { type: 'integer', 'x-cpp': { label: '寬' } } }, 'x-cpp': { label: '箱子' } },
      },
      required: ['id', 'mode'],
      examples: [
        { id: 'pc_min', mode: 'post', address: '櫻町一號', fee: 10 },
        { id: 'pc_post', mode: 'post', address: '櫻町二號', fee: 0, price: null, box: { w: 2 } },
        { id: 'pc_hand', mode: 'hand', courier: '阿蓮', free: true, price: 300, box: null },
      ],
    }) as FieldTable
  }
  const pmsgs = (edit: (t: Record<string, any>) => void): string[] => {
    const t = parcel() as unknown as Record<string, any>
    edit(t)
    return msgs(t)
  }

  it('合格：互斥的欄位分在第二、三筆，合起來寫到每一個欄位；第一筆可以多寫條件成立的條件必填', () => {
    expect(msgs(parcel(), 'parcel')).toEqual([])
  })

  it('第二筆起合起來還是沒寫到的欄位：紅（路徑是第一次出現的地方）；第三筆不合格也紅', () => {
    expect(pmsgs((t) => { delete t.examples[2].courier })).toEqual(['examples[1]：完整的例子（第二筆起合起來）沒有寫到：courier。'])
    expect(pmsgs((t) => { delete t.examples[1].box.w })).toEqual(['examples[1].box：完整的例子（第二筆起合起來）沒有寫到：w。'])
    expect(pmsgs((t) => { t.examples[2].price = -1 })).toEqual(['examples[2].price：至少要是 0（拿到 -1）。'])
    expect(pmsgs((t) => { t.examples[0].courier = '阿蓮' })).toContain('examples[0]：第一筆是最小的例子，只寫必填的欄位（含條件成立的條件必填；多寫了 courier）。')
  })

  it('條件必填要有一筆在條件成立時寫了它、只在條件成立時寫的要有一筆條件不成立：沒有就紅', () => {
    expect(pmsgs((t) => {
      t.properties.note = { type: 'string', 'x-cpp': { label: '備註', requiredWhen: { mode: ['hand'], free: 'absent' } } }
      t.examples[1].note = '易碎'
    })).toEqual(['examples[1]：note 是條件必填（requiredWhen）：例子裡要有一筆在條件成立時寫了它（一致性測試才驗得到拿掉它 validate 有沒有擋）。'])
    expect(pmsgs((t) => { t.properties.courier['x-cpp'].onlyWhen = { mode: ['post', 'hand'] } })).toEqual([
      'examples[1]：courier 只在條件成立時寫（onlyWhen）：例子裡要有一筆條件不成立（一致性測試才驗得到多寫它 validate 有沒有擋）。',
    ])
  })

  it('requiredWhen、onlyWhen 的語意檢查：看的欄位要是兄弟、不能看自己、值那一欄收得下、不是空的、不和 required 重複、只寫在欄位上', () => {
    expect(pmsgs((t) => { t.properties.fee['x-cpp'].requiredWhen = { kind: ['x'] } })).toContain('properties.fee.x-cpp：requiredWhen 看的 kind 不是同一個物件裡的欄位（只能看同一格 properties 裡的別的欄位）。')
    expect(pmsgs((t) => { t.properties.courier['x-cpp'].onlyWhen = { courier: 'present' } })).toContain('properties.courier.x-cpp：onlyWhen 不能拿這一欄自己當條件。')
    expect(pmsgs((t) => { t.properties.address['x-cpp'].requiredWhen = { mode: ['mail'] } })).toContain(
      'properties.address.x-cpp：requiredWhen 寫 mode 是 mail，可是那一欄不收這個值：要是 郵寄（post）、親送（hand） 其中一個（拿到 mail）。',
    )
    expect(pmsgs((t) => { t.properties.fee['x-cpp'].requiredWhen = [{ free: 'absent' }, {}] })).toContain('properties.fee.x-cpp：requiredWhen 的條件是空的（至少寫一個欄位）。')
    expect(pmsgs((t) => { t.required.push('fee'); t.examples[2].fee = 0 })).toEqual(['properties.fee.x-cpp：fee 已經列在 required（一律必填），不用再寫 requiredWhen。'])
    expect(pmsgs((t) => { t.properties.box.properties.w['x-cpp'].onlyWhen = { mode: ['post'] } })).toContain('properties.box.properties.w.x-cpp：onlyWhen 看的 mode 不是同一個物件裡的欄位（只能看同一格 properties 裡的別的欄位）。')
    const misplaced = pmsgs((t) => {
      t.properties.tags = { type: 'array', items: { type: 'string', 'x-cpp': { onlyWhen: { mode: ['post'] } } }, 'x-cpp': { label: '標籤' } }
      t.examples[1].tags = ['a']
    })
    expect(misplaced).toEqual(['properties.tags.items.x-cpp：requiredWhen、onlyWhen 只寫在物件的欄位上（properties 底下那一格；不寫在 $defs、items、oneOf 的分支）。'])
    // meta-schema：條件的寫法
    expect(pmsgs((t) => { t.properties.fee['x-cpp'].requiredWhen = { free: 'missing' } })[0]).toMatch(/^properties\.fee\.x-cpp\.requiredWhen/)
    expect(pmsgs((t) => { t.properties.fee['x-cpp'].requiredWhen = { free: [] } })[0]).toMatch(/^properties\.fee\.x-cpp\.requiredWhen/)
    expect(pmsgs((t) => { t.properties.fee['x-cpp'].when = { free: 'absent' } })).toEqual([expect.stringMatching(/^properties\.fee\.x-cpp\.when：x-cpp 不收 when/)])
  })

  it('type：null 與型別陣列；enum 可以列 null；不認得的型別紅', () => {
    const t = parcel()
    const e = (patch: Record<string, unknown>): Array<{ path: string; msg: string }> => checkEntry(t, { ...t.examples[1], ...patch })
    expect(e({ price: null })).toEqual([])
    expect(e({ price: 5 })).toEqual([])
    expect(e({ price: 'free' })).toEqual([{ path: 'price', msg: '要是整數或 null（拿到 free）。' }])
    expect(e({ box: null })).toEqual([])
    expect(e({ box: { w: 'wide' } })).toEqual([{ path: 'box.w', msg: '要是整數（拿到 wide）。' }])
    expect(e({ box: 3 })).toEqual([{ path: 'box', msg: '要是一個物件或 null（拿到 3）。' }])
    expect(pmsgs((x) => { x.properties.price.type = ['integer', 'nil'] })[0]).toMatch(/^properties\.price\.type/)
    const n = pmsgs((x) => { x.properties.size = { type: 'string', enum: ['s', 'm', null], 'x-cpp': { label: '尺寸', labels: { s: '小', null: '不分' } } }; x.examples[1].size = null })
    expect(n).toEqual(['properties.size.enum：enum 的 null 和 type 對不上。', 'examples[1].size：要是文字（拿到 null）。'])
    const ok = pmsgs((x) => { x.properties.size = { type: ['string', 'null'], enum: ['s', 'm', null], 'x-cpp': { label: '尺寸' } }; x.examples[1].size = null })
    expect(ok).toEqual([])
    expect(checkNode(t, { type: 'null' }, null)).toEqual([])
    expect(checkNode(t, { type: 'null' }, 0)).toEqual([{ path: '', msg: '要是 null（拿到 0）。' }])
  })

  it('checkEntry：條件必填與只在條件成立時寫，訊息寫出條件', () => {
    const t = parcel()
    expect(checkEntry(t, { id: 'pc_x', mode: 'post' })).toEqual([
      { path: 'address', msg: '「寄法」是 郵寄（post）時，要填「地址」。' },
      { path: 'fee', msg: '沒寫「免運」時，要填「運費」。' },
    ])
    expect(checkEntry(t, { id: 'pc_x', mode: 'hand', address: '櫻町', courier: '阿蓮', free: true })).toEqual([
      { path: 'address', msg: '只有「寄法」是 郵寄（post）時才寫這一格（現在不是，拿掉它）。' },
    ])
    expect(checkEntry(t, { id: 'pc_x', mode: 'hand', free: true })).toEqual([])
  })

  it('whenHolds：值的陣列、absent、present；條件的陣列是或、一個條件裡是且', () => {
    expect(whenHolds({ mode: ['post'] }, { mode: 'post' })).toBe(true)
    expect(whenHolds({ mode: ['post'] }, {})).toBe(false)
    expect(whenHolds({ mode: ['post'], free: 'absent' }, { mode: 'post', free: true })).toBe(false)
    expect(whenHolds([{ mode: ['hand'] }, { free: 'present' }], { mode: 'post', free: true })).toBe(true)
    expect(whenHolds({ price: [null] }, { price: null })).toBe(true)
    expect(whenHolds({ price: 'present' }, { price: null })).toBe(true)
    expect(whenHolds({ price: 'absent' }, { price: null })).toBe(false)
  })

  it('blankEntry：條件成立的條件必填也填、只在條件成立時寫而條件不成立的不填；型別陣列照第一個型別（null 就是 null）', () => {
    const t = parcel()
    const b = blankEntry(t)
    expect(b).toEqual({ id: 'pc_new', mode: 'post', address: '櫻町一號', fee: 0 })
    expect(checkEntry(t, b)).toEqual([])
    const u = parcel() as unknown as Record<string, any>
    u.properties.mode.enum = ['hand', 'post']
    expect(blankEntry(u as unknown as FieldTable)).toEqual({ id: 'pc_new', mode: 'hand', fee: 0 })
    const v = parcel() as unknown as Record<string, any>
    v.properties.price.type = ['null', 'integer']
    v.properties.box.default = null
    v.required.push('price')
    v.examples[0].price = null
    expect(fieldTableProblems(v)).toEqual([])
    expect(blankEntry(v as unknown as FieldTable)).toMatchObject({ price: null, box: null })
    v.properties.price.type = ['integer', 'null']
    expect(blankEntry(v as unknown as FieldTable).price).toBe(0)
  })

  it('formModel：型別有 null 的標 nullable、元件照拿掉 null 的型別推；條件與一句說明帶著', () => {
    const f = formModel(parcel())!
    const byKey = Object.fromEntries(f.fields.map((x) => [x.key, x]))
    expect(byKey.price).toMatchObject({ widget: 'number', nullable: true })
    expect(byKey.box).toMatchObject({ widget: 'group', nullable: true })
    expect(byKey.box!.fields!.map((x) => x.key)).toEqual(['w'])
    expect(byKey.mode!.nullable).toBeUndefined()
    expect(byKey.address).toMatchObject({ required: false, requiredWhen: [{ mode: ['post'] }], onlyWhen: [{ mode: ['post'] }], whenText: '只在「寄法」是 郵寄（post）時寫，那時必填。' })
    expect(byKey.courier).toMatchObject({ onlyWhen: [{ mode: ['hand'] }], whenText: '只在「寄法」是 親送（hand）時寫。' })
    expect(byKey.courier!.requiredWhen).toBeUndefined()
    expect(byKey.fee).toMatchObject({ requiredWhen: [{ free: 'absent' }], whenText: '沒寫「免運」時必填。' })
    expect(byKey.id!.whenText).toBeUndefined()
    const t = parcel() as unknown as Record<string, any>
    t.properties.courier['x-cpp'].requiredWhen = { free: 'present' }
    expect(formModel(t as unknown as FieldTable)!.fields.find((x) => x.key === 'courier')!.whenText).toBe('只在「寄法」是 親送（hand）時寫；寫了「免運」時必填。')
    t.properties.only = { type: 'null', 'x-cpp': { label: '空' } }
    expect(widgetOf(t as unknown as FieldTable, t.properties.only)).toBe('json')
    expect(widgetOf(t as unknown as FieldTable, { type: ['string', 'integer', 'null'] })).toBe('json')
  })

  it('outOfList：null 不算；true、false 都有時換成字', () => {
    expect(outOfList([1, 2, null])).toBe(3)
    expect(outOfList([true, false])).toBe('zz_not_listed')
    expect(outOfList([true])).toBe(false)
    expect(outOfList(['a', null])).toBe('zz_not_listed')
  })
})
