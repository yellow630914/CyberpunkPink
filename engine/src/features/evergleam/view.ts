// L6 功能 evergleam 給畫面的：現在第幾層、園區的名字、給與取的一句說明、這一層的帳、出口鈴、每個人的沉溺。唯讀。

import type { GameState, Kernel } from '../../core'
import type { EvRules, Zone, ZoneGive, ZoneTake } from './model'
import { ORIGIN, TAG_KIND, TENDENCY_EFFECT, TOLL_BLOCK, YARD, evRules, itemName, nameOf, partyIds, readEvergleam, zoneAtLayer, zoneName, zoneOf } from './model'
import type { EvLast } from './model'
import { layerIndexOf, netOf } from './net'

/** 一個園區的給與取，一句話（給玩家看；沒有園區資料是 null）。 */
export function zoneLine(k: Pick<Kernel, 'content'>, zone: string | null): string | null {
  const z = zoneOf(k, zone)
  if (!z) return null
  const g: ZoneGive = z.give
  const t: ZoneTake = z.take
  const give: string[] = []
  if (g.battle_hp_pct) give.push(`每場戰鬥開始全隊生命 +${g.battle_hp_pct}%`)
  if (g.battle_load) give.push(g.battle_load < 0 ? `全隊感載 −${-g.battle_load}` : `全隊感載 +${g.battle_load}`)
  if (g.sediment_plus) give.push(`這一層的沉積多擲 ${g.sediment_plus} 次`)
  if (g.rest_full_hp) give.push('休息室的短休生命回滿')
  if (g.spotlight) give.push(`被照亮的人命中 +${g.spotlight}`)
  const take: string[] = []
  if (t.battle_sink) take.push(`每場戰鬥結束每人沉溺 +${t.battle_sink}`)
  if (t.leave_toll) take.push(`離開這一層時每件沉積記一筆帳（交出那一件，或沉溺 +${t.leave_toll}）`)
  if (t.no_load_decay) take.push('這一層探索回合感載不消退')
  if (t.step_sink) take.push(`每 ${t.step_sink.every} 個探索回合沉溺 +${t.step_sink.add}`)
  if (t.spotlight) take.push(`被照亮的人受到的感載 +${t.spotlight}%`)
  return `${zoneName(k, z.id)}：給——${give.length ? give.join('、') : '沒有'}；取——${take.length ? take.join('、') : '沒有'}。`
}

/**
 * 休息室「留一會兒」的完整說明（給畫面照抄；M6-data-seams 第 9 項）：做的事照規則表 stay（trip.ts 的 stayDraft 照同一份數字做）。
 * zone 是這一層的園區（前庭與原點是 null）：園區那一層、有人註冊傾向的效果、stay.tendency 大於 0 才多一句傾向。
 */
export function stayLine(k: Pick<Kernel, 'effects'>, rules: Pick<EvRules, 'stay'>, zone: Zone | null): string {
  const s = rules.stay
  const does = ['每個人生命全滿', ...(s.clear.length ? ['散掉一個負面狀況'] : []), ...(s.sink > 0 ? [`沉溺 +${s.sink}`] : [])]
  const grow = zone && s.tendency > 0 && k.effects.has(TENDENCY_EFFECT) ? '；在園區裡，這個園區那一軸的傾向會長一點' : ''
  return `在休息室多留一會兒：${does.join('、')}${grow}。每一層只能留一次。`
}

export interface EvergleamView {
  active: boolean
  /** 現在第幾層（1～4）；不在園裡是 null */
  layer: number | null
  layerName: string | null
  /** 這一層的園區（前庭與原點是 null） */
  zone: Zone | null
  /** 園區 A、園區 B */
  zones: Array<{ id: Zone; name: string }>
  /** 這一層的給與取（一句；前庭與原點沒有） */
  line: string | null
  /** 這一層還沒結清的帳 */
  toll: Array<{ item: string; name: string }>
  /** 帳沒結清時「往下一層」被擋下的原因（和往下一層那一刻丟的同一句）；沒有帳、不在園裡是 null（M6-data-seams） */
  tollBlock: string | null
  /** 休息室「留一會兒」的完整說明（stayLine）；不在園裡是 null（M6-data-seams） */
  stayLine: string | null
  /** 這一層有沒有出口鈴 */
  bell: boolean
  /** 有出口鈴的層 */
  bells: number[]
  /** 層主那一位的傾向標籤 */
  boss_tag: string | null
  /** 層主傾向的名字（從傾向標籤的內容表查，給畫面照抄；查不到用通用句，不給 id）；沒有層主的標籤是 null（M6 收尾修正批・丁 19） */
  boss_name: string | null
  /** 這一趟總共有幾層（從這一趟的圖數；還沒有圖時照規則表的層數）；不在園裡是 null */
  layers: number | null
  /** 現在這一層是不是原點（最深的一層，接待員在等）；不在園裡是 false */
  origin: boolean
  /** 每個人的沉溺 */
  sinks: Array<{ id: string; name: string; sink: number }>
  last: EvLast | null
}

/** 現在是第幾層（從 1 數）：站在這一趟的地圖上就看圖的順序，否則是記著的。 */
export function layerNow(state: GameState, run: { map?: string; layer: number }): number {
  const at = state.maps.at
  if (run.map && at && at.map === run.map) {
    const i = layerIndexOf(netOf(state, run.map), at.sheet)
    if (i >= 0) return i + 1
  }
  return run.layer
}

/** 層主傾向的名字：標籤的 name；查不到（沒有這個內容種類、沒有這個標籤、沒有名字）用通用句，不給 id。 */
function bossName(k: Pick<Kernel, 'content'>, tag: string): string {
  const name = k.content.hasKind(TAG_KIND) ? k.content.get<{ id: string; name?: unknown }>(TAG_KIND, tag)?.name : undefined
  return typeof name === 'string' && name ? name : '這一層層主的傾向'
}

export function evergleamView(k: Kernel, state: GameState): EvergleamView {
  const s = readEvergleam(state)
  const run = s.run
  const rules = evRules(k)
  const sinks = partyIds(state).map((id) => ({ id, name: nameOf(state, id), sink: state.actors[id]!.sink }))
  if (!run) return { active: false, layer: null, layerName: null, zone: null, zones: [], line: null, toll: [], tollBlock: null, stayLine: null, bell: false, bells: [], boss_tag: null, boss_name: null, layers: null, origin: false, sinks, last: s.last ?? null }
  const layer = layerNow(state, run)
  const zone = zoneAtLayer(run, layer)
  const base = rules.layers[layer - 1]?.name ?? `第 ${layer} 層`
  return {
    active: true, layer, layerName: zone ? zoneName(k, zone) : base, zone, zones: run.zones.map((id) => ({ id, name: zoneName(k, id) })),
    line: zone ? zoneLine(k, zone) : layer === YARD ? '前庭：規則最輕，沒有給也沒有取。' : layer === ORIGIN ? '原點：沒有給也沒有取，只有接待員在等。' : null,
    toll: (run.toll ?? []).map((t) => ({ item: t.item, name: itemName(k, t.item) })),
    tollBlock: run.toll?.length ? TOLL_BLOCK : null,
    stayLine: stayLine(k, rules, zone),
    bell: run.bells.includes(layer), bells: [...run.bells], boss_tag: run.boss_tag ?? null, boss_name: run.boss_tag ? bossName(k, run.boss_tag) : null,
    layers: run.map ? netOf(state, run.map)?.sheets.length ?? rules.layers.length : rules.layers.length, origin: layer === ORIGIN, sinks, last: null,
  }
}
