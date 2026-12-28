// L6 功能 mech：車庫（放進去、帶出來）與給畫面的整備視圖 garageView（CRAFTING 15.7；工單 M6-mech-garage）。
//
//   mech.garage { id, to: 'garage' | 'yard' | 'carried' }：背著的（carried）放進自己的車庫或放回整備坑；車庫裡的帶出來。
//        放進車庫要有自己的車庫（條件 home_use { use: 'garage', base: 'any' }：家或另外租的那一處都算；沒有家園的功能就沒有）而且人在有車庫的住處；
//        放回整備坑（yard）要站在整備坑（mech_service: 'yard' 的設施）：那裡本來就是拿到機甲的落腳處，不收錢、沒大修的也收（ITEMS 14.6）。放回去之後主武器格就空出來。整備坑的領走在 carry.ts。
//        帶出來要人在有車庫的住處；車庫沒了（退租、搬走整備架、家園整個拿掉）見 garageLostHere：機甲不能卡在車庫出不來。
//   garageView(k, state, id)：全身圖要的骨架資料、耐久條的分段、三種槽（裝了什麼、板材加多少耐久、輔助槽的效果）、啟動時的數值摘要、修理與升級的估價、放哪的入口。純函式、唯讀。
// 報告（kind action）：mech.garage。

import type { ActorId, GameState, Kernel, ReportDraft } from '../../core'
import { ActionBlocked, clone } from '../../core'
import { serviceHere } from './carry'
import { garageLostHere, hasGarage, homeInstalled, nameOf, rackHere, servicesHere } from './garage_common'
import { rackHint } from './sources'
import type { Service } from './garage_rules'
import { pilotSync } from './loadout'
import type { MechFrame } from './model'
import { durationOf, frameOf, frameWord, mechRules } from './model'
import type { MechState, MechUnit, MechWhere } from './own'
import { STATE_NAME, mechOf, seizedText, upkeepCutBy } from './own'
import { hullMax, mechStateOf } from './ownview'
import type { RepairQuote } from './repair'
import { repairQuote } from './repair'
import type { UpgradeQuote } from './refit'
import { upgradeQuote } from './refit'
import type { SpiritSubView } from './spirit'
import { spiritSub } from './spirit'
import { auxTypes, partInfo, plateBonus, plateCap } from './parts'
import type { AuxType } from './parts'

export const GARAGE_ACTION = 'mech.garage'

const NOT_HOME = '要先回到有車庫的住處。'
const GARAGE_GONE = '自己的住處已經沒有車庫了，機甲跟著東西收在住處：回到任何一處自己的住處就能帶出來。'

export interface GarageOpts {
  id: string
  /** garage 放進自己的車庫、yard 放回整備坑、carried 從車庫帶出來 */
  to: 'garage' | 'yard' | 'carried'
}

/** 放進車庫、放回整備坑、帶出來現在做得到嗎：回傳原因；做得到是 null。 */
export function garageBlock(k: Kernel, state: GameState, o: GarageOpts): string | null {
  if (state.battle) return '戰鬥中不能搬機甲。'
  const doing = k.activity.blockOf(state, `commit:${GARAGE_ACTION}`)
  if (doing) return doing
  const m = mechOf(state, o.id)
  if (!m) return `沒有 ${o.id} 這具機甲。`
  if (m.where === 'seized') return `這具機甲${seizedText(k, m)}，拿不到。`
  if (o.to === 'garage') {
    if (m.where !== 'carried') return m.where === 'garage' ? '這具機甲已經在車庫裡了。' : '要先把機甲背在身上（從整備坑領走、從車上卸下），才能放進車庫。'
    if (!hasGarage(k, state)) return `要有自己的車庫${rackHint(k)}。`
    return rackHere(k, state) ? null : NOT_HOME
  }
  if (o.to === 'yard') {
    if (m.where !== 'carried') return m.where === 'yard' ? '這具機甲已經在整備坑裡了。' : '要先把機甲背在身上（從車庫帶出來、從車上卸下），才能放回整備坑。'
    return serviceHere(k, state, 'yard') ? null : '要站在機甲墳場的整備坑才能放回去。'
  }
  if (o.to !== 'carried') return `to 只能是 garage、yard 或 carried。`
  if (m.where !== 'garage') return '這具機甲不在車庫裡。'
  // 家園整個拿掉的存檔：機甲不能卡在車庫出不來
  if (!homeInstalled(k) || rackHere(k, state)) return null
  if (hasGarage(k, state)) return NOT_HOME
  return garageLostHere(k, state) ? null : GARAGE_GONE
}

/** 放進車庫、放回整備坑、帶出來。不成立丟 ActionBlocked。報告 mech.garage。 */
export function garageDraft(k: Kernel, state: GameState, o: GarageOpts): ReportDraft {
  const why = garageBlock(k, state, o)
  if (why) throw new ActionBlocked(why)
  const m = mechOf(state, o.id)!
  const who = nameOf(state, m.pilot)
  const name = frameWord(k, m)
  const text = o.to === 'garage' ? `${who}把${name}放進車庫。` : o.to === 'yard' ? `${who}把${name}放回整備坑。` : `${who}把${name}從車庫帶出來，摺起來背在背上。`
  return {
    kind: 'action', action: GARAGE_ACTION, location: clone(state.location), actor: m.pilot, party: [],
    timeline: [{ layer: 'meat', actor: m.pilot, text, tag: GARAGE_ACTION, data: { id: m.id, to: o.to } }],
    changes: [{ op: 'mech.patch', id: m.id, patch: { where: o.to } }], outcome: { result: o.to, summary: text }, narration: { results: [text] },
  }
}

// ---- 視圖 ----

export interface GarageSlot {
  index: number
  /** 裝著的 id（武器是機甲武器、其他是零件）；空格是 null */
  item: string | null
  name: string | null
  /** 壞掉的武器（戰後要修，修好之前不掛上去） */
  broken: boolean
  /** 這一格的效果（給玩家看的短句）：板材「+4 耐久」、感測器「命中 +1」；沒有是 null */
  effect: string | null
}

export interface GarageView {
  id: string
  frame: { id: string; name: string; brand: string | null; grade: number; series: string | null; traits: unknown[]; repair_coef: number }
  grade: number
  pilot: { id: ActorId; name: string; sync: number }
  where: MechWhere
  /** 被臨檢扣押時才有（where 是 seized）：text 是「被<勢力名>扣押」（沒有勢力是「被扣押」）；M6-mech-gaps */
  seized?: { faction: string | null; day: number; text: string }
  state: MechState
  state_name: string
  overhauled: boolean
  unique: boolean
  echo: boolean
  registered: boolean
  upkeep_owed: number
  /** 器靈訂閱（崑崙骨架才有；車庫要顯示，使用者 2026-12-04）：每週多少、欠幾週、下個週一付多少、器靈現在說不說話 */
  spirit_sub?: SpiritSubView
  /** 耐久條：現在、上限（骨架＋板材＋技能加值−欠費）、各項的來源、分段（完好／受損／重損的起點） */
  hull: {
    now: number; max: number; frame: number; plates: number; plate_cap: number; owed_cut: number
    segments: Array<{ state: MechState; name: string; from: number; to: number }>
  }
  slots: { weapons: GarageSlot[]; plates: GarageSlot[]; aux: GarageSlot[] }
  /** 啟動時的數值摘要 */
  summary: { sync_need: number; armor_bonus: number; ap_bonus: number; duration: number; backlash_pct: Array<number | null>; aux: AuxType[]; weapons: string[] }
  /** 修理的估價（滿了或不能修也照給）、升級的估價（沒有更高一級是 null） */
  repair: RepairQuote | null
  upgrade: UpgradeQuote | null
  /** 放哪的入口：放進車庫、放回整備坑、帶出來；灰掉的帶原因 */
  moves: Array<{ to: GarageOpts['to']; name: string; block: string | null }>
  /** 現在站的地方提供哪幾種整備 */
  places: Service[]
}

const AUX_EFFECT = (k: Kernel, type: string): string | null => {
  const a = mechRules(k).aux
  switch (type) {
    case 'sensor': return `命中 +${a.sensor_hit}`
    case 'actuator': return `迴避 +${a.actuator_evade}`
    case 'power': return `持續 +${a.power_turns} 回合`
    case 'neuron': return `回灌 −${a.neuron_backlash}%`
    case 'spirit_chip': return '每回合第一次換彈不花行動點（可以被駭）'
    default: return null
  }
}

function slotsOf(k: Kernel, m: MechUnit, frame: MechFrame | undefined): GarageView['slots'] {
  const count = frame?.hardpoints ?? [m.mounts.weapons.length, m.mounts.plates.length, m.mounts.aux.length]
  const rules = mechRules(k)
  const make = (list: Array<string | null>, n: number, effect: (id: string) => string | null, isBroken: (id: string) => boolean): GarageSlot[] =>
    Array.from({ length: Math.max(n, list.length) }, (_, i) => {
      const id = list[i] ?? null
      const name = id === null ? null : (partInfo(k, id)?.name ?? (k.content.hasKind('mech_weapon') ? ((k.content.get('mech_weapon', id) as { name?: string } | undefined)?.name ?? id) : id))
      return { index: i, item: id, name, broken: id !== null && isBroken(id), effect: id === null ? null : effect(id) }
    })
  return {
    weapons: make(m.mounts.weapons, count[0], () => null, (id) => m.broken.includes(id)),
    plates: make(m.mounts.plates, count[1], (id) => {
      const p = partInfo(k, id)
      return p && p.type === 'plate' ? `+${rules.plate_hp[Math.max(0, Math.min(rules.plate_hp.length - 1, p.grade - 1))]} 耐久` : null
    }, () => false),
    aux: make(m.mounts.aux, count[2], (id) => { const p = partInfo(k, id); return p ? AUX_EFFECT(k, p.type) : null }, () => false),
  }
}

/** 一具機甲的整備視圖（CRAFTING 15.7）。查不到回傳 null。 */
export function garageView(k: Kernel, state: GameState, id: string): GarageView | null {
  const m = mechOf(state, id)
  if (!m) return null
  const frame = frameOf(k, m.frame)
  const rules = mechRules(k)
  const max = hullMax(k, state, m)
  const mstate = mechStateOf(k, state, m)
  const sync = pilotSync(k, state, m.pilot)
  const plates = plateBonus(k, m)
  const half = Math.ceil(max / 2)
  const aux = auxTypes(k, m)
  const backlash = (frame?.backlash ?? [null, null, null, null]).map((v) => (v === null ? null : Math.max(rules.backlash_min, Math.min(rules.backlash_max, v - (aux.includes('neuron') ? rules.aux.neuron_backlash : 0)))))
  const by = state.pc ?? m.pilot
  const moves: GarageView['moves'] = [
    { to: 'garage', name: '放進車庫', block: garageBlock(k, state, { id, to: 'garage' }) },
    { to: 'yard', name: '放回整備坑', block: garageBlock(k, state, { id, to: 'yard' }) },
    { to: 'carried', name: '從車庫帶出來', block: garageBlock(k, state, { id, to: 'carried' }) },
  ]
  return {
    id: m.id,
    frame: { id: m.frame, name: frame?.name ?? m.frame, brand: frame?.brand ?? null, grade: frame?.grade ?? m.grade, series: frame ? (frame.series ?? frame.id.replace(/_\d+$/, '')) : null, traits: clone(frame?.traits ?? []), repair_coef: frame?.repair_coef ?? 1 },
    grade: m.grade, pilot: { id: m.pilot, name: nameOf(state, m.pilot), sync }, where: m.where, ...(m.seized ? { seized: { faction: m.seized.faction ?? null, day: m.seized.day, text: seizedText(k, m) } } : {}), state: mstate, state_name: STATE_NAME[mstate],
    overhauled: m.overhauled, unique: m.unique === true, echo: m.echo === true, registered: m.registered === true, upkeep_owed: m.upkeep_owed, ...(spiritSub(k, state, m) ? { spirit_sub: spiritSub(k, state, m)! } : {}),
    hull: {
      now: m.durability_now, max, frame: frame?.durability ?? 0, plates, plate_cap: plateCap(k, m.grade), owed_cut: upkeepCutBy(m.upkeep_owed, rules),
      segments: [
        { state: 'wrecked', name: STATE_NAME.wrecked, from: 0, to: 0 },
        { state: 'heavy', name: STATE_NAME.heavy, from: 1, to: Math.max(1, half - 1) },
        { state: 'damaged', name: STATE_NAME.damaged, from: half, to: Math.max(half, max - 1) },
        { state: 'intact', name: STATE_NAME.intact, from: max, to: max },
      ],
    },
    slots: slotsOf(k, m, frame),
    summary: {
      sync_need: m.grade, armor_bonus: frame?.armor_bonus ?? 0, ap_bonus: frame?.ap_bonus ?? 0,
      duration: frame ? durationOf(frame.duration, sync) + (aux.includes('power') ? rules.aux.power_turns : 0) : 0,
      backlash_pct: backlash, aux, weapons: m.mounts.weapons.filter((w): w is string => !!w && !m.broken.includes(w)),
    },
    repair: repairQuote(k, state, id, undefined, by),
    upgrade: upgradeQuote(k, state, id, by),
    moves, places: servicesHere(k, state).map((s) => s.service),
  }
}
