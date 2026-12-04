// studio/prompts：AI 工坊的純函式拿到的「環境」（M7-studio-prompts；dev/work/M7-studio-prompts.md）。
// 預設資料、舊版預設、已註冊的任務（段落 id 與任務自己的變數）、文字槽與判讀的 id、變數字典。全部是唯讀的快照：用 promptsCtx(game) 取，
// 比較與檢查的函式只收這個物件與提示詞組（不收 Game），所以測試可以自己湊一份。studio 只 import core 與 shell。

import type { Game, PromptDefaults, PromptVarRow } from '../../shell'
import { isRecord } from '../../core'

/** 一個已註冊的任務（TaskDef.prompt 宣告的）：段落 id 與它自己給的變數。 */
export interface PromptTaskInfo {
  id: string
  /** 規則的段落 id，照送出的順序（不含 $hard、$style 槽位） */
  sections: string[]
  /** 任務自己給的變數 id（TaskPromptSpec.vars） */
  vars: string[]
}

export interface PromptsCtx {
  /** 現在這一版的預設（Game.prompts.defaults） */
  defaults: PromptDefaults
  /** 某一版的預設（`0.1.0` 或 `defaults@0.1.0`）；找不到是 null（Game.prompts.defaultsAt） */
  defaultsAt(version: string): PromptDefaults | null
  /** 已註冊的任務（鍵是任務的 id） */
  tasks: ReadonlyMap<string, PromptTaskInfo>
  /** 文字槽的 id（k.texts） */
  textSlots: readonly string[]
  /** 判讀的 id（k.intents） */
  intents: readonly string[]
  /** 變數字典（Game.prompts.vars；給 task 時任務自己的只列那一個） */
  vars(task?: string): PromptVarRow[]
}

/** 從一局遊戲取環境。 */
export function promptsCtx(game: Game): PromptsCtx {
  const tasks = new Map<string, PromptTaskInfo>()
  for (const id of game.tasks.ids()) {
    const spec = game.tasks.get(id)?.prompt
    tasks.set(id, {
      id,
      sections: (spec?.sections ?? []).flatMap((s) => (typeof s === 'string' ? [] : [s.id])),
      vars: Object.keys(isRecord(spec?.vars) ? spec!.vars : {}),
    })
  }
  return {
    defaults: game.prompts.defaults,
    defaultsAt: (v) => game.prompts.defaultsAt(v),
    tasks,
    textSlots: game.k.texts.list().map((d) => d.id),
    intents: game.k.intents.list().map((d) => d.id),
    vars: (task) => game.prompts.vars(task),
  }
}

/** 提示詞組裡的鍵（任務的 id，或 `text:<槽>`、`intent:<id>`）對到的任務 id。 */
export const taskIdOf = (key: string): string => {
  const i = key.indexOf(':')
  return i < 0 ? key : key.slice(0, i)
}

/** 這個鍵是不是一個存在的目標：已註冊的任務、或存在的文字槽、判讀。 */
export function hasTarget(ctx: Pick<PromptsCtx, 'tasks' | 'textSlots' | 'intents'>, key: string): boolean {
  const i = key.indexOf(':')
  if (i < 0) return ctx.tasks.has(key)
  const head = key.slice(0, i), rest = key.slice(i + 1)
  if (head === 'text') return ctx.tasks.has('text') && ctx.textSlots.includes(rest)
  if (head === 'intent') return ctx.tasks.has('intent') && ctx.intents.includes(rest)
  return false
}
