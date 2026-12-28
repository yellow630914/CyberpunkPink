// v0.1.7 F3（verify-v017-B 的 B2）：流竄 AI 線的開頭，寫正文的對象有牠（start.rogue）。不變式 4817。
// 流竄 AI 的 id 不是人物：讀 questCast 的地方（掛點 relate.cast）要照舊——算關係不收牠、角色列不列牠、請求組得起來。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { ReportDraft } from '../../src'
import { Game } from '../../src'
import { PROMPT_DEFAULTS, RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { questCast } from '../../src/features/quest'
import { FakeProvider } from '../../src/shell/ai/fakeProvider'
import { relateCastAnswers } from '../../src/shell/ai/freeAction'
import { bystandersFor, peopleFor } from '../../src/shell/ai/people'
import { draftCast } from '../../src/shell/draftChains'
import { narrateInputOf } from '../../src/shell/narrated'
import { makeActor } from '../../src/testkit'

type Rec = Record<string, any>
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }

const startDraft = (quest: string, title: string): ReportDraft => ({
  kind: 'event', action: 'quest.start', location: {}, actor: 'pc', party: [],
  timeline: [{ layer: 'net', text: `你敲了門。「${title}」開始了。`, tag: 'quest.start', data: { quest, via: 'rogue' } }], changes: [], outcome: { result: 'started', summary: '開始了。' },
})

describe('不變式 4817：v0.1.7 F3：流竄 AI 線開頭的對象', () => {
  const g = new Game({
    features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never, strict: true,
    ai: { ai: 1 }, fakeProvider: new FakeProvider(), promptDefaults: PROMPT_DEFAULTS,
  } as never)
  g.newGame({ seed: 7 })
  g.state.actors.pc = makeActor({ id: 'pc', role: 'pc', name: '露' })
  g.state.pc = 'pc'
  g.state.party = ['pc']
  const lines = FORMAL.content.quest!.filter((q) => q.start?.kind === 'rogue')

  it('每一條流竄 AI 線：開頭那一份的對象就是 start.rogue（內容裡查得到的那一位）', () => {
    expect(lines.length).toBeGreaterThanOrEqual(42)
    for (const q of lines) {
      expect(g.k.content.has('rogue_ai', q.start.rogue), q.id).toBe(true)
      expect(questCast(g.k, g.state, startDraft(q.id, q.title)), q.id).toEqual([q.start.rogue])
    }
  })

  it('讀的人照舊：算關係不收牠（只收 NPC，好感不會多出流竄 AI 的鍵）、角色列與旁觀名單不出錯、寫正文的輸入組得起來', () => {
    for (const q of lines) {
      const d = startDraft(q.id, q.title)
      const cast = relateCastAnswers(g.k, { state: g.state, action: 'quest.start', draft: d })
      expect(cast, q.id).toEqual([q.start.rogue])
      expect(draftCast(g.k, g.state, d), q.id).toEqual([])
      expect(peopleFor(g.k, g.state, ['pc', ...cast]).map((p) => p.id), q.id).toEqual(['pc'])
      expect(() => bystandersFor(g.k, g.state, ['pc', ...cast])).not.toThrow()
      expect(() => narrateInputOf(g.k, g.state, d, 'new')).not.toThrow()
    }
  })
})
