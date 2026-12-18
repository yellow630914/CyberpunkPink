// L6 功能 world：自由行動「前往」要填的街區（0ec；dev/adr/0103；待修 0ec，測試 session 0ds 重驗 M1）。
//
// 原本算回報（reward）的請求裡沒有任何街區 id，模型交 move 一律寫名字（「鯨落」「中城段・南」），被當成不認得的 id 整批退回重試，第二次就把 move 拿掉。
// 使用者 2026-12-10：「給 AI 足夠的提示就好，如果 AI 填錯就算了，用主動行動移動本來就算邊界案例，不用強求」。所以只做兩件事：
//   1. movePlaces：算回報的請求附一份短清單 <places>（外殼的 rewardFormat.ts 組），一行「id：名字」：玩家的話提到名字的街區、鄰街、現在這一區的街區。
//   2. 保底的 normalizeMove（核心 EffectDef.normalize；來源不是 builtin 時驗證之前做）：block 寫的名字和**唯一一塊**街區的名字完全相同時換成它的 id。
//      不去空白、不管全形半形、不分遠近；重名或對不到的照原樣交給驗證（不認得的 id 照舊退回重試）。
// 0fp（dev/adr/0112；測試 session C10：「去糖罐找一位熟客」「去半夢的後門找夢露」正文寫進了店，人還在街上）：
//   3. moveSpots：算回報的 <facilities>，一行「街區 id 標記：街區名的店名（種類）」：這一區裡玩家的話提到名字的店與設施（最多 3 間，現在站的這一塊先），
//      接著現在這一塊街區的其他店與設施；不含現在站著的那一間。move 的 at 就是那個標記（進店、站上那一格，和走過去同一個地方）。
//   4. normalizeMove 多三種「照意思只有一種讀法」的寫法：block 照抄了整行的兩個代號（「b1 F2」）、block 寫的是唯一一間店的名字、at 寫的是那塊街區裡唯一一間店的名字。
//   5. spotNamesSaid：玩家的話提到、這一區裡有的店與設施的名字（寫正文的 stay 用；判定的 places 不用，見 ADR）。
// 0ks-engine（dev/adr/0129）：normalizeMove 比名字時，寫法完全相同的優先，沒有才比繁簡不分的比對鍵（k.textFold；AI 的輸出語言是簡體時名字是簡體）；
//   「只有一塊／一間才換」照舊（比對鍵讓兩個不同的名字撞在一起時不猜）。
// 純函式，不改狀態。

import type { EffectCtx, GameState, Kernel } from '../../core'
import { matchByName } from '../../core'
import type { BlockEntry, FacilityTypeEntry } from './model'
import { BLOCK_KIND, FACILITY_TYPE_KIND, blockEntry, exitsOf, facilitiesOf, markerOf, sheetOfBlock } from './model'

type Cx = Pick<Kernel, 'content' | 'textFold'>

/** <places> 最多幾筆。 */
export const MOVE_PLACES_MAX = 20
/** 玩家的話提到的街區最多列幾塊（和寫正文的 stay 一樣）。 */
export const MOVE_PLACES_SAID = 3

const blocksOf = (k: Cx): BlockEntry[] => (k.content.hasKind(BLOCK_KIND) ? k.content.list<BlockEntry>(BLOCK_KIND) : [])

/**
 * 名字和寫的字完全相同的街區只有一塊時，回它的 id；沒有、或兩塊以上同名，回 undefined。
 * 沒有完全相同的才比繁簡不分的比對鍵（k.textFold），一樣要只有一塊。
 */
export function blockByName(k: Cx, name: string): string | undefined {
  const hit = matchByName(blocksOf(k), name, (b) => b.name, k.textFold)
  return hit.length === 1 ? hit[0]!.id : undefined
}

/**
 * 效果 move 的 normalize（0ec）：block 寫的不是現有的街區 id、而是唯一一塊街區的名字時，換成那個 id；其餘原樣回（驗證照舊報「沒有這塊街區」）。回傳新的物件。
 */
export function normalizeMove(k: Cx, raw: Record<string, unknown>, _ctx?: Pick<EffectCtx, 'state'>): Record<string, unknown> {
  let out = raw
  if (typeof out.block === 'string' && !blockEntry(k, out.block)) {
    const id = blockByName(k, out.block)
    // 0fp：沒寫 at 時，block 照抄了 <facilities> 那一行的兩個代號（「b1 F2」，中間一個半形空白），或寫了唯一一間店的名字：換成 block 與 at
    const spot = id ? undefined : out.at === undefined ? (spotByPair(k, out.block) ?? spotByName(k, out.block)) : undefined
    if (id) out = { ...out, block: id }
    else if (spot) out = { ...out, block: spot.block, at: spot.at }
  }
  // 0fp：at 寫的不是那塊街區的標記、而是那塊街區裡唯一一間店的名字：換成它的標記
  const b = typeof out.block === 'string' ? blockEntry(k, out.block) : undefined
  if (b && typeof out.at === 'string' && !isMarkerOf(k, b, out.at)) {
    const hit = matchByName(Object.entries(facilitiesOf(b)), out.at, ([, f]) => f?.name, k.textFold)
    if (hit.length === 1) out = { ...out, at: hit[0]![0] }
  }
  return out
}

/** 一個標記是不是這塊街區版面上的（出口、設施，或版面上的其他標記）。 */
function isMarkerOf(k: Cx, b: BlockEntry, at: string): boolean {
  if (at in facilitiesOf(b) || at in exitsOf(b)) return true
  const sheet = sheetOfBlock(k, b)?.sheet
  return !!sheet && !!markerOf(sheet, at)
}

/** 「b1 F2」：前一個是街區 id、後一個是那塊街區的一間店或設施的標記（中間一個半形空白，不去頭尾空白）。不是就 undefined。 */
function spotByPair(k: Cx, text: string): { block: string; at: string } | undefined {
  const m = /^(\S+) (\S+)$/.exec(text)
  const b = m ? blockEntry(k, m[1]) : undefined
  return b && m && m[2]! in facilitiesOf(b) ? { block: b.id, at: m[2]! } : undefined
}

/** 名字和寫的字完全相同的店或設施，全城只有一間時回它的街區與標記；沒有、或兩間以上同名，回 undefined。沒有完全相同的才比比對鍵（k.textFold）。 */
function spotByName(k: Cx, name: string): { block: string; at: string } | undefined {
  const all = blocksOf(k).flatMap((b) => Object.entries(facilitiesOf(b)).map(([at, f]) => ({ block: b.id, at, name: f?.name })))
  const hit = matchByName(all, name, (x) => x.name, k.textFold)
  return hit.length === 1 ? { block: hit[0]!.block, at: hit[0]!.at } : undefined
}

/**
 * 前往的目的地（0fp）：move 的 block 與 at 對到的街區，與這一筆要寫的名字（at 是一間店或設施時是店名，否則是街區名）。
 * 街區不存在、或 at 不是那塊街區版面上的標記，回 undefined（那是 AI 寫錯：照舊退回重試，不當成「沒去成」）。外殼的 splitStuckMoves 用它。
 */
export function moveTarget(k: Cx, e: { block?: unknown; at?: unknown }): { block: BlockEntry; name: string } | undefined {
  const b = typeof e.block === 'string' ? blockEntry(k, e.block) : undefined
  if (!b) return undefined
  if (e.at === undefined) return { block: b, name: b.name }
  if (typeof e.at !== 'string' || !isMarkerOf(k, b, e.at)) return undefined
  const f = facilitiesOf(b)[e.at]
  return { block: b, name: typeof f?.name === 'string' ? f.name : b.name }
}

/** <facilities> 最多幾筆。 */
export const MOVE_SPOTS_MAX = 15
/** 玩家的話提到的店與設施最多列幾間。 */
export const MOVE_SPOTS_SAID = 3

/** 一間店或設施（<facilities> 的一行；0fp）：街區 id、標記、店名、街區名、設施種類的名字（有才有）。 */
export interface MoveSpot {
  block: string
  at: string
  name: string
  blockName: string
  typeName?: string
}

/** 名字算得上「話裡提到」：兩個字以上、原樣出現在話裡（和 movePlaces 的街區同一個比法）。 */
const saidIn = (name: unknown, text: string): name is string => typeof name === 'string' && [...name].length >= 2 && text.includes(name)

/** 這一區（沒有區時只有現在這一塊）的店與設施，現在這一塊排最前面；不含現在站著的那一間。 */
function spotsNear(k: Cx, state: Pick<GameState, 'location'>): MoveSpot[] {
  const here = blockEntry(k, state.location?.block)
  const district = here?.district ?? state.location?.district
  const blocks = [...(here ? [here] : []), ...(district ? blocksOf(k).filter((b) => b.district === district && b.id !== here?.id) : [])]
  const out: MoveSpot[] = []
  for (const b of blocks) {
    for (const [at, f] of Object.entries(facilitiesOf(b))) {
      if (typeof f?.name !== 'string' || f.name === '' || (b.id === here?.id && at === state.location.facility)) continue
      const typeName = k.content.hasKind(FACILITY_TYPE_KIND) ? k.content.get<FacilityTypeEntry>(FACILITY_TYPE_KIND, f.type)?.name : undefined
      out.push({ block: b.id, at, name: f.name, blockName: b.name, ...(typeof typeName === 'string' && typeName !== '' ? { typeName } : {}) })
    }
  }
  return out
}

/**
 * 算回報的 <facilities>（0fp）：自由行動「前往」可以進的店與設施，照這個順序、不重複、最多 MOVE_SPOTS_MAX 筆：
 * 這一區裡玩家的話提到名字的（名字兩個字以上，最多 MOVE_SPOTS_SAID 間，現在這一塊的先）、現在這一塊街區的其他店與設施。
 * 不含現在站著的那一間。別區的店不列（店名比街區名常見，「去藥局」不該把人帶過半座城；要去別區照舊寫街區）。沒有街區的內容回空的。
 */
export function moveSpots(k: Cx, state: Pick<GameState, 'location'>, text?: string): MoveSpot[] {
  if (!k.content.hasKind(BLOCK_KIND)) return []
  const near = spotsNear(k, state)
  const said = text ? near.filter((s) => saidIn(s.name, text)).slice(0, MOVE_SPOTS_SAID) : []
  const here = state.location?.block
  const out: MoveSpot[] = []
  for (const s of [...said, ...near.filter((x) => x.block === here)]) {
    if (!out.some((p) => p.block === s.block && p.at === s.at)) out.push(s)
  }
  return out.slice(0, MOVE_SPOTS_MAX)
}

/**
 * 玩家的話提到、這一區裡有的店與設施的名字（0fp；不重複，最多 MOVE_SPOTS_SAID 個；現在站著的那一間不算）：
 * 寫正文的 stay 用（和 moveSpots 同一份候選：程式帶得過去、這一步卻沒帶過去的地方）。只是字串比對，不猜意圖。
 */
export function spotNamesSaid(k: Cx, state: Pick<GameState, 'location'>, text: string | undefined): string[] {
  if (!text || !k.content.hasKind(BLOCK_KIND)) return []
  return [...new Set(spotsNear(k, state).filter((s) => saidIn(s.name, text)).map((s) => s.name))].slice(0, MOVE_SPOTS_SAID)
}

/**
 * 算回報的 <places>（0ec）：自由行動「前往」可以填的街區，每筆 { id, name }，照這個順序、不重複、最多 MOVE_PLACES_MAX 筆：
 * 玩家的話裡提到名字的街區（名字兩個字以上，最多 MOVE_PLACES_SAID 塊；網內的也算，去不去得了由驗證決定）、鄰街（現在這一塊的出口通到的）、現在這一區的其他街區。
 * 不含現在站的這一塊。沒有街區的內容回空的。
 */
export function movePlaces(k: Cx, state: Pick<GameState, 'location'>, text?: string): Array<{ id: string; name: string }> {
  const all = blocksOf(k)
  const here = blockEntry(k, state.location.block)
  const district = here?.district ?? state.location.district
  const said = text ? all.filter((b) => b.id !== here?.id && typeof b.name === 'string' && [...b.name].length >= 2 && text.includes(b.name)).slice(0, MOVE_PLACES_SAID) : []
  const near = here ? Object.values(exitsOf(here)).map((x) => blockEntry(k, x.to)) : []
  const same = district ? all.filter((b) => b.district === district) : []
  const out: Array<{ id: string; name: string }> = []
  for (const b of [...said, ...near, ...same]) {
    if (!b || b.id === here?.id || out.some((p) => p.id === b.id)) continue
    out.push({ id: b.id, name: typeof b.name === 'string' ? b.name : b.id })
  }
  return out.slice(0, MOVE_PLACES_MAX)
}
