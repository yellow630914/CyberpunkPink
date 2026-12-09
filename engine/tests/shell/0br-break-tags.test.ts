// 0br Q2（測試 session 任務巡覽）：寫正文收回來之後，HTML 的換行標籤（<br>、<br/>、<br />、</br>）換成換行。
// 只看標籤的形狀、不看內容；和 0bo 的 cleanRequestTags 同類的格式整理（engine/src/shell/ai/proseTags.ts）。不變式 2860。
// 資料側查過：正式世界包裡沒有 <br>／</br>，殘留是模型寫出來的，所以修在正文整理。

import { describe, expect, it } from 'vitest'
import type { ReportDraft } from '../../src'
import { cleanBreakTags } from '../../src'
import { makeGame } from '../../src/testkit'

const draft = (): ReportDraft => ({
  kind: 'action', action: 'toy.walk', location: {}, party: [], timeline: [{ layer: 'meat', text: '走了一段路' }], changes: [],
  outcome: { result: 'ok', summary: '走了一段路。' },
})

describe('0br-2：cleanBreakTags', () => {
  it('沒有換行標籤：原樣回傳，逐字相同', () => {
    const t = '你推開門。\n\n雨停了。 a < b > c'
    expect(cleanBreakTags(t)).toEqual({ text: t, removed: 0 })
  })

  it('自己占一行的 </br>（測試 session 看到的）：拿掉，不留多的空行', () => {
    expect(cleanBreakTags('你走了出去。\n\n</br>\n\n下一段。')).toEqual({ text: '你走了出去。\n\n下一段。', removed: 1 })
    expect(cleanBreakTags('你走了出去。\n\n</br>')).toEqual({ text: '你走了出去。', removed: 1 })
  })

  it('四種寫法、大小寫不拘：句子中間的換成換行，標籤前後的空白收掉', () => {
    expect(cleanBreakTags('甲<br>乙').text).toBe('甲\n乙')
    expect(cleanBreakTags('甲 <br/> 乙').text).toBe('甲\n乙')
    expect(cleanBreakTags('甲<br />乙').text).toBe('甲\n乙')
    expect(cleanBreakTags('甲</br>乙').text).toBe('甲\n乙')
    expect(cleanBreakTags('甲<BR>乙</Br>丙')).toEqual({ text: '甲\n乙\n丙', removed: 2 })
  })

  it('只看形狀：其他標籤、長得像但不是的字不動', () => {
    const t = '她寫了 <b>粗體</b>、<brand>、<bar/>，還有 a<br b 這種殘缺的。'
    expect(cleanBreakTags(t)).toEqual({ text: t, removed: 0 })
  })
})

describe('0br-2：寫正文的檢查接上 cleanBreakTags（假的服務商）', () => {
  it('正文殘留 </br>：存進報告的正文是乾淨的', async () => {
    const { game } = makeGame({ ai: { ai: 1 }, fake: { byTask: { narrate: [{ text: '你走了出去。\n\n</br>\n<covered></covered>' }] } } })
    const r = await game.commitNarrated(draft(), { mode: 'new' })
    await game.textIdle()
    expect(r.status, r.reason).toBe('applied')
    expect(game.state.reports.at(-1)?.narration?.text).toBe('你走了出去。')
  })

  it('正文中間的 <br> 換成換行', async () => {
    const { game } = makeGame({ ai: { ai: 1 }, fake: { byTask: { narrate: [{ text: '你推開門。<br>雨停了。\n<covered></covered>' }] } } })
    const r = await game.commitNarrated(draft(), { mode: 'new' })
    await game.textIdle()
    expect(r.status, r.reason).toBe('applied')
    expect(game.state.reports.at(-1)?.narration?.text).toBe('你推開門。\n雨停了。')
  })
})
