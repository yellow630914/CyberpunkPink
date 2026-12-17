// L7 外殼：AI 任務 quest_designer（任務設計師，不用工具版；dev/adr/0125；PROMPTS 5.11、AI_TASKS 4.6；使用者 2026-12-17）。
//
// 工具類任務，不在任何任務鏈上：玩家在世界編輯器寫一段需求，AI 分三個階段交稿（大綱 → 任務點 → 報酬），程式組回 DATA 第 14 節的任務線。
// - 同一個任務、同一個提示詞鍵（quest_designer）：這一次是哪個階段看輸入的 stage。規則裡照階段送的那幾段用 when＋stable（compose.ts 的 PromptSectionSpec），
//   build 的 on 帶這一次的階段（outline、nodes、rewards），成人路由另外帶 adult。schema 照輸入算（questDesignerSchema）。
// - 每一層的欄位都是必填、空值代表「沒有」（空字串、空陣列、0）：結構化輸出的選填欄位與聯集都是 0、沒有遞迴（outputSchema.ts）。
//   會隨世界變的 id（人、街區、敵人、物品……）不寫成 enum，由 check 對「輸入裡給的目錄」驗；固定的清單（任務點的種類、開頭的種類）才寫 enum。
// - AI 不寫旗標、不寫 complete、不寫任務線與任務點的 id：程式照大綱的 after 與 ends 接（studio/designer 的 assembleQuest）。
// - check 只對輸入裡的目錄驗（TaskCtx 拿不到世界）；整條的試載入在 studio/designer（designerProblems）。
// - 不夾值、不審內容（最高準則；DECISIONS 2026-12-17 第 4 點）：只擋格式與引用。玩家寫的需求原樣送。
// - 成人：只有玩家選了題材標籤（DesignerSettings.tags 不是空的）才走成人路由、送 adult 那一段、schema 才有 scene；沒選時請求裡沒有成人的字。
//
// QD-0 只定了型別與常數（介面）；schema、build、check、退路文字與登記（registerQuestDesignerTask）是 QD-1（dev/work/QD-1.md）。

/** 任務的 id（也是 AI 工坊裡提示詞的鍵）。 */
export const QUEST_DESIGNER_TASK = 'quest_designer'
/** 這個任務的請求的 meta.chain（不在任務鏈上；用量照正式的算，不標試跑）。 */
export const QUEST_DESIGNER_CHAIN = 'designer'
/** 每一個階段驗證不過時自動重試幾次（帶著錯誤；同 design_part）；不看設定的重試次數。 */
export const QUEST_DESIGNER_RETRIES = 2

/** 三個 AI 階段：大綱、任務點、報酬。 */
export const DESIGNER_STAGES = ['outline', 'nodes', 'rewards'] as const
export type DesignerStage = (typeof DESIGNER_STAGES)[number]

/** 大綱的任務點至少、最多幾個。 */
export const DESIGNER_BEATS_MIN = 2
export const DESIGNER_BEATS_MAX = 8
/** 任務點超過這個數時，任務點那一階段分批送（每批 DESIGNER_BATCH_SIZE 個，帶整份大綱）。 */
export const DESIGNER_BATCH_OVER = 6
export const DESIGNER_BATCH_SIZE = 4
/** 選擇的選項至少、最多幾個（DATA 14.4）。 */
export const DESIGNER_OPTIONS_MIN = 2
export const DESIGNER_OPTIONS_MAX = 4
/** 「查不到」的錯誤後面附目錄裡最像的幾個。 */
export const DESIGNER_SUGGEST = 3
/** 一次最多選幾個區、點名幾個人。 */
export const DESIGNER_DISTRICTS_MAX = 2
export const DESIGNER_PEOPLE_MAX = 4

/** 線的種類（沿用已登記的前綴，不新增）：其他、中間人、夥伴、勢力。 */
export const DESIGNER_PREFIXES = ['oth', 'fx', 'cp', 'fc'] as const
export type DesignerPrefix = (typeof DESIGNER_PREFIXES)[number]
/** 開頭的種類（第一版；DATA 14.3）。 */
export const DESIGNER_START_KINDS = ['npc', 'block', 'board', 'door', 'auto'] as const
export type DesignerStartKind = (typeof DESIGNER_START_KINDS)[number]
/** 任務點的種類（第一版）。 */
export const DESIGNER_BEAT_KINDS = ['story', 'check', 'choice', 'combat'] as const
export type DesignerBeatKind = (typeof DESIGNER_BEAT_KINDS)[number]
/** 任務點在哪裡：空字串是沒有指定地方（DATA 14.4 的 at 不寫）。 */
export const DESIGNER_WHERE = ['', 'block', 'npc', 'site'] as const
export type DesignerWhere = (typeof DESIGNER_WHERE)[number]
/** 成人場景（只在成人路由）：哪一種結果走向場景；空字串是沒有場景。 */
export const DESIGNER_SCENE_WHEN = ['', 'always', 'success', 'fail'] as const
export type DesignerSceneWhen = (typeof DESIGNER_SCENE_WHEN)[number]
/** 成人場景的性質（同 sceneTasks.ts 的 GATE_NATURES）與主角的角色（scene/model.ts 的 ROLES）。 */
export const DESIGNER_SCENE_NATURES = ['mutual', 'trade', 'work', 'contract', 'forced'] as const
export const DESIGNER_SCENE_ROLES = ['guest', 'worker', 'holder', 'bound', 'none'] as const

/**
 * 報酬階段可以用的效果（速查；DATA 1.3 的參數表）：who 是這種效果要填的對象（npc：人；faction：勢力；空字串：不填），
 * value 是數字的意思（amount：不為 0 的整數；hours：大於 0 的整數；qty：物品的件數，不為 0 的整數，item 要填候選物品的 id）。
 */
export const DESIGNER_EFFECTS: Readonly<Record<string, { who: '' | 'npc' | 'faction'; value: 'amount' | 'hours' | 'qty' }>> = {
  cash: { who: '', value: 'amount' },
  affinity: { who: 'npc', value: 'amount' },
  favor: { who: 'faction', value: 'amount' },
  hostility: { who: 'faction', value: 'amount' },
  standing: { who: 'faction', value: 'amount' },
  neighborhood: { who: '', value: 'amount' },
  rep: { who: '', value: 'amount' },
  sink: { who: '', value: 'amount' },
  item: { who: '', value: 'qty' },
  time: { who: '', value: 'hours' },
}

// ---- 玩家的設定（第 0 步）----

export interface DesignerSettings {
  /** 玩家寫的需求（原樣送，不掃詞、不改寫） */
  request: string
  /** 線的種類 */
  prefix: DesignerPrefix
  /** 一兩個區的 id（目錄照它切） */
  districts: string[]
  /** 點名的人（npc id，0～4 位；另附描述） */
  people: string[]
  /** 題材標籤（內容篩選的標籤或 tendency:…）：程式寫進任務線的 tags；有一個以上就是成人路由 */
  tags: string[]
}

// ---- 目錄（studio/designer 的 designerCatalog 切好，放進每一次的輸入；check 只收這裡的 id）----

/** 目錄的一列：id、名字、一句補充（沒有是空字串）。 */
export interface DesignerRow {
  id: string
  name: string
  note: string
}

export interface DesignerBlockRow extends DesignerRow {
  district: string
  /** 這個街區的設施：id 是街區 facilities 的鍵（F1、F2……），不是設施種類 */
  facilities: DesignerRow[]
}

export interface DesignerSiteRow extends DesignerRow {
  district: string
  /** 有幾層（floor 從 1 數到這裡） */
  floors: number
}

/** 點名的人的描述（判斷類只拿性格、想要、怕、本業；PROMPTS 3.5）。 */
export interface DesignerPerson {
  id: string
  name: string
  /** 一行一項：「性格：…」「想要：…」「怕：…」「本業：…」 */
  text: string
}

export interface DesignerCatalog {
  districts: DesignerRow[]
  blocks: DesignerBlockRow[]
  sites: DesignerSiteRow[]
  npcs: DesignerRow[]
  people: DesignerPerson[]
  factions: DesignerRow[]
  attrs: DesignerRow[]
  skills: DesignerRow[]
  enemies: DesignerRow[]
  /** 戰敗事件（只在成人路由有；全部帶成人標籤） */
  defeats: DesignerRow[]
  /** 報酬的候選物品 */
  items: DesignerRow[]
  /** 牆報板開頭的字最多幾字（任務線規則的 board_text_max） */
  boardTextMax: number
}

// ---- 三個階段交的稿（結構化輸出；全部必填，空值代表沒有）----

export interface DesignerStart {
  kind: DesignerStartKind
  /** npc、door：人的 id（door 可以空） */
  npc: string
  /** block：街區的 id；board：可以空 */
  block: string
  /** block：那個街區的設施鍵（可以空） */
  facility: string
  /** board：區的 id（可以空） */
  district: string
  /** block、board、door 的開頭的字；auto 是開始時的通知 */
  text: string
}

export interface DesignerPlace {
  where: DesignerWhere
  /** block：街區 id；npc：人的 id；site：要地 id；where 是空字串時也是空字串 */
  id: string
  /** block：設施鍵（可以空） */
  facility: string
  /** site：第幾層（0 是不指定） */
  floor: number
}

export interface DesignerBeat {
  /** 這一點在稿裡的代號（英文小寫、數字、底線；不重複）：after、slot 都用它 */
  key: string
  title: string
  kind: DesignerBeatKind
  at: DesignerPlace
  /** 和誰有關（npc id） */
  who: string[]
  /** 要先做完哪幾點（key）；空的是一開始就開著 */
  after: string[]
  /** 一句這一點要做什麼（進 design_note，只給 AI 與編輯器看） */
  gist: string
}

export interface DesignerEnding {
  key: string
  title: string
  summary: string
  /** 失敗的結局 */
  failed: boolean
}

export interface DesignerOutline {
  title: string
  summary: string
  /** 英文小寫（給 id 用）：任務線的 id 是 <前綴>_<slug> */
  slug: string
  start: DesignerStart
  beats: DesignerBeat[]
  endings: DesignerEnding[]
}

export interface DesignerCheck {
  /** 屬性 id；空字串是沒有檢定 */
  attr: string
  skill: string
  /** 整數；沒有檢定時 0 */
  dc: number
}

export interface DesignerFoe {
  en: string
  n: number
}

export interface DesignerFight {
  /** 空的是沒有戰鬥 */
  foes: DesignerFoe[]
  /** 戰敗事件的 id（可以空） */
  defeat: string
}

/** 成人場景（只在成人路由的 schema 裡有）。 */
export interface DesignerScene {
  /** 空字串是沒有場景 */
  when: DesignerSceneWhen
  nature: string
  role: string
  /** 對象：目錄裡的人的 id；空字串是這一場的臨時對象（程式寫成 cast 的 $a） */
  partner: string
  /** 臨時對象的性別（GENDER_IDS；空字串照這一區的比例） */
  partner_gender: string
}

export interface DesignerOption {
  label: string
  text: string
  check: DesignerCheck
  fight: DesignerFight
  /** 成功（或沒有檢定時選了它）的一句 */
  success: string
  /** 失敗的一句；空的是失敗了可以再試 */
  fail: string
  /** 成功時走到哪個結局（ending 的 key；空的是不結束） */
  ends: string
  fail_ends: string
  scene?: DesignerScene
}

export interface DesignerNode {
  /** 對到大綱的 beat.key */
  key: string
  /** 玩家在畫面上讀到的這一點的字 */
  text: string
  check: DesignerCheck
  fight: DesignerFight
  /** choice 才有（2～4 個）；其他種類是空的 */
  options: DesignerOption[]
  success: string
  fail: string
  ends: string
  fail_ends: string
  scene?: DesignerScene
}

export interface DesignerNodesOut {
  nodes: DesignerNode[]
}

export interface DesignerEffect {
  kind: string
  /** 人或勢力的 id；這種效果不填對象時是空字串 */
  who: string
  /** cash、affinity……的數字；time 是小時；item 時是 0 */
  amount: number
  /** item 才填 */
  item: string
  /** item 才填（件數）；其他是 0 */
  qty: number
}

/** 程式列出的一個結果格（studio/designer 的 rewardSlots）：end:<結局>、beat:<點>、beat:<點>:<選項序號，從 1 起>。 */
export interface DesignerSlot {
  slot: string
  /** 給 AI 看的一句（哪一點、哪個選項、成功了什麼） */
  label: string
}

export interface DesignerSlotReward {
  slot: string
  xp: number
  effects: DesignerEffect[]
}

export interface DesignerRewardsOut {
  slots: DesignerSlotReward[]
}

// ---- 任務的輸入（照階段分）----

interface DesignerInputBase {
  settings: DesignerSettings
  catalog: DesignerCatalog
  /** 整條回送時：這一階段上一次交的稿（請求的 <draft>）；只改列出的錯 */
  draft?: unknown
}

export interface DesignerOutlineInput extends DesignerInputBase {
  stage: 'outline'
  draft?: DesignerOutline
}

export interface DesignerNodesInput extends DesignerInputBase {
  stage: 'nodes'
  outline: DesignerOutline
  /** 這一批要寫的任務點（beat.key；不分批時是全部） */
  keys: string[]
  draft?: DesignerNode[]
}

export interface DesignerRewardsInput extends DesignerInputBase {
  stage: 'rewards'
  outline: DesignerOutline
  nodes: DesignerNode[]
  slots: DesignerSlot[]
  draft?: DesignerSlotReward[]
}

export type QuestDesignerInput = DesignerOutlineInput | DesignerNodesInput | DesignerRewardsInput
export type QuestDesignerOut = DesignerOutline | DesignerNodesOut | DesignerRewardsOut
