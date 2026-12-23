// 誰坐編輯台、每個人每回合的編輯點（OPINION 4.3b、第 7 節；dev/adr/0020 第五節、「M4 對帳」D8；V40）。
// 編輯點 = 基礎 2 ＋ 路數（角色的路數欄位 paths：主播、偶像 2 ＋ 階數的一半進位；名媛、掮客捨去）＋ 被動的 ep ＋ 被動的 ep_cap（合計最多 ep_cap_max）
//   ＋ 衍生數值 ep_bonus（義體、藥、裝備給的：交給核心的 regenTotal，來源屬於 TEMPO_SOURCES 的正值合計最多 +1，負值與其他來源照算）。
// 被動回的 ep 不限（技能、編制、親衛隊）；沒寫 actor 的被動（製作 +1 這類整張編輯台的）加在第一個座位。
// 讀別的功能的東西只經由 角色的路數欄位 paths（格式）、衍生數值（k.stats）與掛點 opinion.passives。

import type { ContentEntry, GameState, Kernel, PathTierSource } from '../../core'
import { ActionBlocked, isRecord, isSafeInt, pathTierOf, regenTotal } from '../../core'
import { askPassives } from './hooks'
import type { OpPassive } from './hooks'
import type { OpinionRules, Seat } from './model'
import { opinionRules } from './model'
import { stanceOn } from './mods'

export const EP_BONUS_STAT = 'ep_bonus'
export const OPEN_HAND_STAT = 'open_hand_bonus'
/** 每場第一回合，這個座位多幾點編輯點（M7-perk-stats；特質「帶風向」）。0～3 */
export const FIRST_EDIT_STAT = 'opinion_first_edit'

/** 第一回合多的編輯點（沒有人定義這個數值、不在 actors 裡是 0）。 */
export function firstEditBonus(k: Pick<Kernel, 'stats'>, state: GameState, actor: string): number {
  return k.stats.hasStat(FIRST_EDIT_STAT) && Object.hasOwn(state.actors, actor) ? k.stats.stat(state, actor, FIRST_EDIT_STAT) : 0
}
/** 一個座位每回合的編輯點最多幾點（setup 自己給的也不超過）。 */
export const EP_MAX = 12

export interface EpPart {
  label: string
  value: number
}

/** 這個人的路數裡編輯點加得最多的那一條：{ path, tier, bonus }；沒有媒體路數是 null。 */
export function pathBonus(k: PathTierSource, rules: OpinionRules, state: GameState, actor: string): { path: string; tier: number; bonus: number } | null {
  let best: { path: string; tier: number; bonus: number } | null = null
  for (const [path, how] of Object.entries(rules.ep_paths)) {
    const tier = pathTierOf(k, state, actor, path)
    if (tier < 1) continue
    const bonus = how === 'up' ? Math.ceil(tier / 2) : Math.floor(tier / 2)
    if (best === null || bonus > best.bonus) best = { path, tier, bonus }
  }
  return best
}

/** 義體、藥、裝備給的編輯點：statParts 的每一筆（丟掉基礎）交給 regenTotal 夾。沒有這個衍生數值（opinion 沒裝）是 0。 */
export function epBonusOf(k: Kernel, state: GameState, actor: string): { total: number; parts: EpPart[] } {
  if (!k.stats.hasStat(EP_BONUS_STAT) || !Object.hasOwn(state.actors, actor)) return { total: 0, parts: [] }
  const parts = k.stats.statParts(state, actor, EP_BONUS_STAT).filter((p) => p.source !== 'base')
  return { total: regenTotal(parts), parts: parts.map((p) => ({ label: p.label, value: p.value })) }
}

/** 一個人坐上編輯台的每回合編輯點（和算式的每一筆）。first 是他是不是第一個座位（沒寫 actor 的被動算在他身上）。 */
export function epOf(k: Kernel, state: GameState, actor: string, passives: OpPassive[], first: boolean): { ep: number; parts: EpPart[] } {
  const rules = opinionRules(k)
  const parts: EpPart[] = [{ label: '基礎', value: rules.ep_base }]
  const path = pathBonus(k, rules, state, actor)
  if (path && path.bonus > 0) parts.push({ label: `路數（${k.content.get<ContentEntry & { name?: string }>('path', path.path)?.name ?? path.path} ${path.tier} 階）`, value: path.bonus })
  let cap = 0
  for (const p of passives) {
    if (!stanceOn(p)) continue
    if (p.actor !== actor && !(p.actor === undefined && first)) continue
    for (const m of p.mods ?? []) {
      if (m.kind === 'ep' && (m.amount ?? 0) !== 0) parts.push({ label: p.name, value: m.amount! })
      if (m.kind === 'ep_cap') cap += m.amount ?? 0
    }
  }
  if (cap > 0) parts.push({ label: '編輯點的上限', value: Math.min(cap, rules.ep_cap_max) })
  const bonus = epBonusOf(k, state, actor)
  if (bonus.total !== 0) parts.push({ label: '義體、藥與裝備', value: bonus.total })
  const total = parts.reduce((s, p) => s + p.value, 0)
  return { ep: Math.max(0, Math.min(EP_MAX, total)), parts }
}

/** 開場手牌多幾張的衍生數值（通宵 MAX 這類）：坐著的人裡最高的那一個；不夾 +1，手牌上限照舊夾。 */
export function openHandBonus(k: Kernel, state: GameState, desk: string[]): number {
  if (!k.stats.hasStat(OPEN_HAND_STAT)) return 0
  const list = desk.filter((a) => Object.hasOwn(state.actors, a)).map((a) => k.stats.stat(state, a, OPEN_HAND_STAT))
  return list.length > 0 ? Math.max(...list) : 0
}

export interface DeskOption {
  actor: string
  name: string
  /** 他坐上去每回合的編輯點 */
  ep: number
  parts: EpPart[]
  /** 編輯台最多坐幾個人（每一列都帶，畫面不再寫死 2；M5 收尾修正批乙 14） */
  max: number
}

/** 隊伍裡誰可以坐編輯台、各自的編輯點（沒寫 actor 的被動算在主角身上）。 */
export function deskOptions(k: Kernel, state: GameState): DeskOption[] {
  const ids = [...new Set([...(state.pc ? [state.pc] : []), ...state.party])].filter((id) => Object.hasOwn(state.actors, id))
  const deskMax = opinionRules(k).desk_max
  const passives = askPassives(k, state, null, ids).items
  return ids.map((actor) => {
    const e = epOf(k, state, actor, passives, actor === state.pc)
    return { actor, name: state.actors[actor]!.name, ep: e.ep, parts: e.parts, max: deskMax }
  })
}

/**
 * 這份座位名單現在不成立的原因（成立是 null；M6-fix-carry）：坐太多人是「編輯台最多坐 N 個人。」（N 是規則表 opinion_rule 的 desk_max，預設 2）；
 * 其餘不成立的（沒寫是誰、重複、不在隊伍裡、編輯點格式不對）回 seatsOf 丟的那一句。畫面用它灰掉按鈕，不必自己拼句子。seatsOf 本身的行為不變。
 */
export function seatsBlock(k: Kernel, state: GameState, raw: Array<string | { actor: string; ep?: number }> | undefined, passives: OpPassive[]): string | null {
  const deskMax = opinionRules(k).desk_max
  if (raw && raw.length > deskMax) return `編輯台最多坐 ${deskMax} 個人。`
  try {
    seatsOf(k, state, raw, passives)
    return null
  } catch (e) {
    if (e instanceof ActionBlocked) return e.message
    throw e
  }
}

/** setup 給的座位（字串，或 { actor, ep }）變成座位：每個人的編輯點照上面的算式；setup 自己給的 ep 優先。要在隊伍裡、不重複、最多 desk_max 個（預設 2）。 */
export function seatsOf(k: Kernel, state: GameState, raw: Array<string | { actor: string; ep?: number }> | undefined, passives: OpPassive[]): Seat[] {
  const list = raw && raw.length > 0 ? raw : [state.pc ?? 'you']
  const deskMax = opinionRules(k).desk_max
  // 預設 2 個時保留舊句「兩個人」（M5 的測試與介面照這句）；改過座位數就寫數字
  if (list.length > deskMax) throw new ActionBlocked(deskMax === 2 ? '編輯台最多坐兩個人。' : `編輯台最多坐 ${deskMax} 個人。`)
  const seen = new Set<string>()
  return list.map((x, i) => {
    const d = typeof x === 'string' ? { actor: x } : x
    if (!isRecord(d) || typeof d.actor !== 'string' || d.actor === '') throw new ActionBlocked('編輯台的座位要寫是誰（actor）。')
    if (seen.has(d.actor)) throw new ActionBlocked(`「${d.actor}」不能坐兩個位子。`)
    seen.add(d.actor)
    if (raw && raw.length > 0 && !state.actors[d.actor]) throw new ActionBlocked(`找不到要坐編輯台的人「${d.actor}」。`)
    if (raw && raw.length > 0 && !(d.actor === state.pc || state.party.includes(d.actor))) throw new ActionBlocked(`「${state.actors[d.actor]!.name}」不在你的隊伍裡，不能坐編輯台。`)
    const ep = d.ep === undefined ? (state.actors[d.actor] ? epOf(k, state, d.actor, passives, i === 0).ep : opinionRules(k).ep_base) : d.ep
    if (!isSafeInt(ep) || ep < 0 || ep > EP_MAX) throw new ActionBlocked(`編輯點要是 0～${EP_MAX} 的整數。`)
    return { actor: d.actor, ep, ep_max: ep }
  })
}
