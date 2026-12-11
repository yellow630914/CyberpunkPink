// M7-studio-world 的驗收（dev/work/M7-studio-world.md；UI 15.2；DATA 1.2、1.3、第 15 節；dev/adr/0024 D1、D2、D9、D10）。
// 世界編輯器的引擎那一半（engine/src/studio/world/）：清單與頁簽、空白與複製、檢查、用在哪、搜尋、差異、匯入與匯出。
// 小的世界用測試自帶的最小假資料（六個內容種類、對應的假欄位表、testkit 的 makePack）；最後一節拿真的基本世界與欄位表跑一次。

import { describe, expect, it } from 'vitest'
import type { ContentEntry, ContentPack, Feature, FieldTable, WorldContext, WorldPack } from '../../src'
import {
  ContentError, GROUP_FIELDS, NO_GROUP, PAGE_SIZE, buildUsage, buildView, checkEntryInPack, checkEntryQuick, checkWorld, copyEntry, copyId, diffAgainstBase, diffEntries, dropEntry, entryKey,
  errorCount, exportPack, findEntry, listEntries, newEntry, packToJson, parsePackJson, problemsOf, putEntry, readPack, removeFromPack, revertField, searchWorld, tabCounts,
  takenIds, titleOf, usageOf, winnerOf, withEntry, checkEntry,
} from '../../src'
import { makePack } from '../../src/testkit'
import { BASE_PACK, RULES_PACK } from '../../data'
import { FIELD_TABLES } from '../../data/schemas'
import { allFeatures } from '../../src/features'

type Rec = Record<string, unknown>
const OWNER = 'world_test'
const text = (v: unknown): boolean => typeof v === 'string' && v.trim().length > 0

/** 六個內容種類：物品、人物、引用物品的配方、在 ready 才查人物的工作、帶旗標與 later 的事件，加一張規則表。 */
const KINDS: Feature = {
  id: OWNER,
  install(k) {
    k.content.defineKind({ kind: 't_item', owner: OWNER, validate: (e) => (text(e.name) ? [] : ['name 要是不空的文字']) })
    k.content.defineKind({ kind: 't_char', owner: OWNER, validate: (e) => (text(e.name) ? [] : ['name 要是不空的文字']) })
    k.content.defineKind<{ id: string; item: string }>({ kind: 't_recipe', owner: OWNER, validate: (e) => (text(e.item) ? [] : ['item 要是物品的 id']), refs: (e) => [['t_item', e.item]] })
    k.content.defineKind({ kind: 't_rule', owner: OWNER, overridable: true, validate: (e) => (typeof e.mult === 'number' ? [] : ['mult 要是數字']) })
    k.content.defineKind({ kind: 't_job', owner: OWNER, overridable: true, validate: (e) => (text(e.npc) ? [] : ['npc 要是人物的 id']) })
    k.content.defineKind({ kind: 'event', owner: OWNER, validate: () => [] })
  },
  ready(k) {
    const p: string[] = []
    for (const job of k.content.list<{ id: string; npc: string }>('t_job')) if (!k.content.has('t_char', job.npc)) p.push(`t_job/${job.id}：npc ${job.npc} 不存在`)
    if (p.length) throw new ContentError(p)
  },
}

const table = (kind: string, meta: Rec, props: Record<string, unknown>, required: string[], examples: Rec[], prefix?: string): FieldTable =>
  ({
    kind, 'x-cpp': { edit: 'form', ...meta, ...(prefix ? { prefix } : {}) }, type: 'object',
    properties: { id: { type: 'string', pattern: prefix ? `^${prefix}[a-z0-9_]+$` : '^[a-z0-9_]+$', 'x-cpp': { label: 'id' } }, ...props }, required: ['id', ...required], examples,
  }) as unknown as FieldTable

const TABLES: Record<string, FieldTable> = {
  t_item: table('t_item', { category: 'items', group: '雜物', label: '測試物品', order: 2 }, {
    name: { $ref: 'cpp:text', 'x-cpp': { label: '名字', widget: 'text' } }, district: { type: 'string' }, faction: { type: 'string' }, grade: { type: 'integer', minimum: 1, maximum: 5 },
  }, ['name'], [{ id: 'it_min', name: '最小' }, { id: 'it_full', name: '完整', district: 'd1', faction: 'f1', grade: 2 }], 'it_'),
  t_char: table('t_char', { category: 'people', group: '角色', label: '測試人物', order: 1 }, {
    name: { $ref: 'cpp:text', 'x-cpp': { label: '名字', widget: 'text' } }, age: { type: 'integer' },
  }, ['name'], [{ id: 'c_min', name: '最小' }, { id: 'c_full', name: '完整', age: 30 }]),
  t_recipe: table('t_recipe', { category: 'items', group: '雜物', label: '配方', order: 1, title: 'item' }, {
    item: { type: 'string', 'x-cpp': { label: '物品', ref: 't_item' } },
  }, ['item'], [{ id: 'rc_min', item: 'it_a' }, { id: 'rc_full', item: 'it_b' }]),
  event: table('event', { category: 'events', group: '事件', label: '測試事件', order: 1, title: 'title' }, {
    title: { type: 'string' }, npc: { type: 'string', 'x-cpp': { label: '人', ref: 't_char' } }, text: { $ref: 'cpp:text', 'x-cpp': { label: '內文' } },
    requires: { $ref: 'cpp:requires', 'x-cpp': { dialect: 'story' } }, outcomes: { type: 'object' },
  }, ['title'], [{ id: 'ev_min', title: '最小' }, { id: 'ev_full', title: '完整', npc: 'c_base', text: '內文', requires: { flags: ['a'] }, outcomes: {} }]),
  t_job: table('t_job', { category: 'world', group: '工作', label: '測試工作', order: 3 }, { npc: { type: 'string', 'x-cpp': { ref: 't_char' } } }, ['npc'], [{ id: 'j_min', npc: 'c_base' }, { id: 'j_full', npc: 'c_base' }]),
  t_hidden: table('t_hidden', { category: 'system', group: '系統', label: '不給看', order: 9, edit: 'hidden' }, {}, [], [{ id: 'h_a' }, { id: 'h_b' }]),
}

const rules = (): ContentPack => ({ id: 'rules', content: { t_rule: [{ id: 'default', mult: 1 }] } })
const base = (extra: Record<string, unknown[]> = {}): WorldPack =>
  makePack('base', {
    t_item: [
      { id: 'it_a', name: '甲', district: 'd1', faction: 'f1', grade: 1 },
      { id: 'it_b', name: '乙', district: 'd2', faction: 'f1', grade: 2 },
      { id: 'it_c', name: '丙', district: 'd1', grade: 3 },
    ],
    t_char: [{ id: 'c_base', name: '基', age: 30 }],
    t_recipe: [{ id: 'rc_a', item: 'it_a' }],
    t_job: [{ id: 'j_base', npc: 'c_base' }],
    ...extra,
  })
const pk = (id: string, content: Record<string, unknown[]> = {}, extra: Rec = {}): WorldPack => makePack('player', content, { id, ...extra })

const ctxOf = (packs: WorldPack[], o: Partial<WorldContext> = {}): WorldContext => ({ tables: TABLES, features: [KINDS], builtin: [rules(), base()], packs, ...o })
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T

// ===================================================================================================================
describe('疊成一份世界與清單（第 1 項）', () => {
  const mine = pk('mine', {
    t_item: [{ id: 'it_a', name: '甲（改）', district: 'd1', faction: 'f1', grade: 4 }, { id: 'it_new', name: '新的' }],
    t_char: [{ id: 'c_two', name: '二' }],
  }, { remove: { t_item: ['it_b'] } })

  it('buildView：內建在前、玩家的包照順序；覆寫是 override、新增是 new、拿掉的不在清單、記在 removed', () => {
    const v = buildView(ctxOf([mine]))
    expect(v.kinds.t_item!.map((e) => e.id)).toEqual(['it_a', 'it_c', 'it_new'])
    const a = findEntry(v, 't_item', 'it_a')!
    expect(a.layers.map((l) => [l.pack, l.status])).toEqual([['base', 'builtin'], ['mine', 'override']])
    expect(winnerOf(a).entry.name).toBe('甲（改）')
    expect(findEntry(v, 't_item', 'it_new')!.layers.map((l) => l.status)).toEqual(['new'])
    expect(v.removed).toEqual([{ kind: 't_item', id: 'it_b', pack: 'mine' }])
    expect(v.packs.map((p) => [p.id, p.builtin])).toEqual([['rules', true], ['base', true], ['mine', false]])
    // 規則表也一樣（內建的規則包寫的）
    expect(v.kinds.t_rule!.map((e) => e.id)).toEqual(['default'])
  })

  it('後面的包再蓋同一筆：照順序疊；先被拿掉、後面的包又寫回來算覆寫；同一個包寫兩次後面的算數', () => {
    const second = pk('second', { t_item: [{ id: 'it_a', name: '甲（再改）' }, { id: 'it_b', name: '乙（回來）' }] })
    const v = buildView(ctxOf([mine, second]))
    expect(winnerOf(findEntry(v, 't_item', 'it_a')!).entry.name).toBe('甲（再改）')
    expect(findEntry(v, 't_item', 'it_a')!.layers.map((l) => l.pack)).toEqual(['base', 'mine', 'second'])
    expect(findEntry(v, 't_item', 'it_b')!.layers.map((l) => [l.pack, l.status])).toEqual([['second', 'override']])
    const twice = pk('twice', { t_item: [{ id: 'it_z', name: '一' }, { id: 'it_z', name: '二' }] })
    expect(winnerOf(findEntry(buildView(ctxOf([twice])), 't_item', 'it_z')!).entry.name).toBe('二')
  })

  it('壞掉的包不丟例外（沒有 content、種類不是陣列、筆不是物件）', () => {
    const broken = { format: 'cpp-worldpack', id: 'bad', name: 'bad', version: 1, role: 'player', content: { t_item: 'x', t_char: [null, 3, { name: '沒有 id' }, { id: 'c_ok', name: '好' }] } } as unknown as WorldPack
    const none = { id: 'none' } as unknown as WorldPack
    const v = buildView(ctxOf([broken, none, null as unknown as WorldPack]))
    expect(v.kinds.t_char!.map((e) => e.id)).toEqual(['c_base', 'c_ok'])
    expect(() => checkWorld(ctxOf([broken, none, null as unknown as WorldPack]))).not.toThrow()
  })

  it('listEntries：id、顯示名、來自哪個包、新增或覆寫、寫過的包', () => {
    const v = buildView(ctxOf([mine]))
    const page = listEntries(v, 't_item', { tables: TABLES })
    expect(page.total).toBe(3)
    expect(page.items.map((i) => [i.id, i.title, i.pack, i.status])).toEqual([
      ['it_a', '甲（改）', 'mine', 'override'], ['it_c', '丙', 'base', 'builtin'], ['it_new', '新的', 'mine', 'new'],
    ])
    expect(page.items[0]!.packs).toEqual(['base', 'mine'])
    expect(listEntries(v, 't_nothing').items).toEqual([])
  })

  it('顯示名照 formModel 的 title 規則：x-cpp.title、沒寫是 name、沒有 name 欄位是 id；沒有欄位表的看 name、title、id', () => {
    expect(titleOf(TABLES.t_recipe, { id: 'rc_a', item: 'it_a' })).toBe('it_a')
    expect(titleOf(TABLES.t_item, { id: 'it_a', name: '甲' })).toBe('甲')
    expect(titleOf(TABLES.t_item, { id: 'it_a', name: '  ' })).toBe('it_a')
    expect(titleOf(TABLES.t_job, { id: 'j_a', npc: 'x' })).toBe('j_a')
    expect(titleOf(undefined, { id: 'x1', name: '名' })).toBe('名')
    expect(titleOf(undefined, { id: 'x2', title: '標題' })).toBe('標題')
    expect(titleOf(undefined, { id: 'x3' })).toBe('x3')
  })

  it('「只看這個包」是這個包寫過的（含被後面的包蓋掉的）；status 是這個包裡的；「只看有錯的」要給檢查的結果', () => {
    const second = pk('second', { t_item: [{ id: 'it_a', name: '甲（再改）' }] })
    const ctx = ctxOf([mine, second])
    const v = buildView(ctx)
    const m = listEntries(v, 't_item', { tables: TABLES, scope: { pack: 'mine' } })
    expect(m.items.map((i) => [i.id, i.status, i.pack])).toEqual([['it_a', 'override', 'mine'], ['it_new', 'new', 'mine']])
    const s = listEntries(v, 't_item', { tables: TABLES, scope: { pack: 'second' } })
    expect(s.items.map((i) => i.id)).toEqual(['it_a'])
    // 有錯的：it_bad 沒有名字
    const withBad = ctxOf([pk('mine', { t_item: [{ id: 'it_ok', name: '好' }, { id: 'it_bad', grade: 9 }] })])
    const check = checkWorld(withBad)
    const vb = check.view
    const all = listEntries(vb, 't_item', { tables: TABLES, check })
    expect(all.items.find((i) => i.id === 'it_bad')!.errors).toBeGreaterThan(0)
    expect(all.items.find((i) => i.id === 'it_ok')!.errors).toBe(0)
    const bad = listEntries(vb, 't_item', { tables: TABLES, check, scope: 'errors' })
    expect(bad.items.map((i) => i.id)).toEqual(['it_bad'])
    expect(listEntries(vb, 't_item', { tables: TABLES, check, scope: { pack: 'mine', errors: true } }).items.map((i) => i.id)).toEqual(['it_bad'])
    expect(listEntries(vb, 't_item', { tables: TABLES, scope: 'errors' }).items).toEqual([]) // 沒給檢查的結果就看不出錯
  })

  it('分頁：一次 50 筆；頁數超出範圍夾回；pageSize 可以改', () => {
    const many = makePack('base', { t_item: Array.from({ length: 120 }, (_, i) => ({ id: `it_${String(i + 1).padStart(3, '0')}`, name: `物品${i + 1}` })) })
    const v = buildView({ builtin: [many], packs: [] })
    expect(PAGE_SIZE).toBe(50)
    const p1 = listEntries(v, 't_item')
    expect([p1.total, p1.pages, p1.page, p1.items.length]).toEqual([120, 3, 1, 50])
    expect(listEntries(v, 't_item', { page: 3 }).items.map((i) => i.id)).toEqual(Array.from({ length: 20 }, (_, i) => `it_${String(i + 101).padStart(3, '0')}`))
    expect(listEntries(v, 't_item', { page: 99 }).page).toBe(3)
    expect(listEntries(v, 't_item', { page: 0 }).page).toBe(1)
    expect(listEntries(v, 't_item', { pageSize: 25 }).pages).toBe(5)
    expect(listEntries(v, 't_item', { page: 2 }).items[0]!.id).toBe('it_051')
    const empty = listEntries(v, 't_none')
    expect([empty.total, empty.pages, empty.page]).toEqual([0, 1, 1])
  })

  it('分組：依區、勢力、等級；欄位存在才分（有欄位表看欄位表，沒有欄位表看有沒有一筆寫了）；沒寫的歸 NO_GROUP 排最後', () => {
    expect(Object.keys(GROUP_FIELDS)).toEqual(['district', 'faction', 'grade'])
    const v = buildView(ctxOf([]))
    const byDistrict = listEntries(v, 't_item', { tables: TABLES, groupBy: 'district' })
    expect(byDistrict.groupable).toEqual(['district', 'faction', 'grade'])
    expect(byDistrict.items.map((i) => [i.id, i.group])).toEqual([['it_a', 'd1'], ['it_c', 'd1'], ['it_b', 'd2']])
    expect(byDistrict.groups).toEqual([{ group: 'd1', count: 2 }, { group: 'd2', count: 1 }])
    const byFaction = listEntries(v, 't_item', { tables: TABLES, groupBy: 'faction' })
    expect(byFaction.items.map((i) => [i.id, i.group])).toEqual([['it_a', 'f1'], ['it_b', 'f1'], ['it_c', NO_GROUP]])
    expect(byFaction.groups!.map((g) => g.group)).toEqual(['f1', NO_GROUP])
    expect(listEntries(v, 't_item', { tables: TABLES, groupBy: 'grade' }).items.map((i) => i.group)).toEqual(['1', '2', '3'])
    // 配方沒有這三個欄位：不能分
    expect(listEntries(v, 't_recipe', { tables: TABLES }).groupable).toEqual([])
    // 沒有欄位表：看資料
    expect(listEntries(v, 't_item').groupable).toEqual(['district', 'faction', 'grade'])
    expect(listEntries(v, 't_recipe').groupable).toEqual([])
  })
})

// ===================================================================================================================
describe('頁簽的筆數與紅點', () => {
  it('每一類每一種的筆數與錯誤數；十類（加規則表）都列出來；hidden 與 system 的不列', () => {
    const ctx = ctxOf([pk('mine', { t_item: [{ id: 'it_bad' }, { id: 'it_ok', name: '好' }], t_char: [{ id: 'c_kid', name: '小', age: 17 }] })])
    const check = checkWorld(ctx)
    const tabs = tabCounts(check.view, TABLES, check)
    expect(tabs.map((t) => t.category)).toEqual(['world', 'net', 'people', 'items', 'skills', 'enemies', 'events', 'quests', 'media', 'guides', 'rules'])
    const items = tabs.find((t) => t.category === 'items')!
    expect(items.label).toBe('物品')
    expect(items.kinds.map((k) => [k.kind, k.count, k.errors])).toEqual([['t_recipe', 1, 0], ['t_item', 5, 1]]) // order 1、2；it_bad 沒有 name
    expect([items.count, items.errors]).toEqual([6, 1])
    const people = tabs.find((t) => t.category === 'people')!
    expect(people.kinds.map((k) => [k.kind, k.count, k.errors])).toEqual([['t_char', 2, 1]]) // c_kid 年齡低於 18
    expect(tabs.find((t) => t.category === 'world')!.kinds.map((k) => k.kind)).toEqual(['t_job'])
    expect(tabs.find((t) => t.category === 'net')!.kinds).toEqual([])
    expect(tabs.flatMap((t) => t.kinds.map((k) => k.kind))).not.toContain('t_hidden')
    expect(tabs.flatMap((t) => t.kinds.map((k) => k.kind))).not.toContain('t_rule') // 沒有欄位表的種類不在頁簽
    expect(tabs.find((t) => t.category === 'items')!.kinds[0]!.group).toBe('雜物')
  })

  it('沒給檢查的結果就沒有錯誤數；被拿掉的不算筆數', () => {
    const v = buildView(ctxOf([pk('mine', {}, { remove: { t_item: ['it_a', 'it_b'] } })]))
    const items = tabCounts(v, TABLES).find((t) => t.category === 'items')!
    expect(items.kinds.find((k) => k.kind === 't_item')).toMatchObject({ count: 1, errors: 0 })
  })
})

// ===================================================================================================================
describe('空白的一筆與複製（第 2 項）', () => {
  it('newEntry：用 blankEntry，通過欄位表；id 已經有了就接 _2、_3', () => {
    const e = newEntry(TABLES.t_item!)
    expect(e.id).toBe('it_new')
    expect(checkEntry(TABLES.t_item!, e)).toEqual([])
    const taken = new Set(['it_new', 'it_new_2'])
    const e3 = newEntry(TABLES.t_item!, taken)
    expect(e3.id).toBe('it_new_3')
    expect(checkEntry(TABLES.t_item!, e3)).toEqual([])
    // 沒有前綴的種類
    expect(newEntry(TABLES.t_char!).id).toBe('new')
    expect(newEntry(TABLES.t_char!, new Set(['new'])).id).toBe('new_2')
  })

  it('takenIds：生效的與被拿掉的 id 都算', () => {
    const v = buildView(ctxOf([pk('mine', { t_item: [{ id: 'it_new', name: 'x' }] }, { remove: { t_item: ['it_b'] } })]))
    expect([...takenIds(v, 't_item')].sort()).toEqual(['it_a', 'it_b', 'it_c', 'it_new'])
    expect(newEntry(TABLES.t_item!, takenIds(v, 't_item')).id).toBe('it_new_2')
  })

  it('copyEntry：整筆深拷貝，id 是 <原 id>_copy，重複接 2、3；原本的不動；複製的複製不會越接越長', () => {
    const orig: ContentEntry = { id: 'it_a', name: '甲', tags: ['x'], nested: { n: 1 } }
    const c1 = copyEntry(TABLES.t_item, orig, new Set(['it_a']))
    expect(c1).toEqual({ id: 'it_a_copy', name: '甲', tags: ['x'], nested: { n: 1 } })
    ;(c1.tags as string[]).push('y')
    expect(orig.tags).toEqual(['x'])
    expect(copyEntry(TABLES.t_item, orig, new Set(['it_a', 'it_a_copy'])).id).toBe('it_a_copy2')
    expect(copyEntry(TABLES.t_item, orig, new Set(['it_a', 'it_a_copy', 'it_a_copy2'])).id).toBe('it_a_copy3')
    expect(copyId(TABLES.t_item, 'it_a_copy', new Set(['it_a', 'it_a_copy']))).toBe('it_a_copy2')
    expect(copyId(undefined, 'x', new Set())).toBe('x_copy')
  })

  it('複製的 id 過 isId 與欄位表 id 那一格（pattern、maxLength）', () => {
    const t = clone(TABLES.t_item!)
    ;(t.properties.id as unknown as Rec).maxLength = 8
    // it_a_copy 有 9 個字：不合格；每一個候選都不合格時退回 <id>_copy
    expect(copyId(t, 'it_a', new Set())).toBe('it_a_copy')
    ;(t.properties.id as unknown as Rec).maxLength = 12
    expect(copyId(t, 'it_a', new Set(['it_a_copy']))).toBe('it_a_copy2')
    expect(checkEntry(TABLES.t_item!, copyEntry(TABLES.t_item, { id: 'it_a', name: '甲' }, new Set(['it_a'])))).toEqual([])
  })
})

// ===================================================================================================================
describe('檢查：單筆（第 3 項）', () => {
  it('checkEntryQuick：欄位表加上年齡；沒有欄位表的種類只查年齡；不是物件、沒有 id 回問題不丟例外', () => {
    expect(checkEntryQuick(TABLES.t_item, { id: 'it_a', name: '甲' })).toEqual([])
    const bad = checkEntryQuick(TABLES.t_item, { id: 'x', name: '', grade: 9 })
    expect(bad.map((p) => p.source)).toEqual(['schema', 'schema', 'schema'])
    expect(bad.every((p) => p.level === 'error')).toBe(true)
    const kid = checkEntryQuick(undefined, { id: 'c_kid', who: { age: 17 }, age: 12 })
    expect(kid.map((p) => [p.source, p.path]).sort()).toEqual([['age', 'age'], ['age', 'who.age']])
    expect(kid[0]!.msg).toContain('18')
    expect(checkEntryQuick(undefined, { id: 'c_ok', age: 18 })).toEqual([])
    expect(checkEntryQuick(TABLES.t_item, 42)[0]!.msg).toContain('物件')
    expect(checkEntryQuick(TABLES.t_item, { name: '沒有 id' }).some((p) => p.path === 'id')).toBe(true)
  })

  it('年齡低於 18 是錯（欄位表沒有限制也一樣）；試載入的年齡那句不重複', () => {
    const ctx = ctxOf([pk('mine')])
    const c = checkEntryInPack(ctx, 'mine', 't_char', { id: 'c_kid', name: '小', age: 17 })
    expect(c.hasErrors).toBe(true)
    expect(c.self.filter((p) => p.source === 'age')).toHaveLength(1)
    expect(c.self.filter((p) => p.msg.includes('不能低於 18'))).toHaveLength(1)
    expect(checkEntryInPack(ctx, 'mine', 't_char', { id: 'c_adult', name: '大', age: 18 }).hasErrors).toBe(false)
  })

  it('這一件與這個包的其他地方：欄位表、試載入（validate、refs、ready）分開記；別的包的問題不算', () => {
    const other = pk('other', { t_char: [{ id: 'c_o', name: '別包的小孩', age: 5 }] })
    const mine = pk('mine', { t_recipe: [{ id: 'rc_old', item: 'it_nope' }], t_char: [{ id: 'c_bad', name: '壞', age: 3 }] })
    const ctx = ctxOf([other, mine])
    // 這一件：引用不存在的物品（試載入的 refs）
    const c = checkEntryInPack(ctx, 'mine', 't_recipe', { id: 'rc_x', item: 'it_zzz' })
    expect(c.hasErrors).toBe(true)
    expect(c.self.some((p) => p.source === 'load' && p.msg.includes('it_zzz'))).toBe(true)
    // 其他地方：同一個包裡別的筆（rc_old 引用斷了、c_bad 年齡），不含別的包的 c_o，也不含這一筆
    const ids = c.elsewhere.map((p) => p.id)
    expect(ids).toContain('rc_old')
    expect(ids).toContain('c_bad')
    expect(ids).not.toContain('c_o')
    expect(c.elsewhere.every((p) => p.id !== 'rc_x')).toBe(true)
    // 修好這一件：self 沒有錯，但其他地方照樣有
    const fixed = checkEntryInPack(ctx, 'mine', 't_recipe', { id: 'rc_x', item: 'it_a' })
    expect(fixed.hasErrors).toBe(false)
    expect(fixed.self).toEqual([])
    expect(fixed.elsewhere.length).toBeGreaterThan(0)
  })

  it('有錯也可以存：hasErrors 只是標記；存進包之後（putEntry）整份世界照樣載得起來，那一筆被剔除、回到前面的版本', () => {
    const ctx = ctxOf([pk('mine')])
    const bad = { id: 'it_a', name: '' }
    expect(checkEntryInPack(ctx, 'mine', 't_item', bad).hasErrors).toBe(true)
    const saved = withEntry(ctx, 'mine', 't_item', bad)
    expect(saved.packs[0]!.content.t_item).toEqual([bad])
    const check = checkWorld(saved)
    expect(check.loadError).toBeUndefined()
    expect(check.report!.packs.find((p) => p.id === 'mine')!.excluded).toHaveLength(1)
    expect(errorCount(problemsOf(check, 'mine', 't_item', 'it_a'))).toBeGreaterThan(0)
  })

  it('改這一筆讓別筆的引用斷掉：問題出現在其他地方（連鎖）', () => {
    const mine = pk('mine', { t_item: [{ id: 'it_x', name: 'x' }], t_recipe: [{ id: 'rc_x', item: 'it_x' }] })
    const ctx = ctxOf([mine])
    expect(checkEntryInPack(ctx, 'mine', 't_item', { id: 'it_x', name: 'x' }).elsewhere).toEqual([])
    const c = checkEntryInPack(ctx, 'mine', 't_item', { id: 'it_x', name: '' })
    expect(c.hasErrors).toBe(true)
    expect(c.elsewhere.some((p) => p.id === 'rc_x')).toBe(true)
  })

  it('包 id 找不到：當作新的空包；entry 不是物件或沒有 id 只回欄位表那一關；trial: false 不建 kernel', () => {
    const ctx = ctxOf([])
    const c = checkEntryInPack(ctx, 'fresh', 't_item', { id: 'it_n', name: '新' })
    expect(c).toMatchObject({ hasErrors: false, self: [] })
    const noId = checkEntryInPack(ctx, 'fresh', 't_item', { name: 'x' })
    expect(noId.hasErrors).toBe(true)
    expect(noId.elsewhere).toEqual([])
    expect(checkEntryInPack(ctx, 'fresh', 't_item', null).hasErrors).toBe(true)
    const quick = checkEntryInPack({ ...ctx, features: [] }, 'fresh', 't_recipe', { id: 'rc_n', item: 'it_zzz' }, { trial: false })
    expect(quick.hasErrors).toBe(false) // 引用斷掉要試載入才看得到
  })
})

// ===================================================================================================================
describe('檢查：整包（第 3 項）', () => {
  it('試載入整組包：被剔除的筆、原因照包、kind、id 歸到每一筆；每一包有錯的筆數', () => {
    const ctx = ctxOf([
      pk('good', { t_item: [{ id: 'it_g', name: 'g' }] }),
      pk('mixed', { t_item: [{ id: 'it_ok', name: 'ok' }, { id: 'it_noname', name: '' }], t_recipe: [{ id: 'rc_bad', item: 'it_nowhere' }], t_char: [{ id: 'c_kid', name: '小', age: 17 }] }),
    ])
    const c = checkWorld(ctx)
    expect(c.loadError).toBeUndefined()
    expect(c.report!.packs.map((p) => [p.id, p.status])).toEqual([['rules', 'ok'], ['base', 'ok'], ['good', 'ok'], ['mixed', 'partial']])
    expect(errorCount(problemsOf(c, 'good', 't_item', 'it_g'))).toBe(0)
    expect(errorCount(problemsOf(c, 'mixed', 't_item', 'it_ok'))).toBe(0)
    // 0ik⑩：欄位表報過的欄位，試載入不再報第二次（原因在欄位表那一條）；只有試載入才看得出的錯（rc_bad 引用查不到）照報 load
    expect(problemsOf(c, 'mixed', 't_item', 'it_noname').some((p) => p.source === 'schema' && p.level === 'error')).toBe(true)
    expect(problemsOf(c, 'mixed', 't_recipe', 'rc_bad').some((p) => p.source === 'load' && p.op === 'set')).toBe(true)
    expect(problemsOf(c, 'mixed', 't_recipe', 'rc_bad').some((p) => p.msg.includes('it_nowhere'))).toBe(true)
    expect(problemsOf(c, 'mixed', 't_char', 'c_kid').map((p) => p.source)).toEqual(['age'])
    const rows = Object.fromEntries(c.packs.map((r) => [r.id, r]))
    expect(rows.base).toMatchObject({ status: 'builtin', builtin: true, errors: 0, entries: 6 })
    expect(rows.good).toMatchObject({ status: 'ok', errors: 0, entries: 1 })
    expect(rows.mixed).toMatchObject({ status: 'partial', errors: 3, entries: 4 })
    expect(c.problems.every((p) => p.level === 'error' || p.source === 'warning')).toBe(true)
  })

  it('連鎖：玩家的包寫錯的人物讓內建的工作的引用斷掉，歸到寫它的包', () => {
    const ctx = ctxOf([pk('mine', { t_char: [{ id: 'c_base', name: '' }] })])
    const c = checkWorld(ctx)
    expect(errorCount(problemsOf(c, 'mine', 't_char', 'c_base'))).toBeGreaterThan(0)
    expect(c.packs.find((r) => r.id === 'mine')).toMatchObject({ status: 'rejected' })
  })

  it('整包沒套上（manifest 錯、needs 沒滿足）：每一筆都標錯、原因寫在包的問題裡', () => {
    const reserved = pk('core', { t_item: [{ id: 'it_r1', name: '甲' }, { id: 'it_r2', name: '乙' }] })
    const needy = pk('needy', { t_item: [{ id: 'it_n', name: '丙' }] }, { needs: { packs: ['missing_pack'] } })
    const c = checkWorld(ctxOf([reserved, needy]))
    for (const [pack, ids] of [['core', ['it_r1', 'it_r2']], ['needy', ['it_n']]] as const) {
      const row = c.packs.find((r) => r.id === pack)!
      expect(row.status).toBe('rejected')
      expect(row.problems.length).toBeGreaterThan(0)
      expect(row.errors).toBe(ids.length)
      for (const id of ids) expect(problemsOf(c, pack, 't_item', id).some((p) => p.source === 'pack' && p.msg.includes('沒有套上'))).toBe(true)
    }
    expect(c.problems.some((p) => p.source === 'pack' && p.kind === undefined && p.pack === 'needy')).toBe(true)
  })

  it('remove 一筆不存在的：那個動作被剔除，記成 op: remove，不算那一包「有錯的筆」', () => {
    const c = checkWorld(ctxOf([pk('mine', { t_item: [{ id: 'it_k', name: 'k' }] }, { remove: { t_item: ['it_ghost'] } })]))
    const p = problemsOf(c, 'mine', 't_item', 'it_ghost')
    expect(p).toHaveLength(1)
    expect(p[0]).toMatchObject({ op: 'remove', level: 'error' })
    expect(c.packs.find((r) => r.id === 'mine')).toMatchObject({ status: 'partial', errors: 0 })
  })

  it('內建的包自己出錯：不丟例外，loadError 與 world 的問題；欄位表那一關照樣跑', () => {
    const broken = makePack('base', { t_item: [{ id: 'it_x', name: '' }] }, { id: 'brokenbase' })
    const c = checkWorld(ctxOf([], { builtin: [rules(), broken] }))
    expect(c.report).toBeNull()
    expect(c.loadError).toContain('內容的格式錯誤')
    expect(c.problems.some((p) => p.source === 'world')).toBe(true)
    expect(errorCount(problemsOf(c, 'brokenbase', 't_item', 'it_x'))).toBe(1) // 欄位表
  })

  it('選項：trial: false 只查欄位表與年齡；schema 可以只查幾個包或都不查', () => {
    const ctx = ctxOf([pk('mine', { t_item: [{ id: 'it_noname', name: '' }], t_recipe: [{ id: 'rc_bad', item: 'it_nowhere' }] })])
    const quick = checkWorld(ctx, { trial: false })
    expect(quick.report).toBeNull()
    expect(quick.loadError).toBeUndefined()
    expect(errorCount(problemsOf(quick, 'mine', 't_item', 'it_noname'))).toBe(1)
    expect(problemsOf(quick, 'mine', 't_recipe', 'rc_bad')).toEqual([]) // 引用斷掉要試載入才知道
    const none = checkWorld(ctx, { schema: false })
    expect(none.problems.every((p) => p.source !== 'schema')).toBe(true)
    expect(none.report).not.toBeNull()
    const only = checkWorld(ctx, { schema: ['base'], trial: false })
    expect(only.problems).toEqual([])
  })

  it('內容的警告（Feature.warnings）歸到那一筆，level 是 warning、不算錯', () => {
    const warns: Feature = { id: 'warner', install() {}, warnings: (k) => k.content.list('t_item').filter((e) => e.id === 'it_warn').map(() => 't_item/it_warn：這一筆怪怪的') }
    const ctx = ctxOf([pk('mine', { t_item: [{ id: 'it_warn', name: '警告' }] })], { features: [KINDS, warns] })
    const c = checkWorld(ctx)
    const p = problemsOf(c, 'mine', 't_item', 'it_warn')
    expect(p).toEqual([expect.objectContaining({ level: 'warning', source: 'warning' })])
    expect(errorCount(p)).toBe(0)
    const page = listEntries(c.view, 't_item', { tables: TABLES, check: c })
    expect(page.items.find((i) => i.id === 'it_warn')).toMatchObject({ errors: 0, warnings: 1 })
  })
})

// ===================================================================================================================
describe('用在哪（第 4 項）', () => {
  const ev = (): ContentEntry[] => [
    {
      id: 'ev_a', title: '甲', npc: 'c_base', text: '一段內文',
      requires: { flags: ['f_x'], flags_none: ['story:f_y'], flags_any: ['f_any'], counters: { wall: { min: 1 } }, counters_any: [{ truth: { min: 2 } }] },
      outcomes: {
        success: {
          set_flags: ['f_z'], counters: { wall: 1 },
          effects: [['flag', 'story:f_w', true], ['counters', { truth: 1 }], { kind: 'flag', key: 'ai:t', value: 1 }, ['cash', 5]],
          later: [{ after_hours: 12, npc: 'c_base', life: '近況', flags: ['f_l'], event: { id: 'ev_b', p: 1 }, feed: [{ who: '$a', as: 'party', text: '嗨', delay_hours: 3 }], requires: { flags: ['f_z'] } }],
          feed: { who: 'passerby', as: 'witness', text: '路人說' },
        },
      },
    },
    { id: 'ev_b', title: '乙', requires: { flags: ['f_x', 'f_l'], counters: { wall: { max: 3 } } }, outcomes: { success: { set_flags: ['f_x'], effects: [{ kind: 'counters', values: { wall: -1 } }, { kind: 'later', after_hours: 2, npc: '$a', flags: { f_q: true } }] } } },
    { id: 'ev_c', title: '丙', requires: { kind: 'all', of: [{ kind: 'flag', key: 'story:f_z' }, { kind: 'not', of: { kind: 'counter', key: 'story:wall', min: 5 } }] } },
  ]
  const world = (): WorldContext => ctxOf([pk('mine', { event: ev() })])
  const idx = () => {
    const c = world()
    return buildUsage(buildView(c), c.tables)
  }
  const names = (l: Array<{ name: string }>) => l.map((x) => x.name).sort()

  it('旗標：條件的 flags／flags_none／flags_any／{ kind: flag } 是讀、結果的 set_flags、效果的 flag（含位置參數）、later 的 flags 是寫；story: 前綴拿掉', () => {
    const u = usageOf(idx(), 'event', 'ev_a')!
    expect(names(u.reads.flags)).toEqual(['f_any', 'f_x', 'f_y', 'f_z'])
    expect(names(u.writes.flags)).toEqual(['ai:t', 'f_l', 'f_w', 'f_z'])
    const b = usageOf(idx(), 'event', 'ev_b')!
    expect(names(b.reads.flags)).toEqual(['f_l', 'f_x'])
    expect(names(b.writes.flags)).toEqual(['f_q', 'f_x']) // later 的 flags 可以寫物件
    const c = usageOf(idx(), 'event', 'ev_c')!
    expect(names(c.reads.flags)).toEqual(['f_z'])
    expect(c.writes.flags).toEqual([])
  })

  it('旗標的另一頭：同一個旗標誰也寫它、誰讀它（不含自己）；讀了卻沒有人寫的列在 unwrittenFlags', () => {
    const a = usageOf(idx(), 'event', 'ev_a')!
    const fx = a.reads.flags.find((l) => l.name === 'f_x')!
    expect(fx.writers.map((r) => r.id)).toEqual(['ev_b'])
    expect(fx.readers.map((r) => r.id)).toEqual(['ev_b'])
    expect(fx.paths).toEqual(['requires.flags'])
    const fz = a.writes.flags.find((l) => l.name === 'f_z')!
    expect(fz.readers.map((r) => r.id).sort()).toEqual(['ev_c'])
    expect(fz.paths).toEqual(['outcomes.success.set_flags'])
    expect(a.unwrittenFlags.sort()).toEqual(['f_any', 'f_y'])
    // 自己寫自己讀不算沒人寫
    const b = usageOf(idx(), 'event', 'ev_b')!
    expect(b.unwrittenFlags).toEqual([]) // f_x 自己寫、f_l 是 ev_a 的 later 寫的
  })

  it('計數器：條件的 counters／counters_any／{ kind: counter } 是讀、結果與效果的 counters 是寫', () => {
    const a = usageOf(idx(), 'event', 'ev_a')!
    expect(names(a.reads.counters)).toEqual(['truth', 'wall'])
    expect(names(a.writes.counters)).toEqual(['truth', 'wall'])
    const wall = a.writes.counters.find((l) => l.name === 'wall')!
    expect(wall.writers.map((r) => r.id)).toEqual(['ev_b'])
    expect(wall.readers.map((r) => r.id).sort()).toEqual(['ev_b', 'ev_c'])
    expect(usageOf(idx(), 'event', 'ev_c')!.reads.counters.map((l) => l.name)).toEqual(['wall'])
  })

  it('引用：欄位表的 x-cpp.ref 與 later 的 npc、event；找得到才算存在；反查「誰引用我」', () => {
    const i = idx()
    const a = usageOf(i, 'event', 'ev_a')!
    expect(a.refs.map((r) => [r.path, r.kind, r.id, r.exists, r.via]).sort()).toEqual([
      ['npc', 't_char', 'c_base', true, 'field'],
      ['outcomes.success.later[0].event.id', 'event', 'ev_b', true, 'later'],
      ['outcomes.success.later[0].npc', 'npc', 'c_base', false, 'later'],
    ].sort())
    // 欄位表的引用：配方的 item 指到物品
    const r = usageOf(i, 't_recipe', 'rc_a')!
    expect(r.refs).toEqual([{ path: 'item', kind: 't_item', id: 'it_a', exists: true, via: 'field' }])
    // 反查：物品 it_a 被配方 rc_a 引用；人物 c_base 被事件 ev_a 與工作 j_base 引用
    expect(usageOf(i, 't_item', 'it_a')!.usedBy).toEqual([{ kind: 't_recipe', id: 'rc_a', path: 'item' }])
    expect(usageOf(i, 't_char', 'c_base')!.usedBy.map((x) => `${x.kind}/${x.id}`).sort()).toEqual(['event/ev_a', 't_job/j_base'])
    expect(usageOf(i, 't_item', 'it_b')!.usedBy).toEqual([])
  })

  it('引用不存在的東西：exists 是 false，列了好幾種時找得到的那一種', () => {
    const tbl = clone(TABLES)
    ;(tbl.event!.properties.npc as unknown as { 'x-cpp': Rec })['x-cpp'].ref = ['t_item', 't_char']
    const c = { ...world(), tables: tbl }
    const i = buildUsage(buildView(c), c.tables)
    expect(usageOf(i, 'event', 'ev_a')!.refs.find((x) => x.path === 'npc')).toMatchObject({ kind: 't_char', exists: true })
    const ghost = pk('ghost', { event: [{ id: 'ev_g', title: 'g', npc: 'nobody' }] })
    const c2 = { ...ctxOf([ghost]), tables: tbl }
    expect(usageOf(buildUsage(buildView(c2), tbl), 'event', 'ev_g')!.refs).toEqual([{ path: 'npc', kind: 't_item', id: 'nobody', exists: false, via: 'field' }])
  })

  it('later 與 feed：排出去的世界結果與貼文；自己會不會被別的內容排出來（scheduledBy，只有 later.event 指到的事件）', () => {
    const i = idx()
    const a = usageOf(i, 'event', 'ev_a')!
    expect(a.laters).toEqual([{
      path: 'outcomes.success.later[0]', afterHours: 12, npc: 'c_base', event: 'ev_b', flags: ['f_l'], hasLife: true, feeds: 1, hasRequires: true,
    }])
    expect(a.feeds).toEqual([
      { path: 'outcomes.success.later[0].feed[0]', who: '$a', as: 'party', text: '嗨', delayHours: 3 },
      { path: 'outcomes.success.feed', who: 'passerby', as: 'witness', text: '路人說' },
    ])
    expect(usageOf(i, 'event', 'ev_b')!.scheduledBy).toEqual([{ kind: 'event', id: 'ev_a', path: 'outcomes.success.later[0]' }])
    expect(usageOf(i, 'event', 'ev_a')!.scheduledBy).toEqual([])
    // 效果寫成 { kind: 'later' }
    expect(usageOf(i, 'event', 'ev_b')!.laters).toEqual([expect.objectContaining({ path: 'outcomes.success.effects[1]', afterHours: 2, npc: '$a', flags: ['f_q'] })])
    // later 的 npc 是 $a 這類代號不算引用
    expect(usageOf(i, 'event', 'ev_b')!.refs).toEqual([])
  })

  it('later 的 at 寫成「+天數 時段」', () => {
    const c = ctxOf([pk('mine', { event: [{ id: 'ev_t', title: 't', outcomes: { success: { later: [{ at: { day_offset: 1, slot: 'noon' }, life: '明天中午' }] } } }] })])
    const u = usageOf(buildUsage(buildView(c), c.tables), 'event', 'ev_t')!
    expect(u.laters[0]).toMatchObject({ at: '+1 noon', hasLife: true })
  })

  it('編輯中的樣子：entry 有給就掃它（別的筆照索引）；世界裡找不到也沒給 entry 回 null；沒有欄位表的種類照樣掃旗標', () => {
    const i = idx()
    const edited: ContentEntry = { id: 'ev_c', title: '丙', requires: { flags: ['f_new'] }, outcomes: { success: { set_flags: ['f_x'] } } }
    const u = usageOf(i, 'event', 'ev_c', edited)!
    expect(u.reads.flags.map((l) => l.name)).toEqual(['f_new'])
    expect(u.writes.flags[0]!.writers.map((r) => r.id)).toEqual(['ev_b']) // f_x 別的筆也寫
    expect(u.unwrittenFlags).toEqual(['f_new'])
    expect(usageOf(i, 'event', 'ev_nope')).toBeNull()
    expect(usageOf(i, 'event', 'ev_nope', { id: 'ev_nope', title: 'n' })).not.toBeNull()
    // 沒有欄位表
    const c = { ...world(), tables: {} }
    const j = buildUsage(buildView(c), c.tables)
    expect(usageOf(j, 'event', 'ev_a')!.writes.flags.map((l) => l.name).sort()).toEqual(['ai:t', 'f_l', 'f_w', 'f_z'])
    expect(usageOf(j, 'event', 'ev_a')!.refs.map((r) => r.via)).toEqual(['later', 'later']) // 沒有欄位表就沒有欄位表的引用
  })
})

// ===================================================================================================================
describe('搜尋（第 5 項）', () => {
  const ctx = ctxOf([pk('mine', {
    t_item: [{ id: 'it_sword', name: '長劍', desc: '一把很長的劍，劍身有刻字', nested: { note: 'Sword of Dawn' } }, { id: 'it_shield', name: '盾牌', desc: '擋劍用' }],
    event: [{ id: 'ev_sword', title: '劍的故事', text: '從前有一把劍' }],
  })])
  const v = buildView(ctx)

  it('用名字、id 或內文找，回種類、id、顯示名、命中的欄位', () => {
    const byName = searchWorld(v, '長劍', { tables: TABLES })
    expect(byName.map((h) => [h.kind, h.id, h.title])).toEqual([['t_item', 'it_sword', '長劍']])
    expect(byName[0]!.fields).toEqual([{ path: 'name', snippet: '長劍' }])
    expect(searchWorld(v, '劍身', { tables: TABLES })[0]!.fields.map((f) => f.path)).toEqual(['desc'])
    expect(byName[0]!.kindLabel).toBe('測試物品')
    const byId = searchWorld(v, 'it_shield', { tables: TABLES })
    expect(byId.map((h) => h.id)).toEqual(['it_shield'])
    expect(byId[0]!.fields[0]).toEqual({ path: 'id', snippet: 'it_shield' })
    const byText = searchWorld(v, '刻字', { tables: TABLES })
    expect(byText).toHaveLength(1)
    expect(byText[0]!.fields).toEqual([{ path: 'desc', snippet: '一把很長的劍，劍身有刻字' }])
    expect(searchWorld(v, '從前', { tables: TABLES })[0]).toMatchObject({ kind: 'event', id: 'ev_sword', title: '劍的故事' })
  })

  it('跨所有種類；不分大小寫；巢狀的欄位也找；空白隔開的幾個詞要全部對得上', () => {
    expect(searchWorld(v, '劍', { tables: TABLES }).map((h) => h.id).sort()).toEqual(['ev_sword', 'it_shield', 'it_sword'])
    expect(searchWorld(v, 'SWORD', { tables: TABLES }).map((h) => h.id).sort()).toEqual(['ev_sword', 'it_sword'])
    expect(searchWorld(v, 'dawn')[0]!.fields).toEqual([{ path: 'nested.note', snippet: 'Sword of Dawn' }])
    expect(searchWorld(v, '劍 刻字').map((h) => h.id)).toEqual(['it_sword'])
    expect(searchWorld(v, '劍 不存在的詞')).toEqual([])
    expect(searchWorld(v, '')).toEqual([])
    expect(searchWorld(v, '   ')).toEqual([])
  })

  it('排序：id 完全相同在前、再來 id 包含、名字包含、只在內文；limit 與 kinds', () => {
    const w = buildView(ctxOf([pk('mine', { t_item: [{ id: 'it_x', name: 'a' }, { id: 'it_y', name: 'it_x 的名字裡有' }, { id: 'it_z', name: 'z', note: '內文提到 it_x' }, { id: 'it_x_long', name: 'b' }] })]))
    expect(searchWorld(w, 'it_x').map((h) => h.id)).toEqual(['it_x', 'it_x_long', 'it_y', 'it_z'])
    expect(searchWorld(w, 'it_x', { limit: 2 }).map((h) => h.id)).toEqual(['it_x', 'it_x_long'])
    expect(searchWorld(v, '劍', { kinds: ['event'] }).map((h) => h.id)).toEqual(['ev_sword'])
    expect(searchWorld(v, '劍', { tables: TABLES }).length).toBeLessThanOrEqual(50)
  })

  it('命中的欄位最多 5 個；hidden 的種類不找；被拿掉的不找', () => {
    const many = Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`f${i}`, '關鍵詞']))
    const w = buildView(ctxOf([pk('mine', { t_item: [{ id: 'it_many', name: 'm', ...many }], t_hidden: [{ id: 'h_secret', name: '關鍵詞' }] }, { remove: { t_item: ['it_a'] } })]))
    expect(searchWorld(w, '關鍵詞', { tables: TABLES }).map((h) => h.id)).toEqual(['it_many'])
    expect(searchWorld(w, '關鍵詞', { tables: TABLES })[0]!.fields).toHaveLength(5)
    expect(searchWorld(w, 'it_a', { tables: TABLES }).map((h) => h.id)).not.toContain('it_a')
    expect(searchWorld(w, 'h_secret')).toHaveLength(1) // 沒給欄位表就不知道是 hidden
  })
})

// ===================================================================================================================
describe('差異與還原（第 6 項）', () => {
  const mine = pk('mine', {
    t_item: [{ id: 'it_a', name: '甲（改）', district: 'd1', grade: 4, extra: { k: [1, 2, 3] }, tags: ['x', 'y'] }, { id: 'it_n', name: '新' }],
    t_char: [{ id: 'c_base', name: '基', age: 30 }],
  })
  it('diffEntries：逐欄比；鍵的順序不算；added、removed、changed；陣列逐格', () => {
    expect(diffEntries({ a: 1, b: 2 }, { b: 2, a: 1 })).toEqual([])
    const d = diffEntries({ id: 'x', name: '甲', grade: 1, drop: true, nest: { a: 1, list: [1, 2, 3] }, tags: ['p'] }, { id: 'x', name: '乙', add: 'n', nest: { a: 1, list: [1, 9] }, tags: ['p', 'q'], grade: 1 })
    expect(d.map((c) => [c.path, c.op])).toEqual([['name', 'changed'], ['drop', 'removed'], ['nest.list[1]', 'changed'], ['nest.list[2]', 'removed'], ['tags[1]', 'added'], ['add', 'added']])
    expect(d.find((c) => c.path === 'name')).toMatchObject({ before: '甲', after: '乙', at: ['name'] })
    expect(d.find((c) => c.path === 'drop')).toMatchObject({ before: true })
    expect(d.find((c) => c.path === 'tags[1]')).toMatchObject({ after: 'q', at: ['tags', 1] })
    expect(diffEntries(1, 2)).toEqual([{ path: '', at: [], op: 'changed', before: 1, after: 2 }])
  })

  it('diffAgainstBase：玩家的包覆寫的那一筆和基本世界的逐欄差別；新增沒有 base；沒寫的 absent', () => {
    const ctx = ctxOf([mine])
    const view = buildView(ctx)
    const d = diffAgainstBase(view, 'mine', 't_item', 'it_a')
    expect(d).toMatchObject({ status: 'override', basePack: 'base', same: false })
    expect(d.base).toEqual({ id: 'it_a', name: '甲', district: 'd1', faction: 'f1', grade: 1 })
    expect(d.changes.map((c) => [c.path, c.op]).sort()).toEqual([['extra', 'added'], ['faction', 'removed'], ['grade', 'changed'], ['name', 'changed'], ['tags', 'added']])
    expect(diffAgainstBase(view, 'mine', 't_item', 'it_n')).toMatchObject({ status: 'new', changes: [], same: false, mine: { id: 'it_n', name: '新' } })
    expect(diffAgainstBase(view, 'mine', 't_item', 'it_c').status).toBe('absent') // 這個包沒寫它
    expect(diffAgainstBase(view, 'mine', 't_item', 'it_none').status).toBe('absent')
    // 沒改任何東西的覆寫：same
    expect(diffAgainstBase(view, 'mine', 't_char', 'c_base')).toMatchObject({ status: 'override', same: true, changes: [] })
  })

  it('疊了好幾個包時，比的是它前面那一層（不是基本世界）', () => {
    const second = pk('second', { t_item: [{ id: 'it_a', name: '甲（再改）', district: 'd1', grade: 4, extra: { k: [1, 2, 3] }, tags: ['x', 'y'] }] })
    const view = buildView(ctxOf([mine, second]))
    const d = diffAgainstBase(view, 'second', 't_item', 'it_a')
    expect(d.basePack).toBe('mine')
    expect(d.changes.map((c) => c.path)).toEqual(['name'])
    expect(diffAgainstBase(view, 'mine', 't_item', 'it_a').basePack).toBe('base')
  })

  it('還原一個欄位：換回前面的版本的值；前面沒有就拿掉；陣列多出來的項目拿掉不留空洞；不改傳進來的', () => {
    const base0 = { id: 'it_a', name: '甲', grade: 1, tags: ['x'], nest: { a: 1 } }
    const mine0: ContentEntry = { id: 'it_a', name: '甲（改）', grade: 4, tags: ['x', 'y', 'z'], nest: { a: 2, b: 3 }, added: true }
    const frozen = clone(mine0)
    expect(revertField(mine0, base0, ['name'])).toEqual({ ...mine0, name: '甲' })
    expect(revertField(mine0, base0, ['added'])).not.toHaveProperty('added')
    expect(revertField(mine0, base0, ['nest', 'a'])).toMatchObject({ nest: { a: 1, b: 3 } })
    expect(revertField(mine0, base0, ['nest', 'b']).nest).toEqual({ a: 2 })
    expect(revertField(mine0, base0, ['tags', 2]).tags).toEqual(['x', 'y'])
    expect(revertField(mine0, base0, ['tags', 1]).tags).toEqual(['x', 'z'])
    expect(mine0).toEqual(frozen)
    // 全部還原之後和前面的版本沒有差別
    let cur = mine0
    for (const c of diffEntries(base0, mine0).reverse()) cur = revertField(cur, base0 as ContentEntry, c.at)
    expect(diffEntries(base0, cur)).toEqual([])
  })

  it('整筆還原：dropEntry 把覆寫從包裡拿掉，世界裡回到前面的版本；putEntry 取代同一筆、removeFromPack 加 remove', () => {
    const view0 = buildView(ctxOf([mine]))
    expect(winnerOf(findEntry(view0, 't_item', 'it_a')!).entry.name).toBe('甲（改）')
    const reverted = dropEntry(mine, 't_item', 'it_a')
    expect(reverted.content.t_item!.map((e) => e.id)).toEqual(['it_n'])
    expect(mine.content.t_item!.map((e) => e.id)).toEqual(['it_a', 'it_n']) // 原本的不動
    const view1 = buildView(ctxOf([reverted]))
    expect(winnerOf(findEntry(view1, 't_item', 'it_a')!)).toMatchObject({ pack: 'base', status: 'builtin' })
    // 整個種類都空了就拿掉那個鍵
    expect(dropEntry(dropEntry(reverted, 't_item', 'it_n'), 't_item', 'zz').content).not.toHaveProperty('t_item')
    // putEntry：取代原位置、新的接在後面；寫回 remove 裡的那一筆會把 remove 拿掉
    const put = putEntry(mine, 't_item', { id: 'it_a', name: '再改' })
    expect(put.content.t_item!.map((e) => e.name)).toEqual(['再改', '新'])
    expect(putEntry(mine, 't_item', { id: 'it_q', name: 'q' }).content.t_item!.map((e) => e.id)).toEqual(['it_a', 'it_n', 'it_q'])
    const gone = removeFromPack(mine, 't_item', 'it_a')
    expect(gone.remove).toEqual({ t_item: ['it_a'] })
    expect(gone.content.t_item!.map((e) => e.id)).toEqual(['it_n'])
    expect(removeFromPack(gone, 't_item', 'it_a').remove).toEqual({ t_item: ['it_a'] })
    const back = putEntry(gone, 't_item', { id: 'it_a', name: '回來' })
    expect(back.remove).toBeUndefined()
  })
})

// ===================================================================================================================
describe('匯入與匯出（第 7 項）', () => {
  const good = (): WorldPack => pk('exp', { t_item: [{ id: 'it_e', name: '匯' }], t_char: [{ id: 'c_e', name: '人' }] }, { name: '匯出的包', author: '我', adult: false, needs: { packs: ['base'] }, remove: { t_item: ['it_b'] }, version: 3 })

  it('匯出再匯入：結果一樣（欄位順序固定、種類照字母排）', () => {
    const json = packToJson(good())
    expect(json.endsWith('\n')).toBe(true)
    expect(Object.keys(JSON.parse(json) as Rec)).toEqual(['format', 'id', 'name', 'version', 'role', 'author', 'adult', 'needs', 'content', 'remove'])
    expect(Object.keys((JSON.parse(json) as { content: Rec }).content)).toEqual(['t_char', 't_item'])
    const back = parsePackJson(json)
    expect(back.ok).toBe(true)
    expect(back.problems).toEqual([])
    expect(back.pack).toEqual(good())
    expect(packToJson(back.pack!)).toBe(json)
    // 沒有選填欄位、沒有 remove
    const plain = Object.keys(JSON.parse(packToJson(pk('plain'))) as Rec)
    expect(plain).toEqual(['format', 'id', 'name', 'version', 'role', 'content'])
  })

  it('格式錯的回結構化的問題、不丟例外：不是 JSON、不是物件、manifest 的每一種錯', () => {
    for (const text of ['', '{', 'not json', '[1,2]', 'null', '42', '"x"']) {
      const r = parsePackJson(text)
      expect(r.ok).toBe(false)
      expect(r.pack).toBeUndefined()
      expect(r.problems.length).toBeGreaterThan(0)
    }
    expect(parsePackJson('{').problems[0]).toMatchObject({ stage: 'parse', path: '' })
    expect(parsePackJson('[1]').problems[0]).toMatchObject({ stage: 'manifest' })
    const bad = clone(good()) as unknown as Rec
    bad.format = 'x'
    bad.id = 'Bad Id'
    delete bad.name
    bad.version = 0
    const r = readPack(bad)
    expect(r.ok).toBe(false)
    expect(r.pack).toBeUndefined()
    expect(r.problems.map((p) => p.path).sort()).toEqual(['format', 'id', 'name', 'version'])
    expect(r.problems.every((p) => p.stage === 'manifest' && p.msg.length > 0)).toBe(true)
    // content 的形狀（manifestProblems 擋下）
    expect(readPack({ ...good(), content: [] }).problems.some((p) => p.stage === 'manifest')).toBe(true)
    expect(readPack({ ...good(), remove: { t_item: [1] } }).ok).toBe(false)
  })

  it('玩家的包的 role 要是 player；needs.format 比現在新的也擋', () => {
    const r = readPack({ ...good(), role: 'base' })
    expect(r.ok).toBe(false)
    expect(r.problems).toEqual([{ stage: 'manifest', path: 'role', msg: '玩家的包的 role 要是 player。' }])
    const n = readPack({ ...good(), needs: { format: 99 } })
    expect(n.problems.map((p) => p.path)).toEqual(['needs.format'])
    expect(readPack({ ...good(), role: 'oops' }).problems.map((p) => p.path)).toEqual(['role'])
  })

  it('形狀錯的筆（不是物件、id 不合格）略過並列出來；其餘照收；每一筆的欄位對不對不是匯入的事', () => {
    const raw = { ...good(), content: { t_item: [{ id: 'it_ok', name: '好' }, 'x', null, { name: '沒有 id' }, { id: 'Bad', name: 'x' }, { id: 'it_noname' }], t_char: [] } }
    const r = readPack(raw)
    expect(r.ok).toBe(false)
    expect(r.dropped).toBe(4)
    expect(r.problems.map((p) => [p.stage, p.path])).toEqual([['shape', 'content.t_item[1]'], ['shape', 'content.t_item[2]'], ['shape', 'content.t_item[3].id'], ['shape', 'content.t_item[4].id']])
    expect(r.pack!.content.t_item!.map((e) => e.id)).toEqual(['it_ok', 'it_noname'])
    expect(r.pack!.content.t_char).toEqual([])
    expect(raw.content.t_item).toHaveLength(6) // 不改傳進來的
  })

  it('匯入的包照樣載得進來，有錯的筆被剔除（逐筆剔除，不整包拒絕）', () => {
    const r = parsePackJson(JSON.stringify(pk('imp', { t_item: [{ id: 'it_good', name: '好' }, { id: 'it_noname' }] })))
    expect(r.ok).toBe(true)
    const c = checkWorld(ctxOf([r.pack!]))
    expect(c.packs.find((p) => p.id === 'imp')).toMatchObject({ status: 'partial', errors: 1 })
  })

  it('匯出整包時列出有錯的筆（含 remove 被剔除的）；整包沒套上的標 rejected；包不在回 null', () => {
    const mine = pk('mine', { t_item: [{ id: 'it_ok', name: 'ok' }, { id: 'it_bad', name: '' }], t_char: [{ id: 'c_kid', name: '小', age: 10 }] }, { remove: { t_item: ['it_ghost'] } })
    const ctx = ctxOf([mine])
    const ex = exportPack(ctx, 'mine')!
    expect(ex.count).toBe(3)
    expect(ex.bad.map((b) => `${b.kind}/${b.id}`).sort()).toEqual(['t_char/c_kid', 't_item/it_bad', 't_item/it_ghost'])
    expect(ex.bad.find((b) => b.id === 'it_ghost')!.problems[0]!.op).toBe('remove')
    expect(ex.rejected).toBe(false)
    expect(JSON.parse(ex.json)).toMatchObject({ id: 'mine' }) // 有錯照樣匯出
    expect(parsePackJson(ex.json).pack).toEqual(mine)
    expect(exportPack(ctx, 'nope')).toBeNull()
    // 檢查結果已經算過就傳進來
    const check = checkWorld(ctx)
    expect(exportPack(ctx, 'mine', check)!.bad).toEqual(ex.bad)
    // 乾淨的包：bad 是空的
    const clean = exportPack(ctxOf([pk('clean', { t_item: [{ id: 'it_c2', name: 'c' }] })]), 'clean')!
    expect(clean).toMatchObject({ count: 1, bad: [], rejected: false, packProblems: [] })
    // 整包沒套上
    const rej = exportPack(ctxOf([pk('core', { t_item: [{ id: 'it_r', name: 'r' }] })]), 'core')!
    expect(rej.rejected).toBe(true)
    expect(rej.packProblems.length).toBeGreaterThan(0)
    expect(rej.bad.map((b) => b.id)).toEqual(['it_r'])
  })
})

// ===================================================================================================================
describe('真的基本世界（第 7 項之後；驗收）', () => {
  const real = (packs: WorldPack[] = []): WorldContext => ({ tables: FIELD_TABLES, features: allFeatures(), builtin: [RULES_PACK, BASE_PACK], packs })
  const countOf = (kind: string): number => [RULES_PACK, BASE_PACK].reduce((n, p) => n + (p.content[kind]?.length ?? 0), 0)

  it('清單與頁簽：每一種有欄位表的筆數對得上；不崩', () => {
    const ctx = real()
    const view = buildView(ctx)
    for (const kind of Object.keys(FIELD_TABLES)) {
      // 規則表可以被後面的包取代（rules 與 base 沒有同一種，所以等於兩包筆數的和）
      const page = listEntries(view, kind, { tables: FIELD_TABLES, pageSize: 1000 })
      expect(page.total, kind).toBe(new Set([...(RULES_PACK.content[kind] ?? []), ...(BASE_PACK.content[kind] ?? [])].map((e) => e.id)).size)
      expect(page.items.every((i) => i.status === 'builtin' && i.title !== ''), kind).toBe(true)
    }
    const tabs = tabCounts(view, FIELD_TABLES)
    const shown = tabs.flatMap((t) => t.kinds)
    expect(shown.length).toBeGreaterThan(20)
    for (const k of shown) expect(k.count, k.kind).toBe(countOf(k.kind))
    expect(tabs.reduce((n, t) => n + t.count, 0)).toBe(shown.reduce((n, k) => n + k.count, 0))
    // 真的資料翻頁
    const big = shown.reduce((a, b) => (b.count > a.count ? b : a))
    const p = listEntries(view, big.kind, { tables: FIELD_TABLES })
    expect(p.items.length).toBe(Math.min(PAGE_SIZE, big.count))
    expect(p.pages).toBe(Math.max(1, Math.ceil(big.count / PAGE_SIZE)))
  })

  it('整包檢查：真的世界試載入得起來、沒有 loadError；筆數對得上；基本世界每一筆都通過欄位表與年齡', () => {
    const check = checkWorld(real())
    expect(check.loadError).toBeUndefined()
    expect(check.report!.packs.map((p) => [p.id, p.status])).toEqual([['rules', 'ok'], ['base', 'ok']])
    const entries = [RULES_PACK, BASE_PACK].reduce((n, p) => n + Object.values(p.content).reduce((m, l) => m + l.length, 0), 0)
    expect(check.packs.reduce((n, r) => n + r.entries, 0)).toBe(entries)
    expect(check.problems.filter((p) => p.level === 'error')).toEqual([])
    const tabs = tabCounts(check.view, FIELD_TABLES, check)
    expect(tabs.reduce((n, t) => n + t.errors, 0)).toBe(0)
  })

  it('加一個玩家的包：覆寫、新增、有錯的筆；單筆檢查；用在哪；搜尋；差異；匯出，全部不崩而且對得上', () => {
    const view0 = buildView(real())
    const vehicle = winnerOf(view0.kinds.faction![0]!).entry
    const vTable = FIELD_TABLES.faction!
    const copy = copyEntry(vTable, vehicle, takenIds(view0, 'faction'))
    const mine = pk('mine', { faction: [{ ...vehicle, name: '改名的載具' }, { ...copy, name: '複製的載具' }, { ...newEntry(vTable, takenIds(view0, 'faction')), name: '空白的載具' }, { ...vehicle, id: 'fc_bad', name: '' }] })
    const ctx = real([mine])
    const check = checkWorld(ctx)
    expect(check.loadError).toBeUndefined()
    expect(check.report!.packs.find((p) => p.id === 'mine')).toMatchObject({ status: 'partial', applied: 3 })
    expect(check.packs.find((p) => p.id === 'mine')).toMatchObject({ entries: 4, errors: 1 })
    expect(errorCount(problemsOf(check, 'mine', 'faction', 'fc_bad'))).toBeGreaterThan(0)
    const list = listEntries(check.view, 'faction', { tables: FIELD_TABLES, check, scope: { pack: 'mine' } })
    expect(list.items.map((i) => i.status)).toEqual(['override', 'new', 'new', 'new'])
    expect(listEntries(check.view, 'faction', { tables: FIELD_TABLES, check, scope: 'errors' }).items.map((i) => i.id)).toEqual(['fc_bad'])
    expect(tabCounts(check.view, FIELD_TABLES, check).find((t) => t.category === 'world')!.kinds.find((k) => k.kind === 'faction')!.errors).toBe(1)
    // 單筆
    const one = checkEntryInPack(ctx, 'mine', 'faction', copy)
    expect(one.hasErrors).toBe(false)
    // 用在哪、搜尋、差異、匯出
    const usage = buildUsage(check.view, FIELD_TABLES)
    expect(usageOf(usage, 'faction', vehicle.id)).not.toBeNull()
    expect(searchWorld(check.view, '改名的載具', { tables: FIELD_TABLES }).map((h) => h.id)).toContain(vehicle.id)
    expect(diffAgainstBase(check.view, 'mine', 'faction', vehicle.id).changes.map((c) => c.path)).toEqual(['name'])
    const ex = exportPack(ctx, 'mine', check)!
    expect(ex.bad.map((b) => b.id)).toEqual(['fc_bad'])
    expect(parsePackJson(ex.json).pack).toEqual(mine)
    // 用在哪對每一種的每一筆都不崩（真的資料裡有 later、旗標、引用）
    let touched = 0
    for (const [kind, list] of Object.entries(check.view.kinds)) for (const e of list) if (usageOf(usage, kind, e.id)) touched++
    expect(touched).toBe(Object.values(check.view.kinds).reduce((n, l) => n + l.length, 0))
    expect(entryKey('a', 'b', 'c')).toBe('a:b/c')
  })

  it('搜尋真的資料：任一筆的 id 搜得到自己', () => {
    const view = buildView(real())
    const events = view.kinds.event!
    const pick = events[Math.floor(events.length / 2)]!
    const hits = searchWorld(view, pick.id, { tables: FIELD_TABLES })
    expect(hits[0]).toMatchObject({ kind: 'event', id: pick.id })
  })
})
