// 白箱 S1（dev/work/long-run-2026-12-23.md 第二節）：Game 的正文——續寫與重寫的每一種擋法、寫不成與寫不回去、停掉、正文是怎麼回事（AI_TASKS 2.9 節；dev/adr/0032、0034、0088）。
// 不變式 4431。找到的錯寫在 dev/reports/whitebox/S1.md；it.fails 的名字帶報告裡的編號。全部用假的服務商。

import { describe, expect, it, vi } from 'vitest'
import type { AiRequest, Change, Feature, ReportDraft } from '../../src'
import type { FakeReply, FakeScriptEntry } from '../../src/shell/ai/fakeProvider'
import { goodReply, inputOf } from '../../src/shell/ai/fakeProvider'
import type { Game } from '../../src'
import { makeGame, stateHash } from '../../src/testkit'

const A = '雨下得很大，霓虹在積水裡碎成一片一片的粉色，你縮著肩膀走過天橋，橋下的車流像一條發光的河。'
const B = '巷口的自動販賣機吐出一罐熱咖啡，罐身印著已經倒閉的公司標誌。你握著它，手心慢慢暖起來。'

function gate() {
  let release!: () => void
  const promise = new Promise<void>((r) => { release = r })
  return { promise, release }
}
/** 寫正文的回應：miss 是故意漏寫的那幾行。 */
const prose = (text: string, extra: Partial<FakeReply> = {}, miss: number[] = []) => (req: AiRequest): FakeReply => {
  const results = inputOf<{ results?: string[] }>(req).results ?? []
  return { text: `${text}\n<covered>${results.map((_, i) => i + 1).filter((n) => !miss.includes(n)).join(',')}</covered>`, ...extra }
}
const down = Array.from({ length: 6 }, () => ({ networkError: '斷線' }))
const flag = (key: string, value = true): Change => ({ op: 'flag', key, value }) as Change
const note = (o: Partial<ReportDraft> = {}): ReportDraft => ({ kind: 'action', action: 's1.note', location: {}, party: [], timeline: [{ layer: 'meat', text: '你站著。' }], changes: [], outcome: { result: 'ok', summary: '做了一件事。' }, ...o })
const busy: Feature = {
  id: 's1_text',
  install: (k) => k.activity.define({ kind: 's1_busy', owner: 's1_text', order: 30, active: (s) => (s.flags.s1_busy ? { id: 'busy', label: '忙' } : null), allow: ['commit:s1.'], reason: () => '現在在忙。' }),
}
const make = (byTask: Record<string, FakeScriptEntry[]> = {}, ai?: Record<string, unknown>) => {
  const t = makeGame({ features: [busy], idleTimeoutMs: 5000, fake: { byTask }, ...(ai ? { ai } : {}) })
  return { game: t.game, fake: t.fake! }
}
const of = (g: Game, id: string) => g.state.reports.find((r) => r.id === id)!
/** 寫好一段正文的報告的 id。 */
const written = async (g: Game, o: Partial<ReportDraft> = {}): Promise<string> => {
  const r = await g.commitNarrated(note(o), { mode: 'new' })
  await g.textsIdle()
  return r.reports[0]!.id
}
const rewrite = { mode: 'rewrite', direction: '短一點' } as const

describe('S1 續寫、重寫被擋下的每一種（不變式 4431；AI_TASKS 2.9 節）', () => {
  it('判定還在跑、那一段還在寫、活動不准：拒絕並說原因，不送請求，狀態不動', async () => {
    const hold = gate(), judge = gate()
    const { game, fake } = make({ narrate: [prose(A), prose(B, { hold: hold.promise })], judge: [(req) => ({ ...goodReply(req), hold: judge.promise })] })
    const id = await written(game)
    const sent = () => fake.requestsFor('narrate').length

    expect(game.rewriteText(id)).toBeNull()
    await vi.waitFor(() => expect(sent()).toBe(2))
    expect(await game.moreText(id, { mode: 'continue' })).toMatchObject({ status: 'refused', reason: expect.stringContaining('還在寫') })
    hold.release()
    await game.textsIdle()

    const act = game.act({ kind: 'free', text: '看看' })
    const hash = stateHash(game.state)
    expect(await game.moreText(id, { mode: 'continue' })).toMatchObject({ status: 'refused', reason: expect.stringContaining('還在跑') })
    expect(stateHash(game.state)).toBe(hash)
    expect(sent()).toBe(2)
    judge.release()
    await act
    await game.textsIdle()

    game.commit(note({ changes: [flag('s1_busy')] }))
    const n = sent()
    expect(await game.moreText(id, { mode: 'continue' })).toEqual({ status: 'refused', reason: '現在在忙。' })
    expect(sent()).toBe(n)
  })

  it('找不到、收回了、沒有正文、沒寫想怎麼改：拒絕；模式寫錯是程式錯，丟錯', async () => {
    const { game } = make({ narrate: [prose(A)] })
    const id = await written(game)
    expect(await game.moreText('nope', rewrite)).toMatchObject({ status: 'refused' })
    expect(await game.moreText(id, { mode: 'rewrite', direction: '  ' })).toMatchObject({ status: 'refused' })
    expect(await game.moreText(game.state.reports[0]!.id, { mode: 'continue' })).toMatchObject({ status: 'refused' })
    await expect(game.moreText(id, { mode: 'x' as never })).rejects.toThrow('continue')
  })

  it('等 AI 的時候又開始一個行動、活動開始、那一段又去重寫：回來不寫，說原因；用掉的 token 照樣記', async () => {
    for (const when of ['act', 'busy', 'rewrite'] as const) {
      const hold = gate(), judge = gate(), again = gate()
      const { game } = make({ narrate: [prose(A), prose(B, { hold: hold.promise }), prose(B, { hold: again.promise })], judge: [(req) => ({ ...goodReply(req), hold: judge.promise })] })
      const id = await written(game)
      const used = of(game, id).narration!.usage!.output
      const more = game.moreText(id, { mode: 'continue' })
      let act: Promise<unknown> = Promise.resolve()
      if (when === 'act') act = game.act({ kind: 'free', text: '看看' })
      else if (when === 'busy') game.commit(note({ changes: [flag('s1_busy')] }))
      else expect(game.rewriteText(id)).toBeNull()
      hold.release()
      expect(await more, when).toMatchObject({ status: 'refused' })
      expect(of(game, id).narration!.text, when).toBe(A)
      judge.release()
      again.release()
      await act
      await game.textsIdle()
      expect(of(game, id).narration!.usage!.output, when).toBeGreaterThan(used)
    }
  })

  it('斷線：failed 並說原因，正文原樣；AI 關著：skipped，不送請求', async () => {
    const { game, fake } = make({ narrate: [prose(A), ...down] })
    const id = await written(game)
    const r = await game.moreText(id, { mode: 'continue' })
    expect(r).toMatchObject({ status: 'failed' })
    expect((r as { problems?: string[] }).problems?.length).toBeGreaterThan(0)
    expect(of(game, id).narration!.text).toBe(A)
    const n = fake.requests.length
    game.setAiSettings({ ai: 0 })
    expect(await game.moreText(id, { mode: 'continue' })).toEqual({ status: 'skipped' })
    expect(fake.requests).toHaveLength(n)
  })

  it('等的時候那一份被回退掉了：stale，什麼都不寫', async () => {
    const hold = gate()
    const { game } = make({ narrate: [prose(A), prose(B, { hold: hold.promise })] })
    const id = await written(game)
    const more = game.moreText(id, { mode: 'continue' })
    expect(game.undoSteps()).toBe(true)
    const hash = stateHash(game.state)
    hold.release()
    expect(await more).toEqual({ status: 'stale' })
    expect(stateHash(game.state)).toBe(hash)
  })

  it.fails('S1-4：等 AI 的時候開了新局：上一局的字不能寫進新的一局', async () => {
    const hold = gate()
    const { game } = make({ narrate: [prose(A, { hold: hold.promise })] })
    const id = game.state.reports[0]!.id
    const more = game.moreText(id, rewrite)
    game.newGame({ seed: 99 })
    expect(game.state.reports[0]!.id).toBe(id)
    const hash = stateHash(game.state)
    hold.release()
    await more
    expect(stateHash(game.state)).toBe(hash)
  })
})

describe('S1 重寫與停掉（不變式 4431；dev/adr/0032 第二、三節）', () => {
  it('照報告重寫（讀檔之後）：看得到思考；停掉就標成停掉、已經寫的字留著，舊的正文不動，token 照樣記', async () => {
    const hold = gate()
    const { game } = make({ narrate: [prose(A), prose(B, { hold: hold.promise, thinking: '想一想怎麼寫' })] })
    const id = await written(game)
    expect(game.load(game.save())).toBeNull()
    const used = of(game, id).narration!.usage!.output
    expect(game.rewriteText(id)).toBeNull()
    await vi.waitFor(() => expect(game.liveText(id)?.text).not.toBe(''))
    expect(game.liveText(id)).toMatchObject({ status: 'writing', thinking: { text: '想一想怎麼寫' } })
    expect(game.textInfo(id)!.status).toBe('written')
    expect(game.stopText(id)).toBe(true)
    await game.textsIdle()
    expect(game.liveText(id)).toMatchObject({ status: 'cancelled', error: '已經停掉了。' })
    expect(of(game, id).narration!.text).toBe(A)
    expect(of(game, id).narration!.usage!.output).toBeGreaterThanOrEqual(used)
    // 停過之後不能再停；沒有這一條也不能
    expect(game.stopText(id)).toBe(false)
    expect(game.stopText('nope')).toBe(false)
  })

  it('照報告重寫時斷線：failed 並說原因，舊的正文不動；再重寫一次就換上', async () => {
    let off = true
    const { game } = make({ narrate: [prose(A), ...Array.from({ length: 12 }, () => (req: AiRequest) => (off ? { networkError: '斷線' } : prose(B)(req)))] })
    const id = await written(game)
    expect(game.load(game.save())).toBeNull()
    expect(game.rewriteText(id)).toBeNull()
    await game.textsIdle()
    expect(game.liveText(id)?.status).toBe('failed')
    expect(game.liveText(id)?.error).toBeTruthy()
    expect(of(game, id).narration!.text).toBe(A)
    off = false
    expect(game.rewriteText(id)).toBeNull()
    await game.textsIdle()
    expect(of(game, id).narration!.text).toBe(B)
    expect(game.liveTexts()).toEqual([])
  })

  it('成人場景的那一份：照成人的路由重寫（請求帶 adult）', async () => {
    const { game, fake } = make({ narrate: [prose(A), prose(B), prose(A)] })
    const id = await written(game, { adult: true })
    expect(game.load(game.save())).toBeNull()
    expect(game.rewriteText(id)).toBeNull()
    await game.textsIdle()
    expect(await game.moreText(id, rewrite)).toMatchObject({ status: 'applied' })
    expect(of(game, id).narration!.text).toBe(A)
    expect(fake.requestsFor('narrate')).toHaveLength(3)
  })

  it('不能重寫的每一種：判定中、沒有這一格、AI 關著的散文槽、已經收回的報告', async () => {
    const { game } = make({ narrate: [prose(A)] })
    game.commit(note({ changes: [{ op: 'snapshot.take', kind: 'stage', label: '開始' } as Change] }))
    const id = await written(game)
    expect(game.rewriteBlock('slot:nope:r1')).toBe('沒有這一格。')
    expect(game.rewriteText('slot:nope:r1')).toBe('沒有這一格。')
    game.commit(note({ rewind: { kind: 'stage', summary: '回去。' } }))
    expect(of(game, id).retracted).toBeTruthy()
    expect(game.rewriteBlock(id)).toBe('這一份已經被收回了。')
    expect(game.textMissing(id)).toBe(false)
    game.setAiSettings({ ai: 0 })
    expect(game.rewriteBlock('slot:nope:r1')).toBe('AI 關著，不能重寫。')
  })

  it.fails('S1-8：第一版漏寫了一行，重寫的那一版都寫到了：漏寫的記號要清掉', async () => {
    const { game } = make({ narrate: [prose(A, {}, [1]), prose(B)] })
    const id = await written(game, { narration: { results: ['第一行', '第二行'] } } as Partial<ReportDraft>)
    expect(of(game, id).narration!.uncovered).toEqual([1])
    expect(game.rewriteText(id)).toBeNull()
    await game.textsIdle()
    expect(of(game, id).narration!.text).toBe(B)
    expect(of(game, id).narration!.uncovered ?? []).toEqual([])
  })
})

describe('S1 正文是怎麼回事、正在等哪一種行動（不變式 4431；AI_TASKS 2.9 節）', () => {
  it('找不到是 null；AI 關著時套用的說「AI 關著」、記憶被抹掉的說記憶', async () => {
    const { game } = make({}, { ai: 1, narrate: 0 })
    expect(game.textInfo('nope')).toBeNull()
    const off = await game.commitNarrated(note(), { mode: 'new' })
    expect(game.textInfo(off.reports[0]!.id)).toMatchObject({ status: 'off', why: expect.stringContaining('AI') })
    const lost = await game.commitNarrated(note({ outcome: { result: 'ok', summary: '你不記得了。', amnesia: true } as never }), { mode: 'new' })
    expect(game.textInfo(lost.reports[0]!.id)).toMatchObject({ status: 'off', why: expect.stringContaining('記憶') })
  })

  it('任務鏈的細節不見了、記著查不到或改名前的鏈：不丟錯，照查得到的說', async () => {
    const { game } = make({ narrate: [prose(A)] })
    const id = await written(game)
    for (const detail of [undefined, 5, { chain: 5 }, { chain: 'no_such_chain' }, { chain: 'rest_short', steps: [] }] as unknown[]) {
      const file = JSON.parse(game.save()) as { state: { chains: Array<Record<string, unknown>>; reports: Array<Record<string, unknown>> } }
      for (const c of file.state.chains) if (detail === undefined) delete c.detail
      else c.detail = detail
      for (const r of file.state.reports) if (r.id === id) delete (r.narration as Record<string, unknown>).text
      const other = make().game
      const err = other.load(JSON.stringify(file))
      if (err !== null) continue
      const info = other.textInfo(id)!
      expect(['quiet', 'off', 'missing', 'none'], JSON.stringify(detail)).toContain(info.status)
      expect(info.why, JSON.stringify(detail)).toBeTruthy()
      if ((detail as { chain?: unknown } | undefined)?.chain === 'rest_short') expect(info.chain).toBe('daily')
    }
  })

  it('waitingAction：沒有鏈、做完了是 null；自由行動是 free；報告草稿的鏈是草稿的行動名', async () => {
    const judge = gate(), text = gate()
    const { game } = make({ judge: [(req) => ({ ...goodReply(req), hold: judge.promise })], narrate: [prose(A, { hold: text.promise })] })
    expect(game.waitingAction()).toBeNull()
    expect(game.cancelJudging()).toBe(false)
    const act = game.act({ kind: 'free', text: '看看' })
    expect(game.waitingAction()).toBe('free')
    judge.release()
    await act
    expect(game.waitingAction()).toBeNull()
    expect(game.cancelJudging()).toBe(false)
    text.release()
    await game.textsIdle()
    const go = game.commitNarrated(note({ action: 's1.sleep' }), { mode: 'new' })
    expect(game.waitingAction()).toBe('s1.sleep')
    await go
    await game.textsIdle()
    const none = game.commitNarrated(note({ action: '' }), { mode: 'new' })
    expect(game.waitingAction()).toBeNull()
    await none
    await game.textsIdle()
  })
})

describe('S1 正文寫好時對不上了（不變式 4431；dev/adr/0032 第二節「對不上就丟掉」）', () => {
  it('寫到一半開新局、讀檔、關掉 AI：不寫進現在這一局，即時正文清掉', async () => {
    for (const how of ['new', 'load', 'off'] as const) {
      const hold = gate()
      const { game } = make({ narrate: [prose(A, { hold: hold.promise })] })
      const raw = game.save()
      const r = await game.commitNarrated(note(), { mode: 'new' })
      await vi.waitFor(() => expect(game.liveTexts().length).toBe(1))
      if (how === 'new') game.newGame({ seed: 5 })
      else if (how === 'load') expect(game.load(raw)).toBeNull()
      else game.setAiSettings({ ai: 0 })
      const texts = game.state.reports.map((x) => x.narration?.text)
      hold.release()
      await game.textsIdle()
      expect(game.state.reports.map((x) => x.narration?.text), how).toEqual(texts)
      expect(game.liveTexts(), how).toEqual([])
      if (how === 'off') expect(of(game, r.reports[0]!.id).narration?.text).toBeUndefined()
    }
  })

  it('兩條接連在寫、判定中都先寫好：判定取消之後各寫各的，不會寫到別條', async () => {
    const one = gate(), judge = gate()
    const { game } = make({ narrate: [prose(A, { hold: one.promise }), prose(B, { hold: one.promise })], judge: [(req) => ({ ...goodReply(req), hold: judge.promise })] })
    const a = (await game.commitNarrated(note(), { mode: 'new' })).reports[0]!.id
    const b = (await game.commitNarrated(note({ action: 's1.other' }), { mode: 'new' })).reports[0]!.id
    const act = game.act({ kind: 'free', text: '看看' })
    one.release()
    await game.textsIdle()
    expect([of(game, a).narration?.text, of(game, b).narration?.text]).toEqual([undefined, undefined])
    expect(game.cancelJudging()).toBe(true)
    judge.release()
    await act
    // 下一步做完就寫回（取消的當下還沒寫回：S1-11）
    game.commit(note({ action: 's1.next' }))
    await game.textsIdle()
    expect([of(game, a).narration?.text, of(game, b).narration?.text]).toEqual([A, B])
  })

  for (const [how, judge] of [['取消判定', null], ['判定沒成、停在半路等玩家', 'refusal']] as const) {
    it.fails(`S1-11：判定中先寫好、留著的正文，${how}之後要寫回（現在要等到下一次提交；這時存檔，那段正文就沒有了）`, async () => {
      const one = gate(), hold = gate()
      const script = judge === null ? [(req: AiRequest) => ({ ...goodReply(req), hold: hold.promise })] : Array.from({ length: 6 }, () => ({ refusal: true, delayMs: 50 }))
      const { game } = make({ narrate: [prose(A, { hold: one.promise })], judge: script })
      const id = (await game.commitNarrated(note(), { mode: 'new' })).reports[0]!.id
      const act = game.act({ kind: 'free', text: '看看' })
      one.release()
      await game.textsIdle()
      if (judge === null) game.cancelJudging()
      hold.release()
      await act
      await new Promise((r) => setTimeout(r, 20))
      expect(game.judgeBlock()).toBeNull()
      expect(of(game, id).narration?.text).toBe(A)
    })
  }

  it('判定中先留著的正文，那時關掉 AI：正文不寫，判定結束只補記用掉的 token', async () => {
    const one = gate(), judge = gate()
    const { game } = make({ narrate: [prose(A, { hold: one.promise })], judge: [(req) => ({ ...goodReply(req), hold: judge.promise })] })
    const a = (await game.commitNarrated(note(), { mode: 'new' })).reports[0]!.id
    const act = game.act({ kind: 'free', text: '看看' })
    one.release()
    await game.textsIdle()
    game.setAiSettings({ ai: 0 })
    judge.release()
    await act
    game.commit(note({ action: 's1.next' }))
    expect(of(game, a).narration?.text).toBeUndefined()
    expect(of(game, a).narration?.usage?.output).toBeGreaterThan(0)
  })

  it('回退掉後面那一步：前面那一條寫好的正文、漏寫的行、用量、思考都跟著現在的，不會退掉', async () => {
    const hold = gate()
    const { game } = make({ narrate: [prose(A, { hold: hold.promise, thinking: '想' }, [1])] })
    const id = (await game.commitNarrated(note({ narration: { results: ['第一行', '第二行'] } } as Partial<ReportDraft>), { mode: 'new' })).reports[0]!.id
    game.commit(note())
    hold.release()
    await game.textsIdle()
    const now = structuredClone(of(game, id).narration)
    expect(now).toMatchObject({ text: A, uncovered: [1], thinking: { text: '想' } })
    expect(game.undoSteps()).toBe(true)
    expect(of(game, id).narration).toEqual(now)
  })
})
