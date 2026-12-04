// L6 功能 netrun：沉溺區（net_region.pressure 是 'sink'：深海、永晝園；M6-netrun-sink）。
// 規格：CYBERSPACE 8.1 節「壓力條的種類」「沉溺條怎麼漲」、8.9 節「沉溺怎麼漲」；DATA 第 10 節「區的規則表的壓力欄位」；CORE_RULES 4.3 節；dev/adr/0021 第十節、W56～W58。
//
// 沉溺是每個人自己一條（角色的 sink），這一區不開追蹤度量表，只在這幾個時候對「每個人」寫一筆沉溺的增量（走核心的 sinkUpChanges，所以調校的 sink_resist 照算）：
//   進區（enter，一次）、每進一層（layer；從 deep_from 層起 layer_deep）、探索回合每累計 step.every 個加 step.add（整趟累計，休息點的時間不算）、
//   每場戰鬥結束（battle；戰鬥結束時還在場上與倒下的每一位）、拔線失敗（unplug.fail）。
//   戰鬥裡的快感傷害與倒下 +2 是核心的戰鬥結算：這裡只回答 sink.before（mult、cap），倒下的 +2 核心的 writeBack 已經寫了，這一區不再寫第二次。
// 每一項各自夾在 hit_cap（單一來源對同一個人一次最多加多少）。一筆一句結果句：「沉溺 +3（進到第二層）。」。
// 拔線（unplug.ts）與每層開始的 lock 檢定（這裡）：沉溺 ≥ lock.at 的人過 lock.basic 的檢定，失敗這一層他不能主動拔線（他自己不想走）。

import type { ActorId, Change, GameState, Kernel, TimelineBeat } from '../../core'
import { sinkUpChanges } from '../../core'
import { checkBeat, passed, rollPicked, skillAttr } from './checks'
import { runRegion } from './common'
import type { NetRegion, NetRun, SinkRule, SinkRun } from './model'
import type { Out, Work } from './rounds'
import { layerLabel, partyOf, setupOf } from './start'

/** 這一區的沉溺數字（不是沉溺區是 null）。 */
export const sinkRuleOf = (region: Pick<NetRegion, 'pressure' | 'sink'>): SinkRule | null => (region.pressure === 'sink' && region.sink ? region.sink : null)

/** 這一趟的沉溺數字（不是沉溺區是 null）。 */
export const runSinkRule = (k: Pick<Kernel, 'content'>, run: NetRun): SinkRule | null => sinkRuleOf(runRegion(k, run))

/** 這一趟沉溺的帳（沒有就是空的一份）。 */
export const sinkRunOf = (run: Pick<NetRun, 'sink'>): SinkRun => ({
  steps: run.sink?.steps ?? 0, locked: { ...(run.sink?.locked ?? {}) }, failed: [...(run.sink?.failed ?? [])],
})

/** 進第 layer1 層（從 1 數）時每個人加多少：從 deep_from 層起用 layer_deep。 */
export const layerAmount = (rule: SinkRule, layer1: number): number => (rule.deep_from !== undefined && layer1 >= rule.deep_from ? (rule.layer_deep ?? rule.layer) : rule.layer)

/** 一個人的沉溺現在對應的拔線 DC：base ＋ 沉溺 ÷ div（捨去；負的沉溺當 0），最高 cap。 */
export const unplugDc = (rule: SinkRule, sink: number): number => Math.min(rule.unplug.cap, rule.unplug.base + Math.floor(Math.max(0, sink) / rule.unplug.div))

export interface Gain {
  changes: Change[]
  /** 結果句（一句；加 0 的沒有） */
  line: string
  /** 每個人實際要加的量（夾過 hit_cap；沒有人的調校減免，那是 sinkUpChanges 的事） */
  amount: number
}

/**
 * 一件事給這些人各加 amount 點沉溺：夾在 hit_cap、每個人各走一次 sinkUpChanges。amount 不是正整數沒有變更。
 * why 是括號裡的原因（「進到第二層」）。
 */
export function gain(k: Kernel, state: GameState, rule: SinkRule, ids: readonly ActorId[], amount: number, why: string): Gain {
  const n = Math.min(Math.floor(amount), rule.hit_cap)
  if (!(n > 0) || !ids.length) return { changes: [], line: '', amount: 0 }
  return { changes: ids.flatMap((id) => sinkUpChanges(k, state, id, n)), line: `沉溺 +${n}（${why}）。`, amount: n }
}

// ---- 每層開始的 lock 檢定 ----

export interface LockResult {
  changes: Change[]
  beats: TimelineBeat[]
  lines: string[]
  /** 這一層沒撐住的人 */
  locked: ActorId[]
}

/**
 * 進了一層（開始或往下一層）：沉溺到 lock.at 以上的人各過一次 lock.basic 的檢定（dc: 'grade' 照等級），失敗的人這一層不能主動拔線。
 * 「沉溺」用現在的值加上這一份報告剛給的 gained（還沒套用的增量）；沒有 lock 的區回傳空的。
 * 等級照這一層自己的（layerGrade；永晝園每層等級不同，使用者 2026-12-04 裁決）。
 */
export function lockChecks(k: Kernel, state: GameState, run: Pick<NetRun, 'id' | 'grade'>, region: NetRegion, rule: SinkRule, sheetId: string, ids: readonly ActorId[], gained: number, layerGrade?: number): LockResult {
  const out: LockResult = { changes: [], beats: [], lines: [], locked: [] }
  const lock = rule.lock
  if (!lock) return out
  // dc: 'grade' 照「現在這一層」的等級（layerGrade：setup.layer_grades 的這一層；沒寫用這一趟的等級）
  const grade = layerGrade ?? run.grade
  const dc = lock.dc === 'grade' ? (region.dc[grade - 1] ?? region.dc[0] ?? 10) : lock.dc
  for (const id of ids) {
    const a = state.actors[id]
    if (!a || a.sink + gained < lock.at) continue
    const pick = { id, attr: skillAttr(k, lock.basic, 'resolve'), skill: lock.basic, situation: [], mod: 0 }
    const roll = rollPicked(k, state, pick, dc, `netrun/${run.id}/lock/${sheetId}/${id}`, ['netrun', 'lock'])
    out.beats.push(checkBeat(k, state, pick, roll, '撐住自己', 'netrun.lock'))
    if (passed(roll)) continue
    out.locked.push(id)
    out.lines.push(`${a.name}的定力沒撐住：這一層他不想走了。`)
  }
  if (out.beats.length) out.changes.push({ op: 'rng', advance: 1 })
  return out
}

// ---- 開始、往下一層 ----

export interface Entering {
  changes: Change[]
  lines: string[]
  beats: TimelineBeat[]
  /** 這一趟的帳（寫進 run.sink） */
  sink: SinkRun
}

/**
 * 進了第 index 層（從 0 數；0 是開始）：開始的話先加 enter，再加這一層的 layer；然後 lock 檢定。
 * run 是進這一層之後的那一趟（開始時還不在狀態裡）；before 是進之前的帳。
 */
export function entering(k: Kernel, state: GameState, run: NetRun, region: NetRegion, rule: SinkRule, index: number, before: SinkRun, ids: readonly ActorId[]): Entering {
  const out: Entering = { changes: [], lines: [], beats: [], sink: before }
  let gained = 0
  if (index === 0) {
    const g = gain(k, state, rule, ids, rule.enter, '進到這一區')
    out.changes.push(...g.changes)
    if (g.line) out.lines.push(g.line)
    gained += g.amount
  }
  const label = layerLabel(setupOf(run).layers[index], index)
  const g = gain(k, state, rule, ids, layerAmount(rule, index + 1), `進到${label}`)
  out.changes.push(...g.changes)
  if (g.line) out.lines.push(g.line)
  gained += g.amount
  const sheetId = run.layers[index]!
  const lock = lockChecks(k, state, run, region, rule, sheetId, ids, gained, setupOf(run).layerGrades?.[index])
  out.changes.push(...lock.changes)
  out.beats.push(...lock.beats)
  out.lines.push(...lock.lines)
  if (lock.locked.length) out.sink = { ...before, locked: { ...before.locked, [sheetId]: lock.locked } }
  return out
}

// ---- 探索回合 ----

/**
 * 過了一個探索回合（rounds.ts 的 advanceRound 在每個算數的回合裡呼叫；休息點不算）：整趟累計 step.every 個加 step.add。
 * 改工作用的一份（run.sink.steps），把變更與結果句併進這一段。沒有 step 的區（深海）或不是沉溺區什麼都不做。
 */
export function stepSink(k: Kernel, state: GameState, w: Work, out: Out): void {
  const rule = runSinkRule(k, w.run)
  if (!rule?.step) return
  const mine = sinkRunOf(w.run)
  mine.steps += 1
  w.run.sink = mine
  w.runDirty = true
  if (mine.steps % rule.step.every !== 0) return
  const g = gain(k, state, rule, partyOf(state), rule.step.add, `探索了 ${mine.steps} 個回合`)
  out.changes.push(...g.changes)
  if (g.line) out.lines.push(g.line)
}

// ---- 戰鬥結束 ----

/** 戰鬥結束時還在場上與倒下的人（拔線離開、逃走、被帶走的不算）。 */
const STAYED = new Set<string | undefined>([undefined, 'down', 'burnout', 'subdued'])

/** 這一場戰鬥結束：在場與倒下的每個人加 battle 點（battle 是 0 沒有變更）。 */
export function battleEnd(k: Kernel, state: GameState, rule: SinkRule, units: Record<string, { side?: string; actor?: string; out?: string }>): Gain {
  const ids = [...new Set(Object.values(units).filter((u) => u.side === 'ally' && typeof u.actor === 'string' && STAYED.has(u.out) && !!state.actors[u.actor]).map((u) => u.actor!))]
  return gain(k, state, rule, ids, rule.battle, '這場戰鬥結束')
}
