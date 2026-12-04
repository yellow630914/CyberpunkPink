// L5 核心：提示詞的變數字典（PROMPTS 2.9 節；dev/adr/0024 D4；dev/work/M7-core-prompts.md）。
//
// 提示詞（任務規則的各段、文風、自訂、共用區塊）裡的 `{{名字}}` 送出前換成現在的值。這張登錄表放「從遊戲狀態算得出來」的變數：
// 外殼內建幾個（主角的名字、日期、時刻、時段、所在的區與街區），功能可以用 k.prompts.vars.define 加自己的（例：沉溺的分段）。
// 不在這裡的兩類由外殼組裝時給：提示詞組與預設決定的（{{city}}、{{currency}}、{{language}}、{{hard_rules}}、{{limits}}、{{style}}），
// 與任務自己這一次的（sink 的可選種類這種，TaskPrompt.vars）。字典裡沒有的變數送出時換成空字串（PROMPTS 2.10 節）。
// value 是純函式：只讀狀態、不改狀態、不丟錯（丟錯時外殼當成空字串）。

import type { GameState } from '../types'
import type { Probe } from '../state/probe'

/** 變數的名字：小寫英文開頭，小寫英數與底線，最多 40 字。 */
export const PROMPT_VAR_PATTERN = /^[a-z][a-z0-9_]{0,39}$/

export interface PromptVarDef {
  id: string
  owner: string
  /** 意思（變數字典那一頁的「意思」欄） */
  name: string
  /** 例（變數字典那一頁的「例」欄） */
  example?: string
  /** 每一份請求都可能不同（時間、地點）：寫在前段時 AI 工坊的檢查提醒「會讓快取失效」（PROMPTS 3.4 節） */
  volatile?: boolean
  /** 現在的值。純函式：只讀狀態 */
  value(state: GameState): string
}

export class PromptVarRegistry {
  private defs = new Map<string, PromptVarDef>()

  constructor(private probe: Probe) {}

  /** 登記一個變數。名字不合 PROMPT_VAR_PATTERN、重複、沒有 value 都丟錯。 */
  define(def: PromptVarDef): void {
    if (typeof def.id !== 'string' || !PROMPT_VAR_PATTERN.test(def.id)) throw new Error(`提示詞變數的名字不合格：${String(def.id)}（小寫英文開頭，小寫英數與底線）`)
    const old = this.defs.get(def.id)
    if (old) throw new Error(`提示詞變數重複登記：${def.id}（已經由 ${old.owner} 登記）`)
    if (typeof def.value !== 'function') throw new Error(`提示詞變數 ${def.id}：要有 value（純函式）`)
    this.defs.set(def.id, def)
    this.probe.emit('core/action/promptVars', 'registry.register', { registry: 'prompts.vars', id: def.id, owner: def.owner })
  }

  get(id: string): PromptVarDef | undefined {
    return this.defs.get(id)
  }

  list(): PromptVarDef[] {
    return [...this.defs.values()]
  }

  /** 每一個變數現在的值。value 丟錯或回的不是字串時是空字串（不擋請求）。 */
  values(state: GameState): Record<string, string> {
    const out: Record<string, string> = {}
    for (const d of this.defs.values()) {
      let v: unknown
      try {
        v = d.value(state)
      } catch {
        v = ''
      }
      out[d.id] = typeof v === 'string' ? v : ''
    }
    return out
  }
}
