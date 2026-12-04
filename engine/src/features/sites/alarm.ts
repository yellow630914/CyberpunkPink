// L6 功能 sites：要地入口的警報 alarm_minutes 與增援（M7-world-gaps；SITES 1.3「警報之後增援幾分鐘到」、15 節樣本的 `{ kind: "force", alarm_minutes: 10 }`；DATA 14.4 節）。
// 用寫了 alarm_minutes 的入口進來（強闖）就拉警報：run.alarm = { at: 進來的那一刻 + 分鐘 }。在要地裡的每一步（k.grid.onEnter）要花 area_rule.alarm_step_minutes 分鐘
// （預設 1；0 是走路不花時間，只剩事件、休息、戰鬥的時間會往前走）；時間到了（含其他活動花掉的時間）的那一步：要地有 reinforce 就在這一格開打（增援），沒有就只說警報響了。
// 一次警報只響一次（run.alarm.done）。離開、被丟出來、換到另一處要地時 run 重開，警報跟著結束。
//
// 暫定（工單 M7-world-gaps）：
//   - 增援照要地自己的 reinforce 資料；DISTRICTS 第 2 節那一區的預設增援時間沒有資料欄位，入口沒寫 alarm_minutes 就沒有警報。
//   - 走路花時間只在警報進行中（沒有警報的要地照舊「探索不花遊戲裡的時間」）。
//   - 只有從街上或通道「進來」的入口算；事件的 move 不拉警報。

import type { BattleSetup, Change, GameState, GridCtx, GridEffect, Kernel, TimelineBeat } from '../../core'
import { clone, toMinutes } from '../../core'
import type { SiteEntryDef, SiteEntity, SiteRun } from './model'
import { OWNER, readRun, readSites, siteOf, sitesChange } from './model'

/** 這個入口進來時 run 上的警報（沒寫 alarm_minutes 是空的物件）。 */
export function alarmStart(state: GameState, entry: SiteEntryDef): { alarm?: { at: number } } {
  return entry.alarm_minutes !== undefined ? { alarm: { at: toMinutes(state.time) + entry.alarm_minutes } } : {}
}

/** 進來那一份報告的拍子：警報響了。沒有警報是 null。 */
export function alarmBeat(state: GameState, entry: SiteEntryDef): TimelineBeat | null {
  if (entry.alarm_minutes === undefined) return null
  return {
    layer: 'meat', ...(state.pc ? { actor: state.pc } : {}), tag: 'site.alarm', text: `你是硬闖進來的，警報響了：增援大約 ${entry.alarm_minutes} 分鐘後趕到。`,
    data: { minutes: entry.alarm_minutes },
  }
}

/** 還剩幾分鐘增援到（沒有進行中的警報是 null；已經響過了也是 null）。畫面讀。 */
export function alarmLeft(state: GameState): number | null {
  const run = readRun(state)
  if (!run || run.kind !== 'site' || !run.alarm || run.alarm.done) return null
  return Math.max(0, run.alarm.at - toMinutes(state.time))
}

/** 增援的開戰設定（工單：照入口先打一場的寫法，origin 帶 reinforce）。 */
function reinforceSetup(state: GameState, site: SiteEntity): BattleSetup {
  const fight = site.reinforce!
  return {
    mode: 'meat', grade: site.grade as BattleSetup['grade'],
    allies: state.party.map((id) => ({ from: 'actor', id })),
    foes: clone(fight.foes) as BattleSetup['foes'],
    cover: clone(fight.cover ?? 'medium'),
    origin: { escapable: true, place: '增援', ...(fight.faction !== undefined ? { faction: fight.faction } : {}), ext: { by: OWNER, ref: site.id, sites: { site: site.id, reinforce: true } } },
  }
}

/** k.grid.onEnter：要地裡每走一步（警報進行中）花 alarm_step_minutes 分鐘；時間到了就響。 */
export function onAlarmStep(k: Kernel, ctx: GridCtx, step: number): GridEffect | void {
  const state = ctx.state
  const run: SiteRun | null = readRun(state)
  if (!run || run.kind !== 'site' || !run.alarm || run.alarm.done || run.map !== ctx.at.map) return
  const site = siteOf(k, run.id)
  if (!site) return
  const changes: Change[] = step > 0 ? [{ op: 'time', minutes: step }] : []
  const now = toMinutes(state.time) + ctx.step * step
  if (now < run.alarm.at) return changes.length ? { changes } : undefined
  changes.push(sitesChange({ ...readSites(state), run: { ...run, alarm: { at: run.alarm.at, done: true } } }))
  if (!site.reinforce) return { changes, line: '警報響了，不過沒有人趕來。' }
  return { changes, battle: reinforceSetup(state, site), stop: true, line: '警報響了，增援趕到了！' }
}
