// L3 狀態核心：地點的比對（DATA 14.4 節的 at.where；dev/adr/0021 第四節「核心補的」與「實作補記：M6-core-seams」）。
// 任務點的 at、任務線 start.kind: block 的開頭用它問「主角現在是不是站在那裡」。只讀狀態，純函式。
//
// | where | 寫法 | 狀態裡怎麼表示（placeMatch 比的） |
// |---|---|---|
// | block  | { where, block, facility? } | state.location.block 是那個街區；寫了 facility 時 state.location.facility 也要是它（街區 facilities 的鍵，就是版面上 F 標記的 id：world 停在設施上才設） |
// | bridge | { where, bridge }           | 橋接區是 kind: 'bridge' 的街區（world 的 block）：state.location.block 是它 |
// | net    | { where, net }              | 內海的固定區是網內的街區（dive 的 net_site kind: 'block' 用 move 把化身放上去，state.location 換成那一塊）：state.location.block 是它。
// |        |                             | 固定子網（不是生成的子網）引擎還沒有：netrun 的地圖都是生成的，state.location 也不記子網 |
// | site   | { where, site, floor? }     | 要地引擎還沒有（沒有內容種類、沒有人開它的地圖）：一律 false |
// | area   | { where, area }             | 地下城式的任務區域引擎還沒有：一律 false |
// | npc    | { where, npc }              | 核心不認（跟著人走要看 NPC 的日子與隊伍）：一律 false。任務線用條件 npc_here 與 in_party 自己處理 |
//
// placeMatch 只比位置，不看「現在在哪一張地圖上」：在委託的地圖、網內的一趟行程裡，state.location 還是進去之前的街區，block 照樣成立。
// 要分世界的（格子的「這裡」只在街上出現）由呼叫的人自己看（k.grid.usesOf 的 ctx.map.kind、isStreetMapKind／isNetMapKind）。

import type { GameState } from '../types'
import type { ContentRegistry } from '../content/registry'
import { isRecord, isSafeInt } from '../util/sanitize'

/** at.where 的六種（DATA 14.4 節）。 */
export const PLACE_WHERES = ['block', 'bridge', 'site', 'area', 'net', 'npc'] as const
export type PlaceWhereKind = (typeof PLACE_WHERES)[number]

/** 一個地點（DATA 14.4 節的 at）。 */
export type PlaceWhere =
  | { where: 'block'; block: string; facility?: string }
  | { where: 'bridge'; bridge: string }
  | { where: 'site'; site: string; floor?: number }
  | { where: 'area'; area: string }
  | { where: 'net'; net: string }
  | { where: 'npc'; npc: string }

/** 每一種要寫的 id 欄位與可以多寫的欄位。 */
const FIELDS: Record<PlaceWhereKind, { id: string; more: string[] }> = {
  block: { id: 'block', more: ['facility'] },
  bridge: { id: 'bridge', more: [] },
  site: { id: 'site', more: ['floor'] },
  area: { id: 'area', more: [] },
  net: { id: 'net', more: [] },
  npc: { id: 'npc', more: [] },
}

/** 街區（含橋接區、網內的固定區）的內容種類（world 定義）；要地、任務區域、NPC 的內容種類（要地與任務區域是預定的名字，現在沒有人定義）。 */
export const PLACE_KINDS = { block: 'block', site: 'site', area: 'area', npc: 'npc' } as const

const isText = (v: unknown): v is string => typeof v === 'string' && v.length > 0

/**
 * 主角現在是不是站在 where 那裡（DATA 14.4 節「到了」的意思）。只讀狀態，不改任何東西。
 * block、bridge、net 比 state.location（見檔頭的表）；site、area 引擎還沒有、npc 核心不認，一律 false。格式不對的也是 false（不丟錯；格式由 placeProblems 在載入時查）。
 */
export function placeMatch(state: GameState, where: PlaceWhere): boolean {
  if (!isRecord(where)) return false
  const loc = state.location
  switch (where.where) {
    case 'block':
      return isText(where.block) && loc.block === where.block && (where.facility === undefined || (isText(where.facility) && loc.facility === where.facility))
    case 'bridge':
      return isText(where.bridge) && loc.block === where.bridge
    case 'net':
      return isText(where.net) && loc.block === where.net
    default:
      return false
  }
}

/**
 * 一個地點的格式與 id 查不查得到（任務線的載入檢查用；DATA 14.12 節「地點 id 載入時都要查得到」）。回傳問題，一條一句；空的就是合格。
 * - 格式：where 是六種之一；那一種的 id 欄位是非空字串；facility 是非空字串、floor 是 1 以上的整數；不收別的鍵。
 * - id：block 要是內容種類 block 的一筆，寫了 facility 時那一筆的 facilities 要有這個鍵；bridge 要是 kind: 'bridge' 的街區；net 要是一塊街區（網內的固定區）；
 *   npc 要是內容種類 npc 的一筆。內容種類沒有人定義（功能沒裝）時也是一條問題。
 * - site、area：引擎還沒有要地與任務區域，格式對的也一定有一條問題（寫了就到不了）；做要地的工單要一起改 placeMatch 與這裡。
 */
export function placeProblems(content: ContentRegistry, where: unknown): string[] {
  if (!isRecord(where)) return ['地點要是 { where, ... }（DATA 14.4 節）']
  const kind = where.where
  if (!(PLACE_WHERES as readonly unknown[]).includes(kind)) return [`where 要是 ${PLACE_WHERES.join('、')} 其中一種（拿到 ${String(kind)}）`]
  const f = FIELDS[kind as PlaceWhereKind]
  const p: string[] = []
  for (const key of Object.keys(where)) if (key !== 'where' && key !== f.id && !f.more.includes(key)) p.push(`where 是 ${String(kind)} 的地點不收 ${key}（只收 ${[f.id, ...f.more].join('、')}）`)
  const id = where[f.id]
  if (!isText(id)) p.push(`要有 ${f.id}（id）`)
  if (where.facility !== undefined && !isText(where.facility)) p.push('facility 要是設施的 id（街區 facilities 的鍵）')
  if (where.floor !== undefined && !(isSafeInt(where.floor) && (where.floor as number) >= 1)) p.push('floor 要是 1 以上的整數')
  if (p.length) return p
  return idProblems(content, kind as PlaceWhereKind, id as string, where)
}

function idProblems(content: ContentRegistry, kind: PlaceWhereKind, id: string, where: Record<string, unknown>): string[] {
  const missingKind = (k: string, what: string) => `還沒有${what}的內容種類（${k}），查不到 ${id}`
  switch (kind) {
    case 'block':
    case 'bridge':
    case 'net': {
      const what = kind === 'block' ? '街區' : kind === 'bridge' ? '橋接區' : '內海的固定區'
      if (!content.hasKind(PLACE_KINDS.block)) return [missingKind(PLACE_KINDS.block, '街區')]
      const e = content.get(PLACE_KINDS.block, id) as Record<string, unknown> | undefined
      if (!e) return [kind === 'net' ? `查不到${what} ${id}（要是一塊網內的街區；固定子網引擎還沒有）` : `查不到${what} ${id}`]
      if (kind === 'bridge' && e.kind !== 'bridge') return [`${id} 不是橋接區（街區的 kind 是 ${String(e.kind)}）`]
      if (kind === 'block' && where.facility !== undefined) {
        const facilities = isRecord(e.facilities) ? e.facilities : {}
        if (!Object.prototype.hasOwnProperty.call(facilities, where.facility as string)) return [`街區 ${id} 沒有設施 ${String(where.facility)}`]
      }
      return []
    }
    case 'site':
    case 'area': {
      // 引擎還沒有要地與任務區域（placeMatch 一律 false）：寫了就一定到不了，所以不論查不查得到都是一條問題。
      // 之後做要地、任務區域的工單要一起改 placeMatch 與這裡（dev/adr/0021「實作補記：M6-core-seams」）
      const k = PLACE_KINDS[kind]
      const what = kind === 'site' ? '要地' : '任務區域'
      const found = !content.hasKind(k) ? `，${missingKind(k, what)}` : content.has(k, id) ? '' : `，查不到${what} ${id}`
      return [`引擎還認不出人在${what}裡（${what}還沒有實作），at 寫 ${kind} 的任務點到不了${found}`]
    }
    case 'npc':
      if (!content.hasKind(PLACE_KINDS.npc)) return [missingKind(PLACE_KINDS.npc, ' NPC ')]
      return content.has(PLACE_KINDS.npc, id) ? [] : [`查不到 NPC ${id}`]
  }
}
