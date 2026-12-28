// v0.1.8 R1 第 1 項（dev/adr/0148）：寫正文的當時留在內海外面的隊友記在報告上（ReportNarration.outside），重寫照它，不照重寫那一刻的狀態算。
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import { PROMPT_DEFAULTS, RULES_PACK } from '../../data'
import { clone } from '../../src'
import type { Change, Report } from '../../src'
import { allFeatures } from '../../src/features'
import { diveOptions, enter, exit } from '../../src/features/dive'
import { sectionOf } from '../../src/shell/ai/fakeProvider'
import { openingInputOf } from '../../src/shell/opening'
import { makeActor, makeGame } from '../../src/testkit'

type Rec = Record<string, any>
vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 })
const C = (JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }).content
const CONTENT = [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: C }] as never
const BRIDGE = { sensitivity: 30, tolerance: 30, craving: 30, docility: 30 }
const STATS = { body: 14, reflex: 14, intellect: 14, resolve: 14, charm: 14, tech: 14 }

/** 主角與梅有橋、奈奈沒有橋，站在潛艙店裡。 */
function world(mates = true) {
  const t = makeGame({
    seed: 5, features: allFeatures(), content: CONTENT, promptDefaults: PROMPT_DEFAULTS, fake: {} as never,
    pc: { attrs: STATS as never, ext: { bridge: BRIDGE } } as never,
    actors: [['nana', '奈奈', null], ['mei', '梅', BRIDGE]].map(([id, name, bridge]) => makeActor({ id: id as string, name: name as string, role: 'companion', attrs: STATS as never, ext: { bridge } })),
  })
  const g = t.game
  g.commit({ kind: 'event', action: 'event.r1', location: clone(g.state.location), party: [], timeline: [], changes: [{ op: 'cash', delta: 100000 }] as Change[], outcome: { result: 'ok', summary: '測試' } })
  g.state.party = mates ? [g.state.pc!, 'nana', 'mei'] : [g.state.pc!]
  const types = C.facility_type!.filter((x) => ((x.functions ?? []) as string[]).includes('dive')).map((x) => x.id as string)
  for (const b of C.block!) for (const [marker, f] of Object.entries((b.facilities ?? {}) as Record<string, Rec>)) {
    if (!types.includes(f.type as string)) continue
    g.state.location = { district: b.district, block: b.id, facility: marker } as never
    if (diveOptions(g.k, g.state).ok) return { ...t, g }
  }
  throw new Error('找不到能潛入的潛艙店')
}
type W = ReturnType<typeof world>
async function step(w: W, make: typeof enter): Promise<Report> {
  const r = await w.g.commitNarrated(make(w.g.k, w.g.state), { mode: 'new' })
  expect(r.status, r.reason).toBe('applied')
  await w.g.textIdle()
  return w.g.state.reports.find((x) => x.id === r.reports[0]!.id)!
}
/** 在現實走一步寫正文（一般的草稿）。 */
async function street(w: W): Promise<Report> {
  const r = await w.g.commitNarrated({ kind: 'event', action: 'event.r1_street', location: clone(w.g.state.location), party: [...w.g.state.party], timeline: [], changes: [], outcome: { result: 'ok', summary: '你們在潛艙店門口站了一會。' } } as never, { mode: 'new' })
  expect(r.status, r.reason).toBe('applied')
  await w.g.textIdle()
  return w.g.state.reports.find((x) => x.id === r.reports[0]!.id)!
}
/** 重寫那一份，回傳請求的隊伍那一行。 */
async function rewrite(w: W, id: string): Promise<string> {
  w.fake!.requests.length = 0
  expect(w.g.rewriteText(id)).toBeNull()
  await w.g.textIdle()
  const row = sectionOf(w.fake!.requestsFor('narrate')[0]!, 'here')!.split('\n').find((x) => x.startsWith('隊伍：'))
  return row ?? ''
}
/** 換成讀檔之後的樣子：記憶體裡的任務鏈沒了，重寫照報告重組。 */
const reload = (w: W): void => { expect(w.g.load(w.g.save('manual', 'r1'))).toBeNull() }
const SPLIT = '隊伍：梅（跟著你一起行動）；奈奈沒有橋，留在內海外面'
const TOGETHER = '隊伍：奈奈、梅（跟著你一起行動）'

describe('不變式 5072：寫正文時留在內海外面的隊友記在報告上，重寫照它', () => {
  it('潛入、登出那兩份：回到街上之後重寫，奈奈照樣寫成留在外面', async () => {
    const w = world()
    const dive = await step(w, enter)
    const out = await step(w, exit)
    expect(dive.narration?.outside).toEqual(['nana'])
    expect(out.narration?.outside).toEqual(['nana'])
    reload(w)
    for (const r of [dive, out]) {
      expect(await rewrite(w, r.id), r.action).toBe(SPLIT)
      // 重寫完名單還在，再重寫一次也一樣
      expect(w.g.state.reports.find((x) => x.id === r.id)!.narration?.outside).toEqual(['nana'])
    }
  })

  it('街上那一份記空的：進了內海再重寫，奈奈照樣跟著；沒有這一格的舊存檔照現在的狀態算', async () => {
    const w = world()
    const r = await street(w)
    expect(r.narration?.outside).toEqual([])
    await step(w, enter)
    reload(w)
    expect(await rewrite(w, r.id)).toBe(TOGETHER)
    const old = JSON.parse(w.g.save('manual', 'r1')) as Rec
    for (const x of (old.state as Rec).reports as Rec[]) if (x.narration) delete x.narration.outside
    expect(w.g.load(JSON.stringify(old))).toBeNull()
    expect(await rewrite(w, r.id)).toBe(SPLIT)
  })

  it('自由行動：在內海裡做的，登出之後重寫照當時的名單', async () => {
    const w = world()
    await step(w, enter)
    const r = await w.g.act({ kind: 'beg', text: '跟路過的人討一點零錢。' } as never)
    await w.g.textIdle()
    const id = r.reports[0]!.id
    expect(w.g.state.reports.find((x) => x.id === id)!.narration?.outside).toEqual(['nana'])
    await step(w, exit)
    reload(w)
    expect(await rewrite(w, id)).toBe(SPLIT)
  })

  it('沒有隊友、AI 關著、寫正文關著：報告沒有這一格', async () => {
    const alone = world(false)
    expect((await step(alone, enter)).narration).not.toHaveProperty('outside')
    for (const off of [{ ai: false }, { narrate: false }]) {
      const w = world()
      w.g.setAiSettings(off as never)
      expect(Object.keys((await step(w, enter)).narration ?? {}), JSON.stringify(off)).not.toContain('outside')
    }
  })

  it('開場白寫的都在現實：在內海裡重寫也不把隊友寫成留在外面', async () => {
    const w = world()
    const covered = w.g.state.reports.slice(0, 1)
    await step(w, enter)
    expect(openingInputOf(w.g.k, w.g.state, covered as never).outside).toEqual([])
  })
})
