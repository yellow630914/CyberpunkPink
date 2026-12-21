// L6 功能 npcs：設施的小地圖裡的人（0r-3；SITES 17.4；NPC_SYSTEM 5.2 節「店裡的人」；dev/adr/0081 第三節）。
//
// - 人在店裡（小地圖）時，peopleOn 回答「這一張圖上站著誰」：顧店的人站在服務點 N 上、身上帶這間店的功能；客人站在空位。
// - 都是推導的，不進存檔：「誰在這間」和街上同一個挑法（whereIs、resolveHaunt、candidateCells、同一個 walkCell 鍵），所以一個人在街上看不到、在店裡看得到，兩邊一致。
// - 顧店的人，照順序取第一個：(1) 出沒表這個時段排在這間而且寫了 post: host 的具名 NPC（好幾位取 id 最小的）(2) 街區資料寫的這間的主人，而且他現在在這間
//   (3) staff: false 的店：設施本身 (4) 無名店員（稱呼照 facility.staff、facility_type.staff、「店員」）。
// - counterOf：給畫面「這間誰在顧、站得夠不夠近」。
// 純函式：不改狀態。

import type { ContentEntry, GameState, Kernel, GridSheetCtx, PeopleOpt, Presence } from '../../core'
import { compareText, facilityStreetCtx, facilityUsesHere, farUseBlock, gridHere, inFacilityRoom, isRecord, peopleIn, segmentDayOf, segmentOf, standCells } from '../../core'
import { candidateCells } from './cells'
import { OWNER, cityIds, npcOf, resolveHaunt, whereIs } from './model'
import { streetRules, walkCell } from './street'

/** 顧店的人身上帶的 ref（核心不解讀；畫面認得）。 */
export const HOST_REF = 'host'

export interface Counter {
  host: { id: string; name: string; kind: 'npc' | 'staff' | 'fixture' }
  /** 相鄰（切比雪夫 ≤ 1，同 gridPeople 的 near） */
  near: boolean
  /** 不相鄰是 farUseBlock(名字)，相鄰是 null */
  reason: string | null
}

const text = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() ? v : undefined)

/**
 * 店裡的人（k.grid.peopleOn 的回答，人在設施的小地圖時）：[顧店的人, ...客人]。只放在第一張圖；街區對不到這一間的 F 時是空的。
 * 沒有找到服務點（版面檢查保證第一張圖有）就不放顧店的人，客人照放。
 */
export function roomPeople(ctx: GridSheetCtx): Presence[] {
  const { k, state } = ctx
  const block = state.location.block
  const marker = state.location.facility
  if (block === undefined || marker === undefined) return []
  const street = facilityStreetCtx(k, state)
  if (!street) return []
  // 多張圖的店，人都在第一張（SPEC-0r 問題 19）
  if (ctx.sheet.def.id !== ctx.map.sheets[0]?.id) return []

  const day = segmentDayOf(state.time, k.timeRules)
  const segment = segmentOf(state.time, k.timeRules)
  const walk = { ...streetRules(k).walk, step_minutes: 0 }

  // 誰在這間（和街上同一個挑法）
  const inside: Array<{ id: string; name: string; post?: string }> = []
  for (const id of cityIds(k, state)) {
    if (state.party.includes(id)) continue
    const h = whereIs(k, state, id)
    if (!h) continue
    const r = resolveHaunt(k, state, id, h)
    if (r.block !== block || r.facility === undefined) continue
    const cells = candidateCells(street, r.facility, () => [])
    const at = walkCell(k, state, ['npcs/cell', id, day, segment], cells, walk)
    if (!at) continue
    const f = (street.sheet.def.cells ?? []).find((m) => m.mark === 'F' && m.at[0] === at[0] && m.at[1] === at[1])
    if (f?.id !== marker) continue
    const n = npcOf(k, state, id)
    if (n) inside.push({ id, name: n.name, ...(h.post !== undefined ? { post: h.post } : {}) })
  }

  // 顧店的人
  const entry = k.content.get<ContentEntry & { facilities?: unknown }>('block', block)
  const fac = entry && isRecord(entry.facilities) && isRecord(entry.facilities[marker]) ? (entry.facilities[marker] as Record<string, unknown>) : {}
  const type = typeof fac.type === 'string' ? k.content.get<ContentEntry & { staff?: unknown }>('facility_type', fac.type) : undefined
  let host: { id: string; name: string; role: string } | undefined
  const named = inside.filter((p) => p.post === 'host').sort((a, b) => compareText(a.id, b.id))[0]
  if (named) host = { id: named.id, name: named.name, role: 'npc' }
  else {
    const owner = typeof fac.npc === 'string' ? inside.find((p) => p.id === fac.npc) : undefined
    if (owner) host = { id: owner.id, name: owner.name, role: 'npc' }
    else if (fac.staff === false || (fac.staff === undefined && type?.staff === false)) host = { id: `npcs:fixture:${block}:${marker}`, name: text(fac.name) ?? marker, role: 'fixture' }
    else host = { id: `npcs:clerk:${block}:${marker}:host`, name: text(fac.staff) ?? text(type?.staff) ?? '店員', role: 'staff' }
  }

  const out: Presence[] = []
  const post = (ctx.sheet.def.cells ?? []).find((m) => m.mark === 'N' && m.post === 'host')
  // 設施本身當「顧店的人」，是因為買賣、服務都掛在它身上；這間什麼用途都沒有（地標：水塔、菜園）時不放，免得附近的人冒出一個叫「水塔」的「人」（0ll-B-3）。
  // 設施種類寫了 functions 是空的（地標）就一定不放：街區層的任務點（at.where: block，例：屋頂村的「電梯的零件」）也會列在這一格，
  // 不能因為它就把水塔當成人（r47 錯誤 2；那些任務點照樣在小地圖標記上的「這裡」）
  const uses = facilityUsesHere(k, state)
  const fns = (type as { functions?: unknown } | undefined)?.functions
  const noFunctions = Array.isArray(fns) && fns.length === 0
  // 無名店員是人，照舊放（站在櫃台後面；0r-3）；只有「設施本身」才看有沒有用途
  if (post && (host.role !== 'fixture' || (uses.length > 0 && !noFunctions))) out.push({ id: host.id, name: host.name, at: [post.at[0], post.at[1]], role: host.role, ref: HOST_REF, uses })

  // 客人
  const stand = standCells(ctx.sheet)
  for (const p of inside) {
    if (p.id === host.id) continue
    const at = walkCell(k, state, ['npcs/cell', p.id, day, segment], stand, walk)
    if (at) out.push({ id: p.id, name: p.name, at, role: 'npc' })
  }
  return out
}

/**
 * 這間店現在誰在顧、站得夠不夠近（給畫面；UI 3.16）。不在小地圖裡、或這一張圖上沒有顧店的人是 null。
 * 顧店的人是 gridPeople 裡 npcs 回答、ref 是 host 的那一位。唯讀。
 * o.people：同一份狀態已經算好的 gridPeople（0cc；核心的 PeopleOpt），沒給就自己算；結果一樣。
 */
export function counterOf(k: Kernel, state: GameState, o: PeopleOpt = {}): Counter | null {
  if (!inFacilityRoom(k, state)) return null
  const p = peopleIn(k, state, o).find((x) => x.by === OWNER && x.ref === HOST_REF)
  if (!p) return null
  const kind = p.role === 'npc' ? 'npc' : p.role === 'fixture' ? 'fixture' : 'staff'
  // 0hk：灰掉的原因多說她在哪、離幾格（半夢：夢露在吧檯，離門口 5 格，門口看不到；玩家只讀到「要站到夢露旁邊」不知道往哪走）
  const at = gridHere(k, state)?.sheet.markerAt(p.at[0], p.at[1])?.name
  return { host: { id: p.id, name: p.name, kind }, near: p.near, reason: p.near ? null : at ? `${p.name}在${at}（離你 ${p.dist} 格）：${farUseBlock(p.name)}` : farUseBlock(p.name) }
}
