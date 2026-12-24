// L6 功能 away 的派與叫回來（FIXER 第 7 節；DOWNTIME 4.3；dev/work/M5-away.md「要做的」1、2）。
// 可以派去做什麼 = 內建的 away_job（needs 成立的）加掛點 away.jobs 的回答；一個人一週一件；派出去身上是 busy，週一結算才拿掉。
// 改狀態的入口都是匯出一個純函式、回傳報告草稿；不成立丟 ActionBlocked，原因是給玩家看的完整句子、一條一個條件。

import type { Change, ContentEntry, Effect, GameState, Kernel, ReportDraft, TimelineBeat } from '../../core'
import { ActionBlocked, BUSY_NOTE_MAX, busyBy, clone, isRecord, meterOf, repGrade, tagsAllowed, toMinutes, weeklyRule } from '../../core'
import type { AwayJobAnswer, AwayRules, AwayTermsAnswer, Face, OutEntry, PayKind } from './model'
import {
  ASSIGN_ACTION, FACES, RECALL_ACTION, VENUE_BLOCK, actorName, awayJobs, awayRules, conditionHolds, conditionWhy, hasCondition, isText, readAway,
} from './model'

const own = (o: object | undefined, key: string): boolean => !!o && Object.hasOwn(o, key)
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const MAX_GRADE = 5

// ---- 週的編號（和帳單同一個算法：週一 06:00 結算，現在這一週的編號 = 下一個週一結算時的編號 − 1） ----

/** 現在這一段（上個週一到下個週一）的編號；叫回來的紀錄用它。結算那一份帳單的 week 是它加 1。 */
export function currentWeek(k: Pick<Kernel, 'timeRules'>, state: Pick<GameState, 'time'>): number {
  const rule = weeklyRule(k.timeRules)
  return Math.floor((toMinutes(state.time) - rule.offset) / rule.every) + 1
}

/** 下一個週一 06:00（總分鐘；剛好站在點上的算下一個）：派出去的人這時候回來。 */
export function returnsAt(k: Pick<Kernel, 'timeRules'>, state: Pick<GameState, 'time'>): number {
  const rule = weeklyRule(k.timeRules)
  return (Math.floor((toMinutes(state.time) - rule.offset) / rule.every) + 1) * rule.every + rule.offset
}

// ---- 錢 ----

/** 這一件事在這個等級的錢（整件事全額）。 */
export function payAt(rules: AwayRules, pay: PayKind, grade: number, workPay = 0): number {
  const g = Math.max(1, Math.min(MAX_GRADE, Math.floor(grade)))
  if (pay === 'gig') return rules.gig[g - 1] ?? 0
  if (pay === 'collect') return g * rules.collect_per_grade
  if (pay === 'work') return workPay
  return 0
}

// ---- 可以派去做的事 ----

export interface AwayOption {
  /** 派工時用的 id：內建的是 away_job 的 id，打工是「work:<job 的 id>」，掛點回答的是回答自己的 id */
  id: string
  owner: string
  name: string
  skills: string[]
  face: Face
  /** 等級由玩家選（小委託、收帳） */
  graded: boolean
  /** 可以選的等級（不超過主角的信譽等級）；沒有等級的事是空的 */
  grades: number[]
  /** 沒有等級的事的等級（算 DC 用；掛點回答自己寫的，沒寫是 1） */
  grade: number
  /** 每一級的錢（graded 時 1～5 級各一個）；沒有等級的事只有一個 */
  pays: number[]
  free: boolean
  brings: Effect[]
  ref?: string
  faction?: string
  /** 是哪一份打工（away_job 的 pay 是 work 時） */
  work?: string
  /** 補充說明（例：這份工作的時薪是公式型，當 0） */
  note?: string
  /** 現在不能派的原因；null 是可以 */
  block: string | null
}

/** 主角現在接得到的最高等級（rep_grade；沒有人定義是 1）。 */
export const gradeCap = (k: Kernel, state: GameState): number => (state.pc && Object.hasOwn(state.actors, state.pc) ? Math.max(1, Math.min(MAX_GRADE, repGrade(k, state))) : 1)

const faceOf = (v: unknown): Face => ((FACES as readonly unknown[]).includes(v) ? (v as Face) : 'meat')

interface JobContent extends ContentEntry {
  name?: string
  wage?: number
  wage_formula?: unknown
  modes?: unknown
  check?: { skill?: string }
  cut?: unknown
  requires?: unknown
}

/** 一種做法：分模式的工作一種做法一項（名字、時薪、它自己的檢定），其餘的工作只有一項 */
interface WorkWay {
  id?: string
  name?: string
  wage: number
  check: { skill?: string } | undefined
}

/** 公式型的時薪（和自己上班同一個算法：底數加上每一項除以 div，查不到的當 0，最後去掉小數）；數值看派去的那個人，量表是主角這邊的。 */
function formulaWageOf(k: Kernel, state: GameState, who: string, f: Record<string, unknown>): number {
  let total = isNum(f.base) ? f.base : 0
  for (const a of Array.isArray(f.add) ? f.add : []) {
    if (!isRecord(a) || !isNum(a.div) || a.div === 0) continue
    let v = 0
    try {
      if (isText(a.stat)) v = k.stats.hasStat(a.stat) && Object.hasOwn(state.actors, who) ? k.stats.stat(state, who, a.stat) : 0
      else if (isText(a.meter)) v = k.meters.get(a.meter) ? meterOf(k, state, a.meter) : 0
    } catch {
      v = 0
    }
    if (Number.isFinite(v)) total += v / a.div
  }
  return Math.max(0, Math.floor(total))
}

/** 這份打工有哪些做法、時薪多少：分模式的列出內容篩選沒關掉的每一種，其次公式，其次固定的時薪（順序和自己上班一樣）。 */
function workWays(k: Kernel, state: GameState, who: string, job: JobContent): WorkWay[] {
  const modes = isRecord(job.modes) ? Object.entries(job.modes) : []
  if (modes.length > 0) {
    return modes.flatMap(([id, m]) => (isRecord(m) && tagsAllowed(state.rules, Array.isArray(m.tags) ? m.tags.filter(isText) : [])
      ? [{ id, name: isText(m.name) ? m.name : id, wage: isNum(m.wage) ? m.wage : 0, check: isRecord(m.check) ? m.check : m.check === false ? undefined : job.check }]
      : []))
  }
  const wage = isRecord(job.wage_formula) ? formulaWageOf(k, state, who, job.wage_formula) : isNum(job.wage) ? job.wage : 0
  return [{ wage, check: job.check }]
}

/** 這份打工的錢：時薪 × 8（有分帳的每一班先扣店家的成數與租金）× 5 的一半。 */
function workPayOf(rules: AwayRules, wage: number, cut: unknown): number {
  const gross = Math.max(0, wage) * rules.work.hours
  const shift = isRecord(cut) ? Math.max(0, gross * (1 - (isNum(cut.house) ? cut.house : 0)) - (isNum(cut.rent) ? cut.rent : 0)) : gross
  return Math.floor(shift * rules.work.shifts * rules.work.share)
}

function builtinOptions(k: Kernel, state: GameState, who: string, rules: AwayRules, cap: number): AwayOption[] {
  const out: AwayOption[] = []
  const grades = Array.from({ length: cap }, (_, i) => i + 1)
  for (const e of awayJobs(k)) {
    if (e.needs && !conditionHolds(k, state, e.needs, who)) continue
    let block: string | null = null
    if (e.contract && !conditionHolds(k, state, { kind: 'contract', side: 'holder', npc: who }, who)) block = VENUE_BLOCK
    const base = (id: string, name: string, extra: Partial<AwayOption> = {}): AwayOption => ({
      id, owner: 'away', name, skills: [...e.skills], face: faceOf(e.face), graded: e.graded, grades: e.graded ? grades : [], grade: 1,
      pays: e.graded ? [1, 2, 3, 4, 5].map((g) => payAt(rules, e.pay, g)) : [payAt(rules, e.pay, 1)],
      free: false, brings: (e.brings ?? []).map((x) => ({ ...x })), block, ...extra,
    })
    if (e.pay === 'work') {
      // 打工要指定一份 job：job 這種內容沒有人定義時這一項不列；那份工作的 requires 對那個人不成立時灰掉
      if (!k.content.hasKind('job')) continue
      for (const job of k.content.list<JobContent>('job')) {
        const reqWhy = !block && job.requires && !conditionHolds(k, state, job.requires as never, who) ? (conditionWhy(k, state, job.requires as never, who) ?? '這份工作的條件對方還不符合') : null
        const why = block ?? (reqWhy === null ? null : `${reqWhy}${reqWhy.endsWith('。') ? '' : '。'}`)
        for (const way of workWays(k, state, who, job)) {
          const skill = way.check?.skill
          const skills = isText(skill) && !e.skills.includes(skill) ? [...e.skills, skill] : [...e.skills]
          out.push(base(`${e.id}:${job.id}${way.id !== undefined ? `:${way.id}` : ''}`, `${e.name}：${job.name ?? job.id}${way.name !== undefined ? `（${way.name}）` : ''}`, {
            pays: [workPayOf(rules, way.wage, job.cut)], skills, work: job.id, block: why,
          }))
        }
      }
      continue
    }
    out.push(base(e.id, e.name))
  }
  return out
}

/** away.jobs 的一個回答格式合格嗎（不合格的略過，不連累別人）。 */
function answerOk(a: unknown): a is AwayJobAnswer {
  if (typeof a !== 'object' || a === null) return false
  const r = a as Record<string, unknown>
  return isText(r.id) && isText(r.owner) && isText(r.name) && Array.isArray(r.skills) && r.skills.every(isText) && isNum(r.pay) && r.pay >= 0
    && (r.grade === undefined || (Number.isInteger(r.grade) && (r.grade as number) >= 1 && (r.grade as number) <= MAX_GRADE))
    && (r.brings === undefined || (Array.isArray(r.brings) && r.brings.every((e) => typeof e === 'object' && e !== null && isText((e as Effect).kind))))
    && (r.block === undefined || isText(r.block))
}

function answerOptions(k: Kernel, state: GameState, who: string, rules: AwayRules, taken: Set<string>): AwayOption[] {
  const out: AwayOption[] = []
  for (const { owner, result } of k.hooks.run('away.jobs', { state, who })) {
    const list = result as unknown
    if (!Array.isArray(list)) continue
    for (const a of list) {
      if (!answerOk(a) || taken.has(a.id)) continue
      taken.add(a.id)
      const like = a.like !== undefined ? awayJobs(k).find((j) => j.id === a.like && (j.pay === 'gig' || j.pay === 'collect')) : undefined
      const grade = a.grade ?? 1
      out.push({
        id: a.id, owner: a.owner || owner, name: a.name, skills: [...a.skills], face: faceOf(a.face), graded: false, grades: [], grade,
        pays: [like ? payAt(rules, like.pay, grade) : Math.floor(a.pay)], free: a.free === true, brings: (a.brings ?? []).map((e) => ({ ...e })),
        ...(isText(a.ref) ? { ref: a.ref } : {}), ...(isText(a.faction) ? { faction: a.faction } : {}), block: a.block ?? null,
      })
    }
  }
  return out
}

/** 這個人現在可以派去做的事（每一件帶可不可以派與原因；不看人本身擋不擋，那是 personBlocks 的事）。 */
export function awayOptions(k: Kernel, state: GameState, who: string): AwayOption[] {
  const rules = awayRules(k)
  const builtin = builtinOptions(k, state, who, rules, gradeCap(k, state))
  return [...builtin, ...answerOptions(k, state, who, rules, new Set(builtin.map((o) => o.id)))]
}

// ---- 契約那一邊的條件（away.terms） ----

/** 這個人照什麼條件派：第一個格式合格的回答算數；沒有人回答是 null（自由的人，照出場費）。 */
export function termsOf(k: Kernel, state: GameState, who: string): AwayTermsAnswer | null {
  for (const { owner, result } of k.hooks.run('away.terms', { state, who })) {
    const a = result as unknown
    if (typeof a !== 'object' || a === null) continue
    const r = a as Record<string, unknown>
    if (!isText(r.label)) continue
    if (r.fee_share !== undefined && !(isNum(r.fee_share) && r.fee_share >= 0 && r.fee_share <= 1)) continue
    if (r.block !== undefined && !isText(r.block)) continue
    return { owner: isText(r.owner) ? r.owner : owner, label: r.label, ...(r.fee_share !== undefined ? { fee_share: r.fee_share as number } : {}), ...(r.block !== undefined ? { block: r.block as string } : {}) }
  }
  return null
}

// ---- 能不能派 ----

/** 派出去的人身上 busy 的 by 與 note（給玩家看的「在忙什麼」：派去收帳；別的功能的原因句會引用）。 */
export const BUSY_BY = 'away'
const busyNote = (job: string): string => Array.from(`派去${job}`).slice(0, BUSY_NOTE_MAX).join('')

const BUSY_REASON: Array<[string, (n: string) => string]> = [
  ['busy', (n) => `${n}正在忙別的事，現在沒空。`],
  ['injured', (n) => `${n}受傷了，要等傷好才能派。`],
  ['lying_low', (n) => `${n}正在躲風頭，現在不能派。`],
  ['arrested', (n) => `${n}被抓了，要先處理這件事。`],
  ['recovering', (n) => `${n}剛動完手術在休養，不能派工。`],
]

/** 這個人本身現在不能派的原因（一條一個條件；可以派是空的）。不看是哪一件事。 */
export function personBlocks(k: Kernel, state: GameState, who: string): string[] {
  if (!own(state.actors, who)) return ['找不到這個人。']
  const name = actorName(state, who)
  if (who === state.pc) return ['你自己不用派，直接去做就好。']
  const out: string[] = []
  const a = readAway(state)
  const isOutNow = own(a.out, who)
  if (!conditionHolds(k, state, { kind: 'in_roster', who }, who)) out.push(`${name}不在你的名冊上。`)
  if (state.party.includes(who) || conditionHolds(k, state, { kind: 'in_party', who }, who)) out.push(`${name}在你的隊伍裡，要先讓對方離隊才能派出去。`)
  if (isOutNow) out.push(`${name}已經派出去了，週一才回來。`)
  for (const [c, text] of BUSY_REASON) {
    if (c === 'busy') {
      // 一個人一週只做一件事（MEDIA 4.5、DOWNTIME 7.11、FIXER 第 7 節）：別的功能放的 busy 寫了 note 就說他在忙什麼；舊的沒有 note 的照舊句
      if (isOutNow) continue
      const info = busyBy(state, who, toMinutes(state.time))
      if (info) out.push(info.note ? `${name}已經在${info.note}忙了。` : text(name))
      continue
    }
    if (hasCondition(state, who, c)) out.push(text(name))
  }
  if (own(a.recalled, who) && a.recalled[who] === currentWeek(k, state)) out.push(`${name}這一週已經叫回來過了，要到下週一才能再派。`)
  const terms = termsOf(k, state, who)
  if (terms?.block) out.push(terms.block)
  const act = k.activity.blockOf(state, `commit:${ASSIGN_ACTION}`)
  if (act) out.push(act)
  return out
}

/** 派這個人去做這件事現在不行的原因（人的、事的、等級的；一條一個條件；可以派是空的）。 */
export function assignBlocks(k: Kernel, state: GameState, who: string, job: string | undefined, grade?: number): string[] {
  const out = personBlocks(k, state, who)
  if (job === undefined || !own(state.actors, who)) return out
  const opt = awayOptions(k, state, who).find((o) => o.id === job)
  if (!opt) {
    out.push('沒有這件事可以派。')
    return out
  }
  if (opt.block) out.push(opt.block)
  if (opt.graded) {
    const cap = gradeCap(k, state)
    if (grade === undefined || !Number.isInteger(grade) || grade < 1 || grade > cap) out.push(`這件事要選一個等級（1～${cap} 級，你的信譽只接得到 ${cap} 級）。`)
  }
  return out
}

export const assignBlock = (k: Kernel, state: GameState, who: string, job: string | undefined, grade?: number): string | null => assignBlocks(k, state, who, job, grade)[0] ?? null

// ---- 派 ----

export interface AssignInput {
  who: string
  /** AwayOption 的 id */
  job: string
  /** 有等級的事要選 */
  grade?: number
}

const draftOf = (state: GameState, action: string, changes: Change[], result: string, summary: string, extra: Partial<ReportDraft> = {}): ReportDraft => ({
  kind: 'downtime', action, location: clone(state.location), ...(state.pc ? { actor: state.pc } : {}), party: [], timeline: [], changes, outcome: { result, summary }, ...extra,
})

/** 那一區的第一個勢力（派出事時敵對值加在它身上；查不到是 undefined）。 */
function districtFaction(k: Kernel, state: GameState): string | undefined {
  const d = state.location.district
  if (!d || !k.content.hasKind('district')) return undefined
  const f = (k.content.get('district', d) as { factions?: unknown } | undefined)?.factions
  return Array.isArray(f) ? f.find((x): x is string => typeof x === 'string' && x.length > 0) : undefined
}

/** 派出去：回報告草稿（busy、記進 out）；擋下時丟 ActionBlocked。報告的那一拍帶 who、job、owner、ref（回答的人用它認得是自己的事）。 */
export function assign(k: Kernel, state: GameState, input: AssignInput): ReportDraft {
  const block = assignBlock(k, state, input.who, input.job, input.grade)
  if (block) throw new ActionBlocked(block)
  const who = input.who
  const opt = awayOptions(k, state, who).find((o) => o.id === input.job)!
  const grade = opt.graded ? input.grade! : opt.grade
  const pay = opt.graded ? opt.pays[grade - 1]! : opt.pays[0]!
  const faction = opt.faction ?? districtFaction(k, state)
  const entry: OutEntry = {
    job: opt.id, name: opt.name, owner: opt.owner, grade, pay, since: toMinutes(state.time), skills: [...opt.skills], face: opt.face,
    ...(opt.free ? { free: true as const } : {}), ...(opt.brings.length > 0 ? { brings: clone(opt.brings) } : {}), ...(opt.ref !== undefined ? { ref: opt.ref } : {}), ...(faction ? { faction } : {}),
  }
  const name = actorName(state, who)
  const text = `${name}被派去${opt.name}${opt.graded ? `（${grade} 級）` : ''}，週一回來。${opt.note ? opt.note : ''}`
  const beat: TimelineBeat = {
    layer: 'meat', actor: who, text, tag: ASSIGN_ACTION,
    data: { who, job: opt.id, owner: opt.owner, grade, pay, free: opt.free, ...(opt.ref !== undefined ? { ref: opt.ref } : {}) },
  }
  return draftOf(state, ASSIGN_ACTION, [{ op: 'away.assign', who, entry }, { op: 'actor.condition', id: who, condition: 'busy', by: BUSY_BY, note: busyNote(opt.name) }], 'assigned', text, { timeline: [beat], narration: { results: [text] } })
}

// ---- 叫回來 ----

/** 叫回來的原因（結算之前才行）：沒有派出去是 null 以外的句子。 */
export function recallBlock(k: Kernel, state: GameState, who: string): string | null {
  if (!own(state.actors, who)) return '找不到這個人。'
  if (!own(readAway(state).out, who)) return `${actorName(state, who)}沒有派出去。`
  return k.activity.blockOf(state, `commit:${RECALL_ACTION}`)
}

/** 叫回來：拿掉 busy、清掉；這一週不能再派他，這一週的帳單也沒有他的收入。 */
export function recall(k: Kernel, state: GameState, who: string): ReportDraft {
  const block = recallBlock(k, state, who)
  if (block) throw new ActionBlocked(block)
  const out = readAway(state).out[who]!
  const text = `${actorName(state, who)}從「${out.name}」叫回來了，這一週不會再派對方，也沒有這一件的收入。`
  const beat: TimelineBeat = { layer: 'meat', actor: who, text, tag: RECALL_ACTION, data: { who, job: out.job, owner: out.owner } }
  return draftOf(state, RECALL_ACTION, [{ op: 'away.recall', who, week: currentWeek(k, state) }, { op: 'actor.condition', id: who, condition: 'busy', remove: true }], 'recalled', text, { timeline: [beat], narration: { results: [text] } })
}
