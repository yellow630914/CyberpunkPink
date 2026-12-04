// L7 外殼：提示詞的變數（PROMPTS 2.9 節變數字典、2.10 節「變數存不存在」；dev/work/M7-core-prompts.md）。
//
// `{{名字}}` 送出前換成值，來源三層（後面的蓋前面的）：
// 1. 核心的登錄表 k.prompts.vars（從狀態算的；外殼在這裡登記內建的幾個，功能可以加）
// 2. 組裝給的（city、currency、language：預設資料 shared/vars.json，提示詞組的 vars 蓋過；hard_rules、limits、style：這一份請求組出來的）
// 3. 任務這一次給的（TaskPrompt.vars）
// 字典裡沒有的換成空字串（PROMPTS 2.10 節；AI 工坊的檢查用 unknownVars 標成錯誤）。只認 `{{` 小寫英數與底線 `}}`：
// 酒館的巨集（`{{user}}`、`{{random::a::b}}`、`{{// 註解}}`）不是這個寫法，原樣留著（M7-st-chat 自己處理）。

import type { GameState } from '../../core/types'
import type { Kernel } from '../../core/kernel'
import { segmentOf } from '../../core/util/time'
import { isRecord } from '../../core/util/sanitize'

/** `{{名字}}`：名字照 PROMPT_VAR_PATTERN（小寫英文開頭）。 */
export const VAR_RE = /\{\{([a-z][a-z0-9_]{0,39})\}\}/g

/** 組裝給的變數（不在登錄表裡；變數字典那一頁也列）。 */
export const COMPOSE_VARS: ReadonlyArray<{ id: string; name: string; example?: string }> = [
  { id: 'city', name: '城市的名字', example: '緋夜城' },
  { id: 'currency', name: '貨幣', example: '信用點' },
  { id: 'language', name: '輸出語言（PROMPTS 2.12 節）', example: '繁體中文' },
  { id: 'hard_rules', name: '硬規則的全文（開著的，H5 在最後）' },
  { id: 'limits', name: '內容界線（由內容篩選產生）' },
  { id: 'style', name: '開著的文風合成的一段' },
]

/** 沒有預設資料時 language 的值。 */
export const DEFAULT_LANGUAGE = '繁體中文'

/** 時段的名字（CORE_RULES 7.4 節）。 */
export const SLOT_NAME: Record<string, string> = { dawn: '清晨', morning: '上午', noon: '中午', afternoon: '下午', prime: '黃金時段', late: '深夜' }

/** 把 `{{名字}}` 換成值；沒有的換成空字串。 */
export function fillVars(text: string, values: Readonly<Record<string, string>>): string {
  return text.includes('{{') ? text.replace(VAR_RE, (_, id: string) => values[id] ?? '') : text
}

/** 文字裡用到的變數（照第一次出現的順序，不重複）。 */
export function varsIn(text: string): string[] {
  const out: string[] = []
  for (const m of text.matchAll(VAR_RE)) if (!out.includes(m[1]!)) out.push(m[1]!)
  return out
}

/** 文字裡用到、字典裡沒有的變數（AI 工坊的檢查；known 是字典裡的全部名字）。 */
export function unknownVars(text: string, known: Iterable<string>): string[] {
  const set = new Set(known)
  return varsIn(text).filter((v) => !set.has(v))
}

const nameOf = (k: Kernel, kind: string, id: unknown): string => {
  if (typeof id !== 'string' || !id) return ''
  const e = k.content.get(kind, id) as { name?: unknown } | undefined
  return typeof e?.name === 'string' && e.name ? e.name : id
}

/**
 * 外殼內建的變數（Game.useKernel 登記到 k.prompts.vars）：主角的名字、日期、時刻、時段、所在的區、街區、設施。
 * 其餘的（{{pronoun}}、{{pov}}、{{sink_stage}}、{{length}}）由管那一塊的功能或之後的工單登記（M7-core-prompts 的交接）。
 */
export function registerBuiltinVars(k: Kernel): void {
  const v = k.prompts.vars
  const loc = (s: GameState): Record<string, unknown> => (isRecord(s.location) ? s.location : {})
  v.define({ id: 'player', owner: 'shell', name: '主角的名字', example: '米拉', value: (s) => (s.pc && s.actors[s.pc]?.name) || '' })
  v.define({ id: 'date', owner: 'shell', name: '遊戲裡的日期', example: '第 41 天', volatile: true, value: (s) => (s.time ? `第 ${s.time.day} 天` : '') })
  v.define({
    id: 'time', owner: 'shell', name: '遊戲裡的時刻', example: '22:10', volatile: true,
    value: (s) => (s.time ? `${String(s.time.hour).padStart(2, '0')}:${String(s.time.minute).padStart(2, '0')}` : ''),
  })
  v.define({ id: 'slot', owner: 'shell', name: '遊戲裡的時段', example: '深夜', volatile: true, value: (s) => (s.time ? SLOT_NAME[segmentOf(s.time)] ?? '' : '') })
  v.define({ id: 'district', owner: 'shell', name: '主角所在的區', example: '四十二番街', volatile: true, value: (s) => nameOf(k, 'district', loc(s).district) })
  v.define({ id: 'block', owner: 'shell', name: '主角所在的街區', example: '井', volatile: true, value: (s) => nameOf(k, 'block', loc(s).block) })
  v.define({
    id: 'facility', owner: 'shell', name: '主角所在的設施', example: '過載夜店', volatile: true,
    value: (s) => {
      const { block, facility } = loc(s)
      if (typeof facility !== 'string' || !facility) return ''
      const b = typeof block === 'string' ? (k.content.get('block', block) as { facilities?: unknown } | undefined) : undefined
      const f = isRecord(b?.facilities) ? b!.facilities[facility] : undefined
      return isRecord(f) && typeof f.name === 'string' && f.name ? f.name : facility
    },
  })
}
