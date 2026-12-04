// L6 功能 mech：己方的機甲帶進戰鬥、啟動的另外兩項、戰後寫回。
// COMBAT_SYSTEM 9.4 節；ITEMS 14.6 節；dev/adr/0021 第三節、W6、W15、W16、W83；工單 M6-mech-own。
//
//   帶進戰鬥  單位剛組好（掛點 unit.ready；k.battle.loadout 只能回武器、護甲這類，寫不進單位的 ext）：我方、有角色的單位，機師綁的那一具 where 是 carried 或 vehicle、
//             overhauled、不是 wrecked → unit.ext.mech_ready = { frame, grade, sync, weapons: 掛著而且沒壞的, traits?, durability_now, max_cut: −5 × min(欠幾週, 3), source: 'own', ref: 存檔裡的 id }。
//             sync（W6、W15）：主角是基本功 sync；其他人（夥伴、名冊成員）是機師路數（mech_rule.pilot_path）的階，主或副取高；沒有這條路數是 0。
//   啟動      activateBlocks 另加兩項（ownBlocks）：編隊（主角學了技能 mech_rule.formation，條件 ability 沒有人註冊就當作有；其他人有機師路數就算有）、放在載具上的那一具要這一場叫了載具（W16）。
//             我方的機師一律由玩家按；敵方的 AI 只管 source: 'enemy'（ai.ts），所以自動戰鬥也不替我方啟動。
//   寫回      k.battle.onEnd：這一場啟動過的（unit.ext.mech.left 有值）照下來的時候剩的耐久寫 durability_now、state、broken；損毀的 overhauled: false；沒啟動過的不動。
//   連結量    summons 讀 hull.links（機甲 2）。

import type { BattleKernel, BattleUnit, BattleView, Change, GameState, Kernel } from '../../core'
import { isRecord, syncRuleOf } from '../../core'
import type { MechReady } from './model'
import { OWNER, frameOf, mechExt, mechRules, readyOf } from './model'
import type { MechUnit } from './own'
import { STATE_NAME, mechOf, pilotMech, stateFor, upkeepCutBy } from './own'
import { auxTypes } from './parts'

/** 單位身上己方這一邊自己記的東西（unit.ext.mech_own）：存檔裡的哪一具、啟動時機體的「基礎」耐久上限（不含這一場才有的加值；寫回算狀態要用，機體拿下之後 hull 就沒了；ADR 0022 F2）。 */
interface OwnExt {
  ref: string
  base?: number
}
const ownExt = (u: Pick<BattleUnit, 'ext'>): OwnExt | undefined => {
  const o = u.ext.mech_own
  return isRecord(o) && typeof o.ref === 'string' ? (o as unknown as OwnExt) : undefined
}

type Kx = Pick<BattleKernel, 'content' | 'conditions' | 'stats' | 'timeRules'>
const conditionCtx = (k: Kx, state: GameState, actor: string) => ({ state, actor, stats: k.stats, timeRules: k.timeRules })

/** 機師路數的階（actor.ext.paths；主或副取高）；沒有這條路數是 0。 */
export function pilotTier(k: Pick<Kernel, 'content'>, state: Pick<GameState, 'actors'>, actor: string): number {
  const raw = state.actors[actor]?.ext.paths
  if (!Array.isArray(raw)) return 0
  const path = mechRules(k).pilot_path
  let best = 0
  for (const r of raw) if (isRecord(r) && r.path === path && typeof r.tier === 'number' && Number.isFinite(r.tier)) best = Math.max(best, Math.floor(r.tier))
  return best
}

/** 機師的同步（W6、W15）：主角看基本功 sync，夥伴與名冊成員看機師路數的階。 */
export function pilotSync(k: Kx, state: GameState, actor: string): number {
  const a = state.actors[actor]
  if (!a) return 0
  if (actor === state.pc) return a.skills[syncSkill(k)] ?? 0
  return pilotTier(k, state, actor)
}
const syncSkill = (k: Pick<Kernel, 'content'>): string => syncRuleOf(k.content).skill

/** 會「編隊」嗎：主角看技能（條件 ability 有人註冊才問，沒有人註冊就當作有）；其他人有機師路數就有。 */
export function hasFormation(k: Kx, state: GameState, actor: string): boolean {
  if (!state.actors[actor]) return false
  if (actor !== state.pc) return pilotTier(k, state, actor) > 0
  if (!k.conditions.kinds().includes('ability')) return true
  return k.conditions.test({ kind: 'ability', id: mechRules(k).formation, who: actor }, conditionCtx(k, state, actor))
}

/** 機師綁的那一具現在帶得進戰鬥嗎（背著或放在載具上、大修過、不是損毀）。 */
export const loadable = (m: MechUnit | undefined): m is MechUnit => !!m && (m.where === 'carried' || m.where === 'vehicle') && m.overhauled && m.state !== 'wrecked' && m.durability_now > 0

/** 掛著而且沒壞的武器 id（壞掉的每筆擋掉一件同 id 的）。 */
export function mountedWeapons(m: MechUnit): string[] {
  const broken = [...m.broken]
  const out: string[] = []
  for (const id of m.mounts.weapons) {
    if (!id) continue
    const i = broken.indexOf(id)
    if (i >= 0) broken.splice(i, 1)
    else out.push(id)
  }
  return out
}

/** 這位機師帶進戰鬥的 mech_ready；沒有帶得進去的機甲回傳 null。 */
export function readyFor(k: Kx, state: GameState, actor: string): { ready: MechReady; unit: MechUnit } | null {
  const m = pilotMech(state, actor)
  if (!loadable(m)) return null
  return {
    unit: m,
    ready: {
      frame: m.frame, grade: m.grade, sync: pilotSync(k, state, actor), weapons: mountedWeapons(m),
      durability_now: m.durability_now, max_cut: upkeepCutBy(m.upkeep_owed, mechRules(k)), source: 'own', ...(auxTypes(k, m).length ? { aux: auxTypes(k, m) } : {}),
      // 殘響還在（重啟沒成功）：啟動時擲 d6（traits.ts 的 echo_takeover）
      ...(m.echo === true ? { traits: ['echo_takeover'] } : {}), ref: m.id,
    },
  }
}

// ---- 啟動的另外兩項（activateBlocks 呼叫） ----

/** 己方這個單位啟動不了的另外兩項：編隊、放在載具上的要先叫車。一條一個條件。 */
export function ownBlocks(view: BattleView, u: BattleUnit, ready: MechReady): string[] {
  if (ready.source !== 'own') return []
  const out: string[] = []
  if (u.actor && !hasFormation(view.k, view.state, u.actor)) out.push(`還沒學會「${mechRules(view.k).formation_name}」，不能啟動機甲。`)
  const m = ready.ref ? mechOf(view.state, ready.ref) : undefined
  if (m?.where === 'vehicle' && !u.uses['vehicle.call']) out.push('機甲在車上，要先叫車。')
  return out
}

// ---- 寫回 ----

/** 壞掉的那一件的武器 id：核心的武器在機甲裡可能叫 id@2（同一把掛兩個），存檔記的是原本的 id。 */
const baseId = (id: string): string => id.replace(/@\d+$/, '')

export function installLoadout(k: Kernel): void {
  // 單位剛組好：機師的機甲寫進 unit.ext.mech_ready（先攻之前；敵方的由 enemies 寫，已經有的不動）
  k.battle.on('unit.ready', OWNER, ({ run, unit }) => {
    if (unit.side !== 'ally' || !unit.actor || !run.state.actors[unit.actor] || readyOf(unit)) return
    const got = readyFor(run.k, run.state, unit.actor)
    if (!got) return
    unit.ext.mech_ready = got.ready as unknown as Record<string, unknown>
    unit.ext.mech_own = { ref: got.unit.id }
  })

  // 啟動：記下這一具的基礎耐久上限（寫回時算狀態用；mountMech 把 base 放在 hull.ext）
  k.battle.on('hull.mount', OWNER, ({ unit, hull }) => {
    const o = ownExt(unit)
    const base = hull.ext?.base
    if (o && hull.owner === OWNER) o.base = typeof base === 'number' ? base : hull.hp.max
  })

  // 戰後：啟動過的那幾具寫回耐久、狀態、壞掉的武器；損毀的要重新大修
  k.battle.onEnd(OWNER, ({ k: bk, state, battle }) => {
    const changes: Change[] = []
    const lines: string[] = []
    for (const u of Object.values(battle.units)) {
      const o = ownExt(u)
      const ext = mechExt(u)
      if (!o || !ext?.used || ext.left === undefined) continue
      const m = mechOf(state, o.ref)
      if (!m) continue
      // 這一場才有的加值先被打掉：寫回的耐久不超過基礎上限，狀態照基礎上限算（ADR 0022 F2）
      const base = Math.max(1, o.base ?? ext.left)
      const left = Math.max(0, Math.min(base, ext.left))
      const st = stateFor(left, base)
      const broken = ext.broke ? [...m.broken, baseId(ext.broke)] : m.broken
      changes.push({ op: 'mech.patch', id: m.id, patch: { durability_now: left, state: st, broken, ...(st === 'wrecked' ? { overhauled: false } : {}) } })
      lines.push(`${frameOf(bk, m.frame)?.name ?? m.frame}剩 ${left} 點，${STATE_NAME[st]}。`)
    }
    return changes.length ? { changes, lines } : undefined
  })
}
