// 設施的小地圖（0r；SITES 第 17 節；dev/adr/0081 第一節）：內建的通用小房間、找版面、人在不在店裡、街上那一格的用途。
// 核心不 import world：街區與設施種類照內容種類的名字讀（同 isBlockMapHere）。
//
// - 小地圖要資料明寫才有（block.facilities.<標記>.map，沒寫再看 facility_type.map）；都沒寫（或寫 false）照舊是街上的一格。
// - 店的功能本來是「站在哪一塊街區的哪一間」回答的（k.grid.usesOf 的回答者看 F 標記）。人在店裡時，facilityUsesHere 拿街上那一格的 ctx 去問一次，
//   npcs 把結果掛到顧店的人身上（0r-3）；功能不必各自改、功能之間也不互相 import。
// - 進出店（換圖、location.facility）是 world 的事（0r-2）；核心只負責找版面、轉用途，與尋路時繞開路過的店門（walk.ts 的 gridWalk）。
// 全部是純函式：讀狀態，不改狀態。

import type { GameState, MarkerDef, SpecialMapEntry } from '../types'
import { compareNatural } from '../util/compare'
import { isRecord } from '../util/sanitize'
import { Sheet, isFacilityMapKind } from './model'
import { isBlockMapHere } from './people'
import type { GridCtx, GridKernel, GridUse } from './registry'
import { gridHere, instanceDef } from './walk'

/**
 * 內建的通用小房間（SITES 17.2「誰用哪一張」的 true）：7×5、室內，一個門口 E1（3,4）、一個顧店的服務點 N1（1,3）、兩張桌子；整張看得到（see_all，0jv-7）。
 * 不在內容裡：開的時候整筆存進實例（openMap 給整筆定義，同車廂的內建版面）。範本還沒畫的種類先用它。
 */
export const FACILITY_DEFAULT_MAP: SpecialMapEntry = {
  id: 'facility_default', name: '店裡', kind: 'facility', indoor: true, size: [7, 5],
  sheets: [{
    id: 'main', name: '店裡', size: [7, 5],
    layout: ['#######', '#.o.o.#', '#.....#', '#N....#', '###E###'],
    cells: [{ id: 'N1', at: [1, 3], mark: 'N', name: '櫃台', post: 'host' }, { id: 'E1', at: [3, 4], mark: 'E', name: '門口' }],
    see_all: true,
  }],
}

/**
 * 一間設施的小地圖（SITES 17.2「誰用哪一張」）：先看街區那一間的 facilities[標記].map（**寫了就不看種類的，包括 false**），沒寫再看 facility_type.map。
 * true 是內建的通用小房間（builtin: true）；字串是那一筆 special_map（要是 kind: facility，查不到或種類不對當沒有）；false、沒寫、寫壞的是沒有小地圖。
 * 街區不是字串、查不到、那一間不是物件：null。唯讀。
 */
export function facilityRoomDef(k: Pick<GridKernel, 'content'>, block: string | undefined, marker: string): { map: SpecialMapEntry; builtin: boolean } | null {
  if (typeof block !== 'string' || !block) return null
  const entry = k.content.get<{ id: string; facilities?: unknown }>('block', block)
  const facilities = entry && isRecord(entry.facilities) ? entry.facilities : null
  const f = facilities ? facilities[marker] : undefined
  if (!isRecord(f)) return null
  const pick = f.map !== undefined ? f.map : typeof f.type === 'string' ? k.content.get<{ id: string; map?: unknown }>('facility_type', f.type)?.map : undefined
  if (pick === true) return { map: FACILITY_DEFAULT_MAP, builtin: true }
  if (typeof pick === 'string' && pick) {
    const map = k.content.get<SpecialMapEntry>('special_map', pick)
    return map && isFacilityMapKind(map.kind) ? { map, builtin: false } : null
  }
  return null
}

/** 人現在在不在一間設施的小地圖裡：location.block、location.facility 都是非空字串，而且現在站的圖是 kind: facility。唯讀。 */
export function inFacilityRoom(k: GridKernel, state: GameState): boolean {
  const loc = state.location
  if (typeof loc?.block !== 'string' || !loc.block || typeof loc.facility !== 'string' || !loc.facility) return false
  return isFacilityMapKind(gridHere(k, state)?.map.kind)
}

/**
 * 人在店裡時，街上那一間的 F 格的 ctx（step 0、last true：同「不是在走路時問這一格」）：
 * 在 state.maps.instances 裡找街上那一份（isBlockMapHere 成立的第一份，照實例 id 的數字排），在它的每一張圖找 id 是 location.facility、mark 是 F 的標記。
 * 不在店裡、找不到街上那一份或那個標記：null。唯讀。
 */
export function facilityStreetCtx(k: GridKernel, state: GameState): GridCtx | null {
  return streetCell(k, state)?.ctx ?? null
}

function streetCell(k: GridKernel, state: GameState): { ctx: GridCtx; marker: MarkerDef } | null {
  if (!inFacilityRoom(k, state)) return null
  const facility = state.location.facility!
  const ids = Object.keys(state.maps.instances).sort(compareNatural)
  const inst = ids.map((id) => state.maps.instances[id]!).find((x) => isBlockMapHere(k, state, x))
  if (!inst) return null
  const map = instanceDef(k, inst)
  for (const def of map.sheets) {
    const marker = (def.cells ?? []).find((m) => m.id === facility && m.mark === 'F')
    if (!marker) continue
    const [x, y] = marker.at
    const sheet = new Sheet(def, inst.sheets[def.id]?.cells ?? {})
    return { ctx: { k, state, map, sheet, at: { map: inst.id, sheet: def.id, x, y }, step: 0, last: true }, marker }
  }
  return null
}

/** facilityUsesHere 的深度：功能回答用途時會問 gridPeople，npcs 回答顧店的人又會叫到這裡；第二層起回 []（不會無限遞迴）。 */
let depth = 0

/**
 * 人在店裡時，街上那一格（那間的 F）能做的事：用 facilityStreetCtx 問一次 k.grid.listUses。npcs 把它掛到顧店的人身上（0r-3）。
 * 不在店裡是 []；在它自己裡面又叫到（usesOf 的回答者問 gridPeople → npcs 回答顧店的人）回 []。唯讀。
 */
export function facilityUsesHere(k: GridKernel, state: GameState): GridUse[] {
  if (depth > 0) return []
  try {
    depth += 1
    // depth 開著的這一段，外面的 k.passives.reuse／reuseAll 都不用（0dj）：這個守門是在「沒有人正在算被動效果」時開的，
    // 這一段裡算出來的被動效果不頂替、也不被外面記下的頂替
    return k.passives.isolate(() => {
      const cell = streetCell(k, state)
      return cell ? k.grid.listUses(cell.ctx, cell.marker) : []
    })
  } finally {
    depth -= 1
  }
}
