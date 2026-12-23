// 白箱 S2（dev/work/long-run-2026-12-23.md 第二節）：shell/ai/chain.ts。玩家會遇到的：判定到一半取消、停在半路之後怎麼走、寫正文那一段出錯；
// 還有鏈的定義寫錯時的擋法（擴充資料與功能的錯要點名）。規格：AI_TASKS 2.2、2.4、2.6 節；dev/adr/0032、0087、0088。
// 全部用假的服務商，不送真的請求。測出來的錯在 S2-bugs.whitebox.test.ts。

import { describe, expect, it, vi } from 'vitest'
import type { ChainCtx, ChainDef, ChainTemplate, Feature, Report, StepTemplate, TaskDef } from '../../src'
import { ChainRegistry, ChainRun, FakeProvider, Limiter, TaskRegistry, sectionOf, validateTemplate } from '../../src'
import { fallbackNotice, stepName } from '../../src/shell/ai/chain'
import type { ChainEnv, TextPhaseEnd } from '../../src/shell/ai/chain'
import type { FakeReply, FakeScriptEntry } from '../../src/shell/ai/fakeProvider'
import { makeGame, stateHash } from '../../src/testkit'

const free = (text = '我抬頭看那塊霓虹招牌') => ({ kind: 'free', text })
const tick = (ms = 5) => new Promise<void>((r) => setTimeout(r, ms))
const APPLY: StepTemplate = { id: 'apply', kind: 'apply' }

/** 測試用的任務：回 { v: 數字 } 的（echo，沒成走退路）、寫正文的（narrate、polish，沒成就等玩家）。 */
function tasksOf(probe: ConstructorParameters<typeof TaskRegistry>[0], over: Partial<TaskDef<never, unknown>> = {}): TaskRegistry {
  const tasks = new TaskRegistry(probe)
  const base = { owner: 'test', size: 'S' as const, build: () => ({ system: '', sections: [['q', 'x']] as Array<[string, string]> }) }
  tasks.register({ ...base, id: 'echo', name: '回聲', output: 'json', onExhausted: 'fallback', check: (raw) => ({ ok: true, value: raw }), fallback: () => ({ v: 0 }), ...over } as TaskDef<unknown, unknown>)
  tasks.register({ ...base, id: 'narrate', name: '寫正文', output: 'text', onExhausted: 'wait', check: (raw) => (raw ? { ok: true, value: { text: raw, uncovered: [] } } : { ok: false, errors: ['正文是空的'] }), fallback: () => ({ uncovered: [] }) } as TaskDef<unknown, unknown>)
  return tasks
}

/** 直接建一條鏈（不經過 Game）：codes 是程式步驟，script 是假的服務商照順序回的。 */
function rig(steps: StepTemplate[], o: { script?: FakeScriptEntry[]; def?: Partial<ChainDef>; env?: Partial<ChainEnv>; task?: Partial<TaskDef<never, unknown>>; retry?: number } = {}) {
  const fake = new FakeProvider({ script: o.script ?? [], whenEmpty: 'error' })
  const { game } = makeGame({ fake, ai: { ai: 1, retry: { '*': o.retry ?? 0 } } })
  const def: ChainDef = {
    template: { chain: 's2', steps: [...steps, APPLY] }, code: 's2', hasText: false, rerollable: ['a'],
    codeSteps: { one: () => ({ v: 1 }), boom: () => { throw new Error('程式炸了') } },
    aiInput: () => ({}),
    apply: () => ({ kind: 'system', action: 's2', location: {}, party: [], timeline: [], changes: [{ op: 'counter', key: 's2', delta: 1 }], outcome: { result: 'ok', summary: '' } }),
    ...o.def,
  }
  const env: ChainEnv = { k: game.k, tasks: tasksOf(game.k.probe, o.task), taskEnv: { hub: game.hub, limiter: new Limiter(), probe: game.k.probe, now: () => 0, idleTimeoutMs: 100, sleep: async () => {} }, ...o.env }
  return { game, fake, run: new ChainRun(env, def, game.state, {}, game.settings) }
}

// =================================================================================================================================
describe('不變式 4422：AI_TASKS 2.6：判定的時候取消，狀態一點都不變、可以重新行動', () => {
  const cases: Array<[string, Record<string, FakeScriptEntry[]>, string]> = [
    ['判定等不到回應時', { judge: [{ hang: true }] }, 'judge'],
    ['算回報等不到回應時', { reward: [{ hang: true }] }, 'reward'],
    ['限流，等著重試的時候', { judge: [{ error: { kind: 'rate_limit', retryAfterMs: 5_000 } }] }, 'judge'],
  ]
  for (const [name, byTask, task] of cases) {
    it(name, async () => {
      const { game, fake } = makeGame({ idleTimeoutMs: 10_000, fake: { byTask } })
      const before = stateHash(game.state)
      const p = game.act(free())
      await vi.waitFor(() => expect(fake!.requestsFor(task)).toHaveLength(1))
      await tick()
      expect(game.judgeBlock()).not.toBeNull()
      game.cancelJudging()
      expect((await p).status).toBe('cancelled')
      expect(stateHash(game.state)).toBe(before)
      expect(game.judgeBlock()).toBeNull()
      expect(game.judging()).toBeNull()
      expect((await game.act(free())).status).toBe('applied')
      await game.textIdle()
      expect(game.state.reports.at(-1)!.narration?.text).toBeTruthy()
    })
  }

  it('取消了的鏈不能重試、不能用規則代替；講得出原因', async () => {
    const { run } = rig([{ id: 'a', kind: 'ai', task: 'echo' }], { script: [{ hang: true }] })
    const p = run.run()
    await tick()
    expect(run.requestBlock('retry', 'a')).toBe('這條鏈還在跑。')
    run.cancel()
    expect(await p).toBe('cancelled')
    expect(run.requestBlock('retry', 'a')).toBe('這條鏈已經取消了。')
    expect(run.requestBlock('rules', 'a')).toBe('這條鏈已經取消了。')
    expect(() => run.useRules('a')).toThrow('這條鏈已經取消了。')
  })
})

// =================================================================================================================================
describe('AI_TASKS 2.4：哪一步能做什麼（requestBlock）', () => {
  it('查不到的步驟、套用那一步、不是擲骰的步驟、程式的步驟：都講原因、不丟例外；真的去做就丟同一句', async () => {
    const { run } = rig([{ id: 'a', kind: 'code', run: 'one' }, { id: 'b', kind: 'ai', task: 'echo', needs: ['a'] }], { script: [{ error: { kind: 'auth' } }], retry: 0 })
    expect(await run.run()).toBe('paused')
    expect(run.requestBlock('retry', '沒有這一步')).toBe('任務鏈 s2 沒有 沒有這一步 這一步')
    expect(run.requestBlock('retry', 'apply')).toBe('套用不能單獨重試。')
    expect(run.requestBlock('reroll', 'b')).toBe('這一步不是擲骰，不能重擲。')
    expect(run.requestBlock('rules', 'a')).toBe('只有 AI 的步驟可以用規則代替。')
    expect(run.requestBlock('retry', 'b')).toBeNull()
    expect(() => run.step('沒有這一步')).toThrow('沒有 沒有這一步 這一步')
    expect(() => run.reroll('b')).toThrow('這一步不是擲骰，不能重擲。')
    expect(() => run.useRules('a')).toThrow('只有 AI 的步驟可以用規則代替。')
    expect(() => run.retry('apply')).toThrow('套用不能單獨重試。')
  })

  it('已經套用的：直接重試擋下、要先回退；再跑一次不會套第二次；沒有挪到後面的正文不能重寫', async () => {
    const { run, game } = rig([{ id: 'a', kind: 'ai', task: 'echo' }], { script: [{ json: { v: 1 } }] })
    expect(await run.run()).toBe('applied')
    expect(run.retryBlock('a')).toContain('已經套用了')
    expect(() => run.retry('a')).toThrow('已經套用了')
    expect(await run.run()).toBe('applied')
    expect(run.retryText()).toBe(false)
    expect(game.state.counters.s2).toBe(1)
  })

  it('還沒套用就叫打開重來（reopen）：什麼都不做', async () => {
    const { run } = rig([{ id: 'a', kind: 'ai', task: 'echo' }], { script: [{ error: { kind: 'auth' } }, { json: { v: 2 } }] })
    expect(await run.run()).toBe('paused')
    run.reopen()
    expect(run.step('a').status).toBe('failed')
    expect(await run.retry('a')).toBe('applied')
  })

  it('手動重試一步夾過的、漏寫的、沒過格式檢查的：都帶進下一次請求的 <previous_error>（5.3 節）', async () => {
    const seen: string[] = []
    let n = 0
    const { run, fake } = rig([{ id: 'a', kind: 'ai', task: 'echo' }, { id: 'b', kind: 'ai', task: 'echo', needs: ['a'] }], {
      script: [{ json: { v: 9 } }, { error: { kind: 'auth' } }, { json: { v: 1 } }, { json: { v: 1 } }],
      task: { check: () => ({ ok: true, value: n++ === 0 ? { uncovered: [2, 3], unchecked: ['寫了骰值。'] } : { v: 1 }, clamps: n === 1 ? [{ path: 'v', from: 9, to: 1 } as never] : [] }) },
    })
    expect(await run.run()).toBe('paused')
    expect(await run.retry('a')).toBe('applied')
    seen.push(sectionOf(fake.requests[2]!, 'previous_error') ?? '')
    expect(seen[0]).toContain('v：原本的值 9，上限 ""，夾過的值 1')
    expect(seen[0]).toContain('正文沒有寫到 <results> 的第 2、3 行')
    expect(seen[0]).toContain('上一次的正文沒過格式檢查：寫了骰值。')
    expect(sectionOf(fake.requests[3]!, 'previous_error')).toBeNull()
  })
})

// =================================================================================================================================
describe('不變式 4423：AI_TASKS 2.2、2.6：步驟丟例外時停下來、狀態不變、可以重試', () => {
  it('程式步驟丟錯：那一步 failed（分類 code），鏈停下來，例外交給呼叫的人；修好之後重試得過', async () => {
    let bad = true
    const { run, game } = rig([{ id: 'a', kind: 'code', run: 'flaky' }], { def: { codeSteps: { flaky: () => { if (bad) throw new Error('程式炸了'); return 1 } } } })
    const before = stateHash(game.state)
    await expect(run.run()).rejects.toThrow('程式炸了')
    expect(run.status).toBe('paused')
    expect(run.step('a')).toMatchObject({ status: 'failed', error: { kind: 'code', message: '程式炸了' } })
    expect(stateHash(game.state)).toBe(before)
    bad = false
    expect(await run.retry('a')).toBe('applied')
  })

  it('查不到程式步驟、AI 任務、條件：都丟錯並點名是哪一條鏈、哪一個', async () => {
    await expect(rig([{ id: 'a', kind: 'code', run: '沒有' }]).run.run()).rejects.toThrow('任務鏈 s2：沒有 沒有 這個程式步驟')
    await expect(rig([{ id: 'a', kind: 'ai', task: '沒有' }]).run.run()).rejects.toThrow('任務鏈 s2：沒有 沒有 這個 AI 任務')
    await expect(rig([{ id: 'a', kind: 'code', run: 'one', when: '沒有' }]).run.run()).rejects.toThrow('任務鏈 s2：沒有 沒有 這個條件')
  })

  it('套用時提交不成立：套用那一步 failed、狀態不變，鏈停在半路', async () => {
    const { run, game } = rig([{ id: 'a', kind: 'code', run: 'one' }], { env: { commit: () => { throw new Error('提交不成立') } } })
    const before = stateHash(game.state)
    await expect(run.run()).rejects.toThrow('提交不成立')
    expect(run.status).toBe('paused')
    expect(run.step('apply')).toMatchObject({ status: 'failed', error: { kind: 'code', message: '提交不成立' } })
    expect(stateHash(game.state)).toBe(before)
  })

  it('分支：程式步驟直接回一個字也算選了那一段；回的不在表裡時每一段都略過，鏈照樣套用', async () => {
    const steps: StepTemplate[] = [
      { id: 'a', kind: 'code', run: 'pick', branch: { yes: ['b'], no: ['c'] } }, { id: 'b', kind: 'code', run: 'one', needs: ['a'] }, { id: 'c', kind: 'code', run: 'one', needs: ['a'] },
    ]
    const status = async (v: unknown) => {
      const { run } = rig(steps, { def: { codeSteps: { one: () => 1, pick: () => v } } })
      return [await run.run(), run.step('b').status, run.step('c').status]
    }
    expect(await status('yes')).toEqual(['applied', 'done', 'skipped'])
    expect(await status({ branch: 'no' })).toEqual(['applied', 'skipped', 'done'])
    expect(await status(null)).toEqual(['applied', 'skipped', 'skipped'])
  })
})

// =================================================================================================================================
describe('dev/adr/0032（M7-live-text）：寫正文那一段出例外時', () => {
  /** 一條「程式 → 寫正文」的鏈；寫正文的輸入在 calls 到 failAt 次時丟例外。 */
  function textRig(o: { fail?: () => unknown; script?: FakeReply[]; def?: Partial<ChainDef>; env?: Partial<ChainEnv> }) {
    const ends: TextPhaseEnd[] = []
    const t = rig([{ id: 'a', kind: 'code', run: 'one' }, { id: 'text', kind: 'ai', task: 'narrate', needs: ['a'] }], {
      script: o.script ?? [], def: { aiInput: () => { const e = o.fail?.(); if (e !== undefined) throw e; return {} }, ...o.def }, env: { textEnd: (_r, end) => { ends.push(end) }, ...o.env },
    })
    return { ...t, ends }
  }
  const settle = async (run: ChainRun) => { await vi.waitFor(() => expect(run.textStatus).not.toBe('writing')) }

  it('組輸入時丟例外：結果照樣套用，正文算失敗（分類 code），不是一直寫作中；之後可以重寫', async () => {
    const errors: unknown[] = [new Error('輸入組不出來'), '不是 Error']
    const { run, ends } = textRig({ fail: () => errors.shift(), script: [{ text: '雨停了。' }] })
    expect(await run.run()).toBe('applied')
    await settle(run)
    expect(ends).toEqual([{ status: 'failed', error: { kind: 'code', message: '輸入組不出來', details: [] } }])
    expect(run.retryText()).toBe(true)
    await settle(run)
    expect(ends[1]).toMatchObject({ status: 'failed', error: { kind: 'code', message: '不是 Error' } })
    expect(run.retryText()).toBe(true)
    await settle(run)
    expect(ends[2]).toMatchObject({ status: 'done', text: '雨停了。' })
  })

  it('觀察者（textBegin、textJob、textEnd、stream）丟例外：正文照樣寫好', async () => {
    const boom = (): never => { throw new Error('觀察者炸了') }
    const { run } = textRig({ script: [{ text: '雨停了。' }], env: { textBegin: boom, textJob: boom, textEnd: boom, stream: boom } })
    expect(await run.run()).toBe('applied')
    await settle(run)
    expect(run.textStatus).toBe('done')
    expect(run.draft.text).toMatchObject({ text: '雨停了。' })
  })

  it('條件不成立、這一步的 AI 關著：不挪到後面，套用之前就走完，不問 AI', async () => {
    for (const def of [{ aiEnabled: () => false }, { template: { chain: 's2', steps: [{ id: 'text', kind: 'ai', task: 'narrate', when: 'never' }, APPLY] } as ChainTemplate, whens: { never: () => false } }] as Array<Partial<ChainDef>>) {
      const { run, fake } = textRig({ def })
      expect(await run.run()).toBe('applied')
      expect(run.textStatus).toBe('none')
      expect(fake.requests).toHaveLength(0)
      expect(run.requestBlock('retry', 'text')).toBeNull()
    }
  })

  it('兩步寫正文、前一步失敗：整段算失敗，後面那一步沒有跑', async () => {
    const ends: TextPhaseEnd[] = []
    const { run, fake } = rig([{ id: 'x', kind: 'ai', task: 'narrate' }, { id: 'y', kind: 'ai', task: 'narrate', needs: ['x'] }], { script: [{ refusal: true, thinking: '想了一下' }], env: { textEnd: (_r, e) => { ends.push(e) } } })
    expect(await run.run()).toBe('applied')
    await settle(run)
    expect(fake.requests).toHaveLength(1)
    expect(ends[0]).toMatchObject({ status: 'failed', error: { kind: 'refusal' } })
    expect(run.step('y').status).toBe('waiting')
  })
})

// =================================================================================================================================
describe('AI_TASKS 2.2：鏈的定義寫錯，載入時就擋下並點名', () => {
  const chain = (...steps: StepTemplate[]): ChainTemplate => ({ chain: 't', steps: [...steps, APPLY] })
  const bad: Array<[string, ChainTemplate, string]> = [
    ['名字是空的', { ...chain(), name: ' ' }, 'name 要是不空的文字'],
    ['步驟重複', chain({ id: 'a', kind: 'code', run: 'x' }, { id: 'a', kind: 'code', run: 'x' }), '步驟 a 重複'],
    ['依賴不存在的', chain({ id: 'a', kind: 'code', run: 'x', needs: ['b'] }), '步驟 a 依賴不存在的 b'],
    ['依賴排在後面的', chain({ id: 'a', kind: 'code', run: 'x', needs: ['b'] }, { id: 'b', kind: 'code', run: 'x' }), '只能依賴排在它前面的步驟（b）'],
    ['AI 步驟沒寫任務', chain({ id: 'a', kind: 'ai' }), 'AI 步驟 a 沒有寫 task'],
    ['程式步驟沒寫 run', chain({ id: 'a', kind: 'code' }), '程式步驟 a 沒有寫 run'],
    ['分支引用不存在的', chain({ id: 'a', kind: 'code', run: 'x', branch: { yes: ['b'] } }), '分支引用不存在的步驟 b'],
    ['寫正文之後還有程式', chain({ id: 'a', kind: 'ai', task: 'narrate' }, { id: 'b', kind: 'code', run: 'x', needs: ['a'] }), '步驟 b 依賴寫正文'],
    ['寫正文之後還有別的 AI 任務', chain({ id: 'a', kind: 'ai', task: 'narrate' }, { id: 'b', kind: 'ai', task: 'reward', needs: ['a'] }), '步驟 b 依賴寫正文'],
  ]
  for (const [name, t, msg] of bad) it(name, () => { expect(() => validateTemplate(t)).toThrow(msg) })

  it('登錄表：同一條鏈註冊兩次丟錯；list 與 ids 照註冊的順序，改回來的陣列不影響登錄表', () => {
    const reg = new ChainRegistry()
    const def = (id: string): ChainDef => ({ template: { chain: id, steps: [APPLY] }, code: id, hasText: false, codeSteps: {}, aiInput: () => ({}), apply: () => { throw new Error('用不到') } })
    reg.register(def('一'))
    reg.register(def('二'))
    expect(() => reg.register(def('一'))).toThrow('任務鏈重複註冊：一')
    reg.list().pop()
    expect(reg.ids()).toEqual(['一', '二'])
    expect(reg.get('三')).toBeUndefined()
  })
})

// =================================================================================================================================
describe('dev/adr/0087 第四節、AI_TASKS 2.2：給玩家看的步驟名字與「照規則處理」的提醒', () => {
  it('步驟名字：自己寫的 → 表裡的 → 任務的名字 → 任務的 id → 步驟的 id', () => {
    const tasks = { get: (id: string) => (id === 't1' ? { name: '測試任務' } : undefined) }
    expect(stepName({ id: 'x', kind: 'ai', task: 'judge', name: '自己的名字' })).toBe('自己的名字')
    expect(stepName({ id: 'x', kind: 'ai', task: 'judge', name: ' ' })).toBe('判斷成不成功')
    expect(stepName({ id: 'x', kind: 'apply' })).toBe('套用')
    expect(stepName({ id: 'x', kind: 'ai', task: 't1' }, tasks)).toBe('測試任務')
    expect(stepName({ id: 'x', kind: 'ai', task: 't2' }, tasks)).toBe('t2')
    expect(stepName({ id: 'x', kind: 'ai', task: 't2' })).toBe('t2')
    expect(stepName({ id: 'x', kind: 'code', run: '表裡沒有' })).toBe('x')
    expect(stepName({ id: 'x', kind: 'code', run: 'constructor' })).toBe('x')
  })

  it('每一種原因都是一句白話，沒有英文的分類代號', () => {
    const say = (kind?: string) => fallbackNotice('算回報', { id: 'reward', ...(kind ? { error: { kind, message: 'raw', details: [] } as never } : {}) })
    for (const kind of [undefined, 'code', 'timeout', 'network', 'format', 'validation', 'refusal', 'rate_limit', 'overloaded', 'auth', 'bad_request']) {
      const n = say(kind)
      expect(n.path).toBe('chain.reward')
      expect(n.notice, String(kind)).toMatch(/^「算回報」.+，這一步照規則處理。$/)
      expect(n.notice, String(kind)).not.toMatch(/[A-Za-z]{3,}/)
    }
    expect(say().notice).toContain('程式錯誤')
  })

  it('算回報一直斷線：自動照規則算，結果照樣套用，日誌那一條帶提醒', async () => {
    const { game } = makeGame({ ai: { ai: 1, retry: { '*': 1 } }, fake: { byTask: { reward: [{ networkError: 'ECONNRESET' }, { breakAfter: 3, json: { items: [] } }] } } })
    const r = await game.act(free())
    expect(r.status).toBe('applied')
    expect(r.run.step('reward')).toMatchObject({ status: 'fallback', error: { kind: 'network' } })
    expect((r.reports[0] as Report).clamps?.map((c) => c.path)).toContain('chain.reward')
    await game.textIdle()
  })
})

// =================================================================================================================================
describe('PROMPTS 2.8：每一步存的輸入（給 AI 工坊試跑）', () => {
  it('輸入是陣列、是 null 也存得下；複製不了的不存，鏈照跑', async () => {
    const loop: Record<string, unknown> = {}
    loop.self = loop
    const inputs: unknown[] = [[1, 2], null, { loop }]
    let i = 0
    const { run } = rig([{ id: 'a', kind: 'ai', task: 'echo' }, { id: 'b', kind: 'ai', task: 'echo', needs: ['a'] }, { id: 'c', kind: 'ai', task: 'echo', needs: ['b'] }], {
      script: [{ json: { v: 1 } }, { json: { v: 1 } }, { json: { v: 1 } }], def: { aiInput: (_s: StepTemplate, _c: ChainCtx) => inputs[i++] },
    })
    expect(await run.run()).toBe('applied')
    const got = Object.fromEntries(run.stepInputs().map((s) => [s.step, s.input]))
    expect(got.a).toEqual([1, 2])
    expect(got.b).toBeNull()
    expect('c' in got).toBe(false)
  })
})

// =================================================================================================================================
describe('AI_TASKS 5.3、2.4「寫正文被重試」：重寫時把上一次哪裡沒做到帶進請求', () => {
  it('漏寫的那幾行、沒過格式檢查的原因都在 <previous_error>；上一次的正文不在', async () => {
    const beg: Feature = { id: 's2_beg', install: (k) => k.actions.register({ id: 'beg', owner: 's2_beg', name: '乞討', attr: 'charm', skill: 'perform', dc: 'easy', minutes: 60, maxMinutes: 120, reportKind: 'action' }) }
    const { game, fake } = makeGame({ features: [beg], ai: { ai: 1, retry: { '*': 0 } }, fake: { byTask: {
      reward: [{ json: { items: [{ kind: 'cash', amount: 5, from: { source: 'degree' } }] } }],
      narrate: [{ text: '他擲出 1d20，DC 15，過了。\n<covered></covered>' }, { text: '雨停了。\n<covered>1</covered>' }],
    } } })
    const r = await game.act({ kind: 'beg', text: '求他給點錢' })
    await game.textIdle()
    expect(r.run.retryText()).toBe(true)
    await vi.waitFor(() => expect(fake!.requestsFor('narrate')).toHaveLength(2))
    const notes = sectionOf(fake!.requestsFor('narrate')[1]!, 'previous_error')!
    expect(notes).toContain('正文沒有寫到 <results> 的第 1 行')
    expect(notes).toContain('上一次的正文沒過格式檢查')
    expect(notes).not.toContain('1d20')
    await vi.waitFor(() => expect(r.run.textStatus).toBe('done'))
  })

  it('關掉 AI 之後按重寫：不送請求', async () => {
    const { game, fake } = makeGame({ ai: { ai: 1, retry: { '*': 0 } }, fake: { byTask: { narrate: [{ networkError: 'x' }] } } })
    const id = (await game.act(free())).reports[0]!.id
    await game.textIdle()
    game.setAiSettings({ ai: 0 })
    const why = game.rewriteText(id)
    await game.textIdle()
    expect([typeof why, fake!.requestsFor('narrate').length]).toEqual(['string', 1])
  })
})
