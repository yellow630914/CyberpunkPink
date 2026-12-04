// L6 功能 home：住戶、家務、訪客的讀法（M5-home-people；DOWNTIME 7.1、7.8～7.10 節；dev/adr/0020 第十節、V47、V50、D5）。
// 只讀不寫的純函式：誰住在這裡（留宿、同居、契約人）、住不住得下、家務的效果、睡幾個人、人在哪一間。
//
// 契約人不存在 state.ext.home：每次問掛點 home.people（contract 回答；home 不讀 state.ext.contract）。
// 住戶要有上限也要有床：照順序（留宿與同居的先來先算，契約人排在後面）、超過上限或沒有床的那幾個「住不下」，不算住戶。同居的人和主角睡同一張床，不佔床位。
// 只有家（main）有住戶、家務與訪客；安全屋沒有（V46）。

import type { GameState, Kernel } from '../../core'
import { Rng, Sheet, hash32, isRecord, pickCell, segmentDayOf, segmentOf, standCells, toMinutes, weeklyRule } from '../../core'
import { defOfRow, furnitureCells, layoutAt, roomAtCell, rowCells } from './furn'
import type { RoomDef } from './furn'
import type { Base, JobEffect, JobEffectKey, StaffJobEntry } from './model'
import { homeRules, isText, staffJob } from './model'
import { shopRules } from './shopModel'

type Cx = Pick<Kernel, 'content'>
type Cy = Pick<Kernel, 'content' | 'hooks'>

// ---- 掛點：契約人 ----

/** home.people 的一個回答：住在你的據點的契約人（job 是他做的家務，要是 staff_job 的 id）。 */
export interface ContractPersonAnswer {
  owner: string
  npc: string
  kind: 'contract'
  job?: string
}

declare module '../../core' {
  interface HookMap {
    /** 問：現在有哪些契約人住在主角的據點（家）。回傳回答的陣列；沒有人回答就是沒有契約人。 */
    'home.people': [{ state: GameState }, ContractPersonAnswer[] | void]
  }
}

/** 有人回答的契約人（格式不合格的略過、同一個人只算一次）。 */
export function contractPeople(k: Pick<Kernel, 'hooks'>, state: GameState): ContractPersonAnswer[] {
  const out: ContractPersonAnswer[] = []
  const seen = new Set<string>()
  for (const { owner, result } of k.hooks.run('home.people', { state })) {
    const list = result as unknown
    if (!Array.isArray(list)) continue
    for (const a of list) {
      if (!isRecord(a) || !isText(a.npc) || seen.has(a.npc) || a.kind !== 'contract') continue
      if (a.job !== undefined && !isText(a.job)) continue
      seen.add(a.npc)
      out.push({ owner: isText(a.owner) ? a.owner : owner, npc: a.npc, kind: 'contract', ...(isText(a.job) ? { job: a.job } : {}) })
    }
  }
  return out
}

// ---- 時間 ----

/** 週的編號（和 rest 寫 sleeps:<週> 的算法一樣）：「這一週問過」用。 */
export function weekOf(k: Pick<Kernel, 'timeRules'>, minutes: number): number {
  const wk = weeklyRule(k.timeRules)
  return Math.floor((minutes - wk.offset) / wk.every) + 1
}

// ---- 床與上限 ----

/** 這一處的床位（家具的 beds 加總）。 */
export const bedsOf = (k: Cx, base: Pick<Base, 'furniture'>): number => base.furniture.reduce((n, r) => n + defOfRow(k, r).beds, 0)

/** 訪客座（沙發等家具的 seats 加總）。 */
export const seatsOf = (k: Cx, base: Pick<Base, 'furniture'>): number => base.furniture.reduce((n, r) => n + defOfRow(k, r).seats, 0)

/** 同時在場的訪客上限＝床位＋訪客座（DOWNTIME 7.9）。 */
export const visitorCap = (k: Cx, base: Pick<Base, 'furniture'>): number => bedsOf(k, base) + seatsOf(k, base)

/** 這一處額外的住戶名額：有開起來的店面 +2（home_rule.shop.resident_extra；M5-shop）。 */
export const extraResidentCap = (k: Cx, _state: Pick<GameState, 'ext'>, base: Base): number => (base.store ? shopRules(k).resident_extra : 0)

/** 這一級的住戶上限與家務上限（家務上限不含帳房的 +1，那個看有沒有雇：choreCap）。 */
export function limitsOf(k: Cx, state: Pick<GameState, 'ext'>, base: Base): { residents: number; chores: number } {
  const l = homeRules(k).limits[String(base.level)] ?? { residents: 0, chores: 0 }
  return { residents: l.residents + (l.residents > 0 ? extraResidentCap(k, state, base) : 0), chores: l.chores }
}

// ---- 住戶 ----

export type PersonKind = 'lodger' | 'cohabit' | 'contract'

export interface Placed {
  npc: string
  kind: PersonKind
  since: number
  /** 固定睡哪一間（區塊的字母） */
  room?: string
  /** 住得下（有名額、有床）；住不下的不算住戶 */
  fits: boolean
  /** 契約人做的家務 */
  job?: string
}

/** 住在這一處的每個人（留宿與同居的照住進來的先後、契約人在後面），每個人標了住不住得下。不是家是空的。 */
export function residentsOf(k: Cy, state: GameState, base: Base): Placed[] {
  if (!base.home) return []
  const lim = limitsOf(k, state, base)
  const beds = bedsOf(k, base)
  const own: Placed[] = [...base.residents].sort((a, b) => a.since - b.since).map((r) => ({ npc: r.npc, kind: r.kind, since: r.since, ...(r.room ? { room: r.room } : {}), fits: false }))
  const ownIds = new Set(own.map((p) => p.npc))
  const contract: Placed[] = contractPeople(k, state).filter((c) => !ownIds.has(c.npc)).map((c) => ({ npc: c.npc, kind: 'contract', since: 0, fits: false, ...(c.job ? { job: c.job } : {}) }))
  let n = 0
  let bedUsed = 1 // 主角自己一張
  for (const p of [...own, ...contract]) {
    if (n >= lim.residents) continue
    if (p.kind !== 'cohabit' && bedUsed + 1 > beds) continue
    p.fits = true
    n += 1
    if (p.kind !== 'cohabit') bedUsed += 1
  }
  return [...own, ...contract]
}

/** 現在睡在這裡的人數（主角加住得下的住戶〔同居的和主角同床不算〕加過夜而沒有同床的訪客）。不是家是 1。 */
export function sleepersOf(k: Cy, state: GameState, base: Base): number {
  if (!base.home) return 1
  const res = residentsOf(k, state, base).filter((p) => p.fits && p.kind !== 'cohabit').length
  const now = toMinutes(state.time)
  const guests = base.visitors.filter((v) => v.overnight === true && v.shared !== true && v.until > now).length
  return 1 + res + guests
}

/** 家裡還住得下一個要睡床的住戶嗎（住戶上限與床位都還有）。 */
export function roomForResident(k: Cy, state: GameState, base: Base, o: { shareBed?: boolean } = {}): boolean {
  if (!base.home) return false
  const lim = limitsOf(k, state, base)
  const fit = residentsOf(k, state, base).filter((p) => p.fits)
  if (fit.length >= lim.residents) return false
  if (o.shareBed) return true
  const used = 1 + fit.filter((p) => p.kind !== 'cohabit').length
  return used + 1 <= bedsOf(k, base)
}

// ---- 家務 ----

export interface ActiveJob {
  job: StaffJobEntry
  effect: JobEffect
  source: 'paid' | 'contract'
  npc?: string
  /** 要的家具有沒有（沒有的話效果不算） */
  ok: boolean
}

const hasFunc = (k: Cx, base: Pick<Base, 'furniture'>, fn: string): boolean => base.furniture.some((r) => defOfRow(k, r).funcs.includes(fn))

/** 現在有效的職位：每個職位只算一個（同一個職位雇兩個不疊加；花錢雇的優先，再來是契約人〔要住得下〕）。不是家是空的。 */
export function activeJobs(k: Cy, state: GameState, base: Base): ActiveJob[] {
  if (!base.home) return []
  const out: ActiveJob[] = []
  const seen = new Set<string>()
  const add = (job: StaffJobEntry, effect: JobEffect, source: ActiveJob['source'], npc?: string, hacked = false): void => {
    seen.add(job.id)
    // 被駭的機娘不再算「看家」（M7-npc-gaps；半夜開門）：舒適度等其他效果照舊
    out.push({ job, effect, source, ...(npc ? { npc } : {}), ok: (job.needs === undefined || hasFunc(k, base, job.needs)) && !(hacked && effect.key === 'watch') })
  }
  for (const row of base.staff) {
    const job = staffJob(k, row.job)
    if (!job || seen.has(job.id)) continue
    add(job, row.mode === 'alt' && job.alt ? job.alt : job.effect, 'paid', row.npc, row.hacked === true)
  }
  for (const p of residentsOf(k, state, base)) {
    if (p.kind !== 'contract' || !p.fits || !p.job) continue
    const job = staffJob(k, p.job)
    if (!job || job.contract !== true || seen.has(job.id)) continue
    add(job, job.effect, 'contract', p.npc)
  }
  return out
}

/** 有效的職位裡某一種效果的合計（要的家具沒有的不算）。 */
export function jobValue(k: Cy, state: GameState, base: Base, key: JobEffectKey): number {
  return activeJobs(k, state, base).filter((a) => a.ok && a.effect.key === key).reduce((n, a) => n + (a.effect.value ?? 0), 0)
}

/** 有沒有某一種效果在作用。 */
export const hasJobEffect = (k: Cy, state: GameState, base: Base, key: JobEffectKey): boolean => activeJobs(k, state, base).some((a) => a.ok && a.effect.key === key)

/** 家務的名額上限（這一級的，加上帳房的 +1）。 */
export const choreCap = (k: Cy, state: GameState, base: Base): number => limitsOf(k, state, base).chores + jobValue(k, state, base, 'chores')

// ---- 舒適度與睡眠 ----

/** 住戶與家務給的舒適度（DOWNTIME 7.6）：同居的人每位 +1、女僕與機娘各 +2。不是家是 0。 */
export function peopleComfortOf(k: Cy, state: GameState, base: Base): number {
  if (!base.home) return 0
  const cohab = residentsOf(k, state, base).filter((p) => p.fits && p.kind === 'cohabit').length
  return cohab * homeRules(k).people.cohabit_comfort + jobValue(k, state, base, 'comfort')
}

// ---- 人在哪一間 ----

/** 一張床：在哪一間、哪一張圖的哪一格（家具的格子；一件家具有幾張床就從它的第 1、2 格依序排）。 */
interface BedSlot {
  zone: string
  sheet: string
  at: [number, number]
}

interface Night {
  /** 主角睡的那一間 */
  pc: string | null
  /** 每個過夜的人睡哪一間 */
  rooms: Map<string, string>
  /** 每個過夜的人的床（那一格）；沒有床位的（退到第一間房）不在裡面。同居的與同床的訪客是主角那一張 */
  beds: Map<string, BedSlot>
  /** 睡在床上而不是和主角同床的人（客房的條件用）：住戶與過夜的訪客 */
  guests: Set<string>
}

/** 每張床的位置（一件家具有幾張床就重複幾次，床在家具的第 i 格；區塊的字母查不到用 fallback）。 */
function bedSlots(k: Cx, base: Base, fallback: string | null): BedSlot[] {
  const layout = layoutAt(k, base, base.level, homeRules(k).slots_default)
  if (!layout) return []
  const out: BedSlot[] = []
  for (const row of base.furniture) {
    const def = defOfRow(k, row)
    if (def.beds <= 0) continue
    const z = roomAtCell(layout, row.sheet, row.x, row.y)?.zone ?? fallback
    const cells = rowCells(k, row)
    if (z) for (let i = 0; i < def.beds; i++) { const c = cells[Math.min(i, cells.length - 1)]!; out.push({ zone: z, sheet: row.sheet, at: [c.x, c.y] }) }
  }
  return out
}

/** 晚上誰睡哪一間：主角睡第一張床、同居的和他同一張、其餘照住進來的先後分後面的床，沒有床位的退到第一間房。 */
function nightPlan(k: Cy, state: GameState, base: Base): Night {
  const layout = layoutAt(k, base, base.level, homeRules(k).slots_default)
  const rooms = layout ? Object.values(layout.rooms) : []
  const first = rooms[0]?.zone ?? null
  const slots = bedSlots(k, base, first)
  const pc = slots[0]?.zone ?? first
  const out: Night = { pc, rooms: new Map(), beds: new Map(), guests: new Set() }
  if (!layout || !pc) return out
  const valid = (z: string | undefined): z is string => !!z && Object.hasOwn(layout.rooms, z)
  let i = 1
  /** 他睡的那一間與那張床：指定的房間優先（那時沒有床的格子）；沒指定就分下一張床，床不夠退到第一間房 */
  const sleep = (npc: string, room: string | undefined): void => {
    const slot = valid(room) ? undefined : slots[i++]
    const z = valid(room) ? room : (slot?.zone ?? first!)
    out.rooms.set(npc, z)
    out.guests.add(npc)
    if (slot) out.beds.set(npc, slot)
  }
  const withPc = (npc: string, room: string): void => {
    out.rooms.set(npc, room)
    if (slots[0] && slots[0].zone === room) out.beds.set(npc, slots[0])
  }
  for (const p of residentsOf(k, state, base)) {
    if (!p.fits) continue
    if (p.kind === 'cohabit') withPc(p.npc, valid(p.room) ? p.room : pc)
    else sleep(p.npc, p.room)
  }
  const now = toMinutes(state.time)
  for (const v of base.visitors) {
    if (v.overnight !== true || v.until <= now) continue
    if (v.shared === true) withPc(v.npc, pc)
    else sleep(v.npc, undefined)
  }
  return out
}

/** 有住戶、契約人或過夜的訪客睡在哪幾間（區塊的字母；同居的和主角同床不算）：客房用途的條件（DOWNTIME 7.4）。 */
export function residentRoomsOf(k: Cy, state: GameState, base: Base): string[] {
  if (!base.home) return []
  const plan = nightPlan(k, state, base)
  return [...new Set([...plan.guests].map((n) => plan.rooms.get(n)!))]
}

/** 這個人晚上睡哪一間（不看現在是什麼時段）：住戶與過夜的訪客；沒有是 null。客房的親密度加成用。 */
export function nightRoom(k: Cy, state: GameState, base: Base, npc: string): string | null {
  return nightPlan(k, state, base).rooms.get(npc) ?? null
}

/** 這個時段是不是晚上（黃金時段之後到清晨：深夜與清晨）。 */
export function isNight(k: Pick<Kernel, 'timeRules'>, state: Pick<GameState, 'time'>): boolean {
  const seg = segmentOf(state.time, k.timeRules)
  return seg === 'late' || seg === 'dawn'
}

/**
 * 這個人現在在哪一間（區塊的字母）；不在家是 null。純函式（V47）：
 *   晚上，住戶在自己的床那一間（住戶各有一張床，照住進來的先後分；同居的和主角同一張），過夜的訪客一樣；家務的人不在；
 *   白天，住戶與家務的人照「存檔種子＋日子＋時段＋那個人」挑一間不是浴廁的房；訪客在主室（第一間房）。
 * 住不下的住戶、沒有版面的家、不認得的人都是 null。
 */
export function roomOf(k: Cy & Pick<Kernel, 'timeRules'>, state: GameState, base: Base, npc: string): string | null {
  const layout = layoutAt(k, base, base.level, homeRules(k).slots_default)
  if (!layout || !base.home) return null
  const rooms = Object.values(layout.rooms)
  if (rooms.length === 0) return null
  const night = isNight(k, state)
  const day = (): string => dayRoom(k, state, rooms, npc)
  const now = toMinutes(state.time)
  const res = residentsOf(k, state, base).find((p) => p.npc === npc)
  if (res) return res.fits ? (night ? (nightPlan(k, state, base).rooms.get(npc) ?? null) : day()) : null
  const guest = base.visitors.find((v) => v.npc === npc && v.until > now)
  if (guest) return night && guest.overnight === true ? (nightPlan(k, state, base).rooms.get(npc) ?? null) : rooms[0]!.zone
  if (base.staff.some((s) => s.npc === npc)) return night ? null : day()
  return null
}

/** 白天這個人在哪一間：照「存檔種子＋日子＋時段＋那個人」從不是浴廁的房間挑一間（都是寫死用途的房間就從全部挑）。 */
function dayRoom(k: Pick<Kernel, 'timeRules'>, state: GameState, rooms: RoomDef[], who: string): string {
  const open = rooms.filter((r) => r.fixed_use === undefined)
  const pool = open.length > 0 ? open : rooms
  return new Rng(hash32(state.rng.seed, 'home.room', segmentDayOf(state.time, k.timeRules), segmentOf(state.time, k.timeRules), who)).pick(pool).zone
}

// ---- 人站在哪一格（dev/adr/0023 P12；推導的，不存檔） ----

/** 沒有 NPC 資料的家務（派遣的）在格子上用的 id：home:staff:<家務的編號>。 */
export const staffPersonId = (jobId: string): string => `home:staff:${jobId}`

/**
 * 這個人現在站在哪一張圖的哪一格；不在家（roomOf 是 null）是 null。who 是 NPC 的 id，或 staffPersonId（派遣的家務：白天在家、晚上不在）：
 *   晚上睡覺的人在他的床那一格（床是家具，格子走不上去沒關係：人不擋路，approachOf 會找床旁邊的格子；沒有床位的退到他那一間的地板）；
 *   其餘用 pickCell(['home/cell', who, 日子, 時段]) 在他那一間的 standCells 裡挑（擺了家具的格子不是候選，所以擺一件家具只會讓站在那一格的人換位）。
 * 那一間在好幾張圖上都有格子時用順序在前的那一張。沒有候選格（整間房被家具佔滿）是 null。
 */
export function personSpot(k: Cy & Pick<Kernel, 'timeRules'>, state: GameState, base: Base, who: string): { sheet: string; at: [number, number] } | null {
  const layout = layoutAt(k, base, base.level, homeRules(k).slots_default)
  if (!layout || !base.home) return null
  const night = isNight(k, state)
  const row = who.startsWith('home:staff:') ? base.staff.find((s) => s.npc === undefined && staffPersonId(s.id) === who) : undefined
  let room: string | null
  if (row) room = night ? null : dayRoom(k, state, Object.values(layout.rooms), who)
  else room = roomOf(k, state, base, who)
  if (room === null) return null
  if (night) {
    const bed = nightPlan(k, state, base).beds.get(who)
    if (bed) return { sheet: bed.sheet, at: [...bed.at] }
  }
  const patches = furnitureCells(k, base.furniture)
  const key = ['home/cell', who, segmentDayOf(state.time, k.timeRules), segmentOf(state.time, k.timeRules)]
  for (const id of layout.order) {
    const sheet = new Sheet(layout.sheets[id]!.def, patches[id])
    const at = pickCell(state.rng.seed, key, standCells(sheet, { zone: room }))
    if (at) return { sheet: id, at }
  }
  return null
}

/** personSpot 的格子（工單丑 8 的 personCell）：不在家或沒有地方站是 null。 */
export const personCell = (k: Cy & Pick<Kernel, 'timeRules'>, state: GameState, base: Base, who: string): [number, number] | null => personSpot(k, state, base, who)?.at ?? null

// ---- 居家的觸發點帶的東西 ----

/** 觸發點 home 的 where 多帶：有哪些住戶與家務、幾位訪客（居家事件的條件看它）。不是家是空的。 */
export function peopleWhere(k: Cy, state: GameState, base: Base): Record<string, unknown> {
  if (!base.home) return {}
  const res = residentsOf(k, state, base).filter((p) => p.fits)
  const jobs = [...new Set([...base.staff.map((s) => s.job), ...res.filter((p) => p.job).map((p) => p.job!)])]
  return {
    ...(res.length > 0 ? { residents: res.map((p) => p.npc), cohabit: res.some((p) => p.kind === 'cohabit') } : {}),
    ...(jobs.length > 0 ? { staff: jobs } : {}),
    ...(base.visitors.length > 0 ? { visitors: base.visitors.map((v) => v.npc) } : {}),
  }
}
