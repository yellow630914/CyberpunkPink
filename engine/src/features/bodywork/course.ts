// L6 功能 bodywork 的療程與受體檢驗（CHARACTER 1.4 節；dev/work/M7-ts-bodywork.md）。
// 在哪裡做、報價、開始（一次付清）、停（不退錢）、受體檢驗。長與每日事件在 time.ts。
// 改身體一律走核心的 bodyPatch（長的時候，time.ts）；開始的時候身體還不變。

import type { BodyField, Change, ContentEntry, GameState, Kernel, ReportDraft } from '../../core'
import { ActionBlocked, BODY_FIELDS, BODY_FIELD_LABELS, BODY_GRADED, BODY_UNAVAILABLE, bodyOf, bodySteps, bodyValue, clone, deriveRng, formatAmount, isBodyField, isGradedField, isRecord, meterOf, shutHere } from '../../core'
import type { BodyworkRule, CourseRec, Pool } from './model'
import { AFFINITY_KIND, COURSE_ACTION, FACILITY_TYPE_KIND, GROWING, POOL_NAME, RECEPTOR_ACTION, STOP_ACTION, bodyworkRule, factionName, isSelf, nameOf, nowOf, payPool, readBodywork, standing, writeBodywork } from './model'

export interface BodyworkHere {
  type: string
  name: string
  /** nectar：蜜腺的療養院（療程與手術）；garage：同人眾的車庫生技（只有療程，便宜、快、可能變異） */
  source: 'nectar' | 'garage'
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
  source: 'nectar' | 'garage'
  /** 每幾天長一級 */
  daysPerStep: number
  /** 變異的機率（百分比；蜜腺的是 0）。結果開始時才擲，報價看不到 */
  mutationPct: number
}

export interface PayOpts {
  pay?: Pool
  /** 療程、手術、受體檢驗的對象：沒寫是主角；寫了夥伴的 id（名冊上的人，他要同意） */
  who?: string
}

/** 腳下的設施種類有 bodywork 欄位（物件）而且站在那裡（at_facility）；沒有就是 null。 */
export function bodyworkHere(k: Kernel, state: GameState): BodyworkHere | null {
  if (!k.conditions.kinds().includes('at_facility') || !k.content.hasKind(FACILITY_TYPE_KIND)) return null
  const ctx = { state, stats: k.stats, timeRules: k.timeRules }
  for (const t of k.content.list<ContentEntry & { name?: unknown; bodywork?: unknown }>(FACILITY_TYPE_KIND)) {
    if (!isRecord(t.bodywork)) continue
    if (!k.conditions.test({ kind: 'at_facility', types: [t.id] }, ctx)) continue
    return { type: t.id, name: typeof t.name === 'string' && t.name ? t.name : t.id, source: t.bodywork.garage === true ? 'garage' : 'nectar' }
  }
  return null
}

const NOT_HERE = '這裡沒有做身體療程的地方。'
const GARAGE_NO_SURGERY = '車庫只做身體療程，不動手術。'

/**
 * 夥伴要做療程或手術：他要在名冊上（同行也是名冊上的人）、身體有人管（npcs 回答 body.of）、對主角的親密度到門檻（規則表 companion.affinity；他的同意）。
 * 對象是主角自己（沒寫 who）不問。第一個不過的回傳那一句。
 */
export function companionProblem(k: Kernel, state: GameState, rule: BodyworkRule, need: 'course' | 'surgery', who?: string): string | null {
  if (isSelf(state, who) || who === undefined) return null
  if (!Object.hasOwn(state.actors, who)) return '查不到這個人。'
  const name = nameOf(state, who)
  const inRoster = k.conditions.kinds().includes('in_roster') && k.conditions.test({ kind: 'in_roster', who }, { state, stats: k.stats, timeRules: k.timeRules })
  if (!inRoster) return `${name}不在你的名冊上。`
  if (!bodyOf(k, state, who)) return BODY_UNAVAILABLE
  const affinity = k.meters.has(AFFINITY_KIND) ? meterOf(k, state, AFFINITY_KIND, who) : 0
  const want = rule.companion.affinity[need]
  if (affinity < want) return `${name}還不同意（親密度要 ${want}）。`
  return null
}

/** 療程、受體、手術共用的前幾關：在做的地方、敵對值、好感、夥伴的同意。第一個不過就回傳那一句。 */
export function gateProblem(k: Kernel, state: GameState, rule: BodyworkRule, need: 'course' | 'surgery', who?: string): string | null {
  const here = bodyworkHere(k, state)
  if (!here) return NOT_HERE
  const shut = shutHere(k, state)
  if (shut) return shut
  if (here.source === 'garage' && need === 'surgery') return GARAGE_NO_SURGERY
  return standingProblem(k, state, rule, need, here.source) ?? companionProblem(k, state, rule, need, who)
}

/** 敵對值與好感（不看在哪裡；手術在篩選之後才問）。車庫只看同人眾的敵對值。 */
export function standingProblem(k: Kernel, state: GameState, rule: BodyworkRule, need: 'course' | 'surgery', source: 'nectar' | 'garage' = 'nectar'): string | null {
  if (source === 'garage') {
    const g = rule.garage
    return standing(k, state, g.faction).hostility >= g.refuse_hostility ? `${factionName(k, g.faction)}現在不接你的療程。` : null
  }
  const s = standing(k, state, rule.faction)
  const name = factionName(k, rule.faction)
  if (s.hostility >= rule.refuse_hostility) return `${name}現在不接你的療程。`
  if (s.favor < rule.favor[need]) return need === 'course' ? `${name}還不願意替你安排療程（好感要 ${rule.favor.course}）。` : `${name}還不願意替你做這種手術（好感要 ${rule.favor.surgery}）。`
  return null
}

/** 這個對象（沒寫是主角）要不要驗受體：性別在規則表的 receptor.genders 而且還沒驗。 */
export function receptorNeeded(state: GameState, rule: BodyworkRule, who?: string): boolean {
  const id = who ?? state.pc
  const a = id ? state.actors[id] : undefined
  return !!a && rule.receptor.genders.includes(a.gender as string) && !readBodywork(state, id ?? undefined).receptor
}

/** 這一次療程的報價（畫面與草稿同一份）。不成立回傳原因（一句）。不查錢夠不夠。who 是夥伴時，原因句寫他的名字。 */
export function courseQuote(k: Kernel, state: GameState, cells: CourseCellInput[], who?: string): CourseQuote | string {
  const rule = bodyworkRule(k)
  const why = gateProblem(k, state, rule, 'course', who)
  if (why) return why
  const here = bodyworkHere(k, state)!
  const garage = here.source === 'garage'
  const self = isSelf(state, who)
  const pid = who ?? state.pc ?? undefined
  const name = pid ? nameOf(state, pid) : ''
  if (readBodywork(state, pid).course) return self ? '你已經有一個療程在做了，先做完或停掉。' : `${name}已經有一個療程在做了，先做完或停掉。`
  if (!garage && receptorNeeded(state, rule, pid)) return self ? '第一次做療程，要先驗受體。' : `${name}第一次做療程，要先驗受體。`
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
  const sheet = pid ? bodyOf(k, state, pid) : null
  if (!sheet) return BODY_UNAVAILABLE
  const out: CourseQuoteCell[] = []
  for (const c of cells) {
    const f = c.field as BodyField
    if (bodyValue(sheet.body, f, sheet.gender) === c.to) return `${BODY_FIELD_LABELS[f]}已經是${c.to}了。`
    const from = sheet.body[f] ?? null
    const steps = bodySteps(f, from, c.to, sheet.gender)
    const unit = f === 'face_gender' ? rule.course.price.face_gender : isGradedField(f) ? rule.course.price.graded : rule.course.price.shape
    out.push({ field: f, from, to: c.to, steps, price: garage ? Math.floor((steps * unit * rule.garage.price_pct) / 100) : steps * unit })
  }
  const base = out.reduce((n, c) => n + c.price, 0)
  const favor = standing(k, state, rule.faction).favor
  const mult = garage ? 1 : (rule.course.discounts.filter((d) => d.favor <= favor).at(-1)?.mult ?? 1)
  const daysPerStep = garage ? rule.garage.days_per_step : rule.course.days_per_step
  return {
    cells: out, base, mult, price: Math.floor(base * mult + 1e-9),
    days: Math.max(...out.map((c) => c.steps)) * daysPerStep, minutes: garage ? rule.garage.minutes : rule.course.minutes,
    source: here.source, daysPerStep, mutationPct: garage ? rule.garage.mutation_pct : 0,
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

/**
 * 車庫生技的變異（CRAFTING 8.2「可能變異」；近似：多長或縮一級）：開始時就擲（用狀態的亂數導出，同一局同一刻結果一樣），擲中了從「沒被療程選到的、有級數的欄位」
 * （不含胸與臉：不讓變異自己換性別）挑一格、往上或往下一級（到頭就反方向），記在療程上，做完的那一次一起長。沒擲中或沒有格子可變是 undefined。
 */
function rollMutation(k: Kernel, state: GameState, rule: BodyworkRule, pid: string, cells: CourseQuoteCell[], start: number): CourseRec['mutate'] {
  const rng = deriveRng(state.rng, `bodywork/garage/${pid}/${start}`)
  if (!(rng.next() * 100 < rule.garage.mutation_pct)) return undefined
  const sheet = bodyOf(k, state, pid)
  if (!sheet) return undefined
  const taken = new Set<string>(cells.map((c) => c.field))
  const fields = BODY_GRADED.filter((f) => f !== 'bust_size' && f !== 'face_gender' && !taken.has(f))
  const field = rng.pick(fields)
  const list = BODY_FIELDS[field] as readonly string[]
  const at = list.indexOf(bodyValue(sheet.body, field, sheet.gender)!)
  const dir = rng.next() < 0.5 ? -1 : 1
  const to = list[at + dir] ?? list[at - dir]
  return to !== undefined && at >= 0 ? { field, to } : undefined
}

/** 開始療程：付錢、記下療程、掛「長合中」、時間走 minutes。身體這時候還不變。不成立丟 ActionBlocked。o.who 是夥伴時記在他身上；車庫的療程開始時擲變異。 */
export function courseDraft(k: Kernel, state: GameState, cells: CourseCellInput[], o: PayOpts = {}): ReportDraft {
  const q = courseQuote(k, state, cells, o.who)
  if (typeof q === 'string') throw new ActionBlocked(q)
  const here = bodyworkHere(k, state)!
  const rule = bodyworkRule(k)
  const self = isSelf(state, o.who)
  const pid = o.who ?? state.pc!
  const changes: Change[] = payChange(state, q.price, o, '療程')
  const ext = readBodywork(state, pid)
  const start = nowOf(state) + q.minutes
  const mutate = q.source === 'garage' ? rollMutation(k, state, rule, pid, q.cells, start) : undefined
  ext.course = {
    start, cells: q.cells.map((c) => ({ field: c.field, from: c.from, to: c.to, steps: c.steps })), grown: 0, price: q.price,
    ...(q.source === 'garage' ? { days: q.daysPerStep } : {}), ...(mutate ? { mutate } : {}),
  }
  changes.push(writeBodywork(state, ext, pid) as Change)
  changes.push({ op: 'actor.condition', id: pid, condition: GROWING, by: 'bodywork' } as Change)
  changes.push({ op: 'time', minutes: q.minutes } as Change)
  const what = q.cells.map((c) => `${BODY_FIELD_LABELS[c.field]}${c.from ? `${c.from}→` : '改成'}${c.to}`).join('、')
  const hours = q.minutes % 60 === 0 ? `${q.minutes / 60} 小時` : `${q.minutes} 分鐘`
  const tail = `接下來每 ${q.daysPerStep} 天，每一格長一級，全部長完大約要 ${q.days} 天；不必回診，身體會自己慢慢長合。`
  const text = self
    ? `你在${here.name}待了 ${hours}，療程開始了：${what}。${tail}`
    : `你陪${nameOf(state, pid)}在${here.name}待了 ${hours}，療程開始了：${what}。${tail}`
  return draftOf(state, COURSE_ACTION, 'downtime', changes, 'started', text)
}

/** 停療程：沒有療程丟 ActionBlocked；不退錢、已經長的留著、不花時間、不必回療養院。who 是夥伴時停他的。 */
export function stopDraft(_k: Kernel, state: GameState, who?: string): ReportDraft {
  const self = isSelf(state, who)
  const pid = who ?? state.pc!
  const ext = readBodywork(state, pid)
  if (!ext.course) throw new ActionBlocked('現在沒有在做的療程。')
  const grown = ext.course.grown
  delete ext.course
  const changes: Change[] = [
    writeBodywork(state, ext, pid) as Change,
    { op: 'actor.condition', id: pid, condition: GROWING, remove: true } as Change,
  ]
  const who2 = self ? '' : `${nameOf(state, pid)}的`
  const text = self
    ? grown > 0 ? '你停掉了療程：已經長好的留著，沒長完的就不長了。' : '你停掉了療程：身體照原來的樣子，沒有變。'
    : grown > 0 ? `你停掉了${who2}療程：已經長好的留著，沒長完的就不長了。` : `你停掉了${who2}療程：身體照原來的樣子，沒有變。`
  return draftOf(state, STOP_ACTION, 'downtime', changes, 'stopped', text)
}

/** 受體檢驗：只有性別在 receptor.genders 的要驗，驗一次記下；結果一律有反應（Q36）。車庫不驗。o.who 是夥伴時驗他。 */
export function receptorDraft(k: Kernel, state: GameState, o: PayOpts = {}): ReportDraft {
  const rule = bodyworkRule(k)
  const why = gateProblem(k, state, rule, 'course', o.who)
  if (why) throw new ActionBlocked(why)
  if (bodyworkHere(k, state)!.source === 'garage') throw new ActionBlocked('車庫不驗受體。')
  const self = isSelf(state, o.who)
  const pid = o.who ?? state.pc
  const a = pid ? state.actors[pid] : undefined
  if (!a || !rule.receptor.genders.includes(a.gender as string)) throw new ActionBlocked('不用驗受體。')
  if (readBodywork(state, pid!).receptor) throw new ActionBlocked(self ? '你已經驗過受體了。' : `${a.name}已經驗過受體了。`)
  const changes = payChange(state, rule.receptor.price, o, '受體檢驗')
  const ext = readBodywork(state, pid!)
  ext.receptor = true
  changes.push(writeBodywork(state, ext, pid!) as Change)
  changes.push({ op: 'time', minutes: rule.receptor.minutes } as Change)
  const text = self ? '受體檢驗做完了：你的身體對療程有反應，可以開始做了。' : `受體檢驗做完了：${a.name}的身體對療程有反應，可以開始做了。`
  return draftOf(state, RECEPTOR_ACTION, 'downtime', changes, 'responsive', text)
}
