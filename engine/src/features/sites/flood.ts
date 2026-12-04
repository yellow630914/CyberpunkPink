// L6 功能 sites：任務區域的漲潮與淹水（M7-world-gaps；SITES 第 11 節「漲潮時下層淹沒（每天 2 次）」「雨季才開的深處」；DOWNTIME 6.2 節「淹水」）。
// 區資料 flood: { floors, mode?, tide?, state? }：
//   淹水（active）＝潮汐在高潮（tide：每天漲 per_day 次，每次從週期開頭起 high_hours 小時；週期＝24 ÷ per_day 小時、從 offset_hours 起算），或區域狀態 state 在這一區進行中（core 的 districtStates）。
//   mode sink（預設）：淹水時，往 floors 那幾層的樓梯走不下去（踩上樓梯停在樓梯上，說明原因）；mode open：只有淹水時才進得去那幾層。
//   已經站在那幾層裡的人不受影響（可以走回去、也可以在那幾層之間走）：不會被水困住。
// 純函式：讀狀態、不改。走樓梯的擋法走 k.grid.onEnter（回 stop 就不換圖）。
//
// 暫定（工單 M7-world-gaps）：事件的 move { area, floor } 與重新進入不擋（劇情自己指定）；潮汐的時刻只看遊戲時鐘（不接天氣）。

import type { GameState, GridCtx, GridEffect, Kernel } from '../../core'
import { districtStates, instanceDef } from '../../core'
import type { AreaEntity, AreaTide } from './areas'
import { readRun } from './model'

/** 這一刻是不是高潮（時鐘照 24 ÷ per_day 小時一個週期，從 offset_hours 起算）。 */
export function tideHigh(t: AreaTide, time: Pick<GameState['time'], 'hour' | 'minute'>): boolean {
  const period = 24 / t.per_day
  const hours = time.hour + time.minute / 60
  const x = (((hours - (t.offset_hours ?? 0)) % period) + period) % period
  return x < t.high_hours
}

/** 這個區現在淹水嗎（沒有 flood 資料是 false）。 */
export function floodActive(k: Kernel, state: GameState, area: Pick<AreaEntity, 'flood' | 'district'>): boolean {
  const f = area.flood
  if (!f) return false
  if (f.tide && tideHigh(f.tide, state.time)) return true
  if (f.state && districtStates(k, state, area.district).some((s) => s.id === f.state)) return true
  return false
}

/** 去 floor 這一層現在被擋嗎：被擋回一句原因，沒被擋是 null。from 是現在站的那一層（已經站在那幾層裡就不擋）。 */
export function floodBlock(k: Kernel, state: GameState, area: AreaEntity, floor: string, from?: string): string | null {
  const f = area.flood
  if (!f || !f.floors.includes(floor) || (from !== undefined && f.floors.includes(from))) return null
  const active = floodActive(k, state, area)
  if ((f.mode ?? 'sink') === 'sink') return active ? '下面淹水了，水退下去之前過不去。' : null
  return active ? null : '這一層現在沒有開：只有淹水的時候才進得去。'
}

/** 現在被擋的層（圖的 id；畫面讀）。 */
export function floodedFloors(k: Kernel, state: GameState, area: AreaEntity): string[] {
  const f = area.flood
  if (!f) return []
  return f.floors.filter((id) => floodBlock(k, state, area, id) !== null)
}

/** k.grid.onEnter：走上通往被擋那一層的樓梯就停在樓梯上，換圖不發生。 */
export function onFloodStep(k: Kernel, ctx: GridCtx): GridEffect | void {
  const run = readRun(ctx.state)
  if (!run || run.kind !== 'area' || run.map !== ctx.at.map) return
  const area = k.content.hasKind('area') ? k.content.get<AreaEntity>('area', run.id) : undefined
  if (!area?.flood) return
  const link = ctx.sheet.linkAt(ctx.at.x, ctx.at.y)
  if (!link) return
  const why = floodBlock(k, ctx.state, area, link.to, ctx.at.sheet)
  return why ? { stop: true, line: why } : undefined
}

/** 區裡現在站的實例的樣板（畫面與檢查用；不在這個區裡是 null）。 */
export const runDef = (k: Kernel, state: GameState) => {
  const run = readRun(state)
  const inst = run ? state.maps.instances[run.map] : undefined
  return inst ? instanceDef(k, inst) : null
}
