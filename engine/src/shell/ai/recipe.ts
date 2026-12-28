// L7 外殼：注入配方（PROMPTS 3.2 節；dev/adr/0027 第六節；dev/work/M7-ai-wiring.md）。
//
// 一個任務在 Agent 關時程式附上的資料清單：每一類（資料的種類，k.prompts.data）照它的挑法排好一行一筆，外殼取前「筆數」筆、照「字數上限」截掉後面的，
// 放進請求的 <data>（PROMPTS 3.1 節第 11 項：在任務開頭的 <protagonist>、<actor>、<cast> 之後，其餘任務的段落之前），每一類一個子標籤。
// 場景層的三種（place_desc、person_desc、faction_desc）不進 <data>，由 shell/ai/scene.ts 放在 user 最前面（M7-context-core）。
//
// 配方從哪裡來（照順序，第一個有的算）：預設資料 tasks/<鍵>.json 的 recipe（鍵是 target，再來是任務的 id）→ 任務的宣告 TaskPromptSpec.recipe。
// 玩家在提示詞組調（PromptsetTask.recipe）：{ <種類>: { count?: 筆數, off?: true } }。筆數夾在那一類的下限與上限之間；下限大於 0 的類別（必要的）關不掉。
// 沒有配方的任務、這一局沒有登記那種資料（功能沒裝）、這一類一筆都沒有：都不送，請求和以前逐位元組相同。
// 成人的那幾類（actor_adult、cast_adult：PromptDataDef.adult）只在成人路由送。
// 資料裡玩家自己寫的字（稱呼、描述、記憶）原樣放進去，不篩選、不改寫。
//
// 場景層的三種（place_desc、person_desc、faction_desc；M7-context-core、PROMPTS 3.5 節）也寫在配方裡，但不進 <data>：由 scene.ts 查描述欄位（k.prompts.desc），
// 一筆一塊放在 user 訊息的最前面。它們多兩欄：each（一筆的字數上限）與 fields（{ 描述的 kind: 欄位 id[] }：只送列到的描述與欄位）。

import type { GameState, GameTime } from '../../core/types'
import type { Kernel } from '../../core/kernel'
import type { PromptDataDef, PromptDataQuery } from '../../core/action/promptData'
import { readGuard } from '../../core/util/clone'
import { isRecord } from '../../core/util/sanitize'
import type { ReportLine } from './flow'
import { isSceneKind } from '../../core/action/describe'

/** 配方的一類：種類、筆數 [預設, 下限, 上限]、這一類合計的字數上限；場景層的種類另有一筆的上限（each）與欄位（fields）。 */
export interface RecipeItem {
  kind: string
  count: [number, number, number]
  chars: number
  /** 一筆的字數上限（1～RECIPE_MAX_CHARS；只有場景層的種類用）。沒寫是 chars */
  each?: number
  /** 只送列到的描述 kind 與欄位（{ 描述的 kind: 欄位 id[] }；每個 kind 最多 RECIPE_MAX_FIELDS 個）。沒寫是全部 */
  fields?: Record<string, string[]>
}

/** 玩家的調整（提示詞組的 recipe）：每一類的筆數、關掉、字數上限、一筆的上限、欄位（照描述的 kind 蓋過配方的）。 */
export interface RecipeTune {
  count?: number
  off?: boolean
  chars?: number
  each?: number
  fields?: Record<string, string[]>
}

/** 一筆最多幾類、筆數與字數的上限（資料寫錯時不讓一份請求爆開）。 */
export const RECIPE_MAX_ITEMS = 24
export const RECIPE_MAX_COUNT = 50
export const RECIPE_MAX_CHARS = 8_000
/** fields 一個描述 kind 最多列幾個欄位 */
export const RECIPE_MAX_FIELDS = 24
const KIND_PATTERN = /^[a-z][a-z0-9_]{1,39}$/

const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v)

/** fields 的形狀：{ 描述的 kind: 欄位 id 的陣列（1～24 個，不重複） }。有一處不對整欄不要（回 undefined）。 */
function sanitizeFields(v: unknown): Record<string, string[]> | undefined {
  if (!isRecord(v)) return undefined
  const out: Record<string, string[]> = {}
  for (const [kind, ids] of Object.entries(v)) {
    if (!KIND_PATTERN.test(kind) || !Array.isArray(ids) || ids.length > RECIPE_MAX_FIELDS) return undefined
    if (!ids.every((id): id is string => typeof id === 'string' && KIND_PATTERN.test(id))) return undefined
    out[kind] = [...new Set(ids)]
  }
  return out
}

/** 把預設資料的 recipe 清成 RecipeItem 的陣列；格式不對的那一筆丟掉，同一類只留第一筆。不是陣列回 undefined。 */
export function sanitizeRecipe(v: unknown): RecipeItem[] | undefined {
  if (!Array.isArray(v)) return undefined
  const out: RecipeItem[] = []
  for (const x of v) {
    if (out.length >= RECIPE_MAX_ITEMS) break
    if (!isRecord(x) || typeof x.kind !== 'string' || !KIND_PATTERN.test(x.kind) || out.some((o) => o.kind === x.kind)) continue
    const c = x.count
    if (!Array.isArray(c) || c.length !== 3 || !c.every(isInt)) continue
    const [def, lo, hi] = c as number[]
    if (!(lo! >= 0 && lo! <= def! && def! <= hi! && hi! <= RECIPE_MAX_COUNT)) continue
    if (!isInt(x.chars) || x.chars < 1 || x.chars > RECIPE_MAX_CHARS) continue
    const item: RecipeItem = { kind: x.kind, count: [def!, lo!, hi!], chars: x.chars }
    // each、fields 格式不對的那一欄丟掉，整筆照收
    if (isInt(x.each) && x.each >= 1 && x.each <= RECIPE_MAX_CHARS) item.each = x.each
    const fields = sanitizeFields(x.fields)
    if (fields) item.fields = fields
    out.push(item)
  }
  return out
}

/** 把提示詞組的 recipe 清成 { 種類: RecipeTune }；不認得的形狀丟掉。 */
export function sanitizeRecipeTune(v: unknown): Record<string, RecipeTune> {
  const out: Record<string, RecipeTune> = {}
  if (!isRecord(v)) return out
  for (const [kind, t] of Object.entries(v)) {
    if (!KIND_PATTERN.test(kind) || !isRecord(t)) continue
    const tune: RecipeTune = {}
    if (isInt(t.count) && t.count >= 0) tune.count = t.count
    if (t.off === true) tune.off = true
    const clampChars = (n: number): number => Math.min(RECIPE_MAX_CHARS, Math.max(1, n))
    if (isInt(t.chars)) tune.chars = clampChars(t.chars)
    if (isInt(t.each)) tune.each = clampChars(t.each)
    const fields = sanitizeFields(t.fields)
    if (fields) tune.fields = fields
    if (Object.keys(tune).length > 0) out[kind] = tune
  }
  return out
}

/** 這一類這一次送幾筆：玩家調的夾在下限與上限之間；關掉的（下限是 0 才關得掉）是 0。 */
export function countOf(item: RecipeItem, tune: RecipeTune | undefined): number {
  const [def, lo, hi] = item.count
  if (tune?.off && lo === 0) return 0
  return tune?.count === undefined ? def : Math.min(hi, Math.max(lo, tune.count))
}

/** 這一類合計的字數上限：玩家調的 → 配方的。 */
export const charsOf = (item: RecipeItem, tune: RecipeTune | undefined): number => tune?.chars ?? item.chars

/** 一筆的字數上限：玩家調的 → 配方的 each → 這一類的 chars。 */
export const eachOf = (item: RecipeItem, tune: RecipeTune | undefined): number => tune?.each ?? item.each ?? charsOf(item, tune)

/** 送哪些描述與欄位：配方的 fields，玩家調的照描述的 kind 蓋過；兩邊都沒寫是 undefined（全部）。 */
export function fieldsOf(item: RecipeItem, tune: RecipeTune | undefined): Record<string, string[]> | undefined {
  if (!item.fields && !tune?.fields) return undefined
  return { ...(item.fields ?? {}), ...(tune?.fields ?? {}) }
}

/** 外殼內建的資料種類收到的（比 PromptDataQuery 多的只有外殼自己的種類看）。 */
export interface ShellDataQuery extends PromptDataQuery {
  /** 這一份寫的任務線（flow.ts；v0.1.7 B9） */
  line?: ReportLine
  /** 這一份發生的時刻（重寫、續寫一份已經提交的報告時是那一份的；沒給照狀態） */
  when?: GameTime
}

/**
 * 外殼內建的資料種類可以多給 arrange：照筆數與字數截完之後，留下的那幾筆寫進請求的順序（純函式）。
 * rows 是「最該留的在前」；寫出來要照別的順序時用（continuity：截的時候留最近的，寫出來照發生的順序）。
 */
export interface ShellDataDef extends Omit<PromptDataDef, 'rows'> {
  rows(state: GameState, q: ShellDataQuery): string[]
  /** 哪幾行不佔配方的筆數與字數（v0.1.7 B4；`here` 的「身邊」）：全部留著、接在截完的那幾行後面，所以這幾行自己要有上限。這一類關掉（0 筆）時一樣不送 */
  free?(row: string): boolean
  arrange?(rows: readonly string[]): string[]
}

/** 照字數截：一行一筆照順序加，加上去會超過 chars 的那一筆與之後的都不要（每一行算它的字數加一個換行）。 */
export function clipRows(rows: readonly string[], chars: number): string[] {
  const out: string[] = []
  let used = 0
  for (const r of rows) {
    const n = Array.from(r).length + (out.length > 0 ? 1 : 0)
    if (used + n > chars) break
    out.push(r)
    used += n
  }
  return out
}

/**
 * 照配方取資料（純讀）：每一類一個 [種類, 內容]，照配方的順序；沒有登記的種類、成人的類別在一般路由、0 筆、截完是空的，都不列。
 * rows 丟錯（功能寫壞）照樣丟給呼叫的人（組裝失敗，和世界書的掛鉤丟錯一樣）。嚴格模式替 rows 把關：改了狀態丟錯。
 */
export function recipeData(k: Kernel, state: GameState, items: readonly RecipeItem[], tune: Record<string, RecipeTune>, q: ShellDataQuery): Array<[string, string]> {
  const out: Array<[string, string]> = []
  for (const item of items) {
    // 場景層的種類不進 <data>（scene.ts 查描述欄位）
    if (isSceneKind(item.kind)) continue
    const def = k.prompts.data.get(item.kind)
    if (!def || (def.adult && !q.adult)) continue
    const n = countOf(item, tune[item.kind])
    if (n <= 0) continue
    const changed = k.strict ? readGuard(state) : null
    const rows = def.rows(state, q)
    const paths = changed?.() ?? []
    if (paths.length) throw new Error(`注入配方的資料 ${item.kind}（${def.owner}）直接改了狀態：${paths.join('、')}`)
    const { arrange, free } = def as ShellDataDef
    const all = (Array.isArray(rows) ? rows : []).filter((r): r is string => typeof r === 'string' && r.trim() !== '')
    const more = free ? all.filter((r) => free(r)) : []
    const list = clipRows((free ? all.filter((r) => !free(r)) : all).slice(0, n), charsOf(item, tune[item.kind]))
    const kept = [...(arrange ? arrange(list) : list), ...more]
    if (kept.length > 0) out.push([item.kind, kept.join('\n')])
  }
  return out
}

/** <data> 那一段的內容：每一類一個子標籤。 */
export const dataBody = (parts: ReadonlyArray<readonly [string, string]>): string => parts.map(([kind, body]) => `<${kind}>\n${body}\n</${kind}>`).join('\n')
