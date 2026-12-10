// 0eb（dev/work/0eb-texts-idle.md；dev/adr/0104；測試 session T1）：Game.textsIdle() 等到所有寫正文的工作都結束。不變式（待編號）。
// 以前 textsIdle 只等文字槽（Filler），開場白的錨（0cw）與 rewriteText 回來時還在 writing，8～11 秒後才寫好；
// textIdle 只等日誌那幾條，散文槽空轉 64 輪就回來。現在兩個名字是同一件事：每一條寫正文的路開始時把自己那一份工作登記在
// Game 的登記處（shell/work.ts 的 WorkSet），idle 等到登記的全部落定（寫好、失敗、被拒、逾時、被停掉都算）。
// 全部用假的服務商：hold 讓串流停在一半，測試放行之前 textsIdle 不能回來。

import { describe, expect, it, vi } from 'vitest'
import type { AiRequest, Change, Feature, ReportDraft } from '../../src'
import { Game, MORE_TEXT_JOIN, REPORT_SELF, reportProse } from '../../src'
import type { FakeReply } from '../../src/shell/ai/fakeProvider'
import { inputOf } from '../../src/shell/ai/fakeProvider'
import { IDLE_ROUNDS, WorkSet } from '../../src/shell/work'
import { makeGame } from '../../src/testkit'

/** 一個由測試放行的閘門（FakeReply.hold）。 */
function gate() {
  let release!: () => void
  const promise = new Promise<void>((r) => { release = r })
  return { promise, release }
}

/** 寫正文的回應：正文 + 每一行都寫到的 <covered>。 */
const narrateWith = (text: string, extra: Partial<FakeReply> = {}) => (req: AiRequest): FakeReply => {
  const results = inputOf<{ results?: string[] }>(req).results ?? []
  return { text: `${text}\n<covered>${results.map((_, i) => i + 1).join(',')}</covered>`, ...extra }
}

const PROSE_A = '雨下得很大，霓虹在積水裡碎成一片一片的粉色，你縮著肩膀走過天橋，橋下的車流像一條發光的河。'
const PROSE_B = '巷口的自動販賣機吐出一罐熱咖啡，罐身印著已經倒閉的公司標誌。你握著它，手心慢慢暖起來。'
const free = (text = '我抬頭看那塊霓虹招牌') => ({ kind: 'free', text })
/** 閘門等得到的閒置上限（hold 停在一半的時候不能先逾時）。 */
const SLOW = 5000

const pause = (ms = 30) => new Promise((r) => setTimeout(r, ms))

/** 開始等 idle，記下它什麼時候回來。 */
function watchIdle(wait: () => Promise<void>) {
  const box = { done: false, promise: Promise.resolve() }
  box.promise = wait().then(() => { box.done = true })
  return box
}

/** 開局的一份（開場白的錨）：沒有任務鏈的系統紀錄，AI 開著時合成開場白寫回它。 */
const WAKE: ReportDraft = {
  kind: 'system', action: 'eb.wake', location: {}, party: [], timeline: [{ layer: 'meat', text: '你在床上醒來。' }], changes: [], outcome: { result: 'ok', summary: '你醒了。' },
}

/** 開一局帶開場白的（makeGame 的那一局換成有 setup 的）。回傳錨的 id。 */
function opening(game: Game): string {
  game.newGame({ seed: 31, setup: () => WAKE })
  const anchor = game.state.reports.find((r) => r.action === 'eb.wake')!
  expect(anchor.narration?.covers).toBeDefined()
  return anchor.id
}

const textOf = (game: Game, id: string) => game.state.reports.find((r) => r.id === id)?.narration?.text

// =================================================================================================================================
describe('0eb ①：textsIdle 等到每一條寫正文的路寫完（回來時那一則不是 writing）', () => {
  it('開場白的錨（0cw，writeFromInput）', async () => {
    const hold = gate()
    const { game } = makeGame({ idleTimeoutMs: SLOW, fake: { byTask: { narrate: [narrateWith(PROSE_A, { hold: hold.promise })] } } })
    const id = opening(game)
    expect(game.textInfo(id)?.status).toBe('writing')
    const idle = watchIdle(() => game.textsIdle())
    await vi.waitFor(() => expect(game.liveText(id)?.text).not.toBe(''))
    await pause()
    expect(idle.done).toBe(false)
    hold.release()
    await idle.promise
    expect(game.textInfo(id)?.status).toBe('written')
    expect(textOf(game, id)).toBe(PROSE_A)
  })

  it('rewriteText：還在記憶體裡的鏈整段重跑（ChainRun.retryText）', async () => {
    const hold = gate()
    const { game } = makeGame({ idleTimeoutMs: SLOW, fake: { byTask: { narrate: [narrateWith(PROSE_A), narrateWith(PROSE_B, { hold: hold.promise })] } } })
    const r = await game.act(free())
    const id = r.reports[0]!.id
    await game.textsIdle()
    expect(textOf(game, id)).toBe(PROSE_A)
    expect(game.rewriteText(id)).toBeNull()
    expect(game.textInfo(id)?.status).toBe('written') // 舊的正文還在，重寫的那一筆在即時正文
    expect(game.liveText(id)?.status).toBe('writing')
    const idle = watchIdle(() => game.textsIdle())
    await pause()
    expect(idle.done).toBe(false)
    hold.release()
    await idle.promise
    expect(game.liveText(id)).toBeNull()
    expect(textOf(game, id)).toBe(PROSE_B)
  })

  it('rewriteText：照報告寫一段新的（讀檔之後；writeFromInput 的 rewrite）', async () => {
    const hold = gate()
    const { game } = makeGame({ idleTimeoutMs: SLOW, fake: { byTask: { narrate: [narrateWith(PROSE_A), narrateWith(PROSE_B, { hold: hold.promise })] } } })
    const r = await game.act(free())
    const id = r.reports[0]!.id
    await game.textsIdle()
    expect(game.load(game.save())).toBeNull()
    expect(game.rewriteText(id)).toBeNull()
    expect(game.liveText(id)?.status).toBe('writing')
    const idle = watchIdle(() => game.textsIdle())
    await pause()
    expect(idle.done).toBe(false)
    hold.release()
    await idle.promise
    expect(game.liveText(id)).toBeNull()
    expect(textOf(game, id)).toBe(PROSE_B)
  })

  it('rewriteText：開場白的錨沒寫成之後重寫（照樣是開場白）', async () => {
    const hold = gate()
    const { game } = makeGame({ idleTimeoutMs: SLOW, ai: { ai: 1, retry: { narrate: 0 } }, fake: { byTask: { narrate: [{ refusal: true }, narrateWith(PROSE_B, { hold: hold.promise })] } } })
    const id = opening(game)
    await game.textsIdle()
    expect(game.textInfo(id)?.status).toBe('missing')
    expect(game.rewriteText(id)).toBeNull()
    expect(game.textInfo(id)?.status).toBe('writing')
    const idle = watchIdle(() => game.textsIdle())
    await pause()
    expect(idle.done).toBe(false)
    hold.release()
    await idle.promise
    expect(game.textInfo(id)?.status).toBe('written')
    expect(textOf(game, id)).toBe(PROSE_B)
  })

  it('續寫（moreText continue）：呼叫的人沒等它，textsIdle 也等到它寫回', async () => {
    const hold = gate()
    const { game } = makeGame({ idleTimeoutMs: SLOW, fake: { byTask: { narrate: [narrateWith(PROSE_A), narrateWith(PROSE_B, { hold: hold.promise })] } } })
    const r = await game.act(free())
    const id = r.reports[0]!.id
    await game.textsIdle()
    let result: string | undefined
    void game.moreText(id, { mode: 'continue' }).then((x) => { result = x.status })
    const idle = watchIdle(() => game.textsIdle())
    await pause()
    expect(idle.done).toBe(false)
    expect(result).toBeUndefined()
    hold.release()
    await idle.promise
    expect(result).toBe('applied')
    expect(textOf(game, id)).toBe(`${PROSE_A}${MORE_TEXT_JOIN}${PROSE_B}`)
    expect(game.textInfo(id)?.status).toBe('written')
  })

  it('重寫（moreText rewrite）：一樣等到', async () => {
    const hold = gate()
    const { game } = makeGame({ idleTimeoutMs: SLOW, fake: { byTask: { narrate: [narrateWith(PROSE_A), narrateWith(PROSE_B, { hold: hold.promise })] } } })
    const r = await game.act(free())
    const id = r.reports[0]!.id
    await game.textsIdle()
    let result: string | undefined
    void game.moreText(id, { mode: 'rewrite', direction: '寫短一點。' }).then((x) => { result = x.status })
    const idle = watchIdle(() => game.textsIdle())
    await pause()
    expect(idle.done).toBe(false)
    hold.release()
    await idle.promise
    expect(result).toBe('applied')
    expect(textOf(game, id)).toBe(PROSE_B)
  })

  it('潤色：寫正文寫完、潤色還在寫時不回來；回來時寫回的是潤色的', async () => {
    const hold = gate()
    const { game } = makeGame({ idleTimeoutMs: SLOW, ai: { ai: 1, polish: { free: 1 } }, fake: { byTask: {
      narrate: [narrateWith(PROSE_A)],
      polish: [narrateWith(PROSE_B, { hold: hold.promise })],
    } } })
    const r = await game.act(free())
    const id = r.reports[0]!.id
    const idle = watchIdle(() => game.textsIdle())
    await vi.waitFor(() => expect(game.liveText(id)?.step).toBe('潤色'))
    await pause()
    expect(idle.done).toBe(false)
    expect(game.textInfo(id)?.status).toBe('writing')
    hold.release()
    await idle.promise
    expect(game.textInfo(id)?.status).toBe('written')
    expect(textOf(game, id)).toBe(PROSE_B)
  })

  it('任務鏈套用之後寫正文那一段（一般的寫正文）', async () => {
    const hold = gate()
    const { game } = makeGame({ idleTimeoutMs: SLOW, fake: { byTask: { narrate: [narrateWith(PROSE_A, { hold: hold.promise })] } } })
    const r = await game.act(free())
    const id = r.reports[0]!.id
    expect(game.textInfo(id)?.status).toBe('writing')
    const idle = watchIdle(() => game.textsIdle())
    await pause()
    expect(idle.done).toBe(false)
    hold.release()
    await idle.promise
    expect(game.textInfo(id)?.status).toBe('written')
  })
})

// =================================================================================================================================
describe('0eb ②：文字槽照舊等到；textIdle 和 textsIdle 是同一件事', () => {
  const OWNER = 'eb_toy'
  const TOY: Feature = {
    id: OWNER,
    install(k) {
      k.texts.define(reportProse({ id: 'eb_open', owner: OWNER, describe: '事件的開頭。', mode: 'event_open', max: 200, context: (_s, r) => (r.action === 'eb.event' ? { 開頭: r.outcome.summary } : null) }))
    },
  }
  const draft = (changes: Change[] = []): ReportDraft => ({
    kind: 'action', action: 'eb.event', location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '有人敲門。' }, texts: [{ slot: 'eb_open', ref: REPORT_SELF }],
  })

  for (const name of ['textsIdle', 'textIdle'] as const) {
    it(`散文槽：${name} 等到它寫回`, async () => {
      const hold = gate()
      const { game } = makeGame({ features: [TOY], idleTimeoutMs: SLOW, fake: { byTask: { narrate: [{ text: `${PROSE_A}\n<covered></covered>`, hold: hold.promise }] } } })
      const [r] = game.commit(draft())
      const key = `slot:eb_open:${r!.id}`
      await vi.waitFor(() => expect(game.liveText(key)?.status).toBe('writing'))
      const idle = watchIdle(() => game[name]())
      await pause()
      expect(idle.done).toBe(false)
      hold.release()
      await idle.promise
      expect(game.liveText(key)).toBeNull()
      expect(textOf(game, r!.id)).toBe(PROSE_A)
    })
  }

  it('textIdle 也等開場白（以前就等；現在走同一個登記處）', async () => {
    const hold = gate()
    const { game } = makeGame({ idleTimeoutMs: SLOW, fake: { byTask: { narrate: [narrateWith(PROSE_A, { hold: hold.promise })] } } })
    const id = opening(game)
    const idle = watchIdle(() => game.textIdle())
    await pause()
    expect(idle.done).toBe(false)
    hold.release()
    await idle.promise
    expect(game.textInfo(id)?.status).toBe('written')
  })
})

// =================================================================================================================================
describe('0eb ③：寫失敗、被拒、逾時、被停掉都讓它回來（不卡死）', () => {
  it('開場白被拒：回來時錨是 missing（沒寫成、可以重寫）', async () => {
    const { game } = makeGame({ ai: { ai: 1, retry: { narrate: 0 } }, fake: { byTask: { narrate: [{ refusal: true }] } } })
    const id = opening(game)
    await game.textsIdle()
    expect(game.textInfo(id)?.status).toBe('missing')
    expect(game.liveText(id)?.status).toBe('failed')
  })

  it('開場白逾時（服務商不回）：閒置上限到了就回來', async () => {
    const { game } = makeGame({ idleTimeoutMs: 30, ai: { ai: 1, retry: { narrate: 0 } }, fake: { byTask: { narrate: [{ hang: true }] } } })
    const id = opening(game)
    await game.textsIdle()
    expect(game.textInfo(id)?.status).toBe('missing')
    expect(game.liveText(id)).toMatchObject({ status: 'failed', error: expect.stringMatching(/閒置/) })
  })

  it('開場白網路錯誤：回來', async () => {
    const { game } = makeGame({ ai: { ai: 1, retry: { narrate: 0 } }, fake: { byTask: { narrate: [{ networkError: '斷線' }] } } })
    const id = opening(game)
    await game.textsIdle()
    expect(game.textInfo(id)?.status).toBe('missing')
  })

  it('任務鏈寫正文被拒、重寫逾時：每一次都回來，那一則是 missing', async () => {
    const { game } = makeGame({ idleTimeoutMs: 30, ai: { ai: 1, retry: { narrate: 0 } }, fake: { byTask: { narrate: [{ refusal: true }, { hang: true }] } } })
    const r = await game.act(free())
    const id = r.reports[0]!.id
    await game.textsIdle()
    expect(game.textInfo(id)?.status).toBe('missing')
    expect(game.rewriteText(id)).toBeNull()
    await game.textsIdle()
    expect(game.textInfo(id)?.status).toBe('missing')
    expect(game.liveText(id)?.status).toBe('failed')
  })

  it('續寫被拒、逾時：moreText 回 failed，textsIdle 照樣回來', async () => {
    const { game } = makeGame({ idleTimeoutMs: 30, ai: { ai: 1, retry: { narrate: 0 } }, fake: { byTask: { narrate: [narrateWith(PROSE_A), { refusal: true }, { hang: true }] } } })
    const r = await game.act(free())
    const id = r.reports[0]!.id
    await game.textsIdle()
    const a = game.moreText(id, { mode: 'continue' })
    await game.textsIdle()
    expect((await a).status).toBe('failed')
    const b = game.moreText(id, { mode: 'continue' })
    await game.textsIdle()
    expect((await b).status).toBe('failed')
    expect(textOf(game, id)).toBe(PROSE_A)
  })

  it('moreText 的模式寫錯（丟錯）：textsIdle 不受影響', async () => {
    const { game } = makeGame({ fake: { byTask: { narrate: [narrateWith(PROSE_A)] } } })
    const r = await game.act(free())
    await game.textsIdle()
    await expect(game.moreText(r.reports[0]!.id, { mode: 'nope' as never })).rejects.toThrow(/模式/)
    await game.textsIdle()
  })

  it('寫到一半被停掉（stopText）、或開新局（stopAllText）：回來', async () => {
    const hold = gate()
    const { game } = makeGame({ idleTimeoutMs: SLOW, fake: { byTask: { narrate: [narrateWith(PROSE_A, { hold: hold.promise }), narrateWith(PROSE_B, { hold: hold.promise })] } } })
    const r = await game.act(free())
    const id = r.reports[0]!.id
    await vi.waitFor(() => expect(game.liveText(id)?.text).not.toBe(''))
    expect(game.stopText(id)).toBe(true)
    await game.textsIdle()
    expect(game.liveText(id)?.status).toBe('cancelled')
    expect(game.textInfo(id)?.status).toBe('missing')
    const anchor = opening(game)
    expect(game.textInfo(anchor)?.status).toBe('writing')
    game.stopAllText()
    await game.textsIdle()
    expect(game.liveTexts()).toEqual([])
  })

  it('沒有在寫：馬上回來', async () => {
    const { game } = makeGame({ fake: true })
    await game.textsIdle()
    await game.textIdle()
    const off = makeGame()
    await off.game.textsIdle()
  })
})

// =================================================================================================================================
describe('0eb ④：登記處（shell/work.ts 的 WorkSet）', () => {
  it('等登記的工作落定；失敗的也算；回傳原本的 Promise', async () => {
    const w = new WorkSet()
    const a = gate()
    let failNow!: (e: Error) => void
    const b = new Promise<number>((_, reject) => { failNow = reject })
    const kept = w.track(a.promise)
    expect(kept).toBe(a.promise)
    const bad = w.track(b)
    bad.catch(() => undefined)
    expect(w.pending).toBe(2)
    const idle = watchIdle(() => w.idle())
    await pause(5)
    expect(idle.done).toBe(false)
    failNow(new Error('寫壞了'))
    await pause(5)
    expect(idle.done).toBe(false)
    a.release()
    await idle.promise
    expect(w.pending).toBe(0)
  })

  it('等的時候新登記的也等', async () => {
    const w = new WorkSet()
    const first = gate(), second = gate()
    w.track(first.promise.then(() => { w.track(second.promise) }))
    const idle = watchIdle(() => w.idle())
    first.release()
    await pause(5)
    expect(idle.done).toBe(false)
    second.release()
    await idle.promise
  })

  it('接上的來源（watch）也等；同一個接兩次只算一次', async () => {
    const w = new WorkSet()
    const g = gate()
    let busy = 1
    const src = { get pending() { return busy }, idle: () => g.promise.then(() => { busy = 0 }) }
    w.watch(src)
    w.watch(src)
    expect(w.pending).toBe(1)
    const idle = watchIdle(() => w.idle())
    await pause(5)
    expect(idle.done).toBe(false)
    g.release()
    await idle.promise
  })

  it('寫壞的來源（pending 一直不是 0、idle 馬上回來）不卡死：轉滿 IDLE_ROUNDS 輪就回來', async () => {
    const w = new WorkSet()
    let rounds = 0
    w.watch({ pending: 1, idle: () => { rounds++; return Promise.resolve() } })
    await w.idle()
    expect(rounds).toBe(IDLE_ROUNDS)
  })

  it('不是 Promise 的（寫錯）當作已經結束', async () => {
    const w = new WorkSet()
    expect(w.track(undefined as never)).toBeUndefined()
    expect(w.pending).toBe(0)
    await w.idle()
  })
})
