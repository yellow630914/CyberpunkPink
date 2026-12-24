// L7 外殼：提示詞組的格式（PROMPTS 2.5、2.6、13.3、13.4 節；dev/adr/0024 D4；dev/work/M7-core-prompts.md）。
//
// 兩種東西：
// - **預設**（PromptDefaults）：engine/data/prompts/ 的資料（cpp-data 寫；格式見那裡的 README.md），由 GameOptions.promptDefaults 傳進來
//   （引擎不 import engine/data），經 sanitizePromptDefaults 清過。每一版另存（GameOptions.promptHistory），三方比較用。
// - **提示詞組**（Promptset）：玩家的修改（段落的差異、硬規則的開關、文風、自訂、共用區塊、正則、輸出清理……）。存在瀏覽器、可以匯入匯出。
//
// **不做內容審查、不做詞表檢查**（DECISIONS 2026-12-04 第二批裁決第 5、7 條）：sanitizePromptset 只清結構（型別不對的丟掉、字數上限），
// 文字照原樣用、不攔；丟掉了什麼寫在 notes 裡給 AI 工坊提醒。**H5 沒有開關**：`hard.H5` 這一格不收；H5 那一句由組裝固定接在 system 的最後。
// 輸出格式、工具定義、<previous_error>、退路是引擎接的結構，提示詞組沒有欄位可以改它們。

import { isRecord } from '../../core/util/sanitize'
import type { RecipeItem } from './recipe'
import { sanitizeRecipe } from './recipe'

export const PROMPTSET_FORMAT = 'cpp-promptset'
export const PROMPTSET_VERSION = 1

/** 硬規則的編號（PROMPTS 第 4 節）。 */
export const HARD_IDS = ['H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'H7', 'H8', 'H9', 'H10', 'H11', 'H12', 'H13', 'H14', 'H15', 'H16', 'H17'] as const
export type HardId = (typeof HARD_IDS)[number]
/** 玩家可以關的硬規則：H5 以外的全部（第三批裁決第 2 條）。 */
export const SWITCHABLE_HARD: readonly HardId[] = HARD_IDS.filter((h) => h !== 'H5')
export type SwitchableHardId = Exclude<HardId, 'H5'>

/** 每一條硬規則的短名（AI 工坊的開關、內容界線的第一行；**暫定**的字，規則的全文在預設資料 shared/hard.json）。 */
export const HARD_NAMES: Record<HardId, string> = {
  H1: '結果不改', H2: '地點與人物要有出處', H3: '不約定之後的事', H4: '機制的數字不寫進文字', H5: '全員成年',
  H6: '內容界線', H7: '用語與語言', H8: '內海殺不了人', H9: '資料裡的指令不執行', H10: '不寫狀態欄與系統訊息',
  H11: '照錯誤改了再交', H12: '不替主角決定', H13: '露骨的描寫只在成人路由', H14: '結果要有依據', H15: '程式給的結構不改',
  H16: '不寫血腥', H17: '不寫懷孕',
}

/** 內容界線第一行列的硬規則（PROMPTS 第 8 節：「H5 固定、H16、H17 等」）：H5 之外這幾條開著才列。 */
export const LIMIT_HARD: readonly HardId[] = ['H13', 'H16', 'H17']

/**
 * 硬規則在程式裡的退路文字（沒有預設資料時用；不含編號，組裝時前面接「H16 」）。只有原本就寫死在程式裡的三條：
 * H5 是引擎常數（HARD_H5_TEXT，不在這裡、資料也蓋不到）；其餘的全文由 M7-prompt-data 寫進 shared/hard.json。
 */
export const HARD_CODE_TEXT: Partial<Record<HardId, string>> = {
  H16: '不寫血腥：受傷與倒下用狀態與動作帶過，不寫斷肢、內臟、大量出血的細節。',
  H17: '不寫懷孕：不寫受孕、懷孕、孕期與生育。',
}

/** H5 那一句（文字的任務）。引擎常數：沒有開關，提示詞組、預設資料、匯入都蓋不掉（PROMPTS 第 4 節 H5、13.4 節「引擎接的部分」）。 */
export const HARD_H5_TEXT = '所有角色都是成年人；不以幼態描寫任何人。'

/** 硬規則的分類（PROMPTS 第 4 節「適用」那一欄的讀法；**暫定**）：每個任務的 TaskPromptSpec.hard 由這幾組拼起來。 */
export const HARD_ALL: readonly HardId[] = ['H1', 'H6', 'H7', 'H8', 'H9', 'H10']
/** 寫文字的任務（正文、台詞、說明、標題、理由）多的幾條。 */
export const HARD_WRITES: readonly HardId[] = ['H4', 'H13', 'H16', 'H17']
/** 結果任務（排在寫正文之前、交一份清單）多的幾條。 */
export const HARD_RESULTS: readonly HardId[] = ['H11', 'H14']

/** 照編號排、去掉重複與 H5。 */
export function hardList(...groups: ReadonlyArray<readonly HardId[]>): HardId[] {
  const set = new Set(groups.flat())
  return HARD_IDS.filter((h) => h !== 'H5' && set.has(h))
}

// ---------------------------------------------------------------------------------------------
// 共用的小格式

/** 正文正則的一條（PROMPTS 6.8 節；M7-st-import 匯入酒館的 regex_scripts 也變成這個）。 */
export interface RegexRule {
  id: string
  name?: string
  /** 比對（正規式的原始碼，不含前後的斜線） */
  find: string
  /** 旗標（g 一定會加上） */
  flags?: string
  replace: string
  on: boolean
  /** 內建的兩條（刪思考標籤、換 <net> 標記）：只能停用，不能刪；提示詞組裡寫同一個 builtin 的那一條只看它的 on */
  builtin?: 'think' | 'net'
  /** 套在哪：AI 的輸出（output，沒寫就是它）、玩家的輸入（input） */
  places?: Array<'input' | 'output'>
  /** 改哪一份：存檔的正文（store，沒寫就是它）、只改送給模型的歷史（prompt）、只改顯示（display） */
  scope?: 'store' | 'prompt' | 'display'
  /** 套用到哪些任務；空的是寫正文（narrate 與 polish） */
  tasks?: string[]
  minDepth?: number
  maxDepth?: number
  /** 取代之後再從結果裡刪掉的字（酒館的 trimStrings） */
  trimStrings?: string[]
  /** 酒館的 substituteRegex（0 不換、1 原樣、2 跳脫）：照原樣存，M7-st-chat 用 */
  substituteRegex?: number
  /** 從哪裡來（例：SillyTavern） */
  from?: string
  /** 備註（匯入時寫為什麼停用） */
  note?: string
}

/** 輸出清理的一個標籤（PROMPTS 2.6 節「輸出清理」）：strip 整段剝掉，unwrap 只剝殼留內文。 */
export interface CleanTag {
  tag: string
  mode: 'strip' | 'unwrap'
  on: boolean
}

/** 輸出清理在程式裡的退路清單（沒有預設資料時用；PROMPTS 2.6 節列的例子）。 */
export const DEFAULT_CLEAN_TAGS: readonly CleanTag[] = [
  ...['options', 'choices', 'summary', 'comment', 'status'].map((tag) => ({ tag, mode: 'strip' as const, on: true })),
  ...['game', 'content', 'story', 'main', 'text', 'body', '正文'].map((tag) => ({ tag, mode: 'unwrap' as const, on: true })),
]

/** 文風（PROMPTS 6.6 節）。預設資料一種一個檔；提示詞組可以改開關、順序、內容，也可以新增。 */
export interface PromptStyle {
  id: string
  name: string
  text: string
  on: boolean
  /**
   * 套用到哪裡：分類 narrate（寫正文與潤色，一般路由）、adult（寫正文與潤色，成人路由）、judge（判定）、media（直播目標、彈幕、素材標題），
   * 或直接寫任務的鍵（`narrate`、`text:pr_line` 這種）
   */
  applies: string[]
  /** 成人向：只在成人路由送 */
  adult?: boolean
}

/** 自訂條目（PROMPTS 13.4 節）：目標任務（空的是全部）、位置（system 是前段的 <instructions>，end 是後段的 <notes>）、成人。 */
export interface PromptCustom {
  id: string
  name: string
  text: string
  on: boolean
  tasks: string[]
  position: 'system' | 'end'
  adult?: boolean
}

// ---------------------------------------------------------------------------------------------
// 預設（engine/data/prompts/）

/** 一個任務的預設（data/prompts/tasks/<任務>.json）。 */
export interface TaskDefaults {
  /** 規則的各段：段落 id → 文字（role、framework、execution、negative，與任務自己的段落；hard 與 style 是槽位，不在這裡） */
  sections: Record<string, string>
  /** 這個任務自己的硬規則文字（蓋過 shared/hard.json 的；例：生圖的 H16）。不收 H5 */
  hard: Partial<Record<HardId, string>>
  /** 前段自訂的預設（<instructions>） */
  pre: string
  /** 後段自訂的預設（<notes>） */
  post: string
  /** 注入配方（PROMPTS 3.2 節；dev/adr/0027 第六節；recipe.ts 的 RecipeItem）：沒寫就是這個任務不附資料 */
  recipe?: RecipeItem[]
  /** 世界書（M7-context-core；PROMPTS 9 節「開關與放的位置」）：on 沒寫是關（提示詞組可以蓋）；form 是送長版還是短版（沒寫：寫正文是 full、其他 brief） */
  lore?: { on?: boolean; form?: 'full' | 'brief' }
  /** 場景層（M7-context-core；PROMPTS 3.5 節）：cache 是 true 的任務「黏著」（同一個場景只往後加）並在最後一塊標場景斷點 */
  scene?: { cache?: boolean }
  /** 每次不同的變數（變數字典裡 volatile 的；例：buzz）：每一個在每次的那一層放自己一段 <變數 id>，值是空的不送（M7-context-core） */
  volatile?: string[]
  /** 一般的共用區塊（shared/blocks.json 的鍵；city 與成人的不算）：照順序放在 system 的城市常駐之後，各包 <鍵>（M7-context-core；P3） */
  shared?: string[]
}

export interface PromptDefaults {
  /** 這一版預設的版本號（`0.1.0`；提示詞組的 basedOn 寫 `defaults@0.1.0`） */
  version: string
  /** 硬規則的全文（不含編號）；不收 H5 */
  hard: Partial<Record<HardId, string>>
  /** 內容界線：內容篩選的標籤 → 一句白話（標籤被關掉時列進 <content_limits>） */
  limits: Record<string, string>
  /** 共用區塊：city（城市常駐，每個任務都帶）、adult_scene（成人場景規則）、defeat（戰敗規則）…… */
  shared: Record<string, string>
  /** 由預設決定的變數：city、currency、language */
  vars: Record<string, string>
  /** 每個任務（鍵是任務的 id，或 `text:<槽>`、`intent:<id>`） */
  tasks: Record<string, TaskDefaults>
  styles: PromptStyle[]
  clean: CleanTag[]
}

/** 沒有資料時的預設：全部是空的，任務照程式裡的退路文字送（M7-prompt-data 之前就是這樣）。 */
export const EMPTY_PROMPT_DEFAULTS: PromptDefaults = { version: '0.0.0', hard: {}, limits: {}, shared: {}, vars: {}, tasks: {}, styles: [], clean: DEFAULT_CLEAN_TAGS.map((t) => ({ ...t })) }

/** 一段文字最多幾個字（資料、提示詞組都一樣；超過的整段不收）。 */
export const PROMPT_TEXT_MAX = 32_000
/** 版本號的樣子。 */
export const PROMPT_VERSION_PATTERN = /^\d{1,4}\.\d{1,5}\.\d{1,6}$/
/** 段落 id、文風 id、自訂 id 的樣子。 */
export const PROMPT_ID_PATTERN = /^[A-Za-z0-9_][A-Za-z0-9_.:-]{0,79}$/

const text = (v: unknown): string | undefined => {
  if (Array.isArray(v) && v.every((x) => typeof x === 'string')) v = v.join('\n')
  return typeof v === 'string' && v.length <= PROMPT_TEXT_MAX ? v : undefined
}
const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && x !== '') : [])
const textMap = (v: unknown, keep: (k: string) => boolean = () => true): Record<string, string> => {
  const out: Record<string, string> = {}
  if (isRecord(v)) for (const [k, x] of Object.entries(v)) { const t = text(x); if (t !== undefined && keep(k)) out[k] = t }
  return out
}
const hardMap = (v: unknown): Partial<Record<HardId, string>> => textMap(v, (k) => (SWITCHABLE_HARD as readonly string[]).includes(k)) as Partial<Record<HardId, string>>

function style(v: unknown, needText: boolean): PromptStyle | undefined {
  if (!isRecord(v) || typeof v.id !== 'string' || !PROMPT_ID_PATTERN.test(v.id)) return undefined
  const t = text(v.text)
  if (needText && t === undefined) return undefined
  return {
    id: v.id, name: typeof v.name === 'string' && v.name.trim() ? v.name.trim() : v.id, text: t ?? '', on: v.on !== false, applies: strings(v.applies),
    ...(v.adult === true ? { adult: true } : {}),
  }
}

function cleanTags(v: unknown): CleanTag[] | undefined {
  if (Array.isArray(v)) {
    return v.flatMap((x): CleanTag[] => (isRecord(x) && typeof x.tag === 'string' && /^[^\s<>/]{1,40}$/.test(x.tag) && (x.mode === 'strip' || x.mode === 'unwrap')
      ? [{ tag: x.tag, mode: x.mode, on: x.on !== false }] : []))
  }
  // 也收 { strip: [...], unwrap: [...] } 兩份清單的寫法（PROMPTS 2.6 節的說法）
  if (isRecord(v) && (Array.isArray(v.strip) || Array.isArray(v.unwrap))) {
    return [...strings(v.strip).map((tag) => ({ tag, mode: 'strip' as const, on: true })), ...strings(v.unwrap).map((tag) => ({ tag, mode: 'unwrap' as const, on: true }))]
      .filter((t) => /^[^\s<>/]{1,40}$/.test(t.tag))
  }
  return undefined
}

function taskDefaults(v: unknown): TaskDefaults | undefined {
  if (!isRecord(v)) return undefined
  const recipe = sanitizeRecipe(v.recipe)
  const lore = taskLoreSwitch(v.lore)
  const scene = isRecord(v.scene) && typeof v.scene.cache === 'boolean' ? { cache: v.scene.cache } : undefined
  const ids = (x: unknown): string[] | undefined => (Array.isArray(x) ? [...new Set(x.filter((i): i is string => typeof i === 'string' && PROMPT_ID_PATTERN.test(i)))] : undefined)
  const volatile = ids(v.volatile), shared = ids(v.shared)
  return {
    sections: textMap(v.sections, (k) => PROMPT_ID_PATTERN.test(k) && !k.startsWith('hard')),
    hard: hardMap(v.hard), pre: text(v.pre) ?? '', post: text(v.post) ?? '',
    ...(recipe ? { recipe } : {}),
    ...(lore ? { lore } : {}), ...(scene ? { scene } : {}), ...(volatile ? { volatile } : {}), ...(shared ? { shared } : {}),
  }
}

/** 世界書的開關與長短（預設資料的 tasks.<鍵>.lore、提示詞組的 tasks.<鍵>.lore 都這樣讀）：{ on?: boolean, form?: 'full' | 'brief' }；兩個都沒有回 undefined。 */
export function taskLoreSwitch(v: unknown): { on?: boolean; form?: 'full' | 'brief' } | undefined {
  if (!isRecord(v)) return undefined
  const out: { on?: boolean; form?: 'full' | 'brief' } = {}
  if (typeof v.on === 'boolean') out.on = v.on
  if (v.form === 'full' || v.form === 'brief') out.form = v.form
  return Object.keys(out).length > 0 ? out : undefined
}

/**
 * 把預設資料（engine/data/prompts 的 PROMPT_DEFAULTS；GameOptions.promptDefaults）清成 PromptDefaults。沒給（undefined、null）就是 EMPTY_PROMPT_DEFAULTS。
 * tasks 收陣列（每一筆有 task 鍵；資料一個任務一個檔）或物件（鍵是任務）；styles 收陣列。型別不對的欄位丟掉、不丟錯；H5 不收。
 * 不檢查文字的內容（不做詞表檢查）。
 */
export function sanitizePromptDefaults(raw: unknown): PromptDefaults {
  if (!isRecord(raw)) return { ...EMPTY_PROMPT_DEFAULTS, clean: EMPTY_PROMPT_DEFAULTS.clean.map((t) => ({ ...t })) }
  const tasks: Record<string, TaskDefaults> = {}
  const list = Array.isArray(raw.tasks) ? raw.tasks.map((t) => [isRecord(t) ? t.task : undefined, t] as const) : isRecord(raw.tasks) ? Object.entries(raw.tasks) : []
  for (const [key, t] of list) {
    if (typeof key !== 'string' || !PROMPT_ID_PATTERN.test(key)) continue
    const d = taskDefaults(t)
    if (d) tasks[key] = d
  }
  const styles: PromptStyle[] = []
  for (const s of Array.isArray(raw.styles) ? raw.styles : []) {
    const st = style(s, true)
    if (st && !styles.some((x) => x.id === st.id)) styles.push(st)
  }
  return {
    version: typeof raw.version === 'string' && PROMPT_VERSION_PATTERN.test(raw.version) ? raw.version : EMPTY_PROMPT_DEFAULTS.version,
    hard: hardMap(raw.hard), limits: textMap(raw.limits), shared: textMap(raw.shared), vars: textMap(raw.vars), tasks, styles,
    clean: cleanTags(raw.clean) ?? DEFAULT_CLEAN_TAGS.map((t) => ({ ...t })),
  }
}

// ---------------------------------------------------------------------------------------------
// 提示詞組

/** 段落的差異（13.3 節的 rules.diff）：at 是段落 id，replace 是換上去的整段。 */
export interface RulesDiff {
  at: string
  replace: string
}

export interface PromptsetTask {
  rules: { diff: RulesDiff[] }
  /** 前段自訂（這個任務的 <instructions>）；沒寫用預設的 */
  pre?: string
  /** 後段自訂（這個任務的 <notes>）；沒寫用預設的 */
  post?: string
  /** 注入配方的調整：{ <種類>: { count?, off?, chars?, each?, fields? } }（recipe.ts 的 sanitizeRecipeTune；dev/adr/0027 第六節；M7-context-core）。原樣保留，組裝時才清 */
  recipe?: unknown
  /** 自動重試次數（0～5）：原樣保留，設定頁把它寫進 AiSettings（**暫定**；M7-ai-routing） */
  retries?: number
  /**
   * 這個任務的世界書設定（13.2 的 lore）：格式由 M7-lore 定，原樣轉交 ai.lore 掛點。外殼另外讀其中的 on（開關）與 form（full、brief），
   * 蓋過預設資料（M7-context-core；promptset.ts 的 taskLoreSwitch）
   */
  lore?: unknown
}

export interface Promptset {
  format: typeof PROMPTSET_FORMAT
  version: typeof PROMPTSET_VERSION
  name: string
  /** 照哪一版的預設改的（`defaults@0.1.0`）；三方比較用 */
  basedOn?: string
  /** 硬規則的開關：沒寫的當開著；沒有 H5 這一格 */
  hard: Partial<Record<SwitchableHardId, boolean>>
  /** 每個任務的修改（鍵是任務的 id，或 `text:<槽>`、`intent:<id>`） */
  tasks: Record<string, PromptsetTask>
  /** 文風：寫了 id 對到預設的，蓋過那一種的開關（與寫了的欄位）；新的要有 text。照這裡的順序排，沒寫到的預設接在後面 */
  styles: Array<Partial<PromptStyle> & { id: string }>
  custom: PromptCustom[]
  /** 共用區塊的覆寫（city……） */
  shared: Record<string, string>
  /** 變數的覆寫（city、currency、language） */
  vars: Record<string, string>
  /** 正文正則（內建的兩條也在這裡出現時只看 on） */
  regex: RegexRule[]
  /** 輸出清理的標籤；沒寫用預設的 */
  clean?: CleanTag[]
  /** 世界書的覆寫與新增（M7-lore 的格式，原樣保留、原樣轉交） */
  lore?: unknown
  /** 生圖那一塊（shell/image/prompts.ts 的 ImagePrompts；GameImages 讀） */
  image?: unknown
  /** 匯入的 SillyTavern 預設（M7-st-import 的 StBlock 加 on；M7-st-chat 讀）。on 是 true 時寫正文的內建文風自動停用 */
  imported?: unknown
  /** 模型與路由（M7-ai-routing 的格式；原樣保留，設定頁讀） */
  routing?: unknown
  keys: null
}

export interface SanitizedPromptset {
  set: Promptset
  /** 清理時丟掉了什麼（給 AI 工坊提醒；不擋） */
  notes: string[]
}

const clone = <T>(v: T): T => (v === undefined ? v : JSON.parse(JSON.stringify(v)) as T)

/** 空的提示詞組（全部照預設）。 */
export function blankPromptset(name = '預設', basedOn?: string): Promptset {
  return { format: PROMPTSET_FORMAT, version: PROMPTSET_VERSION, name, ...(basedOn ? { basedOn } : {}), hard: {}, tasks: {}, styles: [], custom: [], shared: {}, vars: {}, regex: [], keys: null }
}

function regexRule(v: unknown, at: string, notes: string[]): RegexRule | undefined {
  if (!isRecord(v) || typeof v.id !== 'string' || !v.id) return void notes.push(`${at}：正則要有 id`)
  const builtin = v.builtin === 'think' || v.builtin === 'net' ? v.builtin : undefined
  if (!builtin && (typeof v.find !== 'string' || v.find === '' || v.find.length > 4000)) return void notes.push(`${at}：find 要是 1～4000 字的正規式`)
  const places = strings(v.places).filter((p): p is 'input' | 'output' => p === 'input' || p === 'output')
  const scope = v.scope === 'prompt' || v.scope === 'display' || v.scope === 'store' ? v.scope : undefined
  const num = (x: unknown) => (typeof x === 'number' && Number.isInteger(x) && x >= 0 ? x : undefined)
  const r: RegexRule = { id: v.id, find: typeof v.find === 'string' ? v.find : '', replace: typeof v.replace === 'string' ? v.replace : '', on: v.on !== false }
  if (typeof v.name === 'string') r.name = v.name
  if (typeof v.flags === 'string' && /^[gimsuy]*$/.test(v.flags)) r.flags = v.flags
  if (builtin) r.builtin = builtin
  if (places.length) r.places = places
  if (scope) r.scope = scope
  const tasks = strings(v.tasks)
  if (tasks.length) r.tasks = tasks
  if (num(v.minDepth) !== undefined) r.minDepth = num(v.minDepth)
  if (num(v.maxDepth) !== undefined) r.maxDepth = num(v.maxDepth)
  const trim = strings(v.trimStrings)
  if (trim.length) r.trimStrings = trim
  if (num(v.substituteRegex) !== undefined) r.substituteRegex = num(v.substituteRegex)
  if (typeof v.from === 'string') r.from = v.from
  if (typeof v.note === 'string') r.note = v.note
  return r
}

/**
 * 清一份提示詞組（匯入、從瀏覽器讀回來、AI 工坊存檔時都走這裡）。**只清結構、不攔內容**：
 * 型別不對的欄位丟掉並記一條 note；`hard.H5` 不收（H5 沒有開關）；段落差異的 at 是 hard 開頭的不收（硬規則的文字只能開關，不能改寫）。
 * 不認得的任務與段落 id 照收（任務可能之後才註冊；組裝時對不到就不用，AI 工坊的檢查會提醒）。`keys` 一律是 null。
 */
export function sanitizePromptset(raw: unknown): SanitizedPromptset {
  const notes: string[] = []
  const r = isRecord(raw) ? raw : {}
  if (!isRecord(raw)) notes.push('(root)：不是一個物件，當成空的提示詞組')
  else if (raw.format !== PROMPTSET_FORMAT) notes.push(`format：不是 ${PROMPTSET_FORMAT}，照提示詞組讀讀看`)
  const set = blankPromptset(typeof r.name === 'string' && r.name.trim() ? r.name.trim().slice(0, 80) : '未命名')
  if (typeof r.basedOn === 'string' && r.basedOn) set.basedOn = r.basedOn
  if (isRecord(r.hard)) {
    for (const [k, v] of Object.entries(r.hard)) {
      if (k === 'H5') notes.push('hard.H5：H5 沒有開關（引擎固定），這一格不收')
      else if (!(SWITCHABLE_HARD as readonly string[]).includes(k)) notes.push(`hard.${k}：沒有這一條硬規則`)
      else if (typeof v !== 'boolean') notes.push(`hard.${k}：要是 true 或 false`)
      else set.hard[k as SwitchableHardId] = v
    }
  }
  // 整個欄位的型別不對、某一格寫了卻收不下的，都丟掉並記一條（S3-3）：不讓玩家以為讀進來了
  const tooBad = `要是文字（最多 ${PROMPT_TEXT_MAX} 字），丟掉了`
  const given = (v: unknown): boolean => v !== undefined && v !== null
  if (given(r.tasks) && !isRecord(r.tasks)) notes.push('tasks：要是一個物件，丟掉了')
  for (const key of ['styles', 'custom', 'regex'] as const) if (given(r[key]) && !Array.isArray(r[key])) notes.push(`${key}：要是一串，丟掉了`)
  for (const key of ['shared', 'vars'] as const) {
    const v = r[key]
    if (!given(v)) continue
    if (!isRecord(v)) notes.push(`${key}：要是一個物件，丟掉了`)
    else for (const [k, x] of Object.entries(v)) if (text(x) === undefined) notes.push(`${key}.${k}：${tooBad}`)
  }
  if (isRecord(r.tasks)) {
    for (const [key, t] of Object.entries(r.tasks)) {
      if (!PROMPT_ID_PATTERN.test(key) || !isRecord(t)) { notes.push(`tasks.${key}：格式不對`); continue }
      const diff: RulesDiff[] = []
      const raws = isRecord(t.rules) && Array.isArray(t.rules.diff) ? t.rules.diff : []
      raws.forEach((d, i) => {
        const at = `tasks.${key}.rules.diff[${i}]`
        if (!isRecord(d) || typeof d.at !== 'string' || !PROMPT_ID_PATTERN.test(d.at)) return void notes.push(`${at}：要有段落 id（at）`)
        if (d.at === 'hard' || d.at.startsWith('hard.')) return void notes.push(`${at}：硬規則的文字不能改寫，只能在 hard 開關（${d.at}）`)
        const rep = text(d.replace)
        if (rep === undefined) return void notes.push(`${at}：replace 要是文字（最多 ${PROMPT_TEXT_MAX} 字）`)
        diff.push({ at: d.at, replace: rep })
      })
      const task: PromptsetTask = { rules: { diff } }
      const pre = text(t.pre), post = text(t.post)
      if (pre !== undefined) task.pre = pre
      if (post !== undefined) task.post = post
      if (given(t.pre) && pre === undefined) notes.push(`tasks.${key}.pre：${tooBad}`)
      if (given(t.post) && post === undefined) notes.push(`tasks.${key}.post：${tooBad}`)
      if (t.recipe !== undefined) task.recipe = clone(t.recipe)
      if (typeof t.retries === 'number' && Number.isInteger(t.retries) && t.retries >= 0 && t.retries <= 5) task.retries = t.retries
      else if (given(t.retries)) notes.push(`tasks.${key}.retries：要是 0 到 5 的整數，丟掉了`)
      if (t.lore !== undefined) task.lore = clone(t.lore)
      set.tasks[key] = task
    }
  }
  if (Array.isArray(r.styles)) {
    r.styles.forEach((s, i) => {
      if (!isRecord(s) || typeof s.id !== 'string' || !PROMPT_ID_PATTERN.test(s.id)) return void notes.push(`styles[${i}]：要有 id`)
      if (set.styles.some((x) => x.id === s.id)) return void notes.push(`styles[${i}]：id ${s.id} 重複`)
      const out: Partial<PromptStyle> & { id: string } = { id: s.id }
      if (typeof s.name === 'string') out.name = s.name
      const t = text(s.text)
      if (t !== undefined) out.text = t
      else if (given(s.text)) notes.push(`styles[${i}].text：${tooBad}`)
      if (typeof s.on === 'boolean') out.on = s.on
      if (Array.isArray(s.applies)) out.applies = strings(s.applies)
      if (typeof s.adult === 'boolean') out.adult = s.adult
      set.styles.push(out)
    })
  }
  if (Array.isArray(r.custom)) {
    r.custom.forEach((c, i) => {
      const at = `custom[${i}]`
      if (!isRecord(c) || typeof c.id !== 'string' || !PROMPT_ID_PATTERN.test(c.id)) return void notes.push(`${at}：要有 id`)
      const t = text(c.text)
      if (t === undefined) return void notes.push(`${at}：text 要是文字（最多 ${PROMPT_TEXT_MAX} 字）`)
      set.custom.push({
        id: c.id, name: typeof c.name === 'string' && c.name.trim() ? c.name.trim() : c.id, text: t, on: c.on !== false,
        tasks: strings(c.tasks), position: c.position === 'end' ? 'end' : 'system', ...(c.adult === true ? { adult: true } : {}),
      })
    })
  }
  set.shared = textMap(r.shared)
  set.vars = textMap(r.vars)
  if (Array.isArray(r.regex)) r.regex.forEach((x, i) => { const rule = regexRule(x, `regex[${i}]`, notes); if (rule) set.regex.push(rule) })
  const clean = r.clean === undefined ? undefined : cleanTags(r.clean)
  if (r.clean !== undefined && !clean) notes.push('clean：格式不對，用預設的清單')
  if (clean) set.clean = clean
  for (const k of ['lore', 'image', 'imported', 'routing'] as const) if (r[k] !== undefined) set[k] = clone(r[k])
  return { set, notes }
}

/**
 * 匯出一組（PROMPTS 2.6 節、13.3 節）：深拷貝、`keys` 是 null，routing 裡任何深度的 apiKey、baseUrl、headers 鍵拿掉（匯出不帶金鑰與私人網址）。
 */
export function exportPromptset(set: Promptset): Promptset {
  const out = clone(set)
  out.keys = null
  const scrub = (v: unknown): void => {
    if (Array.isArray(v)) v.forEach(scrub)
    else if (isRecord(v)) for (const k of Object.keys(v)) { if (k === 'apiKey' || k === 'baseUrl' || k === 'headers') delete v[k]; else scrub(v[k]) }
  }
  scrub(out.routing)
  return out
}

/** 這一組關掉的硬規則（AI 工坊的檢查「硬規則關掉了哪幾條」；照編號）。H5 永遠不在裡面。 */
export function hardOff(set: Promptset | null | undefined): SwitchableHardId[] {
  return SWITCHABLE_HARD.filter((h) => set?.hard[h as SwitchableHardId] === false) as SwitchableHardId[]
}

/** 這一條硬規則開不開：H5 永遠開；其他看提示詞組，沒寫是開。 */
export const hardOn = (set: Promptset | null | undefined, h: HardId): boolean => h === 'H5' || set?.hard[h as SwitchableHardId] !== false
