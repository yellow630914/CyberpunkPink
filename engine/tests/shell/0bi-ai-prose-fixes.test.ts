// 待修 0bi（dev/work/0bi-ai-prose-fixes.md）：測試 session 用真 AI 回歸 0aw 之後剩下的三項。
//   #28 第 1 天睡覺的正文寫「前幾天殘留的感載與餘韻」、同一句名字與「你」混用。
//   scene_gate 的請求字數（0aw 的 adult: [] 有沒有在真的鏈上生效）。
//   flirt 成功後 scene_gate 回 trade、info：給它的脈絡要對（玩家的原話、每一項什麼時候選）。
// 不變式 2853。全部用假的服務商，不打真的 API。

import { describe, expect, it } from 'vitest'
import type { ActionInput, AiRequest, Game } from '../../src'
import { FakeProvider, inputOf, requestReport, prepareAction, sectionOf } from '../../src'
import { breathDraft, sleepDraft } from '../../src/features/rest'
import { narrateInputOf } from '../../src/shell/narrated'
import { gateTriggerLine, GOAL_HINT, NATURE_HINT } from '../../src/shell/ai/sceneTasks'
import { M6_BLOCKS, M6_HEBO, m6World, makeBodyGame, makeCityGame, makeGame } from '../../src/testkit'
import { PROMPT_DEFAULTS } from '../../data/prompts'

/** 0g8：誘惑要親密度到門檻（預設 10，0gl；或傾向相合）才會問 scene_gate；這些測試要驗的是 scene_gate 之後的事，先把對象的親密度設到 20（高過預設門檻）。 */
const warm = (g: Game, id: string = M6_HEBO): void => {
  g.commit({ kind: 'action', action: 'test.affinity', location: {}, party: [], timeline: [], changes: [{ op: 'meter', kind: 'affinity', key: id, set: 20 }], outcome: { result: 'ok', summary: '（測試）親密度 20' } } as never)
}

type Rec = Record<string, any>

const userText = (req: AiRequest): string => req.messages.filter((m) => m.role === 'user').map((m) => m.content).join('\n')
const shared = PROMPT_DEFAULTS.shared as Record<string, string | string[]>
const adultSceneText = (): string => {
  const t = shared.adult_scene
  return (Array.isArray(t) ? t.join('\n') : t) ?? ''
}

// =================================================================================================================================
describe('2853：#28 睡覺與喘口氣的結果只寫真的退掉的東西', () => {
  const setLoad = (g: Game, load: number, afterglow: number) => {
    const a = g.state.actors[g.state.pc!]!
    a.load = load
    a.afterglow = afterglow
  }
  const joined = (d: { narration?: { results?: string[] } }): string => (d.narration?.results ?? []).join('')

  it('睡一覺：感載與餘韻本來就是 0（開局第一晚），結果的句子不寫「退了」，也不提感載與餘韻', () => {
    const { game } = makeCityGame({ seed: 4 })
    setLoad(game, 0, 0)
    const d = sleepDraft(game.k, game.state)
    const text = joined(d)
    expect(text).toMatch(/睡了一覺|露宿了一晚/)
    expect(text).not.toMatch(/感載|餘韻|退了/)
    expect(d.outcome.summary).not.toMatch(/感載|餘韻|退了/)
    expect(d.changes.some((c) => c.op === 'actor.track' && (c.track === 'load' || c.track === 'afterglow'))).toBe(false)
  })

  it('睡一覺：真的有感載與餘韻才寫，只有一種就只寫那一種', () => {
    const both = makeCityGame({ seed: 4 })
    setLoad(both.game, 12, 5)
    expect(joined(sleepDraft(both.game.k, both.game.state))).toMatch(/感載與餘韻都退了/)
    const onlyLoad = makeCityGame({ seed: 4 })
    setLoad(onlyLoad.game, 12, 0)
    const t = joined(sleepDraft(onlyLoad.game.k, onlyLoad.game.state))
    expect(t).toMatch(/感載退了/)
    expect(t).not.toMatch(/餘韻/)
    const onlyGlow = makeCityGame({ seed: 4 })
    setLoad(onlyGlow.game, 0, 7)
    const u = joined(sleepDraft(onlyGlow.game.k, onlyGlow.game.state))
    expect(u).toMatch(/餘韻退了/)
    expect(u).not.toMatch(/感載/)
  })

  it('喘口氣：同一個規矩', () => {
    const a = makeCityGame({ seed: 4 })
    setLoad(a.game, 0, 0)
    expect(joined(breathDraft(a.game.k, a.game.state))).not.toMatch(/感載|餘韻|退了/)
    const b = makeCityGame({ seed: 4 })
    setLoad(b.game, 9, 3)
    expect(joined(breathDraft(b.game.k, b.game.state))).toMatch(/感載與餘韻都退了/)
  })
})

// =================================================================================================================================
describe('2853：#28 寫正文的輸入帶視角與天數；規則寫明主角寫成「你」、第 1 天沒有前幾天', () => {
  it('narrateInputOf：report 有 protagonist（主角的名字）、pov（second）、day（行動開始時是第幾天）', () => {
    const { game } = makeCityGame({ seed: 4, patch: { time: { day: 1, hour: 22, minute: 0 } } as never })
    const pc = game.state.actors[game.state.pc!]!
    const d = sleepDraft(game.k, game.state)
    const r = narrateInputOf(game.k, game.state, d, 'new').report
    expect(r.protagonist).toBe(pc.name)
    expect(r.pov).toBe('second')
    expect(r.day).toBe(1)
  })

  it('睡覺的寫正文請求：<report> 帶 protagonist、pov、day，<results> 沒有感載與餘韻（第一晚）', async () => {
    const { game, fake } = makeCityGame({ seed: 4, fake: true, patch: { time: { day: 1, hour: 22, minute: 0 } } as never })
    const pc = game.state.actors[game.state.pc!]!
    pc.load = 0
    pc.afterglow = 0
    const r = await game.commitNarrated(sleepDraft(game.k, game.state), { mode: 'new' })
    expect(r.status, r.reason).toBe('applied')
    await game.textIdle()
    const req = fake!.requestsFor('narrate')
    expect(req).toHaveLength(1)
    const report = requestReport<Rec>(req[0]!)
    expect(report).toMatchObject({ protagonist: pc.name, pov: 'second', day: 1 })
    const results = sectionOf(req[0]!, 'results') ?? ''
    expect(results).toMatch(/睡了一覺|露宿了一晚/)
    expect(results).not.toMatch(/感載|餘韻|退了/)
    expect(userText(req[0]!)).not.toMatch(/前幾天|殘留/)
  })

  it('自由行動的寫正文請求也帶（判定失敗的搭訕：不進場景，走自由行動的 narrate）', async () => {
    const t = makeBodyGame({ seed: 6, world: m6World(), fake: new FakeProvider(), at: { block: M6_BLOCKS.lane, marker: 'F1' } })
    const g = t.game
    const input: ActionInput = { kind: 'flirt', target: M6_HEBO, text: '搭訕' }
    for (let seed = 1; seed < 2000; seed++) {
      g.state.rng.seed = seed
      const deg = prepareAction(g.k, g.state, input).roll.degree
      if (deg !== 'success' && deg !== 'critical') break
    }
    const r = await g.act(input)
    expect(r.status, r.reason).toBe('applied')
    await g.textIdle()
    const req = t.fake!.requestsFor('narrate')
    expect(req.length).toBeGreaterThan(0)
    const report = requestReport<Rec>(req[0]!)
    expect(report.pov).toBe('second')
    expect(report.protagonist).toBe(g.state.actors[g.state.pc!]!.name)
    expect(typeof report.day).toBe('number')
  })

  it('預設資料（0.3.6 起）：narrate 的 system 有「第二人稱」「你」與「第 1 天沒有前幾天」；程式的退路文字也有', () => {
    expect(['0.3.6', '0.3.7', '0.3.8', '0.3.9', '0.3.10', '0.3.11', '0.3.12', '0.3.13', '0.3.14', '0.3.15', '0.3.16', '0.3.17', '0.3.18', '0.3.19', '0.3.20', '0.3.21', '0.3.22', '0.3.23', '0.3.24', '0.3.25', '0.3.26', '0.3.27', '0.3.28', '0.3.29', '0.3.30', '0.3.31', '0.3.32', '0.3.33', '0.3.34']).toContain(PROMPT_DEFAULTS.version)
    for (const defaults of [true, false]) {
      const { game: g } = makeGame(defaults ? { promptDefaults: PROMPT_DEFAULTS } : {})
      const sys = g.prompts.preview('narrate', { mode: 'new', report: { action: '睡一覺', protagonist: '露', pov: 'second', day: 1 }, results: ['你睡了一覺。'] } as never, {}).request.system
      expect(sys, defaults ? '預設資料' : '退路').toContain('第二人稱')
      expect(sys).toContain('protagonist')
      expect(sys).toMatch(/第 1 天/)
      expect(sys).toMatch(/前幾天/)
    }
    // 預設資料的說明更完整：名字、「他」「她」都明寫不用
    const lines = ((PROMPT_DEFAULTS.tasks.find((x) => x.task === 'narrate')!.sections as Rec).execution as string[]).join('\n')
    expect(lines).toMatch(/一律寫成「你」/)
    expect(lines).toMatch(/不寫他的名字/)
  })
})

// =================================================================================================================================
describe('2853：scene_gate 的請求字數：flirt 走的真的鏈上沒有 adult_scene', () => {
  const seedSuccess = (g: Game, input: ActionInput) => {
    for (let seed = 1; seed < 2000; seed++) {
      g.state.rng.seed = seed
      if (prepareAction(g.k, g.state, input).roll.degree === 'success') return
    }
    throw new Error('找不到判定成功的種子')
  }
  const world = (defaults: boolean) => makeBodyGame({
    seed: 6, world: m6World(), fake: new FakeProvider(), at: { block: M6_BLOCKS.lane, marker: 'F1' }, ...(defaults ? { promptDefaults: PROMPT_DEFAULTS } : {}),
  } as never)

  for (const defaults of [true, false]) {
    it(`${defaults ? '預設資料' : '程式的退路文字'}：真的鏈（flirt → adult_action → scene_gate）送出的請求，system 沒有 <adult_scene>、也沒有那一塊的字`, async () => {
      const t = world(defaults)
      const g = t.game
      warm(g)
      const input: ActionInput = { kind: 'flirt', target: M6_HEBO, text: '搭訕' }
      seedSuccess(g, input)
      expect((await g.act(input)).status).toBe('applied')
      const gate = t.fake!.requestsFor('scene_gate')
      expect(gate).toHaveLength(1)
      const sys = gate[0]!.system
      expect(sys).not.toContain('<adult_scene>')
      if (defaults) {
        // 預設資料有這一塊（約 1,000 字）：scene_gate 沒有它，請求的 system 也不會有它任何一行
        const block = adultSceneText()
        expect(Array.from(block).length).toBeGreaterThan(900)
        for (const line of block.split('\n').filter((l) => l.trim().length > 10)) expect(sys).not.toContain(line.trim())
        // 同一局的 scene_talk 的請求（預覽）還帶它：證明上面不是因為資料裡沒有
        const talk = g.prompts.preview('scene_talk', { talk: { text: '今晚留下來。', speaker: { id: 'pc', name: '你' }, target: { id: M6_HEBO, name: '何伯' } }, scene: {} } as never, { adult: true }).request.system
        expect(talk).toContain('<adult_scene>')
      }
    })
  }
})

// =================================================================================================================================
describe('2853：scene_gate 拿到的脈絡：玩家的原話與每一項什麼時候選', () => {
  const seedSuccess = (g: Game, input: ActionInput) => {
    for (let seed = 1; seed < 2000; seed++) {
      g.state.rng.seed = seed
      if (prepareAction(g.k, g.state, input).roll.degree === 'success') return
    }
    throw new Error('找不到判定成功的種子')
  }

  it('flirt 成功之後：<trigger> 有行動名字、成功程度與玩家的原話；<natures>、<goals> 每一項有一句說明', async () => {
    const t = makeBodyGame({ seed: 6, world: m6World(), fake: new FakeProvider(), at: { block: M6_BLOCKS.lane, marker: 'F1' } })
    const g = t.game
    warm(g)
    const input: ActionInput = { kind: 'flirt', target: M6_HEBO, text: '我靠過去，笑著請他喝杯酒。' }
    seedSuccess(g, input)
    expect((await g.act(input)).status).toBe('applied')
    const req = t.fake!.requestsFor('scene_gate')[0]!
    const trigger = sectionOf(req, 'trigger')!
    expect(trigger).toContain('誘惑、搭訕（成功）')
    expect(trigger).toContain('玩家寫的：我靠過去，笑著請他喝杯酒。')
    // <input> 不再重複 trigger（待修 0ca）：玩家的原話只在 <trigger>
    expect(inputOf<Rec>(req)).not.toHaveProperty('trigger')
    const natures = sectionOf(req, 'natures')!
    expect(natures).toContain(`mutual：兩情相悅（${NATURE_HINT.mutual}）`)
    expect(natures).toContain(`trade：交易（${NATURE_HINT.trade}）`)
    expect(NATURE_HINT.mutual).toMatch(/調情、搭訕/)
    expect(NATURE_HINT.trade).toMatch(/價碼|報酬|交換/)
    const goals = sectionOf(req, 'goals')!
    for (const id of ['info', 'please', 'obey', 'stall', 'footage']) expect(goals).toContain(`${id}：`)
    expect(goals).toContain(`（${GOAL_HINT.info}）`)
    expect(GOAL_HINT.info).toMatch(/打聽/)
  })

  it('原話和判定的摘要一樣時不重複；沒有原話就沒有那一行', () => {
    const base = { forced: false, trigger: { action: '誘惑、搭訕', degree: 'success', summary: '搭訕' } }
    expect(gateTriggerLine({ ...base, trigger: { ...base.trigger, text: '搭訕' } }, false)).toBe('誘惑、搭訕（成功）：搭訕')
    expect(gateTriggerLine(base, false)).toBe('誘惑、搭訕（成功）：搭訕')
    expect(gateTriggerLine({ ...base, trigger: { ...base.trigger, summary: '他笑了。', text: '搭訕' } }, false)).toBe('誘惑、搭訕（成功）：他笑了。\n玩家寫的：搭訕')
  })

  it('被內容篩選關掉的性質（清單裡沒有）：它的名字、說明與 id 都不出現在請求的任何地方', () => {
    const { game: g } = makeGame({ promptDefaults: PROMPT_DEFAULTS })
    const input = {
      pc: { id: 'pc', name: '你' }, cast: [{ id: 'npc_ann', name: '安', affinity: 25, tags: [] }],
      trigger: { action: '誘惑、搭訕', degree: 'success', summary: '安笑著靠了過來。', text: '搭訕' },
      natures: [{ id: 'mutual', name: '兩情相悅' }, { id: 'trade', name: '交易' }, { id: 'work', name: '工作' }],
      goals: [{ id: 'please', name: '取悅' }], forced: false,
    }
    const { request } = g.prompts.preview('scene_gate', input as never, { adult: true })
    const messages = request.messages.map((m) => m.content).join('\n')
    const all = `${request.system}\n${messages}`
    // 說明文字整句都不在請求的任何地方；性質的名字與 id 不在 user 訊息（system 的城市常駐有「契約人」這個詞，那是用語，不是性質）
    for (const hint of [NATURE_HINT.contract!, NATURE_HINT.forced!]) expect(all, hint).not.toContain(hint)
    for (const word of ['被迫', '契約', 'forced', 'contract']) expect(messages, word).not.toContain(word)
    expect(all).toContain(NATURE_HINT.mutual!)
  })

  it('規則：預設資料與退路都說明「性質照括號的說明選、沒有明確目的就不寫 goal」', () => {
    const framework = ((PROMPT_DEFAULTS.tasks.find((x) => x.task === 'scene_gate')!.sections as Rec).framework as string[]).join('\n')
    expect(framework).toMatch(/括號裡的說明是什麼時候選/)
    expect(framework).toMatch(/沒有明確的目的就不寫/)
    const { game: g } = makeGame()
    const sys = g.prompts.preview('scene_gate', { pc: { id: 'pc', name: '你' }, cast: [], trigger: { action: '誘惑', degree: 'success', summary: '' }, natures: [{ id: 'mutual', name: '兩情相悅' }], goals: [], forced: false } as never, { adult: true }).request.system
    expect(sys).toMatch(/括號裡的說明是什麼時候選/)
  })
})
