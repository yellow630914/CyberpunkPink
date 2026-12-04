// M7-names 的 A 段：世界編輯器的名稱提醒與顯示名（dev/work/M7-names.md；UI 15.2.3；DATA 第 1 節「name」；不變式 1452）。
// 名稱那一格（nameKeyOf：欄位表有 name 就是 name，沒有就看 x-cpp.title，quest 是 title）沒寫或是空白：報一條提醒（warning），不算錯、不擋存；
// 沒寫的 editorRequired 欄位也是提醒。titleOf 沒有名稱時照舊退回 id。

import { describe, expect, it } from 'vitest'
import type { ContentPack, Feature, FieldTable, WorldContext, WorldPack } from '../../src'
import { checkEntryInPack, checkEntryQuick, checkWorld, errorCount, listEntries, nameKeyOf, problemsOf, titleKeyOf, titleOf } from '../../src'
import { makePack } from '../../src/testkit'

type Rec = Record<string, unknown>
const OWNER = 'names_test'
const text = (v: unknown): boolean => typeof v === 'string' && v.trim().length > 0

/** 三個種類：名稱選填的道具、以 title 當名稱的任務、沒有名稱欄位的規則表（像 B 段之前的規則表）。 */
const KINDS: Feature = {
  id: OWNER,
  install(k) {
    k.content.defineKind({ kind: 't_thing', owner: OWNER, validate: (e) => (e.grade === undefined || typeof e.grade === 'number' ? [] : ['grade 要是數字']) })
    k.content.defineKind({ kind: 't_quest', owner: OWNER, validate: (e) => (e.title === undefined || text(e.title) ? [] : ['title 要是文字']) })
    k.content.defineKind({ kind: 't_rule', owner: OWNER, overridable: true, validate: (e) => Object.keys(e).filter((x) => x !== 'id' && x !== 'mult').map((x) => `${x}：沒有這個欄位`) })
  },
}

const table = (kind: string, meta: Rec, props: Record<string, unknown>, required: string[], examples: Rec[]): FieldTable =>
  ({ kind, 'x-cpp': { edit: 'form', category: 'items', group: '雜物', label: kind, order: 1, ...meta }, type: 'object', properties: { id: { type: 'string' }, ...props }, required: ['id', ...required], examples }) as unknown as FieldTable

const NAME = { type: 'string', 'x-cpp': { label: '名稱', editorRequired: true } }
const TABLES: Record<string, FieldTable> = {
  t_thing: table('t_thing', {}, { name: NAME, grade: { type: 'integer' }, tag: { type: 'string', 'x-cpp': { label: '標記', editorRequired: true } } }, ['name', 'tag'], [{ id: 'a', name: '甲', tag: 'x' }, { id: 'b', name: '乙', tag: 'y', grade: 1 }]),
  t_quest: table('t_quest', { title: 'title' }, { title: { type: 'string', 'x-cpp': { label: '標題', editorRequired: true } } }, ['title'], [{ id: 'q1', title: '一' }, { id: 'q2', title: '二' }]),
  t_rule: table('t_rule', { category: 'rules' }, { mult: { type: 'number' } }, [], [{ id: 'default' }, { id: 'default', mult: 1 }]),
}

const rules = (): ContentPack => ({ id: 'rules', content: { t_rule: [{ id: 'default', mult: 1 }] } })
const base = (): WorldPack => makePack('base', { t_thing: [{ id: 'th_a', name: '甲', tag: 'x' }], t_quest: [{ id: 'q_a', title: '開場' }] })
const ctxOf = (packs: WorldPack[]): WorldContext => ({ tables: TABLES, features: [KINDS], builtin: [rules(), base()], packs })

describe('M7-names：名稱那一格（1452）', () => {
  it('nameKeyOf：欄位表有 name 是 name；沒有就看 x-cpp.title（指 id 的不算）；都沒有或沒有欄位表是 undefined', () => {
    expect(nameKeyOf(TABLES.t_thing)).toBe('name')
    expect(nameKeyOf(TABLES.t_quest)).toBe('title')
    expect(nameKeyOf(TABLES.t_rule)).toBeUndefined()
    expect(nameKeyOf(table('t_x', { title: 'id' }, {}, [], []))).toBeUndefined()
    expect(nameKeyOf(undefined)).toBeUndefined()
  })

  it('titleOf：沒有名稱照舊退回 id；欄位表沒有 name 欄位、這一筆寫了 name 時用 name；x-cpp.title 照舊優先', () => {
    expect(titleOf(TABLES.t_thing, { id: 'th_a', name: '甲' })).toBe('甲')
    expect(titleOf(TABLES.t_thing, { id: 'th_b' })).toBe('th_b')
    expect(titleOf(TABLES.t_thing, { id: 'th_c', name: '  ' })).toBe('th_c')
    expect(titleOf(TABLES.t_rule, { id: 'default', mult: 1 })).toBe('default')
    expect(titleOf(TABLES.t_rule, { id: 'default', name: '倍率的規則' })).toBe('倍率的規則')
    expect(titleKeyOf(TABLES.t_rule)).toBe('id')
    expect(titleOf(TABLES.t_quest, { id: 'q', title: '一', name: '別名' })).toBe('一')
    expect(titleOf(TABLES.t_quest, { id: 'q' })).toBe('q')
    expect(titleOf(undefined, { id: 'z', name: '名' })).toBe('名')
  })
})

describe('M7-names：沒有名稱的提醒（1452）', () => {
  it('checkEntryQuick：名稱沒寫或空白是一條 warning（source schema、path 是名稱那一格），不算錯；有名稱沒有提醒', () => {
    const none = checkEntryQuick(TABLES.t_thing, { id: 'th_n', tag: 'x' })
    expect(none).toEqual([
      { level: 'warning', source: 'schema', path: 'name', msg: '這一筆沒有名稱（「名稱」）：清單、搜尋與引用的地方只能顯示 id。這是提醒，存得進去，遊戲照樣收。' },
    ])
    expect(errorCount(none)).toBe(0)
    expect(checkEntryQuick(TABLES.t_thing, { id: 'th_n', name: '   ', tag: 'x' }).map((p) => [p.level, p.path])).toEqual([['warning', 'name']])
    expect(checkEntryQuick(TABLES.t_thing, { id: 'th_n', name: '名', tag: 'x' })).toEqual([])
    // quest 以 title 當名稱
    expect(checkEntryQuick(TABLES.t_quest, { id: 'q_n' }).map((p) => [p.level, p.path, p.msg])).toEqual([['warning', 'title', '這一筆沒有名稱（「標題」）：清單、搜尋與引用的地方只能顯示 id。這是提醒，存得進去，遊戲照樣收。']])
    // 不知道名稱放在哪（欄位表沒有名稱欄位、沒有欄位表）：不提醒
    expect(checkEntryQuick(TABLES.t_rule, { id: 'default', mult: 1 })).toEqual([])
    expect(checkEntryQuick(undefined, { id: 'default' })).toEqual([])
  })

  it('沒寫的 editorRequired 欄位也是提醒；名稱那一格只報一條；同一格已經有錯就不再提醒', () => {
    const p = checkEntryQuick(TABLES.t_thing, { id: 'th_n' })
    expect(p.map((x) => [x.level, x.path])).toEqual([['warning', 'name'], ['warning', 'tag']])
    expect(p[1]!.msg).toBe('「標記」沒有填（編輯器要求填；遊戲照樣收）。')
    // name 寫成數字：欄位表那一關的錯，不再加提醒
    const bad = checkEntryQuick(TABLES.t_thing, { id: 'th_n', name: 3, tag: 'x' })
    expect(bad.map((x) => [x.level, x.path])).toEqual([['error', 'name']])
  })

  it('checkWorld：提醒歸到那一筆、不算錯（包的有錯筆數、清單的錯誤數都是 0，警告數是 1）；試載入照樣套上', () => {
    const c = checkWorld(ctxOf([makePack('player', { t_thing: [{ id: 'th_new', tag: 'x' }], t_quest: [{ id: 'q_new' }], t_rule: [{ id: 'default', mult: 2 }] }, { id: 'mine' })]))
    expect(c.loadError).toBeUndefined()
    expect(c.report!.packs.find((r) => r.id === 'mine')).toMatchObject({ status: 'ok', excluded: [] })
    expect(problemsOf(c, 'mine', 't_thing', 'th_new').map((p) => [p.level, p.source, p.path])).toEqual([['warning', 'schema', 'name']])
    expect(problemsOf(c, 'mine', 't_quest', 'q_new').map((p) => [p.level, p.path])).toEqual([['warning', 'title']])
    expect(problemsOf(c, 'mine', 't_rule', 'default')).toEqual([])
    expect(c.packs.find((r) => r.id === 'mine')).toMatchObject({ errors: 0, entries: 3 })
    expect(c.problems.filter((p) => p.level === 'error')).toEqual([])
    const page = listEntries(c.view, 't_thing', { tables: TABLES, check: c })
    expect(page.items.find((i) => i.id === 'th_new')).toMatchObject({ title: 'th_new', errors: 0, warnings: 1 })
    expect(page.items.find((i) => i.id === 'th_a')).toMatchObject({ title: '甲', errors: 0, warnings: 0 })
  })

  it('checkEntryInPack：沒有名稱存得進去（hasErrors 是 false），這一件有那一條提醒', () => {
    const r = checkEntryInPack(ctxOf([]), 'mine', 't_thing', { id: 'th_q', tag: 'x' })
    expect(r.hasErrors).toBe(false)
    expect(r.self.map((p) => [p.level, p.path])).toEqual([['warning', 'name']])
    const quick = checkEntryInPack(ctxOf([]), 'mine', 't_thing', { id: 'th_q', tag: 'x' }, { trial: false })
    expect(quick.hasErrors).toBe(false)
    expect(quick.self.map((p) => [p.level, p.path])).toEqual([['warning', 'name']])
  })
})
