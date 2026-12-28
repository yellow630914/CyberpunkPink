// 驗收測試：dev/work/M7-log-memory.md（cpp-architect 寫的引擎部分）。不變式 2050～2063（2064～2069 保留）。
// 規格：M7-plan 9.32 ES（日誌存檔瘦身與封存）、ET（共同記憶合併時 AI 寫摘要）；GAME_DESIGN 第 9 節「日誌的封存」；NPC_SYSTEM 8.3 節；
// AI_TASKS 4.4、4.7 節的表；PROMPTS 5.8 節 memory_merge；dev/adr/0034。
// 最高準則：玩家的東西不審核；AI 寫的摘要原樣存，不篩選（不變式 2061 用帶空白、角括號、別的名字的字驗）。

import { describe, expect, it } from 'vitest'
import type { AiRequest, FormDef, GameState, Report, ReportDraft } from '../../src'
import {
  ARCHIVE_BATCH, FORM_FILL_ACTION, LOG_CONTEXT_KEEP, LOG_KEEP_DEFAULT, LOG_KEEP_MAX, LOG_KEEP_MIN, PROMPT_ID_PATTERN, RECIPE_MAX_COUNT, SAVE_VERSION, ST_HISTORY_FLOORS,
  archiveCandidates, archiveEntryOf, archiveKeepIds, archiveReports, carryArchive, clone, formChangeProblems, logArchiveOf, logArchiveProblems, logKeepAnswers,
  logKeepOf, logUsage, numericDiff, sectionOf, toMinutes, unpackSave, usageOfAttempts, validateState,
} from '../../src'
import { formFieldsOf } from '../../src/shell/ai/fakeProvider'
import { MEMORY_MERGE_QUEUE, MEMORY_MERGE_WAIT, MERGE_FORM, MERGE_REF, editMemory, forgetMemory, memoriesOf, memoryMergesOf } from '../../src/features/npcs'
import { makeBattleGame, makeCityGame, makeGame, makeState, observed, stateHash } from '../../src/testkit'
import { PROMPT_DEFAULTS, PROMPT_SAMPLES } from '../../data/prompts'

type Rec = Record<string, any>

const LOC = { district: 'test', block: 'empty_room', scene: '一個空房間' }
const T = (day: number, minute = 0) => ({ day, hour: 8, minute })
const USAGE = { input: 10, output: 5, cacheRead: 2, cacheWrite: 1 }

/** 第 i 份的草稿：四種 action 輪流；每十份帶 AI 的正文、思考與用量。 */
function draftOf(i: number, o: Partial<ReportDraft> = {}): ReportDraft {
  return {
    kind: 'action', action: `test.act${i % 4}`, location: { ...LOC }, party: [], timeline: [{ layer: 'meat', text: `拍子 ${i}` }], changes: [],
    outcome: { result: 'ok', summary: `第 ${i} 件事。` },
    ...(i % 10 === 0 ? { narration: { text: `正文 ${i}`, results: [`結果 ${i}`], thinking: { judge: `判定的思考 ${i}` }, usage: { ...USAGE } } } : {}),
    ...o,
  }
}

/** 一局（沒有功能、AI 關著）提交 n 份報告（不留回退步數）。 */
function filled(n: number, o: Parameters<typeof makeGame>[0] = {}) {
  const t = makeGame(o)
  for (let i = 0; i < n; i++) t.game.commit(draftOf(i), { attach: true })
  return t
}

/** 純函式用的報告。 */
function reportOf(i: number, o: Partial<Report> = {}): Report {
  return {
    id: `r${i + 1}`, kind: 'action', action: `test.act${i % 4}`, time: { start: T(1, i % 60), end: T(1, i % 60) }, location: { ...LOC }, party: [], timeline: [{ layer: 'meat', text: `拍子 ${i}` }],
    changes: [{ op: 'flag', key: `f${i}`, value: true }], outcome: { result: 'ok', summary: `第 ${i} 件事。` }, ...o,
  } as Report
}
function stateWith(n: number, mk: (i: number) => Partial<Report> = () => ({})): GameState {
  const s = makeState()
  s.reports = Array.from({ length: n }, (_, i) => reportOf(i, mk(i)))
  s.seq.report = n
  return s
}
const ids = (s: Pick<GameState, 'reports'>) => s.reports.map((r) => r.id)
const archivedIds = (s: GameState) => logArchiveOf(s).entries.map((e) => e.id)

// =================================================================================================================================
describe('不變式 2050：設定「完整保留最近幾則日誌」（預設 200，50～5000）', () => {
  it('logKeepOf：整數夾在 50～5000、小數四捨五入；不是有限的數字回預設 200', () => {
    expect([LOG_KEEP_DEFAULT, LOG_KEEP_MIN, LOG_KEEP_MAX, ARCHIVE_BATCH]).toEqual([200, 50, 5000, 50])
    expect(logKeepOf(undefined)).toBe(200)
    expect(logKeepOf(Number.NaN)).toBe(200)
    expect(logKeepOf(Infinity)).toBe(200)
    expect(logKeepOf('300')).toBe(200)
    expect(logKeepOf(0)).toBe(50)
    expect(logKeepOf(49)).toBe(50)
    expect(logKeepOf(50)).toBe(50)
    expect(logKeepOf(120.6)).toBe(121)
    expect(logKeepOf(5000)).toBe(5000)
    expect(logKeepOf(5001)).toBe(5000)
  })

  it('Game.logKeep 預設 200；setLogKeep 回夾過的值；不進存檔（存檔裡沒有這個設定）', () => {
    const { game } = makeGame()
    expect(game.logKeep).toBe(200)
    expect(game.setLogKeep(10)).toBe(50)
    expect(game.logKeep).toBe(50)
    expect(game.setLogKeep(99999)).toBe(5000)
    expect(game.setLogKeep('x')).toBe(200)
    expect(game.save()).not.toContain('logKeep')
  })
})

// =================================================================================================================================
describe('不變式 2051：整理的時機與精簡的紀錄（archiveReports）', () => {
  it('超過保留數不到 ARCHIVE_BATCH 則不動；到了就把可以封存的一次全部整理（最舊的先），剩下的報告照原來的順序', () => {
    const s = stateWith(249)
    const before = clone(s)
    expect(archiveCandidates(s, { keep: 200 })).toEqual([])
    expect(archiveReports(s, { keep: 200 })).toBe(0)
    expect(s).toEqual(before)
    const t = stateWith(250)
    const all = ids(t)
    expect(archiveReports(t, { keep: 200 })).toBe(50)
    expect(ids(t)).toEqual(all.slice(50))
    expect(archivedIds(t)).toEqual(all.slice(0, 50))
    // 設定改大：同一份不再整理
    expect(archiveReports(stateWith(250), { keep: 201 })).toBe(0)
  })

  it('一筆封存照抄時間、地點、簡述、玩家的那一句、任務鏈、AI 的正文（與沒過格式檢查的記號）、思考、用量、成人、收回；隊伍、拍子、變更拿掉', () => {
    const r = reportOf(0, {
      input: '我要  <進去>看看', chain: 'c9', adult: true, retracted: true, args: { kind: 'free', text: 'x' } as never,
      narration: { text: '  前後有空白的<b>正文</b>  ', results: ['a'], uncovered: [1], unchecked: ['太短'], thinking: { judge: '想一想', text: '寫的時候想' }, usage: { ...USAGE } },
    })
    expect(archiveEntryOf(r)).toEqual({
      id: 'r1', kind: 'action', action: 'test.act0', time: r.time, location: r.location, summary: '第 0 件事。', input: '我要  <進去>看看', chain: 'c9',
      text: '  前後有空白的<b>正文</b>  ', unchecked: ['太短'], thinking: { judge: '想一想', text: '寫的時候想' }, usage: USAGE, adult: true, retracted: true,
    })
    // 沒有正文、思考、用量的那一則就沒有那幾個鍵（AI 關著的局，一筆只有時間、地點、簡述）
    expect(Object.keys(archiveEntryOf(reportOf(1))).sort()).toEqual(['action', 'id', 'kind', 'location', 'summary', 'time'])
  })

  it('logArchiveProblems：形狀、id 不重複、用量是 0 以上的整數；logArchiveOf 壞的當空的、略過壞的筆', () => {
    const s = stateWith(260)
    archiveReports(s, { keep: 200 })
    expect(logArchiveProblems(s.logArchive)).toEqual([])
    expect(logArchiveProblems({ entries: [s.logArchive.entries[0], s.logArchive.entries[0]], usage: USAGE })).toEqual([expect.stringContaining('id 重複')])
    expect(logArchiveProblems({ entries: [], usage: { input: -1 } })).toEqual([expect.stringContaining('usage')])
    expect(logArchiveProblems({ entries: [{ id: 'r1' }], usage: USAGE })[0]).toMatch(/kind/)
    expect(logArchiveOf({ logArchive: 'x' } as never)).toEqual({ entries: [], usage: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 } })
    expect(logArchiveOf({ logArchive: { entries: [{ id: 'bad' }, s.logArchive.entries[0]], usage: USAGE } } as never).entries).toHaveLength(1)
  })
})

// =================================================================================================================================
describe('不變式 2052：用量另外合計，總數不因封存變少', () => {
  it('封存只是把用量從日誌搬到封存：logUsage 的 total 不變；封存的合計是封存進來的每一筆的 usage 加起來', () => {
    const s = stateWith(300, (i) => (i % 3 === 0 ? { narration: { usage: { input: i, output: 1, cacheRead: 0, cacheWrite: 2 } } } : {}))
    const before = logUsage(s)
    expect(before.total.input).toBeGreaterThan(0)
    archiveReports(s, { keep: 200 })
    const after = logUsage(s)
    expect(after.total).toEqual(before.total)
    expect(after.archived.input).toBeGreaterThan(0)
    const sum = logArchiveOf(s).entries.reduce((t, e) => ({ input: t.input + (e.usage?.input ?? 0), output: t.output + (e.usage?.output ?? 0) }), { input: 0, output: 0 })
    expect([after.archived.input, after.archived.output]).toEqual([sum.input, sum.output])
  })

  it('usageOfAttempts：每一次嘗試都算（失敗、重試的也算）；沒有用量是 null', () => {
    expect(usageOfAttempts([{ usage: { input: 3, output: 1 } }, {}, { usage: { input: 2, output: 4, cacheRead: 5 } }])).toEqual({ input: 5, output: 5, cacheRead: 5, cacheWrite: 0 })
    expect(usageOfAttempts([{}, { usage: { input: 0, output: 0 } }])).toBeNull()
    expect(usageOfAttempts(undefined)).toBeNull()
  })
})

// =================================================================================================================================
describe('不變式 2053：整份換狀態時封存跟著走（carryArchive）', () => {
  it('undo：回去的那一份裡已經封存的報告拿掉（位置對得上）；這之後才發生、又封存了的（回去的那一份沒有）拿掉；合計和回去的那一份換之前一樣', () => {
    const old = stateWith(260)
    const totalBefore = logUsage(old).total
    const cur = clone(old)
    archiveReports(cur, { keep: 200 })
    const next = clone(old)
    carryArchive(cur, next, 'undo')
    expect(ids(next)).toEqual(ids(cur))
    expect(archivedIds(next)).toEqual(archivedIds(cur))
    expect(logUsage(next).total).toEqual(totalBefore)
    // 更早的一份（只有前 100 則）：之後才有的封存拿掉
    const earlier = stateWith(100)
    carryArchive(cur, earlier, 'undo')
    expect(archivedIds(earlier)).toEqual(archivedIds(cur).filter((id) => Number(id.slice(1)) <= 100))
    expect(ids(earlier).every((id) => !archivedIds(cur).includes(id))).toBe(true)
  })

  it('rewind：快照那一刻之後才發生、又封存了的標成被收回（retracted），用量照算', () => {
    const cur = stateWith(300, () => ({ narration: { usage: { input: 1, output: 1, cacheRead: 0, cacheWrite: 0 } } }))
    archiveReports(cur, { keep: 50 })
    const snap = stateWith(100, () => ({ narration: { usage: { input: 1, output: 1, cacheRead: 0, cacheWrite: 0 } } }))
    carryArchive(cur, snap, 'rewind')
    const byId = new Map(logArchiveOf(snap).entries.map((e) => [e.id, e]))
    expect(byId.size).toBe(archivedIds(cur).length)
    for (const [id, e] of byId) expect(e.retracted === true, id).toBe(Number(id.slice(1)) > 100)
    expect(logUsage(snap).archived.input).toBe(byId.size)
  })

  it('Game：整理之後回退一步、重試，報告與封存都對得上（沒有重複、沒有遺失）；回退不碰封存的那幾則', () => {
    const { game } = filled(300)
    game.commit(draftOf(1001))
    const all = ids(game.state)
    const usage = logUsage(game.state).total
    expect(game.archiveLog()).toBeGreaterThanOrEqual(ARCHIVE_BATCH)
    expect([...archivedIds(game.state), ...ids(game.state)].sort()).toEqual([...all].sort())
    const archived = archivedIds(game.state)
    expect(game.undoSteps(1)).toBe(true)
    expect(archivedIds(game.state)).toEqual(archived)
    expect(ids(game.state)).toEqual(all.slice(0, -1).filter((id) => !archived.includes(id)))
    expect(logUsage(game.state).total).toEqual(usage)
  })

  it('Game：回到快照（快照裡是完整的報告）——快照之前封存的照舊、之後封存的標成被收回、報告對得上', () => {
    const { game } = filled(100)
    const [taken] = game.commit({ ...draftOf(100), changes: [{ op: 'snapshot.take', kind: 'test_stage', label: '測試的快照' }] }, { attach: true })
    const cut = Number(taken!.id.slice(1))
    for (let i = 101; i < 320; i++) game.commit(draftOf(i), { attach: true })
    game.setLogKeep(50)
    expect(game.archiveLog()).toBeGreaterThan(100)
    const archived = archivedIds(game.state)
    expect(archived.some((id) => Number(id.slice(1)) >= cut)).toBe(true)
    const snapAt = game.state.snapshots.at(-1)!
    expect(game.rewindTo(snapAt.id, { summary: '回到快照。' })).toBeNull()
    const entries = game.logArchive().entries
    expect(entries.map((e) => e.id)).toEqual(archived)
    // 快照那一份（含）之後的是被收回的經歷
    for (const e of entries) expect(e.retracted === true, e.id).toBe(Number(e.id.slice(1)) >= cut)
    // 報告裡沒有封存的那幾則；被收回的照舊標著
    expect(game.state.reports.some((r) => archived.includes(r.id))).toBe(false)
    expect(game.state.reports.filter((r) => Number(r.id.slice(1)) >= cut && r.action !== 'rewind').every((r) => r.retracted === true)).toBe(true)
  })
})

// =================================================================================================================================
describe('不變式 2054：不封存的（有疑慮的一律留整則）', () => {
  it('前文會讀的範圍：LOG_CONTEXT_KEEP 不小於注入配方的筆數上限與酒館模式的對話紀錄樓層', () => {
    expect(LOG_CONTEXT_KEEP).toBeGreaterThanOrEqual(RECIPE_MAX_COUNT)
    expect(LOG_CONTEXT_KEEP).toBeGreaterThanOrEqual(ST_HISTORY_FLOORS)
  })

  it('每一種 action 最新的那一則、前文的「上一段的結尾」、進行中的戰鬥的每一步、外殼給的與 log.keep 回答的都留著', () => {
    const s = stateWith(400, (i) => (i === 3 ? { action: 'rare.once' } : i === 5 ? { narration: { text: '很久以前的正文' } } : i === 7 ? { kind: 'system', action: 'sys.x' } : {}))
    s.battle = { steps: ['r10', 'r11'] } as never
    const keep = archiveKeepIds(s, 200)
    for (const id of ['r4', 'r6', 'r8', 'r10', 'r11']) expect(keep.has(id), id).toBe(true)
    expect(keep.has('r2')).toBe(false)
    archiveReports(s, { keep: 200, protect: ['r2'] })
    for (const id of ['r2', 'r4', 'r6', 'r8', 'r10', 'r11']) expect(ids(s), id).toContain(id)
  })

  it('寫正文讀的前文（continuity）整理前後一樣：注入配方最多取的那幾行', () => {
    // 最後 110 份沒有正文：「上一段的結尾」在很前面，「之後」比配方的上限多
    const { game } = filled(300)
    for (let i = 300; i < 410; i++) game.commit(draftOf(i, { narration: undefined }), { attach: true })
    const def = game.k.prompts.data.get('continuity')!
    const q = { task: 'narrate', target: 'narrate', who: [], adult: false, scan: '' }
    const before = def.rows(game.state, q).slice(0, RECIPE_MAX_COUNT)
    expect(game.archiveLog()).toBeGreaterThan(0)
    expect(def.rows(game.state, q).slice(0, RECIPE_MAX_COUNT)).toEqual(before)
  })

  it('掛點 log.keep：功能回答的 id 留著；回答不是字串的略過；掛點丟錯就整個不整理（記 log.archive_skip）', async () => {
    const { game } = filled(300)
    game.k.hooks.on('log.keep', 'test', () => ['r3', 42 as never, 'r9'])
    expect([...logKeepAnswers(game.k, game.state)].sort()).toEqual(['r3', 'r9'])
    game.archiveLog()
    expect(ids(game.state)).toEqual(expect.arrayContaining(['r3', 'r9']))
    const t = filled(300)
    t.game.k.hooks.on('log.keep', 'test', () => { throw new Error('壞掉的回答') })
    const hash = stateHash(t.game.state)
    const { result, events } = await observed(t.game, () => t.game.archiveLog())
    expect(result).toBe(0)
    expect(stateHash(t.game.state)).toBe(hash)
    expect(events.filter((e) => e.type === 'log.archive_skip')).toHaveLength(1)
  })

  it('有進行中的戰鬥時不整理（存檔照舊是完整的）', () => {
    const { game } = makeBattleGame()
    game.setLogKeep(50)
    const s = game.state
    for (let i = 0; i < 200; i++) s.reports.push({ ...reportOf(1000 + i), id: `x${i}` })
    expect(game.archiveLog()).toBe(0)
    expect(unpackSave(game.save()).ok && (unpackSave(game.save()) as Rec).file.state.reports.length).toBe(s.reports.length)
  })
})

// =================================================================================================================================
describe('不變式 2055：存檔瘦身（save 寫整理過的那一份；玩的當中報告的位置不變）', () => {
  it('save：存檔裡整理過、現在的狀態不動；讀回來就是瘦的；再存一次一樣', async () => {
    const { game } = filled(320)
    const hash = stateHash(game.state)
    const n = game.state.reports.length
    const { result: raw, events } = await observed(game, () => game.save())
    expect(stateHash(game.state)).toBe(hash)
    expect(game.state.reports).toHaveLength(n)
    const r = unpackSave(raw)
    expect(r.ok).toBe(true)
    const saved = (r as Rec).file.state as GameState
    expect(saved.reports.length + saved.logArchive.entries.length).toBe(n)
    expect(saved.logArchive.entries.length).toBeGreaterThanOrEqual(ARCHIVE_BATCH)
    expect(logUsage(saved).total).toEqual(logUsage(game.state).total)
    expect(events.filter((e) => e.type === 'log.archive')).toEqual([expect.objectContaining({ data: expect.objectContaining({ where: 'save' }) })])
    expect(game.load(raw)).toBeNull()
    expect(game.state.reports).toHaveLength(saved.reports.length)
    expect(game.logArchive().entries.map((e) => e.id)).toEqual(saved.logArchive.entries.map((e) => e.id))
    expect(game.logUsage().total).toEqual(logUsage(saved).total)
    expect(game.save()).toBe(raw)
  })

  it('不到整理的量：存檔和以前逐位元組一樣（logArchive 是空的）', () => {
    const { game } = filled(240)
    const raw = game.save()
    const saved = (unpackSave(raw) as Rec).file.state as GameState
    expect(saved.reports).toHaveLength(game.state.reports.length)
    expect(saved.logArchive).toEqual({ entries: [], usage: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 } })
  })

  it('讀回來之後回到存檔之前留的快照（快照裡是完整的報告）照樣回得去', () => {
    const { game } = filled(60)
    game.commit({ ...draftOf(60), changes: [{ op: 'snapshot.take', kind: 'test_stage', label: '測試的快照' }] }, { attach: true })
    for (let i = 61; i < 330; i++) game.commit(draftOf(i), { attach: true })
    expect(game.load(game.save())).toBeNull()
    expect(game.logArchive().entries.length).toBeGreaterThan(0)
    expect(game.rewindToKind('test_stage', '回去。')).toBeNull()
    expect(game.state.reports.at(-1)!.action).toBe('rewind')
  })
})

// =================================================================================================================================
describe('不變式 2056：存檔第 6 版（logArchive）', () => {
  it('SAVE_VERSION 是 6；第 5 版的存檔讀進來補一份空的封存，報告一則都不動', () => {
    expect(SAVE_VERSION).toBe(6)
    const { game } = filled(30)
    const file = JSON.parse(game.save())
    file.version = 5
    delete file.state.logArchive
    file.state.version = 5
    const r = unpackSave(JSON.stringify(file))
    expect(r).toMatchObject({ ok: true, fromVersion: 5, file: { version: 6 } })
    const s = (r as Rec).file.state as GameState
    expect(s.logArchive).toEqual({ entries: [], usage: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 } })
    expect(s.reports).toEqual(game.state.reports)
  })

  it('壞掉的封存讀不進來（validateState）', () => {
    const s = stateWith(10)
    expect(validateState(s)).toEqual([])
    expect(validateState({ ...s, logArchive: { entries: [{ id: 'r1' }], usage: USAGE } }).join()).toMatch(/logArchive/)
    expect(validateState({ ...s, logArchive: { entries: [], usage: { input: 1.5 } } }).join()).toMatch(/logArchive/)
  })
})

// =================================================================================================================================
describe('不變式 2057：插圖的鍵照封存的紀錄算（和封存之前一樣）', () => {
  it('sceneKey：封存了的那一則和封存之前同一個鍵；不在報告也不在封存的是 null', () => {
    const { game } = filled(300)
    const before = new Map(game.state.reports.slice(0, 60).map((r) => [r.id, game.images.sceneKey(r.id, 1)]))
    game.archiveLog()
    const archived = archivedIds(game.state)
    expect(archived.length).toBeGreaterThan(0)
    for (const id of archived.filter((x) => before.has(x))) expect(game.images.sceneKey(id, 1), id).toBe(before.get(id))
    expect(game.images.sceneKey('r999999', 1)).toBeNull()
  })
})

// =================================================================================================================================
describe('不變式 2058：這一則用掉的 token（narration.usage）', () => {
  it('AI 開著：任務鏈套用的那一份帶 usage（四種、整數）；AI 關著：沒有這個鍵（報告和以前一樣）', async () => {
    const on = makeGame({ fake: true })
    const r = await on.game.act({ kind: 'free', text: '四處看看' })
    // 套用時記的是判定那幾步的；寫正文那一段在背景寫完再加上去
    const applied = r.reports[0]!.narration!.usage!
    expect(applied).toEqual({ input: expect.any(Number), output: expect.any(Number), cacheRead: 0, cacheWrite: 0 })
    expect(applied.input).toBeGreaterThan(0)
    await on.game.textIdle()
    const rep = on.game.state.reports.find((x) => x.id === r.reports[0]!.id)!
    expect(rep.narration?.text).toBeTruthy()
    expect(rep.narration!.usage!.input).toBeGreaterThan(applied.input)
    const off = makeGame()
    const r2 = await off.game.act({ kind: 'free', text: '四處看看' })
    expect(r2.reports[0]!.narration?.usage).toBeUndefined()
    expect(JSON.stringify(off.game.state.reports)).not.toContain('"usage"')
  })

  it('重寫（moreText）的用量加到那一則上（往上加，不是換掉）', async () => {
    const { game } = makeGame({ fake: true })
    const r = await game.act({ kind: 'free', text: '四處看看' })
    await game.textIdle()
    const id = r.reports[0]!.id
    const was = game.state.reports.find((x) => x.id === id)!.narration!.usage!
    const more = await game.moreText(id, { mode: 'rewrite', direction: '寫短一點' })
    expect(more.status).toBe('applied')
    const now = game.state.reports.find((x) => x.id === id)!.narration!.usage!
    expect(now.input).toBeGreaterThan(was.input)
    expect(now.output).toBeGreaterThan(was.output)
  })

  it('narration 變更的 usage：四種要是 0 以上的整數；寫回前後的數字比對（numericDiff）不比它', () => {
    const { game } = filled(1)
    const id = game.state.reports.at(-1)!.id
    const bad = (usage: unknown) => game.k.changes.get('narration')!.validate(game.state, { op: 'narration', report: id, usage } as never)
    expect(bad({ input: -1 })).not.toEqual([])
    expect(bad({ input: 1.5 })).not.toEqual([])
    expect(bad('x')).not.toEqual([])
    expect(bad({ input: 3 })).toEqual([])
    const a = clone(game.state), b = clone(game.state)
    b.reports[b.reports.length - 1] = { ...b.reports.at(-1)!, narration: { ...b.reports.at(-1)!.narration, usage: { ...USAGE } } }
    expect(numericDiff(a, b, a.reports.length)).toEqual([])
    b.reports.at(-1)!.timeline = [{ layer: 'meat', text: 'x', roll: { d20: 3 } as never }]
    expect(numericDiff(a, b, a.reports.length)).not.toEqual([])
  })
})

// =================================================================================================================================
describe('不變式 2059：功能用掛點 log.keep 說還要的（social 的動態牆）', () => {
  it('動態牆往回看的那幾天裡、沒被收回、action 對得上 feed.sources 的報告都在 social 的回答裡；更早的、對不上的不在（M7-engine-followups-5 HC1）', () => {
    const { game } = makeCityGame()
    game.commit({ kind: 'event', action: 'event.close', location: {}, party: [], timeline: [], changes: [], outcome: { result: 'ok', summary: '事件收尾。' } } as never)
    const answer = game.k.hooks.run('log.keep', { state: game.state }).find((x) => x.owner === 'social')
    expect(answer).toBeDefined()
    const got = new Set(answer!.result as string[])
    expect(got.size).toBeGreaterThan(0)
    // 這一天之內、對得上動態牆來源的一定在（往回看的天數至少一天）；對不上的不在；開局那一份在開局的時間（第 1 天），比動態牆看的早
    const now = toMinutes(game.state.time)
    const fed = (a: string | undefined) => a === 'npc.life' || a === 'commission.finish' || a === 'event.close'
    for (const r of game.state.reports) if (!r.retracted && toMinutes(r.time.end) >= now - 1440) expect(got.has(r.id), r.id).toBe(fed(r.action))
    expect(got.has('r1')).toBe(false)
    const old = clone(game.state)
    old.time = { day: old.time.day + 60, hour: 0, minute: 0 }
    expect(game.k.hooks.run('log.keep', { state: old }).find((x) => x.owner === 'social')!.result).toEqual([])
  })
})

// =================================================================================================================================
// ET：共同記憶合併時 AI 寫摘要
const sysDraft = (changes: Rec[], action = 'test.fill') => ({ kind: 'system' as const, action, location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: `${action}。` } }) as never
/** 每天一筆日常，n 筆（超過 200 筆會照十天合併）。 */
const dailies = (n: number) => sysDraft(Array.from({ length: n }, (_, i) => ({ op: 'npcs.memory.add', where: { district: 'tw' }, who: [i % 2 ? 'npc_tw_friend' : 'npc_x'], weight: 1, text: `日常${i}`, at: { day: 1 + i, hour: 9, minute: 0 } })))
type CG = ReturnType<typeof makeCityGame>['game']
const merged = (g: CG) => memoriesOf(g.state).filter((m) => m.merged !== undefined)

describe('不變式 2060：合併照舊是程式做的；合併出來的排進等摘要的佇列，那一份報告宣告 memory_merge', () => {
  it('AI 關著：字是程式的「合併 N 筆：……等」；佇列記著被合併的那幾筆原本的字與參與人；不發請求', async () => {
    const { game } = makeCityGame()
    const [rep] = game.commit(dailies(260))
    expect(rep!.forms ?? []).toContainEqual({ form: MERGE_FORM, ref: MERGE_REF })
    await game.formsIdle()
    const list = merged(game)
    expect(list.length).toBeGreaterThan(0)
    for (const m of list) expect(m.text).toMatch(/^合併 \d+ 筆：/)
    const queue = memoryMergesOf(game.state)
    expect(queue.length).toBeGreaterThan(0)
    // 每一筆合併都等著，一筆也不漏；總句數有上限（fix-long T4）
    expect(new Set(queue.map((q) => q.id))).toEqual(new Set(list.map((m) => m.id)))
    expect(queue.reduce((n, q) => n + q.texts.length, 0)).toBeLessThanOrEqual(MEMORY_MERGE_WAIT)
    for (const q of queue) {
      const m = list.find((x) => x.id === q.id)!
      expect(m).toBeDefined()
      expect(q.who).toEqual(m.who)
      expect(q.texts.every((t) => /^日常\d+$/.test(t))).toBe(true)
    }
    expect(game.state.reports.filter((r) => r.action === FORM_FILL_ACTION)).toEqual([])
  })

  it('不會合併的（加完不超過上限）不宣告', () => {
    const { game } = makeCityGame()
    const [rep] = game.commit(dailies(10))
    expect(rep!.forms ?? []).not.toContainEqual({ form: MERGE_FORM, ref: MERGE_REF })
  })
})

describe('不變式 2061：AI 寫的摘要原樣寫回；AI 不可用就是程式的字；玩家改寫或刪掉的不再等', () => {
  /** 每一筆合併都寫一句怪的字（角括號、清單外的名字）：原樣存。前後的空白由填表共用的格式檢查拿掉（checkFormOut，每一張表都一樣），不算篩選。 */
  const oddReply = (req: AiRequest) => {
    const from = (formFieldsOf(req) as Rec).summaries.of.id.from as Array<{ id: string }>
    return { json: { summaries: from.map((o) => ({ id: [o.id], text: `  <和陌生人 Zed>一起的那幾天 ${o.id}  ` })) } }
  }

  it('AI 開著：每一筆合併的字換成 AI 交的那一句（原樣，不篩選）；佇列清空；一次請求最多 MEMORY_MERGE_QUEUE 筆，寫回之後接著問下一批，每一批一份 form.fill 帶那一次的用量', async () => {
    const { game, fake } = makeCityGame({ fake: { byTask: { memory_merge: Array.from({ length: 12 }, () => oddReply) } } })
    game.commit(dailies(260))
    // 一次合併出來的比一次請求的上限多：分好幾次問，全部都換
    const waiting = memoryMergesOf(game.state).map((q) => q.id)
    expect(waiting.length).toBeGreaterThan(MEMORY_MERGE_QUEUE)
    await game.formsIdle()
    for (const m of merged(game)) expect(m.text).toBe(`<和陌生人 Zed>一起的那幾天 ${m.id}`)
    expect(memoryMergesOf(game.state)).toEqual([])
    const fills = game.state.reports.filter((r) => r.action === FORM_FILL_ACTION)
    expect(fills).toHaveLength(Math.ceil(waiting.length / MEMORY_MERGE_QUEUE))
    for (const f of fills) expect(f.narration?.usage?.input).toBeGreaterThan(0)
    // 請求只有被合併的那幾筆原本的字與參與人的名字
    const req = fake!.requestsFor(MERGE_FORM)[0]!
    expect(sectionOf(req, 'merged')).toContain('日常')
    expect(sectionOf(req, 'people')).toContain('街坊小周')
    expect(sectionOf(req, 'data')).toBeNull()
  })

  it('AI 失敗、被拒絕：留程式的字，佇列留著（下一次合併時再問）', async () => {
    const { game } = makeCityGame({ fake: { byTask: { memory_merge: [{ refusal: true }, { refusal: true }, { refusal: true }, { refusal: true }] } } })
    game.commit(dailies(260))
    await game.formsIdle()
    for (const m of merged(game)) expect(m.text).toMatch(/^合併 \d+ 筆：/)
    expect(memoryMergesOf(game.state).length).toBeGreaterThan(0)
  })

  it('等 AI 的時候玩家改寫了那一筆（editMemory）：玩家寫的留著，AI 回來不蓋；刪掉的也不再等', async () => {
    let release!: () => void
    const hold = new Promise<void>((r) => { release = r })
    const { game } = makeCityGame({ fake: { byTask: { memory_merge: [(req) => ({ ...oddReply(req), hold }), ...Array.from({ length: 11 }, () => oddReply)] } } })
    game.commit(dailies(260))
    const queue = memoryMergesOf(game.state)
    expect(queue.length).toBeGreaterThan(1)
    const [first, second] = [queue[0]!.id, queue[1]!.id]
    game.commit(editMemory(game.k, game.state, first, { text: '玩家自己寫的' }))
    game.commit(forgetMemory(game.k, game.state, second))
    expect(memoryMergesOf(game.state).map((q) => q.id)).not.toContain(first)
    expect(memoryMergesOf(game.state).map((q) => q.id)).not.toContain(second)
    release()
    await game.formsIdle()
    expect(memoriesOf(game.state).find((m) => m.id === first)!.text).toBe('玩家自己寫的')
    expect(memoriesOf(game.state).some((m) => m.id === second)).toBe(false)
  })

  it('回到快照：等摘要的佇列和記憶一起回去（使用者 2026-12-24；fix-decisions D4）', () => {
    const { game } = makeCityGame()
    game.commit(dailies(5))
    const before = memoriesOf(game.state)
    game.commit(sysDraft([{ op: 'snapshot.take', kind: 'test_stage', label: '快照' }], 'test.snap'))
    game.commit(dailies(260))
    expect(memoryMergesOf(game.state).length).toBeGreaterThan(0)
    expect(game.rewindToKind('test_stage', '回去。')).toBeNull()
    expect(memoryMergesOf(game.state)).toEqual([])
    expect(memoriesOf(game.state)).toEqual(before)
  })
})

describe('不變式 2062：memory_merge 這張表', () => {
  it('npcs 的表：分組 on_demand、大小 S、submit_memory_summary；退路 null（不寫回）；只能回自己的 npcs.memory.summary；沒有 names、沒有 who', () => {
    const { game } = makeCityGame()
    const def = game.k.forms.get(MERGE_FORM)!
    expect(def).toMatchObject({ owner: 'npcs', group: 'on_demand', size: 'S', submit: 'submit_memory_summary', ops: ['npcs.memory.summary'] })
    expect(def.fallback(game.state, { ref: MERGE_REF })).toBeNull()
    expect(def.input(game.state, { ref: MERGE_REF })).toBeNull()
    game.commit(dailies(260))
    const inp = def.input(game.state, { ref: MERGE_REF })!
    expect(inp.sections.map(([t]) => t)).toEqual(['merged', 'people'])
    expect(inp.names).toBeUndefined()
    expect(inp.who).toBeUndefined()
  })

  it('refine：同一筆合併寫兩次不收（重試時帶回這一句）', () => {
    const { game } = makeCityGame()
    game.commit(dailies(260))
    const def = game.k.forms.get(MERGE_FORM)!
    const id = memoryMergesOf(game.state)[0]!.id
    expect(def.refine!(game.state, {}, { summaries: [{ id: [id], text: 'a' }, { id: [id], text: 'b' }] })).toEqual([expect.stringContaining(id)])
    expect(def.refine!(game.state, {}, { summaries: [{ id: [id], text: 'a' }] })).toEqual([])
  })
})

describe('不變式 2063：填表另外可以回自己的變更（FormDef.ops）；預設資料', () => {
  it('ops 只能是自己的變更（op 以「功能 id.」開頭）；formChangeProblems 只多收宣告的那幾種', () => {
    const { game } = makeGame()
    const base: FormDef = { id: 'test_ops', owner: 'test', name: '測試', size: 'S', submit: 'submit_test', describe: '測試', fields: () => ({ t: { type: 'text', name: 't', max: 10 } }), input: () => ({ sections: [] }), fallback: () => null }
    expect(() => game.k.forms.define({ ...base, ops: ['npcs.memory.summary'] })).toThrow()
    expect(() => game.k.forms.define({ ...base, ops: ['test.mine'] })).not.toThrow()
    expect(formChangeProblems([{ op: 'npcs.memory.summary', id: 'm1', text: 'x' }])).not.toEqual([])
    expect(formChangeProblems([{ op: 'npcs.memory.summary', id: 'm1', text: 'x' }], ['npcs.memory.summary'])).toEqual([])
    expect(formChangeProblems([{ op: 'ext', key: 'a', value: 1 }], ['npcs.memory.summary'])).toEqual([])
  })

  it('預設資料：tasks/memory_merge.json（role、framework 有字；沒有 recipe）與兩個樣本', () => {
    const t = (PROMPT_DEFAULTS.tasks as Rec[]).find((x) => x.task === MERGE_FORM)!
    expect(t).toBeDefined()
    expect(MERGE_FORM).toMatch(PROMPT_ID_PATTERN)
    expect(t.sections.role.trim()).toBeTruthy()
    expect(t.sections.framework.length).toBeGreaterThan(0)
    expect(t.recipe).toBeUndefined()
    expect(PROMPT_SAMPLES[MERGE_FORM]).toHaveLength(2)
  })
})
