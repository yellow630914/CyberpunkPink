// 夥伴的技能（dev/adr/0016 G4、dev/adr/0147）：主角以外、有 actor.ext.paths（路數與階數，DATA 第 8 節）的角色——名冊上的夥伴——
// 他每一條路數那棵樹、階數以內、不是 pending 的技能都算學會也算裝著，再加上他自己花歷練點學的；不看橋的容量。
// 那棵樹的累計從本來那一階的門檻起算，加上他自己花的；樹階照累計，最多到職能的上限，不低於本來的階。主角照自己的學習紀錄。

import type { ActorId, GameState, Kernel } from '../../core'
import { SLOT_TIER_MAX, abilitiesOf, treeTierOf } from './learn'
import { liveEquipped } from './outside'
import type { AbilityEntry, AbilityState, UnitAbilities } from './types'
import { TREE_XP } from './types'
import { isRec } from './unitdata'

/** 角色身上 ext.paths 的每一列（路數的 id 與階數 1～5）；壞掉的列略過，同一條路數取最高的階。 */
export function pathRows(state: Pick<GameState, 'actors'>, actor: ActorId): Array<{ path: string; tier: number }> {
  const raw = state.actors[actor]?.ext.paths
  if (!Array.isArray(raw)) return []
  const best = new Map<string, number>()
  for (const r of raw) {
    if (!isRec(r) || typeof r.path !== 'string' || !r.path || typeof r.tier !== 'number' || !Number.isFinite(r.tier)) continue
    const tier = Math.min(5, Math.max(1, Math.floor(r.tier)))
    best.set(r.path, Math.max(best.get(r.path) ?? 0, tier))
  }
  return [...best].map(([path, tier]) => ({ path, tier }))
}

/** 這個角色有沒有自己的學習紀錄（學過技能或裝過技能）。 */
export const hasOwnRecord = (state: GameState, actor: ActorId): boolean => {
  const mine = abilitiesOf(state, actor)
  return mine.learned.length > 0 || mine.equipped.length > 0
}

/** 夥伴這條路數的職能（主職、副職、第三職，取上限最高的一列）與學得到幾階；沒寫、寫壞的職能照最低的。沒有這條路數是 undefined。 */
export function slotOf(state: Pick<GameState, 'actors'>, actor: ActorId, path: string): { slot: string; max: number } | undefined {
  const raw = state.actors[actor]?.ext.paths
  const rows = (Array.isArray(raw) ? (raw as unknown[]) : []).filter((r): r is { path: string; slot?: unknown } => isRec(r) && r.path === path)
  const slots = rows.map((r) => (typeof r.slot === 'string' && Object.hasOwn(SLOT_TIER_MAX, r.slot) ? r.slot : 'third'))
  const slot = slots.sort((a, b) => SLOT_TIER_MAX[b]! - SLOT_TIER_MAX[a]!)[0]
  return slot === undefined ? undefined : { slot, max: SLOT_TIER_MAX[slot]! }
}

/** 夥伴本來就有的階（ext.paths 那一列）；主角、沒有這條路數的人是 undefined。 */
export function givenTier(state: GameState, actor: ActorId, path: string): number | undefined {
  return actor === state.pc ? undefined : pathRows(state, actor).find((r) => r.path === path)?.tier
}

/** 這棵樹累計了幾點：自己花的；夥伴本來就有的那一階，從那一階的門檻起算。 */
export function treeSpent(state: GameState, actor: ActorId, path: string): number {
  const given = givenTier(state, actor, path)
  return (given === undefined ? 0 : TREE_XP[given - 1]!) + (abilitiesOf(state, actor).spent[path] ?? 0)
}

/** 這棵樹照累計開到幾階；夥伴最多到職能的上限，不低於本來的階。 */
export function spentTier(state: GameState, actor: ActorId, path: string): number {
  const tier = treeTierOf(treeSpent(state, actor, path))
  const given = givenTier(state, actor, path)
  return given === undefined ? tier : Math.max(given, Math.min(slotOf(state, actor, path)!.max, tier))
}

/** 路數那棵樹、階數以內、不是 pending 的技能（夥伴本來就會的）。 */
const givenOf = (k: Pick<Kernel, 'content'>, state: GameState, actor: ActorId): string[] => {
  const tiers = new Map(pathRows(state, actor).map((r) => [r.path, r.tier]))
  return k.content
    .list<AbilityEntry>('ability')
    .filter((ab) => !ab.enemy && ab.tier <= (tiers.get(ab.path) ?? 0) && !ab.meat?.pending)
    .map((ab) => ab.id)
}

/** 夥伴的技能（算學會也算裝著的，與每棵樹的階）；不是夥伴（沒有 ext.paths，或是有自己學習紀錄的主角）回傳 undefined。 */
export function companionAbilities(k: Pick<Kernel, 'content' | 'activity'>, state: GameState, actor: ActorId): UnitAbilities | undefined {
  const rows = pathRows(state, actor)
  if (!rows.length) return undefined
  const given = givenOf(k, state, actor)
  if (actor === state.pc) return hasOwnRecord(state, actor) ? undefined : { equipped: given, tiers: Object.fromEntries(rows.map((r) => [r.path, r.tier])) }
  const mine = abilitiesOf(state, actor)
  const paths = new Set([...rows.map((r) => r.path), ...Object.keys(mine.spent)])
  return {
    equipped: [...new Set([...given, ...mine.learned, ...liveEquipped(k, state, actor, mine.equipped)])],
    tiers: Object.fromEntries([...paths].map((p) => [p, spentTier(state, actor, p)])),
  }
}

/** 技能樹畫面看的一份：主角是自己的學習紀錄；夥伴的學會、裝著與累計加上路數本來就有的。只讀，不要寫回狀態。 */
export function abilityView(k: Pick<Kernel, 'content' | 'activity'>, state: GameState, actor: ActorId): AbilityState {
  const mine = abilitiesOf(state, actor)
  const mate = actor === state.pc ? undefined : companionAbilities(k, state, actor)
  if (!mate) return mine
  return { ...mine, learned: mate.equipped, equipped: mate.equipped, spent: Object.fromEntries(Object.keys(mate.tiers).map((p) => [p, treeSpent(state, actor, p)])) }
}
