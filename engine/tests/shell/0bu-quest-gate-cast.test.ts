// 0bu（dev/work/0bu-quest-gate-cast.md）：任務場景的 scene_gate 輸入（不變式 2863）。
// Q7：任務場景的固定 NPC 是這一步才經 director.cast 請到場（actor.add 排在草稿的變更裡），gate 輸入要看套過草稿的狀態，<cast> 才有人。
// Q6：任務點或任務選項寫的場景，成功那一拍 <trigger> 也帶「這一步寫好了」（不含「失敗也算」）；事件的成功一個字不多（0bt 鎖著）。

import { describe, expect, it } from 'vitest'
import type { Actor, Change, Launch, ReportDraft } from '../../src'
import { applyGate, castStateOf, eventGateInput } from '../../src/shell/ai/eventGate'
import { gateTriggerLine } from '../../src/shell/ai/sceneTasks'
import { makeActor, makeBodyGame, sceneCast } from '../../src/testkit'

const g = makeBodyGame({ actors: sceneCast('ann'), at: { block: 'tw_tower', marker: 'E1' } }).game
const { k, state } = g
const pc = state.pc!
const NEWBIE = 'npc_newbie'
const newbie = (): Actor => makeActor({ id: NEWBIE, name: '新來的', role: 'npc', gender: 'female' })

const draft = (result: string, setup: Record<string, unknown>, o: { by?: string; quest?: boolean; add?: boolean } = {}): ReportDraft => ({
  kind: 'event', action: 'quest.node', location: {}, party: [], timeline: [],
  changes: o.add ? [{ op: 'actor.add', actor: newbie() } as unknown as Change] : [],
  outcome: { result, summary: '成功了。選了「某某」。' },
  launch: [{ kind: 'scene', setup: { gate: 'ai', nature: 'mutual', ...setup } as never, origin: { by: o.by ?? 'test', ...(o.quest ? { ext: { quest: 'fx_t', node: 'c' } } : {}) } } as Launch],
})
const OK_LINE = '這一步寫好了：這個結果本來就走向這一場。'

describe('Q7：gate 的 cast 看得到這一步才請到場的對象', () => {
  const setup = { circles: [['$pc', NEWBIE].map((x) => (x === '$pc' ? pc : x))], when: 'success' }
  it('草稿的 actor.add 生了對象：cast 有他（名字、親密度、傾向標籤；主角不在 cast 裡）', () => {
    const d = draft('success', setup, { by: 'quest', quest: true, add: true })
    expect(state.actors[NEWBIE]).toBeUndefined()
    const input = eventGateInput(k, state, d)
    expect(input.cast.map((c) => c.id)).toEqual([NEWBIE])
    expect(input.cast[0]).toMatchObject({ id: NEWBIE, name: '新來的' })
    expect(typeof input.cast[0]!.affinity).toBe('number')
    expect(Array.isArray(input.cast[0]!.tags)).toBe(true)
    expect(input.pc.id).toBe(pc)
    expect(state.actors[NEWBIE]).toBeUndefined() // 不改原本的狀態
  })
  it('AI 第一次照 cast 寫 circles 就通過驗證（[主角, 對象]）', () => {
    const input = eventGateInput(k, state, draft('success', setup, { by: 'quest', quest: true, add: true }))
    const r = g.tasks.get('scene_gate')!.check({ enter: true, nature: 'mutual', circles: [[pc, NEWBIE]], reason: '順著情境' }, input as never, { settings: {} } as never) as { ok: boolean }
    expect(r.ok).toBe(true)
  })
  it('沒有套草稿的對照：只看原本的狀態 cast 是空的、同樣的 circles 被擋（修之前的現象）', () => {
    const d = draft('success', setup, { by: 'quest', quest: true, add: true })
    const bare = { ...d, changes: [] }
    const input = eventGateInput(k, state, bare)
    expect(input.cast).toEqual([])
    const r = g.tasks.get('scene_gate')!.check({ enter: true, nature: 'mutual', circles: [[pc, NEWBIE]] }, input as never, { settings: {} } as never) as { ok: boolean; errors?: string[] }
    expect(r.ok).toBe(false)
    expect(r.errors!.join()).toMatch(/circles：只能用 <cast> 裡的人與主角/)
  })
  it('已經在場的人：照舊（不複製狀態）；草稿沒有 actor.add 時 castStateOf 是原本那一份', () => {
    expect(castStateOf(k, state, draft('success', {}))).toBe(state)
    const input = eventGateInput(k, state, draft('success', { with: ['npc_tw_ann'] }))
    expect(input.cast.map((c) => c.id)).toEqual(['npc_tw_ann'])
  })
  it('applyGate：AI 交的 circles 也用套過草稿的狀態驗（不然對象還沒到場、AI 的答案被丟掉退回照寫的）', () => {
    const d = draft('success', { ...setup, role: 'none' }, { by: 'quest', quest: true, add: true })
    const out = applyGate(k, state, d, { enter: true, nature: 'trade', reason: 'x', circles: [[pc, NEWBIE]] })
    const l = out.launch!.find((x) => x.kind === 'scene')!
    expect((l.setup as Record<string, unknown>).gate).toBe('fixed')
    expect((l.setup as Record<string, unknown>).nature).toBe('trade')
  })
})

describe('Q6：任務寫的場景，成功那一拍 <trigger> 也帶「這一步寫好了」', () => {
  it('任務的場景（origin.ext.quest）成功：leadsOk；失敗：leads（失敗也算）、不帶 leadsOk', () => {
    const q = { by: 'quest', quest: true }
    expect(eventGateInput(k, state, draft('success', { when: 'success' }, q)).trigger).toMatchObject({ leadsOk: true })
    expect(eventGateInput(k, state, draft('success:coat', { when: 'always' }, q)).trigger.leads).toBeUndefined()
    expect(eventGateInput(k, state, draft('success:coat', { when: 'always' }, q)).trigger.leadsOk).toBe(true)
    expect(eventGateInput(k, state, draft('alt', {}, q)).trigger.leadsOk).toBe(true)
    const f = eventGateInput(k, state, draft('fail', { when: 'always' }, q)).trigger
    expect(f.leads).toBe(true)
    expect(f.leadsOk).toBeUndefined()
  })
  it('事件的場景：成功一個字不多（leadsOk 也沒有）；失敗照 0bt', () => {
    expect(eventGateInput(k, state, draft('success', { when: 'success' })).trigger.leadsOk).toBeUndefined()
    expect(eventGateInput(k, state, draft('success', { when: 'always' })).trigger.leadsOk).toBeUndefined()
    expect(eventGateInput(k, state, draft('fail', { when: 'always' })).trigger.leads).toBe(true)
  })
  it('gateTriggerLine：leadsOk 多一行、不含「失敗」；順序在場所之後、被迫之前；沒有時不變', () => {
    const base = { action: '事件', degree: 'success', summary: '摘要。' }
    expect(gateTriggerLine({ trigger: base, forced: false }, false)).toBe('事件（成功）：摘要。')
    const t = gateTriggerLine({ trigger: { ...base, place: '塔下', leadsOk: true }, forced: true }, true)
    expect(t).toContain(OK_LINE)
    expect(t).not.toContain('失敗')
    expect(t.indexOf('場所：塔下')).toBeLessThan(t.indexOf(OK_LINE))
    expect(t.indexOf(OK_LINE)).toBeLessThan(t.indexOf('這個情境本來就是被迫的。'))
  })
  it('gate 仍由 AI 判：輸入沒有替它決定的欄位', () => {
    const a = eventGateInput(k, state, draft('success', { when: 'success' }, { by: 'quest', quest: true }))
    expect('enter' in a).toBe(false)
  })
})
