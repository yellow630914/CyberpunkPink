// L4 規則核心：一個人的身體（CHARACTER 1.2、1.3 節；DATA 第 8 節；dev/adr/0024 D12；dev/work/M7-ts-core.md）。
//
// 三塊：
//   1. 純函式：級數、沒寫值時的預設、往目標走一級、兩個值差幾級、這個人有哪些器官。不讀狀態、不擲骰。
//      bodyDefault、bodyValue 照 GENDER_BODY_DEFAULTS（core/types/body.ts）：男性的胸「平」、臉「偏陽剛」，男娘的胸「平」，其餘有級數的取中間偏小那一級；
//      和 features/creation 的 defaultValue、currentValue 只差男性的臉與男娘的胸兩格（tests/core/M7-ts-core.test.ts 逐格比過；第 41 張讓 creation 改用這裡的）。
//   2. 性別查表（CHARACTER 1.3；使用者 2026-12-04）：胸 × 性器官 × 臉 → 性別，每一格只對到一個性別：
//        只有陰部 → 女；陰莖與陰部都有 → 扶他；只有陰莖：胸在「中」以上 → TS；胸「小」→ 男娘；胸「平」：臉「陽剛」「偏陽剛」→ 男，「中性」以上 → 男娘。
//      沒存的胸或臉照現在這個性別的預設查（genderOfBody）：預設都落在這個性別允許的格子裡，什麼都沒寫的身體查表一定回到原本的性別。
//      只有胸（bust_size）、臉（face_gender）、性器官三者之一真的變了才查表（genderInputsChanged；舊存檔讀檔不改，改腰、改臀也不改；暫定，dev/adr/0024 D12 實作補記）。
//      性別換了時，沒存的胸與臉照原本性別的預設寫進改完的身體（planBody），畫面上的值不會因為預設跟著性別變而自己跳。
//      私處加裝的義體不算進查表（只看原生的身體）。
//   3. 掛點的呼叫（核心掛點在 core/state/hooks.ts）：
//        bodyOf     問 body.of：這個人的身體現在是什麼（一個人只歸一個功能管）
//        planBody   純函式：照 patch 算改完之後的身體與性別（BodyNext）；格式不對回傳原因
//        bodyPatch  改身體：body.of → planBody → body.block → body.patch（只問回答 body.of 的那個功能）；
//                   性別換了而且這個人在 state.actors 裡，核心在變更最後接一筆 actor.gender（回答的功能不必自己接）
//      三個掛點的處理函式都是唯讀的（嚴格模式檢查，同 itemBlock）。

import type { ActorId, BodyField, BodyNext, BodyPatch, BodyQuery, BodySheet, Change, GameState, GenderId, OrganId } from '../types'
import { BODY_FIELDS, BODY_FIELD_LABELS, BODY_GRADED, DEFAULT_ORGANS, GENDER_BODY_DEFAULTS, GENDER_BUST_TS_FROM, GENDER_FACE_MALE_UPTO, GENDER_IDS, GENDER_LABELS, ORGANS, ORGAN_IDS } from '../types'
import type { HookBus } from '../state/hooks'
import { clone, readGuard } from '../util/clone'
import { isRecord } from '../util/sanitize'

const own = (o: object, key: string): boolean => Object.hasOwn(o, key)
const listOf = (f: BodyField): readonly string[] => BODY_FIELDS[f]
const show = (v: unknown): string => (typeof v === 'string' ? v : JSON.stringify(v))

// ---- 1. 純函式 ----

export const isBodyField = (v: unknown): v is BodyField => typeof v === 'string' && own(BODY_FIELDS, v)
export const isGradedField = (f: BodyField): boolean => BODY_GRADED.includes(f)
export const isGender = (v: unknown): v is GenderId => typeof v === 'string' && (GENDER_IDS as readonly string[]).includes(v)
/** 出身白給的一項（kit_free）給不給這個性別（0hu-2）：沒寫 gender（或空陣列）大家都給；寫了就只給列出的性別。 */
export const kitGivenTo = (entry: unknown, gender: unknown): boolean => {
  const g = typeof entry === 'object' && entry !== null ? (entry as { gender?: unknown }).gender : undefined
  return !Array.isArray(g) || g.length === 0 || (typeof gender === 'string' && g.includes(gender))
}

/** 值在那一欄的第幾級（不在清單裡是 -1）。 */
export const bodyIndex = (f: BodyField, v: unknown): number => (typeof v === 'string' ? listOf(f).indexOf(v) : -1)

/**
 * 沒寫值的欄位當成哪一級（CHARACTER 1.2「預設」、1.3）：先看 GENDER_BODY_DEFAULTS[性別]（男性的胸「平」、臉「偏陽剛」；男娘的胸「平」）；
 * 其餘有級數的取清單中間、偶數個選項取偏小那一級（胸「中」、臀「中」、大腿肉感「勻稱」、臉「中性」）。形狀類沒有預設（null）。
 */
export function bodyDefault(f: BodyField, gender?: string): string | null {
  if (!isGradedField(f)) return null
  const given = isGender(gender) ? GENDER_BODY_DEFAULTS[gender][f] : undefined
  if (given !== undefined) return given
  const list = listOf(f)
  return list[Math.floor((list.length - 1) / 2)]!
}

/** 這個欄位現在的值：存的（要在清單裡），沒有就是預設（形狀類沒有就是 null）。 */
export function bodyValue(body: Partial<Record<BodyField, unknown>> | undefined, f: BodyField, gender?: string): string | null {
  const v = body ? (body as Record<string, unknown>)[f] : undefined
  return bodyIndex(f, v) >= 0 ? (v as string) : bodyDefault(f, gender)
}

/** from 是 null 時：有級數的照預設（照 gender），形狀類就是 null。 */
const fromOf = (f: BodyField, from: string | null, gender?: string): string | null => (from !== null && bodyIndex(f, from) >= 0 ? from : isGradedField(f) ? bodyDefault(f, gender) : null)

/**
 * 從 from 到 to 要幾步：有級數的是差幾級（絕對值）；形狀類不同是 1、相同是 0。
 * from 是 null（沒存）時有級數的照預設算、形狀類算 1。to 不在清單裡是 0（呼叫的人先驗過）。
 */
export function bodySteps(f: BodyField, from: string | null, to: string, gender?: string): number {
  if (bodyIndex(f, to) < 0) return 0
  const start = fromOf(f, from, gender)
  if (!isGradedField(f)) return start === to ? 0 : 1
  return Math.abs(bodyIndex(f, to) - bodyIndex(f, start))
}

/** 從 from 往 to 走一步之後的值：有級數的往 to 走一級（往上往下都行）；形狀類直接是 to；已經到了回傳 to。from 是 null 時有級數的從預設起算。 */
export function bodyToward(f: BodyField, from: string | null, to: string, gender?: string): string {
  const start = fromOf(f, from, gender)
  if (!isGradedField(f) || start === null || start === to || bodyIndex(f, to) < 0) return to
  const at = bodyIndex(f, start)
  const want = bodyIndex(f, to)
  return listOf(f)[at + Math.sign(want - at)]!
}

export const isOrgan = (v: unknown): v is OrganId => typeof v === 'string' && (ORGAN_IDS as readonly string[]).includes(v)

/** organs 是不是能照用的寫法：非空、不重複、都是 ORGAN_IDS。 */
const organsOk = (v: unknown): v is OrganId[] => Array.isArray(v) && v.length > 0 && v.every(isOrgan) && new Set(v).size === v.length

/** 排成 ORGAN_IDS 的順序（陰莖在前）。 */
const sortOrgans = (list: readonly OrganId[]): OrganId[] => ORGAN_IDS.filter((o) => list.includes(o))

/**
 * 這個人有哪些器官：priv（look.private）的 organs 是非空、不重複、都是 ORGAN_IDS 的陣列時照它（排成 ORGAN_IDS 的順序）；
 * 否則照 DEFAULT_ORGANS[gender]；不認得的性別當女性（同 creation 的 privateGroupsOf）。
 */
export function organsOf(gender: string | undefined, priv: unknown): OrganId[] {
  const set = isRecord(priv) ? priv.organs : undefined
  if (organsOk(set)) return sortOrgans(set)
  return [...(isGender(gender) ? DEFAULT_ORGANS[gender] : DEFAULT_ORGANS.female)]
}

/** look.private 的 organs 有沒有明寫（而且能照用）。 */
export const organsSetIn = (priv: unknown): boolean => isRecord(priv) && organsOk(priv.organs)

/** 一組器官的鍵：只有陰莖、只有陰部、兩者都有。 */
export function organKey(organs: readonly OrganId[]): 'penis' | 'vulva' | 'both' {
  const p = organs.includes('penis')
  const v = organs.includes('vulva')
  return p && v ? 'both' : p ? 'penis' : 'vulva'
}

// ---- 2. 性別查表（CHARACTER 1.3）----

/** 只有陰莖時，一個確定的胸與臉對到的性別。 */
function penisCell(bust: string, face: string): GenderId {
  if (bodyIndex('bust_size', bust) >= bodyIndex('bust_size', GENDER_BUST_TS_FROM)) return 'trans_f'
  if (bodyIndex('bust_size', bust) > 0) return 'femboy'
  return bodyIndex('face_gender', face) <= bodyIndex('face_gender', GENDER_FACE_MALE_UPTO) ? 'male' : 'femboy'
}

/**
 * 一副身體對到的性別（表的每一格只對到一個）：只看器官、胸（bust_size）、臉（face_gender）。
 * 沒存的胸、臉（或存的值不在清單裡）照 gender 的預設（bodyValue）；gender 是現在的性別，所以什麼都沒寫的身體一定回到 gender。
 */
export function genderOfBody(body: Partial<Record<BodyField, unknown>> | undefined, organs: readonly OrganId[], gender?: string): GenderId {
  const key = organKey(organs)
  if (key === 'vulva') return 'female'
  if (key === 'both') return 'futa'
  return penisCell(bodyValue(body, 'bust_size', gender)!, bodyValue(body, 'face_gender', gender)!)
}

/** 查表看的三樣（胸、臉、性器官）有沒有真的變（比存的值）：沒變就不查表（舊存檔改腰、改臀不會被換性別）。 */
export function genderInputsChanged(
  before: { body: Partial<Record<BodyField, unknown>>; organs: readonly OrganId[] },
  after: { body: Partial<Record<BodyField, unknown>>; organs: readonly OrganId[] },
): boolean {
  const raw = (b: Partial<Record<BodyField, unknown>>, f: BodyField): unknown => (b as Record<string, unknown>)[f]
  return raw(before.body, 'bust_size') !== raw(after.body, 'bust_size') || raw(before.body, 'face_gender') !== raw(after.body, 'face_gender') || organKey(before.organs) !== organKey(after.organs)
}

const ORGAN_SENTENCE: Readonly<Record<GenderId, string>> = {
  female: '女性的私處只有陰部。',
  male: '男性的私處只有陰莖。',
  femboy: '男娘的私處只有陰莖。',
  trans_f: 'TS 的私處只有陰莖。',
  futa: '扶他的陰莖與陰部都要有。',
}

/**
 * 這個性別和這副身體對不對得上（建角的檢查；CHARACTER 1.3「建角的順序」）：對得上回傳 null，否則是擋住的原因（給玩家看的完整句子）。
 * 沒存的胸、臉照這個性別的預設（一定對得上）。organs 通常是 organsOf(性別, look.private)。
 */
export function genderBodyProblem(gender: string, body: Partial<Record<BodyField, unknown>> | undefined, organs: readonly OrganId[]): string | null {
  if (!isGender(gender)) return '沒有這個性別。'
  if (genderOfBody(body, organs, gender) === gender) return null
  if (organKey(organs) !== organKey(DEFAULT_ORGANS[gender])) return ORGAN_SENTENCE[gender]
  const at = bodyIndex('bust_size', bodyValue(body, 'bust_size', gender))
  if (gender === 'male') return at > 0 ? '男性只能是平胸。' : '男性的臉只能是陽剛或偏陽剛。'
  if (gender === 'femboy') return at >= bodyIndex('bust_size', GENDER_BUST_TS_FROM) ? '男娘的胸只能是平或小。' : '平胸的男娘，臉要在中性以上。'
  return `TS 的胸要在${GENDER_BUST_TS_FROM}以上。`
}

/** 建角的下拉（CHARACTER 1.3「先選性別，再只列這個性別允許的胸、私處與臉」）。 */
export interface GenderBodyChoices {
  bust_size: string[]
  face_gender: string[]
  /** 這個性別的器官（建角不能自己選，照性別） */
  organs: OrganId[]
}

/** 照另一格已經選的值（沒選照這個性別的預設），列出這個性別允許的胸與臉（照清單的順序）。 */
export function genderBodyChoices(gender: GenderId, picked: { bust_size?: string; face_gender?: string } = {}): GenderBodyChoices {
  const organs = [...DEFAULT_ORGANS[gender]]
  const ok = (body: Partial<Record<BodyField, unknown>>): boolean => genderOfBody(body, organs, gender) === gender
  return {
    bust_size: listOf('bust_size').filter((b) => ok({ bust_size: b, face_gender: picked.face_gender })),
    face_gender: listOf('face_gender').filter((f) => ok({ bust_size: picked.bust_size, face_gender: f })),
    organs,
  }
}

// ---- 3. 掛點的呼叫 ----

/** 一個人的身體現在改不了（沒有人回答 body.of 或 body.patch）。 */
export const BODY_UNAVAILABLE = '這個人的身體現在改不了。'

type HookK = { hooks: HookBus; strict?: boolean }

function guarded<T>(k: HookK, state: GameState, hook: string, run: () => T): T {
  const changed = k.strict ? readGuard(state) : null
  const out = run()
  const paths = changed?.() ?? []
  if (paths.length) throw new Error(`${hook} 的掛鉤直接改了狀態：${paths.join('、')}`)
  return out
}

/**
 * 問 body.of：第一個回答；沒有人回答是 null。處理函式只讀（嚴格模式檢查）；
 * 兩個以上的功能回答同一個人時，嚴格模式丟錯（一個人的身體只歸一個功能管），否則取第一個。
 */
export function bodyOf(k: HookK, state: GameState, who: ActorId): BodySheet | null {
  const answers = guarded(k, state, 'body.of', () => k.hooks.run('body.of', { state, who }))
  if (answers.length > 1 && k.strict) throw new Error(`body.of：${who} 的身體有兩個以上的功能回答（${answers.map((a) => a.owner).join('、')}）；一個人的身體只歸一個功能管`)
  return answers.length > 0 ? clone(answers[0]!.result) : null
}

/** patch 的格式：給玩家看的第一個原因；沒問題是 null。 */
function patchProblem(sheet: BodySheet, patch: unknown): string | null {
  if (!isRecord(patch)) return '改身體的格式不對。'
  for (const key of Object.keys(patch)) if (!['body', 'organs', 'private'].includes(key)) return `改身體沒有「${key}」這一項。`
  const { body, organs, private: priv } = patch
  let touched = false
  if (body !== undefined) {
    if (!isRecord(body)) return '改身體的格式不對。'
    for (const [f, v] of Object.entries(body)) {
      if (!isBodyField(f)) return `身體沒有「${f}」這一格。`
      if (bodyIndex(f, v) < 0) return `${BODY_FIELD_LABELS[f]}沒有「${show(v)}」這個選項。`
      touched = true
    }
  }
  if (organs !== undefined) {
    if (!Array.isArray(organs) || organs.length === 0) return '至少要留一種性器官。'
    if (!organs.every(isOrgan)) return '性器官只有陰莖與陰部。'
    if (new Set(organs).size !== organs.length) return '性器官不能重複。'
    touched = true
  }
  const after = organs !== undefined ? (organs as OrganId[]) : sheet.organs
  if (priv !== undefined) {
    if (!isRecord(priv)) return '改身體的格式不對。'
    for (const [o, v] of Object.entries(priv)) {
      if (!isOrgan(o)) return `私處沒有「${o}」這一組。`
      const t = ORGANS[o]
      if (v === null) { touched = true; continue }
      if (!isRecord(v) || Object.keys(v).length === 0) return `${t.name}那一組的格式不對。`
      if (!after.includes(o)) return `沒有${t.name}，不能寫${t.name}的大小與類型。`
      for (const [f, x] of Object.entries(v)) {
        if (f !== 'size' && f !== 'shape') return `${t.name}那一組沒有「${f}」這一格。`
        if (!(f === 'size' ? t.size : t.shape).includes(x as string)) return `${f === 'size' ? t.sizeName : t.shapeName}沒有「${show(x)}」這個選項。`
      }
      touched = true
    }
  }
  return touched ? null : '沒有要改的地方。'
}

/**
 * 照 patch 算改完之後的身體（純函式）：格式不對回傳原因（給玩家看的完整句子）。
 * 性別：胸、臉、性器官三者之一真的變了才查表（genderOfBody，沒存的照現在性別的預設）；沒變照舊。
 * 性別換了：沒存的胸與臉照原本性別的預設寫進 body（新性別的預設可能不同，先寫死）。
 */
export function planBody(sheet: BodySheet, patch: BodyPatch): BodyNext | string {
  const why = patchProblem(sheet, patch)
  if (why !== null) return why
  const body = { ...clone(sheet.body), ...clone(patch.body ?? {}) }
  const organs = patch.organs !== undefined ? sortOrgans(patch.organs) : [...sheet.organs]
  const priv = clone(sheet.private)
  for (const [o, v] of Object.entries(patch.private ?? {}) as Array<[OrganId, { size?: string; shape?: string } | null]>) {
    if (v === null) delete priv[o]
    else priv[o] = { ...(priv[o] ?? {}), ...clone(v) }
  }
  const gender = genderInputsChanged({ body: sheet.body, organs: sheet.organs }, { body, organs }) ? genderOfBody(body, organs, sheet.gender) : sheet.gender
  const genderChanged = gender !== sheet.gender
  if (genderChanged) for (const f of ['bust_size', 'face_gender'] as const) if (bodyIndex(f, body[f]) < 0) body[f] = bodyValue(body, f, sheet.gender)!
  return { body, organs, organsSet: sheet.organsSet || patch.organs !== undefined, private: priv, gender, genderChanged }
}

/**
 * 改身體：先問 body.of 拿到現在的身體（沒有人回答就回傳 BODY_UNAVAILABLE），planBody 算改完的樣子（格式不對回傳原因），
 * 再問 body.block（第一個非空的原因就回傳它，不問 body.patch），最後問 body.patch（只看回答 body.of 的那個功能的回答；它沒回答也是 BODY_UNAVAILABLE）。
 * 回傳變更（呼叫的人放進自己的報告）或原因（字串）。性別換了而且這個人在 state.actors 裡，變更最後接一筆 actor.gender。
 * 三個掛點都照唯讀的規矩（嚴格模式檢查）。不丟錯（嚴格模式抓到改狀態、兩個功能管同一個人時例外）。
 */
export function bodyPatch(k: HookK, state: GameState, who: ActorId, patch: BodyPatch): Change[] | string {
  const sheet = bodyOf(k, state, who)
  if (!sheet) return BODY_UNAVAILABLE
  const next = planBody(sheet, patch)
  if (typeof next === 'string') return next
  const q = (): BodyQuery => ({ state, who, patch: clone(patch), sheet: clone(sheet), next: clone(next) })
  const blocks = guarded(k, state, 'body.block', () => k.hooks.run('body.block', q()))
  for (const { result } of blocks) if (typeof result === 'string' && result.trim()) return result
  const answers = guarded(k, state, 'body.patch', () => k.hooks.run('body.patch', q()))
  const mine = answers.find((a) => a.owner === sheet.owner)
  if (!mine) return BODY_UNAVAILABLE
  if (typeof mine.result === 'string') return mine.result.trim() ? mine.result : BODY_UNAVAILABLE
  if (!Array.isArray(mine.result)) return BODY_UNAVAILABLE
  const changes = [...mine.result]
  if (next.genderChanged && next.gender !== undefined && own(state.actors, who) && !changes.some((c) => c.op === 'actor.gender' && c.id === who)) {
    changes.push({ op: 'actor.gender', id: who, gender: next.gender })
  }
  return changes
}

/** 給畫面與原因句的性別名（不認得的回傳原字）。 */
export const genderLabel = (g: string | undefined): string => (isGender(g) ? GENDER_LABELS[g] : (g ?? ''))
