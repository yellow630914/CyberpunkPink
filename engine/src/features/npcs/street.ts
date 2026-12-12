// L6 功能 npcs：街上的無名路人、活動小字、走動（M7-npc-gaps；NPC_SYSTEM 5.2、5.3；dev/adr/0023 P1、P5；dev/work/M7-npc-gaps.md 第三節）。
//
// 規則表 npc_street_rule（id default；內建預設是全部關閉，資料才打開）：
//   passers   每張街區圖同時站幾位路人（依時段）與路人的樣式（名字、字句）；路人沒有 NPC 資料，不能互動，只是背景（role passerby）。
//   activities 活動小字：一組條件（站的設施、時段、身分、勢力、屬性）對幾句話；符合的列裡條件最多的勝出，字句由「人、日子、時段」的固定亂數挑。
//   walk      走動：站在街上的人每過 step_minutes 換一格（從時段開頭算，第 0 步就是原本的格子）；站在設施格上的人不動。
// 位置與字句都是推導的、不存檔：同一份狀態（含時間）永遠算出同一個結果。亂數只看存檔種子與用途，不動游標。

import type { ContentEntry, GameState, Kernel, Presence, SegmentId } from '../../core'
import { Rng, SEGMENT_HOURS, SEGMENT_IDS, chebyshev, clone, hash32, isRecord, isSafeInt, pickCell, segmentDayOf, segmentOf, standCells } from '../../core'
import type { GridSheetCtx } from '../../core'
import { npcOf, resolveHaunt, whereIs } from './model'

export const STREET_KIND = 'npc_street_rule'

export interface PasserKind {
  id: string
  name: string
  weight?: number
  /** 這種路人的小字（沒有就走 activities） */
  doing?: string[]
  /** 只在這幾個時段出現；沒寫是任何時段 */
  segments?: SegmentId[]
  /** true：只在網內（district.net 的區）的街區出現；沒寫或 false：只在現實的街上出現（0ik⑨：網內不該有送貨的外送員） */
  net?: boolean
}

export interface ActivityRow {
  id: string
  /** 站的設施（種類或標記 id；街上沒有設施寫 street） */
  facility?: string[]
  segment?: SegmentId[]
  /** npc、passerby、resident、visitor、staff、passenger、net、rogue……（回答 peopleOn 的功能給的 role） */
  role?: string[]
  faction?: string[]
  attr?: string[]
  texts: string[]
}

export interface StreetRules {
  passers: { count: Partial<Record<SegmentId, [number, number]>>; pool: PasserKind[] }
  activities: ActivityRow[]
  walk: { step_minutes: number; range: number; passers: boolean }
}

/** 內建預設：全部關閉（沒載資料的測試與世界行為和以前一樣）。 */
export const DEFAULT_STREET_RULES: StreetRules = {
  passers: { count: {}, pool: [] },
  activities: [],
  walk: { step_minutes: 0, range: 2, passers: true },
}

const deepFreeze = <T,>(v: T): T => {
  if (v !== null && typeof v === 'object' && !Object.isFrozen(v)) {
    Object.freeze(v)
    for (const x of Object.values(v)) deepFreeze(x)
  }
  return v
}
/** 合好的規則表照內容那一筆的物件身分快取（0bh：以前每問一次就複製一遍；街上每個人每一步都問）。沒有那一筆時共用一份預設。回傳的是唯讀的（凍結）：要改請自己複製。 */
const RULES_BY_ENTRY = new WeakMap<object, StreetRules>()
let RULES_DEFAULT: StreetRules | undefined

export function streetRules(k: Pick<Kernel, 'content'>): StreetRules {
  const e = k.content.hasKind(STREET_KIND) ? k.content.get<ContentEntry & Partial<StreetRules>>(STREET_KIND, 'default') : undefined
  if (!e) return (RULES_DEFAULT ??= deepFreeze(clone(DEFAULT_STREET_RULES)))
  let r = RULES_BY_ENTRY.get(e)
  if (!r) RULES_BY_ENTRY.set(e, (r = deepFreeze(buildStreetRules(e))))
  return r
}

function buildStreetRules(e: ContentEntry & Partial<StreetRules>): StreetRules {
  const out = clone(DEFAULT_STREET_RULES)
  if (e.passers) {
    if (e.passers.count) out.passers.count = clone(e.passers.count)
    if (e.passers.pool) out.passers.pool = clone(e.passers.pool)
  }
  if (e.activities) out.activities = clone(e.activities)
  if (e.walk) out.walk = { ...out.walk, ...e.walk }
  return out
}

// ---- 格式 ----

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0
const textList = (v: unknown): v is string[] => Array.isArray(v) && v.length > 0 && v.every(isText)
const isSegment = (v: unknown): v is SegmentId => (SEGMENT_IDS as readonly unknown[]).includes(v)
const SEGMENT_LIST = SEGMENT_IDS.join('、')
const oneOrMany = (v: unknown): string[] | null => (isText(v) ? [v] : textList(v) ? v : null)

export function streetRuleProblems(e: Record<string, unknown>): string[] {
  const p: string[] = []
  for (const key of Object.keys(e)) if (!['id', 'name', 'passers', 'activities', 'walk'].includes(key)) p.push(`${key}：只有 passers、activities、walk`)
  if (e.passers !== undefined) {
    const pa = e.passers
    if (!isRecord(pa)) p.push('passers 要是 { count, pool }')
    else {
      for (const key of Object.keys(pa)) if (key !== 'count' && key !== 'pool') p.push(`passers.${key}：只有 count、pool`)
      if (pa.count !== undefined) {
        if (!isRecord(pa.count)) p.push(`passers.count 要是 { 時段（${SEGMENT_LIST}）: [最少, 最多] }`)
        else {
          for (const [seg, r] of Object.entries(pa.count)) {
            if (!isSegment(seg)) p.push(`passers.count.${seg}：時段只有 ${SEGMENT_LIST}`)
            else if (!(Array.isArray(r) && r.length === 2 && r.every((n) => isSafeInt(n) && n >= 0 && n <= 20) && (r[0] as number) <= (r[1] as number))) p.push(`passers.count.${seg} 要是 [最少, 最多]，0～20 的整數`)
          }
        }
      }
      if (pa.pool !== undefined) {
        if (!Array.isArray(pa.pool)) p.push('passers.pool 要是路人樣式的陣列')
        else {
          const seen = new Set<string>()
          pa.pool.forEach((x, i) => {
            const at = `passers.pool[${i}]`
            if (!isRecord(x)) return void p.push(`${at}：要是 { id, name, weight?, doing?, segments?, net? }`)
            for (const key of Object.keys(x)) if (!['id', 'name', 'weight', 'doing', 'segments', 'net'].includes(key)) p.push(`${at}.${key}：只有 id、name、weight、doing、segments、net`)
            if (x.net !== undefined && typeof x.net !== 'boolean') p.push(`${at}.net 要是 true 或 false（true 是只在網內出現）`)
            if (!isText(x.id)) p.push(`${at}.id 要是文字`)
            else if (seen.has(x.id)) p.push(`${at}.id「${x.id}」重複`)
            else seen.add(x.id)
            if (!isText(x.name)) p.push(`${at}.name 要是文字（路人的稱呼，例：路過的上班族）`)
            if (x.weight !== undefined && !(typeof x.weight === 'number' && Number.isFinite(x.weight) && x.weight > 0)) p.push(`${at}.weight 要是大於 0 的數字`)
            if (x.doing !== undefined && !textList(x.doing)) p.push(`${at}.doing 要是字句的陣列（至少一句）`)
            if (x.segments !== undefined && !(Array.isArray(x.segments) && x.segments.length > 0 && x.segments.every(isSegment))) p.push(`${at}.segments 要是時段（${SEGMENT_LIST}）的陣列`)
          })
        }
      }
    }
  }
  if (e.activities !== undefined) {
    if (!Array.isArray(e.activities)) p.push('activities 要是活動小字的陣列')
    else {
      const seen = new Set<string>()
      e.activities.forEach((x, i) => {
        const at = `activities[${i}]`
        if (!isRecord(x)) return void p.push(`${at}：要是 { id, facility?, segment?, role?, faction?, attr?, texts }`)
        for (const key of Object.keys(x)) if (!['id', 'facility', 'segment', 'role', 'faction', 'attr', 'texts'].includes(key)) p.push(`${at}.${key}：只有 id、facility、segment、role、faction、attr、texts`)
        if (!isText(x.id)) p.push(`${at}.id 要是文字`)
        else if (seen.has(x.id)) p.push(`${at}.id「${x.id}」重複`)
        else seen.add(x.id)
        if (!textList(x.texts)) p.push(`${at}.texts 要是字句的陣列（至少一句）`)
        for (const key of ['facility', 'role', 'faction', 'attr'] as const) if (x[key] !== undefined && oneOrMany(x[key]) === null) p.push(`${at}.${key} 要是文字或文字的陣列`)
        if (x.segment !== undefined) {
          const list = Array.isArray(x.segment) ? x.segment : [x.segment]
          if (list.length === 0 || !list.every(isSegment)) p.push(`${at}.segment 要是時段（${SEGMENT_LIST}）（一個或一個陣列）`)
        }
      })
    }
  }
  if (e.walk !== undefined) {
    const w = e.walk
    if (!isRecord(w)) p.push('walk 要是 { step_minutes, range, passers }')
    else {
      for (const key of Object.keys(w)) if (!['step_minutes', 'range', 'passers'].includes(key)) p.push(`walk.${key}：只有 step_minutes、range、passers`)
      if (w.step_minutes !== undefined && !(isSafeInt(w.step_minutes) && w.step_minutes >= 0 && w.step_minutes <= SEGMENT_HOURS * 60)) p.push(`walk.step_minutes 要是 0～${SEGMENT_HOURS * 60} 的整數（0 是不動）`)
      if (w.range !== undefined && !(isSafeInt(w.range) && w.range >= 1 && w.range <= 6)) p.push('walk.range 要是 1～6 的整數')
      if (w.passers !== undefined && typeof w.passers !== 'boolean') p.push('walk.passers 要是布林值')
    }
  }
  return p
}

// ---- 走動 ----

/** 這個時段開頭到現在過了幾分鐘。 */
function minutesIntoSegment(k: Pick<Kernel, 'timeRules'>, state: Pick<GameState, 'time'>): number {
  const t = state.time
  return (((t.hour - k.timeRules.dawnHour + 24) % 24) % SEGMENT_HOURS) * 60 + t.minute
}

const MAX_STEPS = 96

/**
 * 在街上挑一格，再依時間走動：第 0 步是 pickCell(seed, key, cells)（和沒有走動時逐格相同）；
 * 之後每過 step_minutes 一步，從上一格出發，在 cells 裡離它切比雪夫距離 ≤ range（含原地）的格子取雜湊最小（鍵 [...key, 'walk', s]）。
 * step_minutes 是 0 就不走。cells 空回 null。
 */
export function walkCell(
  k: Pick<Kernel, 'timeRules'>, state: Pick<GameState, 'time' | 'rng'>, key: ReadonlyArray<string | number>, cells: ReadonlyArray<readonly [number, number]>, walk: { step_minutes: number; range: number },
): [number, number] | null {
  let at: [number, number] | null = pickCell(state.rng.seed, key, cells)
  if (!at || walk.step_minutes <= 0) return at
  const steps = Math.min(MAX_STEPS, Math.floor(minutesIntoSegment(k, state) / walk.step_minutes))
  for (let s = 1; s <= steps; s++) {
    const here: [number, number] = at
    const near = cells.filter((c) => chebyshev(c, here) <= walk.range)
    at = pickCell(state.rng.seed, [...key, 'walk', s], near) ?? here
  }
  return at
}

// ---- 無名路人 ----

export const PASSER_ROLE = 'passerby'

/** 這張街區圖上這個時段的路人（k.grid.peopleOn 的回答的一部分）；規則沒開（時段沒有人數、沒有樣式）是空的。 */
export function passerPeople(ctx: GridSheetCtx): Presence[] {
  const { k, state } = ctx
  const rules = streetRules(k)
  const segment = segmentOf(state.time, k.timeRules)
  const range = rules.passers.count[segment]
  if (!range || range[1] <= 0) return []
  // 網內（district.net）只有網內的路人樣式，現實的街上只有現實的（0ik⑨）
  const inNet = state.location.district !== undefined && k.content.get<{ id: string; net?: unknown }>('district', state.location.district)?.net === true
  const kinds = rules.passers.pool.filter((x) => (!x.segments || x.segments.includes(segment)) && (x.net === true) === inNet)
  if (kinds.length === 0) return []
  const day = segmentDayOf(state.time, k.timeRules)
  const block = state.location.block ?? ''
  const n = new Rng(hash32(state.rng.seed, 'npcs/passers/count', block, day, segment)).int(range[0], range[1])
  const cells = standCells(ctx.sheet)
  const out: Presence[] = []
  for (let i = 0; i < n; i++) {
    const kind = new Rng(hash32(state.rng.seed, 'npcs/passers/kind', block, day, segment, i)).weighted(kinds, (x) => x.weight ?? 1)
    const key = ['npcs/passer', block, i, day, segment]
    const at = rules.walk.passers ? walkCell(k, state, key, cells, rules.walk) : pickCell(state.rng.seed, key, cells)
    if (at) out.push({ id: `${PASSER_ROLE}:${block}:${i}`, name: kind.name, at, role: PASSER_ROLE, ref: kind.id, uses: [] })
  }
  return out
}

// ---- 活動小字 ----

const asList = (v: string | string[] | undefined): string[] | undefined => (v === undefined ? undefined : Array.isArray(v) ? v : [v])

/** 這個人現在站的設施（種類與標記 id；街上沒有設施是 ['street']）。只有具名的人與路人有。 */
function facilitiesOf(k: Pick<Kernel, 'content' | 'timeRules'>, state: GameState, id: string): string[] {
  const h = whereIs(k, state, id)
  if (!h || h.facility === undefined) return ['street']
  const out = [h.facility]
  const block = resolveHaunt(k, state, id, h).block
  const entry = block !== undefined ? k.content.get<ContentEntry & { facilities?: unknown }>('block', block) : undefined
  const fac = entry && isRecord(entry.facilities) ? entry.facilities[h.facility] : undefined
  if (isRecord(fac) && isText(fac.type)) out.push(fac.type)
  return out
}

/**
 * 一個站在格子上的人現在在做什麼（一句小字；沒有符合的規則是 undefined）。純函式。
 * 路人先用自己樣式的 doing；其餘看 activities：條件都寫了才算符合（facility、segment、role、faction、attr），符合的列裡條件寫得最多的勝出，同分取前面的；
 * 字句由 hash32(種子, 人 id, 日子, 時段) 的固定亂數挑，同一個時段同一句。
 */
export function doingOf(k: Pick<Kernel, 'content' | 'timeRules'>, state: GameState, person: { id: string; role?: string; ref?: string }): string | undefined {
  const rules = streetRules(k)
  const segment = segmentOf(state.time, k.timeRules)
  const day = segmentDayOf(state.time, k.timeRules)
  const pick = (texts: string[]): string => texts[new Rng(hash32(state.rng.seed, 'npcs/doing', person.id, day, segment)).int(0, texts.length - 1)]!
  const role = person.role ?? 'npc'
  if (role === PASSER_ROLE) {
    const kind = rules.passers.pool.find((x) => x.id === person.ref)
    if (kind?.doing?.length) return pick(kind.doing)
  }
  const npc = role === 'npc' ? npcOf(k, state, person.id) : undefined
  const facilities = role === PASSER_ROLE ? ['street'] : npc ? facilitiesOf(k, state, person.id) : undefined
  let best: ActivityRow | undefined
  let bestScore = -1
  for (const row of rules.activities) {
    let score = 0
    let ok = true
    const need = (cond: string[] | undefined, have: readonly string[] | undefined): void => {
      if (cond === undefined) return
      score++
      if (!have || !cond.some((c) => have.includes(c))) ok = false
    }
    need(asList(row.facility), facilities)
    need(asList(row.segment), [segment])
    need(asList(row.role), [role])
    need(asList(row.faction), npc?.faction !== undefined ? [npc.faction] : undefined)
    need(asList(row.attr), npc?.persona.attrs)
    if (ok && score > bestScore) {
      best = row
      bestScore = score
    }
  }
  return best ? pick(best.texts) : undefined
}
