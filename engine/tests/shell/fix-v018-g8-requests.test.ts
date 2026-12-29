// v0.1.8 G8（dev/work/triage-v018.md 甲 1、2、11）：請求裡同一段字不送兩次、戰敗前半的說明不和報告打架。
import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import type { AiRequest } from '../../src'
import { PROMPT_DEFAULTS, PROMPT_SAMPLES, RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { formFieldsOf, goodReply, inputOf, intentFieldsOf, sectionOf, sentLimits } from '../../src/shell/ai/fakeProvider'
import { NARRATE_MODES } from '../../src/shell/ai/freeAction'
import { genderWho } from '../../src/shell/ai/people'
import { nameSaid } from '../../src/core'
import { makeGame } from '../../src/testkit'

type Rec = Record<string, any>
vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 })
const SAMPLES = PROMPT_SAMPLES as unknown as Record<string, Array<{ id: string; input: unknown; adult?: boolean }>>
/** 判定的 <input> 是規則指名要讀的那一份；生圖的兩個任務的 <input> 是文字；設計師是另一張單的。 */
const SKIP = ['judge', 'image_prompt', 'storyboard', 'quest_designer', 'series_designer']
const { game: g } = makeGame({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: JSON.parse(readFileSync(new URL('../../packs/base/pack.json', import.meta.url), 'utf8')).content }] as never, promptDefaults: PROMPT_DEFAULTS })
const requests = (task: string): AiRequest[] => (SAMPLES[task] ?? []).map((s) => g.prompts.preview(task, s.input as never, s.adult ? { adult: true } : {}).request)
const strings = (v: unknown): string[] => (typeof v === 'string' ? [v] : Array.isArray(v) ? v.flatMap(strings) : v && typeof v === 'object' ? Object.values(v).flatMap(strings) : [])
const rest = (req: AiRequest): string => req.messages.filter((m) => m.role === 'user').map((m) => m.content).join('\n').replace(/<input>[\s\S]*?<\/input>/g, '')

describe('不變式 5029：<input> 只放別的標籤沒有的東西', () => {
  for (const task of Object.keys(SAMPLES).filter((t) => !SKIP.includes(t))) {
    it(task, () => {
      const list = requests(task)
      expect(list.length).toBeGreaterThan(0)
      for (const req of list) {
        const other = rest(req)
        // 六個字以上的中文（id 不算）：已經在別的標籤裡就不再送
        expect(strings(inputOf(req)).filter((s) => s.length >= 6 && /[^\x00-\x7f]/.test(s) && other.includes(s)), sectionOf(req, 'input') ?? '').toEqual([])
      }
    })
  }

  it('文字槽、判讀、填表、寫零件只剩 id；傾向沒有 <input>', () => {
    for (const req of requests('text')) expect(Object.keys(inputOf(req))).toEqual(['slot'])
    for (const req of requests('intent')) expect(Object.keys(inputOf(req))).toEqual(['id'])
    for (const req of requests('design_part')) expect(Object.keys(inputOf(req))).toEqual(['id'])
    for (const req of requests('memory_merge')) expect(Object.keys(inputOf(req))).toEqual(['form'])
    for (const req of requests('tendency')) expect(sectionOf(req, 'input')).toBeNull()
  })

  it('自由行動的算回報：<input> 只有 minutes、hint、grade、kinds；成功程度與玩家的話各在自己的標籤', () => {
    const free = requests('reward').filter((r) => sectionOf(r, 'judgment') !== null)
    expect(free.length).toBeGreaterThan(0)
    for (const req of free) expect(Object.keys(inputOf(req)).sort()).toEqual(['grade', 'hint', 'kinds', 'minutes'])
  })

  it('限制、欄位與清單從自己的標籤讀得回來；假的服務商照它們回', () => {
    for (const req of requests('text')) expect(Object.keys((goodReply(req) as { json: Rec }).json)).toEqual(Object.keys(sentLimits(req)))
    for (const [i, req] of requests('intent').entries()) expect(Object.keys(intentFieldsOf(req))).toEqual(Object.keys((SAMPLES.intent![i]!.input as Rec).fields))
    for (const [i, req] of requests('memory_merge').entries()) expect(Object.keys(formFieldsOf(req))).toEqual(Object.keys((SAMPLES.memory_merge![i]!.input as Rec).fields))
  })
})

describe('戰敗的前半', () => {
  it('說明寫把「開頭」那一幕寫成一段、停在選項之前；不寫「不寫結果」（報告裡就有開頭那一幕）', () => {
    const text = (NARRATE_MODES as Record<string, string>).defeat_cliffhanger!
    expect(text).toContain('「開頭」')
    expect(text).toContain('停在選項之前')
    expect(text).not.toMatch(/動手之前|不寫結果/)
  })
})

describe('性別那幾行：一般的「大家」不算提到叫大家的人', () => {
  it('沒加引號不列，加引號才列', () => {
    const who = (scan: string): string[] => genderWho(g.k, g.state, { who: [], scan })
    expect(who('大家都在等你。')).not.toContain('npc_unison')
    expect(who('「大家」在等你。')).toContain('npc_unison')
  })
  it('不變式 5115：英文名要是單獨的字，欄位名裡的不算；一個字的名字是別的詞的一部分不算（r55 F3：Min、燈）', () => {
    const who = (scan: string): string[] => genderWho(g.k, g.state, { who: [], scan })
    expect(who('{"maxMinutes":240,"Minutes":3}')).not.toContain('npc_min')
    expect(who('Min 在櫃台後面。')).toContain('npc_min')
    for (const t of ['監看燈亮著', '號碼燈一格一格跳', '頭頂的路燈']) expect(nameSaid(t, '燈')).toBe(false)
    expect(nameSaid('燈抬頭看你。', '燈')).toBe(true)
    expect(nameSaid('路燈下，燈在等你。', '燈')).toBe(true)
  })
})
