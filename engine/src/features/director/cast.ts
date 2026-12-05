// L6 功能 director 的登場角色（M7-engine-A；dev/adr/0040 第一～三節）：上限、`gen` 的格式、依版本的性別、內容篩選與版本的關係。純函式。
// 規格：EVENTS 2.1（cast）、第 6 節（內容篩選：那一種對象被關掉時先換別的性別，換不了才走替代）；DATA 第 1 節（性別與版本）、第 4 節（gen）；AUDIT-events E3、E7、E12。
//
// cast 的一位：{ role, npc? | known? | gen? | trigger? | home? }。gen 由回答 director.cast 的功能解讀（npcs），這裡只管導演要知道的：
//   gender      一個性別、性別的陣列，或 { default?, masc?, yuri? }（每一格又是一個或陣列）：照這次抽到的版本取那一格，沒寫那一格用 default，default 也沒寫是不限
//   occupation  文字（職業）
//   wealth_min  0～5（財富至少這一級）
//   age         18～75 的整數，或 [最少, 最多]
// 版本先定，再問 director.cast：gen.gender 換成「這一版、拿掉被篩選關掉的」陣列（空的不帶 gender）。一位登場角色的性別全被關掉，那一版就開不了（openVersions）。

import type { GenderId, SaveRules } from '../../core'
import { GENDER_IDS, MIN_AGE, PARTNER_TAG, contentAllowed, isGender, isRecord, isSafeInt, tagsAllowed } from '../../core'

/** 登場角色最多幾位（EVENTS 2.1；M7-engine-A 從 2 改 4：$a～$d）。 */
export const MAX_CAST = 4
/** 分版本的事件有哪幾個版本。 */
export const VERSION_IDS = ['default', 'masc', 'yuri'] as const
/** 財富的級數（NPC_SYSTEM 第 4 節：0～5）。 */
export const WEALTH_MAX = 5
/** 生成的人的年齡範圍（H5：內容資料的年齡不能低於 18；上限照 npc_rule.age.max 的預設）。 */
export const GEN_AGE: readonly [number, number] = [MIN_AGE, 75]

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0

/** 一格性別的寫法（一個或陣列）整理成陣列；格式不對回 null。 */
function genderList(v: unknown): GenderId[] | null {
  if (isGender(v)) return [v]
  if (Array.isArray(v) && v.length > 0 && v.every(isGender)) return [...new Set(v)]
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
export const allowedGenders = (rules: Pick<SaveRules, 'contentOff'>, list: readonly GenderId[]): GenderId[] => list.filter((g) => contentAllowed(rules, PARTNER_TAG[g]))

interface CastLike {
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

/** 這件事件開得了的版本（照寫的順序；沒分版本的事件只有 default）：登場角色的性別沒有全被關掉的那幾版。 */
export function openVersions(rules: Pick<SaveRules, 'contentOff'>, e: { versions?: unknown; cast?: readonly CastLike[] }): string[] {
  const all = isRecord(e.versions) ? Object.keys(e.versions).filter((v) => (VERSION_IDS as readonly string[]).includes(v)) : ['default']
  return all.filter((v) => castOpen(rules, e.cast, v))
}

/**
 * 這件事件現在開得了嗎（導演挑候選、放行延後的與通知時用）：標籤沒被關掉，而且至少一個版本開得了。
 * 開不了的不進候選、排著的拿掉（和標籤被關掉一樣；改走 fallback 的只在事件視窗開的時候）。
 */
export const eventOpenable = (rules: Pick<SaveRules, 'contentOff'>, e: { tags?: readonly string[]; versions?: unknown; cast?: readonly CastLike[] }): boolean =>
  tagsAllowed(rules, e.tags) && openVersions(rules, e).length > 0

/**
 * 問 director.cast 的 spec：gen.gender 換成這一版、拿掉被關掉的之後的陣列；拿掉之後是空的（呼叫的人指定了版本，那一版的性別又全被關掉）就不帶 gender（放寬）。
 * 其餘原樣（不認得的鍵照舊交給回答的人）。不改傳進來的。
 */
export function castSpecFor(spec: Record<string, unknown>, version: string, rules: Pick<SaveRules, 'contentOff'>): Record<string, unknown> {
  if (!isRecord(spec.gen) || spec.gen.gender === undefined) return spec
  const { gender: raw, ...rest } = spec.gen
  const list = genderFor(raw, version)
  const left = list ? allowedGenders(rules, list) : []
  return { ...spec, gen: { ...rest, ...(left.length > 0 ? { gender: left } : {}) } }
}

/** gen 的格式（只看導演定的四個鍵；其餘交給回答的功能）。 */
function genProblems(gen: Record<string, unknown>, at: string): string[] {
  const p: string[] = []
  if (gen.gender !== undefined) {
    const g = gen.gender
    if (isRecord(g)) {
      const keys = Object.keys(g)
      if (keys.length === 0) p.push(`${at}.gender：照版本寫時至少要有一格（default、masc、yuri）`)
      for (const key of keys) {
        if (!(VERSION_IDS as readonly string[]).includes(key)) p.push(`${at}.gender.${key}：版本只有 ${VERSION_IDS.join('、')}`)
        else if (genderList(g[key]) === null) p.push(`${at}.gender.${key} 要是性別（${GENDER_IDS.join('、')}）或它們的陣列`)
      }
    } else if (genderList(g) === null) p.push(`${at}.gender 要是性別（${GENDER_IDS.join('、')}）、它們的陣列，或照版本寫的 { default?, masc?, yuri? }`)
  }
  if (gen.occupation !== undefined && !isText(gen.occupation)) p.push(`${at}.occupation 要是職業（一段文字）`)
  if (gen.wealth_min !== undefined && !(isSafeInt(gen.wealth_min) && gen.wealth_min >= 0 && gen.wealth_min <= WEALTH_MAX)) p.push(`${at}.wealth_min 要是 0～${WEALTH_MAX} 的整數`)
  if (gen.age !== undefined) {
    const a = gen.age
    const inAge = (n: unknown): n is number => isSafeInt(n) && n >= GEN_AGE[0] && n <= GEN_AGE[1]
    const ok = inAge(a) || (Array.isArray(a) && a.length === 2 && inAge(a[0]) && inAge(a[1]) && a[0] <= a[1])
    if (!ok) p.push(`${at}.age 要是 ${GEN_AGE[0]}～${GEN_AGE[1]} 的整數，或 [最少, 最多]（所有登場角色都是成年人）`)
  }
  return p
}

/** cast 的 trigger 認得哪幾種（觸發點 where 的鍵）。 */
export const CAST_TRIGGERS = ['with'] as const

/** 事件 cast 的格式（M2-event-run；M7-engine-A：上限 4、gen 的四個鍵）。 */
export function castProblems(list: unknown): string[] {
  if (list === undefined) return []
  if (!Array.isArray(list) || list.length > MAX_CAST) return [`cast 要是登場角色的陣列（0～${MAX_CAST} 位）`]
  const p: string[] = []
  const roles = new Set<string>()
  list.forEach((c, i) => {
    if (!isRecord(c)) return void p.push(`cast[${i}]：要是 { role, npc? | known? | gen? | trigger? }`)
    if (typeof c.role !== 'string' || !/^[a-z][a-z0-9_]*$/.test(c.role) || c.role === 'pc') p.push(`cast[${i}].role 要是代號（小寫英文，例：a、b、c、d；pc 是主角，不能用）`)
    else if (roles.has(c.role)) p.push(`cast[${i}].role：代號 ${c.role} 重複`)
    else roles.add(c.role)
    if ([c.npc, c.known, c.gen, c.trigger].filter((x) => x !== undefined).length > 1) p.push(`cast[${i}]：npc、known、gen、trigger 只能寫一個`)
    if (c.trigger !== undefined && !(CAST_TRIGGERS as readonly unknown[]).includes(c.trigger)) p.push(`cast[${i}].trigger 只能是 ${CAST_TRIGGERS.map((t) => `'${t}'`).join('、')}（觸發點帶的人：with 是打工帶的夥伴）`)
    if (c.gen !== undefined) {
      if (!isRecord(c.gen)) p.push(`cast[${i}].gen 要是 { kind?, faction?, gender?, occupation?, wealth_min?, age?, ... }`)
      else p.push(...genProblems(c.gen, `cast[${i}].gen`))
    }
  })
  return p
}
