// studio/prompts：AI 工坊的純函式拿到的「環境」（M7-studio-prompts；dev/work/M7-studio-prompts.md）。
// 預設資料、舊版預設、已註冊的任務（段落 id 與任務自己的變數）、文字槽與判讀的 id、變數字典。全部是唯讀的快照：用 promptsCtx(game) 取，
// 比較與檢查的函式只收這個物件與提示詞組（不收 Game），所以測試可以自己湊一份。studio 只 import core 與 shell。

import type { DescriberInfo, Game, PromptDefaults, PromptVarRow, TaskGroup, TaskSize } from '../../shell'
import { TASK_GROUPS, TASK_GROUP_NAMES } from '../../shell'
import { isRecord } from '../../core'

/** 樹的分組：任務宣告的（TASK_GROUPS）或 other（沒寫分組的）。 */
export type PromptGroup = TaskGroup | 'other'

/** 一個已註冊的任務（TaskDef.prompt 宣告的）：段落 id 與它自己給的變數。 */
export interface PromptTaskInfo {
  id: string
  /** 中文名（TaskDef.name；沒寫是 id） */
  name: string
  /** 樹的分組（TaskDef.group；沒寫是 other） */
  group: PromptGroup
  /** 模型大小（TaskDef.size；PROMPTS 2.13 的「小任務一鍵指到便宜的來源」挑 S 的；M7-engine-followups-2 第 9 項） */
  size: TaskSize
  /** 規則的段落 id，照送出的順序（不含 $hard、$style 槽位） */
  sections: string[]
  /** 任務自己給的變數 id（TaskPromptSpec.vars） */
  vars: string[]
  /** 寫正文（TaskPromptSpec.prose）：世界書的「全文／短版」沒寫時寫正文的是全文（taskLoreOf 的 o.prose；M7-engine-followups-6，CU3） */
  prose: boolean
}

export interface PromptsCtx {
  /** 現在這一版的預設（Game.prompts.defaults） */
  defaults: PromptDefaults
  /** 某一版的預設（`0.1.0` 或 `defaults@0.1.0`）；找不到是 null（Game.prompts.defaultsAt） */
  defaultsAt(version: string): PromptDefaults | null
  /** 已註冊的任務（鍵是任務的 id）；還沒接畫面的（TaskDef.unlisted、PromptSectionSpec.unlisted）不在裡面 */
  tasks: ReadonlyMap<string, PromptTaskInfo>
  /** 文字槽的 id（k.texts） */
  textSlots: readonly string[]
  /** 判讀的 id（k.intents） */
  intents: readonly string[]
  /**
   * 每一個提示詞組的鍵（任務的 id、`text:<槽>`、`intent:<id>`）的名字與分組（M7-engine-followups 第 10 項）：任務照 TaskDef 的 name、group，
   * 文字槽與判讀照功能登記的 name（TextSlotDef.name、IntentDef.name），分組是 text、intent。照註冊的順序（任務在前）。
   */
  targets: ReadonlyMap<string, PromptTargetInfo>
  /** 變數字典（Game.prompts.vars；給 task 時任務自己的只列那一個） */
  vars(task?: string): PromptVarRow[]
  /** 登記了的描述欄位（Game.prompts.describers；M7-context-features）：檢查配方勾的欄位用；沒給（手湊的環境）就不查 */
  describers?: readonly Pick<DescriberInfo, 'kind' | 'fields'>[]
}

/** 一個提示詞組的鍵的名字與分組（樹、頁首、任務鏈的步驟、檢查的位置都用它）。 */
export interface PromptTargetInfo {
  /** 提示詞組的鍵：任務的 id、`text:<槽>`、`intent:<id>` */
  key: string
  /** 對到的任務 id（`text:x` 是 text） */
  task: string
  /** 中文名（沒寫是 id 的那一段） */
  name: string
  group: PromptGroup
  /** 分組的中文名（TASK_GROUP_NAMES） */
  groupName: string
  /** 誰註冊的（任務的 owner、槽與判讀的功能 id）；樹裡文字槽與判讀照它分 */
  owner: string
  /** 模型大小：對到的任務的 TaskDef.size（文字槽與判讀是通用任務 text、intent 的）；對不到任務（targetLabel 猜的）是 null */
  size: TaskSize | null
}

const groupOf = (g: unknown): PromptGroup => ((TASK_GROUPS as readonly unknown[]).includes(g) ? (g as TaskGroup) : 'other')

/** 從一局遊戲取環境。 */
export function promptsCtx(game: Game): PromptsCtx {
  const tasks = new Map<string, PromptTaskInfo>()
  const targets = new Map<string, PromptTargetInfo>()
  for (const id of game.tasks.ids()) {
    const def = game.tasks.get(id)
    if (def?.unlisted) continue // 還沒接畫面的任務不列（TaskDef.unlisted）
    const spec = def?.prompt
    const name = typeof def?.name === 'string' && def.name.trim() !== '' ? def.name : id
    const group = groupOf(def?.group)
    const size: TaskSize = def?.size ?? 'M'
    tasks.set(id, {
      id, name, group, size,
      sections: (spec?.sections ?? []).flatMap((s) => (typeof s === 'string' || s.unlisted ? [] : [s.id])),
      vars: Object.keys(isRecord(spec?.vars) ? spec!.vars : {}),
      prose: spec?.prose === true,
    })
    targets.set(id, { key: id, task: id, name, group, groupName: TASK_GROUP_NAMES[group], owner: def?.owner ?? '', size })
  }
  const slots = (head: 'text' | 'intent', list: ReadonlyArray<{ id: string; owner: string; name?: string }>): void => {
    for (const d of list) {
      const key = `${head}:${d.id}`
      targets.set(key, { key, task: head, name: typeof d.name === 'string' && d.name.trim() !== '' ? d.name : d.id, group: head, groupName: TASK_GROUP_NAMES[head], owner: d.owner, size: tasks.get(head)?.size ?? null })
    }
  }
  const texts = game.k.texts.list(), intents = game.k.intents.list()
  slots('text', texts)
  slots('intent', intents)
  return {
    defaults: game.prompts.defaults,
    defaultsAt: (v) => game.prompts.defaultsAt(v),
    tasks,
    textSlots: texts.map((d) => d.id),
    intents: intents.map((d) => d.id),
    targets,
    vars: (task) => game.prompts.vars(task),
    describers: game.prompts.describers(),
  }
}

/**
 * 一個鍵的名字與分組（M7-engine-followups 第 10 項）。ctx 沒有這個鍵（功能沒裝、寫錯）時名字是 id 的那一段：
 * 任務歸 other，`text:x` 歸 text，`intent:x` 歸 intent。
 */
export function targetLabel(ctx: Pick<PromptsCtx, 'targets'>, key: string): PromptTargetInfo {
  const hit = ctx.targets.get(key)
  if (hit) return hit
  const i = key.indexOf(':')
  const head = i < 0 ? key : key.slice(0, i), rest = i < 0 ? key : key.slice(i + 1)
  const group: PromptGroup = i >= 0 && (head === 'text' || head === 'intent') ? head : 'other'
  return { key, task: head, name: rest, group, groupName: TASK_GROUP_NAMES[group], owner: '', size: null }
}

/** 樹的一組。 */
export interface PromptTreeGroup {
  group: PromptGroup
  /** 分組的中文名 */
  name: string
  /** 這一組的鍵（任務照註冊的順序；文字槽與判讀照功能分、同一個功能照登記的順序） */
  keys: string[]
}

/**
 * AI 工坊左邊的樹（PROMPTS 2.2、2.3）：任務照 TASK_GROUPS 的順序分組，沒寫分組的放最後的「其他」；
 * 通用的 text、intent 兩個任務本身不列，由底下的槽與判讀代表（沒有註冊那個通用任務時，槽與判讀也不列）。空的組不列。
 */
export function promptTree(ctx: Pick<PromptsCtx, 'targets'>): PromptTreeGroup[] {
  const order: PromptGroup[] = [...TASK_GROUPS, 'other']
  const buckets = new Map<PromptGroup, PromptTargetInfo[]>(order.map((g) => [g, []]))
  const generic = new Set<string>(['text', 'intent'].filter((t) => ctx.targets.has(t)))
  for (const t of ctx.targets.values()) {
    if (t.key === 'text' || t.key === 'intent') continue
    if (t.key !== t.task && !generic.has(t.task)) continue
    buckets.get(t.group)!.push(t)
  }
  const out: PromptTreeGroup[] = []
  for (const g of order) {
    let list = buckets.get(g)!
    if (g === 'text' || g === 'intent') {
      const owners = [...new Set(list.map((t) => t.owner))]
      list = owners.flatMap((o) => list.filter((t) => t.owner === o))
    }
    if (list.length > 0) out.push({ group: g, name: TASK_GROUP_NAMES[g], keys: list.map((t) => t.key) })
  }
  return out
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
