// L5 戰鬥：開打前，誰上得了這個戰場（0dk；dev/adr/0097；CYBERSPACE 2.3 節「誰能進」）。
// 純查詢，不改狀態。核心的開打（startBattle）不讀它：要過濾我方的功能自己問（任務的 netfight 先用；委託的內海階段、潛網、迷宮館之後要統一時接這裡）。
//   1. 戰場沒有生命那一條（內海只有感載），而這個人明寫沒有橋（ext.bridge 是 null，和 unitFromActor 的 unbridged 同一條）：他在這裡一條軌都沒有 →「沒有橋」。
//   2. 戰場寫了 entry（內海：deck_grade）而且有人註冊那個衍生數值：數值不大於 0 → entry.lack（「沒有甲板」）。沒有人註冊就不看。
// 租來的、借來的（帶潛）甲板都算：deck_grade 由 features/deck 算，已經包含它們。

import type { ActorId, GameState } from '../types'
import type { BattleKernel } from './registry'
import { modeOf } from './rules'

/** 沒有橋的人缺的東西（給原因句用）。 */
export const NO_BRIDGE_LACK = '沒有橋'

/** 一個人上不了這個戰場：缺的東西與給玩家看的一句完整的話。 */
export interface BattleEntryBlock {
  id: ActorId
  /** 缺什麼（「沒有甲板」「沒有橋」） */
  lack: string
  /** 「{誰}{缺的}，不能在{戰場名}戰鬥。」主角寫「你」，別人寫名字 */
  why: string
}

type EntryKernel = Pick<BattleKernel, 'content' | 'stats'>

/** 原因句裡的「誰」：主角是「你」，別人是名字（沒有名字用 id）。 */
export const entryWho = (state: GameState, actor: ActorId): string => (actor === state.pc ? '你' : state.actors[actor]?.name || actor)

/** 這個人上不上得了這個戰場：上得了是 null。查不到戰場或角色也是 null（不擋；開打時照舊丟錯）。 */
export function battleEntryBlock(k: EntryKernel, state: GameState, actor: ActorId, modeId: string): BattleEntryBlock | null {
  const a = state.actors[actor]
  const mode = modeOf(k.content, modeId)
  if (!a || !mode) return null
  const block = (lack: string): BattleEntryBlock => ({ id: actor, lack, why: `${entryWho(state, actor)}${lack}，不能在${mode.name}戰鬥。` })
  if (!mode.tracks.includes('hp') && a.ext.bridge === null) return block(NO_BRIDGE_LACK)
  if (mode.entry && k.stats.hasStat(mode.entry.stat) && k.stats.stat(state, actor, mode.entry.stat) <= 0) return block(mode.entry.lack)
  return null
}

/** 一隊人裡上得了這個戰場的（照原本的順序）與上不了的（一人一筆）。 */
export function battleEntrants(k: EntryKernel, state: GameState, ids: readonly ActorId[], modeId: string): { in: ActorId[]; out: BattleEntryBlock[] } {
  const out: BattleEntryBlock[] = []
  const ok: ActorId[] = []
  for (const id of ids) {
    const b = battleEntryBlock(k, state, id, modeId)
    if (b) out.push(b)
    else ok.push(id)
  }
  return { in: ok, out }
}
