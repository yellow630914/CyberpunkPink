// L6 功能 home：住戶、家務、訪客給畫面看的資料（M5-home-people；UI 第 12 節的「住戶」）。唯讀的純函式。
// 每個人：是誰、哪一種、這個時段在哪一間、效果；訪客剩多久；家務的週薪；住戶上限、家務上限、床位。

import type { GameState, Kernel } from '../../core'
import { toMinutes } from '../../core'
import { layoutAt } from './furn'
import { homeRules, staffJob } from './model'
import type { Base } from './model'
import { activeJobs, bedsOf, choreCap, limitsOf, personCell, residentsOf, roomOf, seatsOf, sleepersOf, staffPersonId, visitorCap } from './people'
import { pickBase } from './rooms'

export interface PersonView {
  /** 角色的 id；派遣的家務沒有 */
  npc: string | null
  name: string
  kind: 'lodger' | 'cohabit' | 'contract' | 'staff' | 'visitor'
  /** 家務的職位（契約人做家務也帶） */
  job?: string
  job_name?: string
  /** 家務這一筆自己的編號（s1、s2……，帳單的項目是 staff:<編號>；只有家務列帶） */
  job_id?: string
  /** 家用機娘的模式（沒寫是預設的效果，'alt' 是看家；只有家務列有設才帶） */
  mode?: string
  /** 這個時段在哪一間（區塊的字母）；不在家是 null */
  room: string | null
  room_name?: string
  /** 這個時段站在家的地圖上的哪一格（引擎推導的，畫面照它畫人；dev/adr/0023 P12）；不在家、沒有地方站沒有這一欄 */
  at?: [number, number]
  /** 住戶：住得下嗎（住不下的不算住戶，照順序排在後面） */
  fits?: boolean
  /** 給玩家看的一句話：效果或住不下的原因 */
  note?: string
  /** 家務每週的工錢（契約人做的沒有） */
  wage?: number
  /** 訪客：什麼時候走（總分鐘）與還剩幾分鐘 */
  until?: number
  left_minutes?: number
  overnight?: boolean
  /** 現在這個職位的效果有沒有在作用（同一個職位只算一個、要的家具要有） */
  active?: boolean
}

export interface PeopleView {
  base: string
  people: PersonView[]
  residents: { used: number; cap: number }
  chores: { used: number; cap: number }
  beds: { total: number; sleepers: number }
  visitors: { now: number; cap: number; seats: number }
  /** 每週家務的工錢合計 */
  wage_total: number
  /** 被哪些勢力找到了 */
  exposed: string[]
}

const EFFECT_NOTE: Record<string, (v: number | undefined) => string> = {
  comfort: (v) => `舒適度 +${v ?? 0}`,
  watch: () => '看家：闖空門先被擋一次',
  fed: () => '睡一覺後「吃得好」：到下次睡一覺前生命上限提高',
  guard: (v) => `上門的機率 −${v ?? 0}%`,
  shop: () => '你不在時店面照常營業',
  chores: (v) => `家務上限 +${v ?? 0}`,
}

/** 家（或指定的那一處）的人：住戶、契約人、家務、訪客。安全屋沒有人，回 null。base 不寫是人在的那一處再沒有是家。 */
export function peopleView(k: Kernel, state: GameState, baseId?: string): PeopleView | null {
  const b: Base | null = pickBase(state, baseId)
  if (!b || !b.home) return null
  const now = toMinutes(state.time)
  const layout = layoutAt(k, b, b.level, homeRules(k).slots_default)
  const roomName = (z: string | null): string | undefined => (z && layout?.rooms[z]?.name) || undefined
  const where = (npc: string): { room: string | null; room_name?: string; at?: [number, number] } => {
    const room = roomOf(k, state, b, npc)
    const name = roomName(room)
    const at = room !== null ? personCell(k, state, b, npc) : null
    return { room, ...(name ? { room_name: name } : {}), ...(at ? { at } : {}) }
  }
  /** 沒有 NPC 資料的家務（派遣的）：白天在家，格子用 home:staff:<編號>；房間欄照舊是 null */
  const unnamedAt = (jobId: string): { at?: [number, number] } => {
    const at = personCell(k, state, b, staffPersonId(jobId))
    return at ? { at } : {}
  }
  const active = activeJobs(k, state, b)
  const noteOf = (jobId: string, counted = true): { note?: string; active: boolean } => {
    const a = active.find((x) => x.job.id === jobId)
    const job = staffJob(k, jobId)
    if (!a || !job || !counted) return { active: false, ...(job ? { note: '同一個職位只算一個，這個沒有加成' } : {}) }
    if (!a.ok) return { active: false, note: '缺少要的家具，這個職位沒有效果' }
    return { active: true, note: (EFFECT_NOTE[a.effect.key] ?? (() => ''))(a.effect.value) }
  }
  const people: PersonView[] = []
  for (const p of residentsOf(k, state, b)) {
    const job = p.job ? staffJob(k, p.job) : undefined
    people.push({
      npc: p.npc, name: state.actors[p.npc]?.name ?? p.npc, kind: p.kind, ...(p.job ? { job: p.job, ...(job ? { job_name: job.name } : {}) } : {}), ...where(p.npc), fits: p.fits,
      ...(!p.fits ? { note: '住不下（住戶上限或床位不夠）' } : p.job ? noteOf(p.job) : {}),
    })
  }
  for (const s of b.staff) {
    const job = staffJob(k, s.job)
    people.push({
      npc: s.npc ?? null, name: s.npc ? (state.actors[s.npc]?.name ?? s.npc) : (job?.name ?? s.job), kind: 'staff', job: s.job, job_id: s.id, ...(s.mode ? { mode: s.mode } : {}), ...(job ? { job_name: job.name } : {}), ...(s.npc ? where(s.npc) : { room: null, ...unnamedAt(s.id) }), wage: s.wage, ...noteOf(s.job, b.staff.findIndex((x) => x.job === s.job) === b.staff.indexOf(s)),
    })
  }
  for (const v of b.visitors) {
    people.push({
      npc: v.npc, name: state.actors[v.npc]?.name ?? v.npc, kind: 'visitor', ...where(v.npc), until: v.until, left_minutes: Math.max(0, v.until - now), ...(v.overnight ? { overnight: true } : {}),
    })
  }
  const lim = limitsOf(k, state, b)
  return {
    base: b.id, people,
    residents: { used: residentsOf(k, state, b).filter((p) => p.fits).length, cap: lim.residents },
    chores: { used: b.staff.length, cap: choreCap(k, state, b) },
    beds: { total: bedsOf(k, b), sleepers: sleepersOf(k, state, b) },
    visitors: { now: b.visitors.filter((v) => v.until > now).length, cap: visitorCap(k, b), seats: seatsOf(k, b) },
    wage_total: b.staff.reduce((n, s) => n + s.wage, 0),
    exposed: [...b.exposed_to],
  }
}
