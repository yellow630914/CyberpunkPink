// studio/prompts：任務頁的「世界書的範圍」（M7-engine-followups-2 第 10 項；PROMPTS 2.3、9.3、9.6、13.2）。
// 讀 Promptset.tasks[鍵].lore（on、form、modes、match、maxChars；on 與 form 沒寫時看預設資料，M7-context-features），和組裝（shell/ai/compose.ts）同一套：這個鍵自己沒寫時，文字槽與判讀（`text:<槽>`、`intent:<id>`）
// 退回通用任務（text、intent）的那一份，整份取用、不逐欄合併；每一欄的讀法和世界書的功能（features/lore 的 readTaskLore）相同。
// 純函式，不碰 Game。寫回由介面照同一個形狀寫（tasks[鍵].lore = { on?, form?, modes?, match?, maxChars? }）。

import type { LoreMode } from '../../core'
import { isRecord } from '../../core'
import { LORE_BUDGET } from '../../shell'
import { taskIdOf } from './ctx'

/** 一個任務能收的方式（停用 off 是條目自己的狀態，不是一種收法），照畫面的順序。 */
export const TASK_LORE_MODES = ['constant', 'keyword', 'district', 'layer'] as const satisfies readonly LoreMode[]
export type TaskLoreMode = (typeof TASK_LORE_MODES)[number]

/** 注入方式的中文名（PROMPTS 9.3 的表）。 */
export const LORE_MODE_NAMES: Readonly<Record<LoreMode, string>> = { constant: '常駐', keyword: '關鍵字', district: '依區', layer: '依層', off: '停用' }

/** 一個鍵的世界書範圍（任務頁的那一塊照它畫）。 */
export interface TaskLoreView {
  /** 提示詞組的鍵（任務的 id、`text:<槽>`、`intent:<id>`） */
  key: string
  /** 生效的設定寫在哪一個鍵：這個鍵自己，或退回的通用任務（text、intent）；都沒寫是 null（全部照預設） */
  from: string | null
  /** 收哪幾種方式（照 TASK_LORE_MODES 的順序）。沒寫是全部；寫了空的是一種都不收（每一條都是 idle） */
  modes: TaskLoreMode[]
  /** modes 有沒有寫（false：沒寫，等於全部） */
  modesSet: boolean
  /** 比對哪些欄位（任務頁的提示；照原樣，比對的文字由外殼組） */
  match: string[]
  /** 寫的合計上限（字）；沒寫是 null */
  maxChars: number | null
  /** 實際的合計上限：預設的 6,000 和寫的取較小的（PROMPTS 9.6） */
  budget: number
  /** 預設的合計上限（LORE_BUDGET，6,000） */
  defaultBudget: number
  /** 這個任務的世界書開不開（M7-context-features；PROMPTS 9.3 節）：提示詞組 → 預設資料 → 都沒寫是關 */
  on: boolean
  /** on 是寫在哪裡：提示詞組、預設資料，或都沒寫（沒寫就是關） */
  onFrom: 'promptset' | 'defaults' | null
  /** 送長版還是短版：提示詞組 → 預設資料 → 寫正文的任務（prose）是 full、其他是 brief */
  form: 'full' | 'brief'
}

/** 讀 on 與 form 的來源（`{ on?, form? }`；和組裝的 taskLoreSwitch 同一個讀法）。 */
const switchOf = (raw: unknown): { on?: boolean; form?: 'full' | 'brief' } => {
  if (!isRecord(raw)) return {}
  return { ...(typeof raw.on === 'boolean' ? { on: raw.on } : {}), ...(raw.form === 'full' || raw.form === 'brief' ? { form: raw.form } : {}) }
}

/** 組裝會看的鍵，照順序：這個鍵、再來是它對到的任務（`text:x` 的 text）。 */
const keysOf = (key: string): string[] => {
  const task = taskIdOf(key)
  return task === key ? [key] : [key, task]
}

/**
 * 讀一個鍵的世界書範圍（set 是提示詞組；null、沒有 tasks、格式不對都當成沒寫）。
 * o.defaults 是預設資料（Game.prompts.defaults；沒給就只看提示詞組），on 與 form 沒寫時看它；o.prose 是這個任務寫不寫正文（form 都沒寫時 prose 是 full、其他是 brief）。
 */
export function taskLoreOf(set: unknown, key: string, o: { defaults?: unknown; prose?: boolean } = {}): TaskLoreView {
  const tasks = isRecord(set) && isRecord(set.tasks) ? set.tasks : {}
  let from: string | null = null
  let raw: unknown
  for (const k of keysOf(key)) {
    const t = tasks[k]
    if (isRecord(t) && t.lore !== undefined) { from = k; raw = t.lore; break }
  }
  const dtasks = isRecord(o.defaults) && isRecord(o.defaults.tasks) ? o.defaults.tasks : {}
  let draw: unknown
  for (const k of keysOf(key)) {
    const t = dtasks[k]
    if (isRecord(t) && t.lore !== undefined) { draw = t.lore; break }
  }
  const mine = switchOf(raw), base = switchOf(draw)
  const on = mine.on ?? base.on ?? false
  const onFrom = mine.on !== undefined ? 'promptset' : base.on !== undefined ? 'defaults' : null
  const form = mine.form ?? base.form ?? (o.prose === true ? 'full' : 'brief')
  const lore = isRecord(raw) ? raw : {}
  const modesSet = Array.isArray(lore.modes)
  const modes = modesSet ? TASK_LORE_MODES.filter((m) => (lore.modes as unknown[]).includes(m)) : [...TASK_LORE_MODES]
  const match = Array.isArray(lore.match) ? lore.match.filter((m): m is string => typeof m === 'string' && m.trim().length > 0) : []
  const maxChars = typeof lore.maxChars === 'number' && Number.isFinite(lore.maxChars) && lore.maxChars >= 0 ? Math.floor(lore.maxChars) : null
  return { key, from, modes, modesSet, match, maxChars, budget: Math.min(LORE_BUDGET, maxChars ?? LORE_BUDGET), defaultBudget: LORE_BUDGET, on, onFrom, form }
}
