// 待修 0bq（dev/work/0bq-prose-language.md）：每個寫字的任務在 execution 最後一條寫明輸出語言（提示詞 0.3.8）。
// 真 AI 長局 0.3.7 之後仍有千分之一的英文狀語（「half an hour later」「looking at the clock」）；framework 與 H7 離輸出太遠。
// 只調給 AI 的規則文字；不偵測、不改寫輸出（最高準則）。全部用假的服務商，不打真的 API。不變式 2858。

import { describe, expect, it } from 'vitest'
import { FakeProvider, sectionOf } from '../../src'
import { allFeatures } from '../../src/features'
import { jobStateOf, shift } from '../../src/features/work'
import { arrive } from '../../src/features/world'
import { LANGUAGE_RULE } from '../../src/shell/ai/vars'
import { CITY_PC, makeGame, makeWorldGame } from '../../src/testkit'
import { CORE_PACK } from '../../data'
import { PROMPT_DEFAULTS, PROMPT_SAMPLES } from '../../data/prompts'
import type { ContentPack } from '../../src'

type Rec = Record<string, any>

/** 寫字的任務（dev/work/0bq-prose-language.md 的查證表）；text 的三個文字槽另外列。 */
const WRITERS = ['narrate', 'polish', 'scene_turn', 'judge', 'relate', 'sex_record', 'npc_act', 'npc_news', 'flavor_roster', 'flavor_shop', 'commission_gen', 'memory_merge', 'design_part', 'text'] as const
const TEXT_SLOTS = ['stream_chat', 'stream_goal', 'footage_caption'] as const
/** 沒加的任務：輸出是 id、數字、玩家原話的依據、內部的一句判斷或本來就是英文的生圖標籤。 */
const NOT_WRITERS = ['reward', 'scene_gate', 'sink', 'scene_talk', 'tendency', 'intent', 'intent__post_take', 'intent__pr_move', 'image_prompt', 'storyboard', 'prompt_review'] as const

const filled = (lang = '繁體中文'): string => LANGUAGE_RULE.replace(/\{\{language\}\}/g, lang)
const sample = (task: string): Rec => (PROMPT_SAMPLES[task] as Rec[])[0]!
const gameOf = (defaults: boolean, vars?: Record<string, string>) =>
  makeGame({ fake: new FakeProvider(), features: allFeatures(), content: [CORE_PACK], ...(defaults ? { promptDefaults: vars ? { ...PROMPT_DEFAULTS, vars: { ...PROMPT_DEFAULTS.vars, ...vars } } : PROMPT_DEFAULTS } : {}) } as never).game

/** 用樣本組出一份請求（text 的槽改 slot）；回 system 與 execution 那一段。 */
function requestOf(g: ReturnType<typeof gameOf>, task: string, slot?: string) {
  const s = sample(task === 'text' ? 'text' : task)
  const input = slot ? { ...structuredClone(s.input), slot } : structuredClone(s.input)
  const p = g.prompts.preview(task, input, s.adult === true ? { adult: true } : {})
  const exec = p.composed.blocks.find((b) => b.id === 'rules.execution')
  return { system: p.request.system, exec: exec?.text ?? '', target: p.composed.target, blocks: p.composed.blocks.map((b) => b.id) }
}

const rows = [...WRITERS.filter((t) => t !== 'text').map((t) => ({ task: t, slot: undefined as string | undefined })), ...TEXT_SLOTS.map((s) => ({ task: 'text', slot: s as string | undefined }))]

describe('0bq：每個寫字的任務都帶語言規則（提示詞 0.3.8）', () => {
  it('版本 0.3.9 或之後（0.3.8 起有語言規則；0.3.9 拿掉英文反例；0.3.10 起 0ce 另外鎖）', () => {
    expect(['0.3.9', '0.3.10', '0.3.11', '0.3.12', '0.3.13', '0.3.14', '0.3.15', '0.3.16', '0.3.17', '0.3.18', '0.3.19', '0.3.20', '0.3.21', '0.3.22', '0.3.23', '0.3.24', '0.3.25', '0.3.26', '0.3.27', '0.3.28', '0.3.29', '0.3.30', '0.3.31', '0.3.32', '0.3.33', '0.3.34']).toContain(PROMPT_DEFAULTS.version)
  })

  it('LANGUAGE_RULE 帶 {{language}}、兩個具體的例子（時間狀語「半小時後」與動作「看了看時鐘」）與例外（專有名詞、招呼、口頭禪）', () => {
    expect(LANGUAGE_RULE).toContain('{{language}}')
    expect(LANGUAGE_RULE).toContain('半小時後')
    expect(LANGUAGE_RULE).toContain('半小時後')
    expect(LANGUAGE_RULE.replace('{{language}}', '')).not.toMatch(/[A-Za-z]{3,}/)
    expect(LANGUAGE_RULE).toContain('看了看時鐘')
    expect(LANGUAGE_RULE).toMatch(/專有名詞、招呼與口頭禪/)
  })

  it('資料：十七個寫字的任務檔，execution 的最後一條就是 LANGUAGE_RULE，一字不差', () => {
    const keys = [...WRITERS.filter((t) => t !== 'text'), 'text', ...TEXT_SLOTS.map((s) => `text:${s}`)]
    expect(keys).toHaveLength(17)
    for (const key of keys) {
      const t = PROMPT_DEFAULTS.tasks.find((x) => x.task === key)
      expect(t, key).toBeDefined()
      const exec = (t!.sections as Rec).execution as string | string[]
      const list = Array.isArray(exec) ? exec : [exec]
      expect(list[list.length - 1], key).toBe(LANGUAGE_RULE)
      expect(list.filter((l) => l === LANGUAGE_RULE), key).toHaveLength(1)
    }
  })

  it('資料：沒加的任務（reward、scene_gate、sink、scene_talk、tendency、intent 三個、image_prompt、storyboard、prompt_review）的規則不帶它', () => {
    const keyOf = (f: string) => f.replace('__', ':')
    for (const f of NOT_WRITERS) {
      const t = PROMPT_DEFAULTS.tasks.find((x) => x.task === keyOf(f))
      expect(t, f).toBeDefined()
      expect(JSON.stringify(t!.sections), f).not.toContain('half an hour later')
    }
  })

  for (const defaults of [true, false]) {
    describe(defaults ? '預設資料' : '程式裡的退路（沒傳預設資料）', () => {
      for (const { task, slot } of rows) {
        it(`${slot ? `text:${slot}` : task}：請求的 system 有換好語言的規則，在 execution 那一段的最後，沒有殘留 {{language}}`, () => {
          const r = requestOf(gameOf(defaults), task, slot)
          expect(r.system).toContain(filled())
          expect(r.system).not.toContain('{{language}}')
          expect(r.exec.endsWith(filled())).toBe(true)
          // execution 排在 negative 之前、輸出格式（output）之前
          const at = (id: string): number => r.blocks.indexOf(id)
          expect(at('rules.execution')).toBeGreaterThanOrEqual(0)
          if (at('rules.negative') >= 0) expect(at('rules.execution')).toBeLessThan(at('rules.negative'))
          expect(at('rules.execution')).toBeLessThan(at('output'))
        })
      }
    })
  }

  it('玩家把 language 變數改成別的語言時，請求裡的規則跟著變', () => {
    for (const task of ['narrate', 'npc_news', 'judge']) {
      const r = requestOf(gameOf(true, { language: '簡體中文' }), task)
      expect(r.system, task).toContain(filled('簡體中文'))
      expect(r.system, task).not.toContain(filled('繁體中文'))
    }
  })

  it('填表任務：程式登記的每一張表的退路（沒傳預設資料）都帶語言規則，各功能的 FormDef 不用各自寫', () => {
    const g = gameOf(false)
    const forms = g.k.forms.list()
    expect(forms.length).toBeGreaterThanOrEqual(5)
    for (const f of forms) {
      const def = (g.prompts as unknown as { task(id: string): { prompt?: { sections: unknown } } }).task(f.id)
      const exec = (def.prompt!.sections as Array<{ id?: string; text?: string | string[] }>).find((s) => s.id === 'execution')
      const text = Array.isArray(exec?.text) ? exec!.text.join('\n') : (exec?.text ?? '')
      expect(text, f.id).toContain(LANGUAGE_RULE)
    }
  })
})

describe('0bq 最高準則：不偵測、不改寫 AI 的輸出', () => {
  const ROLE_JOB: Rec = {
    id: 'j_bq_shop', name: '顧店', facility: 'fac_shop', district: 'tw_hive', wage: 10, pay: 'cash',
    employer_role: { title: '店長', gen: { gender: 'female', age: [30, 40] } },
    stages: [{ name: '店員', mult: 1 }, { name: '副店長', mult: 1.5, need: { hours: 16, affinity: 20 } }],
  }
  const PACK: ContentPack = { id: 'bq', content: { job: [ROLE_JOB] } as unknown as ContentPack['content'] }

  it('AI 回了帶英文狀語的正文：原樣收進報告；請求裡的規則照送', async () => {
    const { game, fake } = makeWorldGame({
      content: [PACK], seed: 5, pc: CITY_PC, ai: { ai: 1 },
      fake: { byTask: { relate: [{ json: { items: [] } }], narrate: [{ text: '你看了看時鐘，looking at the clock 又低下頭。Half an hour later 他才開口。\n<covered>1</covered>' }] } },
    })
    game.commit(arrive(game.k, game.state, 'tw_market', 'F1'))
    const r = await game.commitNarrated(shift(game.k, game.state, 'j_bq_shop', 2), { mode: 'new' })
    expect(r.status).toBe('applied')
    await game.textIdle()
    expect(jobStateOf(game.state, 'j_bq_shop').employer).toBeDefined()
    const req = fake!.requestsFor('narrate')[0]!
    expect(req.system).toContain(filled())
    expect(sectionOf(req, 'results')).toBeDefined()
    expect(r.reports[0]!.narration?.text).toContain('looking at the clock')
    expect(r.reports[0]!.narration?.text).toContain('Half an hour later')
  })
})
