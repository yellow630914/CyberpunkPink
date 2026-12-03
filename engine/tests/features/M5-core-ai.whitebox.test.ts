// 白箱：M5-core-ai 兩個接縫（判讀 k.intents、文字槽 k.texts）的登記檢查與驗證函式沒有走到的分支。
// 規格：dev/adr/0020 第十一節；AI_TASKS 2.4～2.6 節、4.5 節（AI 只交清單裡的值與有限長度的字；不能出現清單以外的角色；多的欄位整份不收）；GAME_DESIGN 第 3 節。
// 做法：直接對登記表與 checkTextOut／checkIntentPicks／textChangeProblems 餵壞的輸入；每一條擋下的都要說出是哪一欄。

import { describe, expect, it } from 'vitest'
import { checkIntentPicks, checkTextOut, textChangeProblems, textLength } from '../../src'
import type { IntentDef, TextSlotDef } from '../../src'
import { makeGame } from '../../src/testkit'

const kernel = () => makeGame({}).game.k

const okIntent = (id = 'wb_intent'): IntentDef => ({
  id, owner: 'wb', describe: '白箱用的判讀。',
  fields: () => ({ tag: { name: '標籤', from: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }], min: 1, max: 2 } }),
  fallback: () => ({ tag: ['a'] }),
})
const okText = (id = 'wb_text'): TextSlotDef => ({
  id, owner: 'wb', describe: '白箱用的文字槽。', limits: { title: { max: 8 } },
  input: () => ({ context: {}, names: [] }), apply: () => [],
})

describe('白箱 M5 判讀登記（k.intents.define）', () => {
  it('合格的登記得了、拿得回來、探針記 registry.register；重複的 id、空 id、缺 describe、缺 fields 或 fallback 都丟錯並說是哪一個判讀', () => {
    const k = kernel()
    k.intents.define(okIntent())
    expect(k.intents.get('wb_intent')?.owner).toBe('wb')
    expect(k.intents.list().some((d) => d.id === 'wb_intent')).toBe(true)
    expect(() => k.intents.define(okIntent())).toThrow(/重複登記：wb_intent/)
    expect(() => k.intents.define({ ...okIntent('x1'), id: '' })).toThrow(/要有 id/)
    expect(() => k.intents.define({ ...okIntent('x2'), describe: '' })).toThrow(/x2.*describe/)
    expect(() => k.intents.define({ ...okIntent('x3'), describe: 3 as never })).toThrow(/x3.*describe/)
    expect(() => k.intents.define({ ...okIntent('x4'), fields: undefined as never })).toThrow(/x4.*fields 與 fallback/)
    expect(() => k.intents.define({ ...okIntent('x5'), fallback: 'a' as never })).toThrow(/x5.*fields 與 fallback/)
    // 壞的登記沒有留下半套
    for (const id of ['x1', 'x2', 'x3', 'x4', 'x5']) expect(k.intents.get(id), id).toBeUndefined()
  })
})

describe('白箱 M5 文字槽登記（k.texts.define）', () => {
  it('合格的登記得了；重複、空 id、缺 describe、limits 沒有欄、max 不是正整數、lines 不合理、缺 input 或 apply：各丟錯、說出是哪一個槽，沒有留下半套', () => {
    const k = kernel()
    k.texts.define(okText())
    expect(k.texts.get('wb_text')?.owner).toBe('wb')
    expect(k.texts.list().some((d) => d.id === 'wb_text')).toBe(true)
    expect(() => k.texts.define(okText())).toThrow(/重複登記：wb_text/)
    expect(() => k.texts.define({ ...okText('t0'), id: '' })).toThrow(/要有 id/)
    expect(() => k.texts.define({ ...okText('t1'), describe: '' })).toThrow(/t1.*describe/)
    expect(() => k.texts.define({ ...okText('t2'), limits: {} })).toThrow(/t2.*至少有一欄/)
    expect(() => k.texts.define({ ...okText('t3'), limits: undefined as never })).toThrow(/t3.*至少有一欄/)
    for (const max of [0, -1, 1.5, Number.NaN]) expect(() => k.texts.define({ ...okText('t4'), limits: { title: { max } } }), String(max)).toThrow(/t4.*max 要是正整數/)
    for (const lines of [[-1, 2], [3, 2], [1], [1, 2, 3], [1.5, 2]] as Array<number[]>) {
      expect(() => k.texts.define({ ...okText('t5'), limits: { lines: { max: 10, lines: lines as never } } }), JSON.stringify(lines)).toThrow(/t5.*lines 要是/)
    }
    expect(() => k.texts.define({ ...okText('t6'), input: undefined as never })).toThrow(/t6.*input 與 apply/)
    expect(() => k.texts.define({ ...okText('t7'), apply: 'x' as never })).toThrow(/t7.*input 與 apply/)
    for (const id of ['t0', 't1', 't2', 't3', 't4', 't5', 't6', 't7']) expect(k.texts.get(id), id).toBeUndefined()
    // 合法的句數範圍：[1, 1]、[2, 5]、[0, 3]（最少可以是 0：這一次可以一句都不寫；M5 收尾修正批）
    k.texts.define({ ...okText('t8'), limits: { lines: { max: 10, lines: [1, 1] } } })
    k.texts.define({ ...okText('t9'), limits: { lines: { max: 10, lines: [2, 5] } } })
    k.texts.define({ ...okText('t10'), limits: { lines: { max: 10, lines: [0, 3] } } })
    // limits 寫成函式：登記只驗它是函式，之後每一次問的時候才驗它回的東西（limitsOf）
    k.texts.define({ ...okText('t11'), limits: () => ({ lines: { max: 10, lines: [0, 3] } }) })
  })
})

describe('白箱 M5 checkTextOut：每一種壞形狀都擋下、說出是哪一欄（AI_TASKS 2.4、4.5 節）', () => {
  const limits = { title: { max: 4 }, lines: { max: 3, lines: [2, 3] as [number, number] } }
  const good = { title: '標題', lines: ['一句', '兩句'] }

  it('合格的：每一欄去掉頭尾空白；字數照碼位算（符號與擴充字元各一個）', () => {
    expect(checkTextOut(limits, { title: '  標題  ', lines: [' 一句 ', '兩句'] })).toEqual({ out: { title: '標題', lines: ['一句', '兩句'] }, problems: [] })
    expect(textLength('𠮷野家')).toBe(3)
    expect(checkTextOut({ t: { max: 3 } }, { t: '𠮷野家' }).problems).toEqual([])
    expect(checkTextOut({ t: { max: 3 } }, { t: '𠮷野家屋' }).problems[0]).toContain('4 字，超過 3 字')
  })

  it('不是物件（null、陣列、字串、數字）：整份不收；多的欄、缺的欄、型別錯、空的、太長、句數不對：各一條問題，引用欄位', () => {
    for (const raw of [null, [], 'x', 3, undefined]) expect(checkTextOut(limits, raw), String(raw)).toEqual({ out: {}, problems: ['(root)：期望一個物件，每一欄一段字'] })
    const cases: Array<[unknown, RegExp]> = [
      [{ ...good, extra: '夾帶' }, /extra：沒有這一欄/],
      [{ lines: good.lines }, /title：少了這一欄/],
      [{ title: good.title }, /lines：少了這一欄/],
      [{ title: 3, lines: good.lines }, /title：期望一個字串/],
      [{ title: '   ', lines: good.lines }, /title：不能是空的/],
      [{ title: '標題五個字', lines: good.lines }, /title：5 字，超過 4 字/],
      [{ title: good.title, lines: '一句' }, /lines：期望一個字串陣列（2～3 句）/],
      [{ title: good.title, lines: ['一句', 3] }, /lines：期望一個字串陣列/],
      [{ title: good.title, lines: ['一句'] }, /lines：要 2～3 句，拿到 1 句/],
      [{ title: good.title, lines: ['一', '二', '三', '四'] }, /lines：要 2～3 句，拿到 4 句/],
      [{ title: good.title, lines: ['一句', '   '] }, /lines\[1\]：不能是空的/],
      [{ title: good.title, lines: ['一句', '超過三字的句'] }, /lines\[1\]：6 字，超過 3 字/],
    ]
    for (const [raw, re] of cases) {
      const r = checkTextOut(limits, raw)
      expect(r.out, JSON.stringify(raw)).toEqual({})
      expect(r.problems.some((p) => re.test(p)), `${JSON.stringify(raw)} → ${r.problems.join('｜')}`).toBe(true)
    }
    // 句數剛好是 lo、hi 兩端都成立；lo === hi 的訊息只寫一個數字
    expect(checkTextOut(limits, { ...good, lines: ['一', '二', '三'] }).problems).toEqual([])
    expect(checkTextOut({ l: { max: 3, lines: [2, 2] } }, { l: ['一'] }).problems[0]).toContain('要 2 句')
  })

  it('名字：允許的名字可以出現；清單以外的已知角色不行（兩個字以上才算名字）；長的允許名字先拿掉，不被短的吃掉', () => {
    const o = { names: ['雅子'], roster: ['雅子', '阿凱', '雅子小姐'] }
    expect(checkTextOut({ t: { max: 20 } }, { t: '雅子來了' }, o).problems).toEqual([])
    expect(checkTextOut({ t: { max: 20 } }, { t: '阿凱來了' }, o).problems[0]).toContain('「阿凱」')
    expect(checkTextOut({ t: { max: 20 } }, { t: '雅子與阿凱' }, o).problems[0]).toContain('阿凱')
    // 一個字的名字不檢查（太容易誤傷）
    expect(checkTextOut({ t: { max: 20 } }, { t: '凱來了' }, { roster: ['凱'] }).problems).toEqual([])
    // 沒有給 roster 或 names：不檢查
    expect(checkTextOut({ t: { max: 20 } }, { t: '阿凱來了' }).problems).toEqual([])
    // 有句數的欄也檢查每一句
    expect(checkTextOut({ l: { max: 20, lines: [1, 2] } }, { l: ['好', '阿凱在'] }, o).problems[0]).toContain('阿凱')
  })
})

describe('白箱 M5 checkIntentPicks 與 textChangeProblems', () => {
  const fields = { tag: { name: '標籤', from: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }], min: 1, max: 2 }, mood: { name: '氣氛', from: [{ id: 'calm', name: '平靜' }], min: 0, max: 1 } }

  it('壞形狀各一條：不是物件、多的欄、不是字串陣列、清單外的值、重複、數量不在範圍；缺的欄當成空陣列（min 是 0 才算數）', () => {
    for (const raw of [null, [], 'x', 3]) expect(checkIntentPicks(fields, raw).problems, String(raw)).toEqual(['picks：期望一個物件，每一欄一個陣列'])
    const cases: Array<[unknown, RegExp]> = [
      [{ tag: ['a'], extra: ['a'] }, /picks\.extra：沒有這一欄/],
      [{ tag: 'a' }, /picks\.tag：期望一個字串陣列/],
      [{ tag: ['a', 3] }, /picks\.tag：期望一個字串陣列/],
      [{ tag: ['zzz'] }, /picks\.tag：.*不在清單裡/],
      [{ tag: [] }, /picks\.tag：要挑 1～2 個，拿到 0 個/],
      [{ tag: ['a'], mood: ['calm', 'x'] }, /picks\.mood/],
    ]
    for (const [raw, re] of cases) {
      const r = checkIntentPicks(fields, raw)
      expect(r.picks, JSON.stringify(raw)).toEqual({})
      expect(r.problems.some((p) => re.test(p)), `${JSON.stringify(raw)} → ${r.problems.join('｜')}`).toBe(true)
    }
    expect(checkIntentPicks(fields, { tag: ['b'] })).toEqual({ picks: { tag: ['b'], mood: [] }, problems: [] })
    // 重複的值先去重（保留第一次出現的順序）：去重之後在範圍內就收，不再報「不能挑重複」；去重之後數量不夠照樣不過
    expect(checkIntentPicks(fields, { tag: ['a', 'a'] })).toEqual({ picks: { tag: ['a'], mood: [] }, problems: [] })
    expect(checkIntentPicks(fields, { tag: ['b', 'a', 'b'] })).toEqual({ picks: { tag: ['b', 'a'], mood: [] }, problems: [] })
    expect(checkIntentPicks({ tag: { ...fields.tag, min: 2, max: 2 } }, { tag: ['a', 'a'] }).problems.join()).toContain('picks.tag：要挑 2 個，拿到 1 個')
    // min 是 1 的欄缺了：算「要挑 1～2 個，拿到 0 個」
    expect(checkIntentPicks(fields, {}).problems.join()).toContain('picks.tag：要挑 1～2 個，拿到 0 個')
  })

  it('textChangeProblems：不是陣列、元素不是變更、沒有 op、不准的種類各一條；ext、actor.ext、narration 可以', () => {
    expect(textChangeProblems('x')).toEqual(['apply 要回傳一串變更'])
    expect(textChangeProblems(null)).toEqual(['apply 要回傳一串變更'])
    expect(textChangeProblems([{ op: 'ext' }, { op: 'actor.ext' }, { op: 'narration' }])).toEqual([])
    const p = textChangeProblems([null, { op: 3 }, 'x', { op: 'cred', delta: 5 }, { op: 'ext' }])
    expect(p).toHaveLength(4)
    expect(p[0]).toContain('changes[0]：不是一筆變更')
    expect(p[3]).toContain('cred 不是文字槽可以做的變更')
  })
})
