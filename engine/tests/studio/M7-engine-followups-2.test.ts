// M7-engine-followups-2 的驗收，外殼、studio 與欄位表格式那一半（dev/work/M7-engine-followups-2.md 第 5、7、8、9、10、12 項；
// dev/adr/0024「實作補記：M7-engine-followups-2」）。L6 那一半（第 1～4 項與車站的掃描）在 tests/features/M7-engine-followups-2.test.ts。
// 不變式 1519 起。不做詞表檢查：只驗結構。

import { describe, expect, it } from 'vitest'
import type { FieldNode, FieldTable, TrialSample } from '../../src'
import {
  FakeProvider, LORE_MODE_NAMES, SAMPLES_PER_TASK, TASK_GROUPS, TASK_LORE_MODES, TASK_SIZES, blankField, chainLabel, checkEntry, fieldTableProblems,
  promptSampleProblems, promptsCtx, samplesFor, taskLoreOf, trialSources, validateTemplate,
} from '../../src'
import { allFeatures } from '../../src/features'
import { makeGame } from '../../src/testkit'
import { CORE_PACK } from '../../data'
import { PROMPT_DEFAULTS } from '../../data/prompts'

type Rec = Record<string, unknown>
const fullGame = () => makeGame({ fake: new FakeProvider(), features: allFeatures(), content: [CORE_PACK], promptDefaults: PROMPT_DEFAULTS } as never).game

// =================================================================================================================================
describe('第 5 項 任務鏈的名字（ChainTemplate.name、chainLabel）', () => {
  it('外殼登記的每一條任務鏈都有中文名；chainLabel 有名字用名字、沒寫或空白用 chain 的 id', () => {
    const g = fullGame()
    const defs = g.chains.list()
    expect(defs.length).toBeGreaterThan(0)
    for (const d of defs) {
      expect(d.template.name, d.template.chain).toMatch(/\S/)
      expect(chainLabel(d.template)).toBe(d.template.name)
    }
    expect(chainLabel({ chain: 'free_action' })).toBe('free_action')
    expect(chainLabel({ chain: 'free_action', name: '  ' })).toBe('free_action')
  })
  it('模板的檢查：寫了 name 卻是空字串擋下', () => {
    const base = { chain: 'x_test', steps: [{ id: 'a', kind: 'code' as const, run: 'noop' }, { id: 'z', kind: 'apply' as const, needs: ['a'] }] }
    expect(() => validateTemplate({ ...base, name: '' } as never)).toThrow(/name/)
    expect(() => validateTemplate({ ...base, name: '測試' } as never)).not.toThrow()
  })
})

// =================================================================================================================================
describe('第 9 項 任務大小（PromptTaskInfo.size、PromptTargetInfo.size）', () => {
  it('每一個任務的 size 是 L、M、S 之一，和 TaskDef.size 一樣；槽的 size 照它的任務', () => {
    const g = fullGame()
    const ctx = promptsCtx(g)
    expect([...TASK_SIZES]).toEqual(['L', 'M', 'S'])
    for (const [id, t] of ctx.tasks) {
      expect(TASK_SIZES, id).toContain(t.size)
      expect(t.size, id).toBe(g.tasks.get(id)!.size)
    }
    for (const [key, t] of ctx.targets) expect(t.size, key).toBe(ctx.tasks.get(t.task)?.size ?? null)
    expect(TASK_GROUPS.length).toBeGreaterThan(0)
  })
})

// =================================================================================================================================
describe('第 10 項 任務的世界書範圍（taskLoreOf）', () => {
  it('沒寫：預設的四種模式都沒勾（modesSet false）、字數上限 null、預算是世界書的總預算', () => {
    const v = taskLoreOf({ format: 'cpp-promptset', tasks: {} }, 'narrate')
    expect(v).toMatchObject({ key: 'narrate', from: null, modesSet: false, maxChars: null })
    expect(v.budget).toBe(v.defaultBudget)
    expect([...TASK_LORE_MODES]).toEqual(['constant', 'keyword', 'district', 'layer'])
    expect(Object.keys(LORE_MODE_NAMES).sort()).toEqual(['constant', 'district', 'keyword', 'layer', 'off'])
  })
  it('寫了：modes 只留認得的、maxChars 取整數、預算取兩者小的；槽沒寫時退回任務那一格（和組裝的退路同一條）', () => {
    const set = { format: 'cpp-promptset', tasks: { text: { lore: { modes: ['keyword', 'nope', 'district'], maxChars: 800.7 } } } }
    const slot = taskLoreOf(set, 'text:stream_goal')
    expect(slot).toMatchObject({ key: 'text:stream_goal', from: 'text', modes: ['keyword', 'district'], modesSet: true, maxChars: 800, budget: 800 })
    const own = taskLoreOf({ ...set, tasks: { ...set.tasks, 'text:stream_goal': { lore: { maxChars: 99999 } } } }, 'text:stream_goal')
    expect(own.from).toBe('text:stream_goal')
    expect(own.budget).toBe(own.defaultBudget)
  })
  it('不是提示詞組的東西不崩', () => {
    for (const bad of [null, 3, 'x', { tasks: 5 }, { tasks: { narrate: { lore: 'all' } } }]) expect(taskLoreOf(bad, 'narrate').modesSet).toBe(false)
  })
})

// =================================================================================================================================
describe('第 12 項 換提示詞組時生圖的提示詞跟著換', () => {
  it('新的一組沒有 image：生圖的提示詞回到預設；有 image 就用它的', () => {
    const g = fullGame()
    const def = g.images.prompts
    g.prompts.use({ format: 'cpp-promptset', name: 'a', image: { negative: { general: 'mine-only', adult: 'mine-adult' } } })
    expect(g.images.prompts.negative.general).toBe('mine-only')
    g.prompts.use({ format: 'cpp-promptset', name: 'b' })
    expect(g.images.prompts).toEqual(def)
    g.prompts.use({ format: 'cpp-promptset', name: 'c', image: { negative: { general: 'again', adult: 'x' } } })
    g.prompts.use(null)
    expect(g.images.prompts).toEqual(def)
  })
})

// =================================================================================================================================
describe('第 7 項 欄位表與參數表的 exclusiveMinimum、exclusiveMaximum', () => {
  const table = (prop: FieldNode): FieldTable => ({
    kind: 'x_test', 'x-cpp': { category: 'rules', group: '測試', label: '測試', edit: 'form', order: 1 }, type: 'object',
    properties: { id: { type: 'string', 'x-cpp': { label: 'id' } }, n: prop }, required: ['id'], examples: [{ id: 'a' }, { id: 'b', n: 1 }],
  } as FieldTable)

  it('即時檢查：大於 0 的欄位收 0.5、擋 0 與負數；小於 1 的擋 1', () => {
    const t = table({ type: 'number', exclusiveMinimum: 0, exclusiveMaximum: 2, 'x-cpp': { label: '倍率' } })
    expect(checkEntry(t, { id: 'a', n: 0.5 })).toEqual([])
    expect(checkEntry(t, { id: 'a', n: 0 })).toEqual([{ path: 'n', msg: '要大於 0（拿到 0）。' }])
    expect(checkEntry(t, { id: 'a', n: -1 }).map((p) => p.msg)).toEqual(['要大於 0（拿到 -1）。'])
    expect(checkEntry(t, { id: 'a', n: 2 }).map((p) => p.msg)).toEqual(['要小於 2（拿到 2）。'])
  })
  it('格式檢查：和同一邊的 minimum、maximum 只寫一個；上下限湊不出值擋下；合格的是空的', () => {
    expect(fieldTableProblems(table({ type: 'number', exclusiveMinimum: 0, 'x-cpp': { label: 'n' } }), 'x_test')).toEqual([])
    expect(fieldTableProblems(table({ type: 'number', exclusiveMinimum: 0, minimum: 1, 'x-cpp': { label: 'n' } }), 'x_test').map((p) => p.msg)).toContain('minimum 與 exclusiveMinimum 只寫一個。')
    expect(fieldTableProblems(table({ type: 'number', exclusiveMinimum: 2, maximum: 2, 'x-cpp': { label: 'n' } }), 'x_test').map((p) => p.msg)).toContain('上下限湊不出任何一個值（嚴格的那一邊不含等號）。')
  })
  it('空白值落在範圍裡：整數大於 0 是 1、小數大於 0 小於 1 是中間', () => {
    const root = table({ type: 'number' })
    expect(blankField(root, { type: 'integer', exclusiveMinimum: 0 })).toBe(1)
    expect(blankField(root, { type: 'number', exclusiveMinimum: 0, exclusiveMaximum: 1 })).toBe(0.5)
    expect(blankField(root, { type: 'integer', exclusiveMaximum: 0 })).toBe(-1)
  })
  it('「至少寫一個」用 requiredWhen、「只能寫一個」用 onlyWhen（README「參數表」的決定）：兩個都沒寫、兩個都寫都擋', () => {
    const t: FieldTable = {
      kind: 'x_test', 'x-cpp': { category: 'rules', group: '測試', label: '測試', edit: 'form', order: 1 }, type: 'object',
      properties: {
        id: { type: 'string', 'x-cpp': { label: 'id' } },
        item: { type: 'string', 'x-cpp': { label: '物品', requiredWhen: { tag: 'absent' }, onlyWhen: { tag: 'absent' } } },
        tag: { type: 'string', 'x-cpp': { label: '標籤', requiredWhen: { item: 'absent' }, onlyWhen: { item: 'absent' } } },
      },
      required: ['id'], examples: [{ id: 'a', item: 'x' }, { id: 'b', item: 'x' }, { id: 'c', tag: 'y' }],
    } as FieldTable
    expect(fieldTableProblems(t, 'x_test')).toEqual([])
    expect(checkEntry(t, { id: 'a', item: 'x' })).toEqual([])
    expect(checkEntry(t, { id: 'a' }).length).toBeGreaterThan(0)
    expect(checkEntry(t, { id: 'a', item: 'x', tag: 'y' }).length).toBeGreaterThan(0)
  })
})

// =================================================================================================================================
describe('第 8 項 任務的樣本情境（PROMPT_SAMPLES 的格式、samplesFor、promptSampleProblems）', () => {
  const NARRATE: TrialSample[] = [
    { id: 'neon_sign', name: '抬頭看霓虹招牌（成功）', input: { mode: 'new', report: { action: '抬頭看霓虹招牌', where: '四十二番街・中城段', time: '深夜' }, results: ['你抬頭看那塊閃爍的招牌，認出了角落裡被人塗掉的店名。'] } },
    { id: 'bar_talk', name: '在酒吧後場問價（失敗）', input: { mode: 'new', report: { action: '向酒吧老闆問委託的價錢', where: '酒吧後場', time: '夜' }, results: ['老闆擦著杯子，說今天不談價錢。'], direction: '氣氛要壓低' } },
  ]

  it('samplesFor：格式不對的那一筆丟掉、id 重複只留第一筆、回傳複製品；沒有這個任務是空陣列', () => {
    const raw = { narrate: [...NARRATE, { id: 'Bad Id', name: 'x', input: {} }, { id: 'neon_sign', name: '重複', input: {} }, { id: 'no_input', name: 'x' }] }
    const got = samplesFor(raw, 'narrate')
    expect(got.map((s) => s.id)).toEqual(['neon_sign', 'bar_talk'])
    ;(got[0]!.input as Rec).mode = 'changed'
    expect((NARRATE[0]!.input as Rec).mode).toBe('new')
    expect(samplesFor(raw, 'judge')).toEqual([])
    expect(samplesFor(undefined, 'narrate')).toEqual([])
  })
  it('trialSources 把樣本接在最近的紀錄後面（鍵 sample:<id>）', () => {
    const g = fullGame()
    const src = trialSources(g, 'narrate', { samples: samplesFor({ narrate: NARRATE }, 'narrate') })
    expect(src.filter((s) => s.kind === 'sample').map((s) => s.key)).toEqual(['sample:neon_sign', 'sample:bar_talk'])
  })
  it('promptSampleProblems：合格的是空的；任務不存在、個數不對、id 格式、成人任務沒標 adult、組不出提示詞，各有一句', () => {
    const g = fullGame()
    expect(promptSampleProblems(g, { narrate: NARRATE })).toEqual([])
    expect(SAMPLES_PER_TASK).toEqual([2, 3])
    const msgs = (s: Rec) => promptSampleProblems(g, s as never).map((p) => `${p.path} ${p.message}`)
    expect(msgs({ no_such_task: NARRATE })[0]).toMatch(/^no_such_task 沒有「no_such_task」這個任務/)
    expect(msgs({ narrate: [NARRATE[0]] })[0]).toMatch(/2～3 個樣本（現在 1 個）/)
    expect(msgs({ narrate: [NARRATE[0], { ...NARRATE[1], id: 'Bad' }] })[0]).toMatch(/^narrate\[1\]\.id /)
    expect(msgs({ narrate: [NARRATE[0], { ...NARRATE[1], id: 'neon_sign' }] })[0]).toMatch(/重複/)
    const adultTask = g.tasks.ids().find((id) => g.tasks.get(id)!.adult === true)
    if (adultTask) expect(msgs({ [adultTask]: [{ id: 'a', name: 'a', input: {} }, { id: 'b', name: 'b', input: {} }] }).some((m) => /adult: true/.test(m))).toBe(true)
  })
})
