// L7 外殼：填表的 AI 任務（dev/adr/0027 第一節；dev/work/M7-ai-wiring.md；PROMPTS 5.7、5.8 節的 commission_gen、npc_act、flavor_roster、flavor_shop、npc_news）。
//
// 每一張表（k.forms 的一筆）註冊成一個自己的 AI 任務：id、中文名、分組、模型大小照表的宣告，所以 AI 工坊一張表一頁、設定頁每張表各自指來源與重試。
// 輸入：表的說明（規則的 role）、這一次的變動後段（功能的 input 給的各段，玩家自己寫的字原樣放進去，不篩選、不改寫）、<fields>（每一欄的種類與範圍）、<input>（表的 id）。
// 輸出：每一欄的值（只收 <fields> 有的欄）。驗證照 k.forms.check：格式與範圍（超過不截斷，算不過）、清單外的具名角色（功能給了 names 時）、功能自己的 refine；
// 不看字的內容、不比對詞表。重試照設定的次數；退路是功能宣告的 fallback（讀）或 null（填：不寫回）。

import type { DescRef } from '../../core/action/describe'
import type { GameState } from '../../core/types'
import type { Kernel } from '../../core/kernel'
import type { FormCtx, FormDef, FormFieldDef, FormFields, FormLeaf, FormOut } from '../../core/action/forms'
import { checkFormOut, formFieldsProblems } from '../../core/action/forms'
import { isRecord } from '../../core/util/sanitize'
import { PLAIN_NAMES } from '../../features/social'
import type { HardId } from './promptset'
import { HARD_ALL, HARD_IDS, hardList } from './promptset'
import type { TaskDef, TaskGroup, TaskRegistry } from './tasks'
import { TASK_GROUPS } from './tasks'
import { ruleSections } from './compose'
import { LANGUAGE_RULE } from './vars'
import { STRING_LIST, objectSchema } from './outputSchema'

/** 填表任務收到的輸入。state、ctx、roster 只拿來驗證，不放進請求。 */
export interface FormTaskInput {
  form: string
  fields: FormFields
  /** 功能的 input 給的變動後段 */
  sections: Array<[string, string]>
  /** 可以出現的名字（功能給了才比對） */
  names?: string[]
  /** 遊戲裡所有已知的名字（只拿來驗證） */
  roster?: string[]
  /** 這一次涉及的人（注入配方與場景層挑資料用） */
  who?: string[]
  /** 這一次講的地方與勢力（場景層的地點與勢力排在最前面；M7-context-core） */
  where?: DescRef[]
  factions?: string[]
  /** 驗證用：呼叫當下的狀態與情境（試跑的樣本沒有：只驗格式，不跑 refine） */
  state?: GameState
  ctx?: FormCtx
  /** 退路的值（讀：功能的 fallback；填：null，不寫回） */
  fallback: FormOut | null
}

/** 規則的條列（程式裡的退路文字；表自己寫了 rules 用它的）。 */
const FRAMEWORK = [
  '1. 照 <fields> 每一欄的種類交：從清單挑的只能用清單裡的 id；整數要在範圍內；一段字不超過它寫的字數；幾列的照列數。',
  '2. 不加 <fields> 沒有的欄，不給任何數字欄位以外的數字。',
  '3. 內容要和這一次的情況（其他各段）一致，不編造它沒有的資訊。',
]
/** 沒寫 hard 的表用的硬規則（不含 H5）。 */
export const FORM_HARD_DEFAULT: readonly HardId[] = hardList(HARD_ALL, ['H11'])

const range = (min: number, max: number, unit: string): string => (min === max ? `${min} ${unit}` : `${min}～${max} ${unit}`)

function leafLine(key: string, f: FormLeaf): string[] {
  if (f.type === 'pick') return [`${key}（${f.name}；從清單挑 ${range(f.min, f.max, '個')}，交 id 的陣列）`, ...f.from.map((o) => `- ${o.id}：${o.name}${o.hint ? `（${o.hint}）` : ''}`)]
  if (f.type === 'int') return [`${key}（${f.name}；${f.min}～${f.max} 的整數）`]
  if (f.lines) return [`${key}（${f.name}；${range(f.lines[0], f.lines[1], '句')}，字串陣列，每句不超過 ${f.max} 字${f.optional ? '；可以不交' : ''}）`]
  return [`${key}（${f.name}；一段字，不超過 ${f.max} 字${f.optional ? '；可以不交或交空字串' : ''}）`]
}

/** 給 AI 看的每一欄。 */
export function formFieldsText(fields: FormFields): string {
  return Object.entries(fields).map(([key, f]: [string, FormFieldDef]) => {
    if (f.type !== 'rows') return leafLine(key, f).join('\n')
    return [`${key}（${f.name}；${range(f.min, f.max, '列')}，每一列是一個物件，欄位如下）`, ...Object.entries(f.of).flatMap(([sub, g]) => leafLine(sub, g).map((l) => `  ${l}`))].join('\n')
  }).join('\n\n')
}

/** <input> 只放別段沒有的：表的 id（v0.1.8 甲 2；每一欄的種類、範圍與清單已經在 <fields>，不再送第二份）。 */
export const formInputJson = (input: Pick<FormTaskInput, 'form'>): Record<string, unknown> => ({ form: input.form })

function leafSchema(f: unknown): Record<string, unknown> {
  if (!isRecord(f)) return { type: 'string' }
  if (f.type === 'pick') return STRING_LIST
  if (f.type === 'int') return { type: 'integer' }
  return f.lines !== undefined ? STRING_LIST : { type: 'string' }
}
const isOptional = (f: unknown): boolean => isRecord(f) && f.type === 'text' && f.optional === true

/**
 * 結構化輸出的格式（0an；dev/adr/0086）：鍵照這一次的 <fields> 列出，每一層 additionalProperties: false；
 * pick 是一串字串、int 是整數、text 是字串（寫了 lines 是一串字串）、rows 是一串物件（列裡的欄照同樣規則）；可以不交的 text 不列進 required。
 * 清單的 id、整數的範圍、字數、列數都不寫進 schema（結構化輸出不支援 enum 以外的範圍；清單照狀態變，放 enum 會一直換文法），寫在 <fields>、由 check 驗。
 */
export function formOutputSchema(fields: unknown): Record<string, unknown> {
  const props: Record<string, Record<string, unknown>> = {}
  const required: string[] = []
  if (isRecord(fields)) {
    for (const [key, f] of Object.entries(fields)) {
      if (isRecord(f) && f.type === 'rows') {
        const of = isRecord(f.of) ? f.of : {}
        const subs = Object.fromEntries(Object.entries(of).map(([sub, g]) => [sub, leafSchema(g)]))
        props[key] = { type: 'array', items: objectSchema(subs, Object.keys(of).filter((sub) => !isOptional(of[sub]))) }
      } else props[key] = leafSchema(f)
      if (!isOptional(f)) required.push(key)
    }
  }
  return objectSchema(props, required)
}

/** 一張表的任務。 */
export function formTask(def: FormDef): TaskDef<FormTaskInput, FormOut | null> {
  const group = (TASK_GROUPS as readonly string[]).includes(def.group ?? '') ? def.group as TaskGroup : undefined
  const hard = def.hard ? hardList(def.hard.filter((h): h is HardId => (HARD_IDS as readonly string[]).includes(h))) : FORM_HARD_DEFAULT
  return {
    id: def.id, owner: def.owner, name: def.name, ...(group ? { group } : {}), size: def.size, output: 'json', onExhausted: 'fallback',
    prompt: {
      sections: ruleSections({ role: def.describe, framework: def.rules ? [...def.rules] : FRAMEWORK, execution: LANGUAGE_RULE }),
      hard, output: `用 ${def.submit} 的格式交出。只回 JSON：每一欄照 <fields> 寫，不要多的欄位。`,
    },
    // 動態鍵：每一次各自的 schema（欄位照狀態算；0an）
    schema: (input) => ({ name: def.submit, schema: formOutputSchema(input.fields) }),
    build: (input) => ({
      sections: [...input.sections, ['fields', formFieldsText(input.fields)], ['input', JSON.stringify(formInputJson(input))]],
      ...(input.who?.length ? { who: [...input.who] } : {}),
      ...(input.where?.length ? { where: input.where.map((r) => ({ kind: r.kind, id: r.id })) } : {}),
      ...(input.factions?.length ? { factions: [...input.factions] } : {}),
    }),
    // 欄位用問的那一刻算好的（input.fields；等的時候狀態變了也不重算）；refine 看問的那一刻的狀態。試跑的樣本沒有狀態：只驗格式
    check: (raw, input) => {
      const o = { ...(input.names ? { names: input.names } : {}), ...(input.roster ? { roster: input.roster } : {}) }
      const r = checkFormOut(input.fields, raw, o)
      if (r.problems.length > 0) return { ok: false, errors: r.problems }
      const more = input.state && def.refine ? def.refine(input.state, input.ctx ?? {}, r.out) : []
      return Array.isArray(more) && more.length > 0 ? { ok: false, errors: more.map(String) } : { ok: true, value: r.out }
    },
    fallback: (input) => input.fallback,
  }
}

/** 照 kernel 上登記的每一張表註冊任務（Game.prepareKernel 在功能都裝好之後呼叫）。表的 id 撞到已經註冊的任務丟錯（TaskRegistry 的重複檢查）。 */
export function registerFormTasks(k: Kernel, tasks: TaskRegistry): void {
  for (const def of k.forms.list()) tasks.register(formTask(def))
}

/**
 * 一張表這一次要給任務的輸入（讀與填共用）。input 回 null（對象不在了）就是 null。
 * 欄位的格式由 formFieldsProblems 再驗一次：功能寫壞的欄位丟錯（點名是哪一張表；讀直接丟給呼叫的人，填記 form.skip）。
 */
export function formTaskInput(def: FormDef, state: GameState, ctx: FormCtx, fallback: FormOut | null): FormTaskInput | null {
  const inp = def.input(state, ctx)
  if (!inp) return null
  const fields = def.fields(state, ctx)
  const bad = formFieldsProblems(fields)
  if (bad.length > 0) throw new Error(`填表 ${def.id}：fields 格式不對（${bad[0]}）`)
  if (!isRecord(inp) || !Array.isArray(inp.sections) || inp.sections.some((x) => !Array.isArray(x) || x.length !== 2 || typeof x[0] !== 'string' || typeof x[1] !== 'string')) {
    throw new Error(`填表 ${def.id}：input 要回 { sections: [[標籤, 內容], …] }`)
  }
  return {
    form: def.id, fields, sections: inp.sections.map(([t, b]) => [t, b] as [string, string]),
    ...(inp.names ? { names: [...inp.names], roster: Object.values(state.actors).map((a) => a.name).filter((n) => !PLAIN_NAMES.has(n)) } : {}),
    ...(inp.who?.length ? { who: [...inp.who] } : {}),
    ...(Array.isArray(inp.where) && inp.where.length ? { where: inp.where.filter((r) => isRecord(r) && typeof r.kind === 'string' && typeof r.id === 'string').map((r) => ({ kind: r.kind, id: r.id })) } : {}),
    ...(Array.isArray(inp.factions) && inp.factions.length ? { factions: inp.factions.filter((f): f is string => typeof f === 'string' && f !== '') } : {}),
    state, ctx, fallback,
  }
}
