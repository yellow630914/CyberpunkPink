// L5 戰鬥核心：畫面看到的戰鬥（M7-engine-followups-3 第 7 項；M7-plan 9.30 EA (b)；COMBAT_SYSTEM 第 10 節；dev/adr/0033 第七節）。
//
// 平常敵方藏三樣：狀態、buff（功能登記的祕密資料，k.battle.secret）、確切的耐久（生命、感載、機體、和人重疊的東西只給量條的比例）；
// 攤開（battle.field 的 reveal:<方>，效果 reveal 寫；field.ts 的 revealed）之後那一方全部照實。
// 藏起來的單位身上，看的人那一方放的戰鬥狀態照樣留著（BattleStatus.by 的單位在 viewer 那一方；剩幾回合、層數一起；使用者 2026-12-18，0kw）：
// 自己打上去的標記、停用、壓制看得到，敵方自己給自己的與沒寫 by 的照樣藏。現實、內海、機甲同一條。
// 單一目標看穿（0km-W1 G6-i：探針、掃描器）：帶著標籤 revealed 的戰鬥狀態的那一個人也照實（unitRevealed，Game.battleShown 用 rules.ts 的 statusRevealed）。
// 只是給畫面的一份複本：不動狀態、不影響規則（命中率、AI、效果照舊讀真的數字）；現實、內海、機甲都走同一個函式。
// 戰鬥紀錄（擲骰與結果的每一拍）不在這裡過濾（dev/adr/0033 第七節的取捨）。

import type { BattleMeter, BattleOverlay, BattleSide, BattleState, BattleStatus, BattleUnit } from '../types'
import { clone } from '../util/clone'
import { revealed } from './field'

/** 藏起來的量條一格是幾 %（量條只給比例，五個百分點一格）。 */
export const SHOWN_BAR_STEP = 5

/**
 * 藏起來的量條：{ now: 百分比, max: 100 }，五個百分點一格。歸零是 0、滿的是 100；其餘夾在 5～95（還有一點就不畫成空的，少了一點就不畫成滿的）。
 * max 不是正數的照 0。
 */
export function shownBar(m: BattleMeter): BattleMeter {
  if (!(m.max > 0) || m.now <= 0) return { now: 0, max: 100 }
  if (m.now >= m.max) return { now: 100, max: 100 }
  const pct = Math.round((m.now / m.max) * (100 / SHOWN_BAR_STEP)) * SHOWN_BAR_STEP
  return { now: Math.min(100 - SHOWN_BAR_STEP, Math.max(SHOWN_BAR_STEP, pct)), max: 100 }
}

/** 畫面看到的一個單位：藏起來的多 hidden: true（量條是比例；狀態只剩看的人那一方放的；沒有 buff、重創、姿態、監視）。 */
export type ShownUnit = BattleUnit & { hidden?: true }
/** 畫面看到的一個和人重疊的東西：藏起來的多 hidden: true（生命是比例）。 */
export type ShownOverlay = BattleOverlay & { hidden?: true }

/** 畫面看到的戰鬥（Game.battleShown）。 */
export interface ShownBattle extends Omit<BattleState, 'units' | 'overlays'> {
  units: Record<string, ShownUnit>
  overlays: ShownOverlay[]
  /** 看的人是哪一方（玩家是 ally） */
  viewer: BattleSide
  /** 每一方的細節現在攤不攤開給看的人：自己這一方永遠是 true；對面要攤開（reveal:<方>）才是 true */
  revealed: Record<BattleSide, boolean>
}

/** side 這一方的細節對 viewer 藏不藏：不是自己這一方、也沒有攤開。 */
export function hiddenFrom(b: Pick<BattleState, 'field'>, side: BattleSide, viewer: BattleSide = 'ally'): boolean {
  return side !== viewer && !revealed(b, side)
}

/**
 * 這一筆戰鬥狀態是不是 viewer 那一方的人放的（0kw）：BattleStatus.by 的單位在 b.units 裡、而且在 viewer 那一方。
 * 沒寫 by 的、給的人已經不在 units 裡的都不算。藏起來的單位身上只留這種（shownBattle）。
 */
export function placedBySide(b: Pick<BattleState, 'units'>, s: Pick<BattleStatus, 'by'>, viewer: BattleSide): boolean {
  return s.by !== undefined && b.units[s.by]?.side === viewer
}

/**
 * 藏一個單位的複本（hideExt 是功能登記的祕密資料怎麼藏；沒給就不動 ext）。
 * keep 回 true 的狀態照實留著（shownBattle 帶「看的人那一方放的」，placedBySide）；沒給就一筆都不留。
 */
export function hideUnit(u: BattleUnit, hideExt?: (ext: Record<string, unknown>, u: BattleUnit) => Record<string, unknown>, keep?: (s: BattleStatus) => boolean): ShownUnit {
  const c = clone(u)
  const out: ShownUnit = { ...c, hidden: true, statuses: keep ? c.statuses.filter(keep) : [], wounds: {} }
  if (u.hp) out.hp = shownBar(u.hp)
  if (u.load) out.load = shownBar(u.load)
  if (u.hull) out.hull = { ...out.hull!, hp: shownBar(u.hull.hp) }
  delete out.stance
  delete out.watch
  if (hideExt) out.ext = hideExt(out.ext, u)
  return out
}

/** 藏一個和人重疊的東西的複本：生命只給比例。 */
export function hideOverlay(o: BattleOverlay): ShownOverlay {
  return { ...clone(o), hidden: true, hp: shownBar(o.hp) }
}

/**
 * 畫面看到的戰鬥（見檔頭）：複製一份，viewer 看不到細節的那一方（hiddenFrom）每個單位與和人重疊的東西換成藏過的；
 * 藏過的單位身上留著 viewer 那一方放的戰鬥狀態（placedBySide；0kw）。
 * hideExt 是 k.battle.hideExt（功能登記的祕密資料；Game.battleShown 帶進來）。unitRevealed 回 true 的單位照實（單一目標看穿；沒給就沒有）。
 * 純函式：不動傳進來的戰鬥。
 */
export function shownBattle(b: BattleState, viewer: BattleSide = 'ally', hideExt?: (ext: Record<string, unknown>, u: BattleUnit) => Record<string, unknown>, unitRevealed?: (u: BattleUnit) => boolean): ShownBattle {
  const c = clone(b)
  const units: Record<string, ShownUnit> = {}
  const mine = (s: BattleStatus): boolean => placedBySide(b, s, viewer)
  for (const [id, u] of Object.entries(c.units)) units[id] = hiddenFrom(b, u.side, viewer) && !unitRevealed?.(b.units[id]!) ? hideUnit(u, hideExt, mine) : u
  const overlays: ShownOverlay[] = c.overlays.map((o) => (hiddenFrom(b, o.side, viewer) ? hideOverlay(o) : o))
  const revealedBy: Record<BattleSide, boolean> = { ally: !hiddenFrom(b, 'ally', viewer), foe: !hiddenFrom(b, 'foe', viewer) }
  return { ...c, units, overlays, viewer, revealed: revealedBy }
}
