// L6 功能 deep：給 AI 請求的網內地點（掛點 ai.net；0cv；dev/adr/0098；AI_TASKS 2.8 節）。純函式，不改狀態。
//
// 待修 0cv（測試 session S10）：深海的正文把引擎摘要裡的比喻（上浮的纜、水面）寫成真的水；請求裡沒有一處說這是網內。
// 一趟潛水進行中時回答這一片海域（rank 30，網內的區 20 之內、群落 40 之外）：名字（內容的 deep_sea.name，原樣照抄）、
// 一句「這是網內的什麼地方」（CYBERSPACE 8.6 節：牆外的深海、海域偏向一軸、每個海域兩層）。沒有 ref：深海那一層的區由 netrun 回答。

import type { GameState, Kernel, NetAnswer } from '../../core'
import type { Axis } from './model'
import { LAYER_NAMES, axisOf, readDeep, seaById } from './model'

/** 掛點 ai.net 的地點順序：深海的海域。 */
export const NET_PLACE_RANK = 30

const AXIS_TEXT: Record<Axis, string> = { relation: '關係', sense: '感官', body: '身體', look: '扮相' }

/** 掛點 ai.net 的回答：一趟潛水進行中才回答。 */
export function netPlace(k: Kernel, state: GameState): NetAnswer | undefined {
  const run = readDeep(state).run
  if (!run) return undefined
  const sea = seaById(k, run.sea)
  const axis = axisOf(sea?.axis)
  const at = run.pending ? '這一片走完了，停在海流分岔的地方' : `現在在${LAYER_NAMES[Math.max(0, Math.min(LAYER_NAMES.length, run.layer) - 1)] ?? LAYER_NAMES[0]}`
  return { place: { rank: NET_PLACE_RANK, name: sea?.name ?? run.sea, what: `網內，牆外深海的一片海域${axis ? `（偏向${AXIS_TEXT[axis]}這一軸）` : ''}；${at}` } }
}
