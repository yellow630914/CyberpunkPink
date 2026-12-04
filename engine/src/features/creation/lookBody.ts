// L6 功能 creation：身體細節的分類 look.body（M6-body；CHARACTER 1.2 節；DATA 第 8 節；dev/adr/0021 第七節、W51、W52）。TS 系統（PLAN 3.1 節）的前置。
//
// look.body 是十四個欄位（胸、腰、臀、大腿、足、手、臉各兩格）與每個欄位選填的自由輸入 <欄位>_text。W51：值先存 CHARACTER 1.2 表上的中文詞，
// 表上的順序就是級數（BODY_FIELDS 的陣列順序）；之後設計書補英文 id 再換。主角存在 actor.ext.profile.look.body（建角第 1 步收；profile 的主人是 creation）。
//   - 建角：bodyBlock 檢查格式（欄位要在表上、值要在那一欄的清單裡），normalizeBody 照規則收成要存的樣子（_text 最多 60 字、男性胸預設「平」）。
//   - 條件 look_body { field, eq?, min?, max?, who? }：欄位的值等於 eq（可以是一串）、在 min 以上、在 max 以下；min／max 只給有級數的欄位。
//   - 效果 body_step { field, dir?, to?, text? }（ai: false；W52）：有級數的欄位用 dir（1 往上、-1 往下，一次一級）、形狀類用 to；到頭的那一筆跳過並記一行「（欄位）已經是（值）了。」；只改主角。
// 不做：TS 系統（療程、生殖器拆裝、改性別）、NPC 的 body_step（NPC 的 look.body 由 npcs 生成時抽，npcs 自己有一份同樣的欄位表；兩邊的表由測試對齊）。

import type { BodyField, BodySheet, Change, ClampNote, Condition, Effect, GameState, Kernel } from '../../core'
import {
  BODY_FIELDS, BODY_FIELD_IDS, BODY_FIELD_LABELS, BODY_GRADED, BODY_PARTS, BODY_SHAPES, GENDER_BODY_DEFAULTS,
  bodyIndex, bodyValue, clone, deriveRng, genderBodyChoices, isBodyField, isGender, isGradedField, isRecord, isSafeInt, planBody,
} from '../../core'
import { bodyText } from './bodyText'
import { creationSheet } from './sheet'
import type { LookBody } from './model'

// 欄位表在核心（core/types/body.ts；M7-ts-body）：這裡照舊匯出同樣的名字（同一個物件），畫面與其他檔不必改。
export { BODY_FIELDS, BODY_FIELD_IDS, BODY_FIELD_LABELS, BODY_GRADED, BODY_PARTS, BODY_SHAPES, bodyIndex, bodyText, isBodyField, isGradedField }
export type { BodyField }

/** 每個欄位的自由輸入（<欄位>_text）最多幾個字。 */
export const BODY_TEXT_MAX = 60
/** body_step 的 text（一句身體感覺）最多幾個字（暫定）。 */
export const BODY_STEP_TEXT_MAX = 120

const own = (o: object, key: string): boolean => Object.hasOwn(o, key)
const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0
const chars = (s: string): string[] => Array.from(s)

/** `<欄位>_text` 的欄位；不是這個格式（或欄位不在表上）回傳 null。 */
const textFieldOf = (key: string): BodyField | null => (key.endsWith('_text') && isBodyField(key.slice(0, -5)) ? (key.slice(0, -5) as BodyField) : null)

// ---- 格式與收下來的樣子（建角第 1 步）----

/** look.body 的格式：欄位要在表上、值要在那一欄的清單裡、<欄位>_text 要是字串。沒問題回傳 null，否則是擋住的原因（給玩家看的完整句子）。 */
export function bodyBlock(body: unknown): string | null {
  if (body === undefined) return null
  if (!isRecord(body)) return '身體細節的格式不對。'
  for (const [key, v] of Object.entries(body)) {
    const textOf = textFieldOf(key)
    if (textOf !== null) {
      if (typeof v !== 'string') return `${BODY_FIELD_LABELS[textOf]}的補充要是一段字。`
      continue
    }
    if (!isBodyField(key)) return `身體細節沒有「${key}」這個欄位。`
    if (bodyIndex(key, v) < 0) return `${BODY_FIELD_LABELS[key]}沒有「${typeof v === 'string' ? v : JSON.stringify(v)}」這個選項。`
  }
  return null
}

/** 性別帶來的預設（CHARACTER 1.2、1.3：GENDER_BODY_DEFAULTS；男性的胸「平」、臉「偏陽剛」，男娘的胸「平」；暫定）。不認得的性別回傳空的。 */
export function bodyDefaults(gender: string | undefined): LookBody {
  return isGender(gender) ? { ...GENDER_BODY_DEFAULTS[gender] } : {}
}

/**
 * 建角時把 look.body 收成要存的樣子：欄位的值原樣、<欄位>_text 原樣（不 trim、不篩選）但超過 BODY_TEXT_MAX 個字就只留前面那幾個字並提醒；
 * 沒寫的胸與臉存這個性別的預設（bodyDefaults）。不改傳進來的東西；格式要先過 bodyBlock。
 */
export function normalizeBody(body: LookBody | undefined, gender: string | undefined): { body: LookBody | undefined; notes: ClampNote[] } {
  const out: LookBody = { ...bodyDefaults(gender), ...(body ? clone(body) : {}) }
  const notes: ClampNote[] = []
  for (const key of Object.keys(out)) {
    const f = textFieldOf(key)
    const v = (out as Record<string, unknown>)[key]
    if (f === null || typeof v !== 'string') continue
    const cs = chars(v)
    if (cs.length > BODY_TEXT_MAX) {
      ;(out as Record<string, unknown>)[key] = cs.slice(0, BODY_TEXT_MAX).join('')
      notes.push({ path: `look.body.${key}`, from: cs.length, to: BODY_TEXT_MAX, limit: BODY_TEXT_MAX, notice: `${BODY_FIELD_LABELS[f]}的補充超過 ${BODY_TEXT_MAX} 個字，只留前 ${BODY_TEXT_MAX} 個字。` })
    }
  }
  return { body: Object.keys(out).length > 0 ? out : undefined, notes }
}

// ---- 給畫面的選項 ----

export interface BodyOption {
  field: BodyField
  /** 部位：胸、腰、臀、大腿、足、手、臉 */
  part: string
  /** 這一格在部位裡叫什麼（大小、類型……） */
  name: string
  /** 欄位名（給玩家看） */
  label: string
  /** 有級數：選項的順序就是級數（body_step 與條件的 min／max 只認這種） */
  graded: boolean
  options: string[]
  /** 這個性別的預設（GENDER_BODY_DEFAULTS）；沒有預設是 null */
  default: string | null
}

/**
 * 建角下拉用的選項清單：照 CHARACTER 1.2 的表，值與順序照 BODY_FIELDS。
 * 性別是五種之一時，胸與臉兩列只列這個性別允許的（genderBodyChoices，照另一格已經選的 picked；CHARACTER 1.3「先選性別，再只列允許的」），其餘欄位全列；
 * 每一列的 default 是這個性別的預設。還沒選性別（沒給、空字串、不認得）：全列、default 都是 null。
 */
export function bodyOptions(gender?: string, picked: { bust_size?: unknown; face_gender?: unknown } = {}): BodyOption[] {
  const known = isGender(gender)
  const str = (v: unknown): string | undefined => (typeof v === 'string' ? v : undefined)
  const choices = known ? genderBodyChoices(gender, { bust_size: str(picked.bust_size), face_gender: str(picked.face_gender) }) : null
  const defaults = bodyDefaults(gender) as Record<string, string>
  return BODY_PARTS.flatMap((p) => p.fields.map((field, i): BodyOption => ({
    field, part: p.part, name: p.names[i]!, label: BODY_FIELD_LABELS[field], graded: isGradedField(field),
    options: choices && (field === 'bust_size' || field === 'face_gender') ? [...choices[field]] : [...BODY_FIELDS[field]],
    default: defaults[field] ?? null,
  })))
}

// ---- 讀 ----

/** 這個人身上的 look.body（actor.ext.profile.look.body）的複製；沒有是空的。只讀得到有 profile 的角色（主角）。 */
export function bodyOf(state: Pick<GameState, 'actors'>, actor: string): LookBody {
  const a = own(state.actors, actor) ? state.actors[actor] : undefined
  const prof = a && isRecord(a.ext.profile) ? a.ext.profile : undefined
  const look = prof && isRecord(prof.look) ? prof.look : undefined
  return look && isRecord(look.body) ? (clone(look.body) as LookBody) : {}
}

// ---- 一格現在是什麼、一級之後是什麼 ----

interface Plan { from: string | null; to: string }

/** 一筆 body_step 在現在這個身體上的結果：到頭或沒有變化回傳 null。 */
function planStep(body: LookBody, gender: string | undefined, field: BodyField, dir: 1 | -1 | undefined, to: string | undefined): Plan | null {
  const from = bodyValue(body, field, gender)
  const list = BODY_FIELDS[field] as readonly string[]
  if (dir !== undefined) {
    const at = from === null ? -1 : list.indexOf(from)
    const next = at + dir
    return next < 0 || next >= list.length ? null : { from, to: list[next]! }
  }
  return to === from ? null : { from, to: to! }
}

// ---- 條件 look_body ----

interface LookBodyCondition extends Condition { field: BodyField; eq?: string | string[]; min?: string; max?: string; who?: string }

function lookBodyProblems(raw: Record<string, unknown>): string[] {
  const p: string[] = Object.keys(raw).filter((f) => !['kind', 'field', 'eq', 'min', 'max', 'who'].includes(f)).map((f) => `${f}：沒有這個欄位（可以寫：field、eq、min、max、who）`)
  if (!isBodyField(raw.field)) return [...p, `field 要是身體細節的欄位（${BODY_FIELD_IDS.join('、')}）`]
  const f = raw.field
  const label = BODY_FIELD_LABELS[f]
  const inList = (v: unknown): boolean => bodyIndex(f, v) >= 0
  if (raw.eq !== undefined) {
    const list = Array.isArray(raw.eq) ? raw.eq : [raw.eq]
    if (list.length === 0 || !list.every(inList)) p.push(`eq：${label}的選項是 ${BODY_FIELDS[f].join('、')}`)
  }
  for (const side of ['min', 'max'] as const) {
    if (raw[side] === undefined) continue
    if (!isGradedField(f)) p.push(`${side}：${label}沒有級數，只能用 eq`)
    else if (!inList(raw[side])) p.push(`${side}：${label}的選項是 ${BODY_FIELDS[f].join('、')}`)
  }
  if (raw.eq === undefined && raw.min === undefined && raw.max === undefined) p.push('要寫 eq、min 或 max')
  if (raw.who !== undefined && !isText(raw.who)) p.push('who 要是人的 id')
  return p
}

function lookBodyTest(c: LookBodyCondition, state: GameState, actor: string | undefined): boolean {
  const id = typeof c.who === 'string' ? c.who : (actor ?? state.pc ?? '')
  const v = (bodyOf(state, id) as Record<string, unknown>)[c.field]
  const at = bodyIndex(c.field, v)
  if (at < 0) return false
  if (c.eq !== undefined && !(Array.isArray(c.eq) ? c.eq : [c.eq]).includes(v as string)) return false
  if (c.min !== undefined && at < bodyIndex(c.field, c.min)) return false
  if (c.max !== undefined && at > bodyIndex(c.field, c.max)) return false
  return true
}

function lookBodyDescribe(c: LookBodyCondition): string {
  const label = BODY_FIELD_LABELS[c.field]
  const q = (v: string): string => `「${v}」`
  const bits: string[] = []
  if (c.eq !== undefined) bits.push(`要是${(Array.isArray(c.eq) ? c.eq : [c.eq]).map(q).join('或')}`)
  if (c.min !== undefined && c.max !== undefined) bits.push(`要在${q(c.min)}到${q(c.max)}之間`)
  else if (c.min !== undefined) bits.push(`要在${q(c.min)}以上`)
  else if (c.max !== undefined) bits.push(`要在${q(c.max)}以下`)
  return `${label}${bits.join('，')}`
}

// ---- 效果 body_step ----

/**
 * pick（M6-body 補）：從 from 裡「還沒到頂的」格子隨機挑 n 個（n 是整數或 [最少, 最多]），每格各走 dir 一級；只收有級數的欄位。
 * 亂數固定（存檔種子＋from＋seq，seq 沒寫用報告的序號，和 event_seed 同一個做法；同一份報告裡好幾筆 pick 要帶不同的 seq）。
 * 挑的結果在 clamp 時存進 picked（內部欄位，資料不能寫）；全部到頂時整筆跳過並記一行。
 */
interface BodyPick { from: BodyField[]; n: number | [number, number] }
interface BodyStepEffect extends Effect { field?: BodyField; dir?: 1 | -1; to?: string; text?: string; pick?: BodyPick; seq?: number; picked?: BodyField[] }
const STEP_FIELDS = ['field', 'dir', 'to', 'text', 'pick', 'seq']

const nRange = (n: BodyPick['n']): [number, number] => (Array.isArray(n) ? n : [n, n])

/** 這一筆實際要走的格子（pick 的是 clamp 挑好的）。 */
const targetsOf = (e: BodyStepEffect): Array<{ field: BodyField; dir: 1 | -1 | undefined; to: string | undefined }> =>
  e.pick ? (e.picked ?? []).map((field) => ({ field, dir: e.dir, to: undefined })) : [{ field: e.field!, dir: e.dir, to: e.to }]

/** 主角的資料（沒有主角是 null）。 */
const pcOf = (state: GameState) => (state.pc !== null && own(state.actors, state.pc) ? state.actors[state.pc]! : null)

export function installBody(k: Kernel): void {
  k.conditions.register<LookBodyCondition>({
    kind: 'look_body', owner: 'creation',
    validate: lookBodyProblems,
    test: (c, ctx) => lookBodyTest(c, ctx.state, ctx.actor),
    describe: (c) => lookBodyDescribe(c),
  })

  k.effects.register<BodyStepEffect>({
    kind: 'body_step', owner: 'creation', ai: false,
    validate(raw) {
      const p: string[] = Object.keys(raw).filter((f) => f !== 'kind' && f !== 'asked' && !STEP_FIELDS.includes(f)).map((f) => `${f}：沒有這個欄位（可以寫：${STEP_FIELDS.join('、')}）`)
      if (raw.pick !== undefined) {
        if (raw.field !== undefined) p.push('field 與 pick 只能寫一個')
        if (raw.dir !== 1 && raw.dir !== -1) p.push('dir：pick 要寫 dir（1 往上一級、-1 往下一級）')
        if (raw.to !== undefined) p.push('to：pick 一次改一級，不能用 to')
        const pk = raw.pick
        if (!isRecord(pk)) return [...p, 'pick 要是 { from: [欄位…], n: [最少, 最多] }']
        const from = pk.from
        if (!Array.isArray(from) || from.length === 0 || !from.every(isBodyField)) p.push(`pick.from 要是身體細節欄位的陣列（${BODY_FIELD_IDS.join('、')}）`)
        else {
          if (new Set(from).size !== from.length) p.push('pick.from 的欄位不能重複')
          const bad = from.find((f) => !isGradedField(f as BodyField))
          if (bad !== undefined) p.push(`pick.from：${BODY_FIELD_LABELS[bad as BodyField]}是形狀類、沒有級數，pick 只收有級數的欄位`)
        }
        const range = Array.isArray(pk.n) ? pk.n : [pk.n, pk.n]
        const cap = Array.isArray(from) ? from.length : Infinity
        if (!(range.length === 2 && range.every((x) => isSafeInt(x) && x >= 1) && range[0]! <= range[1]! && range[1]! <= cap)) p.push('pick.n 要是 1 以上的整數或 [最少, 最多]（最多不超過 from 的個數）')
        if (raw.seq !== undefined && !isSafeInt(raw.seq)) p.push('seq 要是整數')
        if (raw.text !== undefined && !(isText(raw.text) && chars(raw.text).length <= BODY_STEP_TEXT_MAX)) p.push(`text 要是 ${BODY_STEP_TEXT_MAX} 字以內的非空字串`)
        return p
      }
      if (raw.seq !== undefined) p.push('seq：只有 pick 用得到')
      if (!isBodyField(raw.field)) return [...p, `field 要是身體細節的欄位（${BODY_FIELD_IDS.join('、')}），或寫 pick`]
      const f = raw.field
      if (isGradedField(f)) {
        if (raw.dir !== 1 && raw.dir !== -1) p.push(`dir：${BODY_FIELD_LABELS[f]}有級數，要寫 dir（1 往上一級、-1 往下一級）`)
        if (raw.to !== undefined) p.push(`to：${BODY_FIELD_LABELS[f]}有級數，一次改一級，不能用 to`)
      } else {
        if (raw.dir !== undefined) p.push(`dir：${BODY_FIELD_LABELS[f]}是形狀類、沒有級數，要用 to`)
        if (bodyIndex(f, raw.to) < 0) p.push(`to：${BODY_FIELD_LABELS[f]}的選項是 ${BODY_FIELDS[f].join('、')}`)
      }
      if (raw.text !== undefined && !(isText(raw.text) && chars(raw.text).length <= BODY_STEP_TEXT_MAX)) p.push(`text 要是 ${BODY_STEP_TEXT_MAX} 字以內的非空字串`)
      return p
    },
    // 到頭（上限或下限）、已經是那個值、沒有主角：這一筆跳過，記一行「（欄位）已經是（值）了。」
    clamp(e, ctx) {
      const pc = pcOf(ctx.state)
      if (!pc) return { effect: null, note: { from: null, to: null, limit: 'body_step', notice: '還沒有主角，身體沒有變。' } }
      const body = bodyOf(ctx.state, pc.id)
      if (e.pick) {
        // 從還沒到頂的格子挑（固定亂數：存檔種子＋from＋seq）；挑不出格子整筆跳過
        const open = e.pick.from.filter((f) => planStep(body, pc.gender, f, e.dir, undefined) !== null)
        if (open.length === 0) {
          return { effect: null, note: { from: null, to: null, limit: 'body_step', notice: `${e.pick.from.map((f) => BODY_FIELD_LABELS[f]).join('、')}都已經到頭了，身體沒有變。` } }
        }
        const rng = deriveRng(ctx.state.rng, `creation/body_step/${e.pick.from.join(',')}/${e.seq ?? ctx.state.seq.report}`)
        const [lo, hi] = nRange(e.pick.n)
        const count = Math.min(open.length, rng.int(lo, hi))
        const pool = [...open]
        const picked: BodyField[] = []
        while (picked.length < count) picked.push(pool.splice(rng.int(0, pool.length - 1), 1)[0]!)
        return { effect: { ...e, picked } }
      }
      const t = targetsOf(e)[0]!
      if (planStep(body, pc.gender, t.field, t.dir, t.to)) return { effect: e }
      const now = bodyValue(body, t.field, pc.gender) ?? ''
      return { effect: null, note: { from: now, to: now, limit: 'body_step', notice: `${BODY_FIELD_LABELS[t.field]}已經是${now}了。` } }
    },
    toChanges(e, ctx): Change[] {
      const pc = pcOf(ctx.state)!
      const profile = isRecord(pc.ext.profile) ? clone(pc.ext.profile) : {}
      const look = isRecord(profile.look) ? profile.look : {}
      const body = isRecord(look.body) ? look.body : {}
      const stepped: Partial<Record<BodyField, string>> = {}
      for (const t of targetsOf(e)) {
        const plan = planStep(bodyOf(ctx.state, pc.id), pc.gender, t.field, t.dir, t.to)
        if (plan) stepped[t.field] = plan.to
      }
      // 照表重算性別（M7-ts-body A5）：用 creation 自己組的身體（和回答 body.of 的同一個函式），不經過掛點；不問 body.block（暫定：它只改 look.body，擋的是器官）
      const sheet = creationSheet(ctx.state, pc.id)
      const next = sheet ? planBody(sheet, { body: stepped }) : null
      const done = next !== null && typeof next !== 'string' ? next : null
      look.body = { ...body, ...(done ? done.body : stepped) }
      profile.look = look
      const changes: Change[] = [{ op: 'actor.ext', id: pc.id, key: 'profile', value: profile }]
      if (done?.genderChanged && done.gender !== undefined) changes.push({ op: 'actor.gender', id: pc.id, gender: done.gender })
      return changes
    },
    describe(e, ctx) {
      const pc = pcOf(ctx.state)!
      const bits = targetsOf(e).map((t) => {
        const plan = planStep(bodyOf(ctx.state, pc.id), pc.gender, t.field, t.dir, t.to)
        return `${BODY_FIELD_LABELS[t.field]}${plan?.from ? `從${plan.from}` : ''}變成${plan?.to ?? ''}`
      })
      return `身體變了：${bits.join('、')}${e.text ? `。${e.text}` : ''}`
    },
  })
}
