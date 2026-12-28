// dev/work/fix-decisions.md 的 D4：撤退、戰敗後委託失敗、重來這場戰鬥、回到階段開始，夥伴的共同記憶跟著狀態回去；
// 紀錄（標成被收回）照舊留著。等 AI 寫的合併摘要、給 AI 的「上一段的結尾」與共同記憶一起查。內容是 testkit 的 TEST_WORLD。

import { describe, expect, it, vi } from 'vitest'
import type { AiRequest, GameState } from '../../src'
import { FORM_FILL_ACTION, clone, sectionOf, toMinutes } from '../../src'
import { formFieldsOf } from '../../src/shell/ai/fakeProvider'
import { chooseBranch, chooseFace, readRun, retreat } from '../../src/features/commission'
import { acceptDefeat } from '../../src/features/defeat'
import { go } from '../../src/features/fixer'
import { MERGE_FORM, memoriesOf, memoryMergesOf, readNpcs } from '../../src/features/npcs'
import { arrive } from '../../src/features/world'
import type { Game } from '../../src/shell/game'
import { RUNNER, STRONG_PC, engage, makeCityGame, makeCommissionGame, makeRunner, makeWorldGame, observed, playStage, surrender, untilIdle } from '../../src/testkit'

vi.setConfig({ testTimeout: 60_000 })

type Rec = Record<string, any>
/** 記一筆和夥伴的共同記憶（事件在副本裡用 memory 效果記的那一種：那一份報告的簡述也是這件事）。 */
const note = (g: Game, text: string, who = RUNNER): void => void g.commit({
  kind: 'event', action: 'event.close', location: clone(g.state.location), party: [], timeline: [],
  changes: [{ op: 'npcs.memory.add', who: [who], text, weight: 2 }], outcome: { result: 'ok', summary: `${text}。` },
})
const texts = (g: Game): string[] => memoriesOf(g.state).map((m) => m.text)
const rows = (g: Game, id: string): string => g.k.prompts.data.get(id)!.rows(g.state, { task: 'narrate', target: 'narrate', who: [RUNNER], adult: false, scan: '' }).join('\n')
/** 副本裡記的那一筆沒有了（狀態裡、給 AI 的都沒有）；它的紀錄還在，標成被收回；給 AI 的「上一段的結尾」不提被收回的事。 */
function gone(g: Game, text: string): void {
  expect(texts(g)).not.toContain(text)
  expect(rows(g, 'memories')).not.toContain(text)
  expect(g.state.reports.find((r) => r.outcome.summary.includes(text))).toMatchObject({ retracted: true })
  expect(rows(g, 'continuity')).not.toContain(text)
  const kept = g.state.reports.filter((r) => !r.retracted).map((r) => r.outcome.summary)
  for (const r of g.state.reports) if (r.retracted && r.outcome.summary && !kept.includes(r.outcome.summary)) expect(rows(g, 'continuity')).not.toContain(r.outcome.summary)
}
/** 第二階段選面、強攻；loseStage 接著開打、投降。 */
function playInto(g: Game): void {
  g.commit(chooseFace(g.k, g.state, 'meat'))
  g.commit(chooseBranch(g.k, g.state, 'assault'))
}
async function loseStage(g: Game): Promise<void> {
  playInto(g)
  engage(g)
  await surrender(g)
}

describe('夥伴的共同記憶跟著狀態回去（四條路）', () => {
  it('撤退：回到出發前的那些；副本裡記的不算數', async () => {
    const { game: g, job } = makeCommissionGame()
    note(g, '出發前說好的事')
    const before = memoriesOf(g.state)
    g.commit(go(g.k, g.state, job))
    await playStage(g)
    note(g, '副本裡一起做的事')
    expect(memoriesOf(g.state).length).toBeGreaterThan(before.length + 1) // 打贏那一場也記了
    expect(rows(g, 'memories')).toContain('副本裡一起做的事')
    const { violations } = await observed(g, () => g.commit(retreat(g.k, g.state)))
    expect(violations).toEqual([])
    expect(memoriesOf(g.state)).toEqual(before)
    gone(g, '副本裡一起做的事')
  })

  it('戰敗後委託失敗：回到進去之前的那些；之後的新記憶接著記，編號不重複', async () => {
    const { game: g } = makeWorldGame({ seed: 5, pc: STRONG_PC, actors: [makeRunner()], patch: { time: { day: 3, hour: 10, minute: 0 }, money: { cred: 500, cash: 1000 } } })
    g.commit(arrive(g.k, g.state, 'tw_market', 'E1'))
    note(g, '進去之前的事')
    const before = memoriesOf(g.state)
    g.launch('commission', { def: 'cm_tw_office' }, { by: 'test', ref: 'cm_tw_office' })
    await playStage(g)
    note(g, '副本裡一起做的事')
    await loseStage(g)
    await untilIdle(g)
    const reports = g.commit(acceptDefeat(g.k, g.state))
    expect(reports.map((r) => r.action)).toEqual(expect.arrayContaining(['defeat.accept', 'rewind', 'commission.failed']))
    // 委託失敗那一份是回去之後才發生的：它自己的那一筆（有的話）留著，進去之後的都沒有了
    expect(memoriesOf(g.state).slice(0, before.length)).toEqual(before)
    expect(memoriesOf(g.state).slice(before.length).every((m) => toMinutes(m.at) >= toMinutes(before.at(-1)!.at))).toBe(true)
    gone(g, '副本裡一起做的事')
    note(g, '回來之後的事')
    const ids = memoriesOf(g.state).map((m) => m.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('重來這場戰鬥：回到開打前的那些（這一趟之前做的還在），輸的那一場不算數', async () => {
    const { game: g, job } = makeCommissionGame()
    g.commit(go(g.k, g.state, job))
    await playStage(g)
    note(g, '這一趟先做的事')
    g.commit(chooseFace(g.k, g.state, 'meat'))
    g.commit(chooseBranch(g.k, g.state, 'assault'))
    engage(g)
    const before = memoriesOf(g.state)
    await surrender(g)
    await untilIdle(g)
    expect(memoriesOf(g.state).length).toBeGreaterThan(before.length)
    expect(g.retryBattle()).toBeNull()
    expect(g.battle).not.toBeNull()
    expect(memoriesOf(g.state)).toEqual(before)
    expect(texts(g)).toContain('這一趟先做的事')
    expect(g.state.reports.some((r) => r.action === 'battle.end' && r.retracted)).toBe(true)
  })

  it('回到階段開始：這個階段記的不算數，前一個階段的還在；存檔再讀一樣', async () => {
    const { game: g, job } = makeCommissionGame()
    g.commit(go(g.k, g.state, job))
    await playStage(g)
    note(g, '上一個階段的事')
    const before = memoriesOf(g.state)
    playInto(g)
    note(g, '這個階段的事')
    engage(g)
    await surrender(g)
    await untilIdle(g)
    expect(g.rewindToStage()).toBeNull()
    expect(readRun(g.state)).toMatchObject({ stage: 2, step: 'face' })
    expect(memoriesOf(g.state)).toEqual(before)
    gone(g, '這個階段的事')
    expect(g.load(g.save('manual', '2026-12-24T00:00:00Z', 'd4'))).toBeNull()
    expect(memoriesOf(g.state)).toEqual(before)
  })
})

// ---- 合併的摘要還在等 AI ----

const draftOf = (changes: Rec[], o: Rec = {}) => ({ kind: 'system' as const, action: 'test.d4', location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試。' }, ...o }) as never
/** 每天一筆日常（超過 200 筆會合併，合併出來的排進等摘要的佇列）。 */
const dailies = (n: number, name: string) => draftOf(Array.from({ length: n }, (_, i) => ({ op: 'npcs.memory.add', who: [i % 2 ? 'npc_tw_friend' : 'npc_x'], weight: 1, text: `${name}${i}`, at: { day: 1 + i, hour: 9, minute: 0 } })))
const SNAP = draftOf([{ op: 'snapshot.take', kind: 'test_entry', label: '入口' }])
const RETREAT = draftOf([], { rewind: { kind: 'test_entry', summary: '你退了出來。' } })
/** AI 的回覆：每一筆合併寫一句，句子帶它看到的第一句原文。 */
const reply = (req: AiRequest) => {
  const from = (formFieldsOf(req) as Rec).summaries.of.id.from as Array<{ id: string }>
  const seen = /- (\S+)/.exec(sectionOf(req, 'merged')!)![1]!
  return { json: { summaries: from.map((o) => ({ id: [o.id], text: `摘要（${seen}）` })) } }
}
function held() {
  let release!: () => void
  const hold = new Promise<void>((r) => { release = r })
  const { game, fake } = makeCityGame({ fake: { byTask: { memory_merge: [(req: AiRequest) => ({ ...reply(req), hold }), ...Array.from({ length: 30 }, () => reply)] } } })
  return { g: game, fake: fake!, release }
}
const npcs = (g: Game) => { const { memSeq: _seq, ...rest } = readNpcs(g.state); return clone(rest) }
const fills = (g: Game): GameState['reports'] => g.state.reports.filter((r) => r.action === FORM_FILL_ACTION)

describe('合併的摘要還在等 AI、中途回退', () => {
  it.each([['報告帶的回退（撤退、委託失敗）', (g: Game) => void g.commit(RETREAT)], ['直接回到快照（重來、回到階段）', (g: Game) => void expect(g.rewindToKind('test_entry', '回去。')).toBeNull()]])('%s：佇列一起回去；AI 回來對不上就丟掉，不寫回、不出錯', async (_name, back) => {
    const { g, fake, release } = held()
    g.commit(dailies(5, '之前'))
    const before = npcs(g)
    g.commit(SNAP)
    g.commit(dailies(260, '收回'))
    expect(memoryMergesOf(g.state).length).toBeGreaterThan(0)
    expect(fake.requestsFor(MERGE_FORM)).toHaveLength(1)
    back(g)
    expect(npcs(g)).toEqual(before)
    release()
    await g.formsIdle()
    expect(npcs(g)).toEqual(before)
    expect(fills(g)).toEqual([])
  })

  it('快照之前還有在等的、回去之後馬上又合併了別的事：編號接著走，舊的回覆不會寫到新的合併上', async () => {
    const { g, fake, release } = held()
    /** 三筆同一天的日常加五十筆重要的：剛好多合併出一筆。 */
    const batch = (name: string, who: string) => draftOf(Array.from({ length: 53 }, (_, i) => ({ op: 'npcs.memory.add', who: [who], weight: i < 3 ? 1 : 2, text: `${name}${i}` })))
    // 進去之前：滿了，合併出一筆，AI 那時關著，留在佇列裡等
    const on = { ...g.settings }
    g.setAiSettings({ ...on, ai: false })
    g.commit(draftOf(Array.from({ length: 150 }, (_, i) => ({ op: 'npcs.memory.add', who: ['npc_x'], weight: 2, text: `墊${i}` }))))
    g.commit(batch('之前', 'npc_x'))
    const waiting = memoryMergesOf(g.state).map((q) => q.id)
    expect(waiting).toHaveLength(1)
    g.setAiSettings(on)
    g.commit(SNAP)
    g.commit(batch('收回', 'npc_tw_friend'))
    expect(memoryMergesOf(g.state)).toHaveLength(2)
    expect(sectionOf(fake.requestsFor(MERGE_FORM)[0]!, 'merged')).toContain('收回0')
    const old = memoryMergesOf(g.state).at(-1)!.id
    g.commit(RETREAT)
    g.commit(batch('新的', 'npc_tw_friend'))
    const fresh = memoryMergesOf(g.state).at(-1)!
    expect(fresh.texts).toEqual(['新的0', '新的1', '新的2'])
    expect(fresh.id).not.toBe(old)
    release()
    await g.formsIdle()
    // 舊的回覆只寫得回快照之前就在等的那一筆；新的那一筆由後來那一次請求寫
    const byId = new Map(memoriesOf(g.state).map((m) => [m.id, m.text]))
    expect(byId.get(waiting[0]!)).toBe('摘要（之前0）')
    expect(byId.get(fresh.id)).toBe('摘要（新的0）')
    expect(memoryMergesOf(g.state)).toEqual([])
  })

  it('快照之前就在等的那一批：回去之後還在，AI 回來照樣寫回', async () => {
    const { g, release } = held()
    g.commit(dailies(260, '之前'))
    const waiting = memoryMergesOf(g.state).map((q) => q.id)
    g.commit(SNAP)
    g.commit(dailies(20, '收回'))
    g.commit(RETREAT)
    expect(memoryMergesOf(g.state).map((q) => q.id)).toEqual(waiting)
    release()
    await g.formsIdle()
    expect(texts(g).some((t) => t.startsWith('摘要（之前'))).toBe(true)
    expect(texts(g).some((t) => t.includes('收回'))).toBe(false)
  })
})
