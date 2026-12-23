// 白箱 S2（dev/work/long-run-2026-12-23.md 第二節）：shell/ai/freeAction.ts 與 compose.ts。
// 自由行動的每一個任務收到壞格式、空白、別的功能回錯形狀時怎麼辦；組請求時設定與提示詞組缺東西的退路。
// 規格：AI_TASKS 2.5、3.1、4.1 節；PROMPTS 2.6、3.1、4、5.3、5.4 節；dev/adr/0027、0029。
// 全部用假的服務商，不送真的請求。測出來的錯在 S2-bugs.whitebox.test.ts。

import { describe, expect, it } from 'vitest'
import type { ActionInput, ActionKindDef, ActionPending, AiRequest, ChainCtx, Effect, Feature, StepTemplate, TaskPromptSpec } from '../../src'
import { FakeProvider, fallbackJudgment, freeActionChain, prepareAction, sectionOf, splitCovered } from '../../src'
import { composePrompt, effectiveStyles, requestMessages } from '../../src/shell/ai/compose'
import type { PromptDefaults } from '../../src/shell/ai/promptset'
import { EMPTY_PROMPT_DEFAULTS, blankPromptset } from '../../src/shell/ai/promptset'
import type { FakeReply, FakeScriptEntry } from '../../src/shell/ai/fakeProvider'
import { goodReply } from '../../src/shell/ai/fakeProvider'
import {
  NOT_BOUGHT_LINE, UNCHECKED_NUMBERS, narrateWho, placesSaid, proseFields, relateCastAnswers, relateCheck, rewardWithoutAffinity, rulesReward, settledOutcomes,
} from '../../src/shell/ai/freeAction'
import { makeGame, stateHash } from '../../src/testkit'

const free = (text = '我抬頭看那塊霓虹招牌') => ({ kind: 'free', text })
const JUNK: unknown[] = [null, true, 0, -1, 1e308, '', ' ', '字', [], {}, [null], [[]], { items: null }, 'x'.repeat(3_000)]

/** 測試用的行動：乞討（成功有現金的參考範圍）。 */
const beg = (over: Partial<ActionKindDef> = {}): Feature => ({
  id: 's2_beg', install: (k) => k.actions.register({
    id: 'beg', owner: 's2_beg', name: '乞討', attr: 'charm', skill: 'perform', dc: 'easy', minutes: 60, maxMinutes: 120, reportKind: 'action',
    hint: () => [{ kind: 'cash', amount: 20 }], ...over,
  }),
})
const pendingOf = (t: ReturnType<typeof makeGame>, input: ActionInput = { kind: 'beg', text: '求他給點錢' }): ActionPending => prepareAction(t.game.k, t.game.state, input)

// =================================================================================================================================
describe('不變式 4426：AI_TASKS 2.5、第 1 節第 5 條：AI 交什麼壞東西都不會丟例外、不會改壞狀態', () => {
  const runs = async (task: 'judge' | 'reward', replies: FakeReply[]) => {
    for (const reply of replies) {
      const { game } = makeGame({ features: [beg()], ai: { ai: 1, narrate: 0, retry: { '*': 0 } }, fake: { byTask: { [task]: [reply] } } })
      const before = stateHash(game.state)
      const r = await game.act({ kind: 'beg', text: '求他給點錢' })
      const label = JSON.stringify(reply).slice(0, 120)
      const step = r.run.step(task)
      if (r.status === 'paused') {
        expect(task, label).toBe('judge')
        expect(step.error?.kind, label).toMatch(/^(format|validation)$/)
        expect(stateHash(game.state), label).toBe(before)
      } else {
        expect(r.status, label).toBe('applied')
        if (step.status === 'fallback') expect(step.error?.kind, label).toMatch(/^(format|validation)$/)
        expect(Number.isFinite(game.state.money.cash), label).toBe(true)
      }
    }
  }

  it('判定的每一欄換成亂資料', async () => {
    await runs('judge', [...JUNK.map((json) => ({ json })), ...['degree', 'attr', 'skill', 'dc', 'reason', 'twist', 'minutes', 'new_person'].flatMap((f) => JUNK.map((v) => ({ json: { degree: 'success', dc: 10, reason: '看骰子。', twist: '', minutes: 60, [f]: v } })))])
  })

  it('算回報的每一筆、每一欄換成亂資料', async () => {
    const fields = ['kind', 'amount', 'id', 'key', 'qty', 'from', 'asked', 'at', 'block', 'text']
    await runs('reward', [...JUNK.map((items) => ({ json: { items } })), ...JUNK.map((it) => ({ json: { items: [it] } })), ...fields.flatMap((f) => JUNK.map((v) => ({ json: { items: [{ kind: 'cash', amount: 5, from: { source: 'degree' }, [f]: v }] } })))])
  })

  it('算回報：引用的字對不上：講得出是哪一筆哪一欄，最後照規則算；來源不認得的當成照成功程度給', async () => {
    const { game } = makeGame({ features: [beg()], ai: { ai: 1, narrate: 0, retry: { '*': 0 } }, fake: { byTask: { reward: [{ json: { items: [
      { kind: 'cash', amount: 1, from: { source: '天上掉下來的' } }, { kind: 'cash', amount: 1, from: { source: 'player', quote: '從來沒說過的一段話' } }, { kind: 'cash', amount: 1, from: { source: 'judgment', quote: 5 } },
    ] } }] } } })
    const step = (await game.act({ kind: 'beg', text: '求他給點錢' })).run.step('reward')
    expect(step.status).toBe('fallback')
    const all = step.error!.details.join('\n')
    expect(all).not.toContain('reward.items[0]')
    expect(all).toContain('reward.items[1].from.quote')
    expect(all).toContain('reward.items[2].from.quote')
  })
})

// =================================================================================================================================
describe('AI_TASKS 3.1、4.1（0i8）：買東西失敗，AI 交的付款不算', () => {
  it('判定失敗、玩家的話在買東西、沒拿到東西：錢不動，結果第一行寫沒買成；成功時照付', async () => {
    const seen = new Set<boolean>()
    for (let seed = 1; seed <= 12; seed++) {
      const { game, fake } = makeGame({ seed, features: [beg({ hint: undefined })], patch: { money: { cred: 0, cash: 100 } as never }, fake: { byTask: { reward: [{ json: { items: [{ kind: 'cash', amount: -30, from: { source: 'degree' } }] } }] } } })
      const r = await game.act({ kind: 'beg', text: '跟他買一包菸' })
      const failed = ['fail', 'fumble'].includes(r.reports[0]!.outcome.result)
      seen.add(failed)
      await game.textIdle()
      expect(sectionOf(fake!.requestsFor('narrate')[0]!, 'results')!.startsWith(`1. ${NOT_BOUGHT_LINE}`), `seed ${seed}`).toBe(failed)
      expect(game.state.money.cash, `seed ${seed}`).toBe(failed ? 100 : 70)
    }
    expect(seen).toEqual(new Set([true, false]))
  })
})

// =================================================================================================================================
describe('AI_TASKS 4.1：不用 AI 的算回報', () => {
  it('規則表自己給的效果套不上去（付不出來、不認得的種類）：退成什麼都不給，不丟例外', () => {
    for (const bad of [[{ kind: '沒有這種' }], [{ kind: 'cash', amount: -99_999 }]] as Effect[][]) {
      const t = makeGame({ features: [beg({ fallback: () => bad })] })
      const pending = pendingOf(t)
      const r = rulesReward(t.game.k, { state: t.game.state, pending, judgment: fallbackJudgment(pending), hint: [] })
      expect([r.changes, r.lines, r.errors], JSON.stringify(bad)).toEqual([[], [], []])
    }
  })

  it('規則表定的行動：給判定看的 <outcomes> 只列套得上的那幾種程度；規則表丟例外、不是這種行動是空的', () => {
    const of = (over: Partial<ActionKindDef>) => { const t = makeGame({ features: [beg(over)] }); return settledOutcomes(t.game.k, t.game.state, pendingOf(t)) }
    expect(of({})).toEqual([])
    expect(of({ rewardByRules: true, fallback: () => { throw new Error('壞了') } })).toEqual([])
    const lines = of({ rewardByRules: true, fallback: ({ degree }: { degree: string }) => (degree === 'success' ? [{ kind: 'cash', amount: 5 }] : degree === 'fail' ? [{ kind: '沒有這種' }] : []) } as never)
    expect(lines).toHaveLength(1)
    expect(lines[0]).toContain('現金 5')
  })
})

// =================================================================================================================================
describe('PROMPTS 5.4、dev/adr/0027 第四節：算關係的格式', () => {
  const t = makeGame()
  const input = { cast: [{ id: 'n1', name: '阿蓮' }], report: {}, state: t.game.state } as never
  const errs = (item: unknown, inp: unknown = input): string[] => { const r = relateCheck(t.game.k, { items: [item] }, inp as never); return r.ok ? [] : r.errors }

  it('每一欄的壞寫法各一句，寫明是哪一筆哪一欄', () => {
    expect(relateCheck(t.game.k, null, input)).toEqual({ ok: false, errors: ['items：要是一個陣列'] })
    expect(errs('x')).toEqual(['items[0]：要是一個物件'])
    expect(errs({ id: 'n1', 多的: 1 })[0]).toContain('items[0].多的：沒有這個欄位')
    expect(errs({ id: '不在場' })[0]).toContain('要是 <cast> 裡的人（n1）')
    expect(errs({ id: 'n1' }, { cast: [], report: {} })[0]).toContain('（沒有）')
    expect(errs({ id: 'n1', amount: 1.5 })).toEqual(['items[0].amount：要是整數'])
    for (const tag of [5, '', ' ']) expect(errs({ id: 'n1', tag })).toEqual(['items[0].tag：要是關係標籤的 id'])
    for (const memory of [5, '', ' ']) expect(errs({ id: 'n1', memory })).toEqual(['items[0].memory：要是一句話'])
    expect(errs({ id: 'n1', memory: '字'.repeat(121) })[0]).toContain('121 字，超過 120 字')
    const dup = relateCheck(t.game.k, { items: [{ id: 'n1' }, { id: 'n1' }] }, input)
    expect(dup.ok ? [] : dup.errors).toEqual(['items[1].id：n1 重複了，一個人只寫一筆'])
  })

  it('這一局沒有裝那個功能：那一欄不收，講得出原因', () => {
    expect(errs({ id: 'n1', amount: 3, tag: 'friend', memory: '一起看過招牌。' })).toEqual(['items[0].amount：這一局沒有親密度', 'items[0].tag：這一局沒有關係標籤', 'items[0].memory：這一局沒有共同記憶'])
  })

  it('沒有狀態（試跑的樣本）只驗格式；空的 items 可以', () => {
    expect(relateCheck(t.game.k, { items: [{ id: 'n1', amount: 0 }] }, { cast: [{ id: 'n1', name: '阿蓮' }], report: {} } as never)).toEqual({ ok: true, value: { changes: [], lines: [] }, clamps: [] })
    expect(relateCheck(t.game.k, { items: [] }, input)).toMatchObject({ ok: true, value: { changes: [], lines: [] } })
  })
})

// =================================================================================================================================
describe('不變式 4427：dev/adr/0029 第二節、0027 第五節：別的功能的掛點回答', () => {
  const cast = (answer: unknown): Feature => ({ id: 's2_cast', install: (k) => k.hooks.on('relate.cast', 's2_cast', () => answer as never) })

  it('relate.cast：沒有回答的略過；回的不是一串字串就丟錯、點名是誰', () => {
    const ask = (...answers: unknown[]) => { const { game } = makeGame({ features: [cast(answers[0])] }); return relateCastAnswers(game.k, { state: game.state, action: 'free', input: free() } as never) }
    expect(ask(undefined)).toEqual([])
    expect(ask(null)).toEqual([])
    expect(ask(['n1', 'n2'])).toEqual(['n1', 'n2'])
    for (const bad of ['n1', [1], [''], {}]) expect(() => ask(bad)).toThrow('relate.cast（s2_cast）回的格式不對')
  })

  it('action.new_person：判定說有新的人、回答是空的：沒有新的人，照常結算；回答的格式不對就點名丟錯、狀態不變', async () => {
    const run = (answer: unknown) => {
      const f: Feature = { id: 's2_person', install: (k) => k.hooks.on('action.new_person', 's2_person', () => answer as never) }
      const t = makeGame({ features: [f], fake: { byTask: { judge: [(req: AiRequest) => ({ json: { ...(goodReply(req).json as object), new_person: true } })] } } })
      return { game: t.game, before: stateHash(t.game.state), act: t.game.act(free('找人問路')) }
    }
    for (const none of [undefined, null]) {
      const t = run(none)
      const r = await t.act
      expect(r.status).toBe('applied')
      expect(r.run.step('person')).toMatchObject({ status: 'done', result: null })
      await t.game.textIdle()
    }
    for (const bad of [{}, { actor: '', changes: [] }, { actor: 'n', changes: [], lines: [1] }, { actor: 'n', changes: [], forms: [{ form: 'x' }] }]) {
      const t = run(bad)
      await expect(t.act, JSON.stringify(bad)).rejects.toThrow('action.new_person（s2_person）回的格式不對')
      expect(stateHash(t.game.state)).toBe(t.before)
      expect(t.game.judgeBlock()).toBeNull()
    }
  })

  it('這條鏈不認得的任務：組輸入時丟錯點名；沒列在表裡的任務預設是開著的', () => {
    const { game } = makeGame({ features: [beg()] })
    const def = freeActionChain()
    const ctx = { k: game.k, state: game.state, settings: game.settings, input: free(), draft: { roll: pendingOf({ game } as never), judge: { judgment: {} } }, rerolls: {}, chainId: 'c', records: {} } as unknown as ChainCtx
    const step: StepTemplate = { id: 'x', kind: 'ai', task: '別的' }
    expect(() => def.aiInput(step, ctx)).toThrow('自由行動的鏈不認得 別的 這個任務')
    expect(def.aiEnabled!(step, ctx)).toBe(true)
  })
})

// =================================================================================================================================
describe('AI_TASKS 4.1「正文的硬規則」、PROMPTS 5.3：正文收回來之後', () => {
  it('<covered> 的各種寫法：後面還有字、沒有閉合、寫在最前面、沒有編號', () => {
    expect(splitCovered('雨停了。\n<covered>1,2</covered>\n他走了。')).toEqual({ text: '雨停了。\n他走了。', covered: [1, 2] })
    expect(splitCovered('雨停了。\n<covered>1,2\n他走了。')).toEqual({ text: '雨停了。\n他走了。', covered: [1, 2] })
    expect(splitCovered('雨停了。\n<covered>無</covered>\n他走了。')).toEqual({ text: '雨停了。\n他走了。', covered: [] })
    expect(splitCovered('<covered>1</covered>\n雨停了。')).toEqual({ text: '1\n雨停了。', covered: null })
    expect(splitCovered('雨停了。</covered>')).toEqual({ text: '雨停了。', covered: null })
  })

  it('寫回報告的欄位：沒有正文是空的；漏寫的行、沒過檢查的原因有才帶', () => {
    expect(proseFields(undefined)).toEqual({})
    expect(proseFields({ text: '', uncovered: [1] })).toEqual({})
    expect(proseFields({ text: '字', uncovered: [], unchecked: [] })).toEqual({ text: '字' })
    expect(proseFields({ text: '字', uncovered: [2], unchecked: ['x'] })).toEqual({ text: '字', uncovered: [2], unchecked: ['x'] })
  })

  it('正文沒過硬規則而照用、接著潤色逾時：正文照留，「沒過檢查」的記號沒有掉（EP (c)）', async () => {
    const bad: FakeScriptEntry = { text: '他擲出 1d20，DC 15，過了。\n<covered></covered>' }
    const { game } = makeGame({ idleTimeoutMs: 30, ai: { ai: 1, polish: { free: 1 }, retry: { '*': 0 } }, fake: { byTask: { narrate: [bad], polish: [{ hang: true }] } } })
    await game.act(free())
    await game.textIdle()
    expect(game.state.reports.at(-1)!.narration).toMatchObject({ text: '他擲出 1d20，DC 15，過了。', unchecked: expect.arrayContaining([UNCHECKED_NUMBERS]) })
  })

  it('潤色成功：用潤色的；潤色只交空白時照用寫好的', async () => {
    for (const [reply, want] of [[{ text: '雨歇了。\n<covered></covered>' }, '雨歇了。'], [{ text: '  ' }, '雨停了。']] as const) {
      const { game } = makeGame({ ai: { ai: 1, polish: { free: 1 }, retry: { '*': 0 } }, fake: { byTask: { narrate: [{ text: '雨停了。\n<covered></covered>' }], polish: [reply] } } })
      await game.act(free())
      await game.textIdle()
      expect(game.state.reports.at(-1)!.narration?.text).toBe(want)
    }
  })

  it('報告裡寫錯的人（不是物件、沒有 id、重複）略過，不丟例外', () => {
    expect(narrateWho({ report: null as never })).toEqual([])
    expect(narrateWho({ report: { target: { id: 'a' }, people: [null, 'b', { id: '' }, { id: 'a' }, { id: 'c' }] } as never })).toEqual(['a', 'c'])
  })

  it('玩家的話提到的地方：沒有話、沒有位置、這一局沒有街區的資料：空的', () => {
    const { game } = makeGame()
    expect(placesSaid(game.k, game.state, undefined)).toEqual([])
    expect(placesSaid(game.k, { ...game.state, location: undefined } as never, '去市場')).toEqual([])
    expect(placesSaid(game.k, { ...game.state, location: { district: 'x' } } as never, '去市場')).toEqual([])
  })

  it('要拿掉的親密度在結果裡找不到同一筆：整筆留著，不拆壞一半（dev/adr/0088）', () => {
    const { game } = makeGame()
    const reward = { effects: [{ kind: 'affinity', key: 'n1', amount: 2 }], changes: [], lines: [], clamps: [], errors: [] } as never
    expect(rewardWithoutAffinity(game.k, game.state, reward, new Set())).toBe(reward)
    expect(rewardWithoutAffinity(game.k, game.state, reward, new Set(['別人']))).toBe(reward)
    expect(rewardWithoutAffinity(game.k, game.state, reward, new Set(['n1']))).toBe(reward)
  })
})

// =================================================================================================================================
describe('PROMPTS 3.1、2.6：組請求時缺東西的退路（compose.ts）', () => {
  const spec = (over: Partial<TaskPromptSpec> = {}): TaskPromptSpec => ({ sections: [{ id: 'role', text: '程式的角色' }, { id: 'extra', text: '有條件的段落', when: 'x', stable: true }, { id: 'other', text: '反過來的段落', unless: 'x', stable: true }], hard: [], output: '', ...over })
  const compose = (env: Parameters<typeof composePrompt>[0], p: Partial<Parameters<typeof composePrompt>[2]> = {}, o = { adult: false }, s = spec()) => composePrompt(env, { id: 't', prompt: s }, { sections: [['q', '問題']], ...p }, o)
  const defaultsOf = (over: Partial<PromptDefaults>): PromptDefaults => ({ ...EMPTY_PROMPT_DEFAULTS, ...over })

  it('沒有預設資料、提示詞組、狀態：照程式的退路文字送；沒宣告的任務也一定有 H5', () => {
    const c = compose(undefined)
    expect(c.system).toContain('程式的角色')
    expect(c.system).toMatch(/^H5 /m)
    const bare = composePrompt(undefined, { id: 't' }, { sections: [['q', '問題']] }, { adult: false })
    expect(bare.system).toMatch(/^H5 /)
    expect(requestMessages(bare)).toEqual([{ role: 'user', content: expect.stringContaining('問題') }])
  })

  it('條件段落照 on 送或不送，兩段互斥', () => {
    expect([compose(undefined).system.includes('有條件的段落'), compose(undefined).system.includes('反過來的段落')]).toEqual([false, true])
    expect([compose(undefined, { on: ['x'] }).system.includes('有條件的段落'), compose(undefined, { on: ['x'] }).system.includes('反過來的段落')]).toEqual([true, false])
  })

  it('文風：提示詞組自己加的缺名字、缺套用範圍時有退路；沒有字的略過；對到預設的蓋過寫了的欄位', () => {
    const d = defaultsOf({ styles: [{ id: 'a', name: '甲', text: '甲文', on: true, applies: ['narrate'] }, { id: 'b', name: '乙', text: '乙文', on: true, applies: ['narrate'] }] })
    const set = { ...blankPromptset('測試'), styles: [{ id: 'new', text: '新文', adult: true }, { id: 'empty', text: '' }, { id: 'none' }, { id: 'b', on: false }] }
    expect(effectiveStyles(d, set)).toEqual([
      { id: 'new', name: 'new', text: '新文', on: true, applies: [], adult: true, builtin: false },
      { id: 'b', name: '乙', text: '乙文', on: false, applies: ['narrate'], builtin: true },
      { id: 'a', name: '甲', text: '甲文', on: true, applies: ['narrate'], builtin: true },
    ])
    expect(effectiveStyles(d, null).map((s) => s.id)).toEqual(['a', 'b'])
  })

  it('玩家在提示詞組改了城市、共用區塊、場景說明句、成人區塊：用玩家的，來源標 promptset；清成空白就不送那一段', () => {
    const defaults = defaultsOf({ shared: { city: 'D城', extra: 'D共用', adult_scene: 'D成人', scene_note: 'D說明' }, tasks: { t: { sections: {}, hard: {}, shared: ['city', 'extra'], lore: { on: true } } } as never })
    const s = spec({ adult: ['adult_scene'] })
    const mine = { ...blankPromptset('測試'), shared: { city: 'P城', extra: 'P共用', adult_scene: 'P成人', scene_note: 'P說明' } }
    const ids = ['city', 'shared.extra', 'adult.adult_scene', 'scene_note']
    const got = (promptset: typeof mine | null) => { const c = compose({ defaults, promptset }, {}, { adult: true }, s); return ids.map((id) => { const b = c.blocks.find((x) => x.id === id); return b ? `${b.source}:${b.text.replace(/<[^>]+>|\n/g, '')}` : null }) }
    expect(got(null)).toEqual(['defaults:D城', 'defaults:D共用', 'defaults:D成人', 'defaults:D說明'])
    expect(got(mine)).toEqual(['promptset:P城', 'promptset:P共用', 'promptset:P成人', 'promptset:P說明'])
    expect(got({ ...mine, shared: { city: ' ', extra: '', adult_scene: '', scene_note: '' } })).toEqual([null, null, null, 'defaults:D說明'])
  })

  it('自訂的一段：只在成人路由送的、指定任務的、關著的，各照自己的條件', () => {
    const c = (id: string, over: object) => ({ id, name: id, text: `C_${id}`, on: true, position: 'system', tasks: [], ...over })
    const promptset = { ...blankPromptset('測試'), custom: [c('all', {}), c('off', { on: false }), c('mine', { tasks: ['t'] }), c('other', { tasks: ['別的'] }), c('adult', { adult: true }), c('end', { position: 'end' }), c('adultend', { position: 'end', adult: true })] } as never
    const text = (adult: boolean) => { const x = compose({ promptset }, {}, { adult }); return x.system + requestMessages(x).map((m) => m.content).join('\n') }
    const has = (s: string) => ['all', 'off', 'mine', 'other', 'adult', 'end', 'adultend'].filter((id) => new RegExp(`C_${id}\\b`).test(s))
    expect(has(text(false))).toEqual(['all', 'mine', 'end'])
    expect(has(text(true))).toEqual(['all', 'mine', 'adult', 'end', 'adultend'])
  })

  it('匯入的酒館預設：條目沒有角色時當 user；連著同一個角色的合成一則；場景層接在最後一則 user 前面、沒有 user 就不送', () => {
    const base = compose(undefined)
    const st = (before: object[], extra: object = {}) => ({ ...base, st: { name: 'x', system: [], before, ...extra } }) as never
    const msgs = requestMessages(st([{ text: '甲' }, { text: '乙', role: 'assistant' }, { text: '丙', role: 'assistant' }], { prefill: '好的' }), [], { prefill: true })
    expect(msgs.map((m) => m.role)).toEqual(['user', 'assistant', 'user', 'assistant'])
    expect(msgs[1]!.content).toBe('乙\n\n丙')
    expect(msgs.at(-1)!.content).toBe('好的')
    const scene = { ...(st([{ text: '乙', role: 'assistant' }]) as object), scene: { slot: 's', sticky: false, blocks: [{ text: '場景層' }], rebuilt: false, next: null } } as never
    const out = requestMessages(scene)
    expect(out.at(-1)!.role).toBe('user')
    expect(out.at(-1)!.content.startsWith('場景層')).toBe(true)
  })

  it('內容篩選的狀態壞掉（不是陣列、混了別的型別）：當沒有關，不丟例外；世界書回的壞條目丟掉', async () => {
    for (const contentOff of ['x', null, [5, null]]) {
      const lore: Feature = { id: 's2_lore', install: (k) => k.hooks.on('ai.lore', 's2_lore', () => [null, { id: 'a' }, { id: 'b', name: 'b', text: 'b', status: '不認得' }] as never) }
      const fake = new FakeProvider()
      const { game } = makeGame({ features: [lore], fake, patch: { rules: { contentOff } as never } })
      expect((await game.act(free())).status).toBe('applied')
      await game.textIdle()
      expect(game.state.reports.at(-1)!.narration?.text).toBeTruthy()
    }
  })
})
