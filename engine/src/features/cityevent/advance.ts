// L6 功能 cityevent 的推進（time.passed）：每天 08:00 一拍，先轉換（預告到期 → 進行中、進行中到期 → 結束），再檢查哪些大事開始預告。
// 規格：dev/work/0cs-1-city-events.md「推進」與「介面（0cs 第 0 波定）」第 3 點。
// 處理函式只讀（嚴格模式）：用複製出來的模擬狀態一份一份往下算；一次跨好幾天最多補最近 3 天。
// 亂數：只看種子、大事 id、日子（hash32），同一個狀態同一個結果。

import type { Change, GameState, GameTime, Kernel, ReportDraft } from '../../core'
import { clone, dailyCrossings, effectCtx, tagsAllowed, toMinutes } from '../../core'
import type { CityEventEntry, CityEventState, Phase } from './model'
import {
  END_ACTION, MAX_CATCH_UP, POINT, SOON_ACTION, START_ACTION, announceDaysOf, chanceHit, cityEvents, cooldownOf, noticeText, onFlag, readCityEvents, rollDays, soonFlag, writeChange,
} from './model'

const MINUTES_PER_DAY = 1440

/** 一份大事的報告（system）：文字一句、觸發點 city_event。 */
export function eventDraft(state: Pick<GameState, 'pc' | 'location'>, action: string, id: string, phase: Phase | 'end', text: string, changes: Change[], data: Record<string, unknown> = {}): ReportDraft {
  return {
    kind: 'system', action, location: clone(state.location), ...(state.pc ? { actor: state.pc } : {}), party: [],
    timeline: [{ layer: 'meat', ...(state.pc ? { actor: state.pc } : {}), text, tag: action, data: { event: id, phase, ...data } }],
    changes, outcome: { result: 'ok', summary: text }, narration: { results: [text] },
    triggers: [{ point: POINT, where: { event: id, phase } }],
  }
}

/** 預告開始時的變更：立 :soon 與 soon_flags、記進 ext。 */
export function soonChanges(def: CityEventEntry, cur: CityEventState, at: number, starts: number): Change[] {
  const next: CityEventState = { soon: { ...cur.soon, [def.id]: { at, starts } }, on: { ...cur.on }, last: { ...cur.last } }
  delete next.on[def.id]
  return [
    { op: 'flag', key: soonFlag(def.id), value: true },
    ...(def.soon_flags ?? []).map((key): Change => ({ op: 'flag', key, value: true })),
    writeChange(next) as Change,
  ]
}

/** 結束（或取消預告）時的變更：兩種旗標都清掉、ext 的預告與進行中拿掉、記下結束的日子。 */
export function endChanges(def: Pick<CityEventEntry, 'id' | 'soon_flags'>, cur: CityEventState, day: number): Change[] {
  const next: CityEventState = { soon: { ...cur.soon }, on: { ...cur.on }, last: { ...cur.last, [def.id]: day } }
  delete next.soon[def.id]
  delete next.on[def.id]
  return [
    { op: 'flag', key: onFlag(def.id), value: null },
    { op: 'flag', key: soonFlag(def.id), value: null },
    ...(def.soon_flags ?? []).map((key): Change => ({ op: 'flag', key, value: null })),
    writeChange(next) as Change,
  ]
}

/** 進行中給那幾區加的區域狀態（核心的效果 district_state，source city，天數等於大事的天數；從那一拍的 08:00 算起）。解不出來的略過。 */
function stateChanges(k: Kernel, sim: GameState, def: CityEventEntry, days: number, from: number): Change[] {
  const list = (def.states ?? []).flatMap((row) => (row.district !== undefined ? [row.district] : (def.districts ?? [])).map((district) => ({
    kind: 'district_state', state: row.state, district, days, source: 'city', ...(row.vars ? { vars: { ...row.vars } } : {}),
  })))
  if (list.length === 0 || !k.effects.has('district_state')) return []
  const r = k.effects.resolve(list, effectCtx(k, sim, { source: 'builtin' }))
  if (r.errors.length > 0) return []
  // 加上去的區域狀態從那一拍的 08:00 起算（一次跨好幾天補算時，不從現在才開始）
  return r.changes.map((c) => (c.op === 'district.add' ? { ...c, inst: { ...(c.inst as Record<string, unknown>), from, until: from + days * MINUTES_PER_DAY } } : c))
}

/** 這一天（那一拍）這件大事能不能開始預告。 */
function mayStart(k: Kernel, sim: GameState, def: CityEventEntry, cur: CityEventState, day: number): boolean {
  const s = def.start
  if (!s) return false
  if (!tagsAllowed(sim.rules, def.tags)) return false
  const last = cur.last[def.id]
  if (last !== undefined && day - last < cooldownOf(def)) return false
  if (s.every_days !== undefined) {
    const first = s.first_day ?? 1
    if (day < first || (day - first) % s.every_days !== 0) return false
  }
  if (s.when !== undefined) {
    try {
      if (!k.conditions.test(s.when, { state: sim, stats: k.stats, timeRules: k.timeRules })) return false
    } catch {
      return false
    }
  }
  return s.chance === undefined || chanceHit(sim.rng.seed, def, day, s.chance)
}

/**
 * time.passed：跨過的每個 08:00（最多補最近 3 個）各走一拍。回傳要提交的報告（照時間順序）。
 * 沒有大事（沒有內容、或沒有任何一件在預告、進行中，也沒有寫 start 的）、或這一份報告被收回（rewind）什麼都不出。
 */
export function dayDrafts(k: Kernel, state: GameState, from: GameTime, to: GameTime): ReportDraft[] {
  const last = state.reports[state.reports.length - 1]
  if (!last || last.rewind) return []
  const days = dailyCrossings(from, to).slice(-MAX_CATCH_UP)
  if (days.length === 0) return []
  const defs = cityEvents(k)
  const byId = new Map(defs.map((d) => [d.id, d]))
  const cur0 = readCityEvents(state)
  if (Object.keys(cur0.soon).length === 0 && Object.keys(cur0.on).length === 0 && !defs.some((d) => d.start)) return []

  // 第一次要寫之前都讀原本的狀態；寫了才複製一份往下算
  let sim = state
  let copied = false
  const out: ReportDraft[] = []
  const push = (draft: ReportDraft): void => {
    out.push(draft)
    if (!copied) {
      sim = clone(state)
      copied = true
    }
    k.changes.applyAll(sim, draft.changes)
  }

  for (const at of days) {
    const day = at.day
    const atMin = toMinutes(at)
    // 1. 預告到期 → 進行中
    for (const id of Object.keys(readCityEvents(sim).soon).sort()) {
      const cur = readCityEvents(sim)
      const s = cur.soon[id]
      if (!s || day < s.starts) continue
      const def = byId.get(id)
      if (!def) {
        push(eventDraft(sim, END_ACTION, id, 'end', `「${id}」不見了。`, endChanges({ id }, cur, day)))
        continue
      }
      push(startDraft(k, sim, def, cur, day, atMin))
    }
    // 2. 進行中到期 → 結束
    for (const id of Object.keys(readCityEvents(sim).on).sort()) {
      const cur = readCityEvents(sim)
      const o = cur.on[id]
      if (!o || day < o.until) continue
      const def = byId.get(id)
      push(eventDraft(sim, END_ACTION, id, 'end', def ? `「${def.name}」結束了。` : `「${id}」結束了。`, endChanges(def ?? { id }, cur, day)))
    }
    // 3. 沒在預告、進行中、冷卻中、寫了 start 的：檢查開始
    for (const def of defs) {
      const cur = readCityEvents(sim)
      if (cur.soon[def.id] || cur.on[def.id] || !mayStart(k, sim, def, cur, day)) continue
      const starts = day + announceDaysOf(def)
      push(eventDraft(sim, SOON_ACTION, def.id, 'soon', noticeText(def, starts - day), soonChanges(def, cur, day, starts), { days: starts - day }))
      // 不預告（announce_days 0）：當天就開始
      if (starts <= day) push(startDraft(k, sim, def, readCityEvents(sim), day, atMin))
    }
  }
  return out
}

/** 預告到期：進行中。立旗標、清 :soon 與 soon_flags、記 ext、加區域狀態。 */
function startDraft(k: Kernel, sim: GameState, def: CityEventEntry, cur: CityEventState, day: number, atMin: number): ReportDraft {
  const length = rollDays(sim.rng.seed, def, day)
  const next: CityEventState = { soon: { ...cur.soon }, on: { ...cur.on, [def.id]: { from: day, until: day + length } }, last: { ...cur.last } }
  delete next.soon[def.id]
  const changes: Change[] = [
    { op: 'flag', key: soonFlag(def.id), value: null },
    ...(def.soon_flags ?? []).map((key): Change => ({ op: 'flag', key, value: null })),
    { op: 'flag', key: onFlag(def.id), value: true },
    writeChange(next) as Change,
    ...stateChanges(k, sim, def, length, atMin),
  ]
  return eventDraft(sim, START_ACTION, def.id, 'on', `「${def.name}」開始了。${def.text}`, changes, { days: length })
}
