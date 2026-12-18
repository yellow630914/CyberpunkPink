// 白箱第 1 批（dev/work/whitebox-plan.md；dev/reports/whitebox/coverage-0.md）：core/action 沒走到的、玩家碰得到的分支。
// 玩家碰得到的是 AI 交回來的東西（填表、文字槽：格式不對要回問題讓它重試，不能當機、不能偷改數字）與判定卡、行動的結果。
// 每個測試名稱寫明在測哪一條規格（文件與節）或不變式（dev/invariants.md）。新的不變式寫在 dev/invariants.md（3985～3990）。

import { describe, expect, it } from 'vitest'
import type { ActionKindDef, ActionKindEntry, FormFields } from '../../src/core'
import {
  DEGREES, PromptVarRegistry, Probe, actionKindToDef, buildActionReport, checkFormOut, checkTextOut, clone, createKernel, degreeOutcomes, fallbackJudgment, foldActionTime, numericDiff,
  prepareAction, seenWearOf,
} from '../../src/core'
import { makeState } from '../../src/testkit'

const KIND: ActionKindDef = { id: 'wb', owner: 'wb', name: '白箱', attr: 'charm', skill: 'negotiate', dc: 'normal', minutes: 30, maxMinutes: 60, reportKind: 'action' }
const setup = (def: Partial<ActionKindDef> = {}) => {
  const k = createKernel()
  k.strict = true
  k.actions.register({ ...KIND, ...def })
  return { k, state: makeState() }
}

describe('白箱 填表：AI 交回來的值格式不對（checkFormOut；dev/adr/0027 第一節；AI_TASKS 2.5；不變式 3987）', () => {
  const FIELDS: FormFields = {
    pick: { type: 'pick', name: '挑', from: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }], min: 1, max: 1 },
    n: { type: 'int', name: '數', min: 1, max: 5 },
    say: { type: 'text', name: '話', max: 4, lines: [1, 2] },
    note: { type: 'text', name: '註', max: 4, optional: true },
    tips: { type: 'text', name: '提示', max: 4, lines: [0, 2], optional: true },
    rows: { type: 'rows', name: '列', min: 1, max: 2, of: { t: { type: 'text', name: '字', max: 3 } } },
  }
  const ok = { pick: ['a'], n: 2, say: ['你好'], rows: [{ t: '一' }] }

  it('合格的一份：選填的沒交，text 回空字串、lines 回空陣列', () => {
    expect(checkFormOut(FIELDS, ok)).toEqual({ out: { ...ok, note: '', tips: [] }, problems: [] })
  })

  const BAD: Array<[string, Record<string, unknown>, RegExp]> = [
    ['pick 交的不是陣列', { pick: 'a' }, /^pick：期望一個字串陣列/],
    ['pick 挑兩個（只能一個）', { pick: ['a', 'b'] }, /^pick：要挑 1 個，拿到 2 個/],
    ['pick 交 null（當沒交）', { pick: null }, /^pick：要挑 1 個，拿到 0 個/],
    ['int 沒交', { n: undefined }, /^n：少了這一欄（1～5 的整數）/],
    ['int 是小數', { n: 1.5 }, /^n：要是整數/],
    ['int 超出範圍', { n: 9 }, /^n：要在 1～5 之間，拿到 9/],
    ['多句的沒交', { say: undefined }, /^say：少了這一欄/],
    ['多句的交成一個字串', { say: '你好' }, /^say：期望一個字串陣列（1～2 句）/],
    ['多句的句數太多', { say: ['一', '二', '三'] }, /^say：要 1～2 句，拿到 3 句/],
    ['多句的一句是空白', { say: ['  '] }, /^say\[0\]：不能是空的/],
    ['多句的一句太長', { say: ['一二三四五'] }, /^say\[0\]：5 字，超過 4 字/],
    ['選填的一段字交數字', { note: 3 }, /^note：期望一個字串/],
    ['選填的一段字太長', { note: '一二三四五' }, /^note：5 字，超過 4 字/],
    ['rows 不是陣列', { rows: { t: '一' } }, /^rows：期望一串物件（1～2 列）/],
    ['rows 一列不是物件', { rows: ['一'] }, /^rows\[0\]：要是一個物件/],
    ['rows 一列多一欄', { rows: [{ t: '一', x: 1 }] }, /^rows\[0\]\.x：沒有這一欄/],
    ['rows 一列少一欄', { rows: [{}] }, /^rows\[0\]\.t：少了這一欄/],
    ['rows 列數太多', { rows: [{ t: '一' }, { t: '二' }, { t: '三' }] }, /^rows：要 1～2 列，拿到 3 列/],
    ['多一欄', { extra: 1 }, /^extra：沒有這一欄/],
  ]
  it.each(BAD)('%s：回一句問題（重試時原樣帶回），out 是空的', (_n, patch, want) => {
    const raw: Record<string, unknown> = { ...ok, ...patch }
    for (const [key, v] of Object.entries(patch)) if (v === undefined) delete raw[key]
    const r = checkFormOut(FIELDS, raw)
    expect(r.out).toEqual({})
    expect(r.problems.some((p) => want.test(p))).toBe(true)
  })

  it('根不是物件：一句；選填的一段字交空字串合格', () => {
    expect(checkFormOut(FIELDS, [])).toEqual({ out: {}, problems: ['(root)：期望一個物件，每一欄照 <fields> 寫'] })
    expect(checkFormOut(FIELDS, { ...ok, note: '  ' }).out.note).toBe('')
  })

  it('pick 的 min 等於 max 時訊息寫一個數；min 不等於 max 時寫範圍', () => {
    const f: FormFields = { p: { type: 'pick', name: '挑', from: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }], min: 0, max: 1 } }
    expect(checkFormOut(f, { p: ['a', 'b'] }).problems).toEqual(['p：要挑 0～1 個，拿到 2 個'])
    expect(checkFormOut(f, {}).out).toEqual({ p: [] })
  })

  it('名字：字裡出現清單以外的角色算不過（rows 裡的字也看）', () => {
    const f: FormFields = { rows: { type: 'rows', name: '列', min: 1, max: 1, of: { t: { type: 'text', name: '字', max: 20 } } } }
    expect(checkFormOut(f, { rows: [{ t: '阿凜來了' }] }, { names: [], roster: ['阿凜'] }).problems).toEqual(['rows[0].t：不能出現清單以外的角色 「阿凜」'])
  })
})

describe('白箱 文字槽：AI 交回來的字格式不對（checkTextOut；dev/adr/0020 第十一節；不變式 3987）', () => {
  it('句數的 min 等於 max 時訊息寫一個數；交的不是陣列、一句太長、一句空白各一句', () => {
    const lim = { say: { max: 3, lines: [2, 2] as [number, number] } }
    expect(checkTextOut(lim, { say: '一' }).problems).toEqual(['say：期望一個字串陣列（2 句）'])
    expect(checkTextOut(lim, { say: ['一'] }).problems).toEqual(['say：要 2 句，拿到 1 句'])
    expect(checkTextOut(lim, { say: ['一二三四', ' '] }).problems).toEqual(['say[0]：4 字，超過 3 字', 'say[1]：不能是空的'])
  })

  it('名字：roster 給了、names 沒給時，清單以外的人都不能出現', () => {
    expect(checkTextOut({ t: { max: 20 } }, { t: '阿凜在門口' }, { roster: ['阿凜'] }).problems).toEqual(['t：不能出現清單以外的角色 「阿凜」'])
  })
})

describe('白箱 文字槽不能改任何數字（numericDiff；dev/adr/0020 第十一節；不變式 3987）', () => {
  it('一邊是一塊有數字的東西、另一邊是字串或沒有：算不一樣（兩個方向都看）', () => {
    expect(numericDiff({ a: { n: 1 } }, { a: 'x' }, 0)).toEqual(['a'])
    expect(numericDiff({ a: 'x' }, { a: { n: 1 } }, 0)).toEqual(['a'])
    expect(numericDiff({ a: { s: 'x' } }, { a: 'y' }, 0)).toEqual([])
  })

  it('陣列換成物件（或反過來）：裡面有數字就算不一樣；都是字不算', () => {
    expect(numericDiff({ a: [1] }, { a: { 0: 1 } }, 0)).toEqual(['a'])
    expect(numericDiff({ a: { 0: true } }, { a: ['x'] }, 0)).toEqual(['a'])
    expect(numericDiff({ a: ['x'] }, { a: { 0: 'y' } }, 0)).toEqual([])
  })

  it('最多回 max 條；0 與 -0、NaN 與 NaN 照 Object.is 比', () => {
    const before = Object.fromEntries(Array.from({ length: 10 }, (_, i) => [`k${i}`, { v: i }]))
    const after = Object.fromEntries(Array.from({ length: 10 }, (_, i) => [`k${i}`, { v: i + 1 }]))
    expect(numericDiff(before, after, 0, 3)).toHaveLength(3)
    expect(numericDiff({ a: 0 }, { a: -0 }, 0)).toEqual(['a'])
    expect(numericDiff({ a: NaN }, { a: NaN }, 0)).toEqual([])
  })

  it('狀態沒有 reports 或 seq（壞掉的、半份的）不丟例外；seq 只略過 report', () => {
    expect(numericDiff({ seq: { report: 1, uid: 1 } }, {}, 1)).toEqual(['seq.uid'])
    expect(numericDiff({}, { reports: [{ id: 'r1', n: 1 }] }, 1)).toEqual(['reports.0'])
  })
})

describe('白箱 判定卡：每一種成功程度大概會怎樣（degreeOutcomes；dev/adr/0032 第四節；M7-live-text；不變式 3988）', () => {
  it('有 hint 的種類：每一種成功程度照 hint 寫成白話；hint 丟錯、驗不過的那一種是空的，不擋別的', () => {
    const { k, state } = setup({
      hint: (c) => {
        if (c.degree === 'fumble') throw new Error('壞掉的 hint')
        if (c.degree === 'fail') return [{ kind: 'nope' }]
        return [{ kind: 'cash', amount: c.degree === 'critical' ? 20 : 10 }]
      },
    })
    const p = prepareAction(k, state, { kind: 'wb' })
    const got = degreeOutcomes(k, state, p)
    expect(got.map((d) => d.degree)).toEqual([...DEGREES])
    expect(got[0]!.lines.length).toBeGreaterThan(0)
    expect(got[1]!.lines.length).toBeGreaterThan(0)
    expect(got[0]!.lines).not.toEqual(got[1]!.lines)
    expect(got[2]!.lines).toEqual([])
    expect(got[3]!.lines).toEqual([])
    expect(got.map((d) => d.name)).toEqual(['大成功', '成功', '失敗', '大失敗'])
  })

  it('沒有 hint、種類已經不在（讀檔後拿掉了功能）：每一種都是空的', () => {
    const { k, state } = setup()
    const p = prepareAction(k, state, { kind: 'wb' })
    expect(degreeOutcomes(k, state, p).every((d) => d.lines.length === 0)).toBe(true)
    expect(degreeOutcomes(k, state, { ...p, input: { kind: 'gone' } }).every((d) => d.lines.length === 0)).toBe(true)
  })
})

describe('白箱 結果裡的時間寫成一共花的（foldActionTime；dev/adr/0112；0fp）', () => {
  it('time 的那一行對不到（被改寫過）：原樣回傳同一份', () => {
    const { k, state } = setup()
    const reward = { effects: [{ kind: 'time', minutes: 30 }], changes: [], lines: ['別的字'], clamps: [], errors: [] }
    expect(foldActionTime(k, state, reward as never, { minutes: 10 })).toBe(reward)
  })

  it('沒有人註冊的效果（render 回 null）：時間的合計只算判定的，結果原樣', () => {
    const { k, state } = setup()
    const reward = { effects: [{ kind: 'nope' }], changes: [], lines: ['x'], clamps: [], errors: [] }
    expect(foldActionTime(k, state, reward as never, { minutes: 10 })).toBe(reward)
  })
})

describe('白箱 第三段：正文沒過格式檢查（buildActionReport；ReportNarration.unchecked；M7-live-text）', () => {
  it('有正文才記 unchecked；沒有正文時不記（unchecked 跟著正文）', () => {
    const { k, state } = setup()
    const p = prepareAction(k, state, { kind: 'wb' })
    const j = fallbackJudgment(p)
    const reward = { effects: [], changes: [], lines: [], clamps: [], errors: [] }
    const withText = buildActionReport(k, state, { pending: p, judgment: j, reward, text: '夜雨。', unchecked: ['太短'] })
    expect(withText.narration).toMatchObject({ text: '夜雨。', unchecked: ['太短'] })
    const noText = buildActionReport(k, state, { pending: p, judgment: j, reward, unchecked: ['太短'] })
    expect(noText.narration).not.toHaveProperty('unchecked')
  })
})

describe('白箱 行動種類的資料變成定義（actionKindToDef；DATA 行動種類；AI_TASKS 4.1）', () => {
  const entry = (o: Partial<ActionKindEntry> = {}): ActionKindEntry => ({ id: 'ak', name: '打聽', attr: 'charm', dc: 'normal', minutes: 30, max_minutes: 60, ...o } as ActionKindEntry)
  const ctx = (o: Record<string, unknown>) => ({ state: makeState(), input: { kind: 'ak' }, actor: 'pc', narrow: false, grade: 1, degree: 'success', ...o }) as never

  it('等級不在 1～5（壞掉的區）照第 1 級的表；這一級沒有表往下找，都沒有是空的', () => {
    const k = createKernel()
    const def = actionKindToDef(entry({ hint_by_grade: { 2: { success: [{ kind: 'cash', amount: 2 }] } } as never }), k)
    expect(def.hint!(ctx({ grade: 9 }))).toEqual([])
    expect(def.hint!(ctx({ grade: 3 }))).toEqual([{ kind: 'cash', amount: 2 }])
  })

  it('成功而且差距窄：有 narrow 用 narrow，沒有用 success；大失敗、失敗沒寫是空的', () => {
    const k = createKernel()
    const def = actionKindToDef(entry({ hint: { success: [{ kind: 'cash', amount: 5 }], narrow: [{ kind: 'cash', amount: 3 }] } as never }), k)
    expect(def.hint!(ctx({ narrow: true }))).toEqual([{ kind: 'cash', amount: 3 }])
    const def2 = actionKindToDef(entry({ hint: { success: [{ kind: 'cash', amount: 5 }] } as never }), k)
    expect(def2.hint!(ctx({ narrow: true }))).toEqual([{ kind: 'cash', amount: 5 }])
    expect(def2.hint!(ctx({ degree: 'fumble' }))).toEqual([])
    expect(def2.hint!(ctx({ degree: 'fail' }))).toEqual([])
  })
})

describe('白箱 提示詞變數的值（PromptVarRegistry.values；PROMPTS 2.9 節）', () => {
  it('value 丟錯、回的不是字串：那一個變數是空字串，不擋請求', () => {
    const reg = new PromptVarRegistry(new Probe())
    reg.define({ id: 'boom', owner: 'wb', name: '壞的', example: '', value: () => { throw new Error('x') } })
    reg.define({ id: 'num', owner: 'wb', name: '數字', example: '', value: () => 3 as never })
    reg.define({ id: 'ok', owner: 'wb', name: '好的', example: '', value: () => '夜' })
    expect(reg.values(makeState())).toEqual({ boom: '', num: '', ok: '夜' })
  })
})

describe('白箱 看得到的穿著（seenWearOf；IMAGES 穿著；dev/adr/0071）', () => {
  it('沒有部位分隔的事實整句是名字、部位空的；同名的只留第一件；名字是空的略過', () => {
    const facts = [
      { key: 'gear.top', value: '皮夾克' },
      { key: 'gear.coat', value: '外套・皮夾克' },
      { key: 'gear.shoe', value: '鞋・  ' },
      { key: 'gear.belt', value: '腰・皮帶' },
    ]
    const got = seenWearOf(facts, { adultFacts: false })
    expect(got).toEqual([{ key: 'gear.top', slot: '', name: '皮夾克' }, { key: 'gear.belt', slot: '腰', name: '皮帶' }])
  })
})

describe('白箱 行動的報告不改傳進來的狀態（buildActionReport；不變式第 2 條）', () => {
  it('組報告前後狀態一模一樣', () => {
    const { k, state } = setup()
    const before = clone(state)
    const p = prepareAction(k, state, { kind: 'wb' })
    buildActionReport(k, state, { pending: p, judgment: fallbackJudgment(p), reward: { effects: [], changes: [], lines: [], clamps: [], errors: [] } })
    expect(state).toEqual(before)
  })
})
