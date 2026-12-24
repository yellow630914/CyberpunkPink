// L6 功能 home：躲風頭（使用者 2026-12-03 裁決：躲風頭是名冊成員的狀態；DOWNTIME 7.8「留宿的名冊成員：躲風頭的人在這裡敵對值消退 ×2」、FACTIONS 6.3「躲風頭」）。
// 狀況 lying_low 是名冊成員身上的一個暫時的狀態（核心共用的字彙：派工、編制、店長、召集本來就把它當「現在沒空」）：
//   設：玩家請住在家裡的名冊成員躲一陣（home.lie_low，不花時間）→ 他身上掛 lying_low，到下一個週一 06:00 到期（一週）；
//   讀：security 的每週消退看「住在據點（條件 home_resident { npc }）而且躲風頭中的名冊成員」，有的話那一週的消退 ×2（features/security/standing.ts）。
// 主角自己的躲風頭不在這裡。設計書沒寫怎樣「請」他躲（暫定）：要他在名冊上、住在你家（任何一種住戶）、現在沒有別的事在忙（busy、受傷、被捕）、還沒在躲。純函式。

import type { GameState, Kernel, ReportDraft } from '../../core'
import { ActionBlocked, busyBy, toMinutes, weeklyRule } from '../../core'
import { activityBlock, draftOf } from './draft'
import { CONDITION_WORD, askCondition, nameOf } from './lodge'
import { mainBase } from './model'

export const LIE_LOW_ACTION = 'home.lie_low'
/** 狀況的 id（核心共用的字彙） */
export const LYING_LOW = 'lying_low'
const BY = 'home'
const NOTE = '躲風頭'

const holds = (state: Pick<GameState, 'actors' | 'time'>, npc: string, id: string): boolean => {
  const now = toMinutes(state.time)
  return !!state.actors[npc]?.conditions.some((c) => c.id === id && (c.until === undefined || c.until > now))
}

/** 他現在在躲風頭嗎（狀況 lying_low 沒過期）。 */
export const isLyingLow = (state: Pick<GameState, 'actors' | 'time'>, npc: string): boolean => holds(state, npc, LYING_LOW)

/** 請他躲風頭現在行不行（原因是完整的一句；行是 null）。 */
export function lieLowBlock(k: Kernel, state: GameState, npc: string): string | null {
  if (!Object.hasOwn(state.actors, npc)) return '找不到這個人。'
  const name = nameOf(state, npc)
  const act = activityBlock(k, state, LIE_LOW_ACTION)
  if (act) return act
  if (!mainBase(state)) return '你沒有自己的家，沒有地方讓人躲。'
  if (npc === state.pc) return '請別人躲風頭；你自己的風頭不在這裡躲。'
  if (askCondition(k, state, { kind: 'in_roster', who: npc }) !== true) return `${name}不在你的名冊上。`
  if (askCondition(k, state, { kind: 'home_resident', npc }) !== true) return `${name}沒有住在你家，躲不到這裡來。`
  if (isLyingLow(state, npc)) return `${name}已經在躲風頭了。`
  const busy = busyBy(state, npc, toMinutes(state.time))
  if (busy) return busy.note ? `${name}已經在${busy.note}忙了。` : `${name}正在忙別的事，現在沒空。`
  for (const c of ['injured', 'arrested', 'recovering']) if (holds(state, npc, c)) return `${name}現在的狀況不能躲風頭（${CONDITION_WORD[c]}）。`
  return null
}

/** 請住在家裡的名冊成員躲風頭一週：他身上掛 lying_low（到下一個週一 06:00 到期）；這一週住在家裡躲風頭的人讓敵對值的消退加倍（security）。 */
export function lieLowDraft(k: Kernel, state: GameState, npc: string): ReportDraft {
  const block = lieLowBlock(k, state, npc)
  if (block) throw new ActionBlocked(block)
  const rule = weeklyRule(k.timeRules)
  const until = (Math.floor((toMinutes(state.time) - rule.offset) / rule.every) + 1) * rule.every + rule.offset
  const text = `${nameOf(state, npc)}躲進你家避風頭，到下週一才露面：這一週對方不接別的事，勢力對你的敵對值消退加倍。`
  return draftOf(state, LIE_LOW_ACTION, [{ op: 'actor.condition', id: npc, condition: LYING_LOW, until, by: BY, note: NOTE }], 'lying_low', text, { kind: 'social', data: { npc, until } })
}
