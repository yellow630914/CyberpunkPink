// L6 功能 npcs 的資料與純函式：內容的格式、規則、狀態的形狀、npcOf、關係的階段、今天在哪。不碰登錄表（登錄在 index.ts）。
// 規格：NPC_SYSTEM 第 1、2 節、3.1～3.3、第 5 節（5.1、5.2）、第 7 節、第 12 節；DATA 第 8 節；dev/adr/0016 第三、七節；dev/work/M2-npcs.md。
//
// 三種 NPC：固定的（內容 npc，存檔只記變動）、生成的（存檔 state.ext.npcs.gen 整筆）、臨時的（戰鬥的敵人、事件的路人；有了關係條目就升格）。
// npcOf 讀出來都是同一個形狀（Npc）。

import type { Actor, AttrId, Change, ContentEntry, GameState, GameTime, GridKernel, Kernel, SegmentId, Weekday } from '../../core'
import { ATTR_IDS, NPC_KIND_IDS, PARTNER_TAG, Rng, SEGMENT_IDS, clone, gridHere, gridPeople, hash32, isRecord, isSafeInt, minutesToNextSegment, openExt, segmentDayOf, segmentOf, segmentWeekdayOf, toMinutes } from '../../core'
import type { BeastAttitude, BeastSchool, CyberRules, LookRules, NameRules } from './genRules'
import { closedHoursNow } from './hours'
import { BEAST_ATTITUDES, BEAST_SCHOOLS, DEFAULT_CYBER_RULES, DEFAULT_LOOK_RULES, DEFAULT_NAME_RULES, cyberRuleProblems, lookRuleProblems, nameRuleProblems } from './genRules'

export const OWNER = 'npcs'
export const EXT = 'npcs'
export const NPC_KIND = 'npc'
export const GEN_KIND = 'npc_gen'
export const POOL_KIND = 'name_pool'
export const RULE_KIND = 'npc_rule'
/** 個人的親密度（量表）的種類。 */
export const AFFINITY = 'affinity'
/** 臨時角色身上的記號（事件執行器放的；升格時拿掉）。 */
export const TEMP_FLAG = 'event_temp'
/**
 * 這一場的臨時對象（0is；dev/adr/0119）：任務的成人場景開場時生成的人（director.cast 的 spec.gen.scene_only）。
 * 也帶 TEMP_FLAG；不能認識、不升格，場景結束的 sweep 不看有沒有條目一律丟（資料、名單、關係條目）。
 */
export const SCENE_TEMP = 'scene_temp'
/**
 * 暫時留著的記號：生成的時候 director.cast 的 spec.gen.hold 寫了字串（例：委託的目標，值是那件委託的 id），
 * 事件／場景結束的 sweep 先不清他；發起的人用完了把這個記號拿掉（actor.ext 設 null），之後的 sweep 才照一般的臨時角色處理。
 */
export const HOLD_FLAG = 'event_hold'
/** 這些狀態的人今天不照出沒表（NPC_SYSTEM 5.2 節；id 是核心共用的字彙）。 */
export const ABSENT_CONDITIONS = ['busy', 'lying_low', 'arrested'] as const
/** 效果 npc_state 的 name 是這個詞時，到期之前他不照出沒表（M6-npc-life；W41）。 */
export const STATE_AWAY = '外出'

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0
const own = (o: object, key: string): boolean => Object.hasOwn(o, key)
const isNat = (v: unknown): v is number => isSafeInt(v) && v >= 0
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

// ---- 身分類、性別、傾向軸 ----

/** 身分類：核心的 NPC_KIND_IDS（掛點 npc.spawn 的 gen 在核心驗；M7-small-6） */
export const NPC_KINDS = NPC_KIND_IDS
export type NpcKind = (typeof NPC_KINDS)[number]
export const KIND_NAME: Record<NpcKind, string> = { citizen: '街坊', runner: '行者', staff: '職員' }

/** 性別的五個值（DATA 第 1 節）與各自對應的內容篩選標籤（關掉的標籤那一種不會生成；核心 PARTNER_TAG，事件的登場角色用同一份，M7-engine-A）。 */
export const GENDERS = ['female', 'male', 'femboy', 'trans_f', 'futa'] as const
export type Gender = (typeof GENDERS)[number]
export const GENDER_TAG: Readonly<Record<Gender, string>> = PARTNER_TAG
export const BODIES = ['masc', 'fem', 'andro'] as const
export type Body = (typeof BODIES)[number]

/** 傾向的四條軸與標籤的狀態（LEWD_SYSTEM 1.1 節；格式和 lewd 功能存在 actor.ext.tendency 的一樣，這裡不 import）。 */
export const AXES = ['relation', 'sense', 'body', 'costume'] as const
export type Axis = (typeof AXES)[number]
export const TAG_STATES = ['latent', 'has', 'deep'] as const
export type TagState = (typeof TAG_STATES)[number]
export const BRIDGE_PARAMS = ['sensitivity', 'tolerance', 'craving', 'docility'] as const
export type BridgeParam = (typeof BRIDGE_PARAMS)[number]
export const PATH_SLOTS = ['main', 'sub', 'third'] as const
export type PathSlot = (typeof PATH_SLOTS)[number]

// ---- 資料的形狀 ----

export interface Haunt {
  district: string
  block?: string
  /** 設施的標記（那一塊街區裡的哪一間）或設施的種類 */
  facility?: string
  time?: SegmentId[]
  weekday?: Weekday[]
  weight?: number
  /** 在這間做什麼（設施的小地圖；SITES 17.4）：現在只有 'host'（顧店）。只對寫了 facility 的一筆有意義 */
  post?: string
}

export interface PathRow {
  path: string
  slot: PathSlot
  tier: number
}

export interface Tendencies {
  axes: Record<Axis, number>
  tags: Record<string, TagState>
}

/**
 * 外貌：句子、綽號由之後的批次與內容補。生成的人有 figure（身材帶：纖細、勻稱、豐腴；和建角外觀的 look.figure 同一個鍵）與 body（身體細節的分類 look.body，
 * M6-body：十四個欄位的中文詞，CHARACTER 1.2 節）；固定 NPC 與舊存檔裡的人沒有 body，描寫照舊讀單一的部位詞條。
 */
export interface Look {
  figure?: string
  body?: Record<string, string>
  /**
   * 外貌的句子（NPC-GEN-1；NPC_SYSTEM 13.9～13.11、第 12 節的 look.parts）：照部位的順序，一個部位一句，
   * 年紀與鬍子接在臉後面，耳與喉的義體、獸耳接在髮後面，獸尾接在臀後面。只有規則表帶了部位句子（looks.parts）時才有。
   */
  parts?: string[]
  /** 獸化（機械派或生體派、哪一系；locked 是機械耳裝了抑制器）；沒有是 null。只有 parts 有的人才寫 */
  beast?: { school: BeastSchool; line: string; locked?: boolean } | null
  /** 風格（LIFE 5.4 的那幾種）；穿著每週照它換一套（npcOutfit） */
  style?: string
  /**
   * 身上最高的橋權級別（M7-engine-I Q9／DN7；NPC_SYSTEM 13.11、LEWD_SYSTEM 7.1：none、read、limit、manage）：13.8 寫法生成的、有橋的人才有；
   * 掃橋看得到的就是它。mark_covered：管理級的光紋用貼布遮著
   */
  bridge_level?: 'none' | 'read' | 'limit' | 'manage'
  mark_covered?: true
  [part: string]: unknown
}

/** npcOf 回傳的樣子：固定與生成的都是這個形狀。 */
export interface Npc {
  id: string
  name: string
  nick?: string
  kind: NpcKind
  source: 'fixed' | 'gen'
  age: number
  gender?: string
  body?: string
  faction?: string
  occupation?: string
  guard: number
  wealth: number
  home: { district: string; block?: string }
  haunts: Haunt[]
  persona: { attrs: string[]; quadrants: string[] }
  tendencies: Tendencies
  /** 沒有橋的人是 null */
  bridge: Record<BridgeParam, number> | null
  sink: number
  /** 只有行者 */
  paths: PathRow[]
  flags: string[]
  attrs: Record<AttrId, number>
  skills: Record<string, number>
  look: Look
  /** 身上的義體（NPC-GEN-1；NPC_SYSTEM 4.6、第 12 節）：[部位（核心的 CYBER_SLOTS）, 牌子 id（設計圖的 brand）, 等級]。只有用 13.8 寫法（職業列是物件）的名單生成的人才有 */
  cyberware?: Array<[string, string, number]>
  /** 身分（LIFE 2.2、2.4 節；13.8 職業列的 status 抽一個）。只有用 13.8 寫法的名單生成的人才有 */
  status?: string
}

/** 內容種類 npc 的一筆（固定 NPC）。只有 id 與名字的是舊的 id 表（DATA 1.1 節）。 */
export interface NpcEntry extends ContentEntry {
  name: string
  [field: string]: unknown
}

/**
 * 13.8 節的一列職業（NPC-GEN-1）：哪一類（街坊或行者）、勢力欄（有寫的從那幾個勢力裡抽，none 是沒有勢力）、義體列（4.6 節的哪一列，npc_rule.cyber.rows 的鍵）、身分。
 * 舊的寫法 [名字, 權重] 照舊收（不分類、不帶勢力，勢力照那一區的權重另外抽）。
 */
export interface OccupationRow {
  name: string
  weight: number
  kind?: 'citizen' | 'runner'
  factions?: Array<[string, number]>
  cyber?: string
  status?: string[]
}

/** 內容種類 npc_gen：每區一筆（NPC_SYSTEM 3.1、3.3、13.8 節）。 */
export interface GenEntry extends ContentEntry {
  district: string
  citizens: number
  runners: number
  /** [名字, 權重]，或 13.8 的一列（OccupationRow） */
  occupations: Array<[string, number] | OccupationRow>
  /** [勢力 id 或 none, 權重]；有 runner_factions 時這是街坊的 */
  factions: Array<[string, number]>
  /** 行者的勢力權重（13.8 的「勢力（行者）」）；沒寫行者也照 factions */
  runner_factions?: Array<[string, number]>
  /** 名字池的 id，或 [id, 權重] */
  names: Array<string | [string, number]>
  /** 這一區的性別權重（沒寫的性別照 npc_rule.gender；NPC-GEN-1 總指揮暫定：櫻町、玻璃岸、四十二番街 30%） */
  gender?: Partial<Record<Gender, number>>
  /** 對獸化的態度（DISTRICTS 第 2 節）；機械派與生體派不同時寫 { mech, bio } */
  beast?: BeastAttitude | Partial<Record<BeastSchool, BeastAttitude>>
  /** 這一區的主場風格（looks.styles 的鍵） */
  styles?: string[]
  /** 街坊用「阿」加名字的最後一個字當叫法的機率（13.2：舊港與蜂巢 30%；只對 call_ah 的名字池） */
  call_ah?: number
  /** 路數的權重：[路數 id, 權重]；沒寫就是所有路數一樣 */
  paths?: Array<[string, number]>
  /** 出沒表的模板（沒有 district，生成時補這一區）；kind 沒寫就是三種都能用 */
  haunts?: Array<Omit<Haunt, 'district'> & { kind?: NpcKind[] }>
}

/**
 * 內容種類 name_pool。名分三份（NPC-GEN-1；13.1 節）：given_f 女名、given_m 男名、given 中性名（只有 given 的池不分性別，誰都從這裡抽）。
 * factions：這些勢力的人先用這個池（勢力先於區，npc_rule.names.faction_chance）。
 */
export interface PoolEntry extends ContentEntry {
  given?: string[]
  given_f?: string[]
  given_m?: string[]
  family?: string[]
  /** family_first（姓在前，預設）或 given_first（名在前加「·」） */
  order?: 'family_first' | 'given_first'
  factions?: string[]
  /** 這個池的名字可以叫成「阿」加最後一個字（13.2；哪一區照 npc_gen.call_ah） */
  call_ah?: boolean
  /** 這些勢力的人有 chance 的機率只叫姓（13.4：星旗與孤星連 40%） */
  call_family?: { factions: string[]; chance: number }
}

// ---- 關係（親密度本身在量表裡，這裡是條目） ----

export interface Relation {
  first: GameTime
  last: GameTime
  at?: { district?: string; block?: string }
  /** 已知的事：tendency:<標籤>、bridge、contract、secret:<關鍵字>、recent:<地方> */
  known: string[]
  watch: boolean
  /** 與主角的關係（一句話） */
  relation: string
  /** 稱呼（NPC_SYSTEM 7.0 節；使用者 2026-11-25）：你怎麼叫他、他怎麼叫你，玩家自由填，最多 CALL_MAX 字；沒填就照名字與他的習慣。原樣存，不篩選、不改寫；不改親密度與任何數值 */
  call_them?: string
  call_me?: string
  /** 關係標籤（NPC_SYSTEM 7.2 節；M6-npc-rel）：沒寫就是沒有（null）。標籤的 id 見 rel.ts 的 rel_tag */
  rel?: string | null
  /** 好感度門檻的狀態（NPC_SYSTEM 7.4 節）：cleared 是已被關係事件清掉的門檻（at）；clipped 是最近一次被夾掉的量（只給提示用、不累積、不補回）；hinted 是上一次提示是哪一天 */
  gate?: GateState
}

export interface GateState {
  cleared: number[]
  clipped?: number
  hinted?: number
}

/** 稱呼的字數上限（NPC_SYSTEM 7.0 節） */
export const CALL_MAX = 12

export interface RosterEntry {
  /** 名單是不是已經照 npc_gen 建好（臨時的人先升格時只有 ids） */
  built: boolean
  ids: string[]
}

/** 每個人今天做過哪些互動（M2-npc-interact）：day 是記的那一天（state.time.day），換了一天就當成空的。 */
export interface TodayState {
  day: number
  done: Record<string, string[]>
}

/** 共同記憶的地點（NPC_SYSTEM 8.1 節）：區、街區、設施；在內海時另記子網與層（layer: net）。 */
export interface MemoryWhere {
  district?: string
  block?: string
  facility?: string
  layer?: 'net'
  subnet?: string
  depth?: number
}

/** 共同記憶的一筆（NPC_SYSTEM 第 8 節）：重要程度 1 日常、2 重要、3 難忘；merged 是「合併 N 筆」。 */
export interface Memory {
  id: string
  at: GameTime
  where: MemoryWhere
  who: string[]
  text: string
  weight: 1 | 2 | 3
  pinned?: true
  merged?: number
  /** 算關係替 who 裡那一個人寫的那一句：當時一起在場的其他人（只用來分辨誰沒參與；記憶還是只算 who 的） */
  with?: string[]
  /** who 裡的臨時人物當時的名字（離場之後查不到他） */
  names?: Record<string, string>
}

/**
 * 一筆等 AI 寫摘要的合併（NPC_SYSTEM 8.3 節；M7-log-memory，dev/adr/0034 第五節）：id 是合併出來的那一筆記憶，
 * texts 是被合併的那幾筆原本的字（照時間；被合併的那一筆自己也還在等的話，換成它的 texts），who 是參與人。只有字，沒有數字。
 */
export interface MemoryMerge {
  id: string
  texts: string[]
  who: string[]
}

/** 一則近況（NPC_SYSTEM 第 9 節）：what 是哪一類的事（job、injured、arrested、debt、near_sink、implant、joined、left、moved、died……）。 */
export interface NewsItem {
  at: GameTime
  what: string
  text: string
}

export interface NpcsState {
  gen: Record<string, Npc>
  rosters: Record<string, RosterEntry>
  seq: Record<string, number>
  rel: Record<string, Relation>
  /** 固定 NPC 的變動（淺層蓋掉內容的欄位） */
  over: Record<string, Partial<Npc>>
  /** 今天做過哪些互動（互動選單的每天次數）；沒有互動過就沒有這個欄位 */
  today?: TodayState
  /** 共同記憶（M2-npc-life）；沒有記過就沒有這個欄位 */
  memories?: Memory[]
  /** 記憶流水號 */
  memSeq?: number
  /** 等 AI 寫摘要的合併（舊到新，最多 MEMORY_MERGE_QUEUE 筆；填表 memory_merge 寫完、玩家改寫或刪掉那一筆就拿掉）；沒有就沒有這個欄位 */
  merges?: MemoryMerge[]
  /** 每個人最多 6 則近況（M2-npc-life） */
  news?: Record<string, NewsItem[]>
  /** 日子的列的冷卻（M6-npc-life）：人 → 列 id → 到哪一刻之前不擲（總分鐘）；沒有冷卻過就沒有這個欄位 */
  cooldown?: Record<string, Record<string, number>>
  /** 帶期限的標記（M6-npc-life，效果 npc_state）：人 → 名字 → 到期的總分鐘（過了就當沒有） */
  states?: Record<string, Record<string, number>>
  /** 固定 NPC 的描述（M6-npc-rel，效果 npc_desc）：base 沒寫就是內容（設計書）的原文，add 依序接在後面 */
  desc?: Record<string, Partial<Record<DescField, DescPart>>>
  /** AI 提議、等玩家確認的關係標籤（W46）；同一個人只留最新一筆，下一次長休丟掉沒確認的 */
  rel_pending?: RelPending[]
  /** 誘惑開成人場景前要的親密度（0gl，設定頁調；沒調過就沒有這個欄位，讀的時候用預設 SCENE_AFFINITY）。範圍與夾值見 seduce.ts */
  seduceAt?: number
}

export const DESC_FIELDS = ['appearance', 'outfit', 'personality'] as const
export type DescField = (typeof DESC_FIELDS)[number]
export interface DescPart {
  base?: string
  add: string[]
}
/** 日子規則的一份補丁（存檔規則 state.rules 的三個鍵；change { op: 'rules' }）：npcLifeEvery 0 是關、npcLifeIntimate null 是關。 */
export interface LifeSettingsPatch {
  npcLifeEvery?: number
  npcLifeCatchup?: number
  npcLifeIntimate?: number | null
}
export interface RelPending {
  npc: string
  tag: string | null
  from: string
  at: GameTime
}

const emptyState = (): NpcsState => ({ gen: {}, rosters: {}, seq: {}, rel: {}, over: {} })

/** 唯讀：存檔裡的 npcs 狀態（沒有或壞掉的回傳空的）。不要改它。 */
export function readNpcs(state: Pick<GameState, 'ext'>): NpcsState {
  const raw = state.ext[EXT]
  if (!isRecord(raw)) return emptyState()
  const f = (key: keyof NpcsState): Record<string, never> => (isRecord(raw[key]) ? (raw[key] as Record<string, never>) : {})
  return {
    gen: f('gen'), rosters: f('rosters'), seq: f('seq'), rel: f('rel'), over: f('over'),
    ...(isRecord(raw.today) ? { today: raw.today as unknown as TodayState } : {}),
    ...(Array.isArray(raw.memories) ? { memories: raw.memories as Memory[] } : {}),
    ...(isSafeInt(raw.memSeq) ? { memSeq: raw.memSeq } : {}),
    ...(Array.isArray(raw.merges) ? { merges: raw.merges as MemoryMerge[] } : {}),
    ...(isRecord(raw.news) ? { news: raw.news as unknown as Record<string, NewsItem[]> } : {}),
    ...(isRecord(raw.cooldown) ? { cooldown: raw.cooldown as unknown as NpcsState['cooldown'] } : {}),
    ...(isRecord(raw.states) ? { states: raw.states as unknown as NpcsState['states'] } : {}),
    ...(isRecord(raw.desc) ? { desc: raw.desc as unknown as NpcsState['desc'] } : {}),
    ...(Array.isArray(raw.rel_pending) ? { rel_pending: raw.rel_pending as RelPending[] } : {}),
    ...(isSafeInt(raw.seduceAt) ? { seduceAt: raw.seduceAt } : {}),
  } as NpcsState
}

/** 今天（state.time.day）這個人做過哪些互動（沒記過、或記的是別天，就是空的）。 */
export function doneToday(state: Pick<GameState, 'ext' | 'time'>, id: string): string[] {
  const t = readNpcs(state).today
  return t && t.day === state.time.day && isRecord(t.done) && Array.isArray(t.done[id]) ? [...(t.done[id] as string[])] : []
}

/** 變更用：把 npcs 狀態整理好並放回 state.ext，回傳可以直接改的那一份（凍結共用的先換成可以改的；要改一定從這裡拿，不要改 readNpcs 回的）。 */
export function ensureNpcs(state: Pick<GameState, 'ext'>): NpcsState {
  openExt(state, EXT)
  const s = readNpcs(state)
  state.ext[EXT] = s
  return s
}

// ---- 規則（內容種類 npc_rule，id: default 蓋掉內建的數字） ----

type Range = [number, number]

/** 身材帶（NPC_SYSTEM 13.9 節；look.figure 存中文詞）。 */
export const FIGURE_BANDS = ['纖細', '勻稱', '豐腴'] as const
export type FigureBand = (typeof FIGURE_BANDS)[number]

/**
 * 身材帶的一條加權（npc_rule.figure.mods；M6-data-seams 第 6 項）：勢力是 factions 之一、或職業含 occupations 的任一段字（職業是自由文字，「碼頭工與漁工」含「碼頭工」）就算這個人。
 * mult 是那一帶的權重乘幾倍（0 以上），exclude 是不抽的帶（權重歸零）。對上好幾條時照順序疊乘。
 */
export interface FigureMod {
  factions?: string[]
  occupations?: string[]
  mult?: Partial<Record<FigureBand, number>>
  exclude?: FigureBand[]
}

export interface FigureRules {
  /** 三帶的基本權重（30／45／25） */
  weights: Record<FigureBand, number>
  mods: FigureMod[]
}

export interface NpcRules {
  age: { min: number; max: number; main: Range; main_chance: number; runner: Range }
  /** 性別的權重（NPC_SYSTEM 4.1 節：女四成、男四成、其餘合計兩成） */
  gender: Record<Gender, number>
  andro_chance: number
  guard: Range
  /** 財富 0～5 各自的權重 */
  wealth: number[]
  persona: { attrs: string[]; attr_count: Range; quadrants: string[][] }
  tendency: { tag_chance: number; axis_max: number; states: Record<TagState, number>; culture: Record<string, string>; culture_mult: number }
  bridge: { none_chance: number; range: Range; bridgeless: string[]; sink: Range }
  stats: { attr: Range; runner_bonus: number; hp_base: number; skills: Record<NpcKind, Range> }
  paths: {
    /** 一條、兩條、三條的權重（60／30／10） */
    counts: [number, number, number]
    /** 這一區的等級從幾起算中、高 */
    mid_from: number
    high_from: number
    tiers: Record<'low' | 'mid' | 'high', Record<PathSlot, Range>>
    by_faction: Record<string, Array<[string, number]>>
  }
  haunt_count: number
  name_tries: number
  /** 生成的人照種類套哪一個好感度模板（NPC_SYSTEM 7.4 節；M6-npc-rel）：沒寫的種類是 none（沒有門檻） */
  templates: Partial<Record<NpcKind, string>>
  /** 身材帶的權重與勢力、職業的加權（NPC_SYSTEM 13.9 節；M6-data-seams）。mods 整份換掉（陣列不合併） */
  figure: FigureRules
  /** 取名（13.1～13.7；NPC-GEN-1）：勢力先於區、性別的比例、保留名、綽號 */
  names: NameRules
  /** 4.6 節的義體列（NPC-GEN-1） */
  cyber: CyberRules
  /** 外貌的句子與風格（13.9～13.11；NPC-GEN-1）。內建預設的文字表是空的（不生成句子） */
  looks: LookRules
}

export const DEFAULT_NPC_RULES: NpcRules = {
  age: { min: 18, max: 75, main: [20, 35], main_chance: 0.7, runner: [20, 40] },
  gender: { female: 40, male: 40, femboy: 7, trans_f: 7, futa: 6 },
  andro_chance: 0.1,
  guard: [12, 19],
  wealth: [3, 4, 3, 2, 1, 0.5],
  persona: { attrs: [], attr_count: [1, 2], quadrants: [] },
  tendency: { tag_chance: 0.5, axis_max: 3, states: { latent: 2, has: 7, deep: 1 }, culture: {}, culture_mult: 3 },
  // bridgeless：4.6 節「野薔薇、素體教：沒有橋」（NPC-GEN-1）
  bridge: { none_chance: 0.1, range: [15, 60], bridgeless: ['rose', 'bare'], sink: [5, 20] },
  stats: { attr: [8, 12], runner_bonus: 1, hp_base: 20, skills: { citizen: [1, 1], runner: [3, 3], staff: [1, 2] } },
  paths: {
    counts: [60, 30, 10], mid_from: 2, high_from: 4,
    tiers: {
      low: { main: [1, 2], sub: [1, 1], third: [1, 1] },
      mid: { main: [2, 3], sub: [1, 2], third: [1, 1] },
      high: { main: [3, 4], sub: [2, 3], third: [1, 2] },
    },
    by_faction: {},
  },
  haunt_count: 2,
  name_tries: 30,
  templates: { citizen: 'street', staff: 'street', runner: 'runner' },
  // NPC_SYSTEM 13.9 節：星旗（勢力的傾向是「豐滿」）豐腴 ×2；舞者、人偶、偶像、特攻姬勻稱 ×1.5；碼頭工、契約農工、車族、私兵不抽纖細。
  // 勢力 id 寫在預設裡（和 data/rules/npc_rules.json 逐格一樣）；內容裡沒有那個勢力時這一條對不上任何人，不算錯
  figure: {
    weights: { 纖細: 30, 勻稱: 45, 豐腴: 25 },
    mods: [
      { factions: ['starbelle'], mult: { 豐腴: 2 } },
      { factions: ['tokko'], occupations: ['舞者', '人偶', '偶像', '特攻姬'], mult: { 勻稱: 1.5 } },
      { occupations: ['碼頭工', '契約農工', '車族', '私兵'], exclude: ['纖細'] },
    ],
  },
  // NPC-GEN-1：數字與結構；詞庫（綽號、保留名、外貌的句子與風格）只在規則包的資料裡（genRules.ts 檔頭）
  names: DEFAULT_NAME_RULES,
  cyber: DEFAULT_CYBER_RULES,
  looks: DEFAULT_LOOK_RULES,
}

function merge(base: unknown, over: unknown): unknown {
  if (isRecord(base) && isRecord(over)) {
    const out: Record<string, unknown> = { ...base }
    for (const [key, v] of Object.entries(over)) out[key] = key in base ? merge(base[key], v) : v
    return out
  }
  return over === undefined ? base : over
}

const deepFreeze = <T,>(v: T): T => {
  if (v !== null && typeof v === 'object' && !Object.isFrozen(v)) {
    Object.freeze(v)
    for (const x of Object.values(v)) deepFreeze(x)
  }
  return v
}
/** 合好的規則表照內容那一筆的身分快取（0ba：以前每問一次就把一整張預設表複製、合併一遍，每走一步問幾千次）。沒有那一筆時共用預設的那一份。 */
const RULES_BY_ENTRY = new WeakMap<object, NpcRules>()
let RULES_DEFAULT: NpcRules | undefined

/** 合起來的規則表（內建預設＋資料蓋掉的）。同一份內容問到的是同一個物件，而且是唯讀的（凍結）：要改請自己複製。 */
export function npcRules(k: Pick<Kernel, 'content'>): NpcRules {
  const e = k.content.get(RULE_KIND, 'default')
  if (!e) return (RULES_DEFAULT ??= deepFreeze(clone(DEFAULT_NPC_RULES)))
  let r = RULES_BY_ENTRY.get(e)
  if (!r) {
    const { id: _id, ...rest } = e
    r = deepFreeze(clone(merge(clone(DEFAULT_NPC_RULES), rest) as NpcRules))
    RULES_BY_ENTRY.set(e, r)
  }
  return r
}

const isRange = (v: unknown, lo = -Infinity, hi = Infinity): boolean => Array.isArray(v) && v.length === 2 && v.every((n) => isSafeInt(n) && n >= lo && n <= hi) && (v[0] as number) <= (v[1] as number)

export function ruleProblems(e: Record<string, unknown>): string[] {
  const p: string[] = []
  const rec = (key: string): Record<string, unknown> | null => {
    if (e[key] === undefined) return null
    if (!isRecord(e[key])) {
      p.push(`${key} 要是物件`)
      return null
    }
    return e[key] as Record<string, unknown>
  }
  const age = rec('age')
  if (age) {
    if (age.min !== undefined && !(isSafeInt(age.min) && age.min >= 18)) p.push('age.min 不能低於 18：所有 NPC 都是成年人')
    if (age.max !== undefined && !(isSafeInt(age.max) && age.max >= 18)) p.push('age.max 要是 18 以上的整數')
    for (const f of ['main', 'runner']) if (age[f] !== undefined && !isRange(age[f], 18)) p.push(`age.${f} 要是 [下限, 上限]，都是 18 以上的整數`)
    if (age.main_chance !== undefined && !(isNum(age.main_chance) && age.main_chance >= 0 && age.main_chance <= 1)) p.push('age.main_chance 要是 0～1 的數字')
  }
  const gender = rec('gender')
  if (gender) for (const [g, w] of Object.entries(gender)) if (!(GENDERS as readonly string[]).includes(g) || !(isNum(w) && w >= 0)) p.push(`gender.${g}：性別只有 ${GENDERS.join('、')}，權重要是 0 以上的數字`)
  if (e.andro_chance !== undefined && !(isNum(e.andro_chance) && e.andro_chance >= 0 && e.andro_chance <= 1)) p.push('andro_chance 要是 0～1 的數字')
  if (e.guard !== undefined && !isRange(e.guard, 12, 19)) p.push('guard 要是 [下限, 上限]，在 12～19 之間')
  if (e.wealth !== undefined && !(Array.isArray(e.wealth) && e.wealth.length === 6 && e.wealth.every((n) => isNum(n) && n >= 0))) p.push('wealth 要是 6 個權重（財富 0～5）')
  const persona = rec('persona')
  if (persona) {
    if (persona.attrs !== undefined && !(Array.isArray(persona.attrs) && persona.attrs.every(isText))) p.push('persona.attrs 要是字串的陣列')
    if (persona.attr_count !== undefined && !isRange(persona.attr_count, 0)) p.push('persona.attr_count 要是 [下限, 上限]')
    if (persona.quadrants !== undefined && !(Array.isArray(persona.quadrants) && persona.quadrants.every((q) => Array.isArray(q) && q.every(isText)))) p.push('persona.quadrants 要是「每個象限一個字串陣列」的陣列')
  }
  const tendency = rec('tendency')
  if (tendency) {
    if (tendency.tag_chance !== undefined && !(isNum(tendency.tag_chance) && tendency.tag_chance >= 0 && tendency.tag_chance <= 1)) p.push('tendency.tag_chance 要是 0～1 的數字')
    if (tendency.axis_max !== undefined && !(isSafeInt(tendency.axis_max) && tendency.axis_max >= 1 && tendency.axis_max <= 3)) p.push('tendency.axis_max 要是 1～3 的整數')
    if (tendency.culture_mult !== undefined && !(isNum(tendency.culture_mult) && tendency.culture_mult >= 1)) p.push('tendency.culture_mult 要是 1 以上的數字')
    if (tendency.culture !== undefined && !(isRecord(tendency.culture) && Object.values(tendency.culture).every(isText))) p.push('tendency.culture 要是 { 勢力 id: 標籤 id }')
    if (tendency.states !== undefined && !(isRecord(tendency.states) && Object.entries(tendency.states).every(([s, w]) => (TAG_STATES as readonly string[]).includes(s) && isNum(w) && w >= 0))) p.push('tendency.states 要是 { latent?, has?, deep? } 的權重')
  }
  const bridge = rec('bridge')
  if (bridge) {
    if (bridge.none_chance !== undefined && !(isNum(bridge.none_chance) && bridge.none_chance >= 0 && bridge.none_chance <= 1)) p.push('bridge.none_chance 要是 0～1 的數字')
    for (const f of ['range', 'sink']) if (bridge[f] !== undefined && !isRange(bridge[f], 0, f === 'range' ? 100 : Number.MAX_SAFE_INTEGER)) p.push(`bridge.${f} 要是 [下限, 上限]`)
    if (bridge.bridgeless !== undefined && !(Array.isArray(bridge.bridgeless) && bridge.bridgeless.every(isText))) p.push('bridge.bridgeless 要是勢力 id 的陣列')
  }
  const stats = rec('stats')
  if (stats) {
    if (stats.attr !== undefined && !isRange(stats.attr, 1, 30)) p.push('stats.attr 要是 [下限, 上限]')
    if (stats.runner_bonus !== undefined && !isNat(stats.runner_bonus)) p.push('stats.runner_bonus 要是 0 以上的整數')
    if (stats.hp_base !== undefined && !(isSafeInt(stats.hp_base) && stats.hp_base >= 1)) p.push('stats.hp_base 要是 1 以上的整數')
    if (stats.skills !== undefined && !(isRecord(stats.skills) && Object.entries(stats.skills).every(([kind, r]) => (NPC_KINDS as readonly string[]).includes(kind) && isRange(r, 0)))) p.push('stats.skills 要是 { 街坊／行者／職員的 kind: [下限, 上限] }（每個人有幾項基本功）')
  }
  const paths = rec('paths')
  if (paths) {
    if (paths.counts !== undefined && !(Array.isArray(paths.counts) && paths.counts.length === 3 && paths.counts.every((n) => isNum(n) && n >= 0))) p.push('paths.counts 要是 3 個權重（一條、兩條、三條）')
    for (const f of ['mid_from', 'high_from']) if (paths[f] !== undefined && !isNat(paths[f])) p.push(`paths.${f} 要是 0 以上的整數`)
    if (paths.tiers !== undefined) {
      const t = paths.tiers
      if (!isRecord(t)) p.push('paths.tiers 要是 { low, mid, high }')
      else {
        for (const [band, slots] of Object.entries(t)) {
          if (!['low', 'mid', 'high'].includes(band) || !isRecord(slots)) {
            p.push(`paths.tiers.${band}：只有 low、mid、high，內容要是 { main, sub, third }`)
            continue
          }
          for (const [slot, r] of Object.entries(slots)) if (!(PATH_SLOTS as readonly string[]).includes(slot) || !isRange(r, 1, 5)) p.push(`paths.tiers.${band}.${slot}：要是 [下限, 上限]，階數 1～5`)
        }
      }
    }
    if (paths.by_faction !== undefined && !(isRecord(paths.by_faction) && Object.values(paths.by_faction).every(weightedList))) p.push('paths.by_faction 要是 { 勢力 id: [[路數 id, 權重]] }')
  }
  if (e.haunt_count !== undefined && !isNat(e.haunt_count)) p.push('haunt_count 要是 0 以上的整數')
  if (e.name_tries !== undefined && !(isSafeInt(e.name_tries) && e.name_tries >= 1)) p.push('name_tries 要是 1 以上的整數')
  if (e.templates !== undefined && !(isRecord(e.templates) && Object.entries(e.templates).every(([kind, id]) => (NPC_KINDS as readonly string[]).includes(kind) && isText(id)))) p.push('templates 要是 { 街坊／行者／職員的 kind: 好感度模板的 id }')
  const figure = rec('figure')
  if (figure) p.push(...figureProblems(figure))
  if (e.names !== undefined) p.push(...nameRuleProblems(e.names))
  if (e.cyber !== undefined) p.push(...cyberRuleProblems(e.cyber))
  if (e.looks !== undefined) p.push(...lookRuleProblems(e.looks))
  return p
}

const isBand = (v: unknown): v is FigureBand => (FIGURE_BANDS as readonly unknown[]).includes(v)
const BAND_LIST = FIGURE_BANDS.join('、')

/** npc_rule.figure 的格式（M6-data-seams 第 6 項）。 */
function figureProblems(f: Record<string, unknown>): string[] {
  const p: string[] = []
  for (const key of Object.keys(f)) if (key !== 'weights' && key !== 'mods') p.push(`figure.${key}：figure 只有 weights、mods`)
  if (f.weights !== undefined) {
    if (!isRecord(f.weights)) p.push(`figure.weights 要是 { ${BAND_LIST}: 權重 }`)
    else {
      const w = f.weights
      const before = p.length
      for (const [band, v] of Object.entries(w)) if (!isBand(band) || !(isNum(v) && v >= 0)) p.push(`figure.weights.${band}：身材帶只有 ${BAND_LIST}，權重要是 0 以上的數字`)
      // B080：合併預設之後（沒寫的帶用預設）三帶加起來要大於 0，否則生成的時候抽不出身材帶
      if (p.length === before && !FIGURE_BANDS.some((band) => (w[band] === undefined ? DEFAULT_NPC_RULES.figure.weights[band] ?? 0 : (w[band] as number)) > 0)) {
        p.push('figure.weights 至少要有一帶大於 0（三帶合併預設之後都是 0，生不出身材）')
      }
    }
  }
  if (f.mods !== undefined) {
    if (!Array.isArray(f.mods)) return [...p, 'figure.mods 要是加權的陣列']
    f.mods.forEach((m, i) => {
      const at = `figure.mods[${i}]`
      if (!isRecord(m)) return void p.push(`${at}：要是 { factions?, occupations?, mult?, exclude? }`)
      for (const key of Object.keys(m)) if (!['factions', 'occupations', 'mult', 'exclude'].includes(key)) p.push(`${at}.${key}：只有 factions、occupations、mult、exclude`)
      for (const key of ['factions', 'occupations'] as const) if (m[key] !== undefined && !(Array.isArray(m[key]) && (m[key] as unknown[]).length > 0 && (m[key] as unknown[]).every(isText))) p.push(`${at}.${key} 要是字串的陣列（至少一個）`)
      if (m.factions === undefined && m.occupations === undefined) p.push(`${at}：要寫 factions 或 occupations（對上誰）`)
      if (m.mult !== undefined && !(isRecord(m.mult) && Object.entries(m.mult).every(([band, x]) => isBand(band) && isNum(x) && x >= 0))) p.push(`${at}.mult 要是 { ${BAND_LIST}: 倍率（0 以上） }`)
      if (m.exclude !== undefined && !(Array.isArray(m.exclude) && m.exclude.every(isBand))) p.push(`${at}.exclude 要是身材帶的陣列（${BAND_LIST}）`)
      if (m.mult === undefined && m.exclude === undefined) p.push(`${at}：要寫 mult 或 exclude（怎麼加權）`)
    })
  }
  return p
}

const weightedList = (v: unknown): boolean => Array.isArray(v) && v.every((x) => Array.isArray(x) && x.length === 2 && isText(x[0]) && isNum(x[1]) && x[1] > 0)

// ---- 內容的格式 ----

const haunt = (raw: unknown): { time?: unknown; weekday?: unknown } | null => (isRecord(raw) ? raw : null)

function hauntProblems(raw: unknown, path: string, needDistrict: boolean): string[] {
  const h = haunt(raw)
  if (!h) return [`${path}：要是 { district, block?, facility?, time?, weekday? }`]
  const p: string[] = []
  const r = h as Record<string, unknown>
  if (needDistrict && !isText(r.district)) p.push(`${path}.district 要是區的 id`)
  for (const f of ['block', 'facility']) if (r[f] !== undefined && !isText(r[f])) p.push(`${path}.${f} 要是字串`)
  if (r.time !== undefined) {
    const list = Array.isArray(r.time) ? r.time : [r.time]
    if (list.length === 0 || !list.every((t) => (SEGMENT_IDS as readonly unknown[]).includes(t))) p.push(`${path}.time 要是時段 ${SEGMENT_IDS.join('、')}（一個或一個陣列）`)
  }
  if (r.weekday !== undefined) {
    const list = Array.isArray(r.weekday) ? r.weekday : [r.weekday]
    if (list.length === 0 || !list.every((d) => isSafeInt(d) && d >= 0 && d <= 6)) p.push(`${path}.weekday 要是 0（週一）～6（週日）（一個或一個陣列）`)
  }
  if (r.weight !== undefined && !(isNum(r.weight) && r.weight > 0)) p.push(`${path}.weight 要是大於 0 的數字`)
  if (r.post !== undefined) {
    if (r.post !== 'host') p.push(`${path}.post 現在只收 host（顧店）`)
    if (r.facility === undefined) p.push(`${path}.post 要和 facility 一起寫（顧哪一間）`)
  }
  return p
}

const NAME_LISTS = ['given', 'given_f', 'given_m'] as const

export function poolProblems(e: Record<string, unknown>): string[] {
  const p: string[] = []
  for (const f of NAME_LISTS) if (e[f] !== undefined && !(Array.isArray(e[f]) && (e[f] as unknown[]).length > 0 && (e[f] as unknown[]).every(isText))) p.push(`${f} 要是名字的陣列（至少一個）`)
  if (!NAME_LISTS.some((f) => Array.isArray(e[f]) && (e[f] as unknown[]).length > 0)) p.push('given、given_f、given_m 至少要寫一個（中性名、女名、男名）')
  if (e.family !== undefined && !(Array.isArray(e.family) && e.family.length > 0 && e.family.every(isText))) p.push('family 要是姓的陣列（至少一個）')
  if (e.order !== undefined && e.order !== 'family_first' && e.order !== 'given_first') p.push("order 只能是 'family_first'（姓在前）或 'given_first'（名在前加「·」）")
  if (e.factions !== undefined && !(Array.isArray(e.factions) && e.factions.length > 0 && e.factions.every(isText))) p.push('factions 要是勢力 id 的陣列（至少一個）')
  if (e.call_ah !== undefined && typeof e.call_ah !== 'boolean') p.push('call_ah 要是 true 或 false')
  if (e.call_family !== undefined) {
    const c = e.call_family
    if (!(isRecord(c) && Array.isArray(c.factions) && c.factions.length > 0 && c.factions.every(isText) && isNum(c.chance) && c.chance >= 0 && c.chance <= 1 && Object.keys(c).every((x) => x === 'factions' || x === 'chance'))) p.push('call_family 要是 { factions: [勢力 id], chance: 0～1 }')
    else if (!Array.isArray(e.family)) p.push('call_family 要有姓（family）才叫得出來')
  }
  return p
}

/** npc_gen.occupations 的一列：[名字, 權重] 或 13.8 的寫法。 */
export function occupationRowOf(raw: [string, number] | OccupationRow): OccupationRow {
  return Array.isArray(raw) ? { name: raw[0], weight: raw[1] } : raw
}

const OCC_KEYS = ['name', 'weight', 'kind', 'factions', 'cyber', 'status']
function occupationProblems(v: unknown): string[] {
  if (!Array.isArray(v)) return ['occupations 要是 [[名字, 權重]] 或 [{ name, weight, kind?, factions?, cyber?, status? }]']
  const p: string[] = []
  v.forEach((r, i) => {
    if (Array.isArray(r)) {
      if (!(r.length === 2 && isText(r[0]) && isNum(r[1]) && r[1] > 0)) p.push(`occupations[${i}] 要是 [名字, 權重（大於 0）]`)
      return
    }
    if (!isRecord(r)) return void p.push(`occupations[${i}] 要是 [名字, 權重] 或 { name, weight, … }`)
    for (const key of Object.keys(r)) if (!OCC_KEYS.includes(key)) p.push(`occupations[${i}].${key}：沒有這個欄位（可以寫：${OCC_KEYS.join('、')}）`)
    if (!isText(r.name)) p.push(`occupations[${i}].name 要是職業的名字`)
    if (!(isNum(r.weight) && r.weight > 0)) p.push(`occupations[${i}].weight 要是大於 0 的數字`)
    if (r.kind !== undefined && r.kind !== 'citizen' && r.kind !== 'runner') p.push(`occupations[${i}].kind 要是 citizen（街坊）或 runner（行者）`)
    if (r.factions !== undefined && !(weightedList(r.factions) && (r.factions as unknown[]).length > 0)) p.push(`occupations[${i}].factions 要是 [[勢力 id（沒有勢力寫 none）, 權重]]（至少一個）`)
    if (r.cyber !== undefined && !isText(r.cyber)) p.push(`occupations[${i}].cyber 要是義體列的名字（npc_rule.cyber.rows 的鍵）`)
    if (r.status !== undefined && !(Array.isArray(r.status) && r.status.every(isText))) p.push(`occupations[${i}].status 要是身分的陣列`)
  })
  return p
}

const isAttitude = (v: unknown): v is BeastAttitude => (BEAST_ATTITUDES as readonly unknown[]).includes(v)

export function genProblems(e: Record<string, unknown>): string[] {
  const p: string[] = []
  if (!isText(e.district)) p.push('district 要是區的 id')
  for (const f of ['citizens', 'runners']) if (!isNat(e[f])) p.push(`${f} 要是 0 以上的整數（這一區的名單有幾個）`)
  p.push(...occupationProblems(e.occupations))
  if (!weightedList(e.factions)) p.push('factions 要是 [[勢力 id（沒有勢力寫 none）, 權重]]')
  if (e.runner_factions !== undefined && !weightedList(e.runner_factions)) p.push('runner_factions 要是 [[勢力 id（沒有勢力寫 none）, 權重]]')
  if (e.gender !== undefined && !(isRecord(e.gender) && Object.entries(e.gender).every(([g, w]) => (GENDERS as readonly string[]).includes(g) && isNum(w) && w >= 0))) p.push(`gender 要是 { ${GENDERS.join('、')}: 權重（0 以上） }`)
  if (e.beast !== undefined && !(isAttitude(e.beast) || (isRecord(e.beast) && Object.keys(e.beast).length > 0 && Object.entries(e.beast).every(([s, a]) => (BEAST_SCHOOLS as readonly string[]).includes(s) && isAttitude(a))))) p.push(`beast 要是 ${BEAST_ATTITUDES.join('、')}，或 { mech?, bio? }（兩派不同時）`)
  if (e.styles !== undefined && !(Array.isArray(e.styles) && e.styles.every(isText))) p.push('styles 要是風格的陣列')
  if (e.call_ah !== undefined && !(isNum(e.call_ah) && e.call_ah >= 0 && e.call_ah <= 1)) p.push('call_ah 要是 0～1 的數字')
  if (!(Array.isArray(e.names) && e.names.every((n) => isText(n) || (Array.isArray(n) && n.length === 2 && isText(n[0]) && isNum(n[1]) && n[1] > 0)))) p.push('names 要是名字池的 id（或 [id, 權重]）的陣列')
  if (e.paths !== undefined && !weightedList(e.paths)) p.push('paths 要是 [[路數 id, 權重]]')
  if (e.haunts !== undefined) {
    if (!Array.isArray(e.haunts)) p.push('haunts 要是出沒表模板的陣列')
    else {
      e.haunts.forEach((h, i) => {
        p.push(...hauntProblems(h, `haunts[${i}]`, false))
        if (isRecord(h) && h.kind !== undefined && !(Array.isArray(h.kind) && h.kind.every((x) => (NPC_KINDS as readonly unknown[]).includes(x)))) p.push(`haunts[${i}].kind 要是 ${NPC_KINDS.join('、')} 的陣列`)
      })
    }
  }
  return p
}

/** 固定 NPC 才有的新欄位；一個都沒有的是舊的 id 表（只有 id 與名字），照舊收。 */
const NEW_FIELDS = ['kind', 'nick', 'age', 'gender', 'body', 'faction', 'occupation', 'guard', 'wealth', 'home', 'haunts', 'persona', 'tendencies', 'bridge', 'sink', 'paths', 'flags', 'attrs', 'skills', 'kit', 'bridge_bp', 'deck_bp'] as const

/** 一筆固定 NPC 的格式（載入之後 ready 跑）。 */
export function npcEntryProblems(e: Record<string, unknown>): string[] {
  if (!NEW_FIELDS.some((f) => e[f] !== undefined)) return []
  const p: string[] = []
  const kind = e.kind
  // 只寫了年齡、屬性與基本功的 id 表那一列（只在委託裡登場的人、流竄 AI；工單 0mg，V-C9 C9-003；fix-v017 F1）不要求 kind；寫了的照樣檢查
  const shell = NEW_FIELDS.every((f) => f === 'age' || f === 'attrs' || f === 'skills' || e[f] === undefined)
  if (!shell && !(NPC_KINDS as readonly unknown[]).includes(kind)) p.push(`kind 要是 ${NPC_KINDS.join('、')}（街坊、行者、職員）`)
  if (e.nick !== undefined && !isText(e.nick)) p.push('nick 要是字串')
  if (e.age !== undefined) {
    if (!isSafeInt(e.age)) p.push('age 要是整數')
    else if (e.age < 18) p.push(`所有 NPC 都是成年人：age 要 18 以上（拿到 ${e.age}）`)
  }
  if (e.gender !== undefined && !(GENDERS as readonly unknown[]).includes(e.gender)) p.push(`gender 要是 ${GENDERS.join('、')}`)
  if (e.body !== undefined && !(BODIES as readonly unknown[]).includes(e.body)) p.push(`body 要是 ${BODIES.join('、')}`)
  if (e.faction !== undefined && !isText(e.faction)) p.push('faction 要是勢力的 id')
  if (e.occupation !== undefined && !isText(e.occupation)) p.push('occupation 要是字串')
  if (e.guard !== undefined && !(isSafeInt(e.guard) && e.guard >= 12 && e.guard <= 19)) p.push('guard（警覺）要是 12～19 的整數')
  if (e.wealth !== undefined && !(isSafeInt(e.wealth) && e.wealth >= 0 && e.wealth <= 5)) p.push('wealth（財富）要是 0～5 的整數')
  if (e.home !== undefined && !(isRecord(e.home) && isText(e.home.district) && (e.home.block === undefined || isText(e.home.block)))) p.push('home 要是 { district, block? }')
  if (e.haunts !== undefined) {
    if (!Array.isArray(e.haunts)) p.push('haunts 要是出沒表的陣列')
    else e.haunts.forEach((h, i) => p.push(...hauntProblems(h, `haunts[${i}]`, true)))
  }
  if (e.persona !== undefined && !(isRecord(e.persona) && (e.persona.attrs === undefined || (Array.isArray(e.persona.attrs) && e.persona.attrs.every(isText))) && (e.persona.quadrants === undefined || (Array.isArray(e.persona.quadrants) && e.persona.quadrants.every(isText))))) p.push('persona 要是 { attrs: [字串], quadrants: [字串] }')
  if (e.tendencies !== undefined) {
    const t = e.tendencies
    if (!isRecord(t)) p.push('tendencies 要是 { axes, tags }')
    else {
      if (t.axes !== undefined && !(isRecord(t.axes) && Object.entries(t.axes).every(([a, lv]) => (AXES as readonly string[]).includes(a) && isSafeInt(lv) && lv >= 0 && lv <= 3))) p.push(`tendencies.axes 要是 { ${AXES.join('、')}: 0～3 }`)
      if (t.tags !== undefined && !(isRecord(t.tags) && Object.values(t.tags).every((s) => (TAG_STATES as readonly unknown[]).includes(s)))) p.push(`tendencies.tags 要是 { 標籤 id: ${TAG_STATES.join('、')} }`)
    }
  }
  if (e.bridge !== undefined && e.bridge !== null && !(isRecord(e.bridge) && BRIDGE_PARAMS.every((b) => isSafeInt((e.bridge as Record<string, unknown>)[b]) && (e.bridge as Record<string, number>)[b]! >= 0 && (e.bridge as Record<string, number>)[b]! <= 100))) p.push('bridge 要是 null（沒有橋）或四項橋參數（各 0～100 的整數）')
  // 那一座橋與甲板（fix-decisions D2、fix-r52 E4）：查不查得到由 cyberware 的 ready 看
  if (e.bridge_bp !== undefined && !isText(e.bridge_bp)) p.push('bridge_bp 要是橋的設計圖的 id')
  if (e.deck_bp !== undefined && !isText(e.deck_bp)) p.push('deck_bp 要是甲板的設計圖的 id')
  if (e.sink !== undefined && !isNat(e.sink)) p.push('sink 要是 0 以上的整數')
  if (e.flags !== undefined && !(Array.isArray(e.flags) && e.flags.every(isText))) p.push('flags 要是字串的陣列（例：no_steal）')
  if (e.attrs !== undefined && !(isRecord(e.attrs) && Object.entries(e.attrs).every(([a, v]) => (ATTR_IDS as readonly string[]).includes(a) && isSafeInt(v) && v >= 1))) p.push(`attrs 要是 { ${ATTR_IDS.join('、')}: 整數 }`)
  // 起始裝備（0dc；B120）：夥伴進名冊時帶著的東西，格式和出身的 kit_free 一樣
  if (e.kit !== undefined && !(Array.isArray(e.kit) && e.kit.every((x) => isRecord(x) && isText(x.id) && (x.qty === undefined || (isSafeInt(x.qty) && x.qty >= 1))))) p.push('kit 要是 [{ id, qty? }]（id 是設計圖或物品的 id，qty 是 1 以上的整數）')
  if (e.skills !== undefined && !(isRecord(e.skills) && Object.values(e.skills).every((v) => isSafeInt(v) && v >= 0 && v <= 6))) p.push('skills 要是 { 基本功 id: 0～6 }')
  // 路數：只有行者有，而且至少一條、最多三條、有一個主職
  if (kind === 'runner') {
    if (!Array.isArray(e.paths) || e.paths.length < 1 || e.paths.length > 3) p.push('行者要有 paths（一到三條路數）')
    else {
      const slots = new Set<unknown>()
      e.paths.forEach((r, i) => {
        if (!isRecord(r) || !isText(r.path) || !(PATH_SLOTS as readonly unknown[]).includes(r.slot) || !(isSafeInt(r.tier) && r.tier >= 1 && r.tier <= 5)) p.push(`paths[${i}]：要是 { path, slot: ${PATH_SLOTS.join('／')}, tier: 1～5 }`)
        else {
          if (slots.has(r.slot)) p.push(`paths[${i}]：${r.slot} 重複`)
          slots.add(r.slot)
        }
      })
      if (!slots.has('main')) p.push('paths 要有一條主職（slot: main）')
    }
  } else if (kind === 'citizen' || kind === 'staff') {
    if (e.paths !== undefined) p.push(`${KIND_NAME[kind]}沒有路數：不能寫 paths（只有行者有）`)
  }
  return p
}

// ---- 內容與狀態的整體檢查（載入之後 ready 跑） ----

type Cx = Pick<Kernel, 'content'>

/** 跨筆的檢查：固定 NPC 的格式、勢力與區與路數查得到、名單的名字池查得到、每區只有一筆 npc_gen。回傳問題的清單。 */
export function npcsProblems(k: Cx): string[] {
  const p: string[] = []
  const has = (kind: string, id: string) => k.content.has(kind, id)
  const hasKind = (kind: string) => k.content.hasKind(kind)
  for (const e of k.content.list<NpcEntry>(NPC_KIND)) {
    const here = `npc/${e.id}`
    for (const m of npcEntryProblems(e)) p.push(`${here}：${m}`)
    if (isText(e.faction) && !has('faction', e.faction)) p.push(`${here}：勢力 ${e.faction} 不存在`)
    // 認識的人（knows）指到的 npc 要存在（M7-context-features；格式由核心的描述欄位檢查管）
    if (Array.isArray(e.knows)) for (const x of e.knows) if (isRecord(x) && isText(x.npc) && !has(NPC_KIND, x.npc)) p.push(`${here}：knows 指到的人 ${x.npc} 不存在`)
    const places: string[] = [...(isRecord(e.home) && isText(e.home.district) ? [e.home.district] : []), ...(Array.isArray(e.haunts) ? e.haunts.filter(isRecord).map((h) => h.district).filter(isText) : [])]
    if (hasKind('district')) for (const d of places) if (!has('district', d)) p.push(`${here}：區 ${d} 不存在`)
    if (Array.isArray(e.paths) && hasKind('path')) for (const r of e.paths) if (isRecord(r) && isText(r.path) && !has('path', r.path)) p.push(`${here}：路數 ${r.path} 不存在`)
  }
  const seen = new Set<string>()
  for (const g of k.content.list<GenEntry>(GEN_KIND)) {
    const here = `${GEN_KIND}/${g.id}`
    if (seen.has(g.district)) p.push(`${here}：區 ${g.district} 已經有一筆名單的規則了`)
    seen.add(g.district)
    if (hasKind('district') && !has('district', g.district)) p.push(`${here}：區 ${g.district} 不存在`)
    const rowFactions = g.occupations.flatMap((r) => (Array.isArray(r) ? [] : (r.factions ?? []).map(([f]) => f)))
    for (const f of new Set([...g.factions.map(([x]) => x), ...(g.runner_factions ?? []).map(([x]) => x), ...rowFactions])) if (f !== 'none' && !has('faction', f)) p.push(`${here}：勢力 ${f} 不存在`)
    for (const n of g.names) if (!has(POOL_KIND, Array.isArray(n) ? n[0] : n)) p.push(`${here}：名字池 ${Array.isArray(n) ? n[0] : n} 不存在`)
    if (hasKind(RULE_KIND)) {
      const merged = npcRules(k)
      const rows = merged.cyber.rows
      for (const r of g.occupations) if (!Array.isArray(r) && r.cyber !== undefined && !own(rows, r.cyber)) p.push(`${here}：職業 ${r.name} 的義體列 ${r.cyber} 不在 npc_rule.cyber.rows`)
      const styles = merged.looks.styles
      if (Object.keys(styles).length > 0) for (const st of g.styles ?? []) if (!own(styles, st)) p.push(`${here}：主場風格 ${st} 不在 npc_rule.looks.styles`)
    }
    if (g.paths && hasKind('path')) for (const [id] of g.paths) if (!has('path', id)) p.push(`${here}：路數 ${id} 不存在`)
  }
  for (const e of k.content.list<PoolEntry>(POOL_KIND)) {
    for (const f of new Set([...(e.factions ?? []), ...(e.call_family?.factions ?? [])])) if (!has('faction', f)) p.push(`${POOL_KIND}/${e.id}：勢力 ${f} 不存在`)
  }
  // 合起來的規則表（內建預設＋資料蓋掉的）自己對得上：義體的預設列、風格的對照都要在表上（NPC-GEN-1）
  if (hasKind(RULE_KIND)) {
    const r = npcRules(k)
    if (!own(r.cyber.rows, r.cyber.default_row)) p.push(`${RULE_KIND}：cyber.default_row ${r.cyber.default_row} 不在 cyber.rows`)
    const styles = r.looks.styles
    if (Object.keys(styles).length > 0) {
      const refs = [...Object.values(r.looks.style_by_faction), ...r.looks.style_by_occupation.map(([, st]) => st), ...(r.looks.outfit.fallback_style !== '' ? [r.looks.outfit.fallback_style] : [])]
      for (const st of new Set(refs)) if (!own(styles, st)) p.push(`${RULE_KIND}：風格 ${st} 不在 looks.styles`)
    }
  }
  return p
}

// ---- 親密度的階段（NPC_SYSTEM 7.1 節） ----

export interface StageDef {
  id: string
  name: string
  /** 這一段的下限 */
  min: number
}

export const STAGES: readonly StageDef[] = [
  { id: 'foe', name: '仇', min: -100 },
  { id: 'wary', name: '嫌', min: -49 },
  { id: 'stranger', name: '生', min: -19 },
  { id: 'familiar', name: '熟', min: 20 },
  { id: 'close', name: '交心', min: 40 },
  { id: 'dear', name: '親近', min: 60 },
  { id: 'bond', name: '羈絆', min: 80 },
]

export interface StageView extends StageDef {
  index: number
}

/** 親密度的值落在哪一段。 */
export function affinityStage(value: number): StageView {
  let at = 0
  STAGES.forEach((s, i) => {
    if (value >= s.min) at = i
  })
  return { ...STAGES[at]!, index: at }
}

/** 段的 id 或第幾段（0 起算）→ 第幾段；寫錯是 null。 */
export function stageIndex(v: unknown): number | null {
  if (typeof v === 'number') return Number.isInteger(v) && v >= 0 && v < STAGES.length ? v : null
  const i = STAGES.findIndex((s) => s.id === v)
  return i < 0 ? null : i
}

// ---- npcOf ----

const ZERO_TENDENCIES = (): Tendencies => ({ axes: { relation: 0, sense: 0, body: 0, costume: 0 }, tags: {} })

function asList<T>(v: T | T[] | undefined): T[] | undefined {
  return v === undefined ? undefined : Array.isArray(v) ? v : [v]
}

/** 出沒表的一筆：時段與星期一律整理成陣列。 */
export function normalizeHaunt(h: Record<string, unknown>, district?: string): Haunt {
  const time = asList(h.time as SegmentId | SegmentId[] | undefined)
  const weekday = asList(h.weekday as Weekday | Weekday[] | undefined)
  return {
    district: (h.district as string | undefined) ?? district ?? '',
    ...(h.block !== undefined ? { block: h.block as string } : {}),
    ...(h.facility !== undefined ? { facility: h.facility as string } : {}),
    ...(time ? { time } : {}), ...(weekday ? { weekday } : {}),
    ...(h.weight !== undefined ? { weight: h.weight as number } : {}),
    ...(h.post !== undefined ? { post: h.post as string } : {}),
  }
}

/** 固定 NPC：內容的一筆整理成 Npc。沒寫的欄位用預設（舊的 id 表只有名字：街坊、25 歲、沒有橋）。 */
function fromContent(k: Cx, e: NpcEntry): Npc {
  const rules = npcRules(k)
  const haunts = Array.isArray(e.haunts) ? e.haunts.filter(isRecord).map((h) => normalizeHaunt(h)) : []
  const home = isRecord(e.home) ? { district: e.home.district as string, ...(e.home.block !== undefined ? { block: e.home.block as string } : {}) } : { district: haunts[0]?.district ?? '', ...(haunts[0]?.block !== undefined ? { block: haunts[0].block } : {}) }
  const persona = isRecord(e.persona) ? e.persona : {}
  const tend = isRecord(e.tendencies) ? e.tendencies : {}
  const attrs = Object.fromEntries(ATTR_IDS.map((a) => [a, (isRecord(e.attrs) ? (e.attrs[a] as number | undefined) : undefined) ?? 10])) as Record<AttrId, number>
  const bridge = isRecord(e.bridge) ? (Object.fromEntries(BRIDGE_PARAMS.map((b) => [b, (e.bridge as Record<string, number>)[b]!])) as Record<BridgeParam, number>) : null
  return {
    id: e.id, name: e.name, ...(isText(e.nick) ? { nick: e.nick } : {}),
    kind: (NPC_KINDS as readonly unknown[]).includes(e.kind) ? (e.kind as NpcKind) : 'citizen', source: 'fixed',
    age: isSafeInt(e.age) ? e.age : 25,
    ...(isText(e.gender) ? { gender: e.gender } : {}), ...(isText(e.body) ? { body: e.body } : {}),
    ...(isText(e.faction) ? { faction: e.faction } : {}), ...(isText(e.occupation) ? { occupation: e.occupation } : {}),
    guard: isSafeInt(e.guard) ? e.guard : Math.round((rules.guard[0] + rules.guard[1]) / 2),
    wealth: isSafeInt(e.wealth) ? e.wealth : 1,
    home, haunts,
    persona: { attrs: Array.isArray(persona.attrs) ? [...(persona.attrs as string[])] : [], quadrants: Array.isArray(persona.quadrants) ? [...(persona.quadrants as string[])] : [] },
    tendencies: { axes: { ...ZERO_TENDENCIES().axes, ...(isRecord(tend.axes) ? (tend.axes as Record<Axis, number>) : {}) }, tags: isRecord(tend.tags) ? { ...(tend.tags as Record<string, TagState>) } : {} },
    bridge, sink: isNat(e.sink) ? e.sink : 0,
    paths: Array.isArray(e.paths) ? e.paths.filter(isRecord).map((r) => ({ path: r.path as string, slot: r.slot as PathSlot, tier: r.tier as number })) : [],
    flags: Array.isArray(e.flags) ? [...(e.flags as string[])] : [],
    attrs, skills: isRecord(e.skills) ? { ...(e.skills as Record<string, number>) } : {},
    look: {},
  }
}

/**
 * 一個人現在的樣子：生成的讀存檔、固定的讀內容加存檔裡的變動；他已經是角色（actors 裡有）的話，沉溺、橋參數、傾向與路數照角色身上現在的值。
 * 兩種回傳同一個形狀；查不到回傳 undefined（臨時角色沒有資料）。回傳的是複製，改它不影響狀態。
 */
export function npcOf(k: Cx, state: Pick<GameState, 'ext' | 'actors'>, id: string): Npc | undefined {
  const s = readNpcs(state)
  let npc: Npc | undefined
  if (own(s.gen, id)) npc = clone(s.gen[id]!)
  else {
    const e = k.content.get<NpcEntry>(NPC_KIND, id)
    if (!e) return undefined
    npc = fromContent(k, e)
    if (own(s.over, id)) npc = { ...npc, ...clone(s.over[id]!) }
  }
  const a: Actor | undefined = own(state.actors, id) ? state.actors[id] : undefined
  if (a) {
    npc.sink = a.sink
    if (own(a.ext, 'bridge')) npc.bridge = isRecord(a.ext.bridge) ? (Object.fromEntries(BRIDGE_PARAMS.map((b) => [b, (a.ext.bridge as Record<string, number>)[b] ?? 0])) as Record<BridgeParam, number>) : null
    if (isRecord(a.ext.tendency)) {
      const t = a.ext.tendency
      npc.tendencies = { axes: { ...npc.tendencies.axes, ...(isRecord(t.axes) ? (t.axes as Record<Axis, number>) : {}) }, tags: isRecord(t.tags) ? { ...(t.tags as Record<string, TagState>) } : npc.tendencies.tags }
    }
    if (Array.isArray(a.ext.paths)) npc.paths = clone(a.ext.paths as PathRow[])
  }
  return npc
}

/** 這個角色是不是事件執行器放的臨時角色（還沒升格）。 */
export const isTemp = (state: Pick<GameState, 'actors'>, id: string): boolean => own(state.actors, id) && state.actors[id]!.ext[TEMP_FLAG] === true

/** 關係條目（沒有就是還不認識）。 */
export function relationOf(state: Pick<GameState, 'ext'>, id: string): Relation | undefined {
  const s = readNpcs(state)
  return own(s.rel, id) ? clone(s.rel[id]!) : undefined
}

/** 認不認識（有沒有關係條目）。 */
export const knows = (state: Pick<GameState, 'ext'>, id: string): boolean => own(readNpcs(state).rel, id)

/** 已知的事（沒有條目是空的）。 */
export const knownFacts = (state: Pick<GameState, 'ext'>, id: string): string[] => relationOf(state, id)?.known ?? []

export interface KnownFact {
  kind: 'tendency' | 'bridge' | 'contract' | 'secret' | 'recent'
  /** 標籤、關鍵字或去過的地方（bridge 與 contract 沒有） */
  arg?: string
}

/** 已知的事的寫法：tendency:<標籤>（tendency:none 是讀過、沒有傾向）、bridge、contract、secret:<關鍵字>、recent:<去過的區或街區>。 */
export function parseFact(fact: unknown): KnownFact | null {
  if (typeof fact !== 'string') return null
  if (fact === 'bridge' || fact === 'contract') return { kind: fact }
  const m = /^(tendency|secret|recent):(.+)$/.exec(fact)
  return m ? { kind: m[1] as 'tendency' | 'secret' | 'recent', arg: m[2]! } : null
}

/** 已知的事寫成給玩家看的一小段（接在人名後面）：「的傾向「窺視」」。 */
export function knowFactText(fact: string, tagName: (tag: string) => string = (t) => t, placeName: (place: string) => string = (p) => p): string {
  const f = parseFact(fact)
  if (!f) return `的一件事`
  switch (f.kind) {
    case 'tendency': return f.arg === 'none' ? '沒有特別的傾向' : `的傾向「${tagName(f.arg!)}」`
    case 'recent': return `最近去過${placeName(f.arg!)}`
    case 'bridge': return '的橋參數'
    case 'contract': return '的契約'
    case 'secret': return `的秘密（${f.arg}）`
  }
}

// ---- 今天在哪（NPC_SYSTEM 5.2 節）----

/** 所有名單上的人（含還沒建好、先記下的名單；不重複；先固定、後生成的順序照名單）。 */
export function rosterIds(state: Pick<GameState, 'ext'>): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const r of Object.values(readNpcs(state).rosters)) {
    for (const id of r.ids) {
      if (!seen.has(id)) {
        seen.add(id)
        out.push(id)
      }
    }
  }
  return out
}

/**
 * 城裡的人（FIX-npc-home；dev/adr/0078 第一節）：名單上的人（rosterIds，順序不變），後面接「不在任何名單上、home.district 不是空字串、flags 沒有 dead，
 * 而且住處那一區的名單還沒建、或主角認識他而他沒有出沒表」的固定 NPC（內容 npc 的每一筆，照 id 排）。
 * 推導、不存檔：住處那一區第一次建名單時他照舊進那份名單（排最前面），之後照名單走（名單事件移出名單的不再出現）。
 * 沒有出沒表的人不看名單（v0.1.8 R1）：他認識主角之後一直在住處（homeHaunt）；名單建好之後內容才加上住處的（舊存檔）、不認識時就被移出名單的都找得到。
 */
export function cityIds(k: Cx, state: Pick<GameState, 'ext' | 'actors'>): string[] {
  const out = rosterIds(state)
  const seen = new Set(out)
  const extra: string[] = []
  for (const e of k.content.list<NpcEntry>(NPC_KIND)) if (!seen.has(e.id) && derivedInCity(k, state, e.id)) extra.push(e.id)
  return [...out, ...extra.sort()]
}

/** 不在任何名單上的固定 NPC 算不算城裡的人（cityIds 後半段的條件）：住處不是空字串、沒有 dead、住處那一區的名單還沒建（認識的人沒有出沒表時不看名單）。 */
function derivedInCity(k: Cx, state: Pick<GameState, 'ext' | 'actors'>, id: string): boolean {
  // 只讀 source、home、flags 三個欄位：不整個人複製出來（0ba；結果和 npcOf 的那三欄一樣：生成的讀存檔，固定的讀內容、再讓存檔的變動蓋掉）
  const s = readNpcs(state)
  let source: string, home: Npc['home'] | undefined, flags: readonly string[]
  if (own(s.gen, id)) {
    const g = s.gen[id]!
    ;({ source, home, flags } = g)
  } else {
    const e = k.content.get<NpcEntry>(NPC_KIND, id)
    if (!e) return false
    const base = fixedHome(e)
    const over = own(s.over, id) ? s.over[id]! : undefined
    source = over?.source ?? 'fixed'
    home = over?.home ?? base.home
    flags = over?.flags ?? base.flags
  }
  if (source !== 'fixed' || !home?.district || flags.includes('dead')) return false
  return s.rosters[home.district]?.built !== true || (own(s.rel, id) && (hauntsOf(k, state, id)?.length ?? 0) === 0)
}

/** 固定 NPC 內容那一筆的 home 與 flags（照 fromContent 的寫法整理；快取，唯讀）。 */
const HOME_BY_ENTRY = new WeakMap<object, { home: Npc['home']; flags: string[] }>()
function fixedHome(e: NpcEntry): { home: Npc['home']; flags: string[] } {
  let r = HOME_BY_ENTRY.get(e)
  if (!r) {
    const haunts = fixedHaunts(e)
    const home = isRecord(e.home) ? { district: e.home.district as string, ...(e.home.block !== undefined ? { block: e.home.block as string } : {}) } : { district: haunts[0]?.district ?? '', ...(haunts[0]?.block !== undefined ? { block: haunts[0].block } : {}) }
    r = { home, flags: Array.isArray(e.flags) ? [...(e.flags as string[])] : [] }
    HOME_BY_ENTRY.set(e, r)
  }
  return r
}

/** 他算不算城裡的人（等於 cityIds(k, state).includes(id)，但不用走過整份內容）。 */
export function inCity(k: Cx, state: Pick<GameState, 'ext' | 'actors'>, id: string): boolean {
  return rosterIds(state).includes(id) || (k.content.has(NPC_KIND, id) && !own(readNpcs(state).gen, id) && derivedInCity(k, state, id))
}

/** 他身上有沒有一個還沒到期的標記（效果 npc_state；到期的當沒有）。 */
export function stateOn(state: Pick<GameState, 'ext' | 'time'>, id: string, name: string): boolean {
  const until = readNpcs(state).states?.[id]?.[name]
  return typeof until === 'number' && until > toMinutes(state.time)
}

/** 約見面的狀況名字（效果 npc_state／變更 npcs.life.state 的 name）前綴：後面接街區 id。 */
export const MEET_STATE = '約見面:'

/** 他現在有沒有一個還沒到期的約見面：有就是那一塊街區（同時有好幾個取到期最晚的，同時取 id 小的）。 */
function meetBlockOf(k: Pick<Kernel, 'content'>, state: Pick<GameState, 'ext' | 'time'>, id: string): Haunt | null {
  const mine = readNpcs(state).states?.[id]
  if (!mine) return null
  const now = toMinutes(state.time)
  let best: { block: string; until: number } | null = null
  for (const [name, until] of Object.entries(mine)) {
    if (!name.startsWith(MEET_STATE) || typeof until !== 'number' || until <= now) continue
    const block = name.slice(MEET_STATE.length)
    if (best === null || until > best.until || (until === best.until && block < best.block)) best = { block, until }
  }
  if (best === null) return null
  const district = k.content.hasKind('block') ? k.content.get<ContentEntry & { district?: unknown }>('block', best.block)?.district : undefined
  return typeof district === 'string' && district ? { district, block: best.block } : null
}

/**
 * 新生成的人遇見的當下先放在主角所在的街區，直到下一個時段（待修 0i8；使用者 2026-12-11：正文說「坐在一起」，畫面就看得到她），之後照她的出沒表走。
 * 用約見面同一套標記（npc_state「約見面:<街區>」，whereIs 讀它）：站在街上、視野外也列在附近的人。主角不在任何一塊街區時沒有變更。
 */
export function placeWhereMet(k: Pick<Kernel, 'timeRules'>, state: Pick<GameState, 'time' | 'location'>, id: string): Change[] {
  const block = state.location.block
  if (!block) return []
  return [{ op: 'npcs.life.state', npc: id, name: `${MEET_STATE}${block}`, until: toMinutes(state.time) + minutesToNextSegment(state.time, k.timeRules) } as Change]
}

/** 他和主角有一個還沒到期的約見面，而且約的就是主角現在站的這一塊街區（0gz②：約好了就不用在霧裡找）。 */
export function meetsHere(k: Pick<Kernel, 'content'>, state: Pick<GameState, 'ext' | 'time' | 'location'>, id: string): boolean {
  const m = meetBlockOf(k, state, id)
  return m !== null && m.block !== undefined && m.block === state.location.block
}

/** 他在忙別的事（被捕、躲風頭、在忙）或外出（npc_state）：不照出沒表。 */
export function absent(state: Pick<GameState, 'actors' | 'ext' | 'time'>, id: string): boolean {
  const a = own(state.actors, id) ? state.actors[id] : undefined
  return (!!a && a.conditions.some((c) => (ABSENT_CONDITIONS as readonly string[]).includes(c.id))) || stateOn(state, id, STATE_AWAY)
}

/**
 * 他現在這個時段在哪（出沒表的一筆；不在任何地方是 null）。出沒表裡對得上現在的時段與星期的幾筆，用「id 加日子」的固定亂數挑一筆：
 * 同一天、同一個時段永遠是同一筆，所以同一個時刻不會同時在兩個地方；日子換了重算。深夜算前一天（和時段與星期同一個算法）。
 * 沒有出沒表的人看 homeHaunt。
 */
export function whereIs(k: Pick<Kernel, 'content' | 'timeRules'>, state: GameState, id: string): Haunt | null {
  // 只要出沒表：不整個人複製出來（0ba：每走一步對城裡每個人問一次，複製一個人比挑一筆出沒貴很多）
  const haunts = hauntsOf(k, state, id)
  if (!haunts || absent(state, id)) return null
  // 約好了的見面（遠端傳訊「約見面」，msg.ts；npc_state 的名字 約見面:<街區>）：到期之前他在那一塊街區（站街上）
  const meet = meetBlockOf(k, state, id)
  if (meet) return meet
  const segment = segmentOf(state.time, k.timeRules)
  const weekday = segmentWeekdayOf(state.time, k.timeRules)
  const day = segmentDayOf(state.time, k.timeRules)
  if (haunts.length === 0) return homeHaunt(k, state, id)
  const options = haunts.filter((h) => (!h.time || h.time.includes(segment)) && (!h.weekday || h.weekday.includes(weekday)))
  if (options.length === 0) return null
  // 回傳的是複本（和以前 npcOf 的複本一樣：呼叫的人拿到的不是狀態或內容裡的那一筆）。Haunt 只有純量與兩個陣列，不必走 JSON 一來一回（0bh）
  const hit = new Rng(hash32(state.rng.seed, 'npcs/where', id, day)).weighted(options, (h) => h.weight ?? 1)
  return { ...hit, ...(hit.time ? { time: [...hit.time] } : {}), ...(hit.weekday ? { weekday: [...hit.weekday] } : {}) }
}

/**
 * 沒有出沒表的固定 NPC（只在任務裡登場的人）：主角認識他之後（做完委託成為候選），就在他住的那一塊街區的街上，不然永遠找不到人、也招募不了（v0.1.8 G4）。
 * 還不認識的、沒寫住處的不在任何地方。
 */
function homeHaunt(k: Pick<Kernel, 'content'>, state: GameState, id: string): Haunt | null {
  const s = readNpcs(state)
  const e = own(s.gen, id) || !own(s.rel, id) ? undefined : k.content.get<NpcEntry>(NPC_KIND, id)
  if (!e) return null
  const home = (own(s.over, id) ? s.over[id]!.home : undefined) ?? fixedHome(e).home
  return home.district ? { district: home.district, ...(home.block !== undefined ? { block: home.block } : {}) } : null
}

/** 固定 NPC 內容那一筆的出沒表（整理過）：照內容那一筆的身分快取，唯讀。 */
const HAUNTS_BY_ENTRY = new WeakMap<object, Haunt[]>()
function fixedHaunts(e: NpcEntry): Haunt[] {
  let h = HAUNTS_BY_ENTRY.get(e)
  if (!h) {
    h = Array.isArray(e.haunts) ? e.haunts.filter(isRecord).map((x) => normalizeHaunt(x)) : []
    HAUNTS_BY_ENTRY.set(e, h)
  }
  return h
}

/**
 * 一個人的出沒表（唯讀，不要改它）：等於 npcOf(...)?.haunts，但不複製整個人。
 * 生成的讀存檔；固定的讀內容那一筆（整理過、有快取），存檔裡的變動（over）寫了 haunts 就蓋掉；查不到回傳 undefined。
 */
function hauntsOf(k: Pick<Kernel, 'content'>, state: Pick<GameState, 'ext'>, id: string): readonly Haunt[] | undefined {
  const s = readNpcs(state)
  if (own(s.gen, id)) return s.gen[id]!.haunts
  const e = k.content.get<NpcEntry>(NPC_KIND, id)
  if (!e) return undefined
  const over = own(s.over, id) ? s.over[id]!.haunts : undefined
  return over !== undefined ? over : fixedHaunts(e)
}

/** 站的那一間設施的種類（location.facility 是標記 id，種類查街區的 facilities；沒有 block 的內容就查不到）。 */
function facilityTypeAt(k: Cx, loc: GameState['location']): string | undefined {
  if (!loc.block || !loc.facility) return undefined
  const b = k.content.get('block', loc.block)
  const f = isRecord(b?.facilities) ? (b.facilities as Record<string, unknown>)[loc.facility] : undefined
  return isRecord(f) && isText(f.type) ? f.type : undefined
}

/** 出沒表的一筆對不對得上這個位置：區要一樣；寫了街區要一樣；寫了設施要站在那一間（標記或種類）；沒寫設施的要在街上（不在設施裡）。 */
export function hauntMatches(k: Cx, h: Haunt, loc: GameState['location']): boolean {
  if (!loc.district || h.district !== loc.district) return false
  if (h.block !== undefined && h.block !== loc.block) return false
  if (h.facility !== undefined) return loc.facility !== undefined && (h.facility === loc.facility || h.facility === facilityTypeAt(k, loc))
  return loc.facility === undefined
}

// ---- 只寫區的出沒：挑一塊街區（dev/adr/0023 P2；NPC_SYSTEM 5.2 節）----

/**
 * 從一串街區 id 挑一塊：每一塊算 hash32(seed, ...key, id) 取最小，同值取 id 字典序小的（和核心的 pickCell 同一個算法，只是對象是街區）。
 * 加減一塊街區只影響原本選在那一塊與新選上那一塊的人。沒有候選回 undefined。
 */
export function pickBlock(seed: number, key: ReadonlyArray<string | number>, ids: readonly string[]): string | undefined {
  let best: string | undefined
  let bestHash = 0
  for (const id of ids) {
    const h = hash32(seed, ...key, id)
    if (best === undefined || h < bestHash || (h === bestHash && id < best)) {
      best = id
      bestHash = h
    }
  }
  return best
}

/**
 * 出沒表的一筆（只寫區、沒寫街區）可以落在哪幾塊街區：內容 block 裡 district 是那一區的（含 kind bridge）；
 * 寫了設施的，只算 facilities 有那個標記或那個種類的街區。
 */
export function hauntBlocks(k: Cx, h: Haunt): string[] {
  if (!k.content.hasKind('block')) return []
  return k.content.list<ContentEntry & { district?: unknown; facilities?: unknown }>('block')
    .filter((b) => b.district === h.district && (h.facility === undefined || (isRecord(b.facilities) && Object.entries(b.facilities).some(([mark, f]) => mark === h.facility || (isRecord(f) && f.type === h.facility)))))
    .map((b) => b.id)
}

/**
 * 把出沒表的一筆解析成一塊街區（寫了街區就是它；只寫區的用 ['npcs/block', id, 日子, 時段] 對那一區的每一塊街區挑一塊）。
 * 同一個時段永遠是同一塊，所以同一刻只在一塊街區。那一區沒有街區的內容時 block 留空（呼叫的人當成「不知道在哪一塊」）。
 * 回傳新的一筆（不改輸入）。
 */
export function resolveHaunt(k: Pick<Kernel, 'content' | 'timeRules'>, state: Pick<GameState, 'time' | 'rng'>, id: string, h: Haunt): Haunt {
  const r = h.block !== undefined ? h : ((block) => (block === undefined ? h : { ...h, block }))(pickBlock(state.rng.seed, ['npcs/block', id, segmentDayOf(state.time, k.timeRules), segmentOf(state.time, k.timeRules)], hauntBlocks(k, h)))
  return streetIfClosed(k, state, r)
}

/**
 * 出沒排在一間現在沒開的設施（例：燈中午在居酒屋，居酒屋 19:00 才開）：玩家進不去、找不到人，改成站在那一塊的街上（使用者 2026-12-21，r47）。
 * 只看寫了設施標記的那一筆（F1 這種；寫設施種類的照舊）；顧店（post: host）的照舊在店裡。回傳新的一筆（不改輸入）。
 */
function streetIfClosed(k: Pick<Kernel, 'content' | 'timeRules'>, state: Pick<GameState, 'time'>, h: Haunt): Haunt {
  if (h.facility === undefined || h.block === undefined || h.post === 'host' || !k.content.hasKind('block')) return h
  const b = k.content.get<ContentEntry & { facilities?: unknown }>('block', h.block)
  const f = b && isRecord(b.facilities) ? b.facilities[h.facility] : undefined
  if (!isRecord(f) || closedHoursNow(k, state as GameState, f) === null) return h
  const { facility: _closed, ...street } = h
  return street
}

/**
 * 他現在這個時段大概在哪：{ 區, 街區, 設施? }（只寫區的解析成一塊街區；不在任何地方、或解析不出街區是 null）。給關係頁的「今天大概在哪」。
 * 不算城裡的人（inCity：被名單事件移出名單的人、死了的，生成的與固定的一樣；使用者 2026-12-09）回傳 null，不再照出沒表報位置。
 */
export function whereNow(k: Pick<Kernel, 'content' | 'timeRules'>, state: GameState, id: string): { district: string; block: string; facility?: string } | null {
  return inCity(k, state, id) ? placeOf(k, state, id) : null
}

/** whereNow 不查城裡的人（呼叫的人已經從 cityIds 挑出來的，例：ridersOf）。 */
export function placeOf(k: Pick<Kernel, 'content' | 'timeRules'>, state: GameState, id: string): { district: string; block: string; facility?: string } | null {
  const h = whereIs(k, state, id)
  if (!h) return null
  const r = resolveHaunt(k, state, id, h)
  return r.block === undefined ? null : { district: r.district, block: r.block, ...(r.facility !== undefined ? { facility: r.facility } : {}) }
}

/**
 * 現在這個位置（區、街區、設施）、時段與星期對得上出沒表的人（不在格子圖上時的退路，dev/adr/0023 P7）：
 * 只寫區的出沒照 resolveHaunt 解析成一塊街區（站在某一塊街區時才解析；沒有街區時照舊整區都算）。城裡的人照 cityIds 的順序。
 */
export function hauntHere(k: Pick<Kernel, 'content' | 'timeRules'>, state: GameState): Npc[] {
  const out: Npc[] = []
  for (const id of cityIds(k, state)) {
    const h = whereIs(k, state, id)
    if (h && hauntMatches(k, state.location.block !== undefined ? resolveHaunt(k, state, id, h) : h, state.location)) out.push(npcOf(k, state, id)!)
  }
  return out
}

/**
 * 現在在主角這一處的人（Npc[]）：
 * - 在格子圖上（gridHere 不是 null）：核心 gridPeople 裡 npcOf 找得到的人，照 gridPeople 的順序（街上的人、家裡的訪客、車上的乘客都算；站得遠的也算：同一處）。
 * - 不在格子圖上（委託收尾之後、少數過場）：照出沒表比 state.location（hauntHere）。
 */
export function npcsHere(k: Pick<Kernel, 'content' | 'timeRules'> & GridKernel, state: GameState): Npc[] {
  if (gridHere(k, state) === null) return hauntHere(k, state)
  const out: Npc[] = []
  for (const p of gridPeople(k, state)) {
    const n = npcOf(k, state, p.id)
    if (n) out.push(n)
  }
  return out
}
