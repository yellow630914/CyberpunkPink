// L6 功能 fixer 的委託生成：照類型的模板生成一件具體的委託（副本加簡報加未知清單），回答中間人「今天有哪些委託」（掛點 fixer.offers）。
// AI 不參與：這是 commission_gen（AI_TASKS 3.17 節）的退路，也就是第 1、3 步（組骨架、驗證並建立副本）；AI 寫內容的那一步之後再接。
// 規格：COMMISSIONS 第 7 節（類型表）、7.1 節（階段怎麼排、中型與大型多的階段）、7.2 節、第 9 節、2.3 節「每個副本要寫的欄位」；
//   FIXER 第 2 節「未知清單」、第 3 節；ENEMIES 第 13 節；SITES 12.3 節；AI_TASKS 3.17 節；dev/adr/0016 第五節；dev/work/M2-commission-gen.md。
//
// 這個檔不 import 別的功能：副本只當成資料寫出去（格式照 commission 這個內容種類）；敵人只經由單位來源 enemy_pick（挑得到才生成）；
// 哪些面有人登記玩法只問 k.activity；信譽只經由量表 rep 與衍生數值 rep_grade；地圖與勢力只讀內容。內容一律是資料，這裡沒有任何一種類型。
//
// 新的內容種類（這個功能定義）：
//   commission_type      { id, name, main, decisive, stages: [{ name?, faces }]（小型的三個階段）, extra: [{ name?, faces }]（中型與大型插進去的階段）,
//                          branches: { stealth?, talk? }（基本功的 id）, brief（一句帶空格的話：{faction}（目標）、{employer}（委託人）、{district}、{place}、{fixer}、{who}（那個人；who 欄的候選挑一位））, gives: { [面]: [連動的 id] } }
//   commission_modifier  { id, name, text, effect: { lock_face?: { stage, face }, stage?, also?, attached?, foes_plus?, alert_start?, …（M7-engine-followups-5 GP10 的鍵見 ModParts） } }
//   commission_link      { id, name, from: 面, to: 面, type: skip|ease|open, effect? }
// 內海面（M3-fixer-net；dev/adr/0018 第九節）：模板多選填的 net: { facility?, objectives?, airgap?, lace? }（見 NetTemplate）；階段的面列了 net 就生成內海那一面：
//   layer 照這件委託的內海階段數與順序（fixer_rule.net_layers）、encounter 同現實面的點數、分支至少一條強攻，加潛行（看 fixer_rule.net_branch_skills）與連動開出來的路、
//   主面是內海時最後一個階段的 objective 從模板的清單照種子抽（沒寫是下載、turns 3）、照 airgap 的機率把決定性的那一面加 locked_by 並保證前面有一個只開現實的階段給那個連動（隔離區）。
//   內海面的挑選一律用另一顆亂數（'commission_gen/<seed>/net'），沒有內海面的委託與以前一模一樣。
// 輿論面（M5-fixer-opinion；opinion.ts）：模板多選填的 opinion: { topic_kind, scores?, target_cell?, types?, from_links?, base?, results? } 與 stream_goals（直播目標的候選）；
//   階段的面列了 opinion 而且類型有 opinion 欄、世界裡有人登記 face.opinion 才生成輿論面（faces.opinion：分支 assault＋模板的 talk＋連動開的路＋踩點開的路，沒有潛行；
//   rounds 最後一個階段 6、其餘 4；gives 照連動）與副本的 opinion_setup（議題、對手、開場表）、links 的 op_major／op_minor／op_lost。沒有登記或類型沒有 opinion 欄時，每個階段的輿論選項拿掉
//   （主面是輿論的類型因此抽不到）。輿論面的挑選一律用另外的亂數（'commission_gen/<標籤>/opinion/…'、'…/stream'），沒有輿論面的委託與以前一模一樣。
// 規則（commission_rule/default 的另一部分，commission 的功能只讀它自己的欄位）：reward_range（每一級的報酬範圍）、scales_by_tier（每個信譽階給哪幾種規模）、
//   encounters（每一級的遭遇組合：normal 是一般的階段、last 是最後一個階段）。
//
// 幾個解讀（設計書沒寫死的）：
//   - 階段表照 COMMISSION_TEMPLATES：中型多一個 2a，插在第二階段前面（extra[0]）；大型是 2a 在前（extra[0]）、2b 在第二階段後面（extra[1]）。extra 的內容照表上 2a、2b 的順序寫。
//   - lock_face { stage, face }：那個階段鎖成只有這一個面（COMMISSIONS 7.1 節「鎖成只有一個面」）；stage 是生成之後的第幾階段（1 起算），不能是最後一個階段；
//     寫 pick 是生成時從有兩個面、不是最後的階段挑一個鎖得上的（M7-engine-followups-5 GP10）。
//   - 詞條的 stage（可選）：attached、foes_plus、foes_add 只加在那一個階段的現實面遭遇上；沒寫是每一個現實面的遭遇。stage 也可以寫 decisive（最後一個）、
//     pick（生成時挑一個有那一面的階段；用另一顆亂數 commission_gen/<標籤>/mods）；also 是同一個詞條作用在別的階段的那幾件事。
//     別的鍵（foes_minus、extra_encounter、reinforce、alert_rise、trace_start、trace_rise、checks、attack、寫了階段的 alert_start）寫進副本的 mod_fx（階段已經定好），副本照它算。
//   - attached 寫在那一面的 attached 欄位（[{ enemy, count }]），意思是掛在那一場遭遇的第一個敵人身上；副本開地圖時要照它寫進敵人的 UnitRef（commission/run.ts 的 foeRef）。
//   - 沒寫階段的 alert_start 加總之後寫在副本的 alert_start 欄位（可以負），出發（go）時併進警戒的起始值（夾在 0～100）。
//   - 類型的 decisive 是 scene、with 寫 target：換成「委託 id_target」，副本多寫 target: { id, faction }（M7-engine-followups-5 X4）。
//   - 連動的效果 stage 一律換成「這個連動接上的那個階段」（生成時才知道是哪一個）。
//   - 同一個 seed 的結果一模一樣；fixer.offers 的亂數把存檔亂數的游標固定在 0，這樣同一天之內不管中間擲了幾次骰，今天的委託都不變。

import type { ContentEntry, GameState, Kernel, OpinionOpenRow, SheetDef } from '../../core'
import { TYPE_ID_PREFIX, UNIT_RANKS, clone, compareText, deriveRng, isRecord, isSafeInt, opinionOpenProblems, repGrade, repTierOf, meterOf, typeShortCode } from '../../core'
import type { CommissionDef, FixerEntry, Offer, Reveal, UnknownItem } from './model'
import { CATS, cleanExtra, factionName, fixerNetRules, gradeOf, offerProblems, rewardExtraProblems } from './model'
import type { Cat } from './model'
import type { OpinionTemplate } from './opinion'
import {
  DEFENDING_KINDS, OPINION_KIND_NAME, buildOpinionSetup, fixerOpinionRules, opinionTemplateProblems, opponentIdFor, opponentStrength, scoresRowOf, streamGoalsProblem, valuableCells,
} from './opinion'
import type { ReachMap, ReachPick } from './reach'
import { compatible, reachPlan, reachWarnings, sightOfEntries, sightWarnings } from './reach'

export const TYPE_KIND = 'commission_type'
export const MODIFIER_KIND = 'commission_modifier'
export const LINK_KIND = 'commission_link'
/** 規則放在 commission 的規則表裡（id: default） */
export const GEN_RULE_KIND = 'commission_rule'
const COMMISSION_KIND = 'commission'
/** 直播目標（live 定義的內容種類；沒有人定義就不寫 stream_goals） */
const STREAM_GOAL_KIND = 'stream_goal'
/** 輿論戰打完給的結果連動（commission 的保留鍵）；模板的 opinion.results 寫進副本 links 的這三個 */
const OPINION_RESULT_IDS = ['op_major', 'op_minor', 'op_lost'] as const

export const GEN_FACES = ['meat', 'net', 'opinion'] as const
export type GenFace = (typeof GEN_FACES)[number]
const FACE_NAME: Record<GenFace, string> = { meat: '現實', net: '內海', opinion: '輿論' }
/** 別的面的玩法：有人登記這種活動才選得了（和 commission 一樣；M3、M5） */
const FACE_ACTIVITY: Record<Exclude<GenFace, 'meat'>, string> = { net: 'face.net', opinion: 'face.opinion' }
export const GEN_SCALES = ['small', 'medium', 'large'] as const
type Scale = (typeof GEN_SCALES)[number]
/** 連動的種類（commission 的 LINK_TYPES）：trouble 是麻煩（op_lost 這種不利的結果連動；一般的挑選不挑它） */
const LINK_TYPES = ['skip', 'ease', 'open', 'trouble'] as const
/** 輿論戰的結果連動（commission 的 OPINION_LINKS）：內容裡有這三個 id 的連動，是類型沒寫 opinion.results 時的共用預設；一般的挑選不挑它們（M7-engine-followups-4） */
const RESULT_LINK_IDS = { major: 'op_major', minor: 'op_minor', lost: 'op_lost' } as const
const LINK_EFFECT_KEYS = ['stage', 'encounter_half', 'foes_minus', 'skip_explore', 'alert_frozen', 'alert_start'] as const
const GOAL_KINDS = ['fight', 'reach', 'take', 'check', 'scene'] as const
/** 目標寫「站上去的標記」時用的字母（SITES 12.1 節的標記加保險箱與人質） */
const MARKS = ['E', 'T', 'D', 'C', 'G', 'K', 'X', '$', '&'] as const
const PLACEHOLDERS = ['faction', 'employer', 'district', 'place', 'fixer', 'who'] as const
type Rank = (typeof UNIT_RANKS)[number]

/** 每個中間人每天給幾件（工單：三件）。 */
export const OFFERS_PER_DAY = 3
/** 挑不到敵人的組合最多重抽幾次（還是不行就少給一件）。 */
export const GEN_RETRIES = 3
const UNKNOWN_MIN = 4
const UNKNOWN_MAX = 8
const LINKS_MIN = 2
const LINKS_MAX = 4
const MODIFIERS_MIN = 1
const MODIFIERS_MAX = 2
/** 踩點開出來的路最多放在幾個階段上 */
const SCOUT_BRANCH_MAX = 2

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0
const isFace = (v: unknown): v is GenFace => (GEN_FACES as readonly unknown[]).includes(v)
const isRank = (v: unknown): v is Rank => (UNIT_RANKS as readonly unknown[]).includes(v)
const isScale = (v: unknown): v is Scale => (GEN_SCALES as readonly unknown[]).includes(v)
const clamp = (n: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, n))

// ===================================================================================================================
// 內容的格式
// ===================================================================================================================

export interface StageTemplate {
  name?: string
  faces: GenFace[]
}

/** 場景的對象寫這個字：生成時換成這件委託的目標（「委託 id_target」；M7-engine-followups-5 X4） */
export const SCENE_TARGET = 'target'

/** 決定性的一步的寫法（COMMISSIONS 2.3 節的目標）；at 寫標記的字母，生成時換成那張圖上的標記 id；scene 的 with 寫 target 是這件委託的目標。 */
export interface DecisiveDef {
  kind: (typeof GOAL_KINDS)[number]
  at?: string
  basic?: string
  with?: string
  goal?: string
  nature?: string
}

/** 模板的內海參數（選填）：facility 是這一型內海面的設施（原樣寫進每個內海面）、objectives 是決定性的一步可以抽的目標種類、airgap 是隔離區的機率（0～1）、lace 是蕾絲的顏色。 */
export interface NetTemplate {
  facility?: string
  objectives?: string[]
  airgap?: number
  lace?: 'white' | 'pink' | 'black'
}
const NET_TEMPLATE_KEYS = ['facility', 'objectives', 'airgap', 'lace'] as const
const NET_OBJECTIVE_KINDS = ['download', 'seize', 'find', 'defeat', 'plant', 'extract'] as const
const NET_LACE_COLORS = ['white', 'pink', 'black'] as const
/** 內海的層給玩家看的名字（網內的一層；netrun 也有一份，這個功能不 import 它） */
const LAYER_NAME: Record<string, string> = { guest: '訪客層', staff: '員工層', control: '管理層', core: '核心層' }
const LACE_NAME: Record<string, string> = { white: '白蕾絲', pink: '粉蕾絲', black: '黑蕾絲' }

export interface TypeEntry extends ContentEntry {
  name: string
  main: GenFace
  /** 決定性的一步的寫法；主面是輿論的類型可以不寫（決定性的一步是贏下最後一場輿論戰） */
  decisive?: DecisiveDef
  stages: StageTemplate[]
  extra: StageTemplate[]
  branches: { stealth?: string; talk?: string }
  brief: string
  /** 這種委託裡的那個人的候選（護送要送的人、暗殺的目標；v0.1.7 決定 14、15）：生成時照種子挑一位，寫進副本的 who 與簡介的 {who} */
  who?: string[]
  gives: Partial<Record<GenFace, string[]>>
  net?: NetTemplate
  /** 這種委託常見的委託人（勢力的 id）；沒寫就從那一區的勢力抽（M4-core-part-ai：生成委託時寫進 commission.employer） */
  employers?: string[]
  /** 輿論面的參數（M5-fixer-opinion）：議題的類型、分數列、開場表、結果連動；階段的面列了 opinion 而類型沒寫這一欄時，那個輿論選項拿掉 */
  opinion?: OpinionTemplate
  /** 副本直播的目標候選（stream_goal 的 id）：生成時照種子挑一到三個寫進副本的 stream_goals（世界裡有人定義 stream_goal 才寫） */
  stream_goals?: string[]
}

/** 詞條效果作用的階段（M7-engine-followups-5 GP10）：第幾階段、decisive（最後一個）、pick（生成時挑一個有那一面的階段） */
export type ModStage = number | 'decisive' | 'pick'
/** 那一段副本自己擲的檢定改 DC：基本功對得上（沒寫是全部）、面對得上（沒寫是全部）的，DC + tier × 3 − bonus */
export interface ModCheck { skills?: string[]; face?: GenFace; tier?: number; bonus?: number }
/** 那一段的戰鬥裡我方的命中加減；寫了距離的只在範圍內算 */
export interface ModAttack { bonus: number; range_min?: number; range_max?: number }
/** 作用在一個階段（或每個階段）的那幾件事（ModifierEffect 與 also 共用） */
export interface ModParts {
  attached?: Array<{ enemy: string; count?: number }>
  foes_plus?: number
  /** 沒寫 stage：整件開始時的警戒加減（照舊）；寫了：那一段開始時 */
  alert_start?: number
  foes_minus?: number
  foes_add?: Rank[]
  extra_encounter?: { ranks: Rank[]; faction?: string }
  reinforce?: { faction?: string; count?: number }
  alert_rise?: number
  trace_start?: number
  trace_rise?: number
  checks?: ModCheck[]
  attack?: ModAttack
  /** 輿論戰的開場（M7-engine-C，GQ6 (a)；一列，格式見核心 opinionOpenProblems）：寫它的那一筆只能有它（別的鍵寫進 also） */
  opinion?: OpinionOpenRow
}
export interface ModifierEffect extends ModParts {
  lock_face?: { stage: number | 'pick'; face: GenFace }
  stage?: ModStage
  /** 同一個詞條作用在別的階段的那幾件事（stage 一定要寫；不能再有 lock_face、also） */
  also?: Array<ModParts & { stage: ModStage }>
}
/** 詞條的鍵（ModParts）：哪幾個在生成時就加進遭遇（不進 mod_fx） */
const MOD_PART_KEYS = ['attached', 'foes_plus', 'alert_start', 'foes_minus', 'foes_add', 'extra_encounter', 'reinforce', 'alert_rise', 'trace_start', 'trace_rise', 'checks', 'attack', 'opinion'] as const
const MOD_GEN_KEYS = ['attached', 'foes_plus', 'foes_add'] as const
const MOD_TOP_KEYS = [...MOD_PART_KEYS, 'lock_face', 'stage', 'also'] as const
/** 詞條的種類（COMMISSION_TEMPLATES「詞條」共通規則）：麻煩、機會、兩面 */
export const MODIFIER_KINDS = ['trouble', 'chance', 'both'] as const
/** 詞條作用在哪裡：全程、某一面、指定的階段（給簡報與 AI 看；引擎照 effect 做） */
export const MODIFIER_ON = ['all', 'face', 'stage'] as const

export interface ModifierEntry extends ContentEntry {
  name: string
  text: string
  effect: ModifierEffect
  // ---- 屬性（M7-engine-followups-4，DOC-L-fields 第 3 節第 6 條）：都選填；沒寫的照以前（每個詞條一樣的機會、不分類型） ----
  /** 種類：trouble 麻煩、chance 機會、both 兩面。第一個抽到麻煩時，第二個從機會與兩面裡抽的權重 ×2 */
  kind?: (typeof MODIFIER_KINDS)[number]
  /** 作用在：all 全程、face 某一面（face 寫哪一面）、stage 指定的階段 */
  on?: (typeof MODIFIER_ON)[number]
  face?: GenFace
  /** 適用：哪幾型委託（commission_type 的 id）、目標是哪幾個勢力、中間人在哪幾區、等級的範圍；沒寫的那一項不限。不符合的不進籤筒 */
  applies?: { types?: string[]; factions?: string[]; districts?: string[]; grade_min?: number; grade_max?: number }
  /** 權重（沒寫是 1；0 是不抽） */
  weight?: number
  /** 互斥：同一件不和這幾個詞條一起抽（寫在任何一邊都算） */
  excludes?: string[]
}

const isIdList = (v: unknown): v is string[] => Array.isArray(v) && v.every(isText)

/** 這個詞條這一件抽得到嗎（適用的條件）。 */
function modifierApplies(m: ModifierEntry, o: { type: string; faction: string; district: string; grade: number }): boolean {
  const a = m.applies
  if (!a) return true
  if (a.types && a.types.length > 0 && !a.types.includes(o.type)) return false
  if (a.factions && a.factions.length > 0 && !a.factions.includes(o.faction)) return false
  if (a.districts && a.districts.length > 0 && !a.districts.includes(o.district)) return false
  return (a.grade_min === undefined || o.grade >= a.grade_min) && (a.grade_max === undefined || o.grade <= a.grade_max)
}

const modifiersClash = (a: ModifierEntry, b: ModifierEntry): boolean => (a.excludes ?? []).includes(b.id) || (b.excludes ?? []).includes(a.id)

/** 一筆效果定好的階段（undefined 是每個階段） */
interface ModPlaced { stage: number | undefined; parts: ModParts }
const partsOf = (ef: ModParts & { stage?: unknown; lock_face?: unknown; also?: unknown }): ModParts =>
  Object.fromEntries(Object.entries(ef).filter(([key]) => (MOD_PART_KEYS as readonly string[]).includes(key))) as ModParts
/** 這筆效果要哪一面（挑 pick、decisive 的階段時看）：輿論的一列要輿論（M7-engine-C；那一筆只有它）；有現實的鍵要現實；只有追蹤度的鍵要內海；檢定只寫了一種面的照那一面；別的不限 */
function faceNeeded(p: ModParts): GenFace | undefined {
  if (p.opinion !== undefined) return 'opinion'
  const MEAT: Array<keyof ModParts> = ['attached', 'foes_plus', 'foes_minus', 'foes_add', 'extra_encounter', 'reinforce', 'alert_start', 'alert_rise', 'attack']
  if (MEAT.some((key) => p[key] !== undefined)) return 'meat'
  if (p.trace_start !== undefined || p.trace_rise !== undefined) return 'net'
  const faces = new Set((p.checks ?? []).map((c) => c.face))
  return faces.size === 1 ? [...faces][0] : undefined
}

export interface LinkEntry extends ContentEntry {
  name: string
  /** 哪一面做了這件事：一個面或幾個面（M7-engine-followups-4，import-plan S2：兩面都給的寫陣列；類型的 gives 再照面限制） */
  from: GenFace | GenFace[]
  /** 幫到後面哪一面的階段：一個面或幾個面 */
  to: GenFace | GenFace[]
  type: (typeof LINK_TYPES)[number]
  effect?: Record<string, unknown>
  /** 大勝才給：輿論面給它時，小勝不給（照平手）。commission 的 LinkDef.major_only */
  major_only?: true
}

/** 連動的 from、to 寫一個面或面的陣列：都當陣列看。 */
export const linkFaces = (v: GenFace | readonly GenFace[]): GenFace[] => (Array.isArray(v) ? [...v] : [v as GenFace])

/**
 * 連動沒寫效果時，生成照種類與幫到的那一面給的預設效果（0lf-A；dev/adr/0135；COMMISSIONS 第 4 節「代勞」「減壓」那兩列的近似）。
 * 正式包的 commission_link 都只寫了 id、name、from、to、type，沒有 effect：以前生成的委託拿到代勞、減壓之後什麼都不會發生（右欄照樣寫「用掉了」）。
 *   代勞（skip）：不必探索——現實面出發就站在這一段的守衛旁邊（沒有守衛時站在 ★ 旁邊），內海面直接到閘門前面（netrun 的 fx.skip）。
 *   減壓（ease）：遭遇少一個（至少留一個）；現實面另外這一段開始時警戒 −10，內海面追蹤度的上升減半。
 *   開路（open）的效果是生成時開出來的那條分支（via_<id>），麻煩（trouble）不挑；幫到輿論面的照類型模板的 opinion.from_links。這三種不給預設。
 * 和委託副本裡事件給的連動（commission 的 EVENT_LINK_EFFECT）是同一個意思；功能之間不 import，這裡另寫一份。
 */
export const GEN_LINK_EFFECT: Readonly<Partial<Record<(typeof LINK_TYPES)[number], Partial<Record<GenFace, Readonly<Record<string, unknown>>>>>>> = {
  skip: { meat: { skip_explore: true }, net: { skip_explore: true } },
  ease: { meat: { foes_minus: 1, alert_start: -10 }, net: { foes_minus: 1, trace_half: true } },
}

/**
 * 生成的委託裡一個連動的效果：寫了效果（stage 以外至少一個鍵）就照寫的；沒寫就照 GEN_LINK_EFFECT 的預設。stage 一律換成接上的那個階段（to）。
 * 兩樣都沒有（開路、麻煩、幫到輿論面）是 undefined（不寫 effect）。
 */
export function linkEffectOf(link: Pick<LinkEntry, 'type' | 'effect'>, toFace: GenFace, to: number): Record<string, unknown> | undefined {
  const own = isRecord(link.effect) && Object.keys(link.effect).some((key) => key !== 'stage') ? link.effect : undefined
  const base = own ?? GEN_LINK_EFFECT[link.type]?.[toFace]
  return base ? { ...clone(base), stage: to } : undefined
}
const faceListOk = (v: unknown): boolean => isFace(v) || (Array.isArray(v) && v.length > 0 && v.every(isFace) && new Set(v).size === v.length)

const stageTemplateProblems = (s: unknown, at: string): string[] => {
  if (!isRecord(s)) return [`${at} 要是 { name?, faces }`]
  const p: string[] = []
  if (s.name !== undefined && !isText(s.name)) p.push(`${at}.name 要是文字`)
  if (!Array.isArray(s.faces) || s.faces.length === 0) p.push(`${at}.faces 要是至少一個面的陣列`)
  else {
    if (!s.faces.every(isFace)) p.push(`${at}.faces 的每一項只能是 ${GEN_FACES.join('、')}`)
    else if (new Set(s.faces).size !== s.faces.length) p.push(`${at}.faces 有重複的面`)
  }
  return p
}

function decisiveProblems(d: unknown, main: unknown): string[] {
  if (!isRecord(d)) return ['decisive 要是 { kind, ... }（決定性的一步：目標的寫法）']
  if (!(GOAL_KINDS as readonly unknown[]).includes(d.kind)) return [`decisive.kind 只能是 ${GOAL_KINDS.join('、')}`]
  const p: string[] = []
  if (d.kind === 'reach' || d.kind === 'take' || d.kind === 'check') {
    if (!(typeof d.at === 'string' && (MARKS as readonly string[]).includes(d.at))) p.push(`decisive.at 要是標記的字母（${MARKS.join('、')}），生成時換成那張圖上的標記`)
    if (main !== 'meat') p.push('decisive 要站上標記的目標只有現實面的圖才有標記：主面不是現實時只能寫 fight 或 scene')
  }
  if (d.kind === 'check' && !isText(d.basic)) p.push('decisive.basic 要是基本功的 id')
  if (d.kind === 'scene') {
    if (!isText(d.with)) p.push('decisive.with 要是角色的 id（場景的對象）')
    if (!isText(d.goal)) p.push('decisive.goal 要是場景的目的（info、please、obey、stall、footage）')
    if (d.nature !== undefined && !isText(d.nature)) p.push('decisive.nature 要是文字')
  }
  return p
}

function netTemplateProblems(n: unknown): string[] {
  if (!isRecord(n)) return ['net 要是 { facility?, objectives?, airgap?, lace? }']
  const p: string[] = []
  for (const key of Object.keys(n)) if (!(NET_TEMPLATE_KEYS as readonly string[]).includes(key)) p.push(`net.${key} 不是可以用的鍵（${NET_TEMPLATE_KEYS.join('、')}）`)
  if (n.facility !== undefined && !isText(n.facility)) p.push('net.facility 要是文字')
  if (n.objectives !== undefined && !(Array.isArray(n.objectives) && n.objectives.length > 0 && n.objectives.every((o) => (NET_OBJECTIVE_KINDS as readonly unknown[]).includes(o)))) p.push(`net.objectives 要是至少一個目標種類的陣列（${NET_OBJECTIVE_KINDS.join('、')}）`)
  if (n.airgap !== undefined && !(typeof n.airgap === 'number' && Number.isFinite(n.airgap) && n.airgap >= 0 && n.airgap <= 1)) p.push('net.airgap 要是 0～1 的機率')
  if (n.lace !== undefined && !(NET_LACE_COLORS as readonly unknown[]).includes(n.lace)) p.push(`net.lace 只能是 ${NET_LACE_COLORS.join('、')}`)
  return p
}

/** 一種類型的模板格式問題（一條一句）。 */
export function typeProblems(e: Record<string, unknown>): string[] {
  const p: string[] = []
  if (!isText(e.name)) p.push('name 要是文字')
  if (!isFace(e.main)) p.push(`main 只能是 ${GEN_FACES.join('、')}`)
  if (!(e.decisive === undefined && e.main === 'opinion')) p.push(...decisiveProblems(e.decisive, e.main))
  if (!Array.isArray(e.stages) || e.stages.length !== 3) p.push('stages 要剛好三個階段（小型的樣子；COMMISSIONS 7.1 節）')
  else {
    e.stages.forEach((s: unknown, i: number) => p.push(...stageTemplateProblems(s, `stages[${i}]`)))
    const last = e.stages[2] as { faces?: unknown } | undefined
    if (isFace(e.main) && isRecord(last) && Array.isArray(last.faces) && !(last.faces.length === 1 && last.faces[0] === e.main)) p.push(`stages[2]：最後一個階段只有主面（${String(e.main)}）`)
    // 每個副本至少有一個階段可選兩個以上的面（沒有選擇的類型，例如網內打撈，除外：三個階段加多出來的階段都只有一個面）
    const base = e.stages as Array<{ faces?: unknown[] }>
    const everyStage = [...base, ...(Array.isArray(e.extra) ? (e.extra as Array<{ faces?: unknown[] }>) : [])]
    const noChoice = everyStage.every((s) => isRecord(s) && Array.isArray(s.faces) && s.faces.length === 1)
    if (!noChoice && !base.slice(0, 2).some((s) => isRecord(s) && Array.isArray(s.faces) && s.faces.length >= 2)) p.push('前兩個階段至少要有一個可以選兩個以上的面（小型的副本也要有一次選擇）')
  }
  if (!Array.isArray(e.extra) || e.extra.length > 2) p.push('extra 要是最多兩個階段的陣列（中型用一個、大型用兩個）')
  else e.extra.forEach((s: unknown, i: number) => p.push(...stageTemplateProblems(s, `extra[${i}]`)))
  if (!isRecord(e.branches)) p.push('branches 要是 { stealth?, talk? }（基本功的 id；沒有就寫空物件）')
  else {
    for (const key of Object.keys(e.branches)) if (key !== 'stealth' && key !== 'talk') p.push(`branches.${key} 不是可以用的鍵（stealth、talk）`)
    for (const key of ['stealth', 'talk'] as const) if (e.branches[key] !== undefined && !isText(e.branches[key])) p.push(`branches.${key} 要是基本功的 id`)
  }
  if (e.net !== undefined) p.push(...netTemplateProblems(e.net))
  if (e.employers !== undefined && !(Array.isArray(e.employers) && e.employers.length > 0 && e.employers.every(isText))) p.push('employers 要是至少一個勢力 id 的陣列（這種委託常見的委託人）')
  if (e.opinion !== undefined) p.push(...opinionTemplateProblems(e.opinion))
  else if (e.main === 'opinion') p.push('主面是輿論的類型要寫 opinion（議題的類型 topic_kind、分數、開場表、結果連動；M5-fixer-opinion）')
  if (e.who !== undefined && !(Array.isArray(e.who) && e.who.length > 0 && e.who.every(isText))) p.push('who 要是至少一個人的陣列（文字；護送要送的人、暗殺的目標）')
  if (e.stream_goals !== undefined) { const m = streamGoalsProblem(e.stream_goals); if (m) p.push(m) }
  if (!isText(e.brief)) p.push('brief 要是一句帶空格的話')
  else {
    for (const m of e.brief.matchAll(/\{([^{}]*)\}/g)) if (!(PLACEHOLDERS as readonly string[]).includes(m[1]!)) p.push(`brief 的空格 {${m[1]}} 不認得（可以用 ${PLACEHOLDERS.map((x) => `{${x}}`).join('、')}）`)
  }
  if (!isRecord(e.gives)) p.push('gives 要是 { 面: [連動的 id] }（沒有就寫空物件）')
  else {
    for (const [face, list] of Object.entries(e.gives)) {
      if (!isFace(face)) p.push(`gives.${face}：面只能是 ${GEN_FACES.join('、')}`)
      else if (!Array.isArray(list) || !list.every(isText)) p.push(`gives.${face} 要是連動的 id 的陣列`)
    }
  }
  return p
}

const isModStage = (v: unknown): v is ModStage => (isSafeInt(v) && v >= 1) || v === 'decisive' || v === 'pick'
const intIn = (v: unknown, lo: number, hi: number): boolean => isSafeInt(v) && v >= lo && v <= hi
const isModRanks = (v: unknown, max = 4): v is Rank[] => Array.isArray(v) && v.length >= 1 && v.length <= max && v.every(isRank)

/** 詞條一個階段的那幾件事（ModParts）的格式（M7-engine-followups-5 GP10）。 */
function modPartProblems(ef: Record<string, unknown>, at: string): string[] {
  const p: string[] = []
  if (ef.attached !== undefined) {
    if (!Array.isArray(ef.attached) || ef.attached.length === 0 || !ef.attached.every((a) => isRecord(a) && isText(a.enemy) && (a.count === undefined || intIn(a.count, 1, 4)))) {
      p.push(`${at}.attached 要是 [{ enemy, count? }]（至少一台；count 是 1～4，同 enemies 的 attached）`)
    }
  }
  if (ef.foes_plus !== undefined && !intIn(ef.foes_plus, 1, 4)) p.push(`${at}.foes_plus 要是 1～4 的整數`)
  if (ef.foes_minus !== undefined && !intIn(ef.foes_minus, 1, 4)) p.push(`${at}.foes_minus 要是 1～4 的整數（遭遇少幾個，至少留一個）`)
  if (ef.foes_add !== undefined && !isModRanks(ef.foes_add)) p.push(`${at}.foes_add 要是位階的陣列（${UNIT_RANKS.join('、')}；1～4 個）`)
  if (ef.extra_encounter !== undefined) {
    const x = ef.extra_encounter
    if (!isRecord(x) || !isModRanks(x.ranks) || (x.faction !== undefined && !isText(x.faction)) || Object.keys(x).some((key) => key !== 'ranks' && key !== 'faction')) {
      p.push(`${at}.extra_encounter 要是 { ranks: 位階的陣列（1～4 個）, faction?: 勢力 }（多一場遭遇，放在第二個保全崗）`)
    }
  }
  if (ef.reinforce !== undefined) {
    const r = ef.reinforce
    if (!isRecord(r) || Object.keys(r).length === 0 || (r.faction !== undefined && !isText(r.faction)) || (r.count !== undefined && !intIn(r.count, 0, 4)) || Object.keys(r).some((key) => key !== 'faction' && key !== 'count')) {
      p.push(`${at}.reinforce 要是 { faction?: 勢力, count?: 0～4 }（至少寫一個；count 0 是那一段沒有增援）`)
    }
  }
  if (ef.alert_start !== undefined && !intIn(ef.alert_start, -100, 100)) p.push(`${at}.alert_start 要是 −100～100 的整數`)
  if (ef.alert_rise !== undefined && !intIn(ef.alert_rise, -20, 20)) p.push(`${at}.alert_rise 要是 −20～20 的整數（警戒每次上漲加減）`)
  if (ef.trace_start !== undefined && !intIn(ef.trace_start, -100, 100)) p.push(`${at}.trace_start 要是 −100～100 的整數`)
  if (ef.trace_rise !== undefined && !intIn(ef.trace_rise, -10, 10)) p.push(`${at}.trace_rise 要是 −10～10 的整數（追蹤度每次上升加減）`)
  if (ef.checks !== undefined) {
    const ok = Array.isArray(ef.checks) && ef.checks.length > 0 && ef.checks.every((c) => isRecord(c)
      && Object.keys(c).every((key) => ['skills', 'face', 'tier', 'bonus'].includes(key))
      && (c.tier !== undefined || c.bonus !== undefined)
      && (c.skills === undefined || (isIdList(c.skills) && c.skills.length > 0)) && (c.face === undefined || isFace(c.face))
      && (c.tier === undefined || intIn(c.tier, -2, 2)) && (c.bonus === undefined || intIn(c.bonus, -5, 5)))
    if (!ok) p.push(`${at}.checks 要是 [{ skills?: 基本功的陣列, face?: 面, tier?: −2～2, bonus?: −5～5 }]（tier 與 bonus 至少寫一個）`)
  }
  if (ef.attack !== undefined) {
    const a = ef.attack
    const ok = isRecord(a) && intIn(a.bonus, -5, 5) && Object.keys(a).every((key) => ['bonus', 'range_min', 'range_max'].includes(key))
      && (a.range_min === undefined || intIn(a.range_min, 1, 99)) && (a.range_max === undefined || intIn(a.range_max, 1, 99))
      && !(isSafeInt(a.range_min) && isSafeInt(a.range_max) && a.range_min > a.range_max)
    if (!ok) p.push(`${at}.attack 要是 { bonus: −5～5, range_min?: 格數, range_max?: 格數 }`)
  }
  if (ef.opinion !== undefined) {
    p.push(...opinionOpenProblems(ef.opinion, `${at}.opinion`))
    const others = (MOD_PART_KEYS as readonly string[]).filter((key) => key !== 'opinion' && ef[key] !== undefined)
    if (others.length > 0) p.push(`${at}.opinion 要單獨寫在一筆（${others.join('、')} 寫進 also）：作用的面不同`)
  }
  return p
}

export function modifierProblems(e: Record<string, unknown>): string[] {
  const p: string[] = []
  if (!isText(e.name)) p.push('name 要是文字')
  if (!isText(e.text)) p.push('text 要是文字（給玩家看的說明）')
  if (!isRecord(e.effect)) return [...p, 'effect 要是物件（沒有機制效果就寫空物件）']
  const ef = e.effect
  for (const key of Object.keys(ef)) if (!(MOD_TOP_KEYS as readonly string[]).includes(key)) p.push(`effect.${key} 不是可以用的鍵（${MOD_TOP_KEYS.join('、')}）`)
  if (ef.lock_face !== undefined) {
    const l = ef.lock_face
    if (!isRecord(l) || !((isSafeInt(l.stage) && l.stage >= 1) || l.stage === 'pick') || !isFace(l.face)) p.push('effect.lock_face 要是 { stage: 第幾階段或 pick, face: 面 }（那個階段只剩這一面）')
  }
  if (ef.stage !== undefined && !isModStage(ef.stage)) p.push('effect.stage 要是第幾階段（1 起算）、decisive（決定性的階段）或 pick（生成時挑一個）')
  p.push(...modPartProblems(ef, 'effect'))
  if (ef.also !== undefined) {
    if (!Array.isArray(ef.also) || ef.also.length === 0) p.push('effect.also 要是 [{ stage, …鍵 }]（至少一筆）')
    else ef.also.forEach((a: unknown, i: number) => {
      const at = `effect.also[${i}]`
      if (!isRecord(a)) return void p.push(`${at} 要是 { stage, …鍵 }`)
      for (const key of Object.keys(a)) if (key !== 'stage' && !(MOD_PART_KEYS as readonly string[]).includes(key)) p.push(`${at}.${key} 不是可以用的鍵（stage、${MOD_PART_KEYS.join('、')}；lock_face、also 不能寫在這裡）`)
      if (!isModStage(a.stage)) p.push(`${at}.stage 要寫：第幾階段、decisive 或 pick`)
      p.push(...modPartProblems(a, at))
    })
  }
  if (e.kind !== undefined && !(MODIFIER_KINDS as readonly unknown[]).includes(e.kind)) p.push(`kind 只能是 ${MODIFIER_KINDS.join('、')}（麻煩、機會、兩面）`)
  if (e.on !== undefined && !(MODIFIER_ON as readonly unknown[]).includes(e.on)) p.push(`on 只能是 ${MODIFIER_ON.join('、')}（全程、某一面、指定的階段）`)
  if (e.face !== undefined && !isFace(e.face)) p.push(`face 只能是 ${GEN_FACES.join('、')}`)
  if (e.applies !== undefined) {
    const a = e.applies
    if (!isRecord(a)) p.push('applies 要是 { types?, factions?, districts?, grade_min?, grade_max? }')
    else {
      for (const key of Object.keys(a)) if (!['types', 'factions', 'districts', 'grade_min', 'grade_max'].includes(key)) p.push(`applies.${key} 不是可以用的鍵（types、factions、districts、grade_min、grade_max）`)
      for (const key of ['types', 'factions', 'districts'] as const) if (a[key] !== undefined && !isIdList(a[key])) p.push(`applies.${key} 要是 id 的陣列`)
      for (const key of ['grade_min', 'grade_max'] as const) if (a[key] !== undefined && !(isSafeInt(a[key]) && a[key] >= 1 && a[key] <= 5)) p.push(`applies.${key} 要是 1～5 的整數`)
      if (isSafeInt(a.grade_min) && isSafeInt(a.grade_max) && a.grade_min > a.grade_max) p.push('applies.grade_min 不能大於 grade_max')
    }
  }
  if (e.weight !== undefined && !(typeof e.weight === 'number' && Number.isFinite(e.weight) && e.weight >= 0 && e.weight <= 100)) p.push('weight 要是 0～100 的數字（權重；0 是不抽）')
  if (e.excludes !== undefined && !isIdList(e.excludes)) p.push('excludes 要是詞條 id 的陣列（互斥）')
  return p
}

export function linkProblems(e: Record<string, unknown>): string[] {
  const p: string[] = []
  if (!isText(e.name)) p.push('name 要是給玩家看的名字')
  if (!faceListOk(e.from)) p.push(`from 只能是 ${GEN_FACES.join('、')} 其中一個，或不重複的幾個寫成陣列（哪一面做了這件事）`)
  if (!faceListOk(e.to)) p.push(`to 只能是 ${GEN_FACES.join('、')} 其中一個，或不重複的幾個寫成陣列（幫到後面哪一面的階段）`)
  if (!(LINK_TYPES as readonly unknown[]).includes(e.type)) p.push(`type 只能是 ${LINK_TYPES.join('、')}`)
  if (e.major_only !== undefined && e.major_only !== true) p.push('major_only 只能寫 true（大勝才給）')
  if (e.effect !== undefined) {
    if (!isRecord(e.effect)) p.push('effect 要是物件')
    else {
      const ef = e.effect
      for (const key of Object.keys(ef)) if (!(LINK_EFFECT_KEYS as readonly string[]).includes(key)) p.push(`effect.${key} 不是可以用的鍵（${LINK_EFFECT_KEYS.join('、')}）`)
      if (ef.foes_minus !== undefined && !(isSafeInt(ef.foes_minus) && ef.foes_minus >= 0)) p.push('effect.foes_minus 要是 0 以上的整數')
      if (ef.alert_start !== undefined && !(isSafeInt(ef.alert_start) && Math.abs(ef.alert_start) <= 100)) p.push('effect.alert_start 要是 −100～100 的整數')
      for (const key of ['encounter_half', 'skip_explore', 'alert_frozen'] as const) if (ef[key] !== undefined && typeof ef[key] !== 'boolean') p.push(`effect.${key} 要是 true 或 false`)
    }
  }
  return p
}

// ===================================================================================================================
// 規則（commission_rule 的另一部分）
// ===================================================================================================================

export interface GenRules {
  /** 每一級（1～5）的報酬範圍（現金的全額，中間人還沒抽成） */
  reward_range: Record<number, [number, number]>
  /** 每個信譽階（0～5）給哪幾種規模 */
  scales_by_tier: Scale[][]
  /** 每一級的遭遇組合：一般的階段、最後一個階段各一組（ENEMIES 第 13 節：一般 4 點、首領戰 8 點） */
  encounters: Record<number, { normal: Rank[]; last: Rank[] }>
}

// 遭遇的組合照 ENEMIES 第 13 節的點數（雜兵 1、精英 2.5、首領 5）：預算固定，每一級都一樣——一般 4 點（四個雜兵）、首領戰 8 點（一個首領加三個雜兵）。
// I 級沒有首領：首領戰改成兩個精英加兩個雜兵（COMMISSION_TEMPLATES「遭遇的寫法」，點數照算，7 點）。
const MINIONS: Rank[] = ['minion', 'minion', 'minion', 'minion']
const BOSS: Rank[] = ['boss', 'minion', 'minion', 'minion']

// 報酬範圍照 COMMISSION_TEMPLATES 的表：基準（I 400、II 1,200、III 4,000、IV 13,000、V 40,000）× 規模係數，下限是小型（×0.6）、上限是大型（×1.8）
export const DEFAULT_GEN_RULES: GenRules = {
  reward_range: { 1: [240, 720], 2: [720, 2160], 3: [2400, 7200], 4: [7800, 23400], 5: [24000, 72000] },
  scales_by_tier: [['small'], ['small'], ['small', 'medium'], ['small', 'medium', 'large'], ['medium', 'large'], ['medium', 'large']],
  encounters: {
    1: { normal: MINIONS, last: ['elite', 'elite', 'minion', 'minion'] },
    2: { normal: MINIONS, last: BOSS },
    3: { normal: MINIONS, last: BOSS },
    4: { normal: MINIONS, last: BOSS },
    5: { normal: MINIONS, last: BOSS },
  },
}

/** 規模在報酬範圍裡的位置（小的偏下、大的偏上）；報酬一定落在範圍裡。 */
const SCALE_POS: Record<Scale, [number, number]> = { small: [0, 0.4], medium: [0.3, 0.7], large: [0.6, 1] }

const isRange = (v: unknown): v is [number, number] => Array.isArray(v) && v.length === 2 && isSafeInt(v[0]) && isSafeInt(v[1]) && v[0] >= 0 && v[0] <= v[1]
const isRankList = (v: unknown): v is Rank[] => Array.isArray(v) && v.length > 0 && v.every(isRank)

/** 規則裡生成的那幾個欄位的問題（commission 的功能只檢查它自己的欄位，這幾個由這裡檢查）。 */
export function genRuleProblems(e: Record<string, unknown>): string[] {
  const p: string[] = []
  if (e.reward_range !== undefined) {
    if (!isRecord(e.reward_range)) p.push('reward_range 要是 { 等級: [最少, 最多] }')
    else for (const [g, r] of Object.entries(e.reward_range)) if (!(/^[1-5]$/.test(g) && isRange(r))) p.push(`reward_range.${g} 要是 1～5 級的 [最少, 最多]（0 以上的整數，最少不大於最多）`)
  }
  if (e.scales_by_tier !== undefined) {
    const t = e.scales_by_tier
    const rows = Array.isArray(t) ? t.map((v, i) => [String(i), v] as const) : isRecord(t) ? Object.entries(t) : null
    if (!rows) p.push('scales_by_tier 要是每個信譽階（0～5）一列的陣列或物件')
    else for (const [i, v] of rows) if (!(/^[0-5]$/.test(i) && Array.isArray(v) && v.length > 0 && v.every(isScale))) p.push(`scales_by_tier.${i} 要是第 0～5 階的規模清單（${GEN_SCALES.join('、')}，至少一種）`)
  }
  if (e.encounters !== undefined) {
    if (!isRecord(e.encounters)) p.push('encounters 要是 { 等級: { normal, last } }')
    else {
      for (const [g, v] of Object.entries(e.encounters)) {
        if (!/^[1-5]$/.test(g) || !isRecord(v)) { p.push(`encounters.${g} 要是 1～5 級的 { normal?, last? }`); continue }
        for (const key of ['normal', 'last'] as const) if (v[key] !== undefined && !isRankList(v[key])) p.push(`encounters.${g}.${key} 要是位階的陣列（${UNIT_RANKS.join('、')}，至少一個）`)
      }
    }
  }
  return p
}

/** 現在生效的生成規則：資料 commission_rule/default 蓋掉內建的預設（格式不對的項目忽略）。 */
export function genRules(k: Pick<Kernel, 'content'>): GenRules {
  const out: GenRules = { reward_range: { ...DEFAULT_GEN_RULES.reward_range }, scales_by_tier: DEFAULT_GEN_RULES.scales_by_tier.map((r) => [...r]), encounters: clone(DEFAULT_GEN_RULES.encounters) }
  const e = k.content.get<ContentEntry & Record<string, unknown>>(GEN_RULE_KIND, 'default')
  if (!e) return out
  if (isRecord(e.reward_range)) for (const [g, r] of Object.entries(e.reward_range)) if (/^[1-5]$/.test(g) && isRange(r)) out.reward_range[Number(g)] = [r[0], r[1]]
  const t = e.scales_by_tier
  const rows = Array.isArray(t) ? t.map((v, i) => [String(i), v] as const) : isRecord(t) ? Object.entries(t) : []
  for (const [i, v] of rows) if (/^[0-5]$/.test(i) && Array.isArray(v) && v.length > 0 && v.every(isScale)) out.scales_by_tier[Number(i)] = [...v]
  if (isRecord(e.encounters)) {
    for (const [g, v] of Object.entries(e.encounters)) {
      if (!/^[1-5]$/.test(g) || !isRecord(v)) continue
      const cur = out.encounters[Number(g)]!
      if (isRankList(v.normal)) cur.normal = [...v.normal]
      if (isRankList(v.last)) cur.last = [...v.last]
    }
  }
  return out
}

// ===================================================================================================================
// 載入之後的檢查
// ===================================================================================================================

/**
 * 載入之後查模板（給功能的 ready 用；一條一句）：每一種類型最後一個階段只有主面、每個階段至少一個面、decisive 寫得出目標（格式在內容種類的檢查裡一起做，
 * 這裡再查要看別的內容才查得到的：gives 的連動在不在、詞條的敵人在不在、規則的那幾個欄位）。
 */
export function genProblems(k: Pick<Kernel, 'content'>): string[] {
  const p: string[] = []
  const links = new Set(k.content.list(LINK_KIND).map((l) => l.id))
  for (const t of k.content.list<TypeEntry>(TYPE_KIND)) {
    for (const m of typeProblems(t as unknown as Record<string, unknown>)) p.push(`${TYPE_KIND}/${t.id}：${m}`)
    if (isRecord(t.gives)) {
      for (const [face, list] of Object.entries(t.gives)) {
        if (Array.isArray(list)) for (const id of list) if (isText(id) && !links.has(id)) p.push(`${TYPE_KIND}/${t.id}：gives.${face} 的連動 ${id} 在 ${LINK_KIND} 裡查不到`)
      }
    }
    if (Array.isArray(t.employers) && k.content.hasKind('faction')) {
      for (const id of t.employers) if (isText(id) && !k.content.has('faction', id)) p.push(`${TYPE_KIND}/${t.id}：employers 的勢力 ${id} 查不到`)
    }
    if (isRecord(t.opinion) && opinionTemplateProblems(t.opinion).length === 0) {
      const o = t.opinion as OpinionTemplate
      // 分數列的 id 要查得到（資料的 topic_kind 或規則表的預設列）；開場表指到的連動要在常見的連動裡，或是三個結果連動
      if (isText(o.scores) && scoresRowOf(k, fixerOpinionRules(k), o.scores) === null) p.push(`${TYPE_KIND}/${t.id}：opinion.scores 的分數列 ${o.scores} 查不到（topic_kind 內容或 fixer_rule 的 opinion.presets）`)
      for (const l of o.from_links ?? []) {
        if (!links.has(l.link) && !(OPINION_RESULT_IDS as readonly string[]).includes(l.link)) p.push(`${TYPE_KIND}/${t.id}：opinion.from_links 的連動 ${l.link} 在 ${LINK_KIND} 裡查不到`)
      }
    }
    if (Array.isArray(t.stream_goals) && k.content.hasKind(STREAM_GOAL_KIND)) {
      for (const id of t.stream_goals) if (isText(id) && !k.content.has(STREAM_GOAL_KIND, id)) p.push(`${TYPE_KIND}/${t.id}：stream_goals 的直播目標 ${id} 查不到`)
    }
  }
  if (k.content.hasKind('enemy')) {
    for (const m of k.content.list<ModifierEntry>(MODIFIER_KIND)) {
      for (const a of m.effect?.attached ?? []) if (isText(a?.enemy) && !k.content.has('enemy', a.enemy)) p.push(`${MODIFIER_KIND}/${m.id}：attached 的敵人 ${a.enemy} 查不到`)
    }
  }
  const rule = k.content.get<ContentEntry & Record<string, unknown>>(GEN_RULE_KIND, 'default')
  if (rule) for (const m of genRuleProblems(rule)) p.push(`${GEN_RULE_KIND}/default：${m}`)
  return p
}

/**
 * 載入警告（不擋載入）：有現實面階段（stages 或 extra 的 faces 含 meat）的委託類型，所有 special_map 的 fits 都不含它（短碼或全 id 都算），
 * 這一型現實面生成時沒有地圖可放，會一直生不出來。一型一句。
 * 另外（FIX-reach，reach.ts）：fits 非空的地圖，某個入口連憑證、撬鎖、接管都走不到崗或目標時，一個入口一句（生成時不會挑那個入口；0ci）。
 */
export function genWarnings(k: Pick<Kernel, 'content'>): string[] {
  const maps = k.content.list<MapEntry>('special_map')
  const types = k.content.list<TypeEntry>(TYPE_KIND)
  const out: string[] = []
  for (const t of types) {
    const stages = [...(Array.isArray(t.stages) ? t.stages : []), ...(Array.isArray(t.extra) ? t.extra : [])]
    const hasMeat = stages.some((s) => Array.isArray(s?.faces) && s.faces.includes('meat'))
    if (hasMeat && !maps.some((m) => mapFitsType(m, t.id))) {
      out.push(`${TYPE_KIND}/${t.id}：有現實面的階段，但所有 special_map 的 fits 都不含它（短碼 ${typeShortCode(t.id)} 或全 id 都沒有），現實面沒有地圖可放，這一型生不出來`)
    }
  }
  // 可達性（FIX-reach）：fits 非空的地圖，每個入口走不走得到崗（G）與這張圖會當目標的標記（fits 含的類型的 decisive.at）；連憑證、撬鎖、接管都到不了才警告
  for (const m of maps) {
    if (!Array.isArray(m.fits) || m.fits.length === 0) continue
    const marks = new Set<string>()
    for (const t of types) if (t.main === 'meat' && typeof t.decisive?.at === 'string' && mapFitsType(m, t.id)) marks.add(t.decisive.at)
    out.push(...reachWarnings(m as unknown as ReachMap, [...marks].sort()))
    out.push(...sightWarnings(m as unknown as ReachMap, k.content))
  }
  return out
}

// ===================================================================================================================
// 生成
// ===================================================================================================================

/** 地圖（內容種類 special_map）裡生成要用的幾個欄位。 */
interface MapEntry extends ContentEntry {
  name?: string
  fits?: string[]
  district_weight?: Record<string, number>
  sheets: Array<{ id: string; name?: string; cells?: Array<{ id: string; mark: string; name?: string; at?: readonly [number, number] }> }>
}

// 委託類型 id 的前綴與短碼搬到核心（core/content/kinds.ts；事件的 where.kind 也要用），這裡照樣給 index.ts 出去。
export { TYPE_ID_PREFIX, typeShortCode }
/** 地圖的 `fits` 有沒有這個類型：每一項可以寫短碼或全 id（全 id 是示意世界與玩家的包的寫法）。所有拿 fits 比對類型的地方都用這一個。 */
export const mapFitsType = (m: { fits?: unknown }, typeId: string): boolean => {
  if (!Array.isArray(m.fits)) return false
  const short = typeShortCode(typeId)
  return m.fits.some((f) => f === typeId || f === short)
}

/** 現在有人登記玩法的面：現實一定有（副本自己玩）；內海、輿論要有人登記那種活動（M3、M5）。 */
export function registeredFaces(k: Pick<Kernel, 'activity'>): GenFace[] {
  return GEN_FACES.filter((f) => f === 'meat' || !!k.activity.get(FACE_ACTIVITY[f]))
}

const playable = (faces: readonly GenFace[], reg: readonly GenFace[]): boolean => faces.some((f) => reg.includes(f))

/**
 * 這一型現在玩得了的面：輿論面要有人登記 face.opinion，而且類型有 opinion 欄（沒有欄位就組不出 opinion_setup）；內海照舊（沒登記也列著）。
 * 玩不了的輿論面從每個階段拿掉：主面是輿論的類型每個階段都剩不到面，所以抽不到。
 */
export const facesOf = (type: Pick<TypeEntry, 'opinion'>, reg: readonly GenFace[]): GenFace[] => reg.filter((f) => f !== 'opinion' || type.opinion !== undefined)
const keepFaces = (faces: readonly GenFace[], reg: readonly GenFace[]): GenFace[] => faces.filter((f) => f !== 'opinion' || reg.includes('opinion'))

/** 這個規模的階段怎麼排（COMMISSION_TEMPLATES 的階段表：中型是 1、2a、2、★，大型是 1、2a、2、2b、★；extra 照表的順序寫 [2a, 2b]）；模板的階段不夠回傳 null。 */
export function stagePlan(t: Pick<TypeEntry, 'stages' | 'extra'>, scale: Scale): StageTemplate[] | null {
  const [s1, s2, s3] = t.stages
  if (!s1 || !s2 || !s3) return null
  if (scale === 'small') return [s1, s2, s3]
  if (scale === 'medium') return t.extra[0] ? [s1, t.extra[0], s2, s3] : null
  return t.extra[0] && t.extra[1] ? [s1, t.extra[0], s2, t.extra[1], s3] : null
}

/** 這種類型現在抽得到的規模（模板的階段排得出來、每個階段都有一個有人登記玩法的面）。 */
function feasibleScales(t: TypeEntry, registered: readonly GenFace[]): Scale[] {
  const reg = facesOf(t, registered)
  return GEN_SCALES.filter((sc) => {
    const plan = stagePlan(t, sc)
    return plan !== null && plan.every((s) => playable(s.faces, reg))
  })
}

/** 中間人給的那幾種類型裡，現在抽得到的（每個階段都有一個有人登記玩法的面；M2 等於主面是現實的）。 */
export function eligibleTypes(k: Pick<Kernel, 'content' | 'activity'>, fixer: Pick<FixerEntry, 'kinds'>): TypeEntry[] {
  const reg = registeredFaces(k)
  return k.content.list<TypeEntry>(TYPE_KIND).filter((t) => fixer.kinds.includes(t.id) && typeProblems(t as unknown as Record<string, unknown>).length === 0 && feasibleScales(t, reg).includes('small'))
}

/** 挑得到這個勢力、這一級、這個位階的敵人嗎（有人註冊 enemy_pick 才問；沒有人註冊就不檢查）。 */
function pickable(k: Kernel, state: GameState, faction: string, grade: number, rank: Rank, cache: Map<string, boolean>, net?: { color?: string }): boolean {
  const source = k.battle.getUnitSource('enemy_pick')
  if (!source) return true
  // 內海面的遭遇照內海的戰場挑（網內的兵種、顏色；那個勢力沒有就退到 none；M3 審查：生成時先問，免得整件委託做不完）
  const key = `${net ? `net${net.color ? `:${net.color}` : ''}/` : ''}${faction}/${grade}/${rank}`
  let ok = cache.get(key)
  if (ok === undefined) {
    try {
      source({ from: 'enemy_pick', faction, grade, rank, seed: 'commission_gen/check', ...(net?.color ? { color: net.color } : {}) }, { k: k as never, state, side: 'foe', mode: net ? 'net' : 'lethal', grade, allyCount: 4 })
      ok = true
    } catch {
      ok = false
    }
    cache.set(key, ok)
  }
  return ok
}

type Rng = ReturnType<typeof deriveRng>

function shuffle<T>(rng: Rng, items: readonly T[]): T[] {
  const a = [...items]
  for (let i = a.length - 1; i > 0; i--) {
    const j = rng.int(0, i)
    ;[a[i], a[j]] = [a[j]!, a[i]!]
  }
  return a
}

const sanitize = (s: string): string => s.toLowerCase().replace(/\//g, '__').replace(/[^a-z0-9_]/g, '_')

/** 這一種的內容 id 與委託的 id（同一個 seed 永遠一樣）。 */
export const offerIdOf = (seed: string): string => `of_${sanitize(seed)}`
export const commissionIdOf = (seed: string): string => `cm_${sanitize(seed)}`

interface Branch {
  id: string
  kind: 'assault' | 'stealth' | 'talk' | 'linked' | 'scouted'
  name: string
  entry?: string
  need?: Record<string, unknown>
  /** 輿論面：這條分支的開場加減 */
  open?: Record<string, unknown>
}

interface StageWork {
  name: string
  faces: GenFace[]
  /** 每一面做出來的東西 */
  built: Partial<Record<GenFace, Record<string, unknown>>>
}

/** 這張圖的某一張圖上，某一種標記有哪些格子（id）。 */
const marksOf = (sheet: MapEntry['sheets'][number], mark: string): string[] => (sheet.cells ?? []).filter((c) => c.mark === mark).map((c) => c.id)

/** 這張地圖可不可以用：每一張用到的圖要有入口與保全崗；放決定性目標的那張要有目標的標記。 */
function sheetsFor(map: MapEntry, meatStages: number, decisiveMark: string | undefined): number[] | null {
  if (!Array.isArray(map.sheets) || map.sheets.length === 0 || meatStages === 0) return meatStages === 0 ? [] : null
  const idx = Array.from({ length: meatStages }, (_, i) => Math.min(i, map.sheets.length - 1))
  for (const [i, s] of idx.entries()) {
    const sheet = map.sheets[s]!
    if (marksOf(sheet, 'E').length === 0 || marksOf(sheet, 'G').length === 0) return null
    if (i === meatStages - 1 && decisiveMark !== undefined && marksOf(sheet, decisiveMark).length === 0) return null
  }
  return idx
}

/** 第幾個現實面的階段要站上的目標標記：只有最後一個（決定性的一步）有。 */
const stageGoalMark = (i: number, meatStages: number, decisiveMark: string | undefined): string | undefined => (i === meatStages - 1 ? decisiveMark : undefined)

/**
 * 走不通的圖頁（0ci，dev/adr/0090）：sheetsFor 挑出的每一張圖頁，要有一個入口走得到崗（最後一個現實面的階段還要走得到目標）；
 * 有一張全部走不通就回傳那一張的 id 與那一張要不要走到目標（這張圖這一件不能用）。讀不了的圖當成不知道（照以前的挑法，不剔掉）。
 */
function blockedSheet(map: MapEntry, idx: readonly number[], decisiveMark: string | undefined): { sheet: string; goal: boolean } | undefined {
  for (const [i, s] of idx.entries()) {
    const sheet = map.sheets[s]!
    const goal = stageGoalMark(i, idx.length, decisiveMark)
    const plan = reachPlan(map as unknown as ReachMap, sheet.id, goal)
    if (plan && plan.entries.length === 0) return { sheet: sheet.id, goal: goal !== undefined }
  }
  return undefined
}

/** 目標離入口幾格以內算「貼著」（曼哈頓距離；0lc-A）。 */
export const GOAL_NEAR_ENTRY = 2

/** 同一張圖頁上兩個標記（id）貼著嗎：曼哈頓距離 GOAL_NEAR_ENTRY 格以內。有一個找不到位置當成不貼著。 */
function cellsNear(sheet: MapEntry['sheets'][number], a: string, b: string): boolean {
  const p = sheet.cells?.find((c) => c.id === a)?.at
  const q = sheet.cells?.find((c) => c.id === b)?.at
  return !!p && !!q && Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) <= GOAL_NEAR_ENTRY
}

/**
 * 決定性的一步是走到某個地方時，入口與目標彼此不貼著（0lc-A）：入口拿掉「每個目標都在它 GOAL_NEAR_ENTRY 格以內」的，
 * 目標再拿掉「在留下來的任何一個入口 GOAL_NEAR_ENTRY 格以內」的。目標拿光了（例：兩個入口各貼著一個撤離點）就以第一個入口為準：
 * 目標留不貼著它的，入口再留不貼著這些目標的。哪一步拿完是空的，那一步就不拿（照舊）。入口照傳進來的順序。
 */
export function awayFromEntries(sheet: MapEntry['sheets'][number], entries: readonly string[], goals: readonly string[]): { entries: string[]; goals: string[] } {
  const near = (a: string, b: string): boolean => cellsNear(sheet, a, b)
  const keepE = entries.filter((e) => goals.some((g) => !near(e, g)))
  const outE = keepE.length > 0 ? keepE : [...entries]
  const keepG = goals.filter((g) => outE.every((e) => !near(e, g)))
  if (keepG.length > 0 || keepE.length === 0) return { entries: outE, goals: keepG.length > 0 ? keepG : [...goals] }
  // 每個目標都貼著某一個入口：以第一個入口為準
  const anchorG = goals.filter((g) => !near(outE[0]!, g))
  return { entries: outE.filter((e) => anchorG.every((g) => !near(e, g))), goals: anchorG }
}

/**
 * 這張圖頁放「走到 goalMark」的決定性一步，有沒有入口不貼著目標（0lc-A）：走得通的入口裡沒被守衛看到的（全都被看到就全部，和生成挑入口一樣），
 * 有一個走得到、離它超過 GOAL_NEAR_ENTRY 格的目標標記。讀不了的圖當成可以（照以前的挑法）。
 */
function goalAwayOn(map: MapEntry, s: number, goalMark: string, content: Parameters<typeof sightOfEntries>[1]): boolean {
  const sheet = map.sheets[s]
  if (!sheet) return false
  const plan = reachPlan(map as unknown as ReachMap, sheet.id, goalMark)
  if (!plan) return true
  const sighted = sightOfEntries(sheet as unknown as SheetDef, content)
  const free = plan.entries.filter((e) => !sighted.has(e))
  const use = free.length > 0 ? free : plan.entries
  return use.some((e) => plan.goals.some((g) => plan.reach.get(e)?.has(g) === true && !cellsNear(sheet, e, g)))
}

/** 這一件的某一個現實面階段放在哪：哪張地圖的哪張圖頁（sheets 的第幾張）。 */
interface Placed { map: MapEntry; sheet: number }

/** 這一張圖頁放得下這一個現實面階段嗎：有入口與保全崗、（最後一個階段）有決定性的目標標記，而且入口走得到崗與目標（0ci）。 */
function sheetFits(map: MapEntry, s: number, last: boolean, decisiveMark: string | undefined): boolean {
  const sheet = map.sheets[s]
  if (!sheet || marksOf(sheet, 'E').length === 0 || marksOf(sheet, 'G').length === 0) return false
  const goal = last ? decisiveMark : undefined
  if (goal !== undefined && marksOf(sheet, goal).length === 0) return false
  const plan = reachPlan(map as unknown as ReachMap, sheet.id, goal)
  return !(plan && plan.entries.length === 0)
}

/** 這張圖有封死的圖頁嗎：有入口的圖頁，入口都走不到崗（0ci 的 blockedSheet 的意思；封死的圖整張不挑）。 */
const sealedMap = (map: MapEntry): boolean => map.sheets.some((sh) => marksOf(sh, 'E').length > 0 && marksOf(sh, 'G').length > 0 && (reachPlan(map as unknown as ReachMap, sh.id)?.entries.length ?? 1) === 0)

/**
 * 相鄰兩個現實面的階段不落在同一張地圖的同一張圖頁（0la-D，DECISIONS 2026-12-19「方案乙」）。0la-A 之後同一張圖同一層是接著走、打倒的守衛不再出現，
 * 同層的崗位不多，後面的階段就沒有守衛；所以：
 *   ① 照舊一張地圖、第 i 個階段用第 min(i, 層數) 張圖頁（sheetsFor 的結果，第一個階段就是這樣；相鄰的階段本來就不同層時一個都不動）；
 *   ② 和上一個階段撞了就先換層：同一張地圖別張放得下的圖頁（用得少的先，一樣多的用 rng 挑）；
 *   ③ 同一張地圖沒有別層可換就換一張地圖：fits 含這個類型、有放得下的圖頁的別張地圖（用得少的先，一樣多的照區的權重抽）；
 *   ④ 都換不了：退回原來的地圖與圖頁（不報錯、不寫日誌；那一型生成的結果就和以前一樣）。
 * ①～③ 先只挑這一件還沒用過的圖頁（0lc-A）：前面的段打倒的守衛整件委託都記得（0la-A 的 Run.cleared，照地圖與圖頁記），
 * 回到用過的圖頁（例：兩層的貨櫃場 yard → quay → yard），那一層的崗位可能都清掉了，這一段就沒有守衛。
 * 沒用過的都排不開，才照上面的 ②、③ 挑用過的（不和上一個階段撞；換圖時挑那張圖用得最少的圖頁），最後才是 ④。
 * 沒有撞到的委託不會回到用過的圖頁（同一張圖第 i 段用第 min(i, 層數) 張，回頭一定先撞到上一段），所以照舊一模一樣。
 * lastOk（0lc-A）：最後一個階段的圖頁另外要它說可以（決定性的一步是走到某個地方時：有一個沒被看到的入口，離目標標記超過 GOAL_NEAR_ENTRY 格；
 * 以前撤離點就在入口旁邊的圖，一進來踩一步就做完）。①～③ 先挑它說可以的，都排不開才不管它（④ 照舊）。最後一段本來就可以的委託照舊一模一樣。
 * 換圖之後那張圖從第一層開始往下走（下一個階段照 ① 用它的第 min(它已經走了幾個階段, 層數) 張）。
 * rng 是另外一顆（'commission_gen/<標籤>/place'）：沒有撞到時一次都不抽，生成的結果和以前一模一樣。
 */
export function placeMeatStages(first: MapEntry, firstSheets: readonly number[], pool: readonly MapEntry[], weight: (m: MapEntry) => number, decisiveMark: string | undefined, rng: Rng, lastOk?: (m: MapEntry, s: number) => boolean): Placed[] {
  const total = firstSheets.length
  const out: Placed[] = []
  const used = new Map<string, number>()
  const usedSheet = new Map<string, number>()
  let cur = first
  let depth = 0
  for (let j = 0; j < total; j++) {
    const last = j === total - 1
    const prev = out[j - 1]
    const clash = (m: MapEntry, s: number): boolean => prev !== undefined && prev.map.id === m.id && prev.sheet === s
    const home: Placed = { map: first, sheet: firstSheets[j]! }
    let pick: Placed | undefined
    if (j === 0) pick = home
    else {
      const want = Math.min(depth, cur.sheets.length - 1)
      const timesOf = (m: MapEntry, s: number): number => usedSheet.get(`${m.id}/${s}`) ?? 0
      /** fresh：只挑這一件還沒用過的圖頁；away：最後一個階段只挑 lastOk 說可以的（0lc-A）。挑到才抽亂數。 */
      const tryPlace = (fresh: boolean, away: boolean): Placed | undefined => {
        const fits = (m: MapEntry, s: number): boolean => !clash(m, s) && (!fresh || timesOf(m, s) === 0) && sheetFits(m, s, last, decisiveMark) && (!away || !last || !lastOk || lastOk(m, s))
        // ① 照舊的那一張（同一張地圖、第 depth 張）放得下、不和上一個階段撞
        if (fits(cur, want)) return { map: cur, sheet: want }
        // ② 換層
        const others = cur.sheets.map((_, s) => s).filter((s) => s !== want && fits(cur, s))
        if (others.length > 0) {
          const least = Math.min(...others.map((s) => timesOf(cur, s)))
          return { map: cur, sheet: rng.pick(others.filter((s) => timesOf(cur, s) === least)) }
        }
        // ③ 換圖：這一區抽得到的圖（權重不是 0；寫了權重而沒有這一區的不抽）、沒有封死的圖頁（一張圖有入口走不到崗的圖頁就整張不挑，和第一張圖一樣）
        const sheetsOk = (m: MapEntry): number[] => m.sheets.map((_, i) => i).filter((i) => fits(m, i))
        const maps = pool.filter((m) => m.id !== cur.id && weight(m) > 0 && !sealedMap(m) && sheetsOk(m).length > 0)
        if (maps.length === 0) return undefined
        const least = Math.min(...maps.map((m) => used.get(m.id) ?? 0))
        const m = rng.weighted(maps.filter((x) => (used.get(x.id) ?? 0) === least), weight)
        // 那張圖放得下的圖頁裡用得最少的第一張（沒用過的那一輪就是第一張放得下的，和以前一樣）
        const ok = sheetsOk(m)
        const fewest = Math.min(...ok.map((i) => timesOf(m, i)))
        return { map: m, sheet: ok.find((i) => timesOf(m, i) === fewest)! }
      }
      // 先沒用過又可以的，再用過但可以的，再沒用過的，再用過的（0lc-A）
      pick = tryPlace(true, true) ?? tryPlace(false, true) ?? tryPlace(true, false) ?? tryPlace(false, false)
      // ④ 退回原來的
      pick ??= home
    }
    if (pick.map.id !== cur.id) { cur = pick.map; depth = 0 }
    out.push(pick)
    depth++
    used.set(pick.map.id, (used.get(pick.map.id) ?? 0) + 1)
    usedSheet.set(`${pick.map.id}/${pick.sheet}`, (usedSheet.get(`${pick.map.id}/${pick.sheet}`) ?? 0) + 1)
  }
  return out
}

const rankName = (r: Rank): string => (r === 'minion' ? '雜兵' : r === 'elite' ? '精英' : '首領')

function rankSummary(ranks: readonly Rank[]): string {
  const n = new Map<Rank, number>()
  for (const r of ranks) n.set(r, (n.get(r) ?? 0) + 1)
  return UNIT_RANKS.filter((r) => n.has(r)).map((r) => `${rankName(r)} ${n.get(r)}`).join('、')
}

/** lock 是隔離區的鎖：這個連動只是內海那一面的 locked_by（不開出一條分支）。fromFace、toFace 是這一次用的是哪一面給、哪一面用（連動的 from、to 可以寫好幾面） */
interface LinkCand { link: LinkEntry; from: number; to: number; fromFace: GenFace; toFace: GenFace; lock?: true }

/** 現在還能挑的連動：前面的階段（from）的某一面給、後面的階段（to）的某一面用；同一個階段同一面只給一個、每個連動只用一次。 */
function linkCands(type: TypeEntry, links: readonly LinkEntry[], faces: ReadonlyArray<readonly GenFace[]>, chosen: readonly LinkCand[]): LinkCand[] {
  const out: LinkCand[] = []
  const total = faces.length
  for (const link of links) {
    if (chosen.some((x) => x.link.id === link.id)) continue
    // from、to 寫了好幾面的：每一面各自是候選（類型的 gives 照給的那一面限制）；只寫一面的和以前一樣
    for (const fromFace of linkFaces(link.from)) {
      const listed = type.gives[fromFace]
      if (listed !== undefined && listed.length > 0 && !listed.includes(link.id)) continue
      for (let i = 1; i < total; i++) {
        if (!faces[i - 1]!.includes(fromFace)) continue
        if (chosen.some((x) => x.from === i && x.fromFace === fromFace)) continue
        for (let j = i + 1; j <= total; j++) for (const toFace of linkFaces(link.to)) if (faces[j - 1]!.includes(toFace)) out.push({ link, from: i, to: j, fromFace, toFace })
      }
    }
  }
  return out
}

/** 挑 want 個連動（挑不滿就多試幾次，取挑得最多的）。第一個盡量選「開路」接到現實面的：這樣至少有一條要連動的分支。 */
function pickLinks(rng: Rng, type: TypeEntry, links: readonly LinkEntry[], faces: ReadonlyArray<readonly GenFace[]>, want: number): LinkCand[] {
  let best: LinkCand[] = []
  for (let attempt = 0; attempt < 6 && best.length < want; attempt++) {
    const chosen: LinkCand[] = []
    while (chosen.length < want) {
      const all = linkCands(type, links, faces, chosen)
      if (all.length === 0) break
      const open = chosen.length === 0 ? all.filter((x) => x.link.type === 'open' && x.toFace === 'meat') : []
      const open2 = chosen.length === 0 && open.length === 0 ? all.filter((x) => x.link.type === 'open') : []
      chosen.push(rng.pick(open.length > 0 ? open : open2.length > 0 ? open2 : all))
    }
    if (chosen.length > best.length) best = chosen
  }
  return best
}

interface Ctx {
  k: Kernel
  state: GameState
  fixer: FixerEntry
  rng: Rng
  rules: GenRules
  reg: GenFace[]
  seed: string
  /** 這一次抽的亂數標籤（重抽時加 #r 次數）；內海面另用一顆亂數 */
  label: string
  /** 指定的委託類型（不抽；GenOpts.type） */
  type?: string
  /** 事件寫的目標、名稱、簡報、現金報酬（GenOpts 同名的欄位） */
  hint: GenHint
}

/** 這件委託有 count 個內海階段時各用哪一層（照階段的順序）；超過 4 個往前補第一層。 */
function netLayersFor(rules: ReturnType<typeof fixerNetRules>, count: number): string[] {
  if (count <= 0) return []
  const exact = rules.net_layers[count]
  if (exact) return [...exact]
  const four = rules.net_layers[4] ?? ['guest', 'staff', 'control', 'core']
  return [...Array.from({ length: count - four.length }, () => four[0]!), ...four]
}

/**
 * 委託人的勢力（commission.employer；M4-core-part-ai）：不是目標勢力本身。候選是類型資料寫的 employers（沒寫就是那一區的勢力）去掉目標；沒有候選就不寫（沒有委託人）。
 * 用另一顆亂數（'commission_gen/<標籤>/employer'）：不動前面與後面的任何一次抽籤，所以加了委託人之後，同一個種子生出來的階段、報酬、未知清單和以前一模一樣。
 */
function pickEmployer(c: Ctx, type: TypeEntry, districtFactions: string[], target: string): string | undefined {
  const listed = Array.isArray(type.employers) ? type.employers.filter(isText) : []
  const pool = (listed.length > 0 ? listed : districtFactions).filter((f) => f !== target)
  return pool.length > 0 ? deriveRng(c.state.rng, `commission_gen/${c.label}/employer`).pick(pool) : undefined
}

/** 挑一次；回傳一件委託，或不成立的原因。 */
function build(c: Ctx): Offer | string {
  const { k, state, fixer, rng, rules, reg } = c
  const types = eligibleTypes(k, fixer)
  if (types.length === 0) return '這位中間人的門路裡沒有現在抽得到的類型。'
  // 指定了類型（事件開出來的委託）就用它、不抽；不在抽得到的類型裡不成立
  const type = c.type === undefined ? rng.pick(types) : types.find((t) => t.id === c.type)
  if (!type) return `類型 ${c.type} 不是這位中間人現在抽得到的類型。`
  const regT = facesOf(type, reg)

  // 等級（±1）、規模（照信譽階）、目標勢力（那一區的勢力）
  const base = repGrade(k, state)
  const grade = clamp(base + rng.pick([-1, 0, 0, 1]), 1, 5)
  const tier = repTierOf(meterOf(k, state, 'rep'))
  const feasible = feasibleScales(type, reg)
  const allowed = (rules.scales_by_tier[clamp(tier, 0, 5)] ?? ['small']).filter((s) => feasible.includes(s))
  const scale: Scale = allowed.length > 0 ? rng.pick(allowed) : 'small'
  const district = k.content.get('district', fixer.district)
  const inDistrict = Array.isArray(district?.factions) ? (district!.factions as unknown[]).filter(isText) : []
  const factions = inDistrict.length > 0 ? inDistrict : k.content.list('faction').map((f) => f.id)
  if (factions.length === 0) return '查不到可以當目標的勢力。'
  // 中間人不派你去動自己的勢力；那一區沒有別的勢力可抽才照舊（使用者 2026-12-25）。指定了目標的（事件、內嵌任務）不受這一條管
  const others = factions.filter((f) => f !== fixer.backer)
  const drawn = rng.pick(others.length > 0 ? others : factions)
  const faction = c.hint.target ?? drawn
  const employer = pickEmployer(c, type, factions, faction)

  // 階段照模板
  const plan = stagePlan(type, scale)!
  const total = plan.length
  const stages: StageWork[] = plan.map((s, i) => ({ name: s.name ?? `第 ${i + 1} 階段`, faces: keepFaces(s.faces, regT), built: {} }))
  const multi = type.stages.slice(0, 2).some((s) => keepFaces(s.faces, regT).length >= 2)
  const hasMulti = (list: readonly StageWork[]): boolean => list.some((s) => s.faces.length >= 2)

  const validLinks = k.content.list<LinkEntry>(LINK_KIND).filter((l) => linkProblems(l as unknown as Record<string, unknown>).length === 0).sort((a, b) => compareText(a.id, b.id))
  // 結果連動（op_major、op_minor、op_lost）與麻煩（trouble）不是前面的階段給的，一般的挑選不挑（M7-engine-followups-4）
  const resultIds: readonly string[] = Object.values(RESULT_LINK_IDS)
  const allLinks = validLinks.filter((l) => !resultIds.includes(l.id) && l.type !== 'trouble')
  const resultDefaults = Object.fromEntries(validLinks.filter((l) => resultIds.includes(l.id)).map((l) => [l.id, { type: l.type, name: l.name, ...(l.effect ? { effect: clone(l.effect) } : {}), ...(l.major_only ? { major_only: true as const } : {}) }]))

  // 詞條 1～2 個：lock_face 把那個階段鎖成一個面（不能讓某個階段沒有玩得了的面，也不能讓「至少一個階段有兩個面」不成立，也不能讓接得上的連動不夠）
  // 適用的條件不符合的不進籤筒；權重 0 的不抽（M7-engine-followups-4）
  const mods = k.content.list<ModifierEntry>(MODIFIER_KIND).filter((m) => modifierProblems(m as unknown as Record<string, unknown>).length === 0
    && modifierApplies(m, { type: type.id, faction, district: fixer.district, grade }) && (m.weight ?? 1) > 0)
  const chosenMods: ModifierEntry[] = []
  const wantMods = rng.int(MODIFIERS_MIN, MODIFIERS_MAX)
  // 抽的順序：有詞條寫了權重或種類的照權重一個一個抽（第一個是麻煩時，機會與兩面的權重 ×2）；都沒寫的照舊洗牌（同一個種子的結果和以前一樣）
  const weighted = mods.some((m) => m.weight !== undefined || m.kind !== undefined)
  const order: Iterable<ModifierEntry> = weighted ? (function* () {
    let pool = [...mods]
    while (pool.length > 0) {
      const first = chosenMods[0]
      const m = rng.weighted(pool, (x) => (x.weight ?? 1) * (first?.kind === 'trouble' && x.kind !== undefined && x.kind !== 'trouble' ? 2 : 1))
      pool = pool.filter((x) => x !== m)
      yield m
    }
  })() : shuffle(rng, mods)
  // 詞條的階段（M7-engine-followups-5 GP10）：pick 與 lock_face 的 pick 用另一顆亂數挑（沒有 pick 的詞條，抽籤和以前一樣）
  const mrng = deriveRng(c.state.rng, `commission_gen/${c.label}/mods`)
  const modCache = new Map<string, boolean>()
  /**
   * 這一筆效果放得下的階段：數字要在範圍內、有它要的那一面；decisive 是最後一個；pick 從有那一面的階段挑。放不下是 null。
   * prefer：同一個詞條鎖了面的那個階段（stage 與 lock_face.stage 都寫 pick 時落在同一個階段，例：停電）
   */
  const placeAt = (want: ModStage | undefined, parts: ModParts, prefer?: number): number | undefined | null => {
    if (want === undefined) return undefined
    const need = faceNeeded(parts)
    const fits = (n: number): boolean => n >= 1 && n <= total && (need === undefined || stages[n - 1]!.faces.includes(need))
    if (want === 'pick') {
      if (prefer !== undefined && fits(prefer)) return prefer
      const cands = stages.map((_, i) => i + 1).filter(fits)
      return cands.length > 0 ? mrng.pick(cands) : null
    }
    const n = want === 'decisive' ? total : want
    return fits(n) ? n : null
  }
  /** 寫了別的勢力的遭遇與增援：那個勢力挑得到雜兵（與那幾個位階）才放 */
  const partsPickable = (parts: ModParts): boolean => {
    const x = parts.extra_encounter
    if (x?.faction && !x.ranks.every((r) => pickable(k, state, x.faction!, grade, r, modCache))) return false
    const r = parts.reinforce
    return !(r?.faction && (r.count ?? 1) > 0 && !pickable(k, state, r.faction, grade, 'minion', modCache))
  }
  const placed = new Map<ModifierEntry, ModPlaced[]>()
  for (const m of order) {
    if (chosenMods.length >= wantMods) break
    if (chosenMods.some((x) => modifiersClash(x, m))) continue
    const ef = m.effect
    const partList: Array<{ want: ModStage | undefined; parts: ModParts }> = [{ want: ef.stage, parts: partsOf(ef) }, ...(ef.also ?? []).map((a) => ({ want: a.stage, parts: partsOf(a) }))]
    if (!partList.every((x) => partsPickable(x.parts))) continue
    let lockedAt: number | undefined
    if (ef.lock_face) {
      const { face } = ef.lock_face
      const lockable = (stage: number): boolean => {
        const st = stages[stage - 1]
        if (!st || stage >= total || st.faces.length < 2 || !st.faces.includes(face) || !regT.includes(face)) return false
        const after = stages.map((s, i) => (i === stage - 1 ? { ...s, faces: [face] } : s))
        if (multi && !hasMulti(after)) return false
        return pickLinks(rng, type, allLinks, after.map((x) => x.faces), LINKS_MIN).length >= LINKS_MIN
      }
      const at = ef.lock_face.stage === 'pick' ? shuffle(mrng, stages.map((_, i) => i + 1)).find(lockable) : lockable(ef.lock_face.stage) ? ef.lock_face.stage : undefined
      if (at === undefined) continue
      stages[at - 1]!.faces = [face]
      if (ef.lock_face.stage === 'pick') lockedAt = at
    }
    // 鎖完面再定階段（pick 看鎖過的面）；放不下的詞條不用
    const out: ModPlaced[] = []
    let ok = true
    for (const [i, x] of partList.entries()) {
      const at = placeAt(x.want, x.parts, i === 0 ? lockedAt : undefined)
      if (at === null) { ok = false; break }
      out.push({ stage: at, parts: x.parts })
    }
    if (!ok) continue
    placed.set(m, out)
    chosenMods.push(m)
  }
  if (chosenMods.length < MODIFIERS_MIN && mods.length > 0) return '詞條都用不上這一件。'
  const placedParts = chosenMods.flatMap((m) => (placed.get(m) ?? []).map((x) => ({ id: m.id, ...x })))

  // 內海面用另一顆亂數：沒有內海面的委託，上面與下面的抽籤一個都不變
  const nrng = deriveRng(c.state.rng, `commission_gen/${c.label}/net`)
  const fixerR = fixerNetRules(k)
  const netT = type.net
  // 隔離區（COMMISSIONS 2.2、第 4 節「必經的階段」）：照機率把決定性的內海面鎖起來，前面挑一個階段改成只開現實，由它給鑰匙連動
  let airgap: { link: LinkEntry; stage: number } | null = null
  if (netT && (netT.airgap ?? 0) > 0 && type.main === 'net' && stages[total - 1]!.faces.includes('net') && nrng.chance(netT.airgap!)) {
    const listed = type.gives.meat
    const keys = allLinks.filter((l) => linkFaces(l.from).includes('meat') && linkFaces(l.to).includes('net') && l.type === 'open' && (!listed || listed.length === 0 || listed.includes(l.id)))
    if (keys.length > 0) {
      const link = nrng.pick(keys)
      // 離最後一個階段最近的、有現實面的階段（改成只開現實之後，還要有至少一個階段可以選兩個以上的面）
      for (let i = total - 2; i >= 0; i--) {
        if (!stages[i]!.faces.includes('meat')) continue
        const after = stages.map((st, j) => (j === i ? { ...st, faces: ['meat' as GenFace] } : st))
        if (multi && !hasMulti(after)) continue
        stages[i]!.faces = ['meat']
        airgap = { link, stage: i + 1 }
        break
      }
    }
  }

  // 現實面用哪張圖：fits 含這個類型、照區的權重抽
  const meatIdx = stages.map((s, i) => (s.faces.includes('meat') ? i : -1)).filter((i) => i >= 0)
  const decisiveMark = type.main === 'meat' && type.decisive && (type.decisive.kind === 'take' || type.decisive.kind === 'reach' || type.decisive.kind === 'check') ? type.decisive.at : undefined
  let map: MapEntry | undefined
  let sheetOf: number[] = []
  /** 每個現實面的階段（照順序）放在哪張地圖的哪張圖頁（0la-D）；沒有現實面是空的 */
  let meatAt: Placed[] = []
  if (meatIdx.length > 0) {
    // 標記齊全的圖裡，入口、崗、目標走不通的不進籤筒（0ci；不改圖，只是不挑）
    const marked = k.content.list<MapEntry>('special_map').filter((m) => mapFitsType(m, type.id) && sheetsFor(m, meatIdx.length, decisiveMark) !== null)
    const blocked: Array<{ map: string; sheet: string; goal: boolean }> = []
    const fitting = marked.filter((m) => {
      const b = blockedSheet(m, sheetsFor(m, meatIdx.length, decisiveMark)!, decisiveMark)
      if (b) blocked.push({ map: m.id, ...b })
      return !b
    })
    const weight = (m: MapEntry): number => (m.district_weight && Object.keys(m.district_weight).length > 0 ? Math.max(0, Number(m.district_weight[fixer.district] ?? 0)) : 1)
    const weighted = fitting.filter((m) => weight(m) > 0)
    const pool = weighted.length > 0 ? weighted : fitting
    if (pool.length === 0 && blocked.length > 0) {
      return `fits 含 ${type.id} 的地圖都走不通：${blocked.map((b) => `${b.map}（圖頁 ${b.sheet} 的入口都走不到保全崗${b.goal ? '或目標' : ''}）`).join('、')}，這一件放不下。`
    }
    if (pool.length === 0) return `沒有 fits 含 ${type.id} 的地圖可以放下這一件。`
    map = rng.weighted(pool, weighted.length > 0 ? weight : () => 1)
    sheetOf = sheetsFor(map, meatIdx.length, decisiveMark)!
    // 相鄰兩個現實面的階段不同一張圖的同一層（0la-D）；換圖時從 fits 含這個類型的地圖挑（這一區抽得到的，權重是 0 的不抽）
    const alt = k.content.list<MapEntry>('special_map').filter((m) => mapFitsType(m, type.id) && Array.isArray(m.sheets) && m.sheets.length > 0)
    // 決定性的一步是走到某個地方（reach；救援、護送的撤離點 X）：最後一段的圖頁要有沒被看到的入口離目標標記超過 GOAL_NEAR_ENTRY 格（0lc-A）
    const lastOk = type.main === 'meat' && type.decisive?.kind === 'reach' && decisiveMark !== undefined ? (m: MapEntry, s: number): boolean => goalAwayOn(m, s, decisiveMark, k.content) : undefined
    meatAt = placeMeatStages(map, sheetOf, alt, weighted.length > 0 ? weight : () => 1, decisiveMark, deriveRng(c.state.rng, `commission_gen/${c.label}/place`), lastOk)
  }

  // 連動 2～4 個：前面的階段的某一面給、後面的階段的某一面用
  const chosen = pickLinks(rng, type, allLinks, stages.map((x) => x.faces), rng.int(LINKS_MIN, LINKS_MAX))
  if (airgap) {
    // 鑰匙連動由那個只開現實的階段給：同一個連動不重複、那個階段的現實面不再給別的
    const kept = chosen.filter((x) => x.link.id !== airgap!.link.id && !(x.from === airgap!.stage && x.fromFace === 'meat'))
    chosen.length = 0
    chosen.push(...kept, { link: airgap.link, from: airgap.stage, to: total, fromFace: 'meat', toFace: 'net', lock: true })
  }
  if (chosen.length < LINKS_MIN) return '接得上的連動不夠（前面的階段給、後面的階段用）。'

  // 每個階段每一面
  const lvl = Math.min(5, grade + 1)
  const meatSet = new Set(meatIdx)
  // 踩點開出來的路放在哪幾個現實面的階段上
  const scoutStages = shuffle(rng, meatIdx).slice(0, SCOUT_BRANCH_MAX).sort((a, b) => a - b)
  // 內海面：第幾個內海階段打哪一層；踩點開出來的路也可以放在內海階段上（現實面挑中的階段，加上沒有現實面的內海階段補到最多兩個）
  const netIdx = stages.map((x, i) => (x.faces.includes('net') ? i : -1)).filter((i) => i >= 0)
  const netLayers = netLayersFor(fixerR, netIdx.length)
  const netOnly = netIdx.filter((i) => !meatSet.has(i))
  // 還沒有人登記內海的玩法時，內海的面只是列著：不放踩點的路，也不寫內海的未知（踩了也揭不出東西）
  const netLive = reg.includes('net')
  const scoutNet = new Set<number>(netLive ? [...netIdx.filter((i) => scoutStages.includes(i)), ...shuffle(nrng, netOnly).slice(0, Math.max(0, SCOUT_BRANCH_MAX - scoutStages.length))] : [])
  const enc = rules.encounters[grade] ?? DEFAULT_GEN_RULES.encounters[grade]!
  // 沒寫階段的 alert_start 加總是整件開始時的（照舊；現在收負的）；寫了階段的進 mod_fx
  const alertTotal = placedParts.reduce((s, x) => s + (x.stage === undefined ? (x.parts.alert_start ?? 0) : 0), 0)
  // 主面是輿論的類型可以不寫 decisive：決定性的一步是贏下最後一場輿論戰，不用面上的 goal（輿論面不寫 goal）
  const decisive: DecisiveDef = type.decisive ?? { kind: 'fight' }
  // 場景的對象寫 target（M7-engine-followups-5 X4）：換成這件委託的目標，id 是「委託 id_target」；演的時候不在才請人生（commission 的 targetCast）
  const targetId = decisive.kind === 'scene' && decisive.with === SCENE_TARGET ? `${commissionIdOf(c.seed)}_target` : undefined
  const sceneWith = targetId ?? decisive.with
  const used: Array<{ stage: number; faction: string; rank: Rank }> = []
  const usedNet: Array<{ stage: number; faction: string; rank: Rank; color?: string }> = []

  // 輿論面（M5-fixer-opinion）：另外的亂數；對手的強度（短戰 −1）、踩點開出來的路放在哪幾個輿論階段
  const opIdx = stages.map((x, i) => (x.faces.includes('opinion') ? i : -1)).filter((i) => i >= 0)
  const opR = fixerOpinionRules(k)
  const opMain = type.main === 'opinion'
  const strengthLong = opponentStrength(opR, grade, { large: scale === 'large', short: false })
  const strengthShort = opponentStrength(opR, grade, { large: scale === 'large', short: true })
  /** 這件委託的 opinion_setup.opponent 的強度：主面是輿論時是決定性那一場的，其餘階段的短戰在面上蓋；主面不是輿論時每一場都是短戰 */
  const setupStrength = opMain ? strengthLong : strengthShort
  const opScoutBase = new Set<number>([...scoutStages, ...scoutNet])
  const opScout = new Set<number>([...opIdx.filter((i) => opScoutBase.has(i)), ...shuffle(deriveRng(state.rng, `commission_gen/${c.label}/opinion/scout`), opIdx.filter((i) => !opScoutBase.has(i))).slice(0, Math.max(0, SCOUT_BRANCH_MAX - opScoutBase.size))])

  /** 這一件已經用過的圖頁：上一次的崗與第一個入口（同一張圖頁再用時換掉；0hf） */
  const sameSheet = new Map<string, { post: string; entry: string }>()
  stages.forEach((st, i) => {
    const n = i + 1
    const last = n === total
    const isMeatStage = meatSet.has(i)
    const here = isMeatStage ? meatAt[meatIdx.indexOf(i)] : undefined
    const smap = here?.map
    const sheet = here ? here.map.sheets[here.sheet]! : undefined
    // 入口、崗、目標只挑彼此走得通的（0ci；reach.ts）：洗牌只洗走得通的入口，分支輪流用彼此相容的那幾個；讀不了的圖照以前的挑法
    const plan = sheet && smap ? reachPlan(smap as unknown as ReachMap, sheet.id, stageGoalMark(meatIdx.indexOf(i), meatIdx.length, decisiveMark)) : null
    // 入口不在守衛視線裡的先挑（0ew-3）：洗牌的亂數用法不變，洗完把看不到的排前面（穩定）；相容的一組裡也只留看不到的，全都被看到才照舊
    const sighted = sheet ? sightOfEntries(sheet as unknown as SheetDef, k.content) : new Map<string, string[]>()
    const unseenFirst = (ids: string[]): string[] => [...ids.filter((id) => !sighted.has(id)), ...ids.filter((id) => sighted.has(id))]
    const unseenOnly = (ids: string[]): string[] => { const free = ids.filter((id) => !sighted.has(id)); return free.length > 0 ? free : ids }
    const reach0: ReachPick | null = plan && plan.entries.length > 0 ? ((r) => ({ ...r, entries: unseenOnly(r.entries) }))(compatible(plan, unseenFirst(shuffle(rng, plan.entries)))) : null
    const entriesRaw = reach0 ? reach0.entries : sheet ? unseenOnly(shuffle(rng, marksOf(sheet, 'E'))) : []
    // 決定性的一步是走到某個地方（reach；例：救援的撤離點 X）：目標不貼著這一段的入口（0lc-A；以前一進來踩一步就做完）。
    // 入口先拿掉「每個目標都貼著它」的，目標再拿掉「貼著留下來的入口」的；拿完是空的就照舊。不多抽亂數（目標照樣 rng.pick 一次）。
    const far = last && type.main === 'meat' && decisive.kind === 'reach' && sheet ? awayFromEntries(sheet, entriesRaw, reach0 && reach0.goals.length > 0 ? reach0.goals : marksOf(sheet, decisive.at!)) : null
    const reach: ReachPick | null = reach0 && far ? { ...reach0, goals: far.goals } : reach0
    const entries0 = far ? far.entries : entriesRaw
    // 圖頁和上一個現實面的階段一樣（單張圖的地圖會這樣）：第一個入口換掉，不讓這一段看起來和上一段一模一樣（0hf）
    const again = sheet && smap ? sameSheet.get(`${smap.id}/${sheet.id}`) : undefined
    const entries = again && entries0.length > 1 && entries0[0] === again.entry ? [...entries0.slice(1), entries0[0]!] : entries0
    let entryAt = 0
    const nextEntry = (): string => entries[entryAt++ % entries.length]!
    for (const face of st.faces) {
      const meat = face === 'meat'
      const net = face === 'net'
      const branches: Branch[] = [{ id: 'assault', kind: 'assault', name: '正面強攻', ...(meat ? { entry: nextEntry() } : {}) }]
      if (face === 'opinion') {
        // 輿論面：沒有潛行（dev/adr/0020 第六節）；交涉照模板（先放風聲、要交涉）；連動開的路在下面
        if (type.branches.talk) branches.push({ id: 'talk', kind: 'talk', name: '交涉', need: { basic: type.branches.talk, level: lvl } })
      } else if (net && netLive) {
        // 內海面（有人登記了內海的玩法）：潛行看 net_branch_skills 裡的一項（照種子挑）；沒有交涉。還沒有人登記時內海的面只是列著，分支照現實面的寫法（M2 的樣子）
        if (type.branches.stealth) branches.push({ id: 'stealth', kind: 'stealth', name: '潛進去', need: { basic: nrng.pick(fixerR.net_branch_skills), level: lvl } })
      } else {
        if (type.branches.stealth) branches.push({ id: 'stealth', kind: 'stealth', name: '潛進去', ...(meat ? { entry: nextEntry() } : {}), need: { basic: type.branches.stealth, level: lvl } })
        if (type.branches.talk) branches.push({ id: 'talk', kind: 'talk', name: '交涉', ...(meat ? { entry: nextEntry() } : {}), need: { basic: type.branches.talk, level: lvl } })
      }
      for (const ch of chosen) {
        if (ch.to === n && ch.toFace === face && ch.link.type === 'open' && !ch.lock) {
          branches.push({ id: `via_${ch.link.id}`, kind: 'linked', name: `借助「${ch.link.name}」`, ...(meat ? { entry: nextEntry() } : {}), need: { link: ch.link.id } })
        }
      }
      if (meat && scoutStages.includes(i)) branches.push({ id: `back_s${n}`, kind: 'scouted', name: '踩點才知道的路', entry: nextEntry(), need: { scouted: `route_s${n}` } })
      if (net && scoutNet.has(i)) branches.push({ id: `back_s${n}`, kind: 'scouted', name: '踩點才知道的路', need: { scouted: `route_s${n}` } })
      if (face === 'opinion') {
        if (opScout.has(i)) branches.push({ id: `back_s${n}`, kind: 'scouted', name: '踩點才知道的路', need: { scouted: `route_s${n}` }, open: { ...opR.scout_open } })
        // 輿論面只有分支、回合數、gives（沒有遭遇、沒有目標）；主面是輿論時前面的短戰的對手強度比決定性那一場低
        const opFace: Record<string, unknown> = { branches, rounds: last ? opR.rounds : opR.short_rounds }
        const giveOp = chosen.find((ch) => ch.from === n && ch.fromFace === face)
        if (giveOp) opFace.gives = giveOp.link.id
        if (opMain && !last && strengthShort !== setupStrength) opFace.opponent = { strength: strengthShort }
        st.built.opinion = opFace
        continue
      }
      const ranks = [...(last ? enc.last : enc.normal)]
      const f: Record<string, unknown> = { branches, encounter: ranks }
      if (net) {
        if (netLive) for (const r of new Set<Rank>(ranks)) usedNet.push({ stage: n, faction, rank: r, ...(netT?.lace ? { color: netT.lace } : {}) })
        f.layer = netLayers[netIdx.indexOf(i)]
        if (netT?.lace) f.lace = netT.lace
        if (netT?.facility) f.facility = netT.facility
        // 主面是內海：最後一個階段的目標從模板的清單抽（沒寫是下載，turns 3）；中間的內海階段通過閘門就算
        if (last && type.main === 'net') {
          const kind = nrng.pick(netT?.objectives ?? ['download'])
          f.objective = { kind, ...(kind === 'download' ? { turns: 3 } : {}) }
        }
        if (airgap && last) f.locked_by = airgap.link.id
      }
      const give = chosen.find((ch) => ch.from === n && ch.fromFace === face)
      if (give) f.gives = give.link.id
      if (meat && smap && sheet) {
        f.map = smap.id
        f.sheet = sheet.id
        const guards = reach ? reach.posts : marksOf(sheet, 'G')
        // 同一張圖頁再用一次時，崗換一個（有得換的話）：★ 與守衛的位置跟上一段不同（0hf；亂數照舊抽一次）
        const prior = sameSheet.get(`${smap.id}/${sheet.id}`)
        const posts = prior && guards.length > 1 && guards.includes(prior.post) ? guards.filter((g) => g !== prior.post) : guards
        f.post = rng.pick(posts)
        if (face === 'meat') sameSheet.set(`${smap.id}/${sheet.id}`, { post: f.post as string, entry: (branches[0] as { entry?: string }).entry ?? '' })
        if (last && type.main === 'meat') {
          const goal: Record<string, unknown> = { kind: decisive.kind }
          if (decisive.kind === 'reach' || decisive.kind === 'take' || decisive.kind === 'check') goal.at = rng.pick(far ? far.goals : reach && reach.goals.length > 0 ? reach.goals : marksOf(sheet, decisive.at!))
          if (decisive.kind === 'check') goal.basic = decisive.basic
          if (decisive.kind === 'scene') { goal.with = sceneWith; goal.goal = decisive.goal; if (decisive.nature) goal.nature = decisive.nature }
          f.goal = goal
        }
      } else if (last && !meat) {
        const goal: Record<string, unknown> = { kind: decisive.kind }
        if (decisive.kind === 'scene') { goal.with = sceneWith; goal.goal = decisive.goal; if (decisive.nature) goal.nature = decisive.nature }
        f.goal = goal
      }
      // 詞條：多幾個敵人、帶附屬單位
      if (meat) {
        for (const { stage: at, parts: ef } of placedParts) {
          if (at !== undefined && at !== n) continue
          if (ef.foes_plus) (f.encounter as Rank[]).push(...Array.from({ length: ef.foes_plus }, (): Rank => 'minion'))
          if (ef.foes_add) (f.encounter as Rank[]).push(...ef.foes_add)
          if (ef.extra_encounter) for (const r of ef.extra_encounter.ranks) used.push({ stage: n, faction: ef.extra_encounter.faction ?? faction, rank: r })
          if (ef.attached) {
            // 同一種合併、總數夾到 4（enemies 的 attached 每筆最多 4）
            const merged = new Map<string, number>()
            for (const a of [...((f.attached as Array<{ enemy: string; count: number }> | undefined) ?? []), ...ef.attached.map((a) => ({ enemy: a.enemy, count: a.count ?? 1 }))]) merged.set(a.enemy, Math.min(4, (merged.get(a.enemy) ?? 0) + a.count))
            f.attached = [...merged].map(([enemy, count]) => ({ enemy, count }))
          }
        }
        for (const r of new Set<Rank>([...(f.encounter as Rank[]), 'minion'])) used.push({ stage: n, faction, rank: r })
      }
      st.built[face] = f
    }
  })

  // 挑得到敵人嗎（要把每一個用到的位階都問過；增援是雜兵）
  const cache = new Map<string, boolean>()
  const highest = Math.min(5, grade + 1)
  for (const u of used) {
    if (!pickable(k, state, u.faction, grade, u.rank, cache) || (u.stage === total && !pickable(k, state, u.faction, highest, u.rank, cache))) {
      return `挑不到敵人：勢力 ${u.faction}、等級 ${grade}、位階 ${u.rank}。`
    }
  }

  // 內海面的遭遇：網內的兵種挑得到嗎（挑不到整件委託做不完，只能放棄、扣信譽；挑不到就整件重抽：換類型、換勢力）
  for (const u of usedNet) {
    if (!pickable(k, state, u.faction, grade, u.rank, cache, { ...(u.color ? { color: u.color } : {}) })) {
      return `挑不到內海的敵人：勢力 ${u.faction}、等級 ${grade}、位階 ${u.rank}${u.color ? `、顏色 ${u.color}` : ''}。`
    }
  }

  // 連動的資料：效果的 stage 一律是接上的那個階段；連動沒寫效果時照種類與幫到的那一面給預設的（linkEffectOf；0lf-A）
  const links: Record<string, unknown> = {}
  for (const ch of chosen) {
    const effect = linkEffectOf(ch.link, ch.toFace, ch.to)
    links[ch.link.id] = { type: ch.link.type, name: ch.link.name, ...(effect ? { effect } : {}), ...(ch.link.major_only ? { major_only: true } : {}) }
  }

  // 簡報、標題、報酬
  const finalMeat = [...stages].reverse().find((s) => s.built.meat)?.built.meat
  const lastPlaced = meatAt[meatAt.length - 1]
  const placeSheet = lastPlaced && finalMeat ? lastPlaced.map.sheets.find((s) => s.id === finalMeat.sheet) : undefined
  const place = placeSheet?.name ?? lastPlaced?.map.name ?? district?.name ?? fixer.district
  const factionText = factionName(k, faction)
  // 委託人的名字：滅火、洗白、造勢是替委託人出面，目標勢力是對手（長局第二輪 L12 ⑧）；那一區沒有別的勢力可以當委託人時寫「委託人」
  const employerText = employer !== undefined ? factionName(k, employer) : '委託人'
  const fill: Record<string, string> = { faction: factionText, employer: employerText, district: String(district?.name ?? fixer.district), place: String(place), fixer: String(fixer.name ?? fixer.id) }
  // 那個人是誰（護送、暗殺；v0.1.7 決定 14、15）：自己一條亂數，不動別的抽數
  const who = type.who && type.who.length > 0 ? deriveRng(state.rng, `commission_gen/${c.label}/who`).pick(type.who) : undefined
  fill.who = who ?? '一個人'
  const brief = c.hint.brief ?? type.brief.replace(/\{([^{}]*)\}/g, (m, key: string) => fill[key] ?? m)
  // 標題的地點跟著簡報寫的那一個（0ll-C；r46：「護送・陸側閘門與堆場」的簡報講「送過櫻町」）：簡報模板用 {place} 的，標題寫副本地圖那一處；簡報只講 {district} 的（護送與輿論類），標題也寫區名
  const titlePlace = /\{place\}/.test(type.brief) ? place : String(district?.name ?? fixer.district)
  const title = c.hint.title ?? `${type.name}・${titlePlace}`
  const [lo, hi] = rules.reward_range[grade] ?? DEFAULT_GEN_RULES.reward_range[grade]!
  const [t0, t1] = SCALE_POS[scale]
  const from = lo + (hi - lo) * t0
  const to = lo + (hi - lo) * t1
  const rolled = clamp(Math.round(rng.int(Math.round(from), Math.max(Math.round(from), Math.round(to))) / 10) * 10, lo, hi)
  const reward = c.hint.pay ?? rolled

  // 輿論面的設定（M5-fixer-opinion）：有輿論階段才有 opinion_setup；結果連動 op_major／op_minor／op_lost 併進 links
  const opinionBuilt = ((): { setup: Record<string, unknown>; foeName: string; cells: ReturnType<typeof valuableCells>; kindName: string } | null => {
    const tpl = type.opinion
    if (opIdx.length === 0 || !tpl) return null
    const srng = deriveRng(state.rng, `commission_gen/${c.label}/opinion/scores`)
    const rowIds = tpl.scores !== undefined ? [tpl.scores] : (opR.kind_scores[tpl.topic_kind] ?? [])
    const rowId = rowIds.length > 0 ? srng.pick(rowIds) : undefined
    const scores = rowId !== undefined ? scoresRowOf(k, opR, rowId) : null
    if (!scores) return null
    const foe = opponentIdFor(k, faction)
    // 議題寫的是誰的事：守方（滅火、洗白）與簡報講明替委託人出面的寫委託人；替人拉聲量的 ignite 叫「造勢」，不叫「引爆」
    const forEmployer = type.brief.includes('{employer}') || (DEFENDING_KINDS as readonly string[]).includes(tpl.topic_kind)
    const kindName = forEmployer && tpl.topic_kind === 'ignite' ? '造勢' : OPINION_KIND_NAME[tpl.topic_kind]
    const built = buildOpinionSetup({
      tpl, commission: commissionIdOf(c.seed), kindName, factionName: forEmployer ? employerText : factionText, target: faction, employer, opponent: foe, strength: setupStrength,
      rounds: opMain ? opR.rounds : opR.short_rounds, scores, types: tpl.types ?? opR.kind_types[tpl.topic_kind] ?? [], links, defaults: resultDefaults,
    })
    Object.assign(links, built.links)
    const foeEntry = foe === 'pr_generic' || !k.content.hasKind('pr_opponent') ? undefined : k.content.get('pr_opponent', foe)
    return { setup: built.setup as unknown as Record<string, unknown>, foeName: typeof foeEntry?.name === 'string' ? foeEntry.name : `${factionText}的公關`, cells: valuableCells(scores), kindName }
  })()
  if (opIdx.length > 0 && !opinionBuilt) return '查不到議題的分數列，組不出輿論戰的設定。'
  const opinionNote = opinionBuilt

  // 副本直播的目標（COMMISSIONS 第 11 節）：模板有候選、而且世界裡有人定義 stream_goal 才寫；一到三個，照種子挑
  // 要拿到某個連動的目標（link_held）：這一件沒有一個階段給得出那個連動就不列，不然播一整場也做不到（v0.1.9 H8）
  const given = new Set(stages.flatMap((s) => Object.values(s.built).map((f) => (f as { gives?: unknown } | undefined)?.gives)))
  const reachable = (id: string): boolean => {
    const check = k.content.get<ContentEntry & { check?: { event?: unknown; key?: unknown; count_max?: unknown } }>(STREAM_GOAL_KIND, id)?.check
    return check?.event !== 'link_held' || check.key === undefined || check.count_max === 0 || given.has(check.key)
  }
  const goalPool = Array.isArray(type.stream_goals) && k.content.hasKind(STREAM_GOAL_KIND) ? type.stream_goals.filter((id) => isText(id) && k.content.has(STREAM_GOAL_KIND, id) && reachable(id)) : []
  let streamGoals: string[] = []
  if (goalPool.length > 0 && opR.stream_goals.max > 0) {
    const grng = deriveRng(state.rng, `commission_gen/${c.label}/stream`)
    const want = Math.min(goalPool.length, grng.int(Math.max(1, opR.stream_goals.min), opR.stream_goals.max))
    streamGoals = shuffle(grng, goalPool).slice(0, want)
  }

  // 詞條在副本裡生效的部分（M7-engine-followups-5 GP10）：生成時已經加進遭遇的（attached、foes_plus、foes_add）與整件開始的 alert_start 不寫
  const modFx = placedParts.flatMap(({ id, stage, parts }) => {
    const rest = Object.fromEntries(Object.entries(parts).filter(([key]) => !(MOD_GEN_KEYS as readonly string[]).includes(key) && !(key === 'alert_start' && stage === undefined)))
    return Object.keys(rest).length > 0 ? [{ id, ...(stage !== undefined ? { stage } : {}), ...clone(rest) }] : []
  })
  const commission: CommissionDef = {
    id: commissionIdOf(c.seed), name: title, place: String(place), kind: type.id, main: type.main, scale, grade, target_faction: faction, district: fixer.district,
    ...(isText(fixer.block) ? { block: fixer.block } : {}),
    client: fixer.id,
    ...(who !== undefined ? { who } : {}),
    ...(employer !== undefined ? { employer } : {}),
    ...(targetId ? { target: { id: targetId, faction } } : {}),
    ...(chosenMods.length > 0 ? { modifiers: chosenMods.map((m) => m.id) } : {}),
    ...(alertTotal !== 0 ? { alert_start: clamp(alertTotal, -100, 100) } : {}),
    ...(modFx.length > 0 ? { mod_fx: modFx } : {}),
    stages: stages.map((s) => ({ name: s.name, faces: s.built as Record<string, unknown> })),
    links,
    ...(opinionBuilt ? { opinion_setup: opinionBuilt.setup } : {}),
    ...(streamGoals.length > 0 ? { stream_goals: streamGoals } : {}),
  }

  // 未知清單 4～8 項：每一項都指到副本裡真的東西（目標、雇主先只給旗標）
  interface Cand2 { cat: Cat; text: string; reveal: Reveal; face?: 'meat' | 'net' | 'opinion' }
  const paths: Cand2[] = []
  const rest: Cand2[] = []
  stages.forEach((s, i) => {
    const n = i + 1
    if (n < total) rest.push({ cat: 'stage', text: `第 ${n} 階段（${s.name}）可以選：${s.faces.map((f) => FACE_NAME[f]).join('、')}。`, reveal: { stage: n } })
    const m = s.built.meat as { encounter?: Rank[]; branches?: Branch[] } | undefined
    if (m) {
      // 守備寫「最多」：隊伍不足四人時遭遇照出戰人數縮減（ENEMIES 第 13 節），生成時不知道出戰人數（0dc，待修 2）
      rest.push({ cat: 'guard', text: `第 ${n} 階段的守備：最多 ${(m.encounter ?? []).length} 個人（${rankSummary(m.encounter ?? [])}）。`, reveal: { guards: n } })
      const b = m.branches?.find((x) => x.kind === 'scouted')
      if (b) paths.push({ cat: 'path', text: `第 ${n} 階段多一條路：${b.name}。`, reveal: { branch: String((b.need as { scouted: string }).scouted) } })
    }
    // 內海的階段（M3）：蕾絲與層、沒有現實面時的守備、只有內海面才有的踩點的路；都標 face: net
    const nf = netLive ? (s.built.net as { encounter?: Rank[]; branches?: Branch[]; layer?: string; lace?: string } | undefined) : undefined
    if (nf) {
      const layerName = LAYER_NAME[String(nf.layer)] ?? String(nf.layer)
      rest.push({ cat: 'lace', text: nf.lace ? `第 ${n} 階段的內海面在${layerName}，由${LACE_NAME[nf.lace] ?? nf.lace}看守。` : `第 ${n} 階段的內海面在${layerName}。`, reveal: { flag: `lace_s${n}` }, face: 'net' })
      if (!m) rest.push({ cat: 'guard', text: `第 ${n} 階段內海的守備：最多 ${(nf.encounter ?? []).length} 個守衛（${rankSummary(nf.encounter ?? [])}）。`, reveal: { guards: n }, face: 'net' })
      const nb = nf.branches?.find((x) => x.kind === 'scouted')
      if (nb && !m?.branches?.some((x) => x.kind === 'scouted')) paths.push({ cat: 'path', text: `第 ${n} 階段的內海面多一條路：${nb.name}。`, reveal: { branch: String((nb.need as { scouted: string }).scouted) }, face: 'net' })
    }
    // 輿論的階段（M5）：對手與強度（守備那一類）、踩點開出來的路；議題哪幾格值錢整件委託寫一項（下面）
    const of = s.built.opinion as { branches?: Branch[]; opponent?: { strength?: number } } | undefined
    if (of && opinionNote) {
      rest.push({ cat: 'guard', text: `第 ${n} 階段的輿論面：對手是${opinionNote.foeName}，強度 ${of.opponent?.strength ?? setupStrength}。`, reveal: { flag: `opinion_foe_s${n}` }, face: 'opinion' })
      const ob = of.branches?.find((x) => x.kind === 'scouted')
      const route = ob ? String((ob.need as { scouted: string }).scouted) : null
      if (ob && route && !paths.some((x) => (x.reveal as { branch?: string }).branch === route)) paths.push({ cat: 'path', text: `第 ${n} 階段的輿論面多一條路：${ob.name}。`, reveal: { branch: route }, face: 'opinion' })
    }
  })
  if (opinionNote) {
    const cellText = opinionNote.cells.map((x) => `${x.name}（${x.score} 分）`).join('、')
    rest.push({ cat: 'target', text: `輿論戰的議題（${opinionNote.kindName}）：最值錢的格子是${cellText || '沒有特別高分的格子'}。`, reveal: { flag: 'opinion_topic' }, face: 'opinion' })
  }
  for (const m of chosenMods) rest.push({ cat: 'modifier', text: `${m.name}：${m.text}`, reveal: { modifier: m.id } })
  rest.push({ cat: 'target', text: '目標的行蹤與作息摸清楚了。', reveal: { flag: 'target_known' } })
  rest.push({ cat: 'employer', text: `${fill.fixer}沒說的事：雇主另有盤算。`, reveal: { flag: 'employer_secret' } })
  const want = Math.max(rng.int(UNKNOWN_MIN, UNKNOWN_MAX), paths.length)
  const picked = [...paths, ...shuffle(rng, rest)].slice(0, want)
  if (picked.length < UNKNOWN_MIN) return '未知清單湊不到 4 項。'
  const ordered = picked.map((u, idx) => ({ u, idx })).sort((a, b) => CATS.indexOf(a.u.cat) - CATS.indexOf(b.u.cat) || a.idx - b.idx).map((x) => x.u)
  const unknowns: UnknownItem[] = ordered.map((u, i) => ({ id: `u${i + 1}_${u.cat}`, cat: u.cat, text: u.text, reveal: u.reveal, ...(u.face ? { face: u.face } : {}) }))

  const offer: Offer = { id: offerIdOf(c.seed), commission, title, brief, reward, unknowns }

  // 通過格式的檢查（commission 這個內容種類沒裝時跳過）
  const bad = [...offerProblems(offer)]
  if (k.content.hasKind(COMMISSION_KIND)) bad.push(...k.content.validate(COMMISSION_KIND, [commission]))
  if (bad.length > 0) return `生成的結果沒有通過檢查：${bad.slice(0, 3).join('；')}`
  return offer
}

/** 事件寫死的幾樣（start_commission 的 target、title、brief、pay；0 高-1）：有寫就照寫，沒寫照平常生成。 */
export interface GenHint {
  /** 目標勢力（faction 的 id）：代替抽的那一個 */
  target?: string
  /** 委託的名稱：代替「類型・地點」 */
  title?: string
  /** 簡報：代替類型的簡報模板 */
  brief?: string
  /** 現金報酬（整數，0 以上）：代替照等級與規模抽的那一個；之後照常過 fixer.reward */
  pay?: number
}

export interface GenOpts extends GenHint {
  fixer: FixerEntry
  /** 同一個 seed 永遠生成同一件 */
  seed: string
  /** 指定委託類型（有寫就用它、不抽；M7-event-effects 的 start_commission）。要是這位中間人現在抽得到的類型，不然生成不成立 */
  type?: string
}

export interface GenTrace {
  offer: Offer | null
  /** 每一次抽的結果：不成立的原因（成功的那一次是 null） */
  tries: Array<string | null>
}

/**
 * 生成一件委託，附每一次抽的結果：挑不到敵人（或接不上連動、沒有檢查過）的組合重抽，最多重抽 GEN_RETRIES 次；還是不行回傳 offer: null。
 * 亂數是 deriveRng(state.rng, 'commission_gen/<seed>')；重抽時 seed 後面加「#r次數」。
 */
export function generateTrace(k: Kernel, state: GameState, opts: GenOpts): GenTrace {
  const tries: Array<string | null> = []
  for (let a = 0; a <= GEN_RETRIES; a++) {
    const label = a === 0 ? opts.seed : `${opts.seed}#r${a}`
    const rng = deriveRng(state.rng, `commission_gen/${label}`)
    const r = build({ k, state, fixer: opts.fixer, rng, rules: genRules(k), reg: registeredFaces(k), seed: opts.seed, label, ...(opts.type !== undefined ? { type: opts.type } : {}), hint: { target: opts.target, title: opts.title, brief: opts.brief, pay: opts.pay } })
    if (typeof r !== 'string') {
      tries.push(null)
      return { offer: r, tries }
    }
    tries.push(r)
  }
  return { offer: null, tries }
}

/** 生成一件委託（不成立回傳 null）。同一個狀態、同一個 seed 一模一樣。 */
export function generate(k: Kernel, state: GameState, opts: GenOpts): Offer | null {
  return generateTrace(k, state, opts).offer
}

/** fixer.offers 的 seed：中間人加日子加第幾件。 */
export const offerSeed = (fixer: string, day: number, i: number): string => `${fixer}/${day}/${i}`

/**
 * 這個中間人這一天的委託（掛點 fixer.offers 的答案）：每天三件；有人註冊 enemy_pick 時挑不到敵人的組合重抽，還是不行就少給一件。
 * 同一天回答一樣的東西：亂數用的存檔游標固定在 0，中間擲了幾次骰都不變（信譽升階之後等級會變，那是狀態變了）。
 */
export function offersFor(k: Kernel, state: GameState, fixer: FixerEntry, day: number): Offer[] {
  if (eligibleTypes(k, fixer).length === 0) return []
  const pinned: GameState = { ...state, rng: { seed: state.rng.seed, cursor: 0 } }
  const out: Offer[] = []
  for (let i = 0; i < OFFERS_PER_DAY; i++) {
    const seed = offerSeed(fixer.id, day, i)
    const o = generate(k, pinned, { fixer, seed })
    if (o) out.push(withReward(k, pinned, fixer, o, seed))
  }
  return out
}

/**
 * 事件開給主角的一件指名委託（start_commission；M7-event-effects）：亂數的游標固定在 0（同一份存檔同一刻結果一樣），生成之後和每天的三件一樣過 fixer.reward。
 * seed 是呼叫的人給的字串；type 有寫就用它、不抽。生成不成回傳 null。
 */
export function pushedOffer(k: Kernel, state: GameState, fixer: FixerEntry, seed: string, hint: GenHint & { type?: string } = {}): Offer | null {
  const pinned: GameState = { ...state, rng: { seed: state.rng.seed, cursor: 0 } }
  const o = generate(k, pinned, { fixer, seed, ...hint })
  return o ? withReward(k, pinned, fixer, o, seed) : null
}

/**
 * 生成的委託問一次掛點 fixer.reward（phase offer；dev/work/M4-part-sources.md）：第一個格式合格的回答算，存成 offer.extra，現金先乘 cash_pct
 * （照生成時的做法四捨五入到十位，不低於 0）；沒有人回答就原樣不動。state 是游標固定在 0 的那一份，所以同一天問幾次都一樣。
 */
function withReward(k: Kernel, pinned: GameState, fixer: FixerEntry, o: Offer, seed: string): Offer {
  const c = o.commission
  const commission: { id: string; kind?: string; grade: number; employer?: string; reward: number } = {
    reward: o.reward, id: c.id, ...(typeof c.kind === 'string' ? { kind: c.kind } : {}), grade: gradeOf(c), ...(typeof c.employer === 'string' && c.employer.trim() && c.employer !== 'none' ? { employer: c.employer } : {}),
  }
  for (const h of k.hooks.run('fixer.reward', { state: pinned, phase: 'offer', fixer: fixer.id, commission, seed })) {
    if (rewardExtraProblems(h.result).length > 0) continue
    const extra = cleanExtra(h.result)!
    return { ...o, reward: extra.cash_pct === undefined ? o.reward : Math.max(0, Math.round((o.reward * extra.cash_pct) / 10) * 10), extra }
  }
  return o
}
