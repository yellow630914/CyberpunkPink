// 0bt（dev/work/0bt-quest-always-gate.md）：scene_gate 的輸入。不變式 2862。
// 資料寫明「這個結果走向場景」（adult_scene.when 是 always／fail）而這一拍是失敗時，<trigger> 另外說明失敗不是不進的理由；
// 進不進仍交給 AI（gate: ai 不變）。其他情況（成功、when: success）一個字都不多。
// 這裡的草稿 origin 是 test（事件那條路）；任務寫的場景成功那一拍的新行為（trigger.leadsOk）在 0bu-quest-gate-cast.test.ts。

import { describe, expect, it } from 'vitest'
import type { Launch, ReportDraft } from '../../src'
import { eventGateInput } from '../../src/shell/ai/eventGate'
import { gateTriggerLine } from '../../src/shell/ai/sceneTasks'
import { makeBodyGame, sceneCast } from '../../src/testkit'

const g = makeBodyGame({ actors: sceneCast('ann'), at: { block: 'tw_tower', marker: 'E1' } }).game
const { k, state } = g
const draft = (result: string, setup: Record<string, unknown>): ReportDraft => ({
  kind: 'event', action: 'quest.node', location: {}, party: [], timeline: [], changes: [], outcome: { result, summary: '大失敗。選了「某某」。' },
  launch: [{ kind: 'scene', setup: { gate: 'ai', with: ['npc_tw_ann'], nature: 'mutual', ...setup } as never, origin: { by: 'test' } } as Launch],
})
const NOTE = '失敗本身不是不進的理由'

describe('eventGateInput 的 trigger.leads', () => {
  it('when: always 而這一拍失敗（fail／fumble）：帶 leads', () => {
    expect(eventGateInput(k, state, draft('fail', { when: 'always' })).trigger.leads).toBe(true)
    expect(eventGateInput(k, state, draft('fumble', { when: 'always' })).trigger.leads).toBe(true)
  })
  it('when: always 而成功：不帶；when: success：不帶（失敗那一拍根本不會有這個場景）', () => {
    expect(eventGateInput(k, state, draft('success:coat', { when: 'always' })).trigger.leads).toBeUndefined()
    expect(eventGateInput(k, state, draft('success', { when: 'success' })).trigger.leads).toBeUndefined()
    expect(eventGateInput(k, state, draft('fail', { when: 'success' })).trigger.leads).toBeUndefined()
    expect(eventGateInput(k, state, draft('fail', {})).trigger.leads).toBeUndefined()
  })
  it('when: fail：開得了就是失敗那一拍，帶 leads', () => {
    expect(eventGateInput(k, state, draft('fail', { when: 'fail' })).trigger.leads).toBe(true)
  })
  it('gate 仍是 ai：這份輸入不改場景設定、不替 AI 決定（fixed 照舊只帶性質等）', () => {
    const a = eventGateInput(k, state, draft('fail', { when: 'always' }))
    expect(a.fixed).toMatchObject({ nature: 'mutual' })
    expect('enter' in a).toBe(false)
  })
})

describe('gateTriggerLine 的 leads 一行', () => {
  const base = { trigger: { action: '事件', degree: 'fail', summary: '摘要。' }, forced: false }
  it('有 leads 才多一行；沒有的一個字都不變', () => {
    expect(gateTriggerLine(base, false)).toBe('事件（失敗）：摘要。')
    const t = gateTriggerLine({ ...base, trigger: { ...base.trigger, leads: true } }, false)
    expect(t.startsWith('事件（失敗）：摘要。\n')).toBe(true)
    expect(t).toContain(NOTE)
  })
  it('順序：場所之後、被迫之前', () => {
    const t = gateTriggerLine({ trigger: { ...base.trigger, place: '塔下', leads: true }, forced: true }, true)
    expect(t.indexOf('場所：塔下')).toBeLessThan(t.indexOf(NOTE))
    expect(t.indexOf(NOTE)).toBeLessThan(t.indexOf('這個情境本來就是被迫的。'))
  })
})
