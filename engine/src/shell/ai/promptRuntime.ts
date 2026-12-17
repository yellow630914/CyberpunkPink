// L7 外殼：一局遊戲的提示詞（Game.prompts；dev/work/M7-core-prompts.md）。
//
// 它是 runTask 的組裝環境（TaskEnv.prompts）：kernel 與狀態、預設資料、目前的提示詞組。另外給 AI 工坊（studio/prompts，第 23、24 張）用的：
// - use：換提示詞組（照原樣用，清理只清結構；notes 是提醒）。提示詞組有 image 那一塊時一起交給生圖（GameImages.setPrompts）
// - defaultsAt：某一版的預設（三方比較）
// - vars：變數字典與現在的值
// - preview：組一份請求但不送（逐塊的來源、快取斷點、世界書每一條的狀態）
// - trial：真的跑一次這個任務，不套用、不寫存檔（結果照樣經過驗證與夾值）；請求的 meta.chain 是 trial（用量另外標「試跑」）
// - run：跑一次不在任務鏈上的工具任務（prompt_review……；PROMPTS 5.11），和 trial 同一套流程，但請求的 meta.chain 是呼叫端給的（預設 tool），用量照正式的算
// - recent：最近五樓的鏈裡每個 AI 步驟的輸入（只在記憶體）
// - scene：場景備忘（M7-context-core；scene.ts）：黏著的任務每個路由一份，只在記憶體；runTask 第一次嘗試送出時寫，預覽與試跑只讀。Game 在開新局與讀檔時清空
// - describers：描述欄位的登錄表（k.prompts.desc）給介面的讀法（AI 工坊的配方表、世界編輯器不自己寫死欄位）

import type { GameState } from '../../core/types'
import type { Kernel } from '../../core/kernel'
import type { AiRequest } from './provider'
import type { AiSettings } from './settings'
import { paramsFor } from './settings'
import type { ChainRun } from './chain'
import type { ComposeEnv, ComposedPrompt } from './compose'
import { COMPOSE_VARS } from './vars'
import { requestMessages } from './compose'
import type { HardId, PromptDefaults, Promptset, SwitchableHardId } from './promptset'
import { PROMPT_VERSION_PATTERN, hardOff, sanitizePromptDefaults, sanitizePromptset } from './promptset'
import type { TaskEnv, TaskOutcome, TaskRegistry } from './tasks'
import { composeTask, runTask, taskSchemaOf } from './tasks'
import { isRecord } from '../../core/util/sanitize'
import type { DescField, DescRole } from '../../core/action/describe'
import { DESC_ROLES } from '../../core/action/describe'
import { SceneMemoStore } from './scene'

/** 試跑能用的輸入留最近幾樓（PROMPTS 2.8 節）。 */
export const RECENT_FLOORS = 5
/** 最多留幾條鏈（同一樓可以有很多條沒有正文的鏈：移動、交易）。 */
export const RECENT_RUNS_MAX = 100

export interface GamePromptsEnv {
  readonly k: Kernel
  readonly state: GameState
  readonly tasks: TaskRegistry
  readonly taskEnv: TaskEnv
  settings(): AiSettings
  /** 最近的鏈（舊的在前） */
  runs(): readonly ChainRun[]
  /** 提示詞組的 image 那一塊交給生圖；undefined 是回到預設（換成沒有 image 的組、或全部照預設） */
  onImage?(raw: unknown): void
}

/** 最近一樓裡一個 AI 步驟的輸入。 */
export interface RecentInput {
  chain: string
  /** 任務鏈的模板（free_action……） */
  template: string
  /** 鏈開始時的樓層（state.seq.floor；這一條鏈寫的正文在下一樓） */
  floor: number
  step: string
  task: string
  input: unknown
  adult: boolean
  /** 那一步開始時的狀態（StepInput.state；唯讀，不要改它）。預覽、試跑傳回 opts.state，組出來的才和那一次一樣 */
  state?: GameState
}

/** 變數字典的一列（PROMPTS 2.9 節）。 */
export interface PromptVarRow {
  id: string
  name: string
  /** 登錄表的 owner（shell、功能 id）、compose（組裝給的）或 task:<任務>（任務自己給的） */
  owner: string
  value: string
  example?: string
  volatile?: boolean
}

/** 預覽的結果（AI 工坊逐塊顯示）。 */
export interface PromptPreview {
  task: string
  target: string
  adult: boolean
  /** 會送出去的請求（第 0 次；不送） */
  request: AiRequest
  composed: ComposedPrompt
  /** 送了的硬規則與這一組關掉的 */
  hard: { sent: HardId[]; off: SwitchableHardId[] }
}

/** 給介面的描述欄位（describers()）：照 role（地點、人、勢力）再照 rank。 */
export interface DescriberInfo {
  kind: string
  /** 中文名（DescribeDef.name；配方表的欄位組標題） */
  name: string
  owner: string
  role: DescRole
  rank: number
  fields: DescField[]
}

/** run 沒給 chain 時，請求的 meta.chain。 */
export const TOOL_CHAIN = 'tool'

export interface PromptRunOpts {
  /** 走成人路由（任務自己寫了 adult 的一定走） */
  adult?: boolean
  /** 用這一組提示詞（還沒存的、或另一組）；null 是全部照預設；沒寫用目前的 */
  promptset?: unknown
  /** 這一次的 <previous_error>：預覽照它組；run、trial 第一次請求就帶（之後的自動重試換成那一次的錯誤） */
  previousError?: string[]
  /**
   * 組提示詞時讀的狀態（變數、世界書、continuity 之類的資料）；沒寫用遊戲現在的狀態。
   * 試跑最近的輸入時傳 RecentInput.state（那一步開始時的狀態），組出來的才和那一次一樣（M7-engine-followups 第二輪第 15 項）。不改它
   */
  state?: GameState
}

export class GamePrompts implements ComposeEnv {
  readonly defaults: PromptDefaults
  /** 舊版的預設（三方比較用；不含目前這一版） */
  readonly history: readonly PromptDefaults[]
  private set: Promptset | null = null
  /** 最近一次 use 清理時的提醒 */
  notes: string[] = []
  /** 場景備忘（只在記憶體；不進存檔）。組裝讀它，runTask 第一次嘗試送出時寫 */
  readonly scene = new SceneMemoStore()

  constructor(private env: GamePromptsEnv, o: { defaults?: unknown; history?: unknown; promptset?: unknown } = {}) {
    this.defaults = sanitizePromptDefaults(o.defaults)
    this.history = (Array.isArray(o.history) ? o.history : []).filter(isRecord).map(sanitizePromptDefaults).filter((d) => d.version !== this.defaults.version)
    // 建構時帶的提示詞組沒有 image 時不重設生圖提示詞（建 Game 時另外給的 imagePrompts 照舊）；之後的 use 才重設
    if (o.promptset !== undefined && o.promptset !== null) this.apply(o.promptset, false)
  }

  get k(): Kernel {
    return this.env.k
  }

  get state(): GameState {
    return this.env.state
  }

  /** 目前用的提示詞組；null 是全部照預設。 */
  get promptset(): Promptset | null {
    return this.set
  }

  /**
   * 換提示詞組（null 回到全部照預設）。**照原樣用**：只清結構，回傳清理時的提醒（例：hard.H5 不收），不擋、不換回預設。
   * 生圖提示詞跟著換：有 image 那一塊就交給生圖；沒有（或回到全部照預設）交 undefined，生圖回到預設（M7-engine-followups-2 第 12 項）。
   */
  use(raw: unknown): string[] {
    return this.apply(raw, true)
  }

  private apply(raw: unknown, resetImage: boolean): string[] {
    if (raw === null || raw === undefined) {
      this.set = null
      this.notes = []
      if (resetImage) this.env.onImage?.(undefined)
      return []
    }
    const { set, notes } = sanitizePromptset(raw)
    this.set = set
    this.notes = notes
    if (set.image !== undefined) this.env.onImage?.(set.image)
    else if (resetImage) this.env.onImage?.(undefined)
    return [...notes]
  }

  /** 某一版的預設（`0.1.0` 或 `defaults@0.1.0`）；找不到是 null。 */
  defaultsAt(version: string): PromptDefaults | null {
    const v = version.startsWith('defaults@') ? version.slice('defaults@'.length) : version
    if (!PROMPT_VERSION_PATTERN.test(v)) return null
    if (v === this.defaults.version) return this.defaults
    return this.history.find((d) => d.version === v) ?? null
  }

  /**
   * 變數字典：登錄表的（現在的值照目前的狀態）、組裝給的（city、currency、language 照提示詞組與預設；hard_rules、limits、style 每一份請求不同，值是空的）、
   * 任務自己給的（TaskPromptSpec.vars；owner 是 task:<任務>，值是空的）。給 task 時任務自己的只列那一個任務的。
   */
  vars(task?: string): PromptVarRow[] {
    const values = this.k.prompts.vars.values(this.state)
    const rows: PromptVarRow[] = this.k.prompts.vars.list().map((d) => ({
      id: d.id, name: d.name, owner: d.owner, value: values[d.id] ?? '', ...(d.example ? { example: d.example } : {}), ...(d.volatile ? { volatile: true } : {}),
    }))
    const fixed: Record<string, string> = {
      city: this.set?.vars.city ?? this.defaults.vars.city ?? '', currency: this.set?.vars.currency ?? this.defaults.vars.currency ?? '',
      language: this.set?.vars.language ?? this.defaults.vars.language ?? '',
    }
    for (const v of COMPOSE_VARS) if (!rows.some((r) => r.id === v.id)) rows.push({ id: v.id, name: v.name, owner: 'compose', value: fixed[v.id] ?? '', ...(v.example ? { example: v.example } : {}) })
    // 任務自己給的（每一次不同，值是空的；給 task 只列那個任務的）
    for (const id of this.env.tasks.ids()) {
      if (task && id !== task) continue
      for (const [v, name] of Object.entries(this.env.tasks.get(id)?.prompt?.vars ?? {})) {
        if (!rows.some((r) => r.id === v)) rows.push({ id: v, name, owner: `task:${id}`, value: '', volatile: true })
      }
    }
    return rows
  }

  /** 描述欄位（k.prompts.desc）：照 role（地點、人、勢力）再照 rank；欄位是複製的一份。 */
  describers(): DescriberInfo[] {
    return DESC_ROLES.flatMap((role) => this.k.prompts.desc.byRole(role).map((d) => ({ kind: d.kind, name: d.name, owner: d.owner, role: d.role, rank: d.rank, fields: d.fields.map((f) => ({ ...f, ...(f.list ? { list: { ...f.list } } : {}) })) })))
  }

  /** 預覽、試跑用的環境：給了提示詞組或狀態時換那一份；場景備忘一律唯讀（readonlyScene 是 true 時）。 */
  private envFor(promptset: unknown, state?: GameState, readonlyScene = false): ComposeEnv {
    if (promptset === undefined && state === undefined && !readonlyScene) return this
    const set = promptset === undefined ? this.promptset : promptset === null ? null : sanitizePromptset(promptset).set
    const self = this
    return { get k() { return self.k }, get state() { return state ?? self.state }, defaults: this.defaults, promptset: set, scene: this.scene.readonly() }
  }

  private task(id: string) {
    const def = this.env.tasks.get(id)
    if (!def) throw new Error(`沒有 ${id} 這個 AI 任務`)
    return def
  }

  /** 組一份請求但不送（AI 工坊的預覽；世界書也列沒送的條目）。build 丟錯照樣丟出（輸入不合這個任務）。 */
  preview(taskId: string, input: unknown, o: PromptRunOpts = {}): PromptPreview {
    const def = this.task(taskId)
    const settings = this.env.settings()
    const adult = def.adult === true || o.adult === true
    const env = this.envFor(o.promptset, o.state)
    const composed = composeTask(env, def, input, { settings, ...(adult ? { adult: true } : {}) }, { explain: true })
    const params = paramsFor(settings, def.id, composed.st?.params)
    // 這一次送出的 schema（鍵隨輸入變的任務照輸入算；0an）
    const schema = taskSchemaOf(def, input)
    // 預覽照服務商不收預填的排法（預填改成本次要求最後一段指示；M7-st-chat）
    const request: AiRequest = {
      task: def.id, system: composed.system, ...(composed.systemParts ? { systemParts: composed.systemParts } : {}),
      messages: requestMessages(composed, o.previousError ?? [], { prefill: false }),
      ...(schema ? { schema } : {}), ...(adult ? { adult: true } : {}), ...(params ? { params: { ...params } } : {}),
      meta: { chain: 'preview', attempt: 0, layers: composed.layers.map((l) => ({ ...l })) },
    }
    return { task: def.id, target: composed.target, adult, request, composed, hard: { sent: composed.hard, off: hardOff(env.promptset) } }
  }

  /**
   * 試跑（PROMPTS 2.8 節）：用現在（或給的）提示詞跑這個任務一次。照樣經過驗證、夾值、自動重試與退路；**不套用、不寫存檔**。
   * 請求的 meta.chain 是 trial（用量統計另外標「試跑」）。
   */
  trial(taskId: string, input: unknown, o: PromptRunOpts & { signal?: AbortSignal } = {}): Promise<TaskOutcome> {
    return this.runAs('trial', taskId, input, o)
  }

  /**
   * 跑一次工具類任務（PROMPTS 5.11：不在任務鏈上，例：prompt_review；M7-engine-followups 第 1 項）：和 trial 同一套（驗證、夾值、自動重試、退路），
   * **不套用、不寫存檔、不進任務鏈、不留最近的輸入**；差別只在請求的 meta.chain 是 o.chain（沒給是 TOOL_CHAIN），用量統計不標試跑。
   * 沒有這個任務丟錯（同 trial）。
   */
  run(taskId: string, input: unknown, o: PromptRunOpts & { signal?: AbortSignal; chain?: string } = {}): Promise<TaskOutcome> {
    return this.runAs(o.chain !== undefined && o.chain !== '' ? o.chain : TOOL_CHAIN, taskId, input, o)
  }

  private runAs(chain: string, taskId: string, input: unknown, o: PromptRunOpts & { signal?: AbortSignal }): Promise<TaskOutcome> {
    const def = this.task(taskId)
    const adult = def.adult === true || o.adult === true
    // 試跑與工具任務不寫場景備忘（讀得到，請求和正式的一樣）
    // previousError：外面那一層的回送（任務設計師的整條檢查；dev/adr/0125 決定第 5 節第 3 點），第一次請求就帶 <previous_error>
    return runTask({ ...this.env.taskEnv, prompts: this.envFor(o.promptset, o.state, true) }, def, input, { settings: this.env.settings(), chain, step: def.id, ...(adult ? { adult: true } : {}) }, {
      ...(o.signal ? { signal: o.signal } : {}),
      ...(o.previousError ? { previousError: o.previousError } : {}),
    })
  }

  /** 最近五樓的鏈裡每個 AI 步驟的輸入（新的在前；只在記憶體，讀檔之後就沒了）。給 task 只列那個任務的。 */
  recent(task?: string): RecentInput[] {
    const out: RecentInput[] = []
    for (const run of [...this.env.runs()].reverse()) {
      for (const s of [...run.stepInputs()].reverse()) {
        if (task && s.task !== task) continue
        out.push({ chain: run.id, template: run.template.chain, floor: run.floor, step: s.step, task: s.task, input: s.input, adult: s.adult, ...(s.state ? { state: s.state } : {}) })
      }
    }
    return out
  }
}
