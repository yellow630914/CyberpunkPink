// M7-live-text：任務鏈在「套用」切開、判定卡、日誌的即時正文與思考（dev/work/M7-live-text.md；dev/adr/0032；AI_TASKS 2.9 節；不變式 1940～1958）。
// 全部用假的服務商：hold 讓串流停在一半，thinking 送思考。

import { describe, expect, it, vi } from 'vitest'
import type { AiRequest, Change, Feature, ReportDraft } from '../../src'
import { DEGREES, FakeProvider, JUDGING_BLOCK, REPORT_SELF, modeLine, reportProse, sectionOf, shownText } from '../../src'
import type { FakeReply } from '../../src/shell/ai/fakeProvider'
import { goodReply, resultsOf } from '../../src/shell/ai/fakeProvider'
import { makeGame, observed, stateHash } from '../../src/testkit'
import { PROMPT_DEFAULTS } from '../../data/prompts'

/** 一個由測試放行的閘門（FakeReply.hold）。 */
function gate() {
  let release!: () => void
  const promise = new Promise<void>((r) => { release = r })
  return { promise, release }
}

/** 寫正文的回應：正文 + 每一行都寫到的 <covered>。 */
const narrateWith = (text: string, extra: Partial<FakeReply> = {}) => (req: AiRequest): FakeReply => {
  const results = resultsOf(req)
  return { text: `${text}\n<covered>${results.map((_, i) => i + 1).join(',')}</covered>`, ...extra }
}

/** 判定照假的服務商的好回應，加上思考與閘門。 */
const judgeWith = (extra: Partial<FakeReply> = {}) => (req: AiRequest): FakeReply => ({ ...goodReply(req), ...extra })

// 四十個字的正文：一半剛好在正文裡（hold 停在一半時看得到前二十個字）
const PROSE_A = '雨下得很大，霓虹在積水裡碎成一片一片的粉色，你縮著肩膀走過天橋，橋下的車流像一條發光的河。'
const PROSE_B = '巷口的自動販賣機吐出一罐熱咖啡，罐身印著已經倒閉的公司標誌。你握著它，手心慢慢暖起來。'
const free = (text = '我抬頭看那塊霓虹招牌') => ({ kind: 'free', text })

const reportOf = (g: ReturnType<typeof makeGame>['game'], id: string) => g.state.reports.find((r) => r.id === id)!

// =================================================================================================================================
describe('不變式 1940：在套用切開——決定結果的步驟先跑完就套用，寫正文在背景接著寫', () => {
  it('act 回來時報告已經在狀態裡（沒有正文）、那一條寫作中；寫好之後悄悄寫回那一份報告', async () => {
    const hold = gate()
    const { game, fake } = makeGame({ fake: { byTask: { narrate: [narrateWith(PROSE_A, { hold: hold.promise })] } } })
    const before = game.state.reports.length
    const r = await game.act(free())
    expect(r.status).toBe('applied')
    expect(r.run.textDeferred).toBe(true)
    expect(r.run.textStatus).toBe('writing')
    expect(game.state.reports).toHaveLength(before + 1)
    const id = r.reports[0]!.id
    expect(reportOf(game, id).narration?.text).toBeUndefined()
    expect(game.liveText(id)).toMatchObject({ key: id, report: id, status: 'writing' })
    expect(game.judging()).toBeNull()
    expect(game.judgeBlock()).toBeNull()
    // 串流到一半：前一半的字看得到
    await vi.waitFor(() => expect(game.liveText(id)!.text.length).toBeGreaterThan(0))
    expect(PROSE_A.startsWith(game.liveText(id)!.text)).toBe(true)
    hold.release()
    await game.textIdle()
    expect(r.run.textStatus).toBe('done')
    expect(reportOf(game, id).narration?.text).toBe(PROSE_A)
    expect(r.reports[0]!.narration?.text).toBe(PROSE_A) // 回傳的那一份也補上
    expect(game.liveText(id)).toBeNull()
    expect(fake!.requestsFor('narrate')).toHaveLength(1)
  })

  it('寫回不是一個新的提交：報告的數量、流水號、樓層、亂數、回退步數都不動；訂閱的人收到一次（沒有新的報告）', async () => {
    const hold = gate()
    const { game } = makeGame({ fake: { byTask: { narrate: [narrateWith(PROSE_A, { hold: hold.promise })] } } })
    const seen: number[] = []
    game.subscribe((_s, reports) => seen.push(reports.length))
    const r = await game.act(free())
    const seq = { ...game.state.seq }, rng = JSON.stringify(game.state.rng), steps = game.undo.size, n = game.state.reports.length
    hold.release()
    await game.textIdle()
    expect(game.state.seq).toEqual(seq)
    expect(JSON.stringify(game.state.rng)).toBe(rng)
    expect(game.undo.size).toBe(steps)
    expect(game.state.reports).toHaveLength(n)
    expect(seen).toEqual([1, 0])
    // 任務鏈的細節跟著更新（寫正文那幾步的狀態）
    const slot = game.state.chains.find((c) => c.id === r.run.id)!
    expect((slot.detail as { steps: Array<{ id: string; status: string }> }).steps.find((s) => s.id === 'text')!.status).toBe('done')
  })
})

// =================================================================================================================================
describe('不變式 1941：只有真的會問 AI 才挪；AI 全關時套用的草稿和以前一樣', () => {
  it('AI 全關：寫正文的退路在套用之前跑完，沒有即時正文；回來的那一刻就是最後的狀態；同種子兩局逐位元組相同', async () => {
    const a = makeGame()
    const b = makeGame()
    const ra = await a.game.act(free())
    expect(ra.status).toBe('applied')
    expect(ra.run.textDeferred).toBe(false)
    expect(ra.run.textStatus).toBe('none')
    expect(a.game.liveTexts()).toEqual([])
    const h = stateHash(a.game.state)
    await a.game.textIdle()
    expect(stateHash(a.game.state)).toBe(h)
    await b.game.act(free())
    expect(JSON.stringify(b.game.state)).toBe(JSON.stringify(a.game.state))
  })

  it('寫正文被設定關掉：不發寫正文的請求、不挪、沒有即時正文', async () => {
    const { game, fake } = makeGame({ fake: true, ai: { ai: 1, narrate: 0 } })
    const r = await game.act(free())
    expect(r.run.textDeferred).toBe(false)
    expect(fake!.requestsFor('narrate')).toHaveLength(0)
    expect(game.liveTexts()).toEqual([])
  })
})

// =================================================================================================================================
describe('不變式 1942：寫正文讀套用前的狀態（和沒挪的時候一樣）', () => {
  it('寫正文的輸入狀態還沒有這一次的報告，和判定用的是同一份', async () => {
    const { game } = makeGame({ fake: new FakeProvider(), promptDefaults: PROMPT_DEFAULTS })
    const n = game.state.reports.length
    await game.act(free())
    await game.textIdle()
    const recent = game.prompts.recent()
    const narrate = recent.find((x) => x.task === 'narrate')!
    const judge = recent.find((x) => x.task === 'judge')!
    expect(narrate.state!.reports).toHaveLength(n)
    expect(narrate.state).toBe(judge.state)
  })
})

// =================================================================================================================================
describe('不變式 1943：思考分兩段——判定的跟著報告存，寫正文的寫好才存', () => {
  it('判定的思考在套用時進報告（thinking.judge）；寫正文的思考串流中在即時正文、寫好才進報告（thinking.text）；任務鏈細節不帶思考', async () => {
    const hold = gate()
    const { game } = makeGame({ fake: { byTask: {
      judge: [judgeWith({ thinking: '骰子不錯，但對方很警覺。' })],
      narrate: [narrateWith(PROSE_A, { thinking: '先寫雨，再寫天橋。', hold: hold.promise })],
    } } })
    const r = await game.act(free())
    const id = r.reports[0]!.id
    expect(reportOf(game, id).narration?.thinking).toEqual({ judge: '骰子不錯，但對方很警覺。' })
    await vi.waitFor(() => expect(game.liveText(id)!.thinking.text).toBe('先寫雨，再寫天橋。'))
    expect(game.liveText(id)!.thinking.judge).toBe('骰子不錯，但對方很警覺。')
    expect(reportOf(game, id).narration?.thinking?.text).toBeUndefined()
    hold.release()
    await game.textIdle()
    expect(reportOf(game, id).narration?.thinking).toEqual({ judge: '骰子不錯，但對方很警覺。', text: '先寫雨，再寫天橋。' })
    expect(JSON.stringify(game.state.chains)).not.toContain('骰子不錯')
    // 思考跟著存檔（原文，不篩選）
    const saved = game.save('manual', 't')
    expect(game.load(saved)).toBeNull()
    expect(reportOf(game, id).narration?.thinking).toEqual({ judge: '骰子不錯，但對方很警覺。', text: '先寫雨，再寫天橋。' })
  })
})

// =================================================================================================================================
describe('不變式 1944：判定中別的事都不能做；寫好的正文判定中先留著', () => {
  it('判定中：judgeBlock、undoBlock、rewriteBlock 都是 JUDGING_BLOCK，回退不動，提交丟錯；判定結束就恢復', async () => {
    const hold = gate()
    const { game } = makeGame({ fake: { byTask: { judge: [judgeWith({ hold: hold.promise })] } } })
    await game.act(free('先做一件事'))
    await game.textIdle()
    const first = game.state.reports.at(-1)!.id
    const pending = game.act(free())
    await vi.waitFor(() => expect(game.judging()?.status).toBe('running'))
    const steps = game.undo.size
    expect(game.judgeBlock()).toBe(JUDGING_BLOCK)
    expect(game.undoBlock()).toBe(JUDGING_BLOCK)
    expect(game.rewriteBlock(first)).toBe(JUDGING_BLOCK)
    expect(game.undoSteps(1)).toBe(false)
    expect(game.undo.size).toBe(steps)
    expect(() => game.commit({ kind: 'system', action: 'lt.x', location: {}, party: [], timeline: [], changes: [], outcome: { result: 'ok', summary: 'x' } })).toThrow('上一條任務鏈還在跑。')
    hold.release()
    expect((await pending).status).toBe('applied')
    expect(game.judgeBlock()).toBeNull()
    expect(game.undoBlock()).toBeNull()
  })

  it('前一條的正文在下一次判定中寫好：先留著（狀態不動），判定結束才寫回', async () => {
    const textHold = gate()
    const judgeHold = gate()
    const { game } = makeGame({ fake: { byTask: {
      narrate: [narrateWith(PROSE_A, { hold: textHold.promise }), narrateWith(PROSE_B)],
      judge: [judgeWith(), judgeWith({ hold: judgeHold.promise })],
    } } })
    const a = await game.act(free('第一件事'))
    const idA = a.reports[0]!.id
    const pending = game.act(free('第二件事'))
    await vi.waitFor(() => expect(game.judging()?.status).toBe('running'))
    textHold.release()
    await vi.waitFor(() => expect(game.liveText(idA)?.status).toBe('done'))
    expect(reportOf(game, idA).narration?.text).toBeUndefined()
    judgeHold.release()
    await pending
    expect(reportOf(game, idA).narration?.text).toBe(PROSE_A)
    await game.textIdle()
  })
})

// =================================================================================================================================
describe('不變式 1945：判定卡（Game.judging）', () => {
  it('判定中：標題、玩家的原話、骰子與 DC、每一種成功程度、每一步的白話名字與狀態、正在跑的那一步與它的思考；套用之後收起來', async () => {
    const hold = gate()
    const { game } = makeGame({ fake: { byTask: { judge: [judgeWith({ thinking: '對方看起來很累。', hold: hold.promise })] } } })
    const pending = game.act(free('我問老闆今天有沒有貨'))
    await vi.waitFor(() => expect(game.judging()?.thinking).toBe('對方看起來很累。'))
    const view = game.judging()!
    expect(view.status).toBe('running')
    expect(view.chain).toBe('free_action')
    expect(view.title).toBeTruthy()
    expect(view.text).toBe('我問老闆今天有沒有貨')
    expect(view.current).toBe('判斷成不成功')
    expect(view.check).toMatchObject({ natural: expect.any(Number), total: expect.any(Number), dc: expect.any(Number), refDc: expect.any(Number), rerolls: 0 })
    expect(Array.isArray(view.check!.parts)).toBe(true)
    expect(view.check!.outcomes.map((o) => o.degree)).toEqual([...DEGREES])
    for (const o of view.check!.outcomes) expect(o.name).toBeTruthy()
    const byId = Object.fromEntries(view.steps.map((s) => [s.id, s]))
    expect(byId.roll).toMatchObject({ name: '擲骰', status: 'done', after: false })
    expect(byId.judge).toMatchObject({ name: '判斷成不成功', status: 'running', after: false, thinking: '對方看起來很累。' })
    expect(byId.text).toMatchObject({ name: '寫正文', status: 'waiting', after: true })
    expect(view.steps.some((s) => s.id === 'apply')).toBe(false)
    hold.release()
    await pending
    expect(game.judging()).toBeNull()
    await game.textIdle()
  })

  it('停在半路（判定被拒絕）：status paused、failed 指出那一步；重試、用規則代替照 stepActions', async () => {
    const { game } = makeGame({ fake: { byTask: { judge: [{ refusal: true }] } } })
    const r = await game.act(free())
    expect(r.status).toBe('paused')
    const view = game.judging()!
    expect(view).toMatchObject({ status: 'paused', failed: 'judge' })
    expect(view.current).toBeUndefined()
    expect(game.stepActions('judge')).toMatchObject({ retry: null, useRules: null })
    expect((await game.useRules('judge')).status).toBe('applied')
    expect(game.judging()).toBeNull()
    await game.textIdle()
  })
})

// =================================================================================================================================
describe('不變式 1946：取消判定（cancelJudging）', () => {
  it('判定中取消：act 回 cancelled、狀態不變、回退那一步拿掉；停在半路的取消就是作廢', async () => {
    const hold = gate()
    const { game } = makeGame({ fake: { byTask: { judge: [judgeWith({ hold: hold.promise })] } } })
    const h = stateHash(game.state)
    const steps = game.undo.size
    const pending = game.act(free())
    await vi.waitFor(() => expect(game.judging()?.status).toBe('running'))
    expect(game.cancelJudging()).toBe(true)
    expect((await pending).status).toBe('cancelled')
    expect(stateHash(game.state)).toBe(h)
    expect(game.undo.size).toBe(steps)
    expect(game.judging()).toBeNull()
    expect(game.cancelJudging()).toBe(false)

    const p = makeGame({ fake: { byTask: { judge: [{ refusal: true }] } } })
    expect((await p.game.act(free())).status).toBe('paused')
    expect(p.game.cancelJudging()).toBe(true)
    expect(p.game.judging()).toBeNull()
    expect(p.game.lastRun).toBeNull()
  })
})

// =================================================================================================================================
describe('不變式 1947：串流的正文（shownText；潤色接在後面）', () => {
  it('shownText 拿掉結尾的 <covered>（寫到一半的半個標籤也拿掉），其餘原樣', () => {
    expect(shownText('他走了。\n<covered>1,2</covered>')).toBe('他走了。')
    expect(shownText('他走了。\n<cov')).toBe('他走了。')
    expect(shownText('他走了。<')).toBe('他走了。')
    expect(shownText('<b>原樣</b>')).toBe('<b>原樣</b>')
  })

  it('開了潤色：寫正文的字先顯示，潤色的字進來才換掉；最後寫回的是潤色的', async () => {
    const hold = gate()
    const { game } = makeGame({ ai: { ai: 1, polish: { free: 1 } }, fake: { byTask: {
      narrate: [narrateWith(PROSE_A)],
      polish: [narrateWith(PROSE_B, { hold: hold.promise })],
    } } })
    const r = await game.act(free())
    const id = r.reports[0]!.id
    await vi.waitFor(() => expect(game.liveText(id)?.step).toBe('潤色'))
    await vi.waitFor(() => expect(PROSE_B.startsWith(game.liveText(id)!.text) && game.liveText(id)!.text !== '').toBe(true))
    hold.release()
    await game.textIdle()
    expect(reportOf(game, id).narration?.text).toBe(PROSE_B)
  })
})

// =================================================================================================================================
describe('不變式 1948：停止（stopText）留下已經寫的字，不進存檔，可以重寫', () => {
  it('停掉：那一條 cancelled、字留在即時正文、報告沒有正文；重寫整段重跑同一份輸入，寫好寫回', async () => {
    const hold = gate()
    const { game, fake } = makeGame({ fake: { byTask: { narrate: [narrateWith(PROSE_A, { hold: hold.promise }), narrateWith(PROSE_B)] } } })
    const r = await game.act(free())
    const id = r.reports[0]!.id
    await vi.waitFor(() => expect(game.liveText(id)!.text).not.toBe(''))
    const partial = game.liveText(id)!.text
    expect(game.stopText(id)).toBe(true)
    await game.textIdle()
    expect(game.liveText(id)).toMatchObject({ status: 'cancelled', text: partial })
    expect(r.run.textStatus).toBe('cancelled')
    expect(reportOf(game, id).narration?.text).toBeUndefined()
    expect(game.stopText(id)).toBe(false)
    expect(game.rewriteBlock(id)).toBeNull()
    expect(game.rewriteText(id)).toBeNull()
    await game.textIdle()
    expect(reportOf(game, id).narration?.text).toBe(PROSE_B)
    const reqs = fake!.requestsFor('narrate')
    expect(reqs).toHaveLength(2)
    for (const tag of ['mode', 'report', 'results']) expect(sectionOf(reqs[1]!, tag), tag).toBe(sectionOf(reqs[0]!, tag))
  })
})

// =================================================================================================================================
describe('不變式 1949：重寫（rewriteText）', () => {
  it('寫好了也可以換一版；AI 關著不行；找不到報告不行', async () => {
    const { game } = makeGame({ fake: { byTask: { narrate: [narrateWith(PROSE_A), narrateWith(PROSE_B)] } } })
    const r = await game.act(free())
    const id = r.reports[0]!.id
    await game.textIdle()
    expect(reportOf(game, id).narration?.text).toBe(PROSE_A)
    expect(game.rewriteText(id)).toBeNull()
    await game.textIdle()
    expect(reportOf(game, id).narration?.text).toBe(PROSE_B)
    expect(game.rewriteBlock('nope')).toMatch(/找不到/)
    game.setAiSettings({ ai: 0 })
    expect(game.rewriteBlock(id)).toMatch(/AI 關著/)
  })

  it('本來就不寫正文的（AI 關著時套用的）不能重寫，也不算缺正文；寫好的不算缺', async () => {
    const { game } = makeGame({ fake: { byTask: { narrate: [narrateWith(PROSE_A)] } }, ai: { ai: 1, narrate: 0 } })
    const r = await game.act(free())
    const id = r.reports[0]!.id
    game.setAiSettings({ ai: 1 })
    expect(game.textMissing(id)).toBe(false)
    expect(game.rewriteBlock(id)).toMatch(/沒有正文可以寫/)
    const r2 = await game.act(free())
    await game.textIdle()
    expect(game.textMissing(r2.reports[0]!.id)).toBe(false)
    expect(game.rewriteBlock(r2.reports[0]!.id)).toBeNull()
  })

  it('任務鏈的重試對寫正文那一步就是重寫（不回退套用）；用規則代替、重擲不行', async () => {
    const { game } = makeGame({ fake: { byTask: { narrate: [narrateWith(PROSE_A), narrateWith(PROSE_B)] } } })
    const r = await game.act(free())
    await game.textIdle()
    const h = game.state.reports.length
    expect(game.stepActions('text')).toEqual({ retry: null, useRules: expect.stringMatching(/套用之後/), reroll: expect.stringMatching(/套用之後/) })
    expect((await game.retryStep('text')).status).toBe('applied')
    await game.textIdle()
    expect(game.state.reports).toHaveLength(h)
    expect(reportOf(game, r.reports[0]!.id).narration?.text).toBe(PROSE_B)
  })
})

// =================================================================================================================================
describe('不變式 1950：寫正文在背景時可以做下一件事；上下文只有寫好的', () => {
  it('上一條還在寫：下一個行動照樣判定與套用；它的寫正文看不到上一條寫到一半的字（只看到摘要）', async () => {
    const hold = gate()
    const { game, fake } = makeGame({ promptDefaults: PROMPT_DEFAULTS, fake: { byTask: { narrate: [narrateWith(PROSE_A, { hold: hold.promise }), narrateWith(PROSE_B)] } } })
    const a = await game.act(free('第一件事'))
    const idA = a.reports[0]!.id
    await vi.waitFor(() => expect(game.liveText(idA)!.text).not.toBe(''))
    const b = await game.act(free('第二件事'))
    expect(b.status).toBe('applied')
    await vi.waitFor(() => expect(fake!.requestsFor('narrate')).toHaveLength(2))
    const reqB = JSON.stringify(fake!.requestsFor('narrate')[1]!.messages)
    expect(reqB).not.toContain(PROSE_A.slice(0, 6))
    expect(reqB).toContain(reportOf(game, idA).outcome.summary)
    hold.release()
    await game.textIdle()
    expect(reportOf(game, idA).narration?.text).toBe(PROSE_A)
    expect(reportOf(game, b.reports[0]!.id).narration?.text).toBe(PROSE_B)
  })
})

// =================================================================================================================================
describe('不變式 1951：回退與正文', () => {
  it('回退掉還在寫的那一條：停掉、拿掉；之後回來的結果丟掉，狀態和行動之前一樣', async () => {
    const hold = gate()
    const { game } = makeGame({ fake: { byTask: { narrate: [narrateWith(PROSE_A, { hold: hold.promise })] } } })
    const h = stateHash(game.state)
    const r = await game.act(free())
    const id = r.reports[0]!.id
    expect(game.undoSteps(1)).toBe(true)
    expect(game.liveText(id)).toBeNull()
    expect(stateHash(game.state)).toBe(h)
    hold.release()
    await game.textIdle()
    await new Promise((res) => setTimeout(res, 5))
    expect(stateHash(game.state)).toBe(h)
    expect(game.liveTexts()).toEqual([])
  })

  it('回退後面那一步：前面那一條在這之後才寫好的正文留著（正文不是回退的一步）', async () => {
    const hold = gate()
    const { game } = makeGame({ fake: { byTask: { narrate: [narrateWith(PROSE_A, { hold: hold.promise }), narrateWith(PROSE_B)] } } })
    const a = await game.act(free('第一件事'))
    await game.act(free('第二件事'))
    hold.release()
    await game.textIdle()
    expect(reportOf(game, a.reports[0]!.id).narration?.text).toBe(PROSE_A)
    expect(game.undoSteps(1)).toBe(true)
    expect(reportOf(game, a.reports[0]!.id).narration?.text).toBe(PROSE_A)
  })
})

// =================================================================================================================================
describe('不變式 1952：存檔只存寫好的正文', () => {
  it('寫到一半存檔：讀回來那一條沒有正文、沒有即時正文；照報告重寫（寫正文的 new 模式）', async () => {
    const hold = gate()
    const { game, fake } = makeGame({ fake: { byTask: { narrate: [narrateWith(PROSE_A, { hold: hold.promise }), narrateWith(PROSE_B)] } } })
    const r = await game.act(free())
    const id = r.reports[0]!.id
    await vi.waitFor(() => expect(game.liveText(id)!.text).not.toBe(''))
    const saved = game.save('manual', 't')
    hold.release()
    await game.textIdle()
    expect(reportOf(game, id).narration?.text).toBe(PROSE_A)
    expect(game.load(saved)).toBeNull()
    expect(reportOf(game, id).narration?.text).toBeUndefined()
    expect(game.liveTexts()).toEqual([])
    expect(game.textMissing(id)).toBe(true) // 任務鏈的細節裡寫正文那一步還在等
    expect(game.rewriteBlock(id)).toBeNull()
    expect(game.rewriteText(id)).toBeNull()
    expect(game.liveText(id)?.status).toBe('writing')
    await game.textIdle()
    expect(reportOf(game, id).narration?.text).toBe(PROSE_B)
    const last = fake!.requestsFor('narrate').at(-1)!
    expect(sectionOf(last, 'mode')).toBe(modeLine('new'))
  })
})

// =================================================================================================================================
describe('不變式 1953：開新局、讀檔、關掉 AI、回到標題（stopAllText）停掉所有寫正文', () => {
  for (const how of ['newGame', 'load', 'aiOff', 'title'] as const) {
    it(`${how}：即時正文清空，之後回來的結果丟掉`, async () => {
      const hold = gate()
      const { game } = makeGame({ fake: { byTask: { narrate: [narrateWith(PROSE_A, { hold: hold.promise })] } } })
      const saved = game.save('manual', 't')
      const r = await game.act(free())
      expect(game.liveTexts()).toHaveLength(1)
      if (how === 'newGame') game.newGame({ seed: 7 })
      else if (how === 'load') expect(game.load(saved)).toBeNull()
      else if (how === 'aiOff') game.setAiSettings({ ai: 0 })
      else game.stopAllText() // 畫面回到標題
      expect(game.liveTexts()).toEqual([])
      const h = stateHash(game.state)
      hold.release()
      await game.textIdle()
      await new Promise((res) => setTimeout(res, 5))
      expect(stateHash(game.state)).toBe(h)
      expect(game.liveTexts()).toEqual([])
      expect(r.run.textStatus).not.toBe('writing')
    })
  }
})

// =================================================================================================================================
describe('不變式 1954：寫正文失敗不再停在半路', () => {
  it('寫正文被拒絕：結果照樣套用，那一條 failed（原因給玩家看），報告沒有正文；可以重寫', async () => {
    const { game } = makeGame({ fake: { byTask: { narrate: [{ refusal: true }, narrateWith(PROSE_B)] } } })
    const r = await game.act(free())
    expect(r.status).toBe('applied')
    await game.textIdle()
    const id = r.reports[0]!.id
    expect(r.run.textStatus).toBe('failed')
    expect(game.liveText(id)).toMatchObject({ status: 'failed', error: expect.any(String) })
    expect(reportOf(game, id).narration?.text).toBeUndefined()
    expect(game.judging()).toBeNull()
    expect(game.rewriteText(id)).toBeNull()
    await game.textIdle()
    expect(reportOf(game, id).narration?.text).toBe(PROSE_B)
    expect(game.liveText(id)).toBeNull()
  })
})

// =================================================================================================================================
describe('不變式 1955：散文槽的即時正文', () => {
  const OWNER = 'lt_toy'
  const TOY: Feature = {
    id: OWNER,
    install(k) {
      k.texts.define(reportProse({ id: 'lt_open', owner: OWNER, describe: '事件的開頭。', mode: 'event_open', max: 200, context: (_s, r) => (r.action === 'lt.event' ? { 開頭: r.outcome.summary } : null) }))
    },
  }
  const draft = (changes: Change[] = []): ReportDraft => ({
    kind: 'action', action: 'lt.event', location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '有人敲門。' }, texts: [{ slot: 'lt_open', ref: REPORT_SELF }],
  })

  it('slot:<槽>:<ref> 一筆：寫作中看得到字與思考；寫好寫回報告（思考也存）、這一筆拿掉；單獨一格停不了', async () => {
    const hold = gate()
    const { game } = makeGame({ features: [TOY], fake: { byTask: { narrate: [{ text: `${PROSE_A}\n<covered></covered>`, thinking: '開場要安靜。', hold: hold.promise }] } } })
    const [r] = game.commit(draft())
    const key = `slot:lt_open:${r!.id}`
    await vi.waitFor(() => expect(game.liveText(key)?.text).not.toBe(''))
    expect(game.liveText(key)).toMatchObject({ slot: 'lt_open', report: r!.id, status: 'writing', thinking: { text: '開場要安靜。' } })
    expect(game.stopText(key)).toBe(false)
    hold.release()
    await game.textsIdle()
    expect(reportOf(game, r!.id).narration).toMatchObject({ text: PROSE_A, thinking: { text: '開場要安靜。' } })
    expect(game.liveText(key)).toBeNull()
  })

  it('沒寫成：留著 failed；重寫那一格再請一次', async () => {
    const { game } = makeGame({ features: [TOY], ai: { ai: 1, retry: { narrate: 0 } }, fake: { byTask: { narrate: [{ refusal: true }, { text: `${PROSE_B}\n<covered></covered>` }] } } })
    const [r] = game.commit(draft())
    const key = `slot:lt_open:${r!.id}`
    await game.textsIdle()
    expect(game.liveText(key)?.status).toBe('failed')
    expect(game.rewriteText(key)).toBeNull()
    await game.textsIdle()
    expect(reportOf(game, r!.id).narration?.text).toBe(PROSE_B)
    expect(game.liveText(key)).toBeNull()
  })
})

// =================================================================================================================================
describe('不變式 1956：固定種子照樣重現', () => {
  it('同種子、同劇本、同順序：等寫完之後兩局的狀態一樣（寫正文在背景也一樣）', async () => {
    const run = async () => {
      const { game } = makeGame({ seed: 4242, fake: true })
      await game.act(free('第一件事'))
      await game.act(free('第二件事'))
      await game.textIdle()
      await game.act(free('第三件事'))
      await game.textIdle()
      return stateHash(game.state)
    }
    expect(await run()).toBe(await run())
  })

  it('observed 會等背景的正文寫完（不變式照樣成立）', async () => {
    const { game } = makeGame({ fake: true })
    const { result, violations } = await observed(game, () => game.act(free()))
    expect(violations).toEqual([])
    expect(reportOf(game, result.reports[0]!.id).narration?.text).toBeTruthy()
  })
})

// =================================================================================================================================
describe('不變式 1957：onLive 通知', () => {
  it('開始、每一段、結束都通知；取消訂閱之後不再通知', async () => {
    const hold = gate()
    const { game } = makeGame({ fake: { byTask: { narrate: [narrateWith(PROSE_A, { hold: hold.promise })] } } })
    let n = 0
    const off = game.onLive(() => { n++ })
    await game.act(free())
    await vi.waitFor(() => expect(n).toBeGreaterThan(1))
    const mid = n
    hold.release()
    await game.textIdle()
    expect(n).toBeGreaterThan(mid)
    off()
    const end = n
    await game.act(free())
    await game.textIdle()
    expect(n).toBe(end)
  })
})
