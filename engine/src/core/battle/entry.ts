// L5 戰鬥：開打前，誰上得了這個戰場（0dk；dev/adr/0097；CYBERSPACE 2.3 節「誰能進」）。
// 純查詢，不改狀態。核心的開打（startBattle）不讀它：要過濾我方的功能自己問（任務的 netfight 先用；委託的內海階段、潛網、迷宮館之後要統一時接這裡）。
//   1. 戰場沒有生命那一條（內海只有感載），而這個人明寫沒有橋（ext.bridge 是 null，和 unitFromActor 的 unbridged 同一條）：他在這裡一條軌都沒有 →「沒有橋」。
//   2. 內海戰場、身上有還沒過期的燒傷（狀況 net_burn：在網內倒下之後一段時間）→「剛在網內倒下，還在燒傷中」。和潛入（netrun、委託、迷宮館）同一條規則、逐人擋；帶潛也繞不過（v0.1.7 F13）。
//   3. 戰場寫了 entry（內海：deck_grade）而且有人註冊那個衍生數值：數值不大於 0 → entry.lack（「沒有甲板」）。沒有人註冊就不看。
// 租來的、借來的（帶潛）甲板都算：deck_grade 由 features/deck 算，已經包含它們。
//
// 一場的帶潛（0dn；dev/adr/0099；CYBERSPACE 2.3 節「被帶潛：借用對方的構裝槽」）：開戰的功能問 battleEntrants 時給 escort（要帶的人），
// 這幾個人缺的只是戰場的 entry（甲板）時照樣上場，記在 escorted；沒有橋的、還在燒傷中的照舊進不來（帶潛借的是構裝槽，不是橋）。
// 借來的位置寫在開戰設定的 origin.ext.escort（BattleEscort，這裡定格式與讀法 battleEscortOf）：features/deck 在 unit.ready 把它裝到那幾個人的單位上，
// 只在這一場；角色身上的甲板狀態不動（戰後照舊沒有甲板）。

import type { ActorId, BattleOrigin, GameState } from '../types'
import { isRecord } from '../util/sanitize'
import { toMinutes } from '../util/time'
import type { BattleKernel } from './registry'
import { modeOf } from './rules'

/** 沒有橋的人缺的東西（給原因句用）。 */
export const NO_BRIDGE_LACK = '沒有橋'

/** 在網內倒下之後的燒傷（狀況的 id；netcombat、netrun 寫的，until 是可以再潛入的時刻；CYBERSPACE 6.7 節）。 */
export const NET_BURN = 'net_burn'

/** 燒傷還要多久才能再潛入（分鐘）：沒有燒傷或已經過期是 0；沒有寫到什麼時候是 Infinity。 */
export function netBurnLeft(state: GameState, actor: ActorId): number {
  const now = toMinutes(state.time)
  return Math.max(0, ...(state.actors[actor]?.conditions ?? []).filter((c) => c.id === NET_BURN).map((c) => (c.until === undefined ? Infinity : c.until - now)))
}

const spanOf = (min: number): string => [min >= 60 ? `${Math.floor(min / 60)} 小時` : '', min % 60 > 0 ? `${min % 60} 分鐘` : ''].filter(Boolean).join(' ')

/** 一個人上不了這個戰場：缺的東西與給玩家看的一句完整的話。 */
export interface BattleEntryBlock {
  id: ActorId
  /** 缺什麼（「沒有甲板」「沒有橋」「剛在網內倒下，還在燒傷中（還要 40 分鐘）」） */
  lack: string
  /** 「{誰}{缺的}，不能在{戰場名}戰鬥。」主角寫「你」，別人寫名字 */
  why: string
}

type EntryKernel = Pick<BattleKernel, 'content' | 'stats'>

/** 原因句裡的「誰」：主角是「你」，別人是名字（沒有名字用 id）。 */
export const entryWho = (state: GameState, actor: ActorId): string => (actor === state.pc ? '你' : state.actors[actor]?.name || actor)

/** 上不了的那一條是哪一種：bridge 沒有橋（帶潛也幫不了）、burn 還在燒傷中（帶潛也幫不了）、entry 戰場的 entry（甲板；帶潛借得到）。 */
type EntryRule = 'bridge' | 'burn' | 'entry'

function entryCheck(k: EntryKernel, state: GameState, actor: ActorId, modeId: string): { block: BattleEntryBlock; rule: EntryRule } | null {
  const a = state.actors[actor]
  const mode = modeOf(k.content, modeId)
  if (!a || !mode) return null
  const block = (lack: string): BattleEntryBlock => ({ id: actor, lack, why: `${entryWho(state, actor)}${lack}，不能在${mode.name}戰鬥。` })
  if (!mode.tracks.includes('hp') && a.ext.bridge === null) return { block: block(NO_BRIDGE_LACK), rule: 'bridge' }
  // 要在 entry（甲板）之前問：帶潛放行的是缺甲板那一條，排在後面的話沒有甲板的人就帶著燒傷進去了
  const burn = mode.layer === 'net' ? netBurnLeft(state, actor) : 0
  if (burn > 0) return { block: block(`剛在網內倒下，還在燒傷中${Number.isFinite(burn) ? `（還要 ${spanOf(burn)}）` : ''}`), rule: 'burn' }
  if (mode.entry && k.stats.hasStat(mode.entry.stat) && k.stats.stat(state, actor, mode.entry.stat) <= 0) return { block: block(mode.entry.lack), rule: 'entry' }
  return null
}

/** 這個人上不上得了這個戰場：上得了是 null。查不到戰場或角色也是 null（不擋；開打時照舊丟錯）。不看帶潛（帶潛是 battleEntrants 的 escort）。 */
export function battleEntryBlock(k: EntryKernel, state: GameState, actor: ActorId, modeId: string): BattleEntryBlock | null {
  return entryCheck(k, state, actor, modeId)?.block ?? null
}

/** battleEntrants 的選項。 */
export interface BattleEntryOpts {
  /**
   * 這一場被帶潛的人（0dn；CYBERSPACE 2.3 節「被帶潛」）：他們缺的只是戰場的 entry（甲板）時照樣上場，記在回傳的 escorted。
   * 沒有橋的、還在燒傷中的照舊進不來；本來就上得了的不算被帶（不在 escorted）。給了這一欄（空陣列也算）回傳才有 escorted。
   */
  escort?: readonly ActorId[]
}

/**
 * 一隊人裡上得了這個戰場的（照原本的順序）與上不了的（一人一筆）。給了 opts.escort 時多回 escorted：in 裡面靠帶潛才上得了的人（照 in 的順序）。
 */
export function battleEntrants(k: EntryKernel, state: GameState, ids: readonly ActorId[], modeId: string, opts: BattleEntryOpts = {}): { in: ActorId[]; out: BattleEntryBlock[]; escorted?: ActorId[] } {
  const out: BattleEntryBlock[] = []
  const ok: ActorId[] = []
  const escorted: ActorId[] = []
  for (const id of ids) {
    const c = entryCheck(k, state, id, modeId)
    if (c && c.rule === 'entry' && opts.escort?.includes(id)) {
      ok.push(id)
      escorted.push(id)
    } else if (c) out.push(c.block)
    else ok.push(id)
  }
  return opts.escort ? { in: ok, out, escorted } : { in: ok, out }
}

// ---- 一場的帶潛：開戰設定的 origin.ext.escort ----

/** origin.ext 裡帶潛那一筆的鍵。 */
export const ESCORT_EXT = 'escort'

/**
 * 一場的帶潛：借來的位置（開戰的功能寫進 setup.origin.ext.escort；features/deck 在 unit.ready 讀）。只在這一場：角色身上的甲板狀態不動。
 * 借來的位置和帶潛（deck.lend）一樣：不能裝快駭程式、不帶腳本；件數照 deck_rule 的 carry_slots（deck 裝的時候算，超過的後面不裝）。
 */
export interface BattleEscort {
  /** 帶的人（給玩家看的名字；開戰那一拍「{by}帶你潛」） */
  by: string
  /** 被帶的人（battleEntrants 回的 escorted） */
  to: ActorId[]
  /** 借來的位置照幾級（構裝的等級照甲板夾的規則夾在這裡）：1～5 */
  grade: number
  /** 借來的位置的防火牆（抵擋快駭）：0 以上的整數 */
  firewall: number
  /** 借來的位置裝著的構裝（construct 的 id，照槽的順序） */
  constructs: string[]
}

const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v)
const isId = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0

/** 一場戰鬥的帶潛（讀 origin.ext.escort，格式不對或沒有人被帶是 null）。 */
export function battleEscortOf(origin: Pick<BattleOrigin, 'ext'> | undefined): BattleEscort | null {
  const e = origin?.ext?.[ESCORT_EXT]
  if (!isRecord(e) || !isId(e.by) || !Array.isArray(e.to) || !Array.isArray(e.constructs)) return null
  const to = e.to.filter(isId)
  if (!to.length || !isInt(e.grade) || e.grade < 1 || e.grade > 5 || !isInt(e.firewall) || e.firewall < 0) return null
  return { by: e.by, to, grade: e.grade, firewall: e.firewall, constructs: e.constructs.filter(isId) }
}
