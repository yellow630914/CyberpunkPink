// L6 功能 mech：給畫面的己方機甲視圖 ownView(k, state)（車庫、整備、出發前）。
// 每一具：骨架、級、機師、在哪、耐久、狀態，以及「能不能啟動」五項（COMBAT_SYSTEM 9.4 節）各自的結果與灰掉的原因。
// 純函式、唯讀；戰鬥裡的啟動鈕照 mechView（view.ts）。

import type { GameState, Kernel } from '../../core'
import { frameOf, mechRules } from './model'
import type { MechUnit, MechWhere } from './own'
import { STATE_NAME, mechsOf, pilotMech, stateFor, upkeepCutBy } from './own'
import { plateBonus } from './parts'
import type { SpiritSubView } from './spirit'
import { spiritSub } from './spirit'
import { hasFormation, mountedWeapons, pilotSync } from './loadout'

/** 能不能啟動的五項（9.4 節）：機甲本身、編隊、同步、帶在身上、這一場（場次與名額與地圖，要進了戰鬥才知道，戰鬥之外一律算成立）。 */
export const START_CHECKS = ['own', 'formation', 'sync', 'carried', 'battle'] as const
export type StartCheck = (typeof START_CHECKS)[number]

export interface OwnMechView {
  id: string
  frame: { id: string; name: string; grade: number }
  /** 目前的級（可能比骨架的級高：升級過） */
  grade: number
  pilot: { id: string; name: string }
  where: MechWhere
  durability: { now: number; max: number }
  state: MechUnit['state']
  state_name: string
  overhauled: boolean
  upkeep_owed: number
  /** 器靈訂閱（崑崙骨架才有；車庫要顯示）：每週多少、欠幾週、下個週一付多少、器靈現在說不說話 */
  spirit_sub?: SpiritSubView
  unique: boolean
  echo: boolean
  /** 掛著的武器 id（沒壞的） */
  weapons: string[]
  broken: string[]
  /** 機師的同步（夥伴與名冊看機師路數的階） */
  sync: number
  checks: Array<{ key: StartCheck; ok: boolean; reason: string | null }>
  /** 五項都成立 */
  ready: boolean
}

const WHERE_BLOCK: Record<MechWhere, string | null> = {
  carried: null,
  vehicle: null,
  garage: '機甲放在車庫，要先帶出來。',
  yard: '機甲在整備坑，要先領走。',
  seized: '機甲被扣押了，拿不到。',
}

/** 這一具機體耐久現在的上限：骨架、技能加值（mech_hull_bonus）、減欠整備費；板材另算（M6-mech-garage）。查不到骨架用現在的耐久。 */
export function hullMax(k: Pick<Kernel, 'content' | 'stats'>, state: GameState, m: MechUnit): number {
  const frame = frameOf(k, m.frame)
  if (!frame) return Math.max(1, m.durability_now)
  const bonus = state.actors[m.pilot] && k.stats.hasStat('mech_hull_bonus') ? k.stats.stat(state, m.pilot, 'mech_hull_bonus') : 0
  return Math.max(1, frame.durability + upkeepCutBy(m.upkeep_owed, mechRules(k)) + bonus)
}

/**
 * 這一具現在的狀態（ADR 0022 F2）：損毀與「還沒大修」照存檔，其餘一律由現在的耐久與車庫的上限（hullMax）現算——
 * 欠整備費、板材、技能改了上限之後，存檔裡的 state 可能還是舊的；畫面、修理估價與啟動時的「重損」判斷都讀這個。
 */
export function mechStateOf(k: Pick<Kernel, 'content' | 'stats'>, state: GameState, m: MechUnit): MechUnit['state'] {
  if (m.state === 'wrecked' || !m.overhauled) return m.state
  return stateFor(m.durability_now, hullMax(k, state, m))
}

/** 換了骨架、級或掛件之後這一具機體耐久的上限（升級、換骨架、換板材算差多少用）：技能加值與欠費照現在的，骨架與板材照 next。 */
export function hullMaxWith(k: Pick<Kernel, 'content' | 'stats'>, state: GameState, m: MechUnit, next: Pick<MechUnit, 'frame' | 'grade' | 'mounts'>): number {
  const frame = frameOf(k, next.frame)
  if (!frame) return hullMax(k, state, m)
  const stat = state.actors[m.pilot] && k.stats.hasStat('mech_hull_bonus') ? k.stats.stat(state, m.pilot, 'mech_hull_bonus') : 0
  // 衍生數值裡已經算了機師接著核心的那一具的板材：先扣掉，再加新的
  const counted = pilotMech(state, m.pilot)?.id === m.id ? plateBonus(k, m) : 0
  return Math.max(1, frame.durability + upkeepCutBy(m.upkeep_owed, mechRules(k)) + (stat - counted) + plateBonus(k, next))
}

export function ownView(k: Kernel, state: GameState): OwnMechView[] {
  const rules = mechRules(k)
  return mechsOf(state).map((m): OwnMechView => {
    const frame = frameOf(k, m.frame)
    const sync = pilotSync(k, state, m.pilot)
    const mstate = mechStateOf(k, state, m)
    const checks: OwnMechView['checks'] = []
    const check = (key: StartCheck, reason: string | null): void => { checks.push({ key, ok: reason === null, reason }) }
    check('own', m.core === undefined ? '這具骨架沒有接上同步核心。' : m.state === 'wrecked' || m.durability_now === 0 ? '機甲損毀了，要大修。' : !m.overhauled ? '骨架還沒大修，要大修才能啟動。' : null)
    check('formation', hasFormation(k, state, m.pilot) ? null : `還沒學會「${rules.formation_name}」，不能啟動機甲。`)
    check('sync', sync >= m.grade ? null : `同步不夠：要 ${m.grade}，你是 ${sync}。`)
    check('carried', WHERE_BLOCK[m.where])
    check('battle', null)
    const spirit = spiritSub(k, state, m)
    return {
      id: m.id, frame: { id: m.frame, name: frame?.name ?? m.frame, grade: frame?.grade ?? m.grade }, grade: m.grade,
      pilot: { id: m.pilot, name: state.actors[m.pilot]?.name ?? m.pilot }, where: m.where,
      durability: { now: Math.min(m.durability_now, hullMax(k, state, m)), max: hullMax(k, state, m) }, state: mstate, state_name: STATE_NAME[mstate],
      overhauled: m.overhauled, upkeep_owed: m.upkeep_owed, ...(spirit ? { spirit_sub: spirit } : {}), unique: m.unique === true, echo: m.echo === true,
      weapons: mountedWeapons(m), broken: [...m.broken], sync, checks, ready: checks.every((c) => c.ok),
    }
  })
}
