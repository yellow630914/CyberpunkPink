// L5 戰鬥：代幣（M7-DD4，dev/adr/0051）。
// 單位身上「一段時間的東西」不只一個來源：核心的戰鬥狀態（unit.statuses）、技能的 buff（features/abilities 記在 ext）……
// 驅散（效果 unstatus、cleanse）、偷取（steal）、反轉（flip）與條件「帶著某一類」都要一起看，功能之間又不能互相 import，
// 所以每個來源在 k.battle.tokens 登記：列出身上的（list）、拿掉（remove）、搬給別人（take），會反轉的再給 flip。
// 核心的戰鬥狀態是內建的第一個來源（STATUS_TOKENS，createKernel 登記）；abilities 的 buff 登記 'buff'。
// 引爆（detonate）只對戰鬥狀態的持續傷害：detonateStatus。

import type { BattleStatus, BattleUnit } from '../types'
import type { ContentRegistry } from '../content/registry'
import { amount } from './effects'
import { unitTag } from './field'
import type { BattleRun } from './run'
import type { BattleStatusKind, StatusFlag } from './rules'
import { STATUS_TAG_PREFIX, stackMult, stacksOf, statusFlags, statusImmunity, statusIs, statusOppositeOf, statusRuleOf, statusTurnStart } from './rules'

/**
 * 單位身上的一個代幣（k.battle.tokensOf 列出來的一筆）。核心的戰鬥狀態、技能的 buff 各自回答；選擇子（tokenMatches）、
 * 驅散、偷取、反轉都照它。介面也可以照它畫「身上有什麼」。
 */
export interface BattleToken {
  /** 哪一個來源（k.battle.tokens 登記的 id）：核心的戰鬥狀態是 'status'（STATUS_TOKENS），技能的 buff 是 'buff' */
  source: string
  /** 這個來源裡的 id（狀態 id、buff 的 id）；同一個人身上同一個來源不重複 */
  id: string
  /** 給人看的名字 */
  name: string
  /** 種類（BATTLE_STATUS_KINDS）：驅散照它挑；buff 沒寫是 buff */
  kind: BattleStatusKind
  /** 記號（選擇子 tag:<字>）；沒有是空的 */
  tags: readonly string[]
  /** 幾層（1 以上） */
  stacks: number
  /** 算不算持續傷害（選擇子 dot） */
  dot: boolean
  /** 給的人（單位 id） */
  by?: string
  /** 反轉之後的名字（效果 flip）：沒有就是反轉不了（狀態沒有相反的、buff 沒有修正） */
  flipTo?: string
  /** 被反轉過（M7-DD7，UT2）：技能的 buff 反轉之後是 true，再反轉一次拿掉。戰鬥狀態反轉是換成相反的那一個，沒有這個鍵 */
  flipped?: true
  /** 目標規則的旗標（M7-DD7）：這個代幣是護衛、嘲諷、潛行（照 STATUS_FLAGS 的順序）；沒有就不帶這個鍵 */
  flags?: StatusFlag[]
}

/**
 * 一個代幣的來源（k.battle.tokens 登記）。每一個方法只管自己的那一種；核心的 removeToken、stealToken、flipToken 記「偷走」「反轉」那一拍，
 * 來源只在 remove 記自己的「結束了」（quiet 時不記）。
 */
export interface BattleTokenSource {
  /** 這個人身上這個來源的代幣，照身上的順序 */
  list(content: ContentRegistry, unit: BattleUnit): BattleToken[]
  /** 拿掉（解除；不做到期的效果）。layers 有給只拿掉那麼多層（疊不了的來源整筆拿掉）。回傳有沒有拿掉 */
  remove(run: BattleRun, unit: BattleUnit, id: string, o: { layers?: number; quiet?: boolean }): boolean
  /**
   * 整筆從 from 搬到 to 身上（偷取）：給的人換成 to、時間照資料重算、層數照搬。搬不過去（to 不吃、掛不上）回傳 false，from 身上不動。
   * 不記「偷走」那一拍（stealToken 記）
   */
  take(run: BattleRun, from: BattleUnit, to: BattleUnit, id: string): boolean
  /** 反轉成 list 給的 flipTo（by 是做反轉的人）。沒有這個方法的來源反轉不了。不記「反轉」那一拍（flipToken 記）。回傳有沒有反轉 */
  flip?(run: BattleRun, unit: BattleUnit, id: string, by: BattleUnit): boolean
}

/** 核心的戰鬥狀態這個來源的 id。 */
export const STATUS_TOKENS = 'status'

/** 這個代幣算不算這一類（選擇子：五種 kind、推導的 dot、tag:<字>；和 statusIs 同一套，只是看代幣）。 */
export function tokenMatches(tok: Pick<BattleToken, 'kind' | 'dot' | 'tags'>, sel: string): boolean {
  if (tok.kind === sel) return true
  if (sel === 'dot') return tok.dot
  if (sel.startsWith(STATUS_TAG_PREFIX)) return tok.tags.includes(sel.slice(STATUS_TAG_PREFIX.length))
  return false
}

/**
 * 核心的戰鬥狀態這個來源（createKernel 登記成 STATUS_TOKENS）：
 * list 照 unit.statuses（資料查不到的略過；護衛、嘲諷、潛行帶 flags，M7-DD7）；remove 是 run.removeStatus（不做 on_end）；
 * take 先看 to 吃不吃（免疫擋下就不搬），再從 from 拿掉、照一般的規則給 to（不擲豁免；層數、data、turnStart、n、dose 照搬，時間照資料重算，給的人是 to）；
 * flip 拿掉自己、給相反的那一種同樣的層數（照一般的規則，不擲豁免；給的人是做反轉的人）。
 */
export const statusTokens: BattleTokenSource = {
  list(content, unit) {
    const out: BattleToken[] = []
    for (const s of unit.statuses) {
      const rule = statusRuleOf(content, s.id)
      if (!rule) continue
      const opp = statusOppositeOf(content, s.id)
      const flags = statusFlags(rule)
      out.push({
        source: STATUS_TOKENS, id: s.id, name: rule.name, kind: rule.kind, tags: rule.tags ?? [], stacks: stacksOf(s), dot: statusIs(rule, s, 'dot'),
        ...(s.by ? { by: s.by } : {}), ...(opp ? { flipTo: statusRuleOf(content, opp)!.name } : {}), ...(flags.length ? { flags } : {}),
      })
    }
    return out
  },
  remove(run, unit, id, o) {
    return run.removeStatus(unit, id, o.quiet ?? false, o.layers)
  },
  take(run, from, to, id) {
    const st = from.statuses.find((s) => s.id === id)
    if (!st || to.out || run.isStandIn(to)) return false
    const rule = run.statusRule(id)
    if (statusImmunity(rule, to.tags, st)) return false
    run.removeStatus(from, id, true)
    run.applyStatus(to, id, {
      by: to, stacks: stacksOf(st), quiet: true,
      ...(st.data ? { data: { ...st.data } } : {}), ...(st.turnStart ? { turnStart: { ...st.turnStart } } : {}),
      ...(st.n ? { n: { ...st.n } } : {}), ...(st.dose ? { dose: { ...st.dose } } : {}),
    })
    return true
  },
  flip(run, unit, id, by) {
    const st = unit.statuses.find((s) => s.id === id)
    const to = statusOppositeOf(run.k.content, id)
    if (!st || !to || unit.out) return false
    run.removeStatus(unit, id, true)
    run.applyStatus(unit, to, { by, stacks: stacksOf(st), quiet: true })
    return true
  },
}

/** 找身上某個 id 的代幣：照登記的順序（核心的戰鬥狀態最先），第一個對到的。 */
export function findToken(run: Pick<BattleRun, 'k'>, unit: BattleUnit, id: string): BattleToken | undefined {
  return run.k.battle.tokensOf(run.k.content, unit).find((t) => t.id === id)
}

/** 解除一個代幣（效果 unstatus、cleanse 的 status）：交給它的來源（記「結束了」）。layers 有給只拿掉那麼多層。回傳有沒有拿掉。 */
export function removeToken(run: BattleRun, unit: BattleUnit, tok: Pick<BattleToken, 'source' | 'id'>, layers?: number): boolean {
  const src = run.k.battle.getTokenSource(tok.source)
  return !!src && src.remove(run, unit, tok.id, layers !== undefined ? { layers } : {})
}

/**
 * 偷一個代幣（效果 steal）：from 身上的整筆搬到 to 身上（來源的 take）。搬成了記一拍「某某偷走了某某的X（N 層）。」
 * （tag status，data { target: to, from, token, source, stolen: true, stacks?, status? }；戰鬥狀態另帶 status 是 id）。
 * 同一個人、有人退出、搬不過去回傳 false、不記拍。
 */
export function stealToken(run: BattleRun, from: BattleUnit, to: BattleUnit, tok: BattleToken): boolean {
  const src = run.k.battle.getTokenSource(tok.source)
  if (!src || from === to || from.out || to.out || !src.take(run, from, to, tok.id)) return false
  const layers = tok.stacks > 1 ? `（${tok.stacks} 層）` : ''
  run.say(`${unitTag(to)} 偷走了 ${unitTag(from)} 的${tok.name}${layers}。`, 'status', {
    target: to.id, from: from.id, token: tok.id, source: tok.source, stolen: true, ...(tok.stacks > 1 ? { stacks: tok.stacks } : {}), ...(tok.source === STATUS_TOKENS ? { status: tok.id } : {}),
  }, to)
  return true
}

/**
 * 反轉一個代幣（效果 flip）：先記一拍「某某的X被反轉成Y。」（tag status，data { target, token, source, flipped: Y }），再交給來源的 flip。
 * 反轉不了（沒有 flipTo、來源沒有 flip、帶著的人退出）回傳 false、不記拍。相反的那一種被免疫擋下時，原本的照樣沒了（來源的規則）。
 */
export function flipToken(run: BattleRun, unit: BattleUnit, tok: BattleToken, by: BattleUnit): boolean {
  const src = run.k.battle.getTokenSource(tok.source)
  if (!src?.flip || !tok.flipTo || unit.out) return false
  run.say(`${unitTag(unit)} 的${tok.name}被反轉成${tok.flipTo}。`, 'status', { target: unit.id, token: tok.id, source: tok.source, flipped: tok.flipTo, by: by.id }, by)
  return src.flip(run, unit, tok.id, by)
}

/** 引爆時「剩下幾個回合」算不出來的狀態（到戰鬥結束、到下一次攻擊、受傷、過載）當成幾個回合（M7-DD4，暫定；CORE_RULES 7.4 節）。 */
export const DETONATE_OPEN_TURNS = 3

/**
 * 一筆狀態還會再發作幾次（引爆用）：once 的是 1；到某人的回合開始或結束的是 until.turns（至少 1）；到第幾輪結束的是那一輪減現在這一輪加一；
 * 其餘（到戰鬥結束、到下一次某件事）是 DETONATE_OPEN_TURNS。
 */
export function statusTurnsLeft(run: Pick<BattleRun, 'battle' | 'statusRule'>, st: BattleStatus): number {
  if (run.statusRule(st.id).once) return 1
  const u = st.until
  if (u.at === 'turn_start' || u.at === 'turn_end') return Math.max(1, u.turns)
  if (u.at === 'round_end') return Math.max(1, u.round - run.battle.round + 1)
  return DETONATE_OPEN_TURNS
}

/** 引爆的結果：實際扣的生命、實際加的感載、算了幾個回合。 */
export interface DetonateResult {
  hp: number
  load: number
  turns: number
}

/**
 * 引爆一筆持續傷害（效果 detonate；M7-DD4，dev/adr/0051 第五節）：剩下的「每回合的量 × 層數（照層數乘的）× 剩下的回合（statusTurnsLeft）」乘 pct%（預設 100，四捨五入）
 * 一次結算，然後拿掉它（不做 on_end）。生命：turn_start 的扣血與 hp_dice 顆 d6（一次擲完），直接扣、不看護甲（和每回合的發作一樣），扣到 0 倒下（by 算擊倒的人）；
 * 感載：turn_start.load 照原樣（exact）、dose 每層每回合擲一次（照敏感度換算），歸給 by。
 * 記一拍「某某身上的X被引爆了。」（status.end，data { target, status, detonate: true, pct, turns, by? }），扣血再記一拍 damage（data.detonate）。
 * 身上沒有、不是持續傷害（statusIs 的 dot）、退出了、戰鬥分出結果了回傳 null。
 */
export function detonateStatus(run: BattleRun, unit: BattleUnit, id: string, o: { pct?: number; by?: BattleUnit } = {}): DetonateResult | null {
  const st = unit.statuses.find((s) => s.id === id)
  if (!st || unit.out || run.over || run.isStandIn(unit)) return null
  const rule = run.statusRule(id)
  if (!statusIs(rule, st, 'dot')) return null
  const turns = statusTurnsLeft(run, st)
  const mult = stackMult(rule, st)
  const pct = Math.max(0, o.pct ?? 100)
  const t = statusTurnStart(rule, st)
  const by = o.by
  const flat = Math.max(0, -(t?.hp ?? 0)) * mult * turns
  const dice = Math.max(0, t?.hpDice ?? 0) * mult * turns
  const hpWant = flat || dice ? Math.round(((flat + (dice > 0 ? run.d6(dice) : 0)) * pct) / 100) : 0
  const fixed = Math.round((Math.max(0, t?.load ?? 0) * mult * turns * pct) / 100)
  let rolled = 0
  if (st.dose && unit.load) {
    const giver = st.by ? run.battle.units[st.by] : undefined
    const n = st.n ? { ...st.n } : {}
    for (let i = 0; i < mult * turns; i++) rolled += Math.max(0, Math.round(amount({ run, user: giver ?? unit, n, unit }, st.dose.load)))
    rolled = Math.round((rolled * pct) / 100)
  }
  const layers = stacksOf(st) > 1 ? `（${stacksOf(st)} 層）` : ''
  run.removeStatus(unit, id, true)
  run.say(`${unitTag(unit)} 身上的${rule.name}${layers}被引爆了。`, 'status.end', { target: unit.id, status: id, detonate: true, pct, turns, ...(by ? { by: by.id } : {}) }, by)
  let hp = 0
  if (hpWant > 0 && unit.hp && !unit.out) {
    hp = Math.min(hpWant, unit.hp.now)
    unit.hp.now -= hp
    const at = run.beats.length
    run.say(`${unitTag(unit)} ${rule.name}（引爆）：生命 −${hp}。`, 'damage', { target: unit.id, amount: hp, status: id, detonate: true, left: unit.hp.now, ...(by ? { by: by.id } : {}) }, by)
    // 被擋下的（out.before）生命拉回 1，這一拍記的剩餘生命跟著改（同 beginTurn 的發作）
    if (unit.hp.now <= 0 && !run.setOut(unit, 'down', by) && !unit.out && run.beats[at]?.data) run.beats[at]!.data!.left = unit.hp.now
  }
  let load = 0
  const label = `${st.dose?.label ?? rule.name}引爆`
  if (fixed > 0 && !unit.out) load += run.addLoad(unit, fixed, by, { exact: true, label })
  if (rolled > 0 && !unit.out) load += run.addLoad(unit, rolled, by, { label })
  return { hp, load, turns }
}
