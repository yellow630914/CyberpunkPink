// 0ds（dev/work/0ds-whalefall-arrive.md；dev/adr/0100；待修 0ds，測試 session 0cr 真 AI 重驗）：自由行動「我前往鯨落」判定去不了（位置沒變），正文卻寫成走過去。不變式 2925、2926。
//   1. 算回報交了現在去不了的「前往」（街區存在、驗證不過）：不整批退回重試，那一筆拿掉、換成一行「沒去成」的結果（原因照效果自己的說法），位置不變；
//      進 <results>、報告的結果；寫正文要寫到它。不認得的街區 id 照舊退回重試（AI 寫錯）。去得了的「前往」照舊移動。
//   2. 寫正文的 report 多 stay.not_reached：玩家的話提到某個街區或區的名字、這一步位置卻沒變（算回報沒有 location 的變更）。沒提到、或位置變了就沒有這個鍵。
//   3. system 一直有 <report> 的 stay 的說明句（STAY_RULE，預設資料的 stay 段）；提示詞 0.3.15。
// 假的服務商；內容用測試自帶的最小資料（一個「前往」替身：b_net 現在去不了、b_ok 去得了）。

import { describe, expect, it } from 'vitest'
import type { Change, ContentPack, Feature } from '../../src'
import { PROMPT_DEFAULTS } from '../../data'
import { FakeProvider, inputOf, sectionOf } from '../../src/shell/ai/fakeProvider'
import { NARRATE_PROMPT, STAY_RULE, splitStuckMoves, stayPart } from '../../src/shell/ai/freeAction'
import { effectCtx } from '../../src'
import { makeGame } from '../../src/testkit'

type Rec = Record<string, any>

const WHY = '鯨落在內海裡，要從潛入的去處進去'
/** 測試替身：兩種內容（block、district）與效果 move：b_net 進不去，b_ok 進得去（改 location）。 */
const WORLD: Feature = {
  id: 'ds_world',
  install(k) {
    for (const kind of ['block', 'district']) k.content.defineKind({ kind, owner: 'ds_world', validate: () => [] })
    k.effects.register<Rec & { kind: string }>({
      kind: 'move', owner: 'ds_world',
      validate: (raw) => (raw.block === 'b_net' ? [WHY] : raw.block === 'b_ok' ? [] : [`沒有 ${String(raw.block)} 這塊街區`]),
      toChanges: (e) => [{ op: 'location', to: { district: 'd_real', block: e.block } } as Change],
      describe: (e) => `前往：${String(e.block)}`,
    })
  },
}
const CONTENT = {
  id: 'ds_content',
  content: {
    district: [{ id: 'd_real', name: '現實區' }, { id: 'd_net', name: '內海' }],
    block: [{ id: 'b_here', name: '潛艙店街' }, { id: 'b_ok', name: '西門口' }, { id: 'b_net', name: '鯨落' }],
  },
} as unknown as ContentPack

const judge = (req: Parameters<typeof inputOf>[0]) => {
  const i = inputOf<{ roll: { degree: string }; ref_dc: number }>(req)
  return { json: { degree: i.roll.degree, dc: i.ref_dc, reason: '照骰子。', twist: '', minutes: 10 } }
}
const reward = (block: string) => ({ json: { items: [{ kind: 'move', block, from: { source: 'degree' } }] } })

function setup(rewardReply: unknown) {
  const t = makeGame({ features: [WORLD], content: [CONTENT], fake: { byTask: { judge: [judge as never], reward: [rewardReply as never, rewardReply as never, rewardReply as never] } } })
  t.game.state.location = { district: 'd_real', block: 'b_here' }
  return t
}
const narrateReq = (fake: FakeProvider | null) => fake!.requestsFor('narrate')[0]!

describe('0ds 1：去不了的「前往」換成一行沒去成的結果', () => {
  it('算回報交了前往鯨落：不退回重試（reward 只問一次）、位置不變、結果有「沒去成」與原因、寫正文的 <results> 帶著它', async () => {
    const { game, fake } = setup(reward('b_net'))
    const r = await game.act({ kind: 'free', text: '我前往鯨落' })
    expect(r.status).toBe('applied')
    expect(r.run.steps.find((s) => s.id === 'reward')).toMatchObject({ status: 'done' })
    expect(fake!.requestsFor('reward')).toHaveLength(1)
    expect(game.state.location).toMatchObject({ district: 'd_real', block: 'b_here' })
    const results = r.reports[0]!.narration!.results
    expect(results).toContain(`想前往鯨落，但沒去成：${WHY}。人還在原來的地方，沒有移動。`)
    expect(sectionOf(narrateReq(fake), 'results')).toContain('沒去成')
    expect(r.reports[0]!.changes.some((c) => c.op === 'location')).toBe(false)
  })

  it('去得了的前往照舊移動；那一份沒有「沒去成」', async () => {
    const { game, fake } = setup(reward('b_ok'))
    const r = await game.act({ kind: 'free', text: '我前往西門口' })
    expect(r.status).toBe('applied')
    expect(game.state.location).toMatchObject({ block: 'b_ok' })
    expect(r.reports[0]!.narration!.results!.join('\n')).not.toContain('沒去成')
    expect(sectionOf(narrateReq(fake), 'results')).not.toContain('沒去成')
    expect(inputOf<{ report: Rec }>(narrateReq(fake)).report.stay).toBeUndefined()
  })

  it('不認得的街區 id 照舊整批退回重試（AI 寫錯，不是去不了）', async () => {
    const { game, fake } = setup(reward('b_nowhere'))
    await game.act({ kind: 'free', text: '我前往某處' })
    expect(fake!.requestsFor('reward').length).toBeGreaterThan(1)
  })

  it('splitStuckMoves：只拿掉去不了的那一筆，其餘（別種效果、去得了的前往）原樣留著', () => {
    const { game } = setup(reward('b_net'))
    const ctx = effectCtx(game.k, game.state, { source: 'player' })
    const keep = { kind: 'move', block: 'b_ok' }
    const out = splitStuckMoves(game.k, [{ kind: 'move', block: 'b_net' }, keep, { kind: 'move', block: 'b_nowhere' }], ctx)
    expect(out.kept).toEqual([keep, { kind: 'move', block: 'b_nowhere' }])
    expect(out.stuck).toEqual([`想前往鯨落，但沒去成：${WHY}。人還在原來的地方，沒有移動。`])
  })
})

describe('0ds 2：寫正文的 report.stay', () => {
  it('玩家的話提到鯨落、位置沒變：report.stay.not_reached 有「鯨落」（就算算回報什麼都沒交）', async () => {
    const { game, fake } = setup({ json: { items: [] } })
    await game.act({ kind: 'free', text: '我前往鯨落' })
    expect(inputOf<{ report: Rec }>(narrateReq(fake)).report.stay).toEqual({ not_reached: ['鯨落'] })
  })

  it('沒提到任何地方、或提到的就是現在站的街區：沒有這個鍵（請求和以前相同）', async () => {
    const { game, fake } = setup({ json: { items: [] } })
    await game.act({ kind: 'free', text: '看看四周' })
    expect(Object.keys(inputOf<{ report: Rec }>(narrateReq(fake)).report)).not.toContain('stay')
    const { game: g2 } = setup({ json: { items: [] } })
    expect(stayPart(g2.k, g2.state, '我在潛艙店街看看', [])).toEqual({})
  })

  it('stayPart：位置變了（有 location 的變更）沒有；最多三個、不重複；沒有話也沒有', () => {
    const { game } = setup({ json: { items: [] } })
    const text = '我想去鯨落、西門口、內海、現實區，還有鯨落'
    expect(stayPart(game.k, game.state, text, [{ op: 'location', to: { district: 'd', block: 'b' } } as Change])).toEqual({})
    const got = stayPart(game.k, game.state, text, []).stay!.not_reached
    expect(got).toHaveLength(3)
    expect(new Set(got).size).toBe(3)
    expect(stayPart(game.k, game.state, undefined, [])).toEqual({})
  })
})

describe('0ds 3：system 講 stay、提示詞 0.3.15', () => {
  it('STAY_RULE 有「位置沒有變」「不寫成已經走到」；預設資料與程式的退路文字都有同一句', () => {
    for (const key of ['not_reached', '位置沒有變', '留在原地', '不寫成已經走到']) expect(STAY_RULE).toContain(key)
    const data = PROMPT_DEFAULTS.tasks.find((t) => t.task === 'narrate')!.sections as Rec
    expect(data.stay).toBe(STAY_RULE)
    expect(JSON.stringify(NARRATE_PROMPT)).toContain('stay')
  })

  it('預設資料的版本是 0.3.15 以上；請求的 system 有 stay 那一句', async () => {
    const [maj, min, pat] = PROMPT_DEFAULTS.version.split('.').map(Number) as [number, number, number]
    expect(maj * 1_000_000 + min * 1000 + pat).toBeGreaterThanOrEqual(3015)
    const t = makeGame({ features: [WORLD], content: [CONTENT], promptDefaults: PROMPT_DEFAULTS, fake: { byTask: { judge: [judge as never] } } })
    await t.game.act({ kind: 'free', text: '看看四周' })
    const req = t.fake!.requestsFor('narrate')[0]!
    expect(req.system).toContain('<report> 的 stay')
  })
})
