// v0.1.7 F8（E-13「越玩越慢」）。不變式 4864、4865：
// 1. 紀錄裡的報告寫進去就凍結；複製整份狀態時放同一份。補正文（narration）是換一份新的、陣列也是新的：之前複製的那一份與照陣列快取的索引都不受影響。
// 2. 存檔的文字和 JSON.stringify 逐字相同；讀檔之後的報告也是凍結的，接著玩、回退照舊。
// 3. 只讀一條任務線（questOf）、只讀一件委託（jobOf、jobByRef、activeJobs、endsOf、pushedOf）的結果和整份讀出來再找的一樣，壞掉的資料也一樣；回傳的是複本，改它不動狀態。

import { describe, expect, it } from 'vitest'
import type { Game, GameState, ReportDraft } from '../../src'
import { clone } from '../../src'
import { structuredCopy } from '../../src/core/util/clone'
import { activeJobs, endsOf, jobByRef, jobOf, jobsOf, pushedOf, readFixer } from '../../src/features/fixer/model'
import { peekStore, questOf } from '../../src/features/quest/model'
import { makeGame } from '../../src/testkit'

type Rec = Record<string, any>
const draftOf = (i: number): ReportDraft => ({
  kind: 'action', action: `test.act${i}`, location: { district: 'test' }, party: [], timeline: [{ layer: 'meat', text: `拍子 ${i}` }], changes: [],
  outcome: { result: 'ok', summary: `第 ${i} 件事：「引號」\n換行。` },
})
const play = (n: number): Game => { const { game } = makeGame(); for (let i = 0; i < n; i++) game.commit(draftOf(i)); return game }

describe('紀錄裡的報告共用同一份（不變式 4864）', () => {
  it('寫進去就凍結；提交、複製、畫面快照放同一份；想原地改會丟錯', () => {
    const g = play(5)
    const first = g.state.reports.at(-1)!
    g.commit(draftOf(9))
    expect(g.state.reports.at(-2)).toBe(first)
    expect(clone(g.state).reports.at(-2)).toBe(first)
    expect(structuredCopy(g.state).reports.at(-2)).toBe(first)
    expect(clone(g.state).reports).not.toBe(g.state.reports)
    expect(() => { (first as Rec).retracted = true }).toThrow(TypeError)
    expect(() => { (first.timeline as unknown[]).push({}) }).toThrow(TypeError)
  })

  it('提交回傳的那一份不是紀錄裡的那一份：拿到的人改它不丟錯、也不動紀錄', () => {
    const { game: g } = makeGame()
    const [r] = g.commit(draftOf(1))
    r!.outcome.summary = '改掉'
    expect(g.state.reports.at(-1)!.outcome.summary).not.toBe('改掉')
  })

  it('補正文換一份新的：之前的快照還是沒有正文，陣列是新的，別的報告還是同一份；之後的 textInfo 讀到新的', () => {
    const g = play(4)
    const old = structuredCopy(g.state), arr = g.state.reports, id = arr.at(-1)!.id
    expect(g.textInfo(id)).toBeTruthy()
    g.k.changes.applyAll(g.state, [{ op: 'narration', report: id, text: '補上的正文。' }])
    expect(g.state.reports).not.toBe(arr)
    expect(g.state.reports.at(-1)!.narration!.text).toBe('補上的正文。')
    expect(Object.isFrozen(g.state.reports.at(-1))).toBe(true)
    expect(old.reports.at(-1)!.narration?.text).toBeUndefined()
    expect(g.state.reports.at(-2)).toBe(old.reports.at(-2))
    expect(g.textInfo(id)!.status).toBe('written')
  })

  it('存檔的文字和 JSON.stringify 逐字相同；讀檔後報告是凍結的，接著提交與回退照舊', () => {
    const g = play(6)
    g.k.changes.applyAll(g.state, [{ op: 'narration', report: g.state.reports.at(-1)!.id, text: '正文「一」\n\n二。\u2028' }])
    for (let i = 0; i < 2; i++) { // 第二次用的是記著的文字
      const text = g.save('manual', '2026-12-26')
      expect(text).toBe(JSON.stringify(JSON.parse(text)))
      expect((JSON.parse(text) as Rec).state).toEqual(JSON.parse(JSON.stringify(g.state)))
    }
    const again = makeGame().game
    expect(again.load(g.save('manual', '2026-12-26'))).toBeNull()
    expect(again.state.reports.every((r) => Object.isFrozen(r))).toBe(true)
    const before = JSON.stringify(again.state)
    again.commit(draftOf(20))
    expect(again.undoSteps(1)).toBe(true)
    expect(JSON.stringify(again.state)).toBe(before)
  })
})

describe('只讀要的那一件，和整份讀出來再找的一樣（不變式 4865）', () => {
  const st = (ext: Rec): GameState => ({ ext }) as unknown as GameState
  const job = (i: number, status: string): Rec => ({
    id: `o${i}`, seq: i, fixer: 'fx', npc: 'n', title: `第 ${i} 件`, brief: 'b', commission: { id: `cm${i}`, stages: [{ name: '一' }] }, unknowns: [], terms: { reward: 1, pay: 'cash', cut: 0 },
    haggled: null, status, day: 1, revealed: [], scouts: 0, alert_start: 0, trace_start: 0, log: [], aux: {}, bond_failed: [], borrow_n: 0, payout: null,
  })
  it('委託：每一件、進行中的、等著結算的、指名的；沒有的與壞掉的狀態', () => {
    const good = st({ fixer: { seq: 4, jobs: [job(1, 'done'), job(3, 'active'), job(2, 'active')], table: {}, pending: [{ job: 'o1', outcome: 'done' }] } })
    for (const s of [good, st({}), st({ fixer: null }), st({ fixer: { jobs: 'x', pending: 3, pushed: {} } })]) {
      const f = readFixer(s)
      expect(jobsOf(s)).toEqual(f.jobs)
      expect(endsOf(s)).toEqual(f.pending)
      expect(pushedOf(s)).toEqual(f.pushed ?? [])
      for (const id of ['o1', 'o2', 'o3', 'nope']) expect(jobOf(s, id)).toEqual(f.jobs.find((j) => j.id === id) ?? null)
      expect(activeJobs(s)).toEqual(f.jobs.filter((j) => j.status === 'active').sort((a, b) => b.seq - a.seq))
    }
    expect(activeJobs(good).map((j) => j.id)).toEqual(['o3', 'o2'])
    expect(jobByRef(good, 'cm2')?.id ?? jobByRef(good, 'o2')?.id).toBe('o2')
    jobOf(good, 'o2')!.title = '改掉'
    expect(jobOf(good, 'o2')!.title).toBe('第 2 件')
  })
  it('任務線：進行中、做完、關掉、沒有的、原型鏈上的名字、壞掉的', () => {
    const quest = { active: { a: { since: 5, nodes: { n1: 'open' }, picked: {} }, bad: 7 }, done: { d: { at: 9, ending: 'e' } }, closed: { c: { at: 3, why: 'x' } } }
    for (const s of [st({ quest }), st({}), st({ quest: [] }), st({ quest: { active: 1, done: null, closed: 'x' } })]) {
      const all = peekStore(s)
      for (const id of ['a', 'bad', 'd', 'c', 'nope', 'constructor', '__proto__']) {
        const has = (o: Rec): boolean => Object.prototype.hasOwnProperty.call(o, id)
        const want = has(all.active) ? { status: 'active', ...all.active[id] } : has(all.done) ? { status: 'done', ...all.done[id] } : has(all.closed) ? { status: 'closed', ...all.closed[id] } : null
        expect(questOf(s, id)).toEqual(want)
      }
    }
    expect(questOf(st({ quest }), 'a')?.status).toBe('active')
  })
})
