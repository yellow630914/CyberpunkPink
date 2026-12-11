// 待修 0aw（dev/work/0aw-ai-followups.md）：0s 真 AI 白箱的四件後續。
//   #26 打工第一次上班才生的雇主，算關係看得到他。
// 全部用假的服務商，不打真的 API。

import { describe, expect, it } from 'vitest'
import type { ActionInput, AiRequest, ContentPack, Game } from '../../src'
import { FakeProvider, inputOf, meterOf, prepareAction, sectionOf } from '../../src'
import { interactInput } from '../../src/features/npcs/interact'
import { knows } from '../../src/features/npcs'
import { sceneRawOf } from '../../src/features/scene'
import type { FakeReply, FakeScriptEntry } from '../../src/shell/ai/fakeProvider'
import { jobStateOf, shift } from '../../src/features/work'
import { arrive } from '../../src/features/world'
import { CITY_PC, M6_BLOCKS, M6_HEBO, m6World, makeBodyGame, makeGame, makeWorldGame } from '../../src/testkit'
import { PROMPT_DEFAULTS } from '../../data/prompts'

/** 0g8：誘惑要親密度到門檻（預設 10，0gl；或傾向相合）才會問 scene_gate；這些測試要驗的是 scene_gate 之後的事，先把對象的親密度設到 20（高過預設門檻）。 */
const warm = (g: Game, id: string = M6_HEBO): void => {
  g.commit({ kind: 'action', action: 'test.affinity', location: {}, party: [], timeline: [], changes: [{ op: 'meter', kind: 'affinity', key: id, set: 20 }], outcome: { result: 'ok', summary: '（測試）親密度 20' } } as never)
}

type Rec = Record<string, any>

describe('不變式 2838：打工第一次上班才生的雇主，算關係看得到他（待修 #26）', () => {
  const ROLE_JOB: Rec = {
    id: 'j_aw_shop', name: '顧店', facility: 'fac_shop', district: 'tw_hive', wage: 10, pay: 'cash',
    employer_role: { title: '店長', gen: { gender: 'female', age: [30, 40] } },
    stages: [{ name: '店員', mult: 1 }, { name: '副店長', mult: 1.5, need: { hours: 16, affinity: 20 } }],
  }
  const PACK: ContentPack = { id: 'aw', content: { job: [ROLE_JOB] } as unknown as ContentPack['content'] }
  const make = (o: { byTask?: Record<string, FakeScriptEntry[]>; ai?: Rec } = {}) => {
    const t = makeWorldGame({ content: [PACK], seed: 5, pc: CITY_PC, fake: { byTask: o.byTask ?? { relate: [{ json: { items: [] } }, { json: { items: [] } }] } }, ai: { ai: 1, ...o.ai } })
    t.game.commit(arrive(t.game.k, t.game.state, 'tw_market', 'F1'))
    return t
  }

  it('第一次上班：relate 不是 skipped，問 AI 的 <cast> 有新生的雇主；他的 id 是記在工作狀態上的那一位', async () => {
    const { game, fake } = make()
    const r = await game.commitNarrated(shift(game.k, game.state, 'j_aw_shop', 2), { mode: 'new' })
    expect(r.status).toBe('applied')
    const boss = jobStateOf(game.state, 'j_aw_shop').employer!
    expect(boss).toMatch(/^emp_/)
    expect(r.run.steps.find((s) => s.id === 'relate')?.status).not.toBe('skipped')
    const input = JSON.parse(sectionOf(fake!.requestsFor('relate')[0]!, 'input')!) as Rec
    expect((input.cast as Rec[]).map((c) => c.id)).toEqual([boss])
  })

  it('第二次上班（他已經在狀態裡）照舊算他', async () => {
    const { game, fake } = make()
    await game.commitNarrated(shift(game.k, game.state, 'j_aw_shop', 2), { mode: 'new' })
    await game.commitNarrated(shift(game.k, game.state, 'j_aw_shop', 2), { mode: 'new' })
    const boss = jobStateOf(game.state, 'j_aw_shop').employer!
    const input = JSON.parse(sectionOf(fake!.requestsFor('relate')[1]!, 'input')!) as Rec
    expect((input.cast as Rec[]).map((c) => c.id)).toEqual([boss])
  })

  it('算關係交的雇主變更接在生人之後套用：第一次上班 AI 給他 +3 與一句記憶，記憶接在生人之後、親密度只有班自己的那一筆（0bp）', async () => {
    const reply = (req: AiRequest): FakeReply => {
      const input = JSON.parse(sectionOf(req, 'input')!) as Rec
      return { json: { items: [{ id: input.cast[0].id, amount: 3, memory: '她看你把貨架理得很整齊。' }] } }
    }
    const { game } = make({ byTask: { relate: [reply] } })
    const r = await game.commitNarrated(shift(game.k, game.state, 'j_aw_shop', 2), { mode: 'new' })
    expect(r.status).toBe('applied')
    const boss = jobStateOf(game.state, 'j_aw_shop').employer!
    const rep = r.reports[0]!
    const ops = rep.changes.map((c) => c.op)
    expect(ops.indexOf('actor.add')).toBeGreaterThanOrEqual(0)
    // 算關係交的共同記憶排在生人之後（amount 的 +3 不再另加：班自己已經給了雇主親密度，0bp）
    expect(ops.indexOf('actor.add')).toBeLessThan(rep.changes.findIndex((c) => JSON.stringify(c).includes('她看你把貨架理得很整齊')))
    expect(game.state.actors[boss]).toBeTruthy()
    expect(meterOf(game.k, game.state, 'affinity', boss)).toBe(1)
    expect((rep.narration!.results ?? []).join('')).toContain('她看你把貨架理得很整齊')
  })

  it('AI 關著：套用的和功能交的逐位元組相同（草稿生了人也一樣，不多不少）', async () => {
    const on = make({ ai: { ai: 0 } })
    const d = shift(on.game.k, on.game.state, 'j_aw_shop', 2)
    const r = await on.game.commitNarrated(structuredClone(d), { mode: 'new' })
    expect(r.reports[0]!.changes.filter((c) => c.op !== 'chain')).toEqual(d.changes)
  })
})

// =================================================================================================================================
describe('不變式 2839：對還不是角色的人做會進場景的行動，先認識他再問進不進場景（待修 #27）', () => {
  const seedSuccess = (g: Game, input: ActionInput) => {
    let seed = 1
    for (; seed < 2000; seed++) {
      g.state.rng.seed = seed
      if (prepareAction(g.k, g.state, input).roll.degree === 'success') return
    }
    throw new Error('找不到判定成功的種子')
  }
  const world = () => makeBodyGame({ seed: 6, world: m6World(), fake: new FakeProvider(), at: { block: M6_BLOCKS.lane, marker: 'F1' } })

  it('npc_seduce：何伯還不是角色，判定成功：起手先認識他（報告最前面是認識的變更），問得到 scene_gate，對象是他', async () => {
    const t = world()
    const g = t.game
    expect(g.state.actors[M6_HEBO]).toBeUndefined()
    warm(g)
    const input = interactInput(g.k, g.state, 'npc_seduce', M6_HEBO)
    seedSuccess(g, input)
    const r = await g.act(input)
    expect(r.status, r.reason).toBe('applied')
    expect(r.run.template.chain).toBe('adult_action')
    expect(r.run.steps.find((s) => s.id === 'gate')?.status).not.toBe('skipped')
    const gate = t.fake!.requestsFor('scene_gate')
    expect(gate).toHaveLength(1)
    expect(inputOf<{ cast: Array<{ id: string }> }>(gate[0]!).cast.map((c) => c.id)).toEqual([M6_HEBO])
    expect(g.state.actors[M6_HEBO]).toBeDefined()
    expect(knows(g.state, M6_HEBO)).toBe(true)
    // 假的服務商的 scene_gate 照 <input> 回進場景：場景開起來，對象是他
    expect(sceneRawOf(g.state)?.seats.some((x) => x.id === M6_HEBO) ?? false).toBe(true)
  })

  it('flirt（資料裡的誘惑、搭訕）：一樣，起手先認識他，問得到 scene_gate', async () => {
    const t = world()
    const g = t.game
    warm(g)
    const input: ActionInput = { kind: 'flirt', target: M6_HEBO, text: '搭訕' }
    seedSuccess(g, input)
    const r = await g.act(input)
    expect(r.status, r.reason).toBe('applied')
    expect(t.fake!.requestsFor('scene_gate')).toHaveLength(1)
    expect(knows(g.state, M6_HEBO)).toBe(true)
    expect(sceneRawOf(g.state)?.seats.some((x) => x.id === M6_HEBO) ?? false).toBe(true)
  })

  it('已經認識的人不再多認識一次（起手是空的）；對象查不到、或不寫對象：照舊，不丟錯、不問 scene_gate', async () => {
    const t = world()
    const g = t.game
    const a: ActionInput = { kind: 'flirt', target: M6_HEBO, text: '搭訕' }
    expect(g.k.actions.get('flirt')!.prelude!(g.state, a).length).toBeGreaterThan(0)
    seedSuccess(g, a)
    await g.act(a)
    expect(g.k.actions.get('flirt')!.prelude!(g.state, a)).toEqual([])
    const u = world()
    for (const input of [{ kind: 'flirt', target: 'nobody_here', text: '搭訕' }, { kind: 'flirt', text: '朝空氣放電' }] as ActionInput[]) {
      expect(u.game.k.actions.get('flirt')!.prelude!(u.game.state, input)).toEqual([])
      seedSuccess(u.game, input)
      expect((await u.game.act(input)).status).toBe('applied')
    }
    expect(u.fake!.requestsFor('scene_gate')).toHaveLength(0)
  })
})

// =================================================================================================================================
describe('不變式 2840：scene_gate 的請求不帶成人場景的寫正文規則（adult_scene）；其他場景任務照舊帶', () => {
  const MARK = '這一場的經過以場景紀錄為準'
  const NATURES = [{ id: 'mutual', name: '兩情相悅' }, { id: 'trade', name: '交易' }]
  const gateInput = { pc: { id: 'pc', name: '你' }, cast: [{ id: 'npc_ann', name: '安', affinity: 25, tags: [] }], trigger: { action: '誘惑', degree: 'success', summary: '安笑著靠了過來。' }, natures: NATURES, goals: [] }
  const systemOf = (task: string, input: unknown, defaults: boolean): string => {
    const { game: g } = makeGame(defaults ? { promptDefaults: PROMPT_DEFAULTS } : {})
    return g.prompts.preview(task, input, { adult: true }).request.system
  }

  for (const defaults of [false, true]) {
    it(`${defaults ? '預設資料' : '程式的退路文字'}：scene_gate 走成人路由，system 沒有 adult_scene 那一塊；scene_talk（同一批成人任務）還有`, () => {
      const gate = systemOf('scene_gate', gateInput, defaults)
      expect(gate).not.toContain(MARK)
      expect(gate).not.toContain('<adult_scene>')
      if (defaults) {
        // 預設資料有這一塊：scene_turn 帶它，證明上面不是因為資料裡沒有
        const turn = makeGame({ promptDefaults: PROMPT_DEFAULTS }).game.prompts.preview('scene_talk', { talk: { text: '今晚留下來。', speaker: { id: 'pc', name: '你' }, target: { id: 'npc_ann', name: '安' } }, scene: {} } as never, { adult: true }).request.system
        expect(turn).toContain(MARK)
      }
    })
  }

  it('scene_gate 還是成人路由（硬規則 H12、輸出格式、H5 都在）', () => {
    const sys = systemOf('scene_gate', gateInput, true)
    expect(sys).toContain('submit_scene_gate')
    expect(sys).toContain('H12')
  })

  it('提示詞的預設資料版本不低於 0.3.5（0bi 升到 0.3.6）；narrate 的規則多了「身體的感受只寫報告與 <results> 裡有的」（待修 #28）', () => {
    const [maj, min, pat] = PROMPT_DEFAULTS.version.split('.').map(Number)
    expect(maj! * 10000 + min! * 100 + pat!).toBeGreaterThanOrEqual(305)
    const narrate = PROMPT_DEFAULTS.tasks.find((t) => t.task === 'narrate')!
    const lines = (narrate.sections as Record<string, string | string[]>).execution as string[]
    expect(lines.some((l) => l.includes('身體的感受只寫報告與 <results> 裡有的') && l.includes('沒有的不要編'))).toBe(true)
    const { game: g } = makeGame({ promptDefaults: PROMPT_DEFAULTS })
    const req = g.prompts.preview('narrate', { mode: 'new', report: { action: '睡一覺' }, results: ['你睡了六個小時。'] } as never, {}).request
    expect(req.system).toContain('沒有的不要編')
  })
})
