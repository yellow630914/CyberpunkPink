// L6 功能 lure：給 AI 請求的網內存在（掛點 ai.net 的 beings；0cv；dev/adr/0098；AI_TASKS 2.8 節）。純函式，不改狀態。
//
// 待修 0cv（測試 session S10）：寫正文的請求裡流竄 AI 只有名字，AI 把自稱當普通的字寫（「鏘！」寫成碰杯聲、「這杯我請」寫成酒館有人喊、
// 「神父不在」寫成教堂、「典藏室」寫成書房）。這裡替 who 裡查得到 rogue_ai 的每一位回答：自稱與幾行設定——
//   第一行說牠是什麼（流竄 AI：網內的存在，不是人、沒有肉身；名字是牠的自稱）、軸、傾向標籤的名字（查得到才寫）、
//   主角已經揭開的「牠的事」（lureView 同一個規矩：state.ext.lure 的 lore，照固定的順序；沒揭開的不寫，免得正文先說破）。
// 內容的字原樣照抄（最高準則：不篩選、不改寫）。

import type { GameState, Kernel, NetAnswer } from '../../core'
import type { Axis, LoreSlot } from './model'
import { LORE_SLOTS, entryOf, isAxis, lureOf } from './model'

/** 傾向標籤的內容種類（別的功能的名字，只認名字）。 */
const TAG_KIND = 'tendency_tag'

/** 每一位的第一行：牠是什麼。 */
export const BEING_LINE = '流竄 AI：網內的存在，不是人，沒有肉身；名字是牠的自稱，只當名字用'

const AXIS_TEXT: Record<Axis, string> = { relation: '關係', sense: '感官', body: '身體', costume: '扮相' }
/** 牠的事的四格給 AI 看的名字（LURE_EVENTS：原名、牠想要什麼、牠和誰處得來或處不來、牠的群落在哪）。 */
const LORE_NAME: Record<LoreSlot, string> = { origin: '原名', want: '想要', ties: '交情', home: '住處' }

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim() !== ''

/** 掛點 ai.net 的回答：who 裡查得到 rogue_ai 的每一位（照 who 的順序）；一位都沒有不回答。 */
export function netBeings(k: Kernel, state: GameState, who: readonly string[]): NetAnswer | undefined {
  if (who.length === 0) return undefined
  const rows = lureOf(state)
  const beings: NonNullable<NetAnswer['beings']> = []
  for (const id of who) {
    const e = entryOf(k, id)
    if (!e || !isText(e.name)) continue
    const about = [BEING_LINE]
    if (isAxis(e.axis)) about.push(`軸：${AXIS_TEXT[e.axis]}`)
    const tag = e.tag && k.content.hasKind(TAG_KIND) ? (k.content.get(TAG_KIND, e.tag) as { name?: unknown } | undefined) : undefined
    if (isText(tag?.name)) about.push(`傾向：${tag!.name as string}`)
    const known = rows[id]?.lore ?? []
    for (const slot of LORE_SLOTS) if (known.includes(slot) && isText(e.lore?.[slot])) about.push(`${LORE_NAME[slot]}：${e.lore[slot]}`)
    beings.push({ id, name: e.name, about })
  }
  return beings.length > 0 ? { beings } : undefined
}
