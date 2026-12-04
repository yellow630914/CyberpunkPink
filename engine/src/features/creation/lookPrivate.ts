// L6 功能 creation：私處的大小、類型、細節 look.private（M6-private-fields；CHARACTER 1.1 節「身體」最後一列、1.2 節「私處的欄位」；DATA 第 8 節）。
//
// look.private = { vulva?: { size?, shape? }, penis?: { size?, shape? }, detail?, text? }：值存中文詞（照 CHARACTER 1.2 節），清單的順序就是級數（大小由小到大）。
// 依性別有哪幾組：女性只有 vulva；男性、男娘、TS（一律男跨女 trans_f）只有 penis；扶他兩組都有（penis 在前）。
//   - 建角：privateBlock 檢查格式與「這個性別有沒有那一組」，normalizePrivate 收成要存的樣子（text 原樣、最多 60 字；空的組與空字串不存）。內容篩選關掉「身體的私密描寫」時由 index.ts 整份不寫。
//   - 舊格式 { options: [詞條…], text }（M0 的建角與舊存檔）讀成 { detail, text }：在新清單裡的第一個詞條成為 detail，其餘的詞條放進 text 前面（用「、」連，和原本的 text 之間用「。」），不丟字；
//     舊格式不截斷（截斷會丟字）。privateOf／readPrivate 讀存檔時一律先過這一道。
//   - 性別換了（義體、療程）時，不屬於新性別的那一組保留不刪，只是組字與畫面不問、不寫（privateText 照當下的性別）。
//   - 組字：privateText 是私處一句「大小、類型、細節。」，adultLookText 把它接在 look.body 的描寫（bodyText）之後；只進成人分頁與成人場景的資料，一般的外觀不用。
// 不做：NPC 生成時抽私處、body_step 改私處、條件讀私處（之後）。

import type { ClampNote, GameState, Kernel, ReportDraft } from '../../core'
import { ActionBlocked, CONTENT_TAG_INTIMATE_BODY, clone, contentAllowed, isRecord } from '../../core'
import { bodyText } from './lookBody'
import type { LookPrivate, LookPrivateGroup } from './model'

export type PrivateGroupKey = 'penis' | 'vulva'

export interface PrivateGroupTable {
  /** 這一組叫什麼（給玩家看；原因句用） */
  name: string
  /** 大小那一格叫什麼（vulva 的大小是陰蒂的大小） */
  sizeName: string
  /** 類型那一格叫什麼（vulva 的類型是陰唇） */
  shapeName: string
  /** 大小：由小到大 */
  size: readonly string[]
  shape: readonly string[]
}

/** 兩組的選項（CHARACTER 1.2 節）。 */
export const PRIVATE_GROUPS: Readonly<Record<PrivateGroupKey, PrivateGroupTable>> = {
  penis: { name: '陰莖', sizeName: '陰莖的大小', shapeName: '陰莖的類型', size: ['小', '中', '大', '巨'], shape: ['直', '上翹', '粗短', '細長', '包皮蓋著'] },
  vulva: { name: '陰部', sizeName: '陰蒂的大小', shapeName: '陰唇的類型', size: ['小', '中', '大', '很大'], shape: ['小而緊閉', '微微露出', '花瓣狀', '豐厚'] },
}

/** 組的順序（畫面與組字：陰莖在前）。 */
export const PRIVATE_GROUP_KEYS: readonly PrivateGroupKey[] = ['penis', 'vulva']

/** 細節（各性別共用一張）。 */
export const PRIVATE_DETAILS: readonly string[] = [
  '剃得乾乾淨淨', '修成一小撮', '自然', '毛很多', '雷射除過毛', '光滑', '私處有光紋刺青', '私密義體（感官強化）', '做過的（換了的）',
]

/** 補充（text）最多幾個字。 */
export const PRIVATE_TEXT_MAX = 60

/** 性別有哪幾組：女性 vulva；男性、男娘、TS 只有 penis；扶他兩組（陰莖在前）。不認得的性別（還沒選）回傳女性的。 */
export function privateGroupsOf(gender: string | undefined): PrivateGroupKey[] {
  switch (gender) {
    case 'male': case 'femboy': case 'trans_f': return ['penis']
    case 'futa': return ['penis', 'vulva']
    default: return ['vulva']
  }
}

/** 給玩家看的性別名（原因句用）。 */
const GENDER_NAME: Readonly<Record<string, string>> = { female: '女性', male: '男性', femboy: '男娘', trans_f: 'TS', futa: '扶他' }
const KNOWN_GENDERS = Object.keys(GENDER_NAME)

const own = (o: object, key: string): boolean => Object.hasOwn(o, key)
const chars = (s: string): string[] => Array.from(s)
const show = (v: unknown): string => (typeof v === 'string' ? v : JSON.stringify(v))
const inList = (list: readonly string[], v: unknown): v is string => typeof v === 'string' && list.includes(v)

/** 舊格式：{ options: string[], text: string }。 */
export const isLegacyPrivate = (v: unknown): boolean => isRecord(v) && own(v, 'options')

// ---- 格式 ----

const BAD_FORMAT = '私處的外觀格式不對。'

/**
 * look.private 的格式：沒問題回傳 null，否則是擋住的原因（給玩家看的完整句子）。
 * 給了 gender（五個性別之一）就連「這個性別有沒有那一組」一起查；沒給或不認得就只查格式與值。舊格式 { options, text } 只查型別、只收這兩個鍵。
 */
export function privateBlock(raw: unknown, gender?: string): string | null {
  if (raw === undefined) return null
  if (!isRecord(raw)) return BAD_FORMAT
  if (isLegacyPrivate(raw)) {
    // B093：舊格式只收 options、text；多了別的鍵整份擋下（不做「兩種格式混寫時各查各的」；ADR 0022 F9）
    for (const key of Object.keys(raw)) if (key !== 'options' && key !== 'text') return `私處沒有「${key}」這個欄位。`
    return Array.isArray(raw.options) && raw.options.every((x) => typeof x === 'string') && typeof raw.text === 'string' ? null : BAD_FORMAT
  }
  const allowed = gender !== undefined && KNOWN_GENDERS.includes(gender) ? privateGroupsOf(gender) : null
  for (const [key, v] of Object.entries(raw)) {
    if (key === 'text') {
      if (v !== undefined && typeof v !== 'string') return '私處的補充要是一段字。'
    } else if (key === 'detail') {
      if (v !== undefined && !inList(PRIVATE_DETAILS, v)) return `私處的細節沒有「${show(v)}」這個選項。`
    } else if (key === 'penis' || key === 'vulva') {
      if (v === undefined) continue
      const t = PRIVATE_GROUPS[key]
      if (allowed !== null && !allowed.includes(key)) return `${GENDER_NAME[gender!]}沒有${t.name}那一組。`
      if (!isRecord(v)) return `${t.name}那一組的格式不對。`
      for (const [f, x] of Object.entries(v)) {
        if (f !== 'size' && f !== 'shape') return `${t.name}那一組沒有「${f}」這個欄位。`
        if (x !== undefined && !inList(f === 'size' ? t.size : t.shape, x)) return `${f === 'size' ? t.sizeName : t.shapeName}沒有「${show(x)}」這個選項。`
      }
    } else return `私處沒有「${key}」這個欄位。`
  }
  return null
}

// ---- 讀與收 ----

/** 舊格式讀成 { detail, text }：第一個在新清單裡的詞條是 detail，其餘放進 text 前面；不丟字、不截斷。 */
function fromLegacy(options: readonly string[], text: string): LookPrivate {
  let detail: string | undefined
  const rest: string[] = []
  for (const o of options) {
    if (detail === undefined && PRIVATE_DETAILS.includes(o)) detail = o
    else if (o !== '') rest.push(o)
  }
  const merged = [rest.join('、'), text].filter((s) => s !== '').join('。')
  return { ...(detail !== undefined ? { detail } : {}), ...(merged !== '' ? { text: merged } : {}) }
}

/** 照清單讀一組：不在清單裡的值略過；兩格都沒有就沒有這一組。 */
function readGroup(t: PrivateGroupTable, raw: unknown): LookPrivateGroup | undefined {
  if (!isRecord(raw)) return undefined
  const g: LookPrivateGroup = {}
  if (inList(t.size, raw.size)) g.size = raw.size
  if (inList(t.shape, raw.shape)) g.shape = raw.shape
  return Object.keys(g).length > 0 ? g : undefined
}

/** 讀存檔裡的 look.private（任何樣子：新格式、舊格式、壞的）：回傳新格式的複製，不在清單裡的值略過；舊格式不丟字。沒有就是空的。不看性別（不屬於當下性別的那一組也讀回來）。 */
export function readPrivate(raw: unknown): LookPrivate {
  if (!isRecord(raw)) return {}
  if (isLegacyPrivate(raw)) {
    return fromLegacy(Array.isArray(raw.options) ? raw.options.filter((x): x is string => typeof x === 'string') : [], typeof raw.text === 'string' ? raw.text : '')
  }
  const out: LookPrivate = {}
  for (const key of PRIVATE_GROUP_KEYS) {
    const g = readGroup(PRIVATE_GROUPS[key], raw[key])
    if (g) out[key] = g
  }
  if (inList(PRIVATE_DETAILS, raw.detail)) out.detail = raw.detail
  if (typeof raw.text === 'string' && raw.text !== '') out.text = raw.text
  return out
}

/** 這個人身上的 look.private（actor.ext.profile.look.private）讀成新格式；沒有是空的。只讀得到有 profile 的角色（主角）。 */
export function privateOf(state: Pick<GameState, 'actors'>, actor: string): LookPrivate {
  const a = own(state.actors, actor) ? state.actors[actor] : undefined
  const prof = a && isRecord(a.ext.profile) ? a.ext.profile : undefined
  const look = prof && isRecord(prof.look) ? prof.look : undefined
  return look ? readPrivate(look.private) : {}
}

/**
 * 建角時把 look.private 收成要存的樣子（格式要先過 privateBlock）：新格式照清單原樣收、text 原樣（不 trim、不篩選）但超過 PRIVATE_TEXT_MAX 個字就只留前面那幾個字並提醒；
 * 舊格式讀成 { detail, text }（不截斷，不丟字）；空的組、空字串不存，什麼都沒有回傳 undefined。不改傳進來的東西。
 */
export function normalizePrivate(raw: unknown): { value: LookPrivate | undefined; notes: ClampNote[] } {
  const out = readPrivate(clone(raw))
  const notes: ClampNote[] = []
  if (!isLegacyPrivate(raw) && out.text !== undefined) {
    const cs = chars(out.text)
    if (cs.length > PRIVATE_TEXT_MAX) {
      out.text = cs.slice(0, PRIVATE_TEXT_MAX).join('')
      notes.push({ path: 'look.private.text', from: cs.length, to: PRIVATE_TEXT_MAX, limit: PRIVATE_TEXT_MAX, notice: `私處的補充超過 ${PRIVATE_TEXT_MAX} 個字，只留前 ${PRIVATE_TEXT_MAX} 個字。` })
    }
  }
  return { value: Object.keys(out).length > 0 ? out : undefined, notes }
}

// ---- 給畫面的選項 ----

export interface PrivateGroupOption {
  key: PrivateGroupKey
  name: string
  sizeName: string
  shapeName: string
  size: string[]
  shape: string[]
}

export interface PrivateOptions {
  /** 這個性別有哪幾組（扶他兩組，陰莖在前；沒有性別時給女性的） */
  groups: PrivateGroupOption[]
  /** 細節：各性別共用 */
  detail: string[]
}

/** 建角下拉用的選項：照草稿的性別。 */
export function privateOptions(gender?: string): PrivateOptions {
  return {
    groups: privateGroupsOf(gender).map((key) => {
      const t = PRIVATE_GROUPS[key]
      return { key, name: t.name, sizeName: t.sizeName, shapeName: t.shapeName, size: [...t.size], shape: [...t.shape] }
    }),
    detail: [...PRIVATE_DETAILS],
  }
}

// ---- 組字 ----

/**
 * 私處的一句「大小、類型、細節。」（CHARACTER 1.2 節）：`私處：陰莖大小大、類型直；陰部陰蒂中、陰唇花瓣狀；細節自然（補充）。`
 * 只寫當下性別有的那幾組（陰莖在前）；沒寫的格略過，什麼都沒有回傳空字串。可以給 look.private 本身（任何格式）。
 */
export function privateText(priv: unknown, gender?: string): string {
  const p = readPrivate(priv)
  const segs: string[] = []
  for (const key of privateGroupsOf(gender)) {
    const g = p[key]
    if (!g) continue
    const t = PRIVATE_GROUPS[key]
    const bits = key === 'penis'
      ? [g.size !== undefined ? `大小${g.size}` : '', g.shape !== undefined ? `類型${g.shape}` : '']
      : [g.size !== undefined ? `陰蒂${g.size}` : '', g.shape !== undefined ? `陰唇${g.shape}` : '']
    segs.push(`${t.name}${bits.filter((b) => b !== '').join('、')}`)
  }
  if (p.detail !== undefined) segs.push(`細節${p.detail}`)
  if (p.text !== undefined) {
    if (segs.length > 0) segs[segs.length - 1] += `（${p.text}）`
    else segs.push(p.text)
  }
  return segs.length > 0 ? `私處：${segs.join('；')}。` : ''
}

/** 成人分頁與成人場景用的身體描寫：look.body 的描寫（bodyText）之後接私處一句。look 是整份 look（取裡面的 body 與 private）。 */
export function adultLookText(look: unknown, gender?: string): string {
  return bodyText(look) + (isRecord(look) ? privateText(look.private, gender) : '')
}

// ---- 建角之後改私處 ----

/** 動作 creation.private 的報告 action。 */
export const PRIVATE_ACTION = 'creation.private'

/**
 * 建角之後改私處（M6 收尾丙 10；介面的「成人」頁）：照 privateBlock 檢查（性別有沒有那一組、詞條在不在清單裡），
 * 收成要存的樣子（normalizePrivate：text 超過字數上限截斷並提醒），寫進這個人的 actor.ext.profile.look.private（和建角同一個欄位；整份 look 的其他部位不動）。
 * private 給 null 或空物件是清掉。只有有 profile 的角色（主角）可以改；內容篩選關掉「身體的私密描寫」時不改（不問、不寫）。
 * 不成立丟 ActionBlocked；回傳報告草稿（kind system、action creation.private），提交由呼叫的人做。
 */
export function privateDraft(_k: Pick<Kernel, 'content'>, state: GameState, actor: string, priv: unknown): ReportDraft {
  const a = own(state.actors, actor) ? state.actors[actor] : undefined
  if (!a) throw new ActionBlocked('找不到這個角色。')
  if (!isRecord(a.ext.profile)) throw new ActionBlocked('這個角色沒有外觀的資料，不能改私處。')
  if (!contentAllowed(state.rules, CONTENT_TAG_INTIMATE_BODY)) throw new ActionBlocked('你把「身體的私密描寫」關掉了，這一項不問、不寫。')
  const empty = priv === null || (isRecord(priv) && Object.keys(priv).length === 0)
  const why = empty ? null : privateBlock(priv, a.gender)
  if (why !== null) throw new ActionBlocked(why)
  const norm = empty ? { value: undefined, notes: [] as ClampNote[] } : normalizePrivate(priv)
  const profile = clone(a.ext.profile) as Record<string, unknown>
  const { private: _old, ...restLook } = isRecord(profile.look) ? profile.look : ({} as Record<string, unknown>)
  void _old
  profile.look = { ...restLook, ...(norm.value !== undefined ? { private: norm.value } : {}) }
  const text = norm.value !== undefined ? '私處的外觀改好了。' : '私處的外觀清掉了。'
  return {
    kind: 'system', action: PRIVATE_ACTION, location: clone(state.location), actor, party: [],
    timeline: [{ layer: 'meat', actor, text, tag: PRIVATE_ACTION }],
    changes: [{ op: 'actor.ext', id: actor, key: 'profile', value: profile }],
    ...(norm.notes.length > 0 ? { clamps: norm.notes } : {}),
    outcome: { result: 'private', summary: text },
  }
}
