// L6 功能 social：動態牆的路人模板 feed_template（0cs-7A；MEDIA 13.2；dev/work/0cs-7-passerby-feed.md「二、格式」「介面（0cs 第 0 波定）」）。
// 沒有自己寫 feed 的報告（委託做完、事件結束、戰鬥、擂台……）在動態牆上的那一句：照報告的 action、觸發點、現在的狀態對得上的模板裡抽一個。
// 內容種類 feed_template（owner social，不可蓋；一個模板一筆）：id（ft_ 開頭）、on（報告的 action；`xxx.` 結尾是前綴）、as（witness、party、rumor）、
//   text（1～60 字；{summary} 報告摘要的第一句、{who} 路人的名字、{place} 報告那一區的名字）、where、requires、weight、tags。
// 純函式：抽籤用「存檔種子＋報告 id」的固定亂數（hash32，不碰 state.rng）：同一份報告每次看都是同一個模板、同一個路人（不變式 3669）。
// 最高準則：模板與路人名字原樣用，不篩字、不改寫；內容篩選只認 tags。

import type { Condition, ContentEntry, GameState, Kernel, Report } from '../../core'
import { Rng, hash32, isRecord, tagsAllowed } from '../../core'
import type { FeedSource, SocialRules } from './model'
import { actionMatches, fill, firstSentence, isText } from './model'

export const TEMPLATE_KIND = 'feed_template'
export const TEMPLATE_AS = ['witness', 'party', 'rumor'] as const satisfies readonly FeedSource[]
export type TemplateAs = (typeof TEMPLATE_AS)[number]
export const TEMPLATE_TEXT_MAX = 60
export const TEMPLATE_WEIGHT_MAX = 1000

export type WhereValue = string | number | boolean

export interface FeedTemplate extends ContentEntry {
  on: string
  as: TemplateAs
  text: string
  where?: Record<string, WhereValue | WhereValue[]>
  requires?: Condition | Condition[]
  weight?: number
  tags?: string[]
}

const isWhereValue = (v: unknown): v is WhereValue => isText(v) || typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v))
const asOk = (v: unknown): v is TemplateAs => (TEMPLATE_AS as readonly unknown[]).includes(v)

/** 載入時的格式檢查（訊息指出欄位）。requires 的條件寫法在 ready 查（要等條件登錄表齊了）。 */
export function templateProblems(e: ContentEntry): string[] {
  const p: string[] = []
  const t = e as Partial<FeedTemplate> & Record<string, unknown>
  if (!e.id.startsWith('ft_')) p.push('id 要以 ft_ 開頭')
  if (!isText(t.on)) p.push('on 要是報告的 action（`xxx.` 結尾的是前綴），不能空')
  if (!asOk(t.as)) p.push(`as 要是 ${TEMPLATE_AS.join('、')} 其中一個（witness 路人目擊、party 當事人分享、rumor 城市傳聞）`)
  if (typeof t.text !== 'string' || t.text.trim() === '' || [...t.text].length > TEMPLATE_TEXT_MAX) p.push(`text 要是 1～${TEMPLATE_TEXT_MAX} 個字的字串（可用 {summary}、{who}、{place}）`)
  if (t.where !== undefined) {
    if (!isRecord(t.where)) p.push('where 要是 { 鍵: 值或值的陣列 }')
    else for (const [key, v] of Object.entries(t.where)) if (!(isWhereValue(v) || (Array.isArray(v) && v.length > 0 && v.every(isWhereValue)))) p.push(`where.${key} 要是字串、數字、true／false，或它們的陣列`)
  }
  if (t.requires !== undefined && !(isRecord(t.requires) || (Array.isArray(t.requires) && t.requires.every(isRecord)))) p.push('requires 要是核心條件 { kind, … } 或條件的陣列')
  if (t.weight !== undefined && !(typeof t.weight === 'number' && Number.isFinite(t.weight) && t.weight > 0 && t.weight <= TEMPLATE_WEIGHT_MAX)) p.push(`weight 要是大於 0、最多 ${TEMPLATE_WEIGHT_MAX} 的數字（沒寫是 1）`)
  if (t.tags !== undefined && (!Array.isArray(t.tags) || t.tags.some((x) => !isText(x)))) p.push('tags 要是字串的陣列（內容篩選的標籤）')
  return p
}

/** ready 時查每一筆的 requires 條件寫得對不對。 */
export function templateConditionProblems(k: Kernel): string[] {
  const out: string[] = []
  for (const t of templatesOf(k)) {
    if (t.requires === undefined) continue
    for (const c of Array.isArray(t.requires) ? t.requires : [t.requires]) out.push(...k.conditions.validate(c, 'requires').map((m) => `${TEMPLATE_KIND}/${t.id}：${m}`))
  }
  return out
}

/** 全部的模板（內容的順序）。 */
export const templatesOf = (k: Pick<Kernel, 'content'>): FeedTemplate[] => (k.content.hasKind(TEMPLATE_KIND) ? k.content.list<FeedTemplate>(TEMPLATE_KIND) : [])

/** where 對報告的觸發點：任一個觸發點的 where 逐鍵比（值換成字串比；觸發點多帶的鍵不管）；報告沒有觸發點時，寫了 where 的對不上。 */
function whereOk(where: FeedTemplate['where'], report: Pick<Report, 'triggers'>): boolean {
  if (!where || Object.keys(where).length === 0) return true
  const key = (v: unknown): string | null => (typeof v === 'string' ? v : typeof v === 'number' && Number.isFinite(v) ? String(v) : typeof v === 'boolean' ? String(v) : null)
  return (report.triggers ?? []).some((tr) => {
    const w = tr.where
    if (!isRecord(w)) return false
    return Object.entries(where).every(([name, want]) => {
      const actual = w[name]
      if (actual === undefined || actual === null) return false
      const wants = (Array.isArray(want) ? want : [want]).map(key)
      return (Array.isArray(actual) ? actual : [actual]).map(key).some((a) => a !== null && wants.includes(a))
    })
  })
}

/** 報告那一區的名字（沒有區、查不到、名字空的是 null）。 */
function placeOf(k: Pick<Kernel, 'content'>, report: Pick<Report, 'location'>): string | null {
  const id = report.location?.district
  if (!isText(id) || !k.content.hasKind('district')) return null
  const name = k.content.get('district', id)?.name
  return isText(name) ? name : null
}

/** requires 現在成不成立（只讀；條件寫壞了當不成立）。 */
function requiresOk(k: Pick<Kernel, 'conditions' | 'stats' | 'timeRules'>, state: GameState, requires: FeedTemplate['requires']): boolean {
  if (requires === undefined) return true
  try {
    return (Array.isArray(requires) ? requires : [requires]).every((c) => k.conditions.test(c, { state, stats: k.stats, timeRules: k.timeRules }))
  } catch {
    return false
  }
}

export interface PickedTemplate {
  as: TemplateAs
  text: string
}

/**
 * 這份報告用哪個模板、寫出什麼字（沒有對得上的是 null）。
 * 對得上：on（整串或前綴）、where（報告的觸發點）、requires（現在的狀態）、tags 沒被玩家關掉；用了 {place} 的模板，報告沒有區（或查不到名字）就不算。
 * 抽：照 weight，用 hash32(種子, 'social/feed_template', 報告 id) 的固定亂數；{who} 用另一個 hash32(種子, 'social/passerby', 報告 id) 從 feed.passerby 抽。
 * 不讀 state.rng、不改任何東西。
 */
export function pickTemplate(k: Kernel, state: GameState, rules: SocialRules, report: Report, list: readonly FeedTemplate[]): PickedTemplate | null {
  let place: string | null | undefined
  const placeNow = (): string | null => (place === undefined ? (place = placeOf(k, report)) : place)
  const cands = list.filter((t) => actionMatches(t.on, report.action) && whereOk(t.where, report) && tagsAllowed(state.rules, t.tags) && (!t.text.includes('{place}') || placeNow() !== null) && requiresOk(k, state, t.requires))
  if (cands.length === 0) return null
  const total = cands.reduce((n, t) => n + (t.weight ?? 1), 0)
  let roll = new Rng(hash32(state.rng.seed, 'social/feed_template', report.id)).next() * total
  const t = cands.find((c) => (roll -= c.weight ?? 1) < 0) ?? cands[cands.length - 1]!
  const names = rules.feed.passerby
  const who = names[new Rng(hash32(state.rng.seed, 'social/passerby', report.id)).int(0, names.length - 1)] ?? ''
  return { as: t.as, text: fill(t.text, { summary: firstSentence(report.outcome.summary), who, place: placeNow() ?? '' }) }
}
