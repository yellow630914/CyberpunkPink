// 驗收測試：dev/work/M7-prompt-samples.md（cpp-data）。任務的樣本情境（PROMPTS 2.8、13.4 的 `samples/<任務>.json`）。
// 格式與檢查：engine/src/studio/prompts/samples.ts（PromptSampleFile、samplesFor、promptSampleProblems；M7-engine-followups-2 第 8 項）。
// 不做詞表檢查（使用者 2026-12-04）：只驗結構、個數、組不組得出提示詞。
// 做完搬到 engine/tests/data/M7-prompt-samples.test.ts（import 的相對路徑不變）。

import { readFileSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { FakeProvider, SAMPLES_PER_TASK, promptSampleProblems, samplesFor } from '../../src'
import { allFeatures } from '../../src/features'
import { makeGame } from '../../src/testkit'
import * as DATA from '../../data'
import { CORE_PACK } from '../../data'
import * as PROMPTS from '../../data/prompts'
import { PROMPT_DEFAULTS, PROMPT_SOURCES } from '../../data/prompts'

type Rec = Record<string, unknown>
const SAMPLES = (PROMPTS as unknown as { PROMPT_SAMPLES?: Record<string, unknown[]> }).PROMPT_SAMPLES
const DIR = fileURLToPath(new URL('../../data/prompts/samples/', import.meta.url))
const game = () => makeGame({ fake: new FakeProvider(), features: allFeatures(), content: [CORE_PACK], promptDefaults: PROMPT_DEFAULTS } as never).game

/** 要有樣本的任務：預設資料裡有規則檔的每一個任務（槽的檔 text__<槽> 算 text），除了「請 AI 看一下」（prompt_review：它的輸入是玩家的提示詞組本身）。 */
const TASKS = [...new Set(PROMPT_DEFAULTS.tasks.map((t) => String((t as Rec).task).split(':')[0]!))].filter((t) => t !== 'prompt_review').sort()

describe('M7-prompt-samples：PROMPT_SAMPLES', () => {
  it('engine/data/prompts 匯出 PROMPT_SAMPLES，engine/data 再匯出同一份；PROMPT_SOURCES 有 samples 的出處', () => {
    expect(SAMPLES, 'engine/data/prompts/index.ts 沒有匯出 PROMPT_SAMPLES').toBeDefined()
    expect((DATA as unknown as Rec).PROMPT_SAMPLES).toBe(SAMPLES)
    expect(PROMPT_SOURCES.samples).toMatch(/\S/)
  })

  it(`要有樣本的任務（${TASKS.length} 個）每個 ${SAMPLES_PER_TASK[0]}～${SAMPLES_PER_TASK[1]} 個；沒有別的鍵`, () => {
    expect(TASKS).toEqual(expect.arrayContaining(['narrate', 'judge', 'scene_turn', 'text', 'intent', 'image_prompt']))
    expect(Object.keys(SAMPLES ?? {}).sort()).toEqual(TASKS)
    for (const t of TASKS) {
      const n = SAMPLES?.[t]?.length ?? 0
      expect(n >= SAMPLES_PER_TASK[0] && n <= SAMPLES_PER_TASK[1], `${t}：${n} 個`).toBe(true)
    }
  })

  it('一個任務一個檔 samples/<任務>.json：{ task, samples }，task 和檔名一樣，PROMPT_SAMPLES 的那一格就是檔裡的 samples', () => {
    const files = readdirSync(DIR).filter((f) => f.endsWith('.json')).sort()
    expect(files).toEqual(TASKS.map((t) => `${t}.json`))
    for (const f of files) {
      const raw = JSON.parse(readFileSync(DIR + f, 'utf8')) as Rec
      expect(Object.keys(raw).sort(), f).toEqual(['samples', 'task'])
      expect(raw.task, f).toBe(f.replace(/\.json$/, ''))
      expect(SAMPLES?.[raw.task as string], f).toEqual(raw.samples)
    }
  })

  it('promptSampleProblems 是空的：格式、id 不重複、成人任務標 adult、每一筆組得出提示詞而且沒有漏出 undefined 之類的字', () => {
    const problems = promptSampleProblems(game(), SAMPLES ?? {}, { tasks: TASKS })
    expect(problems.map((p) => `${p.path}：${p.message}`)).toEqual([])
  })

  it('samplesFor 一筆都沒有丟掉（格式都對、id 都不重複）', () => {
    for (const t of TASKS) expect(samplesFor(SAMPLES, t).length, t).toBe(SAMPLES?.[t]?.length ?? 0)
  })

  it('同一個任務的樣本不是同一份輸入換名字（input 兩兩不同）', () => {
    for (const t of TASKS) {
      const inputs = (SAMPLES?.[t] ?? []).map((s) => JSON.stringify((s as Rec).input))
      expect(new Set(inputs).size, t).toBe(inputs.length)
    }
  })

  it('文字槽與判讀（text、intent）的樣本至少用到兩個不同的槽（text 的 input.slot、intent 的 input.id）', () => {
    for (const [t, key] of [['text', 'slot'], ['intent', 'id']] as const) {
      const slots = new Set((SAMPLES?.[t] ?? []).map((s) => ((s as Rec).input as Rec | undefined)?.[key]))
      expect(slots.size, t).toBeGreaterThanOrEqual(2)
    }
  })
})
