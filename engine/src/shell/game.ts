// L7 外殼：一局遊戲的門面。ui 的 store 包住的就是這個：呼叫它的動作、拿回報告、把狀態交給畫面。
// 這裡不寫規則，只把核心、功能、AI 任務鏈、存檔與回退接在一起。

import type { BattleInput, BattleSide, BattleState, Change, GameState, Launch, LogArchive, Origin, Report, ReportDraft, ReportNarration, ReportRewind, ReportText, SegmentId, SnapshotSlot, TokenTally, Weekday } from '../core/types'
import type { Feature, Kernel } from '../core/kernel'
import { contentWarnings } from '../core/kernel'
import type { ContentPack } from '../core/content/registry'
import type { WorldPack } from '../core/content/pack'
import { Probe } from '../core/state/probe'
import { ActionBlocked } from '../core/action/action'
import type { IntentCtx } from '../core/action/intents'
import type { FormCtx, FormOut } from '../core/action/forms'
import { TEXT_FILL_ACTION, numericDiff } from '../core/action/texts'
import type { GuideLog, GuideMark } from '../core/state/guides'
import { GUIDE_ACTION, guideCarryChanges, guideLog, guideWouldChange, withGuide } from '../core/state/guides'
import type { PendingItem } from '../core/state/pending'
import { pendingList } from '../core/state/pending'
import type { LogUsage } from '../core/state/archive'
import { ARCHIVE_BATCH, LOG_KEEP_DEFAULT, archiveReports, carryArchive, logArchiveOf, logKeepAnswers, logKeepOf, logUsage } from '../core/state/archive'
import type { ActionInput } from '../core/action/kinds'
import { battleSetupWithOrigin } from '../core/action/coreActivities'
import { commitTurnIn, turnEndIn, turnLaunchedIn } from '../core/action/turn'
import type { BattleSetup } from '../core/battle/setup'
import type { GridDir } from '../core/grid/model'
import type { GridFollowUp } from '../core/grid/registry'
import type { GridWalkBlocked, OpenMapOpts } from '../core/grid/walk'
import type { GridView } from '../core/grid/view'
import type { PeopleOpt } from '../core/grid/people'
import { GridBlocked, gridHere, gridWalk, openMap } from '../core/grid/walk'
import { gridView } from '../core/grid/view'
import type { BattleOptions } from '../core/battle/step'
import { BattleBlocked, abortBattle, battleAct, battleAuto, battleOptions, pendingDefeat, startBattle } from '../core/battle/step'
import { modeOf, statusRevealed, statusRuleOf } from '../core/battle/rules'
import type { BattleView } from '../core/battle/registry'
import { BattleRun } from '../core/battle/run'
import type { ShownBattle } from '../core/battle/shown'
import { shownBattle } from '../core/battle/shown'
import { blankState } from '../core/state/blank'
import { newRunId } from '../core/state/run'
import type { CommitTx } from '../core/state/commit'
import { commitAtomic, commitReport, commitReportAll } from '../core/state/commit'
import { foldedInto } from '../core/state/fold'
import { sanitizeRules } from '../core/state/saveRules'
import { tagsAllowed } from '../core/rules/versions'
import { clone, readGuard, replaceInPlace, shareFrozen } from '../core/util/clone'
import { isRecord } from '../core/util/sanitize'
import type { TextFold } from '../core/util/script'
import { daysUntilWeekday, segmentOf, segmentWeekdayOf, weekdayOf } from '../core/util/time'
import type { ChainEnv, ChainStatus, StepRecord, StepRequest, TextPhaseEnd } from './ai/chain'
import { ChainRegistry, ChainRun, TEXT_PHASE_TASKS } from './ai/chain'
import type { DegreeOutcome } from '../core/action/action'
import type { JudgingView, LiveText } from './live'
import { judgingOf, shownText } from './live'
import type { FillTrack } from './filler'
import type { SceneInput, SceneSetup } from '../features/scene'
import { questPlaceUses } from '../features/quest/triggers'
import { sceneAct, sceneInterrupt, sceneNext, sceneRawOf, sceneSkip } from '../features/scene'
import type { BattleEndInput } from './battle'
import { BATTLE_ROUND_SLOT, battleEndChain, battleRoundProse } from './battle'
import { RENAMED_CHAINS, draftChains } from './draftChains'
import type { NarratedInput } from './narrated'
import { NARRATED_CHAIN, NARRATED_GATE_CHAIN, narratedChain } from './narrated'
import { hasAiGate } from './ai/eventGate'
import { narrateInputOfReport } from './pastNarrate'
import type { NarrateInput, NarrateOutput } from './ai/freeAction'
import { dealChain, freeActionChain, registerFreeActionTasks } from './ai/freeAction'
import { OPENING_MODE, openingCovered, openingInputOf, openingReports } from './opening'
import type { AdultActionInput, SceneRoundInput, SceneRoundMode } from './ai/sceneChains'
import { ADULT_ACTION_CHAIN, DIRECTION_MAX, SCENE_ROUND_CHAIN, adultActionChain, aiTurnNeeded, sceneRoundChain } from './ai/sceneChains'
import { registerSceneTasks } from './ai/sceneTasks'
import type { PartChainInput } from './ai/partChain'
import { PART_CHAIN, partChain } from './ai/partChain'
import { PART_TASK, registerPartTask } from './ai/partTask'
import { INTENT_TASK, registerIntentTask } from './ai/intentTask'
import { registerTextTask } from './ai/textTask'
import { registerPromptReviewTask } from './ai/promptReview'
import { registerQuestDesignerTask } from './ai/questDesigner'
import { registerSeriesDesignerTask } from './ai/seriesDesigner'
import { TextFiller } from './texts'
import { FormFiller } from './forms'
import { registerFormTasks, formTaskInput } from './ai/formTask'
import { registerBuiltinData, registerBuiltinDescribers } from './ai/promptData'
import { GameImages } from './image/images'
import { registerImageTasks } from './image/tasks'
import { textParagraphs } from './image/report'
import { runOf } from './image/versions'
import type { ImageProviderFactory, ImageProviderId, ImageSource, ImageStore } from './image/types'
import { deliverBlock, deliverDraft } from '../features/unreg'
import type { Provider, ProviderFactory, ProviderId, ProviderSource } from './ai/provider'
import { Limiter, aiFailReasons } from './ai/provider'
import type { AiSettings } from './ai/settings'
import { ProviderHub, formOn, intentOn, partAiOf, sanitizeAiSettings, sceneAiOf } from './ai/settings'
import type { TaskEnv, TaskOutcome, TaskStreamEvent } from './ai/tasks'
import { IDLE_TIMEOUT_MS, TaskRegistry, UNCHECKED_CUT, runTask, usageOfAttempts } from './ai/tasks'
import { GamePrompts, RECENT_FLOORS, RECENT_RUNS_MAX } from './ai/promptRuntime'
import { registerBuiltinVars } from './ai/vars'
import type { SaveMeta } from './save'
import { SAVE_VERSION, packSave, saveMeta, snapshotText, unpackSave } from './save'
import type { SaveImage } from './save'
import { UndoStack } from './undo'
import { WorkSet } from './work'
import type { LoadReport } from './packs'
import { compareSavePacks, loadWorld, packWarnings, packsAfterLoad } from './packs'
import type { PackRef } from '../core/types'
import type { AudioCue, AudioManifest, MusicContext, MusicPick } from './audio'
import { audioManifest, cuesOf, musicContextOf, musicFor } from './audio'
import type { FxCue } from './fx'
import { fxOf } from './fx'

export interface GameOptions {
  features?: Feature[]
  /** 內建的內容（規則包、基本世界；舊的 ContentPack 當規則包），照順序載入。有錯整批丟出 */
  content?: Array<ContentPack | WorldPack>
  /**
   * 玩家的世界包（role 是 player），照玩家排的順序疊在內建的後面（DATA 第 15 節；M7-core-pack）。寫錯的筆逐筆剔除、不丟錯，結果在 Game.loadReport。
   * 從瀏覽器讀進來的原樣傳進來就好：manifest 不合格的整包不套
   */
  packs?: readonly unknown[]
  /** 共用的探針（逐筆剔除每一輪的 kernel、換包之後的 kernel 都用它；測試可以先 start 再建 Game）。沒給就新建一個 */
  probe?: Probe
  /** AI 的設定物件（cpp-ai-v1 的形狀）；引擎不碰 localStorage */
  ai?: unknown
  /** 模型來源，鍵是來源的名字 */
  sources?: Record<string, ProviderSource>
  /** 假的服務商：沒有金鑰（或那一家還沒接上）的任務用它；給 null 就是走退路 */
  fakeProvider?: Provider | null
  /**
   * 真的服務商（M7-ai-core 第 5 項）：照 provider id 注入，寫進 hub.factories。ui 的 PROVIDERS（ui/src/ai/providers/）傳進來；引擎自己不 import 任何 SDK。
   * 沒注入的那一家照舊用假的服務商
   */
  providers?: Partial<Record<ProviderId, ProviderFactory>>
  /** 時鐘（毫秒）：只用來記每一次請求花了多久。測試給固定的 */
  now?: () => number
  idleTimeoutMs?: number
  /** 等一段時間（rate_limit 的 retry-after；TaskEnv.sleep）。測試給不真的睡的；沒給用 setTimeout */
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>
  /** 嚴格模式：檢查掛鉤有沒有偷改狀態 */
  strict?: boolean
  /**
   * 生圖的服務（M7-image-core；PROMPTS 第 10 節）：照 provider id 注入（ui 的 ComfyUI、NovelAI、OpenAI 圖片；測試的 fake）。引擎自己不 import 任何套件。
   * 沒注入時 Game.images 照樣在，加進佇列的工作直接失敗（「還沒有設定生圖服務。」）
   */
  imageProviders?: Partial<Record<ImageProviderId, ImageProviderFactory>>
  /** 存圖的地方（ui 用 IndexedDB 實作）；沒給用記憶體的 */
  imageStore?: ImageStore
  /** 生圖的來源，鍵是來源的名字（有金鑰：不進存檔、不進佇列的快照） */
  imageSources?: Record<string, ImageSource>
  /** 生圖的設定（ImageSettings 的原樣；跟著瀏覽器、不進存檔） */
  imageSettings?: unknown
  /** 生圖的提示詞（提示詞組的 image 那一塊；M7-core-prompts 之前是 shell/image/prompts.ts 的暫時格式）。缺的欄位用 imageDefaults */
  imagePrompts?: unknown
  /**
   * 生圖提示詞的預設（M7-image-fix 第 2 項）：介面把 engine/data 的 IMAGE_DEFAULTS（engine/data/image/，格式見那裡的 README）傳進來；引擎不 import engine/data。
   * 沒給用程式裡的 DEFAULT_IMAGE_PROMPTS。和玩家的提示詞組走同一套清理（sanitizeImageDefaults；年齡段只收 18 以上的段）
   */
  imageDefaults?: unknown
  /**
   * 提示詞的預設（M7-core-prompts；dev/adr/0024 D4）：介面把 engine/data/prompts 的 PROMPT_DEFAULTS 傳進來（格式見那裡的 README；引擎不 import engine/data）。
   * 沒給：每個任務照程式裡的退路文字送（M7-prompt-data 之前的樣子）
   */
  promptDefaults?: unknown
  /** 舊版的預設（engine/data/prompts 的 PROMPT_HISTORY）：三方比較用（Game.prompts.defaultsAt） */
  promptHistory?: unknown
  /** 玩家目前用的提示詞組（cpp-promptset；存在瀏覽器）。照原樣用，只清結構；之後用 Game.prompts.use 換 */
  promptset?: unknown
  /**
   * 繁簡不分的比對鍵（0ks-engine；dev/adr/0129；core/util/script.ts）：ui 注入逐字轉成簡體（ui/src/i18n/script.ts 的 textKey），引擎不 import 字典。
   * 放進每一個 kernel（k.textFold，換包重建的也一樣）：AI 回傳的名字、照抄的一段字對不上資料的原文時比它。不分 AI 的輸出語言一律注入（原文先比，對得上的照舊）。
   * 沒給時只比原文
   */
  textFold?: TextFold
}

/**
 * 一次行動的結果。兩種「做不成」分開，不共用同一個字：
 * - refused：行動本身被擋下（還沒有主角、條件不符……）。reason 是給玩家看的原因。狀態不變、不留回退、沒有鏈可以重試。
 * - paused：鏈跑到一半有一步失敗，停下來等玩家重試、重擲或改用規則（任務鏈列展開那一步）。狀態還沒有被改。
 * 其餘：applied（套用了）、cancelled（被取消：回退、讀檔、關掉 AI）。
 */
export type ActStatus = ChainStatus | 'refused'

export interface ActResult {
  status: ActStatus
  run: ChainRun
  /** 套用時提交的報告；還沒套用時是空的 */
  reports: Report[]
  /** status 是 refused 時：擋住的原因（給玩家看的完整句子） */
  reason?: string
  /** 提醒（玩家寫的寫法指令被截到 200 字、AI 關著指令用不到）；沒有提醒就沒有這個鍵 */
  notices?: string[]
}

export interface ActOptions {
  /** 有步驟失敗、要等玩家處理時，自動改用規則（沒有畫面的測試與批次用） */
  autoRules?: boolean
  /** 只用在成人場景（sceneStep、sceneFinish）：這一步完全不問 AI，照功能的純函式走（等 AI 太久時玩家按「改用規則繼續」；0bj）。其餘入口忽略 */
  rulesOnly?: boolean
}

export interface CommitOptions {
  /** 回退選單上這一步的名字；沒給用報告的摘要 */
  label?: string
  /**
   * 併進最新一樓：不另留一步回退（AI_TASKS 5.5 節：沒有正文的鏈算在當時最新的那一樓）。
   * 回退一步時，這一份跟著它前面那一步一起收回。買東西的帳、坐車的時間這類沒有正文的結算用這個。
   */
  attach?: boolean
  /** false：這份報告不是一個「回合」，不跑回合結束的流程（turn.end）。戰鬥裡的每一步用這個；戰鬥結束那一份才算一個回合 */
  turn?: boolean
}

/** commitNarrated 的選項（dev/adr/0016 第二節）。 */
export interface NarratedOptions extends ActOptions {
  /** 寫正文的模式（new、continue、rewrite……；AI_TASKS 3.1 節）：給 narrate 任務的 mode */
  mode: string
  /** 回退選單上這一步的名字；沒給用報告的摘要 */
  label?: string
  /** 併進最新一樓：不另留一步回退（同 CommitOptions.attach；買東西的帳、坐車的時間這類） */
  attach?: boolean
  /**
   * 玩家寫的寫法指令（戰敗事件的正文；COMBAT_SYSTEM 8.3 節）：最多 200 字，超過截斷並提醒；原樣放進寫正文的 <direction>，我們這端不篩選、不改寫、不提示
   * （使用者 2026-11-25）；AI 關著時不收、回傳提醒。只影響經過與文風，結果與分支不受影響。
   */
  direction?: string
}

/** 成人場景的一個入口（sceneBegin、sceneStep、sceneFinish）的結果。 */
export interface SceneResult {
  status: ActStatus
  /** 提交的報告；沒有提交（被擋下、停在半路）是空的 */
  reports: Report[]
  reason?: string
  /** 有走任務鏈時的那一條（任務鏈列看得到每一步） */
  run?: ChainRun
  /** 提醒：玩家寫的指令被截斷、AI 關著指令用不到 */
  notices: string[]
  /** 這一步之後場景結束了 */
  ended: boolean
  /** sceneBegin：這一步之後場景開起來了（可能進場景的行動，scene_gate 不讓進時是 false） */
  started?: boolean
}

/** 成人場景的 AI 走到哪裡：pure 沒有 AI（照功能的純函式）；text 只有結束之後整場的正文；closing 加上進場與收尾；full 加上每回合。 */
export type SceneRoute = 'pure' | 'text' | 'closing' | 'full'

/** sceneBegin 的選項：origin 與 label 只用在直接給場景設定的那一種；ActOptions 用在走任務鏈的那一種。 */
export interface SceneBeginOptions extends ActOptions {
  origin?: Origin
  label?: string
}

/** sceneFinish 的選項：怎麼結束（預設玩家按停下）、玩家寫的寫法指令（略過時填；最多 200 字）。 */
export interface SceneFinishOptions {
  how?: 'stop' | 'skip' | 'interrupt'
  direction?: string
}

/** 戰鬥裡一步的結果：refused 是這一步做不成（reasons 一條一條列出缺的條件），狀態不變。 */
export interface BattleStepResult {
  status: 'applied' | 'refused'
  reports: Report[]
  reasons?: string[]
  /** 這一步之後戰鬥分出結果了：接著呼叫 finishBattle */
  over: boolean
}

/** 任務鏈列上一步的三個按鈕各自能不能按：null 是可以，字串是不能按的原因。 */
export interface StepActions {
  retry: string | null
  useRules: string | null
  reroll: string | null
}

/** 不寫在任務鏈步驟上的一個任務跑完了（Game.onAsked）：送出時是哪一局、哪個任務、每一次請求的紀錄。 */
export interface AskedTask {
  /** 送出時那一局的 id（GameState.run；舊存檔沒有就是種子） */
  run: string
  task: string
  outcome: Pick<TaskOutcome<unknown>, 'status' | 'attempts' | 'clamps'>
}

/** Game.readIntent 的結果：picks 一定過得了判讀的清單（AI 交的經過 k.intents.check；退路是功能宣告的 fallback）。 */
export interface IntentResult {
  picks: Record<string, string[]>
  /** ai：AI 交的、驗證過；fallback：用了功能宣告的退路（AI 關著、這個判讀被關掉、沒有服務商、逾時、被拒絕、驗證不過、玩家沒寫字） */
  source: 'ai' | 'fallback'
  /** 走退路是因為 AI 試過了卻沒成（驗證不過的每一條、或失敗的原因）；AI 沒有被問（關著、被關掉）時沒有這個鍵 */
  problems?: string[]
}

/** Game.readForm 的結果：value 一定過得了那張表（AI 交的經過驗證；退路是功能宣告的 fallback，可以是 null：沒有東西）。 */
export interface FormResult {
  value: FormOut | null
  /** ai：AI 交的、驗證過；fallback：用了功能宣告的退路（AI 關著、這張表被關掉、沒有服務商、對象不在了、逾時、被拒絕、驗證不過） */
  source: 'ai' | 'fallback'
  /** 走退路是因為 AI 試過了卻沒成（驗證不過的每一條、或失敗的原因）；AI 沒有被問時沒有這個鍵 */
  problems?: string[]
}

/** Game.moreText 的模式（PROMPTS 5.2 節；AI_TASKS 3.23 節）：continue 接著寫、rewrite 照意圖重寫。 */
export type MoreTextMode = 'continue' | 'rewrite'

/** Game.moreText 的結果。 */
export interface MoreTextResult {
  /**
   * applied：寫回去了（report 是那一份 text.fill）；skipped：AI 關著、寫正文被關掉、沒有服務商（不發請求）；failed：AI 試了沒成（problems）；
   * refused：現在不能做（reason：沒有這份報告、沒有正文可以續寫、鏈還在跑、被活動擋住、重寫沒寫意圖）；stale：回來時那一份已經不在或正文已經換了
   */
  status: 'applied' | 'skipped' | 'failed' | 'refused' | 'stale'
  report?: Report
  reason?: string
  problems?: string[]
}

/** 續寫的時候正文之間的接縫。 */
export const MORE_TEXT_JOIN = '\n\n'

type Listener = (state: GameState, reports: Report[]) => void

/** Game.audio：聲音的四個唯讀函式（shell/audio）。 */
export interface GameAudio {
  /** 一串新提交的報告 → 音效提示 */
  cues(reports: readonly Report[]): AudioCue[]
  /** 現在的音樂情境；o.title 是標題畫面 */
  context(o?: { title?: boolean }): MusicContext
  /** 候選的音樂與環境音槽；沒給情境就用現在的 */
  music(ctx?: MusicContext): MusicPick
  /** 每一槽、素材、預載群組、總設定、製作名單 */
  manifest(): AudioManifest
}

/** 報告的 launch 最多連開幾層（開出來的活動的開始報告自己又帶 launch……）；超過丟錯，防止兩個功能互相觸發個沒完（dev/adr/0016 第二節）。 */
export const MAX_LAUNCH_DEPTH = 4

/** 找不到那種快照的原因（給玩家看的完整句子）。 */
const noSnapshotOfKind = (kind: string): string => `沒有「${kind}」這種快照，回不去。`

/** 判定中（最新一條鏈還在決定結果）擋住別的事的原因（M7-live-text）。 */
export const JUDGING_BLOCK = '正在判定，等它結束。'

/** 寫正文的即時登錄表的一筆（Game.live；M7-live-text）。view 是交給畫面的那一份。 */
interface LiveEntry {
  view: LiveText
  /** 每開始一次換一個：回來的結果對不上就丟掉（同一個 id 的報告回退之後可能是另一份） */
  token: number
  /** 任務鏈的寫正文那一段（套用之後背景跑的）；從報告重寫、散文槽沒有 */
  run?: ChainRun
  phase?: number
  /** 前一步寫好的正文（換到潤色時，潤色的字還沒進來之前顯示它） */
  base: string
  /** 正在串流的這一次嘗試的原文 */
  raw: string
  rawStep?: string
  /** 開始寫之前那一份報告已經有正文了（寫回去之後不再叫自動插圖） */
  hadText: boolean
  /** 散文槽：開始寫的時候那一份報告在（之後不在了＝回退掉了，這一筆也拿掉） */
  hadReport?: true
  /** 從報告重寫的取消 */
  abort?: AbortController
  /** 從報告重寫、散文槽這一次結束 */
  done: Promise<void>
}

/** 一份報告的正文是怎麼回事（Game.textInfo；M7-engine-followups-3 第 8 項）。 */
export interface TextInfo {
  status: 'written' | 'writing' | 'missing' | 'quiet' | 'off' | 'none'
  /** 這一份沒有算新的一樓、併進上一樓（自己有一段正文、正在寫或本來要寫的那一份是 false：它是獨立的一段；0dr） */
  merged: boolean
  /** 沒有正文的原因（一句話）；有正文、正在寫是 null */
  why: string | null
  /** 走的那一條鏈（模板 id）與名字；查不到是 null */
  chain: string | null
  chainName: string | null
  /**
   * 這一份併進了開場白（0cw；dev/adr/0095）：寫著正文、或正在寫的那一份（錨，narration.covers 列了這一份）的 id。畫面不另列這一則，讀錨的正文；
   * 錨沒有正文（AI 關著、寫失敗、被停掉）時沒有這個鍵，照舊一則一則列。
   */
  coveredBy?: string
}

/** 寫好、要寫回報告的正文（判定中先留著）。 */
interface TextPatch {
  key: string
  token: number
  report: string
  /** 報告的 chain 要是這個（任務鏈寫的） */
  chain?: string
  text?: string
  uncovered?: number[]
  /** 沒過格式檢查（EP (c)） */
  unchecked?: string[]
  thinking?: string
  /** 這一段用掉的 token（寫進 narration.usage，往上加；dev/adr/0034 第四節） */
  usage?: TokenTally
  run?: ChainRun
  /** 從報告重寫：開始時那一份的正文（回來時被換過就不寫） */
  expect?: string
  /**
   * 只記用量（dev/adr/0088）：寫正文沒寫成、被停掉、被換掉、寫好卻沒寫回去的那幾次用掉的 token（spendUsage）。值是那時的局號（Game.gen）：
   * 開新局、讀檔之後才輪到的不記。這一種不看 key、token，不動即時正文，也不寫正文
   */
  spend?: number
}

/** 散文槽沒寫回去的原因（Filler 的 FillSkip）→ 給玩家看的句子。 */
const FILL_WHY: Record<string, string> = {
  blocked: '現在不能寫回去。', gone: '那一段已經不在了。', empty: '沒有東西要寫。', numbers: '寫回去會動到數字，丟掉了。', rejected: '寫不回去。', bad_apply: '寫不回去。', bad_ops: '寫不回去。',
}

/** 報告的索引：id → 那一份（同一個 id 取前面那一份，和 find 一樣）；被併進開場白的 id → 列了它、沒被收回的錨（照紀錄的順序）。 */
interface ReportIndex { n: number; byId: Map<string, Report>; covering: Map<string, Report[]> }
/** 任務鏈的索引：id → 第一筆的位置；樓層 → 這一樓第一筆的位置。 */
interface ChainIndex { n: number; at: Map<string, number>; floor: Map<number, number> }

/**
 * 日誌一次會替每一則各問一遍 textInfo（P6）：索引一份狀態只建一次，每一則不再各自從頭找。
 * 鍵是陣列本身，不是 state（state 是同一個物件、內容整份換）：提交、正文寫回、重寫、續寫、收進封存、回退、重做、讀檔、開新局都是在複本上改完再整份換進去
 * （commitAtomic、replaceInPlace），陣列一定是新的，舊的索引自然用不到。則數對不上（有人原地加減）也重建。
 * 只記狀態裡的東西：即時正文（live）會原地變，語言與設定也不在狀態裡，問的時候才看。
 */
const REPORT_INDEX = new WeakMap<readonly Report[], ReportIndex>()
const CHAIN_INDEX = new WeakMap<GameState['chains'], ChainIndex>()

function reportIndexOf(reports: readonly Report[]): ReportIndex {
  const had = REPORT_INDEX.get(reports)
  if (had?.n === reports.length) return had
  const x: ReportIndex = { n: reports.length, byId: new Map(), covering: new Map() }
  for (const r of reports) {
    if (!x.byId.has(r.id)) x.byId.set(r.id, r)
    if (r.retracted) continue
    for (const id of new Set(r.narration?.covers?.reports)) {
      const list = x.covering.get(id)
      if (list) list.push(r)
      else x.covering.set(id, [r])
    }
  }
  REPORT_INDEX.set(reports, x)
  return x
}

function chainIndexOf(chains: GameState['chains']): ChainIndex {
  const had = CHAIN_INDEX.get(chains)
  if (had?.n === chains.length) return had
  const x: ChainIndex = { n: chains.length, at: new Map(), floor: new Map() }
  chains.forEach((c, i) => {
    if (!x.at.has(c.id)) x.at.set(c.id, i)
    if (!x.floor.has(c.floor)) x.floor.set(c.floor, i)
  })
  CHAIN_INDEX.set(chains, x)
  return x
}

export class Game {
  /** 核心物件。換世界包（setPacks）時會換成新的：外面不要一直拿著舊的，每次從 game.k 讀 */
  get k(): Kernel {
    return this._k
  }
  /** AI 任務的登錄表（跟著 kernel 換） */
  get tasks(): TaskRegistry {
    return this._tasks
  }
  private _k!: Kernel
  private _tasks!: TaskRegistry
  readonly chains = new ChainRegistry()
  readonly hub: ProviderHub
  readonly limiter = new Limiter()
  readonly undo = new UndoStack()
  /** 生圖（M7-image-core）：佇列、版本、自動觸發。佇列與版本不進 GameState、不進存檔、不改遊戲狀態 */
  readonly images: GameImages
  /** 提示詞（M7-core-prompts）：預設、目前的提示詞組、預覽、試跑、最近的輸入。不進存檔 */
  readonly prompts: GamePrompts
  /** 最近五樓的任務鏈（舊的在前；試跑讀它們的輸入）。讀檔、開新局、回退時清掉 */
  private runs: ChainRun[] = []
  /** 遊戲狀態。這個物件本身不會換掉（讀檔與回退是把內容換掉），外面可以一直拿著 */
  readonly state: GameState
  settings: AiSettings
  /** 探針：每一輪、每一次換包的 kernel 共用同一個 */
  readonly probe: Probe
  /**
   * 最新一條鏈、它開始前的狀態、它套用完那一刻的報告流水號（還沒套用是 null）、它有沒有另留一步回退（pushed；attach 的鏈沒有）。
   * 最新一樓可以在套用之後重試；流水號對不上，表示之後又有別的提交，這條鏈就只能回退。
   */
  private last: { run: ChainRun; before: GameState; seqAfter: number | null; pushed: boolean; label: string } | null = null
  /** 寫正文的即時登錄表（M7-live-text）：鍵是報告的 id（散文槽是 slot:<槽>:<ref>）。寫好、寫回報告之後拿掉；失敗、被停掉的留著（可以重寫） */
  private live = new Map<string, LiveEntry>()
  private liveSeq = 0
  private liveListeners: Array<() => void> = []
  /** 寫好的正文，判定中先留著（判定結束、notify 時寫回） */
  private textHeld: TextPatch[] = []
  /** 第幾局（開新局、讀檔、換包各加一）：背景回來的用量對照它，換過局的不記（spendUsage；dev/adr/0088） */
  private gen = 0
  /** 每一條鏈寫正文那一段開始時是第幾局（textBegin 記；textEnd、textSpent 對照） */
  private runGen = new WeakMap<ChainRun, number>()
  /** 正在續寫、重寫（moreText 等 AI 中）的報告：這段期間不封存 */
  private moreBusy = new Set<string>()
  /**
   * 寫正文的工作的登記處（0eb；dev/adr/0104；shell/work.ts）：每一條寫正文的路開始時把自己那一份工作登記在這裡，textsIdle 等到全部落定。
   * 任務鏈寫正文那一段（ChainEnv.textJob）、照輸入寫一段新的（開場白、照報告重寫：writeFromInput）、續寫與重寫（moreText）登記工作；文字槽的背景執行接成來源（watch）。
   * 以後新加的寫正文路徑照同一個方式登記（track 那一份工作的 Promise），textsIdle 就會等到它。
   */
  private readonly textWork = new WorkSet()
  /** 完整保留最近幾則日誌（ES；GAME_DESIGN 第 9 節「日誌的封存」）：玩家的設定，跟著瀏覽器、不進存檔（setLogKeep） */
  private _logKeep = LOG_KEEP_DEFAULT
  /** 判定卡上每一種成功程度大概會怎樣（同一顆骰子算一次；換一條鏈清掉） */
  private outcomeCache = new Map<string, DegreeOutcome[]>()
  private listeners: Listener[] = []
  private noticeListeners: Array<(text: string) => void> = []
  /** 鏈在跑時記的指南（markGuide）：先留著，鏈結束（notify）再寫 */
  private guideHeld: Array<{ id: string; mark: GuideMark }> = []
  /** 正在跑 part_unreg 的那幾筆（同一筆同時只跑一條；Game.unregDeliver） */
  private unregBusy = new Map<string, Promise<ActResult>>()
  private taskEnv: TaskEnv
  /** 文字槽的背景執行（k.texts；報告的 texts 代辦與 fillTexts；dev/work/M5-core-ai.md） */
  private readonly textFiller: TextFiller
  /** 填表的背景執行（k.forms；報告的 forms 代辦與 fillForms；dev/adr/0027 第一節） */
  private readonly formFiller: FormFiller
  /** 任務鏈的環境：套用時的提交走 commitWithLaunch（報告帶的 launch 在同一次提交裡開；開不成整條鏈的套用不成立） */
  private readonly chainEnv: ChainEnv
  /** 建 kernel 要的：功能、內建的包、嚴格模式（換包時用同一組重建） */
  private readonly features: Feature[]
  private readonly builtin: Array<ContentPack | WorldPack>
  private readonly strictMode: boolean
  /** 繁簡不分的比對鍵（GameOptions.textFold）：每一個接上的 kernel 都帶 */
  private readonly textFold: TextFold | undefined
  /** 實際套上的玩家的包（開局、換包時存檔記這個；讀檔時存檔另外留著找不到的包，見 packsAfterLoad） */
  private appliedPacks: PackRef[]
  private report: LoadReport
  private warned = false

  constructor(opts: GameOptions = {}) {
    this.features = opts.features ?? []
    this.builtin = opts.content ?? []
    this.strictMode = opts.strict ?? false
    this.textFold = typeof opts.textFold === 'function' ? opts.textFold : undefined
    this.probe = opts.probe ?? new Probe()
    // 內建的包出錯照舊整批丟出；玩家的包逐筆剔除（shell/packs.ts）
    const world = loadWorld({ features: this.features, builtin: this.builtin, packs: opts.packs ?? [], probe: this.probe })
    this.appliedPacks = world.applied
    this.report = world.report
    this.settings = sanitizeAiSettings(opts.ai)
    this.hub = new ProviderHub(opts.sources ?? {}, opts.fakeProvider ?? null)
    for (const [id, factory] of Object.entries(opts.providers ?? {})) if (typeof factory === 'function') this.hub.factories[id] = factory
    this.taskEnv = {
      hub: this.hub, limiter: this.limiter, probe: this.probe, now: opts.now ?? (() => Date.now()), idleTimeoutMs: opts.idleTimeoutMs ?? IDLE_TIMEOUT_MS,
      ...(opts.sleep ? { sleep: opts.sleep } : {}),
    }
    // 任務鏈（AI_TASKS 第 3 節）：先登記，接上 kernel 時要用它們檢查功能登記的路由（k.chainRoutes；dev/adr/0029 第一節）
    this.chains.register(freeActionChain())
    this.chains.register(adultActionChain())
    this.chains.register(sceneRoundChain())
    this.chains.register(battleEndChain())
    this.chains.register(narratedChain())
    this.chains.register(narratedChain(true))
    this.chains.register(partChain())
    // M7-chains：談判（行動種類的 chain: deal）與功能算好的草稿走的那幾條（draftChains.ts）
    this.chains.register(dealChain())
    for (const def of draftChains()) this.chains.register(def)
    this.useKernel(world.k)
    const game = this
    // kernel 與任務的登錄表換包時會換：環境用 getter 讀現在的
    this.chainEnv = {
      get k() { return game.k },
      get tasks() { return game.tasks },
      taskEnv: this.taskEnv, commit: (draft) => this.commitWithLaunch(draft, true),
      track: (run) => this.trackRun(run),
      // M7-live-text：串流（判定卡的思考、日誌那一條的正文）、寫正文那一段的開始與結束
      stream: (run, step, ev) => this.chainStream(run, step, ev),
      textBegin: (run, phase) => this.textBegin(run, phase),
      textEnd: (run, end, phase) => this.textEnd(run, end, phase),
      textSpent: (run, usage) => this.textSpent(run, usage),
      stepLost: (run, task, outcome) => this.tellAsked(run, task, outcome),
      // 0eb：寫正文那一段這一輪的工作登記給 textsIdle
      textJob: (_run, job) => { this.textWork.track(job) },
    }
    const fillHost = {
      get k() { return game.k },
      hub: this.hub,
      get tasks() { return game.tasks },
      taskEnv: this.taskEnv, ask: this.ask,
      // state 在建構的最後才放進來（blankState）：用 getter 讀現在的
      get state() { return game.state },
      settings: () => this.settings, blockOf: (doing: string) => this.blockOf(doing), busy: () => this.last?.run.status === 'running',
      filled: (reports: Report[], seqBefore: number) => {
        // 最新一樓的鏈套用之後只有這一份報告接在後面：流水號跟著走，它還能重試（重試把這份寫回去的字也一併收回，重新套用時會再請一次）
        if (this.last && this.last.seqAfter === seqBefore) this.last.seqAfter = this.state.seq.report
        this.notifyListeners(reports)
        // 寫回去的這一份自己還宣告了填表代辦（合併的摘要一次只寫幾筆，還有等著的）：接著跑下一次
        for (const r of reports) if (r.forms?.length) this.formFiller.request(r.forms, 'report')
      },
      // 散文槽即時追蹤（M7-live-text）：日誌那一條的正文一段一段進來
      track: (job: { kind: string; id: string; ref: string }) => this.slotTrack(job.id, job.ref),
      // 沒寫回去的那一格用掉的 token（dev/adr/0088）：ref 是報告的 id（散文槽）就記到那一份（被收掉了記到收它的那一份）；不是報告的不記
      spent: (job: { kind: string; id: string; ref: string }, usage: TokenTally) => this.spendUsage(job.ref, undefined, usage),
    }
    this.textFiller = new TextFiller(fillHost)
    this.formFiller = new FormFiller(fillHost)
    // 0eb：文字槽的背景執行自己記著在跑的，接成 textsIdle 的來源
    this.textWork.watch(this.textFiller)
    this.images = new GameImages({
      get k() { return game.k },
      get state() { return game.state },
      get tasks() { return game.tasks },
      aiSettings: () => this.settings, taskEnv: this.taskEnv, probe: this.probe, now: this.taskEnv.now,
      ...(opts.sleep ? { sleep: opts.sleep } : {}),
      // 分鏡用掉的 token 記到那一則紀錄（0ek-E，L1；照 ElondiaRPG）
      spent: (report: string, usage: TokenTally) => this.spendUsage(report, undefined, usage),
    }, {
      ...(opts.imageProviders ? { providers: opts.imageProviders } : {}), ...(opts.imageStore ? { store: opts.imageStore } : {}),
      ...(opts.imageSources ? { sources: opts.imageSources } : {}), ...(opts.imageSettings !== undefined ? { settings: opts.imageSettings } : {}),
      ...(opts.imagePrompts !== undefined ? { prompts: opts.imagePrompts } : {}), ...(opts.imageDefaults !== undefined ? { defaults: opts.imageDefaults } : {}),
    })
    this.prompts = new GamePrompts({
      get k() { return game.k },
      get state() { return game.state },
      get tasks() { return game.tasks },
      taskEnv: this.taskEnv, settings: () => this.settings, runs: () => this.runs, onImage: (raw) => this.images.setPrompts(raw),
    }, { defaults: opts.promptDefaults, history: opts.promptHistory, promptset: opts.promptset })
    this.taskEnv.prompts = this.prompts
    this.state = blankState(0)
  }

  /** 換上一個建好的 kernel：嚴格模式、存快照的序列化、AI 任務的登錄表（任務的登錄要讀 kernel，跟著重建）。 */
  private useKernel(k: Kernel): void {
    this._tasks = this.prepareKernel(k)
    this._k = k
  }

  /** 把一個新建的 kernel 接上外殼（嚴格模式、序列化、內建的變數），回傳它的 AI 任務登錄表。還沒換上：呼叫端決定要不要用。 */
  private prepareKernel(k: Kernel): TaskRegistry {
    k.strict = this.strictMode
    // 變更 snapshot.take 存快照用的序列化函式：外殼注入，內容就是戰鬥開打前存快照的那一份文字（dev/adr/0016 第二節）
    k.serialize = snapshotText
    // 繁簡不分的比對鍵（dev/adr/0129）：外殼注入，換包重建的 kernel 也帶
    if (this.textFold) k.textFold = this.textFold
    // 提示詞的變數：外殼內建的幾個（主角、日期、時刻、時段、所在地；M7-core-prompts）
    registerBuiltinVars(k)
    // 注入配方的資料種類：外殼內建的幾類（主角、出場的人、所在地、上一段的結尾；功能登記過同名的就用功能的；dev/adr/0027 第六節）
    registerBuiltinData(k)
    // 描述欄位：外殼內建的 pc（主角與夥伴的外觀）與 faction（勢力的描述欄位）；功能登記過同一個 kind 就用功能的（M7-context-core；dev/adr/0036）
    registerBuiltinDescribers(k)
    // 戰鬥中每一回合的一小段（散文槽 battle_round；設定 combat_text 開著才宣告；dev/adr/0029 第五節）
    k.texts.define(battleRoundProse())
    // 功能登記的路由（k.chainRoutes）要指到外殼有的、收報告草稿的鏈：寫錯是功能的程式錯，建遊戲時就丟出來
    for (const r of k.chainRoutes.list()) {
      const def = this.chains.get(r.chain)
      const renamed = RENAMED_CHAINS[r.chain]
      if (!def || def.takes !== 'draft') throw new Error(`任務鏈的路由 ${r.action}（${r.owner}）：指到 ${r.chain}，外殼沒有這條收報告草稿的鏈${renamed ? `（${r.chain} 已經改名為 ${renamed}，見 dev/adr/0033）` : ''}（可以用的：${this.chains.list().filter((d) => d.takes === 'draft').map((d) => d.template.chain).join('、')}）`)
    }
    const tasks = new TaskRegistry(this.probe)
    registerFreeActionTasks(k, tasks)
    registerSceneTasks(k, tasks)
    registerPartTask(k, tasks)
    registerIntentTask(tasks)
    registerTextTask(tasks)
    // 填表（k.forms；dev/adr/0027 第一節）：每一張表一個自己的任務（id 就是表的 id）
    registerFormTasks(k, tasks)
    registerImageTasks(tasks)
    // 工具類任務（PROMPTS 5.11）：AI 工坊的「請 AI 看一下」（不在任何任務鏈上；studio/prompts 的 runPromptReview 用 Game.prompts.run 跑）
    registerPromptReviewTask(tasks)
    // 任務設計師（dev/adr/0125；世界編輯器「任務」類的「請 AI 起草一條」；studio/designer 用 Game.prompts.run 跑，chain 是 designer）
    registerQuestDesignerTask(tasks)
    // 系列設計師（dev/adr/0141；世界編輯器「任務」類的「請 AI 起草一個系列」）
    registerSeriesDesignerTask(tasks)
    return tasks
  }

  /**
   * 載入報告（DATA 15.5；M7-core-pack 第 6 項）：每包一列（內建的在前）、內容的警告（每一條是哪個包造成的；第一次讀時才算）、
   * 讀檔或換包之後的比對（save）。沒有玩家的包時只有內建的那幾列。
   */
  get loadReport(): LoadReport {
    if (!this.warned) {
      this.report.warnings = packWarnings(this.k)
      this.warned = true
    }
    return this.report
  }

  /**
   * 這一局實際套上（ok 或 partial）的玩家的包，照疊的順序。要知道「現在套上哪些包」看這個，不看 state.packs：
   * 讀檔之後 state.packs 還留著存檔記的、現在找不到的包（0jh；dev/adr/0121），開局與換包之後兩者一樣。
   */
  get packs(): PackRef[] {
    return this.appliedPacks.map((p) => ({ ...p }))
  }

  /**
   * 玩到一半換世界包（DATA 15.5；Q4 的 (a)，暫定）：用同一份狀態、新的一組玩家的包重建 kernel，照讀檔的流程跑一次（save.loaded 的修復、和換之前記的包比對），
   * 狀態只記新套上的包（換之前記的、這次沒套上的不留：玩家換了這一局的世界；和讀檔不同，0jh）。失敗（進行中的戰鬥對不上新的內容、修復丟錯）回傳原因，什麼都不換；成功回傳 null，之後不能回退到換包之前。
   * 內建的包沒變，不會丟 ContentError。換之前提醒玩家「換包可能讓進行中的任務、事件失效」是介面的事。
   */
  setPacks(packs: readonly unknown[]): string | null {
    const world = loadWorld({ features: this.features, builtin: this.builtin, packs, probe: this.probe })
    const prev = { k: this._k, tasks: this._tasks }
    this.useKernel(world.k)
    const res = this.reloadState(clone(this.state), SAVE_VERSION, world.applied, 'swap')
    if (typeof res === 'string') {
      this._k = prev.k
      this._tasks = prev.tasks
      return res
    }
    this.appliedPacks = world.applied
    this.report = { ...world.report, save: res.compare }
    this.warned = false
    this.swapIn(res.next, res.reports)
    return null
  }

  /** 資料檢查的警告（格式合格、但多半不是你要的；不擋載入）：載入的內容與裝上的功能決定。給世界編輯器與介面的資料頁看。 */
  contentWarnings(): string[] {
    return contentWarnings(this.k)
  }

  subscribe(fn: Listener): () => void {
    this.listeners.push(fn)
    return () => { this.listeners = this.listeners.filter((x) => x !== fn) }
  }

  /**
   * 背景的事沒照玩家期望的做、但遊戲照常往下走時叫 fn（給玩家看的一句話；畫面跳提示）。目前只有一種：潤色沒成功、保留潤色前的正文。回傳取消的函式。
   */
  onNotice(fn: (text: string) => void): () => void {
    this.noticeListeners.push(fn)
    return () => { this.noticeListeners = this.noticeListeners.filter((x) => x !== fn) }
  }

  private notifyListeners(reports: Report[]): void {
    for (const fn of this.listeners) fn(this.state, reports)
  }

  /**
   * 一步做完了：通知畫面，並處理報告帶的 texts 代辦（請外殼在背景替那幾格寫字；被收回的報告不算）、把背景留著的字套上去（最新一條鏈不跑的時候）。
   * 背景寫回去的那份 text.fill 報告自己只通知畫面（notifyListeners），不再進這裡。
   */
  private notify(reports: Report[]): void {
    this.notifyListeners(reports)
    this.flushGuides()
    for (const r of reports) if (r.texts?.length && !r.retracted) this.textFiller.request(r.texts, 'report')
    for (const r of reports) if (r.forms?.length && !r.retracted) this.formFiller.request(r.forms, 'report')
    this.textFiller.flush()
    this.formFiller.flush()
    // 寫好的正文（判定中先留著的）寫回報告（M7-live-text）
    this.flushText()
    // 生圖：對帳（讀檔、回退之後插圖工作的報告不在了就取消；別的局的丟掉）與自動觸發
    this.images.observe(reports)
  }

  /** 判定中先留著的東西寫回去（指南、文字槽、填表、正文）。沒有留著的就什麼都不做、不通知畫面。 */
  private flushHeld(): void {
    this.flushGuides()
    this.textFiller.flush()
    this.formFiller.flush()
    this.flushText()
  }

  /**
   * 換一組模型來源（設定頁改了來源；M7-ai-core 第 5 項）：不必重開局。清掉 hub 建好的服務商，之後的請求照新的來源。
   * 這裡不消毒：介面先用 sanitizeSources 清過再傳進來（來源有金鑰，不進存檔、不進探針）
   */
  setSources(sources: Record<string, ProviderSource>): void {
    this.hub.setSources(sources)
  }

  /** 換一組生圖來源（設定頁改了來源；M7-image-core）：清掉建好的服務。介面先用 sanitizeImageSources 清過再傳進來 */
  setImageSources(sources: Record<string, ImageSource>): void {
    this.images.setSources(sources)
  }

  setAiSettings(raw: unknown): void {
    this.settings = sanitizeAiSettings(raw)
    // 關掉 AI：進行中的步驟被取消
    if (!this.settings.ai && this.last?.run.status === 'running') this.last.run.cancel()
    // 關掉 AI：背景還在寫的字（文字槽、填表、日誌的正文）也不要了
    if (!this.settings.ai) {
      this.dropFills()
      this.stopAllText()
    }
  }

  /**
   * 開新遊戲：空白的狀態加上存檔規則，再讓每個功能放自己的初始狀態（game.new 掛鉤）。
   * setup（可以沒有）：開局接著要提交的報告，例如建角（拿到新的狀態與這一局用的 kernel，回傳報告草稿；要擋下就丟錯）。整件事先在旁邊做完才換進來：
   * 任何一步丟錯，現在這一局完全不動（開新局不會因為建角被擋下而把原本那一局弄丟）。開局不留回退。
   * run：這一局的 id（GameState.run；生圖的鍵用它）。介面開局時給一個自己產生的（英數、底線、連字號，1～64 字），
   * 沒給或寫法不合格就從種子推（不推進亂數；同一個種子、沒給 run 的兩局 id 相同）。
   * packs（M7-engine-followups 第 7 項；DATA 15.5）：這一局要疊的玩家的世界包（照順序，同 setPacks 的疊法、逐筆剔除）。有給就先用它建新的 kernel，
   * game.new、setup 與建角的檢查都在新的 kernel 上跑（setup 拿到的 k、這段期間的 game.k 都是新的）；**整件事成功才換上**新的 kernel、載入報告與套上的包。
   * 任何一步丟錯（含內建的包出錯的 ContentError）時 kernel、載入報告、套上的包、狀態、回退都和開局之前一樣。沒給 packs 照現在套上的那一組。
   */
  newGame(opts: { seed: number; rules?: unknown; run?: string; packs?: readonly unknown[]; setup?: (state: GameState, k: Kernel) => ReportDraft | ReportDraft[] }): Report {
    // 帶 packs：先建好新的 kernel（內建的包出錯在這裡丟，什麼都還沒動）；暫時換上，失敗時換回
    const world = opts.packs !== undefined ? loadWorld({ features: this.features, builtin: this.builtin, packs: opts.packs, probe: this.probe }) : null
    const prev = { k: this._k, tasks: this._tasks }
    if (world) this.useKernel(world.k)
    let fresh: GameState
    let reports: Report[]
    try {
      fresh = blankState(opts.seed)
      fresh.run = newRunId(fresh.rng, opts.run)
      fresh.rules = sanitizeRules(opts.rules)
      // 這一局實際套上的玩家的包（DATA 15.5）：沒有就不寫這個欄位（沒有玩家的包時存檔和以前一模一樣）
      const applied = world ? world.applied : this.appliedPacks
      if (applied.length > 0) fresh.packs = applied.map((p) => ({ ...p }))
      const changes = this.k.hooks.run('game.new', { state: fresh }).flatMap((r) => r.result)
      reports = [commitReport(this.k, fresh, {
        kind: 'system', action: 'game.new', location: {}, party: [], timeline: [], changes, outcome: { result: 'created', summary: '開新遊戲。' },
      })]
      if (opts.setup) {
        const drafts = opts.setup(fresh, this.k)
        // 開局的報告帶 launch 也照順序開（開不成整個開局不成立，原本那一局不動）
        for (const d of Array.isArray(drafts) ? drafts : [drafts]) {
          reports.push(...commitAtomic(this.k, fresh, (tx) => {
            const made = this.settleIn(tx, d, true)
            this.rewindIn(tx, made)
            return made
          }))
        }
      }
    } catch (e) {
      if (world) {
        this._k = prev.k
        this._tasks = prev.tasks
      }
      throw e
    }
    if (world) {
      this.appliedPacks = world.applied
      this.report = world.report
      this.warned = false
    } else if (this.report.save) {
      // 「存檔記的包不見了」是上一次讀檔的事，新的一局不帶著
      const { save: _save, ...rest } = this.report
      this.report = rest
    }
    this.last?.run.cancel()
    this.runs = []
    this.dropFills()
    this.stopAllText()
    this.freshMark = 0
    // 換一局：之後才回來的用量都不記（spendUsage；dev/adr/0088）
    this.gen++
    this.textHeld = []
    this.guideHeld = []
    // 場景備忘只在記憶體、不進存檔（M7-context-core）：開新局清空
    this.prompts.scene.clear()
    replaceInPlace(this.state, fresh)
    this.undo.clear()
    this.last = null
    this.notify(reports)
    // 開場白（0cw）：開局 setup 提交的幾份合成一段寫正文（AI 關著什麼都不做）
    if (opts.setup) this.startOpening(reports)
    return reports[0]!
  }

  /**
   * 開場白（0cw；dev/adr/0095；AI_TASKS 3.25 節）：開局提交的報告（openingReports：建角、出身的夥伴進名冊、進門……）合成一段寫正文，背景寫，寫回第一份（錨）。
   * 只在 AI 與寫正文開著、有服務商時寫：先在錨記上 narration.covers（其餘幾份的 id；直接套用、不另提交報告，和寫回正文同一種），
   * 畫面在錨有正文時把那幾份併進這一則。AI 關著、寫正文關掉、沒有服務商、沒有要合成的報告：什麼都不做（報告和以前逐位元組相同）。
   * 寫失敗、被停掉：沒有正文，日誌照舊每一份一則；錨算「本來要寫、沒寫成」（textMissing），可以重寫，重寫照樣是開場白。
   */
  private startOpening(reports: readonly Report[]): void {
    const covered = openingReports(reports)
    const anchor = covered[0]
    if (!anchor) return
    const adult = covered.some((r) => r.adult === true)
    if (!this.settings.ai || !this.settings.narrate || this.hub.resolve(this.settings, 'narrate', { adult }) === null) return
    const covers = { mode: OPENING_MODE, reports: covered.slice(1).map((r) => r.id) }
    try {
      commitAtomic(this.k, this.state, (tx) => this.k.changes.applyAll(tx.work, [{ op: 'narration', report: anchor.id, covers }]))
    } catch {
      // 記不上去（不該發生）：不寫開場白，日誌照舊
      return
    }
    const now = this.state.reports.find((r) => r.id === anchor.id)!
    this.writeFromInput(anchor.id, openingInputOf(this.k, this.state, openingCovered(this.state, now)!), 'opening')
    this.notifyListeners([])
  }

  /**
   * 等著玩家三選一的戰敗（COMBAT_SYSTEM 8.4 節：接受結果、重來這場戰鬥、回到這個階段開始時）；沒有在等是 null。
   * 打輸或投降的那一場結算之後、開打前的快照還留著的期間就是在等：接受（提交的報告把那份快照丟掉）、重來、回到更早的快照，才會離開。
   */
  get pendingDefeat(): { snapshot: string; battle: string; outcome: string } | null {
    return pendingDefeat(this.state)
  }

  /**
   * 現在這件事做不做得成（不變式第 48、59 條）：回傳擋住的原因（給玩家看的完整句子），可以做回傳 null。什麼都不改。
   * 只是問活動的登錄表（k.activity.blockOf；dev/adr/0016）：進行中的每一個活動照 order 都要放行，第一個不放行的給原因。
   * 核心內建的兩個：
   * - 戰鬥中只能做戰鬥的事（戰鬥的每一步、結束的結算、重來）：別的報告、別的任務鏈、走地圖都擋下。
   * - 有等著選的戰敗時，只能三選一：重來、回到快照，或提交一份把開打前的快照丟掉的報告（接受結果）。
   * - 例外：system 的 text.fill（AI 補寫的文字，不能動數字）在兩種情況下都收（commit:text.fill 放行）。
   * 其餘的活動（事件、成人場景、委託副本）由功能登記。
   * doing：chain:<鏈的 id>、commit:<報告的 action>、<種類>.start、battle.retry、rewind:<快照的種類>、grid.enter、grid.move。
   * launch：問的是「開一段活動」時，要開的是哪一段（帶條件的放行看它的 origin：戰敗只放自己開的事件與戰鬥）。
   */
  blockOf(doing: string, draft?: ReportDraft, launch?: Launch): string | null {
    return this.k.activity.blockOf(this.state, doing, draft, launch)
  }

  /** 最新一條鏈正在跑（這時提交會丟錯）。 */
  private busyNow(): boolean {
    return this.last?.run.status === 'running'
  }

  /** 背景補的（文字槽與填表）還在跑的取消、排著的與留著的丟掉：回退、讀檔、開新局、換包、關掉 AI。 */
  private dropFills(): void {
    this.textFiller.drop()
    this.formFiller.drop()
  }

  /** 上一條鏈停在半路（等玩家處理）就做了別的事：那一條作廢，它留的那一步回退也拿掉。 */
  private abandonPaused(): void {
    if (this.last?.run.status !== 'paused') return
    this.last.run.cancel()
    if (this.last.pushed) this.undo.drop()
    this.last = null
  }

  /**
   * 換一批骰子的回去（fresh）這一局用過的最高游標，只在記憶體、不進存檔（v0.1.8 G5；dev/adr/0142）：
   * 讀回重來之前的存檔再重來一次，現在的狀態和上一次一模一樣，光看狀態又會推到同一格；記著用過哪裡，就接著往後推。
   * 推完的游標寫在狀態裡，所以重來之後存的檔讀回來結果不變。開新局歸零（固定種子照樣可以重現）；重新整理也歸零。
   */
  private freshMark = 0

  /** 這一步裡有一份報告帶 rewind、而且做了：回到快照之後不能回退到這之前（和 rewind 一樣），最新的鏈也不能再重試。 */
  private afterRewind(): void {
    this.freshMark = Math.max(this.freshMark, this.state.rng.cursor)
    this.last?.run.cancel()
    // 背景補的字只取消「報告被這次 rewind 收回」的；入口之前的報告（例：中間人的開場）照常寫完寫回，不白花請求
    this.textFiller.dropRetracted()
    this.formFiller.dropRetracted()
    this.undo.clear()
    this.last = null
  }

  /**
   * 提交一份程式結算的報告（不經過 AI 的動作：建角的確認、買賣、穿脫……）。
   * 預設留一步回退；opts.attach 是併進最新一樓、不另留回退。第二個參數給字串就是 label。
   * 不合法時丟 ChangeError：狀態完全不變，能回退的步數也不變。任務鏈還在跑的時候不能提交（丟錯）。
   * 戰鬥中、或有等著選的戰敗時，別的報告不收（system 的 text.fill 例外）：丟 ActionBlocked（reason 是給玩家看的原因；見 blockOf），狀態不變。
   * 這之後，更早套用的那條鏈就不能再重試、重擲（只能回退）：重試會把這一份提交一起抹掉。
   * 停在半路等玩家的鏈則作廢（和開始新的行動一樣）。
   * 報告帶 launch（dev/adr/0016）：提交之後照順序開那些活動，開出來的報告接在回傳的後面；和這份報告是同一步回退、不另算一個回合。
   * 任何一個開不成，整步不成立：狀態回到這一步之前（含這份報告本身），丟 ActionBlocked（原因是那個活動給的）。
   * 報告帶 rewind（dev/adr/0016 第二節）：提交完（開活動之後）回到最近一份那個種類的快照（見 rewindToKind）；找不到那種快照，
   * 整步不成立（同 launch 的回滾，丟 ActionBlocked）。回到快照之後不能回退到這之前，回傳的報告標成被收回、最後多一份交代這件事的。
   */
  commit(draft: ReportDraft, opts: string | CommitOptions = {}): Report[] {
    const block = this.blockOf(`commit:${draft.action}`, draft)
    if (block) throw new ActionBlocked(block)
    return this.commitNow(draft, opts)
  }

  /** 提交（不問 blockOf）：門面自己的入口已經問過了才用它。報告帶的 launch 一起處理（見 commitWithLaunch）。 */
  private commitNow(draft: ReportDraft, opts: string | CommitOptions = {}): Report[] {
    const o: CommitOptions = typeof opts === 'string' ? { label: opts } : opts
    // 鏈還在跑的時候不能插進別的提交：那條鏈的每一步都是照開始時的狀態算的
    if (this.last?.run.status === 'running') throw new Error('上一條任務鏈還在跑。')
    // 淺複本就夠（v0.1.7 E-13）：提交（commitAtomic）在複製的那一份上做，成功才整份換進來，現在這幾塊從此沒有人再改
    const before: GameState | null = o.attach ? null : { ...this.state }
    const reports = this.commitWithLaunch(draft, o.turn !== false)
    this.abandonPaused()
    if (reports.some((r) => r.rewind)) this.afterRewind()
    else if (before) this.undo.pushSnapshot(before, o.label ?? draft.outcome.summary)
    this.notify(reports)
    return reports
  }

  // ---- 活動的開始：報告的 launch 與 Game.launch（dev/adr/0016 第一、二節） ----

  /**
   * 提交一份報告，連同它（與回合結束的流程帶出來的每一份報告）的 launch，最後做報告帶的 rewind：整件事是一次提交（commitAtomic）。
   * turn 是 false 時只提交報告、不跑回合結束的流程。任何一個 launch 開不成、或 rewind 找不到快照，整件事不成立：
   * 狀態回到這一步之前（含那份報告本身），丟 ActionBlocked；連開超過 MAX_LAUNCH_DEPTH 層丟一般的錯（狀態一樣不動）。
   * 任務鏈的套用（ChainEnv.commit）、commit 都走這裡。回傳的第一份是報告本身，開出來的報告接在後面，有 rewind 的最後是交代回到快照的那一份。
   */
  private commitWithLaunch(draft: ReportDraft, turn: boolean): Report[] {
    return commitAtomic(this.k, this.state, (tx) => {
      const reports = this.settleIn(tx, draft, turn)
      this.rewindIn(tx, reports)
      return reports
    })
  }

  /**
   * 在一次提交裡：提交一份報告（回合流程或單純的報告），再照順序開它們帶的 launch。
   * 回合（turn）的話，開出來的報告交給 turn.launched（導演讀它們的觸發點；見 launchTurn）；不是回合的只開活動，和以前一樣。
   */
  private settleIn(tx: CommitTx, draft: ReportDraft, turn: boolean): Report[] {
    const reports = turn ? commitTurnIn(this.k, tx, draft) : tx.commit(draft)
    reports.push(...(turn ? this.launchTurn(tx, reports[0]!, reports) : this.launchAll(tx, reports)))
    return reports
  }

  /**
   * 照順序處理每一份報告的 launch；開出來的報告自己帶的 launch 接著處理（深度優先，層數照 MAX_LAUNCH_DEPTH）。
   * 回傳開出來的報告（連同它們再開出來的），順序就是提交的順序；呼叫的人接在自己的報告後面。
   */
  private launchAll(tx: CommitTx, reports: readonly Report[], depth = 1): Report[] {
    const out: Report[] = []
    for (const r of reports) {
      for (const l of r.launch ?? []) {
        if (depth > MAX_LAUNCH_DEPTH) throw new Error(`活動連開超過 ${MAX_LAUNCH_DEPTH} 層（${r.action ?? r.id} 還在開 ${l.kind}），可能是兩個功能互相觸發。`)
        const made = this.launchIn(tx, l)
        out.push(...made, ...this.launchAll(tx, made, depth + 1))
      }
    }
    return out
  }

  /**
   * 一個回合的 launch（0cu；dev/adr/0094）：開 from 帶的 launch（launchAll），把這一輪開出來的報告（加上 pre：已經開出來、還沒交過的）
   * 交給 turn.launched（核心的 turnLaunchedIn；導演照它們的觸發點走一次，回合的記號是 root）；掛點接著的報告帶的 launch 再開、開出來的再交，
   * 直到沒有新開出來的（最多 MAX_LAUNCH_DEPTH 輪，超過丟錯：可能是兩個功能互相觸發）。回傳這之後提交的每一份，照提交的順序。
   * 報告帶的 launch（settleIn）、Game.launch、走地圖的開打都走這裡，所以每一條提交的路，開出來的報告都照同一套交給導演。
   */
  private launchTurn(tx: CommitTx, root: Report, from: readonly Report[], pre: readonly Report[] = []): Report[] {
    const out = this.launchAll(tx, from)
    let fresh: Report[] = [...pre, ...out]
    for (let round = 1; fresh.length > 0; round++) {
      if (round > MAX_LAUNCH_DEPTH) throw new Error(`開出來的報告接著的事（turn.launched）連開超過 ${MAX_LAUNCH_DEPTH} 輪（${root.action ?? root.id}），可能是兩個功能互相觸發。`)
      const follow = turnLaunchedIn(this.k, tx, root, fresh)
      const more = this.launchAll(tx, follow)
      out.push(...follow, ...more)
      fresh = more
    }
    return out
  }

  /**
   * 開一段活動：問放行（<種類>.start；看的是這一次提交到目前為止的狀態）、k.activity.start 拿到草稿、接著提交（不算一個回合，不另留回退）。
   * 開不成丟 ActionBlocked。戰鬥照原本的 startBattle：開打前的快照照舊（存的是開打之前、這份報告之後的狀態），
   * origin 的 by、ref 與 ext 併進 setup.origin.ext（所以重來這場戰鬥時 origin 還在）。
   */
  private launchIn(tx: CommitTx, l: Launch): Report[] {
    const block = this.k.activity.blockOf(tx.work, `${l.kind}.start`, undefined, l)
    if (block) throw new ActionBlocked(block)
    const origin: Origin = l.origin ?? { by: 'core' }
    const setup = l.kind === 'battle' && isRecord(l.setup) ? battleSetupWithOrigin(l.setup as unknown as BattleSetup, origin) : l.setup
    const drafts = this.k.activity.start(this.k, tx.work, l.kind, setup, origin)
    const out: Report[] = []
    drafts.forEach((d, i) => {
      if (l.kind === 'battle' && i === 0) d.changes.push(...this.battleSnapshotChanges(tx.work, setup as BattleSetup))
      out.push(...tx.commit(d))
    })
    return out
  }

  /**
   * 開一段活動（對外的入口）：先問放行（<種類>.start），再照種類開始。留一步回退（開始一段活動是玩家的一個動作；
   * 和 startBattle、enterMap 一樣）；開出來的報告自己帶的 launch 接著開。回傳提交的報告，開始的報告在前。
   * 開出來的報告交給 turn.launched（0cu；dev/adr/0094）：導演照它們的觸發點走一次（回合的記號是開始的那一份），和報告帶的 launch 同一套；
   * turn.end 照舊不跑（沒有行動自己那一份）。
   * 不成立（被擋下、沒有這種活動、活動自己開不成）丟 ActionBlocked，狀態與回退的步數都不變。
   */
  launch(kind: string, setup: unknown, origin?: Origin, o: { label?: string } = {}): Report[] {
    const block = this.blockOf(`${kind}.start`, undefined, { kind, setup, ...(origin ? { origin } : {}) })
    if (block) throw new ActionBlocked(block)
    if (this.last?.run.status === 'running') throw new Error('上一條任務鏈還在跑。')
    // 淺複本就夠，同 commitNow
    const before: GameState = { ...this.state }
    const reports = commitAtomic(this.k, this.state, (tx) => {
      const made = this.launchIn(tx, { kind, setup, ...(origin ? { origin } : {}) })
      if (made.length > 0) made.push(...this.launchTurn(tx, made[0]!, made, made))
      this.rewindIn(tx, made)
      return made
    })
    this.abandonPaused()
    if (reports.some((r) => r.rewind)) this.afterRewind()
    else this.undo.pushSnapshot(before, o.label ?? (kind === 'battle' ? '開戰' : (reports[0]?.outcome.summary ?? kind)))
    this.notify(reports)
    return reports
  }

  /**
   * 自由行動：跑 free_action 這條鏈。資料寫了 chain: adult_action 的種類（誘惑 flirt）轉到 adult_action 這條鏈（可能進成人場景；
   * 和 sceneBegin({ action }) 同一條，對象是 input.target）。
   */
  act(input: ActionInput, opts: ActOptions = {}): Promise<ActResult> {
    return this.runChain(...this.actionChain(input), opts, input.text || input.kind)
  }

  /**
   * 主動行動走哪一條鏈（dev/adr/0029 第一節）：行動種類的 chain 是 adult_action 轉到那一條（輸入包成 { action }）；是外殼有的、收行動的鏈（takes: action；談判 deal）轉到那一條；
   * 沒寫、寫 free_action、或外殼沒有那一條（世界包寫錯了）走自由行動（後者記一筆探針 chain.route_missing，不擋玩家）。
   */
  private actionChain(input: ActionInput): [string, unknown] {
    const chain = this.k.actions.get(input.kind)?.chain
    if (chain === ADULT_ACTION_CHAIN) return [ADULT_ACTION_CHAIN, { action: input }]
    if (chain && chain !== 'free_action') {
      if (this.chains.get(chain)?.takes === 'action') return [chain, input]
      this.probe.emit('shell/game', 'chain.route_missing', { kind: input.kind, chain })
    }
    return ['free_action', input]
  }

  /**
   * 報告草稿走哪一條鏈（dev/adr/0029 第一節）：核心的路由表（k.chainRoutes）有登記這個 action 的走那一條；沒有的走通用的 narrated。
   * 草稿帶 gate: ai 的場景（要問 scene_gate）而那一條沒有「進不進場景」這一步時，改走 narrated_gate（不讓場景少問一次）。
   */
  chainFor(draft: ReportDraft): string {
    const gated = hasAiGate(draft) && !!this.state.pc
    const route = draft.action ? this.k.chainRoutes.of(draft.action, { state: this.state, draft: clone(draft) }) : undefined
    const def = route ? this.chains.get(route.chain) : undefined
    if (def?.takes === 'draft' && (!gated || def.template.steps.some((s) => s.task === 'scene_gate'))) return def.template.chain
    return gated ? NARRATED_GATE_CHAIN : NARRATED_CHAIN
  }

  /**
   * 一條鏈用在哪（AI 工坊的任務鏈分頁；PROMPTS 2.4 節「用在哪」；dev/adr/0029 第六節）：路由到它的報告 action（k.chainRoutes）與資料寫了 chain 是它的行動種類。
   * 自由行動另外收「沒寫 chain」的每一種行動，narrated 收沒登記路由的每一種報告：這兩條不列舉，回 any: true。
   */
  chainUses(chain: string): { actions: string[]; kinds: string[]; any: boolean } {
    const kinds = this.k.actions.list().filter((d) => d.chain === chain || (chain === 'free_action' && d.chain === undefined)).map((d) => d.id)
    return { actions: this.k.chainRoutes.uses(chain).map((r) => r.action), kinds: chain === 'free_action' ? [] : kinds, any: chain === 'free_action' || chain === NARRATED_CHAIN }
  }

  /**
   * 跑一條任務鏈。行動被擋下（ActionBlocked）不丟錯：回傳 status 'refused' 與原因，狀態不變、不留回退。
   * 程式的錯誤（沒有這種行動、鏈的程式步驟出錯）照樣丟出來，狀態不變。
   */
  runChain(chainId: string, input: unknown, opts: ActOptions = {}, label = chainId): Promise<ActResult> {
    return this.startChain(chainId, input, opts, label, { doing: `chain:${chainId}` })
  }

  /**
   * 結算之後寫正文（dev/adr/0016 第二節）：給定的報告草稿（功能用純函式算好的結算）→ 寫正文（narrate；草稿帶 adult 走成人路由）→ 套用，
   * 跑通用的鏈 narrated，不替任何功能另開一條。M2 的移動、交易、休息、事件、打工、副本的階段、場景的結束都走它。
   * - 放行問 commit:<草稿的 action>（和 commit 同一個；戰鬥中、等著選的戰敗、別的活動進行中都擋，回傳 refused 與原因，狀態不變、不留回退）。
   * - AI 關著、或設定關掉寫正文時（settings.ai、settings.narrate），報告沒有正文，其餘和 commit 一樣：同一份草稿、同一份變更。
   * - 重試、用規則代替、重擲照現有的鏈（retryStep、useRules）；停在半路等玩家時，狀態還沒有被改。
   * - 套用之後照常處理草稿的 launch 與 rewind（見 commit）；開不成或找不到快照，整步不成立，回傳 refused。
   * - 預設留一步回退；opts.attach 是併進最新一樓、不另留（同 commit）。
   */
  async commitNarrated(draft: ReportDraft, opts: NarratedOptions): Promise<ActResult> {
    if (!opts || typeof opts.mode !== 'string' || !opts.mode) throw new Error('commitNarrated 要給寫正文的模式（mode）。')
    const dir = this.directionFor(opts.direction, this.narrateLive())
    const input: NarratedInput = { draft, mode: opts.mode, ...(dir.text ? { direction: dir.text } : {}) }
    // 事件的場景要問 scene_gate（adult_scene.gate: ai）：走 narrated_gate（多 gate、setup 兩步；M4-followups-2 第 7 項）；AI 關著時那兩步走退路，launch 不動
    const r = await this.startChain(this.chainFor(draft), input, opts, opts.label ?? draft.outcome.summary, { doing: `commit:${draft.action}`, draft, attach: opts.attach === true })
    return dir.notices.length > 0 ? { ...r, notices: dir.notices } : r
  }

  /** runChain 與 commitNarrated 共用：o.doing 是問放行的那一個（draft 給 allows 看）；o.attach 是不另留一步回退。 */
  private async startChain(chainId: string, input: unknown, opts: ActOptions, label: string, o: { doing: string; draft?: ReportDraft; attach?: boolean }): Promise<ActResult> {
    const def = this.chains.get(chainId)
    if (!def) throw new Error(`沒有 ${chainId} 這條任務鏈`)
    if (this.last?.run.status === 'running') throw new Error('上一條任務鏈還在跑。')
    // 戰鬥中不能做別的事（探索用格子、戰鬥是另一個畫面；COMBAT_SYSTEM 第 10 節）：只有結束戰鬥的那條鏈可以跑。
    // 有等著選的戰敗時也一樣：先三選一（8.4 節）
    const block = this.blockOf(o.doing, o.draft)
    if (block) {
      return { status: 'refused', reason: block, run: new ChainRun(this.chainEnv, def, this.state, input, this.settings), reports: [] }
    }
    this.abandonPaused()
    const before = clone(this.state)
    const run = new ChainRun(this.chainEnv, def, this.state, input, this.settings)
    const pushed = !o.attach
    if (pushed) this.undo.pushSnapshot(before, label)
    this.last = { run, before, seqAfter: null, pushed, label }
    this.outcomeCache.clear()
    try {
      return await this.settle(run, await run.run(), opts)
    } catch (e) {
      // 這個行動沒有成立：狀態沒變（提交是原子的），回退那一步放回原樣
      if (this.last?.run === run) {
        if (pushed) this.undo.drop()
        this.last = null
        // 判定沒成立：判定中先留著的正文、背景寫好的字現在寫回去
        this.flushHeld()
      }
      if (e instanceof ActionBlocked) return { status: 'refused', reason: e.reason, run, reports: [] }
      throw e
    }
  }

  private async settle(run: ChainRun, status: ChainStatus, opts: ActOptions): Promise<ActResult> {
    let s = status
    while (s === 'paused' && opts.autoRules) {
      const failed = run.steps.find((x) => x.status === 'failed' && x.kind === 'ai')
      if (!failed) break
      s = await run.useRules(failed.id)
    }
    const mine = this.last?.run === run
    if (s === 'applied') {
      // 套用的報告帶 rewind 而且做了：回到快照之後不能回退到這之前，這條鏈也不能再重試（重試會抹掉那次回到快照）
      if (mine && run.reports.some((r) => r.rewind)) this.afterRewind()
      else if (mine) this.last!.seqAfter = this.state.seq.report
      this.notify(run.reports)
    } else if (s === 'cancelled' && mine) {
      // 被取消（關掉 AI）：這個行動沒有成立，它留的那一步回退也拿掉（attach 的沒有留）。回退、讀檔造成的取消已經自己清過了
      if (this.last!.pushed) this.undo.drop()
      this.last = null
    }
    // 判定結束了卻沒有套用（取消、停在半路等玩家）：判定中先留著的正文、背景寫好的字現在寫回去
    if (mine && (s === 'cancelled' || s === 'paused')) this.flushHeld()
    return { status: s, run, reports: run.reports }
  }

  /** 最新一條鏈。 */
  get lastRun(): ChainRun | null {
    return this.last?.run ?? null
  }

  /** 還留著的鏈裡，正在背景寫正文的（重寫較早的一則時不是最新一條；工坊的用量要盯著它）。 */
  get writingRuns(): ChainRun[] {
    return this.runs.filter((r) => r.textStatus === 'writing')
  }

  private askedFns = new Set<(u: AskedTask) => void>()

  /**
   * 不寫在任務鏈步驟上的請求（重寫與續寫正文、開場白、文字槽、填表、判讀、寫到一半被重寫換掉的那一輪）每跑完一次叫一次，給工坊的用量帳記一筆一筆。
   * 任務鏈的步驟自己帶著 attempts（lastRun、writingRuns），生圖的走 images.onUsage，都不經這裡，不會重複。只讀；回傳取消的函式。
   */
  onAsked(fn: (u: AskedTask) => void): () => void {
    this.askedFns.add(fn)
    return () => { this.askedFns.delete(fn) }
  }

  /** 直接送出一個任務：和 runTask 一樣，回來之後告訴 onAsked。局的 id 是送出時的（等的時候可能換了一局）。 */
  private ask: typeof runTask = async (env, def, input, ctx, opts) => {
    const run = runOf(this.state)
    const out = await runTask(env, def, input, ctx, opts)
    this.tellAsked(run, def.id, out)
    return out
  }

  private tellAsked(run: string, task: string, out: TaskOutcome<unknown>): void {
    if (out.attempts.length === 0) return
    for (const fn of [...this.askedFns]) {
      try {
        fn({ run, task, outcome: clone({ status: out.status, attempts: out.attempts, clamps: out.clamps }) })
      } catch {
        // 聽眾的錯不影響遊戲
      }
    }
  }

  /** 對最新一條鏈的一步提出請求（重試、用規則代替、重擲）現在成不成立；不成立回傳原因。什麼都不改。 */
  private requestBlock(kind: StepRequest, stepId: string): string | null {
    const last = this.last
    if (!last) return '沒有可以重試的任務鏈；更早的樓只能回退。'
    // 已經套用的鏈之後又有別的提交：重試會把之後的提交一起抹掉，所以只能回退（AI_TASKS 2.4 節：只有最新一樓）
    if (last.run.status === 'applied' && last.seqAfter !== this.state.seq.report) return '這一樓之後已經做了別的事，不能再重試；只能回退。'
    return last.run.requestBlock(kind, stepId)
  }

  /**
   * 任務鏈列上這一步的三個按鈕各自能不能按（null 是可以，字串是原因）。畫面照這個顯示按鈕，不自己判斷。
   * 沒有最新的鏈、或這一樓之後已經有別的提交時，三個都不能按。
   */
  stepActions(stepId: string): StepActions {
    return { retry: this.requestBlock('retry', stepId), useRules: this.requestBlock('rules', stepId), reroll: this.requestBlock('reroll', stepId) }
  }

  /**
   * 重試、用規則代替、重擲共用：先確認請求成立（不成立就丟錯，狀態與鏈都不動），
   * 已經套用的最新一樓才用套用前的快照回退這一次套用（AI_TASKS 2.4 節），再重跑。
   */
  private async request(kind: StepRequest, stepId: string, opts: ActOptions): Promise<ActResult> {
    const block = this.requestBlock(kind, stepId)
    if (block) throw new Error(block)
    const { run, before } = this.last!
    run.useSettings(this.settings)
    // 寫正文挪到套用之後的那幾步（M7-live-text）：重試就是重寫那一段，不回退套用
    if (run.status === 'applied' && run.textDeferred && run.isTextStep(stepId)) {
      const why = this.rewriteText(run.reports[0]?.id ?? '')
      if (why) throw new Error(why)
      return { status: 'applied', run, reports: run.reports }
    }
    if (run.status === 'applied') {
      // 套用過的最新一樓被收回重來：它（與背景正在替它寫的字、日誌那一條還在寫的正文）都作廢，重新套用時再請一次。
      // 更早的那幾條在這之後才寫好的正文跟著現在的走（carryText）
      this.dropFills()
      run.reopen()
      replaceInPlace(this.state, this.carryText(this.carryGuides(this.carryLog(clone(before), 'undo'))))
      this.pruneLive()
      this.last!.seqAfter = null
      this.notify([])
    }
    try {
      const status = await (kind === 'retry' ? run.retry(stepId) : kind === 'rules' ? run.useRules(stepId) : run.reroll(stepId))
      return await this.settle(run, status, opts)
    } catch (e) {
      // 重做的時候這件事已經不能做了（和第一次一樣回「擋下」，不丟給畫面）
      if (e instanceof ActionBlocked) return { status: 'refused', reason: e.reason, run, reports: [] }
      throw e
    }
  }

  retryStep(stepId: string, opts: ActOptions = {}): Promise<ActResult> {
    return this.request('retry', stepId, opts)
  }

  useRules(stepId: string, opts: ActOptions = {}): Promise<ActResult> {
    return this.request('rules', stepId, opts)
  }

  reroll(stepId = 'roll', opts: ActOptions = {}): Promise<ActResult> {
    return this.request('reroll', stepId, opts)
  }

  // ---- 未登錄零件交貨（M4-core-part-ai；dev/adr/0019 第十七節；AI_TASKS 3.20 節） ----

  /**
   * 替一件等著交貨的未登錄零件（features/unreg 的 pending）交貨，回傳 ActResult。外殼不在提交之後自己偷偷交：這是明確的入口，由介面或測試呼叫（種子重播才對得上）。
   * - AI 開著（總開關開、`partAi` 沒關、有服務商）：跑任務鏈 part_unreg（讀框架 → design_part 起名與怪癖 → 組交貨的草稿 → 寫正文 → 套用）。
   *   design_part 驗證不過重來最多 2 次，仍不過、被拒絕、逾時都用預設清單的文字交貨；零件的數字完全相同，差別只有名字、說明與怪癖的那一句。
   * - 否則直接 `commit(deliverDraft(k, state, { id }))`，不發任何請求；回傳的 run 是一條沒有跑的空鏈（每一步 skipped）。
   * 現在交不了（進行中的活動擋著、訂做的還沒到、查不到那一筆）丟 ActionBlocked（原因照功能與活動的），狀態不動、那一筆 pending 留著，之後再呼叫。
   * 同一筆同時只跑一條（再呼叫拿到同一個 Promise）；回退、讀檔、開新局時還在跑的那條被取消（回傳 status 'cancelled'），pending 還在，再叫一次就好。
   * 寫正文在套用之後（M7-live-text；AI_TASKS 2.9 節）：沒寫成只標在那一則、零件照樣交到手上，不會停在半路。
   * 套用本身失敗而停在半路（paused）時，鏈留著等玩家重試或用規則代替；opts.autoRules 自動改用規則。
   */
  unregDeliver(id: string, opts: ActOptions = {}): Promise<ActResult> {
    const live = this.unregBusy.get(id)
    if (live) return live
    const run = this.unregRun(id, opts).finally(() => { this.unregBusy.delete(id) })
    this.unregBusy.set(id, run)
    return run
  }

  /**
   * 哪一筆未登錄零件的交貨鏈現在停在 paused（套用那一步沒成，鏈留著等玩家重試或用規則代替；寫正文沒寫成不再停，M7-live-text）：最新一條鏈是 part_unreg、狀態 paused 時是那一筆的 id，否則是空的。
   * 畫面據此顯示「卡住了：重試或用規則代替」，不用自己記哪一筆（M4 收尾修正批）。
   */
  unregPaused(): string[] {
    const run = this.last?.run
    if (!run || run.template.chain !== PART_CHAIN || run.status !== 'paused') return []
    const id = (run.input as PartChainInput | undefined)?.id
    return typeof id === 'string' ? [id] : []
  }

  /** 這一局交貨走不走 AI：總開關開、partAi 沒關、有人接得住 design_part。 */
  private partLive(): boolean {
    return this.settings.ai && partAiOf(this.settings) && this.hub.resolve(this.settings, PART_TASK) !== null
  }

  private async unregRun(id: string, opts: ActOptions): Promise<ActResult> {
    const block = deliverBlock(this.k, this.state, id)
    if (block) throw new ActionBlocked(block)
    const label = '收下未登錄零件'
    const input: PartChainInput = { id }
    if (this.partLive()) {
      const r = await this.startChain(PART_CHAIN, input, opts, label, { doing: 'commit:unreg.deliver' })
      // 行動本身被擋下（活動、或套用時開不成）：這個入口一律丟 ActionBlocked，狀態不變
      if (r.status === 'refused') throw new ActionBlocked(r.reason ?? '現在交不了貨。')
      return r
    }
    const reports = this.commit(deliverDraft(this.k, this.state, { id }), label)
    // 沒有跑任務鏈：回一條空的、每一步都略過的鏈，ActResult 的形狀和跑過的一樣
    const run = new ChainRun(this.chainEnv, this.chains.get(PART_CHAIN)!, this.state, input, this.settings)
    run.status = 'applied'
    run.reports = reports
    for (const s of run.steps) s.status = 'skipped'
    return { status: 'applied', run, reports }
  }

  // ---- 判讀與文字槽（dev/work/M5-core-ai.md；dev/adr/0020 第十一節；AI_TASKS 第 1 節、2.4～2.6 節） ----

  /**
   * 判讀：把玩家寫的一段文字判成功能宣告（k.intents）的封閉清單裡的值。唯讀：不改狀態、不提交任何東西、不碰亂數；功能的入口照常收 picks（例：時段直播的 plan）。
   * - AI 關著、這個判讀被設定關掉（intentOn）、沒有服務商（成人路由沒有來源也一樣）、玩家沒寫字（判讀宣告 askWithoutText 的除外）：不發請求，直接回功能宣告的 fallback（source: 'fallback'）。
   * - 否則跑 intent 這個任務：玩家的文字原樣放進 <request>；結果過 k.intents.check，有問題帶著錯誤重試一次，還是不過、逾時、被拒絕（softFail）都走 fallback，
   *   problems 是那一次失敗的每一條原因。回傳的 picks 一定在清單裡。
   * - 清單照呼叫當下的狀態算（同一個判讀在不同狀態下收的值不一樣）；ctx 是功能自己帶的情境，原樣交給 fields、fallback、adult。
   * 沒有這個判讀丟錯。
   */
  async readIntent(id: string, text: string, ctx: IntentCtx = {}): Promise<IntentResult> {
    const def = this.k.intents.get(id)
    if (!def) throw new Error(`沒有 ${id} 這個判讀`)
    const state = this.state
    // 判讀是唯讀的：fields、fallback、adult 都是純函式；嚴格模式替它們把關
    const changed = this.k.strict ? readGuard(state) : null
    const fields = def.fields(state, ctx)
    const fallback = def.fallback(state, ctx)
    const adult = def.adult?.(state, ctx) === true
    const paths = changed?.() ?? []
    if (paths.length) throw new Error(`判讀 ${id} 的 fields／fallback／adult 直接改了狀態：${paths.join('、')}`)
    if (this.k.strict) {
      const bad = this.k.intents.check(def, state, ctx, fallback).problems
      if (bad.length > 0) throw new Error(`判讀 ${id} 的 fallback 自己就過不了清單：${bad.join('；')}`)
    }
    const settings = this.settings
    const live = settings.ai && intentOn(settings, id) && (text.trim() !== '' || def.askWithoutText === true) && this.hub.resolve(settings, INTENT_TASK, { adult }) !== null
    if (!live) return { picks: fallback, source: 'fallback' }
    const task = this.tasks.get(INTENT_TASK)!
    const out = await this.ask(this.taskEnv, task, { id, describe: def.describe, fields, text, fallback }, { settings, ...(adult ? { adult: true } : {}) }, { softFail: true })
    if (out.status === 'done' && out.value) return { picks: out.value as Record<string, string[]>, source: 'ai' }
    const problems = out.error ? aiFailReasons(out.error) : []
    return { picks: fallback, source: 'fallback', ...(problems.length > 0 ? { problems } : {}) }
  }

  /**
   * 請外殼替這幾格文字跑一次背景的重寫（給「純函式的畫面」用：畫面打開時替還沒有字的格子補；規矩和報告的 texts 代辦一樣）。
   * slot 是 k.texts 的文字槽，refs 是那幾格。AI 關著、這一槽被關掉、那一格不在、正在跑或排著的格子都不發請求；同一格連叫兩次只跑一次。
   * 回傳的 Promise 在背景的任務都結束之後才完成（畫面不必等它；永遠不丟錯）。
   */
  fillTexts(slot: string, refs: string[]): Promise<void> {
    this.textFiller.request(refs.map((ref): ReportText => ({ slot, ref })), 'screen')
    return this.textFiller.idle()
  }

  /**
   * 背景寫正文的工作都結束了（測試與要等字的畫面用；0eb）：文字槽、任務鏈套用之後寫正文那一段（含潤色、重寫的整段重跑）、開場白、照報告重寫、續寫與重寫（moreText）。
   * 回來時每一條都不是 writing 了：寫好的寫回報告（判定中先留著的除外，那時是 done）、沒寫成的留在即時正文（failed、cancelled）。
   * 寫失敗、被拒、逾時、被停掉都算結束；等的時候新開始的也等。永遠不丟錯。登記的辦法見 textWork（shell/work.ts）。
   */
  textsIdle(): Promise<void> {
    return this.textWork.idle()
  }

  /**
   * 填表（讀；dev/adr/0027 第一節）：照功能宣告的表（k.forms）問 AI 一份，唯讀：不改狀態、不提交任何東西、不碰亂數；功能的入口照常收 value（例：接委託的 commission_gen）。
   * - AI 關著、這張表被設定關掉（formOn）、沒有服務商（成人路由沒有來源也一樣）、對象不在了（input 回 null）：不發請求，直接回功能宣告的 fallback（source: 'fallback'）。
   * - 否則跑那張表自己的任務：結果過格式與範圍的驗證與 refine，有問題帶著錯誤照設定的次數重試，還是不過、逾時、被拒絕都走 fallback，problems 是那一次失敗的每一條原因。
   * - 欄位照呼叫當下的狀態算；ctx 是功能自己帶的情境，原樣交給 fields、input、fallback、refine、adult。
   * 功能的入口收到 value 之後要自己再用 k.forms.check 驗一次（狀態可能在等的時候變了；照 pr_move 的做法）。沒有這張表丟錯。
   */
  async readForm(id: string, ctx: FormCtx = {}): Promise<FormResult> {
    const def = this.k.forms.get(id)
    if (!def) throw new Error(`沒有 ${id} 這張表`)
    const state = this.state
    // 表是唯讀的：fields、input、fallback、adult 都是純函式；嚴格模式替它們把關
    const changed = this.k.strict ? readGuard(state) : null
    const fallback = def.fallback(state, ctx)
    const adult = def.adult?.(state, ctx) === true
    const input = formTaskInput(def, state, ctx, fallback)
    const paths = changed?.() ?? []
    if (paths.length) throw new Error(`填表 ${id} 的 fields／input／fallback／adult 直接改了狀態：${paths.join('、')}`)
    if (this.k.strict && fallback !== null) {
      const bad = this.k.forms.check(def, state, ctx, fallback).problems
      if (bad.length > 0) throw new Error(`填表 ${id} 的 fallback 自己就過不了這張表：${bad.join('；')}`)
    }
    const settings = this.settings
    const live = input !== null && settings.ai && formOn(settings, id) && this.hub.resolve(settings, id, { adult }) !== null
    if (!live) return { value: fallback, source: 'fallback' }
    const task = this.tasks.get(id)
    if (!task) throw new Error(`填表 ${id} 沒有註冊成 AI 任務（表要在功能的 install 登記）`)
    const out = await this.ask(this.taskEnv, task, input, { settings, ...(adult ? { adult: true } : {}) }, { softFail: true })
    if (out.status === 'done' && out.value) return { value: out.value as FormOut, source: 'ai' }
    const problems = out.error ? aiFailReasons(out.error) : []
    return { value: fallback, source: 'fallback', ...(problems.length > 0 ? { problems } : {}) }
  }

  /**
   * 請外殼替這幾格照表背景填一次（給「純函式的畫面」用；規矩和報告的 forms 代辦一樣）。form 是 k.forms 裡有 apply 的表，refs 是那幾格。
   * AI 關著、這張表被關掉、那一格不在、正在跑或排著的格子都不發請求；同一格連叫兩次只跑一次。回傳的 Promise 在背景的任務都結束之後才完成（永遠不丟錯）。
   */
  fillForms(form: string, refs: string[]): Promise<void> {
    this.formFiller.request(refs.map((ref) => ({ form, ref })), 'screen')
    return this.formFiller.idle()
  }

  /** 背景的填表任務都結束了（測試與要等的畫面用）。永遠不丟錯。 */
  formsIdle(): Promise<void> {
    return this.formFiller.idle()
  }

  /**
   * 續寫、重寫一份報告的正文（PROMPTS 5.2 節的 continue、rewrite；AI_TASKS 3.23 節；dev/adr/0027 第三節）。不是一條任務鏈：不算一個回合、不推進亂數、
   * 不進回退步數（和文字槽的寫回一樣，用一份 system 的 text.fill 報告改那一份報告的 narration.text）。結果與數字一個都不動：寫正文收的 <results> 是那一份原本的。
   * - continue：那一份要已經有正文；新的一段接在後面（MORE_TEXT_JOIN）。direction 選填。
   * - rewrite：照 direction（玩家的意圖，原樣放進 <direction>，不篩選、不改寫）把整段重寫；沒寫 direction 不收。
   * AI 關著、寫正文被關掉、沒有服務商：skipped，不發請求。最新一條鏈還在跑、被活動擋住（commit:text.fill）、沒有這份報告：refused。
   * 回來時那一份不在了或正文已經被換過（又續寫了一次、回退了）：stale，什麼都不寫。
   */
  moreText(reportId: string, o: { mode: MoreTextMode; direction?: string }): Promise<MoreTextResult> {
    // 0eb：這一次的工作登記給 textsIdle（從開始到寫回或不寫）
    return this.textWork.track(this.moreTextNow(reportId, o))
  }

  /** moreText 的本體。 */
  private async moreTextNow(reportId: string, o: { mode: MoreTextMode; direction?: string }): Promise<MoreTextResult> {
    const refuse = (reason: string): MoreTextResult => ({ status: 'refused', reason })
    if (o?.mode !== 'continue' && o?.mode !== 'rewrite') throw new Error('moreText 的模式只有 continue、rewrite')
    const report = this.state.reports.find((r) => r.id === reportId && !r.retracted)
    if (!report) return refuse('找不到這一份報告。')
    const old = report.narration?.text
    if (o.mode === 'continue' && !old) return refuse('這一份還沒有正文，沒有東西可以接著寫。')
    const dir = this.directionFor(o.direction, true)
    if (o.mode === 'rewrite' && !dir.text) return refuse('重寫要寫一句想怎麼改。')
    if (this.last?.run.status === 'running') return refuse('上一個行動還在跑，等它結束再寫。')
    if (this.live.get(reportId)?.view.status === 'writing') return refuse('這一段正文還在寫，等它寫完或停掉再寫。')
    const block = this.blockOf(`commit:${TEXT_FILL_ACTION}`)
    if (block) return refuse(block)
    const settings = this.settings
    const adult = report.adult === true
    if (!settings.ai || !settings.narrate || this.hub.resolve(settings, 'narrate', { adult }) === null) return { status: 'skipped' }
    const input: NarrateInput = {
      ...this.reportInput(report, o.mode),
      ...(dir.text ? { direction: dir.text } : {}),
      ...(o.mode === 'continue' ? { written: old! } : {}),
    }
    // 等 AI 的這段期間，這一份不封存（Game.archiveLog 的保護）
    this.moreBusy.add(reportId)
    const gen = this.gen
    // 回退之後重做的另一份可能用到同一個 id：行動、鏈、結果對不上就是換掉了
    const identity = (r: Report): string => JSON.stringify([r.action, r.chain ?? null, r.outcome, r.narration?.results ?? null])
    const asked = identity(report)
    let out: Awaited<ReturnType<typeof runTask>>
    try {
      out = await this.ask(this.taskEnv, this.tasks.get('narrate')!, input, { settings, chain: 'more_text', step: o.mode, ...(adult ? { adult: true } : {}) }, { softFail: true })
    } finally {
      this.moreBusy.delete(reportId)
    }
    // 等的時候換了一局（開新局、讀檔、換包）：這是上一局的字，什麼都不寫、不記
    if (gen !== this.gen) return { status: 'stale' }
    const value = out.value as NarrateOutput | undefined
    const usage = usageOfAttempts(out.attempts)
    // 沒寫回去的每一種結果：用掉的 token 照樣記到那一份（dev/adr/0088；換過局的不記）
    const spent = <T>(r: T): T => {
      if (usage) this.spendUsage(reportId, report.chain, usage, gen)
      return r
    }
    if (out.status !== 'done' || !value?.text) {
      const problems = out.error ? aiFailReasons(out.error) : []
      return spent({ status: 'failed', ...(problems.length > 0 ? { problems } : {}) })
    }
    // 回來時：那一份還在、正文沒被換過、現在可以提交
    const now = this.state.reports.find((r) => r.id === reportId && !r.retracted)
    if (!now || now.narration?.text !== old || identity(now) !== asked) return spent({ status: 'stale' })
    if (this.busyNow()) return spent(refuse('上一個行動還在跑，等它結束再寫。'))
    if (this.live.get(reportId)?.view.status === 'writing') return spent(refuse('這一段正文還在寫，等它寫完或停掉再寫。'))
    const block2 = this.blockOf(`commit:${TEXT_FILL_ACTION}`)
    if (block2) return spent(refuse(block2))
    const text = o.mode === 'continue' ? `${old}${MORE_TEXT_JOIN}${value.text}` : value.text
    const draft: ReportDraft = {
      kind: 'system', action: TEXT_FILL_ACTION, location: clone(this.state.location), party: [], timeline: [],
      // 沒過格式檢查（EP (c)）：重寫照這一次的；續寫是前後兩段合起來的（前一段沒過的記號留著）
      changes: [{ op: 'narration', report: reportId, text, ...(o.mode === 'rewrite' ? { uncovered: value.uncovered } : {}), ...(moreUnchecked(o.mode, now.narration?.unchecked, value.unchecked)), ...(usage ? { usage } : {}) }],
      outcome: { result: 'filled', summary: o.mode === 'continue' ? '正文接著寫了一段。' : '正文照你的意思重寫了。' },
    }
    const state = this.state
    const kept = state.reports.length, seqBefore = state.seq.report
    const at = state.reports.findIndex((r) => r.id === reportId)
    // 結果與數字一個都不能動（和文字槽同一個比對）；例外是這一份報告的 uncovered（重寫之後漏寫的那幾行重算）
    const own = new RegExp(`^reports\\.${at}\\.narration\\.uncovered(\\.|$)`)
    try {
      const reports = commitAtomic(this.k, state, (tx) => {
        const made = tx.commit(draft)
        const changed = numericDiff(state, tx.work, kept).filter((p) => !own.test(p))
        if (changed.length > 0) throw new Error(`續寫、重寫動到了數字：${changed.join('、')}`)
        return made
      })
      if (this.last && this.last.seqAfter === seqBefore) this.last.seqAfter = this.state.seq.report
      this.notifyListeners(reports)
      // 續寫之後自動補一張（0ek-E，A6；照 ElondiaRPG 的 autoContinued）：只畫續寫的段落，原本的插圖留著
      if (o.mode === 'continue') void this.images.continued(reportId, textParagraphs(old ?? '').length + 1).catch(() => null)
      return { status: 'applied', report: reports[0]! }
    } catch (e) {
      return spent({ status: 'failed', problems: [(e as Error)?.message ?? String(e)] })
    }
  }

  // ---- 判定卡與日誌的即時正文（M7-live-text；dev/adr/0032；AI_TASKS 2.9 節） ----

  /**
   * 判定卡：最新一條鏈還在決定結果（running）或停在半路等玩家（paused）時，這一次在判定什麼、骰子與 DC、每一種成功程度大概會怎樣、
   * 每一步的白話名字與狀態、正在跑的那一步的思考。套用了（正文在背景寫）就是 null。每次呼叫都是新的一份。
   * 停在半路時三個按鈕照 stepActions（重試、用規則代替）與 cancelJudging（取消）。
   */
  judging(): JudgingView | null {
    const last = this.last
    return last ? judgingOf(this.k, this.state, last.run, last.label, this.outcomeCache) : null
  }

  /**
   * 正在等的那一步的行動名（0bk）：最新一條鏈還在跑或停在半路時，讀鏈的輸入——收報告草稿的鏈（narrated 等）是 draft.action（gear.equip、rest.sleep、contract.trigger……），
   * 可能進場景的行動是 action.kind，收行動的鏈（自由行動、談判）是 kind。讀不到（成人場景的一步、沒有判定）回 null。
   * 介面用它和 closeOnLog 的 { keep } 規則比對：這一步是視窗自己顯示結果的那幾種就留著，其餘的先回主畫面。
   */
  waitingAction(): string | null {
    const run = this.last?.run
    if (!run || (run.status !== 'running' && run.status !== 'paused')) return null
    const input = run.input
    if (!isRecord(input)) return null
    const name = (v: unknown): string | null => (typeof v === 'string' && v !== '' ? v : null)
    if (isRecord(input.draft)) return name(input.draft.action)
    if (isRecord(input.action)) return name(input.action.kind)
    return name(input.kind)
  }

  /** 判定中（最新一條鏈還在決定結果）：別的事都不能做，回傳原因；不在判定是 null。畫面照它把主要的按鈕灰掉、顯示原因。 */
  judgeBlock(): string | null {
    return this.busyNow() ? JUDGING_BLOCK : null
  }

  /**
   * 取消判定：還在跑的（running）取消（那一步回退拿掉、狀態不變）；停在半路的（paused）作廢。回 true 表示有東西被取消。
   * 還在跑的那一條，呼叫的人等的 Promise（act 等）會回 cancelled。
   */
  cancelJudging(): boolean {
    const run = this.last?.run
    if (!run) return false
    if (run.status === 'running') {
      run.cancel()
      return true
    }
    if (run.status === 'paused') {
      this.abandonPaused()
      this.notify([])
      return true
    }
    return false
  }

  /**
   * 日誌的即時正文：每一條正在寫、或沒寫成（失敗、被停掉）的正文，照開始的順序。寫好、寫回報告之後就不在這裡（畫面改讀報告的 narration）。
   * 回傳的是複本。正文與思考是原文，不篩選。
   */
  liveTexts(): LiveText[] {
    return [...this.live.values()].map((e) => clone(e.view))
  }

  /** 一條的即時正文（liveTexts 的一筆；key 是報告的 id，散文槽是 slot:<槽>:<ref>）。沒有是 null。 */
  liveText(key: string): LiveText | null {
    const e = this.live.get(key)
    return e ? clone(e.view) : null
  }

  /** 即時的東西有變化（串流的每一段、開始、結束、判定的思考）就叫 fn。回傳取消的函式。很頻繁：畫面自己節流。 */
  onLive(fn: () => void): () => void {
    this.liveListeners.push(fn)
    return () => { this.liveListeners = this.liveListeners.filter((x) => x !== fn) }
  }

  /**
   * 背景寫的正文都結束了（寫好、失敗、被停掉；測試與要等字的畫面用）。判定中先留著的不算（那時是 done）。永遠不丟錯。
   * 和 textsIdle 是同一件事（0eb：兩個名字以前等的不一樣——這個只等日誌那幾條、散文槽沒等到，textsIdle 只等文字槽——現在都等全部寫正文的工作）。
   */
  textIdle(): Promise<void> {
    return this.textsIdle()
  }

  /**
   * 停掉一條正在寫的正文：已經寫的留著（只在畫面上，不進存檔），那一條標成被停掉、可以重寫。沒有在寫回 false。
   * 散文槽停不了單獨一格（背景的文字槽是一起管的）：回 false。
   */
  stopText(key: string): boolean {
    const e = this.live.get(key)
    if (!e || e.view.status !== 'writing') return false
    if (e.run) e.run.stopText()
    else if (e.abort) e.abort.abort()
    else return false
    return true
  }

  /**
   * 這一條現在能不能重寫（null 是可以，字串是原因）：判定中不行、AI 關著或寫正文被關掉不行、找不到那一份不行。
   * 可以重寫的：已經有正文的（想換一版）；沒有正文但本來要寫的（textMissing：失敗、被停掉、寫到一半存的檔讀回來）；散文槽那一格。
   * 本來就不寫正文的（AI 關著時套用的、安靜的移動、沒有任務鏈的系統報告）不行。
   */
  rewriteBlock(key: string): string | null {
    if (this.busyNow()) return JUDGING_BLOCK
    const slot = parseSlotKey(key)
    if (slot) {
      if (!this.settings.ai) return 'AI 關著，不能重寫。'
      if (this.live.get(key)?.view.status === 'writing') return '這一段正文還在寫，等它寫完再寫。'
      return this.k.texts.get(slot.slot) ? null : '沒有這一格。'
    }
    const report = this.state.reports.find((r) => r.id === key)
    if (!report) return '找不到這一份報告。'
    if (report.retracted) return '這一份已經被收回了。'
    if (!report.narration?.text && !this.textMissing(key)) return '這一份沒有正文可以寫。'
    if (!this.settings.ai || !this.settings.narrate || this.hub.resolve(this.settings, 'narrate', { adult: report.adult === true }) === null) return 'AI 關著或寫正文被關掉，不能重寫。'
    return null
  }

  /**
   * 這一份報告本來要寫正文、但現在沒有（畫面在那一則放「重寫」）：有一筆沒寫成的即時正文（失敗、被停掉），
   * 或任務鏈的細節裡寫正文那一段（narrate、polish）停在沒寫完（等待、進行中、失敗：寫到一半存的檔讀回來就是這樣）。已經有正文是 false。
   */
  textMissing(key: string): boolean {
    const report = reportIndexOf(this.state.reports).byId.get(key)
    if (!report || report.retracted || report.narration?.text) return false
    const live = this.live.get(key)
    if (live && live.view.status !== 'done') return true
    // 開場白的錨（0cw）：記了 covers 就是本來要寫（寫失敗、被停掉、寫到一半存的檔讀回來）
    if (report.narration?.covers) return true
    if (!report.chain) return false
    const slot = this.state.chains[chainIndexOf(this.state.chains).at.get(report.chain) ?? -1]
    const steps = (slot?.detail as { steps?: StepRecord[] } | undefined)?.steps ?? []
    return steps.some((st) => st.kind === 'ai' && TEXT_PHASE_TASKS.includes(st.task ?? '') && (st.status === 'waiting' || st.status === 'running' || st.status === 'failed'))
  }

  /**
   * 這一份報告的正文是怎麼回事（M7-engine-followups-3 第 8 項；介面決定畫不畫「寫出經過／續寫／重寫」與「併進上一樓」的標示）。找不到是 null。唯讀。
   * - status：written 有正文；writing 正在背景寫；missing 本來要寫但沒寫成（可以重寫，同 textMissing）；quiet 這一種照設計不寫（日常、輿論戰的一步、
   *   同一個地方的走動、接委託）；off 本來會寫、但套用時 AI 或寫正文關著；none 不是任務鏈的報告（系統紀錄、建角這一類）。
   * - merged：這一份沒有算新的一樓、併進上一樓（任務鏈的樓層沒有往上加；沒有任務鏈的報告也是 true）。
   *   例外（0dr）：status 是 written、writing、missing 的那一份（自己有一段正文、正在寫、或本來要寫而沒寫成）一律 false——它是獨立的一段，
   *   不是併進上一條。例：開場白的錨（建角那一份，0cw）、介面舊路徑帶固定正文的那一則（ui.legacy）。
   * - why：沒有正文的原因（一句話）；written、writing 是 null。chain、chainName：走的那一條鏈（模板 id 與名字；任務鏈的細節清掉了就照路由表找，找不到是 null）。
   * - coveredBy：這一份併進了開場白，錨有正文或正在寫（0cw）；status 照這一份自己的。
   */
  textInfo(reportId: string): TextInfo | null {
    const report = reportIndexOf(this.state.reports).byId.get(reportId)
    if (!report) return null
    const chains = chainIndexOf(this.state.chains)
    const at = report.chain ? (chains.at.get(report.chain) ?? -1) : -1
    const slot = at >= 0 ? this.state.chains[at] : undefined
    // 自己的一段正文：寫好了、正在寫、本來要寫而沒寫成（下面 written、writing、missing 三種）
    const written = !!report.narration?.text
    const writing = !written && this.live.get(reportId)?.view.status === 'writing'
    const missing = !written && !writing && this.textMissing(reportId)
    // 自己有（或本來要有）一段正文的那一份是獨立的一段，不算併進上一條（0dr：開場白的錨、帶固定正文的系統紀錄）；其餘照任務鏈的樓層
    const merged = !(written || writing || missing) && (!slot || chains.floor.get(slot.floor)! < at)
    const detailChain = (slot?.detail as { chain?: unknown } | undefined)?.chain
    // 舊存檔的細節記的是改名前的 id（rest_short → daily；dev/adr/0033 第一節）：照新的名字查
    const chainId = typeof detailChain === 'string' ? (RENAMED_CHAINS[detailChain] ?? detailChain) : report.chain && report.action ? (this.k.chainRoutes.of(report.action)?.chain ?? null) : null
    const def = chainId ? this.chains.get(chainId) : undefined
    const by = this.coveredBy(report.id)
    const base = { merged, chain: chainId, chainName: def?.template.name ?? null, ...(by !== null ? { coveredBy: by } : {}) }
    if (written) return { status: 'written', ...base, why: null }
    if (writing) return { status: 'writing', ...base, why: null }
    if (missing) return { status: 'missing', ...base, why: '正文沒有寫成，可以重寫。' }
    if (!report.chain) return { status: 'none', ...base, why: '這是系統的紀錄，不寫正文。' }
    // 照設計不寫：這條鏈沒有寫正文那一步、永遠沒有正文，或這一份沒算新的一樓（有時才寫的鏈這一次沒寫）
    const writesText = !!def && def.template.steps.some((st) => st.kind === 'ai' && TEXT_PHASE_TASKS.includes(st.task ?? ''))
    if (def && (!writesText || def.hasText === false || (merged && typeof def.hasText === 'function'))) return { status: 'quiet', ...base, why: def.quiet ?? '這一種不寫正文。' }
    return { status: 'off', ...base, why: report.outcome.amnesia === true ? '這一段的記憶被抹掉了，不寫正文。' : '套用的時候 AI 或寫正文關著，沒有寫正文。' }
  }

  /** 併進開場白的那一份的錨（narration.covers 列了它、錨沒收回、有正文或正在寫）；沒有是 null（0cw）。 */
  private coveredBy(id: string): string | null {
    for (const r of reportIndexOf(this.state.reports).covering.get(id) ?? []) {
      if (r.narration?.text || this.live.get(r.id)?.view.status === 'writing') return r.id
    }
    return null
  }

  /**
   * 重寫一條的正文（背景，不擋玩家；回傳擋住的原因，開始了回 null）。正在寫的先停掉。
   * - 最近幾樓、套用時把寫正文挪到後面的鏈：整段重跑（同一份套用前的狀態與輸入，ChainRun.retryText）。
   * - 其餘（讀檔之後、更早的樓）：照報告寫一段新的（寫正文的 new 模式，<report> 與 <results> 是那一份的；和 moreText 同一份輸入）。
   * - 散文槽：那一格再請一次。
   * 寫好才寫回報告（和第一次一樣：不算一個回合、不推進亂數、不進回退步數、不另提交報告）。
   */
  rewriteText(key: string): string | null {
    const block = this.rewriteBlock(key)
    if (block) return block
    const slot = parseSlotKey(key)
    if (slot) {
      this.live.delete(key)
      this.textFiller.request([{ slot: slot.slot, ref: slot.ref }], 'screen')
      this.emitLive()
      return null
    }
    const old = this.live.get(key)
    const run = this.runFor(key)
    run?.useSettings(this.settings)
    if (run?.retryText()) return null
    if (old) {
      old.run?.stopText()
      old.abort?.abort()
      this.live.delete(key)
    }
    this.rewriteFromReport(key)
    return null
  }

  /** 這一份報告是哪一條還在記憶體裡、寫正文挪到套用之後的鏈寫的（重寫用）。 */
  private runFor(key: string): ChainRun | undefined {
    const report = this.state.reports.find((r) => r.id === key)
    if (!report?.chain) return undefined
    const runs = [...this.runs, ...(this.last ? [this.last.run] : [])]
    return runs.find((r) => r.status === 'applied' && r.textDeferred && r.id === report.chain && r.reports[0]?.id === key)
  }

  /** 照報告寫一段新的正文（rewriteText 的第二種）。開場白的錨照合成的那幾份重組（0cw）。 */
  private rewriteFromReport(key: string): void {
    const report = this.state.reports.find((r) => r.id === key)!
    this.writeFromInput(key, this.reportInput(report, 'new'), 'rewrite')
  }

  /**
   * 照一份報告重組寫正文的輸入（續寫、重寫用）：開場白的錨（narration.covers 是 opening）照合成的那幾份重組（openingInputOf；new 換成 opening 模式），
   * 其餘照那一份報告（narrateInputOfReport）。
   */
  private reportInput(report: Report, mode: string): NarrateInput {
    const covered = openingCovered(this.state, report)
    if (covered) return openingInputOf(this.k, this.state, covered, mode === 'new' ? OPENING_MODE : mode)
    return narrateInputOfReport(this.k, this.state, report, mode)
  }

  /**
   * 背景替一份報告寫一段新的正文（重寫、開場白）：開一筆即時正文（key 是報告的 id），寫好才寫回報告（queueText；不另提交報告、不算一個回合）。
   * chain 是請求的 meta 記的鏈名（rewrite、opening）。
   */
  private writeFromInput(key: string, input: NarrateInput, chain: string): void {
    const report = this.state.reports.find((r) => r.id === key)!
    const settings = this.settings
    // 成人路由：這一份是成人場景，或合成的輸入帶了 adult（開場白裡有一份是成人場景）
    const adult = report.adult === true || input.report.adult === true
    const ac = new AbortController()
    const expect = report.narration?.text ?? ''
    const entry = this.newEntry(key, report)
    entry.abort = ac
    entry.view.step = '寫正文'
    const token = entry.token
    let thinking = ''
    const onStream = (ev: TaskStreamEvent): void => {
      if (ev.type === 'thinking' && this.live.get(key) === entry && entry.token === token && entry.view.status === 'writing') {
        thinking += ev.text
        entry.view.thinking.text = thinking
      }
      this.streamInto(entry, token, 'text', '寫正文', ev, () => {
        thinking = ''
        delete entry.view.thinking.text
      })
    }
    const gen = this.gen
    entry.done = (async () => {
      const out = await this.ask(this.taskEnv, this.tasks.get('narrate')!, input, { settings, chain, step: 'text', ...(adult ? { adult: true } : {}) }, { signal: ac.signal, onStream })
      const e = this.live.get(key)
      // 被換掉、停掉、換過局：正文不寫；用掉的 token 照樣記（dev/adr/0088；換過局的不記）
      const spent = (): void => { const u = usageOfAttempts(out.attempts); if (u) this.spendUsage(key, report.chain, u, gen) }
      if (!e || e.token !== token) return spent()
      if (out.thinking !== undefined) e.view.thinking.text = out.thinking
      delete e.view.step
      const value = out.value as NarrateOutput | undefined
      if (out.status === 'done' && value?.text) {
        e.view.status = 'done'
        e.view.text = value.text
        const usage = usageOfAttempts(out.attempts)
        this.queueText({ key, token, report: key, ...(report.chain ? { chain: report.chain } : {}), text: value.text, uncovered: value.uncovered, ...(value.unchecked?.length ? { unchecked: value.unchecked } : {}), ...(out.thinking !== undefined ? { thinking: out.thinking } : {}), ...(usage ? { usage } : {}), expect })
      } else {
        e.view.status = ac.signal.aborted ? 'cancelled' : 'failed'
        e.view.error = ac.signal.aborted ? '已經停掉了。' : (out.error?.message ?? '正文沒有寫成。')
        spent()
      }
      this.emitLive()
    })().catch(() => undefined)
    // 0eb：這一份工作登記給 textsIdle
    this.textWork.track(entry.done)
    this.emitLive()
  }

  /** 開一筆即時正文（同一個鍵的舊的那一筆換掉）。 */
  private newEntry(key: string, report: Report | undefined, slot?: string): LiveEntry {
    const judge = report?.narration?.thinking?.judge
    const entry: LiveEntry = {
      view: { key, report: slot ? key.slice(`slot:${slot}:`.length) : key, ...(slot ? { slot } : {}), status: 'writing', text: '', thinking: judge ? { judge } : {} },
      token: ++this.liveSeq, base: '', raw: '', hadText: !!report?.narration?.text, done: Promise.resolve(),
    }
    this.live.set(key, entry)
    return entry
  }

  /** 串流的一個事件寫進一筆即時正文（換一步：前一步的字先當底；同一步的下一次嘗試：從頭來）。 */
  private streamInto(e: LiveEntry, token: number, step: string, name: string, ev: TaskStreamEvent, thinking: (t: string | undefined) => void): void {
    if (this.live.get(e.view.key) !== e || e.token !== token || e.view.status !== 'writing') return
    if (ev.type === 'attempt') {
      if (e.rawStep !== undefined && e.rawStep !== step) e.base = shownText(e.raw) || e.base
      e.raw = ''
      e.rawStep = step
      e.view.step = name
      e.view.text = e.base
      thinking(undefined)
    } else if (ev.type === 'text') {
      e.raw += ev.text
      const shown = shownText(e.raw)
      e.view.text = shown !== '' ? shown : e.base
    }
    this.emitLive()
  }

  /** 任務鏈的串流事件（ChainEnv.stream）：寫正文那一段的進日誌那一條；套用之前的只通知（判定卡讀步驟上的思考）。 */
  private chainStream(run: ChainRun, step: StepRecord, ev: TaskStreamEvent): void {
    if (run.status === 'applied' && run.isTextStep(step.id)) {
      const key = run.reports[0]?.id
      const e = key ? this.live.get(key) : undefined
      if (!e || e.run !== run || e.phase !== run.textPhase) return
      const sync = (): void => {
        const t = run.textThinking()
        if (t !== undefined) e.view.thinking.text = t
        else delete e.view.thinking.text
      }
      if (ev.type === 'thinking' && e.view.status === 'writing') sync()
      this.streamInto(e, e.token, step.id, run.stepName(step.id), ev, sync)
      return
    }
    if (ev.type !== 'text') this.emitLive()
  }

  /** 寫正文那一段在背景開始了（ChainEnv.textBegin）：開一筆即時正文。 */
  private textBegin(run: ChainRun, phase: number): void {
    this.runGen.set(run, this.gen)
    const key = run.reports[0]?.id
    if (!key) return
    const report = this.state.reports.find((r) => r.id === key)
    const old = this.live.get(key)
    if (old && old.run !== run) {
      old.abort?.abort()
      old.run?.stopText()
    }
    const e = this.newEntry(key, report)
    e.run = run
    e.phase = phase
    this.emitLive()
  }

  /** 寫正文那一段結束了（ChainEnv.textEnd）：寫好的寫回報告（判定中先留著）；失敗、被停掉的留在即時正文（已經寫的字留著，可以重寫）。 */
  private textEnd(run: ChainRun, end: TextPhaseEnd, phase: number): void {
    const key = run.reports[0]?.id
    const e = key ? this.live.get(key) : undefined
    if (!key || !e || e.run !== run || e.phase !== phase) {
      this.probe.emit('shell/game', 'text.live_drop', { chain: run.id, phase, status: end.status })
      // 即時正文已經拿掉（關掉 AI、被別的換掉）：正文不寫，用掉的 token 照樣記（dev/adr/0088；換過局的不記）
      if (key && end.usage) this.spendUsage(key, run.id, end.usage, this.runGen.get(run))
      return
    }
    if (end.thinking !== undefined) e.view.thinking.text = end.thinking
    delete e.view.step
    if (end.status === 'done') {
      const unpolished = run.steps.find((s) => s.task === 'polish' && s.status === 'fallback' && s.error && s.error.kind !== 'cancel')
      if (unpolished) for (const fn of this.noticeListeners) fn(`潤色沒有成功，保留潤色前的正文（${unpolished.error!.message}）。`)
      e.view.status = 'done'
      if (end.text !== undefined) e.view.text = end.text
      this.queueText({
        key, token: e.token, report: key, chain: run.id, run,
        ...(end.text !== undefined ? { text: end.text, uncovered: end.uncovered, ...(end.unchecked?.length ? { unchecked: end.unchecked } : {}) } : {}), ...(end.thinking !== undefined ? { thinking: end.thinking } : {}),
        ...(end.usage ? { usage: end.usage } : {}),
      })
    } else {
      e.view.status = end.status
      e.view.error = end.status === 'cancelled' ? '已經停掉了。' : (end.error?.message ?? '正文沒有寫成。')
      // 沒寫成、被停掉：正文不寫（留在即時正文、可以重寫），用掉的 token 記到那一份報告（dev/adr/0088；ADR 0034 第四節原本不記）
      if (end.usage) this.spendUsage(key, run.id, end.usage, this.runGen.get(run))
    }
    this.emitLive()
  }

  /** 寫正文那一段被重寫換掉時用掉的 token（ChainEnv.textSpent）：記到那一條鏈的那一份報告。 */
  private textSpent(run: ChainRun, usage: TokenTally): void {
    const key = run.reports[0]?.id
    if (key) this.spendUsage(key, run.id, usage, this.runGen.get(run))
  }

  /**
   * 沒寫進正文的那幾次用掉的 token（dev/adr/0088；待修 #24 的延續）：寫正文失敗、被停掉、被重寫換掉、寫好卻沒寫回去、文字槽沒寫回去、續寫沒成。
   * 往上加在那一份報告的 narration.usage（不動正文）；那一份被收掉了加在收它的那一份；不在了（回退掉了）、已經換成別條鏈的（chain 對不上）、
   * 換過局的（gen 對不上：開新局、讀檔之後才回來的）不記。判定中先留著，和寫好的正文一起寫回（flushText）。
   */
  private spendUsage(report: string, chain: string | undefined, usage: TokenTally, gen: number | undefined = this.gen): void {
    if (gen !== this.gen) return
    const p: TextPatch = { key: '', token: -1, report, ...(chain !== undefined ? { chain } : {}), usage: clone(usage), spend: gen }
    if (this.busyNow()) this.textHeld.push(p)
    else this.applySpend(p)
  }

  /** 把一筆只記用量的寫上去（spendUsage）。 */
  private applySpend(p: TextPatch): void {
    if (p.spend !== this.gen || !p.usage) return
    const r = this.state.reports.find((x) => x.id === p.report)
    if (!r) return void this.usageToFolder(p.report, p.usage)
    if (p.chain !== undefined && r.chain !== p.chain) return
    try {
      commitAtomic(this.k, this.state, (tx) => this.k.changes.applyAll(tx.work, [{ op: 'narration', report: r.id, usage: clone(p.usage!) }]))
    } catch {
      // 用量記不上去不影響遊戲（只是統計）
      return
    }
    this.notifyListeners([])
  }

  /** 散文槽開始在背景寫（FillHost.track）：開一筆即時正文，回傳收串流與結果的回呼。 */
  private slotTrack(slot: string, ref: string): FillTrack | undefined {
    const key = `slot:${slot}:${ref}`
    const report = this.state.reports.find((r) => r.id === ref)
    const e = this.newEntry(key, report, slot)
    if (report) e.hadReport = true
    const token = e.token
    const name = this.k.texts.get(slot)?.name ?? '寫正文'
    let thinking = ''
    this.emitLive()
    return {
      stream: (ev) => {
        if (ev.type === 'thinking' && this.live.get(key) === e && e.token === token && e.view.status === 'writing') {
          thinking += ev.text
          e.view.thinking.text = thinking
        }
        this.streamInto(e, token, slot, name, ev, () => {
          thinking = ''
          delete e.view.thinking.text
        })
      },
      end: (o) => {
        if (this.live.get(key) !== e || e.token !== token) return
        if (o.thinking !== undefined) e.view.thinking.text = o.thinking
        delete e.view.step
        // 寫回去了：報告裡有了，這一筆拿掉
        if (o.status === 'done') this.live.delete(key)
        else {
          e.view.status = o.status
          e.view.error = o.status === 'cancelled' ? '已經停掉了。' : (FILL_WHY[o.error ?? ''] ?? o.error ?? '正文沒有寫成。')
        }
        this.emitLive()
      },
    }
  }

  /** 寫好的正文：判定中先留著，否則馬上寫回。 */
  private queueText(p: TextPatch): void {
    if (this.busyNow()) this.textHeld.push(p)
    else this.applyText(p)
  }

  /** 判定結束了：把先留著的正文寫回去（notify 時）。 */
  private flushText(): void {
    if (this.textHeld.length === 0 || this.busyNow()) return
    for (const p of this.textHeld.splice(0)) this.applyText(p)
  }

  /**
   * 把寫好的正文寫回那一份報告（M7-live-text；dev/adr/0032 第二節）：narration 變更（正文、漏寫的行、寫正文的思考）加上任務鏈的細節（還留著細節的話），
   * 直接套在狀態上——**不另提交報告**：報告的流水號、樓層、亂數、回退步數都不動，掛鉤不跑，最新一樓照樣能重試。
   * 對不上就丟掉：那一筆換過了（token）、報告不在了、報告不是這條鏈的、從報告重寫時正文已經被換過。
   */
  private applyText(p: TextPatch): void {
    if (p.spend !== undefined) return this.applySpend(p)
    const e = this.live.get(p.key)
    if (!e || e.token !== p.token) {
      this.probe.emit('shell/game', 'text.live_drop', { report: p.report, reason: 'stale' })
      // 被換掉的那一次：正文不寫，用掉的 token 照樣記（dev/adr/0088）
      if (p.usage) this.applySpend({ ...p, spend: this.gen })
      return
    }
    const at = this.state.reports.findIndex((r) => r.id === p.report)
    const r = at >= 0 ? this.state.reports[at] : undefined
    if (!r || (p.chain !== undefined && r.chain !== p.chain) || (p.expect !== undefined && (r.narration?.text ?? '') !== p.expect)) {
      this.live.delete(p.key)
      // 那一份在寫的時候被一段活動的結束收掉了（例：戰鬥最後一回合的小段還在寫，戰鬥就結束了）：正文不寫，用掉的 token 照樣記到收它的那一份（待修 #24；dev/adr/0087 第六節）
      if (!r && p.usage) this.usageToFolder(p.report, p.usage)
      this.probe.emit('shell/game', 'text.live_drop', { report: p.report, reason: 'gone' })
      return void this.emitLive()
    }
    const changes: Change[] = []
    if (p.text !== undefined || p.thinking !== undefined || p.usage) {
      changes.push({
        op: 'narration', report: p.report,
        ...(p.text !== undefined ? { text: p.text } : {}), ...(p.text !== undefined && (p.uncovered?.length || r.narration?.uncovered?.length) ? { uncovered: [...(p.uncovered ?? [])] } : {}),
        ...(p.text !== undefined && p.unchecked?.length ? { unchecked: [...p.unchecked] } : {}),
        ...(p.thinking !== undefined ? { thinking: { text: p.thinking } } : {}),
        ...(p.usage ? { usage: clone(p.usage) } : {}),
      })
    }
    if (p.run) {
      const slot = this.state.chains.find((x) => x.id === p.run!.id)
      if (slot?.detail && !slot.cleaned) changes.push({ op: 'chain', slot: { ...clone(slot), detail: p.run.detail() } })
    }
    if (changes.length > 0) {
      try {
        commitAtomic(this.k, this.state, (tx) => this.k.changes.applyAll(tx.work, changes))
      } catch (err) {
        e.view.status = 'failed'
        e.view.error = `正文寫不回去（${(err as Error)?.message ?? String(err)}）。`
        return void this.emitLive()
      }
    }
    // 套用時回傳的那一份（ActResult.reports）也跟著補上，和狀態裡的一樣
    const mine = p.run?.reports[0]
    if (mine && mine.id === p.report) mine.narration = clone(this.state.reports[at]!.narration)
    this.live.delete(p.key)
    this.probe.emit('shell/game', 'text.live', { report: p.report, ...(p.chain ? { chain: p.chain } : {}), text: p.text !== undefined, thinking: p.thinking !== undefined })
    this.notifyListeners([])
    // 自動插圖只看有正文的報告：第一次有正文時再問一次
    if (!e.hadText && p.text !== undefined) this.images.observe([this.state.reports[at]!])
    this.emitLive()
  }

  /** 被收掉的那一份（id）的用量加到收它的那一份（foldedInto；找不到就不記）。只加 usage，不動正文。 */
  private usageToFolder(id: string, usage: TokenTally): void {
    const into = foldedInto(this.state, id)
    if (!into) return
    try {
      commitAtomic(this.k, this.state, (tx) => this.k.changes.applyAll(tx.work, [{ op: 'narration', report: into.id, usage: clone(usage) }]))
    } catch {
      // 用量記不上去不影響遊戲（只是統計）
    }
  }

  /**
   * 停掉所有背景寫的正文、清空登錄表（開新局、讀檔、換包、關掉 AI 時引擎自己叫；畫面回到標題時叫）。之後回來的結果都對不上、丟掉。
   * 已經寫好、寫回報告的不動；判定中的鏈不動（取消判定用 cancelJudging）。
   */
  stopAllText(): void {
    for (const e of this.live.values()) {
      e.run?.stopText()
      e.abort?.abort()
    }
    this.live.clear()
    // 留著的正文不寫了；用掉的 token 照樣記（換成只記用量的；開新局、讀檔是在這之後才換局號，所以不會記到新的那一局，dev/adr/0088）
    this.textHeld = this.textHeld.flatMap((p): TextPatch[] => (p.spend !== undefined ? [p] : p.usage ? [{ key: '', token: -1, report: p.report, ...(p.chain !== undefined ? { chain: p.chain } : {}), usage: p.usage, spend: this.gen }] : []))
    this.emitLive()
  }

  /** 整份換狀態之後：報告不在了（或換成別條鏈的）的那幾筆停掉、拿掉（回退到還在寫的那一條）。 */
  private pruneLive(): void {
    let changed = false
    for (const [key, e] of this.live) {
      if (e.view.slot) {
        // 散文槽：替它寫的那一份被回退掉了，寫到一半的字一起拿掉（之後的報告會用到同一個 id）
        if (e.hadReport && !this.state.reports.some((x) => x.id === e.view.report)) {
          this.live.delete(key)
          changed = true
        }
        continue
      }
      const r = this.state.reports.find((x) => x.id === e.view.report)
      if (r && (!e.run || r.chain === e.run.id)) continue
      e.run?.stopText()
      e.abort?.abort()
      this.live.delete(key)
      changed = true
    }
    this.textHeld = this.textHeld.filter((p) => p.spend !== undefined || this.live.get(p.key)?.token === p.token)
    if (changed) this.emitLive()
  }

  private emitLive(): void {
    for (const fn of this.liveListeners) {
      try { fn() } catch { /* 畫面的錯不影響遊戲 */ }
    }
  }

  // ---- 戰鬥（COMBAT_SYSTEM；dev/adr/0010、0011）：每一步是一份報告，直接提交；結束時跑 battle_end 這條鏈 ----

  /** 進行中的戰鬥；沒有在打是 null。 */
  get battle(): BattleState | null {
    return this.state.battle
  }

  /** 現在輪到誰、每個行動能不能做、做不到的原因。畫面照這個顯示，不自己判斷。 */
  battleOptions(): BattleOptions | null {
    return battleOptions(this.k, this.state)
  }

  /**
   * 進行中的戰鬥的唯讀視圖（BattleView：命中率、修正、單位的查詢）：功能的畫面函式收的就是它（例：features/mech 的 mechView(view, unit)）。
   * 沒有在打是 null。視圖建在一份複製的戰鬥狀態上，拿它叫畫面函式不會動到遊戲的狀態（呼叫前後逐位元組相同）；不要拿它改戰鬥，改戰鬥走 battleAct。
   * 每次呼叫都是新的一份（戰鬥一步之後重新拿）。M6 收尾（介面原本自己 new 一個 BattleRun）。
   */
  battleView(): BattleView | null {
    const b = this.state.battle
    return b ? new BattleRun(this.k, this.state, clone(b)) : null
  }

  /**
   * 畫面看到的戰鬥（M7-engine-followups-3 第 7 項；M7-plan EA (b)；core/battle/shown.ts）：平常敵方的狀態、buff、確切的耐久藏起來（量條只給比例，
   * 單位與和人重疊的東西多 hidden: true），攤開（效果 reveal）之後照實；revealed 是每一方現在攤不攤開。只是複本，不影響規則；沒有在打是 null。
   * 介面畫戰場（卡片、量條、狀態列、機甲）讀它，不讀 state.battle。戰鬥紀錄不過濾。
   */
  battleShown(viewer: BattleSide = 'ally'): ShownBattle | null {
    const b = this.state.battle
    // 帶著 revealed 標籤的狀態（探針、掃描器；0km-W1 G6-i）的那一個人照實
    return b ? shownBattle(b, viewer, (ext, u) => this.k.battle.hideExt(ext, u), (u) => statusRevealed(this.k.content, u)) : null
  }

  /**
   * 開打。留一步回退（回退就回到開打之前），並存一份「戰鬥開打前」的快照：戰敗之後可以重來這場戰鬥（COMBAT_SYSTEM 8.4 節）。
   * 回傳提交的報告，第一份是 battle.start（開場的每一拍在它的 timeline：畫面放進戰鬥紀錄）。
   * 不成立（已經在打、沒有人上場）丟錯；有等著選的戰敗時丟 ActionBlocked。狀態不變。
   */
  startBattle(setup: BattleSetup, o: { label?: string; snapshot?: boolean } = {}): Report[] {
    if (this.state.battle) throw new Error('已經有一場戰鬥在進行。')
    const block = this.blockOf('battle.start', undefined, { kind: 'battle', setup })
    if (block) throw new ActionBlocked(block)
    const draft = startBattle(this.k, this.state, setup)
    draft.changes.push(...this.battleSnapshotChanges(this.state, setup, o))
    return this.commitNow(draft, { label: o.label ?? '開戰', turn: false })
  }

  /**
   * 開打前的快照的變更：上一場留下來的先丟（同一時間只留這一場的；這一場不留快照時也丟，免得打輸時標到別場的快照上），
   * 再存這一場的（state 是開打之前的狀態）。data.setup 是重來這場戰鬥時要照著再開的設定。
   */
  private battleSnapshotChanges(state: GameState, setup: BattleSetup, o: { label?: string; snapshot?: boolean } = {}): Change[] {
    const changes: Change[] = [{ op: 'snapshot.drop', kind: 'battle' }]
    if (o.snapshot !== false) {
      const slot: SnapshotSlot = { id: `s${state.seq.uid + 1}`, kind: 'battle', label: o.label ?? '戰鬥開打前', raw: snapshotText(state), data: { setup: clone(setup) as unknown as Record<string, unknown> } }
      changes.push({ op: 'snapshot.add', slot })
    }
    return changes
  }

  private battleStep(make: () => ReportDraft): BattleStepResult {
    if (this.last?.run.status === 'running') throw new Error('上一條任務鏈還在跑。')
    let draft: ReportDraft
    try {
      draft = make()
    } catch (e) {
      if (e instanceof BattleBlocked) return { status: 'refused', reports: [], reasons: e.reasons, over: !!this.state.battle?.result }
      throw e
    }
    // 併進最新一樓：戰鬥裡的每一步不另留回退（回退回到開打之前）；也不算一個回合
    const round = this.state.battle?.round
    const reports = this.commitNow(draft, { attach: true, turn: false })
    this.roundProse(round, reports)
    return { status: 'applied', reports, over: !!this.state.battle?.result }
  }

  /**
   * 每一回合的一小段（AI_TASKS 3.9 節第 4 步；dev/adr/0029 第五節）：設定 combat_text 開著（預設關）、這一步跨進下一回合、戰鬥還沒分出結果時，
   * 替開始新回合的那一份報告宣告散文槽 battle_round（背景寫，不擋玩家；AI 關著、寫正文關掉時不寫）。數字都不動。
   */
  private roundProse(before: number | undefined, reports: Report[]): void {
    const b = this.state.battle
    if (!this.settings.combat_text || before === undefined || !b || b.result || b.round <= before) return
    const ref = [...reports].reverse().find((r) => r.action === 'battle.step' && r.timeline.some((x) => x.tag === 'round'))
    if (!ref) return
    this.textFiller.request([{ slot: BATTLE_ROUND_SLOT, ref: ref.id }], 'report')
    this.textFiller.flush()
  }

  /** 玩家的一步。做不成回傳 refused 與每一條原因（缺的是哪個條件），狀態不變。 */
  battleAct(input: BattleInput): BattleStepResult {
    return this.battleStep(() => battleAct(this.k, this.state, input))
  }

  /** AI 的一步（輪到 AI 操縱的人時呼叫）。anyone：輪到玩家的人時也由程式代打（自動戰鬥、沒有畫面的測試）。 */
  battleNext(o: { anyone?: boolean } = {}): BattleStepResult {
    return this.battleStep(() => battleAuto(this.k, this.state, o))
  }

  /**
   * 戰鬥分出結果之後的結算：跑 battle_end 這條鏈（結算 → 寫正文 → 套用）。套用之後 state.battle 變回 null，
   * 這場戰鬥每一步的報告收成一份 combat 報告；AI 關閉時只有戰報（摘要）。
   */
  async finishBattle(opts: ActOptions & { direction?: string } = {}): Promise<ActResult> {
    // 玩家的寫法指令（COMBAT_SYSTEM 8.3 節）：最多 200 字，原樣放進寫正文；結果與分支不受影響
    const dir = this.directionFor(opts.direction, this.narrateLive())
    const input: BattleEndInput | null = dir.text ? { direction: dir.text } : null
    const r = await this.runChain('battle_end', input, opts, '戰鬥結束')
    return dir.notices.length > 0 ? { ...r, notices: dir.notices } : r
  }

  /**
   * 回到一份快照那一刻（保留之後的紀錄；見 rewind）。比它晚存的快照與它自己一起丟掉，比它早的留著。
   * 失敗回傳錯誤訊息；成功回傳 null。
   */
  rewindTo(id: string, opts: { summary: string; fresh?: boolean; reason?: ReportRewind['reason'] }): string | null {
    const i = this.state.snapshots.findIndex((x) => x.id === id)
    if (i < 0) return '沒有這份快照。'
    const keep = clone(this.state.snapshots.slice(0, i))
    return this.rewind(this.state.snapshots[i]!.raw, opts, keep)
  }

  /**
   * 回到最近一份這個種類的快照（dev/adr/0016 第二節；rewindTo 的包裝）：比它晚的快照與它自己一起丟掉，比它早的留著；
   * 之後的紀錄留著並標成被收回，summary 寫成一筆 system 的報告，rewind.keep 掛點照舊。
   * 報告帶 rewind 時外殼提交完會自己呼叫同一套（撤退、委託失敗都是一份帶 rewind 的報告，介面不直接呼叫這個）。
   * 直接呼叫的人先問 blockOf('rewind:<種類>')：這裡也問，被活動擋下回傳它的原因。
   * 找不到那種快照、回不去回傳原因（狀態不變）；成功回傳 null。
   * o.fresh（見 ReportRewind.fresh）：回去之後亂數的游標往前推，骰子不固定；一般的回退不給。
   */
  rewindToKind(kind: string, summary: string, o: { fresh?: boolean; reason?: ReportRewind['reason'] } = {}): string | null {
    const block = this.blockOf(`rewind:${kind}`)
    if (block) return block
    const slot = [...this.state.snapshots].reverse().find((x) => x.kind === kind)
    if (!slot) return noSnapshotOfKind(kind)
    return this.rewindTo(slot.id, { summary, ...(o.fresh ? { fresh: true } : {}), ...(o.reason ? { reason: o.reason } : {}) })
  }

  /**
   * 一步裡的 rewind（在 commitAtomic 裡面，提交完、開完活動之後）：這一步的報告裡有一份帶 rewind，就在同一次提交裡回到最近一份那個種類的快照。
   * 找不到快照、回不去，丟 ActionBlocked：整步不成立（狀態回到這一步之前，含那份報告本身；同 launch 開不成）。
   * 一步只能有一份帶 rewind 的報告。回傳的報告（reports）原地改：標成被收回、最後接上交代這件事的那一份。
   */
  private rewindIn(tx: CommitTx, reports: Report[]): void {
    const asked = reports.filter((r) => r.rewind)
    if (asked.length === 0) return
    if (asked.length > 1) throw new Error(`同一步裡有 ${asked.length} 份報告都帶 rewind（${asked.map((r) => r.action ?? r.id).join('、')}）：一步只能回到一份快照。`)
    const { kind, summary, reason } = asked[0]!.rewind!
    if (reason !== undefined && reason !== 'retreat' && reason !== 'fail') throw new Error('rewind.reason 要是 retreat（撤退）或 fail（失敗）')
    const at = tx.work.snapshots.map((x) => x.kind).lastIndexOf(kind)
    if (at < 0) throw new ActionBlocked(noSnapshotOfKind(kind))
    const res = this.restoreFrom(tx.work, tx.work.snapshots[at]!.raw, summary, clone(tx.work.snapshots.slice(0, at)), asked[0]!.rewind!.fresh === true, reason)
    if (typeof res === 'string') throw new ActionBlocked(res)
    replaceInPlace(tx.work, res.next)
    const retracted = new Set(res.next.reports.filter((r) => r.retracted).map((r) => r.id))
    reports.forEach((r, i) => { if (retracted.has(r.id)) reports[i] = { ...r, retracted: true } })
    // 交代回到快照的那一份，加上掛鉤（report.after）接著提交的（例：commission.failed）：都是這一步的報告
    reports.push(...res.reports)
  }

  /**
   * 重來這場戰鬥（COMBAT_SYSTEM 8.4 節：任何難度、任何存檔規則下都可以）：回到開打之前，照同一份設定再開打一次。
   * 紀錄、性經歷留著；骰子換一組（rewindTo 的 fresh）：同一場重來幾次、讀回重來前的存檔再重來，先攻與之後每一顆都重擲。其餘的狀態就是開打前那一刻。
   * 只在兩個時候成立：這一場還在打（打到一半重新開始），或這一場打輸了、還在等玩家三選一。
   * 打贏、脫離、戰敗已經接受之後，開打前的快照已經丟掉，不能再重來（不然就是一個沒有步數限制的回退；不變式第 4 條）。
   * 打到一半重來的，先把這一場到現在的每一步收成一份報告（留在紀錄裡、標成被收回），不然重來幾次紀錄裡就多幾百筆。
   * 不成立回傳原因（狀態不變）；成功回傳 null。
   */
  retryBattle(summary = '你回到開打之前。剛才那一場像一段太真的預演。'): string | null {
    const fighting = this.state.battle
    const waiting = this.pendingDefeat
    const slot = fighting ? [...this.state.snapshots].reverse().find((x) => x.kind === 'battle') : waiting ? this.state.snapshots.find((x) => x.id === waiting.snapshot) : undefined
    const setup = slot?.data?.setup as BattleSetup | undefined
    if (!slot || !setup) return fighting ? '這一場開打前沒有留快照，不能重來。' : '沒有這場戰鬥開打前的快照。'
    if (this.last?.run.status === 'running') return '上一條任務鏈還在跑。'
    // 回不去的話（快照壞了）整件事不成立：連「把這一場收成一份」也收回去
    const before = fighting ? clone(this.state) : null
    if (fighting) this.commitNow(abortBattle(this.k, this.state), { attach: true, turn: false })
    const err = this.rewindTo(slot.id, { summary, fresh: true })
    if (err) {
      if (before) {
        replaceInPlace(this.state, before)
        this.notify([])
      }
      return err
    }
    this.startBattle(setup, { label: slot.label })
    return null
  }

  /**
   * 回到這個階段開始時（戰敗三選一的第三個；COMBAT_SYSTEM 8.4 節）：回到開打前那份快照之前最近的一份 `stage` 快照
   * （rewindTo：比它晚的快照一起丟掉），骰子換一組，和重來、撤退一樣。沒有（副本以外的戰鬥）就等於重來這場戰鬥（retryBattle）。
   * 只在等玩家三選一時成立；不成立或回不去回傳原因（狀態不變），成功回傳 null。
   */
  rewindToStage(): string | null {
    const waiting = this.pendingDefeat
    if (!waiting) return '現在沒有在等戰敗的選擇。'
    const at = this.state.snapshots.findIndex((x) => x.id === waiting.snapshot)
    const stage = this.state.snapshots.slice(0, Math.max(0, at)).reverse().find((x) => x.kind === 'stage')
    if (!stage) return this.retryBattle()
    return this.rewindTo(stage.id, { summary: '你回到這個階段開始的時候。', fresh: true })
  }

  // ---- 成人場景（dev/work/M4-core-scene-ai.md；AI_TASKS 3.5～3.8 節；dev/adr/0019 第十三節）：sceneBegin、sceneStep、sceneFinish ----

  /** 玩家寫的寫法指令：最多 DIRECTION_MAX 字（超過截斷並提醒）；原樣放進 prompt，不篩選、不改寫、不提示；live 是 false（AI 關著）時不收、提醒一句。 */
  private directionFor(raw: string | undefined, live: boolean): { text?: string; notices: string[] } {
    if (typeof raw !== 'string' || raw.trim() === '') return { notices: [] }
    const notices: string[] = []
    const chars = Array.from(raw)
    const text = chars.length > DIRECTION_MAX ? chars.slice(0, DIRECTION_MAX).join('') : raw
    if (chars.length > DIRECTION_MAX) notices.push(`指令最多 ${DIRECTION_MAX} 字，超過的部分沒有送出。`)
    if (!live) return { notices: [...notices, 'AI 關著，指令不會用到。'] }
    return { text, notices }
  }

  /** 寫正文有沒有人在寫：總開關開著、設定沒有關掉敘事、有服務商（真的或假的）。 */
  private narrateLive(): boolean {
    return this.settings.ai && this.settings.narrate && this.hub.resolve(this.settings, 'narrate', { adult: true }) !== null
  }

  /**
   * 成人場景的 AI 走到哪裡（照設定與有沒有服務商）。AI 關著（總開關關、沒有服務商）是 pure：三個入口直接呼叫功能的純函式、用 commit 提交，
   * 和介面現在直接呼叫的一樣；sceneAi 是 off 時只剩結束之後整場的正文（text）。
   */
  sceneRoute(): SceneRoute {
    if (!this.settings.ai || this.hub.resolve(this.settings, 'narrate', { adult: true }) === null) return 'pure'
    const m = sceneAiOf(this.settings)
    return m === 'off' ? 'text' : m
  }

  private sceneResult(status: ActStatus, o: Partial<SceneResult> = {}): SceneResult {
    return { status, reports: [], notices: [], ended: false, ...o }
  }

  /**
   * 開成人場景。給場景的設定（SceneSetup）就直接開（和 launch('scene', ...) 一樣，留一步回退）；給 { action, ... }（可能進場景的行動：誘惑、性交易、蜜罐的那一步）
   * 就跑 adult_action 這條鏈：擲骰 → 判定 → 結算上限 → scene_gate →（進）場景開起來，玩家可以玩，或在還沒有任何行動時略過（sceneFinish({ how: 'skip' })）/（不進）算回報、算關係、寫正文。
   * 做不成回傳 refused 與原因；started 是這一步之後場景有沒有開起來。
   */
  async sceneBegin(arg: SceneSetup | AdultActionInput, o: SceneBeginOptions = {}): Promise<SceneResult> {
    if (isRecord(arg) && isRecord(arg.action) && typeof arg.action.kind === 'string') {
      const input = arg as unknown as AdultActionInput
      const r = await this.startChain(ADULT_ACTION_CHAIN, input, o, input.action.text || input.action.kind, { doing: `chain:${ADULT_ACTION_CHAIN}` })
      return this.sceneResult(r.status, { reports: r.reports, run: r.run, ...(r.reason ? { reason: r.reason } : {}), started: sceneRawOf(this.state) !== null })
    }
    try {
      const reports = this.launch('scene', arg, o.origin ?? { by: 'shell' }, o.label ? { label: o.label } : {})
      return this.sceneResult('applied', { reports, started: true })
    } catch (e) {
      if (e instanceof ActionBlocked) return this.sceneResult('refused', { reason: e.reason, started: false })
      throw e
    }
  }

  /**
   * 場景的一步：輪到玩家時給一個行動（SceneInput；給 stop 就是 sceneFinish），輪到對方時不給（對方的一步）。
   * - pure：功能的純函式，用 commit 提交（逐欄和直接呼叫一樣）。
   * - text：同上；結束的那一步用 commitNarrated 寫整場的正文（和 M2 一樣）。
   * - closing：每一步照規則走；讓場景結束的那一步跑收尾段（reward、sex_record、sink、tendency、relate 同時跑 → SceneEnv.closing → 寫正文）。
   * - full：另外對方的每一步跑 scene_turn（同圈每個人依序各一次）、玩家說話與對方說話時跑 scene_talk。
   * 做不成（不是你的回合、行動點不夠……）回傳 refused 與功能給的原因，狀態不變。
   */
  async sceneStep(input?: SceneInput, opts: ActOptions = {}): Promise<SceneResult> {
    const scene = sceneRawOf(this.state)
    if (!scene) return this.sceneResult('refused', { reason: '現在沒有進行中的成人場景。' })
    if (input?.kind === 'stop') return this.sceneFinish({ how: 'stop' }, opts)
    const mode: SceneRoundMode = scene.turn === scene.pc ? 'pc' : 'npc'
    let d0: ReportDraft
    try {
      if (input) d0 = sceneAct(this.k, this.state, input)
      else if (mode === 'pc') return this.sceneResult('refused', { reason: '輪到你了：要給一個行動。' })
      else d0 = sceneNext(this.k, this.state)
    } catch (e) {
      if (e instanceof ActionBlocked) return this.sceneResult('refused', { reason: e.reason })
      throw e
    }
    const route: SceneRoute = opts.rulesOnly ? 'pure' : this.sceneRoute()
    const ended = d0.action === 'scene.end'
    const needsAi = route === 'full' && (mode === 'npc' ? aiTurnNeeded(scene) : input?.kind === 'talk')
    if (route === 'pure' || route === 'text' || (!ended && !needsAi)) return this.sceneCommit(d0, route, '場景', undefined, opts)
    const chainInput: SceneRoundInput = { mode, ...(mode === 'pc' ? { input } : {}) }
    return this.sceneRound(chainInput, d0, '場景', opts)
  }

  /**
   * 結束這一場：玩家按停下（how: 'stop'，預設）、略過（'skip'；還沒有任何行動時才行）、被外面打斷（'interrupt'）。
   * 略過時玩家可以寫一段指令（direction，最多 200 字）：收尾段的寫正文照它寫經過與文風，算性經歷與算傾向把它當參考；數字不受影響。
   * 玩家的指令不經篩選與改寫、原樣放進 prompt；AI 關著時不收，回傳提醒「AI 關著，指令不會用到。」照常結束。
   */
  async sceneFinish(o: SceneFinishOptions = {}, opts: ActOptions = {}): Promise<SceneResult> {
    const scene = sceneRawOf(this.state)
    if (!scene) return this.sceneResult('refused', { reason: '現在沒有進行中的成人場景。' })
    const how = o.how ?? 'stop'
    let d0: ReportDraft
    try {
      d0 = how === 'skip' ? sceneSkip(this.k, this.state) : how === 'interrupt' ? sceneInterrupt(this.k, this.state) : sceneAct(this.k, this.state, { kind: 'stop' })
    } catch (e) {
      if (e instanceof ActionBlocked) return this.sceneResult('refused', { reason: e.reason })
      throw e
    }
    const route: SceneRoute = opts.rulesOnly ? 'pure' : this.sceneRoute()
    const dir = this.directionFor(o.direction, route !== 'pure')
    const label = how === 'skip' ? '略過場景' : '場景結束'
    if (route === 'pure' || route === 'text') return this.sceneCommit(d0, route, label, dir, opts)
    return this.sceneRound({ mode: how, ...(dir.text ? { direction: dir.text } : {}) }, d0, label, opts, dir.notices)
  }

  /** pure 與 text：功能的草稿直接提交；結束的那一步在 text 時寫整場的正文。 */
  private async sceneCommit(d0: ReportDraft, route: SceneRoute, label: string, dir: { text?: string; notices: string[] } | undefined, opts: ActOptions): Promise<SceneResult> {
    const notices = dir?.notices ?? []
    const draft = d0
    const ended = d0.action === 'scene.end'
    try {
      if (route === 'text' && ended) {
        const r = await this.commitNarrated(draft, { ...opts, mode: 'new', label, ...(dir?.text ? { direction: dir.text } : {}) })
        return this.sceneResult(r.status, { reports: r.reports, run: r.run, ...(r.reason ? { reason: r.reason } : {}), notices, ended: r.status === 'applied' })
      }
      const reports = this.commit(draft, label)
      return this.sceneResult('applied', { reports, notices, ended })
    } catch (e) {
      if (e instanceof ActionBlocked) return this.sceneResult('refused', { reason: e.reason, notices })
      throw e
    }
  }

  /** closing 與 full：場景的一步走 scene_round 這條鏈。問放行時用功能那份草稿的 action（commit:scene.*，場景進行中放行）。 */
  private async sceneRound(input: SceneRoundInput, d0: ReportDraft, label: string, opts: ActOptions, notices: string[] = []): Promise<SceneResult> {
    const r = await this.startChain(SCENE_ROUND_CHAIN, input, opts, label, { doing: `commit:${d0.action}`, draft: d0 })
    return this.sceneResult(r.status, { reports: r.reports, run: r.run, ...(r.reason ? { reason: r.reason } : {}), notices, ended: r.status === 'applied' && sceneRawOf(this.state) === null })
  }

  // ---- 格子地圖（MIGRATION E 的 grid、specialMaps；dev/adr/0012） ----

  /** 現在這一張圖：看過的格子、站的位置、這一格能做的事（沒有標記的格子是這一塊、這一間的任務點）、四個方向能不能走。不在格子地圖上是 null。o.people 見核心的 PeopleOpt（0cc）。 */
  gridView(o: PeopleOpt = {}): GridView | null {
    return gridView(this.k, this.state, { ...o, placeUses: () => questPlaceUses(this.k, this.state) })
  }

  /** 開一份地圖的實例並站進去（留一步回退）。回傳實例的 id。 */
  enterMap(defId: string, o: OpenMapOpts & { label?: string } = {}): string {
    const block = this.blockOf('grid.enter')
    if (block) throw new ActionBlocked(block)
    const { id, changes } = openMap(this.k, this.state, defId, o)
    this.commitNow({ kind: 'action', action: 'grid.enter', location: clone(this.state.location), party: [], timeline: [], changes, outcome: { result: 'entered', summary: '進到一張地圖裡。' } }, { label: o.label ?? '進地圖' })
    return id
  }

  /**
   * 在格子地圖上走：一個方向（一格），或一個目的地（照最短路走，遇到事情就停）。
   * 走不過去回傳 refused 與原因，狀態不變。走到敵人那一格就開打：這一步提交之後接著開戰（state.battle 有了）。
   * 開不成戰（遭遇點寫了不存在的敵人、隊伍是空的）整步不成立：先試開打、成了才提交走路，不會人已經站過去、戰卻沒開（不變式第 3 條）。
   * 走這一步帶出來的 launch（GridEffect.launch）也是這一步的一部分：走路、接著的報告、它們的 launch、開打是一次提交，
   * 任何一個開不成（被活動擋下、活動自己開不成）整步不成立，回傳 refused 與原因。
   * 點的格子要過一扇不放行的門（dev/adr/0111 第一節）：走到門前一格停下、照常提交，回傳多 blocked（那扇門與原因；摘要已經寫了原因）。
   * 走到別的地方的一步（走出口換街區、走進或走出店；GridEffect.relocates，0ll-F）：走路與接續都提交了才結算走路那一份的回合（settleRelocated），
   * 路上碰到的事件記的是到了的地方。
   */
  gridMove(to: GridDir | [number, number]): { status: 'applied' | 'refused'; reason?: string; reports: Report[]; blocked?: GridWalkBlocked } {
    const block = this.blockOf('grid.move')
    if (block) return { status: 'refused', reason: block, reports: [] }
    let walked: ReturnType<typeof gridWalk>
    try {
      walked = gridWalk(this.k, this.state, to)
      // 先試一次開打（只算、不改狀態）：開不成就整步不走
      if (walked.battle) startBattle(this.k, this.state, walked.battle)
    } catch (e) {
      if (e instanceof GridBlocked) return { status: 'refused', reason: e.reason, reports: [] }
      if (walked! && walked.battle) return { status: 'refused', reason: `這裡的戰鬥開不起來（${(e as Error).message}）。`, reports: [] }
      throw e
    }
    if (this.last?.run.status === 'running') throw new Error('上一條任務鏈還在跑。')
    // 走路併進最新一樓：不另留回退；接著的事（事件、開打）各自是一份報告，開戰另留一步回退（回到人已經站在那一格的時候）
    let beforeBattle: GameState | null = null
    let reports: Report[]
    try {
      reports = commitAtomic(this.k, this.state, (tx) => {
        let out: Report[]
        if (walked.relocates) out = this.settleRelocated(tx, walked.draft, walked.followUps)
        else {
          out = this.settleIn(tx, walked.draft, true)
          // 函式形式的接續（GridFollowUp；dev/adr/0088）：用套完走路與前面幾份之後的狀態算草稿（例：出口接著的到達，location 是人站到出口之後的）
          for (const f of walked.followUps) out.push(...this.settleIn(tx, this.followUpDraft(tx.work, f), true))
        }
        if (walked.battle) {
          const blocked = this.k.activity.blockOf(tx.work, 'battle.start', undefined, { kind: 'battle', setup: walked.battle })
          if (blocked) throw new ActionBlocked(blocked)
          beforeBattle = clone(tx.work)
          const draft = startBattle(this.k, tx.work, walked.battle)
          draft.changes.push(...this.battleSnapshotChanges(tx.work, walked.battle))
          const started = tx.commit(draft)
          // 開打是走這一步開出來的（同 GridEffect.launch 一場戰鬥）：和它再開出來的一起交給 turn.launched（0cu），回合的記號是走路那一份
          out.push(...started, ...this.launchTurn(tx, out[0]!, started, started))
        }
        this.rewindIn(tx, out)
        return out
      })
    } catch (e) {
      if (e instanceof ActionBlocked) return { status: 'refused', reason: e.reason, reports: [] }
      throw e
    }
    this.abandonPaused()
    if (reports.some((r) => r.rewind)) this.afterRewind()
    else if (beforeBattle) this.undo.pushSnapshot(beforeBattle, '開戰')
    this.notify(reports)
    return { status: 'applied', reports, ...(walked.blocked ? { blocked: walked.blocked } : {}) }
  }

  /**
   * 走到別的地方的一步（gridWalk 的 relocates：走出口換街區、走進或走出店；0ll-F，dev/adr/0137）：走路那一份與接續的報告先照順序提交（人站到了最後的位置；
   * 函式形式的接續照舊用當下的狀態算），再照同一個順序結算每一份的回合（turn.end 與 launch，和 settleIn 同一套）。
   * 路上碰到的觸發點因此在人到了之後才由導演看：開出來的事件、放出來的延後事件記的是到了的地方，順序是 走路 → 到達 → 開事件。回傳的報告照提交的順序。
   */
  private settleRelocated(tx: CommitTx, draft: ReportDraft, followUps: readonly GridFollowUp[]): Report[] {
    const groups: Report[][] = [tx.commit(draft)]
    for (const f of followUps) groups.push(tx.commit(this.followUpDraft(tx.work, f)))
    const out = groups.flat()
    for (const g of groups) {
      const turn = [...g, ...turnEndIn(this.k, tx, g)]
      out.push(...turn.slice(g.length), ...this.launchTurn(tx, turn[0]!, turn))
    }
    return out
  }

  /** 走地圖的一份接續算成草稿：函式形式的用 at（交易裡當下的狀態）算，只讀（嚴格模式替它把關）。 */
  private followUpDraft(at: GameState, f: GridFollowUp): ReportDraft {
    if (typeof f !== 'function') return f
    const changed = this.k.strict ? readGuard(at) : null
    const draft = f(at)
    const paths = changed?.() ?? []
    if (paths.length) throw new Error(`走地圖的接續直接改了狀態：${paths.join('、')}`)
    return draft
  }

  /**
   * 打包成一份存檔的文字。savedAt 由外面給（引擎不看時鐘）。images 是要帶著的圖（0ek-E，M1：玩家勾「帶圖」時，介面用 images.exportImages 取出、
   * 把圖換成 data URL 傳進來；預設不帶）。
   */
  save(kind: SaveMeta['kind'] = 'manual', savedAt = '', label?: string, images?: readonly SaveImage[]): string {
    const originName = (id: string) => this.k.content.get('origin', id)?.name as string | undefined
    // 存檔瘦身（ES；dev/adr/0034 第一節）：寫進存檔的是日誌整理過的那一份；現在的狀態不動（玩的當中報告的位置不會變）
    const state = this.savedState()
    return packSave(state, saveMeta(state, kind, savedAt, label, originName), images)
  }

  /**
   * 讀一份存檔的文字。失敗時回傳錯誤訊息，狀態、回退、進行中的鏈都不變；成功回傳 null。讀檔之後不能回退到讀檔之前。
   * 讀檔修復（save.loaded 掛鉤）先在讀進來的那一份上做完，成功才換進來；修復失敗也算讀檔失敗。
   * 世界包（DATA 15.5）：存檔記的包和現在套上的比對，結果在 loadReport.save（不見或版本不同只提醒、不擋）；讀進來之後狀態記的是
   * 存檔記的包（現在套上的改記現在的版本，找不到的原樣留在原位）再接上現在套上、存檔沒記的（packsAfterLoad；0jh）。
   */
  load(raw: string): string | null {
    const r = unpackSave(raw)
    if (!r.ok) return r.error
    const res = this.reloadState(r.file.state, r.fromVersion, this.appliedPacks, 'load')
    if (typeof res === 'string') return res
    this.report.save = res.compare
    this.swapIn(res.next, res.reports)
    return null
  }

  /**
   * 讀檔與換包共用：在 next 上比對存檔記的包、改記這一局的包、查進行中的戰鬥、跑讀檔修復（save.loaded）。不碰 this.state。
   * why 決定記哪些包（0jh；dev/adr/0121）：load（讀檔）留著存檔記的、現在找不到的包（packsAfterLoad）；swap（換包）只記現在套上的。
   * 失敗回傳原因（給玩家看的句子）。
   */
  private reloadState(next: GameState, fromVersion: number, now: PackRef[], why: 'load' | 'swap'): { next: GameState; reports: Report[]; compare: ReturnType<typeof compareSavePacks> } | string {
    const compare = compareSavePacks(next.packs, now)
    const packs = why === 'load' ? packsAfterLoad(next.packs, now) : now.map((p) => ({ ...p }))
    if (packs.length > 0) next.packs = packs
    else delete next.packs
    // 進行中的戰鬥要對得上這一局的內容：戰場與狀態都查得到（查不到的話，讀進來之後每一步都會丟錯，整局卡死）
    const broken = this.battleContentProblems(next)
    if (broken.length) return `存檔壞了（${broken.slice(0, 3).join('；')}）。`
    let reports: Report[] = []
    try {
      // 人站的那一張圖在這一局的內容裡查不到（多半是拿掉了世界包；S1-1）：不擋讀檔，先從圖上下來（不清掉那份地圖，包裝回來還接得上），
      // 再由讀檔修復把人放到安全的地方。留著不動的話，之後畫地圖、走路每一步都丟錯
      const lost: Change[] = []
      if (next.maps.at) {
        try { gridHere(this.k, next) } catch { lost.push({ op: 'map.at', to: null }) }
        this.k.changes.applyAll(next, lost)
      }
      // 讀檔修復：功能回傳變更，有才提交一份報告
      const repairs = this.k.hooks.run('save.loaded', { state: next, fromVersion }).flatMap((x) => x.result)
      const changes = [...lost, ...repairs]
      if (changes.length) {
        const moved = repairs.some((c) => c.op === 'map.at' && (c as { to?: unknown }).to)
        const summary = lost.length
          ? `原本站的地方在這份內容裡找不到（多半是拿掉了世界包），${moved ? '已經把你移到安全的地方' : '已經離開那張地圖'}。`
          : '讀檔時修了幾樣東西。'
        reports = [commitReport(this.k, next, { kind: 'system', action: 'save.repair', location: clone(next.location), party: [], timeline: [], changes, outcome: { result: 'repaired', summary } })]
      }
    } catch (e) {
      return `讀檔時的修復沒有成功，這份存檔沒有讀進來（${(e as Error).message}）。`
    }
    return { next, reports, compare }
  }

  /** 記下一條新的鏈；只留最近 RECENT_FLOORS 樓（鏈開始時的樓層在目前的前五樓以內）、最多 RECENT_RUNS_MAX 條。 */
  private trackRun(run: ChainRun): void {
    const floor = this.state?.seq.floor ?? 0
    this.runs = [...this.runs.filter((r) => r !== run && r.floor > floor - RECENT_FLOORS), run].slice(-RECENT_RUNS_MAX)
  }

  /** 換進一份新的狀態（讀檔、換包）：進行中的鏈取消、背景的字丟掉、回退清空、通知畫面。 */
  private swapIn(next: GameState, reports: Report[]): void {
    this.last?.run.cancel()
    this.runs = []
    this.dropFills()
    this.stopAllText()
    // 換一局：之後才回來的用量都不記（spendUsage；dev/adr/0088）
    this.gen++
    this.textHeld = []
    this.guideHeld = []
    // 場景備忘只在記憶體、不進存檔（M7-context-core）：讀檔清空
    this.prompts.scene.clear()
    replaceInPlace(this.state, next)
    this.undo.clear()
    this.last = null
    this.notify(reports)
  }

  /** 存檔裡進行中的戰鬥用到的戰場、狀態，在這一局的內容裡查不查得到。 */
  private battleContentProblems(state: GameState): string[] {
    const b = state.battle
    if (!b) return []
    const p: string[] = []
    if (!modeOf(this.k.content, b.mode)) p.push(`battle：沒有 ${b.mode} 這個戰場`)
    const unknown = new Set<string>()
    for (const u of Object.values(b.units)) for (const st of u.statuses) if (!statusRuleOf(this.k.content, st.id)) unknown.add(st.id)
    if (unknown.size) p.push(`battle：不認得的狀態 ${[...unknown].join('、')}`)
    return p
  }

  /**
   * 回到一份存檔那一刻，但保留之後的紀錄（SERIES 第 6 節：委託副本的撤退、戰敗後的回退）。
   * raw 是之前用 save() 留下的快照（進入口時、每個階段開始時、每場戰鬥開打前）；它必須是這一局更早的狀態。
   * - 生命、錢、時間、物品、旗標……全部回到快照那一刻；亂數的位置也回去。
   * - 快照之後的報告留在紀錄裡，標成 retracted（被收回的經歷）；流水號接著往下走，不重複。
   * - 這一局記的世界包（state.packs）跟著現在的走，不退回快照那一刻（0jh）。
   * - 功能要保留自己那一塊（例：性經歷）：掛 rewind.keep，回傳變更。
   * - 最後提交一份報告交代這件事，summary 是那一段特別的敘述（由發起的功能寫）。
   * 失敗時回傳錯誤訊息，狀態不變；成功回傳 null。之後不能回退到這之前。
   */
  rewind(raw: string, opts: { summary: string; fresh?: boolean; reason?: ReportRewind['reason'] }, keepSnapshots?: SnapshotSlot[]): string | null {
    const res = this.restoreFrom(this.state, raw, opts.summary, keepSnapshots, opts.fresh === true, opts.reason)
    if (typeof res === 'string') return res
    this.last?.run.cancel()
    this.runs = []
    this.dropFills()
    replaceInPlace(this.state, res.next)
    this.freshMark = Math.max(this.freshMark, this.state.rng.cursor)
    this.undo.clear()
    this.last = null
    this.notify(res.reports)
    return null
  }

  /**
   * 回到一份存檔那一刻的做法（純的：不碰 this.state）：算出回去之後的狀態與交代這件事的報告。rewind、rewindToKind、報告帶的 rewind 共用。
   * reports 的第一份是交代回到快照的那一份，之後是掛鉤（report.after）接著提交的報告（例：委託失敗的 commission.failed）：
   * 它們已經在 next.reports 裡，這裡一併回傳，呼叫的人放進回傳與通知的報告。
   * current 是現在的狀態（讀它，不改它）。失敗回傳錯誤訊息。規矩見 rewind。
   * fresh：亂數的游標接在「現在」之後再往前推一格（比快照的、比現在的、比這一局換過的〔freshMark〕都大），回去之後的骰子換一批；沒給就照快照的亂數（固定骰值）。
   */
  private restoreFrom(current: GameState, raw: string, summary: string, keepSnapshots?: SnapshotSlot[], fresh = false, reason?: ReportRewind['reason']): { next: GameState; reports: Report[] } | string {
    const r = unpackSave(raw)
    if (!r.ok) return r.error
    const next = r.file.state
    // 日誌的封存跟著現在的走（dev/adr/0034 第三節）：快照裡已經封存的報告先拿掉，位置才對得上；快照之後才封存的標成被收回
    carryArchive(current, next, 'rewind')
    const kept = next.reports.length
    if (kept > current.reports.length || next.reports.some((x, i) => current.reports[i]!.id !== x.id)) return '這份快照不是這一局更早的狀態，不能用來撤退。'
    try {
      // 功能保留自己那一塊（rewind.keep）；指南的紀錄核心自己保留（玩家學到的東西，不是這一局的經歷；M7-engine-followups 第二輪第 1 項）
      const changes = [...this.k.hooks.run('rewind.keep', { current, restored: next, ...(reason ? { reason } : {}) }).flatMap((x) => x.result), ...guideCarryChanges(current, next)]
      // 快照之前的報告：之後才寫好的正文跟著現在的走（M7-live-text；正文不是遊戲的狀態）
      carryNarration(current, next, kept)
      next.reports = [...next.reports, ...current.reports.slice(kept).map((x) => shareFrozen({ ...clone(x), retracted: true }))]
      next.chains = clone(current.chains)
      next.seq = { ...current.seq }
      // 這一局記的世界包跟著現在的走（0jh）：回到快照不換 kernel，記錄也不退回快照那一刻（快照之後換過包時才會不同）
      if (current.packs) next.packs = clone(current.packs)
      else delete next.packs
      // 存檔規則是玩家的設定，不是這一局的經歷：回到快照不把後來改的難度、倍率、內容篩選改回去
      next.rules = clone(current.rules)
      if (fresh) next.rng = { seed: next.rng.seed, cursor: Math.max(next.rng.cursor, current.rng.cursor, this.freshMark) + 1 }
      // 快照跟著現在的走：沒有指定就留著現在的每一份（rewindTo 會只留比那一份早的），
      // 但「戰鬥開打前」的那一種不留：回到更早的時間點之後，那一場已經不存在，留著只會變成一個隨時能用的回退
      next.snapshots = clone(keepSnapshots ?? current.snapshots.filter((x) => x.kind !== 'battle'))
      const reports = commitReportAll(this.k, next, { kind: 'system', action: 'rewind', location: clone(next.location), party: [], timeline: [], changes, outcome: { result: 'rewound', summary } })
      return { next, reports }
    } catch (e) {
      return `沒有辦法回到那一刻（${(e as Error).message}）。`
    }
  }

  /**
   * 現在能不能回退步數（dev/adr/0020 第三節；M5-core-seams）：回傳擋住的原因（給玩家看的完整句子），可以回傳 null。什麼都不改。
   * 問的是活動的登錄表 k.activity.denied(state, 'undo')：進行中的活動有哪一種寫了 deny: ['undo']（直播不回退），第一個（照 order）的原因。
   * 只回答「被不被活動擋」，不管有沒有步數可以回（那是 undo.size）：介面決定按鈕能不能按時兩個都要問。
   * 讀檔、回到快照（rewind、rewindToKind）、重試最新一樓不歸它管（各有自己的 doing）。
   */
  undoBlock(): string | null {
    // 判定中不能回退（M7-live-text）：最新一條鏈還在決定結果。停在半路（paused）的可以：回退時它作廢
    if (this.busyNow()) return JUDGING_BLOCK
    return this.k.activity.denied(this.state, 'undo')
  }

  /**
   * 回退 n 步。回退的時候進行中的鏈被取消，那一樓的任務鏈一起消失（它在狀態裡）。成功回傳 true；n 不是正整數或沒有那麼多步回傳 false。
   * 被活動擋下（undoBlock 不是 null）也回傳 false：什麼都不動，回退的堆疊原樣留著，活動結束之後那幾步還在。
   */
  undoSteps(n = 1): boolean {
    if (this.undoBlock() !== null) return false
    // 一次回退多步時，中間經過的每一個狀態（第 2 步從第 1 步回到的那個狀態往回……）也都要問：不能一口氣越過直播中（M5-core-ai 順手補）
    for (let i = 1; i < n && i < this.undo.size; i++) {
      const passing = this.undo.peek(i)
      if (passing && this.k.activity.denied(passing, 'undo') !== null) return false
    }
    const restored = this.undo.pop(n)
    if (!restored) return false
    this.last?.run.cancel()
    this.dropFills()
    this.last = null
    // 正文不是回退的一步（M7-live-text）：還在的報告在這之後才寫好的正文跟著現在的走；回退掉的那幾條還在寫的停掉
    replaceInPlace(this.state, this.carryText(this.carryGuides(this.carryLog(restored, 'undo'))))
    this.pruneLive()
    this.notify([])
    return true
  }

  // ---- 指南與待處理（M7-engine-followups 第二輪第 1、2 項；dev/adr/0030 第一、二節） ----

  /** 指南的紀錄（UI 3.6 節）：收過的、看過的（照記的順序）、收過還沒看的。鏈在跑時記的（還沒寫進去）也算。唯讀。 */
  guides(): GuideLog & { unseen: string[] } {
    let log = guideLog(this.state)
    for (const h of this.guideHeld) log = withGuide(log, h.id, h.mark)
    return { got: log.got, seen: log.seen, unseen: log.got.filter((id) => !log.seen.includes(id)) }
  }

  /**
   * 記一張指南：got 是第一次碰到這個系統（收進備忘錄），seen 是打開看過（也算收過）。回 true 表示這一次才記上（介面據此決定要不要跳出來）；
   * 已經記過、id 不合格（小寫英文開頭，小寫英數與底線）回 false。指南的內容引擎不管（不查 id 存不存在）。
   * 寫法：一份 system 報告 guide.mark（不算回合、不進回退步數、不推進亂數、不被活動擋）；最新一條鏈在跑時先留著，鏈結束再寫。
   */
  markGuide(id: string, mark: GuideMark = 'got'): boolean {
    if (mark !== 'got' && mark !== 'seen') throw new Error('markGuide 的 mark 只有 got、seen')
    if (!guideWouldChange(this.guides(), id, mark)) return false
    this.guideHeld.push({ id, mark })
    this.flushGuides()
    return true
  }

  /**
   * 介面打開某個畫面時呼叫（0cs-4A）：照指南資料的 trigger.ui 找到寫了這個鍵（字串或陣列）的指南，還沒收過、沒被內容篩選關掉的記 got。
   * 有新收的回 true（介面據此決定要不要跳出來）；都收過、沒有那個鍵回 false。和引擎自己觸發的是同一種紀錄（markGuide）。
   */
  markGuideUi(key: string): boolean {
    if (typeof key !== 'string' || key === '' || !this.k.content.hasKind('guide')) return false
    let any = false
    for (const g of this.k.content.list<{ id: string; tags?: string[]; trigger?: { ui?: string | string[] } }>('guide')) {
      const ui = g.trigger?.ui
      if (ui === undefined || !(Array.isArray(ui) ? ui : [ui]).includes(key) || !tagsAllowed(this.state.rules, g.tags)) continue
      if (this.markGuide(g.id)) any = true
    }
    return any
  }

  /** 把留著的指南寫進去（鏈沒在跑時）：一份 guide.mark 報告；最新一樓的鏈套用之後只接了這一份時，它還能重試（同文字槽的寫回）。 */
  private flushGuides(): void {
    if (this.guideHeld.length === 0 || this.busyNow()) return
    let log = guideLog(this.state)
    const changes: Change[] = []
    for (const h of this.guideHeld) {
      if (!guideWouldChange(log, h.id, h.mark)) continue
      changes.push({ op: 'guide', id: h.id, mark: h.mark })
      log = withGuide(log, h.id, h.mark)
    }
    this.guideHeld = []
    if (changes.length === 0) return
    const draft: ReportDraft = {
      kind: 'system', action: GUIDE_ACTION, location: clone(this.state.location), party: [], timeline: [], changes,
      outcome: { result: 'marked', summary: '指南記下了。' },
    }
    const seqBefore = this.state.seq.report
    const reports = commitAtomic(this.k, this.state, (tx) => tx.commit(draft))
    if (this.last && this.last.seqAfter === seqBefore) this.last.seqAfter = this.state.seq.report
    this.notifyListeners(reports)
  }

  /**
   * 整份換狀態（回退步數、重試最新一樓）時保留正文（M7-live-text）：兩邊都有的報告（同一個位置、同一個 id），現在的正文、漏寫的行、思考蓋過去；
   * 兩邊都有細節的任務鏈也是。正文在套用之後才寫好，不是回退的一步。回傳 next 本身。
   */
  private carryText(next: GameState): GameState {
    carryNarration(this.state, next, Math.min(this.state.reports.length, next.reports.length))
    // 任務鏈的清單是凍結共用的（core/state/sealed.ts）：有細節要帶的才整份換新的
    const details = next.chains.map((slot) => (slot.detail && !slot.cleaned ? this.state.chains.find((x) => x.id === slot.id && x.floor === slot.floor)?.detail : undefined))
    if (details.some((d) => d)) next.chains = next.chains.map((slot, i) => (details[i] ? { ...slot, detail: clone(details[i]) } : slot))
    return next
  }

  /**
   * 整份換狀態（回退步數、重試最新一樓）時保留日誌的封存（carryArchive；dev/adr/0034 第三節）：封存不是回退的一步。
   * 要在 carryText 之前（正文照位置對：next 裡已經封存的報告先拿掉）。回傳 next 本身。
   */
  private carryLog(next: GameState, mode: 'undo' | 'rewind'): GameState {
    carryArchive(this.state, next, mode)
    return next
  }

  /** 整份換狀態（回退步數、重試最新一樓）時保留指南的紀錄：這兩種本來就是整份換掉、不留報告，指南跟著現在的走。回傳 next 本身。 */
  private carryGuides(next: GameState): GameState {
    const now = guideLog(this.state)
    if (now.got.length === 0) return next
    let log = guideLog(next)
    for (const id of now.got) log = withGuide(log, id, 'got')
    for (const id of now.seen) log = withGuide(log, id, 'seen')
    next.guides = log
    return next
  }

  // ---- 日誌的封存（ES；M7-log-memory；dev/adr/0034；GAME_DESIGN 第 9 節「日誌的封存」） ----

  /** 設定「完整保留最近幾則日誌」（50～5000，預設 200）。 */
  get logKeep(): number {
    return this._logKeep
  }

  /**
   * 改「完整保留最近幾則日誌」（設定頁；跟著瀏覽器、不進存檔，和 AI 的設定一樣由介面存）。照 logKeepOf 夾在 50～5000（不是數字回預設 200），回傳夾過的值。
   * 只改設定，不馬上整理：下一次存檔（save）時照新的值整理。
   */
  setLogKeep(n: unknown): number {
    this._logKeep = logKeepOf(n)
    return this._logKeep
  }

  /**
   * 現在為什麼不整理日誌（null 是可以）：最新一條鏈還沒套用完（在跑、停在半路）、有進行中的戰鬥或等玩家三選一的戰敗、有進行中的活動（場景、副本、網內……）。
   * 整理只在這些都沒有的時候做：活動與戰鬥會照位置讀自己的那幾則報告。
   */
  private archiveBlock(): string | null {
    const st = this.last?.run.status
    if (st !== undefined && st !== 'applied' && st !== 'cancelled') return 'chain'
    if (this.state.battle || this.pendingDefeat) return 'battle'
    if (this.k.activity.active(this.state).length > 0) return 'activity'
    return null
  }

  /** 外殼另外不封存的報告：還在寫的正文、先留著的正文、續寫中、背景還沒寫完的格子、還沒結束的插圖、最近幾條任務鏈的報告。 */
  private archiveProtect(): Set<string> {
    const ids = new Set<string>()
    for (const e of this.live.values()) ids.add(e.view.report)
    for (const p of this.textHeld) ids.add(p.report)
    for (const id of this.moreBusy) ids.add(id)
    for (const ref of [...this.textFiller.refs(), ...this.formFiller.refs()]) ids.add(ref)
    for (const id of this.images.pendingReports()) ids.add(id)
    for (const run of [...this.runs, ...(this.last ? [this.last.run] : [])]) for (const r of run.reports) ids.add(r.id)
    return ids
  }

  /**
   * 照現在的設定整理 target 的日誌（archiveReports）：回傳封存了幾則。擋著（archiveBlock）、可以封存的不到 ARCHIVE_BATCH 則、
   * 功能的掛點丟錯（記一筆探針 log.archive_skip）時什麼都不做、回 0——有疑慮就留整則。保護的名單照現在的狀態問（target 是它本身或它的複製）。
   */
  private archiveInto(target: GameState, where: 'save' | 'live'): number {
    if (this.archiveBlock()) return 0
    if (target.reports.length - this._logKeep < ARCHIVE_BATCH) return 0
    try {
      const protect = logKeepAnswers(this.k, this.state)
      for (const id of this.archiveProtect()) protect.add(id)
      const n = archiveReports(target, { keep: this._logKeep, protect })
      if (n > 0) this.probe.emit('shell/game', 'log.archive', { where, archived: n, kept: target.reports.length, total: target.logArchive.entries.length })
      return n
    } catch (e) {
      this.probe.emit('shell/game', 'log.archive_skip', { where, error: (e as Error)?.message ?? String(e) })
      return 0
    }
  }

  /**
   * 寫進存檔的那一份（save）：日誌整理過的淺複本；沒有東西要整理是現在的狀態本身。不改現在的狀態：archiveReports 只整欄換掉 reports、logArchive
   * （新的陣列與物件，裡面的報告不動），其餘每一欄都還是現在的狀態的同一份。所以回傳的只能讀、當場打包成文字，不可以留著或改（v0.1.5 Q6）。
   */
  private savedState(): GameState {
    if (this.archiveBlock() || this.state.reports.length - this._logKeep < ARCHIVE_BATCH) return this.state
    const copy = { ...this.state }
    return this.archiveInto(copy, 'save') > 0 ? copy : this.state
  }

  /**
   * 馬上整理現在的狀態的日誌（ES），回傳封存了幾則。**平常不必叫**：存檔（save）寫的就是整理過的那一份，讀檔之後的狀態就是瘦的。
   * 整理會讓報告的位置往前移：畫面在手上握著「做之前有幾份報告」（reports.length）再 slice 的地方不要在那段期間叫（dev/work/M7-log-memory.md 的 UI 交接）。
   * 不封存的見 core/state/archive.ts 的 archiveKeepIds（每一種 action 最新的、前文會讀的、進行中的戰鬥），加上功能用掛點 log.keep 說還要的、外殼的 archiveProtect。
   * 不是一步：不提交報告、不推進流水號與亂數、不進回退步數；回退、重試最新一樓、回到快照時封存跟著現在的走（carryArchive）。
   */
  archiveLog(): number {
    const n = this.archiveInto(this.state, 'live')
    if (n > 0) this.notifyListeners([])
    return n
  }

  /** 封存的紀錄（舊到新）與它們的用量合計。唯讀：每次回新的一份。畫面的日誌在完整的報告前面接著顯示這些。 */
  logArchive(): LogArchive {
    return logArchiveOf(this.state)
  }

  /** 本局的 token 合計：日誌裡的、封存的、兩個加起來（存檔裡記得到的；完整的帳在用量統計）。唯讀。 */
  logUsage(): LogUsage {
    return logUsage(this.state)
  }

  /**
   * 待處理清單（UI 3.3 節）：每個功能回答掛點 pending.list 的「要玩家回應的事」，驗過、去重、擋路的在前、期限早的在前（core/state/pending.ts）。
   * 唯讀；處理照 kind 與 ref 開那個功能的畫面，「稍後」是介面的事。
   */
  pendingList(): PendingItem[] {
    return pendingList(this.k, this.state)
  }

  /**
   * 聲音（dev/work/M7-audio-core.md；docs/art/AUDIO.md）：照核心的固定槽從報告與狀態推「該放哪一槽」，播放層（ui/src/audio）照著播。
   * 每個函式都是唯讀的：不改狀態、不進存檔、不用遊戲的亂數。cues 只收新提交的報告（讀檔、回退不放音效）；music 沒給情境就用現在的（不是標題畫面）。
   */
  get audio(): GameAudio {
    return {
      cues: (reports) => cuesOf(this.k, this.state, reports),
      context: (o) => musicContextOf(this.k, this.state, o),
      music: (ctx) => musicFor(this.k, ctx ?? musicContextOf(this.k, this.state)),
      manifest: () => audioManifest(this.k),
    }
  }

  /**
   * 特效提示（fx-1；shell/fx；docs/art/AUDIO.md 第 7 節）：一串新提交的報告（subscribe 收到的那一串）→ 每一個要播的特效，照報告與拍子的順序。
   * 唯讀：不改狀態、不進存檔、不用遊戲的亂數。讀檔與回退交來的是 system 的報告，推不出特效；被收回的報告也沒有。介面（fx-2）照它播動畫。
   */
  fx(reports: readonly Report[]): FxCue[] {
    return fxOf(this.k, this.state, reports)
  }

  /**
   * 現在是星期幾、哪個時段（照這一局的時段規則算；畫面不自己算）。
   * weekday 是日曆的星期（0＝週一；午夜換日），segmentWeekday 是這個時段算在星期幾（深夜跨過午夜算前一天），
   * daysToMonday 是離下一個收租日（週一）還有幾天（今天就是的話是 0）。
   */
  clock(): { weekday: Weekday; segment: SegmentId; segmentWeekday: Weekday; daysToMonday: number } {
    const t = this.state.time, rules = this.k.timeRules
    return { weekday: weekdayOf(t, rules), segment: segmentOf(t, rules), segmentWeekday: segmentWeekdayOf(t, rules), daysToMonday: daysUntilWeekday(t, 0, rules) }
  }
}

/** 散文槽的即時正文的鍵（slot:<槽>:<ref>）拆開；不是就是 null。 */
function parseSlotKey(key: string): { slot: string; ref: string } | null {
  const m = /^slot:([^:]+):(.+)$/.exec(key)
  return m ? { slot: m[1]!, ref: m[2]! } : null
}

/** 續寫、重寫寫回去的「沒過格式檢查」（EP (c)）：重寫照這一次的；續寫是前一段的加上這一段的（去重）。都沒有是空物件。 */
function moreUnchecked(mode: MoreTextMode, before: string[] | undefined, now: string[] | undefined): { unchecked?: string[] } {
  // 續寫就是在補斷在半路的那一段：舊的「可能沒寫完」不留
  const list = mode === 'continue' ? [...new Set([...(before ?? []).filter((x) => x !== UNCHECKED_CUT), ...(now ?? [])])] : [...(now ?? [])]
  return list.length ? { unchecked: list } : {}
}

/**
 * 正文跟著現在的走（M7-live-text）：next 的前 upto 份報告和 current 同一個位置、同一個 id、同一條鏈的，current 的正文、漏寫的行、思考、用掉的 token 蓋過去。
 * 用在整份換狀態（回退步數、重試最新一樓、回到快照）：正文在套用之後才寫好，不是回退的一步。直接改 next。
 */
function carryNarration(current: GameState, next: GameState, upto: number): void {
  for (let i = 0; i < upto && i < current.reports.length && i < next.reports.length; i++) {
    const a = current.reports[i]!, b = next.reports[i]!
    if (a === b || a.id !== b.id || a.chain !== b.chain || !a.narration) continue
    const t = a.narration
    if (t.text === undefined && t.thinking === undefined && t.usage === undefined) continue
    const narration: ReportNarration = {
      ...b.narration, ...(t.text !== undefined ? { text: t.text } : {}), ...(t.uncovered ? { uncovered: [...t.uncovered] } : {}),
      ...(t.thinking !== undefined ? { thinking: clone(t.thinking) } : {}),
      // 用掉的 token 跟著正文（dev/adr/0034 第四節）：之後才寫的、續寫的那幾次也算這一則的
      ...(t.usage !== undefined ? { usage: clone(t.usage) } : {}),
      // 這一段正文也代表的報告（開場白，0cw）跟著正文
      ...(t.covers !== undefined ? { covers: clone(t.covers) } : {}),
      // 寫的當時留在內海外面的隊友跟著正文（v0.1.8 R1）
      ...(t.outside !== undefined ? { outside: [...t.outside] } : {}),
      // 那時網內的地點與跨界也是（v0.1.8 F3）
      ...(t.net !== undefined ? { net: clone(t.net) } : {}),
    }
    // 沒過格式檢查的記號跟著正文（EP (c)）
    if (t.text !== undefined) {
      if (t.unchecked?.length) narration.unchecked = [...t.unchecked]
      else delete narration.unchecked
    }
    // 紀錄裡的報告是凍結的（v0.1.7 E-13）：換一份新的，不原地改
    next.reports[i] = shareFrozen({ ...b, narration })
  }
}
