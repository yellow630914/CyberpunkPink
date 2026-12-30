// L7 外殼：任務鏈的引擎（AI_TASKS 第 2 節）。編排是程式：跑哪幾步、順序、哪幾步同時跑，照模板決定。
//
// - 三種步驟：code（程式）、ai（一次請求）、apply（套用，模板裡永遠最後、一條鏈只有一個）。
// - 每一步寫明依賴（needs）；依賴都完成才開始。沒有依賴關係的步驟同時跑，AI 的請求由 Limiter 限制在 3 個。
// - 套用之前什麼都不寫進存檔：每一步的結果只放在這條鏈的草稿（draft）。所以任何一步都能重試。
// - 重試一步會讓所有依賴它的後面幾步失效重跑；沒有依賴它的保留結果。擲骰的步驟重試時不重擲，只有 reroll 才換骰。
// - 被略過的步驟（when 不成立、分支沒走到）視為已經完成。
// - **在套用切開**（M7-live-text；dev/adr/0032 第一節）：寫正文那一段（TEXT_PHASE_TASKS：narrate、polish）只要真的會問 AI，就挪到套用之後在背景跑，
//   不擋玩家；寫好了由 Game 把正文寫回那一份報告（ChainEnv.textEnd）。不會問 AI 的（AI 關著、寫正文關掉、沒有服務商、這一份不寫）照舊在套用之前跑完退路，
//   所以 AI 全關時套用的草稿和以前逐位元組相同。

import type { ClampNote, GameState, Report, ReportDraft, TokenTally } from '../../core/types'
import type { Kernel } from '../../core/kernel'
import { commitTurn } from '../../core/action/turn'
import { clone } from '../../core/util/clone'
import type { AiErrorKind } from './provider'
import { aiErrorText } from './provider'
import type { AiSettings } from './settings'
import type { AttemptLog, TaskEnv, TaskOutcome, TaskRegistry, TaskStreamEvent } from './tasks'
import { UNCHECKED_CUT, runTask, usageOfAttempts } from './tasks'
import type { ComposeEnv } from './compose'
import { runOf } from '../image/versions'

export interface StepTemplate {
  id: string
  kind: 'code' | 'ai' | 'apply'
  /** code：要跑的程式步驟的名字 */
  run?: string
  /** ai：任務的 id */
  task?: string
  needs?: string[]
  /** 程式判斷的條件；不成立時這一步略過 */
  when?: string
  /** 寫正文的模式：new、continue、rewrite…… */
  mode?: string
  /** 這一步的結果決定後面走哪一段：結果的 branch 欄位（或結果本身）→ 要走的步驟。沒被選到的那幾段略過 */
  branch?: Record<string, string[]>
  /** 白話的名字（判定卡、任務鏈列；M7-live-text）。沒寫照 STEP_NAMES 與任務的名字（stepName） */
  name?: string
}

export interface ChainTemplate {
  chain: string
  /** 中文名（AI 工坊的任務鏈分頁、任務頁的「用在哪」；照 TaskDef.name 的做法，M7-engine-followups-2 第 5 項）。沒寫照 chain 的 id 顯示（chainLabel） */
  name?: string
  steps: StepTemplate[]
  /** Agent 的掛點；Agent 關時不看 */
  hooks?: string[]
}

export type StepStatus = 'waiting' | 'running' | 'done' | 'failed' | 'fallback' | 'skipped'

/** 任務鏈的中文名：寫了 name 用它，沒寫是 chain 的 id（和任務的名字同一個做法）。 */
export const chainLabel = (t: Pick<ChainTemplate, 'chain' | 'name'>): string => (typeof t.name === 'string' && t.name.trim() !== '' ? t.name : t.chain)

/** 一步的紀錄：任務鏈列上的一顆標籤，也是存檔裡保留的細節。 */
export interface StepRecord {
  id: string
  kind: 'code' | 'ai' | 'apply'
  task?: string
  status: StepStatus
  /** 附加的記號：clamped（有夾值）、uncovered（沒寫到） */
  marks: string[]
  result?: unknown
  clamps?: ClampNote[]
  error?: { kind: AiErrorKind | 'code'; message: string; details: string[] }
  attempts?: AttemptLog[]
  model?: string
  /** 這一顆骰重擲過幾次 */
  rerolls?: number
  /** 玩家按了「用規則代替」 */
  byRules?: boolean
  /**
   * 這一步模型回傳的思考（這一次嘗試的；串流進來就接上；M7-live-text）。判定卡即時顯示它。**只在記憶體**：寫進存檔的任務鏈細節不帶它，
   * 存檔裡的思考在報告上（ReportNarration.thinking）
   */
  thinking?: string
}

export interface ChainCtx {
  k: Kernel
  /** 這條鏈開始時的狀態。套用之前不會變；步驟不可以改它 */
  state: GameState
  settings: AiSettings
  /** 這條鏈的輸入（自由行動是 ActionInput） */
  input: unknown
  /** 草稿：每一步的結果，鍵是步驟的 id。被略過的步驟沒有 */
  draft: Record<string, unknown>
  /** 每一顆骰重擲過幾次 */
  rerolls: Record<string, number>
  /**
   * 重擲那一刻、清掉之前的草稿（0i8：重擲只換骰面；判定用的屬性、基本功與 DC 照上一次的，不再讓 AI 重選一次）。
   * 只在重擲之後有；之後的步驟自己決定要不要看。
   */
  prior?: Record<string, unknown>
  chainId: string
  /** 判定被夾的紀錄等，步驟之間要傳的雜項 */
  records: Record<string, StepRecord>
}

export interface ChainDef {
  template: ChainTemplate
  /** 設定裡這種鏈的代號（潤色的開關用）：free、move、trade…… */
  code: string
  /**
   * 這條鏈收什麼（dev/adr/0029 第一節；M7-chains）：draft 是功能算好的報告草稿（Game.commitNarrated 照核心的路由表 k.chainRoutes 轉過來的；輸入是 NarratedInput），
   * action 是玩家送出的主動行動（Game.act 照行動種類的 chain 轉過來的；輸入是 ActionInput）。沒寫是外殼自己叫的（戰鬥結束、場景的一回合、未登錄零件）：路由與行動種類都不能指到它。
   */
  takes?: 'draft' | 'action'
  /** 這條鏈有沒有正文（有的話算一樓）。可以是函式：同一條鏈有時有正文、有時沒有（場景的一步：結束的那一步才有）；套用之前問，看這條鏈已經算好的草稿 */
  hasText: boolean | ((ctx: ChainCtx) => boolean)
  /** 照設計不寫正文時給玩家看的原因（一句話；Game.textInfo；M7-engine-followups-3 第 8 項）。沒寫的照通用的說法 */
  quiet?: string
  codeSteps: Record<string, (ctx: ChainCtx, step: StepTemplate) => unknown | Promise<unknown>>
  whens?: Record<string, (ctx: ChainCtx) => boolean>
  /** 可以重擲的步驟 */
  rerollable?: string[]
  /** 組出 AI 步驟的輸入 */
  aiInput(step: StepTemplate, ctx: ChainCtx): unknown
  /** 這一步的 AI 有沒有開（照設定裡各任務的開關）；關著就直接走退路 */
  aiEnabled?(step: StepTemplate, ctx: ChainCtx): boolean
  /** 這一步失敗（含被服務商拒絕）不擋住鏈、直接走退路（RunTaskOpts.softFail；只對自己有退路的任務有效）。沒寫就是一般的處理：被拒絕停下來等玩家 */
  softFail?(step: StepTemplate, ctx: ChainCtx): boolean
  /**
   * 組這一步的提示詞時，變數（{{block}} 等）與世界書讀的狀態換成這一份（沒寫或回 null 是照舊）。
   * 草稿鏈用它讓「走進新的地方」那一份的正文讀到去處，不是出發的地方（0lm-B；r47：到了四號塔卻寫天井市場）。
   */
  promptState?(step: StepTemplate, ctx: ChainCtx, state: GameState): GameState | null
  /**
   * 這條鏈的 AI 請求走不走成人路由（請求的 adult 記號；報告帶 adult 的鏈：narrated）。沒寫就是不走。
   * 第二個參數是正在跑的那一步：同一條鏈裡有的步驟走（寫正文）、有的不走（reward、relate 讀的是摘要版；PROMPTS 7.2 節）。
   * 任務自己寫了 adult（TaskDef.adult）的，不論這裡怎麼回答都走成人路由。
   */
  adult?(ctx: ChainCtx, step?: StepTemplate): boolean
  /** 套用：把草稿組成報告草稿 */
  apply(ctx: ChainCtx): ReportDraft
}

/**
 * 一個 AI 步驟這一次收到的輸入（PROMPTS 2.8 節「任務鏈的每一步要存這個任務的輸入」；M7-core-prompts）：組裝提示詞用的那一份資料，不是組好的文字，
 * 試跑才能用現在的提示詞重組。**只存在記憶體，不進存檔**（StepRecord 不帶它）；輸入裡的狀態是這條鏈開始時的複本，之後套用也不會變。唯讀。
 */
export interface StepInput {
  step: string
  task: string
  input: unknown
  /** 這一步走成人路由 */
  adult: boolean
  /**
   * 這一步開始時的狀態（鏈開始時的複本；套用一定在最後，所以每一步看到的都是它；同一條鏈共用一份）。組提示詞的資料（例：continuity「上一段的結尾」）
   * 從這裡讀，試跑才和那一次一樣（M7-engine-followups 第二輪第 15 項）。複製不了時沒有這一欄。
   */
  state?: GameState
}

export interface ChainEnv {
  k: Kernel
  tasks: TaskRegistry
  taskEnv: TaskEnv
  /** 每建一條鏈就告訴外面（Game 留最近五樓的鏈，給 AI 工坊的試跑讀輸入；M7-core-prompts） */
  track?(run: ChainRun): void
  /**
   * 套用時怎麼提交（回合流程加上報告帶的 launch，整件事是一次提交）。Game 給；沒給的話直接 commitTurn（沒有 launch 的處理）。
   * 提交不成立（含 launch 開不成丟 ActionBlocked）時狀態完全不動，這條鏈停下來。
   */
  commit?(draft: ReportDraft): Report[]
  /** 串流進來的事件（文字、思考、換一次嘗試；M7-live-text）：Game 拿來更新判定卡與日誌那一格。只是觀察，丟錯不影響鏈 */
  stream?(run: ChainRun, step: StepRecord, ev: TaskStreamEvent): void
  /** 寫正文那一段在背景開始了（套用之後，或重寫）。phase 是這是這條鏈第幾次跑這一段 */
  textBegin?(run: ChainRun, phase: number): void
  /**
   * 寫正文那一段這一輪的工作（textDone 的那一個 Promise；0eb）：textBegin 之後、這一輪開始跑時交出去，Game 登記給 textsIdle 等（shell/work.ts）。
   * 這一輪寫好、失敗、被停掉、被重寫換掉、打開重來時都會落定；永遠不丟錯。只是觀察，丟錯不影響鏈
   */
  textJob?(run: ChainRun, job: Promise<void>, phase: number): void
  /** 寫正文那一段結束了（寫好、失敗、被停掉）：Game 把正文寫回那一份報告。phase 和開始時的一樣；對不上（回退、重試之後的舊結果）Game 丟掉 */
  textEnd?(run: ChainRun, end: TextPhaseEnd, phase: number): void
  /**
   * 寫正文那一段被重寫換掉時（retryText 在寫作中）已經用掉的 token（dev/adr/0088）：那一輪不會有 textEnd，這幾次的用量另外交給 Game 記到那一份報告。
   * 已經跑完的步驟在換掉時交一次、還在跑的那一步回來時交一次；打開重來（reopen：那一份報告回退掉了）不交。
   */
  textSpent?(run: ChainRun, usage: TokenTally): void
  /**
   * 寫正文那一段被換掉（重寫、打開重來）之後才回來的那一步：結果不寫進步驟，送出去過的請求交給外面記帳（工坊的用量；run 是這一局的 id）。
   */
  stepLost?(run: string, task: string, outcome: TaskOutcome<unknown>): void
}

/**
 * 寫正文那一段（套用之後在背景跑的；M7-live-text）的狀態。none：這條鏈沒有在背景寫（還沒套用、沒有這一段、不會問 AI 而在套用之前跑完了）；
 * writing：寫作中；done：寫好了；failed：試到最後都沒成（等玩家重寫）；cancelled：被停掉（玩家按停止、回退、讀檔、關掉 AI）。
 */
export type TextPhaseStatus = 'none' | 'writing' | 'done' | 'failed' | 'cancelled'

/**
 * 寫正文那一段的結果（ChainEnv.textEnd）。thinking 是這一段每一步的思考接起來的（沒有就沒有這個鍵）。
 * usage 是這一段每一步每一次嘗試用掉的 token 加起來（沒有就沒有這個鍵；Game 寫進報告的 narration.usage，dev/adr/0034 第四節）。
 */
export type TextPhaseEnd =
  | { status: 'done'; text?: string; uncovered: number[]; /** 沒過格式檢查（EP (c)；NarrateOutput.unchecked） */ unchecked?: string[]; thinking?: string; usage?: TokenTally }
  | { status: 'failed'; error?: { kind: AiErrorKind | 'code'; message: string; details: string[] }; thinking?: string; usage?: TokenTally }
  | { status: 'cancelled'; thinking?: string; usage?: TokenTally }

/**
 * 一條鏈的狀態。paused：有一步失敗（或程式出錯），鏈停下來等玩家重試、重擲或改用規則；狀態還沒有被改。
 * （行動本身被擋下、根本做不了，不是鏈的狀態：那是 Game.act 回傳的 refused。）
 */
export type ChainStatus = 'idle' | 'running' | 'paused' | 'applied' | 'cancelled'

/** 對一步提出的請求：重試、用規則代替、重擲。 */
export type StepRequest = 'retry' | 'rules' | 'reroll'

/** 判定類與寫正文類的任務（模板的格式檢查用）：判定與寫正文之間一定隔著程式（AI_TASKS 2.2 節）。 */
export const JUDGE_TASKS: readonly string[] = ['judge']
export const TEXT_TASKS: readonly string[] = ['narrate']
/**
 * 寫正文那一段的任務（M7-live-text；dev/adr/0032 第一節）：這兩種任務的步驟（與依賴它們的步驟，只能也是這兩種）在套用之後背景跑，不擋玩家。
 * 它們不交出新的數值（AI_TASKS 2.2 節「寫正文之後的步驟」），所以先套用不改任何結果。
 */
export const TEXT_PHASE_TASKS: readonly string[] = ['narrate', 'polish']

/**
 * 每一步的白話名字（判定卡、任務鏈列；M7-live-text）：程式的步驟照 run、AI 的步驟照 task、套用是 apply。
 * 模板的 name 優先；這裡沒有的 AI 步驟用任務的 name，再沒有用 id。
 */
export const STEP_NAMES: Readonly<Record<string, string>> = {
  // 程式的步驟
  roll_check: '擲骰', reward_hint: '算參考範圍', new_person: '新的人', judge_by_rules: '照規則判斷成不成功', reward_by_rules: '照規則算獎勵',
  gate_setup: '照答案準備場景', scene_setup: '準備場景', battle_settle: '結算戰鬥', read_frame: '讀零件的框架', make_draft: '組交貨的內容',
  pc_step: '你的一步', npc_step: '對方的一步', finish_step: '收尾', settle: '結算這一步', final: '整理結果',
  // AI 的步驟
  judge: '判斷成不成功', reward: '算獎勵', relate: '算關係', scene_gate: '要不要進場景', narrate: '寫正文', polish: '潤色',
  scene_turn: '對方怎麼做', scene_talk: '這句話說得怎樣', sex_record: '記下這一場', sink: '算沉溺', tendency: '算傾向', design_part: '設計零件',
  apply: '套用',
}

/**
 * 問了 AI 而沒成、自動走了退路的那一步在日誌留的一行（報告的 clamps；待修 #23，dev/adr/0087 第四節）。path 是 chain.<步驟的 id>，from 是錯誤的分類，to 是 rules。
 * 白話：不出現欄位名稱與硬規則編號。
 */
export function fallbackNotice(name: string, s: Pick<StepRecord, 'id' | 'error'>): ClampNote {
  const kind = s.error?.kind ?? 'code'
  const why = kind === 'format' || kind === 'validation' ? 'AI 交回來的格式試了幾次都不對' : kind === 'refusal' ? 'AI 拒絕回答' : kind === 'timeout' ? 'AI 等太久沒有回應' : `AI 沒有成功（${kind === 'code' ? '程式錯誤' : aiErrorText(kind)}）`
  return { path: `chain.${s.id}`, from: kind, to: 'rules', notice: `「${name}」${why}，這一步照規則處理。` }
}

/** 一步的白話名字（見 STEP_NAMES）。tasks 給的話，表裡沒有的 AI 步驟用任務的 name。 */
export function stepName(t: Pick<StepTemplate, 'id' | 'kind' | 'run' | 'task' | 'name'>, tasks?: { get(id: string): { name?: string } | undefined }): string {
  if (typeof t.name === 'string' && t.name.trim() !== '') return t.name
  if (t.kind === 'apply') return STEP_NAMES.apply!
  const key = t.kind === 'ai' ? t.task : t.run
  if (key && Object.hasOwn(STEP_NAMES, key)) return STEP_NAMES[key]!
  if (t.kind === 'ai' && t.task) return tasks?.get(t.task)?.name ?? t.task
  return t.id
}

/** 模板裡屬於寫正文那一段的步驟（TEXT_PHASE_TASKS 的步驟，與直接或間接依賴它們的步驟）。 */
export function textPhaseSteps(t: ChainTemplate): Set<string> {
  const out = new Set<string>()
  for (const s of t.steps) {
    if (s.kind === 'apply') continue
    if ((s.kind === 'ai' && TEXT_PHASE_TASKS.includes(s.task ?? '')) || (s.needs ?? []).some((n) => out.has(n))) out.add(s.id)
  }
  return out
}

const SETTLED: ReadonlySet<StepStatus> = new Set(['done', 'fallback', 'skipped'])

export class ChainRegistry {
  private defs = new Map<string, ChainDef>()

  register(def: ChainDef): void {
    const id = def.template.chain
    if (this.defs.has(id)) throw new Error(`任務鏈重複註冊：${id}`)
    validateTemplate(def.template)
    this.defs.set(id, def)
  }

  get(id: string): ChainDef | undefined {
    return this.defs.get(id)
  }

  /** 註冊了的鏈，照註冊的順序（AI 工坊的任務鏈分頁；M7-engine-followups 第 9 項）。回的是新的陣列，改它不影響登錄表 */
  list(): ChainDef[] {
    return [...this.defs.values()]
  }

  /** 註冊了的鏈的 id，照註冊的順序。 */
  ids(): string[] {
    return [...this.defs.keys()]
  }
}

/**
 * 模板的格式檢查：id 不重複、依賴找得到、沒有循環、剛好一個 apply 而且在最後、判定與寫正文之間隔著程式。
 *
 * 「判定與寫正文之間隔著程式」（AI_TASKS 2.2 節）怎麼驗（dev/adr/0009）：寫正文的步驟只要（直接或間接）依賴一個判定的步驟，
 * 就要另外有一個程式的步驟夾在中間：寫正文（直接或間接）依賴它，它（直接或間接）依賴那個判定。
 * 寫正文可以同時直接依賴判定（要讀成功程度與轉折），只要有一條路經過程式。沒有依賴判定的寫正文不受這一條限制。
 */
export function validateTemplate(t: ChainTemplate): void {
  if (t.name !== undefined && !(typeof t.name === 'string' && t.name.trim() !== '')) throw new Error(`任務鏈 ${t.chain}：name 要是不空的文字`)
  const ids = new Set<string>()
  for (const s of t.steps) {
    if (ids.has(s.id)) throw new Error(`任務鏈 ${t.chain}：步驟 ${s.id} 重複`)
    ids.add(s.id)
  }
  const applies = t.steps.filter((s) => s.kind === 'apply')
  if (applies.length !== 1 || t.steps[t.steps.length - 1]!.kind !== 'apply') throw new Error(`任務鏈 ${t.chain}：要剛好有一個 apply，而且在最後`)
  for (const s of t.steps) {
    for (const n of s.needs ?? []) {
      if (!ids.has(n)) throw new Error(`任務鏈 ${t.chain}：步驟 ${s.id} 依賴不存在的 ${n}`)
      if (t.steps.findIndex((x) => x.id === n) >= t.steps.findIndex((x) => x.id === s.id)) throw new Error(`任務鏈 ${t.chain}：步驟 ${s.id} 只能依賴排在它前面的步驟（${n}）`)
    }
    if (s.kind === 'ai' && !s.task) throw new Error(`任務鏈 ${t.chain}：AI 步驟 ${s.id} 沒有寫 task`)
    if (s.kind === 'code' && !s.run) throw new Error(`任務鏈 ${t.chain}：程式步驟 ${s.id} 沒有寫 run`)
    for (const list of Object.values(s.branch ?? {})) for (const b of list) if (!ids.has(b)) throw new Error(`任務鏈 ${t.chain}：分支引用不存在的步驟 ${b}`)
  }
  // 每一步（直接或間接）依賴的所有步驟。前面已經確認依賴只往前指，所以照順序算一次就好
  const ancestors = new Map<string, Set<string>>()
  for (const s of t.steps) {
    const set = new Set<string>()
    for (const n of s.needs ?? []) {
      set.add(n)
      for (const a of ancestors.get(n) ?? []) set.add(a)
    }
    ancestors.set(s.id, set)
  }
  // 寫正文那一段要能整段挪到套用之後（M7-live-text）：依賴它的步驟只能也是寫正文那一段的任務（不交出新的數值）
  for (const id of textPhaseSteps(t)) {
    const s = t.steps.find((x) => x.id === id)!
    if (s.kind !== 'ai' || !TEXT_PHASE_TASKS.includes(s.task ?? '')) throw new Error(`任務鏈 ${t.chain}：步驟 ${s.id} 依賴寫正文，但它不是寫正文那一段的任務（${TEXT_PHASE_TASKS.join('、')}）；寫正文之後的步驟不交出新的數值（AI_TASKS 2.2 節）`)
  }
  const byId = new Map(t.steps.map((s) => [s.id, s]))
  for (const text of t.steps.filter((s) => s.kind === 'ai' && TEXT_TASKS.includes(s.task ?? ''))) {
    const before = [...ancestors.get(text.id)!].map((id) => byId.get(id)!)
    for (const judge of before.filter((s) => s.kind === 'ai' && JUDGE_TASKS.includes(s.task ?? ''))) {
      const between = before.some((s) => s.kind === 'code' && ancestors.get(s.id)!.has(judge.id))
      if (!between) throw new Error(`任務鏈 ${t.chain}：判定（${judge.id}）與寫正文（${text.id}）之間要隔著程式的步驟（AI_TASKS 2.2 節）`)
    }
  }
}

export class ChainRun {
  readonly id: string
  readonly steps: StepRecord[]
  readonly template: ChainTemplate
  status: ChainStatus = 'idle'
  /** 套用時提交的報告（第一份是這條鏈自己的） */
  reports: Report[] = []
  /** 寫正文那一段（套用之後在背景跑的；M7-live-text）的狀態 */
  textStatus: TextPhaseStatus = 'none'
  /** 寫正文那一段開始過幾次（每開始一次加一；ChainEnv.textBegin、textEnd 帶著它，Game 用它認結果是不是這一次的） */
  textPhase = 0
  private ctx: ChainCtx
  private abort = new AbortController()
  private retryNotes: Record<string, string[]> = {}
  /** 這條鏈開始時的樓層（最近五樓用） */
  readonly floor: number
  /** 每一個 AI 步驟最近一次的輸入（只在記憶體；StepInput） */
  private inputs = new Map<string, StepInput>()
  /** 輸入裡的狀態的複本、也是每一步記下的「那一步開始時的狀態」：一條鏈只複製一次（鏈開始時的狀態套用之前不會變） */
  private stateCopy?: GameState
  /** 鏈開始時收到的狀態（Game 的那一份）。寫正文挪到套用之後時 ctx.state 換成套用前的複本（frozen），打開重來（reopen）時換回來 */
  private readonly live: GameState
  /** 寫正文那一段的步驟（textPhaseSteps） */
  private readonly tail: ReadonlySet<string>
  /** 這一次套用有沒有把寫正文那一段挪到後面（AI 真的會寫才挪） */
  private deferred = false
  /** 套用前的狀態（挪到後面的寫正文讀它；套用之後才有） */
  private frozen?: GameState
  /** 寫正文那一段這一次的取消：停掉（stopText）、重寫（retryText 換一個新的）、打開重來（reopen） */
  private textAbort: AbortController | null = null
  private textJob: Promise<void> = Promise.resolve()
  /** 被重寫換掉的那幾輪（retryText 在寫作中）：還在跑的那一步回來時，用掉的 token 交給 ChainEnv.textSpent */
  private textRetired = new Set<number>()

  constructor(private env: ChainEnv, readonly def: ChainDef, state: GameState, input: unknown, settings: AiSettings) {
    this.id = `c${state.seq.chain + 1}`
    this.floor = state.seq.floor
    this.template = withPolish(def, settings, env.tasks)
    this.tail = textPhaseSteps(this.template)
    this.live = state
    this.steps = this.template.steps.map((s) => ({ id: s.id, kind: s.kind, ...(s.task ? { task: s.task } : {}), status: 'waiting' as StepStatus, marks: [] }))
    this.ctx = { k: env.k, state, settings, input: clone(input), draft: {}, rerolls: {}, chainId: this.id, records: Object.fromEntries(this.steps.map((s) => [s.id, s])) }
    env.track?.(this)
  }

  /** 每一個跑過 AI 的步驟最近一次的輸入（照步驟的順序；唯讀）。 */
  stepInputs(): StepInput[] {
    return this.steps.flatMap((s) => (this.inputs.has(s.id) ? [this.inputs.get(s.id)!] : []))
  }

  /** 存一步的輸入：最外層的值是這條鏈的狀態的，換成同一份複本；其他的深拷貝。 */
  private remember(step: string, task: string, input: unknown, adult: boolean): void {
    const snap = (v: unknown): unknown => (v === this.ctx.state ? (this.stateCopy ??= clone(this.ctx.state)) : clone(v))
    try {
      const copy = input !== null && typeof input === 'object' && !Array.isArray(input)
        ? Object.fromEntries(Object.entries(input as Record<string, unknown>).map(([k, v]) => [k, snap(v)]))
        : snap(input)
      this.inputs.set(step, { step, task, input: copy, adult, state: (this.stateCopy ??= clone(this.ctx.state)) })
    } catch {
      // 複製不了的輸入（照理不會有）不存：試跑只剩樣本，鏈照跑
      this.inputs.delete(step)
    }
  }

  get draft(): Readonly<Record<string, unknown>> {
    return this.ctx.draft
  }

  /** 這條鏈開始時收到的輸入（複本）：問「這條鏈是替哪一筆做的」用（例：Game.unregPaused）。 */
  get input(): unknown {
    return clone(this.ctx.input)
  }

  step(id: string): StepRecord {
    const s = this.steps.find((x) => x.id === id)
    if (!s) throw new Error(`任務鏈 ${this.template.chain} 沒有 ${id} 這一步`)
    return s
  }

  /** 這一步的白話名字（stepName；判定卡、任務鏈列）。 */
  stepName(id: string): string {
    return stepName(this.tpl(id), this.env.tasks)
  }

  /** 這一步是不是寫正文那一段的（套用之後背景跑的那幾步；textPhaseSteps）。 */
  isTextStep(id: string): boolean {
    return this.tail.has(id)
  }

  /** 這一次套用有沒有把寫正文那一段挪到套用之後（AI 真的會寫）。還沒套用是 false。 */
  get textDeferred(): boolean {
    return this.deferred
  }

  /** 寫正文那一段這一次跑完（寫好、失敗、被停掉）；沒有在跑就是已經完成的。永遠不丟錯。 */
  get textDone(): Promise<void> {
    return this.textJob
  }

  private tpl(id: string): StepTemplate {
    return this.template.steps.find((s) => s.id === id)!
  }

  private set(s: StepRecord, status: StepStatus): void {
    s.status = status
    this.env.k.probe.emit('shell/ai/chain', 'chain.step', () => ({ chain: this.id, template: this.template.chain, step: s.id, status, marks: s.marks, result: s.result, error: s.error }))
  }

  private needsMet(s: StepRecord): boolean {
    // 套用：其餘每一步都完成；寫正文挪到後面時不等那一段
    if (s.kind === 'apply') return this.steps.every((x) => x === s || SETTLED.has(x.status) || (this.deferred && this.tail.has(x.id)))
    return (this.tpl(s.id).needs ?? []).every((n) => SETTLED.has(this.step(n).status))
  }

  /**
   * 跑步驟直到不能再跑（include 選這一輪跑哪幾步）。程式步驟出錯丟出去（其餘在跑的等它們結束）。
   * current：這一輪是不是還算數（重寫換了新的一輪時，舊的那一輪回來的結果不寫進步驟）。
   */
  private async pump(include: (s: StepRecord) => boolean, signal: AbortSignal, taskEnv: TaskEnv, current: () => boolean = () => true, stale?: (usage: TokenTally) => void): Promise<void> {
    const inflight = new Map<string, Promise<void>>()
    let codeError: unknown
    for (;;) {
      if (signal.aborted || !current()) break
      let progressed = false
      for (const s of this.steps) {
        if (s.status !== 'waiting' || s.kind === 'apply' || !include(s) || !this.needsMet(s)) continue
        const t = this.tpl(s.id)
        const when = t.when ? this.def.whens?.[t.when] : undefined
        if (t.when && !when) throw new Error(`任務鏈 ${this.template.chain}：沒有 ${t.when} 這個條件`)
        if (when && !when(this.ctx)) {
          this.set(s, 'skipped')
          progressed = true
          continue
        }
        this.set(s, 'running')
        inflight.set(s.id, this.exec(s, t, signal, taskEnv, current, stale).catch((e) => { codeError ??= e }).finally(() => { inflight.delete(s.id) }))
      }
      if (progressed) continue
      if (inflight.size === 0) break
      await Promise.race(inflight.values())
      if (codeError) break
    }
    await Promise.allSettled(inflight.values())
    if (codeError) throw codeError
  }

  /**
   * 寫正文那一段這一次會不會真的問 AI（決定要不要挪到套用之後）：第一個寫正文的步驟還沒跑、條件成立、AI 開著、沒有改用規則、有服務商。
   * 不會問的（走退路，一瞬間就完成）照舊在套用之前跑完：AI 全關時套用的草稿和以前逐位元組相同。
   */
  private tailLive(): boolean {
    const text = this.template.steps.find((t) => this.tail.has(t.id) && t.kind === 'ai' && TEXT_TASKS.includes(t.task ?? ''))
    if (!text) return false
    const s = this.step(text.id)
    if (s.status !== 'waiting' || s.byRules || !(this.tpl(text.id).needs ?? []).every((n) => SETTLED.has(this.step(n).status))) return false
    const when = text.when ? this.def.whens?.[text.when] : undefined
    if (when && !when(this.ctx)) return false
    if (!(this.def.aiEnabled?.(text, this.ctx) ?? true)) return false
    const def = this.env.tasks.get(text.task!)
    if (!def) return false
    const adult = def.adult === true || (this.def.adult?.(this.ctx, text) ?? false)
    return this.env.taskEnv.hub.resolve(this.ctx.settings, def.id, { adult }) !== null
  }

  /** 換成現在的 AI 設定：停在半路、重寫的鏈之後送的請求照新的來源、照現在的開關（S2-1；重試、用規則代替、重擲、重寫前由 Game 叫）。 */
  useSettings(settings: AiSettings): void {
    this.ctx.settings = settings
  }

  /**
   * 跑到不能再跑：全部完成就套用（applied）；有一步失敗、等玩家處理就停下（paused）。
   * 寫正文那一段會問 AI 時，先跑決定結果的步驟、套用，寫正文在背景接著跑（textStatus；結果由 ChainEnv.textEnd 交給 Game），這裡不等它。
   */
  async run(): Promise<ChainStatus> {
    if (this.status === 'applied') return this.status
    this.status = 'running'
    try {
      // 第一段：決定結果的步驟（寫正文那一段先不跑）
      await this.pump((s) => !this.tail.has(s.id), this.abort.signal, this.env.taskEnv)
      if (!this.abort.signal.aborted && this.steps.every((x) => x.kind === 'apply' || this.tail.has(x.id) || SETTLED.has(x.status))) {
        this.deferred = this.tail.size > 0 && this.tailLive()
        // 不會問 AI：寫正文那一段（退路）照舊在套用之前跑完
        if (!this.deferred) await this.pump(() => true, this.abort.signal, this.env.taskEnv)
      }
    } catch (e) {
      this.deferred = false
      this.status = 'paused'
      throw e
    }
    if (this.abort.signal.aborted) {
      this.deferred = false
      return (this.status = 'cancelled')
    }
    const apply = this.steps[this.steps.length - 1]!
    if (!this.needsMet(apply)) {
      this.deferred = false
      return (this.status = 'paused')
    }
    this.set(apply, 'running')
    const hasText = typeof this.def.hasText === 'function' ? this.def.hasText(this.ctx) : this.def.hasText
    const floor = hasText ? this.ctx.state.seq.floor + 1 : Math.max(1, this.ctx.state.seq.floor)
    // 寫正文挪到後面：先留一份套用前的狀態（寫正文讀它，和沒挪的時候讀到的一樣）。
    // 前面的步驟已經留了一份、而且到現在都沒變（判定中別的事都不能做）就用同一份：同一條鏈的步驟共用一份（不變式 1839）
    const frozen = this.deferred ? this.preApply() : undefined
    const draft = this.def.apply(this.ctx)
    apply.status = 'done'
    draft.chain = this.id
    // 問了 AI 而沒成、自動走了退路的步驟（待修 #23；dev/adr/0087 第四節）：日誌留一行讓玩家知道（不是 AI 關著、也不是玩家按了用規則代替）
    const fellBack = this.steps.filter((s) => s.kind === 'ai' && s.status === 'fallback' && s.error && !s.byRules && !this.tail.has(s.id))
    if (fellBack.length > 0) draft.clamps = [...(draft.clamps ?? []), ...fellBack.map((s) => fallbackNotice(this.stepName(s.id), s))]
    // 套用之前每一步的思考（判定、算回報、進不進場景……）跟著報告存（ReportNarration.thinking.judge）；沒有思考就沒有這個鍵
    const judge = this.thinkingOf((s) => !this.tail.has(s.id))
    if (judge !== undefined) draft.narration = { ...draft.narration, thinking: { ...draft.narration?.thinking, judge } }
    // 套用之前跑完的每一步用掉的 token 跟著報告存（dev/adr/0034 第四節）：寫正文挪到後面的，那一段寫完再由 Game 加上去
    const spent = this.usageOf((s) => !this.deferred || !this.tail.has(s.id))
    if (spent) draft.narration = { ...draft.narration, usage: spent }
    draft.changes.push({ op: 'chain', slot: { id: this.id, floor, detail: this.detail() } })
    try {
      this.reports = this.env.commit ? this.env.commit(draft) : commitTurn(this.env.k, this.ctx.state, draft)
    } catch (e) {
      // 套用只寫驗證過的草稿，照理不會失敗；真的失敗時（例：掛鉤接著提交的報告不合法）整個回合不套、狀態完全沒變，這條鏈停下來
      apply.error = { kind: 'code', message: (e as Error).message, details: [] }
      this.set(apply, 'failed')
      this.deferred = false
      this.status = 'paused'
      throw e
    }
    this.set(apply, 'done')
    this.status = 'applied'
    if (this.deferred) {
      this.frozen = frozen
      this.startText()
    }
    return this.status
  }

  /**
   * 存進任務鏈細節的那一份（state.chains 的 detail）：每一步的紀錄，不帶思考（思考在報告上）。寫正文那一段寫完時 Game 用它更新細節。
   */
  detail(): { chain: string; steps: StepRecord[] } {
    return { chain: this.template.chain, steps: this.steps.map((s) => { const { thinking: _t, ...rest } = s; return clone(rest) }) }
  }

  /** 寫正文那一段到目前為止的思考（串流中即時；thinkingOf 的接法）。沒有是 undefined。 */
  textThinking(): string | undefined {
    return this.thinkingOf((s) => this.tail.has(s.id))
  }

  /** 這幾步每一次嘗試用掉的 token 加起來（usageOfAttempts）；都沒有是 null。 */
  private usageOf(pick: (s: StepRecord) => boolean): TokenTally | null {
    return usageOfAttempts(this.steps.filter(pick).flatMap((s) => s.attempts ?? []))
  }

  /** 這幾步的思考接起來：只有一步有就是它的原文，好幾步有就每一段前面標【步驟的名字】。都沒有是 undefined。 */
  private thinkingOf(pick: (s: StepRecord) => boolean): string | undefined {
    const parts = this.steps.filter((s) => pick(s) && typeof s.thinking === 'string' && s.thinking !== '')
    if (parts.length === 0) return undefined
    if (parts.length === 1) return parts[0]!.thinking!
    return parts.map((s) => `【${this.stepName(s.id)}】\n${s.thinking}`).join('\n\n')
  }

  /** 套用前的狀態：前面的步驟留的那一份和現在一樣就用它，不一樣（例：重試已經套用的鏈時更早那幾條的正文寫好了）就另外複製。 */
  private preApply(): GameState {
    const copy = this.stateCopy
    if (copy && JSON.stringify(copy) === JSON.stringify(this.ctx.state)) return copy
    return clone(this.ctx.state)
  }

  /** 讀套用前的狀態組提示詞的環境（寫正文挪到後面時：continuity、世界書、變數讀的和沒挪時一樣）。 */
  private frozenEnv(frozen: GameState): TaskEnv {
    const p = this.env.taskEnv.prompts
    if (!p) return this.env.taskEnv
    const prompts: ComposeEnv = {
      get k() { return p.k }, state: frozen, get defaults() { return p.defaults }, get promptset() { return p.promptset },
    }
    return { ...this.env.taskEnv, prompts }
  }

  /** 同一份環境，只把組提示詞讀的狀態換掉（promptState）。 */
  private stateEnv(taskEnv: TaskEnv, state: GameState): TaskEnv {
    const p = taskEnv.prompts
    if (!p) return taskEnv
    const prompts: ComposeEnv = {
      get k() { return p.k }, state, get defaults() { return p.defaults }, get promptset() { return p.promptset }, ...(p.scene ? { scene: p.scene } : {}),
    }
    return { ...taskEnv, prompts }
  }

  /** 寫正文那一段在背景開始（套用之後、或重寫）。 */
  private startText(): void {
    const frozen = this.frozen!
    const ac = new AbortController()
    this.textAbort = ac
    const phase = ++this.textPhase
    this.textStatus = 'writing'
    this.ctx.state = frozen
    this.stateCopy = frozen
    const taskEnv = this.frozenEnv(frozen)
    const current = (): boolean => this.textAbort === ac
    // 這一輪被重寫換掉之後才回來的那一步：用掉的 token 照樣交出去（textSpent；打開重來的不交）
    const stale = (usage: TokenTally): void => { if (this.textRetired.has(phase)) this.spendText(usage) }
    try { this.env.textBegin?.(this, phase) } catch { /* 觀察者的錯不影響鏈 */ }
    this.textJob = (async () => {
      let end: TextPhaseEnd
      try {
        await this.pump((s) => this.tail.has(s.id), ac.signal, taskEnv, current, stale)
        end = this.textOutcome(ac.signal.aborted)
      } catch (e) {
        const thinking = this.thinkingOf((s) => this.tail.has(s.id))
        const usage = this.usageOf((s) => this.tail.has(s.id))
        end = { status: 'failed', error: { kind: 'code', message: (e as Error)?.message ?? String(e), details: [] }, ...(thinking !== undefined ? { thinking } : {}), ...(usage ? { usage } : {}) }
      }
      // 換了新的一輪（重寫）或打開重來了：這一輪的結果不算
      if (!current() || phase !== this.textPhase) return
      this.textAbort = null
      this.textStatus = end.status
      this.env.k.probe.emit('shell/ai/chain', 'chain.text', () => ({ chain: this.id, template: this.template.chain, phase, status: end.status }))
      try { this.env.textEnd?.(this, end, phase) } catch { /* Game 的錯不影響鏈 */ }
    })()
    // 0eb：這一輪的工作交出去（Game.textsIdle 等它）
    try { this.env.textJob?.(this, this.textJob, phase) } catch { /* 觀察者的錯不影響鏈 */ }
  }

  /** 寫正文那一段跑完之後的結果：寫好（最後一步的正文：潤色有就是潤色的）、失敗、被停掉。 */
  private textOutcome(aborted: boolean): TextPhaseEnd {
    const tail = this.steps.filter((s) => this.tail.has(s.id))
    const thinking = this.thinkingOf((s) => this.tail.has(s.id))
    const usage = this.usageOf((s) => this.tail.has(s.id))
    const th = { ...(thinking !== undefined ? { thinking } : {}), ...(usage ? { usage } : {}) }
    if (aborted) return { status: 'cancelled', ...th }
    const failed = tail.find((s) => s.status === 'failed')
    if (failed || tail.some((s) => !SETTLED.has(s.status))) return { status: 'failed', ...(failed?.error ? { error: clone(failed.error) } : {}), ...th }
    // 和每一條鏈的 apply 同一個取法（polish ?? text）：最後一個有結果的寫正文步驟。走了退路的那一步（潤色沒成功）照抄前一步，
    // 前一步自己寫成的就用前一步的（它的漏寫、沒過格式檢查的記號才留得住）
    const written = tail.filter((s) => this.ctx.draft[s.id] !== undefined).reverse()
    const last = written.find((s) => s.status !== 'fallback') ?? written[0]
    const out = (last ? this.ctx.draft[last.id] : undefined) as { text?: unknown; uncovered?: unknown; unchecked?: unknown } | undefined
    const text = typeof out?.text === 'string' && out.text !== '' ? out.text : undefined
    const uncovered = Array.isArray(out?.uncovered) ? (out!.uncovered as number[]).filter((n) => typeof n === 'number') : []
    const unchecked = Array.isArray(out?.unchecked) ? (out!.unchecked as unknown[]).filter((x): x is string => typeof x === 'string') : []
    // 寫正文那一步的字是斷在半路的（S6-10）：潤色過也一樣可能沒寫完，記號留著
    if (!unchecked.includes(UNCHECKED_CUT) && written.some((s) => (this.ctx.draft[s.id] as { unchecked?: string[] } | undefined)?.unchecked?.includes(UNCHECKED_CUT))) unchecked.push(UNCHECKED_CUT)
    return { status: 'done', ...(text !== undefined ? { text, uncovered, ...(unchecked.length ? { unchecked } : {}) } : { uncovered: [] }), ...th }
  }

  /**
   * 重寫（M7-live-text）：寫正文那一段整段重跑（同一份套用前的狀態、同一份輸入；上一次漏寫的行帶進請求）。正在寫的那一輪先停掉、結果不算。
   * 只有套用時把寫正文挪到後面的鏈可以（textDeferred）；不能回傳 false。
   */
  retryText(): boolean {
    if (this.status !== 'applied' || !this.deferred || !this.frozen) return false
    // 寫作中被換掉（dev/adr/0088）：這一輪不會有 textEnd，已經跑完的那幾步的用量現在交出去，還在跑的那一步回來時交
    if (this.textStatus === 'writing') {
      this.textRetired.add(this.textPhase)
      const spent = this.usageOf((s) => this.tail.has(s.id))
      if (spent) this.spendText(spent)
    }
    this.textAbort?.abort()
    this.textAbort = null
    for (const id of this.tail) {
      const s = this.step(id)
      const notes = [...(s.error?.details ?? [])]
      const uncovered = (s.result as { uncovered?: number[] } | undefined)?.uncovered
      if (uncovered?.length) notes.push(`正文沒有寫到 <results> 的第 ${uncovered.join('、')} 行`)
      const unchecked = (s.result as { unchecked?: string[] } | undefined)?.unchecked
      // 斷在半路的記號是給玩家看的，不是模型寫錯，不帶進重寫的請求
      const wrong = unchecked?.filter((x) => x !== UNCHECKED_CUT)
      if (wrong?.length) notes.push(`上一次的正文沒過格式檢查：${wrong.join('')}`)
      if (notes.length) this.retryNotes[id] = notes
      s.byRules = false
      delete s.thinking
      this.reset(s)
    }
    this.startText()
    return true
  }

  /** 寫正文那一段被換掉時用掉的 token 交給外面（ChainEnv.textSpent）；外面的錯不影響鏈。 */
  private spendText(usage: TokenTally): void {
    try { this.env.textSpent?.(this, usage) } catch { /* Game 的錯不影響鏈 */ }
  }

  /** 停掉寫正文那一段（玩家按停止、回退、讀檔、關掉 AI）：在跑的請求取消，結果是 cancelled（ChainEnv.textEnd）。沒有在寫就什麼都不做。 */
  stopText(): void {
    this.textAbort?.abort()
  }

  private async exec(s: StepRecord, t: StepTemplate, signal: AbortSignal, taskEnv: TaskEnv, current: () => boolean, stale?: (usage: TokenTally) => void): Promise<void> {
    if (t.kind === 'code') {
      const fn = this.def.codeSteps[t.run!]
      if (!fn) throw new Error(`任務鏈 ${this.template.chain}：沒有 ${t.run} 這個程式步驟`)
      try {
        s.result = await fn(this.ctx, t)
      } catch (e) {
        s.error = { kind: 'code', message: (e as Error).message, details: [] }
        this.set(s, 'failed')
        throw e
      }
      if (this.ctx.rerolls[s.id]) s.rerolls = this.ctx.rerolls[s.id]
      this.ctx.draft[s.id] = s.result
      this.set(s, 'done')
    } else {
      const def = this.env.tasks.get(t.task!)
      if (!def) throw new Error(`任務鏈 ${this.template.chain}：沒有 ${t.task} 這個 AI 任務`)
      const enabled = this.def.aiEnabled?.(t, this.ctx) ?? true
      const adult = this.def.adult?.(this.ctx, t) ?? false
      const input = this.def.aiInput(t, this.ctx)
      this.remember(s.id, def.id, input, adult || def.adult === true)
      delete s.thinking
      // 串流（M7-live-text）：思考接在這一步上（換一次嘗試就重來），每一個事件都告訴 Game
      const onStream = (ev: TaskStreamEvent): void => {
        if (!current()) return
        if (ev.type === 'attempt') delete s.thinking
        else if (ev.type === 'thinking') s.thinking = (s.thinking ?? '') + ev.text
        this.env.stream?.(this, s, ev)
      }
      const ps = taskEnv.prompts?.state && this.def.promptState ? this.def.promptState(t, this.ctx, taskEnv.prompts.state) : null
      const outcome = await runTask(ps ? this.stateEnv(taskEnv, ps) : taskEnv, def, input, { settings: this.ctx.settings, chain: this.id, step: s.id, ...(adult ? { adult: true } : {}) }, {
        signal, forceFallback: !enabled || !!s.byRules, previousError: this.retryNotes[s.id], softFail: this.def.softFail?.(t, this.ctx) ?? false, onStream,
      })
      // 換了新的一輪（重寫）：這一次的結果不寫進步驟；用掉的 token 交給 stale（被重寫換掉的那一輪才記，dev/adr/0088）
      if (!current()) {
        const spent = usageOfAttempts(outcome.attempts)
        if (spent) stale?.(spent)
        try { this.env.stepLost?.(runOf(this.ctx.state), def.id, outcome) } catch { /* 記帳的錯不影響鏈 */ }
        return
      }
      delete this.retryNotes[s.id]
      s.attempts = outcome.attempts
      s.model = outcome.model
      s.error = outcome.error
      s.clamps = outcome.clamps.length ? outcome.clamps : undefined
      s.marks = [...(outcome.clamps.length ? ['clamped'] : []), ...outcome.marks]
      if (outcome.thinking !== undefined) s.thinking = outcome.thinking
      if (outcome.status === 'failed') return void this.set(s, 'failed')
      if (outcome.status === 'done') delete s.error
      s.result = outcome.value
      this.ctx.draft[s.id] = outcome.value
      this.set(s, outcome.status)
    }
    // 分支：沒被選到的那幾段略過
    if (t.branch) {
      const r = s.result as { branch?: unknown } | undefined
      const key = String(r && typeof r === 'object' && 'branch' in r ? r.branch : s.result)
      const chosen = new Set(t.branch[key] ?? [])
      for (const list of Object.values(t.branch)) for (const id of list) if (!chosen.has(id) && this.step(id).status === 'waiting') this.set(this.step(id), 'skipped')
    }
  }

  /** 直接或間接依賴這一步的所有步驟（含 apply）。 */
  dependents(id: string): string[] {
    const out = new Set<string>()
    let grew = true
    while (grew) {
      grew = false
      for (const t of this.template.steps) {
        if (out.has(t.id) || t.id === id) continue
        if ((t.needs ?? []).some((n) => n === id || out.has(n))) {
          out.add(t.id)
          grew = true
        }
      }
    }
    return [...out, ...this.template.steps.filter((t) => t.kind === 'apply').map((t) => t.id)]
  }

  private reset(s: StepRecord): void {
    delete this.ctx.draft[s.id]
    delete s.result
    delete s.error
    delete s.clamps
    delete s.attempts
    s.marks = []
    this.set(s, 'waiting')
  }

  /**
   * 這個請求本身成不成立（不看這條鏈是不是已經套用：已經套用的由 Game 先回退那一次套用再打開）。
   * 不成立就回傳原因（給玩家看的句子）。純粹的檢查，什麼都不改：Game 在動任何東西之前先問這個。
   * 寫正文挪到套用之後的那幾步（M7-live-text）：重試就是重寫（Game.rewriteText，不回退套用）；不能用規則代替、不能重擲。
   */
  requestBlock(kind: StepRequest, id: string): string | null {
    const s = this.steps.find((x) => x.id === id)
    if (!s) return `任務鏈 ${this.template.chain} 沒有 ${id} 這一步`
    if (this.status === 'running') return '這條鏈還在跑。'
    if (this.status === 'cancelled') return '這條鏈已經取消了。'
    if (this.status === 'applied' && this.deferred && this.tail.has(id)) {
      if (kind !== 'retry') return '正文在套用之後才寫：可以停止或重寫，不能用規則代替或重擲。'
      return this.frozen ? null : '這一段正文不能重寫。'
    }
    if (kind === 'reroll') return (this.def.rerollable ?? []).includes(id) ? null : '這一步不是擲骰，不能重擲。'
    if (kind === 'rules') return s.kind === 'ai' ? null : '只有 AI 的步驟可以用規則代替。'
    return s.kind === 'apply' ? '套用不能單獨重試。' : null
  }

  /** 這一步現在能不能重試；不能就回傳原因（給玩家看的句子）。已經套用的鏈要先由 Game 回退那一次套用。 */
  retryBlock(id: string): string | null {
    this.step(id)
    if (this.status === 'applied') return '這條鏈已經套用了；只有最新一樓可以先回退這一次套用再重試。'
    return this.requestBlock('retry', id)
  }

  private invalidate(id: string, extraNotes: string[] = []): void {
    const block = this.retryBlock(id)
    if (block) throw new Error(block)
    const s = this.step(id)
    // 手動重試時把被夾掉的值、漏寫的那幾行帶進下一次請求（AI_TASKS 5.3 節）
    const notes = [...extraNotes, ...(s.error?.details ?? []), ...(s.clamps ?? []).map((c) => `${c.path}：原本的值 ${JSON.stringify(c.from)}，上限 ${JSON.stringify(c.limit ?? '')}，夾過的值 ${JSON.stringify(c.to)}`)]
    const uncovered = (s.result as { uncovered?: number[] } | undefined)?.uncovered
    if (uncovered?.length) notes.push(`正文沒有寫到 <results> 的第 ${uncovered.join('、')} 行`)
    const unchecked = (s.result as { unchecked?: string[] } | undefined)?.unchecked
    if (unchecked?.length) notes.push(`上一次的正文沒過格式檢查：${unchecked.join('')}`)
    if (notes.length) this.retryNotes[id] = notes
    this.reset(s)
    for (const d of this.dependents(id)) this.reset(this.step(d))
  }

  /** 重試一步：重跑這一步，以及所有依賴它的後面幾步。 */
  retry(id: string): Promise<ChainStatus> {
    this.invalidate(id)
    this.step(id).byRules = false
    return this.run()
  }

  /** 用規則代替：這一步改走程式的退路；依賴它的後面幾步一樣失效重跑。 */
  useRules(id: string): Promise<ChainStatus> {
    const block = this.requestBlock('rules', id)
    if (block) throw new Error(block)
    this.invalidate(id)
    this.step(id).byRules = true
    return this.run()
  }

  /** 重擲：換一顆骰子，依賴它的後面幾步失效重跑。每次重擲都記一筆。 */
  reroll(id: string): Promise<ChainStatus> {
    const block = this.requestBlock('reroll', id)
    if (block) throw new Error(block)
    // 上一次沒寫出結果的步驟（重擲之後斷線、被拒絕）沿用更早那一次的：重擲只換骰子，屬性與 DC 照原本的（S2-4）
    this.ctx.prior = { ...this.ctx.prior, ...this.ctx.draft }
    this.invalidate(id)
    this.ctx.rerolls[id] = (this.ctx.rerolls[id] ?? 0) + 1
    return this.run()
  }

  /**
   * 已經套用的鏈要重試：呼叫的人先把狀態回退到套用前，再用這個把鏈打開。
   * 寫正文挪到後面的（M7-live-text）：那一段停掉、結果不算（不會再叫 textEnd），那幾步回到等著，下一次套用時重新決定挪不挪。
   */
  reopen(): void {
    if (this.status !== 'applied') return
    this.textAbort?.abort()
    this.textAbort = null
    this.textPhase++
    this.textStatus = 'none'
    if (this.deferred) for (const id of this.tail) { const s = this.step(id); delete s.thinking; this.reset(s) }
    this.deferred = false
    this.frozen = undefined
    this.ctx.state = this.live
    this.status = 'paused'
    this.reports = []
    this.step(this.steps[this.steps.length - 1]!.id).status = 'waiting'
  }

  /** 取消：玩家回退、離開這個畫面、關掉 AI。進行中的步驟標成失敗，原因是「取消」。寫正文那一段（套用之後的）用 stopText。 */
  cancel(): void {
    this.abort.abort()
  }
}

/** 開了潤色的鏈：text 之後、apply 之前多一步 polish。 */
function withPolish(def: ChainDef, settings: AiSettings, tasks: TaskRegistry): ChainTemplate {
  const t = def.template
  if (!settings.ai || !settings.polish[def.code] || !tasks.get('polish') || !t.steps.some((s) => s.id === 'text') || t.steps.some((s) => s.id === 'polish')) return t
  const steps = [...t.steps]
  steps.splice(steps.length - 1, 0, { id: 'polish', kind: 'ai', task: 'polish', needs: ['text'] })
  return { ...t, steps }
}
