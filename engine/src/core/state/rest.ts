// L3 狀態核心：掛點 rest.done 的共用函式（dev/adr/0016 第六節）。
//
// 休息做完（喘口氣、睡一覺、副本裡階段之間的喘口氣）發 rest.done，「每次休息回滿」的東西聽它、回傳變更。
// 核心只給型別與這個「跑掛點、收變更」的小函式；發的人是功能（休息的功能 rest、副本的階段），組休息的那一份報告時呼叫它，
// 把回傳的變更接在自己的變更後面。

import type { Change, GameState } from '../types'
import { clone } from '../util/clone'
import { isRecord } from '../util/sanitize'
import { weekNumberOf } from '../util/time'
import { guardHooks } from './commit'
import type { RestKind } from './hooks'
import type { StateKernel } from './kernel'

/** 休息的種類，和掛點 rest.done 的 RestKind 同一份。 */
export const REST_KINDS: readonly RestKind[] = ['breath', 'sleep', 'stage']

/**
 * 發 rest.done，把每個處理函式回傳的變更照順序接起來（沒有人聽就是空的）。state 是休息做完之前的狀態，唯讀
 * （嚴格模式會抓處理函式偷改）。回傳的變更格式不對（不是 { op } 的陣列）丟錯，訊息寫出是誰回傳的。
 * spot 是睡在哪一處（只有睡覺帶；功能自己的識別，rest 用 home、facility、wild；DOWNTIME 2.3 節「睡在哪」）：給了就一起交給處理函式，
 * 不用再靠狀態副本上的旗標傳（M5 收尾修正批）。給了就要是非空字串。
 */
export function restDone(k: StateKernel, state: GameState, kind: RestKind, spot?: string, minutes?: number): Change[] {
  if (!REST_KINDS.includes(kind)) throw new Error(`rest.done：休息的種類只能是 ${REST_KINDS.join('、')}（拿到 ${String(kind)}）`)
  if (spot !== undefined && (typeof spot !== 'string' || !spot)) throw new Error('rest.done：spot（睡在哪）要是非空字串')
  if (minutes !== undefined && !(Number.isSafeInteger(minutes) && minutes >= 0)) throw new Error('rest.done：minutes（睡多久）要是 0 以上的整數')
  const results = guardHooks(k, state, 'rest.done', () => k.hooks.run('rest.done', { state, kind, ...(spot !== undefined ? { spot } : {}), ...(minutes !== undefined ? { minutes } : {}) }))
  const out: Change[] = []
  for (const { owner, result } of results) {
    const list = result as unknown
    if (!Array.isArray(list) || list.some((c) => !isRecord(c) || typeof c.op !== 'string' || !c.op)) throw new Error(`rest.done（${kind}）：${owner} 回傳的不是變更的陣列（每一筆要有 op）`)
    out.push(...(clone(list) as Change[]))
  }
  return out
}

// ---- 共用的睡一覺（M7-engine-followups 第二輪第 10 項；M7-plan §9.12 AS 選 b） ----
// 讓人睡一覺的功能（rest 的睡一覺、sites 的營地）都走這兩個：先問 sleepGate（誰都能擋：rest 擋「距上次睡一覺太近」），
// 組報告時接上 sleepChanges（這一週睡了幾次的計數器 +1、發 rest.done（sleep）帶 spot 與 minutes）。
// 於是營地睡和別處睡共用同一個間隔與喘口氣次數（rest 在 rest.done（sleep）記上次睡醒的時間），功能之間不互相 import。

/** 這一週睡了幾次的計數器的鍵（features/sink 每週一讀上一週的；DOWNTIME 3.3 節）：週從第一個週一 06:00 起算第 1 週，記睡下去的那一刻所在的那一週。 */
export function sleepCounterKey(k: Pick<StateKernel, 'timeRules'>, state: Pick<GameState, 'time'>): string {
  return `sleeps:${weekNumberOf(state.time, k.timeRules)}`
}

/** 現在不能睡一覺的原因（問掛鉤 rest.sleep_gate，照登記的順序回第一句；空字串、不是字串的當沒回答）；可以睡是 null。唯讀。 */
export function sleepGate(k: StateKernel, state: GameState, spot?: string): string | null {
  if (spot !== undefined && (typeof spot !== 'string' || !spot)) throw new Error('rest.sleep_gate：spot（睡在哪）要是非空字串')
  const results = guardHooks(k, state, 'rest.sleep_gate', () => k.hooks.run('rest.sleep_gate', { state, ...(spot !== undefined ? { spot } : {}) }))
  for (const { result } of results) if (typeof result === 'string' && result.trim() !== '') return result
  return null
}

/**
 * 睡一覺共用的變更：這一週睡了幾次 +1（sleepCounterKey），接著發 rest.done（sleep，帶 spot 與 minutes）收回來的變更。
 * state 是睡之前的狀態（唯讀）；時間、生命、花費由睡覺的功能自己寫。spot 要是非空字串、minutes 要是 0 以上的整數，不然丟錯。
 */
export function sleepChanges(k: StateKernel, state: GameState, o: { spot: string; minutes: number }): Change[] {
  if (typeof o?.spot !== 'string' || !o.spot) throw new Error('sleepChanges：spot（睡在哪）要是非空字串')
  if (!(Number.isSafeInteger(o.minutes) && o.minutes >= 0)) throw new Error('sleepChanges：minutes（睡多久）要是 0 以上的整數')
  return [{ op: 'counter', key: sleepCounterKey(k, state), delta: 1 }, ...restDone(k, state, 'sleep', o.spot, o.minutes)]
}
