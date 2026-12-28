// L6 功能 mech：機甲平常放在哪（where）——領走、放上車、卸下、佔主武器格、被臨檢掃到、戰敗被拆。
// ITEMS 14.1「平常怎麼帶」「合法性」、14.6 節「拿到之後放在哪」；COMBAT_SYSTEM 9.4「戰鬥之外」；dev/adr/0021 第三節、W16、W17；工單 M6-mech-own。
//
//   領走  mech.take：站在整備坑（設施種類的欄位 mech_service: 'yard'，W17）上，yard → carried（摺起來背著，佔機師自己的主武器格）。格子上的選項（站上去才列）。
//         放回去是車庫那個入口（garage.ts 的 mech.garage { to: 'yard' }；fix-v017 F14）。
//   放上車與卸下  mech.stow（carried → vehicle）、mech.unstow（vehicle → carried）：放上車要有載具（條件 has_vehicle，有人註冊才有；沒有人註冊就沒有放上車這一項）。
//         卸下不看載具有沒有：載具沒了機甲不能卡在「在車上」出不來。
//   掛點  gear.slots_taken（gear 宣告）：背著（carried）的那一具佔主武器格（slot 'main'，大小 4）；scan.carried（security 宣告）：背著的那一具是違禁（掛著武器；拆光了是許可），item 是 mech_<id>；
//         被沒收時回答帶 seize（M6-mech-gaps）：機甲 where 改成 seized（記勢力與日子）、核心拆回機師身上，機師可以再拿新的一具（不扣背包的物品）。
// 報告（kind action）：mech.take、mech.stow、mech.unstow。改狀態的入口：xxxBlock 回傳原因（做得到是 null）、xxxDraft 回傳報告草稿（不成立丟 ActionBlocked）。

import type { Change, ContentEntry, GameState, GridUse, Kernel, ReportDraft } from '../../core'
import { ActionBlocked, clone, isNetMapKind } from '../../core'
import { OWNER, frameOf, frameWord } from './model'
import type { MechUnit } from './own'
import { CLEAR, mechOf, mechsOf, seizedText } from './own'

export const TAKE_ACTION = 'mech.take'
export const STOW_ACTION = 'mech.stow'
export const UNSTOW_ACTION = 'mech.unstow'
const FACILITY_TYPE_KIND = 'facility_type'

type FacilityTypeEntry = ContentEntry & { name?: unknown; mech_service?: unknown }

/** 現在站的設施提供這種機甲的服務嗎（設施種類的 mech_service；用條件 at_facility 問，城市的功能登記的；沒有人登記就沒有）。回傳設施種類的名字，沒有是 null。 */
export function serviceHere(k: Kernel, state: GameState, service: 'rack' | 'shop' | 'yard' | 'factory'): string | null {
  if (!k.conditions.kinds().includes('at_facility') || !k.content.hasKind(FACILITY_TYPE_KIND)) return null
  const ctx = { state, stats: k.stats, timeRules: k.timeRules }
  for (const t of k.content.list<FacilityTypeEntry>(FACILITY_TYPE_KIND)) {
    if (t.mech_service !== service) continue
    if (k.conditions.test({ kind: 'at_facility', types: [t.id] }, ctx)) return typeof t.name === 'string' && t.name ? t.name : t.id
  }
  return null
}

/** 有載具嗎：條件 has_vehicle 有人註冊才問（載具的功能註冊）；沒有人註冊就是沒有。 */
export function hasVehicle(k: Kernel, state: GameState): boolean {
  return k.conditions.kinds().includes('has_vehicle') && k.conditions.test({ kind: 'has_vehicle' }, { state, stats: k.stats, timeRules: k.timeRules })
}

const nameOf = (state: GameState, id: string): string => state.actors[id]?.name ?? id
const frameName = (k: Kernel, m: MechUnit): string => frameOf(k, m.frame)?.name ?? m.frame

function moveBlock(k: Kernel, state: GameState, id: string, action: string, from: MechUnit['where']): { unit: MechUnit } | { why: string } {
  const doing = k.activity.blockOf(state, `commit:${action}`)
  if (doing) return { why: doing }
  const unit = mechOf(state, id)
  if (!unit) return { why: `沒有 ${id} 這具機甲。` }
  if (unit.where === 'seized') return { why: `這具機甲${seizedText(k, unit)}，拿不到。` }
  if (unit.where !== from) return { why: from === 'yard' ? '這具機甲不在整備坑裡。' : from === 'carried' ? '這具機甲不是背在身上的。' : '這具機甲不在車上。' }
  return { unit }
}

/** 在整備坑領走（yard → carried）：做不到的原因，做得到是 null。 */
export function takeBlock(k: Kernel, state: GameState, id: string): string | null {
  const got = moveBlock(k, state, id, TAKE_ACTION, 'yard')
  if ('why' in got) return got.why
  if (!serviceHere(k, state, 'yard')) return '要站在機甲墳場的整備坑才能領走。'
  return null
}

/** 放上車（carried → vehicle）。 */
export function stowBlock(k: Kernel, state: GameState, id: string): string | null {
  const got = moveBlock(k, state, id, STOW_ACTION, 'carried')
  if ('why' in got) return got.why
  if (!hasVehicle(k, state)) return '沒有載具可以放。'
  return null
}

/** 從車上卸下（vehicle → carried）。 */
export function unstowBlock(k: Kernel, state: GameState, id: string): string | null {
  const got = moveBlock(k, state, id, UNSTOW_ACTION, 'vehicle')
  return 'why' in got ? got.why : null
}

function moveDraft(k: Kernel, state: GameState, id: string, action: string, block: string | null, to: MechUnit['where'], text: (who: string, frame: string) => string): ReportDraft {
  if (block) throw new ActionBlocked(block)
  const unit = mechOf(state, id)!
  const summary = text(nameOf(state, unit.pilot), frameWord(k, unit))
  return {
    kind: 'action', action, location: clone(state.location), actor: unit.pilot, party: [],
    timeline: [{ layer: 'meat', actor: unit.pilot, text: summary, tag: action }],
    changes: [{ op: 'mech.patch', id, patch: { where: to } }], outcome: { result: 'ok', summary },
  }
}

export const takeDraft = (k: Kernel, state: GameState, id: string): ReportDraft =>
  moveDraft(k, state, id, TAKE_ACTION, takeBlock(k, state, id), 'carried', (who, frame) => `${who}把${frame}從整備坑領走，摺起來背在背上。`)
export const stowDraft = (k: Kernel, state: GameState, id: string): ReportDraft =>
  moveDraft(k, state, id, STOW_ACTION, stowBlock(k, state, id), 'vehicle', (who, frame) => `${who}把${frame}放上車。`)
export const unstowDraft = (k: Kernel, state: GameState, id: string): ReportDraft =>
  moveDraft(k, state, id, UNSTOW_ACTION, unstowBlock(k, state, id), 'carried', (who, frame) => `${who}把${frame}從車上卸下，摺起來背在背上。`)

export function installCarry(k: Kernel): void {
  // 站在整備坑上：每一具放在這裡的機甲列一項「領走」
  k.grid.usesOf(OWNER, (ctx, marker): GridUse[] => {
    const st = ctx.state
    if (isNetMapKind(ctx.map.kind) || st.location.facility !== marker.id || !serviceHere(k, st, 'yard')) return []
    return mechsOf(st).filter((m) => m.where === 'yard').map((m) => ({ id: `${TAKE_ACTION}:${m.id}`, name: `領走：${frameName(k, m)}（${nameOf(st, m.pilot)}）`, block: takeBlock(k, st, m.id) }))
  })

  // 背著的那一具佔機師的主武器格（gear 宣告；ITEMS 14.1：摺起來背在背上，佔主武器格，大小 4，藏不住）
  k.hooks.on('gear.slots_taken', OWNER, ({ state, actor }) => {
    const out = mechsOf(state).filter((m) => m.pilot === actor && m.core !== undefined && m.where === 'carried')
      .map((m) => ({ slot: 'main', by: m.id, name: `摺起來的${frameName(k, m)}`, size: 4 }))
    return out.length ? out : undefined
  })

  // 臨檢（security 宣告）：背著的那一具掃得到（摺起來也掃得到）；掛著武器是違禁，拆光了是許可。
  // 被沒收時不是從背包扣物品（機甲不在背包裡）：回答帶 seize，security 沒收時用它代替預設的那一筆——機甲改成被這個勢力扣押，核心拆回機師身上（W107，暫定）
  k.hooks.on('scan.carried', OWNER, ({ state, actor, faction }) => {
    const out = mechsOf(state).filter((m) => m.pilot === actor && m.where === 'carried')
      .map((m) => ({ item: `mech_${m.id}`, name: frameName(k, m), legal: m.mounts.weapons.some((w) => w !== null) ? 'banned' : 'permit', seize: seizeOf(m, faction, state.time.day) }))
    return out.length ? out : undefined
  })
}

/** 沒收這一具要寫的變更：where 改成 seized、記勢力與日子、核心拆掉。 */
function seizeOf(m: MechUnit, faction: string | undefined, day: number): Change[] {
  return [{ op: 'mech.patch', id: m.id, patch: { where: 'seized', seized: { ...(faction ? { faction } : {}), day }, core: CLEAR } }]
}
