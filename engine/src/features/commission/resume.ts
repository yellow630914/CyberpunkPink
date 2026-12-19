// L6 功能 commission：分段委託同一張地圖接著走（0la-A；DECISIONS 2026-12-19「方案甲」；dev/adr/0133；COMMISSIONS 6.2 節）。
//
// 取代 0iw-B 的「每一段重新開一張地圖、守衛每段重放」。地圖實例照舊每一段開一份新的（run.ts 的 planMeat），但下一段和上一段是同一張地圖時，
// 等於同一趟沒離開：
//   ① 人從上一段做完時站的那一格接著走（Run.last_pos），不從這一條路的入口開始；
//   ② 前面的段（同一張地圖的都算，不只上一段）打倒或引開的守衛不再出現（Run.cleared：那幾個 G 這一段不放人）；
//   ③ 開過的門照開（doors.ts，0iw-B 的 Run.doors 不變）。
// 這一段自己的守衛照常放，只是不放在打倒過的崗位、也不放在人腳下那一格的崗位（guards.ts 的 pickPost 照 blockedPosts 換到別的 G；一個空的都沒有就不放）。
// 「同一張圖」比地圖 id 加開圖的圖頁（現實面寫的 sheet，沒寫是第一張圖頁）：同一張地圖、不同的圖頁（例：賭場 hall → vip、公寓 ground → floor）算換了地方，
// 從新圖頁的入口開始（打倒的守衛照樣不再出現、開過的門照開，這兩樣照地圖 id 記）。
// 換了地圖、換了圖頁、或上一段走的是別的面：照舊從入口開始。同一段裡從撤離點離開再進（replay）也從入口開始（人已經出去了）。
//
// 守衛打倒的記號照探索打贏時寫的讀（核心的 SheetState）：站崗的那一格 cells['x,y'].used、巡邏的 movers[G].gone（核心型別寫明 gone 是「打倒、引開」）。
// 這個檔不 import 探索，只讀實例。

import type { GameState, GridKernel, Kernel, MarkerDef, SheetState, SpecialMapEntry } from '../../core'
import { Sheet, instanceDef, isRecord, mapDef, pointKey } from '../../core'
import type { FaceDef, GuardMemo, LastPos, Run } from './model'

/**
 * 上一段做完時站的那一格，這一段還接得上嗎：上一段（stage − 1）走的是現實面、用的是同一張地圖（special_map 的 id 相同）、
 * 開圖的圖頁也一樣（page：這一段開圖的圖頁，現實面寫的 sheet，沒寫是地圖的第一張圖頁）才回傳。
 * face 是這一段的現實面；沒有現實面、或沒寫地圖是 undefined。
 */
export function resumeOf(run: Pick<Run, 'last_pos' | 'stage'>, face: Pick<FaceDef, 'map'> | undefined, page: string): LastPos | undefined {
  const p = run.last_pos
  if (!p || !face || typeof face.map !== 'string') return undefined
  return p.stage === run.stage - 1 && p.map === face.map && p.page === page ? p : undefined
}

/** 這一段開圖的圖頁：現實面寫的 sheet，沒寫是地圖的第一張圖頁。 */
export const pageOf = (face: Pick<FaceDef, 'sheet'>, map: Pick<SpecialMapEntry, 'sheets'>): string => (typeof face.sheet === 'string' ? face.sheet : map.sheets[0]!.id)

/**
 * 接著走時實際站的那一格：那一格在版面上站得上去就是它；站不上去（例：停在打開過的門上，版面上是鎖著的門）改站上、右、下、左第一個站得上去的格子；
 * 都不行是 null（那就從入口開始）。
 */
export function resumeCell(sheet: Sheet, at: readonly [number, number]): [number, number] | null {
  if (sheet.walkable(at[0], at[1])) return [at[0], at[1]]
  for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]] as const) {
    const x = at[0] + dx
    const y = at[1] + dy
    if (sheet.walkable(x, y)) return [x, y]
  }
  return null
}

/**
 * 這一段開地圖時人要站的地方（接著上一段走）：上一段接不上（resumeOf）、那一張圖頁不見了、附近沒有站得上去的格子都是 undefined（照舊從入口開始）。
 * map 給了就用它（開圖時已經讀好的定義），沒給從內容查。
 */
export function resumePlace(k: Pick<GridKernel, 'content'>, run: Pick<Run, 'last_pos' | 'stage'>, face: Pick<FaceDef, 'map' | 'sheet'> | undefined, map?: SpecialMapEntry): { sheet: string; at: [number, number] } | undefined {
  if (!face || typeof face.map !== 'string' || !run.last_pos) return undefined
  const entry = map ?? mapDef(k as GridKernel, face.map)
  const p = resumeOf(run, face, pageOf(face, entry))
  if (!p) return undefined
  const def = entry.sheets.find((s) => s.id === p.sheet)
  if (!def) return undefined
  const at = resumeCell(new Sheet(def), p.at)
  return at ? { sheet: def.id, at } : undefined
}

/** 一張圖頁上被打倒（或引開）的崗位：G 的那一格記成 used（站崗的），或 movers[G].gone（巡邏的）。照標記在版面上的順序。 */
function goneOn(cells: readonly MarkerDef[], st: SheetState | undefined): string[] {
  if (!st) return []
  return cells.filter((m) => {
    if (m.mark !== 'G') return false
    const mover = st.movers?.[m.id] as unknown
    return st.cells?.[pointKey(m.at[0], m.at[1])]?.used === true || (isRecord(mover) && mover.gone === true)
  }).map((m) => m.id)
}

/** 這份地圖實例上被打倒（或引開）的守衛崗位：圖頁 id → G 的 id。實例不在、或一個都沒有是空物件。 */
export function defeatedPosts(k: Kernel, state: GameState, mapId: string): Record<string, string[]> {
  const inst = state.maps.instances[mapId]
  if (!inst) return {}
  const out: Record<string, string[]> = {}
  for (const sh of instanceDef(k, inst).sheets) {
    const ids = goneOn(sh.cells ?? [], inst.sheets[sh.id])
    if (ids.length > 0) out[sh.id] = ids
  }
  return out
}

/**
 * 這一段的地圖（run.map）上打倒的守衛併進 run.cleared（同一張地圖、同一張圖頁取聯集，照版面的順序）。一段做完關地圖之前呼叫。
 * 這一段不是現實面、地圖已經不在、或一個都沒打倒：照原樣回傳 run.cleared（可能是 undefined）。
 */
export function rememberCleared(k: Kernel, state: GameState, run: Run): GuardMemo | undefined {
  if (run.face !== 'meat' || !run.map) return run.cleared
  const inst = state.maps.instances[run.map]
  if (!inst) return run.cleared
  const now = defeatedPosts(k, state, run.map)
  if (Object.keys(now).length === 0) return run.cleared
  const memo: GuardMemo = {}
  for (const [map, sheets] of Object.entries(run.cleared ?? {})) memo[map] = Object.fromEntries(Object.entries(sheets).map(([s, ids]) => [s, [...ids]]))
  const def = instanceDef(k, inst)
  const mine = (memo[inst.def] ??= {})
  for (const [sheet, ids] of Object.entries(now)) {
    const order = (def.sheets.find((s) => s.id === sheet)?.cells ?? []).filter((m) => m.mark === 'G').map((m) => m.id)
    const all = new Set([...(mine[sheet] ?? []), ...ids])
    mine[sheet] = [...order.filter((id) => all.has(id)), ...[...all].filter((id) => !order.includes(id))]
  }
  return memo
}

/**
 * 這一段做完時人站在哪（記進 Run.last_pos）：這一段是現實面、人還站在這一段的地圖上才有；否則 undefined（下一段從入口開始）。
 * page 是這一段開圖的圖頁（pageOf）。一段做完、關地圖之前呼叫（讀的是現在的狀態）。
 */
export function lastPosOf(k: Kernel, state: GameState, run: Run): LastPos | undefined {
  if (run.face !== 'meat' || !run.map) return undefined
  const inst = state.maps.instances[run.map]
  const at = state.maps.at
  if (!inst || !at || at.map !== run.map) return undefined
  const face: Pick<FaceDef, 'sheet'> = run.def.stages[run.stage - 1]?.faces.meat ?? {}
  return { stage: run.stage, map: inst.def, page: pageOf(face, instanceDef(k, inst)), sheet: at.sheet, at: [at.x, at.y] }
}
