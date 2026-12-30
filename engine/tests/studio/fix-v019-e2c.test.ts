// v0.1.9 E2c：條件的選單、任務的最後一步、沒有內容也能寫的引用值。
// 不變式 5154：正式包與規則包每一格條件（欄位表標成條件的）都讀得成一條一列；每一條讀寫的位置拿到的就是原本的值，整格原樣組回去一字不變。
// 不變式 5155：最後一步做成了走到結局（寫 true 或指定結局）時，加、換順序、複製任務點之後改由新的最後一步走到同一個結局，拿掉最後一步時交給原本通往它的那幾步；
// 失敗直接結束的留在原地；選項各走不同結局的，移第一個不是失敗的結局，別的選項照舊在那裡結束。最後一步沒有走到結局的不動。
import { describe, expect, it } from 'vitest'
import base from '../../packs/base/pack.json'
import { RULES_PACK } from '../../data'
import { FIELD_TABLES } from '../../data/schemas'
import { PARAM_TABLES } from '../../data/schemas/params'
import type { CondShape, FormField, PathKey, WorldPack } from '../../src'
import {
  addCond, buildView, canFlip, condChoices, condKinds, conditionKinds, dropCond, flipCond, formModel, joinConds, keepEnding, paramIndex, putCond, readConds, usageOf, buildUsage, valueAt,
} from '../../src'
import { allFeatures } from '../../src/features'
import { makeGame } from '../../src/testkit'

type Rec = Record<string, unknown>
const isRec = (v: unknown): v is Rec => v !== null && typeof v === 'object' && !Array.isArray(v)
const infos = conditionKinds(makeGame({ features: allFeatures() } as never).game.k, paramIndex(PARAM_TABLES))
const kindsOf = (form: CondShape) => condKinds(form, infos)
const kind = (form: CondShape, k: string) => kindsOf(form).find((x) => x.kind === k)!

interface Cell { at: string; form: CondShape; value: unknown }
/** 內容裡每一格條件。 */
function cells(): Cell[] {
  const out: Cell[] = []
  const walk = (f: FormField, v: unknown, at: string): void => {
    if (v === undefined || v === null) return
    if (f.cond) { out.push({ at, form: f.cond, value: v }); return }
    if (f.fields && isRec(v)) for (const c of f.fields) walk(c, v[c.key], `${at}.${c.key}`)
    const branch = isRec(v) ? f.variants?.find((x) => x.kind === v.kind) : undefined
    for (const c of branch?.fields ?? []) walk(c, (v as Rec)[c.key], `${at}.${c.key}`)
    if (f.map && isRec(v)) for (const [k, x] of Object.entries(v)) walk(f.map.value, x, `${at}.${k}`)
    if (f.item && Array.isArray(v)) v.forEach((x, i) => walk(f.item!, x, `${at}[${i}]`))
  }
  // 延遲結果與被動效果有自己的列表元件（LaterList、PassiveList），條件不在欄位表的格子裡
  const own = (v: unknown, at: string): void => {
    if (Array.isArray(v)) return v.forEach((x, i) => own(x, `${at}[${i}]`))
    if (!isRec(v)) return
    for (const l of [v.later].flat()) if (isRec(l) && l.requires !== undefined) out.push({ at: `${at}.later`, form: 'flags', value: l.requires })
    if (typeof v.kind === 'string' && Array.isArray(v.if) && v.if.every(isRec)) out.push({ at: `${at}.if`, form: 'list', value: v.if })
    for (const [k, x] of Object.entries(v)) own(x, `${at}.${k}`)
  }
  for (const pack of [base as unknown as WorldPack, RULES_PACK]) for (const [k, list] of Object.entries(pack.content)) {
    const m = FIELD_TABLES[k as never] ? formModel(FIELD_TABLES[k as never]!) : null
    for (const e of m ? list ?? [] : []) {
      for (const f of m!.fields) walk(f, (e as Rec)[f.key], `${k}/${e.id}.${f.key}`)
      own(e, `${k}/${e.id}`)
    }
  }
  return out
}

/** 一條能不能全部用選單編：種類在選單裡、寫的每一格都有格子。 */
function editable(form: CondShape, value: unknown): boolean {
  const list = readConds(form, value)
  if (!list) return false
  return list.rows.every((r) => {
    if (!r.keyed && (r.kind === 'all' || r.kind === 'any')) return editable('group', r.value)
    const k = kindsOf(form).find((x) => x.kind === r.kind)
    if (!k) return false
    if (k.list) return editable('list', r.value)
    if (k.field || typeof r.value === 'boolean') return true
    return isRec(r.value) && k.fields !== null && Object.keys(r.value).every((key) => key === 'kind' || k.fields!.some((f) => f.key === key))
  })
}

describe('E2c 條件的選單：全部的內容', () => {
  const all = cells()
  it('條件都找得到；每一格都讀得懂，讀寫的位置拿到原本的值', () => {
    expect(all.length).toBeGreaterThan(2500)
    const lost = all.filter((c) => readConds(c.form, c.value) === null).map((c) => `${c.at} ${JSON.stringify(c.value)}`)
    expect(lost).toEqual([])
    const before = JSON.stringify(all.map((c) => c.value))
    const wrong: string[] = []
    const check = (form: CondShape, v: unknown, at: string): void => {
      for (const r of readConds(form, v)?.rows ?? []) {
        if (valueAt(v as never, r.path as PathKey[]) !== r.value) wrong.push(at)
        if (!r.keyed && (r.kind === 'all' || r.kind === 'any')) check('group', r.value, at)
      }
    }
    for (const c of all) check(c.form, c.value, c.at)
    expect(wrong).toEqual([])
    expect(JSON.stringify(all.map((c) => c.value))).toBe(before)
  })
  it('全部用選單編得了（不夠的列出來）', () => {
    const no = all.filter((c) => !editable(c.form, c.value)).map((c) => `${c.at} ${JSON.stringify(c.value).slice(0, 160)}`)
    expect(no).toEqual([])
  })
})

describe('E2c 條件的選單：改', () => {
  const flag = kind('either', 'flag'), money = kind('either', 'money')
  const A = { kind: 'flag', key: 'a' }, B = { kind: 'flag', key: 'b' }
  it('一條、一串、全部、任一：照那一格收的寫法', () => {
    expect(addCond('one', undefined, flag)).toMatchObject({ kind: 'flag' })
    expect(addCond('list', undefined, flag)).toMatchObject([{ kind: 'flag' }])
    expect(addCond('one', A, money)).toMatchObject({ kind: 'all', of: [A, { kind: 'money' }] })
    expect(addCond('either', A, money)).toMatchObject([A, { kind: 'money' }])
    expect(joinConds('either', [A, B], 'any')).toEqual([{ kind: 'any', of: [A, B] }])
    expect(readConds('either', [{ kind: 'any', of: [A, B] }])).toMatchObject({ join: 'any', rows: [{ path: [0, 'of', 0] }, { path: [0, 'of', 1] }] })
    expect(joinConds('one', { kind: 'any', of: [A, B] }, 'all')).toEqual({ kind: 'all', of: [A, B] })
    expect(dropCond('one', { kind: 'all', of: [A, B] }, 0)).toEqual(B)
    expect(dropCond('one', A, 0)).toBeUndefined()
    expect(dropCond('group', { kind: 'any', of: [A] }, 0)).toEqual({ kind: 'any', of: [] })
    expect(addCond('group', { kind: 'any', of: [] }, flag)).toMatchObject({ kind: 'any', of: [{ kind: 'flag' }] })
  })
  it('不成立才算：包一層 not；換種類留著', () => {
    expect(flipCond('one', A, 0)).toEqual({ kind: 'not', of: A })
    expect(flipCond('one', { kind: 'not', of: A }, 0)).toEqual(A)
    expect(readConds('one', { kind: 'not', of: A })!.rows).toMatchObject([{ kind: 'flag', not: true, path: ['of'] }])
    expect(putCond('one', { kind: 'not', of: A }, 0, money)).toMatchObject({ kind: 'not', of: { kind: 'money' } })
  })
  it('任務線的鍵值物件：同一個鍵只有一次、順序不動、其餘的鍵原樣', () => {
    const v = { flags: ['x'], at_home: true, has_perk: { perk: 'p' } }
    const names = condChoices('story', v, kindsOf('story')).map((k) => k.kind)
    expect(names).not.toContain('flags')
    expect(names).toContain('affinity')
    expect(names).not.toContain('counter')
    expect(condChoices('story', v, kindsOf('story'), 0).map((k) => k.kind)).toContain('flags')
    expect(Object.keys(putCond('story', v, 1, kind('story', 'rep')) as Rec)).toEqual(['flags', 'rep', 'has_perk'])
    expect(flipCond('story', v, 1)).toEqual({ ...v, at_home: false })
    expect(readConds('story', v)!.rows.map(canFlip)).toEqual([false, true, false])
    expect(readConds('story', { kind: 'flag', key: 'x' })).toBeNull()
  })
  it('旗標的簡寫不和核心條件混著寫', () => {
    const v = { flags: ['x'], flags_none: ['y'] }
    expect(readConds('flags', v)!.rows.map((r) => r.kind)).toEqual(['flags', 'flags_none'])
    expect(condChoices('flags', v, kindsOf('flags')).map((k) => k.kind)).toEqual(['flags_any'])
    expect(condChoices('flags', [A], kindsOf('flags')).some((k) => k.kind === 'flags')).toBe(false)
    expect(putCond('flags', { flags: ['x'] }, 0, flag)).toMatchObject({ kind: 'flag' })
    expect(addCond('gate', undefined, kind('gate', 'flags'))).toEqual({ flags: [] })
  })
  it('讀不懂的整格不收：字、一格收一條卻寫成一串、多寫了鍵的 not 當成認不得的一條', () => {
    expect(readConds('flags', 'relation_event')).toBeNull()
    expect(readConds('gate', 'relation_event')!.rows).toMatchObject([{ kind: 'relation_event', path: [] }])
    expect(condChoices('gate', 'relation_event', kindsOf('gate'))).toEqual([])
    expect(putCond('gate', 'relation_event', 0, kind('gate', 'flags'))).toEqual({ flags: [] })
    expect(putCond('gate', { flags: ['x'] }, 0, kind('gate', 'relation_event'))).toBe('relation_event')
    expect(readConds('one', [A])).toBeNull()
    expect(readConds('one', { kind: 'not', of: A, note: 1 })!.rows).toMatchObject([{ kind: 'not', not: false, path: [] }])
  })
  it('常用的在前面', () => {
    for (const form of ['one', 'story'] as const) {
      const ks = kindsOf(form)
      const n = ks.filter((k) => k.common !== undefined).length
      expect(n, form).toBeGreaterThanOrEqual(8)
      expect(ks.slice(0, n).every((k) => k.common !== undefined), form).toBe(true)
    }
  })
})

describe('E2c 任務的最後一步', () => {
  const end = { complete: true }
  const n = (id: string, more: Rec = {}): Rec => ({ id, title: id, kind: 'story', ...more })
  it('加、換順序、拿掉、複製：結束跟著最後一步', () => {
    const one = [n('1', { success: { ...end, text: '好' } })]
    const two = keepEnding(one, [...one, n('2')])
    expect(two).toEqual([n('1', { success: { text: '好' } }), n('2', { success: end })])
    const three = keepEnding(two, [...two, n('3')])
    expect(three.map((x) => (x as Rec).success)).toEqual([{ text: '好' }, undefined, end])
    expect(keepEnding(three, three.slice(0, 2))[1]).toEqual(n('2', { success: end }))
    expect(keepEnding(three, [three[2], three[0], three[1]])).toEqual([n('3'), n('1', { success: { text: '好' } }), n('2', { success: end })])
    const copy = keepEnding(two, [...two, n('3', { success: { ...end } })])
    expect(copy.map((x) => (x as Rec).success)).toEqual([{ text: '好' }, undefined, end])
  })
  it('指定的結局一樣移；失敗直接結束的留在原地', () => {
    const add = (x: Rec) => keepEnding([x], [x, n('9')])
    expect(add(n('1', { success: { complete: 'good' } }))).toEqual([n('1'), n('9', { success: { complete: 'good' } })])
    expect(add(n('1', { success: end, fail: end }))).toEqual([n('1', { fail: end }), n('9', { success: end })])
  })
  it('別的寫法不動：最後一步沒有走到結局', () => {
    for (const before of [[n('1', { success: end }), n('2')], [n('1')], [n('1', { fail: end })]]) { const after = [...before, n('9')]; expect(keepEnding(before, after)).toBe(after) }
    const before = [n('1'), n('2', { success: end })]
    // 新的最後一步是還沒有選項的選擇：結局先留在任務點自己那一格，加了第一個選項再搬過去（editStep）
    expect(keepEnding(before, [before[1]!, n('c', { kind: 'choice', options: [] })])[1]).toEqual(n('c', { kind: 'choice', options: [], success: end }))
  })
})

describe('E2c 引用', () => {
  it('勢力與牌子是引用；沒有那一筆也能寫的值有名字，不算查不到', () => {
    const top = (k: string, key: string) => formModel(FIELD_TABLES[k as never]!)!.fields.find((f) => f.key === key)!
    expect(top('enemy', 'faction')).toMatchObject({ ref: ['faction'], extra: [{ value: 'none', label: '沒有勢力' }] })
    for (const k of ['blueprint', 'construct', 'part', 'vehicle', 'deck', 'mech_frame', 'mech_weapon', 'quickhack']) {
      const f = top(k, 'brand')
      expect(f.ref, k).toEqual(['faction'])
      expect(f.extra?.find((x) => x.value === 'generic')?.label, k).toBe('無牌')
    }
    const content = (base as unknown as WorldPack).content
    const known = new Set(content.faction!.map((f) => f.id))
    const lost = ['enemy', 'blueprint', 'construct', 'part', 'vehicle', 'quickhack', 'mech_frame', 'mech_weapon'].flatMap((k) => (content[k] ?? []).flatMap((e) => {
      const key = k === 'enemy' ? 'faction' : 'brand'
      const v = (e as Rec)[key]
      return typeof v === 'string' && !known.has(v) && !top(k, key).extra!.some((x) => x.value === v) ? [`${k}/${e.id} ${v}`] : []
    }))
    expect(lost).toEqual([])
  })
  it('碎片的來源查得到：正式包寫的是流竄 AI 的人物', () => {
    const view = buildView({ builtin: [base as unknown as WorldPack], packs: [] })
    const idx = buildUsage(view, FIELD_TABLES)
    const rows = (base as unknown as WorldPack).content.enemy!.filter((e) => isRec((e as Rec).fragment) && typeof ((e as Rec).fragment as Rec).source === 'string')
    expect(rows.length).toBeGreaterThan(5)
    for (const e of rows) expect(usageOf(idx, 'enemy', e.id)!.refs.filter((r) => r.path === 'fragment.source').map((r) => r.exists), e.id).toEqual([true])
  })
})
