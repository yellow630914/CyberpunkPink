// L3 狀態核心：掛鉤。L6 的功能之間不直接 import，要互相用到就掛在這裡（CODESCAN 第 3 節）。
// 掛鉤的處理函式是唯讀的觀察者：拿到狀態不可以改，要改狀態就回傳變更或報告草稿，由提交報告統一套用。
// 提交當中的掛鉤（report.before、report.after、time.passed、turn.end、turn.launched）拿到的 state 是這次提交的工作副本：
// 已經包含到目前為止的每一份報告；整串成功才換進正式的狀態，所以不要把它留著以後用。

import type { ActionInput, ActorId, BodyQuery, BodySheet, Change, GameState, GameTime, ImageSubjectPart, ImageSubjectRef, Launch, Origin, Report, ReportDraft, ReportForm, ReportRewind, ReportText, ReportTrigger, TimelineBeat } from '../types'
import { clone, readGuard } from '../util/clone'
import type { Probe } from './probe'

/** 休息的種類（掛點 rest.done）：breath 喘口氣、sleep 睡一覺、stage 副本裡階段之間的喘口氣。 */
export type RestKind = 'breath' | 'sleep' | 'stage'

/** 掛點 activity.end 的處理函式可以回傳的東西：活動的主人把它們併進「結束的那一份報告」（共用的函式 endActivity）。 */
export interface ActivityEndReturn {
  /** 接在結束報告的變更後面 */
  changes?: Change[]
  /** 進結果的句子 */
  lines?: string[]
  /** 結束提交之後接著開的活動 */
  launch?: Launch[]
  /** 結束提交之後回到最近一份這個種類的快照；好幾個處理函式都回傳時只取第一個 */
  rewind?: ReportRewind
  /** 接在結束報告的 timeline 後面的幾拍（例：宿主結束時收播，要有 live.end 那一拍；M5-core-ai 順手補） */
  beats?: TimelineBeat[]
}

/**
 * 自由行動的視窗（掛點 action.window）一個回答：插一個選項，或替玩家選（妖精的吻擴散階段；CYBERWARE 第 5 節；M4-core-gaps 第 16 項）。
 * 兩個鍵都選填、可以一起給：option 是多一個選項（玩家選了就送出 input）；replace 是玩家這一次送出的行動直接換成別的（只能換成同一種行動——kind 一樣；why 是給玩家看的一句話，進報告 action.override 那一拍與結果）。
 * 回答要從狀態導出（不能用 Math.random）：重擲與讀檔重來要得到同一個答案，種子重播才不會壞（M4 審查建議 3）。
 */
export interface ActionWindowAnswer {
  option?: { id: string; label: string; input: ActionInput }
  replace?: { input: ActionInput; why: string }
}

/** 掛點 report.before 的回答：要加進這份報告的變更，和接在結果後面的句子（給玩家看的完整句子）。 */
export interface ReportBeforeAnswer {
  changes: Change[]
  lines?: string[]
  /**
   * 放在這份報告摘要最前面的交代（給玩家看的完整句子；0ll-F）：玩家要先讀到它、再讀到結果的那種
   * （例：事件開著時改做自由行動，那一則先寫「你沒有照選項做，直接去做了別的事。」）。
   * 核心照掛鉤的順序把它們接成一段（joinSentences）放在 outcome.summary 前面；narration.results 不動（那是寫正文要寫進去的結果，不是交代）。
   */
  lead?: string[]
  /**
   * 替這份報告宣告的文字槽代辦（例：開播那份報告上的 stream_chat；M5 收尾修正批）：核心接在這份報告自己的 texts 後面（不去重）。
   * 功能不必改別人的草稿就能宣告；格式（slot、ref 都要是非空字串）不對的，整份報告不收（核心的 agendaProblems）。
   */
  texts?: ReportText[]
  /** 替這份報告補的觸發點（例：睡醒那份報告補居家的 where；EVENTS 3.1）：接在報告自己的 triggers 後面，格式檢查同上。 */
  triggers?: ReportTrigger[]
  /** 替這份報告宣告的填表代辦（例：見到久別的 NPC 時的 npc_news；dev/adr/0027 第一節）：接在報告自己的 forms 後面，格式檢查同上（form、ref 都要是非空字串）。 */
  forms?: ReportForm[]
}

/**
 * 自由行動的判定說「這一次帶出一個新的人」（judge 的 new_person；AI_TASKS 3.1 節「新的人」；dev/adr/0027 第五節）時，任務鏈的 new_person 這一步問一次。
 * 管人的功能（npcs）回答：用固定的亂數（存檔種子＋這一份報告的序號＋行動的對象與文字）生出一個人，回傳把他放進狀態的變更與一句給玩家看的話。
 * actor 是新的人的 id（變更套上之後 state.actors 裡要有他）。第一個回答的算數；沒有人回答就是這一次沒有新的人（照常結算）。
 * 處理函式只讀，不改狀態；同一份輸入要得到同一個答案（重擲、重試、種子重播都一樣）。AI 寫的細節（flavor_roster）由回答的功能另外宣告填表代辦。
 */
export interface NewPersonQuery {
  state: GameState
  input: ActionInput
  /** 做這個行動的人 */
  actor: ActorId
  /** 判定的成功程度（critical、success、fail、fumble）與理由、轉折：給生成挑身分類用 */
  degree: string
  reason: string
  twist: string
}
export interface NewPersonAnswer {
  /** 新的人的 id */
  actor: ActorId
  /** 把他放進狀態的變更（接在這一次行動的報告上） */
  changes: Change[]
  /** 進結果的句子（例：「你在吧台邊認識了阿凜。」） */
  lines?: string[]
  /** 提交之後請 AI 補的填表代辦（flavor_roster） */
  forms?: ReportForm[]
}

/**
 * 生成一位留下來的人（M7-small-6；dev/adr/0062）：功能要一位固定留著的生成 NPC（打工的生成雇主……）時，用 spawnNpc（core/rules/spawn.ts）問一次。
 * 管人的功能（npcs）回答：照 gen 生一個人，回傳把他放進狀態的變更——存他的資料、放進 state.actors（actor.add，不掛臨時的記號，事件結束不會被清掉）、
 * 進他那一區的名單。id 由發問的人定（要合 SPAWN_ID_PATTERN，state.actors 與資料裡都還沒有）；不認識關係（不建關係條目）。
 * 第一個回答的算數；生不出來（沒有這一區、性別全被內容篩選關掉……）就不回答。處理函式只讀；同一份輸入要得到同一個答案（亂數照 seed）。
 */
export interface NpcSpawnQuery {
  state: GameState
  /** 新的人的 id */
  id: ActorId
  /**
   * 生成的條件：寫法同事件 cast 的 gen，但不分版本（spawnGenProblems 驗）：kind、faction、gender（一個或陣列）、occupation、wealth_min、age、name、district。
   * district 沒寫是主角現在這一區；kind 沒寫是 citizen
   */
  gen: Record<string, unknown>
  /** 亂數的鍵（和存檔種子一起決定這個人） */
  seed: string
  /** 發問的功能 id */
  by: string
}
export interface NpcSpawnAnswer {
  /** 等於問的 id */
  actor: ActorId
  /** 把他放進狀態的變更（接在發問的那一份報告上）；一定有那個 id 的 actor.add */
  changes: Change[]
}

/**
 * 算關係（AI 任務 relate）這一次要看誰（dev/adr/0029 第二節；AI_TASKS 3.9～3.18 節的「算關係」）：外殼的鏈在算關係之前問一次。
 * 草稿鏈（事件、輿論戰結束、委託結束、打工……）給 draft；主動行動的鏈（自由行動、談判）給 input。
 * 知道這一份是誰的事的功能回答一串角色 id（例：事件登場的人、輿論戰具名的對手、委託帶著的人、打工的雇主、任務的對象）；不歸它管就不回答。
 * 外殼把每個回答接在鏈自己的人選後面，去重、只留 role 是 npc 的角色、最多 8 位（relateCast）。處理函式只讀，不改狀態；同一份輸入要得到同一個答案。
 * 沒有人回答、人選又是空的，算關係這一步略過（照常結算）。
 * 寫正文也問同一個掛點（0cn；dev/adr/0091；AI_TASKS 2.8 節）：給 draft 的每一份寫正文請求（外殼的 narrateInputOf），回答的人接在 report.people 的後面、
 * 從 <bystanders> 排除。所以回答「這一份的對象」就好，不必管有沒有算關係這一步；還不是角色的固定 NPC 的 id 也可以回（people 照管人的功能查名字，算關係只留角色）。
 * 開場白（0cw；dev/adr/0095）合成的每一份也各問一次（draft 是那一份已經提交的報告，state 是開局之後的狀態）。
 */
export interface RelateCastQuery {
  state: GameState
  /** 這一次的報告 action（草稿的 action，或行動種類的 id） */
  action: string
  /** 功能算好的報告草稿（草稿鏈才有） */
  draft?: ReportDraft
  /** 玩家送出的行動（主動行動的鏈才有） */
  input?: ActionInput
}

/**
 * 開場白（0cw；dev/adr/0095；AI_TASKS 3.25 節）：開局提交的幾份報告合成一段寫正文時，外殼問一次「還要帶什麼」。
 * reports 是要合成的那幾份（開局 setup 提交的：建角、出身帶來的夥伴進名冊、進門……；照提交的順序，唯讀）；state 是開局之後的狀態（唯讀）。
 */
export interface OpeningQuery {
  state: GameState
  reports: readonly Report[]
}

/**
 * narrate.opening 的回答：每一欄都選填、每個回答都收，照功能安裝的順序接起來。字原樣照抄（資料與玩家寫的字都不篩選、不改寫）。
 * - story：玩家在畫面上讀過、或自己寫的內容文字（一行一段；例：建角畫面的出身一句話、玩家寫的背景）。進寫正文的 <story>。
 * - next：主角下一步才會遇到、還沒發生的事（一行一段；例：出門時會彈出的出身線開頭那一幕）。進 <report> 的 next；正文不寫它發生，最多留下跡象。
 * - people：要列進寫正文 people 的人（角色或固定 NPC 的 id；例：出身帶來、進了名冊的夥伴，出身線開頭差人來找你的那一位）。
 */
export interface OpeningAnswer {
  story?: string[]
  next?: string[]
  people?: ActorId[]
}

/**
 * 掛點 report.where 的一個回答（0im ②；dev/adr/0116）：這一份報告發生的地方叫什麼（給玩家看的地名）。
 * - rank：外到內的順序，好幾個功能都回答時取最大的（最裡面的；同 rank 取先安裝的）。現在用的：委託的現實副本 10、暗礁 20、沉船帶 25、深海 30、群落 40
 *   （網內的和 ai.net 的地點同一個方向：小的在外）。
 * - label：地名，外到內一格一個（例 ['深海', '鏡潮・海域的中心']）；核心去掉頭尾空白、拿掉空的格子，全空就當沒回答。內容的名字原樣照抄，不篩選、不改寫。
 */
export interface ReportWhereAnswer {
  rank: number
  label: string[]
}

/**
 * 網內的地點與存在（0cv；dev/adr/0098；AI_TASKS 2.8 節）：組 AI 請求時外殼問「主角現在在網內的哪裡、這幾個 id 是不是網內的存在」。
 * 寫正文的報告多一個 net（where：網內的地點，外到內；beings：網內的存在），場景層的地點與注入資料的 here 換成網內的地點（主角在網內時，現實的區與街區是身體所在，不是這一段發生的地方）。
 * state 是要問的那一刻的狀態（寫一份草稿的正文時先問套過草稿的狀態，那時不在網內再問開始時的）；draft 是那一份草稿（有才有）；
 * who 是這一份涉及的人與身邊看得到的人的 id（只問地點時是空的）。
 * 處理函式只讀，不改狀態；同一份輸入要得到同一個答案。
 */
export interface NetQuery {
  state: GameState
  draft?: ReportDraft
  who: readonly string[]
}

/**
 * ai.net 的回答（每一欄都選填；每個回答都收）：
 * - place：主角現在所在、歸這個功能管的網內地點。rank 是外到內的順序（潛入 10、網內的區 20、深海的海域 30、群落 40；小的在前）；
 *   name 是給 AI 看的名字；what 是一句「這是網內的什麼地方」（功能照規格組的字，內容的名字原樣照抄）；
 *   ref 是場景層描述的那一筆（k.prompts.desc 的 kind 與 id；例 { kind: 'net_region', id: 'deep' }）：有人回 ref 時，場景層的地點只用這幾筆。
 * - beings：who 裡歸這個功能管的網內存在（例：流竄 AI）：id、名字（自稱）與幾行設定（一行一件事；只放玩家已經知道的，內容的字原樣照抄）。
 */
export interface NetAnswer {
  place?: { rank: number; name: string; what?: string; ref?: { kind: string; id: string } }
  beings?: Array<{ id: string; name: string; about: string[] }>
}

/**
 * 核心定義的掛點。功能可以用 declare module 擴充這張表，加上自己的掛點（例如戰鬥結束）。
 * 每一項是 [收到的東西, 可以回傳的東西]。
 */
export interface HookMap {
  /**
   * 這一間設施今天有沒有別的原因沒開門（營業時間以外；例：這一區在火拼，裡面的店全關了）。回答的人回傳完整的句子；沒意見回傳 undefined。
   * facility 是設施的標記。world 進門的每一條路（走到門口、站在門上「進去」、AI 與玩家要的前往）都問；人已經在裡面時，店裡的服務用 shutHere 問同一句。沒有人回答就當沒事。
   */
  'world.enter_facility': [{ state: GameState; block: string; facility: string }, string | void]
  /**
   * 報告套用之前：可以回傳要加進這份報告的變更（例：契約的收益歸屬）；要在這份報告的結果多說一句話，回傳 { changes, lines }（M4 收尾修正批）：
   * 核心把 lines 接到 narration.results 與 outcome.summary 後面；要玩家先讀到的交代回傳 lead（0ll-F），核心接在 outcome.summary 最前面。處理函式拿到的 draft 是唯讀的：不要直接改它的正文與摘要。
   */
  'report.before': [{ state: GameState; draft: ReportDraft }, Change[] | ReportBeforeAnswer | void]
  /** 報告套用之後：可以回傳接著要提交的報告（例：跨過週一時的帳單）。 */
  'report.after': [{ state: GameState; report: Report }, ReportDraft[] | void]
  /**
   * 時間往前走了：from 到 to。可以回傳接著要提交的報告。
   * state 是這份報告套用之後的狀態；before 是這份報告開始之前的狀態（唯讀的複製；只有這份報告真的讓時間往前走時才有）：
   * 「這段時間是在什麼狀況下過的」要看開始的那一刻（例：結束活動的同一份報告推進了時間，期限暫停要算那段時間：B040）。
   */
  'time.passed': [{ state: GameState; from: GameTime; to: GameTime; before?: GameState }, ReportDraft[] | void]
  /** 開新遊戲：狀態骨架建好之後。可以回傳變更（功能放自己的初始狀態）。 */
  'game.new': [{ state: GameState }, Change[] | void]
  /** 讀檔之後、交給遊戲之前：讀檔修復。可以回傳變更。 */
  'save.loaded': [{ state: GameState; fromVersion: number }, Change[] | void]
  /**
   * 一個行動的回合結束（報告提交之後的收尾流程）。可以回傳接著要提交的報告。
   * report 是玩家這個行動自己的那一份；reports 是這一回合到目前為止提交的每一份（第一份就是 report，後面是 report.after 的掛鉤接著提交的），
   * 唯讀：陣列是複製的，裡面的報告和狀態裡的是同一份。導演用它收集這一回合的觸發點：行動之後才發現的事（警戒漲過門檻）由功能接一份報告，觸發點寫在那一份上（dev/adr/0017 M2 修正批 4）。
   */
  'turn.end': [{ state: GameState; report: Report; reports: readonly Report[] }, ReportDraft[] | void]
  /**
   * 一個回合裡 launch 開出來的報告（0cu；dev/adr/0094）：turn.end 跑完、這一步的 launch 都開完之後，外殼把開出來的報告
   * （活動開始的那一份，連同 report.after、time.passed 接著提交的）交給這個掛點。可以回傳接著要提交的報告；它們帶的 launch 照樣開，
   * 開出來的再交一次（每一輪只交新開出來的，最多 MAX_LAUNCH_DEPTH 輪，超過丟錯）。
   * report 是這一步回合的記號：報告帶的 launch 是根報告（turn.end 的那一份）；Game.launch 沒有根報告，是開出來的第一份。
   * reports 是這一輪開出來的，照提交的順序；唯讀（陣列是複製的）。
   * 只在回合裡發：commit 的 turn: false（戰鬥裡的每一步）不發；這一步什麼都沒開也不發。導演用它讀開出來的報告上的觸發點（turn.end 只看得到 launch 之前的）。
   */
  'turn.launched': [{ state: GameState; report: Report; reports: readonly Report[] }, ReportDraft[] | void]
  /**
   * 回到快照（委託副本的撤退、戰敗後的回退；SERIES 第 6 節）：current 是回去之前的狀態，restored 是快照那一刻的狀態。
   * 紀錄由核心保留；功能要保留自己那一塊（例：性經歷）就回傳變更，套在 restored 上。
   */
  'rewind.keep': [{ current: GameState; restored: GameState; reason?: ReportRewind['reason'] }, Change[] | void]
  /**
   * 一段活動結束了（dev/adr/0016 第一節）：收到活動的種類、這一段的 id、當初是誰發起的（origin）、結果（outcome）與結果的細節（result）。
   * 活動的主人組「結束的那一份報告」時呼叫（共用的函式 endActivity），處理函式回傳的東西併進那一份。
   * 聽的人看 origin.by 是不是自己。核心的戰鬥結算也發（kind 是 battle，outcome 是 win、lose、fled、surrender）。
   * state 是結束之前的狀態，唯讀。
   */
  'activity.end': [{ state: GameState; kind: string; id: string; origin: Origin; outcome: string; result: Record<string, unknown> }, ActivityEndReturn | void]
  /**
   * 休息做完了（dev/adr/0016 第六節）：「每次休息回滿」的東西聽它、回傳變更（回傳的接在休息那一份報告的變更後面）。
   * 發的人是功能（休息、副本的階段之間），用共用的函式 restDone；state 是休息做完之前的狀態，唯讀。
   * spot：睡在哪一處（只有睡覺帶；rest 用 home、facility、wild，sites 的營地用 camp）；喘口氣與階段之間的喘口氣沒有。住處的加成只在睡在家時才給（DOWNTIME 2.3 節）。
   * minutes：這一覺睡多久（分鐘；共用的 sleepChanges 一定帶；M7-engine-followups 第二輪第 10 項）：rest 用它記「上次睡醒的時間」，誰睡的都算。
   */
  'rest.done': [{ state: GameState; kind: RestKind; spot?: string; minutes?: number }, Change[] | void]
  /**
   * 睡一覺的共用關卡（M7-engine-followups 第二輪第 10 項；M7-plan §9.12 AS 選 b：營地與別處共用間隔）：要讓人睡一覺的功能（rest、sites 的營地）先問 sleepGate，
   * 回答的人回一句不能睡的原因（例：rest 的「距上次睡一覺才過了……」），可以睡就不回。spot 是要睡的那一處（同 rest.done）。唯讀。
   */
  'rest.sleep_gate': [{ state: GameState; spot?: string }, string | void]
  /**
   * 待處理清單（UI 3.3 節；M7-engine-followups 第二輪第 2 項）：每個功能回答自己那一塊「要玩家回應的事」（見 core/state/pending.ts 的 PendingEntry），
   * 核心的 pendingList 驗格式、去重、排序。沒有就不回或回空陣列。唯讀。
   */
  'pending.list': [{ state: GameState }, unknown[] | void]
  /**
   * 日誌的封存（M7-log-memory；dev/adr/0034 第二節）：整理舊報告之前問「這幾則你還要讀整份嗎」。功能回答還要讀的報告 id（例：social 的動態牆讀往回幾天的報告）；
   * 不回的就照核心的規則（core/state/archive.ts 的 archiveKeepIds）。唯讀。「最近一次的某某」那種讀者不必回答：每一種 action 最新的那一則核心本來就留。
   */
  'log.keep': [{ state: GameState }, string[] | void]
  /**
   * 玩家要做一個主動行動（prepareAction 擲骰之前）的視窗：功能可以插一個選項（option；畫面用 actionWindow 取來列出）、
   * 或替玩家選（replace：這一次的行動換成它，換了之後的行動種類要存在、而且沒被擋；pending.replaced 記著原本的與原因）。
   * 處理函式只讀，不改狀態；沒有人回答就什麼都不變。成人場景裡的同一種視窗是 features/scene 宣告的 scene.window。
   */
  'action.window': [{ state: GameState; input: ActionInput }, ActionWindowAnswer | void]
  /** 判定帶出一個新的人（見 NewPersonQuery）：管人的功能回答；第一個回答的算數。外殼的自由行動鏈的 new_person 這一步問 */
  'action.new_person': [NewPersonQuery, NewPersonAnswer | void]
  /** 算關係要看誰（見 RelateCastQuery）：外殼的鏈在算關係之前問；每個回答都算，接起來去重 */
  'relate.cast': [RelateCastQuery, ActorId[] | void]
  /** 開場白要多帶的字與人（見 OpeningQuery、OpeningAnswer；0cw）：外殼開局要寫開場白時問一次；每個回答都收。處理函式只讀 */
  'narrate.opening': [OpeningQuery, OpeningAnswer | void]
  /** 網內的地點與存在（見 NetQuery、NetAnswer；0cv）：外殼組 AI 請求時問（寫正文的 net、場景層的地點、注入資料的 here）；每個回答都收。處理函式只讀 */
  'ai.net': [NetQuery, NetAnswer | void]
  /** 生成一位留下來的人（見 NpcSpawnQuery；M7-small-6）：管人的功能回答；第一個回答的算數。用 spawnNpc 問 */
  'npc.spawn': [NpcSpawnQuery, NpcSpawnAnswer | void]
  /**
   * 一件物品現在能不能拿去做某件事（dev/adr/0022 F3）：賣、改造、染色、給人、丟掉、寄放之前，處理物品的功能問一次（用 itemBlock）。
   * 不能時回傳給玩家看的完整一句（例：「這件衣服被鎖在身上，不能賣。」）；可以就不回。第一個非空的原因算數。
   * actor 是東西在誰身上（背包的是 null）；uid 是指名的那一件（有實例資料的）；處理函式只讀，不改狀態。沒有人回答就是可以。
   */
  'item.block': [ItemBlockQuery, string | void]
  /**
   * 主動行動指定了一個對象（input.target）時，現在能不能對他做（dev/adr/0023 P6）：prepareAction 在行動自己的 block 之後、擲骰之前問一次（用 actionTargetBlock）。
   * 不能時回給玩家看的完整一句（例：「何伯在 4 格外：要站到他旁邊才行。」）；可以就不回。第一個非空的原因算數。
   * 對象沒有、是主角、或在隊伍裡時核心不問。處理函式只讀，不改狀態；沒有人回答就是可以（npcs 沒裝時照常）。
   * 「這種行動不必當面」（遠端傳訊之類）由回答的功能自己看 kind、tags 放行（npcs 的 far_kinds）。
   */
  'action.target': [ActionTargetQuery, string | void]
  /**
   * 生圖問「這個人物長什麼樣」（PROMPTS 10.8 節；dev/work/M7-image-core.md 第 2 項）：主角與 NPC 的身體（look.body）、年齡、義體、裝備、化身，
   * 由管那一塊的功能各自回答一份（或好幾份）ImageSubjectPart；外殼（shell/image/subject.ts）照 from 排序合併，同一個 key 先到的算數。
   * 處理函式只讀，不改狀態（嚴格模式照樣檢查，同 itemBlock）；不知道這個人物就不回。回答要從狀態導出，同一個狀態要得到同一個答案。
   * age 是年齡（歲）：好幾個功能都給時用最小的那個，小於 18 的人物不畫（H5，沒有開關）；沒有人給就照成年人處理。
   * facts 標了 adult 的（性別、私處、器官）只在成人路由而且「身體的私密描寫」開著時才用，其餘情況外殼合併時就拿掉。
   */
  'image.subject': [{ state: GameState; subject: ImageSubjectRef }, ImageSubjectPart | ImageSubjectPart[] | void]
  /**
   * 生圖的自動立繪問「這份紀錄裡，誰第一次出現在主角的人際關係裡」（0ek-E；照 ElondiaRPG：第一次和 NPC 產生關係時自動畫他的形象圖；dev/adr/0117）。
   * 管人際關係的功能（features/npcs：這份紀錄的 npcs.meet 建了新的關係條目的人）回答；外殼（shell/image/images.ts 的 observe）只在「自動立繪」開著時問，
   * 照回答排立繪（已經有圖、正在畫的不排；主角不排）。處理函式只讀，不改狀態；同一份輸入要得到同一個答案。沒有人回答就是沒有人第一次出現。
   */
  'image.newcomers': [{ state: GameState; report: Report }, ImageSubjectRef[] | void]
  /**
   * 組一份 AI 請求時問「這一次要帶哪些世界書條目」（PROMPTS 第 9 節、3.1 節第 4、6、10 項；dev/work/M7-core-prompts.md）。
   * 世界書的功能（features/lore，M7-lore）回答：每一筆是一個條目在這一份請求裡的狀態。外殼（shell/ai/compose.ts）只送狀態是
   * constant（常駐：system 第 4 項；adult 的放第 6 項，只在成人路由）與 triggered（觸發：場景層一條一塊 <lore name>；M7-context-core，原本是 <worldbook>）的，其餘只給 AI 工坊的預覽看。
   * 預算、比對、內容篩選、gate、成人與否由回答的功能自己算（budget 是字數上限）；外殼不重算，只在一般路由把標了 adult 的拿掉。
   * 處理函式只讀，不改狀態；同一份輸入要得到同一個答案（試跑與預覽才對得上）。沒有人回答就是沒有世界書。
   */
  'ai.lore': [LoreQuery, LoreHit[] | void]
  /**
   * 一個人的身體現在是什麼（dev/adr/0024 D12；CHARACTER 1.2、1.3 節；dev/work/M7-ts-core.md）：管這個人 look 的功能回答一份 BodySheet（owner 寫自己的功能 id）；
   * 不歸它管就不回答。一個人的身體只歸一個功能管（M7：creation 替主角回答；夥伴之後由 npcs 回答）。值都原樣給，不照內容篩選。
   * 呼叫的人用 bodyOf（core/rules/body.ts）：處理函式只讀（嚴格模式檢查）；兩個功能回答同一個人時嚴格模式丟錯。內海的化身不歸這裡管。
   */
  'body.of': [{ state: GameState; who: ActorId }, BodySheet | void]
  /**
   * 把身體改成這樣（bodyPatch 問；只看回答 body.of 的那個功能的回答）：歸我管而且可以改 → Change[]；歸我管但不能這樣改 → 原因（給玩家看的完整句子）；不歸我管 → 不回答。
   * next 是核心算好的改完之後的樣子（含查表之後的性別）：回答的功能照 next 寫自己的 look；actor.gender 由核心接在變更最後（回答的功能不必接）。
   */
  'body.patch': [BodyQuery, Change[] | string | void]
  /**
   * 別的功能要花掉探索回合（dev/adr/0028 第三節；例：深海千衣迴廊換回自己的衣服花一個探索回合）：用 spendExplore 問。
   * 正在跑探索的功能（netrun：網內的一趟、人在地圖上）回答 ExploreSpendAnswer——回合數、沉溺區的累計、定位倒數、感載消退、巡邏照回合走、撞上巡邏開戰，
   * 都和自己的探索回合同一條；有一趟但現在不能花（戰鬥中、不在地圖上）回答原因（給玩家看的完整一句）；沒有自己的探索就不回答。
   * 處理函式只讀，不改狀態（嚴格模式照樣檢查）；同一個狀態要得到同一個答案（擲骰用狀態裡的種子）。第一個回答的算數。
   */
  'explore.spend': [ExploreSpendQuery, ExploreSpendAnswer | string | void]
  /**
   * 任何功能都可以擋一次改身體：回傳原因（給玩家看的完整句子）就不能改，第一個非空的原因算數。
   * 例：cyberware 在私密部位還裝著義體時擋 organs 或 private 的變更（第 41 張接）；之後成人場景進行中也可以擋。處理函式只讀。
   */
  'body.block': [BodyQuery, string | void]
  /**
   * 這個人現在有沒有人在看（M7-tuning-engine E1、E2；dev/adr/0059 第一節）：直播中（live）、成人場景有人在看或三人以上（scene）、戰鬥裡有圍觀（netcombat，待接）……
   * 各功能只答自己知道的：有人在看回答 AudienceAnswer（tier 0～2：直播冷清 0、熱 1、爆 2；人群中一律 0），沒有就不答。
   * 呼叫的人用 audienceOf（core/rules/audience.ts）：好幾個回答取 tier 最高的那一個，不相加。
   * 處理函式只讀，不可以問衍生數值、檢定修正或被動效果（被動效果的 if 會問到這裡，問回去會繞圈）；只讀自己的狀態與量表。
   */
  'audience': [{ state: GameState; actor: ActorId }, AudienceAnswer | void]
  /**
   * 路網上的遠近（0ct 併入的 0i1 ③；dev/adr/0115 第六節）：從街區 from 走到 to 裡的每一塊街區，要過幾個街區之間的出口（最少塊數）。
   * world 回答（現實的城市路網：cityGraph 的走道，雙向、廣度優先；網內的區不算，不看橋現在封不封）；走不到的、不是現實的街區不列。
   * 給要「最近的」的功能用（例：dive 的「有接入艙的店」照遠近排）；沒有人回答就照各功能自己的排法。處理函式只讀；第一個回答的算數。
   */
  'route.hops': [{ state: GameState; from: string; to: readonly string[] }, Record<string, number> | void]
  /**
   * 這一份報告發生在哪裡（0im ②；dev/adr/0116；見 ReportWhereAnswer）：人在 state.location 記不到的地方時，管那件事的功能回答地名
   * （牆外：wreck 的暗礁與沉船帶、deep 的深海、colony 的群落；委託的現實副本：commission）。核心提交每一份報告時問一次（core/state/where.ts 的 reportLabelOf），
   * 答案寫進 report.location.label；畫面與日誌照它寫地點。state 是這一份開始時的狀態（和草稿的 location 同一刻），draft 是那一份草稿（唯讀；不在提交時問就沒有）。
   * 不在自己的活動裡就不回答；一般的現實與一般的子網都不回答（日誌照舊寫區、街區、設施）。處理函式只讀，不改狀態；同一份輸入要得到同一個答案
   */
  'report.where': [{ state: GameState; draft?: ReportDraft }, ReportWhereAnswer | void]
}

/** 掛點 audience 的一個回答：觀眾的級距（0～2；AUDIENCE_TIER_MAX）與誰在看（一個字：live、stage、scene、crowd……，給畫面與測試用）。 */
export interface AudienceAnswer {
  tier: number
  by: string
}

/**
 * 世界書條目的注入方式（PROMPTS 9.3）：常駐、關鍵字、依區、依層、停用。features/lore 的條目與任務的 lore.modes 都照這一份；
 * 放在核心是為了 studio（AI 工坊的「世界書的範圍」）不必 import 功能（M7-engine-followups-2 第 10 項）。
 */
export const LORE_MODES = ['constant', 'keyword', 'district', 'layer', 'off'] as const
export type LoreMode = (typeof LORE_MODES)[number]

/** 世界書條目在一份請求裡的狀態（PROMPTS 2.3 節「世界書：每一條的狀態」；M7-lore 照這張表回答）。 */
export const LORE_STATUSES = ['constant', 'triggered', 'idle', 'off', 'adult', 'filtered', 'gated', 'over_budget'] as const
export type LoreStatus = (typeof LORE_STATUSES)[number]
/** 會送出去的兩種狀態：常駐、觸發。 */
export const LORE_SENT: readonly LoreStatus[] = ['constant', 'triggered']

/** 掛點 ai.lore 問的事。 */
export interface LoreQuery {
  state: GameState
  /** 任務的 id（narrate、judge……） */
  task: string
  /** 提示詞組裡的鍵：通常等於 task；文字槽與判讀是 `text:<槽>`、`intent:<id>` */
  target: string
  /** 這一份請求走成人路由 */
  adult: boolean
  /** 比對關鍵字用的文字（這一份請求變動後段的全文，或任務自己給的） */
  scan: string
  /** 這個任務的字數預算（PROMPTS 9.6；預設 6,000，M7-context-core） */
  budget: number
  /** 提示詞組的 lore 那一塊（玩家的覆寫與新增；格式由世界書的功能定，外殼原樣轉交） */
  overrides?: unknown
  /** 這個任務在提示詞組裡的世界書設定（13.2 的 lore：注入方式、比對的欄位；格式由世界書的功能定） */
  taskLore?: unknown
  /** AI 工坊的預覽：沒送出去的條目也列出來（狀態寫明為什麼沒送）。平常送請求時是 false，可以只回會送的 */
  explain: boolean
  /**
   * 這個任務的世界書開關是關的（M7-context-core；PROMPTS 9 節「開關與放的位置」）。只有預覽（explain）時才會帶著它問；
   * 外殼把回答的每一條都當 idle（什麼都不送），預覽照樣看得到哪些條目「開了會送」
   */
  off?: true
  /** 送長版還是短版（PROMPTS 9 節；W8）：提示詞組 → 預設資料 → 寫正文的任務是 full、其他是 brief。短版是選填，沒寫短版的條目送長版 */
  form?: 'full' | 'brief'
  /** 這個場景已經送過的觸發條目 id（照場景備忘的順序；黏著的任務才有）：世界書的功能可以讓它們優先留著，同一個場景的請求前段不變 */
  keep?: readonly string[]
  /** 這一場的對象（角色、固定 NPC 或流竄 AI 的 id，最重要的在前；v0.1.7 B1）：他們的條目一定進、最先拿預算、送全文。沒有對象就沒有這個鍵 */
  cast?: readonly string[]
  /** 跟著主角、但不是這一場對象的隊友（id；留在外面的不算；v0.1.7 決定 18）：他們的條目送短版 */
  mates?: readonly string[]
}

/** 掛點 ai.lore 的一筆回答。 */
export interface LoreHit {
  id: string
  /** 給玩家看的名字（預覽、任務鏈列） */
  name: string
  /** 條目的內容（散文；會送的那幾筆才需要有字） */
  text: string
  status: LoreStatus
  /** 成人的條目：只在成人路由送（常駐的放 system 第 6 項） */
  adult?: boolean
}

/** 掛點 action.target 問的事（dev/adr/0023 P6）。 */
export interface ActionTargetQuery {
  state: GameState
  /** 玩家送出的行動（被 action.window 換掉的，是換掉之後的那一個） */
  input: ActionInput
  /** 行動種類的 id（等於 input.kind） */
  kind: string
  /** 行動種類的標籤（ActionKindDef.tags；沒寫是空的） */
  tags: readonly string[]
}

/**
 * 問掛點 action.target：主動行動指定的對象現在能不能做（dev/adr/0023 P6）。回傳第一個非空的原因（給玩家看的一句），可以時是 null。
 * input.target 不是非空字串、是主角、或在 state.party 裡時直接回 null（不問：隊友永遠在旁邊）。
 * k.actions 有的話照 input.kind 找行動種類的 tags 放進 payload（核心的 prepareAction 一定有）；處理函式只讀（嚴格模式照樣檢查，同 itemBlock）。
 */
export function actionTargetBlock(
  k: { hooks: HookBus; strict?: boolean; actions?: { get(kind: string): { tags?: readonly string[] } | undefined } },
  state: GameState,
  input: ActionInput,
): string | null {
  const target = input.target
  if (typeof target !== 'string' || !target || target === state.pc || state.party.includes(target)) return null
  const tags = [...(k.actions?.get(input.kind)?.tags ?? [])]
  const changed = k.strict ? readGuard(state) : null
  const answers = k.hooks.run('action.target', { state, input: clone(input), kind: input.kind, tags })
  const paths = changed?.() ?? []
  if (paths.length) throw new Error(`action.target 的掛鉤直接改了狀態：${paths.join('、')}`)
  for (const { result } of answers) {
    if (typeof result === 'string' && result.trim()) return result
  }
  return null
}

/** 掛點 explore.spend 問的事（dev/adr/0028 第三節）。 */
export interface ExploreSpendQuery {
  state: GameState
  /** 要花幾個探索回合（正整數） */
  rounds: number
  /** 為了什麼（短語，進結果句；例：「換回自己的衣服」） */
  why: string
  /** 發問的功能 id */
  by: string
}

/** 掛點 explore.spend 的回答：把回合花掉的變更（接在發問的那一份報告的變更後面）與這段時間發生的事。 */
export interface ExploreSpendAnswer {
  changes: Change[]
  /** 進結果的句子（定位倒數到了、沉溺漲了、巡邏撞上……） */
  lines?: string[]
  /** 這段時間的檢定拍子（巡邏撞上時全隊的潛行） */
  beats?: TimelineBeat[]
  /** 這段時間撞上的戰鬥（接在發問的那一份報告的 launch 後面） */
  launch?: Launch[]
}

/**
 * 問掛點 explore.spend：花掉 q.rounds 個探索回合（dev/adr/0028 第三節）。
 * 回傳第一個回答：ExploreSpendAnswer（花得掉：把 changes、lines、beats、launch 併進自己的報告）、字串（正在探索但現在不能花：原因），
 * 沒有人回答是 null（現在沒有在探索：要不要照樣做由發問的功能決定）。rounds 不是正整數丟錯。處理函式只讀（嚴格模式照樣檢查，同 itemBlock）。
 */
export function spendExplore(k: { hooks: HookBus; strict?: boolean }, state: GameState, q: Omit<ExploreSpendQuery, 'state'>): ExploreSpendAnswer | string | null {
  if (!Number.isInteger(q.rounds) || q.rounds < 1) throw new Error(`spendExplore 的 rounds 要是正整數，不是 ${String(q.rounds)}`)
  const changed = k.strict ? readGuard(state) : null
  const answers = k.hooks.run('explore.spend', { ...q, state })
  const paths = changed?.() ?? []
  if (paths.length) throw new Error(`explore.spend 的掛鉤直接改了狀態：${paths.join('、')}`)
  for (const { result } of answers) {
    if (typeof result === 'string') {
      if (result.trim()) return result
      continue
    }
    if (result && Array.isArray(result.changes)) return result
  }
  return null
}

/** 掛點 item.block 問的事（dev/adr/0022 F3）。 */
export interface ItemBlockQuery {
  state: GameState
  /** 東西在誰身上（穿著、快取格）；背包裡的是 null */
  actor: ActorId | null
  /** 物品的 id */
  item: string
  /** 指名的那一件（實例資料的 uid）；沒有就是那一種 */
  uid?: string
  /** 要拿去做什麼：賣、改造、染色、給人、丟掉、寄放 */
  use: ItemUse
}

/** 物品的用途（掛點 item.block 的 use）。 */
export const ITEM_USES = ['sell', 'craft', 'dye', 'give', 'drop', 'store'] as const
export type ItemUse = (typeof ITEM_USES)[number]

/**
 * 問掛點 item.block：這件東西能不能拿去做這件事。回傳第一個非空的原因（給玩家看的一句），可以時是 null。
 * 處理物品的功能（trade、craft……）在賣、改、染、給、丟、寄放之前呼叫；處理函式只讀（嚴格模式照樣檢查）。
 */
export function itemBlock(k: { hooks: HookBus; strict?: boolean }, state: GameState, q: Omit<ItemBlockQuery, 'state'>): string | null {
  const changed = k.strict ? readGuard(state) : null
  const answers = k.hooks.run('item.block', { ...q, state })
  const paths = changed?.() ?? []
  if (paths.length) throw new Error(`item.block 的掛鉤直接改了狀態：${paths.join('、')}`)
  for (const { result } of answers) {
    if (typeof result === 'string' && result.trim()) return result
  }
  return null
}

/** 這一間設施今天沒開門的原因（掛點 world.enter_facility 的第一個回答；和進門、買賣同一句）；有開是 null。 */
export function shutAt(k: { hooks: HookBus }, state: GameState, block: string, facility: string): string | null {
  return k.hooks.run('world.enter_facility', { state, block, facility }).map((h) => h.result).find((r) => typeof r === 'string' && r !== '') ?? null
}

/**
 * 腳下這一間今天沒開門（火拼、掃蕩……）；沒關、不站在設施上是 null。店裡的服務（打工、睡一覺、買消息、組裝、代染、訂做……）做之前問：
 * 人可能因為任務點進得去（world.enter_facility.allow）、或進去之後才關，任務點自己不看這一句。
 */
export const shutHere = (k: { hooks: HookBus }, state: GameState): string | null =>
  (state.location.block && state.location.facility ? shutAt(k, state, state.location.block, state.location.facility) : null)

export type HookName = keyof HookMap
type Handler<N extends HookName> = (payload: HookMap[N][0]) => HookMap[N][1]

/** 一個處理函式的回答（HookBus.run、runOne 回傳的）：誰回的、它在這個掛點的序號、回了什麼。 */
export interface HookAnswer<N extends HookName> {
  owner: string
  index: number
  result: Exclude<HookMap[N][1], void | null | undefined>
}

interface Entry {
  owner: string
  order: number
  fn: (payload: unknown) => unknown
}

export class HookBus {
  private handlers = new Map<string, Entry[]>()

  constructor(private probe: Probe) {}

  /** 掛上一個處理函式。order 小的先跑（預設 0）；同一個 order 照註冊的順序。 */
  on<N extends HookName>(name: N, owner: string, fn: Handler<N>, order = 0): void {
    const list = this.handlers.get(name) ?? []
    list.push({ owner, order, fn: fn as (payload: unknown) => unknown })
    list.sort((a, b) => a.order - b.order)
    this.handlers.set(name, list)
    this.probe.emit('core/state/hooks', 'registry.register', { registry: 'hooks', id: name, owner })
  }

  /**
   * 呼叫一個掛點，收集每個處理函式回傳的東西（void 的略過）。
   * index 是那個處理函式在這個掛點的序號（照跑的順序，從 0 起）：要只重跑它一次用 runOne（同輪接續草稿的重算；dev/adr/0022 F1）。
   */
  run<N extends HookName>(name: N, payload: HookMap[N][0]): Array<HookAnswer<N>> {
    const out: Array<HookAnswer<N>> = []
    for (const [index, h] of (this.handlers.get(name) ?? []).entries()) {
      const a = this.call(name, h, index, payload)
      if (a) out.push(a)
    }
    return out
  }

  /** 只跑一個掛點的第 index 個處理函式（序號同 run 回傳的）；回傳同格式的一筆，處理函式回 void 或序號不存在時是 null。 */
  runOne<N extends HookName>(name: N, index: number, payload: HookMap[N][0]): HookAnswer<N> | null {
    const h = (this.handlers.get(name) ?? [])[index]
    return h ? this.call(name, h, index, payload) : null
  }

  private call<N extends HookName>(name: N, h: Entry, index: number, payload: HookMap[N][0]): HookAnswer<N> | null {
    const result = h.fn(payload) as HookMap[N][1]
    this.probe.emit('core/state/hooks', 'hook.call', () => ({ hook: name, owner: h.owner, result }))
    return result !== undefined && result !== null ? { owner: h.owner, index, result: result as Exclude<HookMap[N][1], void | null | undefined> } : null
  }

  owners(name: HookName): string[] {
    return (this.handlers.get(name) ?? []).map((h) => h.owner)
  }
}
