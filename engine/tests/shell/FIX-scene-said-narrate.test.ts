// FIX-scene-said 的核心部分（cpp-architect；dev/adr/0079；不變式 2734）：寫正文的 <report> 帶草稿或報告的 input（玩家的原話），
// 第一次寫正文（narrateInputOf：commitNarrated、成人場景的 closing／full 收尾都走它）與從報告續寫、重寫（moreText）一樣。
// 成人場景結束的草稿把整場說過的話放進 input 是功能的事（tests/pending/FIX-scene-said.test.ts，交給 cpp-feature）；這裡用自己寫的草稿驗。

import { describe, expect, it } from 'vitest'
import type { ReportDraft } from '../../src'
import { inputOf } from '../../src'
import { narrateInputOf } from '../../src/shell/narrated'
import { makeGame } from '../../src/testkit'

const SAID = '今晚留下來，好嗎？\n別走。'

function draft(o: Partial<ReportDraft> = {}): ReportDraft {
  return {
    kind: 'social', action: 'toy.said', location: {}, party: [], timeline: [{ layer: 'meat', text: '你對她說了幾句話。' }], changes: [],
    outcome: { result: 'ok', summary: '說了話。' }, narration: { results: [] }, ...o,
  }
}

describe('不變式 2734：寫正文的 <report> 帶 input', () => {
  it('narrateInputOf：草稿有 input 就原樣放進 report.input（換行照留）；沒有就沒有這個鍵', () => {
    const { game } = makeGame()
    const withSaid = narrateInputOf(game.k, game.state, draft({ input: SAID }), 'new')
    expect(withSaid.report.input).toBe(SAID)
    const none = narrateInputOf(game.k, game.state, draft(), 'new')
    expect('input' in none.report).toBe(false)
    // 空字串當作沒有
    expect('input' in narrateInputOf(game.k, game.state, draft({ input: '' }), 'new').report).toBe(false)
  })

  it('commitNarrated：寫正文的請求 <input> 的 report.input 是草稿的 input；報告上也留著', async () => {
    const { game, fake } = makeGame({ fake: true })
    const r = await game.commitNarrated(draft({ input: SAID }), { mode: 'new' })
    expect(r.status, r.reason).toBe('applied')
    await game.textIdle()
    const req = fake!.requestsFor('narrate')
    expect(req).toHaveLength(1)
    expect(inputOf<{ report: Record<string, unknown> }>(req[0]!).report.input).toBe(SAID)
    expect(game.state.reports.find((x) => x.action === 'toy.said')!.input).toBe(SAID)
  })

  it('commitNarrated：草稿沒有 input 時，請求的 report 沒有 input（和以前一樣）', async () => {
    const { game, fake } = makeGame({ fake: true })
    await game.commitNarrated(draft(), { mode: 'new' })
    await game.textIdle()
    expect('input' in inputOf<{ report: Record<string, unknown> }>(fake!.requestsFor('narrate')[0]!).report).toBe(false)
  })

  it('moreText：續寫、重寫一份有 input 的報告，請求的 report.input 是那一份報告的 input；沒有 input 的報告不帶', async () => {
    const { game, fake } = makeGame({ fake: true })
    const [withSaid] = game.commit({ ...draft({ input: SAID }), narration: { results: [], text: '原本的正文。' } } as ReportDraft)
    const [plain] = game.commit({ ...draft(), narration: { results: [], text: '另一段正文。' } } as ReportDraft)
    fake!.requests.length = 0
    expect((await game.moreText(withSaid!.id, { mode: 'continue' })).status).toBe('applied')
    expect((await game.moreText(withSaid!.id, { mode: 'rewrite', direction: '寫得慢一點。' })).status).toBe('applied')
    expect((await game.moreText(plain!.id, { mode: 'continue' })).status).toBe('applied')
    const reqs = fake!.requestsFor('narrate').map((q) => inputOf<{ report: Record<string, unknown> }>(q).report)
    expect(reqs).toHaveLength(3)
    expect(reqs[0]!.input).toBe(SAID)
    expect(reqs[1]!.input).toBe(SAID)
    expect('input' in reqs[2]!).toBe(false)
  })
})
