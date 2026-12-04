// L6 功能 netrun：拔線（探索中的登出要不要過檢定；M6-netrun-sink）。
// 規格：CYBERSPACE 8.1 節「壓力條的種類」（拔線的難度）、8.5 節（沉船帶的拔線表）、8.6 節（深海的拔線）、8.9 節（永晝園的拔線與 80 以上的人）；DATA 第 10 節；dev/adr/0021 W58。
//
// 平常的登出（logout）是自由的；兩種區要過檢定：
//   沉溺區（pressure: sink）：每個人過一次意志檢定，DC ＝ unplug.base ＋ 自己的沉溺 ÷ unplug.div（捨去）、最高 unplug.cap。有人沒過就是沒拔成：沒過的人沉溺 +unplug.fail，
//     這一層不能再拔（只能走到安全點：安全點的登出不用檢定）。這一層開始時沒撐住 lock 檢定的人，這一層根本不能主動拔線（他不想走）。
//   有拔線表（unplug_trace）的追蹤度區（沉船帶）：照追蹤度找第一列：沒寫 dc 是照常；blocked 不能拔；有 dc 的每個人過一次介面或意志的檢定，
//     沒過的人感載 +load、沉溺 +sink，下一個探索回合可以再試（所以這一次失敗算一個探索回合）。
// 「全隊一起走」是這個功能的前提（一趟只有一份行程）：只要有一個人過了就全隊拔線成功（像有一個人先出去替大家拔線；使用者 2026-12-04 裁決，取代原本的「任何一個人沒過就全隊沒拔成」）；
// 每個人都沒過才是沒拔成，每個人都付失敗的代價。
// 原因句：這一層有安全點（版面上的 b 標記、不是訊號死角）寫「只能走到安全點」；沒有安全點的層寫「這一層不能再拔線。」（永晝園的休息室不是安全點）。

import type { ActorId, Change, GameState, Kernel, ReportDraft, TimelineBeat } from '../../core'
import { ActionBlocked, attrMod, instanceDef, meterOf } from '../../core'
import { checkBeat, passed, pickOf, rollPicked } from './checks'
import type { Picked } from './checks'
import { closeDraft, logoutBlock } from './close'
import { draft, runRegion } from './common'
import type { NetExt, NetRun, SinkRule, UnplugRow } from './model'
import { ACT_FACE, TRACE, netExt, readRun } from './model'
import { advanceRound, loadRoom, newOut, workChanges, workOf } from './rounds'
import { netrunRules } from './rules'
import { sinkRuleOf, sinkRunOf, unplugDc } from './sink'
import { partyOf } from './start'
import { sinkUpChanges } from '../../core'

const rngStep: Change = { op: 'rng', advance: 1 }

export interface UnplugCheck {
  id: ActorId
  dc: number
}

/** 現在拔線要不要檢定：照常（不用）、不能、或每個人過一次檢定。 */
export type UnplugPlan =
  | { kind: 'free' }
  | { kind: 'blocked'; reason: string }
  | { kind: 'check'; checks: UnplugCheck[]; sinkRule?: SinkRule; row?: UnplugRow }

/** 拔線表（trace 區）照現在的追蹤度找到的那一列；沒有表或沒有對到是 undefined。 */
function rowOf(k: Kernel, state: GameState, run: NetRun): UnplugRow | undefined {
  const table = runRegion(k, run).unplug_trace
  if (!table || !k.meters.has(TRACE)) return undefined
  const v = meterOf(k, state, TRACE, run.map)
  return table.find((r) => v <= r.max)
}

const namesOf = (state: GameState, ids: readonly ActorId[]): string => ids.map((id) => state.actors[id]?.name ?? id).join('、')

/** 這一層（現在站的這一張圖）有沒有安全點：版面上有 b 標記，而且不是訊號死角（死角也是 b，ext.net.blind 認它）。 */
export function hasSafePoint(k: Kernel, state: GameState, run: NetRun): boolean {
  const inst = state.maps.instances[run.map]
  const sheetId = run.layers[run.layer]
  if (!inst || !sheetId) return false
  const def = instanceDef(k, inst).sheets.find((x) => x.id === sheetId)
  const blind = netExt(state, run.map)?.blind?.[sheetId] ?? []
  return (def?.cells ?? []).some((m) => m.mark === 'b' && !blind.includes(m.id))
}

/** 這一趟現在拔線的規則（只看區與這一趟的帳，不看戰鬥中：戰鬥裡走 logoutBlock）。 */
export function unplugPlan(k: Kernel, state: GameState, run: NetRun): UnplugPlan {
  const region = runRegion(k, run)
  const ids = partyOf(state)
  const sheetId = run.layers[run.layer]!
  const rule = sinkRuleOf(region)
  if (rule) {
    const mine = sinkRunOf(run)
    const safe = hasSafePoint(k, state, run)
    if (mine.failed.includes(sheetId)) return { kind: 'blocked', reason: safe ? '這一層拔線失敗過了，不能再拔：只能走到安全點。' : '這一層不能再拔線。' }
    const locked = (mine.locked[sheetId] ?? []).filter((id) => ids.includes(id))
    if (locked.length) return { kind: 'blocked', reason: `${namesOf(state, locked)}不想走：${safe ? '這一層不能主動拔線，只能走到安全點。' : '這一層不能再拔線。'}` }
    return { kind: 'check', sinkRule: rule, checks: ids.map((id) => ({ id, dc: unplugDc(rule, state.actors[id]?.sink ?? 0) })) }
  }
  const row = rowOf(k, state, run)
  if (!row) return { kind: 'free' }
  if (row.blocked) return { kind: 'blocked', reason: `追蹤度 ${meterOf(k, state, TRACE, run.map)}：訊號斷了，${hasSafePoint(k, state, run) ? '不能拔線，只能走到安全點。' : '這一層不能再拔線。'}` }
  if (row.dc === undefined) return { kind: 'free' }
  return { kind: 'check', row, checks: ids.map((id) => ({ id, dc: row.dc! })) }
}

/** 給畫面的：現在拔線的 DC（全隊裡最高的那一個；不用檢定是 null）與不能拔的原因。 */
export function unplugInfo(k: Kernel, state: GameState, run: NetRun): { dc: number | null; block: string | null } {
  const plan = unplugPlan(k, state, run)
  if (plan.kind === 'blocked') return { dc: null, block: plan.reason }
  if (plan.kind === 'check') return { dc: plan.checks.reduce((n, c) => Math.max(n, c.dc), 0), block: null }
  return { dc: null, block: null }
}

/** 普通登出現在不能的原因（拔線這一層的規則）；能是 null。戰鬥中、沒有這一趟不在這裡（logoutBlock）。 */
export function unplugBlock(k: Kernel, state: GameState): string | null {
  const run = readRun(state)
  if (!run) return null
  const plan = unplugPlan(k, state, run)
  return plan.kind === 'blocked' ? plan.reason : null
}

/** 這個人拔線擲什麼：沉溺區是意志；拔線表是介面或意志取加值高的。 */
function pickFor(k: Kernel, state: GameState, id: ActorId, withInterface: boolean): Picked {
  const viaResolve: Picked = { id, attr: 'resolve', situation: [], mod: attrMod(k.stats.effectiveAttr(state, id, 'resolve')) }
  if (!withInterface) return viaResolve
  const viaInterface = pickOf(k, state, [id], netrunRules(k).hack_skills)
  return viaInterface && viaInterface.mod >= viaResolve.mod ? viaInterface : viaResolve
}

/**
 * 登出：委託的階段交回 retreat（N13，畫面先確認「會回到進副本之前」），自己去的那一趟交回 left。
 * 沉溺區與有拔線表的區要先過拔線的檢定（見檔頭）：過了照舊收尾；沒過回一份 netrun.unplug（這一趟還在）。
 */
export function logout(k: Kernel, state: GameState): ReportDraft {
  const run = readRun(state)
  const block = logoutBlock(state)
  if (!run || block) throw new ActionBlocked(block ?? '現在沒有在網內的行程裡。')
  const plan = unplugPlan(k, state, run)
  if (plan.kind === 'blocked') throw new ActionBlocked(plan.reason)
  const ending = run.kind === ACT_FACE ? 'retreat' : 'left'
  if (plan.kind === 'free') return closeDraft(k, state, run, ending, 'netrun.logout')

  const sheetId = run.layers[run.layer]!
  const beats: TimelineBeat[] = []
  const failed: ActorId[] = []
  for (const c of plan.checks) {
    const pick = pickFor(k, state, c.id, plan.row !== undefined)
    const roll = rollPicked(k, state, pick, c.dc, `netrun/${run.id}/unplug/${sheetId}/${run.round}/${c.id}`, ['netrun', 'unplug'])
    beats.push(checkBeat(k, state, pick, roll, '拔線', 'netrun.unplug'))
    if (!passed(roll)) failed.push(c.id)
  }
  // 只要有一個人過了就全隊拔線成功；每個人都沒過才是沒拔成
  if (failed.length < plan.checks.length) {
    const d = closeDraft(k, state, run, ending, 'netrun.logout')
    d.timeline = [...beats, ...d.timeline]
    d.changes = [rngStep, ...d.changes]
    return d
  }
  return failDraft(k, state, run, plan, failed, beats)
}

/** 拔線沒過（每個人都沒過）：每個人付代價；沉溺區這一層不能再拔，拔線表的區過一個探索回合（下一回合可以再試）。這一趟還在。 */
function failDraft(k: Kernel, state: GameState, run: NetRun, plan: Extract<UnplugPlan, { kind: 'check' }>, failed: ActorId[], beats: TimelineBeat[]): ReportDraft {
  const net = netExt(state, run.map)
  const changes: Change[] = [rngStep]
  const costs: string[] = []
  const sinkAdd = plan.sinkRule ? Math.min(plan.sinkRule.unplug.fail, plan.sinkRule.hit_cap) : (plan.row?.sink ?? 0)
  const load = plan.row?.load ?? 0
  for (const id of failed) {
    if (load > 0) {
      const room = Math.min(load, loadRoom(k, state, id))
      if (room > 0) changes.push({ op: 'actor.track', id, track: 'load', delta: room })
    }
    if (sinkAdd > 0) changes.push(...sinkUpChanges(k, state, id, sinkAdd))
  }
  if (load > 0) costs.push(`感載 +${load}`)
  if (sinkAdd > 0) costs.push(`沉溺 +${sinkAdd}`)
  const w = workOf(run, net ?? ({ patrols: [], graph: {} } as unknown as NetExt))
  const out = newOut()
  let summary: string
  if (plan.sinkRule) {
    const mine = sinkRunOf(w.run)
    mine.failed.push(run.layers[run.layer]!)
    w.run.sink = mine
    w.runDirty = true
    summary = `${namesOf(state, failed)}不想走：拔線沒有成功${costs.length ? `（${costs.join('、')}）` : ''}。這一層不能再拔線${hasSafePoint(k, state, run) ? '，只能走到安全點' : ''}。`
  } else {
    advanceRound(k, state, w, out)
    summary = `拔線失敗${costs.length ? `：${costs.join('、')}` : ''}。下一個探索回合可以再試。`
  }
  return draft(state, w.run, 'netrun.unplug', 'unplug_fail', [summary, ...out.lines].join(''), [...changes, ...out.changes, ...workChanges(state, w)], { timeline: beats })
}
