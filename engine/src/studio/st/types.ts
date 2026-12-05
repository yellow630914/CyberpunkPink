// SillyTavern 匯入的格式（M7-st-import；PROMPTS 2.6、6.8、第 9 節、13.3；dev/adr/0024 D7）。
// 匯入只轉換、不執行：結果裡只有提示詞條目、取樣設定、正則（RegexRule）、輸出清理的標籤（CleanTag）、世界書條目（lore_entry）與報告。
// 腳本與擴充設定的原文（含網址）一律不進結果：報告只有鍵名與個數。

import type { CleanTag, RegexRule } from '../../shell'

/** 匯入的輸入：檔名與原始文字（解析在這裡做）。at 是匯入時間（呼叫的人傳；匯入不讀時鐘）。 */
export interface StImportInput {
  file: string
  text: string
  at?: string
}

/** 認得的檔案：chat completion 的預設、舊的三鍵預設（main_prompt／nsfw_prompt／jailbreak_prompt）、酒館的世界書。 */
export type StFileKind = 'preset' | 'legacy' | 'worldbook'

export type StRole = 'system' | 'user' | 'assistant'

/** 條目的位置：聊天紀錄之前（front）、之後（late）、深度注入（從對話紀錄尾端往前數）。 */
export type StPlace = 'front' | 'late' | { depth: number }

export interface StEntry {
  /** 原本的 identifier（重複的加 `#2`、`#3`） */
  id: string
  name: string
  role: StRole
  /** 巨集照原文保留，送出時才算（M7-st-chat）；SPreset 的標記已經拿掉 */
  text: string
  /** 玩家在工坊改過字之後才有：匯入時的原文（第一次改時記下；改回一樣就拿掉）。寫正文只讀 text，不讀它 */
  orig?: string
  on: boolean
  place: StPlace
  /** 由遊戲提供的槽位（chatHistory、worldInfoBefore……）：text 是空的 */
  marker?: string
  /** SPreset 的 menu（exclusive: false，可複選）與 radio（exclusive: true，同組只能開一個） */
  group?: { name: string; exclusive: boolean }
}

export type StEffort = 'low' | 'medium' | 'high' | 'xhigh' | 'max'

/** 取樣與請求設定：只套在寫正文（PROMPTS 2.6）。 */
export interface StSampling {
  temperature?: number
  top_p?: number
  top_k?: number
  frequency_penalty?: number
  presence_penalty?: number
  /** openai_max_tokens，夾在 1～128000 */
  max_tokens?: number
  effort?: StEffort
}

/** 放進提示詞組的「匯入」區塊（Promptset.imported ＝ StBlock 加 on）。 */
export interface StBlock {
  /** 預設的檔名（去掉副檔名） */
  name: string
  /** 用的是哪一組 prompt_order（character_id）；沒有 prompt_order 時沒有這一欄 */
  orderOf?: number | string
  entries: StEntry[]
  sampling: StSampling
  /** 預填：最後一條開著的條目是 assistant，或 assistant_prefill 有字（送出時怎麼改寫是 M7-st-chat 的事） */
  prefill?: { text: string }
  squashSystem?: boolean
  /** 匯入時間（StImportInput.at 原樣） */
  importedAt?: string
}

/** 報告的一項。what 是類別；name 是條目、鍵或標籤的名字（不引用內容、不寫網址）；why 一定有。 */
export interface StItem {
  what: StWhat
  name?: string
  why: string
  size?: number
}

export type StWhat =
  | 'file' | 'entry' | 'order' | 'marker' | 'prefill' | 'group' | 'spreset' | 'macro' | 'regex'
  | 'sampling' | 'setting' | 'script' | 'extension' | 'tag' | 'lore'

export interface StReport {
  /** 照原樣 */
  kept: StItem[]
  /** 改用遊戲的做法 */
  adapted: StItem[]
  /** 略過 */
  skipped: StItem[]
  warnings: StItem[]
  /** 驗收用的計數（ST_COUNT_KEYS 一定有；另有 macro.<名字>、spreset.<種類>） */
  counts: Record<string, number>
}

/** 世界書條目（lore_entry 的格式：features/lore/model.ts、engine/data/schemas/lore_entry.json）。 */
export interface StLoreEntry {
  id: string
  name: string
  uid: number
  comment?: string
  key: string[]
  keysecondary?: string[]
  content: string
  order: number
  constant: boolean
  disable: boolean
  extensions: { cpp: { mode: 'constant' | 'keyword' | 'off'; adult: boolean } }
}

export interface StImportResult {
  /** false：整份不是能認得的檔（報告的 skipped 寫原因），其餘欄位是空的 */
  ok: boolean
  kind?: StFileKind
  block?: StBlock
  /** 放進提示詞組的正則區（PROMPTS 6.8）；from 都是 'SillyTavern' */
  regex: RegexRule[]
  /** 建議加進輸出清理的標籤 */
  cleanTags: CleanTag[]
  /** 世界書的檔才有：lore_entry（放進 Promptset.lore.added） */
  lore: StLoreEntry[]
  report: StReport
}

/** 上限（PROMPTS 2.6「支援的格式與上限」）。 */
export const ST_LIMITS = {
  /** 整份的位元組（UTF-8） */
  fileBytes: 8 * 1024 * 1024,
  /** JSON 巢狀 */
  depth: 64,
  /** 條目 */
  prompts: 1000,
  /** 正則 */
  regex: 200,
  /** 世界書的條目 */
  lore: 1000,
  /** 單條的字數 */
  entryChars: 32_000,
  /** 開著的條目合計超過這個字數時警告 */
  enabledChars: 40_000,
  /** max_tokens 的範圍 */
  maxTokens: [1, 128_000] as const,
} as const

/** 正則與世界書條目的 from／id 前綴。 */
export const ST_FROM = 'SillyTavern'

/** counts 一定有的鍵（沒有的是 0）。 */
export const ST_COUNT_KEYS = [
  'prompts', 'order', 'enabled', 'markers', 'notInOrder', 'late', 'depth', 'tooBig', 'emptied', 'radioOff',
  'regex', 'regexOff', 'regexHtml', 'regexBad', 'regexSlow', 'scripts', 'spresetMarks', 'radioGroups', 'unknownMacro',
  'lore', 'truncated',
] as const
