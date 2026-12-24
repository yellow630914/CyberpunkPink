// 驗收測試：dev/work/fix-v014.md P6（量測在 dev/reports/perf/walk-step.md）。走一格的三處重複計算，結果要和以前逐字相同。不變式待編號。
// 1. Game.textInfo／textMissing 用索引（一份 reports、chains 陣列只建一次）：每一刻、每一則都和「從頭找一遍」的舊算法一樣——
//    開場白寫作中、寫完、重寫中、停掉、續寫、寫失敗、出門、回退、重試、收進封存、讀檔、開新局、AI 設定改變。
// 2. mediaView 不為每一則紀錄重讀全部紀錄、重算隊伍：每一列和單獨問（convertBlock、qualityParts、recutReady）一樣，問的次數不隨則數變多。
// 3. kitAfterJoin：沒有人加入的報告不碰狀態。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import { Game } from '../../src'
import type { Change, Report, TextInfo } from '../../src'
import { PROMPT_DEFAULTS, RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { buildCreationReport, creationLimits } from '../../src/features/creation'
import type { CreationDraft } from '../../src/features/creation'
import { kitAfterJoin } from '../../src/features/gear/kit'
import { exitDraft } from '../../src/features/home'
import { convertBlock } from '../../src/features/media/chain'
import { recutReady } from '../../src/features/media/cut'
import { qualityParts, readMedia } from '../../src/features/media/model'
import { mediaView } from '../../src/features/media/view'
import { acceptIntro } from '../../src/features/quest'
import type { FakeProviderOpts } from '../../src/shell/ai/fakeProvider'
import { FakeProvider } from '../../src/shell/ai/fakeProvider'
import { TEXT_PHASE_TASKS } from '../../src/shell/ai/chain'

type Rec = Record<string, any>
vi.setConfig({ testTimeout: 120_000 })

const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }
const ATTRS = ['body', 'reflex', 'intellect', 'charm', 'resolve', 'tech'] as const
function draftFor(g: Game): CreationDraft {
  const lim = creationLimits(g.k, g.state)
  const arr = [...lim.attrArray].sort((a, b) => b - a)
  const attrPick: CreationDraft['attrPick'] = {}
  ATTRS.forEach((a, i) => { attrPick[a] = arr[i] ?? 0 })
  const attrBonus: CreationDraft['attrBonus'] = {}
  let free = lim.attrFree
  for (let i = 0; free > 0 && i < 60; i++) {
    const a = ATTRS[i % ATTRS.length]!
    if ((attrPick[a] ?? 0) + (attrBonus[a] ?? 0) + 1 > lim.attrMax) continue
    attrBonus[a] = (attrBonus[a] ?? 0) + 1
    free--
  }
  const favor = (g.k.content.get('origin', 'hive') as { favor?: { choose_one?: string[] } } | undefined)?.favor?.choose_one?.[0]
  return { name: '露', gender: 'female', age: 24, origin: 'hive', background: '在四號塔長大。', ...(favor ? { originChoice: { favor } } : {}), attrPick, attrBonus, skills: {}, perks: [] } as CreationDraft
}
const start = (g: Game, seed: number): void => void g.newGame({ seed, setup: (state, k) => buildCreationReport(k, state, draftFor(g)) })
function formalGame(seed: number, o: { ai?: Rec; fake?: FakeProviderOpts } = {}): Game {
  let tick = 0
  const g = new Game({
    features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never, strict: true,
    ai: o.ai ?? { ai: 1 }, fakeProvider: new FakeProvider(o.fake ?? {}), promptDefaults: PROMPT_DEFAULTS, now: () => (tick += 10), idleTimeoutMs: 200,
  } as never)
  start(g, seed)
  return g
}

// ---- 舊算法（P6 之前的 textMissing、merged、coveredBy，一字不改的意思）：每一次都從頭找 ----
const writingNow = (g: Game, id: string): boolean => (g as unknown as { live: Map<string, Rec> }).live.get(id)?.view.status === 'writing'
function slowMissing(g: Game, key: string): boolean {
  const report = g.state.reports.find((r) => r.id === key)
  if (!report || report.retracted || report.narration?.text) return false
  const live = (g as unknown as { live: Map<string, Rec> }).live.get(key)
  if (live && live.view.status !== 'done') return true
  if (report.narration?.covers) return true
  if (!report.chain) return false
  const steps = ((g.state.chains.find((c) => c.id === report.chain)?.detail as Rec | undefined)?.steps ?? []) as Rec[]
  return steps.some((st) => st.kind === 'ai' && TEXT_PHASE_TASKS.includes(st.task ?? '') && ['waiting', 'running', 'failed'].includes(st.status))
}
function slowCoveredBy(g: Game, id: string): string | undefined {
  for (const r of g.state.reports) {
    if (r.retracted || !r.narration?.covers?.reports.includes(id)) continue
    if (r.narration.text || writingNow(g, r.id)) return r.id
  }
  return undefined
}
function slowMerged(g: Game, r: Report): boolean {
  if (r.narration?.text || writingNow(g, r.id) || slowMissing(g, r.id)) return false
  const at = r.chain ? g.state.chains.findIndex((c) => c.id === r.chain) : -1
  return at < 0 || g.state.chains.slice(0, at).some((c) => c.floor === g.state.chains[at]!.floor)
}
/** 每一則都對一遍；回傳看到的狀態與併進去的則數，讓呼叫的人確認真的走到了那一種。 */
function same(g: Game, when: string): { status: Set<string>; covered: number } {
  const status = new Set<string>()
  let covered = 0
  for (const r of g.state.reports) {
    const i = g.textInfo(r.id) as TextInfo
    const at = `${when} ${r.id} ${r.action}`
    expect(g.textMissing(r.id), at).toBe(slowMissing(g, r.id))
    expect({ merged: i.merged, coveredBy: i.coveredBy }, at).toEqual({ merged: slowMerged(g, r), coveredBy: slowCoveredBy(g, r.id) })
    expect('coveredBy' in i, at).toBe(slowCoveredBy(g, r.id) !== undefined)
    status.add(i.status)
    if (i.coveredBy) covered++
  }
  expect(g.textInfo('沒有這一份')).toBeNull()
  expect(g.textMissing('沒有這一份')).toBe(false)
  return { status, covered }
}
const gate = (): { hold: Promise<void>; open: () => void } => { let open!: () => void; const hold = new Promise<void>((r) => { open = r }); return { hold, open } }

describe('P6-2 正文的狀態與開場白：用索引問和從頭找一樣', () => {
  it('開場白寫作中 → 寫完 → 重寫中 → 停掉 → 再重寫 → 續寫 → 出門、接任務 → 回退 → 開新局', async () => {
    const a = gate(), b = gate()
    const g = formalGame(3, { fake: { byTask: { narrate: [{ text: '開場第一版。', hold: a.hold }, { text: '開場第二版。', hold: b.hold }, { text: '開場第三版。' }] } } })
    const anchor = g.state.reports.find((r) => r.action === 'creation.commit')!.id
    const n = g.state.reports.find((r) => r.id === anchor)!.narration!.covers!.reports.length
    expect(n).toBeGreaterThan(0)
    expect(same(g, '寫作中')).toMatchObject({ covered: n })
    expect(g.textInfo(anchor)?.status).toBe('writing')
    a.open()
    await g.textIdle()
    expect(g.textInfo(anchor)?.status).toBe('written')
    expect(same(g, '寫完').covered).toBe(n)
    expect(g.rewriteText(anchor)).toBeNull()
    same(g, '重寫中')
    g.stopText(anchor)
    same(g, '停掉')
    b.open()
    await g.textIdle()
    same(g, '停掉之後')
    expect(g.rewriteText(anchor)).toBeNull()
    await g.textIdle()
    expect(same(g, '再重寫').covered).toBe(n)
    expect((await g.moreText(anchor, { mode: 'continue' })).status).toBe('applied')
    expect(same(g, '續寫').covered).toBe(n)
    for (const [when, draft] of [['出門', exitDraft], ['接任務', acceptIntro]] as const) {
      const p = g.commitNarrated(draft(g.k, g.state), { mode: 'new' })
      same(g, `${when}（判定中）`)
      expect((await p).status).toBe('applied')
      same(g, `${when}（套用了）`)
      await g.textIdle()
      expect(same(g, when).status.has('written')).toBe(true)
    }
    const len = g.state.reports.length
    expect(g.undoSteps(1)).toBe(true)
    expect(g.state.reports.length).toBeLessThan(len)
    same(g, '回退')
    expect((await g.commitNarrated(acceptIntro(g.k, g.state), { mode: 'new' })).status).toBe('applied')
    same(g, '重做')
    await g.textIdle()
    same(g, '重做寫完')
    // 回退之後做另一件事：則數與 id 都和回退前一樣，內容不同，不能用到舊的索引
    const other = (text?: string) => g.commit({ kind: 'system', action: 'test.other', location: {}, party: [], timeline: [], changes: [], outcome: { result: 'ok', summary: '另一件事。' }, ...(text ? { narration: { text } } : {}) }, { turn: false })[0]!.id
    const first = other('寫好的一段。')
    const n1 = g.state.reports.length
    expect(g.textInfo(first)?.status).toBe('written')
    expect(g.undoSteps(1)).toBe(true)
    expect(other()).toBe(first)
    expect(g.state.reports.length).toBe(n1)
    expect(g.textInfo(first)?.status).toBe('none')
    same(g, '回退後換一件')
    g.setAiSettings({ ai: 0 })
    same(g, 'AI 關掉')
    start(g, 5)
    expect(same(g, 'AI 關著開新局').covered).toBe(0)
    g.setAiSettings({ ai: 1 })
    start(g, 6)
    expect(same(g, 'AI 開著開新局').covered).toBeGreaterThan(0)
    await g.textIdle()
    same(g, '新局寫完')
  })

  it('寫失敗、讀檔（寫到一半存的、收進封存的）', async () => {
    const a = gate()
    const g = formalGame(3, { fake: { byTask: { narrate: [{ text: '寫到一半的開場。', hold: a.hold }, { error: { kind: 'auth' } }] } } })
    const half = g.save('manual', 't')
    a.open()
    await g.textIdle()
    same(g, '寫完')
    const full = g.save('manual', 't')
    expect(g.load(half)).toBeNull()
    expect(same(g, '讀寫到一半的')).toMatchObject({ covered: 0 })
    const anchor = g.state.reports.find((r) => r.narration?.covers)!.id
    expect(g.textInfo(anchor)?.status).toBe('missing')
    expect(g.rewriteText(anchor)).toBeNull()
    await g.textIdle()
    expect(g.textInfo(anchor)?.status).toBe('missing')
    same(g, '重寫失敗')
    expect(g.load(full)).toBeNull()
    expect(same(g, '讀寫完的').covered).toBeGreaterThan(0)
    // 收進封存：多出很多份之後存檔、讀回來，舊的不在完整的紀錄裡
    for (let i = 0; i < 320; i++) g.commit({ kind: 'system', action: 'test.many', location: {}, party: [], timeline: [], changes: [], outcome: { result: 'ok', summary: `第 ${i} 件` } }, { turn: false, attach: true })
    same(g, '很多份')
    const before = g.state.reports.map((r) => r.id)
    expect(g.load(g.save('manual', 't'))).toBeNull()
    const gone = before.filter((id) => !g.state.reports.some((r) => r.id === id))
    expect(gone.length).toBeGreaterThan(0)
    for (const id of gone) expect(g.textInfo(id), id).toBeNull()
    same(g, '封存之後')
  })

  it('一份狀態只建一次索引：每一則各問一遍，走訪紀錄的次數不隨則數變多', () => {
    const g = formalGame(3, { ai: { ai: 0 } })
    const walks = (): number => {
      let n = 0
      const list = g.state.reports
      const seen = new Proxy(list, { get: (t, p, x) => { if (p === Symbol.iterator || p === 'find' || p === 'findIndex' || p === 'filter') n++; return Reflect.get(t, p, x) as unknown } })
      g.state.reports = seen
      for (const r of list) { g.textInfo(r.id); g.textMissing(r.id) }
      g.state.reports = list
      return n
    }
    const few = walks()
    for (let i = 0; i < 30; i++) g.commit({ kind: 'system', action: 'test.many', location: {}, party: [], timeline: [], changes: [], outcome: { result: 'ok', summary: `第 ${i} 件` } }, { turn: false, attach: true })
    expect(few).toBe(1)
    expect(walks()).toBe(1)
  })
})

describe('P6-1 mediaView：紀錄不重讀、隊伍那一段只算一次', () => {
  const record = (i: number, extra: Rec = {}): Change => ({ op: 'media.add', record: { at: 10 + i, source: { kind: 'battle', ref: `b${i}` }, label: `第 ${i} 場`, by: i % 3 === 0 ? null : 'pc', grade: 1 + (i % 5), type: 'battle', involves: { factions: [], people: [] }, marks: i % 2 ? ['crit'] : ['hq', 'lost'], exclusive: true, ...(i % 3 === 0 ? { miss: 'none' } : {}), ...extra } }) as never
  const add = (g: Game, from: number, to: number): void => { for (let i = from; i < to; i++) g.commit({ kind: 'system', action: 'test.rec', location: {}, party: [], timeline: [], changes: [record(i)], outcome: { result: 'ok', summary: '記一則。' } }, { turn: false, attach: true }) }

  it('每一列和單獨問的一樣（轉得了、轉不了都有）', () => {
    const g = formalGame(3, { ai: { ai: 0 } })
    add(g, 1, 13)
    const v = mediaView(g.k, g.state)
    const m = readMedia(g.state)
    expect(v.records.length).toBe(Object.keys(m.records).length)
    for (const row of v.records) {
      const why = convertBlock(g.k, g.state, row.id)
      const q = why === null ? qualityParts(g.k, g.state, m.records[row.id]!) : null
      expect({ can: row.can, why: row.why, quality: row.quality, cap: row.cap }).toEqual({ can: why === null, why, quality: q?.value ?? null, cap: q?.cap ?? null })
    }
    expect(v.records.some((r) => r.can)).toBe(true)
    expect(v.records.some((r) => !r.can)).toBe(true)
    for (const c of v.clips) expect(c.recut_why).toBe(recutReady(g.k, g.state, c.ref))
    expect(convertBlock(g.k, g.state, 'rc999')).toBe('沒有這則紀錄。')
  })

  it('讀紀錄與算檢定修正的次數不隨則數變多；回傳的是新物件，改它不動狀態也不影響下一次', () => {
    const g = formalGame(3, { ai: { ai: 0 } })
    const cost = (): [number, number] => {
      let reads = 0
      const ext = new Proxy(g.state.ext, { get: (t, p, x) => { if (p === 'media') reads++; return Reflect.get(t, p, x) as unknown } })
      const state = new Proxy(g.state, { get: (t, p, x) => (p === 'ext' ? ext : Reflect.get(t, p, x) as unknown) })
      const mods = vi.spyOn(g.k.stats, 'checkModifiers')
      mediaView(g.k, state)
      const n = mods.mock.calls.length
      mods.mockRestore()
      return [reads, n]
    }
    add(g, 1, 4)
    const few = cost()
    add(g, 4, 30)
    expect(cost()).toEqual(few)
    expect(few[0]).toBeGreaterThan(0)
    expect(few[1]).toBeGreaterThan(0)
    const state = JSON.stringify(g.state)
    const a = mediaView(g.k, g.state)
    const text = JSON.stringify(a)
    a.records[0]!.marks.push('adult')
    a.records[0]!.pov.kind = 'drone'
    expect(JSON.stringify(g.state)).toBe(state)
    expect(JSON.stringify(mediaView(g.k, g.state))).toBe(text)
  })
})

describe('P6-3 kitAfterJoin：先看有沒有人加入', () => {
  const untouchable = new Proxy({}, { get: (_t, p) => { throw new Error(`讀了狀態：${String(p)}`) }, ownKeys: () => { throw new Error('複製了狀態') } }) as never
  it('沒有 roster.join：回 undefined，狀態一眼都不看', () => {
    expect(kitAfterJoin(untouchable, untouchable, [])).toBeUndefined()
    expect(kitAfterJoin(untouchable, untouchable, [{ op: 'time', minutes: 1 }, { op: 'flag', key: 'x', value: true }] as never)).toBeUndefined()
  })
  it('有人加入：照舊看狀態（加入的那一份混在別的變更中間也找得到）', () => {
    expect(() => kitAfterJoin(untouchable, untouchable, [{ op: 'flag', key: 'x', value: true }, { op: 'roster.join', who: 'npc_ray' }] as never)).toThrow()
  })
})
