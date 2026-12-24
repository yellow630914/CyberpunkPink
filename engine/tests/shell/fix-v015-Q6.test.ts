// 驗收測試：dev/work/fix-v015.md Q6 第 4、6 條（量測在 dev/reports/perf/walk-step.md）。少複製兩次整份狀態，結果要和以前逐字相同。不變式待編號。
// 6. 存檔時整理日誌的那一份是淺複本：存出來的文字和「整份複製再整理」一樣，現在的狀態（連報告的物件本身）不動，存完再玩不影響存好的。
// 4. 任務的掃描（tick）沒有東西要變時不開工作台（不複製狀態）；有變化時照舊回草稿，傳進去的狀態不動。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import { Game } from '../../src'
import type { GameState, Report } from '../../src'
import { PROMPT_DEFAULTS, RULES_PACK } from '../../data'
import { clone } from '../../src/core/util/clone'
import { allFeatures } from '../../src/features'
import { buildCreationReport, creationLimits } from '../../src/features/creation'
import type { CreationDraft } from '../../src/features/creation'
import { tick } from '../../src/features/quest/run'

type Rec = Record<string, any>
vi.setConfig({ testTimeout: 120_000 })

const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }
const ATTRS = ['body', 'reflex', 'intellect', 'charm', 'resolve', 'tech'] as const
function start(): Game {
  let t = 0
  const g = new Game({
    features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never, strict: true,
    promptDefaults: PROMPT_DEFAULTS, now: () => (t += 10),
  } as never)
  const lim = creationLimits(g.k, g.state)
  const arr = [...lim.attrArray].sort((a, b) => b - a)
  const attrPick = Object.fromEntries(ATTRS.map((a, i) => [a, arr[i] ?? 0]))
  const attrBonus: Rec = {}
  for (let i = 0, free = lim.attrFree; free > 0 && i < 60; i++) {
    const a = ATTRS[i % ATTRS.length]!
    if (attrPick[a]! + (attrBonus[a] ?? 0) + 1 > lim.attrMax) continue
    attrBonus[a] = (attrBonus[a] ?? 0) + 1
    free--
  }
  const favor = (g.k.content.get('origin', 'hive') as Rec | undefined)?.favor?.choose_one?.[0]
  const draft = { name: '露', gender: 'female', age: 24, origin: 'hive', background: '在四號塔長大。', ...(favor ? { originChoice: { favor } } : {}), attrPick, attrBonus, skills: {}, perks: [] } as unknown as CreationDraft
  g.newGame({ seed: 7, setup: (state, k) => buildCreationReport(k, state, draft) })
  return g
}
const act = (g: Game, i: number): Report[] => g.commit({
  kind: 'system', action: 'test.do', location: {}, party: [], timeline: [{ at: 0, text: `第 ${i} 件` }], changes: [{ op: 'time', minutes: 1 }, { op: 'cash', delta: 1 }],
  outcome: { result: 'ok', summary: `做了第 ${i} 件事。` }, narration: { text: `第 ${i} 段。` },
} as never)
/** maps 這一欄被整份讀過幾次（整份複製要列出它的鍵） */
function mapReads(state: GameState): () => number {
  let n = 0
  ;(state as Rec).maps = new Proxy(state.maps as object, { ownKeys: (t) => { n++; return Reflect.ownKeys(t) } })
  return () => n
}

describe('第 6 條：存檔時整理日誌的淺複本', () => {
  type Inner = { savedState: () => GameState; archiveInto: (s: GameState, why: string) => number }
  /** 以前的寫法：整份複製再整理 */
  const slowSave = (g: Game): string => {
    const inner = g as unknown as Inner
    const real = inner.savedState
    inner.savedState = () => { const copy = clone(g.state); return inner.archiveInto(copy, 'save') > 0 ? copy : g.state }
    try { return g.save('manual', '2026-12-24T00:00:00Z') } finally { inner.savedState = real }
  }
  const save = (g: Game): string => g.save('manual', '2026-12-24T00:00:00Z')

  it('每一刻存出來的文字都一樣；現在的狀態與報告的物件本身不動', () => {
    const g = start()
    g.setLogKeep(50)
    let archived = 0
    for (let i = 0; i < 260; i++) {
      act(g, i)
      if (i % 9 !== 0) continue
      const { reports, logArchive } = g.state
      const list = [...reports]
      const live = JSON.stringify(g.state)
      const out = save(g)
      expect(g.state.reports).toBe(reports)
      expect(g.state.logArchive).toBe(logArchive)
      expect(g.state.reports.every((r, k) => r === list[k])).toBe(true)
      expect(JSON.stringify(g.state)).toBe(live)
      expect(out).toBe(slowSave(g))
      if (JSON.parse(out).state.logArchive.entries.length > logArchive.entries.length) archived++
    }
    // 真的走到「存檔的那一份比現在的多整理了一批」
    expect(archived).toBeGreaterThan(0)
  })
  it('存完再玩：存好的那一份讀回來是存的那一刻', () => {
    const g = start()
    g.setLogKeep(50)
    for (let i = 0; i < 140; i++) act(g, i)
    const out = save(g)
    const cash = JSON.parse(out).state.cash
    for (let i = 0; i < 80; i++) act(g, 1000 + i)
    const back = start()
    expect(back.load(out)).toBeNull()
    expect((back.state as Rec).cash).toEqual(cash)
    expect(JSON.stringify(back.state.reports)).not.toContain('做了第 1000 件事')
  })
  it('要整理日誌時不先整份複製狀態：只換掉 reports、logArchive 兩欄', () => {
    const g = start()
    g.setLogKeep(50)
    const more = (): boolean => JSON.parse(save(g)).state.logArchive.entries.length > g.state.logArchive.entries.length
    for (let i = 0; !more() && i < 300; i++) act(g, i)
    const out = (g as unknown as Inner).savedState() as Rec
    expect(Object.keys(out)).toEqual(Object.keys(g.state))
    expect(Object.keys(out).filter((k) => out[k] !== (g.state as Rec)[k]).sort()).toEqual(['logArchive', 'reports'])
  })
})

describe('第 4 條：任務的掃描沒有東西要變就不複製狀態', () => {
  const line = FORMAL.content.quest!.find((q) => q.id === 'cp_yuzu')!
  const ready = (): { g: Game; state: GameState } => {
    const g = start()
    const state = clone(g.state)
    ;(state.ext as Rec).quest = { ...((state.ext as Rec).quest ?? {}), active: { [line.id]: { since: 0, via: 'auto', nodes: {}, picks: {}, clocks: {}, picked: {} } } }
    return { g, state }
  }
  const report = (state: GameState): never => ({ time: { start: { ...state.time }, end: { ...state.time } } }) as never
  const settle = (g: Game, state: GameState): GameState => {
    const drafts = tick(g.k, state, report(state))
    expect(drafts).toHaveLength(1)
    const store = drafts[0]!.changes.filter((c) => c.op === 'ext').at(-1) as Rec
    const next = clone(state); (next.ext as Rec).quest = store.value
    return next
  }

  it('有新的任務點開了：照舊回一份草稿，傳進去的狀態不動', () => {
    const { g, state } = ready()
    const live = JSON.stringify(state)
    const drafts = tick(g.k, state, report(state))
    expect(drafts.map((d) => d.action)).toEqual(['quest.seen'])
    expect(JSON.stringify(state)).toBe(live)
  })
  it('有進行中的線、但什麼都沒變：沒有草稿，也不複製狀態', () => {
    const { g, state } = ready()
    const next = settle(g, state)
    const reads = mapReads(next)
    expect(tick(g.k, next, report(next))).toEqual([])
    expect(reads()).toBe(0)
  })
})
