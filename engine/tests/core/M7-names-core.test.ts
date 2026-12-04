// M7-names 的 A 段（dev/work/M7-names.md；dev/adr/0024「實作補記：M7-names」；DATA 第 1 節「name」、1.3 節 editorRequired；不變式 1451、1453）。
// 每一種內容都可以寫 name：核心的內容載入統一收（格式由核心查；功能的 validate 看得到值、列舉不到鍵；最外層不收多鍵的種類存成不可列舉的）。
// 欄位表的 x-cpp.editorRequired：只在編輯器要求必填，一致性步驟 (d) 不和 validate 比，checkEntry 沒寫它不算錯。

import { describe, expect, it } from 'vitest'
import type { Feature, FieldTable } from '../../src'
import { NAME_FIELD, checkEntry, createKernel, fieldTableProblems, formModel, hideName, isRecord } from '../../src'
import { AREA_PACK, BASE_PACK, CORE_PACK, RULES_PACK } from '../../data'
import { FIELD_TABLES } from '../../data/schemas'
import { allFeatures } from '../../src/features'
import { nightRules } from '../../src/features/nightclass/model'
import { loadWorld, packWarnings } from '../../src/shell/packs'
import { consistencyText, makePack, schemaConsistency } from '../../src/testkit'

type Rec = Record<string, unknown>
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T
const NAME = '測試用的名稱'
const k = createKernel(allFeatures())

/** 每一種的樣本：欄位表的例子、engine/data 的資料（本身合格的才算）。 */
function samplesOf(kind: string): Rec[] {
  const all = [
    ...((FIELD_TABLES as Record<string, FieldTable>)[kind]?.examples ?? []),
    ...((CORE_PACK.content[kind] ?? []) as Rec[]),
    ...((AREA_PACK.content[kind] ?? []) as Rec[]),
  ]
  return all.filter((e) => k.content.validate(kind, [e]).length === 0)
}

describe('M7-names：每一種內容都可以寫 name（1451）', () => {
  it('全部功能的每一種：每一筆合格的例子與資料加上（或換掉）name 照樣合格；最外層不收多鍵的 npc_life、rogue_ai、每一張 *_rule 都在裡面', () => {
    const bad: string[] = []
    const checked = new Set<string>()
    for (const kind of k.content.kindIds()) {
      for (const e of samplesOf(kind)) {
        checked.add(kind)
        const p = k.content.validate(kind, [{ ...e, name: NAME }])
        if (p.length > 0) bad.push(`${kind}/${String(e.id)}：${p.join('；')}`)
      }
    }
    expect(bad).toEqual([])
    const must = ['npc_life', 'rogue_ai', 'quest', ...k.content.kindIds().filter((x) => x.endsWith('_rule'))]
    expect(must.filter((x) => !checked.has(x))).toEqual([])
    expect(must.length).toBeGreaterThan(50)
  })

  it('格式由核心查：有寫就要是不空的文字；功能自己已經說了 name 的問題就不重複', () => {
    const row = samplesOf('npc_life')[0]!
    for (const bad of ['', '   ', 12, null, ['名'], { zh: '名' }]) {
      const p = k.content.validate('npc_life', [{ ...row, name: bad }])
      expect(p, JSON.stringify(bad)).toEqual([`npc_life/${String(row.id)}：name 要是不空的文字（這一筆的名稱）`])
    }
    // 屬性自己就查 name（要有 name）：只報功能的那一句
    const attr = { id: 'body', name: '', desc: '身體。' }
    const p = k.content.validate('attribute', [attr])
    expect(p.filter((m) => m.includes('name'))).toEqual(['attribute/body：要有 name'])
    // 要 name 的種類照舊：沒寫就擋（核心不替它補）
    expect(k.content.validate('attribute', [{ id: 'body', desc: '身體。' }])).toEqual(['attribute/body：要有 name'])
  })

  it('hideName：name 讀得到、列舉不到（Object.keys、展開、JSON）；不改傳進來的；沒有 name 原樣回傳', () => {
    const e = { id: 'default', a: 1, name: '名' }
    const h = hideName(e)
    expect(h).not.toBe(e)
    expect(h.name).toBe('名')
    expect(Object.keys(h)).toEqual(['id', 'a'])
    expect({ ...h }).toEqual({ id: 'default', a: 1 })
    expect(JSON.parse(JSON.stringify(h))).toEqual({ id: 'default', a: 1 })
    expect(Object.keys(e)).toEqual(['id', 'a', 'name'])
    const plain = { id: 'x' }
    expect(hideName(plain)).toBe(plain)
    expect(hideName(h)).toBe(h)
    expect(NAME_FIELD).toBe('name')
  })

  // 自己帶的兩個假種類：一個最外層不收多鍵、讀的時候重跑自己的格式檢查（像規則表）；一個要 name（像物品）
  const strictProblems = (e: Rec): string[] => Object.keys(e).filter((key) => key !== 'id' && key !== 'mult').map((key) => `${key}：沒有這個欄位`)
  const FAKE: Feature = {
    id: 'names_fake',
    install(kk) {
      kk.content.defineKind({ kind: 't_strict', owner: 'names_fake', overridable: true, validate: strictProblems })
      kk.content.defineKind({ kind: 't_named', owner: 'names_fake', validate: (e) => (typeof e.name === 'string' && e.name.trim() ? [] : ['要有 name']) })
    },
  }
  /** 規則表常見的讀法：讀到的那一筆先重跑格式檢查，不合格就整筆不用 */
  const strictMult = (kk: ReturnType<typeof createKernel>): number => {
    const e = kk.content.get('t_strict', 'default')
    return e && strictProblems(e).length === 0 ? (e.mult as number) : 1
  }

  it('存進登錄表：最外層不收多鍵的種類 name 存成不可列舉（讀規則表時重跑格式檢查照樣過）；要 name 的種類照原樣存', () => {
    const kk = createKernel([FAKE])
    kk.content.load('t_strict', [{ id: 'default', mult: 3, name: '倍率的規則' }])
    kk.content.load('t_named', [{ id: 'a', name: '甲' }])
    const rule = kk.content.get('t_strict', 'default')!
    expect(rule.name).toBe('倍率的規則')
    expect(Object.keys(rule)).toEqual(['id', 'mult'])
    expect(strictMult(kk)).toBe(3)
    expect(Object.keys(kk.content.get('t_named', 'a')!)).toEqual(['id', 'name'])
    expect(JSON.parse(JSON.stringify(kk.content.get('t_named', 'a')))).toEqual({ id: 'a', name: '甲' })
    // 規則表後載入的取代、玩家的包逐筆寫進（setEntry）都一樣
    kk.content.load('t_strict', [{ id: 'default', mult: 4, name: '新的規則' }])
    expect(strictMult(kk)).toBe(4)
    expect(kk.content.get('t_strict', 'default')!.name).toBe('新的規則')
    kk.content.setEntry('t_strict', { id: 'default', mult: 5, name: '包裡的規則' }, 'mine')
    expect(strictMult(kk)).toBe(5)
    expect(Object.keys(kk.content.get('t_strict', 'default')!)).toEqual(['id', 'mult'])
  })

  it('覆蓋（applyOverlays）與快照、還原之後，不可列舉的 name 還在、照樣列舉不到', () => {
    const kk = createKernel([FAKE])
    kk.content.load('t_strict', [{ id: 'default', mult: 2, name: '原本的' }])
    kk.content.applyOverlays([{ id: 'ov', content: { t_strict: { set: [{ id: 'default', mult: 6, name: '覆蓋的' }] } } }])
    expect(strictMult(kk)).toBe(6)
    expect(kk.content.get('t_strict', 'default')!.name).toBe('覆蓋的')
    kk.content.applyOverlays([])
    const back = kk.content.get('t_strict', 'default')!
    expect(back.name).toBe('原本的')
    expect(Object.keys(back)).toEqual(['id', 'mult'])
    expect(strictMult(kk)).toBe(2)
  })

  it('真的規則表：night_rule/default 寫了 name，夜課照樣讀得到資料的數字（讀的時候會重跑格式檢查）', () => {
    const base = (RULES_PACK.content.night_rule ?? CORE_PACK.content.night_rule ?? []) as Rec[]
    const row = { ...(clone(base.find((e) => e.id === 'default')) ?? { id: 'default' }), insight_per_tier: 13, name: '夜課的規則' }
    const w = loadWorld({ features: allFeatures(), builtin: [RULES_PACK, BASE_PACK], packs: [makePack('player', { night_rule: [row] }, { id: 'named' })] })
    expect(w.report.packs.find((r) => r.id === 'named')).toMatchObject({ status: 'ok', excluded: [] })
    expect(w.k.content.get('night_rule', 'default')!.name).toBe('夜課的規則')
    expect(nightRules(w.k).insight_per_tier).toBe(13)
  })

  it('整個規則包與基本世界：每一種的每一筆換上 name 之後整組載入（validate、refs、ready）沒有被剔除的、沒有多出來的警告', () => {
    const content: Record<string, Rec[]> = {}
    for (const pack of [RULES_PACK, BASE_PACK]) {
      for (const [kind, list] of Object.entries(pack.content)) {
        for (const e of (list as Rec[]).slice(0, 6)) (content[kind] ??= []).push({ ...clone(e), name: `${NAME}（${String(e.id)}）` })
      }
    }
    expect(Object.keys(content).length).toBeGreaterThan(100)
    const plain = loadWorld({ features: allFeatures(), builtin: [RULES_PACK, BASE_PACK], packs: [] })
    const w = loadWorld({ features: allFeatures(), builtin: [RULES_PACK, BASE_PACK], packs: [makePack('player', content, { id: 'all_named' })] })
    const row = w.report.packs.find((r) => r.id === 'all_named')!
    expect(row.excluded.map((x) => `${x.kind}/${x.id}：${x.problems.join('；')}`)).toEqual([])
    expect(row.status).toBe('ok')
    const before = new Set(packWarnings(plain.k).map((x) => x.msg))
    expect(packWarnings(w.k).map((x) => x.msg).filter((m) => !before.has(m))).toEqual([])
    for (const [kind, list] of Object.entries(content)) for (const e of list) expect(w.k.content.get(kind, e.id as string)?.name, `${kind}/${String(e.id)}`).toBe(e.name)
  })
})

// ===================================================================================================================
describe('M7-names：欄位表的 x-cpp.editorRequired（1453）', () => {
  const vehicle = (): Record<string, any> => clone(FIELD_TABLES.vehicle!) as unknown as Record<string, any>

  it('meta-schema 收布林、不收別的；要寫在物件的欄位上，而且那一欄要列在同一格的 required', () => {
    const t = vehicle()
    t.properties.name['x-cpp'].editorRequired = true
    expect(fieldTableProblems(t, 'vehicle')).toEqual([])
    t.properties.name['x-cpp'].editorRequired = false
    expect(fieldTableProblems(t, 'vehicle')).toEqual([])
    t.properties.name['x-cpp'].editorRequired = 'yes'
    expect(fieldTableProblems(t, 'vehicle').map((p) => p.path)).toEqual(['properties.name.x-cpp.editorRequired'])
    const u = vehicle()
    u.properties.seats['x-cpp'].editorRequired = true
    expect(fieldTableProblems(u, 'vehicle')).toEqual([
      { path: 'properties.seats.x-cpp', msg: 'editorRequired 要配 required：seats 要列在同一格的 required（表單標必填、validate 不擋沒寫的）。' },
    ])
    const v = vehicle()
    v.properties.traits.items = { type: 'object', 'x-cpp': { label: '一個招牌', editorRequired: true } }
    expect(fieldTableProblems(v, 'vehicle').map((p) => p.msg)).toContain('editorRequired 只寫在物件的欄位上（properties 底下那一格；不寫在 $defs、items、oneOf 的分支）。')
  })

  it('checkEntry：沒寫 editorRequired 的欄位不算錯，有給 soft 就放進去（巢狀的也是；oneOf 只收挑中的那一支）', () => {
    const t = {
      kind: 't', 'x-cpp': { category: 'world', group: 'g', label: 'l', edit: 'form', order: 1 }, type: 'object',
      properties: {
        id: { type: 'string' },
        name: { type: 'string', minLength: 1, 'x-cpp': { label: '名稱', editorRequired: true } },
        part: { type: 'object', properties: { tag: { type: 'string', 'x-cpp': { editorRequired: true } }, n: { type: 'integer' } }, required: ['tag', 'n'] },
        pick: { oneOf: [
          { type: 'object', properties: { kind: { const: 'a' }, label: { type: 'string', 'x-cpp': { label: '標', editorRequired: true } } }, required: ['kind', 'label'], additionalProperties: false },
          { type: 'object', properties: { kind: { const: 'b' }, size: { type: 'integer' } }, required: ['kind', 'size'], additionalProperties: false },
        ] },
      },
      required: ['id', 'name'], examples: [],
    } as unknown as FieldTable
    const soft: Array<{ path: string; msg: string }> = []
    expect(checkEntry(t, { id: 'x', part: { n: 1 }, pick: { kind: 'a' } }, { soft })).toEqual([])
    expect(soft.map((p) => p.path)).toEqual(['name', 'part.tag', 'pick.label'])
    expect(soft[0]!.msg).toBe('「名稱」沒有填（編輯器要求填；遊戲照樣收）。')
    expect(checkEntry(t, { id: 'x', part: {} })).toEqual([{ path: 'part.n', msg: '這一格是必填的。' }])
    const soft2: Array<{ path: string; msg: string }> = []
    checkEntry(t, { id: 'x', name: '名', pick: { kind: 'b', size: 2 } }, { soft: soft2 })
    expect(soft2).toEqual([])
    // 寫了但不合格照舊是錯
    expect(checkEntry(t, { id: 'x', name: '' }).map((p) => p.path)).toEqual(['name'])
  })

  it('formModel：editorRequired 的欄位標 required 與 editorRequired', () => {
    const t = vehicle()
    t.properties.name['x-cpp'].editorRequired = true
    const f = formModel(t as unknown as FieldTable)!.fields.find((x) => x.key === 'name')!
    expect(f).toMatchObject({ required: true, editorRequired: true })
    expect(formModel(FIELD_TABLES.vehicle!)!.fields.find((x) => x.key === 'name')!.editorRequired).toBeUndefined()
  })

  it('一致性 (d)：validate 不擋沒寫 name 的規則表，欄位表把 name 列在 required——寫了 editorRequired 才過；(c) 例子帶 name 照樣過 validate', () => {
    const t = clone(FIELD_TABLES.night_rule!) as unknown as Record<string, any>
    t.properties.name = { type: 'string', minLength: 1, 'x-cpp': { label: '名稱', order: 0.5, editorRequired: true } }
    if (!t.required.includes('name')) t.required.splice(1, 0, 'name')
    for (const ex of t.examples) ex.name = '夜課的規則'
    const data = [...((RULES_PACK.content.night_rule ?? []) as Rec[])]
    const run = (table: unknown): string[] => schemaConsistency(k, 'night_rule', table, data).map(consistencyText)
    expect(run(t)).toEqual([])
    delete t.properties.name['x-cpp'].editorRequired
    expect(run(t).filter((l) => l.startsWith('night_rule（d）'))).toEqual([
      'night_rule（d） examples[0].name：拿掉這個必填的欄位，validate 沒有擋（要擋；或在欄位表這一格寫 x-cpp.lenient，說明 validate 為什麼沒擋）。',
    ])
  })

  it('(f) 照舊：engine/data 沒寫 editorRequired 的欄位，checkEntry 不算它比資料嚴', () => {
    const t = clone(FIELD_TABLES.night_rule!) as unknown as Record<string, any>
    t.properties.name = { type: 'string', minLength: 1, 'x-cpp': { label: '名稱', order: 0.5, editorRequired: true } }
    if (!t.required.includes('name')) t.required.splice(1, 0, 'name')
    for (const ex of t.examples) ex.name = '夜課的規則'
    const unnamed = ((RULES_PACK.content.night_rule ?? []) as Rec[]).map((e) => {
      const { name: _n, ...rest } = e
      return rest
    })
    expect(unnamed.every((e) => isRecord(e) && !('name' in e))).toBe(true)
    expect(schemaConsistency(k, 'night_rule', t, unnamed).filter((p) => p.step === 'f')).toEqual([])
  })
})
