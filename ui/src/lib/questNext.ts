import type { QuestLogEntry, QuestLogGroup, QuestMarker } from '@engine/src/features/quest'
import type { WhereNowView } from '@engine/src'

/**
 * 任務的「下一步」與「找一個人」（0h9；使用者 2026-12-11）。純函式，不問引擎：資料由呼叫的畫面交進來，位置與路是引擎的（whereNowView）。
 *
 * 1. nextStepMarkers：這塊街區沒有任務標記時，右欄「任務」整個隱藏、玩家回到街上就看不到下一步。把日誌裡進行中的任務、開著的任務點
 *    （有寫在哪的）轉成和地圖標記同一個形狀（QuestMarker，回報點），讓右欄用同一份清單元件列出來；位置、名字、提示都是引擎給的。
 * 2. tripToPerson：點任務列上跟著人走的那一列時，說她現在在哪、並決定怎麼走過去（同一塊街區：走到她旁邊或她的設施；別的街區：走向通往她那邊的出口）。
 */

/** 沒有街區標記時列「下一步」最多幾列。 */
export const NEXT_STEPS_MAX = 4

/** 日誌裡一個開著的任務點，轉成和地圖標記同一個形狀（回報點）；沒寫在哪的不能轉。 */
export function markerOfOpen(q: Pick<QuestLogEntry, 'id' | 'title'>, n: Pick<QuestLogEntry['open'][number], 'node' | 'title' | 'where'> & { waiting?: string | undefined; deadline?: QuestLogEntry['open'][number]['deadline'] }): QuestMarker | null {
  if (!n.where) return null
  return {
    quest: q.id, node: n.node, role: 'report', where: n.where, status: n.deadline?.urgent ? 'urgent' : 'active', priority: 'quest',
    title: `${q.title}：${n.title}${n.waiting ? `（還缺：${n.waiting}）` : ''}`,
  }
}

/** 進行中的任務的下一步（開著的任務點、有寫在哪），照日誌的順序，最多 NEXT_STEPS_MAX 列；shown 是這一塊街區標記已經列了的「任務/點」，不再重複列。 */
export function nextStepMarkers(groups: readonly QuestLogGroup[], max: number = NEXT_STEPS_MAX, shown: ReadonlySet<string> = new Set()): QuestMarker[] {
  const out: QuestMarker[] = []
  for (const g of groups) {
    for (const q of g.quests) {
      if (q.status !== 'active') continue
      for (const n of q.open) {
        if (!n.where) continue
        // 這一塊街區的標記已經列了同一個任務點（0hi）：不重複；其餘的還是列，走到有標記的街區「下一步」不會消失
        if (shown.has(`${q.id}/${n.node}`)) continue
        const m = markerOfOpen(q, n)
        if (m) out.push(m)
        if (out.length >= max) return out
      }
      // 還沒開、只差在家（或時間）的下一步（引擎的 next，有 where 才列；0ih：「隔間」要在自己的住處，右欄要有「回家」可以點）
      if (q.open.length === 0) {
        for (const n of q.next ?? []) {
          if (!n.where || shown.has(`${q.id}/${n.node}`)) continue
          const m = markerOfOpen(q, { node: n.node, title: n.title, where: n.where, waiting: n.why })
          if (m) out.push(m)
          if (out.length >= max) return out
        }
      }
    }
  }
  return out
}

/** 一個街區的出口（取 worldView 的 exits 需要的欄位）。 */
export interface TripExit { to: string; at: [number, number] | null; blocked?: string | null }

export interface TripInput {
  /** 跟著走的那個人的名字（任務標記上的；沒有引擎的名字時用） */
  name: string
  /** 平常在哪的提示（標記的 where.hint；查不到她現在在哪時才寫） */
  hint?: string | undefined
  /** 引擎的 whereNowView；查不到（不在任何地方）是 null */
  where: WhereNowView | null
  /** 她在這一塊街區但站得遠（附近的人折疊的那一筆）時，走過去要到的那一格 */
  approach: [number, number] | null
  /** 她在這一塊街區的某一間設施裡時，那一間在地圖上的格子 */
  facilityAt: [number, number] | null
  /** 這一塊街區的出口 */
  exits: readonly TripExit[]
}

export interface Trip {
  /** 要說的話（toast） */
  say: string
  /** 怎麼走：走到某一格、走到通往下一塊街區的出口（to 是街區 id）、或不走 */
  go: { kind: 'cell'; at: [number, number] } | { kind: 'exit'; to: string } | null
  /** 說的話是不是提醒（走不了的原因） */
  warn: boolean
}

const hintOf = (hint: string | undefined): string => (hint ? `（${hint}）` : '')

export function tripToPerson(i: TripInput): Trip {
  const w = i.where
  const name = w?.name ?? i.name
  if (!w) return { say: `${name}現在不在你找得到的地方。${hintOf(i.hint)}`, go: null, warn: false }
  if (w.here) {
    if (i.approach) return { say: `${name}現在在這一塊：${w.text}。走過去。`, go: { kind: 'cell', at: i.approach }, warn: false }
    if (i.facilityAt) return { say: `${name}現在在${w.facility?.name ?? w.text}。走過去。`, go: { kind: 'cell', at: i.facilityAt }, warn: false }
    // 她在這一塊的圖上、只是在視野外（0i8）：往她那一格走，走近就看得到
    if (w.cell) return { say: `${name}現在在這一塊：${w.text}，不過從這裡還看不到她。往她那邊走過去找。`, go: { kind: 'cell', at: w.cell }, warn: false }
    return { say: `${name}現在在這一塊：${w.text}，但從這裡看不到她。`, go: null, warn: false }
  }
  if (!w.next) return { say: `${name}現在在${w.text}。從這裡走不過去。`, go: null, warn: true }
  const exit = i.exits.find((x) => x.to === w.next!.block)
  if (!exit) return { say: `${name}現在在${w.text}，要先往${w.next.name}走；從你現在站的地方沒有直接過去的出口。`, go: null, warn: true }
  if (exit.blocked) return { say: `${name}現在在${w.text}。往${w.next.name}：${exit.blocked}`, go: null, warn: true }
  return { say: `${name}現在在${w.text}，先往${w.next.name}走（一共要過 ${w.hops ?? 0} 個出口）。`, go: { kind: 'exit', to: w.next.block }, warn: false }
}

// ---- 帶路到一塊街區、回家（0hi）：位置與每一塊的路是引擎給的（routeToBlock、routeToHome），這裡只決定怎麼走與說什麼 ----

/** 引擎的 RouteView 與 routeToHome 要用的欄位。 */
export interface PlaceRoute {
  block: { id: string; name: string }
  here: boolean
  next: { block: string; name: string } | null
  hops: number | null
  /** 家那一間設施的名字（routeToHome 有就帶） */
  facility?: { marker: string; name: string } | undefined
  /** 完整的說法（「設施（街區）」）；沒有就用街區名 */
  text?: string | undefined
}

/** 這個位置要往哪一塊街區走：街區與橋是它的 id、回家是家所在的街區（交進來的 home）；其他（人、網內、要地）不在這裡處理。 */
export function placeBlockOf(where: { kind: string; id: string }, homeBlock: string | null): string | null {
  if (where.kind === 'block' || where.kind === 'bridge') return where.id
  if (where.kind === 'home') return homeBlock
  return null
}

export interface PlaceTripInput {
  /** 要說的目的地名（標記的 where.name；回家是「回家」） */
  name: string
  hint?: string | undefined
  /** 引擎的路線；查不到（不在街區裡、街區不存在）是 null */
  route: PlaceRoute | null
  /** 目的地設施在這一塊街區地圖上的格子（人已經在那一塊、而且寫了設施時才有） */
  facilityAt: [number, number] | null
  exits: readonly TripExit[]
}

/** 一塊街區或家：在這一塊就走到設施（沒有設施就說已經在了）；在別的街區就走向通往下一塊的出口，每過一個出口再點一次接著走。 */
export function tripToPlace(i: PlaceTripInput): Trip {
  const r = i.route
  if (!r) return { say: `到${i.name}去。${hintOf(i.hint)}`, go: null, warn: false }
  const text = r.text ?? r.block.name
  if (r.here) {
    if (i.facilityAt) return { say: `到${text}去，走過去。`, go: { kind: 'cell', at: i.facilityAt }, warn: false }
    return { say: `你已經在${r.block.name}了。${hintOf(i.hint)}`, go: null, warn: false }
  }
  if (!r.next) return { say: `${text}從這裡走不過去。`, go: null, warn: true }
  const exit = i.exits.find((x) => x.to === r.next!.block)
  if (!exit) return { say: `到${text}去，要先往${r.next.name}走；從你現在站的地方沒有直接過去的出口。`, go: null, warn: true }
  if (exit.blocked) return { say: `到${text}去，往${r.next.name}：${exit.blocked}`, go: null, warn: true }
  return { say: `到${text}去，先往${r.next.name}走（一共要過 ${r.hops ?? 0} 個出口）。`, go: { kind: 'exit', to: r.next.block }, warn: false }
}
