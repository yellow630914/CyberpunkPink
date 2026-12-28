// SD-5（dev/work/quest-designer-v2.md 檔尾的工單；dev/adr/0141）：系列設計師的正式提示詞。
// 段落與程式的退路文字逐字一樣、樣本的 id 是正式世界真的有的，已經在主套件（tests/shell/SD-4-series-designer.test.ts），改字時兩邊一起改。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { DESIGNER_SCENE_NATURES, DESIGNER_SCENE_ROLES, QUEST_DESIGNER_RULES, SERIES_DESIGNER_RULES, SERIES_KINDS, SERIES_MOMENTS, SERIES_ON, seriesDesignerSchema } from '../../src'
import type { SeriesCatalog, SeriesDesignerInput, SeriesSettings, SeriesStage } from '../../src'
import * as PROMPTS from '../../data/prompts'
import { PROMPT_DEFAULTS } from '../../data/prompts'

type Rec = Record<string, any>
const read = (rel: string): string => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8')
const textOf = (v: string | readonly string[]): string => (typeof v === 'string' ? v : v.join('\n'))
const RULES = SERIES_DESIGNER_RULES
const words = (text: string, list: readonly string[]): string[] => list.filter((w) => !new RegExp(`(?<![a-z_])${w}(?![a-z_])`).test(text))

/** 這一階段要交的每一個欄位（含成人路由多的）；一個 schema 裡全部的 properties。 */
function fields(stage: SeriesStage, adult = false): string[] {
  const settings: SeriesSettings = { request: '', districts: [], person: '', quests: 1, events: 1, tags: adult ? ['female_partner'] : [] }
  const out = new Set<string>()
  const walk = (v: unknown): void => {
    if (Array.isArray(v)) return v.forEach(walk)
    if (!v || typeof v !== 'object') return
    const o = v as Rec
    if (o.properties && typeof o.properties === 'object') for (const k of Object.keys(o.properties)) out.add(k)
    Object.values(o).forEach(walk)
  }
  walk(seriesDesignerSchema({ stage, settings, catalog: {} as SeriesCatalog, plan: { title: '', summary: '', slug: '', items: [] }, keys: [], quests: [] } as SeriesDesignerInput).schema)
  return [...out]
}

describe('不變式 4908：系列設計師的規則說得清楚每一格要寫什麼', () => {
  it('人物、大綱、事件：這一階段的每一個欄位都提到；固定的清單每一個值都說明', () => {
    expect(words(textOf(RULES.person), fields('person'))).toEqual([])
    expect(words(textOf(RULES.plan), fields('plan'))).toEqual([])
    expect(words(textOf(RULES.events), fields('events'))).toEqual([])
    expect(words(textOf(RULES.plan), [...SERIES_KINDS, ...SERIES_MOMENTS, ...SERIES_ON].filter((x) => x !== ''))).toEqual([])
  })

  it('成人那一段：多出來的欄位、每一種性質與身分都說明；照 <request> 要的才寫', () => {
    const extra = [...new Set([...fields('person', true), ...fields('events', true)])].filter((k) => !fields('person').includes(k) && !fields('events').includes(k))
    const text = textOf(RULES.adult), person = textOf(RULES.adult_person)
    expect(extra.length).toBeGreaterThan(0)
    expect(words(text + person, extra)).toEqual([])
    expect(text).not.toContain('adult_notes')
    expect(person).not.toMatch(/scene|holder/)
    expect(words(text, [...DESIGNER_SCENE_NATURES, ...DESIGNER_SCENE_ROLES])).toEqual([])
    expect(text).toContain('<request>')
    for (const k of ['person', 'plan', 'events'] as const) expect(textOf(RULES[k]), k).not.toMatch(/scene|adult_notes|成人/)
  })

  it('事件：dc 照區的等級給參考、至少一個選項不花錢、不寫戰鬥；大綱：分成功失敗的優先接在任務後面', () => {
    const events = textOf(RULES.events)
    for (const dc of ['10', '13', '16', '19', '22']) expect(events).toContain(dc)
    expect(events).toContain('不花錢')
    expect(events).toContain('戰鬥')
    expect(textOf(RULES.plan)).toMatch(/接在任務後面/)
  })

  it('字數有上限：每一段都短，階段的規則不超過第一版最長的那一段再多一半', () => {
    const max: Record<string, number> = { role: 80, framework: 500, person: 1000, plan: 1200, events: 1200, adult_person: 150, adult: 600, negative: 120 }
    for (const [k, n] of Object.entries(max)) expect(Array.from(textOf(RULES[k as keyof typeof RULES])).length, k).toBeLessThanOrEqual(n)
    expect(Array.from(textOf(QUEST_DESIGNER_RULES.series)).length).toBeLessThanOrEqual(250)
  })

  it('不寫輸出格式的名字、<previous_error>（程式另外寫）；任務設計師的 series 那一段說明 <series> 是什麼', () => {
    const all = Object.values(RULES).map(textOf).join('\n')
    expect(all).not.toMatch(/submit_series_|previous_error/)
    expect(textOf(QUEST_DESIGNER_RULES.series)).toContain('<series>')
  })
})

describe('版本、出處與文件', () => {
  it('版本 0.3.33；PROMPT_SOURCES 寫了這一版；出處不再是最小版', () => {
    expect(PROMPT_DEFAULTS.version).toBe('0.3.33')
    const sources = (PROMPTS as unknown as { PROMPT_SOURCES: Record<string, string> }).PROMPT_SOURCES
    expect(sources.version).toContain('0.3.33')
    expect(sources.version).toContain('series_designer')
    const data = JSON.parse(read('../../data/prompts/tasks/series_designer.json')) as Rec
    expect(data.source).not.toContain('最小版')
    expect(data.source).toContain('暫定')
  })

  it('PROMPTS 5.11 與 AI_TASKS 4.6 各有 series_designer 一列', () => {
    expect(/^\| `series_designer` \|/m.test(read('../../../docs/systems/PROMPTS.md')), 'PROMPTS.md').toBe(true)
    expect(/^\| \*\*series_designer\*\*/m.test(read('../../../docs/plan/AI_TASKS.md')), 'AI_TASKS.md').toBe(true)
  })
})
