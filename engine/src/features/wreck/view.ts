// L6 功能 wreck 給畫面的資料（純函式）：reefView（水道圖、這一段、能擲的人與成功率、事件的選擇）、wreckView（這一層、錨點、追蹤度與拔線的 DC、大件的清單、接縫能不能過）。

import type { ActorId, GameState, Kernel } from '../../core'
import { formatAmount, instanceDef, meterOf } from '../../core'
import { ATTR_NAME, REEF_ATTRS, chanceOf, modOf } from './check'
import type { ReefAttr } from './check'
import { buyBlock, chartShopHere } from './chart'
import { carriedBig, chooseBlock, inReefBlock, legBlock, legDc, payCost, reefStartBlock } from './reef'
import { backBlock, lackingOf, seamBlock } from './ship'
import type { ReefChoice } from './model'
import { ACT_DEEP, TRACE, chartValid, nameOf, nowOf, partyIds, readWreck, reefRules, wreckRules } from './model'

export interface RollerView {
  id: ActorId
  name: string
  /** 隊上可以協助他的人（隊伍裡的另一個人）；單人隊是空的 */
  assisters: ActorId[]
  /**
   * 三種擲法各自的加值與成功率：chance 是 0～1 的小數（不是百分比；不含協助）；
   * chance_with 是有人協助時的成功率（0～1 的小數；協助的加值 assist 是固定的，不分誰協助，和實際擲骰同一套算法：legDraft 的 situation）；沒有人能協助是 null。
   */
  options: Array<{ attr: ReefAttr; label: string; mod: number; chance: number; chance_with: number | null }>
}

export interface ChoiceView {
  choice: ReefChoice
  label: string
  /** 要付的錢（pay） */
  cost?: number
  block: string | null
}

export interface EventView {
  row: number
  name: string
  text: string
  options: ChoiceView[]
  /** 可以交出去的東西（give_item） */
  haul: string[]
}

export interface ReefView {
  chart: { reach: 'wall'; until: number; minutesLeft: number } | null
  /** 站的設施賣水道圖：商品與現在不能買的原因 */
  buy: { name: string; price: number; block: string | null } | null
  /** 現在能不能開始過礁（去程） */
  start: { here: boolean; block: string | null }
  passage: null | {
    back: boolean
    leg: number
    legs: number
    dc: number
    grade: number
    /** 身上帶著幾件大件（只給畫面列清單，不影響 DC：大件不限制） */
    big: number
    /** 每個人能擲的三種擲法與成功率（不含協助）；協助的加值是 assist */
    rollers: RollerView[]
    assist: number
    block: string | null
    event: EventView | null
  }
}

const CHOICE_NAME: Record<ReefChoice, string> = { pay: '付錢', give_item: '交出一件東西', fight: '打一場' }

export function reefView(k: Kernel, state: GameState): ReefView {
  const w = readWreck(state)
  const rules = reefRules(k)
  const shop = chartShopHere(k, state)
  const view: ReefView = {
    chart: chartValid(state, w) ? { reach: 'wall', until: w.chart!.until, minutesLeft: w.chart!.until - nowOf(state) } : null,
    buy: shop ? { name: shop.name, price: shop.price, block: buyBlock(k, state) } : null,
    start: { here: inReefBlock(k, state), block: reefStartBlock(k, state) },
    passage: null,
  }
  const p = w.passage
  if (!p) return view
  const dc = legDc(k, state, p, rules)
  const ev = p.event ? rules.events[p.event.row - 1] : undefined
  view.passage = {
    back: p.back, leg: p.leg, legs: p.legs, dc, grade: p.grade, big: carriedBig(state, w).length,
    rollers: partyIds(state).map((id) => {
      const assisters = partyIds(state).filter((x) => x !== id)
      const assist = [{ label: '協助', value: rules.assist, source: 'situation' as const }]
      return {
        id, name: nameOf(state, id), assisters,
        options: REEF_ATTRS.map((attr) => {
          const mod = modOf(k, state, id, attr)
          return { attr, label: ATTR_NAME[attr], mod, chance: chanceOf(mod, dc), chance_with: assisters.length ? chanceOf(modOf(k, state, id, attr, assist), dc) : null }
        }),
      }
    }),
    assist: rules.assist, block: legBlock(k, state),
    event: p.event && ev ? {
      row: p.event.row, name: ev.name, text: ev.text ?? '', haul: w.haul.filter((id) => state.inventory.some((s) => s.id === id && s.qty > 0)),
      options: p.event.options.map((choice) => ({
        choice, label: CHOICE_NAME[choice], ...(choice === 'pay' ? { cost: payCost(state, ev, p) } : {}), block: chooseBlock(k, state, choice),
      })),
    } : null,
  }
  return view
}

export interface WreckView {
  /** 開了一趟、還沒進來 */
  pending: boolean
  ship: string
  layer: { index: number; total: number; name: string }
  trace: { now: number; start: number }
  /** 現在拔線：照追蹤度找拔線表的那一列（沒有要檢定是 null） */
  unplug: { dc: number | null; blocked: boolean; load?: number; sink?: number }
  anchors: { total: number; used: number }
  big: Array<{ id: string; name: string }>
  haul: string[]
  seam: { here: boolean; block: string | null; lacking: Array<{ id: ActorId; name: string; sink: number }>; need: number; deep: boolean; floor: number }
  back: { block: string | null }
  /** 正在收尾（過牆或走回程） */
  leaving?: 'wall' | 'back'
}

/** 沉船帶這一趟的畫面資料；不在這個功能的沉船帶裡是 null。 */
export function wreckView(k: Kernel, state: GameState): WreckView | null {
  const w = readWreck(state)
  const ship = w.ship
  if (!ship) return null
  const rules = wreckRules(k)
  const at = state.maps.at
  const inst = ship.map ? state.maps.instances[ship.map] : undefined
  const def = inst ? instanceDef(k, inst) : undefined
  const sheets = def?.sheets ?? []
  const index = at && at.map === ship.map ? Math.max(0, sheets.findIndex((s) => s.id === at.sheet)) : 0
  const trace = ship.map && k.meters.has(TRACE) ? meterOf(k, state, TRACE, ship.map) : ship.trace
  const rows = (Array.isArray(rules.region.unplug_trace) ? rules.region.unplug_trace : []) as Array<{ max: number; dc?: number; load?: number; sink?: number; blocked?: boolean }>
  const row = rows.find((r) => trace <= r.max)
  const total = sheets.reduce((n, s) => n + (s.cells ?? []).filter((m) => m.mark === 'b').length, 0)
  const sheetsEnd = sheets[sheets.length - 1]?.id
  const sink = (id: ActorId): number => state.actors[id]?.sink ?? 0
  return {
    pending: ship.pending === true, ship: rules.ship.name,
    layer: { index: index + 1, total: sheets.length || rules.ship.layers.length, name: rules.ship.layers[index] ?? '' },
    trace: { now: trace, start: ship.trace },
    unplug: { dc: row?.dc ?? null, blocked: row?.blocked === true, ...(row?.load ? { load: row.load } : {}), ...(row?.sink ? { sink: row.sink } : {}) },
    anchors: { total, used: ship.used.length },
    big: [...new Set(carriedBig(state, w))].map((id) => ({ id, name: String(k.content.get('item', id)?.name ?? id) })),
    haul: [...w.haul],
    seam: {
      here: !!at && at.map === ship.map && at.sheet === sheetsEnd && !!ship.seam,
      block: seamBlock(state), need: rules.wall.sink_min, floor: rules.wall.floor, deep: !!k.activity.get(ACT_DEEP),
      lacking: lackingOf(k, state).map((id) => ({ id, name: nameOf(state, id), sink: sink(id) })),
    },
    back: { block: backBlock(state) },
    ...(ship.leaving ? { leaving: ship.leaving } : {}),
  }
}

export { formatAmount }
