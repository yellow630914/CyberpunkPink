import type { QuestLogGroup, QuestMarker } from '@engine/src/features/quest'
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

/** 進行中的任務的下一步（開著的任務點、有寫在哪），照日誌的順序，最多 NEXT_STEPS_MAX 列。 */
export function nextStepMarkers(groups: readonly QuestLogGroup[], max: number = NEXT_STEPS_MAX): QuestMarker[] {
  const out: QuestMarker[] = []
  for (const g of groups) {
    for (const q of g.quests) {
      if (q.status !== 'active') continue
      for (const n of q.open) {
        if (!n.where) continue
        out.push({
          quest: q.id, node: n.node, role: 'report', where: n.where, status: n.deadline?.urgent ? 'urgent' : 'active', priority: 'quest',
          title: `${q.title}：${n.title}`,
        })
        if (out.length >= max) return out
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
    return { say: `${name}現在在這一塊：${w.text}，但從這裡看不到她。`, go: null, warn: false }
  }
  if (!w.next) return { say: `${name}現在在${w.text}。從這裡走不過去。`, go: null, warn: true }
  const exit = i.exits.find((x) => x.to === w.next!.block)
  if (!exit) return { say: `${name}現在在${w.text}，要先往${w.next.name}走；從你現在站的地方沒有直接過去的出口。`, go: null, warn: true }
  if (exit.blocked) return { say: `${name}現在在${w.text}。往${w.next.name}：${exit.blocked}`, go: null, warn: true }
  return { say: `${name}現在在${w.text}，先往${w.next.name}走（一共要過 ${w.hops ?? 0} 個出口）。`, go: { kind: 'exit', to: w.next.block }, warn: false }
}
