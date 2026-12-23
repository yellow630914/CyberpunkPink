// 驗收測試：dev/work/M7-ai-wiring-data.md（cpp-data；要等 M7-ai-wiring-a、-b、-c 把表登記好之後做）。不變式 1635、1636。
// 規格：PROMPTS 3.2（注入配方）、5.2、5.4、5.7、5.8 節；engine/data/prompts/README.md；dev/adr/0027 第六、七節。
// 只驗結構、鍵與範圍（不做詞表檢查：不比對文字的內容；使用者 2026-12-04）。
// 做完把這個檔搬到 engine/tests/data/M7-ai-wiring-data.test.ts（import 的相對路徑不變）。

import { describe, expect, it } from 'vitest'
import { CORE_PACK } from '../../data'
import { PROMPT_DEFAULTS, PROMPT_SAMPLES } from '../../data/prompts'
import { FakeProvider, sanitizePromptDefaults, sanitizeRecipe, sectionOf } from '../../src'
import { allFeatures } from '../../src/features'
import { makeActor, makeGame } from '../../src/testkit'

type Rec = Record<string, any>
const RAW: Rec[] = (PROMPT_DEFAULTS.tasks as unknown as Rec[])
const D = sanitizePromptDefaults(PROMPT_DEFAULTS)
const rawOf = (task: string): Rec | undefined => RAW.find((t) => t.task === task)
const FORM_TASKS = ['commission_gen', 'npc_act', 'flavor_roster', 'flavor_shop', 'npc_news'] as const
/** 每個任務的配方一定要有的類別（下限至少 1：必要的不能關）與至少要列的選用類別。 */
const RECIPES: Record<string, { must: string[]; may: string[] }> = {
  judge: { must: ['actor'], may: ['cast', 'relations', 'here', 'memories', 'favors'] },
  narrate: { must: ['actor'], may: ['cast', 'relations', 'memories', 'favors', 'here', 'continuity'] },
  relate: { must: ['cast', 'relations', 'rel_tags'], may: ['memories', 'favors'] },
  commission_gen: { must: ['cast'], may: [] },
  npc_act: { must: ['cast', 'relations'], may: ['memories'] },
  flavor_roster: { must: [], may: [] },
  flavor_shop: { must: ['cast'], may: [] },
  npc_news: { must: ['cast', 'relations'], may: ['memories'] },
}

describe('不變式 1635：新的五個任務與 pr_move 的預設資料', () => {
  it('commission_gen、npc_act、flavor_roster、flavor_shop、npc_news 各有一個檔：role、framework 有字；只寫這個任務有的段落；全部功能的局裡每個任務都有檔', () => {
    const g = makeGame({ features: allFeatures(), content: [CORE_PACK], promptDefaults: PROMPT_DEFAULTS } as never).game
    for (const id of FORM_TASKS) {
      expect(g.tasks.ids(), `${id} 要先由功能登記（M7-ai-wiring-a、-b、-c）`).toContain(id)
      const t = D.tasks[id]
      expect(t, id).toBeDefined()
      expect(t!.sections.role?.trim(), `${id}.role`).toBeTruthy()
      expect(t!.sections.framework?.trim(), `${id}.framework`).toBeTruthy()
      const declared = g.tasks.get(id)!.prompt!.sections.flatMap((s) => (typeof s === 'string' ? [] : [s.id]))
      for (const k of Object.keys(t!.sections)) expect(declared, `${id}.${k} 不是這個任務的段落`).toContain(k)
    }
    // 全部功能裝上時，每一個註冊的任務都有預設資料（tests/data/M7-prompt-data.test.ts 那一條的局要改成全部功能）
    for (const id of g.tasks.ids()) expect(D.tasks[id], id).toBeDefined()
  })

  it('pr_move（判讀 intent:pr_move）有自己的檔：role 有字', () => {
    expect(rawOf('intent:pr_move')).toBeDefined()
    expect(D.tasks['intent:pr_move']?.sections.role?.trim()).toBeTruthy()
  })

  it('樣本：五個新任務各有樣本（數量與格式由 M7-prompt-samples 那一份驗）', () => {
    for (const id of FORM_TASKS) expect(PROMPT_SAMPLES[id]?.length ?? 0, id).toBeGreaterThan(0)
  })
})

describe('不變式 1636：注入配方的預設與算關係一般的鏈的段落', () => {
  it('relate 多 general 段落（一般的鏈交什麼：items 的 id、amount、tag、memory；tag 只能用 <data> 的 rel_tags）', () => {
    expect(D.tasks.relate?.sections.general?.trim()).toBeTruthy()
  })

  it('各任務的 recipe：引擎清過之後一筆都沒少；必要的類別下限至少 1；選用的類別有列', () => {
    for (const [task, want] of Object.entries(RECIPES)) {
      const raw = rawOf(task)?.recipe
      expect(Array.isArray(raw), `${task} 要有 recipe`).toBe(true)
      const clean = sanitizeRecipe(raw)!
      expect(clean.length, `${task} 的 recipe 有格式不對被丟掉的`).toBe(raw.length)
      for (const kind of want.must) {
        const item = clean.find((i) => i.kind === kind)
        expect(item, `${task} 少了必要的 ${kind}`).toBeDefined()
        expect(item!.count[1], `${task}.${kind} 是必要的，下限要至少 1`).toBeGreaterThanOrEqual(1)
      }
      for (const kind of want.may) expect(clean.some((i) => i.kind === kind), `${task} 少了 ${kind}`).toBe(true)
    }
  })

  it('真的請求（全部功能、預設資料）：自由行動對著一個具名的 NPC，算關係的 <data> 有 <rel_tags>；判定的 <data> 有 <actor>', async () => {
    const { game, fake } = makeGame({
      features: allFeatures(), content: [CORE_PACK], fake: new FakeProvider(), promptDefaults: PROMPT_DEFAULTS,
      actors: [makeActor({ id: 'n1', name: '阿凜', role: 'npc', age: 30 })],
    } as never)
    await game.act({ kind: 'free', text: '和阿凜聊聊最近的事', target: 'n1' })
    const relate = fake!.requestsFor('relate')[0]
    expect(relate, '算關係要問 AI（對象是具名的 NPC）').toBeDefined()
    expect(sectionOf(relate!, 'data')).toContain('<rel_tags>')
    expect(sectionOf(fake!.requestsFor('judge')[0]!, 'data')).toContain('<actor>')
  })
})
