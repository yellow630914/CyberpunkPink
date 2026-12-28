// L7 外殼：AI 任務。一個任務只做一件事：自己的請求、輸出格式、驗證與退路（AI_TASKS 第 1 節第 2、5 條）。
// runTask 是所有任務共用的管線：排隊（同時最多 3 個）→ 送出 → 逾時與取消 → 解析 → 驗證與夾值 →
// 失敗時照分類自動重試（把上一次的錯誤放進 <previous_error>；連線類的錯誤換備用模型，見 runTask）→ 都失敗就等玩家或走退路。

import type { ClampNote, TokenTally } from '../../core/types'
import type { DescRef } from '../../core/action/describe'
import type { Probe } from '../../core/state/probe'
import type { AiErrorKind, AiRequest, Limiter, PromptLayer, Provider, TokenUsage } from './provider'
import { AiError } from './provider'
import type { AiSettings, ProviderHub } from './settings'
import { paramsFor, retriesFor } from './settings'
import type { ReportLine } from './flow'
import type { ComposeEnv, ComposedPrompt, TaskPromptSpec } from './compose'
import { composePrompt, renderSections, requestLayers, requestMessages, userText } from './compose'
import { DEFAULT_CLEAN_TAGS } from './promptset'
import { effectiveRegex, processProse } from './regex'
import { stripThinking } from './think'
import { outputSchemaProblems } from './outputSchema'

/** 逾時：閒置 3 分鐘（收到文字、思考或工具呼叫就重設）。所有任務一致（AI_TASKS 2.6 節）。 */
export const IDLE_TIMEOUT_MS = 180_000

export interface TaskCtx {
  settings: AiSettings
  chain?: string
  step?: string
  /** 走成人路由 */
  adult?: boolean
}

/**
 * build 交出的這一次（dev/work/M7-core-prompts.md）。有宣告 TaskDef.prompt 的任務：規則由組裝照段落 id 取（提示詞組 → 預設資料 → 程式），
 * build 只給變動後段與這一次的條件、變數；system 不寫（寫了也不用）。沒有宣告的任務（測試與暫時的任務）照舊給 system。
 */
export interface TaskPrompt {
  /** 沒有宣告 prompt 的任務才用：固定前段（規則） */
  system?: string
  /** 請求的每一段：[標籤, 內容]，照順序排成 <標籤>…</標籤> */
  sections: Array<[tag: string, body: string]>
  /** 這一次成立的條件：段落寫了 when 的，在這裡有才送；寫了 unless 的，在這裡有就不送 */
  on?: string[]
  /** 這一次的變數（`{{名字}}`；蓋過登錄表與組裝給的） */
  vars?: Record<string, string>
  /** 提示詞組與預設資料裡的鍵：文字槽、判讀是 `text:<槽>`、`intent:<id>`；沒寫就是任務的 id */
  target?: string
  /** 世界書比對關鍵字用的文字；沒寫用 sections 的全文 */
  scan?: string
  /** 這一次的段落覆寫（段落 id → 文字；生圖的 ImagePrompts.rules）：排在提示詞組的差異之後、預設資料之前。hard 的槽位不收 */
  rules?: Record<string, string>
  /** 換掉這一次的輸出格式那一句（引擎的文字；例：relate 的場景收尾多寫一段格式） */
  output?: string
  /**
   * 這一次涉及的人（actor id；dev/adr/0027 第六節）：注入配方挑資料用（cast、relations、memories 照它挑）；場景層的人也照它的順序（對象放第一個；M7-context-core）。
   * 沒寫就是沒有特定的人
   */
  who?: string[]
  /** 這一場的對象（id，最重要的在前；流竄 AI 也算；v0.1.7 B1）：世界書先送他們。who 裡不是隊友的人接在後面，所以只有 who 看不出來的（是隊友、或不是角色）才需要寫 */
  cast?: string[]
  /** 這一份寫的任務線（flow.ts；v0.1.7 B9）：注入資料 continuity 照它看上一段是不是別條線 */
  line?: ReportLine
  /** 玩家這一次打的原話（注入配方的共同記憶照它找話裡提到的人；不當成在場的人） */
  said?: string
  /** 這一份寫的是內海時，沒跟進去、留在外面的隊友（注入配方的 here 與 cast 照它寫；沒給就照狀態算） */
  outside?: string[]
  /**
   * 這一份請求寫的是哪一份已經提交的報告（報告的 id；散文槽、開場白、重寫、續寫；r54 R1-3）：組提示詞時，那一份自己與排在它後面的報告都當作還沒有
   * （前文只到它之前為止）。沒給、或日誌裡沒有這一份就照狀態
   */
  at?: string
  /** 和 at 一起給（重寫、續寫；v0.1.8 F3）：整份狀態換成寫那一份時的（時間、地點、網內的地點、隊伍、共同記憶；shell/past.ts），不只是日誌 */
  past?: true
  /** 這一次講的地方（M7-context-core；例：委託所在的區）：場景層的地點照它挑，不問 here。DescRef 是 { 描述的 kind, id } */
  where?: DescRef[]
  /** 這一次講的勢力（M7-context-core；例：對手）：場景層的勢力排在最前面（只給 id，照 rank 找第一個讀得到的 faction 描述） */
  factions?: string[]
  /**
   * 匯入的酒館預設要的這一次（M7-st-chat；只有寫正文與潤色給，stchat.ts 的 stChatOf）：user 是這一步的 user（玩家的原話 → 寫法指令 → 行動摘要），
   * char 是 `{{char}}`（這一次的對象的名字）。匯入沒有生效時不用
   */
  chat?: { user?: string; char?: string }
}

export type TaskCheck<O> =
  | { ok: true; value: O; clamps?: ClampNote[]; /** 附加的記號，例如 uncovered（沒寫到） */ marks?: string[] }
  | {
    ok: false
    errors: string[]
    /**
     * 試到最後都沒過時可以照用的結果（M7-engine-followups-3 第 6 項；M7-plan 9.28 EP (c)）：寫正文的硬規則沒過時，這一次的原文照樣存成正文、標「沒過格式檢查」。
     * 只有 onExhausted 是 wait 的任務會用（runTask 自動重試都失敗、而且最後一次給了 salvage 才用它，回 done、marks 加 unchecked）；其他錯誤（空的、格式壞掉）不給，最後一次是這類錯誤時照舊失敗
     */
    salvage?: O
  }

/**
 * AI 工坊左邊樹的分組（PROMPTS 2.2、2.3；AI_TASKS 第 4 節的分法；M7-engine-followups 第 10 項）。
 * text、intent 是兩個通用任務與它們底下的文字槽、判讀（一個槽一頁，PROMPTS 2.3「判讀與文字槽怎麼列」）。
 */
export const TASK_GROUPS = ['turn', 'adult', 'pr', 'on_demand', 'media', 'agent', 'tools', 'text', 'intent'] as const
export type TaskGroup = (typeof TASK_GROUPS)[number]
/** 分組的中文名；other 是沒有寫分組的任務（功能自己註冊、還沒給分組的）。 */
export const TASK_GROUP_NAMES: Readonly<Record<TaskGroup | 'other', string>> = {
  turn: '每一回合', adult: '成人場景', pr: '輿論戰與委託', on_demand: '按需', media: '媒體', agent: 'Agent 支線', tools: '工具類', text: '文字槽', intent: '判讀', other: '其他',
}

/** 任務的模型大小（AI_TASKS 第 4 節）：L 大＝寫長文、M 中＝判斷要看情境、S 小＝格式固定（PROMPTS 2.13「小任務一鍵指到便宜的來源」照它分）。 */
export type TaskSize = 'L' | 'M' | 'S'
export const TASK_SIZES: readonly TaskSize[] = ['L', 'M', 'S']

export interface TaskDef<I = unknown, O = unknown> {
  id: string
  owner: string
  /** 中文名（AI 工坊的樹與頁首、任務鏈的步驟；PROMPTS 2.2）。沒寫照 id 顯示 */
  name?: string
  /** AI 工坊左邊樹的分組（TASK_GROUPS）。沒寫歸「其他」 */
  group?: TaskGroup
  /** 還沒接畫面（SD-4）：AI 工坊的樹與設定的模型表先不列（studio/prompts 的 promptsCtx 跳過它）。接好就拿掉 */
  unlisted?: true
  /** 模型大小：大＝寫長文、中＝判斷要看情境、小＝格式固定 */
  size: TaskSize
  output: 'json' | 'text'
  /**
   * 結構化輸出的格式（0an；PROMPTS 2.13「結構化輸出的 schema」）：每一層 object 都要 additionalProperties: false、列出 properties，
   * 不寫服務商不支援的關鍵字（outputSchema.ts 的 outputSchemaProblems；註冊時檢查固定的那一份，不合格丟錯）。
   * 鍵隨輸入變的任務（文字槽、判讀、填表）寫成函式，照這一次的輸入算（taskSchemaOf）；欄位列不完的（reward：效果的欄位隨種類變）不給 schema，
   * 格式寫在 prompt.output 那一句（「只回 JSON：…」）
   */
  schema?: TaskSchema | ((input: I) => TaskSchema)
  /** 自動重試都失敗之後：wait 停下來等玩家（判定與寫正文），fallback 自動用規則代替（其他任務） */
  onExhausted: 'wait' | 'fallback'
  /**
   * 失敗就照退路，不分哪一種（取消除外）：被拒絕、金鑰錯、請求錯也不停在半路。潤色用（W2；退路是潤色前的正文原樣照用）。錯誤照樣記在這一步。
   */
  alwaysFallback?: boolean
  /**
   * 這個任務自己固定的自動重試次數（不看設定的重試次數）：design_part 是 2（CRAFTING 11.1 節「最多 2 次」）。沒寫就照設定（retriesFor）。
   * 只管格式、驗證、逾時、網路這幾類會自動重試的錯；被拒絕不重試。
   */
  retries?: number
  /** 永遠走成人路由（PROMPTS 7.2 節：scene_gate、scene_turn、scene_talk、sex_record、sink、tendency）；不寫就看這一步所在的鏈（TaskCtx.adult） */
  adult?: boolean
  /**
   * 提示詞的宣告（M7-core-prompts）：規則的段落 id 與程式裡的退路文字、硬規則與文風的槽位、適用的硬規則、輸出格式。
   * 組裝（compose.ts）照它把提示詞組、預設資料接起來；沒寫的任務照舊用 build 的 system（後面接 H5 那一句）
   */
  prompt?: TaskPromptSpec
  /**
   * 寫正文（output text、prompt.prose）的輸出要不要補 <net>（0e3；dev/adr/0102；regex.ts 的 wrapNet）：這一次的輸入在網內時回 whole（整段在網內）
   * 或 part（跨過網內與現實的邊界）；沒寫或回 undefined 不補。
   */
  netWrap?(input: I): 'whole' | 'part' | undefined
  build(input: I, ctx: TaskCtx): TaskPrompt
  /** 驗證與夾值。raw 是解析過的 JSON（output 是 json）或整段文字。errors 引用欄位的路徑，重試時原樣帶回去 */
  check(raw: unknown, input: I, ctx: TaskCtx): TaskCheck<O>
  /** 不用 AI 的退路：照規則結算 */
  fallback(input: I, ctx: TaskCtx): O
}

/** 結構化輸出的格式（AiRequest.schema 的形狀）：名字與 JSON Schema。 */
export interface TaskSchema {
  name: string
  schema: Record<string, unknown>
}

/** 這一次送出的 schema（0an）：固定的照用；函式的照這一次的輸入算。沒有 schema 是 undefined。 */
export function taskSchemaOf<I>(def: Pick<TaskDef<I, unknown>, 'schema'>, input: I): TaskSchema | undefined {
  return typeof def.schema === 'function' ? def.schema(input) : def.schema
}

export class TaskRegistry {
  private defs = new Map<string, TaskDef>()

  constructor(private probe: Probe) {}

  /** 註冊一個任務。id 重複丟錯；固定的 schema 不合結構化輸出的規定（outputSchemaProblems）丟錯，點名任務與位置。 */
  register<I, O>(def: TaskDef<I, O>): void {
    if (this.defs.has(def.id)) throw new Error(`AI 任務重複註冊：${def.id}（已經由 ${this.defs.get(def.id)!.owner} 註冊）`)
    if (def.schema && typeof def.schema !== 'function') {
      const bad = outputSchemaProblems(def.schema.schema)
      if (bad.length > 0) throw new Error(`AI 任務 ${def.id} 的 schema（${def.schema.name}）不合結構化輸出的規定：${bad.join('；')}`)
    }
    this.defs.set(def.id, def as unknown as TaskDef)
    this.probe.emit('shell/ai/tasks', 'registry.register', { registry: 'tasks', id: def.id, owner: def.owner })
  }

  get(id: string): TaskDef | undefined {
    return this.defs.get(id)
  }

  ids(): string[] {
    return [...this.defs.keys()]
  }
}

export interface AttemptLog {
  n: number
  /** 這一次實際用的來源：「服務商/模型」（換了備用模型的那一次就是備用的） */
  model: string
  /** 這一次用的是備用模型（PROMPTS 2.13；M7-ai-core 第 2 項） */
  fallback?: true
  /** 服務商回應裡實際回答的模型（done.model；Anthropic 伺服器端的拒絕備援換了模型時和來源寫的不同）。任務鏈列與用量統計讀這一欄 */
  served?: string
  /** 被拒絕時服務商給的類別（done.refusal；任務鏈列顯示「被拒絕（<類別>）」） */
  refusal?: { category?: string }
  start: number
  end: number
  usage?: TokenUsage
  /** 送出去的請求（本次要求那一則 user；固定前段、匯入的條目與對話紀錄不重複存） */
  prompt: string
  /** 原始的回應 */
  raw: string
  error?: { kind: AiErrorKind; message: string; details: string[] }
  /** 這一次請求每一層的字數（M7-context-core；AiRequest.meta.layers 的一份） */
  layers?: PromptLayer[]
}

/**
 * 幾次嘗試的 token 用量加起來（每一次嘗試都算：失敗、重試、備用的也是真的用掉了；M7-log-memory，dev/adr/0034 第四節）。
 * 寫進報告的 narration.usage 用；沒有任何用量是 null。
 */
export function usageOfAttempts(attempts: readonly Pick<AttemptLog, 'usage'>[] | undefined): TokenTally | null {
  const n = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.round(v) : 0)
  const t: TokenTally = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }
  for (const a of attempts ?? []) {
    t.input += n(a.usage?.input)
    t.output += n(a.usage?.output)
    t.cacheRead += n(a.usage?.cacheRead)
    t.cacheWrite += n(a.usage?.cacheWrite)
  }
  return t.input + t.output + t.cacheRead + t.cacheWrite > 0 ? t : null
}

export interface TaskOutcome<O = unknown> {
  /** done：AI 交出、驗證通過；fallback：用了退路；failed：失敗，等玩家重試或改用規則 */
  status: 'done' | 'fallback' | 'failed'
  value?: O
  clamps: ClampNote[]
  marks: string[]
  attempts: AttemptLog[]
  error?: { kind: AiErrorKind; message: string; details: string[] }
  /** 最後一次（成功時就是成功的那一次）實際用的來源：「服務商/模型」 */
  model?: string
  /**
   * 最後一次請求模型回傳的思考（服務商的 thinking 事件接起來；原樣，不篩選；M7-live-text、dev/adr/0032 第三節）。
   * 服務商沒回傳（來源關了「顯示思考」、模型不思考、走退路）就沒有這個鍵
   */
  thinking?: string
}

/**
 * 一次請求串流進來的事件（RunTaskOpts.onStream；M7-live-text、dev/adr/0032 第二節）：每一次嘗試開始時先送 attempt（之前收到的文字與思考作廢），
 * 之後照服務商送來的順序送 text、thinking。文字是**原始的回應**（還沒經過正文的正則與清理、還沒驗證；寫正文的結尾還帶著 <covered>）。
 */
export type TaskStreamEvent =
  | { type: 'attempt'; attempt: number }
  | { type: 'text'; text: string; attempt: number }
  | { type: 'thinking'; text: string; attempt: number }

export interface TaskEnv {
  hub: ProviderHub
  limiter: Limiter
  probe: Probe
  /** 時鐘（毫秒）。測試給固定的，結果才可重現 */
  now(): number
  idleTimeoutMs: number
  /**
   * 等一段時間（rate_limit 的 retry-after；M7-ai-core 第 1 項）。測試注入一個不真的睡的；沒給用 setTimeout。
   * signal 取消時要丟 AiError('cancel')
   */
  sleep?(ms: number, signal?: AbortSignal): Promise<void>
  /**
   * 提示詞的組裝環境（M7-core-prompts）：kernel 與狀態（變數、世界書、內容界線）、預設資料、目前的提示詞組。Game 給它的 GamePrompts；
   * 沒給（測試直接 runTask）就是只有程式裡的退路文字
   */
  prompts?: ComposeEnv
}

export interface RunTaskOpts {
  signal?: AbortSignal
  /** 這個任務的開關關著，或玩家按了「用規則代替」：不問 AI，直接走退路 */
  forceFallback?: boolean
  /** 手動重試時帶進去的錯誤（上一次的錯誤、被夾掉的值、漏寫的那幾行） */
  previousError?: string[]
  /**
   * 這一步失敗不擋住鏈：被服務商拒絕時也直接走退路（一般的任務被拒絕是停下來等玩家，AI_TASKS 2.6 節）。只對 onExhausted 是 fallback 的任務有效；
   * 錯誤照樣記在這一步（任務鏈列看得到）。場景收尾的五個任務、每回合的兩個、進場的 scene_gate 用它（dev/work/M4-core-scene-ai.md：任何一個失敗都走退路，不擋住結束）。
   */
  softFail?: boolean
  /**
   * 串流進來的文字與思考（M7-live-text；dev/adr/0032 第二節）：判定卡即時顯示正在跑的那一步的思考、日誌那一格即時顯示寫到哪裡。
   * 只是觀察：回呼丟錯不影響這一次請求（吞掉）。不給就和以前一樣
   */
  onStream?(ev: TaskStreamEvent): void
}

/** user 那一則（不經組裝：只有 build 的各段）。只帶錯誤，不帶上一次的整份輸出，避免 AI 照抄（AI_TASKS 5.3 節）。 */
export function renderPrompt(prompt: Pick<TaskPrompt, 'sections'>, previousError: string[] = []): string {
  return renderSections(prompt.sections, previousError)
}

/**
 * 組一個任務這一次的請求（不送出）：build 之後照 compose.ts 接上提示詞組與預設資料。runTask 與 AI 工坊的預覽、試跑共用。
 */
export function composeTask<I>(env: ComposeEnv | undefined, def: TaskDef<I, unknown>, input: I, ctx: TaskCtx, o: { explain?: boolean } = {}): ComposedPrompt {
  const adult = def.adult === true || ctx.adult === true
  return composePrompt(env, def, def.build(input, adult ? { ...ctx, adult: true } : ctx), { adult, ...(o.explain ? { explain: true } : {}) })
}

/**
 * 從回應裡取出 JSON：去掉程式碼框，取第一個 { 到最後一個 }。
 * 思考（W3）只在 JSON 外面拿掉：回覆本身就是一整個 JSON 時，裡面的字一個都不動（內容裡可能寫著 <think>，例：匯入的酒館預設）。
 */
export function parseJsonLoose(text: string): unknown {
  const bare = text.replace(/```(?:json)?/gi, '').trim()
  if (bare.startsWith('{') && bare.endsWith('}')) {
    try { return JSON.parse(bare) } catch { /* 思考夾在中間或前後：拿掉再讀 */ }
  }
  const t = stripThinking(text).replace(/```(?:json)?/gi, '').trim()
  const a = t.indexOf('{'), b = t.lastIndexOf('}')
  if (a < 0 || b <= a) throw new AiError('format', '回應不是 JSON', ['(root)：期望一個 JSON 物件'])
  try {
    return JSON.parse(t.slice(a, b + 1))
  } catch (e) {
    throw new AiError('format', '回應的 JSON 讀不出來', [`(root)：${(e as Error).message}`])
  }
}

/** 正文是串流沒有結束記號時收到的（S6-10）：記在正文的 unchecked，日誌上看得到原因、可以續寫或重寫。 */
export const UNCHECKED_CUT = '串流沒有結束的記號，這段可能沒寫完，可以續寫。（這個服務每次都這樣的話，到來源設定把串流關掉。）'

function markCut<O>(value: O): O {
  if (typeof value !== 'object' || value === null) return value
  const had = (value as { unchecked?: string[] }).unchecked ?? []
  return { ...value, unchecked: [...had, UNCHECKED_CUT] }
}

/** 會自動重試的錯誤（AI_TASKS 第 8 節）。refusal、auth、bad_request、cancel 不重試。 */
export const RETRYABLE_KINDS: readonly AiErrorKind[] = ['timeout', 'network', 'format', 'validation', 'rate_limit', 'overloaded']
/** 連線類的錯誤：之後剩下的每一次都改用備用模型（runTask 的規則 2）。 */
export const CONNECTION_KINDS: readonly AiErrorKind[] = ['timeout', 'network', 'rate_limit', 'overloaded']
const RETRYABLE: ReadonlySet<AiErrorKind> = new Set(RETRYABLE_KINDS)
const CONNECTION: ReadonlySet<AiErrorKind> = new Set(CONNECTION_KINDS)

/** rate_limit 的 retry-after 最多等多久（毫秒）。超過就不等：同一個來源不再重試（換得到備用的照換）。 */
export const RETRY_AFTER_MAX_MS = 60_000
/** auth 錯誤給玩家看的句子（**暫定**；PROMPTS 2.13 只寫了逾時與網路錯誤）。服務商原本的訊息放在 details。 */
export const AUTH_ERROR_MESSAGE = '這個來源的金鑰不對，或沒有這個模型的權限。請到設定的 AI 來源檢查。'
/** bad_request 錯誤給玩家看的句子的開頭，後面接服務商的訊息（**暫定**）。 */
export const BAD_REQUEST_PREFIX = '服務商不接受這個請求：'

/** 照分類改寫給玩家看的錯誤訊息：auth 換成固定的句子（原訊息放進 details），bad_request 前面加 BAD_REQUEST_PREFIX；其他原樣。 */
function playerFacing(err: AiError): AiError {
  if (err.kind === 'auth') return new AiError('auth', AUTH_ERROR_MESSAGE, err.message ? [err.message, ...err.details] : err.details)
  if (err.kind === 'bad_request' && !err.message.startsWith(BAD_REQUEST_PREFIX)) return new AiError('bad_request', `${BAD_REQUEST_PREFIX}${err.message || '（沒有訊息）'}`, err.details)
  return err
}

const realSleep = (ms: number, signal?: AbortSignal): Promise<void> =>
  new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new AiError('cancel', '取消'))
    const t = setTimeout(() => { signal?.removeEventListener('abort', onAbort); resolve() }, ms)
    const onAbort = () => { clearTimeout(t); reject(new AiError('cancel', '取消')) }
    signal?.addEventListener('abort', onAbort, { once: true })
  })

const modelOf = (p: Provider): string => `${p.source.provider}/${p.source.model}`

interface Collected {
  text: string
  stop: string
  usage?: TokenUsage
  model?: string
  refusal?: { category?: string }
  thinking?: string
}

/** 串流的回呼丟錯不影響請求（觀察者）。 */
const tell = (fn: ((ev: TaskStreamEvent) => void) | undefined, ev: TaskStreamEvent): void => {
  if (!fn) return
  try { fn(ev) } catch { /* 觀察者的錯不算這一次請求的錯 */ }
}

/**
 * 模型在想、而想的內容不串流時（服務商送 alive 的 phase: thinking）閒置的上限（待修 #32；暫定 10 分鐘，和 Anthropic 不串流時 SDK 的上限一樣）。
 * 一般的閒置上限（env.idleTimeoutMs，預設 IDLE_TIMEOUT_MS）比它長時用一般的。
 */
export const THINKING_IDLE_MS = 10 * 60 * 1000

async function collect(provider: Provider, req: AiRequest, env: TaskEnv, signal?: AbortSignal, onStream?: (ev: TaskStreamEvent) => void): Promise<Collected> {
  const ac = new AbortController()
  let timedOut = false
  let timer: ReturnType<typeof setTimeout> | undefined
  let rejectAbort: (e: Error) => void = () => {}
  const aborted = new Promise<never>((_, reject) => { rejectAbort = reject })
  aborted.catch(() => {})
  // 服務商說模型在想、而想的內容不串流（alive 的 phase: thinking；待修 #32）：到 phase: answer 或下一個有內容的事件之前，閒置的上限放寬到 THINKING_IDLE_MS
  let thinkingQuiet = false
  const limit = (): number => (thinkingQuiet ? Math.max(env.idleTimeoutMs, THINKING_IDLE_MS) : env.idleTimeoutMs)
  const fail = () => rejectAbort(new AiError(timedOut ? 'timeout' : 'cancel', timedOut ? `閒置超過 ${Math.round(limit() / 1000)} 秒` : '取消'))
  const onOuterAbort = () => { ac.abort(); fail() }
  const arm = () => {
    if (timer) clearTimeout(timer)
    timer = setTimeout(() => { timedOut = true; ac.abort(); fail() }, limit())
  }
  if (signal?.aborted) throw new AiError('cancel', '取消')
  signal?.addEventListener('abort', onOuterAbort)
  let text = ''
  try {
    arm()
    const it = provider.request(req, ac.signal)[Symbol.asyncIterator]()
    const attempt = req.meta.attempt
    let thinking = ''
    for (;;) {
      const next = await Promise.race([it.next(), aborted])
      if (next.done) throw new AiError('network', '串流中斷：沒有收到結束的事件')
      const ev = next.value
      thinkingQuiet = ev.type !== 'alive' ? false : ev.phase === undefined ? thinkingQuiet : ev.phase === 'thinking'
      arm()
      if (ev.type === 'text') {
        text += ev.text
        tell(onStream, { type: 'text', text: ev.text, attempt })
      } else if (ev.type === 'thinking') {
        thinking += ev.text
        tell(onStream, { type: 'thinking', text: ev.text, attempt })
      } else if (ev.type === 'done') {
        return {
          text, stop: ev.stop, usage: ev.usage,
          ...(typeof ev.model === 'string' && ev.model !== '' ? { model: ev.model } : {}),
          ...(ev.refusal ? { refusal: typeof ev.refusal.category === 'string' && ev.refusal.category !== '' ? { category: ev.refusal.category } : {} } : {}),
          ...(thinking !== '' ? { thinking } : {}),
        }
      }
    }
  } catch (e) {
    // 沒有結束記號的那一次：收到的字跟著錯誤走（runTask 決定用不用）
    if (e instanceof AiError && e.cut) e.partial = text
    throw e
  } finally {
    if (timer) clearTimeout(timer)
    signal?.removeEventListener('abort', onOuterAbort)
  }
}

/**
 * 跑一個任務。永遠不丟錯：結果用 status 表示。
 *
 * 備用模型（PROMPTS 2.13；M7-ai-core 第 2 項；**暫定**的讀法）。有備用（hub.resolveFallback 不是 null）時：
 * 1. 自動重試的最後一次一定改用備用（maxAttempts > 1 時才有「最後一次重試」）。
 * 2. 遇到連線類的錯誤（timeout、network、rate_limit、overloaded）之後，剩下的每一次都改用備用。
 * 3. 連線類的錯誤發生在最後一次、而且還沒用過備用：多給一次用備用的機會（只多這一次）。所以重試 0 次的任務，網路錯誤之後也會用備用試一次。
 * 4. 被拒絕、auth、bad_request：不重試、不換（取消也不重試）。
 * 成人路由沒有備用（resolveFallback 回 null）。第一次換到備用時探針發 task.fallback_model { task, from, to, reason }（reason：last_retry 或觸發的錯誤分類）。
 *
 * rate_limit 帶 retryAfterMs：下一次還是同一個來源時，送出前先等這麼久（env.sleep；不佔同時跑的名額）；超過 RETRY_AFTER_MAX_MS 就不等，
 * 同一個來源不再重試（下一次要換備用的照換）。換到備用的那一次不等。
 */
export async function runTask<I, O>(env: TaskEnv, def: TaskDef<I, O>, input: I, ctx: TaskCtx, opts: RunTaskOpts = {}): Promise<TaskOutcome<O>> {
  const out: TaskOutcome<O> = { status: 'failed', clamps: [], marks: [], attempts: [] }
  // 成人路由：任務自己寫了 adult（永遠是成人），或這一步所在的鏈要求（ctx.adult）
  const adult = def.adult === true || ctx.adult === true
  ctx = adult ? { ...ctx, adult: true } : ctx
  const primary = opts.forceFallback ? null : env.hub.resolve(ctx.settings, def.id, { adult })
  if (!primary) return { ...out, status: 'fallback', value: def.fallback(input, ctx) }
  const backup = env.hub.resolveFallback(ctx.settings, def.id, { adult })
  const sleep = env.sleep ?? realSleep

  out.model = modelOf(primary)
  const composed = composePrompt(env.prompts, def, def.build(input, ctx), { adult })
  env.probe.emit('shell/ai/tasks', 'task.compose', () => ({ task: def.id, target: composed.target, hard: composed.hard, lore: composed.lore.map((h) => ({ id: h.id, status: h.status })), blocks: composed.blocks.map((b) => b.id) }))
  const maxAttempts = 1 + (def.retries ?? retriesFor(ctx.settings, def.id))
  // 匯入的酒館預設的取樣只套在寫正文（composed.st 只有寫正文才有）：* → 匯入的 → 任務自己的
  const params = paramsFor(ctx.settings, def.id, composed.st?.params)
  // 這一次的 schema（鍵隨輸入變的任務照輸入算；0an）：每一次嘗試都送同一份
  const schema = taskSchemaOf(def, input)
  let previousError = [...(opts.previousError ?? [])]
  // switched：連線類的錯誤之後改用備用（規則 2）；extra：規則 3 的那一次已經給過；waitMs：下一次送出前要等多久（rate_limit）
  let limit = maxAttempts, switched = false, extra = false, usedBackup = false, waitMs = 0
  let lastKind: AiErrorKind | undefined
  // 最後一次驗證不過、但可以照用的結果（TaskCheck.salvage）：自動重試都失敗之後拿它（EP (c)「最後一次的原文」）。
  // 每一次開始先清掉：最後一次是空的、格式壞掉、逾時或被拒絕時沒有可以照用的，照舊失敗
  let salvage: { value: O; attempt: number } | undefined
  // 最後一次是串流沒有結束記號（S6-10）而收到的字讀得出東西：重試完了照用。和 salvage 一樣每一次開始先清掉
  let kept: { value: O; attempt: number } | undefined

  // 回應的文字 → 驗證的結果（寫正文先走存檔前的處理）
  const read = (said: string): TaskCheck<O> => {
    // 寫正文：存檔前的正文正則與輸出清理（regex.ts；<covered> 先取出、補 <net>（0e3）、處理完接回去）。log.raw 留模型原本寫的
    const text = composed.prose && def.output === 'text'
      ? processProse(said, def.id, effectiveRegex(env.prompts?.promptset?.regex), env.prompts?.promptset?.clean ?? env.prompts?.defaults?.clean ?? DEFAULT_CLEAN_TAGS, def.netWrap?.(input))
      : def.output === 'json' ? said : stripThinking(said)
    const raw = def.output === 'json' ? parseJsonLoose(text) : text
    return def.check(raw, input, ctx)
  }

  for (let n = 1; n <= limit; n++) {
    salvage = undefined
    kept = undefined
    const onBackup = !!backup && (switched || (maxAttempts > 1 && n === maxAttempts))
    const provider = onBackup ? backup! : primary
    if (onBackup && !usedBackup) {
      usedBackup = true
      const reason = switched && lastKind ? lastKind : 'last_retry'
      env.probe.emit('shell/ai/tasks', 'task.fallback_model', () => ({ task: def.id, from: modelOf(primary), to: modelOf(backup!), reason }))
    }
    if (waitMs > 0) {
      // 只有下一次還是同一個來源才會設 waitMs（retry-after 是那個來源的）；等的時候不佔同時跑的名額
      const ms = waitMs
      waitMs = 0
      try {
        await sleep(ms, opts.signal)
      } catch (e) {
        const err = e instanceof AiError ? e : new AiError('cancel', '取消')
        out.error = { kind: err.kind, message: err.message, details: err.details }
        return out
      }
    }
    // 預填：這一次的服務商收預填才送成最後一則 assistant，否則改成本次要求最後一段指示（M7-st-chat）
    const prefill = { prefill: provider.supports.prefill === true }
    const user = userText(composed, previousError, prefill)
    const messages = requestMessages(composed, previousError, prefill)
    const layers = requestLayers(composed, messages)
    const req: AiRequest = {
      task: def.id, system: composed.system, ...(composed.systemParts ? { systemParts: composed.systemParts.map((p) => ({ ...p })) } : {}),
      messages,
      ...(schema ? { schema } : {}), ...(ctx.adult ? { adult: true } : {}),
      ...(params ? { params: { ...params } } : {}),
      meta: { chain: ctx.chain, step: ctx.step, attempt: n, layers },
    }
    const log: AttemptLog = { n, model: modelOf(provider), ...(onBackup ? { fallback: true as const } : {}), start: 0, end: 0, prompt: user, raw: '', layers: layers.map((l) => ({ ...l })) }
    // 場景備忘（M7-context-core）：黏著的任務在第一次嘗試送出時寫（自動重試不再寫；預覽、試跑的環境沒有 set）
    if (n === 1 && composed.scene?.sticky) env.prompts?.scene?.set?.(composed.scene.slot, composed.scene.next)
    out.model = log.model
    delete out.thinking
    let sent = false
    try {
      const res = await env.limiter.run(async () => {
        sent = true
        log.start = env.now()
        tell(opts.onStream, { type: 'attempt', attempt: n })
        try {
          return await collect(provider, req, env, opts.signal, opts.onStream)
        } finally {
          log.end = env.now()
        }
      }, opts.signal)
      log.raw = res.text
      log.usage = res.usage
      if (res.thinking !== undefined) out.thinking = res.thinking
      if (res.model) log.served = res.model
      if (res.stop === 'refusal') {
        log.refusal = res.refusal ?? {}
        throw new AiError('refusal', res.refusal?.category ? `服務商拒絕了這次請求（${res.refusal.category}）` : '服務商拒絕了這次請求')
      }
      const checked = read(res.text)
      if (!checked.ok) {
        if (checked.salvage !== undefined) salvage = { value: checked.salvage, attempt: n }
        throw new AiError('validation', '驗證不過', checked.errors)
      }
      out.attempts.push(log)
      env.probe.emit('shell/ai/tasks', 'task.done', () => ({ task: def.id, attempt: n, clamps: checked.clamps ?? [], marks: checked.marks ?? [] }))
      return { ...out, status: 'done', value: checked.value, clamps: checked.clamps ?? [], marks: checked.marks ?? [] }
    } catch (e) {
      const err = playerFacing(e instanceof AiError ? e : new AiError('network', (e as Error)?.message ?? String(e)))
      log.error = { kind: err.kind, message: err.message, details: err.details }
      if (!log.end) log.end = env.now()
      // 排隊的時候就取消的沒有送出去：不算一次嘗試
      if (sent || err.kind !== 'cancel') out.attempts.push(log)
      out.error = log.error
      lastKind = err.kind
      env.probe.emit('shell/ai/tasks', 'task.error', () => ({ task: def.id, attempt: n, error: log.error }))
      // 被拒絕、auth、bad_request 不自動重試、不換備用模型；取消也不重試。softFail 的步驟被拒絕直接走退路（取消、auth、bad_request 不算）
      if (!RETRYABLE.has(err.kind)) {
        if (err.kind !== 'cancel' && (def.alwaysFallback || (err.kind === 'refusal' && opts.softFail && def.onExhausted === 'fallback'))) return { ...out, status: 'fallback', value: def.fallback(input, ctx) }
        return out
      }
      if (CONNECTION.has(err.kind) && backup) {
        // 規則 2：之後每一次都用備用；規則 3：最後一次、還沒用過備用，多給一次（只一次）
        switched = true
        if (n === limit && !usedBackup && !extra) {
          extra = true
          limit++
        }
      }
      // rate_limit 的 retry-after：下一次還是同一個來源才等；超過上限就不等，這個來源不再重試
      if (err.kind === 'rate_limit' && err.retryAfterMs !== undefined && n < limit) {
        const nextOnBackup = !!backup && (switched || (maxAttempts > 1 && n + 1 === maxAttempts))
        const sameSource = (nextOnBackup ? backup : primary) === provider
        if (sameSource) {
          if (err.retryAfterMs > RETRY_AFTER_MAX_MS) break
          waitMs = err.retryAfterMs
        }
      }
      if (err.cut && err.partial) {
        log.raw = err.partial
        let checked: TaskCheck<O> | undefined
        try { checked = read(err.partial) } catch { checked = undefined }
        // 要 JSON 的任務讀得出完整合格的一份：就是寫完了，不必再送
        if (checked?.ok && def.output === 'json') return { ...out, status: 'done', value: checked.value, clamps: checked.clamps ?? [], marks: checked.marks ?? [] }
        const value = checked?.ok ? checked.value : checked?.salvage
        if (value !== undefined && def.output === 'text') kept = { value: markCut(value), attempt: n }
      }
      // 帶進下一次請求的只有格式與驗證的錯誤；逾時與網路錯誤沒有東西可以讓 AI 改
      if (err.kind === 'format' || err.kind === 'validation') previousError = err.details.length ? err.details : [err.message]
    }
  }
  // 串流沒有結束的記號、重試完了還是這樣：收到的字照用，標可能沒寫完（S6-10；潤色照舊用潤色前的）
  if (kept && !def.alwaysFallback) {
    env.probe.emit('shell/ai/tasks', 'task.salvage', () => ({ task: def.id, attempt: kept!.attempt, errors: [UNCHECKED_CUT] }))
    const { error: _e, ...rest } = out
    return { ...rest, status: 'done', value: kept.value, marks: ['unchecked'] }
  }
  // 自動重試都失敗：判定與寫正文停下來等玩家，其他任務自動用規則代替
  if (def.onExhausted === 'fallback') return { ...out, status: 'fallback', value: def.fallback(input, ctx) }
  // 等玩家的任務：最後一次有可以照用的結果（寫正文的硬規則沒過，EP (c)）就照用它，標 unchecked；錯誤留在 attempts 裡
  if (salvage) {
    env.probe.emit('shell/ai/tasks', 'task.salvage', () => ({ task: def.id, attempt: salvage!.attempt, errors: out.error?.details ?? [] }))
    const { error: _e, ...rest } = out
    return { ...rest, status: 'done', value: salvage.value, marks: ['unchecked'] }
  }
  return out
}
