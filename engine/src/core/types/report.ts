// L0 型別：報告與變更（GAME_DESIGN 第 9 節）。報告是事件紀錄；changes 套用之後就是狀態的變化。

import type { CheckRoll, RollPart } from './check'
import type { ActorId, AttrId, ReportId, SkillId } from './ids'
import type { TokenTally } from './log'
import type { GameTime } from './time'

export const REPORT_KINDS = ['gig', 'combat', 'netrun', 'action', 'event', 'broadcast', 'deal', 'social', 'downtime', 'system'] as const
/** system：開新遊戲、建角、讀檔修復這類不是玩家行動的紀錄（GAME_DESIGN 第 9 節沒有列，核心自己用）。 */
export type ReportKind = (typeof REPORT_KINDS)[number]

/**
 * 一筆變更。op 是登錄表裡的種類：核心註冊的那幾種列在 core/state/coreChanges.ts 開頭的表（cred、cash、time、flag、counter、story_counter、item、location、rng、rules、
 * actor.add、actor.remove、actor.track、actor.skill、actor.perk、actor.condition、actor.ext、actor.gender、pc、party、ext、chain、narration、uid、battle、report.fold、map.*、snapshot.*、meter），
 * 核心的其他檔另有幾種（閒話的 buzz.add、區域狀態的 district.add、district.end、指南的 guide）；其餘由功能註冊。其他欄位由那個種類自己定義。
 */
export interface Change {
  op: string
  [field: string]: unknown
}

/**
 * 一段活動是誰發起的（dev/adr/0016 第一節）。by 是功能的 id（沒有人發起、核心自己開的是 core）；
 * ref 是發起的那件事的 id（委託、事件）；ext 放慣用的鍵（commission、stage、face、pre、defeat_event……）。
 * 做完交回給發起的人時原樣帶回去（掛點 activity.end 的 origin）。
 */
export interface Origin {
  by: string
  ref?: string
  ext?: Record<string, unknown>
  /**
   * 這段活動結束之後接著開的活動（M7-small-5；dev/adr/0060 第一節）：活動的主人照常用 origin 呼叫 endActivity，
   * 核心把它們接在 activity.end 的處理函式回傳的 launch 後面（有 rewind 時不接）。發起的人把「做完再接續」放在這裡，
   * 活動進行中存檔、讀檔都跟著活動自己存的 origin 走。戰鬥不收（開戰的 origin 併進 setup.origin.ext，結束時帶不回來；start 丟錯）。
   * 讀它的處理函式（例：npcs 看到還有下一段，臨時的登場角色先不清）只讀，不改。
   */
  then?: Launch[]
}

/** 一份報告提交之後接著開的一段活動（Game 照順序 k.activity.start 再提交；開不成整步不成立）。setup 的形狀由那種活動定義。 */
export interface Launch {
  kind: string
  setup: unknown
  origin?: Origin
}

/**
 * 提交之後回到最近一份這個種類的快照（撤退、委託失敗；dev/adr/0016 第二節）。
 * 型別放在這裡是因為掛點 activity.end 的處理函式可以回傳它、核心的結算併進報告；外殼提交完之後執行（Game.rewindToKind）：
 * 紀錄留著並標成被收回（連同這份報告自己），summary 寫成一筆 system 的報告。同一份報告不能同時帶 launch 與 rewind。
 */
export interface ReportRewind {
  kind: string
  summary: string
  /**
   * true：回去之後亂數的游標往前推，骰子換一組：撤退、委託失敗、重來一場戰鬥、回到階段開始（SERIES 第 6 節、COMBAT_SYSTEM 8.4 節、dev/adr/0142；撤退放棄整趟進度本身就是代價，所以不像一般的回退那樣固定骰值；
   * dev/adr/0017 M2 修正批 3）。種子不動（種子是這一局的世界：名冊的出場費、NPC、商品庫存都靠它），只有游標換。沒寫是 false：一般的回退固定骰值。
   */
  fresh?: boolean
  /**
   * 為什麼回去（選填）：撤退（retreat，玩家自己決定離開）或失敗（fail，被打倒、任務失敗）。收回來的經歷怎麼算有時要分這兩種（例：媒體的素材撤退時品質 −1、失敗時不扣），
   * 掛點 rewind.keep 收到它，不必再讀報告的文字。發起的功能各自填；沒寫就是沒有說（M5-core-ai 順手補）。
   */
  reason?: 'retreat' | 'fail'
}

/**
 * 報告上的文字槽代辦（dev/adr/0020 第十一節；和 launch、rewind、triggers 一樣由外殼在提交之後處理，功能只寫資料）：
 * slot 是 k.texts 裡登記的文字槽，ref 是那一格的識別（素材的 id、貼文的 id……）。AI 開著而且這一槽沒被關掉時，外殼背景請 AI 重寫那一格的字。
 */
export interface ReportText {
  slot: string
  ref: string
}

/**
 * 報告上的代辦（texts、forms）的 ref 寫這個字，提交時換成這一份報告自己的 id（dev/adr/0027 第三節）：功能在草稿上還不知道報告的 id，
 * 散文槽（寫這一份報告的正文，例：事件的開頭、中間人的開場、戰敗的前半）用它指到自己。
 */
export const REPORT_SELF = '@report'

/**
 * 報告上的填表代辦（dev/adr/0027 第一節；和 texts 一樣由外殼在提交之後處理，功能只寫資料）：form 是 k.forms 裡登記、有 apply 的表，
 * ref 是這一次的對象（一家店今天的貨、一個新認識的人、一個重逢的 NPC……）。AI 開著而且這一張沒被關掉時，外殼背景請 AI 照表填，
 * 用一份 system 的 form.fill 報告寫回去；AI 關著就是功能原本的（程式退路的）樣子。
 */
export interface ReportForm {
  form: string
  ref: string
}

/** 這一回合碰到的觸發點（EVENTS 3.1 的名字）。外殼不做事；事件導演在 turn.end 讀它。 */
export interface ReportTrigger {
  point: string
  where?: Record<string, unknown>
}

/**
 * 玩家送出的一次行動（行動種類的登錄表與任務鏈的輸入）。型別放在 L0 是因為報告要帶它（Report.args）：
 * 功能自己的行動多半在這個形狀上加欄位（對象、禮物、店……），多的欄位原樣留在輸入與報告裡。
 */
export interface ActionInput {
  /** 行動種類的 id */
  kind: string
  /** 玩家寫的描述（自由行動的本文；asked 要對得上它） */
  text?: string
  /** 玩家自己選的屬性與基本功；沒選就用種類的預設 */
  attr?: AttrId
  skill?: SkillId
  target?: ActorId
  /** 發起的功能自己算好的情境修正 */
  situation?: RollPart[]
}

export interface ReportLocation {
  district?: string
  block?: string
  facility?: string
  /** 場景格或場景的一句話 */
  scene?: string
  /** 竄網時：子網 id 與層 */
  subnet?: { id: string; layer: number }
  /**
   * 給玩家看的地名，外到內一格一個（0im ②；dev/adr/0116）：例 ['深海', '鏡潮・海域的中心']、['二樓的辦公室']。**只在報告上有**（state.location 沒有：location 變更套用時拿掉）。
   * 核心提交報告時問掛點 report.where（core/state/where.ts；用這一份開始時的狀態），人在 state.location 記不到的地方（牆外的暗礁、沉船帶、深海、群落；委託的現實副本）時
   * 回答的功能寫它；沒有人回答就沒有這個鍵，草稿自己寫的不算（核心一律重算）。district、block、facility、subnet 照舊是 state.location（任務、契約、記憶照它們比）；
   * 畫面的地點有它就只寫它
   */
  label?: string[]
}

/** 隊伍快照：hp、load、sink 各一組 [前, 後, 上限]。 */
export interface PartySnapshot {
  id: ActorId
  name: string
  hp?: [number, number, number]
  load?: [number, number, number]
  sink?: [number, number, number]
  afterglow?: number
}

export interface TimelineBeat {
  /** 現實的節拍標 meat，竄網的標 net */
  layer: 'meat' | 'net'
  actor?: ActorId
  text: string
  roll?: CheckRoll
  /** 判定的轉折一句（「但是／而且」的內容）；紀錄的擲骰行下面顯示 */
  twist?: string
  /**
   * 這一拍是什麼事（戰鬥的事件：BATTLE_EVENTS 裡的一個，例如 crit、overload、down、subdue）。
   * 直播的亮點、任務目標、成就聽的就是這個；沒有就是一般的敘述。
   */
  tag?: string
  /** 事件的數字與對象（target、amount、slot……），給聽事件的功能與畫面用 */
  data?: Record<string, unknown>
}

export interface ReportOutcome {
  /** 結果的代號，例如 success、fail、created */
  result: string
  /** 給玩家看的摘要（AI 關閉時的戰報） */
  summary: string
  /** 這一份報告的經歷只留模糊的殘留（人偶館戴晶片的失憶班：work 寫）；共同記憶、性經歷之類聽 report.after 的功能要不要略過是它們的事 */
  amnesia?: boolean
}

/** 被夾值的一筆：原本的值、上限、夾過的值，以及給玩家看的白話提醒（AI_TASKS 2.5 節）。 */
export interface ClampNote {
  path: string
  from: unknown
  to: unknown
  limit?: unknown
  /** 白話：不出現欄位名稱與硬規則編號 */
  notice: string
}

export interface ReportNarration {
  /** AI 的正文；AI 關閉或走退路時沒有 */
  text?: string
  /** 定案的結果，一行一筆（AI_TASKS 4.1 節的 <results>） */
  results?: string[]
  /**
   * 玩家在畫面上剛讀到的那段內容文字（0cn；dev/adr/0091；AI_TASKS 2.7 節）：功能照資料寫好的敘事，例：任務點的 text 加成立的 text_if、選了的選項、結果的那一句。
   * 一行一段，寫在草稿上、跟著報告存。外殼把它放進寫正文的 <story>（照這段寫，不要和它矛盾）。不是結果：<results>、<covered> 與驗證都不看它；
   * 原樣照抄資料與玩家世界包的字，不篩選、不改寫。沒有就沒有這個鍵
   */
  story?: string[]
  /**
   * 這一步之後才會發生、還沒發生的事（0e1；dev/adr/0101；AI_TASKS 2.7 節）：功能照資料寫，例：任務的這一步開出來的下一個任務點（名字與本文）。
   * 一行一段，寫在草稿上、跟著報告存。外殼把它放進寫正文的 <report> 的 next（和開場白的 next 同一個鍵、同一句說明：不寫它發生）。
   * 不是結果：<results>、<covered> 與驗證都不看它；原樣照抄資料的字，不篩選、不改寫。沒有就沒有這個鍵
   */
  next?: string[]
  /**
   * 這一段正文也代表的報告（0cw；dev/adr/0095；AI_TASKS 3.25 節）：mode 是寫的模式（現在只有開場白 opening），reports 是其他幾份報告的 id（照順序，不含自己）。
   * 開場白：開局提交的幾份報告合成一段寫正文，正文寫回第一份（這一份），其餘記在這裡；畫面在這一份**有正文時**把它們併進這一則、不另列，
   * 沒有正文（AI 關著、寫失敗、還在寫）時照舊每一份各一則。重寫、續寫照它重組同一份輸入。只在外殼要寫的時候才記（AI 關著沒有這個鍵）
   */
  covers?: ReportCovers
  /**
   * 寫這一段正文時，在隊上、卻留在內海外面的隊友（v0.1.8 R1；dev/adr/0148）：重寫、續寫照這一份，不照重寫那一刻的狀態算。
   * 有隊友而且要寫正文時才有這個鍵；空陣列是「那時沒有人留在外面」。沒有這個鍵（舊存檔、沒有隊友、AI 關著）就照現在的狀態算
   */
  outside?: ActorId[]
  /**
   * 這一段寫的是內海時的地點與跨界（v0.1.8 F3；dev/adr/0149）：那一趟結束之後從狀態算不回來，重寫、續寫照這一份。
   * 要寫正文、而且寫的時候有網內的地點才有這個鍵（沒有隊友也記）；不在網內、AI 關著、舊存檔沒有
   */
  net?: ReportNet
  /** 正文漏寫的那幾行（對照） */
  uncovered?: number[]
  /**
   * 正文沒過格式檢查（M7-engine-followups-3 第 6 項；M7-plan 9.28 EP (c)）：寫正文的硬規則（H4、H10）試到最後都沒過，存的是最後一次的原文。
   * 一句一條沒過的原因（白話）；沒有這個鍵就是過了（或沒寫正文）。畫面標「沒過格式檢查」，玩家可以重寫。跟著 text 走：換了正文就換掉或拿掉
   */
  unchecked?: string[]
  /** 這一幕正在直播 */
  stream?: { viewers: number; heat: number; mood: string }
  /**
   * 模型回傳的思考（M7-live-text；dev/adr/0032 第三節）：judge 是套用之前每一步（判定、算回報、進不進場景……）的，text 是寫正文（含潤色）的。
   * 原樣存、不篩選；服務商沒回傳就沒有這個鍵（AI 關著時報告逐位元組和以前一樣）。跟著存檔走；判定的那一段在套用時就寫進來，寫正文的那一段寫完才進來
   */
  thinking?: ReportThinking
  /**
   * 這一則用掉的 token（M7-log-memory；dev/adr/0034 第四節）：任務鏈套用之前的每一步（判定……）、寫正文那一段、續寫與重寫、散文槽寫這一份的正文，四種各自加總。
   * AI 關著、服務商沒回用量就沒有這個鍵。只經由 narration 變更的 usage（往上加）改；跟著報告進封存（LogArchiveEntry.usage）
   */
  usage?: TokenTally
}

/** 一段正文寫的網內地點（ReportNarration.net）。網內的存在不存：照這一份的對象重算。 */
export interface ReportNet {
  /** 網內的地點，外到內；ref 是場景層的地點描述（有才有） */
  where: Array<{ name: string; what?: string; ref?: { kind: string; id: string } }>
  /** 這一份跨過網內與現實：enter 接進去、leave 回到現實；沒有就是整段在網內 */
  edge?: 'enter' | 'leave'
}

/** 一段正文也代表的報告（ReportNarration.covers；0cw）。 */
export interface ReportCovers {
  /** 寫的模式（寫正文的模式 id，例：opening） */
  mode: string
  /** 其他幾份報告的 id，照順序，不含寫著正文的這一份 */
  reports: ReportId[]
}

/** 報告上存的思考（ReportNarration.thinking）。 */
export interface ReportThinking {
  judge?: string
  text?: string
}

export interface Report {
  id: ReportId
  kind: ReportKind
  /** 行動種類或事件 id，例如 free、creation.commit */
  action?: string
  time: { start: GameTime; end: GameTime }
  location: ReportLocation
  actor?: ActorId
  /** 玩家這一回合的輸入原文 */
  input?: string
  /**
   * 主動行動的結構化輸入（對象 target、禮物 item、店 shop 等；整份 ActionInput，功能加的欄位都在）。
   * 只有行動的任務鏈做出來的報告帶它（buildActionReport）；`report.before` 與 `report.after` 的掛鉤靠它知道這一次行動是對誰、用什麼做的，
   * 不必再把資料藏進文字裡。
   */
  args?: ActionInput
  party: PartySnapshot[]
  timeline: TimelineBeat[]
  changes: Change[]
  outcome: ReportOutcome
  clamps?: ClampNote[]
  narration?: ReportNarration
  /** 這份報告屬於哪一條任務鏈（任務鏈列用） */
  chain?: string
  /**
   * 被收回的經歷（SERIES 第 6 節）：委託副本撤退、戰敗後回退時，狀態回到快照那一刻，但這段紀錄留著。
   * 標了這個記號的報告只是紀錄：它的 changes 已經不算數。只有 Game.rewind 會標。
   */
  retracted?: boolean
  /** 這份報告提交之後接著開的活動（dev/adr/0016 第二節）：Game 照順序處理，開不成整步不成立 */
  launch?: Launch[]
  /**
   * 這份報告提交之後回到最近一份這個種類的快照（外殼的 Game.rewindToKind）。找不到那種快照，整步不成立（和 launch 開不成同一條）。
   * 不能和 launch 同時寫：launch 之後不會再有 rewind，兩個都寫的報告提交時就擋下。
   */
  rewind?: ReportRewind
  /** 這一回合碰到的觸發點（事件導演讀） */
  triggers?: ReportTrigger[]
  /**
   * 戰鬥的一步裡，哪幾拍是哪一個行動做出來的（fx-1；dev/adr/0124）：核心的 performAction 記、step.ts 的草稿帶。
   * 只是紀錄：規則、正文、驗證都不看它；外殼的特效提示（shell/fx）照它分「動作類型」。沒有行動的步（開打、只有敵人動）沒有這個鍵
   */
  acts?: ReportAct[]
  /** 提交之後請 AI 在背景重寫的文字格（k.texts；外殼的 Game 處理，用一份 system 的 text.fill 報告寫回去；AI 關著就是原本的字） */
  texts?: ReportText[]
  /** 提交之後請 AI 在背景照表填的代辦（k.forms；外殼的 Game 處理，用一份 system 的 form.fill 報告寫回去；AI 關著就不寫） */
  forms?: ReportForm[]
  /** 這一份是成人場景（GAME_DESIGN 第 9 節的 adult_scene 記號）：寫正文時走成人路由，其餘規則不因它而不同 */
  adult?: boolean
  /**
   * 這一份是一段活動（成人場景、輿論戰……）的一步，結束時收掉（FIX-scene-log；dev/adr/0082）：值是 foldKey(種類, 活動的 id)。
   * 活動結束的那一份帶變更 report.fold（同一個鍵），套用時把帶這個鍵的報告從 state.reports 拿掉，它們的經過接進結束那一份的 timeline（core/state/fold.ts）。
   * 沒有這個鍵的報告不會被收；結束的那一份自己不帶。戰鬥照舊走 battle 變更的 fold（dev/adr/0011），不用這個欄位
   */
  fold?: string
  /**
   * 這一份提交時收掉的報告（待修 0af；dev/adr/0084）：每一份的 id 與它的任務鏈（有才有），照它們在 state.reports 的順序；
   * 被收掉的那一份自己收過的（它的 folded）攤平接在它後面。由 commitReport 在套用之前照「套用前有、套用後沒有」算（report.fold 與戰鬥的 battle fold 都算），
   * 草稿寫了也不算；沒收任何一份的沒有這個鍵。查詢用 core/state/fold.ts 的 resolveReport、resolveChainReport：被收掉的 id 找得到收它的這一份。
   */
  folded?: FoldedRef[]
}

/**
 * 一個戰鬥行動做出來的那幾拍（Report.acts 的一筆；fx-1）：from 含、to 不含（timeline 的位置）。
 * 行動裡又做了一個行動（功能在 action.done 裡替人做）時另記一筆，裡面那一筆先記；同一拍以範圍最小的那一筆為準。
 */
export interface ReportAct {
  /** 做的單位（戰鬥裡的 id） */
  unit: string
  /** 行動的 id */
  action: string
  /** 行動的圖示（core/battle/registry.ts 的 actionIcon） */
  icon: string
  from: number
  to: number
}

/** 一份被收掉的報告留下的記號（Report.folded 的一筆；待修 0af）。 */
export interface FoldedRef {
  id: string
  /** 它屬於哪一條任務鏈（Report.chain；沒有就沒有） */
  chain?: string
}

/** 還沒提交的報告：id、時間、收掉了哪幾份（folded）由 commitReport 補上。 */
export type ReportDraft = Omit<Report, 'id' | 'time' | 'folded'> & { time?: { start: GameTime; end: GameTime } }
