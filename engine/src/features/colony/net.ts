// L6 功能 colony：給 AI 請求的網內地點與搭話的對象（0cv；dev/adr/0098；AI_TASKS 2.8 節）。純函式，不改狀態。
//
// 待修 0cv（測試 session S10）：渡口被寫成有篝火、鐵皮棚屋的碼頭與殖民地食堂，搭話的流竄 AI 只在 <bystanders> 裡當路人。
//   掛點 ai.net   人在群落的地圖上（有 visit、不在從群落走出去的網內一趟裡）時回答所在的群落（rank 40）：名字、一句「這是網內的什麼地方」
//                 （照 CYBERSPACE 8.6 節「牆邊的群落：渡口」與「生成的海域與群落」的事實組；名字是內容的 colony.name，原樣照抄），
//                 ref 是群落的 net_site 的 setup.region（net_region 的那一筆；沒寫就不帶）。
//   掛點 relate.cast  搭話（colony.talk）的這一份的對象：觸發點 colony_ai 的 where.rogue（那一格實際站的流竄 AI）。
//                 寫正文把牠列進 people、不放 <bystanders>；算關係只留 NPC 角色，流竄 AI 不是角色，不影響算關係。

import type { ActorId, GameState, Kernel, NetAnswer, RelateCastQuery } from '../../core'
import { isRecord } from '../../core'
import { ACTIONS, AXIS_NAME, REGION_KIND, TRIGGER_AI, colonyById, readVisit } from './model'
import type { Axis } from './model'

/** 掛點 ai.net 的地點順序：群落（深海的海域 30 之內）。 */
export const NET_PLACE_RANK = 40

/** 渡口是什麼（CYBERSPACE 8.6 節「牆邊的群落：渡口」）。 */
export const WALL_WHAT = '網內，過了牆、接縫另一頭的一片淺灘：流竄 AI 會到這裡來看新過來的人；過牆之後的補給點，也是潛入深海的出發點；這裡不戰鬥'
/** 無燈海是什麼（CYBERSPACE 8.6 節「無燈海」；NPCS 8.3 節；0ct）。 */
export const DEEP_WHAT = '網內，深海的海流一直往下、燈全熄掉的地方：沉溺到底的人才走得到；五位中間人的門在這裡；這裡不戰鬥'
/** 四軸的群落是什麼（CYBERSPACE 8.6 節「生成的海域與群落」；NPCS 8.3 節）。 */
export const axisWhat = (axis: Axis | undefined): string => `網內，深海旁邊${axis ? `${AXIS_NAME[axis]}這一軸` : ''}的群落：流竄 AI 住的地方；這裡不戰鬥`

/** 掛點 ai.net 的回答（地點）：人在群落的地圖上才回答。 */
export function netPlace(k: Kernel, state: GameState): NetAnswer | undefined {
  const v = readVisit(state)
  if (!v || v.out) return undefined
  const site = colonyById(k, v.site)
  const name = site?.colony.name ?? site?.name ?? v.site
  const setup = site ? (site as unknown as { setup?: unknown }).setup : undefined
  const region = isRecord(setup) && typeof setup.region === 'string' && setup.region !== '' ? setup.region : undefined
  return { place: { rank: NET_PLACE_RANK, name, what: v.wall ? WALL_WHAT : v.deep ? DEEP_WHAT : axisWhat(v.axis), ...(region ? { ref: { kind: REGION_KIND, id: region } } : {}) } }
}

/** 掛點 relate.cast 的回答：搭話的那一份，對象是觸發點 colony_ai 的 where.rogue。 */
export function talkCast(q: RelateCastQuery): ActorId[] | undefined {
  const d = q.draft
  if (!d || d.action !== ACTIONS.talk) return undefined
  const ids = (d.triggers ?? []).flatMap((t) => (t.point === TRIGGER_AI && isRecord(t.where) && typeof t.where.rogue === 'string' && t.where.rogue !== '' ? [t.where.rogue] : []))
  return ids.length > 0 ? ids : undefined
}
