// L5 戰鬥：目標規則（M7-DD7，dev/adr/0055）。護衛、嘲諷、潛行是戰鬥狀態的三個旗標（battle_status 的 guard、taunt、stealth），
// 走 DD1 的狀態與 DD4 的代幣登錄表（驅散、偷取、反轉都照舊）；這一檔只管「誰能被單點指定」：
//
//   潛行   敵方單點指定不到他：玩家的目標與選人的 picks 灰掉（寫原因），AI、無人機、監視都跳過他。範圍、who: foes、照格子打的照樣打得到。
//   嘲諷   一個行動的目標裡，敵方有帶嘲諷的人而且這一步打得到他（他那一個選項沒有被擋）：其餘的敵方目標（人與掛著的東西）灰掉。
//          打不到他（近戰不近身、射程外……）的行動不受影響。選人的 picks（第二個目標）不受影響。
//   護衛   不在這裡：攻擊擲命中之前改打（run.attack 的 guardSwap）。範圍的一擊不轉：帶 AREA_TAG 的。
//   看不到給的人（0km-W1 G6-j，迴圈攝影機）：帶著 cannot_target_source 的狀態的人，單點指定不到給他這個狀態的人（BattleStatus.by）；
//          和潛行一樣只擋單點指定（玩家的目標、picks、AI、監視），範圍與照格子打的照樣打得到。
//
// 不受影響的人（單位標籤，敵人特徵的 tags、被動效果的 unit_tag 給）：immune:taunt 不被嘲諷牽著走、immune:stealth 看得穿潛行、immune:guard 他的攻擊不會被護衛改打。
// 「敵方」照 hostileSide（被遠端操控的回合是自己這一方）。自己這一方的人一律不受影響（隊友照樣能替潛行的人補血）。
// 核心在 step.ts（玩家的選單與 battleAct）、ai.ts（AI 的挑法與 usable）套用；功能的 targets 不必自己做。

import type { BattleStatus, BattleTarget, BattleUnit } from '../types'
import { hostileSide } from './field'
import type { BattlePick, BattleTargetOption, BattleView } from './registry'
import type { StatusFlag } from './rules'
import { IMMUNE_PREFIX, statusRuleOf } from './rules'

/** 範圍的一擊（M7-DD7）：攻擊的 tags 帶它就不被護衛改打。核心的效果落在好幾個人身上時（who: foes、area……）ctx.area 是 true，打的 op 自己帶上 */
export const AREA_TAG = 'area'
/** 這一擊是不是範圍的（tags 帶 AREA_TAG）。 */
export const isAreaStrike = (tags: readonly string[] | undefined): boolean => !!tags?.includes(AREA_TAG)
/**
 * 範圍攻擊裡被波及的那幾擊（0km-W1 G3，run.attack 的 opts.area）：除了 AREA_TAG 再帶它。
 * 一次攻擊只該算一次的事（彈藥、炸膛、「每次攻擊」的計數）在 attack.after 看到它就跳過；目標那一擊不帶。
 */
export const AREA_SPLASH_TAG = 'splash'
/**
 * 範圍攻擊裡「目標那一擊」（0km-FU1，run.attack 的 opts.area）：後面還有被波及的人時才帶它（不帶 AREA_TAG：目標那一擊是單點的，護衛、改打照舊）。
 * 功能的「用掉就結束」要等整個範圍的一擊打完才收（超頻的下一擊加成撐到被波及的人），看到它就先不收。
 */
export const AREA_MAIN_TAG = 'area_main'

/** 不受嘲諷牽著走的單位標籤（首領；AUDIT-dd2 AR7）。 */
export const IGNORE_TAUNT = `${IMMUNE_PREFIX}taunt`
/** 看得穿潛行的單位標籤（熱感、偵測）。 */
export const SEE_STEALTH = `${IMMUNE_PREFIX}stealth`
/** 攻擊不會被護衛改打的單位標籤。 */
export const IGNORE_GUARD = `${IMMUNE_PREFIX}guard`

/** 身上帶著這個旗標的第一筆狀態（照身上的順序；資料查不到的略過）。 */
export function flagStatus(view: Pick<BattleView, 'k'>, u: BattleUnit, flag: StatusFlag): BattleStatus | undefined {
  return u.statuses.find((s) => statusRuleOf(view.k.content, s.id)?.[flag] === true)
}

/** t 現在算不算 by 的敵方（hostileSide；不是自己）。 */
export const isHostileTo = (by: Pick<BattleUnit, 'id' | 'side' | 'puppet'>, t: Pick<BattleUnit, 'id' | 'side'>): boolean => t.id !== by.id && t.side === hostileSide(by)

/** 一個單位是不是這一場的人（替身不是：和人重疊的東西自己開火時的攻擊者）。 */
const isPerson = (view: Pick<BattleView, 'battle'>, u: BattleUnit): boolean => view.battle.units[u.id] === u

/**
 * by 單點指定 t 時，目標規則擋下的原因（潛行；M7-DD7）：t 是 by 的敵方、帶著潛行、by 沒有 immune:stealth。其餘是空的。
 * 功能自己挑目標時也可以問它（AI 的 targetWeight 問了：擋下的權重是 0）。
 */
export function targetBlocks(view: Pick<BattleView, 'k' | 'battle'>, by: BattleUnit, t: BattleUnit): string[] {
  const out: string[] = []
  // 看不到給的人（cannot_target_source）：不看 immune:stealth
  const lost = by.statuses.find((s) => s.by === t.id && t.id !== by.id && statusRuleOf(view.k.content, s.id)?.cannotTargetSource)
  if (lost) out.push(`${by.name}${statusRuleOf(view.k.content, lost.id)?.name ?? lost.id}中，單點指定不到${t.name}（範圍攻擊打得到）。`)
  if (!isHostileTo(by, t) || by.tags.includes(SEE_STEALTH) || !isPerson(view, t)) return out
  const st = flagStatus(view, t, 'stealth')
  if (!st) return out
  const name = statusRuleOf(view.k.content, st.id)?.name ?? st.id
  return [...out, `${t.name}${name}中，單點指定不到他（範圍攻擊打得到）。`]
}

/** 一個目標選項指到的敵方：人（unit）或掛著的東西（overlay 的那一方）。不是敵方的回傳 null。 */
function hostileOf(view: Pick<BattleView, 'battle'>, by: BattleUnit, target: BattleTarget): { unit?: BattleUnit; overlay?: boolean } | null {
  if ('unit' in target) {
    const u = view.battle.units[target.unit]
    return u && isHostileTo(by, u) ? { unit: u } : null
  }
  if ('overlay' in target) {
    const o = view.battle.overlays.find((x) => x.id === target.overlay)
    return o && !o.down && o.side === hostileSide(by) ? { overlay: true } : null
  }
  return null
}

/** 嘲諷擋下的原因：「要先打帶嘲諷的人：A、B。」 */
const tauntReason = (view: Pick<BattleView, 'k'>, taunters: BattleUnit[]): string => {
  const st = flagStatus(view, taunters[0]!, 'taunt')
  const name = st ? (statusRuleOf(view.k.content, st.id)?.name ?? st.id) : '嘲諷'
  return `${taunters.map((t) => t.name).join('、')}在${name}，這一步只能選${taunters.length > 1 ? '他們' : '他'}。`
}

/**
 * 一串目標選項套上目標規則（M7-DD7）：回傳新的陣列（每個選項是複本，blocks 多了原因；原本的不動）。
 *   1. 潛行：敵方帶潛行的人那一個選項加上 targetBlocks 的原因。
 *   2. 嘲諷：by 沒有 immune:taunt，而且敵方有帶嘲諷的人、他那一個選項現在沒有被擋（這一步打得到他）：其餘指到敵方的人與掛著的東西的選項加上原因。
 * 指到格子、節點、自己這一方的選項不動。
 */
export function targetRules(view: Pick<BattleView, 'k' | 'battle'>, by: BattleUnit, options: readonly BattleTargetOption[]): BattleTargetOption[] {
  const out = options.map((o) => {
    const h = hostileOf(view, by, o.target)
    const why = h?.unit ? targetBlocks(view, by, h.unit) : []
    return why.length ? { ...o, blocks: [...o.blocks, ...why] } : { ...o, blocks: [...o.blocks] }
  })
  if (by.tags.includes(IGNORE_TAUNT)) return out
  const taunters: BattleUnit[] = []
  for (const o of out) {
    const h = hostileOf(view, by, o.target)
    if (h?.unit && o.blocks.length === 0 && flagStatus(view, h.unit, 'taunt')) taunters.push(h.unit)
  }
  if (!taunters.length) return out
  const reason = tauntReason(view, taunters)
  return out.map((o) => {
    const h = hostileOf(view, by, o.target)
    if (!h || (h.unit && taunters.includes(h.unit))) return o
    return { ...o, blocks: [...o.blocks, reason] }
  })
}

/** 選人的 picks（kind 是 foe 或 unit 的）套上潛行（M7-DD7）：指到敵方潛行的人的選項加上原因。嘲諷不管 picks。回傳新的陣列。 */
export function pickRules(view: Pick<BattleView, 'k' | 'battle'>, by: BattleUnit, picks: readonly BattlePick[]): BattlePick[] {
  return picks.map((p) => {
    if (p.kind !== 'foe' && p.kind !== 'unit') return p
    let changed = false
    const options = p.options.map((o) => {
      const at = o.at && 'unit' in o.at ? view.battle.units[o.at.unit] : typeof o.value === 'string' ? view.battle.units[o.value] : undefined
      const why = at ? targetBlocks(view, by, at) : []
      if (!why.length) return o
      changed = true
      return { ...o, blocks: [...o.blocks, ...why] }
    })
    return changed ? { ...p, options } : p
  })
}

/**
 * by 這一步選的 picks 裡，被目標規則擋下的（選了潛行的敵人）：回傳原因（空的就是沒有）。battleAct 照它擋；其餘的 picks 照舊由行動自己的 run 判斷。
 */
export function pickRuleBlocks(view: Pick<BattleView, 'k' | 'battle'>, by: BattleUnit, picks: readonly BattlePick[], chosen: Record<string, unknown> | undefined): string[] {
  if (!chosen) return []
  const out: string[] = []
  for (const p of picks) {
    if (p.kind !== 'foe' && p.kind !== 'unit') continue
    const v = chosen[p.key]
    const u = typeof v === 'string' ? view.battle.units[v] : undefined
    if (u) out.push(...targetBlocks(view, by, u))
  }
  return out
}

/**
 * AI 與自動的東西（無人機、敵人的指揮）挑單位目標的候選（M7-DD7）：list 去掉單點指定不到的（潛行）；
 * by 沒有 immune:taunt 時，剩下的人裡有帶嘲諷、而且 reach(t) 成立（沒給 reach 就是都打得到）的，只留這幾個。
 */
export function aiCandidates(view: Pick<BattleView, 'k' | 'battle'>, by: BattleUnit, list: readonly BattleUnit[], reach?: (t: BattleUnit) => boolean): BattleUnit[] {
  const seen = list.filter((t) => targetBlocks(view, by, t).length === 0)
  if (by.tags.includes(IGNORE_TAUNT)) return seen
  const taunters = seen.filter((t) => isHostileTo(by, t) && !!flagStatus(view, t, 'taunt') && (!reach || reach(t)))
  return taunters.length ? taunters : seen
}
