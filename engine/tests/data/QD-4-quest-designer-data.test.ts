// QD-4（dev/work/QD-4.md；dev/adr/0125）的驗收測試：任務設計師的預設提示詞與樣本（engine/data/prompts）。
// QD-4 完成：由 tests/pending/QD-4-data.test.ts 搬來。
// 依賴 QD-1（QUEST_DESIGNER_RULES 與任務登記）。
//
// 規格：段落的文字和程式的退路文字逐字一樣（README：程式是退路、資料是「恢復預設」看到的那一份）；不寫輸出格式、<previous_error>、H5；
// 樣本三個階段各一個、不走成人路由，用到的 id 都在同一個樣本的目錄裡、也都是正式世界真的有的。

import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import * as qd from '../../src/shell/ai/questDesigner'
import type { DesignerCatalog, DesignerNodesInput, DesignerOutline, QuestDesignerInput } from '../../src/shell/ai/questDesigner'
import { FakeProvider, buildPreview, promptSampleProblems, sanitizePromptDefaults } from '../../src'
import { makeGame } from '../../src/testkit'
import * as PROMPTS from '../../data/prompts'
import { PROMPT_DEFAULTS } from '../../data/prompts'
import { RULES_PACK } from '../../data'
import REAL from '../../packs/base/pack.json'

type Rec = Record<string, any>
const TASK = 'quest_designer'
const json = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T
const need = <T,>(name: string): T => {
  const v = (qd as Rec)[name]
  if (v === undefined) throw new Error(`還沒做：${name}（QD-1）`)
  return v as T
}

const file = (rel: string): string => fileURLToPath(new URL(`../../data/prompts/${rel}`, import.meta.url))
const readJson = (rel: string): Rec => {
  expect(existsSync(file(rel)), `engine/data/prompts/${rel} 還沒有`).toBe(true)
  return JSON.parse(readFileSync(file(rel), 'utf8')) as Rec
}
const SAMPLES = (): Rec[] => {
  const all = (PROMPTS as unknown as { PROMPT_SAMPLES: Record<string, Rec[]> }).PROMPT_SAMPLES
  expect(all[TASK], 'PROMPT_SAMPLES 沒有 quest_designer').toBeDefined()
  return all[TASK]!
}
const content = (REAL as unknown as { content: Record<string, Rec[]> }).content
const rules = RULES_PACK.content as unknown as Record<string, Rec[]>
const has = (kind: string, id: string): boolean => [...(content[kind] ?? []), ...(rules[kind] ?? [])].some((e) => e.id === id)
const newGame = () => makeGame({ fake: new FakeProvider(), promptDefaults: PROMPT_DEFAULTS })

/** 目錄裡的每一個 id 都是正式世界真的有的（設施是那個街區 facilities 的鍵）。 */
function catalogProblems(c: DesignerCatalog): string[] {
  const out: string[] = []
  const check = (kind: string, rows: Array<{ id: string }>) => { for (const r of rows) if (!has(kind, r.id)) out.push(`${kind} ${r.id}`) }
  check('district', c.districts); check('block', c.blocks); check('site', c.sites); check('npc', c.npcs); check('npc', c.people)
  check('faction', c.factions); check('attribute', c.attrs); check('skill', c.skills); check('enemy', c.enemies); check('defeat_event', c.defeats); check('item', c.items)
  for (const b of c.blocks) {
    const real = content.block!.find((x) => x.id === b.id)
    for (const f of b.facilities) if (!real?.facilities?.[f.id]) out.push(`facility ${b.id}/${f.id}`)
  }
  return out
}
/** 大綱用到的 id 都在目錄裡。 */
function outlineIds(o: DesignerOutline, c: DesignerCatalog): string[] {
  const ids = new Set([...c.npcs, ...c.blocks, ...c.sites, ...c.districts].map((r) => r.id))
  const used = [o.start.npc, o.start.block, o.start.district, ...o.beats.flatMap((b) => [b.at.id, ...b.who])].filter((x) => x !== '')
  return used.filter((id) => !ids.has(id))
}

describe('不變式 3767：tasks/quest_designer.json 的段落和程式的退路文字逐字一樣，接在 prompt_review 後面', () => {
  it('task、source（暫定）、八段 sections、hard 空的、pre/post 空字串', () => {
    const data = readJson('tasks/quest_designer.json')
    expect(data.task).toBe(TASK)
    expect(String(data.source)).toContain('暫定')
    expect(data.sections).toEqual(json(need<Rec>('QUEST_DESIGNER_RULES')))
    expect(data.hard).toEqual({})
    expect(data.pre).toBe('')
    expect(data.post).toBe('')
    const text = JSON.stringify(data.sections)
    expect(text).not.toContain('previous_error')
    expect(text).not.toMatch(/submit_quest_/)
  })

  it('段落都是任務宣告的；PROMPT_DEFAULTS 接在 prompt_review 後面；清過之後一段都沒少；預覽的來源是預設資料', () => {
    const g = newGame()
    const declared = g.game.tasks.get(TASK)!.prompt!.sections.flatMap((s) => (typeof s === 'string' ? [] : [s.id]))
    const data = readJson('tasks/quest_designer.json')
    for (const k of Object.keys(data.sections)) expect(declared).toContain(k)
    const order = PROMPT_DEFAULTS.tasks.map((t) => (t as Rec).task)
    expect(order.indexOf(TASK)).toBe(order.indexOf('prompt_review') + 1)
    const clean = sanitizePromptDefaults(PROMPT_DEFAULTS)
    expect(Object.keys(clean.tasks[TASK]!.sections).sort()).toEqual(Object.keys(data.sections).sort())
    const v = buildPreview(g.game, TASK, json(SAMPLES()[0]!.input))
    expect(v.rows.find((r) => r.id === 'rules.role')!.source).toBe('defaults')
  })
})

describe('不變式 3768：samples/quest_designer.json 三個階段各一個、不走成人路由，id 都是正式世界真的有的', () => {
  it('三個樣本：outline、nodes、rewards 各一，題材標籤都是空的、沒有 adult', () => {
    const list = SAMPLES()
    expect(list.map((s) => (s.input as QuestDesignerInput).stage)).toEqual(['outline', 'nodes', 'rewards'])
    for (const s of list) {
      expect(s.adult, s.id).not.toBe(true)
      expect((s.input as QuestDesignerInput).settings.tags, s.id).toEqual([])
      expect((s.input as QuestDesignerInput).catalog.defeats, s.id).toEqual([])
      expect((s.input as QuestDesignerInput).catalog.boardTextMax, s.id).toBe(40)
    }
  })

  it('目錄的 id 都在正式世界裡；大綱用到的 id 都在同一個樣本的目錄裡', () => {
    for (const s of SAMPLES()) {
      const input = s.input as QuestDesignerInput
      expect(catalogProblems(input.catalog), s.id).toEqual([])
      if (input.stage !== 'outline') expect(outlineIds(input.outline, input.catalog), s.id).toEqual([])
    }
  })

  it('樣本裡的稿驗得過（任務點樣本的大綱、報酬樣本的任務點）；promptSampleProblems 沒有問題', () => {
    const list = SAMPLES()
    const nodesSample = list[1]!.input as DesignerNodesInput
    const checkOutline = need<(r: unknown, i: unknown) => { ok: boolean }>('checkOutline')
    const checkNodes = need<(r: unknown, i: unknown) => { ok: boolean }>('checkNodes')
    expect(checkOutline(json(nodesSample.outline), { stage: 'outline', settings: nodesSample.settings, catalog: nodesSample.catalog }).ok).toBe(true)
    const r = list[2]!.input as Rec
    expect(checkNodes({ nodes: json(r.nodes) }, { stage: 'nodes', settings: r.settings, catalog: r.catalog, outline: r.outline, keys: r.outline.beats.map((b: Rec) => b.key) }).ok).toBe(true)
    expect((r.slots as Rec[]).some((x) => String(x.slot).startsWith('end:'))).toBe(true)
    expect(promptSampleProblems(newGame().game, { [TASK]: list } as never)).toEqual([])
  })
})

describe('預設的版本號與出處', () => {
  it('version 0.3.30（QD-7 從 0.3.27 升到 0.3.28；0.3.29 是記憶與人情的配方）；PROMPT_SOURCES 的 version 寫了 0.3.27 與 0.3.28 與 quest_designer、samples 那一句提到 quest_designer', () => {
    expect(readJson('version.json').version).toBe('0.3.30')
    expect(PROMPT_DEFAULTS.version).toBe('0.3.30')
    const sources = (PROMPTS as unknown as { PROMPT_SOURCES: Record<string, string> }).PROMPT_SOURCES
    expect(sources.version).toContain('0.3.27')
    expect(sources.version).toContain('0.3.28')
    expect(sources.version).toContain('quest_designer')
    expect(sources.samples).toContain('quest_designer')
  })
})
