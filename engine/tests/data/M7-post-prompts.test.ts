// 驗收測試：dev/work/M7-post-prompts.md（cpp-data）。發文的後果用到的提示詞資料：敘事讀得到 {{buzz}}、判讀 post_take 自己的規則、post_take 的樣本情境。
// 規格：dev/adr/0026 第三節、7.3 節、第八節；PROMPTS 2.8、2.9 節；AI_TASKS 4.8 節；不變式 1558。
// 只驗結構、鍵與位置（不做詞表檢查：不比對文字的內容；使用者 2026-12-04）。
// 做完搬到 engine/tests/data/M7-post-prompts.test.ts（import 的相對路徑不變）。

import { describe, expect, it } from 'vitest'
import { CORE_PACK } from '../../data'
import * as PROMPTS from '../../data/prompts'
import { PROMPT_DEFAULTS } from '../../data/prompts'
import { FakeProvider, promptSampleProblems, sanitizePromptDefaults, unknownVars } from '../../src'
import { allFeatures } from '../../src/features'
import { makeGame } from '../../src/testkit'

type Rec = Record<string, any>
const D = sanitizePromptDefaults(PROMPT_DEFAULTS)
const SAMPLES = (PROMPTS as unknown as { PROMPT_SAMPLES?: Record<string, unknown[]> }).PROMPT_SAMPLES
const game = () => makeGame({ fake: new FakeProvider(), features: allFeatures(), content: [CORE_PACK], promptDefaults: PROMPT_DEFAULTS } as never).game

describe('M7-post-prompts（1558）', () => {
  // M7-context-core 第 5 項：每次都變的變數不寫進 system 的任何一段（會讓快取重建），改列在 volatile，在每次的那一層放自己一段 <buzz>；
  // system 只留一句「<buzz>（有才有）是……」
  it('narrate 讀得到閒話：volatile 列了 buzz，段落、前段、後段都不寫 {{buzz}}；有一句講 <buzz>；字典裡有 buzz 而且是 volatile；narrate 沒有字典外的變數', () => {
    const t = D.tasks.narrate!
    const texts = [...Object.values(t.sections), t.post]
    expect(t.volatile).toContain('buzz')
    for (const x of [...texts, t.pre]) expect(x).not.toContain('{{buzz}}')
    expect(texts.some((x) => x.includes('<buzz>'))).toBe(true)
    const g = game()
    const known = g.prompts.vars().map((r) => r.id)
    expect(known).toContain('buzz')
    expect(g.prompts.vars().find((r) => r.id === 'buzz')?.volatile).toBe(true)
    for (const x of [...texts, t.pre]) expect(unknownVars(x, known)).toEqual([])
  })

  it('判讀 post_take 有自己的規則 intent:post_take：段落是 intent 那一份有的段落，至少一段不空', () => {
    const own = D.tasks['intent:post_take']
    expect(own, '沒有 tasks/intent__post_take.json').toBeDefined()
    const allowed = Object.keys(D.tasks.intent!.sections)
    expect(Object.keys(own!.sections).every((k) => allowed.includes(k))).toBe(true)
    expect(Object.values(own!.sections).some((x) => x.trim().length > 0)).toBe(true)
    expect(game().k.intents.get('post_take')).toBeDefined()
  })

  it('intent 的樣本裡有一個是 post_take（input.id），情況描述不空、欄位有 tone 與 e；intent 的樣本照樣過 promptSampleProblems', () => {
    const list = (SAMPLES?.intent ?? []) as Rec[]
    const s = list.find((x) => x.input?.id === 'post_take')
    expect(s, 'samples/intent.json 沒有 post_take 的樣本').toBeDefined()
    expect(String(s!.input.text).trim().length).toBeGreaterThan(0)
    expect(Object.keys(s!.input.fields)).toEqual(expect.arrayContaining(['tone', 'e']))
    expect((s!.input.fields.tone.from as Rec[]).map((o) => o.id)).toEqual(['praise', 'share', 'slam'])
    expect(Object.keys(s!.input.fallback)).toEqual(expect.arrayContaining(['tone', 'e']))
    expect(promptSampleProblems(game(), SAMPLES ?? {}, { tasks: ['intent'] }).map((p) => `${p.path}：${p.message}`)).toEqual([])
  })
})
