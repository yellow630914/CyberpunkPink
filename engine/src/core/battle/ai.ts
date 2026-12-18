// L5 戰鬥：敵人 AI 的骨架（ENEMIES 第 4 節）。沿用 ElondiaRPG 的做法：仇恨加權挑目標、替每個行動打分數、分數平方加權抽一個，
// 加上站位與掩體兩個因子。骨架是核心的（現實與內海共用）；每個行動值幾分寫在行動自己的 aiScore，撤退、投降與士氣由功能掛在 ai.step。
//
//   輪到一個敵人時，最多做 6 步，每一步：
//     1. 功能要不要先做一件事（想走嗎、招牌行動、啟動機體）   → ai.step 掛點
//     2. 站得好嗎？算目前那一格與相鄰格的位置分；換過去高出 1.5 以上 → 花行動點換位
//        位置分多一項：站在那一格有「一定要站在這裡才做得到」的行動（制伏）→ 行動自己的 aiSlotScore
//     3. 打誰？每個可及的目標算權重，加權抽一個
//     4. 做什麼？每個能做的行動打分數，分數平方加權抽
//   行動點不夠就停；沒用完的留到下回合。
//
// 打不動（0dd，dev/adr/0093；ENEMIES 4.1、4.3 節）：手上這一把對一個人打不出傷害（神經、快感打沒有橋的人）時，挑目標的權重 ×0、
// 用手上那一把攻擊一次的行動（weapon_attack）對他不列；全場都打不動就只剩別的行動（換武器、打遮蔽、監視；分數在各行動的 aiScore，
// 打遮蔽的挑法 aiCoverPlan 與換武器的挑法 aiSwapTo 在這裡，現實與內海的功能共用）。

import type { BattleInput, BattleSide, BattleTarget, BattleUnit, BattleWeapon, DamageType } from '../types'
import { BATTLE_SLOTS } from '../types'
import { weaponFxOf } from '../content/fx'
import { coverAt, coverLevel, distance, hostiles, hullTrack, hullWeaponBlock, isWounded, losingTurn, moveBlock, otherSide, sameTarget, unitAt, unitsOf, wielded } from './field'
import type { BattleActionDef, BattleView } from './registry'
import { actionCost, actionTarget, flashBlock, hullBlock, noTagsBlock } from './registry'
import { damageTypeOf } from './rules'
import type { BattleRun } from './run'
import { performAction } from './act'
import { aiCandidates, targetBlocks, targetRules } from './targeting'

/** 換位花的行動點（COMBAT_SYSTEM 1.3 節）。 */
export const MOVE_AP = 1
/** 換過去的位置分要高出這麼多才換（ENEMIES 第 4 節）。 */
export const REPOSITION_MARGIN = 1.5

const COVER_SCORE = [0, 0.75, 1.5]
const COVER_TARGET_MOD = [1.3, 1, 0.7]
/** 偏好 bridged（ENEMIES 4.1 節「有義體的人依義體數 ×1～2」）：每一件 +0.2，五件以上 ×2（暫定，dev/adr/0013 C12）。 */
export const BRIDGED_PER_PIECE = 0.2

/** 命中率低於這個（%）算「打不太中」：武器攻擊的分數 1、監視、打遮蔽的第二種情形（ENEMIES 4.3 節）。 */
export const AI_LOW_HIT = 35
/** 打遮蔽的分數（ENEMIES 4.3 節；0dd）：打不到任何人時 2.5；打得到的人命中率都低於 AI_LOW_HIT 時 2（排在監視 1.5 之前）。 */
export const AI_COVER_SCORE = { stuck: 2.5, lowHit: 2 } as const
/** 換武器的分數（ENEMIES 4.3 節；0dd）：手上這一把對場上每個人都打不出傷害、身上另一把打得出時。 */
export const AI_SWAP_SCORE = 3

/** 這一把打出去的傷害類型：武器的附帶效果或裝著的特殊彈寫了 type 的用它（攻擊時 attack.before 也是這樣換的），否則是武器自己的。 */
export function weaponDamageType(view: Pick<BattleView, 'k'>, w: BattleWeapon): DamageType {
  const t = weaponFxOf(view.k.content, w)?.type
  return typeof t === 'string' && t ? (t as DamageType) : w.type
}

/**
 * 這一把打在 t 身上打不打得出傷害（ENEMIES 4.1 節「打不出傷害」；0dd）：和 run.damage 一開頭的判斷同一條——
 * 感載類而且要橋的（神經、快感）打沒有感載（沒有橋）的人是 0；其餘感載類要他有感載、或有吃感載的機體；生命類要他有生命、或有吃生命的機體（開艙的機體不吃）。
 * 只看傷害打不打得到那一條軌，不看護甲擋不擋得下。
 */
export function weaponHarms(view: Pick<BattleView, 'k'>, w: BattleWeapon, t: BattleUnit): boolean {
  const type = damageTypeOf(view.k.content, weaponDamageType(view, w))
  const hull = !!t.hull && !t.hull.open && hullTrack(t.hull) === type.track
  if (type.track === 'load') return type.needsBridge ? !!t.load : !!t.load || hull
  return !!t.hp || hull
}

/**
 * 手上這一把現在打得到、也打得出傷害的對手（打遮蔽的條件用；0dd）。at 是假設他站在哪一格（位置分用；沒給是他現在那一格）。
 * 近戰只算近身的（距離 1；COMBAT_SYSTEM 2.3 節）；槍的射程是軟的（遠了只是命中變差），不擋。打不出傷害的（weaponHarms）不算。
 */
export function weaponTargets(view: BattleView, u: BattleUnit, at = u.slot): BattleUnit[] {
  const w = wielded(u)
  if (!w) return []
  const melee = w.traits.includes('melee')
  return hostiles(view.battle, u).filter((t) => (!melee || distance({ slot: at }, t) === 1) && weaponHarms(view, w, t))
}

/** 一格的遮蔽打不打得壞：有遮蔽（暴露沒有東西可打）、不是煙霧與人群這種打不破的。 */
const breakable = (view: BattleView, side: BattleSide, slot: number): boolean => {
  const c = coverAt(view.battle, side, slot)
  return c.level > 0 && !c.soft
}

/**
 * 敵人 AI 要不要打遮蔽、打哪一格、值幾分（ENEMIES 4.3 節「打遮蔽」；0dd，dev/adr/0093）。現實的打遮蔽與內海的打牆共用。沒有該打的回傳 null。
 *   1. 手上這一把打不到任何人（weaponTargets 是空的：近戰沒有人近身，或對每個人都打不出傷害），對方第 1 格空著、有打得壞的遮蔽：打那一格，2.5。
 *   2. 打得到的人命中率都低於 AI_LOW_HIT（和監視同一個門檻）：打命中率最高的那個人站的那一格，2。
 *      他自己吃不到那一格的遮蔽（開著機甲的人永遠暴露）、那一格是暴露或打不破（煙霧）時不打（照原本的行動）。
 * 近戰只打得到對方第 1 格，而且自己要站在第 1 格。被遠端操控的回合不打（他的敵人是自己這一方）。
 * at：假設他站在哪一格（位置分問近戰換到第 1 格之後有沒有遮蔽可打）；at 不是他現在那一格時只看第一種（命中率要站過去才算得準）。
 */
export function aiCoverPlan(view: BattleView, u: BattleUnit, at = u.slot): { side: BattleSide; slot: number; score: number } | null {
  const w = wielded(u)
  if (!w || u.puppet) return null
  const side = otherSide(u.side)
  const melee = w.traits.includes('melee')
  const reach = (slot: number): boolean => !melee || (at === 1 && slot === 1)
  const can = weaponTargets(view, u, at)
  if (!can.length) {
    return !unitAt(view.battle, side, 1) && breakable(view, side, 1) && reach(1) ? { side, slot: 1, score: AI_COVER_SCORE.stuck } : null
  }
  if (at !== u.slot) return null
  const chances = can.map((t) => ({ t, chance: view.hitChance(u, t) }))
  if (chances.some((x) => x.chance >= AI_LOW_HIT)) return null
  const best = chances.reduce((a, b) => (b.chance > a.chance ? b : a))
  const slot = best.t.slot
  if (view.coverOf(best.t) === 0 || !breakable(view, side, slot) || !reach(slot)) return null
  return { side, slot, score: AI_COVER_SCORE.lowHit }
}

/**
 * 換武器換上哪一把（ENEMIES 4.3 節「換武器」；0dd）：手上這一把對場上每個對手都打不出傷害時，身上第一把（照順序）對至少一個人打得出、
 * 現在拿得起來的（機體沒有停機、沒被打掉）回傳它的位置；不用換或沒得換回傳 null。
 */
export function aiSwapTo(view: BattleView, u: BattleUnit): number | null {
  const w = wielded(u)
  const foes = hostiles(view.battle, u)
  if (!foes.length || (w && foes.some((t) => weaponHarms(view, w, t)))) return null
  const i = u.weapons.findIndex((x, i) => i !== u.wield && !hullWeaponBlock(u, x) && foes.some((t) => weaponHarms(view, x, t)))
  return i >= 0 ? i : null
}

/** 這把武器從這一格打得到幾個目標（在適用距離內）。 */
function reachable(view: BattleView, u: BattleUnit, slot: number): number {
  const w = wielded(u)
  if (!w) return 0
  return unitsOf(view.battle, otherSide(u.side)).filter((t) => {
    const d = distance({ slot }, t)
    return d >= w.range[0] && d <= w.range[1]
  }).length
}

/**
 * 站在 slot 那一格，有沒有「一定要站在這裡才做得到」而且值得做的行動（制伏、內海的釘住）：問每個行動的 aiSlotScore，取最高的。
 * 只問這個單位有的、付得起的（要換過去的再加換位的 1 點）、行動自己的條件（blocks）都過的行動。
 */
function slotActionScore(view: BattleView, u: BattleUnit, slot: number): number {
  let best = 0
  for (const def of view.k.battle.actionsFor(view.battle.mode)) {
    if (!def.aiSlotScore || (def.has && !def.has(view, u))) continue
    const cost = actionCost(view, u, def)
    if (flashBlock(view, u, cost) || hullBlock(u, def) || noTagsBlock(view, u, def)) continue
    if (!view.canAfford(u, { ...cost, ap: cost.ap + (slot === u.slot ? 0 : MOVE_AP) })) continue
    if (def.blocks?.(view, u).length) continue
    best = Math.max(best, def.aiSlotScore(view, u, slot))
  }
  return best
}

/**
 * 位置分（ENEMIES 4.2 節）＝ 偏好格 2（每差一格 −1）＋ 遮蔽（掩體 1.5、半掩 0.75）× cover_use ×（受傷時 ×2）
 * ＋ 武器打得到的目標數 × 0.5 − 在第 1 格而不是近戰型 2
 * ＋ 站在那一格才做得到的行動（制伏：4；行動的 aiSlotScore）。
 * 遮蔽只看那一格本身的（預測換位之後；姿態給的 cover_level 要站到那一格才問得到，不算進預測）。
 * 最後一項是設計書沒有寫的（dev/adr/0014）：沒有它，要抓人的敵人拿著神經槍會先往後退，退開之後就不在近身、永遠輪不到制伏。
 */
export function positionScore(view: BattleView, u: BattleUnit, slot: number): number {
  const prefer = u.ai?.prefer_slots?.length ? u.ai.prefer_slots : [u.slot]
  const off = Math.min(...prefer.map((p) => Math.abs(p - slot)))
  const melee = !!wielded(u)?.traits.includes('melee')
  const cover = COVER_SCORE[coverLevel(coverAt(view.battle, u.side, slot))]! * (u.ai?.coverUse ?? 0.5) * (isWounded(u) ? 2 : 1)
  return 2 - off + cover + reachable(view, u, slot) * 0.5 - (slot === 1 && !melee ? 2 : 0) + slotActionScore(view, u, slot)
}

/**
 * 挑目標的權重（ENEMIES 4.1 節）＝（floor ＋ 仇恨 × focus）× 距離修正 × 遮蔽修正 × 偏好修正。
 * 仇恨是那個人這一場造成的傷害（每 10 點算 1）。最後乘上 ai_target_pct 的修正（候選人身上的加減百分點，−100 是不挑他）。
 */
/**
 * 這個單位現在偏好打誰（M7-engine-followups-5，X7）：身上有 ai.prefer_by_tag 的某個標籤就用那個（換色的蕾絲：lace:pink、lace:black 各一種），
 * 都沒有用 ai.prefer。
 */
export function preferOf(u: Pick<BattleUnit, 'tags' | 'ai'>): string | undefined {
  const by = u.ai?.prefer_by_tag
  if (by) for (const [tag, v] of Object.entries(by)) if (u.tags.includes(tag)) return v
  return u.ai?.prefer
}

export function targetWeight(view: BattleView, u: BattleUnit, t: BattleUnit, o: { ignorePct?: boolean; ignoreHarm?: boolean } = {}): number {
  // 目標規則（M7-DD7）：單點指定不到的（潛行）權重是 0，ignorePct 也不會把他撿回來
  if (targetBlocks(view, u, t).length) return 0
  const ai = u.ai
  const w = wielded(u)
  // 打不出傷害（0dd；ENEMIES 4.1 節）：手上這一把對他打不出傷害（神經、快感打沒有橋的人）×0。ignoreHarm 是「當成沒有這一條」（全場都打不動時，見 aiStep）
  if (w && !o.ignoreHarm && !weaponHarms(view, w, t)) return 0
  const base = (ai?.floor ?? 1) + ((t.uses.threat ?? 0) / 10) * (ai?.focus ?? 1)
  let range = 1
  if (w) {
    const d = distance(u, t)
    const out = d < w.range[0] ? w.range[0] - d : d > w.range[1] ? d - w.range[1] : 0
    range = 0.6 ** out
  }
  const cover = COVER_TARGET_MOD[view.coverOf(t)]!
  let prefer = 1
  const byLoad = ai?.mode === 'neural' || ai?.mode === 'capture'
  const want = preferOf(u)
  if (want === 'weakest') {
    const m = byLoad && t.load ? 1 - (t.layers * t.load.max + t.load.now) / ((t.layersMax + 1) * t.load.max) : t.hp ? t.hp.now / t.hp.max : 1
    prefer = 1 + 2 * (1 - Math.max(0, Math.min(1, m)))
  } else if (want === 'overloaded') prefer = losingTurn(t) ? 3 : 1
  else if (want === 'leader') prefer = t.actor && t.actor === view.state.pc ? 2 : 1
  else if (want === 'nearest') prefer = unitsOf(view.battle, t.side).every((x) => distance(u, x) >= distance(u, t)) ? 2 : 1
  // 有義體的人依義體數 ×1～2（拆體客、改造師型）：沒有義體的是 ×1
  else if (want === 'bridged') prefer = 1 + Math.min(1, Math.max(0, t.cyber ?? 0) * BRIDGED_PER_PIECE)
  // ai_target_pct：候選人身上的加減（−100 就是不挑他）。ignorePct 是「當成沒有這個修正」（候選全部都是 0 的時候，見 aiStep）
  const pct = o.ignorePct ? 0 : view.mods('ai_target_pct', t, u).reduce((sum, p) => sum + p.value, 0)
  return Math.max(0, base * range * cover * prefer * Math.max(0, 1 + pct / 100))
}

function tryReposition(run: BattleRun, u: BattleUnit): boolean {
  if (u.uses['turn:ai_moved'] || u.ap.now < MOVE_AP) return false
  const here = positionScore(run, u, u.slot)
  const options = [u.slot - 1, u.slot + 1]
    .filter((s) => s >= 1 && s <= BATTLE_SLOTS && !moveBlock(run.battle, u, s, run.cannotMove(u), (x) => run.holdsSlot(x)))
    // 不把隊友擠出他比較好的位置：只換到空格，或和隊友交換之後他不會變差
    .filter((s) => {
      const mate = unitAt(run.battle, u.side, s)
      return !mate || positionScore(run, mate, u.slot) >= positionScore(run, mate, s)
    })
    .map((s) => ({ s, score: positionScore(run, u, s) }))
    .sort((a, b) => b.score - a.score)
  const best = options[0]
  if (!best || best.score - here < REPOSITION_MARGIN) return false
  run.spend(u, { ap: MOVE_AP })
  u.uses['turn:ai_moved'] = 1
  run.move(u, best.s)
  return true
}

/** 這個行動現在對這個目標做不做得到；做得到就回傳要用的目標。 */
function usable(run: BattleRun, u: BattleUnit, def: BattleActionDef, enemy: BattleUnit | null): { target: BattleTarget | null } | null {
  if (def.has && !def.has(run, u)) return null
  const cost = actionCost(run, u, def)
  if (!run.canAfford(u, cost) || flashBlock(run, u, cost) || hullBlock(u, def) || noTagsBlock(run, u, def)) return null
  if (def.blocks?.(run, u).length) return null
  if (actionTarget(def, run) === 'none') return { target: null }
  const want = def.aiTarget ? def.aiTarget(run, u, enemy) : enemy ? { unit: enemy.id } : null
  if (!want) return null
  // 打不出傷害（0dd；ENEMIES 4.1、4.3 節）：用手上那一把攻擊一次的行動，手上這一把對那個人打不出傷害（神經、快感打沒有橋的人）就不列——不空開槍
  if (def.tags?.includes('weapon_attack') && 'unit' in want) {
    const w = wielded(u)
    const t = run.battle.units[want.unit]
    if (w && t && !weaponHarms(run, w, t)) return null
  }
  // 目標規則（M7-DD7）：和玩家的選單同一套（潛行灰掉、打得到帶嘲諷的人時其餘的敵方灰掉）
  const ok = targetRules(run, u, def.targets?.(run, u) ?? []).find((o) => sameTarget(o.target, want))
  return ok && ok.blocks.length === 0 ? { target: want } : null
}

/** 這個敵人 AI 有沒有哪個會打分數的行動現在打得到 t（usable 指定的就是他）：嘲諷「打得到才算」用它。 */
function aiReaches(run: BattleRun, u: BattleUnit, t: BattleUnit): boolean {
  return run.k.battle.actionsFor(run.battle.mode).some((def) => {
    if (!def.aiScore) return false
    const use = usable(run, u, def, t)
    return !!use?.target && 'unit' in use.target && use.target.unit === t.id
  })
}

/**
 * AI 做一步。回傳有沒有做事；沒有（沒事可做、行動點不夠、已經做滿六步）就由呼叫的人結束他的回合。
 * 花費與行動的結算都在這裡（performAction：和玩家的一步同一條路，花費的修正與 action.done 掛點都一樣）；收尾（監視、補位、結果）由呼叫的人做。
 */
export function aiStep(run: BattleRun, u: BattleUnit): boolean {
  const b = run.battle
  if (run.over || u.out || b.aiSteps >= run.n.aiMaxSteps) return false
  b.aiSteps += 1
  // 1. 功能先做：撤退、投降、士氣、招牌行動、啟動機體
  if (run.k.battle.emit('ai.step', { run, unit: u })) return true
  if (u.out || run.over || u.ap.now <= 0) return false
  // 2. 站得好嗎
  if (tryReposition(run, u)) return true
  // 3. 打誰
  // 被遠端操控的回合（u.puppet）：目標挑自己這一方的別人（hostiles）
  // 目標規則（M7-DD7；targeting.ts 的 aiCandidates）：潛行的不挑；有帶嘲諷、而且有行動打得到他的人時，只在這幾個人裡挑。
  // 一個都挑不到（敵方全部潛行）就是沒有敵人：只剩不指定目標的行動
  const foes = aiCandidates(run, u, hostiles(b, u), (t) => aiReaches(run, u, t))
  // 每個候選的權重都是 0（ai_target_pct 把場上的人全部排除了）時當成沒有這個修正：除非他是唯一打得到的目標，否則不挑他。
  // 還是全部 0（手上這一把對每個人都打不出傷害，0dd）：再當成沒有「打不出傷害」這一條挑一個，給不用手上這一把的行動（招牌行動、制伏……）；
  // 用手上這一把攻擊的行動對他照樣不列（usable）
  const pickFoe = (o: { ignorePct?: boolean; ignoreHarm?: boolean }) => run.pick(foes, (t) => targetWeight(run, u, t, o))
  const enemy = foes.length ? (pickFoe({}) ?? pickFoe({ ignorePct: true }) ?? pickFoe({ ignoreHarm: true }) ?? pickFoe({ ignorePct: true, ignoreHarm: true }) ?? foes[0]!) : null
  // 4. 做什麼：分數平方加權抽
  const options: Array<{ def: BattleActionDef; target: BattleTarget | null; input: BattleInput; score: number }> = []
  for (const def of run.k.battle.actionsFor(b.mode)) {
    if (!def.aiScore) continue
    const use = usable(run, u, def, enemy)
    if (!use) continue
    // 花費可以看這一步的目標（替別人做比較貴）：照實際要送的這一步再確認付得起
    const pick = def.aiPick?.(run, u, enemy) ?? null
    const input: BattleInput = { action: def.id, ...(use.target ? { target: use.target } : {}), ...(pick ? { pick } : {}) }
    if (!run.canAfford(u, actionCost(run, u, def, input))) continue
    const score = def.aiScore(run, u, enemy)
    if (score !== null && score > 0) options.push({ def, target: use.target, input, score })
  }
  const choice = run.pick(options, (o) => o.score * o.score)
  if (!choice) return false
  // 現在鎖定誰：這一步行動指定的單位，沒有指定（不針對誰的行動）就是剛挑的那個
  const locked = choice.target && 'unit' in choice.target ? choice.target.unit : enemy?.id
  if (locked !== undefined) u.lock = locked
  performAction(run, u, choice.def, choice.target, choice.input)
  return true
}
