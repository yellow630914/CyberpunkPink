// studio/prompts：變數字典（PROMPTS 2.9、2.10；dev/work/M7-core-prompts.md「第 23 張」）。
// game.prompts.vars(task?) 的每一列加上現在的值（照預覽組出來的最後的值），以及提示詞組裡寫了、字典裡沒有的變數。純函式。

import type { PromptVarRow, Promptset } from '../../shell'
import { unknownVars } from '../../shell'
import type { PromptsCtx } from './ctx'
import { taskIdOf } from './ctx'
import { promptTexts } from './texts'
import type { PromptText } from './texts'

/** 字典外的一個變數（在哪一段、哪個任務用了它）。 */
export interface OutsideVar {
  /** 變數的名字（不含 {{ }}） */
  id: string
  path: string
  task?: string
  section?: string
  message: string
}

export interface PromptVarsView {
  /** 字典的每一列（登錄表的、組裝給的、任務自己給的）；值照 values（預覽組出來的）或登錄表現在的值 */
  rows: PromptVarRow[]
  /** 給了 task 時，那個任務看得到的全部名字；沒給是全部 */
  ids: string[]
  /** 提示詞組裡寫了、字典裡沒有的變數（送出時換成空字串；PROMPTS 2.10：錯誤） */
  outside: OutsideVar[]
}

/** 一段文字能用的變數：每個人都有的，加上它對應的任務自己給的。 */
export function knownVarsFor(ctx: Pick<PromptsCtx, 'vars'>, scope: readonly string[] | null): Set<string> {
  const known = new Set(ctx.vars().filter((r) => !r.owner.startsWith('task:')).map((r) => r.id))
  for (const key of scope ?? []) for (const r of ctx.vars(taskIdOf(key))) known.add(r.id)
  return known
}

/** 一段文字裡字典外的變數（已經照這段文字的範圍算過）。 */
export function outsideVarsOf(ctx: Pick<PromptsCtx, 'vars'>, t: PromptText): OutsideVar[] {
  return unknownVars(t.text, knownVarsFor(ctx, t.scope)).map((id): OutsideVar => ({
    id, path: t.path, ...(t.task !== undefined ? { task: t.task } : {}), ...(t.section !== undefined ? { section: t.section } : {}),
    message: `「{{${id}}}」不在變數字典裡，送出時會換成空字串。`,
  }))
}

/**
 * 變數字典頁：ctx.vars(task) 加上現在的值。values 是預覽組出來的變數（PromptPreview.composed.vars；有 hard_rules、limits、style 這些每一份請求才算得出來的），
 * 沒給就用登錄表現在的值。set 是要查字典外變數的提示詞組（沒給就不查）。
 */
export function promptVarsView(ctx: Pick<PromptsCtx, 'vars'>, o: { task?: string; values?: Readonly<Record<string, string>>; set?: Promptset | null } = {}): PromptVarsView {
  const rows = ctx.vars(o.task === undefined ? undefined : taskIdOf(o.task)).map((r): PromptVarRow => (o.values && r.id in o.values ? { ...r, value: o.values[r.id]! } : r))
  const outside = o.set ? promptTexts(o.set).flatMap((t) => outsideVarsOf(ctx, t)) : []
  return { rows, ids: rows.map((r) => r.id), outside }
}
