// L6 功能 npcs：「附近的人」視圖（M6-people 子組第 6 項；dev/adr/0023 P8；NPC_SYSTEM 5.3 節）。
//
// 畫面只有一個「附近的人」元件，涵蓋所有回答 k.grid.peopleOn 的功能（街上的 NPC、家裡的人、乘客、網內的人、流竄 AI）：能互動的展開（near），
// 其他看得到的人折疊（folded）並寫原因；看不到的人不列（不劇透位置）。npcs 讀核心的 gridPeople，不 import 別的功能。
// 無名路人（role passerby）不列（待修 0w；使用者裁決 2026-12-07「附近的人清單不列無名路人」，原本只在介面濾，總指揮 2026-12-09 定成引擎的預設）：
// 地圖照畫（gridPeople、gridView.people 不動）。之後有功能要含路人的名單，加參數，不改這個預設。
// 不在格子圖上（委託收尾之後、少數過場）：照出沒表，對得上的全部在 near（at [-1,-1]、dist 0、approach null、by npcs）。
// 純函式：不改狀態。

import type { GridUse, Kernel, GameState, PeopleOpt } from '../../core'
import { approachOf, gridHere, meterOf, peopleIn } from '../../core'
import { interactionGate } from './interact'
import { AFFINITY, OWNER, knows, meetsHere, npcOf, npcsHere } from './model'
import { soughtIds, topicsOf } from './topics'
import type { Topic } from './topics'
import { npcView } from './view'
import { PASSER_ROLE, doingOf } from './street'

export interface NearbyPerson {
  id: string
  name: string
  /** 在這一張圖的哪一格（不在格子圖上時是 [-1, -1]） */
  at: [number, number]
  /** 給畫面挑圖示與分組的字（npc、resident、visitor、staff、passenger、net、rogue；核心不解讀） */
  role?: string
  /** 回答的功能 */
  by: string
  /** 和主角的切比雪夫距離（不在格子圖上是 0） */
  dist: number
  near: boolean
  /** 當面能做的事（回答的功能給的；不在旁邊的核心已經換成原因）。具名 NPC 的互動選單不在這裡，用 interactions */
  uses: GridUse[]
  /** 在旁邊的具名 NPC 現在談得了的話題（掛點 npcs.topics；任務掛在這個人身上時的「任務：…」），卡片直接列成按鈕；和 uses 同名的不重複列；沒有就沒有這個鍵 */
  topics?: Topic[]
  /** 回答的功能自己認得的東西（畫面做 uses 時原樣傳回去） */
  ref?: string
  /** 有 NPC 資料（選單由 npcs 給：interactions） */
  npc: boolean
  /** 折疊的原因（給玩家看的一句）；展開的沒有 */
  why?: string
  /** 「走過去」：走到他旁邊的那一格與步數（已相鄰是 0 步；走不到、不在格子圖上是 null） */
  approach: { to: [number, number]; steps: number } | null
  /** 現在在做什麼（一句小字；NPC_SYSTEM 5.3 的活動小字，不用 AI；沒有符合的規則就沒有；M7-npc-gaps） */
  doing?: string
  /** 有 NPC 資料的才有：認不認識、親密度、關係標籤 */
  known?: boolean
  affinity?: number
  rel?: { id: string; name: string } | null
}

export const NO_ACTION_WHY = '現在沒有可以和對方做的事。'

/** 活動小字（有符合的規則才有這個欄位）。 */
function doingPart(k: Kernel, state: GameState, p: { id: string; role?: string; ref?: string }): { doing?: string } {
  const doing = doingOf(k, state, p)
  return doing === undefined ? {} : { doing }
}

/** 有 NPC 資料的人帶的關係摘要。 */
function npcPart(k: Kernel, state: GameState, id: string): Pick<NearbyPerson, 'npc' | 'known' | 'affinity' | 'rel'> {
  if (!npcOf(k, state, id)) return { npc: false }
  return { npc: true, known: knows(state, id), affinity: k.meters.has(AFFINITY) ? meterOf(k, state, AFFINITY, id) : 0, rel: npcView(k, state, id)?.rel ?? null }
}

/** 現在談得了的話題（有才有這個欄位）；談不了的留在對話選單裡灰著（卡片不放，也不先透露還沒到的任務）；已經在 uses 裡的同一件任務不再列一次。 */
function topicPart(k: Kernel, state: GameState, id: string, uses: readonly GridUse[]): { topics?: Topic[] } {
  if (!npcOf(k, state, id)) return {}
  const topics = topicsOf(k, state, id).filter((t) => t.block === undefined && !uses.some((u) => u.name === t.label))
  return topics.length > 0 ? { topics } : {}
}

/**
 * 附近的人：near（相鄰而且現在至少有一件做得到的事）與 folded（其他看得到的人，why 寫原因）。
 * 做得到的事：具名 NPC 看 interactions 有一項沒有擋；其他看 uses 有一件 block 是 null。
 * 排序：照距離（小的在前），同距離照 gridPeople 的順序；folded 同。
 * 無名路人（PASSER_ROLE）兩邊都不列（待修 0w）。
 * o.people：同一份狀態已經算好的 gridPeople（0cc；核心的 PeopleOpt），沒給就自己算；結果一樣。
 */
export function nearbyPeople(k: Kernel, state: GameState, o: PeopleOpt = {}): { near: NearbyPerson[]; folded: NearbyPerson[] } {
  if (gridHere(k, state) === null) {
    return {
      near: npcsHere(k, state).map((n) => ({ id: n.id, name: n.name, at: [-1, -1], role: 'npc', by: OWNER, dist: 0, near: true, uses: [], approach: null, ...doingPart(k, state, { id: n.id, role: 'npc' }), ...npcPart(k, state, n.id), ...topicPart(k, state, n.id, []) })),
      folded: [],
    }
  }
  // 約好在這一塊見面的人、任務要找的人（v0.1.7），在視野外也列（折疊、寫在幾格外；0gz②：約見面大成功後不用在霧裡找）
  let wanted: Set<string> | null = null
  const sought = (id: string): boolean => (wanted ??= soughtIds(k, state)).has(id)
  const people = peopleIn(k, state, o).filter((p) => (p.seen || (p.role === 'npc' && (meetsHere(k, state, p.id) || sought(p.id)))) && p.role !== PASSER_ROLE).map((p, i) => ({ p, i })).sort((a, b) => a.p.dist - b.p.dist || a.i - b.i)
  const near: NearbyPerson[] = []
  const folded: NearbyPerson[] = []
  for (const { p } of people) {
    const base = npcPart(k, state, p.id)
    const uses = p.uses ?? []
    const view: NearbyPerson = {
      id: p.id, name: p.name, at: p.at, ...(p.role !== undefined ? { role: p.role } : {}), by: p.by, dist: p.dist, near: p.near, uses, ...(p.ref !== undefined ? { ref: p.ref } : {}),
      approach: approachOf(k, state, p.at), ...doingPart(k, state, p), ...base,
    }
    let why: string | undefined
    if (!p.near) why = p.seen || !meetsHere(k, state, p.id) ? `在 ${p.dist} 格外` : `你們約好在這裡見面，在 ${p.dist} 格外`
    else if (base.npc) {
      // 只問擋不擋（不算 DC 與成功率；0ba）。p.near 而且 p.seen（上面濾過）就是 nearBlock 的 null：直接傳進去，不再重排一遍這一處的人
      const gate = interactionGate(k, state, p.id, null)
      // 顧店的具名 NPC：店的用途有一件做得到就展開（今天不想再談也一樣；0r）
      if (!gate.ok && !uses.some((u) => u.block === null)) why = gate.reason ?? NO_ACTION_WHY
    } else if (!uses.some((u) => u.block === null)) why = NO_ACTION_WHY
    if (why === undefined) near.push(base.npc ? { ...view, ...topicPart(k, state, p.id, uses) } : view)
    else folded.push({ ...view, why })
  }
  return { near, folded }
}

/** 看得到的無名路人（0in：附近的人清單不列他們，畫面點到路人時要有字可寫）：id、名字、格子與現在在做什麼（doing，來自路人樣式的字句）。 */
export interface PasserView {
  id: string
  name: string
  at: [number, number]
  dist: number
  near: boolean
  /** 現在在做什麼（一句小字；沒有符合的規則就沒有） */
  doing?: string
}

/**
 * 這一張圖上看得到的路人（只讀；沒有互動：路人沒有 uses，也不是附近的人）。排序照距離，同距離照 gridPeople 的順序。
 * 為什麼不放進 gridView.people：它的欄位是核心的型別（只有 id、name、at、role、by、dist、near）；要放要由核心加 doing 欄位。
 */
export function passersHere(k: Kernel, state: GameState, o: PeopleOpt = {}): PasserView[] {
  if (gridHere(k, state) === null) return []
  return peopleIn(k, state, o).filter((p) => p.seen && p.role === PASSER_ROLE).map((p, i) => ({ p, i })).sort((a, b) => a.p.dist - b.p.dist || a.i - b.i)
    .map(({ p }) => ({ id: p.id, name: p.name, at: [p.at[0], p.at[1]] as [number, number], dist: p.dist, near: p.near, ...doingPart(k, state, p) }))
}
