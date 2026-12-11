// M7-context-core 的資料部分（M7-plan 9.41 W9 (b)）：寫正文的預設資料現在就帶世界書與主角外觀，不等 M7-context-data。
// 只驗結構與位置（不做詞表檢查：不比對文字的內容）。

import { describe, expect, it } from 'vitest'
import { PROMPT_DEFAULTS } from '../../data/prompts'
import type { AiRequest } from '../../src'
import { FakeProvider, fieldsOf, sanitizePromptDefaults, sanitizeRecipe } from '../../src'
import { makeGame } from '../../src/testkit'

const D = sanitizePromptDefaults(PROMPT_DEFAULTS)
const LOOK = { hair: '黑色短髮', body: { bust_size: '中' } }

describe('W9：narrate 的預設資料', () => {
  it('lore 開著、全文；scene.cache 開著；人那一類的配方帶 pc 的 look 與 wear（0ei 加 wear；一筆都沒被消毒丟掉）', () => {
    const t = D.tasks.narrate!
    expect(t.lore).toEqual({ on: true, form: 'full' })
    expect(t.scene).toEqual({ cache: true })
    const raw = (PROMPT_DEFAULTS as { tasks: Array<{ task: string; recipe?: unknown[] }> }).tasks.find((x) => x.task === 'narrate')!.recipe!
    expect(sanitizeRecipe(raw)).toHaveLength(raw.length)
    const person = t.recipe!.find((r) => r.kind === 'person_desc')!
    expect(person).toBeDefined()
    expect(fieldsOf(person, undefined)?.pc).toEqual(['look', 'wear', 'hold'])  // 0hm 加 hold（隨身武器）
  })

  it('照內建的預設資料跑一次自由行動：寫正文的請求在 user 最前面有主角的 <person>（外觀），最後一塊標快取', async () => {
    const fake = new FakeProvider()
    const { game } = makeGame({ fake, promptDefaults: PROMPT_DEFAULTS, pc: { ext: { profile: { look: LOOK } } } as never })
    expect((await game.act({ kind: 'free', text: '看看四周' })).status).toBe('applied')
    const req: AiRequest = fake.requestsFor('narrate').at(-1)!
    const user = [...req.messages].reverse().find((m) => m.role === 'user')!
    expect(user.parts?.[0]?.text).toMatch(/^<person id="pc" name="[^"]*">\n外觀：/)
    const scene = user.parts!.slice(0, -1)
    expect(scene.at(-1)!.cache).toBe(true)
    expect(req.system).not.toContain('外觀：')
  })
})
