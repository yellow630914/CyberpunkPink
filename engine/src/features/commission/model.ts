// L6 功能 commission 的資料與純函式：副本的格式與檢查、規則（數字）、狀態的形狀、連動的效果。不碰登錄表（登記在 index.ts）。
// 規格：COMMISSIONS 2.3、第 3～5 節、6.2 節、第 11 節；SITES 12.5 節（DC 基準）；dev/adr/0016 第一、二、五、六節與 G2、G9、G12；dev/work/M2-commission-run.md。
//
// 這個功能不 import 別的功能：警戒只經由量表 alert（meterOf）、敵人只經由單位來源 enemy_pick 的 UnitRef、探索只經由地圖實例的 ext。
// 內海面（M3-commission-net）：整趟的追蹤度是 Run.trace（副本帶著；每個內海階段開始時交給 face.net，做完收回來）。
// 輿論面（M5-commission-opinion）：副本的 opinion_setup 加上這一面的 rounds、opponent、分支的 open 交給 face.opinion；每一場的結果記在 Run.opinion。

import type { CheckRoll, ContentEntry, GameState, GameTime, Kernel, OpinionOpenRow, Origin, RollPart } from '../../core'
import { UNIT_RANKS, clone, isId, isRecord, isSafeInt, opinionOpenProblems } from '../../core'

export const OWNER = 'commission'
/** state.ext 的鍵 */
export const EXT = 'commission'
/** 內容種類：一件具體的副本 */
export const KIND = 'commission'
/** 內容種類：規則的數字（id: default 蓋掉內建的預設） */
export const RULE_KIND = 'commission_rule'
/** 活動的種類 */
export const ACTIVITY = 'commission'
/** state.ext 的鍵：失敗的記號（委託失敗回到入口之後留著的那一點；見 close.ts） */
export const FAILED_EXT = 'commission_failed'

export const FACES = ['meat', 'net', 'opinion'] as const
export type Face = (typeof FACES)[number]
export const FACE_NAME: Record<Face, string> = { meat: '現實', net: '內海', opinion: '輿論' }
/** 別的面的玩法：有人登記這種活動才選得了（M3、M5） */
export const FACE_ACTIVITY: Record<Exclude<Face, 'meat'>, string> = { net: 'face.net', opinion: 'face.opinion' }

/** 規模 → 階段數（COMMISSIONS 2.3 節） */
export const SCALE_STAGES: Record<string, number> = { small: 3, medium: 4, large: 5 }
export const BRANCH_KINDS = ['assault', 'stealth', 'talk', 'linked', 'scouted'] as const
export type BranchKind = (typeof BRANCH_KINDS)[number]
/** 輿論面的分支種類：沒有潛行（dev/adr/0020 第六節） */
export const OPINION_BRANCH_KINDS: readonly BranchKind[] = ['assault', 'talk', 'linked', 'scouted']
/** 輿論戰的結果連動（保留的鍵）：副本的 links 有寫才給；from_links 也可以指到它們（COMMISSION_TEMPLATES「opinion_setup 的骨架」） */
export const OPINION_LINKS = ['op_major', 'op_minor', 'op_lost'] as const
export const OPINION_OUTCOMES = ['major', 'minor', 'draw', 'lost'] as const
/**
 * 連動的種類：skip（代勞）、ease（減壓）、open（開路：目標階段多一條借助它的分支）、trouble（麻煩：不利的結果連動，例 op_lost；執行時和 ease 一樣只套 effect，不開分支；
 * M7-engine-followups-4，import-plan S3）。
 */
export const LINK_TYPES = ['skip', 'ease', 'open', 'trouble'] as const
export const GOAL_KINDS = ['fight', 'reach', 'take', 'check', 'scene'] as const
/** 內海面的資料（M3-commission-net）：層、蕾絲的顏色、目標的種類 */
export const NET_LAYERS = ['guest', 'staff', 'control', 'core'] as const
export const NET_LACES = ['white', 'pink', 'black'] as const
export const NET_OBJECTIVES = ['download', 'seize', 'find', 'defeat', 'plant', 'extract'] as const
/** 給內海階段的連動效果的旗標（真假） */
const NET_FLAGS = ['trace_half', 'lace_down', 'gate_open', 'near_core'] as const
export type GoalKind = (typeof GOAL_KINDS)[number]
export type Rank = (typeof UNIT_RANKS)[number]

const ROMAN: Record<string, number> = { I: 1, II: 2, III: 3, IV: 4, V: 5 }

// ---- 資料的格式 ----

export type Need = { basic: string; level: number } | { link: string } | { scouted: string } | { cash: number }

export interface BranchDef {
  id: string
  kind: BranchKind
  name?: string
  /** 入口的標記（現實面）：從哪裡進這一段 */
  entry?: string
  need?: Need
  /** 輿論面：這條分支的開場加減（交給 face.opinion 的 setup.open） */
  open?: OpenSpec
}

/** 輿論戰的開場加減（聲量、風向、多佔的格子） */
export interface OpenSpec {
  voice?: number
  wind?: number
  cells?: string[]
}

/** DATA 9.1 的 opinion_setup：副本整件寫一份；每個輿論面可以用自己的 rounds、opponent 蓋上去。from_flags、cells_by_flag、opponent.named、topic.category 只收格式、原樣帶過去。 */
export interface OpinionSetupDef {
  topic: string | Record<string, unknown>
  opponent: string | (Record<string, unknown> & { id?: string; strength?: number; named?: string })
  base?: OpenSpec
  /** 拿到那個連動才算的一列（格式見核心 opinionOpenProblems；M7-engine-C）。stage：只在那個階段的輿論面算（事件效果 commission_link 給的帶它） */
  from_links?: Array<OpinionOpenRow & { link: string; stage?: number }>
  rounds?: number
  [extra: string]: unknown
}

export type GoalDef =
  | { kind: 'fight' }
  | { kind: 'reach' | 'take'; at: string }
  | { kind: 'check'; at: string; basic: string }
  /** at：場景要走到哪個標記才開（0ew-3，暫定）；沒寫是這張圖頁第一個 T */
  | { kind: 'scene'; with: string; goal: string; nature?: string; at?: string; alt?: SceneAlt }

/** 不走成人場景的那一條（v0.1.7 決定 7）：站在同一個 ★ 上擲 basic 對寫定的 dc，過了等於場景達成目的（結算一樣），沒過和動手的檢定一樣可以再試。name 是按鈕上的字，沒寫用基本功的名字。 */
export interface SceneAlt { basic: string; dc: number; name?: string }

export interface FaceDef {
  /** 現實面：地圖（內容種類 special_map）與其中的哪一張圖 */
  map?: string
  sheet?: string
  branches: BranchDef[]
  /** 遭遇：位階的組合 */
  encounter?: Rank[]
  /**
   * 遭遇裡指定的人（v0.1.8 G2；選填）：敵人的 id，照順序對 encounter 的前幾位（第一個 id 就是第一位）；後面沒寫到的、和整個沒寫的，照舊用位階抽。
   * 縮減從尾巴砍，所以要保住的人排最前面。查不到、進不了那個戰場的照位階抽（guards.ts 的 namedRef）。現實與內海面都讀。
   */
  encounter_who?: string[]
  /** 遭遇放在哪個保全崗（G 標記的 id）；沒寫是版面上第一個 G */
  post?: string
  /** 現實面：這一組守衛的名字與一句交代（0ew，DATA 9.5 節；選填，沒寫用「<目標勢力的名字>的人」與「<名字>派來看守這裡的人。」） */
  encounter_name?: string
  encounter_why?: string
  goal?: GoalDef
  /** 做完給哪個連動（links 的鍵）；輿論面：小勝以上才給 */
  gives?: string
  // ---- 輿論面（face.opinion；dev/adr/0020 第六節） ----
  /** 輿論面：回合數（蓋掉 opinion_setup 與議題自己寫的） */
  rounds?: number
  /** 輿論面：對手（蓋掉 opinion_setup.opponent 的欄位） */
  opponent?: string | Record<string, unknown>
  /** 這個階段留下的紀錄的類型與涉及的人（里程碑那一拍的 data.record；格式是 media 的 RecordHint） */
  record?: Record<string, unknown>
  // ---- 內海面（face.net；資料原樣交給那一段，見 dev/adr/0018 第九節） ----
  /** 內海：這一段打哪一層（guest、staff、control、core） */
  layer?: string
  /** 內海：蕾絲的顏色 */
  lace?: string
  facility?: string
  /** 內海：這一段的目標；沒寫是通過這一層的閘門 */
  objective?: { kind: string; turns?: number }
  /** 內海：這一層的控制節點對到現實的哪幾個控制區（接管了才算數） */
  controls?: string[]
  /** 隔離區：沒拿到這個連動時這一面列著但選不了 */
  locked_by?: string
  [extra: string]: unknown
}

export interface StageDef {
  name?: string
  /** 這一段的一句說明（AI 寫的，接案時由中間人抄進來；沒有就沒有；commissionView().brief 用它，0ew-3） */
  line?: string
  faces: Partial<Record<Face, FaceDef>>
}

export interface LinkEffect {
  /** 對哪個階段生效（1 起算）；沒寫是拿到它的下一個階段 */
  stage?: number
  /** 遭遇少一半（無條件進位留下） */
  encounter_half?: boolean
  /** 遭遇少幾個（至少留一個） */
  foes_minus?: number
  /** 不必探索：直接站到遭遇點 */
  skip_explore?: boolean
  /** 這一段警戒不漲：做完時警戒回到這一段開始的樣子 */
  alert_frozen?: boolean
  /** 這一段開始時警戒加減多少（負的是降低） */
  alert_start?: number
  // ---- 給內海階段的（M3-commission-net；副本算好放進 face.net 的 setup.fx） ----
  /** 追蹤度的起始值加減（−100～100） */
  trace_start?: number
  /** 這一段追蹤度的上升減半 */
  trace_half?: boolean
  /** 蕾絲降一級 */
  lace_down?: boolean
  /** 閘門不用破解 */
  gate_open?: boolean
  /** 從目標附近進來 */
  near_core?: boolean
  // ---- 給現實階段的 ----
  /** 開這一段地圖時，把這幾個控制區（"<圖的 id>:<區塊>"），或這張地圖全部的控制區（true）寫進 ext.controlled */
  controls?: true | string[]
}

export interface LinkDef {
  type: (typeof LINK_TYPES)[number]
  name: string
  effect?: LinkEffect
  /** 大勝才給（M7-engine-followups-4，import-plan S3）：輿論面的 gives 是它時，小勝不給（照平手） */
  major_only?: true
}

export interface CommissionEntry extends ContentEntry {
  /** 這件委託唯一的名字（0f2：接案時 AI 的標題驗過就寫回這裡；沒有就是生成的「類型・地點」） */
  name?: string
  /** 地點名（生成時的地點；畫面要寫地點時讀它，不從名字拆；0ew-3） */
  place?: string
  /** 整件開始時的警戒加減（詞條帶的；生成的委託才有；中間人出發時併進 setup.alert_start） */
  alert_start?: number
  kind: string
  main: Face
  scale: string
  grade: number | string
  target_faction: string
  district: string
  /** 委託人的勢力（俘虜「交出去」的好感要它） */
  employer?: string
  client?: string
  conditions?: string[]
  defeat_event?: string
  /**
   * 預付（只給任務線內嵌的委託，沒有中間人；0ia）：pct 是預設的預付比例（%），flags 是 { 任務線旗標: 比例 }：旗標成立時用它（多個取最大）。
   * 例：押金：{ pct: 30, flags: { fx_lian_terms_good: 40 } }（行規交涉成功四成、失敗照行規三成）。沒寫用三成。
   */
  advance?: { pct: number; flags?: Record<string, number> }
  stages: StageDef[]
  links: Record<string, LinkDef>
  /** 詞條（EVENTS 4.4 節的篩選用） */
  modifiers?: string[]
  /** 輿論戰的設定（DATA 9.1）：有階段開了輿論面就要有 */
  opinion_setup?: OpinionSetupDef
  /** 副本直播的目標（COMMISSIONS 第 11 節；stream_goal 的 id，進副本那一拍帶給直播） */
  stream_goals?: string[]
  /** 這件委託的目標（M7-engine-followups-5 X4）：類型的 scene 寫 with: "target" 時生成；演的時候不在就問 director.cast（targetCast） */
  target?: { id: string; faction?: string }
  /** 這件委託裡的那個人（玩家看得到的字；v0.1.7 決定 14、15）：護送要送的是誰（貨也寫在這裡）、暗殺的目標是誰。目標句、守衛的名字、給 AI 的委託進度會寫它；沒寫照舊 */
  who?: string
  /** 詞條在副本裡生效的部分（M7-engine-followups-5 GP10；生成時定好階段，沒寫 stage 是每個階段） */
  mod_fx?: ModFx[]
}

/** 詞條在一個階段的效果（fixer 生成時寫；格式見 modFxProblems）。 */
export interface ModFx {
  /** 哪個詞條（報告與畫面的 from 記 mod:<id>） */
  id: string
  stage?: number
  foes_minus?: number
  extra_encounter?: { ranks: Rank[]; faction?: string }
  reinforce?: { faction?: string; count?: number }
  alert_start?: number
  alert_rise?: number
  trace_start?: number
  trace_rise?: number
  checks?: ModCheck[]
  attack?: ModAttack
  /** 輿論戰的開場（M7-engine-C，GQ6 (a)；一列，格式見核心 opinionOpenProblems）：這一段開輿論面時交給 face.opinion 的 setup.opinion.mods */
  opinion?: OpinionOpenRow
}
export interface ModCheck { skills?: string[]; face?: Face; tier?: number; bonus?: number }
export interface ModAttack { bonus: number; range_min?: number; range_max?: number }
export const MOD_FX_KEYS = ['id', 'stage', 'foes_minus', 'extra_encounter', 'reinforce', 'alert_start', 'alert_rise', 'trace_start', 'trace_rise', 'checks', 'attack', 'opinion'] as const
/** 檢定每高一檔 DC 加幾（DC 的階梯一檔 3） */
export const CHECK_TIER_DC = 3

const intIn = (v: unknown, lo: number, hi: number): boolean => isSafeInt(v) && v >= lo && v <= hi
const isRankList = (v: unknown): boolean => Array.isArray(v) && v.length >= 1 && v.length <= 4 && v.every((r) => (UNIT_RANKS as readonly unknown[]).includes(r))

/** mod_fx 的格式（M7-engine-followups-5 GP10；和 fixer 的詞條同一套範圍）。 */
export function modFxProblems(v: unknown, stagesWanted?: number): string[] {
  if (!Array.isArray(v)) return ['mod_fx 要是 [{ id, stage?, …詞條的效果 }]']
  const p: string[] = []
  v.forEach((x: unknown, i: number) => {
    const at = `mod_fx[${i}]`
    if (!isRecord(x)) return void p.push(`${at} 要是 { id, stage?, …詞條的效果 }`)
    for (const key of Object.keys(x)) if (!(MOD_FX_KEYS as readonly string[]).includes(key)) p.push(`${at}.${key} 不是可以用的鍵（${MOD_FX_KEYS.join('、')}）`)
    if (!isText(x.id)) p.push(`${at}.id 要是詞條的 id`)
    if (x.stage !== undefined && !(intIn(x.stage, 1, 99) && (stagesWanted === undefined || (x.stage as number) <= stagesWanted))) p.push(`${at}.stage 要是 1～${stagesWanted ?? '階段數'} 的整數`)
    if (x.foes_minus !== undefined && !intIn(x.foes_minus, 1, 4)) p.push(`${at}.foes_minus 要是 1～4 的整數`)
    if (x.extra_encounter !== undefined && !(isRecord(x.extra_encounter) && isRankList(x.extra_encounter.ranks) && (x.extra_encounter.faction === undefined || isText(x.extra_encounter.faction)))) p.push(`${at}.extra_encounter 要是 { ranks: 位階的陣列（1～4 個）, faction? }`)
    // reinforce、checks 的一筆「至少寫一個」和 fixer 的詞條同一條（M7-red-sweep：欄位表寫了 requiredWhen，這裡跟著擋空的）
    if (x.reinforce !== undefined && !(isRecord(x.reinforce) && (x.reinforce.faction !== undefined || x.reinforce.count !== undefined) && (x.reinforce.faction === undefined || isText(x.reinforce.faction)) && (x.reinforce.count === undefined || intIn(x.reinforce.count, 0, 4)))) p.push(`${at}.reinforce 要是 { faction?, count?: 0～4 }（至少寫一個）`)
    if (x.alert_start !== undefined && !intIn(x.alert_start, -100, 100)) p.push(`${at}.alert_start 要是 −100～100 的整數`)
    if (x.alert_rise !== undefined && !intIn(x.alert_rise, -20, 20)) p.push(`${at}.alert_rise 要是 −20～20 的整數`)
    if (x.trace_start !== undefined && !intIn(x.trace_start, -100, 100)) p.push(`${at}.trace_start 要是 −100～100 的整數`)
    if (x.trace_rise !== undefined && !intIn(x.trace_rise, -10, 10)) p.push(`${at}.trace_rise 要是 −10～10 的整數`)
    if (x.checks !== undefined && !(Array.isArray(x.checks) && x.checks.length > 0 && x.checks.every((c) => isRecord(c)
      && (c.skills === undefined || (isTextList(c.skills) && c.skills.length > 0)) && (c.face === undefined || (FACES as readonly unknown[]).includes(c.face))
      && (c.tier !== undefined || c.bonus !== undefined)
      && (c.tier === undefined || intIn(c.tier, -2, 2)) && (c.bonus === undefined || intIn(c.bonus, -5, 5))))) p.push(`${at}.checks 要是 [{ skills?, face?, tier?: −2～2, bonus?: −5～5 }]（tier 與 bonus 至少寫一個）`)
    if (x.attack !== undefined && !(isRecord(x.attack) && intIn(x.attack.bonus, -5, 5) && (x.attack.range_min === undefined || intIn(x.attack.range_min, 1, 99)) && (x.attack.range_max === undefined || intIn(x.attack.range_max, 1, 99)))) p.push(`${at}.attack 要是 { bonus: −5～5, range_min?, range_max? }`)
    if (x.opinion !== undefined) p.push(...opinionOpenProblems(x.opinion, `${at}.opinion`))
  })
  return p
}

// ---- 規則 ----

/** 委託的餘波的一條（DOWNTIME 6.1 節「委託的餘波」；M7-district-aftermath）：做完時對上的話，委託的那一區加區域狀態 state */
export interface AftermathRule {
  /** 區域狀態的 id（district_state；資料沒有那一種就略過） */
  state: string
  /** 路線裡有任何一段走了這幾面之一才算；沒寫不限 */
  faces?: Array<'meat' | 'net' | 'opinion'>
  /** 目標勢力的類別（faction.class）在這幾個之內才算；沒寫不限（有寫而沒有目標勢力不算） */
  target_class?: string[]
  /** 持續幾天；沒寫照那種狀態自己的 days */
  days?: number
}

export const AFTERMATH_CLASSES = ['corp', 'street', 'public'] as const

export interface CommissionRules {
  /** 每個階段在城裡算幾分鐘（COMMISSIONS 6.2 節、G2：120） */
  stage_minutes: number
  /** 潛行或交涉沒過，警戒加多少（COMMISSIONS 2.3 節的流程：+10） */
  stealth_fail_alert: number
  /** 動手的檢定沒過，警戒加多少（設計書沒寫；比照撬鎖失敗 +5） */
  check_fail_alert: number
  /** 身上有竊聽花（惡意韌體；條件 malware_leak 成立）：副本的警戒起始值加這麼多（CYBERWARE 第 5 節只寫「委託的警戒起始值上升」，沒有數字；暫定 10） */
  leak_alert: number
  /** DC 基準 = dc_base ＋ 等級 × dc_per_grade（SITES 12.5 節：10、2） */
  dc_base: number
  dc_per_grade: number
  /** 增援幾個雜兵（工單：2） */
  reinforce_count: number
  /** 警戒到這麼多，最後一個階段的遭遇升 hard_grade_up 級（G9：100、1；最高 V） */
  hard_alert: number
  hard_grade_up: number
  /** 警戒漲到這麼多，導演多擲一次副本內事件（EVENTS 3.1 節：壓力條跨過 60）；一個階段只算一次 */
  pressure_at: number
  /** 輔助面的結算（COMMISSIONS 6.4 節）：失敗的壓力加多少（輿論面沒有壓力條，不加；6.4 節：+10） */
  aux_pressure: number
  /** 出事之後那一面撤幾個階段（6.4 節「撤一個階段」：1） */
  aux_rest: number
  /** 出事的人受傷幾天（工單：3） */
  aux_injured_days: number
  /** 每一面看哪幾項基本功（工單：現實槍械、格鬥、隱匿、運動；內海介面；輿論表演、交涉） */
  aux_skills: Record<'meat' | 'net' | 'opinion', string[]>
  /** 分量修正（6.4 節：強 +4、中 +2、弱 0；路數在那個戰場沒有效果（none）當弱） */
  aux_bonus: { strong: number; mid: number; weak: number; none: number }
  /** 歷練點（COMMISSIONS 2.3 節的表、CORE_RULES 7.1 節）：小 20、中 35、大 60；不看評價，另乘存檔規則的歷練倍率 */
  xp_small: number
  xp_medium: number
  xp_large: number
  /** 路線的後果（COMMISSIONS 第 8 節、FACTIONS 6.2 節：+5～15）：有階段走了現實，目標勢力的敵對值 +5，每個強攻的階段再 +3，最多 +15 */
  hostility_base: number
  hostility_per_assault: number
  hostility_max: number
  /** 評價（G16）：從 B 起算；拿到幾個連動以上 +1、警戒最後在幾以上 −1、到過幾 −1；每個潛行或交涉成功的階段 +1 */
  rating_links: number
  rating_alert: number
  rating_peak: number
  /** 委託的餘波（DOWNTIME 6.1 節、COMMISSIONS 第 8 節）：做完時照路線與目標勢力，在委託的那一區加區域狀態；依序看每一條 */
  aftermath: AftermathRule[]
  /** 任務線內嵌的委託（沒有中間人）的報酬公式（0ia、0i8：從 pay.ts 的常數搬進資料） */
  quest_pay: QuestPayRules
}

/**
 * 附帶條件給玩家看的名字（委託的 conditions 寫的是代號；名字在資料 commission_rule/default 的 condition_names，照 COMMISSION_TEMPLATES 的「附帶條件」表）。
 * 自己寫字的條件原樣；沒有名字的代號（例：任務自己認的旗標）不露出來。
 */
export function conditionNames(k: Pick<Kernel, 'content'>, list: readonly string[]): string[] {
  const raw = k.content.get<ContentEntry & { condition_names?: unknown }>(RULE_KIND, 'default')?.condition_names
  const names = isRecord(raw) ? raw : {}
  return list.map((c) => (Object.hasOwn(names, c) && typeof names[c] === 'string' ? names[c] : /^[a-z0-9_]+$/.test(c) ? '' : c)).filter((c) => c !== '')
}

/** 任務線內嵌的委託的報酬：報酬 = base[等級] × scale[規模] × type[類型]（四捨五入到十位）；預付 advance_pct %；評價照 rating_bonus 加減尾款（COMMISSIONS 2.3 節）；評價照 rating_rep 加減街頭信譽（0ig；沒有中間人，不走 fixer 的 rep_same 那一套） */
export interface QuestPayRules {
  base: Record<string, number>
  scale: Record<string, number>
  type: Record<string, number>
  advance_pct: number
  rating_bonus: Record<'S' | 'A' | 'B' | 'C', number>
  /** 做完時依評價給的街頭信譽（整數；預設 S +1、其他 0；0ig，使用者 2026-12-11） */
  rating_rep: Record<'S' | 'A' | 'B' | 'C', number>
}

/**
 * 內海的數字（M3-commission-net）。和 CommissionRules 分開放：資料 commission_rule/default 寫了才蓋掉，沒寫照這裡的預設
 * （資料檔補上這幾個欄位是 M3-data-rules 的事；補上之前資料與 DEFAULT_COMMISSION_RULES 一一對得上）。
 */
export interface NetRules {
  /** 整趟的追蹤度到 net_alert_at（N14：60），委託的警戒 +net_alert（10），只加一次 */
  net_alert: number
  net_alert_at: number
  /** 路線的後果（N34）：做完時每 net_hostility_step（20）點追蹤度目標勢力的敵對值 +1（進位），最多 net_hostility_max（5）；被定位另外 +net_located_hostility（5） */
  net_hostility_step: number
  net_hostility_max: number
  net_located_hostility: number
  /** 管網路的勢力（勢力的資料匯入前是空的）：走了內海的路線各 +net_watcher_hostility（2） */
  net_watchers: string[]
  net_watcher_hostility: number
  /** 評價：內海的追蹤度到過這麼多再 −1（和現實的警戒到過 rating_peak 同一項；最後在 rating_alert 以上的那一項兩邊共用） */
  rating_trace_peak: number
}

export const DEFAULT_NET_RULES: NetRules = {
  net_alert: 10, net_alert_at: 60, net_hostility_step: 20, net_hostility_max: 5, net_located_hostility: 5, net_watchers: [], net_watcher_hostility: 2, rating_trace_peak: 90,
}
/**
 * 輿論面的數字（M5-commission-opinion）。和 NetRules 一樣另放一組：資料 commission_rule/default 寫了才蓋掉，沒寫照這裡的預設（資料檔由 M5-data-rules 補）。
 */
export interface OpinionFaceRules {
  /** 輿論階段打輸（不是最後一個階段，V38）：委託的警戒 +op_lost_alert（10）、目標勢力的敵對值 +op_lost_hostility（3） */
  op_lost_alert: number
  op_lost_hostility: number
  /** 輸掉的那一場輿論戰：對手勢力的敵對值 +op_enemy_hostility（3；一個階段一次，不看最後有沒有做完；B071） */
  op_enemy_hostility: number
  /** 收買被接受時委託人的好感（−5）：放進輿論面的開場表（bribe_favor），opinion 的收買讀它扣（B071；沒有委託的輿論戰用 opinion 自己的 bribe.favor） */
  op_bribe_favor: number
  /** 輿論面做完的收穫（COMMISSIONS 第 8 節，B070）：最後一場輿論戰大勝，訂閱 +op_done_major_subs_pct %（現有訂閱的，無條件捨去）、公信力 +op_done_major_cred；小勝同理（minor）。平手與其餘不給 */
  op_done_major_subs_pct: number
  op_done_major_cred: number
  op_done_minor_subs_pct: number
  op_done_minor_cred: number
}

export const DEFAULT_OPINION_RULES: OpinionFaceRules = {
  op_lost_alert: 10, op_lost_hostility: 3, op_enemy_hostility: 3, op_bribe_favor: 5, op_done_major_subs_pct: 3, op_done_major_cred: 2, op_done_minor_subs_pct: 1, op_done_minor_cred: 1,
}
const OPINION_RULE_FIELDS: Array<[keyof OpinionFaceRules, number, number]> = [
  ['op_lost_alert', 0, 100], ['op_lost_hostility', 0, 100], ['op_enemy_hostility', 0, 100], ['op_bribe_favor', 0, 100],
  ['op_done_major_subs_pct', 0, 100], ['op_done_major_cred', 0, 100], ['op_done_minor_subs_pct', 0, 100], ['op_done_minor_cred', 0, 100],
]
type NetNumeric = Exclude<keyof NetRules, 'net_watchers'>
const NET_RULE_FIELDS: Array<[NetNumeric, number, number]> = [
  ['net_alert', 0, 100], ['net_alert_at', 1, 100], ['net_hostility_step', 1, 100], ['net_hostility_max', 0, 100], ['net_located_hostility', 0, 100], ['net_watcher_hostility', 0, 100], ['rating_trace_peak', 1, 100],
]

export const DEFAULT_COMMISSION_RULES: CommissionRules = {
  stage_minutes: 120, stealth_fail_alert: 10, leak_alert: 10, check_fail_alert: 5, dc_base: 10, dc_per_grade: 2, reinforce_count: 2, hard_alert: 100, hard_grade_up: 1, pressure_at: 60,
  aux_pressure: 10, aux_rest: 1, aux_injured_days: 3,
  xp_small: 20, xp_medium: 35, xp_large: 60, hostility_base: 5, hostility_per_assault: 3, hostility_max: 15, rating_links: 3, rating_alert: 60, rating_peak: 100,
  aux_skills: { meat: ['firearms', 'brawl', 'stealth', 'athletics'], net: ['interface'], opinion: ['perform', 'negotiate'] },
  aux_bonus: { strong: 4, mid: 2, weak: 0, none: 0 },
  // 暫定：COMMISSIONS 第 8 節「有階段走了現實：目擊者、監視畫面」＋ DOWNTIME 6.1 節的例子（在舊港殺了胭脂堂的人 → 舊港「火拼」）
  aftermath: [{ state: 'gang_war', faces: ['meat'], target_class: ['street'] }],
  quest_pay: {
    base: { 1: 400, 2: 1200, 3: 4000, 4: 13000, 5: 40000 },
    scale: { small: 0.6, medium: 1, large: 1.8 },
    type: {
      ct_type_assassinate: 1.2, ct_type_sabotage: 1.0, ct_type_seize: 1.0, ct_type_poach: 1.1, ct_type_escort: 0.9, ct_type_rescue: 0.9, ct_type_collect: 0.8,
      ct_type_honeypot: 1.0, ct_type_entertain: 0.8, ct_type_hunt_drowned: 1.1, ct_type_steal_data: 1.0, ct_type_erase: 1.0, ct_type_tamper: 1.1, ct_type_mind: 1.2,
      ct_type_salvage: 0.7, ct_type_smear: 1.0, ct_type_expose: 0.8, ct_type_firefight: 1.1, ct_type_promote: 0.9,
    },
    advance_pct: 30,
    rating_bonus: { S: 0, A: 0, B: 0, C: 0 }, // 使用者 2026-12-11：任務線委託的報酬不看評價
    rating_rep: { S: 1, A: 0, B: 0, C: 0 }, // 使用者 2026-12-11（0ig）：評價 S 給一點街頭信譽，其餘不加不減
  },
}

type NumericRule = 'stage_minutes' | 'stealth_fail_alert' | 'leak_alert' | 'check_fail_alert' | 'dc_base' | 'dc_per_grade' | 'reinforce_count' | 'hard_alert' | 'hard_grade_up' | 'pressure_at' | 'aux_pressure' | 'aux_rest' | 'aux_injured_days'
  | 'xp_small' | 'xp_medium' | 'xp_large' | 'hostility_base' | 'hostility_per_assault' | 'hostility_max' | 'rating_links' | 'rating_alert' | 'rating_peak'
const RULE_FIELDS: Array<[NumericRule, number, number]> = [
  ['stage_minutes', 0, 100000], ['stealth_fail_alert', 0, 100], ['leak_alert', 0, 100], ['check_fail_alert', 0, 100], ['dc_base', 0, 40], ['dc_per_grade', 0, 10],
  ['reinforce_count', 0, 8], ['hard_alert', 1, 100], ['hard_grade_up', 0, 4], ['pressure_at', 1, 100], ['aux_pressure', 0, 100], ['aux_rest', 0, 3], ['aux_injured_days', 0, 30],
  ['xp_small', 0, 1000], ['xp_medium', 0, 1000], ['xp_large', 0, 1000], ['hostility_base', 0, 100], ['hostility_per_assault', 0, 100], ['hostility_max', 0, 100],
  ['rating_links', 1, 20], ['rating_alert', 1, 100], ['rating_peak', 1, 100],
]
const AUX_FACES = ['meat', 'net', 'opinion'] as const
const AUX_BONUS_KEYS = ['strong', 'mid', 'weak', 'none'] as const

/** 餘波一條的格式問題；訊息都以 `aftermath ` 開頭（commissionRules 用第一個空格前的字判斷哪一欄壞了） */
function aftermathProblems(a: unknown, no: number): string[] {
  const at = `aftermath 第 ${no} 條`
  if (!isRecord(a)) return [`${at}要是物件`]
  const p: string[] = []
  if (!isId(a.state)) p.push(`${at}的 state 要是區域狀態的 id`)
  if (a.faces !== undefined && !(Array.isArray(a.faces) && a.faces.length > 0 && a.faces.every((f) => (AUX_FACES as readonly string[]).includes(f as string)))) p.push(`${at}的 faces 只能寫 meat、net、opinion`)
  if (a.target_class !== undefined && !(Array.isArray(a.target_class) && a.target_class.length > 0 && a.target_class.every((c) => (AFTERMATH_CLASSES as readonly string[]).includes(c as string)))) p.push(`${at}的 target_class 只能寫 corp、street、public`)
  if (a.days !== undefined && !(isSafeInt(a.days) && a.days >= 1 && a.days <= 60)) p.push(`${at}的 days 要是 1～60 的整數`)
  return p
}

const QUEST_PAY_MAPS = ['base', 'scale', 'type'] as const
const RATING_KEYS = ['S', 'A', 'B', 'C'] as const
const isNum = (v: unknown, lo: number, hi: number): v is number => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi

/** 任務線委託報酬那一欄的格式問題；訊息都以 `quest_pay ` 開頭 */
function questPayProblems(q: unknown): string[] {
  if (!isRecord(q)) return ['quest_pay 要是物件']
  const p: string[] = []
  for (const key of Object.keys(q)) if (![...QUEST_PAY_MAPS, 'advance_pct', 'rating_bonus', 'rating_rep'].includes(key)) p.push(`quest_pay 的 ${key} 不是認得的欄位`)
  for (const m of QUEST_PAY_MAPS) {
    const v = q[m]
    if (v === undefined) continue
    if (!isRecord(v) || Object.values(v).some((x) => !isNum(x, 0, 1_000_000))) p.push(`quest_pay 的 ${m} 要是 { 名稱: 0～1000000 的數字 }`)
  }
  if (q.advance_pct !== undefined && !(isSafeInt(q.advance_pct) && q.advance_pct >= 0 && q.advance_pct <= 100)) p.push('quest_pay 的 advance_pct 要是 0～100 的整數')
  if (q.rating_bonus !== undefined) {
    const b = q.rating_bonus
    if (!isRecord(b) || Object.keys(b).some((x) => !(RATING_KEYS as readonly string[]).includes(x)) || Object.values(b).some((v) => !isNum(v, -1, 5))) p.push('quest_pay 的 rating_bonus 要是 { S?, A?, B?, C? }，每一項是 −1～5 的數字（加成的比例）')
  }
  if (q.rating_rep !== undefined) {
    const b = q.rating_rep
    if (!isRecord(b) || Object.keys(b).some((x) => !(RATING_KEYS as readonly string[]).includes(x)) || Object.values(b).some((v) => !(isSafeInt(v) && v >= -100 && v <= 100))) p.push('quest_pay 的 rating_rep 要是 { S?, A?, B?, C? }，每一項是 −100～100 的整數（街頭信譽的加減）')
  }
  return p
}

export function ruleProblems(e: Record<string, unknown>): string[] {
  const p: string[] = []
  for (const [key, lo, hi] of [...RULE_FIELDS, ...NET_RULE_FIELDS, ...OPINION_RULE_FIELDS]) if (e[key] !== undefined && !(isSafeInt(e[key]) && e[key] >= lo && e[key] <= hi)) p.push(`${key} 要是 ${lo}～${hi} 的整數`)
  if (e.aux_skills !== undefined) {
    const sk = e.aux_skills
    if (!isRecord(sk) || Object.keys(sk).some((f) => !(AUX_FACES as readonly string[]).includes(f)) || Object.values(sk).some((v) => !isTextList(v) || v.length === 0)) p.push('aux_skills 要是 { meat?, net?, opinion? }，每一面是至少一個基本功 id 的陣列')
  }
  if (e.aux_bonus !== undefined) {
    const b = e.aux_bonus
    if (!isRecord(b) || Object.keys(b).some((x) => !(AUX_BONUS_KEYS as readonly string[]).includes(x)) || Object.values(b).some((v) => !(isSafeInt(v) && v >= 0 && v <= 20))) p.push('aux_bonus 要是 { strong?, mid?, weak?, none? }，每一項是 0～20 的整數')
  }
  if (e.condition_names !== undefined && !(isRecord(e.condition_names) && Object.values(e.condition_names).every((v) => typeof v === 'string' && v.trim() !== ''))) p.push('condition_names 要是 { 代號: 名字 }')
  if (e.net_watchers !== undefined && !isTextList(e.net_watchers)) p.push('net_watchers 要是勢力 id 的陣列')
  if (e.quest_pay !== undefined) p.push(...questPayProblems(e.quest_pay))
  if (e.aftermath !== undefined) {
    if (!Array.isArray(e.aftermath)) p.push('aftermath 要是陣列')
    else e.aftermath.forEach((a, i) => p.push(...aftermathProblems(a, i + 1)))
  }
  return p
}

/** 現在生效的規則：資料 commission_rule/default 蓋掉內建的預設（格式不對的欄位忽略）。 */
export function commissionRules(k: Pick<Kernel, 'content'>): CommissionRules {
  const e = k.content.get<ContentEntry & Record<string, unknown>>(RULE_KIND, 'default')
  const out: CommissionRules = { ...DEFAULT_COMMISSION_RULES }
  if (!e) return out
  const bad = new Set(ruleProblems(e).map((m) => m.split(' ')[0]))
  for (const [key] of RULE_FIELDS) {
    if (e[key] === undefined || bad.has(key)) continue
    out[key] = e[key] as number
  }
  // 輔助面的兩張表：寫了的項目蓋掉預設，沒寫的照預設（格式不對整張忽略）
  out.aux_skills = clone(DEFAULT_COMMISSION_RULES.aux_skills)
  out.aux_bonus = { ...DEFAULT_COMMISSION_RULES.aux_bonus }
  if (e.aux_skills !== undefined && !bad.has('aux_skills')) for (const [f, v] of Object.entries(e.aux_skills as Record<string, string[]>)) out.aux_skills[f as 'meat'] = [...v]
  if (e.aux_bonus !== undefined && !bad.has('aux_bonus')) Object.assign(out.aux_bonus, e.aux_bonus)
  // 任務線委託的報酬：寫了的項目蓋掉預設（格式不對整欄忽略）
  out.quest_pay = clone(DEFAULT_COMMISSION_RULES.quest_pay)
  if (e.quest_pay !== undefined && !bad.has('quest_pay')) {
    const q = e.quest_pay as Partial<QuestPayRules>
    for (const m of QUEST_PAY_MAPS) if (q[m]) Object.assign(out.quest_pay[m], q[m])
    if (q.advance_pct !== undefined) out.quest_pay.advance_pct = q.advance_pct
    if (q.rating_bonus) Object.assign(out.quest_pay.rating_bonus, q.rating_bonus)
    if (q.rating_rep) Object.assign(out.quest_pay.rating_rep, q.rating_rep)
  }
  // 餘波：寫了而且合格就整張換掉，否則用預設
  out.aftermath = clone(DEFAULT_COMMISSION_RULES.aftermath)
  if (e.aftermath !== undefined && !bad.has('aftermath')) out.aftermath = clone(e.aftermath as AftermathRule[])
  return out
}

/** 內海的數字：資料 commission_rule/default 寫了的蓋掉預設（格式不對的欄位忽略）。 */
export function netRules(k: Pick<Kernel, 'content'>): NetRules {
  const e = k.content.get<ContentEntry & Record<string, unknown>>(RULE_KIND, 'default')
  const out: NetRules = { ...DEFAULT_NET_RULES, net_watchers: [] }
  if (!e) return out
  const bad = new Set(ruleProblems(e).map((m) => m.split(' ')[0]))
  for (const [key] of NET_RULE_FIELDS) if (e[key] !== undefined && !bad.has(key)) out[key] = e[key] as number
  if (e.net_watchers !== undefined && !bad.has('net_watchers')) out.net_watchers = [...new Set(e.net_watchers as string[])]
  return out
}

/** 輿論面的數字：資料 commission_rule/default 寫了的蓋掉預設（格式不對的欄位忽略）。 */
export function opinionFaceRules(k: Pick<Kernel, 'content'>): OpinionFaceRules {
  const e = k.content.get<ContentEntry & Record<string, unknown>>(RULE_KIND, 'default')
  const out: OpinionFaceRules = { ...DEFAULT_OPINION_RULES }
  if (!e) return out
  const bad = new Set(ruleProblems(e).map((m) => m.split(' ')[0]))
  for (const [key] of OPINION_RULE_FIELDS) if (e[key] !== undefined && !bad.has(key)) out[key] = e[key] as number
  return out
}

// ---- 小工具 ----

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0
const isTextList = (v: unknown): v is string[] => Array.isArray(v) && v.every(isText)
const isRank = (v: unknown): v is Rank => (UNIT_RANKS as readonly unknown[]).includes(v)
const own = (o: object, key: string): boolean => Object.hasOwn(o, key)

/** 等級（1～5）：寫數字或羅馬數字都收；壞掉的是 undefined。 */
export function gradeOf(v: unknown): number | undefined {
  if (typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= 5) return v
  if (typeof v === 'string' && own(ROMAN, v)) return ROMAN[v]
  return undefined
}

/** DC 基準：10 ＋ 等級 × 2（SITES 12.5 節）。 */
export const dcBaseOf = (rules: CommissionRules, grade: number): number => rules.dc_base + grade * rules.dc_per_grade

/** 這個階段的名字：寫了用寫的，沒寫是「第 N 階段」。 */
export const stageName = (def: CommissionEntry, n: number): string => def.stages[n - 1]?.name ?? `第 ${n} 階段`

/** 分支沒寫名字時的中文名（0hf：押金的路線沒寫 name，選路與日誌露出 assault／stealth／talk）；生成的委託（fixer/gen.ts）用的是同一組字。 */
export const BRANCH_KIND_NAME: Record<BranchKind, string> = { assault: '正面強攻', stealth: '潛進去', talk: '交涉', linked: '借助連動開出來的路', scouted: '踩點才知道的路' }

/** 分支的名字：寫了用寫的，沒寫照種類給中文名（不露 id）。 */
export const branchName = (b: BranchDef): string => (isText(b.name) ? b.name : BRANCH_KIND_NAME[b.kind] ?? b.id)

// ---- 檢查 ----

function needProblems(n: unknown, at: string): string[] {
  if (!isRecord(n)) return [`${at} 要是 { basic, level }、{ link }、{ scouted } 或 { cash }`]
  const keys = Object.keys(n)
  if (keys.length === 0) return [`${at} 要寫 basic（加 level）、link、scouted 或 cash 其中一種`]
  const p: string[] = []
  if (own(n, 'basic')) {
    if (!isText(n.basic)) p.push(`${at}.basic 要是基本功的 id`)
    if (!(isSafeInt(n.level) && n.level >= 1 && n.level <= 6)) p.push(`${at}.level 要是 1～6 的整數`)
    if (keys.some((x) => x !== 'basic' && x !== 'level')) p.push(`${at}：basic 只能跟 level 一起寫`)
  } else if (keys.length !== 1) p.push(`${at} 一次只能寫一種條件（basic、link、scouted、cash）`)
  else if (own(n, 'link')) { if (!isText(n.link)) p.push(`${at}.link 要是連動的 id`) }
  else if (own(n, 'scouted')) { if (!isText(n.scouted)) p.push(`${at}.scouted 要是踩點揭開的鍵`) }
  else if (own(n, 'cash')) { if (!(isSafeInt(n.cash) && n.cash >= 0)) p.push(`${at}.cash 要是 0 以上的整數`) }
  else p.push(`${at} 只能寫 basic（加 level）、link、scouted 或 cash`)
  return p
}

function goalProblems(g: unknown, at: string, face: FaceDef): string[] {
  if (!isRecord(g)) return [`${at} 要是 { kind, ... }`]
  const p: string[] = []
  if (!(GOAL_KINDS as readonly unknown[]).includes(g.kind)) return [`${at}.kind 只能是 ${GOAL_KINDS.join('、')}`]
  if (g.kind === 'fight' && !(Array.isArray(face.encounter) && face.encounter.length > 0)) p.push(`${at}：打倒目標的段落要有遭遇（encounter 至少一個位階）`)
  if (g.kind === 'reach' || g.kind === 'take' || g.kind === 'check') if (!isText(g.at)) p.push(`${at}.at 要是版面上標記的 id`)
  if (g.kind === 'check' && !isText(g.basic)) p.push(`${at}.basic 要是基本功的 id`)
  if (g.kind === 'scene') {
    if (!isText(g.with)) p.push(`${at}.with 要是角色的 id`)
    if (!isText(g.goal)) p.push(`${at}.goal 要是場景的目的（info、please、obey、stall、footage）`)
    if (g.nature !== undefined && !isText(g.nature)) p.push(`${at}.nature 要是場景的性質`)
    if (g.at !== undefined && !isText(g.at)) p.push(`${at}.at 要是版面上標記的 id（走到那裡才開場景）`)
    if (g.alt !== undefined) {
      const a = g.alt
      if (!isRecord(a) || !isText(a.basic) || !(isSafeInt(a.dc) && a.dc >= 1) || (a.name !== undefined && !isText(a.name))) p.push(`${at}.alt 要是 { basic, dc, name? }（basic 是基本功的 id，dc 是 1 以上的整數）`)
    }
  }
  return p
}

/** 輿論戰的開場加減 { voice?, wind?, cells? } 的格式。 */
function openSpecProblems(o: unknown, at: string): string[] {
  if (!isRecord(o)) return [`${at} 要是 { voice?, wind?, cells? }`]
  const p: string[] = []
  for (const key of ['voice', 'wind'] as const) if (o[key] !== undefined && !isSafeInt(o[key])) p.push(`${at}.${key} 要是整數`)
  if (o.cells !== undefined && !isTextList(o.cells)) p.push(`${at}.cells 要是格子 id 的陣列`)
  return p
}

/** 對手：內容的 id，或 { id, strength?, named? }（整筆的要有 actions）；partial 是這一面蓋上去的那一份，欄位都可以不寫（id 沿用 opinion_setup 的）。 */
function opponentProblems(o: unknown, at: string, partial = false): string[] {
  if (isText(o)) return []
  if (!isRecord(o)) return [`${at} 要是對手的 id，或 { id, strength?, named? }`]
  const p: string[] = []
  if (!partial && !isText(o.id) && !Array.isArray(o.actions)) p.push(`${at}.id 要是對手的 id`)
  if (o.strength !== undefined && !(isSafeInt(o.strength) && o.strength >= 1 && o.strength <= 9)) p.push(`${at}.strength 要是 1～9 的整數`)
  if (o.id !== undefined && !isText(o.id)) p.push(`${at}.id 要是對手的 id`)
  if (o.named !== undefined && !isText(o.named)) p.push(`${at}.named 要是文字`)
  return p
}

/**
 * DATA 9.1 的 opinion_setup：topic、opponent 一定要有；from_links 指到的連動要在 links 裡，或是三個保留的鍵（op_major、op_minor、op_lost）。
 * from_links 的一列照核心的格式（M7-engine-C），另收 link 與 stage（1～階段數：只在那個階段的輿論面算）。
 */
function opinionSetupProblems(s: unknown, links: Record<string, unknown>, stages?: number): string[] {
  if (!isRecord(s)) return ['opinion_setup 要是 { topic, opponent, base?, from_links? }']
  const p: string[] = []
  if (!(isText(s.topic) || (isRecord(s.topic) && Object.keys(s.topic).length > 0))) p.push('opinion_setup.topic 要寫（議題的 id，或整筆的議題）')
  if (s.opponent === undefined) p.push('opinion_setup.opponent 要寫（對手的 id，或 { id, strength? }）')
  else p.push(...opponentProblems(s.opponent, 'opinion_setup.opponent'))
  if (s.rounds !== undefined && !(isSafeInt(s.rounds) && s.rounds >= 1 && s.rounds <= 20)) p.push('opinion_setup.rounds 要是 1～20 的整數')
  if (s.base !== undefined) p.push(...openSpecProblems(s.base, 'opinion_setup.base'))
  if (s.from_links !== undefined) {
    if (!Array.isArray(s.from_links)) p.push('opinion_setup.from_links 要是陣列')
    else s.from_links.forEach((l: unknown, i: number) => {
      const at = `opinion_setup.from_links[${i}]`
      if (!isRecord(l)) return void p.push(`${at} 要是 { link, stage?, …輿論開場的一列 }`)
      if (!isText(l.link)) p.push(`${at}.link 要是連動的 id`)
      else if (!own(links, l.link) && !(OPINION_LINKS as readonly string[]).includes(l.link)) p.push(`${at}.link 寫了 ${l.link}，links 裡沒有這個連動（結果連動 ${OPINION_LINKS.join('、')} 也可以寫）`)
      if (l.stage !== undefined && !(intIn(l.stage, 1, 99) && (stages === undefined || (l.stage as number) <= stages))) p.push(`${at}.stage 要是 1～${stages ?? '階段數'} 的整數（只在那個階段的輿論面算）`)
      p.push(...opinionOpenProblems(l, at, ['link', 'stage']))
    })
  }
  return p
}

/** 輿論面的資料：分支沒有潛行（strict 才擋）、分支的 open、回合數與對手。 */
function opinionFaceProblems(f: Record<string, unknown>, at: string, strict: boolean): string[] {
  const p: string[] = []
  if (f.rounds !== undefined && !(isSafeInt(f.rounds) && f.rounds >= 1 && f.rounds <= 20)) p.push(`${at}.rounds 要是 1～20 的整數`)
  if (f.opponent !== undefined) p.push(...opponentProblems(f.opponent, `${at}.opponent`, true))
  if (Array.isArray(f.branches)) f.branches.forEach((b: unknown, i: number) => {
    if (!isRecord(b)) return
    if (b.kind === 'stealth' && strict) p.push(`${at}.branches[${i}].kind：輿論面沒有潛行，只能是 ${OPINION_BRANCH_KINDS.join('、')}`)
    if (b.open !== undefined) p.push(...openSpecProblems(b.open, `${at}.branches[${i}].open`))
  })
  return p
}

function faceProblems(f: unknown, at: string, face: Face, links: Record<string, unknown>, strictOpinion: boolean): string[] {
  if (!isRecord(f)) return [`${at} 要是物件`]
  const p: string[] = []
  const meat = face === 'meat'
  if (meat) {
    if (!isText(f.map)) p.push(`${at}.map 要是地圖的 id（現實面一定要有）`)
    if (f.sheet !== undefined && !isText(f.sheet)) p.push(`${at}.sheet 要是圖的 id`)
    if (f.post !== undefined && !isText(f.post)) p.push(`${at}.post 要是保全崗（G 標記）的 id`)
    // 0ew：這一組守衛的名字與一句交代（選填；只有現實面讀，內海與輿論面寫了不讀、不算錯）
    for (const key of ['encounter_name', 'encounter_why'] as const) if (f[key] !== undefined && !isText(f[key])) p.push(`${at}.${key} 要是文字`)
  }
  if (f.encounter !== undefined && !(Array.isArray(f.encounter) && f.encounter.every(isRank))) p.push(`${at}.encounter 要是位階的陣列（${UNIT_RANKS.join('、')}）`)
  if (f.encounter_who !== undefined) {
    if (!(Array.isArray(f.encounter_who) && f.encounter_who.every(isText))) p.push(`${at}.encounter_who 要是敵人 id 的陣列`)
    else if (f.encounter_who.length > (Array.isArray(f.encounter) ? f.encounter.length : 0)) p.push(`${at}.encounter_who 不能比 encounter 長（照順序對 encounter 的前幾位）`)
  }
  if (meat && f.encounter === undefined) p.push(`${at}.encounter 要寫（位階的陣列；沒有守備就寫空陣列）`)
  if (f.gives !== undefined) {
    if (!isText(f.gives)) p.push(`${at}.gives 要是連動的 id`)
    else if (!own(links, f.gives)) p.push(`${at}.gives 寫了 ${f.gives}，links 裡沒有這個連動`)
  }
  if (!Array.isArray(f.branches) || f.branches.length === 0) p.push(`${at}.branches 要有至少一條路`)
  else {
    const seen = new Set<string>()
    f.branches.forEach((b: unknown, i: number) => {
      const bt = `${at}.branches[${i}]`
      if (!isRecord(b)) return void p.push(`${bt} 要是物件`)
      if (!isText(b.id)) p.push(`${bt}.id 要是這條路的 id`)
      else if (seen.has(b.id)) p.push(`${bt}.id：${b.id} 重複`)
      else seen.add(b.id)
      if (!(BRANCH_KINDS as readonly unknown[]).includes(b.kind)) p.push(`${bt}.kind 只能是 ${BRANCH_KINDS.join('、')}`)
      if (b.name !== undefined && !isText(b.name)) p.push(`${bt}.name 要是文字`)
      if (meat && !isText(b.entry)) p.push(`${bt}.entry 要是入口的標記 id（現實面一定要有）`)
      if (b.need !== undefined) {
        p.push(...needProblems(b.need, `${bt}.need`))
        if (isRecord(b.need) && isText(b.need.link) && !own(links, b.need.link)) p.push(`${bt}.need.link 寫了 ${b.need.link}，links 裡沒有這個連動`)
      }
      if (b.kind === 'linked' && !(isRecord(b.need) && isText(b.need.link))) p.push(`${bt}：連動開出來的路（linked）要寫 need.link`)
      if (b.kind === 'scouted' && !(isRecord(b.need) && isText(b.need.scouted))) p.push(`${bt}：踩點開出來的路（scouted）要寫 need.scouted`)
    })
    if (!f.branches.some((b: unknown) => isRecord(b) && b.kind === 'assault')) p.push(`${at}：每一面至少要有一條強攻（assault），這樣永遠走得下去`)
  }
  if (f.goal !== undefined) p.push(...goalProblems(f.goal, `${at}.goal`, f as FaceDef))
  if (face === 'net') p.push(...netFaceProblems(f, at, links))
  if (face === 'opinion') p.push(...opinionFaceProblems(f, at, strictOpinion))
  return p
}

/** 內海面的資料（layer 必填；其餘照 dev/adr/0018 第九節）。 */
function netFaceProblems(f: Record<string, unknown>, at: string, links: Record<string, unknown>): string[] {
  const p: string[] = []
  if (!(NET_LAYERS as readonly unknown[]).includes(f.layer)) p.push(`${at}.layer 只能是 ${NET_LAYERS.join('、')}（內海面一定要寫）`)
  if (f.lace !== undefined && !(NET_LACES as readonly unknown[]).includes(f.lace)) p.push(`${at}.lace 只能是 ${NET_LACES.join('、')}`)
  if (f.facility !== undefined && !isText(f.facility)) p.push(`${at}.facility 要是文字`)
  if (f.objective !== undefined) {
    const o = f.objective
    if (!isRecord(o) || !(NET_OBJECTIVES as readonly unknown[]).includes(o.kind)) p.push(`${at}.objective 要是 { kind, turns? }，kind 是 ${NET_OBJECTIVES.join('、')}`)
    else {
      if (o.turns !== undefined && !(isSafeInt(o.turns) && o.turns >= 1 && o.turns <= 10)) p.push(`${at}.objective.turns 要是 1～10 的整數`)
      if (Object.keys(o).some((x) => x !== 'kind' && x !== 'turns')) p.push(`${at}.objective 只能寫 kind 與 turns`)
    }
  }
  if (f.controls !== undefined && !(isTextList(f.controls) && f.controls.length > 0)) p.push(`${at}.controls 要是控制區（"<圖的 id>:<區塊>"）的陣列，至少一個`)
  if (f.locked_by !== undefined) {
    if (!isText(f.locked_by)) p.push(`${at}.locked_by 要是連動的 id`)
    else if (!own(links, f.locked_by)) p.push(`${at}.locked_by 寫了 ${f.locked_by}，links 裡沒有這個連動`)
  }
  return p
}

/**
 * 輿論戰的內容種類（opinion 功能定義的對手）：世界裡有它，才有人看得懂 opinion_setup，副本的輿論面才照新的規矩檢查（一定要寫 opinion_setup、分支沒有潛行）；
 * 沒有 opinion 功能的世界輿論面本來就選不了，資料照舊寫法也收（M2 的中間人生成還沒有輿論戰的設定，M5-fixer-opinion 補上之後這個條件可以拿掉）。
 */
export const OPINION_CONTENT_KIND = 'pr_opponent'
export const opinionSetupRequired = (k: Pick<Kernel, 'content'>): boolean => k.content.hasKind(OPINION_CONTENT_KIND)

/**
 * 一件副本的格式問題（不查地圖與勢力在不在，那是引用檢查與 ready 的事）。一條一句。
 * requireOpinionSetup：有階段開了輿論面而沒有 opinion_setup 就不收、輿論面的分支寫潛行也不收（預設要；載入與開副本時由世界有沒有輿論戰的內容決定，見 opinionSetupRequired）。
 */
export function commissionProblems(e: Record<string, unknown>, requireOpinionSetup = true): string[] {
  const p: string[] = []
  if (e.name !== undefined && !isText(e.name)) p.push('name 要是文字')
  if (e.place !== undefined && !isText(e.place)) p.push('place 要是文字（地點名）')
  if (!isText(e.kind)) p.push('kind 要是類型的 id（暗殺、竊密……）')
  if (!(FACES as readonly unknown[]).includes(e.main)) p.push(`main 只能是 ${FACES.join('、')}`)
  const stagesWanted = typeof e.scale === 'string' && own(SCALE_STAGES, e.scale) ? SCALE_STAGES[e.scale] : undefined
  if (stagesWanted === undefined) p.push(`scale 只能是 ${Object.keys(SCALE_STAGES).join('、')}`)
  if (gradeOf(e.grade) === undefined) p.push('grade 要是 1～5 的整數，或 I～V')
  if (!isText(e.target_faction)) p.push('target_faction 要是勢力的 id')
  if (!isText(e.district)) p.push('district 要是區的 id')
  if (e.who !== undefined && !isText(e.who)) p.push('who 要是文字（護送要送的人、暗殺的目標）')
  for (const key of ['employer', 'client', 'defeat_event'] as const) if (e[key] !== undefined && !isText(e[key])) p.push(`${key} 要是 id（字串）`)
  if (e.advance !== undefined && !(isRecord(e.advance) && Object.keys(e.advance).every((k) => k === 'pct' || k === 'flags') && intIn(e.advance.pct, 0, 100) && (e.advance.flags === undefined || (isRecord(e.advance.flags) && Object.values(e.advance.flags).every((v) => intIn(v, 0, 100)))))) p.push('advance 要是 { pct: 0～100 的整數, flags?: { 旗標: 0～100 的整數 } }（預付的比例）')
  for (const key of ['conditions', 'modifiers', 'stream_goals'] as const) if (e[key] !== undefined && !isTextList(e[key])) p.push(`${key} 要是字串的陣列`)
  if (e.target !== undefined && !(isRecord(e.target) && isText(e.target.id) && (e.target.faction === undefined || isText(e.target.faction)))) p.push('target 要是 { id: 角色的 id, faction?: 勢力 }（這件委託的目標）')
  if (e.mod_fx !== undefined) p.push(...modFxProblems(e.mod_fx, stagesWanted))

  const links = isRecord(e.links) ? e.links : {}
  if (!isRecord(e.links)) p.push('links 要是 { 連動的 id: { type, name, effect? } }（沒有連動就寫空物件）')
  else {
    for (const [id, l] of Object.entries(e.links)) {
      const at = `links.${id}`
      if (!isRecord(l)) { p.push(`${at} 要是 { type, name, effect? }`); continue }
      if (!(LINK_TYPES as readonly unknown[]).includes(l.type)) p.push(`${at}.type 只能是 ${LINK_TYPES.join('、')}`)
      if (!isText(l.name)) p.push(`${at}.name 要是給玩家看的名字`)
      if (l.major_only !== undefined && l.major_only !== true) p.push(`${at}.major_only 只能寫 true（大勝才給）`)
      if (l.effect !== undefined) {
        if (!isRecord(l.effect)) { p.push(`${at}.effect 要是物件`); continue }
        const ef = l.effect
        const EFFECT_KEYS = ['stage', 'encounter_half', 'foes_minus', 'skip_explore', 'alert_frozen', 'alert_start', 'trace_start', 'controls', ...NET_FLAGS]
        for (const key of Object.keys(ef)) if (!EFFECT_KEYS.includes(key)) p.push(`${at}.effect.${key} 不是可以用的鍵（${EFFECT_KEYS.join('、')}）`)
        if (ef.stage !== undefined && !(isSafeInt(ef.stage) && ef.stage >= 1 && (stagesWanted === undefined || ef.stage <= stagesWanted))) p.push(`${at}.effect.stage 要是 1～${stagesWanted ?? '階段數'} 的整數（第幾階段）`)
        if (ef.foes_minus !== undefined && !(isSafeInt(ef.foes_minus) && ef.foes_minus >= 0)) p.push(`${at}.effect.foes_minus 要是 0 以上的整數`)
        if (ef.alert_start !== undefined && !(isSafeInt(ef.alert_start) && Math.abs(ef.alert_start) <= 100)) p.push(`${at}.effect.alert_start 要是 −100～100 的整數`)
        if (ef.trace_start !== undefined && !(isSafeInt(ef.trace_start) && Math.abs(ef.trace_start) <= 100)) p.push(`${at}.effect.trace_start 要是 −100～100 的整數`)
        if (ef.controls !== undefined && ef.controls !== true && !(isTextList(ef.controls) && ef.controls.length > 0)) p.push(`${at}.effect.controls 要是 true（這張地圖全部的控制區）或控制區（"<圖的 id>:<區塊>"）的陣列`)
        for (const key of ['encounter_half', 'skip_explore', 'alert_frozen', ...NET_FLAGS] as const) if (ef[key] !== undefined && typeof ef[key] !== 'boolean') p.push(`${at}.effect.${key} 要是 true 或 false`)
      }
    }
  }

  // 輿論戰的設定：有階段開了輿論面就一定要有 opinion_setup（topic、opponent）；寫了就查格式
  const opinionOpen = Array.isArray(e.stages) && e.stages.some((s: unknown) => isRecord(s) && isRecord(s.faces) && own(s.faces, 'opinion'))
  if (e.opinion_setup !== undefined) p.push(...opinionSetupProblems(e.opinion_setup, links, Array.isArray(e.stages) ? e.stages.length : undefined))
  else if (opinionOpen && requireOpinionSetup) p.push('opinion_setup 要寫：有階段開了輿論面，要有輿論戰的設定（topic、opponent；DATA 9.1 節）')

  if (!Array.isArray(e.stages) || e.stages.length === 0) p.push('stages 要有至少一個階段')
  else {
    const stageList: unknown[] = e.stages
    if (stagesWanted !== undefined && e.stages.length !== stagesWanted) p.push(`stages 有 ${e.stages.length} 個，${String(e.scale)} 規模要 ${stagesWanted} 個（COMMISSIONS 2.3 節）`)
    e.stages.forEach((s: unknown, i: number) => {
      const at = `stages[${i}]`
      if (!isRecord(s)) return void p.push(`${at} 要是 { name?, faces }`)
      if (s.name !== undefined && !isText(s.name)) p.push(`${at}.name 要是文字`)
      if (s.line !== undefined && !isText(s.line)) p.push(`${at}.line 要是文字`)
      if (!isRecord(s.faces) || Object.keys(s.faces).length === 0) return void p.push(`${at}.faces 要有至少一個面`)
      for (const [face, f] of Object.entries(s.faces)) {
        if (!(FACES as readonly string[]).includes(face)) p.push(`${at}.faces 的鍵只能是 ${FACES.join('、')}（拿到 ${face}）`)
        else p.push(...faceProblems(f, `${at}.faces.${face}`, face as Face, links, requireOpinionSetup))
      }
      // 隔離區：locked_by 的連動要有某個更早的階段會給（任何一面的 gives；沒拿到時玩家永遠進不去這一面）
      const netFace = (s.faces as Record<string, unknown>).net
      if (isRecord(netFace) && isText(netFace.locked_by) && own(links, netFace.locked_by)) {
        const lock = netFace.locked_by
        const earlier = stageList.slice(0, i).some((x) => isRecord(x) && isRecord(x.faces) && Object.values(x.faces).some((ff) => isRecord(ff) && ff.gives === lock))
        if (!earlier) p.push(`${at}.faces.net.locked_by 寫了 ${lock}，但沒有任何更早的階段會給這個連動（隔離區永遠打不開）`)
      }
      // 最後一個階段只有主面（COMMISSIONS 4 節）
      if (i === stageList.length - 1 && (FACES as readonly unknown[]).includes(e.main)) {
        if (!own(s.faces, e.main as string)) p.push(`${at}：最後一個階段要有主面（${String(e.main)}）`)
        const extra = Object.keys(s.faces).filter((f) => f !== e.main)
        if (extra.length > 0) p.push(`${at}：最後一個階段只有主面，不能列 ${extra.join('、')}`)
      }
    })
  }
  return p
}

/** 帶地圖的檢查（載入之後才查得到）：現實面的地圖、圖、入口、保全崗、目標的標記都要在版面上。 */
export function commissionMapProblems(k: Pick<Kernel, 'content'>, def: CommissionEntry): string[] {
  const p: string[] = []
  def.stages.forEach((s, i) => {
    const f = s.faces.meat
    if (!f || !isText(f.map)) return
    const at = `stages[${i}].faces.meat`
    const map = k.content.get<ContentEntry & { sheets: Array<{ id: string; cells?: Array<{ id: string; mark: string }> }> }>('special_map', f.map)
    if (!map) return void p.push(`${at}.map：地圖 ${f.map} 查不到`)
    const sheet = f.sheet === undefined ? map.sheets[0] : map.sheets.find((x) => x.id === f.sheet)
    if (!sheet) return void p.push(`${at}.sheet：地圖 ${f.map} 沒有 ${String(f.sheet)} 這一張圖`)
    const cells = sheet.cells ?? []
    const has = (id: string) => map.sheets.some((sh) => (sh.cells ?? []).some((c) => c.id === id))
    for (const b of f.branches) if (isText(b.entry) && !cells.some((c) => c.id === b.entry)) p.push(`${at}.branches 的 ${b.id}：入口 ${b.entry} 不在 ${sheet.id} 這張圖上`)
    if (isText(f.post) && !cells.some((c) => c.id === f.post && c.mark === 'G')) p.push(`${at}.post：${f.post} 不是 ${sheet.id} 這張圖上的保全崗（G）`)
    if (Array.isArray(f.encounter) && f.encounter.length > 0 && f.post === undefined && !cells.some((c) => c.mark === 'G')) p.push(`${at}：有遭遇卻沒有保全崗（G 標記）可以放`)
    const g = f.goal
    if (g && (g.kind === 'reach' || g.kind === 'take' || g.kind === 'check') && !has(g.at)) p.push(`${at}.goal.at：標記 ${g.at} 在地圖 ${f.map} 上找不到`)
    if (g && g.kind === 'scene' && isText(g.at) && !has(g.at)) p.push(`${at}.goal.at：標記 ${g.at} 在地圖 ${f.map} 上找不到`)
  })
  return p
}

// ---- 狀態 ----

export type Step = 'face' | 'branch' | 'play' | 'done'
export const STEPS: readonly Step[] = ['face', 'branch', 'play', 'done']

export interface RunLink {
  id: string
  /** 在第幾階段拿到的 */
  from: number
  face: Face
  /** 輔助面擲出來的（COMMISSIONS 6.2 節：當場生效，沒寫 effect.stage 時對這個階段生效，而不是下一個） */
  aux?: true
}

export type AuxOutcome = 'great' | 'success' | 'fail' | 'mishap'

/** 一個輔助面一個階段的結算（commission.face 那一份報告的 aux 一拍；也記在 run.aux.log）。 */
export interface AuxResult {
  stage: number
  face: Face
  /** 那一面在場的人（角色 id） */
  people: string[]
  /** 擲骰的人：在場的人裡最高的相關基本功 */
  roller: string
  skill: string
  /** 加值的三項：基本功、分量修正、人數 − 1 */
  bonus: { skill: number; path: number; crowd: number }
  roll: CheckRoll
  outcome: AuxOutcome
  /** 拿到的連動 id（拿到的時候；已經有了或這一面沒寫 gives 時沒有） */
  link?: string
  /** 這一面的壓力加了多少 */
  pressure?: number
  /** 出事受傷的人 */
  injured?: string
  /** 出事之後，這一面撤到第幾階段為止（那之前的階段不擲） */
  rest_until?: number
}

/**
 * 輔助面的狀態：哪一面撤到第幾階段為止、每個階段的結算紀錄。
 * pressure.net 是舊欄位（M2：內海的壓力先記在這裡）：現在內海的壓力就是 run.trace（失敗的 +10 加在它上面），這裡只在輔助面失敗時照寫一份給舊的讀法；
 * 舊存檔裡有值而 run.trace 還沒有時，readRun 把它併進 run.trace。現實的壓力是 run.alert。
 */
export interface AuxState {
  pressure: Partial<Record<Face, number>>
  rest: Partial<Record<Face, number>>
  log: AuxResult[]
}

export interface RouteEntry {
  stage: number
  face: Face
  branch: string
  kind: BranchKind
  /** 潛行或交涉有擲：過了還是沒過 */
  roll?: 'pass' | 'fail'
  /** 這一段是潛行的 */
  stealth?: boolean
  /** 現實面這一段有沒有真的打過一場（選路時寫 false，戰鬥結束改 true；0ll-D）：餘波「火拼」要真的動過手才算；舊資料沒有這個欄位當成打過 */
  fought?: boolean
}

/** 一個做完的階段的帳（0hi；milestone 記一筆）：這一段開始時與做完時的警戒、整趟追蹤度，畫面的「上一段做完了」寫 a → b。 */
export interface StageLogEntry {
  stage: number
  face: Face
  branch?: string
  alert_from: number
  alert_to: number
  trace_from: number
  trace_to: number
}

/** 一場輿論戰的結果（face.opinion 交回之後記一筆；評價與後果用） */
export interface OpinionRecord {
  stage: number
  /** major、minor、draw、lost */
  outcome: string
  /** 你的分數與對手的分數 */
  you: number
  foe: number
}

/** 玩家選輿論面時帶的（desk、bring、outsource）：原樣交給 face.opinion；記在這裡是為了「重來這一場」回來之後 replay 能再給一次 */
export interface RunPick {
  desk?: unknown[]
  bring?: string[]
  outsource?: string
}

/** 起始警戒的一筆明細（dev/adr/0111 第四節；SITES 12.5 節「警戒從哪來」） */
export const ALERT_WHYS = ['scout', 'modifier', 'leak', 'route_fail', 'carry', 'link', 'other'] as const
export interface AlertPart {
  why: (typeof ALERT_WHYS)[number]
  n: number
  text: string
}

/** 這張地圖上警戒的每一筆變化（explore 寫在地圖實例的 ext.alert_log；commission 只讀來給畫面看；dev/adr/0111 第四節） */
export interface AlertLogEntry {
  why: string
  n: number
  text: string
  sheet?: string
  zone?: string
  steps?: number
}

/** 讀 ext.alert_log：不是陣列就是空的，壞掉的筆（沒有文字或數字）丟掉。 */
export function readAlertLog(v: unknown): AlertLogEntry[] {
  if (!Array.isArray(v)) return []
  const out: AlertLogEntry[] = []
  for (const x of v) {
    if (!isRecord(x) || typeof x.why !== 'string' || typeof x.n !== 'number' || !Number.isFinite(x.n) || typeof x.text !== 'string') continue
    out.push({
      why: x.why, n: x.n, text: x.text,
      ...(typeof x.sheet === 'string' ? { sheet: x.sheet } : {}), ...(typeof x.zone === 'string' ? { zone: x.zone } : {}), ...(isSafeInt(x.steps) ? { steps: x.steps } : {}),
    })
  }
  return out
}

/** 明細的格式：每一筆要有表上的原因、整數 n、文字。壞掉的整份丟掉（回傳 undefined）。 */
export function readAlertParts(v: unknown): AlertPart[] | undefined {
  if (!Array.isArray(v)) return undefined
  const out: AlertPart[] = []
  for (const x of v) {
    if (!isRecord(x) || !(ALERT_WHYS as readonly unknown[]).includes(x.why) || !isSafeInt(x.n) || !isText(x.text)) return undefined
    out.push({ why: x.why as AlertPart['why'], n: x.n, text: x.text })
  }
  return out
}

export interface RunSetup {
  scouted?: { stages?: number[]; branches?: string[]; guards?: number[] }
  /**
   * 出發時 alert_start 的明細（選填；中間人的 go 拆得開時給：踩點 scout、詞條 modifier……）。加總要等於 alert_start 才用，
   * 沒給（或對不上）時 commission 自己拆：詞條帶的 def.alert_start 算 modifier，其餘算 scout（0ew-3，暫定）。
   */
  alert_parts?: AlertPart[]
  aux?: unknown
  terms?: unknown
  /** 每個現實面的守備多幾個雜兵（遭遇預算 +N 點，一個雜兵 1 點；FACTIONS 6.1 節：目標勢力的敵對值到「找麻煩」）。沒有守備的階段不加 */
  encounter_plus?: number
}

/** 開過的門的記錄（Run.doors；0iw-B）：地圖 id（special_map）→ 圖頁 id → 'x,y' 的清單。 */
export type DoorMemo = Record<string, Record<string, string[]>>

/** 打倒過的守衛的記錄（Run.cleared；0la-A）：地圖 id（special_map）→ 圖頁 id → G 的 id 清單（照版面上的順序）。 */
export type GuardMemo = Record<string, Record<string, string[]>>

/**
 * 一段（現實面）做完時人站的格子（Run.last_pos；0la-A）：stage 是哪一段做完的，map 是地圖 id（special_map），不是實例 id；
 * page 是那一段開圖的圖頁（現實面寫的 sheet，沒寫是地圖的第一張圖頁），sheet、at 是做完時人站的圖頁與格子（人可能走過連接格，和 page 不一定一樣）。
 * 下一段的地圖 id 與開圖的圖頁都和 map、page 一樣才接著走（同一張圖不同頁算換了地方，從新頁的入口開始）。
 */
export interface LastPos {
  stage: number
  map: string
  page: string
  sheet: string
  at: [number, number]
}

export interface Run {
  def: CommissionEntry
  origin: Origin
  setup: RunSetup
  /** 現在第幾階段（1 起算）；全部做完的那一刻是階段數 + 1 */
  stage: number
  step: Step
  face?: Face
  branch?: string
  links: RunLink[]
  route: RouteEntry[]
  /** 警戒（整趟累計）：每一段開始前的值；一段做完把那張地圖的警戒收回來 */
  alert: number
  /** 警戒到過的最高值 */
  peak: number
  /** 整趟的追蹤度（M3-commission-net）：開內海那一段時交給 face.net（第一次是進副本時的 trace_start），做完收回來；輔助面在內海失敗的 +10 也加在這裡 */
  trace: number
  /** 追蹤度到過的最高值（內海的階段交回的 peak、輔助面加上去之後的值） */
  net_peak: number
  /** 這件委託第一次到過 net_alert_at（60）的那一次，警戒加過了（只加一次） */
  net_alerted?: true
  /** 不算失敗的戰敗而且是被定位：做完時目標勢力的敵對值另外 +net_located_hostility */
  net_located?: true
  /** 這一段內海面寫了 controls、face.net 交回來卻沒有接管任何控制節點：里程碑不給這一面的 gives */
  no_gives?: true
  /** 這兩個階段之間喘過氣了沒有 */
  breathed: boolean
  /** 這一段的地圖實例 */
  map?: string
  /**
   * 進副本那一刻人站的格子（0ft）：副本的地圖一張一張開、一張一張關，做完（finish）時把人放回這一格（那份街區或店的實例還在才放），
   * 不然人會留在「不在任何格子地圖上」，回到街上動不了。進去時不在格子地圖上就沒有這一欄。
   */
  back?: { map: string; sheet: string; x: number; y: number }
  /** 這一段開始時的警戒（連動「警戒不漲」要回到它） */
  start_alert?: number
  /**
   * 這一段開始時的警戒由哪幾筆組成（0ew-3；dev/adr/0111 第四節）：每次開這一段的地圖時重寫，加總等於開圖那一刻的警戒（夾值之後）。
   * 舊存檔沒有：commissionView 補一筆 { why: 'other' }。
   */
  alert_parts?: AlertPart[]
  /** 進副本那一刻的起始警戒的明細（第 1 段開地圖時當 alert_parts 的底；加總等於 Run.alert 的起始值） */
  alert_from?: AlertPart[]
  /**
   * 這一段的地圖還沒開（選面、選路之前，或別的面）時，事件等加減的警戒的明細（0h4）：每一筆已經加進 run.alert，
   * 開地圖時寫進起始明細（stageParts）、開了就刪；沒開地圖的段做完（milestone）也刪（那時它們已是「前面留下來的」）。
   */
  alert_pre?: AlertPart[]
  /** 前面的階段拿到的憑證（地圖的 ext.keys；0i8）：下一段開地圖時帶進去，同一件委託拿到的憑證每一段都認 */
  keys?: string[]
  /**
   * 前面的階段開過的門（0iw-B；doors.ts；dev/adr/0120）：地圖 id（special_map）→ 圖頁 id → 'x,y'。一段做完時記下那張地圖上打開的上鎖的門，
   * 後面的段再開同一張地圖時寫回去（一開始就是開的）。不同地圖各記各的；新的一件委託沒有這一欄。
   */
  doors?: DoorMemo
  /**
   * 前面的階段在同一張地圖上打倒的守衛（0la-A；resume.ts；DECISIONS 2026-12-19 方案甲；dev/adr/0133）：地圖 id → 圖頁 id → G 的 id。
   * 一段做完時記下那張地圖上被打倒（或引開）的崗位；後面的段再開同一張地圖時，那幾個崗位不再放人（這一段自己的守衛換到別的崗位，一個空的都沒有就不放）。
   * 不同地圖各記各的；新的一件委託沒有這一欄。
   */
  cleared?: GuardMemo
  /**
   * 上一段（現實面）做完時人站在哪（0la-A；resume.ts）：下一段用同一張地圖、同一張開圖的圖頁時從這一格接著走，不從入口開始。
   * 一段做完時重寫（走別的面、或做完時人不在那張地圖上就拿掉），只對緊接著的下一段有用。
   */
  last_pos?: LastPos
  frozen?: boolean
  /** 目標的進度 */
  won?: boolean
  checked?: boolean
  scene?: 'done' | 'failed'
  /** 別的面的玩法：做完了 */
  done?: boolean
  /** 這個階段的警戒到過 pressure_at 了（壓力條的觸發點發過了，不再發第二次） */
  pressured?: boolean
  /** 這一段剛開始（進副本、上一段做完）時的警戒與追蹤度（0hi；milestone 拿它記 stage_log；舊存檔沒有就當這一段從現在的值起算） */
  open?: { alert: number; trace: number }
  /** 做完的每個階段的警戒與追蹤度變化（0hi；舊存檔沒有） */
  stage_log?: StageLogEntry[]
  /** 輔助面的狀態（第一次有人擲了才有） */
  aux?: AuxState
  /** 每一場輿論戰的結果（M5-commission-opinion；第一場交回之後才有） */
  opinion?: OpinionRecord[]
  /** 這一段輿論面選的編輯台與帶的料（選了輿論面的分支才有） */
  pick?: RunPick
  /** 事件效果 commission_mod 留下的（M7-engine-I GH-11；mod.ts）：每一筆對一個階段；同一段好幾筆的數字相加 */
  event_mods?: EventMod[]
  /** 事件讓雇主不滿（commission_mod 的 client_upset）：收尾的評價 −1，result 帶 client_upset: true */
  client_upset?: true
  started: GameTime
}

/** commission_mod 的一筆（M7-engine-I GH-11）：stage 是生效的階段（1 起算）。 */
export interface EventMod {
  stage: number
  /** 主遭遇多幾個精英（目標勢力） */
  extra_elite?: number
  /** 主遭遇多幾個雜兵（目標勢力） */
  extra_minion?: number
  /** 主遭遇多幾個鎮溺隊的精英（勢力 SUPPRESS_FACTION） */
  suppress_elites?: number
  /** 這一段變難一級（和警戒滿格同一個效果：遭遇的等級 + hard_grade_up；兩個都有只算一次） */
  harder?: true
  /** 這一段的場景開場契合加減 */
  fit_start?: number
  /** 這一段的場景目的進度起始 */
  goal_start?: number
}

/** commission_mod 的 suppress_elites 用的勢力（鎮溺隊；FACTIONS 的 id）。 */
export const SUPPRESS_FACTION = 'suppress'

const asTimes = (v: unknown): number[] => (Array.isArray(v) ? v.filter((x): x is number => isSafeInt(x)) : [])

/** 讀 state.ext.commission：沒有、或壞掉的回傳 null（回傳的是複製品，改它不會動到狀態）。 */
export function readRun(state: Pick<GameState, 'ext'>): Run | null {
  const raw = state.ext[EXT]
  if (!isRecord(raw) || !isRecord(raw.def) || !Array.isArray(raw.def.stages) || !isSafeInt(raw.stage) || !(STEPS as readonly unknown[]).includes(raw.step)) return null
  const run = clone(raw) as unknown as Run
  // M2 的存檔：內海的壓力記在 aux.pressure.net；併進 run.trace（run.trace 已經有值就以它為準）
  const old = isRecord(run.aux) && isRecord(run.aux.pressure) && isSafeInt(run.aux.pressure.net) ? run.aux.pressure.net : 0
  if (!isSafeInt(run.trace)) run.trace = clamp(old, TRACE_MIN, 100)
  if (!isSafeInt(run.net_peak)) run.net_peak = Math.max(run.trace, 0)
  return run
}

/** 變更用：整份換掉 state.ext.commission 的變更。 */
export const runChange = (run: Run): { op: 'ext'; key: string; value: unknown } => ({ op: 'ext', key: EXT, value: clone(run) })

export const stagesOf = (run: Run): number => run.def.stages.length
export const isLast = (run: Run): boolean => run.stage === stagesOf(run)
export const faceOf = (run: Run, n = run.stage, face: Face | undefined = run.face): FaceDef | undefined => (face ? run.def.stages[n - 1]?.faces[face] : undefined)

/** setup.aux 的格式：{ meat?, net?, opinion?, borrowed? }，每一項是角色 id 的陣列；每一面最多 2 個人，同一個人不能同時派去兩個面。 */
export function auxProblem(raw: unknown): string | null {
  if (!isRecord(raw)) return 'aux 要是 { meat?, net?, opinion?, borrowed? }，每一項是角色 id 的陣列。'
  const seen = new Map<string, string>()
  for (const key of [...AUX_FACES, 'borrowed'] as const) {
    const v = raw[key]
    if (v === undefined) continue
    if (!isTextList(v)) return `aux.${key} 要是角色 id 的陣列。`
    if (key === 'borrowed') continue
    if (v.length > 2) return `${FACE_NAME[key]}面最多派 2 個人（aux.${key} 有 ${v.length} 個）。`
    for (const id of v) {
      const at = seen.get(id)
      if (at !== undefined) return at === key ? `${id} 在${FACE_NAME[key]}面列了兩次。` : `${id} 不能同時派去${FACE_NAME[at as Face]}面和${FACE_NAME[key]}面。`
      seen.set(id, key)
    }
  }
  return null
}

export function normalSetup(raw: unknown): { def: unknown; setup: RunSetup; alert_start: number; trace_start: number } | string {
  if (!isRecord(raw)) return '開副本要給 { def: 委託的 id 或整筆 }。'
  if (!(isText(raw.def) || isRecord(raw.def))) return '開副本要給 def（委託的 id，或整筆副本的資料）。'
  const s = raw.scouted
  const setup: RunSetup = {}
  if (s !== undefined) {
    if (!isRecord(s)) return 'scouted 要是 { stages, branches, guards }。'
    setup.scouted = { stages: asTimes(s.stages), branches: isTextList(s.branches) ? clone(s.branches) : [], guards: asTimes(s.guards) }
  }
  if (raw.aux !== undefined) {
    const bad = auxProblem(raw.aux)
    if (bad) return bad
    setup.aux = clone(raw.aux)
  }
  if (raw.terms !== undefined) setup.terms = clone(raw.terms)
  const plus = raw.encounter_plus
  if (plus !== undefined) {
    if (!(isSafeInt(plus) && plus >= 0 && plus <= 4)) return 'encounter_plus 要是 0～4 的整數。'
    if (plus > 0) setup.encounter_plus = plus
  }
  const a = raw.alert_start
  if (a !== undefined && !(isSafeInt(a) && a >= 0 && a <= 100)) return 'alert_start 要是 0～100 的整數。'
  // 起始警戒的明細：寫壞了或加總對不上 alert_start 就當沒給（commission 自己拆）
  const parts = readAlertParts(raw.alert_parts)
  if (parts && parts.length > 0 && parts.reduce((t, x) => t + x.n, 0) === ((a as number | undefined) ?? 0)) setup.alert_parts = parts
  const t = raw.trace_start
  if (t !== undefined && !(isSafeInt(t) && t >= TRACE_MIN && t <= 100)) return `trace_start 要是 ${TRACE_MIN}～100 的整數。`
  return { def: raw.def, setup, alert_start: (a as number | undefined) ?? 0, trace_start: (t as number | undefined) ?? 0 }
}

// ---- 連動的效果 ----

export interface StageEffects {
  half: boolean
  minus: number
  skip: boolean
  frozen: boolean
  alertDelta: number
  /** 哪幾個連動在生效（給報告與畫面用） */
  from: string[]
  // ---- 給內海階段的（M3-commission-net） ----
  traceStart: number
  traceHalf: boolean
  laceDown: boolean
  gateOpen: boolean
  nearCore: boolean
  /** 給現實階段的：開地圖時寫進 ext.controlled 的控制區（true 是那張地圖全部的）；沒有是 null */
  controls: true | string[] | null
  // ---- 詞條的（M7-engine-followups-5 GP10；mod_fx） ----
  /** 多一場遭遇（放在第二個保全崗）；沒有是 null（好幾個詞條都寫的，位階接在一起、勢力取第一個寫的） */
  extra: { ranks: Rank[]; faction?: string } | null
  /** 增援換勢力或改人數；沒有是 null */
  reinforce: { faction?: string; count?: number } | null
  /** 警戒每次上漲加減 */
  alertRise: number
  /** 追蹤度每次上升加減 */
  traceRise: number
  /** 副本自己擲的檢定改 DC */
  checks: ModCheck[]
  /** 戰鬥裡我方的命中加減 */
  attack: ModAttack[]
  /** 輿論戰的開場（M7-engine-C）：這一段生效的詞條列（開輿論面時放進 setup.opinion.mods）；不記進 from（選了別的面時它不生效） */
  opinion: Array<OpinionOpenRow & { mod: string }>
  // ---- 事件的 commission_mod（M7-engine-I GH-11）；不記進 from ----
  /** 主遭遇多出來的（位階與勢力；沒寫勢力是目標勢力），照精英、雜兵、鎮溺隊的順序 */
  plus: Array<{ rank: Rank; faction?: string }>
  /** 變難一級 */
  harder: boolean
  /** 場景的開場契合加減（加總；開場時夾在 −50～50） */
  fitStart: number
  /** 場景的目的進度起始（加總；夾在 0～100） */
  goalStart: number
}

/** 連動對第 n 階段的效果：每一個拿到的連動，effect.stage（沒寫是拿到它的下一個階段）就是 n 的才算。 */
export function effectsFor(run: Run, n: number): StageEffects {
  const out: StageEffects = {
    half: false, minus: 0, skip: false, frozen: false, alertDelta: 0, from: [], traceStart: 0, traceHalf: false, laceDown: false, gateOpen: false, nearCore: false, controls: null,
    extra: null, reinforce: null, alertRise: 0, traceRise: 0, checks: [], attack: [], opinion: [],
    plus: [], harder: false, fitStart: 0, goalStart: 0,
  }
  for (const l of run.links) {
    const ef = run.def.links[l.id]?.effect
    if (!ef) continue
    if ((ef.stage ?? (l.aux ? l.from : l.from + 1)) !== n) continue
    let used = false
    if (ef.encounter_half) { out.half = true; used = true }
    if (ef.foes_minus) { out.minus += ef.foes_minus; used = true }
    if (ef.skip_explore) { out.skip = true; used = true }
    if (ef.alert_frozen) { out.frozen = true; used = true }
    if (ef.alert_start) { out.alertDelta += ef.alert_start; used = true }
    if (ef.trace_start) { out.traceStart += ef.trace_start; used = true }
    if (ef.trace_half) { out.traceHalf = true; used = true }
    if (ef.lace_down) { out.laceDown = true; used = true }
    if (ef.gate_open) { out.gateOpen = true; used = true }
    if (ef.near_core) { out.nearCore = true; used = true }
    if (ef.controls === true) { out.controls = true; used = true }
    else if (Array.isArray(ef.controls) && ef.controls.length > 0) {
      if (out.controls !== true) out.controls = [...new Set([...(out.controls ?? []), ...ef.controls])]
      used = true
    }
    if (used) out.from.push(l.id)
  }
  // 詞條（mod_fx）：沒寫 stage 的每個階段都算；from 記 mod:<id>
  for (const m of run.def.mod_fx ?? []) {
    if (m.stage !== undefined && m.stage !== n) continue
    let used = false
    if (m.foes_minus) { out.minus += m.foes_minus; used = true }
    if (m.alert_start) { out.alertDelta += m.alert_start; used = true }
    if (m.trace_start) { out.traceStart += m.trace_start; used = true }
    if (m.alert_rise) { out.alertRise += m.alert_rise; used = true }
    if (m.trace_rise) { out.traceRise += m.trace_rise; used = true }
    if (m.extra_encounter) {
      out.extra = { ranks: [...(out.extra?.ranks ?? []), ...m.extra_encounter.ranks], ...(out.extra?.faction ?? m.extra_encounter.faction ? { faction: (out.extra?.faction ?? m.extra_encounter.faction)! } : {}) }
      used = true
    }
    if (m.reinforce) { out.reinforce = { ...(out.reinforce ?? {}), ...m.reinforce }; used = true }
    if (m.checks && m.checks.length > 0) { out.checks.push(...m.checks); used = true }
    if (m.attack) { out.attack.push(m.attack); used = true }
    if (m.opinion) out.opinion.push({ mod: m.id, ...clone(m.opinion) })
    if (used && !out.from.includes(`mod:${m.id}`)) out.from.push(`mod:${m.id}`)
  }
  // 事件的 commission_mod（M7-engine-I GH-11）
  const plus = { elite: 0, minion: 0, suppress: 0 }
  for (const m of run.event_mods ?? []) {
    if (m.stage !== n) continue
    plus.elite += m.extra_elite ?? 0
    plus.minion += m.extra_minion ?? 0
    plus.suppress += m.suppress_elites ?? 0
    if (m.harder) out.harder = true
    out.fitStart += m.fit_start ?? 0
    out.goalStart += m.goal_start ?? 0
  }
  out.plus = [
    ...Array.from({ length: plus.elite }, () => ({ rank: 'elite' as Rank })),
    ...Array.from({ length: plus.minion }, () => ({ rank: 'minion' as Rank })),
    ...Array.from({ length: plus.suppress }, () => ({ rank: 'elite' as Rank, faction: SUPPRESS_FACTION })),
  ]
  return out
}

/** 詞條的 checks 改過的 DC（M7-engine-followups-5 GP10）：基本功與面都對得上的，每一筆 DC + tier × 3 − bonus。 */
export function checkDc(base: number, checks: readonly ModCheck[], skill: string, face: Face): number {
  let dc = base
  for (const c of checks) {
    if (c.skills && !c.skills.includes(skill)) continue
    if (c.face && c.face !== face) continue
    dc += (c.tier ?? 0) * CHECK_TIER_DC - (c.bonus ?? 0)
  }
  return dc
}

/** 詞條的 attack 在這個距離算到的命中加減（M7-engine-followups-5 GP10；寫了距離的只在範圍內算）。 */
export function attackParts(list: readonly ModAttack[], dist: number): RollPart[] {
  return list.filter((a) => a.bonus !== 0 && (a.range_min === undefined || dist >= a.range_min) && (a.range_max === undefined || dist <= a.range_max))
    .map((a) => ({ label: '委託的狀況', value: a.bonus, source: 'situation' }))
}

/** 套上連動之後的遭遇：先少一半（進位留下），再少幾個；有遭遇的至少留一個。 */
export function encounterAfter(ranks: Rank[], fx: Pick<StageEffects, 'half' | 'minus'>): Rank[] {
  if (ranks.length === 0) return []
  let n = ranks.length
  if (fx.half) n = Math.ceil(n / 2)
  n = Math.max(1, n - fx.minus)
  return ranks.slice(0, n)
}

// ---- 遭遇照出戰人數縮減（ENEMIES 第 13 節、COMMISSION_TEMPLATES「遭遇的寫法」；dev/adr/0075、0090、B119） ----
// 點數表與縮減的算法在核心（core/rules/encounter.ts），內海面（features/netrun）也用同一份；這裡照舊匯出，副本與既有的呼叫端不用改。
export { RANK_POINTS, SQUAD_FULL, SQUAD_POINTS_PER_MISSING, encounterPoints, scaleEncounter, squadBudget } from '../../core'

/** 給 face.net 的 setup.fx：這個階段生效的連動效果（只寫有生效的鍵；netrun 讀不到副本的資料，所以副本算好了給）。names 是生效的連動的名字，進場那一句寫「連動生效」用（0ll-D）。 */
export function netFx(fx: StageEffects, names: readonly string[] = []): Record<string, unknown> {
  return {
    ...(names.length > 0 ? { from: [...names] } : {}),
    ...(fx.half ? { half: true } : {}), ...(fx.minus > 0 ? { minus: fx.minus } : {}), ...(fx.skip ? { skip: true } : {}),
    ...(fx.traceStart !== 0 ? { trace_start: clamp(fx.traceStart, -100, 100) } : {}), ...(fx.traceHalf ? { trace_half: true } : {}),
    ...(fx.laceDown ? { lace_down: true } : {}), ...(fx.gateOpen ? { gate_open: true } : {}), ...(fx.nearCore ? { near_core: true } : {}),
    ...(fx.traceRise !== 0 ? { trace_rise: clamp(fx.traceRise, -10, 10) } : {}),
  }
}

export const clamp = (n: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, n))

/** 追蹤度的下限（量表 trace 是 −30～100：負的起始值是後門與伊甸園的條款要的） */
export const TRACE_MIN = -30
