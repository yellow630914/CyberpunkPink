// 待修 0bo（dev/work/0bo-empty-results.md）：真 AI 長局，寫正文時 <results> 是空的，模型回後設說明被當成正文寫進日誌，另一次正文殘留 </results>。
//   一、沒有結果時不送空的 <results>：送一句規則面的事實（NO_RESULTS）；<input> 的 JSON 也不留 "results": []。
//   二、正文收回來之後：請求用過的標籤殘留的拿掉；整段在講請求的格式（提到 <results> 之類）算這一次失敗，走重試或退路，不寫進日誌。
// 只用形狀判斷（出現請求的標籤名），不看內容主題。全部用假的服務商，不打真的 API。
// 不變式 2856。

import { describe, expect, it } from 'vitest'
import type { AiRequest, ReportDraft } from '../../src'
import { META_ERROR, NO_RESULTS, cleanRequestTags, inputOf, sectionOf } from '../../src'
import { BATTLE_SETUPS, TEST_COMBAT, makeGame, playOut } from '../../src/testkit'

type Rec = Record<string, any>

const draft = (results?: string[]): ReportDraft => ({
  kind: 'action', action: 'toy.walk', location: {}, party: [], timeline: [{ layer: 'meat', text: '走了一段路' }], changes: [],
  outcome: { result: 'ok', summary: '走了一段路。' }, ...(results ? { narration: { results } } : {}),
})

const narrateOf = (reqs: AiRequest[]): AiRequest => reqs[0]!
const textOf = (game: ReturnType<typeof makeGame>['game']): string | undefined => game.state.reports.at(-1)?.narration?.text

// =================================================================================================================================
describe('0bo-1：沒有結果時給 AI 一句規則面的事實，不送空的 <results>', () => {
  it('寫正文的請求：results 是空的 → <results> 是 NO_RESULTS，<input> 沒有 results 這個鍵', () => {
    const { game } = makeGame({})
    const req = game.prompts.preview('narrate', { mode: 'new', report: { action: '走路' }, results: [] } as never, {}).request
    const results = sectionOf(req, 'results')!
    expect(results).toBe(NO_RESULTS)
    expect(results).not.toMatch(/^（沒有）$|^\s*$/)
    expect(results).toMatch(/沒有數值變化/)
    expect(Object.keys(inputOf<Rec>(req))).not.toContain('results')
  })

  it('有結果時照舊：編號一行一筆，<input> 仍帶 results', () => {
    const { game } = makeGame({})
    const req = game.prompts.preview('narrate', { mode: 'new', report: { action: '走路' }, results: ['拿到 5 元', '關係變好'] } as never, {}).request
    expect(sectionOf(req, 'results')).toBe('1. 拿到 5 元\n2. 關係變好')
    expect(inputOf<Rec>(req).results).toEqual(['拿到 5 元', '關係變好'])
  })

  it('潤色同一個規矩', () => {
    const { game } = makeGame({})
    const req = game.prompts.preview('polish', { mode: 'polish', report: {}, results: [], text: '原文。' } as never, {}).request
    expect(sectionOf(req, 'results')).toBe(NO_RESULTS)
    expect(Object.keys(inputOf<Rec>(req))).not.toContain('results')
  })

  it('commitNarrated：草稿沒有結果（沒有 narration、或 results 是空陣列）→ 請求送 NO_RESULTS，不是空的', async () => {
    for (const d of [draft(), draft([])]) {
      const { game, fake } = makeGame({ fake: true, ai: { ai: 1 } })
      await game.commitNarrated(d, { mode: 'new' })
      await game.textIdle()
      const req = narrateOf(fake!.requestsFor('narrate'))
      expect(sectionOf(req, 'results')).toBe(NO_RESULTS)
      expect(Object.keys(inputOf<Rec>(req))).not.toContain('results')
    }
  })

  it('戰鬥結算：<results> 要嘛是編號的結果，要嘛是 NO_RESULTS，不會是空的', async () => {
    const { game, fake } = makeGame({ features: [TEST_COMBAT], seed: 5, fake: true, ai: { ai: 1 } })
    game.startBattle(BATTLE_SETUPS.encounter())
    playOut(game)
    const r = await game.finishBattle()
    await game.textIdle()
    expect(r.status, r.reason).toBe('applied')
    const req = narrateOf(fake!.requestsFor('narrate'))
    const results = sectionOf(req, 'results')!
    expect(results === NO_RESULTS || results.startsWith('1. ')).toBe(true)
    // 把結算的結果拿掉：同一條鏈送的就是 NO_RESULTS（直接看輸入的組法，不靠打出來有沒有掉落）
    expect(game.prompts.preview('narrate', { mode: 'combat', report: {}, results: [] } as never, {}).request.messages.some((m) => String(m.content).includes(NO_RESULTS))).toBe(true)
  })
})

// =================================================================================================================================
describe('0bo-2：cleanRequestTags（只看請求用過的標籤名的形狀）', () => {
  it('沒有標籤：原樣（逐字相同）', () => {
    const t = '  你推開門，雨的味道湧進來。\n\n第二段。 '
    expect(cleanRequestTags(t)).toEqual({ text: t, meta: false, removed: 0 })
  })

  it('殘留在結尾或開頭的標籤拿掉，正文照留', () => {
    expect(cleanRequestTags('你推開門。</results>')).toMatchObject({ text: '你推開門。', meta: false, removed: 1 })
    expect(cleanRequestTags('<results>\n你推開門。')).toMatchObject({ text: '你推開門。', meta: false })
    expect(cleanRequestTags('你推開門。\n</results>\n')).toMatchObject({ text: '你推開門。', meta: false })
    expect(cleanRequestTags('</report>你推開門。</results>')).toMatchObject({ text: '你推開門。', meta: false, removed: 2 })
  })

  it('整段包在一對標籤裡：拿掉這一對，裡面的字照留', () => {
    expect(cleanRequestTags('<text>你推開門。\n雨停了。</text>')).toMatchObject({ text: '你推開門。\n雨停了。', meta: false, removed: 2 })
  })

  it('大小寫與帶屬性的寫法也算', () => {
    expect(cleanRequestTags('你推開門。</RESULTS>').text).toBe('你推開門。')
    expect(cleanRequestTags('<report id="1">\n你推開門。').text).toBe('你推開門。')
  })

  it('標籤夾在句子裡、包著一小段、被反引號包住：整段是在講請求的格式（meta）', () => {
    expect(cleanRequestTags('目前 `<results>` 是空的，沒有可以寫進正文的結果。').meta).toBe(true)
    expect(cleanRequestTags('目前 <results> 是空的，請把要寫的結果填進去。').meta).toBe(true)
    expect(cleanRequestTags('<results>為空，這段只鋪陳場景…</results>\n你推開門。').meta).toBe(true)
    expect(cleanRequestTags('你推開門，<report>裡寫的是空的。').meta).toBe(true)
  })

  it('不是請求的標籤名、或不是角括號：不動', () => {
    const t = '她說：「<br> 這種東西不是標籤。」報告上寫著 results 與 report 兩個字。'
    expect(cleanRequestTags(t)).toEqual({ text: t, meta: false, removed: 0 })
  })
})

// =================================================================================================================================
describe('0bo-3：寫正文的檢查接上 cleanRequestTags（假的服務商）', () => {
  const META = '目前 `<results>` 是空的，沒有可以寫進正文的結果。請把要寫的結果填進 `<results>`，例如：拿到 5 元。'

  it('殘留 </results>：拿掉再存，正文是乾淨的', async () => {
    const { game } = makeGame({ ai: { ai: 1 }, fake: { byTask: { narrate: [{ text: '你推開門，雨停了。</results>\n<covered></covered>' }] } } })
    const r = await game.commitNarrated(draft([]), { mode: 'new' })
    await game.textIdle()
    expect(r.status, r.reason).toBe('applied')
    expect(textOf(game)).toBe('你推開門，雨停了。')
  })

  it('後設回答：這一次算失敗，自動重試（<previous_error> 帶原因）；重試交的正文才進日誌', async () => {
    const { game, fake } = makeGame({ ai: { ai: 1 }, fake: { byTask: { narrate: [{ text: `${META}\n<covered></covered>` }, { text: '你推開門，雨停了。\n<covered></covered>' }] } } })
    const r = await game.commitNarrated(draft([]), { mode: 'new' })
    await game.textIdle()
    expect(r.status, r.reason).toBe('applied')
    const reqs = fake!.requestsFor('narrate')
    expect(reqs.length).toBe(2)
    expect(sectionOf(reqs[1]!, 'previous_error')).toContain(META_ERROR)
    expect(textOf(game)).toBe('你推開門，雨停了。')
    expect(JSON.stringify(game.state.reports)).not.toContain('<results>')
  })

  it('後設回答一直不改：走退路（不寫正文），後設的字不會出現在任何報告裡', async () => {
    const bad = { text: `${META}\n<covered></covered>` }
    const { game } = makeGame({ ai: { ai: 1 }, fake: { byTask: { narrate: [bad, bad, bad, bad, bad] } } })
    const r = await game.commitNarrated(draft([]), { mode: 'new' })
    await game.textIdle()
    expect(r.status, r.reason).toBe('applied')
    expect(textOf(game)).toBeUndefined()
    expect(JSON.stringify(game.state.reports)).not.toMatch(/是空的|填進/)
  })
})
