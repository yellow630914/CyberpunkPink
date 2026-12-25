// r56 重驗沒過的請求（dev/reports/retest-r56.md A 段）：戰敗的開頭帶當事人；動態牆改寫時，原文提到的人名都在 <names>；「守備只剩 N 個」不進請求。
import { expect, it } from 'vitest'
import type { GameState, Report } from '../../src/core'
import { toMinutes } from '../../src/core'
import { allFeatures } from '../../src/features'
import { sentResults } from '../../src/shell/ai/ruleNotes'
import { feedView } from '../../src/features/social'
import { makeGame } from '../../src/testkit'
import { RULES_PACK } from '../../data'
import { readFileSync } from 'node:fs'

const FORMAL = JSON.parse(readFileSync(new URL('../../packs/base/pack.json', import.meta.url), 'utf8')) as { content: never }
const formal = () => makeGame({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never, patch: { time: { day: 3, hour: 13, minute: 0 } } }).game

const report = (id: string, action: string, more: Partial<Report> = {}): Report => ({ id, kind: 'event', action, location: {}, party: [], timeline: [], changes: [], outcome: { result: 'defeat', summary: '你醒過來。' }, ...more }) as unknown as Report

it('戰敗的開頭：後面打開的那一件的登場角色放進 people；還沒打開的不放', () => {
  const g = formal()
  const pc = g.state.pc!
  const base = structuredClone(g.state) as GameState
  const pending = report('r_x1', 'defeat.pending')
  const open = report('r_x2', 'event.open', { timeline: [{ layer: 'meat', text: '', tag: 'event.open', data: { cast: { a: pc, b: '沒有這個人' } } }] as never })
  const ask = (reports: Report[]) => (g.k.texts.get('defeat_cliffhanger')!.input({ ...base, reports }, 'r_x1') as { context: Record<string, unknown> }).context
  expect(ask([pending])).not.toHaveProperty('people')
  expect(ask([pending, open]).people).toEqual([{ id: pc, name: base.actors[pc]!.name }])
})

it('動態牆：還沒登場的人與路人的名字也在可以用的名字裡', () => {
  const g = formal()
  g.k.hooks.on('social.feed', 'test_feed', (() => [{ id: 't1', at: toMinutes(g.state.time), source: 'rumor', text: '去東側巡守站找黛比·瑞德，小凜說的。' }]) as never)
  const id = feedView(g.k, g.state).find((p) => p.text.includes('黛比'))!.id
  const got = g.k.texts.get('feed_text')!.input(g.state, id) as { names: string[] } | null
  expect(got?.names).toEqual(expect.arrayContaining(['黛比·瑞德', '小凜']))
})

it('「守備只剩 N 個」不進請求，行號照舊', () => {
  expect(sentResults(['守備只剩 3 個。', '你走進了觀眾區。'])).toEqual([{ n: 2, text: '你走進了觀眾區。' }])
})
