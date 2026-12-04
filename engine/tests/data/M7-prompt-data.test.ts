// 驗收測試：M7-prompt-data（dev/work/M7-plan.md 第 21 張；cpp-data）。格式由 M7-core-prompts 定：engine/data/prompts/README.md。
// 做完把這個檔搬到 engine/tests/data/。
// 只驗結構、鍵與位置（不做詞表檢查：不比對文字的內容；使用者 2026-12-04）。

import { describe, expect, it } from 'vitest'
import * as data from '../../data'
import { CORE_PACK } from '../../data'
import * as prompts from '../../data/prompts'
import { PROMPT_DEFAULTS, PROMPT_HISTORY } from '../../data/prompts'
import {
  COMPOSE_VARS, CONTENT_TAGS, CONTENT_TAG_INFO, HARD_H5_TEXT, HARD_SLOT, IMAGE_H5_RULE, PROMPT_ID_PATTERN, PROMPT_VERSION_PATTERN, STYLE_SLOT, SWITCHABLE_HARD,
  sanitizeImagePrompts, sanitizePromptDefaults, sanitizePromptset, unknownVars,
} from '../../src'
import { allFeatures } from '../../src/features'
import { makeGame } from '../../src/testkit'

type Rec = Record<string, any>
const RAW = PROMPT_DEFAULTS as unknown as Rec
const D = sanitizePromptDefaults(PROMPT_DEFAULTS)
const game = () => makeGame({ features: allFeatures(), content: [CORE_PACK], promptDefaults: PROMPT_DEFAULTS, promptHistory: PROMPT_HISTORY } as never).game

/** 6.6 節的六種內建文風（id 照 README）。 */
const STYLES: Record<string, { on: boolean; applies: string[]; adult?: true }> = {
  neon_noir: { on: true, applies: ['narrate', 'adult', 'judge'] },
  terminal_log: { on: false, applies: ['narrate', 'judge'] },
  light_novel: { on: false, applies: ['narrate'] },
  dark_real: { on: false, applies: ['narrate', 'adult'] },
  adult_sense: { on: true, applies: ['adult'], adult: true },
  doll_house: { on: true, applies: ['adult'], adult: true },
}

describe('M7-prompt-data：版本與匯出', () => {
  it('版本號照格式；engine/data/index.ts 再匯出同一份；舊版的預設是陣列、版本不重複、不含目前這一版', () => {
    expect(RAW.version).toMatch(PROMPT_VERSION_PATTERN)
    expect(D.version).toBe(RAW.version)
    expect((data as Rec).PROMPT_DEFAULTS).toBe(PROMPT_DEFAULTS)
    expect((data as Rec).PROMPT_HISTORY).toBe(PROMPT_HISTORY)
    expect(Array.isArray(PROMPT_HISTORY)).toBe(true)
    const versions = (PROMPT_HISTORY as Rec[]).map((h) => h.version)
    expect(new Set(versions).size).toBe(versions.length)
    expect(versions).not.toContain(RAW.version)
    for (const v of versions) expect(v).toMatch(PROMPT_VERSION_PATTERN)
  })

  it('引擎清理之後什麼都沒少（型別、鍵、長度都對）', () => {
    expect(Object.keys(D.hard).sort()).toEqual(Object.keys(RAW.hard).sort())
    expect(Object.keys(D.limits).sort()).toEqual(Object.keys(RAW.limits).sort())
    expect(Object.keys(D.shared).sort()).toEqual(Object.keys(RAW.shared).sort())
    expect(Object.keys(D.vars).sort()).toEqual(Object.keys(RAW.vars).sort())
    const rawTasks: Rec[] = Array.isArray(RAW.tasks) ? RAW.tasks : Object.entries(RAW.tasks).map(([task, t]) => ({ task, ...(t as Rec) }))
    expect(Object.keys(D.tasks).sort()).toEqual(rawTasks.map((t) => t.task).sort())
    for (const t of rawTasks) {
      expect(Object.keys(D.tasks[t.task]!.sections).sort(), t.task).toEqual(Object.keys(t.sections ?? {}).sort())
      expect(Object.keys(D.tasks[t.task]!.hard).sort(), t.task).toEqual(Object.keys(t.hard ?? {}).sort())
    }
    expect(D.styles.map((s) => s.id)).toEqual((RAW.styles as Rec[]).map((s) => s.id))
    expect(D.clean.length).toBe(Array.isArray(RAW.clean) ? RAW.clean.length : [...(RAW.clean.strip ?? []), ...(RAW.clean.unwrap ?? [])].length)
  })
})

describe('M7-prompt-data：硬規則、內容界線、變數、共用區塊', () => {
  it('硬規則：H1～H4、H6～H17 每一條都有文字，沒有 H5；文字不以編號開頭（引擎加）', () => {
    for (const h of SWITCHABLE_HARD) {
      expect(D.hard[h], h).toBeTruthy()
      expect(D.hard[h]!.trim(), h).not.toMatch(/^H\d/)
    }
    expect(RAW.hard).not.toHaveProperty('H5')
    for (const t of Object.values(RAW.tasks as Rec)) expect((t as Rec).hard ?? {}).not.toHaveProperty('H5')
  })

  it('內容界線：十二個 CONTENT_TAGS 都有一句；每個鍵是題材 id；句子不寫那個 id 與名字表的名字（不變式 334）', () => {
    for (const tag of CONTENT_TAGS) expect(D.limits[tag]?.trim(), tag).toBeTruthy()
    for (const [k, sentence] of Object.entries(D.limits)) {
      expect(k).toMatch(/^[a-z][a-z0-9_]*$/)
      expect(sentence.trim(), k).not.toBe('')
      expect(sentence, k).not.toContain(k)
      const name = (CONTENT_TAG_INFO as Record<string, { name: string }>)[k]?.name
      if (name) expect(sentence, k).not.toContain(name)
    }
  })

  it('變數：city、currency、language 都有；所有文字裡的 {{變數}} 都在字典裡', () => {
    for (const v of ['city', 'currency', 'language']) expect(D.vars[v], v).toBeTruthy()
    const g = game()
    const known = g.prompts.vars().map((r) => r.id)
    expect(known).toEqual(expect.arrayContaining(COMPOSE_VARS.map((v) => v.id)))
    const texts: Array<[string, string]> = [
      ...Object.entries(D.hard).map(([k, t]) => [`hard.${k}`, t!] as [string, string]),
      ...Object.entries(D.limits).map(([k, t]) => [`limits.${k}`, t] as [string, string]),
      ...Object.entries(D.shared).map(([k, t]) => [`shared.${k}`, t] as [string, string]),
      ...D.styles.map((s) => [`styles.${s.id}`, s.text] as [string, string]),
      ...Object.entries(D.tasks).flatMap(([task, t]) => [
        ...Object.entries(t.sections).map(([k, x]) => [`${task}.${k}`, x] as [string, string]),
        ...Object.entries(t.hard).map(([k, x]) => [`${task}.hard.${k}`, x!] as [string, string]),
        [`${task}.pre`, t.pre] as [string, string], [`${task}.post`, t.post] as [string, string],
      ]),
    ]
    for (const [where, t] of texts) expect(unknownVars(t, known), where).toEqual([])
  })

  it('共用區塊：city（9.6 節：1,500 字以內）、adult_scene、defeat 都有', () => {
    expect(D.shared.city!.length).toBeGreaterThan(0)
    expect(D.shared.city!.length).toBeLessThanOrEqual(1500)
    expect(D.shared.adult_scene).toBeTruthy()
    expect(D.shared.defeat).toBeTruthy()
  })
})

describe('M7-prompt-data：任務', () => {
  it('每一個註冊的任務都有一個檔：宣告的段落（role、framework……）都有文字，不寫硬規則與文風的槽位；文字槽與判讀用 text、intent', () => {
    const g = game()
    for (const id of g.tasks.ids()) {
      const t = D.tasks[id]
      expect(t, id).toBeDefined()
      const spec = g.tasks.get(id)!.prompt!
      const declared = spec.sections.flatMap((s) => (typeof s === 'string' ? [] : [s.id]))
      for (const sec of ['role', 'framework']) if (declared.includes(sec)) expect(t!.sections[sec]?.trim(), `${id}.${sec}`).toBeTruthy()
      for (const k of Object.keys(t!.sections)) {
        expect(declared, `${id}.${k} 不是這個任務的段落`).toContain(k)
        expect([HARD_SLOT, STYLE_SLOT]).not.toContain(k)
      }
    }
    for (const key of Object.keys(D.tasks)) {
      const [task] = key.split(':')
      expect(g.tasks.ids(), key).toContain(task)
      expect(key).toMatch(PROMPT_ID_PATTERN)
    }
  })

  it('生圖的兩個任務：image_prompt、storyboard 有檔；生圖的 H16 寫在任務自己的 hard', () => {
    for (const id of ['image_prompt', 'storyboard']) {
      expect(D.tasks[id]?.sections.role, id).toBeTruthy()
      expect(D.tasks[id]?.hard.H16, id).toBeTruthy()
    }
  })

  it('用預設資料組出來的每一份請求：H5 在最後、資料的段落有用上（來源是 defaults）、帶城市常駐', async () => {
    const { game: played } = makeGame({ fake: true, promptDefaults: PROMPT_DEFAULTS })
    await played.act({ kind: 'free', text: '看看四周' })
    const recs = played.prompts.recent()
    expect(recs.length).toBeGreaterThan(0)
    for (const rec of recs) {
      const p = played.prompts.preview(rec.task, rec.input)
      expect(p.request.system.endsWith(`H5 ${HARD_H5_TEXT}`), rec.task).toBe(true)
      expect(p.composed.blocks.find((b) => b.id === 'rules.role')!.source, rec.task).toBe('defaults')
      expect(p.composed.blocks.some((b) => b.id === 'city'), rec.task).toBe(true)
    }
    const img = played.prompts.preview('image_prompt', { purpose: 'portrait', sheet: { facts: [] }, mode: 'tags', style: '', excerpt: [], prompts: sanitizeImagePrompts({}) })
    expect(img.request.system.endsWith(`H5 ${IMAGE_H5_RULE}`)).toBe(true)
    expect(img.composed.blocks.find((b) => b.id === 'rules.role')!.source).toBe('defaults')
  })
})

describe('M7-prompt-data：文風與清理', () => {
  it('6.6 節的六種文風：id、預設開關、套用到、成人向照表；每一種都有名字與文字', () => {
    const ids = D.styles.map((s) => s.id)
    expect(ids).toEqual(expect.arrayContaining(Object.keys(STYLES)))
    for (const [id, want] of Object.entries(STYLES)) {
      const s = D.styles.find((x) => x.id === id)!
      expect(s.on, id).toBe(want.on)
      expect([...s.applies].sort(), id).toEqual([...want.applies].sort())
      expect(s.adult === true, id).toBe(want.adult === true)
      expect(s.name, id).not.toBe(id)
      expect(s.text.trim(), id).not.toBe('')
    }
  })

  it('輸出清理的標籤清單：有 strip 也有 unwrap，標籤不重複', () => {
    expect(D.clean.some((t) => t.mode === 'strip')).toBe(true)
    expect(D.clean.some((t) => t.mode === 'unwrap')).toBe(true)
    const tags = D.clean.map((t) => t.tag)
    expect(new Set(tags).size).toBe(tags.length)
  })

  it('提示詞組可以 basedOn 這一版；defaultsAt 找得到', () => {
    const g = game()
    const { set, notes } = sanitizePromptset({ format: 'cpp-promptset', name: 'x', basedOn: `defaults@${D.version}` })
    expect(notes).toEqual([])
    expect(g.prompts.defaultsAt(set.basedOn!)).toBe(g.prompts.defaults)
  })
})

describe('M7-prompt-data：樣本情境（選寫）', () => {
  it('有寫樣本的任務，每一份樣本都預覽得出來（給 AI 工坊的預覽與試跑）', () => {
    const samples = ((prompts as Rec).PROMPT_SAMPLES ?? {}) as Record<string, Array<{ id: string; name: string; input: unknown }>>
    const g = game()
    for (const [task, list] of Object.entries(samples)) {
      expect(g.tasks.ids(), task).toContain(task)
      for (const s of list) {
        expect(s.id).toMatch(PROMPT_ID_PATTERN)
        expect(s.name.trim()).not.toBe('')
        expect(() => g.prompts.preview(task, s.input), `${task}/${s.id}`).not.toThrow()
      }
    }
  })
})
