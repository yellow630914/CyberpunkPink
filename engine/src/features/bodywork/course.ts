// L6 功能 bodywork 的療程與受體檢驗（CHARACTER 1.4 節；dev/work/M7-ts-bodywork.md）。
// 在哪裡做、報價、開始（一次付清）、停（不退錢）、受體檢驗。長與每日事件在 time.ts。
// 改身體一律走核心的 bodyPatch（長的時候，time.ts）；開始的時候身體還不變。

import type { BodyField, Change, ContentEntry, GameState, Kernel, ReportDraft } from '../../core'
import { ActionBlocked, BODY_FIELDS, BODY_FIELD_LABELS, BODY_UNAVAILABLE, bodyOf, bodySteps, bodyValue, clone, formatAmount, isBodyField, isGradedField, isRecord } from '../../core'
import type { BodyworkRule, Pool } from './model'
import { COURSE_ACTION, FACILITY_TYPE_KIND, GROWING, POOL_NAME, RECEPTOR_ACTION, STOP_ACTION, bodyworkRule, factionName, nowOf, payPool, readBodywork, standing, writeBodywork } from './model'

export interface BodyworkHere {
  type: string
  name: string
}

export interface CourseCellInput {
  field: string
  to: string
}

export interface CourseQuoteCell {
  field: BodyField
  from: string | null
  to: string
  steps: number
  price: number
}

export interface CourseQuote {
  cells: CourseQuoteCell[]
  /** 每格 price 的和 */
  base: number
  /** 折扣（沒有是 1） */
  mult: number
  /** 要付的錢：Math.floor(base × mult) */
  price: number
  /** 最多那一格的級數 × days_per_step */
  days: number
  /** 開始那天在療養院待幾分鐘 */
  minutes: number
}

export interface PayOpts {
  pay?: Pool
}

/** 腳下的設施種類有 bodywork 欄位（物件）而且站在那裡（at_facility）；沒有就是 null。 */
export function bodyworkHere(k: Kernel, state: GameState): BodyworkHere | null {
  if (!k.conditions.kinds().includes('at_facility') || !k.content.hasKind(FACILITY_TYPE_KIND)) return null
  const ctx = { state, stats: k.stats, timeRules: k.timeRules }
  for (const t of k.content.list<ContentEntry & { name?: unknown; bodywork?: unknown }>(FACILITY_TYPE_KIND)) {
    if (!isRecord(t.bodywork)) continue
    if (!k.conditions.test({ kind: 'at_facility', types: [t.id] }, ctx)) continue
    return { type: t.id, name: typeof t.name === 'string' && t.name ? t.name : t.id }
  }
  return null
}

const NOT_HERE = '這裡沒有做身體療程的地方。'

/** 療程、受體、手術共用的前三關：在療養院、敵對值、好感。第一個不過就回傳那一句。 */
export function gateProblem(k: Kernel, state: GameState, rule: BodyworkRule, need: 'course' | 'surgery'): string | null {
  if (!bodyworkHere(k, state)) return NOT_HERE
  return standingProblem(k, state, rule, need)
}

/** 敵對值與好感（不看在哪裡；手術在篩選之後才問）。 */
export function standingProblem(k: Kernel, state: GameState, rule: BodyworkRule, need: 'course' | 'surgery'): string | null {
  const s = standing(k, state, rule.faction)
  const name = factionName(k, rule.faction)
  if (s.hostility >= rule.refuse_hostility) return `${name}現在不接你的療程。`
  if (s.favor < rule.favor[need]) return need === 'course' ? `${name}還不願意替你安排療程（好感要 ${rule.favor.course}）。` : `${name}還不願意替你做這種手術（好感要 ${rule.favor.surgery}）。`
  return null
}

/** 這個主角要不要驗受體：性別在規則表的 receptor.genders 而且還沒驗。 */
export function receptorNeeded(state: GameState, rule: BodyworkRule): boolean {
  const pc = state.pc ? state.actors[state.pc] : undefined
  return !!pc && rule.receptor.genders.includes(pc.gender as string) && !readBodywork(state).receptor
}

/** 這一次療程的報價（畫面與草稿同一份）。不成立回傳原因（一句）。不查錢夠不夠。 */
export function courseQuote(k: Kernel, state: GameState, cells: CourseCellInput[]): CourseQuote | string {
  const rule = bodyworkRule(k)
  const why = gateProblem(k, state, rule, 'course')
  if (why) return why
  if (readBodywork(state).course) return '你已經有一個療程在做了，先做完或停掉。'
  if (receptorNeeded(state, rule)) return '第一次做療程，要先驗受體。'
  if (!Array.isArray(cells) || cells.length === 0) return '至少要選一格。'
  if (cells.length > rule.course.max_cells) return `一次最多改 ${rule.course.max_cells} 格。`
  const seen = new Set<string>()
  for (const c of cells) {
    if (!isRecord(c)) return '改身體的格式不對。'
    if (seen.has(c.field)) return '同一格不能選兩次。'
    seen.add(c.field)
  }
  for (const c of cells) {
    if (!isBodyField(c.field)) return `身體沒有「${c.field}」這一格。`
    if (!(BODY_FIELD_OPTIONS(c.field) as readonly string[]).includes(c.to)) return `${BODY_FIELD_LABELS[c.field]}沒有「${String(c.to)}」這個選項。`
  }
  const sheet = state.pc ? bodyOf(k, state, state.pc) : null
  if (!sheet) return BODY_UNAVAILABLE
  const out: CourseQuoteCell[] = []
  for (const c of cells) {
    const f = c.field as BodyField
    if (bodyValue(sheet.body, f, sheet.gender) === c.to) return `${BODY_FIELD_LABELS[f]}已經是${c.to}了。`
    const from = sheet.body[f] ?? null
    const steps = bodySteps(f, from, c.to, sheet.gender)
    const unit = f === 'face_gender' ? rule.course.price.face_gender : isGradedField(f) ? rule.course.price.graded : rule.course.price.shape
    out.push({ field: f, from, to: c.to, steps, price: steps * unit })
  }
  const base = out.reduce((n, c) => n + c.price, 0)
  const favor = standing(k, state, rule.faction).favor
  const mult = rule.course.discounts.filter((d) => d.favor <= favor).at(-1)?.mult ?? 1
  return {
    cells: out, base, mult, price: Math.floor(base * mult + 1e-9),
    days: Math.max(...out.map((c) => c.steps)) * rule.course.days_per_step, minutes: rule.course.minutes,
  }
}

const BODY_FIELD_OPTIONS = (f: BodyField): readonly string[] => BODY_FIELDS[f]

const draftOf = (state: GameState, action: string, kind: ReportDraft['kind'], changes: Change[], result: string, text: string, extra: Partial<ReportDraft> = {}): ReportDraft => ({
  kind, action, location: clone(state.location), ...(state.pc ? { actor: state.pc } : {}), party: [],
  timeline: [{ layer: 'meat', ...(state.pc ? { actor: state.pc } : {}), text, tag: action }], changes, outcome: { result, summary: text }, narration: { results: [text] }, ...extra,
})
export { draftOf }

/** 付錢的變更；錢不夠丟 ActionBlocked（what：療程、手術、受體檢驗）。價錢 0 不付。 */
export function payChange(state: GameState, price: number, o: PayOpts | undefined, what: string): Change[] {
  const pool = payPool(state.money, price, o?.pay)
  if (pool === null) throw new ActionBlocked(`錢不夠：${what}要 ${formatAmount(price)}，${o?.pay ? POOL_NAME[o.pay] : '帳戶與現金'}付不起。`)
  return price > 0 ? [{ op: pool, delta: -price } as Change] : []
}

/** 開始療程：付錢、記下療程、掛「長合中」、時間走 minutes。身體這時候還不變。不成立丟 ActionBlocked。 */
export function courseDraft(k: Kernel, state: GameState, cells: CourseCellInput[], o: PayOpts = {}): ReportDraft {
  const q = courseQuote(k, state, cells)
  if (typeof q === 'string') throw new ActionBlocked(q)
  const here = bodyworkHere(k, state)!
  const changes: Change[] = payChange(state, q.price, o, '療程')
  const ext = readBodywork(state)
  ext.course = { start: nowOf(state) + q.minutes, cells: q.cells.map((c) => ({ field: c.field, from: c.from, to: c.to, steps: c.steps })), grown: 0, price: q.price }
  changes.push(writeBodywork(state, ext) as Change)
  changes.push({ op: 'actor.condition', id: state.pc!, condition: GROWING, by: 'bodywork' } as Change)
  changes.push({ op: 'time', minutes: q.minutes } as Change)
  const what = q.cells.map((c) => `${BODY_FIELD_LABELS[c.field]}${c.from ? `${c.from}→` : '改成'}${c.to}`).join('、')
  const hours = q.minutes % 60 === 0 ? `${q.minutes / 60} 小時` : `${q.minutes} 分鐘`
  const text = `你在${here.name}待了 ${hours}，療程開始了：${what}。接下來每 ${bodyworkRule(k).course.days_per_step} 天，每一格長一級，全部長完大約要 ${q.days} 天；不必回診，身體會自己慢慢長合。`
  return draftOf(state, COURSE_ACTION, 'downtime', changes, 'started', text)
}

/** 停療程：沒有療程丟 ActionBlocked；不退錢、已經長的留著、不花時間、不必回療養院。 */
export function stopDraft(_k: Kernel, state: GameState): ReportDraft {
  const ext = readBodywork(state)
  if (!ext.course) throw new ActionBlocked('現在沒有在做的療程。')
  const grown = ext.course.grown
  delete ext.course
  const changes: Change[] = [
    writeBodywork(state, ext) as Change,
    { op: 'actor.condition', id: state.pc!, condition: GROWING, remove: true } as Change,
  ]
  const text = grown > 0 ? '你停掉了療程：已經長好的留著，沒長完的就不長了。' : '你停掉了療程：身體照原來的樣子，沒有變。'
  return draftOf(state, STOP_ACTION, 'downtime', changes, 'stopped', text)
}

/** 受體檢驗：只有性別在 receptor.genders 的要驗，驗一次記下；結果一律有反應（Q36）。 */
export function receptorDraft(k: Kernel, state: GameState, o: PayOpts = {}): ReportDraft {
  const rule = bodyworkRule(k)
  const why = gateProblem(k, state, rule, 'course')
  if (why) throw new ActionBlocked(why)
  const pc = state.pc ? state.actors[state.pc] : undefined
  if (!pc || !rule.receptor.genders.includes(pc.gender as string)) throw new ActionBlocked('不用驗受體。')
  if (readBodywork(state).receptor) throw new ActionBlocked('你已經驗過受體了。')
  const changes = payChange(state, rule.receptor.price, o, '受體檢驗')
  const ext = readBodywork(state)
  ext.receptor = true
  changes.push(writeBodywork(state, ext) as Change)
  changes.push({ op: 'time', minutes: rule.receptor.minutes } as Change)
  const text = '受體檢驗做完了：你的身體對療程有反應，可以開始做了。'
  return draftOf(state, RECEPTOR_ACTION, 'downtime', changes, 'responsive', text)
}
