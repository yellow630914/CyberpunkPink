// L6 功能 commission：分段的委託副本跨段記住開過的門（0iw-B；DECISIONS 2026-12-16 ④；dev/adr/0120；COMMISSIONS 6.2 節）。
//
// 每一段現實面都開一份新的地圖實例（run.ts 的 planMeat），實例上改過的格子不會帶到下一段，所以第 2 段撬開的門到第 3 段又鎖上。
// 這裡在一段做完（milestone）、關地圖之前，把「版面上是上鎖的門（door_locked）、實例上改成開著的門（door）」的格子記進 Run.doors；
// 後面的段再開同一張地圖（同一個 special_map 的 id）時，把記下的門寫回新的實例（map.sheet 的 cells 補丁 { kind: 'door' }，和探索開門寫的是同一種）。
// 怎麼開的不分：撬鎖、破門、駭開（探索的 unlock）與拿著憑證或接管那一區之後走過去（探索的 onEnter）都是同一個補丁。
// 只記門；不同地圖互不影響（鍵是地圖 id）；新的一件委託是新的 Run，沒有這一欄。

import type { Change, GameState, Kernel } from '../../core'
import { Sheet, instanceDef, isRecord, mapDef } from '../../core'
import type { DoorMemo, Run } from './model'

/** 'x,y' 拆成座標；格式不對是 null。 */
function pointOf(key: string): [number, number] | null {
  const m = /^(\d+),(\d+)$/.exec(key)
  return m ? [Number(m[1]), Number(m[2])] : null
}

const byPoint = (a: string, b: string): number => {
  const [ax, ay] = pointOf(a) ?? [0, 0]
  const [bx, by] = pointOf(b) ?? [0, 0]
  return ay - by || ax - bx
}

/**
 * 這份地圖實例上開過的門：圖頁 id → 'x,y' 的清單（照列再照行排好）。版面上本來就是上鎖的門、實例的補丁把它改成開著的門才算；
 * 本來就開著的門（`+`）、別的補丁（用過的標記）不算。實例不在、或沒有開過的門是空物件。
 */
export function openedDoors(k: Kernel, state: GameState, mapId: string): Record<string, string[]> {
  const inst = state.maps.instances[mapId]
  if (!inst) return {}
  const def = instanceDef(k, inst)
  const out: Record<string, string[]> = {}
  for (const [sheetId, st] of Object.entries(inst.sheets)) {
    const sheetDef = def.sheets.find((s) => s.id === sheetId)
    if (!sheetDef || !isRecord(st?.cells)) continue
    const base = new Sheet(sheetDef)
    const keys = Object.entries(st.cells)
      .filter(([key, patch]) => {
        const p = pointOf(key)
        return !!p && patch?.kind === 'door' && base.inBounds(p[0], p[1]) && base.kindAt(p[0], p[1]) === 'door_locked'
      })
      .map(([key]) => key)
    if (keys.length > 0) out[sheetId] = keys.sort(byPoint)
  }
  return out
}

/**
 * 這一段的地圖（run.map）上開過的門併進 run.doors（同一張地圖、同一張圖頁取聯集）。一段做完關地圖之前呼叫。
 * 這一段不是現實面、地圖已經不在、或什麼門都沒開過：照原樣回傳 run.doors（可能是 undefined）。
 */
export function rememberDoors(k: Kernel, state: GameState, run: Run): DoorMemo | undefined {
  if (run.face !== 'meat' || !run.map) return run.doors
  const inst = state.maps.instances[run.map]
  if (!inst) return run.doors
  const now = openedDoors(k, state, run.map)
  if (Object.keys(now).length === 0) return run.doors
  const memo: DoorMemo = {}
  for (const [map, sheets] of Object.entries(run.doors ?? {})) memo[map] = Object.fromEntries(Object.entries(sheets).map(([s, keys]) => [s, [...keys]]))
  const mine = (memo[inst.def] ??= {})
  for (const [sheet, keys] of Object.entries(now)) mine[sheet] = [...new Set([...(mine[sheet] ?? []), ...keys])].sort(byPoint)
  return memo
}

/**
 * 開這張地圖（special_map 的 id）的新實例時，要把前面的段記下的門寫回去的變更（一張圖頁一筆 map.sheet）。
 * 只寫回版面上真的還是上鎖的門的格子（資料改過、圖頁不見了的略過）。沒有記錄是空陣列。
 */
export function reopenDoors(k: Kernel, run: Pick<Run, 'doors'>, mapDefId: string, instanceId: string): { changes: Change[]; count: number } {
  const kept = run.doors?.[mapDefId]
  if (!kept) return { changes: [], count: 0 }
  const def = mapDef(k, mapDefId)
  const changes: Change[] = []
  let count = 0
  for (const [sheetId, keys] of Object.entries(kept)) {
    const sheetDef = def.sheets.find((s) => s.id === sheetId)
    if (!sheetDef || !Array.isArray(keys)) continue
    const base = new Sheet(sheetDef)
    const cells: Record<string, { kind: 'door' }> = {}
    for (const key of keys) {
      const p = typeof key === 'string' ? pointOf(key) : null
      if (p && base.inBounds(p[0], p[1]) && base.kindAt(p[0], p[1]) === 'door_locked') cells[key] = { kind: 'door' }
    }
    const n = Object.keys(cells).length
    if (n === 0) continue
    count += n
    changes.push({ op: 'map.sheet', map: instanceId, sheet: sheetId, cells })
  }
  return { changes, count }
}

/** reopenDoors 寫回的門裡，在這一張圖頁上的有幾扇（日誌只說人出發的那一張圖頁上的門；0lf-A）。 */
export function doorsOn(changes: readonly Change[], sheetId: string): number {
  let n = 0
  for (const c of changes) if (c.op === 'map.sheet' && c.sheet === sheetId && isRecord(c.cells)) n += Object.keys(c.cells).length
  return n
}
