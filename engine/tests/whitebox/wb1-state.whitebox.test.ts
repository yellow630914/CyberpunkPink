// 白箱第 1 批（dev/work/whitebox-plan.md；dev/reports/whitebox/coverage-0.md）：core/state 沒走到的、玩家碰得到的分支。
// 存檔是玩家拿得到、改得到的檔（匯出、匯入、手改）：讀檔的結構檢查每一條都要回一句話、不當機，讀不進來時現在的狀態不變（不變式第 6 條）。
// 每個測試名稱寫明在測哪一條規格（文件與節）或不變式（dev/invariants.md）。新的不變式寫在 dev/invariants.md（3985～3990）。

import { describe, expect, it } from 'vitest'
import type { GameState, LogArchiveEntry, Report } from '../../src'
import { archiveEntryOf, archiveKeepIds, battleProblems, carryArchive, clone, hullInitProblems, hullPatchProblems, hullStateProblems, liveConditions, logArchiveOf, logArchiveProblems, logUsage, mapPlaceProblems, pendingEntryProblems, validateState } from '../../src'
import { makeActor, makeBattleGame, makeGame, makeState, stateHash } from '../../src/testkit'

const T = (day: number, minute = 0) => ({ day, hour: 8, minute })
/** 一筆合格的封存紀錄。 */
const entry = (o: Partial<LogArchiveEntry> & Record<string, unknown> = {}): LogArchiveEntry => ({ id: 'r1', kind: 'action', time: { start: T(1), end: T(1, 10) }, location: {}, summary: '走了一段路。', ...o } as LogArchiveEntry)
const usage = (n: number) => ({ input: n, output: n, cacheRead: 0, cacheWrite: 0 })
/** 一份合格的報告（封存用）。 */
const report = (id: string, o: Partial<Report> = {}): Report => ({
  id, kind: 'action', action: 'walk', time: { start: T(1), end: T(1, 10) }, location: {}, party: [], timeline: [], changes: [], outcome: { result: 'ok', summary: `第 ${id} 則。` }, ...o,
} as Report)

describe('白箱 讀檔：進行中的戰鬥壞掉的每一種（MIGRATION「敘事、狀態與介面」；不變式第 6 條；不變式 3985）', () => {
  // 真的開打一場，存下來，改壞存檔裡的戰鬥，讀不進來、現在的狀態不變
  const saved = () => {
    const g = makeBattleGame().game
    const file = JSON.parse(g.save()) as { state: GameState }
    return { g, file }
  }
  const firstUnit = (b: Record<string, unknown>) => Object.values(b.units as Record<string, Record<string, unknown>>)[0]!

  const CASES: Array<[string, (b: Record<string, unknown>) => void, RegExp]> = [
    ['cover 少一格', (b) => { (b.cover as Record<string, unknown[]>).ally!.pop() }, /cover 要有雙方各 \d 格/],
    ['少了 steps', (b) => { delete b.steps }, /要有 steps、overlays、nodes、reserve、origin/],
    ['單位不是物件', (b) => { (b.units as Record<string, unknown>)[Object.keys(b.units as object)[0]!] = 'x' }, /id 和鍵不一樣/],
    ['side 寫錯', (b) => { firstUnit(b).side = 'middle' }, /side 只能是/],
    ['slot 超出範圍', (b) => { firstUnit(b).slot = 99 }, /slot 要是 0～/],
    ['行動點是負的', (b) => { firstUnit(b).ap = { now: -1, max: 3 } }, /行動點要是 0 以上的整數/],
    ['生命不是 { now, max }', (b) => { firstUnit(b).hp = { now: 'a', max: 5 } }, /hp 要是 0 以上的整數/],
    ['餘韻層數是小數', (b) => { firstUnit(b).layers = 0.5 }, /餘韻的層數要是 0 以上的整數/],
    ['少了 weapons', (b) => { delete firstUnit(b).weapons }, /要有 weapons、statuses、uses/],
    ['狀態的 stacks 是 0', (b) => { firstUnit(b).statuses = [{ id: 'stun', stacks: 0 }] }, /stacks 要是 1 以上的整數/],
    ['狀態的 turnStart 有別的鍵', (b) => { firstUnit(b).statuses = [{ id: 'stun', turnStart: { mp: 1 } }] }, /turnStart 只收 ap、hp、hpDice、load/],
    ['狀態的 used 是 0', (b) => { firstUnit(b).statuses = [{ id: 'stun', used: 0 }] }, /used 要是 1 以上的整數/],
    ['狀態的 n 是字串', (b) => { firstUnit(b).statuses = [{ id: 'stun', n: { tier: 'a' } }] }, /n 只收 tier、grade、spent/],
    ['狀態的 dose 沒有 load', (b) => { firstUnit(b).statuses = [{ id: 'stun', dose: { tags: ['x'] } }] }, /dose 要是/],
    ['狀態的 dose 多一個鍵', (b) => { firstUnit(b).statuses = [{ id: 'stun', dose: { load: 1, extra: 1 } }] }, /dose 要是/],
    ['puppet 的 control 寫錯', (b) => { firstUnit(b).puppet = { control: 'enemy' } }, /puppet 要是/],
    ['autopilot 的 why 是空字串', (b) => { firstUnit(b).autopilot = { control: 'ai', why: '' } }, /autopilot 要是/],
    ['implants 不是陣列', (b) => { firstUnit(b).implants = 'arm' }, /implants 要是義體的陣列/],
    ['implants 的 contract 不是布林', (b) => { firstUnit(b).implants = [{ kind: 'arm', name: '手臂', contract: 'yes' }] }, /implants\[0\] 要有 kind、name/],
    ['無人機沒有 id', (b) => { b.overlays = [{ side: 'ally', slot: 1 }] }, /overlays：每一台要有 id/],
    ['無人機掛在第 0 格', (b) => { b.overlays = [{ id: 'd1', side: 'ally', slot: 0 }] }, /要掛在某一方的第 1～/],
    ['無人機的操作者不在場', (b) => { b.overlays = [{ id: 'd1', side: 'ally', slot: 1, owner: 'nobody' }] }, /操作者 nobody 不在這場戰鬥裡/],
    ['無人機的 auto 不是布林', (b) => { b.overlays = [{ id: 'd1', side: 'ally', slot: 1, auto: 1 }] }, /auto 要是布林值/],
    ['無人機的 weapon 不是物件', (b) => { b.overlays = [{ id: 'd1', side: 'ally', slot: 1, weapon: 'gun' }] }, /weapon 要是一把武器/],
    ['同一格兩台沒被擊落的無人機', (b) => { b.overlays = [{ id: 'd1', side: 'ally', slot: 1 }, { id: 'd2', side: 'ally', slot: 1 }] }, /和 d1 掛在同一格/],
    ['called 不是陣列', (b) => { b.called = 'x' }, /called 要是單位 id 的陣列/],
    ['called 指到不存在的單位', (b) => { b.called = ['ghost'] }, /called：ghost 不是這場戰鬥的單位/],
    ['called 叫了場上的人', (b) => { b.called = [firstUnit(b).id] }, /要在後方排隊/],
    ['delayed 不是陣列', (b) => { b.delayed = {} }, /delayed 要是/],
    ['delayed 的單位不存在', (b) => { b.delayed = [{ unit: 'ghost', round: 1 }] }, /delayed：ghost 不是這場戰鬥的單位/],
    ['delayed 的成員不是物件', (b) => { b.delayed = ['x'] }, /delayed：x 不是這場戰鬥的單位/],
    ['delayed 重複、round 是 0、prev 指到不存在的人', (b) => { const id = firstUnit(b).id; b.delayed = [{ unit: id, round: 1 }, { unit: id, round: 0, prev: 'ghost' }] }, /重複了[\s\S]*round 要是 1 以上的整數|round 要是 1 以上的整數[\s\S]*重複了/],
    ['order 是空的、還沒分出結果', (b) => { b.order = []; b.turn = 0 }, /order 是空的：沒有人可以行動/],
  ]

  it.each(CASES)('%s：battleProblems 回一句話（不丟例外）、讀檔不收、現在的狀態不變', (_name, mutate, want) => {
    const { g, file } = saved()
    const b = file.state.battle as unknown as Record<string, unknown>
    mutate(b)
    expect(() => battleProblems(b)).not.toThrow()
    expect(battleProblems(b).join('\n')).toMatch(want)
    const before = stateHash(g.state)
    const err = g.load(JSON.stringify(file))
    expect(err).toEqual(expect.any(String))
    expect(stateHash(g.state)).toBe(before)
  })

  it('delayed 的 prev 是 null、沒寫都合法；重複與 prev 指錯各報一句', () => {
    const { file } = saved()
    const b = file.state.battle as unknown as Record<string, unknown>
    const [a, c] = Object.keys(b.units as object)
    b.delayed = [{ unit: a, round: 1, prev: null }, { unit: c, round: 2 }]
    expect(battleProblems(b)).toEqual([])
    b.delayed = [{ unit: a, round: 1 }, { unit: a, round: 1, prev: 'ghost' }]
    const p = battleProblems(b)
    expect(p).toContain(`delayed：${a} 重複了`)
    expect(p).toContain(`delayed：${a} 的 prev 要是這場戰鬥的單位或 null`)
  })

  it('被擊落的無人機不佔格：同一格一台擊落、一台在用，合法', () => {
    const { file } = saved()
    const b = file.state.battle as unknown as Record<string, unknown>
    b.overlays = [{ id: 'd1', side: 'ally', slot: 1, down: true }, { id: 'd2', side: 'ally', slot: 1 }]
    expect(battleProblems(b)).toEqual([])
  })
})

describe('白箱 掛在單位上的機體：掛上、改、存檔三種檢查（dev/adr/0010；M6-core-hull；不變式 3985）', () => {
  const ok = { id: 'h1', name: '外骨骼', hp: { now: 3, max: 5 }, armor: 1, backlash: 0.5 }
  it('合格的三種都是空的；不是物件各回一句', () => {
    expect(hullInitProblems(ok)).toEqual([])
    expect(hullStateProblems({ ...ok, hp: { now: 0, max: 5 } })).toEqual([])
    expect(hullPatchProblems({ stalled: true, turns: 2 })).toEqual([])
    expect(hullInitProblems('x')).toEqual(['機體要是一個物件'])
    expect(hullPatchProblems(null)).toEqual(['要是一個物件'])
    expect(hullStateProblems(3)).toEqual(['要是一個物件'])
  })

  it('每一個欄位寫壞都各報一句（id、名字、護甲、turns、ap、links、tags、weapons、owner、ext）', () => {
    const p = hullInitProblems({ id: '', name: '', hp: { now: 1, max: 1 }, armor: -1, backlash: 0, turns: 0, ap: -1, links: -1, tags: [1], weapons: [{}], owner: 3, ext: [] })
    for (const want of ['要有 id', '要有名字', 'armor（護甲加值）要是 0 以上的整數', 'turns 要是 1 以上的整數', 'ap 要是 0 以上的整數', 'links 要是 0 以上的整數', 'tags 要是字串的陣列', 'weapons 要是武器（有 id）的陣列', 'owner 要是功能的 id', 'ext 要是物件']) expect(p).toContain(want)
  })

  it('改動：turns 是 0、ap 是負的、ext 不是物件、不收的鍵', () => {
    const p = hullPatchProblems({ turns: 0, ap: -2, ext: 'x', hp: 3 })
    expect(p).toContain('turns 要是 1 以上的整數（拿掉就是不再倒數）')
    expect(p).toContain('ap 要是 0 以上的整數')
    expect(p).toContain('ext 要是物件')
    expect(p.some((x) => x.startsWith('不收 hp'))).toBe(true)
  })

  it('掛上時耐久要至少 1；存檔裡的可以是 0', () => {
    expect(hullInitProblems({ ...ok, hp: { now: 0, max: 5 } }).some((x) => x.startsWith('耐久要是'))).toBe(true)
    expect(hullStateProblems({ ...ok, hp: { now: 0, max: 5 } })).toEqual([])
  })
})

describe('白箱 讀檔：日誌的封存壞掉（dev/adr/0034；GAME_DESIGN 第 9 節「日誌的封存」；不變式第 6 條；不變式 3986）', () => {
  it('logArchive 不是物件、entries 不是陣列、用量壞掉：各一句', () => {
    expect(logArchiveProblems(null)).toEqual(['logArchive：要是 { entries, usage }'])
    expect(logArchiveProblems({ entries: {}, usage: usage(0) })).toEqual(['logArchive.entries：要是一個陣列'])
    expect(logArchiveProblems({ entries: [], usage: { input: -1 } })).toEqual(['logArchive.usage：四種用量要是 0 以上的整數'])
  })

  const BAD: Array<[string, unknown, string]> = [
    ['不是物件', 'x', '要是一個物件'],
    ['沒有 id', entry({ id: '' }), '要有 id'],
    ['kind 不是報告的種類', entry({ kind: 'nope' as never }), 'kind 不是報告的種類'],
    ['時間壞掉', entry({ time: { start: T(1), end: 'x' } as never }), 'time 要有合法的 start 與 end'],
    ['location 不是物件', entry({ location: 'bar' as never }), 'location 要是一個物件'],
    ['summary 不是文字', entry({ summary: 3 as never }), 'summary 要是文字'],
    ['action 不是文字', entry({ action: 3 as never }), 'action 要是文字'],
    ['input 不是文字', entry({ input: [] as never }), 'input 要是文字'],
    ['unchecked 不是文字的陣列', entry({ text: 'x', unchecked: [1] as never }), 'unchecked 要是文字的陣列'],
    ['covers 不是報告 id 的陣列', entry({ text: 'x', covers: 'r0' as never }), 'covers 要是報告 id 的陣列'],
    ['thinking 有別的鍵', entry({ thinking: { judge: 'a', plan: 'b' } as never }), 'thinking 只能有 judge、text 兩個字串'],
    ['thinking 不是物件', entry({ thinking: 'x' as never }), 'thinking 只能有 judge、text 兩個字串'],
    ['usage 是負的', entry({ usage: usage(-1) }), 'usage 的四種用量要是 0 以上的整數'],
    ['adult 是 false', entry({ adult: false as never }), 'adult 只能是 true'],
    ['retracted 是 1', entry({ retracted: 1 as never }), 'retracted 只能是 true'],
  ]
  it.each(BAD)('一筆%s：logArchiveProblems 點名第幾筆、哪裡不對', (_n, e, want) => {
    expect(logArchiveProblems({ entries: [entry({ id: 'r0' }), e], usage: usage(0) })).toEqual([`logArchive.entries.1：${want}`])
  })

  it('id 重複報一句；問題最多列 5 條', () => {
    expect(logArchiveProblems({ entries: [entry(), entry()], usage: usage(0) })).toEqual(['logArchive.entries.1：id 重複'])
    expect(logArchiveProblems({ entries: Array.from({ length: 9 }, () => 'x'), usage: null })).toHaveLength(5)
  })

  it('讀檔：封存壞掉的存檔整份不收，現在的狀態不變', () => {
    const g = makeGame().game
    const file = JSON.parse(g.save()) as { state: GameState }
    ;(file.state as unknown as { logArchive: unknown }).logArchive = { entries: [entry({ kind: 'nope' as never })], usage: usage(0) }
    const before = stateHash(g.state)
    expect(g.load(JSON.stringify(file))).toMatch(/kind 不是報告的種類/)
    expect(stateHash(g.state)).toBe(before)
    expect(validateState(file.state).some((x) => x.includes('logArchive.entries.0'))).toBe(true)
  })

  it('logArchiveOf（唯讀版）：不是物件、entries 不是陣列當空的；不合格的筆略過；用量壞掉當 0', () => {
    expect(logArchiveOf({ logArchive: 'x' } as never)).toEqual({ entries: [], usage: usage(0) })
    expect(logArchiveOf({ logArchive: { entries: 'x', usage: 'y' } } as never)).toEqual({ entries: [], usage: usage(0) })
    const got = logArchiveOf({ logArchive: { entries: [entry({ id: 'a' }), 'bad', entry({ id: 'b', kind: 'x' as never })], usage: usage(2) } } as never)
    expect(got.entries.map((e) => e.id)).toEqual(['a'])
    expect(got.usage).toEqual(usage(2))
  })
})

describe('白箱 封存一則報告（archiveEntryOf；dev/adr/0034；不變式 3986）', () => {
  it('只有判定的思考、用量是 0、成人與收回：思考只留有的那一段，用量是 0 不寫，adult、retracted 照抄', () => {
    const e = archiveEntryOf(report('r5', { adult: true, retracted: true, narration: { thinking: { judge: '想了一下' }, usage: usage(0) } } as never))
    expect(e.thinking).toEqual({ judge: '想了一下' })
    expect(e.usage).toBeUndefined()
    expect(e.adult).toBe(true)
    expect(e.retracted).toBe(true)
  })

  it('正文是空字串：不寫 text，unchecked、covers 也不寫（它們跟著正文）', () => {
    const e = archiveEntryOf(report('r5', { narration: { text: '', unchecked: ['太短'], covers: { mode: 'opening', reports: ['r1'] } } } as never))
    expect(e).not.toHaveProperty('text')
    expect(e).not.toHaveProperty('unchecked')
    expect(e).not.toHaveProperty('covers')
    const w = archiveEntryOf(report('r6', { narration: { text: '夜雨。', unchecked: ['太短'], covers: { mode: 'opening', reports: ['r1'] }, thinking: { text: '構思' }, usage: usage(3) } } as never))
    expect(w).toMatchObject({ text: '夜雨。', unchecked: ['太短'], covers: ['r1'], thinking: { text: '構思' }, usage: usage(3) })
  })

  it('摘要不是文字（壞掉的舊報告）寫空字串；空的 input、chain 不寫', () => {
    const e = archiveEntryOf(report('r7', { outcome: { result: 'ok' } as never, input: '', chain: '' }))
    expect(e.summary).toBe('')
    expect(e).not.toHaveProperty('input')
    expect(e).not.toHaveProperty('chain')
  })
})

describe('白箱 整份換狀態時帶著封存（carryArchive；dev/adr/0034；不變式第 2053 條；不變式 3986）', () => {
  const state = (ids: string[], archived: LogArchiveEntry[]): GameState => {
    const s = makeState()
    s.reports = ids.map((id) => report(id))
    s.logArchive = { entries: archived, usage: archived.reduce((u, e) => ({ ...u, input: u.input + (e.usage?.input ?? 0), output: u.output + (e.usage?.output ?? 0) }), usage(0)) }
    return s
  }

  it('回退（undo）：回去的那一刻之後才發生、又已經封存的那一筆拿掉；之前的留著；next 裡已經封存的報告拿掉', () => {
    // current：r1、r2 已經封存，r3 之後還是完整的；r9 是「之後才發生又封存了」的那一筆
    const current = state(['r3', 'r4'], [entry({ id: 'r1', usage: usage(1) }), entry({ id: 'r2', usage: usage(2) }), entry({ id: 'r9', usage: usage(4) })])
    const next = state(['r1', 'r2', 'r3'], [])
    carryArchive(current, next, 'undo')
    expect(next.logArchive!.entries.map((e) => e.id)).toEqual(['r1', 'r2'])
    expect(next.reports.map((r) => r.id)).toEqual(['r3'])
    // 用量：搬進來的兩筆（從 next 的報告拿掉的）加進去；撤銷的那一筆不算
    expect(next.logArchive!.usage.input).toBe(3)
  })

  it('回到快照（rewind）：那一筆標成收回、留著，用量照算；next 自己封存過的那幾筆不重複加', () => {
    const current = state(['r3'], [entry({ id: 'r1', usage: usage(1) }), entry({ id: 'r9', usage: usage(4) })])
    const next = state(['r3'], [entry({ id: 'r1', usage: usage(1) })])
    carryArchive(current, next, 'rewind')
    expect(next.logArchive!.entries).toEqual([entry({ id: 'r1', usage: usage(1) }), { ...entry({ id: 'r9', usage: usage(4) }), retracted: true }])
    expect(next.logArchive!.usage.input).toBe(5)
    expect(logUsage(next).total.input).toBe(5)
  })
})

describe('白箱 不封存的報告（archiveKeepIds；dev/adr/0034「前文會讀的那幾則」；不變式 3986）', () => {
  it('超出保留數的舊報告：被收回的有正文也不留；沒有 action 的算一種（留最新一則）；system 有正文的留給酒館的對話紀錄', () => {
    const s = makeState()
    s.reports = Array.from({ length: 120 }, (_, i) => report(`r${i + 1}`))
    s.reports[0] = report('r1', { retracted: true, narration: { text: '收回的正文。' } } as never)
    s.reports[1] = report('r2', { action: undefined })
    s.reports[2] = report('r3', { kind: 'system', narration: { text: '系統的正文。' } } as never)
    const ids = archiveKeepIds(s, 50)
    const want = ['r2', 'r3', ...Array.from({ length: 50 }, (_, i) => `r${71 + i}`)]
    expect([...ids].sort()).toEqual(want.sort())
    // 進行中的戰鬥的每一步都留
    s.battle = { steps: ['r5'] } as never
    expect(archiveKeepIds(s, 50).has('r5')).toBe(true)
  })
})

describe('白箱 讀檔：角色身上的狀況寫壞了（liveConditions；DOWNTIME 2.x 狀況；不變式第 6 條）', () => {
  it('沒有這個人、conditions 不是陣列：空的；不是物件、沒有 id、同一個 id 第二筆、過期的、until 不是數字的：略過', () => {
    const s = makeState()
    expect(liveConditions(s, 'nobody', 0)).toEqual([])
    s.actors.pc!.conditions = 'x' as never
    expect(liveConditions(s, 'pc', 0)).toEqual([])
    s.actors.pc!.conditions = ['x', { id: 3 }, { id: 'a', until: 50, by: 'f', note: '忙' }, { id: 'a' }, { id: 'b', until: 5 }, { id: 'c', until: '9' }, { id: 'd' }] as never
    expect(liveConditions(s, 'pc', 10)).toEqual([{ id: 'a', until: 50, by: 'f', note: '忙' }, { id: 'd' }])
  })
})

describe('白箱 待處理的事一列的格式（pendingEntryProblems；dev/adr/0084 待處理）', () => {
  it('ref、who 是空字串、blocking 不是布林、due 是小數：各一句', () => {
    expect(pendingEntryProblems({ id: 'a', kind: 'bill', title: '房租', ref: ' ', who: '', blocking: 1, due: 1.5 })).toEqual([
      'ref 要是文字', 'who 要是文字（人或中間人的 id）', 'blocking 要是布林', 'due 要是整數（總分鐘）或 null',
    ])
    expect(pendingEntryProblems({ id: 'a', kind: 'bill', title: '房租', due: null })).toEqual([])
  })
})

describe('白箱 地圖實例的地點（mapPlaceProblems；M6-sites-core；dev/adr/0021 W96）', () => {
  it('不是物件一句；sheets 重複、不是這份地圖的圖各一句', () => {
    expect(mapPlaceProblems('x')).toEqual(['place 要是 { where, id, sheets }'])
    expect(mapPlaceProblems({ where: 'site', id: 's', sheets: ['a', 'a', 'z'] }, ['a', 'b'])).toEqual(['place.sheets 不能重複', 'place.sheets 的 z 不是這份地圖的圖'])
  })
})

describe('白箱 make 的角色骨架帶得進存檔（validateState；不變式第 6 條）', () => {
  it('工廠做的角色、clone 之後照樣合格（測試的前提）', () => {
    const s = makeState()
    s.actors.x = makeActor({ id: 'x', name: '阿凜' })
    expect(validateState(clone(s))).toEqual([])
  })
})
