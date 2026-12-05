// L4 規則核心：內容篩選與「照主角的性別分版本」。戰敗事件、成人事件、NTR 線與其他分版本的內容都照同一條規則
//（ENEMIES 第 6 節；DATA 第 1、5 節；LEWD_SYSTEM 第 9 節），所以放在核心，功能只管自己的內容。
//
// - 內容篩選：玩家關掉的標籤（存檔規則的 contentOff），帶著它的內容不出現，改走 fallback 指的那個不含它的版本。
//   沒有成人內容的總開關；所有角色皆為成年人這一條不能關（那是格式的底線，在提交與讀檔時擋）。
// - 版本：default 一般的寫法、masc 男性處於被動、yuri 主角被動由女性主導。男只走 masc；女七成 default、三成 yuri；
//   偽娘、TS、扶他三個都會抽到，預設各三分之一。設定可以手動指定版本、調比例。

import type { GenderId, SaveRules } from '../types'
import { GENDER_IDS } from '../types'
import { isRecord } from '../util/sanitize'

/** 內容篩選的標籤（DATA 第 1 節的 tags；LEWD_SYSTEM 第 9 節「可關閉的細項」）。流竄 AI 的題材各有自己的標籤，由內容載入時加。 */
export const CONTENT_TAGS = [
  'pc_unwilling', 'target_unwilling', 'contract_dom', 'ntr', 'puppet_amnesia', 'blacktape', 'intimate_body',
  'male_partner', 'female_partner', 'femboy_partner', 'trans_partner', 'futa_partner',
] as const
export type ContentTag = (typeof CONTENT_TAGS)[number]

/**
 * 內容篩選的名字與一句說明（LEWD_SYSTEM 第 9 節；設定與建角的「內容篩選」列、特質被篩選關掉時的原因用同一份）。
 * 只有 CONTENT_TAGS 這十二個；流竄 AI 的題材與內容自己的標籤（拘束、公開……）名字在內容裡（傾向標籤的 name），查不到的用標籤的 id（contentTagName）。
 * 說明寫的是「關掉時會怎樣」。
 */
export const CONTENT_TAG_INFO: Record<ContentTag, { name: string; note: string }> = {
  pc_unwilling: { name: '主角非自願', note: '關掉時「被迫」性質的場景開不起來，標了主角非自願的分支改走替代的版本。' },
  target_unwilling: { name: '對象非自願', note: '關掉時「俘虜」性質的場景開不起來，對俘虜或被迫的對象用的夜課技能不出現。' },
  contract_dom: { name: '契約支配', note: '關掉時「契約」性質的場景開不起來，契約只剩經濟與法律層面的效果。' },
  ntr: { name: 'NTR', note: '關掉時帶 NTR 標籤的場景開不起來，相關的夜課技能不出現。' },
  puppet_amnesia: { name: '人偶晶片的失憶', note: '關掉時，標了「人偶失憶」的場景與事件不出現，人偶館只開清醒的店。' },
  blacktape: { name: '黑帶相關的任務', note: '關掉時黑帶相關的任務與事件不出現。' },
  intimate_body: { name: '身體的私密描寫', note: '關掉時建角不問私處的樣子，角色的成人分頁也不顯示；場景裡那幾個部位的名字收起來。' },
  male_partner: { name: '男性對象', note: '關掉時，對象是男性的成人場景開不起來（內海看化身的性別）。' },
  female_partner: { name: '女性對象', note: '關掉時，對象是女性的成人場景開不起來（內海看化身的性別）。' },
  femboy_partner: { name: '男娘與偽娘對象', note: '關掉時，對象是這個性別的成人場景開不起來（內海看化身的性別）。' },
  trans_partner: { name: 'TS 對象', note: '關掉時，對象是這個性別的成人場景開不起來（內海看化身的性別）。' },
  futa_partner: { name: '扶他對象', note: '關掉時，對象是這個性別的成人場景開不起來（內海看化身的性別）。' },
}

/**
 * 對象的性別 → 那一種對象的篩選標籤（LEWD_SYSTEM 第 9 節；EVENTS 第 6 節）。NPC 的生成（被關掉的性別不生）、
 * 事件登場角色的性別（M7-engine-A：`gen.gender` 全被關掉時那個版本開不了）共用這一份。
 */
export const PARTNER_TAG: Readonly<Record<GenderId, ContentTag>> = {
  female: 'female_partner', male: 'male_partner', femboy: 'femboy_partner', trans_f: 'trans_partner', futa: 'futa_partner',
}

/** 一個內容篩選標籤的名字：CONTENT_TAGS 裡的用名字表，其他（內容自己的標籤）用 fallback，再沒有就是標籤的 id。 */
export function contentTagName(tag: string, fallback?: string): string {
  return (CONTENT_TAGS as readonly string[]).includes(tag) ? CONTENT_TAG_INFO[tag as ContentTag].name : fallback ?? tag
}

export const VERSIONS = ['default', 'masc', 'yuri'] as const
export type VersionId = (typeof VERSIONS)[number]

/** 每一種性別抽到各版本的比重（ENEMIES 第 6 節）。 */
export const VERSION_WEIGHTS: Record<GenderId, Record<VersionId, number>> = {
  male: { default: 0, masc: 1, yuri: 0 },
  female: { default: 7, masc: 0, yuri: 3 },
  femboy: { default: 1, masc: 1, yuri: 1 },
  trans_f: { default: 1, masc: 1, yuri: 1 },
  futa: { default: 1, masc: 1, yuri: 1 },
}

/** 這些標籤的內容現在都開著嗎（沒有一個被玩家關掉）。 */
export function tagsAllowed(rules: Pick<SaveRules, 'contentOff'>, tags: readonly string[] | undefined): boolean {
  return !(tags ?? []).some((t) => rules.contentOff.includes(t))
}

export interface VersionOpts {
  /** 這一筆內容實際寫了哪幾個版本；沒寫的不會被抽到 */
  available?: readonly VersionId[]
  /** 贏的那一方（或對方）有沒有女性；沒有的話 yuri 不成立，走 default */
  hasWomen?: boolean
  /** 玩家在設定裡手動指定的版本 */
  forced?: VersionId
  /** 玩家調過的比重，蓋掉預設 */
  weights?: Partial<Record<VersionId, number>>
}

/**
 * 照主角的性別選版本。roll 是 0～1 的亂數（呼叫的人用導出的骰子給：同一個狀態選到同一個版本）。
 * 抽到的版本沒有寫、或 yuri 不成立時退回 default；連 default 都沒有就用寫了的第一個。
 */
export function pickVersion(gender: string | undefined, roll: number, o: VersionOpts = {}): VersionId {
  const available = o.available?.length ? o.available : VERSIONS
  const usable = (v: VersionId) => available.includes(v) && !(v === 'yuri' && o.hasWomen === false)
  const fallback: VersionId = usable('default') ? 'default' : (available.find(usable) ?? available[0]!)
  if (o.forced) return usable(o.forced) ? o.forced : fallback
  const base = VERSION_WEIGHTS[(gender ?? 'female') as GenderId] ?? VERSION_WEIGHTS.female
  const weights = VERSIONS.map((v) => Math.max(0, o.weights?.[v] ?? base[v]))
  const total = weights.reduce((a, b) => a + b, 0)
  if (total <= 0) return fallback
  let r = Math.min(Math.max(roll, 0), 0.999999) * total
  for (let i = 0; i < VERSIONS.length; i++) {
    r -= weights[i]!
    if (r < 0) return usable(VERSIONS[i]!) ? VERSIONS[i]! : fallback
  }
  return fallback
}

/**
 * 內容篩選的分支：這一筆用到的標籤被關掉時，沿著 fallback 找到第一個每個標籤都開著的版本。
 * 找不到（或繞圈）回傳 undefined：這一筆內容不出現。
 */
export function resolveFiltered<T extends { id: string; tags?: string[]; fallback?: string }>(rules: Pick<SaveRules, 'contentOff'>, entry: T | undefined, get: (id: string) => T | undefined): T | undefined {
  const seen = new Set<string>()
  let cur = entry
  while (cur && !seen.has(cur.id)) {
    if (tagsAllowed(rules, cur.tags)) return cur
    seen.add(cur.id)
    cur = cur.fallback ? get(cur.fallback) : undefined
  }
  return undefined
}

// ---- 登場角色的性別與開得了的版本（M7-engine-A 寫在 director；M7-DD3 搬進核心，戰敗事件抽版本也用：GA1） ----

const isGenderId = (v: unknown): v is GenderId => typeof v === 'string' && (GENDER_IDS as readonly string[]).includes(v)

/** 一格性別的寫法（一個或陣列）整理成陣列；格式不對回 null。 */
function genderList(v: unknown): GenderId[] | null {
  if (isGenderId(v)) return [v]
  if (Array.isArray(v) && v.length > 0 && v.every(isGenderId)) return [...new Set(v)]
  return null
}

/** gen.gender 照版本取那一格（沒寫那一格用 default；都沒寫是 undefined＝不限）。格式不對當不限（載入時已經擋了）。 */
export function genderFor(raw: unknown, version: string): GenderId[] | undefined {
  if (raw === undefined) return undefined
  if (isRecord(raw)) {
    const cell = raw[version] !== undefined ? raw[version] : raw.default
    return cell === undefined ? undefined : (genderList(cell) ?? undefined)
  }
  return genderList(raw) ?? undefined
}

/** 拿掉被內容篩選關掉的性別（那一種對象的標籤，PARTNER_TAG）。 */
export const allowedGenders = (rules: Pick<SaveRules, 'contentOff'>, list: readonly GenderId[]): GenderId[] => list.filter((g) => !rules.contentOff.includes(PARTNER_TAG[g]))

/** 登場角色的一位（只看 gen.gender；其餘的鍵由回答 director.cast 的功能讀）。 */
export interface CastLike {
  role?: unknown
  gen?: unknown
}

/** 這一版的登場角色都生得出來嗎：寫了性別的每一位，至少留一種沒被關掉。沒寫性別、不是 gen 的都算生得出來。 */
export function castOpen(rules: Pick<SaveRules, 'contentOff'>, cast: readonly CastLike[] | undefined, version: string): boolean {
  for (const c of cast ?? []) {
    if (!isRecord(c) || !isRecord(c.gen)) continue
    const list = genderFor(c.gen.gender, version)
    if (list && allowedGenders(rules, list).length === 0) return false
  }
  return true
}

/**
 * 這一版的登場角色（M7-engine-I IM5；dev/adr/0056 第一節）：版本物件寫了 cast 時，同一個 role 的那一筆整筆換掉（不往下合併），
 * 新的 role 接在後面；沒寫到的 role 照事件本身的 cast。版本沒寫 cast、沒分版本的照事件本身的。回傳新的陣列（元素是原本的物件，不複製）。
 */
export function castForVersion<T extends CastLike>(e: { versions?: unknown; cast?: readonly T[] }, version: string): T[] {
  const base = [...(e.cast ?? [])]
  const v = isRecord(e.versions) ? e.versions[version] : undefined
  const over = isRecord(v) && Array.isArray(v.cast) ? (v.cast as T[]) : undefined
  if (!over) return base
  const roleOf = (c: unknown): unknown => (isRecord(c) ? c.role : undefined)
  const out = base.map((c) => over.find((o) => roleOf(o) !== undefined && roleOf(o) === roleOf(c)) ?? c)
  for (const o of over) if (!base.some((c) => roleOf(c) !== undefined && roleOf(c) === roleOf(o))) out.push(o)
  return out
}

/**
 * 一筆分版本的內容開得了的版本（照寫的順序；沒分版本的只有 default）：登場角色的性別沒有全被關掉的那幾版。
 * 每一版看自己的登場角色（版本物件寫了 cast 的照合併之後的；M7-engine-I IM5）。
 * 導演的事件（director）與戰敗事件（defeat 的 pick：抽版本時只在開得了的裡面抽）共用
 */
export function openVersions(rules: Pick<SaveRules, 'contentOff'>, e: { versions?: unknown; cast?: readonly CastLike[] }): string[] {
  const all = isRecord(e.versions) ? Object.keys(e.versions).filter((v) => (VERSIONS as readonly string[]).includes(v)) : ['default']
  return all.filter((v) => castOpen(rules, castForVersion(e, v), v))
}
