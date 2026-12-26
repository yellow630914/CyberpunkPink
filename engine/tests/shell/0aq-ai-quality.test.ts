// 待修 0aq（cpp-architect；dev/work/0aq-ai-quality.md；dev/adr/0087）：0s 真打回報的 AI 品質問題。
//   #23 算回報第一次幾乎都驗證不過、兩次不過就靜靜走退路：輸出那一句寫明格式與每一種效果的寫法、<people> 給 id、驗證前正規化、錯誤寫得具體、走退路時日誌留一行。
//   #30 scene_gate 太保守：規則改寫（會問到表示前提成立，沒有具體的原因就進），退路的寫法不給模型；forced 只在是 true 時送。
//   #29 NPC 互動的「誘惑」（npc_seduce）走 adult_action 這條鏈。
//   #24 收合時被收掉的報告的用量併進收它的那一份（logUsage 的合計不變）。
//   #32 服務商說模型在想（alive 的 phase: thinking）時，閒置的上限放寬。
// 不變式 2825～2831。全部用假的服務商，不打真的 API。

import { describe, expect, it, vi } from 'vitest'
import type { ActionKindDef, AiEvent, AiRequest, Feature, Game, Provider, Report, ReportDraft, TokenTally } from '../../src'
import { FakeProvider, THINKING_IDLE_MS, createKernel, foldChange, foldedUsageOf, inputOf, resultsOf, logUsage, normalizeReward, peopleLines, prepareAction, quoteFound, rewardOutput, rewardPeople, sectionOf } from '../../src'
import type { FakeReply } from '../../src/shell/ai/fakeProvider'
import { fallbackNotice } from '../../src/shell/ai/chain'
import { interactInput } from '../../src/features/npcs/interact'
import { M6_BLOCKS, M6_HEBO, METER_CONTENT, m6World, makeActor, makeBodyGame, makeGame, meet, meterFeature, testMeter } from '../../src/testkit'
import { PROMPT_DEFAULTS } from '../../data/prompts'
import actions from '../../data/rules/actions.json'

/** 0g8：誘惑要親密度到門檻（預設 10，0gl；或傾向相合）才會問 scene_gate；這些測試要驗的是 scene_gate 之後的事，先把對象的親密度設到 20（高過預設門檻）。 */
const warm = (g: Game, id: string = M6_HEBO): void => {
  g.commit({ kind: 'action', action: 'test.affinity', location: {}, party: [], timeline: [], changes: [{ op: 'meter', kind: 'affinity', key: id, set: 20 }], outcome: { result: 'ok', summary: '（測試）親密度 20' } } as never)
}

// ---------------------------------------------------------------------------------------------
// 共用

const TEXT = '我在吧台邊跟安聊起她的舊樂團，順便問她今晚有沒有空'
const BEG: ActionKindDef = {
  id: 'beg', owner: 'test', name: '攀談', attr: 'charm', skill: 'perform', dc: 'normal', minutes: 60, maxMinutes: 120, reportKind: 'action',
  hint: ({ degree, grade }) => (degree === 'critical' || degree === 'success' ? [{ kind: 'cash', amount: 20 * grade }] : []),
}
const BOND = testMeter({ kind: 'bond', keyed: 'npc', name: '情誼', min: -100, max: 100, cap: { up: 10, down: 10 } })
const testFeature: Feature = { id: 'test_actions', install: (k) => k.actions.register(BEG) }
const ANN = 'npc_ann'
const annActor = () => makeActor({ id: ANN, name: '安', role: 'npc' })
const ace = { attrs: { charm: 18 }, skills: { perform: 6 } }
const judgeOk = (req: AiRequest): FakeReply => {
  const i = inputOf<{ roll: { degree: string }; ref_dc: number }>(req)
  return { json: { degree: i.roll.degree, dc: i.ref_dc, reason: '安笑著說那個樂團早就散了。', twist: '她把自己的號碼寫在杯墊上', minutes: 60 } }
}
const game = (o: Parameters<typeof makeGame>[0] = {}) =>
  makeGame({ features: [testFeature, meterFeature(BOND)], content: [METER_CONTENT], pc: ace, actors: [annActor()], ...o })
const bondOf = (g: ReturnType<typeof game>['game']): number => g.state.meters.bond?.[ANN] ?? 0
const kernel = () => {
  const k = createKernel([testFeature, meterFeature(BOND)])
  k.strict = true
  return k
}

// =================================================================================================================================
describe('不變式 2825：算回報的輸出那一句寫明格式、合法的來源與每一種效果的寫法（待修 #23）', () => {
  it('一般的鏈：source 只能是 degree、judgment、player；整數、<people> 的 id、例子；照這一局的登錄表列出每一種效果（量表照 keyed 寫 key）', () => {
    const k = kernel()
    const out = rewardOutput(k, 'general')
    expect(out).toContain('degree（照成功程度給的，不寫 quote）')
    expect(out).toContain('judgment（quote 照抄 <judgment> 裡的一段字）')
    expect(out).toContain('player（quote 照抄 <player> 裡的一段字）')
    expect(out).toContain('數量一律寫整數')
    expect(out).toContain('<people> 裡的 id')
    expect(out).toContain('{ "source": "degree" }')
    expect(out).toContain('bond（情誼）：key 人的 id（必填）；amount 整數，正的加、負的減')
    expect(out).toContain('cash（現金）：amount 整數')
    // 每一種 AI 可以用的效果都列在表裡（沒寫 guide 的只列名字）
    for (const kind of k.effects.aiKinds()) expect(out.split('\n').some((l) => l === kind || l.startsWith(`${kind}（`) || l.startsWith(`${kind}：`)), kind).toBe(true)
    // 同一局、同一種形式每一次都一樣（system 的快取吃得到）
    expect(rewardOutput(k, 'general')).toBe(out)
  })

  it('場景收尾：source 是 settle、log；有 <said> 才多 player；例子用 settle', () => {
    const k = kernel()
    const quiet = rewardOutput(k, 'scene')
    expect(quiet).toContain('settle（照這一場的結算給的，不寫 quote）')
    expect(quiet).toContain('log（quote 照抄 <settle> 裡的一段字）')
    expect(quiet).not.toContain('<said>')
    expect(quiet).toContain('{ "source": "settle" }')
    expect(rewardOutput(k, 'scene', { said: true })).toContain('player（quote 照抄 <said> 裡的一段字）')
  })

  it('EffectRegistry.aiGuides：ai 是 false 的效果不列；寫了 guide 的帶名字與欄位，沒寫的只有 kind', () => {
    const k = kernel()
    const rows = k.effects.aiGuides()
    expect(rows.map((r) => r.kind)).toEqual(k.effects.aiKinds())
    expect(rows.find((r) => r.kind === 'bond')).toEqual({ kind: 'bond', name: '情誼', fields: { key: '人的 id（必填）', amount: '整數，正的加、負的減' } })
  })

  it('<people>：對象、做的人（不是主角）、隊上的人，去重、只留狀態裡有的、不含主角；peopleLines 一行一位，沒有人是「（沒有）」', () => {
    const { game: g } = game()
    expect(rewardPeople(g.state, [ANN, 'pc', ANN, 'npc_nobody', undefined])).toEqual([{ id: ANN, name: '安' }])
    expect(peopleLines([{ id: ANN, name: '安' }])).toBe(`${ANN}：安`)
    expect(peopleLines([])).toBe('（沒有）')
  })
})

// =================================================================================================================================
describe('不變式 2826：算回報在驗證之前正規化，只換「照意思只有一種讀法」的寫法（待修 #23）', () => {
  const ctx = { form: 'general' as const, judgment: '安笑著說那個樂團早就散了。\n她把自己的號碼寫在杯墊上', player: TEXT, people: [{ id: ANN, name: '安' }] }
  const items = (raw: unknown) => (normalizeReward(kernel(), raw, ctx) as { items: Array<Record<string, unknown>> }).items

  it('沒寫 from：補成不必引用的那一個（一般的鏈 degree、場景收尾 settle）；from 寫成字串當成 source；整份是陣列當成 items', () => {
    expect(items({ items: [{ kind: 'cash', amount: 5 }] })[0]!.from).toEqual({ source: 'degree' })
    expect(items([{ kind: 'cash', amount: 5, from: 'judgment' }])[0]!.from).toEqual({ source: 'judgment' })
    const scene = normalizeReward(kernel(), { items: [{ kind: 'cash', amount: 5 }] }, { form: 'scene', lines: ['這一段是私下的時間。'], people: [] }) as { items: Array<Record<string, unknown>> }
    expect(scene.items[0]!.from).toEqual({ source: 'settle' })
  })

  it('來源的別名換成合法的；不合法的來源：引用找得到就換成那一個，沒有引用補 degree，引用哪裡都找不到原樣留著（驗證會擋）', () => {
    expect(items({ items: [{ kind: 'cash', amount: 5, from: { source: '成功程度' } }] })[0]!.from).toEqual({ source: 'degree' })
    expect(items({ items: [{ kind: 'cash', amount: 5, from: { source: 'Judgement', quote: '樂團早就散了' } }] })[0]!.from).toEqual({ source: 'judgment', quote: '樂團早就散了' })
    expect(items({ items: [{ kind: 'cash', amount: 5, from: { source: 'reason_text', quote: '號碼寫在杯墊上' } }] })[0]!.from).toMatchObject({ source: 'judgment' })
    expect(items({ items: [{ kind: 'cash', amount: 5, from: { source: 'whatever' } }] })[0]!.from).toEqual({ source: 'degree' })
    expect(items({ items: [{ kind: 'cash', amount: 5, from: { source: 'whatever', quote: '沒有人說過這句話' } }] })[0]!.from).toEqual({ source: 'whatever', quote: '沒有人說過這句話' })
    // judgment 與 player 寫反：引用在另一個合法的來源裡就換過去
    expect(items({ items: [{ kind: 'cash', amount: 5, from: { source: 'judgment', quote: '今晚有沒有空' } }] })[0]!.from).toMatchObject({ source: 'player' })
  })

  it('數量：數字的字串換成數字、小數四捨五入；不是數字的原樣留著', () => {
    const [a, b, c] = items({ items: [{ kind: 'cash', amount: '12' }, { kind: 'bond', key: ANN, amount: 3.6 }, { kind: 'cash', amount: 'many' }] })
    expect(a!.amount).toBe(12)
    expect(b!.amount).toBe(4)
    expect(c!.amount).toBe('many')
  })

  it('人：<people> 裡的名字換成 id（只有一位叫這個名字時）；照人分開記的量表沒寫 key、而 <people> 只有一位時補他；兩位以上不猜', () => {
    expect(items({ items: [{ kind: 'bond', key: '安', amount: 3 }] })[0]!.key).toBe(ANN)
    expect(items({ items: [{ kind: 'bond', amount: 3 }] })[0]!.key).toBe(ANN)
    const two = normalizeReward(kernel(), { items: [{ kind: 'bond', amount: 3 }] }, { ...ctx, people: [{ id: ANN, name: '安' }, { id: 'npc_bo', name: '波' }] }) as { items: Array<Record<string, unknown>> }
    expect(two.items[0]!.key).toBeUndefined()
    // 現金不是照人分開記的：不補 key
    expect(items({ items: [{ kind: 'cash', amount: 3 }] })[0]!.key).toBeUndefined()
  })

  it('不改傳進來的那一份；不是物件或陣列的原樣回傳', () => {
    const raw = { items: [{ kind: 'bond', key: '安', amount: '3' }] }
    const copy = JSON.parse(JSON.stringify(raw))
    normalizeReward(kernel(), raw, ctx)
    expect(raw).toEqual(copy)
    expect(normalizeReward(kernel(), 'x', ctx)).toBe('x')
    expect(normalizeReward(kernel(), { nope: 1 }, ctx)).toEqual({ nope: 1 })
  })

  it('照抄的比對不看空白與標點；空的不算對上', () => {
    expect(quoteFound('「樂團早就散了」。', '安笑著說那個樂團早就散了。')).toBe(true)
    expect(quoteFound('  ', '任何字')).toBe(false)
    expect(quoteFound(undefined, '任何字')).toBe(false)
  })
})

// =================================================================================================================================
describe('不變式 2825：算回報的請求帶 <people> 與輸出那一句；第一次交的常見錯法照收；錯誤回給模型時寫得具體（待修 #23）', () => {
  it('請求：user 有 <people>（對象：安），system 的最後是 rewardOutput（一般的鏈）', async () => {
    const { game: g, fake } = game({ fake: { byTask: { judge: [judgeOk] } } })
    await g.act({ kind: 'beg', text: TEXT, target: ANN })
    const req = fake!.requestsFor('reward')[0]!
    expect(sectionOf(req, 'people')).toBe(`${ANN}：安`)
    expect(req.system).toContain(rewardOutput(g.k, 'general'))
  })

  it('沒寫 from、人寫名字、數量寫成小數的字串：第一次就過，效果照算（只問一次）', async () => {
    const reward: FakeReply = { json: { items: [{ kind: 'bond', key: '安', amount: '3.6' }, { kind: 'cash', amount: 10 }] } }
    const { game: g, fake } = game({ fake: { byTask: { judge: [judgeOk], reward: [reward] } } })
    const cash = g.state.money.cash
    const { run } = await g.act({ kind: 'beg', text: TEXT, target: ANN })
    expect(run.step('judge').status).toBe('done')
    expect(run.step('reward').status).toBe('done')
    expect(fake!.requestsFor('reward')).toHaveLength(1)
    expect(bondOf(g)).toBe(4)
    expect(g.state.money.cash).toBe(cash + 10)
  })

  it('引用對不上：錯誤寫出引用的字、該去哪一段找，並提示可以改成 degree；第二次照錯誤改就過', async () => {
    const bad: FakeReply = { json: { items: [{ kind: 'cash', amount: 10, from: { source: 'judgment', quote: '她答應今晚跟我走' } }] } }
    const good: FakeReply = { json: { items: [{ kind: 'cash', amount: 10, from: { source: 'degree' } }] } }
    const { game: g, fake } = game({ ai: { ai: 1, retry: { reward: 1 } }, fake: { byTask: { judge: [judgeOk], reward: [bad, good] } } })
    const { run } = await g.act({ kind: 'beg', text: TEXT, target: ANN })
    const reqs = fake!.requestsFor('reward')
    expect(reqs).toHaveLength(2)
    const prev = sectionOf(reqs[1]!, 'previous_error')!
    expect(prev).toContain('reward.items[0].from.quote')
    expect(prev).toContain('「她答應今晚跟我走」')
    expect(prev).toContain('<judgment>')
    expect(prev).toContain('{ "source": "degree" }')
    expect(run.step('reward').status).toBe('done')
  })

  it('不合法的來源：錯誤念出寫的值與合法的三個', async () => {
    const bad: FakeReply = { json: { items: [{ kind: 'cash', amount: 10, from: { source: 'vibes', quote: '沒有人說過這句話' } }] } }
    const { game: g, fake } = game({ ai: { ai: 1, retry: { reward: 1 } }, fake: { byTask: { judge: [judgeOk], reward: [bad, bad] } } })
    await g.act({ kind: 'beg', text: TEXT, target: ANN })
    const prev = sectionOf(fake!.requestsFor('reward')[1]!, 'previous_error')!
    expect(prev).toContain('「vibes」不是合法的來源，只能是 degree、judgment、player')
  })
})

// =================================================================================================================================
describe('不變式 2827：問了 AI 而沒成、自動走退路的步驟，日誌留一行（報告的 clamps；待修 #23）', () => {
  const bad: FakeReply = { json: { items: [{ kind: 'cash', amount: 10, from: { source: 'judgment', quote: '她答應今晚跟我走' } }] } }

  it('算回報兩次都不過：照規則算，報告的 clamps 有一筆 chain.reward（白話，點名「算獎勵」）', async () => {
    const { game: g } = game({ ai: { ai: 1, retry: { reward: 1 } }, fake: { byTask: { judge: [judgeOk], reward: [bad, bad] } } })
    const { run, reports } = await g.act({ kind: 'beg', text: TEXT, target: ANN })
    expect(run.step('reward').status).toBe('fallback')
    const note = reports[0]!.clamps!.find((c) => c.path === 'chain.reward')!
    expect(note).toMatchObject({ from: 'validation', to: 'rules' })
    expect(note.notice).toBe('「算獎勵」AI 交回來的格式試了幾次都不對，這一步照規則處理。')
    expect(note.notice).not.toMatch(/H\d|items|from|source/)
    // 狀態裡那一份也一樣
    expect(g.state.reports.find((r) => r.id === reports[0]!.id)!.clamps).toContainEqual(note)
  })

  it('AI 關著、玩家按了用規則代替、成功的步驟：都不留這一行', async () => {
    const off = game({ ai: { ai: 0 } })
    const a = await off.game.act({ kind: 'beg', text: TEXT, target: ANN })
    expect(a.run.step('reward').status).toBe('fallback')
    expect((a.reports[0]!.clamps ?? []).some((c) => c.path.startsWith('chain.'))).toBe(false)
    const ok = game({ fake: { byTask: { judge: [judgeOk] } } })
    const b = await ok.game.act({ kind: 'beg', text: TEXT, target: ANN })
    expect((b.reports[0]!.clamps ?? []).some((c) => c.path.startsWith('chain.'))).toBe(false)
  })

  it('fallbackNotice：錯誤的分類換成白話（被拒絕、逾時、其他照分類的名字）', () => {
    expect(fallbackNotice('要不要進場景', { id: 'gate', error: { kind: 'refusal', message: '', details: [] } }).notice).toBe('「要不要進場景」AI 拒絕回答，這一步照規則處理。')
    expect(fallbackNotice('算關係', { id: 'relate', error: { kind: 'timeout', message: '', details: [] } }).notice).toBe('「算關係」AI 等太久沒有回應，這一步照規則處理。')
    expect(fallbackNotice('算關係', { id: 'relate', error: { kind: 'overloaded', message: '', details: [] } }).notice).toBe('「算關係」AI 沒有成功（服務忙碌），這一步照規則處理。')
  })
})

// =================================================================================================================================
describe('不變式 2828：scene_gate 的規則不帶退路的寫法；<trigger> 有成功程度與場所；forced 只在是 true 時送（待修 #30）', () => {
  const NATURES = [{ id: 'mutual', name: '兩情相悅' }, { id: 'trade', name: '交易' }, { id: 'forced', name: '被迫' }] as const
  const input = (o: Record<string, unknown> = {}) => ({
    pc: { id: 'pc', name: '你' }, cast: [{ id: ANN, name: '安', affinity: 25, tags: [] }],
    trigger: { action: '誘惑', degree: 'success', summary: '安笑著靠了過來。', place: '酒吧後場' },
    natures: [...NATURES], goals: [], forced: false, ...o,
  })
  const preview = (o: Record<string, unknown> = {}, defaults = false) => {
    const { game: g } = makeGame(defaults ? { promptDefaults: PROMPT_DEFAULTS } : {})
    return g.prompts.preview('scene_gate', input(o), { adult: true }).request
  }
  const userOf = (req: { messages: Array<{ role: string; content: unknown }> }) => req.messages.filter((m) => m.role === 'user').map((m) => String(m.content)).join('\n')

  for (const defaults of [false, true]) {
    it(`${defaults ? '預設資料' : '程式的退路文字'}：沒有「不確定就不進」「沒有明寫」；寫明會問到表示前提已經成立、不進要有具體的原因`, () => {
      const req = preview({}, defaults)
      expect(req.system).not.toMatch(/不確定就不進|不把不確定的事當成確定|沒有明寫/)
      expect(req.system).toContain('會問你，表示前提已經成立')
      expect(req.system).toContain('不進要有具體的原因')
      expect(req.system).toContain('主角主動示好而成功，對方也在，就是走到了這一步')
    })
  }

  it('<trigger>：行動（成功程度的中文）：摘要，下一行是場所；forced 是 false 時 <input> 沒有 forced 這個鍵、也沒有被迫的註明（0ca 起 <input> 任何時候都沒有 forced）', () => {
    const req = preview()
    expect(sectionOf(req as AiRequest, 'trigger')).toBe('誘惑（成功）：安笑著靠了過來。\n場所：酒吧後場')
    expect(inputOf<Record<string, unknown>>(req as AiRequest)).not.toHaveProperty('forced')
    expect(userOf(req)).not.toContain('本來就是被迫的')
  })

  it('情境本來就是被迫的（清單裡有被迫）：<trigger> 註明（<input> 不再重複一個 forced；待修 0ca）；被迫被內容篩選關掉時哪裡都不出現', () => {
    const req = preview({ forced: true })
    expect(sectionOf(req as AiRequest, 'trigger')).toContain('這個情境本來就是被迫的。')
    expect(inputOf<Record<string, unknown>>(req as AiRequest)).not.toHaveProperty('forced')
    const off = preview({ forced: true, natures: NATURES.filter((n) => n.id !== 'forced') })
    expect(`${off.system}\n${userOf(off)}`).not.toMatch(/forced|被迫/)
  })

  it('提示詞的預設資料升到 0.3.4（之後再升版：只要不低於 0.3.4）', () => {
    const [a, b, c] = PROMPT_DEFAULTS.version.split('.').map(Number) as [number, number, number]
    expect(a * 1e6 + b * 1e3 + c).toBeGreaterThanOrEqual(3004)
  })
})

// =================================================================================================================================
describe('不變式 2829：NPC 互動的「誘惑」走 adult_action 這條鏈（待修 #29）', () => {
  it('資料：npc_seduce 寫了 chain: adult_action（和 flirt 一樣）', () => {
    const row = (id: string) => (actions as Array<{ id: string; chain?: string }>).find((a) => a.id === id)!
    expect(row('npc_seduce').chain).toBe('adult_action')
    expect(row('flirt').chain).toBe('adult_action')
  })

  it('一局：先和何伯聊過（他成了角色），再用誘惑、判定成功：問得到 scene_gate（對象是他）', async () => {
    const t = makeBodyGame({ seed: 6, world: m6World(), fake: new FakeProvider(), at: { block: M6_BLOCKS.lane, marker: 'F1' } })
    const g = t.game
    meet(g, M6_HEBO)
    // 還不是角色的人（第一次互動之前）問不到 scene_gate：那是待修 #27（對象要是已經在場的角色），不在這一張單
    expect((await g.act(interactInput(g.k, g.state, 'npc_chat', M6_HEBO))).status).toBe('applied')
    await g.textIdle()
    expect(g.state.actors[M6_HEBO]).toBeDefined()
    warm(g)
    const input = interactInput(g.k, g.state, 'npc_seduce', M6_HEBO)
    let seed = 1
    for (; seed < 2000; seed++) {
      g.state.rng.seed = seed
      if (prepareAction(g.k, g.state, input).roll.degree === 'success') break
    }
    expect(seed).toBeLessThan(2000)
    const r = await g.act(input)
    expect(r.status, r.reason).toBe('applied')
    expect(r.run.template.chain).toBe('adult_action')
    const gate = t.fake!.requestsFor('scene_gate')
    expect(gate).toHaveLength(1)
    expect(inputOf<{ cast: Array<{ id: string }> }>(gate[0]!).cast.map((c) => c.id)).toEqual([M6_HEBO])
  })
})

// =================================================================================================================================
describe('不變式 2830：收合時被收掉的報告的用量併進收它的那一份，logUsage 的合計不變（待修 #24；dev/adr/0034）', () => {
  const tally = (input: number, output: number): TokenTally => ({ input, output, cacheRead: 0, cacheWrite: 0 })
  const sys = (o: Partial<ReportDraft> = {}): ReportDraft => ({
    kind: 'system', action: 'toy.step', location: {}, party: [], timeline: [{ layer: 'meat', text: '一步。' }], changes: [], outcome: { result: 'ok', summary: '一步。' }, ...o,
  })
  const one = (g: ReturnType<typeof makeGame>['game'], d: ReportDraft): Report => g.commit(d)[0]!

  it('收掉兩份有用量的報告：收的那一份的 usage 是自己的加上被收掉的；合計和收合之前一樣（加上自己的）', () => {
    const { game: g } = makeGame()
    one(g, sys({ fold: 'toy:a', narration: { usage: tally(100, 20) } }))
    one(g, sys({ fold: 'toy:a', narration: { usage: tally(50, 5) } }))
    one(g, sys({ fold: 'toy:a' }))
    const before = logUsage(g.state).total
    const end = one(g, sys({ action: 'toy.end', changes: [foldChange('toy:a')], narration: { usage: tally(1, 1) } }))
    expect(end.folded).toHaveLength(3)
    expect(end.narration!.usage).toEqual(tally(151, 26))
    expect(logUsage(g.state).total).toEqual({ ...before, input: before.input + 1, output: before.output + 1 })
  })

  it('收的那一份自己沒有用量：usage 就是被收掉的合計；被收掉的都沒有用量：不寫 usage', () => {
    const { game: g } = makeGame()
    one(g, sys({ fold: 'toy:b', narration: { usage: tally(7, 3) } }))
    const end = one(g, sys({ action: 'toy.end', changes: [foldChange('toy:b')] }))
    expect(end.narration!.usage).toEqual(tally(7, 3))
    one(g, sys({ fold: 'toy:c' }))
    const bare = one(g, sys({ action: 'toy.end', changes: [foldChange('toy:c')] }))
    expect(bare.narration?.usage).toBeUndefined()
  })

  it('foldedUsageOf 是純函式：只加「前有、後沒有」的那幾份；什麼都沒少是 null', () => {
    const r = (id: string, usage?: TokenTally) => ({ id, ...(usage ? { narration: { usage } } : {}) }) as unknown as Report
    const before = { reports: [r('r1', tally(10, 1)), r('r2'), r('r3', tally(5, 5))] }
    expect(foldedUsageOf(before, before)).toBeNull()
    expect(foldedUsageOf(before, { reports: [before.reports[1]!] })).toEqual(tally(15, 6))
  })

  it('寫正文挪到後面、還沒寫完那一份就被收掉：寫完的用量記到收它的那一份（正文不寫）', async () => {
    let release!: () => void
    const hold = new Promise<void>((res) => { release = res })
    const prose = '雨下得很大，霓虹在積水裡碎成一片一片的粉色。'
    const narrate = (req: AiRequest): FakeReply => ({ text: `${prose}\n<covered>${resultsOf(req).map((_, i) => i + 1).join(',')}</covered>`, hold })
    const { game: g } = makeGame({ fake: { byTask: { narrate: [narrate] } } })
    const r = await g.act({ kind: 'free', text: '我抬頭看那塊霓虹招牌' })
    expect(r.run.textDeferred).toBe(true)
    const id = r.reports[0]!.id
    const spentBefore = logUsage(g.state).total
    // 測試直接把它標成一段活動的一部分，再提交結束那一則收掉它
    g.state.reports = g.state.reports.map((x) => (x.id === id ? { ...x, fold: 'toy:live' } : x))
    const end = one(g, sys({ action: 'toy.end', changes: [foldChange('toy:live')] }))
    expect(end.folded!.map((f) => f.id)).toEqual([id])
    release()
    await g.textIdle()
    const after = g.state.reports.find((x) => x.id === end.id)!
    expect(after.narration?.text).toBeUndefined()
    expect(after.narration!.usage!.output).toBeGreaterThanOrEqual(prose.length)
    expect(logUsage(g.state).total.output).toBe(spentBefore.output + after.narration!.usage!.output - (end.narration?.usage?.output ?? 0))
    await vi.waitFor(() => expect(g.liveText(id)).toBeNull())
  })
})

// =================================================================================================================================
describe('不變式 2831：服務商說模型在想（alive 的 phase: thinking）時，閒置的上限放寬到 THINKING_IDLE_MS（待修 #32）', () => {
  /** 包一層假的服務商：judge 的第一次先送幾個 alive、安靜一段時間，再照假的服務商回。 */
  const slow = (inner: FakeProvider, script: Array<AiEvent | number>): Provider => ({
    source: inner.source, supports: inner.supports,
    async *request(req, signal) {
      if (req.task === 'judge' && req.meta.attempt === 1) {
        for (const step of script) {
          if (typeof step === 'number') await new Promise((r) => setTimeout(r, step))
          else yield step
        }
      }
      yield* inner.request(req, signal)
    },
  })
  const run = async (script: Array<AiEvent | number>) => {
    const inner = new FakeProvider({ byTask: { judge: [judgeOk, judgeOk] } })
    const { game: g } = game({ fake: slow(inner, script), idleTimeoutMs: 40 })
    const { run: chain } = await g.act({ kind: 'beg', text: TEXT, target: ANN })
    return chain.step('judge')
  }

  it('alive(thinking) 之後安靜超過一般的閒置上限：不算逾時（中間的 ping 不改上限），一次就過', async () => {
    const judge = await run([{ type: 'alive' }, { type: 'alive', phase: 'thinking' }, 70, { type: 'alive' }, 70, { type: 'alive', phase: 'answer' }])
    expect(judge.status).toBe('done')
    expect(judge.attempts).toHaveLength(1)
    expect(THINKING_IDLE_MS).toBe(600_000)
  })

  it('只有 alive（沒有在想）、或想完之後（phase: answer）安靜超過上限：照舊逾時、自動重試', async () => {
    for (const script of [[{ type: 'alive' }, 120], [{ type: 'alive', phase: 'thinking' }, { type: 'alive', phase: 'answer' }, 120]] as Array<Array<AiEvent | number>>) {
      const judge = await run(script)
      expect(judge.attempts![0]!.error?.kind).toBe('timeout')
      expect(judge.status).toBe('done')
      expect(judge.attempts).toHaveLength(2)
    }
  })
})
