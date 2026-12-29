import type { PromptsCtx, ProviderId, TaskSize } from '@engine/src'
import { ADULT_SOURCE_KEY, DEFAULT_SOURCE_NAME, DEFAULT_TASK_SOURCE, MAX_TOKENS_RANGE, TASK_EFFORTS, TEMPERATURE_RANGE } from '@engine/src'

/**
 * 模型與路由頁的整理（PROMPTS 2.13；只整理，不寫規則）：每個任務一列（來源、備用、參數），參數哪幾欄看這一列用的服務商。
 * 路由的內容（哪個任務走哪個來源）在設定的 taskSource／taskFallback／adultSource，參數在 taskParams；引擎怎麼用它們（備用的三條規則、逐欄合併）是引擎的。
 */
export type ParamField = 'effort' | 'temperature' | 'maxTokens'
export const PARAM_LABEL: Record<ParamField, string> = { effort: '思考的深度（effort）', temperature: '溫度', maxTokens: '最長輸出' }
export const EFFORT_NAME: Record<string, string> = { low: '低', medium: '中', high: '高', xhigh: '超高', max: '最高' }
export { MAX_TOKENS_RANGE, TASK_EFFORTS, TEMPERATURE_RANGE }

/** 「全部任務共用」那一列的鍵。 */
export const ALL_TASKS = '*'

/** 這個服務商的來源，參數那一列顯示哪幾欄：現在的 Claude 模型不收溫度（PROMPTS 2.13），所以 Anthropic 不顯示。看不出服務商時（來源不存在）全部顯示。 */
export function paramFields(provider: ProviderId | null): ParamField[] {
  return provider === 'anthropic' ? ['effort', 'maxTokens'] : ['temperature', 'effort', 'maxTokens']
}

export interface RouteRow {
  id: string
  name: string
  group: string
  /** 設定裡指定的來源（沒指定是空字串） */
  source: string
  /** 沒指定時用的來源名字 */
  defaultSource: string
  fallback: string
  /** 任務的大小（大、中、小；小任務可以一鍵指到便宜的來源）；沒有是 null */
  size: TaskSize | null
  /** 成人路由的鍵（這個任務走成人路由時看設定的 adult 表）；沒有是 null */
  adultKey: string | null
}

export interface RouteSettings { taskSource: Record<string, string>; taskFallback: Record<string, string> }

/** 每個任務一列，照註冊的順序。 */
/** defaultOf 是引擎的「沒指定時實際用哪個」（eng.ai.defaultSource）；沒給用預設表的名字。 */
export function routeRows(ctx: Pick<PromptsCtx, 'tasks' | 'targets'>, s: RouteSettings, defaultOf?: (task: string) => string): RouteRow[] {
  return [...ctx.tasks.values()].map((t): RouteRow => ({
    id: t.id, name: t.name, size: t.size ?? null, group: ctx.targets.get(t.id)?.groupName ?? '其他',
    source: s.taskSource[t.id] ?? '', defaultSource: defaultOf ? defaultOf(t.id) : DEFAULT_TASK_SOURCE[t.id] ?? DEFAULT_SOURCE_NAME, fallback: s.taskFallback[t.id] ?? '', adultKey: ADULT_SOURCE_KEY[t.id] ?? null,
  }))
}

/** 這一列有沒有自己的設定（來源、備用、任何一格參數）。 */
export const routeSet = (r: Pick<RouteRow, 'id' | 'source' | 'fallback'>, params: ParamsTable): boolean => r.source !== '' || r.fallback !== '' || paramCount(params, r.id) > 0

/** 小任務（size 是 S）的 id，照任務註冊的順序（PROMPTS 2.13：一鍵指到便宜的來源）。 */
export function smallTasks(ctx: Pick<PromptsCtx, 'tasks'>): string[] {
  return [...ctx.tasks].filter(([, t]) => t.size === 'S').map(([id]) => id)
}

/** 把每一個小任務的來源設成 source（空字串是拿掉那幾個的設定）；別的任務不動，回新的物件。 */
export function routeSmallTo(taskSource: Record<string, string>, ctx: Pick<PromptsCtx, 'tasks'>, source: string): Record<string, string> {
  const next = { ...taskSource }
  for (const id of smallTasks(ctx)) {
    if (source) next[id] = source
    else delete next[id]
  }
  return next
}

/** 設定裡的參數表（effort 是字串：不合法的值由引擎的 sanitizeAiSettings 丟掉）。 */
export type ParamsTable = Record<string, { effort?: string; temperature?: number; maxTokens?: number }>

/** 改一格參數：值是 undefined 就是清掉那一欄；整列沒有欄位了就不留。換整個物件（設定的監看才會把變動交給引擎）。 */
export function withParam(table: ParamsTable, task: string, field: ParamField, value: string | number | undefined): ParamsTable {
  const row: Record<string, unknown> = { ...(table[task] ?? {}) }
  if (value === undefined || value === '') delete row[field]
  else row[field] = value
  const next: ParamsTable = { ...table }
  if (Object.keys(row).length === 0) delete next[task]
  else next[task] = row as ParamsTable[string]
  return next
}

/** 一格輸入的字轉成數字（空的、不是數字是 undefined；整數欄取整）。夾值是引擎的（sanitizeAiSettings），這裡只擋「不是數字」。 */
export function numberOf(text: string, integer: boolean): number | undefined {
  const t = text.trim()
  if (t === '' || !Number.isFinite(Number(t))) return undefined
  return integer ? Math.round(Number(t)) : Number(t)
}

/** 這一列有幾格有設（畫面的「已改」標記）。 */
export const paramCount = (table: ParamsTable, task: string): number => Object.keys(table[task] ?? {}).length
