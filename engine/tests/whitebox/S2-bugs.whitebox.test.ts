// 白箱 S2（dev/work/long-run-2026-12-23.md 第二節）：測出來的錯的重現。編號對 dev/reports/whitebox/S2.md。
// 每一條是一個找到過的錯的驗收。前提（不該因為別的原因失敗的部分）另外用 it 寫在同一組。
// 全部用假的服務商，不送真的請求。

import { describe, expect, it } from 'vitest'
import type { AiRequest, ProviderSource } from '../../src'
import { FakeProvider, Game, Limiter, parseJsonLoose } from '../../src'
import type { FakeReply, FakeScriptEntry } from '../../src/shell/ai/fakeProvider'
import { goodReply, inputOf } from '../../src/shell/ai/fakeProvider'
import { makeGame } from '../../src/testkit'

const free = (text = '我抬頭看那塊霓虹招牌') => ({ kind: 'free', text })
const tick = (ms = 5) => new Promise<void>((r) => setTimeout(r, ms))
const AUTH: FakeReply = { error: { kind: 'auth', message: 'invalid key' } }
const prose = (text: string): FakeReply => ({ text: `${text}\n<covered></covered>` })

/** 兩個真的來源（「主力」「另一家」），各接一個假的服務商；sent 照順序記「來源:任務」。 */
function twoSources(o: { main?: FakeScriptEntry[]; other?: FakeScriptEntry[]; mainByTask?: Record<string, FakeScriptEntry[]>; ai?: Record<string, unknown> } = {}) {
  const sent: string[] = []
  const sources: Record<string, ProviderSource> = {
    主力: { name: '主力', provider: 'anthropic', model: 'main-1', apiKey: 'k1' },
    另一家: { name: '另一家', provider: 'openai', model: 'other-1', apiKey: 'k2' },
  }
  const make = (source: ProviderSource): FakeProvider => {
    const p = new FakeProvider({ source, script: source.model === 'main-1' ? o.main : o.other, ...(source.name === '主力' && o.mainByTask ? { byTask: o.mainByTask } : {}) })
    const send = p.request.bind(p)
    p.request = (req, signal) => { sent.push(`${source.name}:${req.task}`); return send(req, signal) }
    return p
  }
  const game = new Game({ strict: true, ai: { ai: 1, ...o.ai }, sources, providers: { anthropic: make, openai: make }, idleTimeoutMs: 200 })
  game.newGame({ seed: 7 })
  const { reports: _r, seq: _s, ...rest } = makeGame().game.state
  Object.assign(game.state, rest)
  return { game, sent }
}

// =================================================================================================================================
describe('S2-1：改了設定之後，停在半路的鏈還照開始那一刻的設定跑（AI_TASKS 2.6「關掉 AI」；PROMPTS 2.13 金鑰錯「請到設定的 AI 來源檢查」；AiSettings.ai「關掉時每一步都走程式的退路」）', () => {
  it('前提：判定金鑰錯，停在半路；改的是同一個來源（換金鑰）時，重試用得到新的', async () => {
    const { game, sent } = twoSources({ main: [AUTH] })
    const r = await game.act(free())
    expect(r.status).toBe('paused')
    game.setSources({ 主力: { name: '主力', provider: 'openai', model: 'main-2', apiKey: 'k3' } })
    const again = await game.retryStep('judge')
    expect(again.status).toBe('applied')
    expect(again.run.step('judge').model).toBe('openai/main-2')
    expect(sent.slice(0, 2)).toEqual(['主力:judge', '主力:judge'])
  })

  it('S2-1a 判定停在半路時關掉 AI，再按「用規則代替」：後面的步驟不該再送請求', async () => {
    const { game, fake } = makeGame({ fake: { byTask: { judge: [AUTH] } } })
    expect((await game.act(free())).status).toBe('paused')
    const before = fake!.requests.length
    game.setAiSettings({ ai: 0 })
    await game.useRules('judge')
    await game.textIdle()
    expect(fake!.requests.slice(before).map((r) => r.task)).toEqual([])
  })

  it('S2-1b 判定停在半路時關掉 AI，再按「重試」：不該再送請求', async () => {
    const { game, fake } = makeGame({ fake: { byTask: { judge: [AUTH] } } })
    expect((await game.act(free())).status).toBe('paused')
    const before = fake!.requests.length
    game.setAiSettings({ ai: 0 })
    await game.retryStep('judge')
    await game.textIdle()
    expect(fake!.requests.slice(before).map((r) => r.task)).toEqual([])
  })

  it('S2-1c 判定的來源金鑰錯，把判定改指到另一家再按「重試」：送到新選的那一家', async () => {
    const { game, sent } = twoSources({ main: [AUTH, AUTH, AUTH] })
    expect((await game.act(free())).status).toBe('paused')
    game.setAiSettings({ ai: 1, src: { judge: '另一家', reward: '另一家', narrate: '另一家' } })
    await game.retryStep('judge')
    await game.textIdle()
    expect(sent[1]).toBe('另一家:judge')
  })

  it('S2-1d 正文沒寫成，把寫正文改指到另一家再按「重寫」：送到新選的那一家', async () => {
    const { game, sent } = twoSources({ mainByTask: { narrate: [AUTH, AUTH] } })
    const r = await game.act(free())
    await game.textIdle()
    expect(r.run.textStatus).toBe('failed')
    game.setAiSettings({ ai: 1, src: { narrate: '另一家' } })
    expect(game.rewriteText(r.reports[0]!.id)).toBeNull()
    await game.textIdle()
    expect(sent.filter((s) => s.endsWith(':narrate'))).toEqual(['主力:narrate', '另一家:narrate'])
  })

  it('S2-1e 正文寫好了但不喜歡，把寫正文換到另一家再按「重寫」：送到新選的那一家', async () => {
    const { game, sent } = twoSources()
    const id = (await game.act(free())).reports[0]!.id
    await game.textIdle()
    expect(game.state.reports.at(-1)!.narration?.text).toBeTruthy()
    game.setAiSettings({ ai: 1, src: { narrate: '另一家' } })
    expect(game.rewriteText(id)).toBeNull()
    await game.textIdle()
    expect(sent.filter((s) => s.endsWith(':narrate'))).toEqual(['主力:narrate', '另一家:narrate'])
  })
})

// =================================================================================================================================
describe('S2-2：排隊等名額的請求取消不了（AI_TASKS 2.6「判定中也可以在判定卡上按取消」；2.9「寫作中可以停止」；第 8 節「同時跑的請求數上限是 3，超過的排隊」）', () => {
  /** 三條正文卡著不回（佔滿三個名額）。 */
  const full = async (narrate: FakeScriptEntry[] = []) => {
    const t = makeGame({ idleTimeoutMs: 400, ai: { ai: 1, retry: { '*': 0 } }, fake: { byTask: { narrate: [{ hang: true }, { hang: true }, { hang: true }, ...narrate] } } })
    for (let i = 0; i < 3; i++) expect((await t.game.act(free())).status).toBe('applied')
    await tick()
    return t
  }

  it('前提：名額滿的時候，下一次判定的請求真的還沒送出；名額空出來就照常取消', async () => {
    const { game, fake } = await full()
    const p = game.act(free())
    await tick()
    expect(fake!.requestsFor('judge')).toHaveLength(3)
    expect(game.lastRun!.status).toBe('running')
    const before = game.state.reports.length
    game.cancelJudging()
    game.stopAllText()
    expect((await p).status).toBe('cancelled')
    expect(fake!.requestsFor('judge')).toHaveLength(3)
    expect(game.state.reports).toHaveLength(before)
  })

  it('S2-2a 判定在排隊時按取消：馬上取消，不必等背景的正文讓出名額', async () => {
    const { game } = await full()
    const p = game.act(free()).then((r) => r.status as string)
    await tick()
    game.cancelJudging()
    const first = await Promise.race([p, tick(100).then(() => '還在判定')])
    const block = game.judgeBlock()
    game.stopAllText()
    await p
    expect([first, block]).toEqual(['cancelled', null])
  })

  it('S2-2b 正文在排隊時按停止：那一則馬上標成已停止', async () => {
    const { game, fake } = makeGame({ idleTimeoutMs: 400, ai: { ai: 1, retry: { '*': 0 } }, fake: { byTask: { narrate: [{ networkError: 'x' }] } } })
    const id = (await game.act(free())).reports[0]!.id
    await game.textIdle()
    expect(game.liveText(id)?.status).toBe('failed')
    // 三個名額都被別的背景請求佔著時按重寫
    const { limiter } = game as unknown as { limiter: Limiter }
    let open!: () => void
    const gate = new Promise<void>((r) => { open = r })
    const others = [1, 2, 3].map(() => limiter.run(() => gate))
    expect(game.rewriteText(id)).toBeNull()
    await tick()
    const sent = fake!.requestsFor('narrate').length
    const stopped = game.stopText(id)
    await tick(50)
    const status = game.liveText(id)?.status
    open()
    await Promise.all(others)
    await game.textIdle()
    expect([sent, stopped, status]).toEqual([1, true, 'cancelled'])
  })
})

// =================================================================================================================================
describe('S2-3：潤色被拒絕、金鑰錯、請求錯時，已經寫好的正文整段丟掉（PROMPTS 5.2 polish「退路是原文照樣留著」；AI_TASKS 5.3「其他任務自動用規則代替」）', () => {
  const run = async (polish: FakeReply) => {
    const { game } = makeGame({ ai: { ai: 1, polish: { free: 1 }, retry: { '*': 0 } }, idleTimeoutMs: 30, fake: { byTask: { narrate: [prose('雨水把霓虹沖成一條河。')], polish: [polish] } } })
    const r = await game.act(free())
    await game.textIdle()
    return { status: r.run.textStatus, text: game.state.reports.at(-1)!.narration?.text }
  }

  it('前提：潤色逾時、空白、斷線時照用寫好的那一段', async () => {
    for (const bad of [{ hang: true }, { text: '' }, { networkError: 'x' }, { breakAfter: 2, text: '改過的正文' }] as FakeReply[]) expect(await run(bad), JSON.stringify(bad)).toEqual({ status: 'done', text: '雨水把霓虹沖成一條河。' })
  })

  it('S2-3a 潤色被服務商拒絕：照用寫好的那一段', async () => {
    expect((await run({ refusal: true })).text).toBe('雨水把霓虹沖成一條河。')
  })

  it('S2-3b 潤色的來源金鑰錯、模型名稱錯：照用寫好的那一段', async () => {
    expect([(await run(AUTH)).text, (await run({ error: { kind: 'bad_request' } })).text]).toEqual(['雨水把霓虹沖成一條河。', '雨水把霓虹沖成一條河。'])
  })

  it('不變式 4463 S2-3 潤色沒成功時給玩家一句提示（W2）；潤色成功不提示', async () => {
    const notices = async (polish: FakeReply) => {
      const { game } = makeGame({ ai: { ai: 1, polish: { free: 1 }, retry: { '*': 0 } }, fake: { byTask: { narrate: [prose('雨水把霓虹沖成一條河。')], polish: [polish] } } })
      const got: string[] = []
      game.onNotice((t) => got.push(t))
      await game.act(free())
      await game.textIdle()
      return got
    }
    for (const bad of [{ refusal: true }, AUTH, { networkError: 'x' }] as FakeReply[]) {
      expect(await notices(bad), JSON.stringify(bad)).toEqual([expect.stringMatching(/^潤色沒有成功，保留潤色前的正文（.+）。$/)])
    }
    expect(await notices(prose('改過的正文。'))).toEqual([])
  })
})

// =================================================================================================================================
describe('S2-4：重擲之後判定沒成，再重擲或用規則代替，考的東西就變了（不變式 3177「重擲只換骰子，技能、屬性、DC 沿用上一次的判定」）', () => {
  /** 第一次判定：屬性改成身體、DC 比參考高 2。之後照 then。 */
  const setup = (then: FakeScriptEntry[]) => makeGame({ ai: { ai: 1, retry: { '*': 0 } }, fake: { byTask: { judge: [
    (req: AiRequest) => ({ json: { ...(goodReply(req).json as object), attr: 'body', dc: inputOf<{ ref_dc: number }>(req).ref_dc + 2 } }), ...then,
  ] } } })
  const rollOf = (r: { reports: Array<{ timeline: Array<{ roll?: { attr?: string; dc?: number } }> }> }) => { const x = r.reports[0]!.timeline[0]!.roll!; return { attr: x.attr, dc: x.dc } }

  it('前提：重擲一次、判定成功時，屬性與 DC 照上一次的；判定失敗之後按重試也照上一次的', async () => {
    const a = setup([])
    const first = rollOf(await a.game.act(free()))
    expect(first.attr).toBe('body')
    expect(rollOf(await a.game.reroll())).toEqual(first)
    const b = setup([{ networkError: 'x' }])
    await b.game.act(free())
    expect((await b.game.reroll()).status).toBe('paused')
    expect(rollOf(await b.game.retryStep('judge'))).toEqual(first)
  })

  it('S2-4a 重擲後判定斷線，再按一次重擲：屬性與 DC 還是照最早那一次的', async () => {
    const { game } = setup([{ networkError: 'x' }])
    const first = rollOf(await game.act(free()))
    expect((await game.reroll()).status).toBe('paused')
    expect(rollOf(await game.reroll())).toEqual(first)
  })

  it('S2-4b 重擲後判定斷線，按用規則代替：屬性與 DC 還是照上一次的', async () => {
    const { game } = setup([{ networkError: 'x' }])
    const first = rollOf(await game.act(free()))
    expect((await game.reroll()).status).toBe('paused')
    expect(rollOf(await game.useRules('judge'))).toEqual(first)
  })
})

// =================================================================================================================================
describe('S2-5：模型只回了思考、沒有正文時，思考被當成正文存進紀錄（PROMPTS 6.8「刪掉 <think…>」；regex.ts「只開了頭沒有收尾的思考（被截斷）：整段拿掉」）', () => {
  const run = async (text: string) => {
    const { game } = makeGame({ ai: { ai: 1, retry: { '*': 0 } }, fake: { byTask: { narrate: [{ text }] } } })
    const r = await game.act(free())
    await game.textIdle()
    return { status: r.run.textStatus, text: game.state.reports.at(-1)!.narration?.text }
  }

  it('前提：思考後面有正文時只留正文；完全空白的回應算沒寫成', async () => {
    expect(await run('<think>先想一下。</think>雨停了。')).toEqual({ status: 'done', text: '雨停了。' })
    expect(await run('  \n<covered></covered>')).toEqual({ status: 'failed', text: undefined })
  })

  it('S2-5a 思考寫到一半就到輸出上限（<think> 沒有收尾）：算沒寫成，不把思考存成正文', async () => {
    expect(await run('<think>The user wants a short scene about a neon sign, so')).toEqual({ status: 'failed', text: undefined })
  })

  it('S2-5b 只有一段完整的思考、後面什麼都沒有：算沒寫成，不把思考存成正文', async () => {
    expect(await run('<think>先想一下要怎麼寫。</think>')).toEqual({ status: 'failed', text: undefined })
  })
})

// =================================================================================================================================
describe('S2-6：思考寫在回應裡的模型，思考裡有大括號時判定永遠讀不出來（AI_TASKS 第 8 節「不支援結構化輸出的服務商改成只回 JSON 加上程式解析」）', () => {
  it('前提：思考裡沒有大括號時讀得出來', () => {
    expect(parseJsonLoose('<think>想好了。</think>\n{"degree":"success"}')).toEqual({ degree: 'success' })
  })

  it('S2-6 思考裡先寫了一份草稿的 JSON，後面才是答案：讀後面那一份', () => {
    expect(parseJsonLoose('<think>大概是 {"degree":"fail"} 吧，不對，骰子夠高。</think>\n{"degree":"success"}')).toEqual({ degree: 'success' })
  })
})

// =================================================================================================================================
describe('S2-7：名額的計算有空隙，同時跑的請求會超過上限（AI_TASKS 2.2、第 8 節「同時跑的請求數上限是 3」）', () => {
  it('S2-7 有人在排隊時，前一個剛結束的那一刻又來一個：同時跑的還是不超過上限', async () => {
    const l = new Limiter(1)
    let open!: () => void
    const gate = new Promise<void>((r) => { open = r })
    const a = l.run(() => gate)
    const b = l.run(() => tick(1))
    open()
    const c = Promise.resolve().then(() => l.run(() => tick(1)))
    await Promise.all([a, b, c])
    expect(l.peak).toBe(1)
  })
})
