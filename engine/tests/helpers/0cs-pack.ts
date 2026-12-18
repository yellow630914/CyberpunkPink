// 0cs 七張工單「整張的驗收」共用的輔助（不是測試檔）：讀正式包開一局（packGame 照 tests/features/0cl-sea-gaps.test.ts 的寫法）。
// 讀的包：環境變數 CPP_0CS_PACK（重建正式包之前指到暫存包）；沒給就是 engine/packs/base/pack.json。
// 搬進主套件時：這一份搬到 tests/helpers/0cs-pack.ts，各份 *.pack.test.ts 的 import 跟著改成 '../helpers/0cs-pack'。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { Game } from '../../src'
import type { Change, Effect, Report, ReportDraft } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { buildCreationReport, creationLimits } from '../../src/features/creation'
import type { CreationDraft } from '../../src/features/creation'
import { chooseOption, eventView } from '../../src/features/director'
import { freezeTree } from './freeze'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Rec = Record<string, any>

export const PACK_PATH = process.env.CPP_0CS_PACK ?? fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url))

let cached: Record<string, Rec[]> | null = null
/**
 * 正式包的內容（第一次用到才讀；4.7MB）。主套件不隔離（0kt；dev/test-harness.md 第 8.3 節）：同一個 worker 的各個測試檔共用這一份，所以整棵凍結，
 * 要改先複製（structuredClone）。
 */
export function packContent(): Record<string, Rec[]> {
  if (!cached) cached = freezeTree((JSON.parse(readFileSync(PACK_PATH, 'utf8')) as { content: Record<string, Rec[]> }).content)
  return cached
}
export const listOf = (kind: string): Rec[] => packContent()[kind] ?? []
export const byId = (kind: string): Map<string, Rec> => new Map(listOf(kind).map((e) => [e.id as string, e]))

/** 一份結構裡的每一個物件（深度優先）。 */
export function* nodes(v: unknown): Generator<Rec> {
  if (Array.isArray(v)) for (const x of v) yield* nodes(x)
  else if (v && typeof v === 'object') {
    yield v as Rec
    for (const x of Object.values(v)) yield* nodes(x)
  }
}

const ATTRS = ['body', 'reflex', 'intellect', 'charm', 'resolve', 'tech'] as const

/** 建角的草稿：蜂巢出身、屬性照上限配、不選技能與特質；lifepath 給了就照它選（表 → 條目 id）。 */
export function draftFor(g: Game, o: { lifepath?: CreationDraft['lifepath']; origin?: string } = {}): CreationDraft {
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
  const origin = o.origin ?? 'hive'
  const favor = (g.k.content.get('origin', origin) as { favor?: { choose_one?: string[] } } | undefined)?.favor?.choose_one?.[0]
  return {
    name: '露', gender: 'female', age: 24, origin, ...(favor ? { originChoice: { favor } } : {}), attrPick, attrBonus, skills: {}, perks: [],
    ...(o.lifepath ? { lifepath: o.lifepath } : {}),
  } as CreationDraft
}

/** 正式包開一局：建角、把開場的事件用第一個選得了的選項走完。 */
export function packGame(seed: number, o: { lifepath?: CreationDraft['lifepath']; rules?: Record<string, unknown> } = {}): Game {
  const g = new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: packContent() }] as never, strict: true, ai: { ai: 0 } } as never)
  g.newGame({ seed, ...(o.rules ? { rules: o.rules as never } : {}), setup: (state, k) => buildCreationReport(k, state, draftFor(g, { lifepath: o.lifepath })) })
  closeEvents(g)
  return g
}

/** 開著的事件用第一個選得了的選項走完（最多 20 步）。 */
export function closeEvents(g: Game): void {
  for (let i = 0; i < 20 && eventView(g.k, g.state); i++) {
    const opt = eventView(g.k, g.state)!.options.find((x) => !x.locked)
    if (!opt) break
    g.commit(chooseOption(g.k, g.state, opt.id))
  }
}

/** 一份測試用的提交（system；不算回合）。 */
export const commitChanges = (g: Game, changes: Change[], action = 'test.setup'): Report[] =>
  g.commit({ kind: 'system', action, location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試用的提交。' } } satisfies ReportDraft)

export const setFlag = (g: Game, key: string, value: boolean = true): Report[] => commitChanges(g, [{ op: 'flag', key, value } as Change])

/** 用內建的身分套效果（和事件選項、任務點的效果同一條路），有錯丟錯；回傳提交的報告。 */
export function applyEffects(g: Game, effects: Effect[], action = 'test.effects'): Report[] {
  const r = g.k.effects.resolve(effects, { state: g.state, stats: g.k.stats, rules: g.state.rules, source: 'builtin' } as never)
  if (r.errors.length) throw new Error(`效果套不上：${r.errors.join('；')}`)
  return g.commit({ kind: 'event', action, location: { ...g.state.location }, party: [], timeline: [], changes: r.changes, outcome: { result: 'ok', summary: '測試用的效果。' } } satisfies ReportDraft)
}

/** 讓時間過 minutes 分鐘（一份 test.wait 的行動報告；和 testkit 的 passTime 一樣）；前後開著的事件用第一個選得了的選項走完。 */
export function pass(g: Game, minutes: number): Report[] {
  closeEvents(g)
  const out = g.commit({ kind: 'action', action: 'test.wait', location: { ...g.state.location }, party: [], timeline: [], changes: [{ op: 'time', minutes }], outcome: { result: 'ok', summary: '時間過去了。' } } satisfies ReportDraft)
  closeEvents(g)
  return out
}

/** 一天一天過（每次一天，免得一次跨太多天被補跑的上限截掉）。 */
export function passDays(g: Game, days: number, each?: (g: Game) => void): void {
  for (let i = 0; i < days; i++) {
    pass(g, 1440)
    each?.(g)
  }
}

/** 條件現在成不成立（核心的條件登錄表）。 */
export const holds = (g: Game, cond: unknown): boolean =>
  g.k.conditions.test(cond as never, { state: g.state, stats: g.k.stats, timeRules: g.k.timeRules, actor: g.state.pc ?? '' } as never)
