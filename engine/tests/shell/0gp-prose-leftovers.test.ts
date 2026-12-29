// 待修 0gp（dev/work/0gp-prose-leftovers.md）：0ge 重驗的後續。
//   N1：正文尾端混進 AI 的英文自言自語（「Wait — format: covered line should list numbers; none exist. I'll leave it empty.」，10 次出現 1 次）。
//       根因：正文就是 <covered> 前面的全部文字，沒有標籤；模型在正文與 <covered> 之間（或之後）多寫一行不是正文的話，原樣進日誌。
//       修法（結構，不掃詞、不審內容）：①輸出格式講清楚（COVERED_RULE：輸出只有正文與最後一行 <covered>、沒有編號時寫成 <covered></covered>、這一行之後就結束）；
//       ②收回來之後拿掉結尾整行不是正文語言的行（proseTags.ts 的 cleanStrayTail；splitCovered 取最後一個 <covered>）。
//   第 4 點（全裸時正文讓主角開門走去樓梯間排隊）：注入資料 here 的「在家裡」多一句出門的事實與正面的寫法（HERE_HOME_ROW）。
// 全部用假的服務商，不打真的 API。不變式 3038～3040、3043：①結尾不是正文語言的整行拿掉、其餘不動；②輸出格式講沒有編號時的寫法；③在家時 here 說出門是玩家自己的事；④提示詞 0.3.23。

import { describe, expect, it } from 'vitest'
import type { ReportDraft } from '../../src'
import { COVERED_RULE, PROSE_OUTPUT, cleanStrayTail, splitCovered } from '../../src'
import { HERE_HOME_ROW } from '../../src/shell/ai/promptData'
import { makeGame } from '../../src/testkit'
import { PROMPT_DEFAULTS } from '../../data/prompts'

const draft = (results: string[] = []): ReportDraft => ({
  kind: 'action', action: 'toy.walk', location: {}, party: [], timeline: [{ layer: 'meat', text: '整理了一下儀容' }], changes: [],
  outcome: { result: 'ok', summary: '整理了一下儀容。' }, narration: { results },
})
const textOf = (game: ReturnType<typeof makeGame>['game']): string | undefined => game.state.reports.at(-1)?.narration?.text

const PROSE = '你對著裂角的鏡子攏了攏頭髮，把拉到一半的外套拿在手上。\n\n隔壁的電視還在講早班的路況。'
const SELF_TALK = "Wait — format: covered line should list numbers; none exist. I'll leave it empty."

describe('0gp-1：cleanStrayTail（只看字的種類與行數）', () => {
  it('結尾整行不是正文語言（沒有中日韓的字、四個以上拉丁字詞）：拿掉', () => {
    expect(cleanStrayTail(`${PROSE}\n\n${SELF_TALK}`)).toEqual({ text: PROSE, removed: 1 })
    expect(cleanStrayTail(`${PROSE}\n${SELF_TALK}\n`)).toEqual({ text: PROSE, removed: 1 })
  })

  it('連續多行都是：全拿掉；遇到第一個不是的行就停（中間的段落不動）', () => {
    const mid = 'Okay so that is the plan here.'
    expect(cleanStrayTail(`${PROSE}\n${SELF_TALK}\n${mid}`)).toEqual({ text: PROSE, removed: 2 })
    // 英文行夾在兩段中文之間：不是結尾，不動
    const sandwiched = `你推開門。\n${mid}\n雨停了。`
    expect(cleanStrayTail(sandwiched)).toEqual({ text: sandwiched, removed: 0 })
  })

  it('沒有這種行：逐字相同', () => {
    for (const t of [PROSE, `${PROSE}\n`, '你推開門。', '']) expect(cleanStrayTail(t)).toEqual({ text: t, removed: 0 })
  })

  it('結尾只有一兩個拉丁字詞（招牌、店名、口頭禪）不算；有中日韓的字的行不算', () => {
    for (const t of [`${PROSE}\nNEON BAR`, `${PROSE}\nOK.`, `${PROSE}\nWait — I'm ready 你好`, `${PROSE}\n「Okay, fine, let's go now.」她說`]) {
      expect(cleanStrayTail(t), t).toEqual({ text: t, removed: 0 })
    }
  })

  it('正文本身沒有中日韓的字（輸出語言是英文之類）：整個不動，整段都是這種行也不動', () => {
    const en = 'You push the door open and the rain has stopped.\n\nThe neighbour is still playing the morning news.'
    expect(cleanStrayTail(en)).toEqual({ text: en, removed: 0 })
    expect(cleanStrayTail(SELF_TALK)).toEqual({ text: SELF_TALK, removed: 0 })
  })

  it('不看內容講什麼：同樣形狀的別種英文結尾也拿掉，中文的結尾不論寫什麼都不動', () => {
    expect(cleanStrayTail(`${PROSE}\nThis line is simply not in the story language.`).removed).toBe(1)
    const zh = `${PROSE}\n注意：這一行是中文，形狀上就是正文。`
    expect(cleanStrayTail(zh)).toEqual({ text: zh, removed: 0 })
  })
})

describe('0gp-2：splitCovered 取最後一個 <covered>，那一行之後的字接在正文後面', () => {
  it('舊的寫法照舊：結尾閉合、結尾沒閉合、沒有 <covered>', () => {
    expect(splitCovered('你推開門。\n<covered>1,2</covered>')).toEqual({ text: '你推開門。', covered: [1, 2] })
    expect(splitCovered('你推開門。\n<covered>1,2\n')).toEqual({ text: '你推開門。', covered: [1, 2] })
    expect(splitCovered('你推開門。\n<covered></covered>')).toEqual({ text: '你推開門。', covered: [] })
    expect(splitCovered('你推開門。')).toEqual({ text: '你推開門。', covered: null })
    expect(splitCovered('<covered>1</covered>')).toEqual({ text: '', covered: [1] })
  })

  it('<covered> 後面還有字：編號照取，後面的字接在正文後面（正文沒有被吃掉，也不會夾進編號）', () => {
    expect(splitCovered(`你推開門。\n<covered>1</covered>\n${SELF_TALK}`)).toEqual({ text: `你推開門。\n${SELF_TALK}`, covered: [1] })
    expect(splitCovered(`你推開門。\n<covered>1\n${SELF_TALK}`)).toEqual({ text: `你推開門。\n${SELF_TALK}`, covered: [1] })
  })

  it('<covered> 寫在最前面（前面沒有正文）而後面有字：只拿掉標籤，字都留著', () => {
    expect(splitCovered('<covered></covered>\n你推開門。')).toEqual({ text: '你推開門。', covered: null })
  })
})

describe('0gp-3：寫正文收回來的整條路（假的服務商）：玩家看到的正文不含自言自語', () => {
  const run = async (reply: string, results: string[] = []) => {
    const { game } = makeGame({ ai: { ai: 1 }, fake: { byTask: { narrate: [{ text: reply }] } } })
    const r = await game.commitNarrated(draft(results), { mode: 'new' })
    await game.textIdle()
    expect(r.status, r.reason).toBe('applied')
    return textOf(game)
  }

  it('自言自語夾在正文與 <covered> 之間（沒有結果時）', async () => {
    expect(await run(`${PROSE}\n\n${SELF_TALK}\n<covered></covered>`)).toBe(PROSE)
  })

  it('自言自語接在 <covered> 後面', async () => {
    expect(await run(`${PROSE}\n<covered></covered>\n${SELF_TALK}`)).toBe(PROSE)
  })

  it('有結果時：編號照對（沒寫到的照舊標出來），自言自語不進正文', async () => {
    const { game } = makeGame({ ai: { ai: 1 }, fake: { byTask: { narrate: [{ text: `${PROSE}\n${SELF_TALK}\n<covered>1</covered>` }] } } })
    await game.commitNarrated(draft(['拿到 5 元', '關係變好']), { mode: 'new' })
    await game.textIdle()
    const n = game.state.reports.at(-1)!.narration!
    expect(n.text).toBe(PROSE)
    expect(n.uncovered).toEqual([2])
  })

  it('沒有自言自語時正文逐字不變', async () => {
    expect(await run(`${PROSE}\n<covered></covered>`)).toBe(PROSE)
  })

  it('整段正文是英文（輸出語言不是中文的玩家）：不動', async () => {
    const en = 'You push the door open and the rain has stopped.'
    expect(await run(`${en}\n<covered></covered>`)).toBe(en)
  })
})

describe('0gp-4：輸出格式與提示詞', () => {
  it('輸出格式講清楚：只有正文與最後一行 <covered>；沒有編號可列時寫成 <covered></covered>；這一行之後就結束；接在 <net> 那一句後面', () => {
    expect(COVERED_RULE).toContain('輸出只有兩部分：正文，和正文後面的最後一行 <covered>')
    expect(COVERED_RULE).toContain('<results> 沒有編號可列時，那一行寫成 <covered></covered>')
    expect(COVERED_RULE).toContain('這一行之後就結束')
    expect(PROSE_OUTPUT.endsWith(COVERED_RULE)).toBe(true)
  })

  it('寫正文與潤色的請求：system 的最後就是輸出格式', () => {
    const { game } = makeGame({})
    for (const task of ['narrate', 'polish']) {
      const mode = task === 'polish' ? 'polish' : 'new'
      const req = game.prompts.preview(task, { mode, report: {}, results: [], ...(task === 'polish' ? { text: '原文。' } : {}) } as never, {}).request
      expect(req.system, task).toContain(COVERED_RULE)
    }
  })

  it('在家時 here 的「在家裡」：說明出門是玩家自己在家的畫面上做的事、這一步結束時人還在屋裡、寫到準備好為止（只有事實與正面的寫法）', () => {
    expect(HERE_HOME_ROW.startsWith('在家裡：人在自己住處的室內，不在街上；下面的區與街區是這間屋子所在的外頭')).toBe(true)
    expect(HERE_HOME_ROW).toContain('走出大門是玩家自己在家的畫面上做的事')
    expect(HERE_HOME_ROW).toContain('這一步結束時人還在屋裡')
    expect(HERE_HOME_ROW).toContain('寫到準備好、站在門前為止')
    expect(HERE_HOME_ROW).not.toMatch(/不要|不准|不可|禁止|不得/)
  })

  it('提示詞版本 0.3.26', () => {
    expect(['0.3.26', '0.3.27', '0.3.28', '0.3.29', '0.3.30', '0.3.31', '0.3.32', '0.3.33', '0.3.34']).toContain(PROMPT_DEFAULTS.version)
  })
})
