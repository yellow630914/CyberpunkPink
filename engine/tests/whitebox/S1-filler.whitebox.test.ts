// 白箱 S1（dev/work/long-run-2026-12-23.md 第二節）：shell/filler.ts——背景寫字的取消、排隊、先留著、寫不回去（dev/adr/0020 第十一節；dev/adr/0027 第一節）。
// 不變式 4429。找到的錯寫在 dev/reports/whitebox/S1.md；it.fails 的名字帶報告裡的編號。全部用假的服務商。

import { describe, expect, it, vi } from 'vitest'
import type { AiEvent, AiRequest, Change, Feature, GameState, Provider, ReportDraft } from '../../src'
import { REPORT_SELF, reportProse } from '../../src'
import type { FakeReply, FakeScriptEntry } from '../../src/shell/ai/fakeProvider'
import { FakeProvider, goodReply } from '../../src/shell/ai/fakeProvider'
import type { Game } from '../../src'
import { makeGame, stateHash } from '../../src/testkit'

const OWNER = 's1_fill'
const NOTE = 's1_note', PROSE = 's1_prose', MIXED = 's1_mixed', ADULT = 's1_adult'
/** 閘門等得到的閒置上限（hold 停在一半的時候不能先逾時）。 */
const SLOW = 5000
const TEXT_A = '巷口的自動販賣機吐出一罐熱咖啡，罐身印著已經倒閉的公司標誌，你握著它，手心慢慢暖起來。'

function gate() {
  let release!: () => void
  const promise = new Promise<void>((r) => { release = r })
  return { promise, release }
}
const pause = (ms = 20) => new Promise((r) => setTimeout(r, ms))

const inReports = (s: GameState, ref: string) => s.reports.some((r) => r.id === ref && !r.retracted)
const notes = (s: GameState): Record<string, string> => (s.ext[NOTE] as Record<string, string> | undefined) ?? {}
const writeNote = (s: GameState, ref: string, text: unknown): Change => ({ op: 'ext', key: NOTE, value: { ...notes(s), [ref]: text } }) as Change

const feature: Feature = {
  id: OWNER,
  install(k) {
    k.texts.define({
      id: NOTE, owner: OWNER, describe: '寫一張便條。', limits: { text: { max: 40 } },
      input: (s, ref) => (inReports(s, ref) ? { context: { ref }, names: [] } : null), apply: (s, ref, out) => [writeNote(s, ref, out.text)],
    })
    k.texts.define(reportProse({ id: PROSE, owner: OWNER, name: '小段', describe: '寫一小段。', mode: 's1_part', max: 200, context: () => ({ 事: '你站著' }) }))
    // 散文槽，寫回時先改自己的欄位、再換報告的正文：思考與用量只加在 narration 那一個變更上
    k.texts.define({
      id: MIXED, owner: OWNER, describe: '寫一小段。', narrate: { mode: 's1_part' }, limits: { text: { max: 200 } },
      input: (s, ref) => (inReports(s, ref) ? { context: { 事: 'x' }, names: [] } : null),
      apply: (s, ref, out) => [writeNote(s, ref, '寫過了'), { op: 'narration', report: ref, text: out.text } as Change],
    })
    k.texts.define({
      id: ADULT, owner: OWNER, describe: '寫一張便條。', limits: { text: { max: 40 } }, adult: () => { throw new Error('問不出來') },
      input: () => ({ context: {}, names: [] }), apply: () => [],
    })
    k.activity.define({ kind: 's1_busy', owner: OWNER, order: 30, active: (s) => (s.flags.s1_busy ? { id: 'busy', label: '忙' } : null), allow: ['commit:s1.'], reason: () => '現在在忙。' })
    // 行動做完之後（旗標開著）回到快照：和委託失敗、撤退同一條路
    k.hooks.on('turn.end', OWNER, ({ state, report }) => (state.flags.s1_back && report.action !== 's1.back'
      ? [note({ action: 's1.back', rewind: { kind: 'stage', summary: '回到那一刻。' } })] : undefined))
  },
}
const note = (o: Partial<ReportDraft> = {}): ReportDraft => ({ kind: 'action', action: 's1.note', location: {}, party: [], timeline: [{ layer: 'meat', text: '你站著。' }], changes: [], outcome: { result: 'ok', summary: '做了一件事。' }, ...o })
const asks = (slot: string): Partial<ReportDraft> => ({ texts: [{ slot, ref: REPORT_SELF }] })
const flag = (key: string, value = true): Change => ({ op: 'flag', key, value }) as Change
const json = (text: string, o: Partial<FakeReply> = {}): FakeReply => ({ json: { text }, ...o })
const make = (byTask: Record<string, FakeScriptEntry[]>, ai?: Record<string, unknown>) => {
  const t = makeGame({ features: [feature], idleTimeoutMs: SLOW, fake: { byTask }, ...(ai ? { ai } : {}) })
  t.game.probe.start()
  return { game: t.game, fake: t.fake! }
}
const reasons = (game: Game, type: string) => game.probe.stop().filter((e) => e.type === type).map((e) => (e.data as { reason?: string }).reason)
const textOf = (game: Game, id: string) => game.state.reports.find((r) => r.id === id)?.narration?.text
/** 一個判定停在一半的行動（這段期間寫好的字先留著）。 */
const slowJudge = (hold: Promise<void>) => (req: AiRequest): FakeReply => ({ ...goodReply(req), hold })

describe('S1 寫不回去的每一種（不變式 4429；AI_TASKS 2.6 節「失敗不擋人」）', () => {
  it('散文槽寫完時被活動擋下：正文不寫、狀態不動，那一條留在即時正文並說明原因；用掉的 token 照樣記', async () => {
    const hold = gate()
    const { game } = make({ narrate: [{ text: TEXT_A, hold: hold.promise, thinking: '想一想' }] })
    const [r] = game.commit(note(asks(PROSE)))
    await vi.waitFor(() => expect(game.liveText(`slot:${PROSE}:${r!.id}`)?.text).not.toBe(''))
    game.commit(note({ changes: [flag('s1_busy')] }))
    hold.release()
    await game.textsIdle()
    expect(textOf(game, r!.id)).toBeUndefined()
    expect(game.liveText(`slot:${PROSE}:${r!.id}`)).toMatchObject({ status: 'failed', error: '現在不能寫回去。', thinking: { text: '想一想' } })
    expect(game.logUsage().total.output).toBeGreaterThan(0)
    expect(reasons(game, 'text.drop')).toEqual(['blocked'])
  })

  it('功能的 adult 丟錯：這一格跳過，不發請求，不影響已經提交的報告', async () => {
    const { game, fake } = make({})
    const [r] = game.commit(note(asks(ADULT)))
    await game.textsIdle()
    expect(inReports(game.state, r!.id)).toBe(true)
    expect(fake.requests).toHaveLength(0)
    expect(reasons(game, 'text.skip')).toEqual(['gone'])
  })

  it('服務商斷線：不寫回、那一條標成沒寫成；可以重寫', async () => {
    let down = true
    const { game } = make({ narrate: Array.from({ length: 12 }, () => () => (down ? { networkError: '斷線' } : { text: TEXT_A })) })
    const [r] = game.commit(note(asks(PROSE)))
    const key = `slot:${PROSE}:${r!.id}`
    await game.textsIdle()
    expect(game.liveText(key)?.status).toBe('failed')
    expect(game.liveText(key)?.error).toBeTruthy()
    down = false
    expect(game.rewriteBlock(key)).toBeNull()
    expect(game.rewriteText(key)).toBeNull()
    await game.textsIdle()
    expect(textOf(game, r!.id)).toBe(TEXT_A)
    expect(game.liveTexts()).toEqual([])
  })

  it('思考與用量只加在換正文的那一個變更上；功能自己的變更照原樣', async () => {
    const { game } = make({ narrate: [{ text: TEXT_A, thinking: '想一想' }] })
    const [r] = game.commit(note(asks(MIXED)))
    await game.textsIdle()
    expect(notes(game.state)).toEqual({ [r!.id]: '寫過了' })
    expect(game.state.reports.find((x) => x.id === r!.id)!.narration).toMatchObject({ text: TEXT_A, thinking: { text: '想一想' }, usage: { output: TEXT_A.length } })
  })

  it('服務商沒有回報用量：照樣寫回，不多一個空的 usage', async () => {
    const inner = new FakeProvider({ byTask: { text: [json('一張便條')], narrate: [{ text: TEXT_A }, { text: TEXT_A }] } })
    const silent: Provider = {
      source: inner.source, supports: inner.supports,
      async *request(req, signal): AsyncIterable<AiEvent> {
        for await (const ev of inner.request(req, signal)) yield ev.type === 'done' ? { type: 'done', stop: ev.stop } : ev
      },
    }
    const { game } = makeGame({ features: [feature], fake: silent })
    const [a] = game.commit(note(asks(NOTE)))
    const [b] = game.commit(note(asks(PROSE)))
    await game.textsIdle()
    expect(notes(game.state)[a!.id]).toBe('一張便條')
    expect(game.state.reports.find((r) => r.id === b!.id)!.narration).toEqual({ text: TEXT_A })
  })
})

describe('S1 判定中先留著的字（不變式 4429；dev/adr/0020 第十一節）', () => {
  it('留著的時候讀檔：丟掉，讀進來的那一局不多東西', async () => {
    const hold = gate(), judge = gate()
    const { game } = make({ narrate: [{ text: TEXT_A, hold: hold.promise }], judge: [slowJudge(judge.promise)] })
    const raw = game.save()
    const [r] = game.commit(note(asks(PROSE)))
    const act = game.act({ kind: 'free', text: '看看' })
    hold.release()
    await game.textsIdle()
    expect(game.lastRun?.status).toBe('running')
    expect(game.liveText(`slot:${PROSE}:${r!.id}`)?.status).toBe('writing')
    expect(game.load(raw)).toBeNull()
    const hash = stateHash(game.state)
    judge.release()
    expect((await act).status).toBe('cancelled')
    await game.textsIdle()
    expect(stateHash(game.state)).toBe(hash)
    expect(game.liveTexts()).toEqual([])
  })

  it('行動帶出回到快照：被收回的那幾份的字丟掉（留著的、排著的都是），快照之前的照樣寫回（0bz）', async () => {
    const judge = gate()
    const { game, fake } = make({
      text: [json('甲'), json('乙')], narrate: [{ text: TEXT_A }], judge: [slowJudge(judge.promise)],
    })
    const [a] = game.commit(note())
    game.commit(note({ changes: [{ op: 'snapshot.take', kind: 'stage', label: '階段開始' } as Change] }))
    const [b] = game.commit(note({ changes: [flag('s1_back')] }))
    // turn.end 已經回到快照：旗標退回去了。再記一次，下一次行動才回去
    expect(b!.retracted).toBe(true)
    game.commit(note({ changes: [{ op: 'snapshot.take', kind: 'stage', label: '階段開始' } as Change] }))
    const [c] = game.commit(note(), { turn: false })
    const [d] = game.commit(note(asks(PROSE)), { turn: false })
    game.commit(note({ changes: [flag('s1_back')] }), { turn: false })
    void game.fillTexts(NOTE, [a!.id])
    void game.fillTexts(NOTE, [c!.id])
    const act = game.act({ kind: 'free', text: '看看' })
    await vi.waitFor(() => expect(fake.requestsFor('text')).toHaveLength(2))
    await game.textsIdle()
    // 判定中：都先留著
    expect(notes(game.state)).toEqual({})
    judge.release()
    const r = await act
    expect(r.reports.some((x) => x.rewind)).toBe(true)
    await game.textsIdle()
    expect(notes(game.state)).toEqual({ [a!.id]: '甲' })
    expect(textOf(game, d!.id)).toBeUndefined()
    expect(game.liveText(`slot:${PROSE}:${d!.id}`)?.status).toBe('cancelled')
  })

  it('還在寫、又排了一次的那一格被收回：兩次都不寫', async () => {
    const hold = gate()
    const { game, fake } = make({ text: [json('甲', { hold: hold.promise })] })
    game.commit(note({ changes: [{ op: 'snapshot.take', kind: 'stage', label: '階段開始' } as Change] }))
    const [c] = game.commit(note(asks(NOTE)))
    game.commit(note({ texts: [{ slot: NOTE, ref: c!.id }] }))
    game.commit(note({ rewind: { kind: 'stage', summary: '回去。' } }))
    hold.release()
    await game.textsIdle()
    expect(notes(game.state)).toEqual({})
    expect(fake.requestsFor('text')).toHaveLength(1)
  })

  it.fails('S1-6：字已經寫好、判定中先留著時，畫面再問同一格不再送一次請求', async () => {
    const judge = gate()
    const { game, fake } = make({ text: [json('甲'), json('乙')], judge: [slowJudge(judge.promise)] })
    const [a] = game.commit(note())
    const act = game.act({ kind: 'free', text: '看看' })
    await game.fillTexts(NOTE, [a!.id])
    await game.fillTexts(NOTE, [a!.id])
    judge.release()
    await act
    await game.textsIdle()
    expect(fake.requestsFor('text')).toHaveLength(1)
  })
})

describe('S1 取消之後同一格又要寫（不變式 4429；dev/adr/0020 第十一節「跑完再跑一次」）', () => {
  it('取消的那一次已經停下來：再要一次就照常寫', async () => {
    const hold = gate()
    const { game } = make({ text: [json('第一張', { hold: hold.promise }), json('第二張')] })
    game.commit(note(asks(NOTE)))
    expect(game.undoSteps()).toBe(true)
    await pause()
    const [r] = game.commit(note(asks(NOTE)))
    await game.textsIdle()
    expect(notes(game.state)).toEqual({ [r!.id]: '第二張' })
  })

  it.fails('S1-2：寫到一半開新局，新的一局同一格也要寫：要寫得出來（現在永遠不寫）', async () => {
    const hold = gate()
    const { game } = make({ text: [json('第一張', { hold: hold.promise }), json('第二張')] }, { ai: 1, narrate: 0 })
    const setup = () => note(asks(NOTE))
    game.newGame({ seed: 1, setup })
    await pause()
    game.newGame({ seed: 2, setup })
    await game.textsIdle()
    expect(Object.values(notes(game.state))).toEqual(['第二張'])
  })

  it.fails('S1-2：回退之後馬上重做同一步也一樣；而且那一格不能一直掛在「還沒寫完」裡（整理日誌會一直跳過它）', async () => {
    const hold = gate()
    const { game } = make({ text: [json('第一張', { hold: hold.promise }), json('第二張')] })
    game.commit(note(asks(NOTE)))
    await pause()
    game.undoSteps()
    game.commit(note(asks(NOTE)))
    await game.textsIdle()
    expect(Object.values(notes(game.state))).toEqual(['第二張'])
  })

  it.fails('S1-3：回退掉還在寫的散文槽：寫到一半的字不能留在即時正文（下一步的報告會用到同一個 id，畫面把它顯示成那一則的正文）', async () => {
    const hold = gate()
    const { game } = make({ narrate: [{ text: TEXT_A, hold: hold.promise }] })
    const [old] = game.commit(note(asks(PROSE)))
    await vi.waitFor(() => expect(game.liveTexts()[0]?.text).not.toBe(''))
    game.undoSteps()
    await game.textsIdle()
    const [next] = game.commit(note({ action: 's1.other' }))
    expect(next!.id).toBe(old!.id)
    expect(game.liveTexts().filter((x) => x.report === next!.id)).toEqual([])
  })

  it.fails('S1-9：散文槽還在寫的時候按重寫：不是真的重寫，就要說明原因（現在回 null，舊的那一次照寫）', async () => {
    const hold = gate()
    const { game, fake } = make({ narrate: [{ text: TEXT_A, hold: hold.promise }] })
    const [r] = game.commit(note(asks(PROSE)))
    await pause()
    const why = game.rewriteText(`slot:${PROSE}:${r!.id}`)
    hold.release()
    await game.textsIdle()
    if (why === null) expect(fake.requestsFor('narrate')).toHaveLength(2)
  })
})
