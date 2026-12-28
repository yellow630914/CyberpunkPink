// M7-engine-followups 的驗收，外殼那一半（dev/work/M7-engine-followups.md 第 1、6、7、8、9、10 項；dev/adr/0024「實作補記：M7-engine-followups」）。
// 不變式 1469（prompt_review 正式登記、GamePrompts.run）、1474（previewWorld）、1475（newGame 帶 packs）、1476（酒館巨集原樣留著）、
// 1477（ChainRegistry.list）、1478（任務、文字槽、判讀的名字與分組）。studio 那一半在 tests/studio/M7-engine-followups.test.ts。
// 內容用測試自帶的最小假資料（同 M7-core-pack 的四個種類）；名字與分組的那一條用整組功能與 CORE_PACK。不做詞表檢查：只驗結構。

import { describe, expect, it } from 'vitest'
import type { ContentPack, Feature, Kernel, ReportDraft, TaskDef } from '../../src'
import {
  ContentError, FakeProvider, Game, REVIEW_CHAIN, ST_MACROS, TASK_GROUPS, TASK_GROUP_NAMES, TOOL_CHAIN, fillVars, goodReply, isStMacro, previewWorld,
  promptVarsView, promptsCtx, runPromptReview, sanitizePromptset, unknownVars, varsIn,
} from '../../src'
import { reviewBlocksText } from '../../src/shell/ai/promptReview'
import { allFeatures } from '../../src/features'
import { makeGame, makePack, stateHash } from '../../src/testkit'
import { CORE_PACK } from '../../data'
import { PROMPT_DEFAULTS } from '../../data/prompts'

type Rec = Record<string, unknown>
const OWNER = 'followups_test'
const text = (v: unknown): boolean => typeof v === 'string' && v.trim().length > 0

/** 四個內容種類：物品、人物、在 ready 才查人物的委託（boom 是一句歸屬不了的錯）。 */
const KINDS: Feature = {
  id: OWNER,
  install(k) {
    k.content.defineKind({ kind: 't_item', owner: OWNER, validate: (e) => (text(e.name) ? [] : ['name 要是不空的文字']) })
    k.content.defineKind({ kind: 't_char', owner: OWNER, validate: (e) => (text(e.name) ? [] : ['name 要是不空的文字']) })
    k.content.defineKind({ kind: 't_job', owner: OWNER, overridable: true, validate: (e) => (text(e.npc) ? [] : ['npc 要是人物的 id']) })
  },
  ready(k) {
    const p: string[] = []
    for (const job of k.content.list<{ id: string; npc: string }>('t_job')) if (!k.content.has('t_char', job.npc)) p.push(`t_job/${job.id}：npc ${job.npc} 不存在`)
    if (p.length) throw new ContentError(p)
  },
  warnings: (k) => k.content.list('t_item').filter((e) => e.name === '可疑').map((e) => `t_item/${e.id}：名字可疑`),
}
const base = (): ContentPack => ({ id: 'core', content: { t_item: [{ id: 'it_a', name: '甲' }], t_char: [{ id: 'c_base', name: '基' }], t_job: [{ id: 'j_base', npc: 'c_base' }] } })
const p = (id: string, content: Rec = {}, extra: Rec = {}) => makePack('player', content as Record<string, unknown[]>, { id, ...extra })
const game = (packs: unknown[] = []): Game => new Game({ features: [KINDS], content: [base()], packs })
const noop: ReportDraft = { kind: 'system', action: 'test.noop', location: {}, party: [], timeline: [], changes: [], outcome: { result: 'ok', summary: '測試。' } }

const reviewInput = () => ({ blocks: [{ id: 'tasks.narrate.rules.role', label: '寫正文／角色', mine: '我改過的角色說明', default: '預設的角色說明' }], hard: [{ id: 'H1', text: '結果不改。' }], hardOff: [] })

// =================================================================================================================================
describe('不變式 1469：prompt_review 正式登記；GamePrompts.run 用自己的 meta.chain', () => {
  it('Game 換 kernel 時登記（建構、換包、開新局帶 packs 都有）；預設資料有它；假的服務商有合格的回應', () => {
    const { game } = makeGame({ fake: true, promptDefaults: PROMPT_DEFAULTS })
    expect(game.tasks.get('prompt_review')).toMatchObject({ id: 'prompt_review', size: 'M', output: 'json', onExhausted: 'fallback' })
    expect(game.prompts.defaults.tasks.prompt_review!.sections.role).toBeTruthy()
    expect(PROMPT_DEFAULTS.tasks.some((t) => (t as { task?: string }).task === 'prompt_review')).toBe(true)
    const g = game
    expect(g.setPacks([])).toBeNull()
    expect(g.tasks.get('prompt_review')).toBeDefined()
    const reply = goodReply({ task: 'prompt_review', system: '', messages: [{ role: 'user', content: `<blocks>\n${reviewBlocksText([{ id: 'a.b', label: '甲', mine: '我的', default: '預設' }])}\n</blocks>` }], meta: { attempt: 1 } } as never)
    expect(reply.json).toMatchObject({ suggestions: [{ block: 'a.b', kind: 'vague' }] })
    const none = goodReply({ task: 'prompt_review', system: '', messages: [{ role: 'user', content: '<blocks>\n（沒有）\n</blocks>' }], meta: { attempt: 1 } } as never)
    expect(none.json).toEqual({ suggestions: [] })
  })

  it('run：真的跑（驗證照舊）、不套用；meta.chain 預設是 tool，給 chain 就用給的；runPromptReview 是 review、不是 trial', async () => {
    const fake = new FakeProvider()
    const { game } = makeGame({ fake, promptDefaults: PROMPT_DEFAULTS })
    const before = JSON.stringify(game.state)
    const steps = game.undo.size
    const out = await game.prompts.run('prompt_review', reviewInput())
    expect(out.status).toBe('done')
    expect(out.value).toMatchObject({ suggestions: [{ block: 'tasks.narrate.rules.role', kind: 'vague' }] })
    expect(fake.requests.at(-1)!.meta.chain).toBe(TOOL_CHAIN)
    expect(TOOL_CHAIN).toBe('tool')
    await game.prompts.run('prompt_review', reviewInput(), { chain: REVIEW_CHAIN })
    expect(fake.requests.at(-1)!.meta.chain).toBe('review')
    expect(fake.requests.at(-1)!.meta.step).toBe('prompt_review')
    // 請 AI 看一下要有玩家改過的塊（沒有就是 empty、不送）
    game.prompts.use({ format: 'cpp-promptset', name: 'mine', tasks: { narrate: { rules: { diff: [{ at: 'role', replace: '我改過的角色說明' }] } } } })
    const r = await runPromptReview(game)
    expect(r.status).toBe('done')
    expect(fake.requests.at(-1)!.meta.chain).toBe(REVIEW_CHAIN)
    expect(fake.requests.some((q) => q.meta.chain === 'trial')).toBe(false)
    expect(JSON.stringify(game.state)).toBe(before)
    expect(game.undo.size).toBe(steps)
    // trial 照舊是 trial
    await game.prompts.trial('prompt_review', reviewInput())
    expect(fake.requests.at(-1)!.meta.chain).toBe('trial')
  })
})

// =================================================================================================================================
describe('不變式 1474：previewWorld（不建 Game 試載入一組世界包）', () => {
  it('和用同一組包建的 Game 的載入報告、套上的包一模一樣；玩家的包怎麼錯都不丟；內建的包錯了照舊丟 ContentError', () => {
    const packs = [p('pa', { t_item: [{ id: 'it_sus', name: '可疑' }, { id: 'it_bad', name: '' }] }, { version: 2 }), p('pb', { t_job: [{ id: 'j_x', npc: 'nobody' }] }), 'garbage', { format: 'cpp-worldpack' }]
    const pv = previewWorld(packs, { features: [KINDS], content: [base()] })
    const g = game(packs)
    expect(pv.report).toEqual(g.loadReport)
    expect(pv.applied).toEqual(g.packs)
    expect(pv.report.warnings).toEqual([{ msg: 't_item/it_sus：名字可疑', kind: 't_item', id: 'it_sus', pack: 'pa' }])
    expect(pv.report.packs.find((r) => r.id === 'pa')!.excluded.map((x) => x.id)).toEqual(['it_bad'])
    expect(pv.report.save).toBeUndefined()
    // saved：讀檔前先比對存檔記的包
    const cmp = previewWorld(packs, { features: [KINDS], content: [base()], saved: [{ id: 'pa', version: 1 }, { id: 'gone', version: 3 }] })
    expect(cmp.report.save).toEqual({ missing: [{ id: 'gone', version: 3 }], changed: [{ id: 'pa', from: 1, to: 2 }] })
    // 同一組包同一個答案
    expect(previewWorld(packs, { features: [KINDS], content: [base()] })).toEqual(pv)
    expect(() => previewWorld([], { features: [KINDS], content: [{ id: 'core', content: { t_job: [{ id: 'j', npc: 'nobody' }] } }] })).toThrow(ContentError)
  })

  it('不動任何一局：旁邊進行中的局的 kernel、狀態、載入報告都不變', () => {
    const g = game([p('p1', { t_item: [{ id: 'it_one', name: '一' }] })])
    g.newGame({ seed: 5 })
    const before = { k: g.k, hash: stateHash(g.state), report: JSON.stringify(g.loadReport) }
    previewWorld([p('p2', { t_item: [{ id: 'it_two', name: '二' }] })], { features: [KINDS], content: [base()] })
    expect(g.k).toBe(before.k)
    expect(stateHash(g.state)).toBe(before.hash)
    expect(JSON.stringify(g.loadReport)).toBe(before.report)
  })
})

// =================================================================================================================================
describe('不變式 1475：newGame 帶 packs（建角檢查過了才換 kernel；不過時進行中的局完全不動）', () => {
  it('setup 拿到新的 kernel（這段期間 game.k 也是它）；成功才換上 kernel、載入報告、套上的包；存檔記新的包；回退清空', () => {
    const g = game([p('p1', { t_item: [{ id: 'it_one', name: '一' }] })])
    g.newGame({ seed: 1 })
    g.commit(noop)
    const oldK = g.k
    let seen: Kernel | null = null
    g.newGame({
      seed: 2, packs: [p('p2', { t_item: [{ id: 'it_two', name: '二' }] }, { version: 3 })],
      setup: (_s, k) => {
        seen = k
        expect(g.k).toBe(k)
        expect(k).not.toBe(oldK)
        expect(k.content.has('t_item', 'it_two')).toBe(true)
        expect(k.content.has('t_item', 'it_one')).toBe(false)
        return []
      },
    })
    expect(g.k).toBe(seen)
    expect(g.k.probe).toBe(oldK.probe)
    expect(g.packs).toEqual([{ id: 'p2', version: 3 }])
    expect(g.state.packs).toEqual([{ id: 'p2', version: 3 }])
    expect(g.loadReport.packs.map((r) => r.id)).toEqual(['core', 'p2'])
    expect(g.undo.size).toBe(0)
    expect(g.tasks.get('prompt_review')).toBeDefined()
    // 沒給 packs：照現在套上的那一組
    g.newGame({ seed: 3 })
    expect(g.k).toBe(seen)
    expect(g.state.packs).toEqual([{ id: 'p2', version: 3 }])
    // 換回沒有玩家的包：存檔不寫 packs
    g.newGame({ seed: 4, packs: [] })
    expect('packs' in g.state).toBe(false)
    expect(g.packs).toEqual([])
  })

  it('setup 丟錯（建角不過）、開局的報告提交不了：kernel、任務登錄表、載入報告、套上的包、狀態、回退都和開局之前一樣', () => {
    const g = game([p('p1', { t_item: [{ id: 'it_one', name: '一' }, { id: 'it_sus', name: '可疑' }] })])
    g.newGame({ seed: 7 })
    g.commit(noop)
    const before = { k: g.k, tasks: g.tasks, report: JSON.stringify(g.loadReport), packs: g.packs, hash: stateHash(g.state), state: JSON.stringify(g.state), undo: g.undo.size }
    const next = [p('p2', { t_item: [{ id: 'it_two', name: '二' }] })]
    expect(() => g.newGame({ seed: 8, packs: next, setup: () => { throw new Error('建角不過') } })).toThrow('建角不過')
    const same = () => {
      expect(g.k).toBe(before.k)
      expect(g.tasks).toBe(before.tasks)
      expect(JSON.stringify(g.loadReport)).toBe(before.report)
      expect(g.packs).toEqual(before.packs)
      expect(stateHash(g.state)).toBe(before.hash)
      expect(JSON.stringify(g.state)).toBe(before.state)
      expect(g.undo.size).toBe(before.undo)
    }
    same()
    // 開局的報告草稿不合格（提交時丟錯）也一樣
    expect(() => g.newGame({ seed: 9, packs: next, setup: () => ({ kind: 'system', action: 'bad', changes: [{ op: 'no_such_op' }] } as never) })).toThrow()
    same()
    // 之後照常能開新局
    g.newGame({ seed: 10, packs: next })
    expect(g.packs).toEqual([{ id: 'p2', version: 1 }])
  })

  it('玩家的包怎麼錯都不擋開局（寫在載入報告）；同一組包、同一個種子開出來的局一樣', () => {
    const g = game()
    expect(() => g.newGame({ seed: 1, packs: ['garbage', p('ok', { t_item: [{ id: 'it_c', name: '丙' }] })] })).not.toThrow()
    expect(g.packs).toEqual([{ id: 'ok', version: 1 }])
    const run = () => {
      const x = game()
      x.newGame({ seed: 11, packs: [p('ok', { t_item: [{ id: 'it_c', name: '丙' }] })] })
      return { hash: stateHash(x.state), report: JSON.stringify(x.loadReport) }
    }
    expect(run()).toEqual(run())
  })
})

// =================================================================================================================================
describe('不變式 1476：酒館巨集原樣留著（PROMPTS 2.9）', () => {
  it('ST_MACROS 的名字（字典外的）原樣留著、不標成字典外；其他字典外的照舊換成空字串並提醒；字典裡有的照字典換', () => {
    expect(ST_MACROS).toEqual(expect.arrayContaining(['user', 'char', 'random', 'setvar', 'getvar', 'trim']))
    for (const m of ST_MACROS) expect(isStMacro(m)).toBe(true)
    expect(isStMacro('USER')).toBe(true)
    expect(isStMacro('city')).toBe(false)
    const s = '{{user}}看著{{char}}。{{nope}}。{{time}}。{{random::a::b}}'
    expect(fillVars(s, { time: '夜裡' })).toBe('{{user}}看著{{char}}。。夜裡。{{random::a::b}}')
    expect(unknownVars(s, ['time'])).toEqual(['nope'])
    expect(varsIn(s)).toEqual(expect.arrayContaining(['user', 'char', 'nope', 'time']))
    // 字典裡有同名的：照字典換（time、date 是內建的變數）
    expect(fillVars('{{user}}', { user: '主角' })).toBe('主角')
    expect(unknownVars('{{user}}', [])).toEqual([])
  })

  it('組裝時照原樣送；變數字典頁的「字典外」不列它們', async () => {
    const fake = new FakeProvider()
    const { game } = makeGame({ fake, promptDefaults: PROMPT_DEFAULTS })
    expect((await game.act({ kind: 'free', text: '看看四周' })).status).toBe('applied')
    const input = game.prompts.recent('narrate')[0]!.input
    const set = sanitizePromptset({ format: 'cpp-promptset', name: 'st', tasks: { narrate: { rules: { diff: [{ at: 'role', replace: 'ST_ROLE {{user}}與{{char}}，{{nope}}止' }] } } } }).set
    const v = game.prompts.preview('narrate', input, { promptset: set })
    expect(v.request.system).toContain('ST_ROLE {{user}}與{{char}}，止')
    const outside = promptVarsView(promptsCtx(game), { task: 'narrate', set }).outside.map((o) => o.id)
    expect(outside).toEqual(['nope'])
  })
})

// =================================================================================================================================
describe('不變式 1477：ChainRegistry.list（AI 工坊的任務鏈分頁）', () => {
  it('照註冊的順序列出每一條鏈；ids 與 get 對得上；回的是新的陣列', () => {
    const { game } = makeGame({ fake: true })
    const list = game.chains.list()
    expect(list.length).toBeGreaterThan(0)
    expect(list.map((d) => d.template.chain)).toEqual(game.chains.ids())
    expect(game.chains.ids()).toEqual(expect.arrayContaining(['free_action', 'narrated']))
    for (const d of list) expect(game.chains.get(d.template.chain)).toBe(d)
    list.length = 0
    expect(game.chains.list().length).toBeGreaterThan(0)
  })
})

// =================================================================================================================================
describe('不變式 1478：任務、文字槽、判讀的中文名字與分組（登記時給）', () => {
  it('整組功能：每一個註冊的任務都有 name 與 TASK_GROUPS 的分組；每一個文字槽、判讀都有功能給的 name', () => {
    const { game } = makeGame({ fake: true, features: allFeatures(), content: [CORE_PACK], promptDefaults: PROMPT_DEFAULTS } as never)
    for (const id of game.tasks.ids()) {
      const def = game.tasks.get(id)!
      expect(def.name?.trim(), id).toBeTruthy()
      expect(TASK_GROUPS, id).toContain(def.group)
    }
    expect(game.k.texts.list().length).toBeGreaterThan(0)
    expect(game.k.intents.list().length).toBeGreaterThan(0)
    for (const d of game.k.texts.list()) expect(d.name?.trim(), d.id).toBeTruthy()
    for (const d of game.k.intents.list()) expect(d.name?.trim(), d.id).toBeTruthy()
    expect(game.tasks.get('narrate')).toMatchObject({ name: '寫正文', group: 'turn' })
    expect(game.tasks.get('prompt_review')).toMatchObject({ name: '請 AI 看一下', group: 'tools' })
    expect(game.tasks.get('text')).toMatchObject({ group: 'text' })
    expect(game.tasks.get('intent')).toMatchObject({ group: 'intent' })
    for (const g of [...TASK_GROUPS, 'other' as const]) expect(TASK_GROUP_NAMES[g].trim()).toBeTruthy()
  })

  it('name 選填；寫了就要是不空的文字（槽與判讀登記時擋）', () => {
    const slot = (name: unknown): Feature => ({
      id: 'slot_test',
      install(k) {
        k.texts.define({ id: 'x_slot', owner: 'slot_test', ...(name !== undefined ? { name: name as string } : {}), describe: '一句。', limits: { text: { max: 10 } }, input: () => ({ context: {}, names: [] }), apply: () => [] })
      },
    })
    expect(() => makeGame({ features: [slot(undefined)] })).not.toThrow()
    expect(() => makeGame({ features: [slot('  ')] })).toThrow(/name 要是不空的文字/)
    const intent = (name: unknown): Feature => ({
      id: 'intent_test',
      install(k) {
        k.intents.define({ id: 'x_intent', owner: 'intent_test', name: name as string, describe: '一句。', fields: () => ({}), fallback: () => ({}) })
      },
    })
    expect(() => makeGame({ features: [intent('判一下')] })).not.toThrow()
    expect(() => makeGame({ features: [intent(3)] })).toThrow(/name 要是不空的文字/)
    // TaskDef 的 name、group 是型別上的選填
    const t: Pick<TaskDef, 'id' | 'owner' | 'name' | 'group'> = { id: 'x', owner: 'y' }
    expect(t.name).toBeUndefined()
  })
})
