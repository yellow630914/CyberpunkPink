// v0.1.7 F8（E-13「越玩越慢」；dev/work/verify-v017-E.md 第 13 節）。不變式 4861～4863：
// 1. 日誌的封存寫好就凍結；複製整份狀態時放同一份，不逐筆複製；想原地改會丟錯。複製的結果、存成的文字和逐筆複製的一樣。
// 2. 快照存成文字時封存只記到第幾筆；回到快照的結果和「快照帶整份封存」的舊存檔一樣。
// 3. 了結很久的委託只留 id、狀態、順序：做過的不會再出現在板子上，最近 10 件照舊是整份。

import { describe, expect, it } from 'vitest'
import type { Change, Game, GameState, ReportDraft } from '../../src'
import { clone, logArchiveOf, logUsage, unpackSave } from '../../src'
import { structuredCopy } from '../../src/core/util/clone'
import { archiveReports } from '../../src/core/state/archive'
import { DONE_JOBS_FULL, slimJobs } from '../../src/features/fixer/model'
import type { FixerState, Job } from '../../src/features/fixer/model'
import { makeGame, stateHash } from '../../src/testkit'

type Rec = Record<string, any>
const draftOf = (i: number, changes: Change[] = []): ReportDraft => ({
  kind: 'action', action: `test.act${i % 4}`, location: { district: 'test' }, party: [], timeline: [{ layer: 'meat', text: `拍子 ${i}` }], changes,
  outcome: { result: 'ok', summary: `第 ${i} 件事。` },
  ...(i % 10 === 0 ? { narration: { text: `正文 ${i}`, usage: { input: 10, output: 5, cacheRead: 2, cacheWrite: 1 } } } : {}),
})
const play = (g: Game, from: number, to: number): void => { for (let i = from; i < to; i++) g.commit(draftOf(i), { attach: true }) }
function archived(n = 320): Game {
  const { game } = makeGame()
  play(game, 0, n)
  game.setLogKeep(50)
  expect(game.archiveLog()).toBeGreaterThan(100)
  return game
}
/** 同一份狀態，封存換成沒有凍結的（以前的樣子） */
const plain = (s: GameState): GameState => ({ ...s, logArchive: JSON.parse(JSON.stringify(s.logArchive)) as GameState['logArchive'] })

describe('封存共用同一份（不變式 4861）', () => {
  it('提交、回退、畫面快照複製狀態時封存是同一個物件；內容和逐筆複製的一樣', () => {
    const g = archived()
    const a = g.state.logArchive
    expect(clone(g.state).logArchive).toBe(a)
    expect(structuredCopy(g.state).logArchive).toBe(a)
    expect(clone(g.state)).toEqual(clone(plain(g.state)))
    expect(JSON.stringify(clone(g.state))).toBe(JSON.stringify(clone(plain(g.state))))
    g.commit(draftOf(900))
    expect(g.state.logArchive).toBe(a)
    expect(g.undoSteps(1)).toBe(true)
    expect(logArchiveOf(g.state)).toEqual(logArchiveOf({ logArchive: a }))
    // 沒有登記共用的欄位照舊是新的一份
    expect(clone(g.state).seq).not.toBe(g.state.seq)
  })

  it('想原地改封存會丟錯；logArchiveOf 回的陣列是新的，加東西不影響狀態', () => {
    const g = archived()
    expect(() => { (g.state.logArchive.entries[0] as Rec).summary = '改掉' }).toThrow(TypeError)
    expect(() => { g.state.logArchive.entries.pop() }).toThrow(TypeError)
    const n = g.state.logArchive.entries.length
    logArchiveOf(g.state).entries.pop()
    expect(g.state.logArchive.entries).toHaveLength(n)
    expect(() => archiveReports(clone(g.state), { keep: 50 })).not.toThrow()
  })

  it('存檔的文字逐字相同；匯出再匯入、再存一次也相同', () => {
    const g = archived()
    const text = g.save('manual', '2026-12-26')
    const inner = JSON.parse(text) as Rec
    expect(text).toBe(JSON.stringify(inner))
    const again = makeGame().game
    expect(again.load(text)).toBeNull()
    expect(Object.isFrozen(again.state.logArchive.entries[0])).toBe(true)
    expect(JSON.parse(again.save('manual', '2026-12-26')).state).toEqual(inner.state)
    again.setLogKeep(50)
    play(again, 400, 520)
    const later = JSON.parse(again.save()) as Rec
    expect(later.state.logArchive.entries.length).toBeGreaterThan(inner.state.logArchive.entries.length)
    expect(later.state.logArchive.entries.slice(0, inner.state.logArchive.entries.length)).toEqual(inner.state.logArchive.entries)
  })
})

describe('快照只記封存到第幾筆（不變式 4862）', () => {
  function withSnapshot(): Game {
    const g = archived()
    g.commit({ ...draftOf(500), changes: [{ op: 'snapshot.take', kind: 'test_stage', label: '測試的快照' }] }, { attach: true })
    play(g, 501, 640)
    expect(g.archiveLog()).toBeGreaterThan(0)
    return g
  }
  it('快照的文字不帶封存的筆，記著筆數', () => {
    const g = withSnapshot()
    const raw = JSON.parse(g.state.snapshots[0]!.raw) as Rec
    expect(raw.state.logArchive.entries).toEqual([])
    expect(raw.state.logArchive.held).toBeGreaterThan(100)
    expect(unpackSave(g.state.snapshots[0]!.raw).ok).toBe(true)
  })
  it('回到快照：和舊存檔（快照帶整份封存）回去的結果一樣——快照之前的不標收回、之後的標收回、用量合計不變', () => {
    const g = withSnapshot()
    const held = (JSON.parse(g.state.snapshots[0]!.raw) as Rec).state.logArchive as { held: number; usage: Rec }
    const old = makeGame().game
    const save = JSON.parse(g.save()) as Rec
    const inner = JSON.parse(save.state.snapshots[0].raw) as Rec
    inner.state.logArchive = { entries: save.state.logArchive.entries.slice(0, held.held), usage: held.usage }
    save.state.snapshots[0].raw = JSON.stringify(inner)
    expect(old.load(JSON.stringify(save))).toBeNull()
    const now = makeGame().game
    expect(now.load(g.save())).toBeNull()
    const total = logUsage(now.state).total
    for (const x of [old, now]) expect(x.rewindTo(x.state.snapshots[0]!.id, { summary: '回到快照。' })).toBeNull()
    expect(stateHash(now.state)).toBe(stateHash(old.state))
    expect(logUsage(now.state).total).toEqual(total)
    const entries = now.state.logArchive.entries
    expect(entries.slice(0, held.held).every((e) => e.retracted === undefined)).toBe(true)
    expect(entries.slice(held.held).some((e) => e.retracted === true)).toBe(true)
    expect(entries.at(-1)!.retracted).toBe(true)
  })
})

describe('了結的委託瘦身（不變式 4863）', () => {
  const job = (i: number, o: Rec = {}): Job => ({
    id: `o${i}`, seq: i, fixer: 'fx', npc: 'n', title: `第 ${i} 件`, brief: '一大段簡報', commission: { id: `cm${i}`, stages: [{ name: '一' }] }, unknowns: [{ id: 'u', cat: 'stage', text: 't', reveal: {} }],
    terms: { reward: 100, pay: 'cash', cut: 0.1 }, haggled: null, status: 'done', day: 1, revealed: ['u'], scouts: 1, alert_start: 0, trace_start: 0, log: [], aux: {}, bond_failed: [], borrow_n: 0, payout: { outcome: 'done' }, ...o,
  }) as unknown as Job
  it('最近 10 件整份、更舊的只留 id、順序與狀態；進行中的、等著結算的、沒有入帳紀錄的不動', () => {
    const jobs = Array.from({ length: 20 }, (_, i) => job(i + 1))
    jobs[0] = job(1, { status: 'active', payout: null })
    jobs[1] = job(2, { payout: null })
    jobs[2] = job(3)
    const f = { seq: 20, jobs, table: {}, pending: [{ job: 'o3', outcome: 'done' }] } as unknown as FixerState
    const before = clone(f)
    slimJobs(f)
    expect(f.jobs.map((j) => [j.id, j.seq, j.status, j.commission.id])).toEqual(before.jobs.map((j) => [j.id, j.seq, j.status, j.commission.id]))
    const full = f.jobs.filter((j) => j.brief !== '').map((j) => j.seq)
    expect(full).toEqual([1, 2, 3, ...Array.from({ length: DONE_JOBS_FULL }, (_, i) => 11 + i)])
    expect(JSON.stringify(f.jobs[4]).length).toBeLessThan(400)
    const once = clone(f)
    slimJobs(f)
    expect(f).toEqual(once)
  })
})
