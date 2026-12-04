// L6 功能 home：家務的入口與工錢（M5-home-people；DOWNTIME 7.8 節「家務」、第 5 節的第 7 項）。
// 雇、辭：報告 home.staff（deal）。工錢是每週帳單 bill.collect 的一項（順序 7，帳戶或現金），沒付成（或玩家把這一項停掉）那個人不再來（bill.settled）。
// 一個職位只有一個效果在作用（同一個職位雇兩個不疊加：雇得了，工錢照付，效果只算一個）；契約人做家務不用工錢、不佔家務上限（people.ts 讀 home.people）。
// 雇的時候照 spy_chance 擲一個旗標（只存著，耳目的後果是內容）。請認識的人來做：親密度 20 以上，擲魅力＋交涉或誘惑，DC = 14 − ⌊親密度 ÷ 10⌋；名冊上的人不能當家務。

import type { Change, GameState, Kernel, ReportDraft } from '../../core'
import { ActionBlocked, deriveRng, formatAmount, meterOf, toMinutes } from '../../core'
import { NO_DATA, askCondition, homeBlock, knownPerson, nameOf, passed, rollSocial, rolledDraft, socialOdds } from './lodge'
import type { SocialOdds } from './lodge'
import { defOfRow } from './furn'
import { homeRules, mainBase, readHome, staffJob, writeHome } from './model'
import type { Base, StaffRow } from './model'
import { draftOf } from './draft'
import { choreCap, weekOf } from './people'

export const STAFF_ACTION = 'home.staff'
/** 帳單裡家務的工錢在第幾項（DOWNTIME 5.1：第 7 項） */
export const STAFF_ORDER = 7
export const staffLineId = (id: string): string => `staff:${id}`

/** 家具功能的中文名（要什麼家具的原因用）。 */
const FUNC_NAME: Record<string, string> = { kitchen: '廚房組', charger: '充電座' }
const funcName = (f: string): string => FUNC_NAME[f] ?? f

export interface HireOpts {
  /** 請認識的人來做（角色的 id）；不寫是派遣、外包 */
  npc?: string
  /** 工錢（有 wage_range 的職位可以在範圍裡談；不寫是預設） */
  wage?: number
  /** 家用機娘設成「看家」（職位的 alt 效果） */
  mode?: 'alt'
  skill?: string
  /** 看門的：付保護費給哪個勢力（勢力的 id；M7-npc-gaps） */
  faction?: string
}

/** 請認識的人做家務的檢定（式子與機率）；問不了是 null。 */
export function hireChance(k: Kernel, state: GameState, npc: string, o: { skill?: string } = {}): SocialOdds | null {
  if (!state.pc || !knownPerson(k, state, npc, ['affinity'])) return null
  const r = homeRules(k).people
  return socialOdds(k, state, r.ask_dc - Math.floor(meterOf(k, state, 'affinity', npc) / r.ask_per), o.skill)
}

/** 雇現在行不行；行是 null。 */
export function hireBlock(k: Kernel, state: GameState, job: string, o: HireOpts = {}): string | null {
  const entry = staffJob(k, job)
  if (!entry) return `沒有「${job}」這個職位。`
  const home = homeBlock(k, state, STAFF_ACTION)
  if ('why' in home) return home.why
  const b = home.base
  const cap = choreCap(k, state, b)
  if (cap <= 0) return `${b.level} 級的家沒有地方給家務（要 1 級以上）。`
  if (b.staff.length >= cap) return `家務的名額滿了（${b.staff.length}／${cap}）。`
  if (b.locked) return '家的門鎖被換掉了，付清欠的房租才請得進人。'
  if (entry.needs !== undefined && !b.furniture.some((r) => defOfRow(k, r).funcs.includes(entry.needs!))) return `沒有${funcName(entry.needs)}，雇不了${entry.name}。`
  if (o.wage !== undefined) {
    const [lo, hi] = entry.wage_range ?? [entry.wage, entry.wage]
    if (!Number.isSafeInteger(o.wage) || o.wage < lo || o.wage > hi) return lo === hi ? `${entry.name}的工錢是 ${formatAmount(lo)}，不能談。` : `${entry.name}的工錢要在 ${formatAmount(lo)}～${formatAmount(hi)} 之間。`
  }
  if (o.mode === 'alt' && !entry.alt) return `${entry.name}沒有別的模式。`
  if (o.faction !== undefined) {
    if (entry.effect.key !== 'guard' && entry.alt?.key !== 'guard') return `${entry.name}不收保護費，不用指定勢力。`
    if (!k.content.hasKind('faction') || !k.content.has('faction', o.faction)) return `沒有「${o.faction}」這個勢力。`
  }
  if (o.npc !== undefined) {
    const npc = o.npc
    if (!knownPerson(k, state, npc, ['affinity'])) return NO_DATA
    const name = nameOf(state, npc)
    if (askCondition(k, state, { kind: 'in_roster', who: npc }) === true) return `${name}是你名冊上的夥伴，不是僕人。`
    if (b.staff.some((s) => s.npc === npc)) return `${name}已經在幫你做家務了。`
    const aff = meterOf(k, state, 'affinity', npc)
    const r = homeRules(k).people
    if (aff < r.ask_affinity) return `${name}和你還不夠熟（親密度 ${aff}，要 ${r.ask_affinity} 以上）。`
    if (b.asked[`staff:${npc}`] === weekOf(k, toMinutes(state.time))) return `你這一週已經問過${name}了，下週再說。`
  }
  return null
}

/**
 * 雇：加進家務、記旗標；從這一週的帳單起付工錢。請認識的人來做要擲（失敗這一週不能再問，沒有雇成）。
 * 報告 home.staff（deal）。
 */
export function hireDraft(k: Kernel, state: GameState, job: string, o: HireOpts = {}): ReportDraft {
  const block = hireBlock(k, state, job, o)
  if (block) throw new ActionBlocked(block)
  const entry = staffJob(k, job)!
  const h = readHome(state)
  const b = h.bases[h.main!]!
  const now = toMinutes(state.time)
  const wage = o.wage ?? entry.wage
  const name = o.npc !== undefined ? nameOf(state, o.npc) : undefined
  const data: Record<string, unknown> = { job, wage, ...(o.npc ? { npc: o.npc } : {}) }
  let roll
  if (o.npc !== undefined) {
    const aff = meterOf(k, state, 'affinity', o.npc)
    const r = homeRules(k).people
    const week = weekOf(k, now)
    roll = rollSocial(k, state, r.ask_dc - Math.floor(aff / r.ask_per), `${STAFF_ACTION}/${o.npc}/${week}`, o.skill)
    if (!passed(roll)) {
      b.asked[`staff:${o.npc}`] = week
      return rolledDraft(state, STAFF_ACTION, [writeHome(h)], 'refused', `${name}不肯來做${entry.name}，這一週不能再問了。`, roll, data, { kind: 'deal' })
    }
    delete b.asked[`staff:${o.npc}`]
  }
  h.seq += 1
  const id = `s${h.seq}`
  const spy = entry.spy_chance !== undefined && entry.spy_chance > 0 ? deriveRng(state.rng, `${STAFF_ACTION}/${id}/spy`).chance(entry.spy_chance) : false
  b.staff.push({ id, ...(o.npc ? { npc: o.npc } : {}), job, wage, ...(spy ? { spy: true } : {}), since: now, ...(o.mode ? { mode: o.mode } : {}), ...(o.faction ? { faction: o.faction } : {}) })
  const text = `你請了${entry.name}${name ? `（${name}）` : ''}，每週工錢 ${formatAmount(wage)}，從這一週的帳單起付。`
  const changes: Change[] = [writeHome(h)]
  data.id = id
  if (roll) return rolledDraft(state, STAFF_ACTION, changes, 'hired', text, roll, data, { kind: 'deal' })
  return draftOf(state, STAFF_ACTION, [...changes, { op: 'rng', advance: 1 }], 'hired', text, { kind: 'deal', data })
}

/** 辭掉一個家務：id 是那一筆的編號（s1……），或職位的 id（辭掉第一個）。 */
export function fireBlock(k: Kernel, state: GameState, id: string): string | null {
  const home = homeBlock(k, state, STAFF_ACTION)
  if ('why' in home) return home.why
  return findStaff(home.base, id) ? null : `你沒有請「${id}」。`
}

const findStaff = (b: Pick<Base, 'staff'>, id: string) => b.staff.find((s) => s.id === id) ?? b.staff.find((s) => s.job === id)

export function fireDraft(k: Kernel, state: GameState, id: string): ReportDraft {
  const block = fireBlock(k, state, id)
  if (block) throw new ActionBlocked(block)
  const h = readHome(state)
  const b = h.bases[h.main!]!
  const row = findStaff(b, id)!
  b.staff = b.staff.filter((s) => s.id !== row.id)
  const entry = staffJob(k, row.job)
  const who = row.npc ? nameOf(state, row.npc) : (entry?.name ?? row.job)
  return draftOf(state, STAFF_ACTION, [writeHome(h)], 'fired', `你辭掉了${entry?.name ?? row.job}${row.npc ? `（${who}）` : ''}。`, { kind: 'deal', data: { id: row.id, job: row.job, ...(row.npc ? { npc: row.npc } : {}) } })
}

// ---- 每週帳單 ----

type StaffLine = { id: string; owner: string; name: string; kind: 'due'; amount: number; order: number; pay: 'either' }

/** 帳單裡每個家務一項（帳戶或現金；工錢是 0 的不收）。契約人做家務沒有工錢，不在這裡。 */
export function staffLines(k: Kernel, state: GameState): StaffLine[] {
  const b = mainBase(state)
  if (!b) return []
  return b.staff.filter((s) => s.wage > 0).map((s) => ({
    id: staffLineId(s.id), owner: 'home', name: `${staffJob(k, s.job)?.name ?? s.job}${s.npc ? `（${nameOf(state, s.npc)}）` : ''}的工錢`, kind: 'due' as const, amount: s.wage, order: STAFF_ORDER, pay: 'either' as const,
  }))
}

/**
 * 一週結算之後：沒付成（或玩家把這一項停掉）的家務不再來。回傳要拿掉的那幾個（h 是要改的家園狀態，呼叫的人負責寫回去）。
 */
export function dismissUnpaid(h: ReturnType<typeof readHome>, lines: Array<{ id: string; owner: string; unpaid: number; skipped?: true }>): StaffRow[] {
  const b = h.main ? h.bases[h.main] : undefined
  if (!b) return []
  const gone = b.staff.filter((s) => {
    const l = lines.find((x) => x.owner === 'home' && x.id === staffLineId(s.id))
    return !!l && (l.unpaid > 0 || l.skipped === true)
  })
  if (gone.length > 0) b.staff = b.staff.filter((s) => !gone.includes(s))
  return gone
}

