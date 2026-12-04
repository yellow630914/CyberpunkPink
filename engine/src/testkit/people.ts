// 測試基礎建設：站在格子上的人（dev/work/M6-people-core.md 格甲一第 9 項；dev/adr/0023 P13；dev/test-harness.md 第 1 節）。
//
//   standOn(game, x, y)  把主角放到這一張圖的 (x, y)（同一張圖、同一張 sheet，只換座標）：提交一份 test.stand 報告（map.at 加看過的格子）。
//                        不走路：不觸發進格的掛點、標記、換圖，也不改 location（站上 F 不算進了設施）。那一格要走得上去，否則丟錯。
//   peopleOf(game)       核心的 gridPeople（這一刻站在這張圖上的人，含距離、near、seen）。
//   meet(game, id)       站到那個人旁邊：在 gridPeople 找到他（找不到丟錯「<id> 不在這張圖上」），照 approachOf 的 to 用 standOn 站過去
//                        （已經相鄰就不動）；回傳站好之後他的 PersonHere（near 一定是 true）。
//
// 舊測試因為「要相鄰」而紅（M6-people：在格子圖上說話、主動行動指定 NPC、交涉、搭話都要站在旁邊）：在互動之前加一行 meet(game, id)，
// 不要改互動的預期。

import type { Change, GameState, Report, ReportDraft } from '../core/types'
import { approachOf, gridHere, gridPeople, sightHere } from '../core/grid'
import type { PersonHere } from '../core/grid'
import type { Game } from '../shell/game'

/** standOn 提交的報告的 action。 */
export const STAND_ACTION = 'test.stand'

/** 每個 kernel 只登記一次：standOn 在任何活動裡都放行（戰鬥與等著選的戰敗除外）。 */
const allowed = new WeakSet<object>()

/** 把看得到的格子併進這一張圖看過的格子（和 gridWalk 的記法一樣：'1' 是看過）。 */
function revealed(game: Game, x: number, y: number): string[] {
  const here = gridHere(game.k, game.state)!
  const rows = (here.sheetState.seen.length === here.sheet.h ? here.sheetState.seen : here.sheet.def.layout.map((r) => '0'.repeat([...r].length))).map((r) => [...r])
  for (const key of here.sheet.visibleFrom({ x, y }, sightHere(game.k, { ...here, at: { ...here.at, x, y } }))) {
    const [cx, cy] = key.split(',').map(Number) as [number, number]
    if (rows[cy]?.[cx] !== undefined) rows[cy]![cx] = '1'
  }
  return rows.map((r) => r.join(''))
}

/**
 * 把主角放到這一張圖的 (x, y)：提交一份 test.stand（map.sheet 記看過的格子、map.at 換座標；同一張圖、同一張 sheet）。
 * 不在格子圖上、那一格不在圖內或走不上去時丟錯。不觸發進格的掛點與標記、不換圖、不改 location。回傳提交的報告。
 * 活動進行中照樣可以（standOn 第一次用到時替這一局的 kernel 放行 commit:test.stand；戰鬥與等著選的戰敗照擋）。
 */
export function standOn(game: Game, x: number, y: number): Report[] {
  const here = gridHere(game.k, game.state)
  if (!here) throw new Error('standOn：現在不在格子地圖上。')
  if (!Number.isInteger(x) || !Number.isInteger(y) || !here.sheet.walkable(x, y)) throw new Error(`standOn：${here.at.sheet} 的 ${x},${y} 走不上去（${here.sheet.kindAt(x, y)}）。`)
  if (!allowed.has(game.k)) {
    game.k.activity.allowEverywhere(`commit:${STAND_ACTION}`, 'testkit', ['battle', 'defeat'])
    allowed.add(game.k)
  }
  const at = { map: here.at.map, sheet: here.at.sheet, x, y }
  const changes: Change[] = [{ op: 'map.sheet', map: at.map, sheet: at.sheet, seen: revealed(game, x, y) }, { op: 'map.at', to: at }]
  const draft: ReportDraft = { kind: 'system', action: STAND_ACTION, location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: `測試：站到 ${x},${y}。` } }
  return game.commit(draft, { label: '測試站位', turn: false })
}

/** 這一刻站在主角這一張圖上的人（核心的 gridPeople）。 */
export const peopleOf = (game: Game): PersonHere[] => gridPeople(game.k, game.state)

/** gridPeople 裡的這個人（找不到是 undefined）。 */
export const personOf = (game: Game | { k: Game['k']; state: GameState }, id: string): PersonHere | undefined => gridPeople(game.k, game.state).find((p) => p.id === id)

/**
 * 站到這個人旁邊（給舊測試用：互動之前加一行 meet(game, id)）。他不在這張圖上丟「<id> 不在這張圖上」；走不到他旁邊丟錯。
 * 已經相鄰就不動。回傳站好之後的他（near 是 true）。
 */
export function meet(game: Game, id: string): PersonHere {
  const who = personOf(game, id)
  if (!who) throw new Error(`${id} 不在這張圖上`)
  const way = approachOf(game.k, game.state, who.at)
  if (!way) throw new Error(`meet：走不到${who.name}（${id}）旁邊。`)
  if (way.steps > 0) standOn(game, way.to[0], way.to[1])
  const now = personOf(game, id)
  if (!now?.near) throw new Error(`meet：站到 ${way.to.join(',')} 之後${who.name}（${id}）還是不在旁邊。`)
  return now
}
