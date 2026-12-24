// L6 功能 scene 的資料與純函式：內容種類、規則數字、場景狀態、讀角色身上的資料。不碰登錄表（登錄在 index.ts）。
// 規格：LEWD_SYSTEM 第 3 節（3.5 節是完整的規則）；DATA 第 3 節（3.1 夜課的 scene 欄位、3.2 體位、3.3 成人道具、3.4 部位）、第 4 節 adult_scene；
//       CORE_RULES 4.2 節；dev/adr/0016 G6、G11；dev/work/M2-scene.md。
// 不 import 別的功能：橋參數與傾向只認 DATA 第 8 節的格式（actor.ext.bridge、actor.ext.tendency），敏感度優先問 k.stats 的 bridge_sensitivity。
//
// M4-scene-seats：場景的狀態是第二版（SceneRaw，v: 2）：照角色的 id 記座位與配對，不再寫死「主角」與「對方」兩格。
// 存在 state.ext.scene 的就是第二版；讀到舊的（沒有 v：pc／partner 兩格的那一種）時就地轉成第二版。
// Who（'pc' | 'partner'）還留在這裡，只做一對一的舊名字：畫面資料（view.ts）與報告的舊鍵用；引擎內部一律用角色的 id。

import type { Actor, ActorId, Condition, ContentEntry, GameState, Kernel, Origin, SyncGear, TimelineBeat } from '../../core'
import { BASE_SCENE_PARTS, DOCILITY_VS_PREFIX, SYNC_GEARS, clone, isRecord, isSyncGear, syncCapOf, syncGearIndex, vsStat } from '../../core'
import { applyDeep, isAxisTag, isDeepTag, knowFor, nightFieldProblems, openingOf, resonanceSceneProblems, sceneFor } from './night'
import type { SceneIntro } from './intro'
import type { NightUse, NightUseDef, PartBonus, SceneLike, TimedKind } from './skills'
import { NIGHT_USES, isUse, markOf, passiveExtraProblems, readPartBonus, readUseDef, useOfScene } from './skills'

export const OWNER = 'scene'
/** state.ext 的鍵、活動的種類。 */
export const EXT = 'scene'
export const ACTIVITY = 'scene'

export const POSITION_KIND = 'position'
export const SKILL_KIND = 'night_skill'
export const RULE_KIND = 'scene_rule'
/** 衍生數值：成人場景開場契合的加減（基礎 0；暫時狀態等被動效果加上去，openingFit 讀主角的；M7-engine-B）。 */
export const FIT_START_STAT = 'scene_fit_start'
/** 開場主動權的加減（M7-perk-stats；CHARACTER 4.5 掌控全場）：openingInit 加主角的、減對方的。−50～50 */
export const LEAD_STAT = 'scene_lead'

// ---- 名字與固定的清單 ----

export const NATURES = ['mutual', 'trade', 'work', 'contract', 'forced', 'captive', 'solo'] as const
export type Nature = (typeof NATURES)[number]
export const NATURE_NAME: Record<Nature, string> = { mutual: '兩情相悅', trade: '交易', work: '工作', contract: '契約', forced: '被迫', captive: '俘虜', solo: '獨自' }
/** 有對象的性質（單人的 solo 沒有對象，不用開場的主動權與對方的行動權重）。 */
export type PairNature = Exclude<Nature, 'solo'>
export const isNature = (v: unknown): v is Nature => (NATURES as readonly unknown[]).includes(v)

export const ROLES = ['guest', 'worker', 'holder', 'bound', 'none'] as const
export type Role = (typeof ROLES)[number]
export const ROLE_NAME: Record<Role, string> = { guest: '客人', worker: '工作的人', holder: '持約人', bound: '契約人', none: '沒有特別的身分' }
export const isRole = (v: unknown): v is Role => (ROLES as readonly unknown[]).includes(v)

export const GOALS = ['info', 'please', 'obey', 'stall', 'footage'] as const
export type Goal = (typeof GOALS)[number]
export const GOAL_NAME: Record<Goal, string> = { info: '套話', please: '取悅', obey: '讓對方聽話', stall: '拖住對方', footage: '拿素材' }
export const isGoal = (v: unknown): v is Goal => (GOALS as readonly unknown[]).includes(v)

/** 性質對應的內容篩選標籤（LEWD_SYSTEM 第 9 節、ENEMIES 6.1 節）：關掉時這一種場景開不起來。 */
export const NATURE_FILTER: Partial<Record<Nature, { tag: string; name: string }>> = {
  forced: { tag: 'pc_unwilling', name: '主角非自願' },
  captive: { tag: 'target_unwilling', name: '對象非自願' },
  contract: { tag: 'contract_dom', name: '契約支配' },
}

/** 場景的部位（LEWD_SYSTEM 3.5 節第四點；DATA 1 節、3.2、3.4）。「私處」（front）不分哪一種身體。加裝一律是 `addon`、觸手一律是 `tentacle`（DATA 第 1 節；內海化身、體位一覽、轉換器同一套，M7-small-2 SM1）。 */
export const BASE_PARTS = BASE_SCENE_PARTS
export const PART_NAME: Record<string, string> = {
  mouth: '口', hand_l: '左手', hand_r: '右手', chest: '胸', front: '私處', back: '後庭', legs: '腿足', addon: '加裝', toy: '道具', tail: '尾', tentacle: '觸手',
}
export const partName = (id: string): string => PART_NAME[id] ?? id

/**
 * 內容篩選「身體的私密描寫」（contentOff 的 intimate_body）關掉時要把名字收起來的部位（UI-BATTLE-TOKEN-1：原本寫在介面的 INTIMATE_PARTS，規則搬回引擎）。
 * PartView.intimate 照它給；化身編輯器問 isIntimatePart。加裝（addon）是 M7-small-2 SM1 加的。
 */
export const INTIMATE_PARTS: readonly string[] = ['chest', 'front', 'back', 'addon', 'tail', 'tentacle']
export const isIntimatePart = (id: string): boolean => INTIMATE_PARTS.includes(id)
/** 說話可以用的自己的部位：口或手勢（LEWD_SYSTEM 3.5 節第五點）。 */
export const TALK_PARTS: readonly string[] = ['mouth', 'hand_l', 'hand_r']

/** 一對一的舊名字：'pc' 是第一個座位（主角），'partner' 是第二個。只給畫面資料與報告的舊鍵用；引擎內部用角色的 id。 */
export type Who = 'pc' | 'partner'
export const other = (w: Who): Who => (w === 'pc' ? 'partner' : 'pc')

export const KINDS = ['pair', 'group', 'solo'] as const
export type SceneKind = (typeof KINDS)[number]
export const LAYERS = ['meat', 'net'] as const
export type SceneLayer = (typeof LAYERS)[number]
/** 進行中就把沒寫 layer 的場景當成內海場景的活動（dive 潛入中、netrun 與 face.net 網內的行程；M4-scene-net）。 */
export const NET_ACTIVITIES = ['dive', 'netrun', 'face.net'] as const

/**
 * 這個人在這一層的性別（內海看化身那一份，現實看角色的）。內海只認格式：actor.ext.deck.avatar.gender 是五個性別值之一就用它，
 * 沒有這一欄（或不是五個值）照角色自己的；不 import deck。性別不在五個值裡（NPC 沒寫）回傳 undefined。
 */
export function genderIn(state: Pick<GameState, 'actors'>, actor: ActorId, layer: SceneLayer): string | undefined {
  const a = state.actors[actor]
  if (!a) return undefined
  if (layer === 'net') {
    const deck = a.ext.deck
    const av = isRecord(deck) && isRecord(deck.avatar) ? deck.avatar.gender : undefined
    if (typeof av === 'string' && Object.prototype.hasOwnProperty.call(GENDER_FILTER, av)) return av
  }
  return a.gender
}

/** 對象的性別對到的內容篩選標籤（LEWD_SYSTEM 第 9 節）：關掉時，這個性別的對象開不起場景。 */
export const GENDER_FILTER: Record<string, { tag: string; name: string }> = {
  male: { tag: 'male_partner', name: '男性對象' },
  female: { tag: 'female_partner', name: '女性對象' },
  femboy: { tag: 'femboy_partner', name: '男娘與偽娘對象' },
  trans_f: { tag: 'trans_partner', name: 'TS 對象' },
  futa: { tag: 'futa_partner', name: '扶他對象' },
}
/** NTR 的內容篩選：setup.tags 含它而它被關掉，場景開不起來。 */
export const NTR_FILTER = { tag: 'ntr', name: 'NTR' }

/** 十種行動（LEWD_SYSTEM 3.5 節第五點；第十種「換檔」是 M3-scene-sync 加的）。end_turn 不是行動，是把回合交出去。 */
export const ACTIONS = ['dominate', 'yield', 'tease', 'restrain', 'skill', 'talk', 'item', 'switch', 'gear', 'stop'] as const
/** 單人才有的兩種行動（M4-scene-solo；LEWD_SYSTEM 3.5 節第九點）：加快、放慢，取代主導與迎合。 */
export const SOLO_ACTIONS = ['faster', 'slower'] as const
/** 多人才有的兩種行動（M4-scene-circles）：換圈、把別圈的一個人叫過來。 */
export const CIRCLE_ACTIONS = ['move_circle', 'call'] as const
/** 共鳴給的兩種行動（M4-night-resonance）：once（每場一次的特殊動作：主動權直接設成 70／30、契合拉到 50）、dress（脫下或換上一件衣服；第一次不花行動點的共鳴）。沒有對應的共鳴就用不出來。 */
export const RESONANCE_ACTIONS = ['once', 'dress'] as const
/** 道具的狀態給的行動（0kn-S2；ITEMS 7.3 節規則 1）：拿掉身上（或別人身上）的一個狀態。場上沒有狀態時不列。 */
export const STATE_ACTIONS = ['unstate'] as const
export type ActionId = (typeof ACTIONS)[number] | (typeof CIRCLE_ACTIONS)[number] | (typeof SOLO_ACTIONS)[number] | (typeof RESONANCE_ACTIONS)[number] | (typeof STATE_ACTIONS)[number]
export const ACTION_NAME: Record<ActionId | 'end_turn', string> = {
  once: '夜課的功夫', dress: '脫換衣服', unstate: '拿掉狀態',
  dominate: '主導', yield: '迎合', tease: '挑逗', restrain: '克制', skill: '技能', talk: '說話', item: '道具', switch: '切換體位', gear: '換檔', stop: '停下', end_turn: '結束回合',
  move_circle: '換圈', call: '叫人過來', faster: '加快', slower: '放慢',
}

// ---- 骰子 ----

/**
 * 一組骰：正負號、顆數、面數、固定值。my_load 與 their_load 寫成 "2d6"、"1d6" 或 0；負的是減輕（藥、冷靜貼片）。
 * plus（M7-small-1，IN2；dev/adr/0057 第一節）：骰的陣列 ['1d6', '1d3'] 讀成第一組加上 plus（其餘幾組，各自帶正負號），擲、範圍、文字都照組相加；只有一組時沒有這個鍵。
 */
export interface Die { sign: 1 | -1; n: number; sides: number; flat: number; plus?: Die[] }
export const NO_DIE: Die = { sign: 1, n: 0, sides: 0, flat: 0 }
/** 存進狀態的骰（連接的持續值）：骰的原樣、整數，或骰的陣列（IN2）。 */
export type DieSpec = string | number | Array<string | number>
const DIE_RE = /^(-?)(\d*)d(\d+)$/

/** 沒寫是沒有；格式不對是 null。 */
export function parseDie(v: unknown): Die | null {
  if (v === undefined || v === null) return NO_DIE
  if (typeof v === 'number') return Number.isSafeInteger(v) ? { sign: v < 0 ? -1 : 1, n: 0, sides: 0, flat: Math.abs(v) } : null
  if (typeof v !== 'string') return null
  const t = v.replace(/\s+/g, '')
  if (/^-?\d+$/.test(t)) return parseDie(Number(t))
  const m = DIE_RE.exec(t)
  if (!m) return null
  const n = m[2] === '' ? 1 : Number(m[2])
  const sides = Number(m[3])
  if (n < 1 || n > 20 || sides < 2 || sides > 100) return null
  return { sign: m[1] === '-' ? -1 : 1, n, sides, flat: 0 }
}

/**
 * 一個骰或骰的陣列（加起來；M7-small-1 IN2：1d6＋1d3 寫成 ['1d6', '1d3']，和被動與主動的 SceneFx 同一種寫法）。
 * 連接技能與道具的 on_use、link，「深」的 deep.on_use、deep.link 用它讀。沒寫是沒有；格式不對（空陣列、陣列裡有一個不是骰）是 null。
 */
export function parseDice(v: unknown): Die | null {
  if (!Array.isArray(v)) return parseDie(v)
  if (v.length === 0) return null
  const list = v.map((x) => (x === undefined || x === null ? null : parseDie(x)))
  if (list.some((d) => d === null)) return null
  const [first, ...rest] = list as Die[]
  return rest.length > 0 ? { ...first!, plus: rest } : first!
}

/** 一組骰拆成照序的每一組（沒有 plus 的就是它自己）。 */
export function dieGroups(d: Die): Die[] {
  return d.plus ? [{ sign: d.sign, n: d.n, sides: d.sides, flat: d.flat }, ...d.plus] : [d]
}

export const isNoDie = (d: Die): boolean => dieGroups(d).every((g) => g.n === 0 && g.flat === 0)
/** 有沒有要擲的骰子（不只固定值）：挑逗多的那一顆只加在有骰子的上面。 */
export const dieHasDice = (d: Die): boolean => dieGroups(d).some((g) => g.n > 0)

/** 一組骰的文字（預覽與連接用）：2d6、−1d6、0；好幾組照序接起來（1d6+1d3、2d6−1d3）。 */
export function dieText(d: Die): string {
  if (isNoDie(d)) return '0'
  const one = (g: Die): string => (g.n > 0 ? `${g.n}d${g.sides}${g.flat ? `+${g.flat}` : ''}` : String(g.flat))
  return dieGroups(d).filter((g) => g.n > 0 || g.flat > 0).map((g, i) => (g.sign < 0 ? `−${one(g)}` : i === 0 ? one(g) : `+${one(g)}`)).join('')
}

export interface Dice {
  int(min: number, max: number): number
}

/**
 * 擲一組骰（extra 是多出來的顆數，挑逗的下一個行動；只加在第一組有骰子的上面，沒有骰子的不加）。順序固定：照組、一顆一顆照序擲。
 */
export function rollDie(dice: Dice, d: Die, extra = 0): number {
  let left = extra
  let sum = 0
  for (const g of dieGroups(d)) {
    const e = left > 0 && g.n > 0 ? left : 0
    if (e) left = 0
    let total = g.flat
    const n = g.n > 0 ? g.n + e : 0
    for (let i = 0; i < n; i++) total += dice.int(1, g.sides)
    sum += g.sign * total
  }
  return sum
}

/** 骰面的範圍與平均（預覽用）；好幾組照組相加，extra 加在第一組有骰子的上面。 */
export function dieRange(d: Die, extra = 0): { min: number; max: number; avg: number } {
  let left = extra
  const out = { min: 0, max: 0, avg: 0 }
  for (const g of dieGroups(d)) {
    const e = left > 0 && g.n > 0 ? left : 0
    if (e) left = 0
    const n = g.n > 0 ? g.n + e : 0
    const a = g.flat + n
    const b = g.flat + n * g.sides
    const avg = g.flat + (n * (g.sides + 1)) / 2
    if (g.sign < 0) {
      out.min -= b
      out.max -= a
      out.avg -= avg
    } else {
      out.min += a
      out.max += b
      out.avg += avg
    }
  }
  return out
}

// ---- 規則 ----

export interface RatingBand {
  min: number
  id: string
  name: string
  /** 親密度的變化（ADR G11：−1／+2／+5／+8） */
  affinity: number
  /** 體悟（LEWD_SYSTEM 3.5 節第六點的表） */
  insight: number
  /** 橋參數這一場有機會 +1 的機率（ADR G11：合拍 25%、難忘 50%） */
  bridge: number
}

export interface SceneRules {
  ap_regen: number
  fit_start: number
  init_base: number
  init_docility_div: number
  /** 性質與身分對開場主動權的加減（LEWD_SYSTEM 3.5 節第二點）；work 的 −20 由身分 worker 給，不重複算 */
  nature_init: Record<PairNature, number>
  role_init: Record<Role, number>
  /** 受到的感載 = 原始值 ×（load_base + 敏感度 ÷ load_div） */
  load_base: number
  load_div: number
  /** 每一層餘韻讓自己造成的感載與契合增加的比例 */
  glow_bonus: number
  cost: { dominate: number; yield: number; tease: number; restrain: number; talk: number; switch: number; move_circle: number; call: number; faster: number; slower: number; dress: number }
  dominate: { their: number; mine: number; fit: number; init: number }
  yield: { their: number; mine: number; fit: number; init: number }
  tease: { their: number; mine: number; fit: number; init: number }
  /** 未接觸的挑逗（隔空撩撥；SC-contact）：對方、自己受到的感載（骰）、契合、主動權 */
  tease_far: { their: string; mine: string; fit: number; init: number }
  /** 克制：自己的感載 −（base ＋ 意志調整值） */
  restrain_base: number
  climax_init_self: number
  climax_init_cause: number
  /** 體位沒寫 initiative_drift 時，上位的人每回合的主動權 */
  upper_drift: number
  talk_dc: number
  talk_fit: { critical: number; success: number; fail: number; fumble: number }
  talk_goal: { critical: number; success: number; fail: number; fumble: number }
  /** 換進一個體位時，有那個體位標籤的人每個人讓契合加這麼多 */
  position_tag_fit: number
  /** 技能沒寫 match_bonus 時，對方也有那個標籤的契合（LEWD_SYSTEM 3.5 節第五點：+12） */
  match_bonus: number
  /** 對方的感載達到上限的這個比例以上，他就想克制 */
  partner_restrain_at: number
  /** 對方的回合開始時，感載達到上限的這個比例以上，他退一檔（同步檔位；LEWD_SYSTEM 3.5 節第五點「換檔」） */
  partner_gear_down_at: number
  /** 全檔過載加的沉溺、AI 給的沉溺變化，一場結算時最多動這麼多（CORE_RULES 4.3 節：每場 −4～+4） */
  sink_cap: number
  /** 對方的一步裡主導、迎合、挑逗、再接一條（connect）的權重，照性質 */
  partner_weights: Record<PairNature, { dominate: number; yield: number; tease: number; connect: number }>
  /**
   * 對方什麼時候、用什麼主動接觸（SC-contact；LEWD_SYSTEM 3.5 節第五點「對方的一步」）：主動權在他手上時第 lead_round 回合起、
   * 不在時第 follow_round 回合起；學來的連接技能（learned）與基本接觸（basic）的權重；自己建立的接觸最多 max_own 條
   */
  partner_connect: { lead_round: number; follow_round: number; learned: number; basic: number; max_own: number }
  /** 契合 ≤ quit_fit 而且過了 quit_rounds 回合：對方不玩了 */
  quit_fit: number
  quit_rounds: number
  bands: RatingBand[]
  /** 第一次和這個人、第一次的體位、第一次的標籤各加多少體悟 */
  first_bonus: number
  skip_mult: number
  /** 多人：連著不只一個人時，主導、迎合、挑逗對每個人少幾顆骰（最少 1 顆） */
  multi_dice_minus: number
  /** 別的圈（不展開）每回合怎麼算：契合起點、每回合加的骰、圈裡有共同的標籤再加多少、每個人感載加的骰 */
  other_circle: { fit_start: number; fit_die: string; tag_bonus: number; load_die: string }
  /**
   * 單人（M4-scene-solo；LEWD_SYSTEM 3.5 節第九點，數字暫定）：節奏 0～100 取代契合。
   * 加快、放慢：自己的感載（骰；放慢是負的）與節奏的變化；節奏掉的時候：這一回合沒有任何連接掉 idle_drop、自己高潮掉 climax_drop；
   * 節奏掉到 quit_pace 以下而且過了 quit_rounds 回合就沒了興致；體悟打 insight_mult 折（進位）。
   */
  solo: {
    pace_start: number
    faster: { load: string; pace: number }
    slower: { load: string; pace: number }
    idle_drop: number
    climax_drop: number
    quit_pace: number
    quit_rounds: number
    insight_mult: number
    /** 略過時的節奏 = base ＋ 0～(spread − 1) 的亂數 */
    skip: { base: number; spread: number }
  }
  /**
   * 結算（M4-scene-close）：沉溺的退路（AI 關著或沒給）：兩情相悅而且主角對對象的（平均）親密度到 anchor_affinity 以上是 anchor（往回拉），被迫是 forced，其餘 0；
   * deep_chance：評價最高一級時，碰到的標籤裡主角已經是「有」的變成「深」的機率；tendency_per_axis：一場每條軸最多記幾個標籤；
   * relate_range：每一級評價允許的親密度變化範圍 [最少, 最多]（AI 給的數字夾在裡面）。
   */
  sink: { anchor: number; forced: number; anchor_affinity: number }
  deep_chance: number
  tendency_per_axis: number
  relate_range: Record<string, [number, number]>
  /** 目的的進度到這裡算達成 */
  goal_done_at: number
  /** 拖住：每過一回合；取悅：對方每高潮一次 */
  goal_stall_per_round: number
  goal_please_per_climax: number
  /** 拿素材（footage）：雙人場景每高潮一次（任何一方）。單人不用（單人看節奏） */
  goal_footage_per_climax: number
  /** 略過時算契合：基底 ＋ 共同的標籤數 × per_tag ＋（對方的敏感度 − 50）÷ sens_div ＋ 0～(spread − 1) 的亂數 */
  skip: { base: number; per_tag: number; sens_div: number; spread: number }
  /** 略過時目的的進度：min(cap, base ＋ 契合 ÷ 2) */
  skip_goal: { base: number; cap: number }
  /**
   * 場景花的時間（使用者 2026-12-11；LEWD_SYSTEM 3.4 節）：結束時一次加上，分鐘 ＝ max(min_minutes, 回合數 × round_minutes)；略過也算（回合數 0，等於最少）。
   * 委託副本裡的場景（帶走那一段、階段目標的場景）不另外加：副本的時間由階段自己算（ENEMIES 6.1 節）。
   */
  time: { round_minutes: number; min_minutes: number }
  /** 有人看或上鏡的一場，結束時主角所在的區豔名加幾點（效果 fame_weekly，算進每區每週的上限；LEWD_SYSTEM 第 5 節）。私下的不加 */
  fame_watched: number
}


export const DEFAULT_SCENE_RULES: SceneRules = {
  ap_regen: 3,
  fit_start: 20,
  init_base: 50,
  init_docility_div: 4,
  nature_init: { mutual: 0, trade: 0, work: 0, contract: 0, forced: -35, captive: 30 },
  role_init: { guest: 20, holder: 20, worker: -20, bound: -20, none: 0 },
  load_base: 0.75,
  load_div: 200,
  glow_bonus: 0.1,
  cost: { dominate: 2, yield: 2, tease: 1, restrain: 1, talk: 1, switch: 1, move_circle: 2, call: 1, faster: 2, slower: 1, dress: 1 },
  dominate: { their: 2, mine: 1, fit: 2, init: 10 },
  yield: { their: 1, mine: 2, fit: 8, init: -10 },
  tease: { their: 1, mine: 1, fit: 4, init: 5 },
  tease_far: { their: '1d3', mine: '1d3', fit: 2, init: 5 },
  restrain_base: 2,
  climax_init_self: -15,
  climax_init_cause: 10,
  upper_drift: 3,
  talk_dc: 13,
  talk_fit: { critical: 10, success: 5, fail: -2, fumble: -5 },
  talk_goal: { critical: 20, success: 12, fail: 4, fumble: 0 },
  position_tag_fit: 2,
  match_bonus: 12,
  partner_restrain_at: 0.7,
  partner_gear_down_at: 0.7,
  sink_cap: 4,
  partner_weights: {
    mutual: { dominate: 3, yield: 3, tease: 2, connect: 2 },
    trade: { dominate: 2, yield: 4, tease: 2, connect: 2 },
    work: { dominate: 1, yield: 4, tease: 3, connect: 2 },
    contract: { dominate: 4, yield: 2, tease: 2, connect: 2 },
    forced: { dominate: 5, yield: 1, tease: 2, connect: 3 },
    captive: { dominate: 1, yield: 5, tease: 2, connect: 1 },
  },
  partner_connect: { lead_round: 1, follow_round: 2, learned: 2, basic: 1, max_own: 2 },
  quit_fit: 10,
  quit_rounds: 3,
  bands: [
    { min: 85, id: 'unforgettable', name: '難忘', affinity: 8, insight: 20, bridge: 0.5 },
    { min: 60, id: 'fit', name: '合拍', affinity: 5, insight: 15, bridge: 0.25 },
    { min: 30, id: 'fair', name: '普通', affinity: 2, insight: 10, bridge: 0 },
    { min: 0, id: 'poor', name: '不合', affinity: -1, insight: 5, bridge: 0 },
  ],
  first_bonus: 5,
  skip_mult: 0.7,
  multi_dice_minus: 1,
  other_circle: { fit_start: 20, fit_die: '1d6', tag_bonus: 2, load_die: '2d6' },
  solo: {
    pace_start: 30,
    faster: { load: '2d6', pace: 8 },
    slower: { load: '-1d6', pace: 3 },
    idle_drop: 3,
    climax_drop: 10,
    quit_pace: 10,
    quit_rounds: 3,
    insight_mult: 0.5,
    skip: { base: 35, spread: 21 },
  },
  sink: { anchor: -2, forced: 2, anchor_affinity: 60 },
  deep_chance: 0.25,
  tendency_per_axis: 1,
  relate_range: { poor: [-2, 0], fair: [0, 3], fit: [3, 6], unforgettable: [6, 10] },
  goal_done_at: 60,
  goal_stall_per_round: 8,
  goal_please_per_climax: 20,
  goal_footage_per_climax: 30,
  skip: { base: 35, per_tag: 15, sens_div: 2, spread: 21 },
  skip_goal: { base: 20, cap: 70 },
  time: { round_minutes: 5, min_minutes: 15 },
  fame_watched: 2,
}

/** 評價表：每一段要有 min、id、name、affinity、insight、bridge，而且有一段從 0 起。 */
function readBands(v: unknown, at: string, problems: string[]): RatingBand[] | null {
  if (!Array.isArray(v) || v.length === 0) {
    problems.push(`${at} 要是非空的陣列`)
    return null
  }
  const rows: RatingBand[] = []
  v.forEach((b, i) => {
    if (!isRecord(b) || typeof b.id !== 'string' || typeof b.name !== 'string' || ![b.min, b.affinity, b.insight, b.bridge].every((x) => typeof x === 'number' && Number.isFinite(x))) {
      problems.push(`${at}[${i}] 要有 min、id、name、affinity、insight、bridge`)
    } else rows.push({ min: b.min as number, id: b.id, name: b.name, affinity: b.affinity as number, insight: b.insight as number, bridge: b.bridge as number })
  })
  if (rows.length !== v.length) return null
  if (!rows.some((r) => r.min <= 0)) {
    problems.push(`${at} 要有一段從 0 起`)
    return null
  }
  return rows.sort((x, y) => y.min - x.min)
}

/** 規則資料（scene_rule/default）蓋掉內建的：只收和內建同一個形狀的鍵（寫錯的鍵回報問題）；評價表整份換。 */
function merge(base: Record<string, unknown>, over: Record<string, unknown>, out: Record<string, unknown>, path: string, problems: string[]): void {
  for (const key of Object.keys(over)) {
    if (path === '' && key === 'id') continue
    const at = path ? `${path}.${key}` : key
    if (!Object.hasOwn(base, key) && path !== 'relate_range') {
      problems.push(`${at}：沒有這個規則`)
      continue
    }
    const b = base[key]
    const v = over[key]
    if (path === 'relate_range') {
      // 每一級評價的範圍 [最少, 最多]：整組換掉；也收新的一級（評價表被換掉時）
      if (!Array.isArray(v) || v.length !== 2 || !v.every((x) => typeof x === 'number' && Number.isFinite(x)) || (v[0] as number) > (v[1] as number)) problems.push(`${at} 要是兩個數字 [最少, 最多]`)
      else out[key] = [v[0], v[1]]
    } else if (Array.isArray(b)) {
      const rows = readBands(v, at, problems)
      if (rows) out[key] = rows
    } else if (isRecord(b)) {
      if (!isRecord(v)) problems.push(`${at} 要是物件`)
      else merge(b, v, out[key] as Record<string, unknown>, at, problems)
    } else if (typeof b === 'number') {
      if (typeof v !== 'number' || !Number.isFinite(v)) problems.push(`${at} 要是數字`)
      else out[key] = v
    } else if (typeof b === 'string') {
      if (typeof v !== 'string' || parseDie(v) === null || isNoDie(parseDie(v)!)) problems.push(`${at} 要是骰（例：2d6、1d6）`)
      else out[key] = v
    }
  }
}

export function ruleProblems(e: Record<string, unknown>): string[] {
  const problems: string[] = []
  merge(DEFAULT_SCENE_RULES as unknown as Record<string, unknown>, e, clone(DEFAULT_SCENE_RULES) as unknown as Record<string, unknown>, '', problems)
  return problems
}

/** 現在生效的規則：資料 scene_rule/default 蓋掉內建的預設。 */
export function sceneRules(k: Pick<Kernel, 'content'>): SceneRules {
  const e = k.content.get(RULE_KIND, 'default')
  const out = clone(DEFAULT_SCENE_RULES)
  if (e) merge(DEFAULT_SCENE_RULES as unknown as Record<string, unknown>, e, out as unknown as Record<string, unknown>, '', [])
  return out
}

export function ratingOf(rules: Pick<SceneRules, 'bands'>, fit: number): RatingBand {
  return rules.bands.find((b) => fit >= b.min) ?? rules.bands[rules.bands.length - 1]!
}

// ---- 內容：體位、夜課技能、道具的 scene ----

export interface RoleDef { id: string; upper: boolean }
export interface PositionLink { from: [string, string]; to: [string, string] }
export interface PositionEntry extends ContentEntry {
  name: string
  people: number
  roles: RoleDef[]
  links: PositionLink[]
  mult: Record<string, number>
  initiative_drift?: number
  /** 每個位置每回合的主動權（三、四人的體位用；沒寫的位置照 upper 與 initiative_drift） */
  drift?: Record<string, number>
  tag?: string
  tags?: string[]
  unlocked_by?: string | null
  text?: string
  /** 每個位置每回合的契合與自己的感載（M7-night-skills，AUD-S9：膝上的上位 fit +1、抱起來 a 的 load +1） */
  per_round?: Record<string, { fit?: number; load?: number }>
  /** 換進這個體位要符合的條件（看決定體位的人；靠牆：scene_place 是 public 或 outside） */
  requires?: Condition[]
}

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0
const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v)
const textList = (v: unknown): v is string[] => Array.isArray(v) && v.every(isText)

/** 體位的格式（DATA 3.2）：二到四人；roles 的位置數要等於 people；links 的兩端可以是任意兩個不同的位置；mult 每個位置一個；drift 選填。 */
export function positionProblems(e: Record<string, unknown>): string[] {
  const p: string[] = []
  if (!isText(e.name)) p.push('要有 name')
  const people = isInt(e.people) && e.people >= 2 && e.people <= 4 ? e.people : 0
  if (!people) p.push('people 要是 2～4 的整數')
  const roleIds: string[] = []
  if (!Array.isArray(e.roles) || (people > 0 && e.roles.length !== people)) p.push(people > 0 ? `roles 要有${['', '', '兩', '三', '四'][people]}個位置：{ id, upper }（和 people 一樣多）` : 'roles 要是位置的陣列：{ id, upper }')
  else {
    for (const r of e.roles) {
      if (!isRecord(r) || !isText(r.id) || typeof r.upper !== 'boolean') p.push('roles 的每一個位置要有 id 與 upper（布林）')
      else roleIds.push(r.id)
    }
    if (new Set(roleIds).size !== roleIds.length) p.push('roles 的 id 不能重複')
  }
  if (!Array.isArray(e.links) || e.links.length === 0) p.push('links 要是非空的陣列：{ from: [位置, 部位], to: [位置, 部位] }')
  else {
    e.links.forEach((l, i) => {
      const ends = isRecord(l) ? [l.from, l.to] : []
      const good = ends.length === 2 && ends.every((x) => Array.isArray(x) && x.length === 2 && isText(x[0]) && isText(x[1]))
      if (!good) return void p.push(`links[${i}] 要有 from 與 to，各是 [位置, 部位]`)
      const [a, b] = ends as [string[], string[]]
      if (roleIds.length === people && (!roleIds.includes(a[0]!) || !roleIds.includes(b[0]!))) p.push(`links[${i}] 的位置要是 roles 裡的 id`)
      else if (a[0] === b[0]) p.push(`links[${i}] 的兩端要在不同的位置`)
    })
  }
  if (!isRecord(e.mult)) p.push('mult 要是物件：每個位置受到的感載倍率')
  else for (const id of roleIds) if (typeof e.mult[id] !== 'number' || !(e.mult[id] > 0) || !Number.isFinite(e.mult[id])) p.push(`mult.${id} 要是大於 0 的數字`)
  if (e.initiative_drift !== undefined && !isInt(e.initiative_drift)) p.push('initiative_drift 要是整數')
  if (e.drift !== undefined) {
    if (!isRecord(e.drift)) p.push('drift 要是物件：位置 → 每回合的主動權（整數）')
    else for (const [role, n] of Object.entries(e.drift)) {
      if (!isInt(n)) p.push(`drift.${role} 要是整數`)
      else if (roleIds.length === people && !roleIds.includes(role)) p.push(`drift.${role} 要是 roles 裡的 id`)
    }
  }
  if (e.tag !== undefined && !isText(e.tag)) p.push('tag 要是標籤的 id')
  if (e.tags !== undefined && !textList(e.tags)) p.push('tags 要是標籤的陣列')
  if (e.unlocked_by !== undefined && e.unlocked_by !== null && !isText(e.unlocked_by)) p.push('unlocked_by 要是 null（基本體位）或夜課技能的 id')
  if (e.per_round !== undefined) {
    if (!isRecord(e.per_round) || Object.keys(e.per_round).length === 0) p.push('per_round 要是物件：位置 → { fit?, load? }（每回合）')
    else for (const [role, v] of Object.entries(e.per_round)) {
      if (roleIds.length === people && !roleIds.includes(role)) p.push(`per_round.${role} 要是 roles 裡的 id`)
      if (!isRecord(v) || Object.keys(v).length === 0 || Object.entries(v).some(([key, n]) => (key !== 'fit' && key !== 'load') || !isInt(n))) p.push(`per_round.${role} 要是 { fit?, load? }（整數）`)
    }
  }
  if (e.requires !== undefined && !(Array.isArray(e.requires) && e.requires.length > 0 && e.requires.every((c) => isRecord(c) && isText(c.kind)))) p.push('requires 要是條件的陣列：{ kind, ... }')
  return p
}

/** 一件技能或道具的 scene 欄位（DATA 3.1、3.3），整理成程式用的樣子。 */
export interface SceneDef {
  ap: number
  my_part: string[]
  their_part: string[]
  /** 道具自己算一個部位（脈衝環的 toy）：寫了它，my_part 就是它 */
  as_part?: string
  on_use: {
    my_load: Die; their_load: Die; fit: number; init: number
    /** M7-night-skills（AUD-S7）：對方的餘韻加減幾層（抱進懷裡 −1）、這一下算幾次服務（再一口）、條件成立時契合改成 fit（留個手印）、揭開對方最敏感的部位（聽診） */
    afterglow?: number
    service?: number
    fit_if?: Array<{ when: Condition[]; fit: number }>
    reveal?: 'sensitive'
  }
  /** 連接持續的時候每回合生效的數值；沒寫就是沒有連接（只有 on_use） */
  link: { my_load: Die; their_load: Die; fit: number } | null
  positions: string[] | null
  match_bonus: number | null
  /** 要有的東西（DATA 3.1 的 needs）：用出去之前每一條都用 k.conditions 判斷，看的人是用的那個人 */
  needs: Condition[]
  /** 這個技能讓同一個部位再接一條（觸手；LEWD_SYSTEM 3.5 節第四點）：資料寫 double: true。寫成物件的是 second，這裡是 false */
  double: boolean
  /** 單人模式能不能用（M4-scene-solo 讀）：ok、audience、no；沒寫是 null（照用法推） */
  solo: 'ok' | 'audience' | 'no' | null
  // ---- M7-night-skills（dev/adr/0050）：以下只在有寫時才有 ----
  /** 用法（scene.use）：沒有這個鍵是連接；非連接的用法 ud 是讀好的那一份（被動沒有 ud，效果併在 resonanceOf） */
  use?: NightUse
  ud?: NightUseDef
  /** 每場、每回合最多用幾次 */
  limit?: { scene?: number; round?: number }
  /** 這一場對每個對象只能用一次（抱進懷裡） */
  once_per_target?: true
  /** 一次接兩個不同的對象（一手一個）：第一個部位接 target、第二個接另一個人 */
  targets?: 2
  /** 接對方哪個部位由對方選（你說哪裡就哪裡）：their_part 是對方的任何部位 */
  by_target?: true
  /** 對方下一次克制的效果乘這個數（牽著走 0.5） */
  their_next_restrain?: number
  /** 這一場用過之後，部位的加成（聽診：揭開的部位每回合多 1d3） */
  part_bonus?: PartBonus[]
  /** 落款：場景結束時對方帶著你的落款，之後你們每一場開場契合 +mark */
  mark?: number
  /** 這一場評價是最高那一級時，收尾可以把你記成對方最喜歡的人（借過一下） */
  favorite?: true
  /**
   * 一次對同一個人建立兩條連接（M7-small-1，IN3「兩邊都要」；dev/adr/0057 第二節）：資料寫 double: { my_part?, their_part? }。
   * 第一條照 my_part、their_part；第二條由程式挑：自己的部位從這裡的 my_part（沒寫照 scene 的 my_part）、對方的部位從這裡的 their_part（沒寫照 scene 的；by_target 是對方的任何部位），
   * 兩端都要和第一條不同（自己另一個部位接對方另一個部位）。用出去的那一下只算一次（部位看第一條），兩條各照 link 每回合生效。
   * same_part（M7-small-2 SM2，纏身；資料寫 double: { same_part: true, their_part? }）：第二條用**第一條的那個自己的部位**（容量的例外，不中斷第一條），
   * 只有對方的部位和第一條不同；這時 my_part 是空的（不讀）。
   */
  second?: { my_part: string[]; their_part: string[]; same_part?: true }
  // ---- 0ic（ITEMS 7.3 節資料範例、DATA 3.3 節）：成人道具才有；只在有寫時才有 ----
  /** 狀態（規則 1：眼罩、口塞、拘束衣、貞操具…）：用出去之後留在對象身上，直到場景結束（「花 1 點行動點拿掉」的動作還沒有）；一個人最多三個。零有兩個（陣列） */
  state?: SceneState[]
  /** 可以預裝（規則 2）：寫下來、收下、檢查格式；場景開始前先裝好的入口還沒有（要在開場時選道具） */
  preinstall?: true
  /** 可以遙控（規則 3）：同上，寫下來、收下、檢查格式；不在場的人操作還沒有 */
  remote?: true
  /** 用了這個道具，用的人在這一場多這幾個部位（觸手、加裝、尾；「多出一個部位 1 格」）：同一個 id 不重複；這件的 my_part 就算用的人本來沒有也接得上 */
  adds_parts?: string[]
  /** 部位的敏感修正（部位 id → 加減）：加在用出的對象身上（沒有用出的對象、只加部位的道具加在用的人身上），這一場有效 */
  part_sense?: Record<string, number>
  /** 掛載（0kn-S4；LEWD_SYSTEM「掛載」）：連接多幾個性質（不佔手、換體位不斷、帶出場、上鎖、帶標籤、保養、高潮時拿掉）；要有部位（連接）才能寫 */
  mount?: MountDef
  // ---- 0kn-S5（LEWD_SYSTEM 10.8）：成人道具剩下的近似；全是選填 ----
  /** J：這條連接斷開的那一下（被別的連接換掉、拉出來、切換體位、解開、高潮掉下來），戴的人（連接的 to）多受的感載；要有 link */
  break_load?: Die
  /** J：有人在看（或錄影開著）時，這條連接每回合的骰升幾級（1d6→1d8；一級是骰面的下一階）；要有 link。寫 true 是 1 級 */
  watched_up?: number
  /** J：短路。用出時擲一顆 sides 面的骰，出 1 就短路：這一下的基本效果與連接都不算、雙方各受 load、這一場不能再用（repair：送修的錢）；first_only：這一場只有第一次用出才擲 */
  misfire?: { sides: number; load?: Die; first_only?: true; repair?: number }
  /** S：叫別圈的人過來免說話檢定（搖鈴）：主角背包裡有這件道具、而且它的 needs 對被叫的人成立時，叫人自動免檢定 */
  call_free?: true
}

/** 骰面的階梯（watched_up 升級用）：沒在階梯上的面數升到比它大的下一階，已經是最高的不升。 */
export const DIE_LADDER = [2, 3, 4, 6, 8, 10, 12, 20] as const
/** 把一組骰每一組有骰子的升 steps 級（只改面數：1d6 升一級是 1d8、2d6 是 2d8；固定值不動）。 */
export function bumpDie(d: Die, steps: number): Die {
  const up = (g: Die): Die => {
    if (g.n === 0) return g
    let sides = g.sides
    for (let i = 0; i < steps; i++) sides = DIE_LADDER.find((x) => x > sides) ?? sides
    return sides === g.sides ? g : { ...g, sides }
  }
  const first = up({ sign: d.sign, n: d.n, sides: d.sides, flat: d.flat })
  return d.plus ? { ...first, plus: d.plus.map(up) } : first
}

/**
 * 掛載的資料（`scene.mount`，寫 true 是全部預設；0kn-S4）：
 * - lock_dc：鎖的 DC；放的人與持有鑰匙的人以外要過機械檢定才解得開
 * - key：鑰匙的物品 id；持有那件物品的人解開時免檢定。只寫 key、沒有 lock_dc 時，沒有鑰匙就解不開
 * - grants：掛著時給戴的人的標籤（例：beast、collar；wearing、scene_vs_beast 讀得到）
 * - upkeep_per_use：每次用出扣的錢（活體道具的保養近似）
 * - drop_on_climax：戴的人高潮時拿掉（預設不拿掉）
 */
export interface MountDef { lock_dc?: number; key?: string; grants?: string[]; upkeep_per_use?: number; drop_on_climax?: true }
export const MOUNT_KEYS = ['lock_dc', 'key', 'grants', 'upkeep_per_use', 'drop_on_climax'] as const

/**
 * 道具的狀態（SceneDef.state）：id、不能建立連接的部位（blocks）、受到的感載 +load_mult（0.1＝規則 1 的 +10%）。
 * 0kn-S2 新鍵（都只在有寫時才有）：
 * - per_round：戴著的人每回合結算一次 { fit?, goal?, load?, if?: 'watched' }（fit 落在他和放狀態的人這一對上、goal 是目的的進度、load 是他自己的感載）；if: watched 只在有人在看時算
 * - no_receive：這幾個部位別人也不能接上來（資料寫 true 是 blocks 全部）
 * - no_talk：戴著的人不能說話（說話與說話的技能）
 * - hold_below：他的感載最多到上限前 N 點（再高的加成都擠不上去），不會高潮；拿掉這個狀態（放行）的那一下立刻高潮
 * - self_remove：戴著的人自己拿掉的行動點（沒寫是 1）；false 是自己拿不掉
 * - lock_dc：鎖的 DC；放狀態的人以外的人要拿掉它，要過一次機械的檢定
 * 0kn-S5：
 * - camera：「鏡頭開著」——有這個狀態在座位上時，這一場算有人在看（watchedNow、audience 掛點、scene_watched、共鳴的 watched），也算錄影開著（recordingNow、結果與畫面的 recording）
 * - after：場景結束時套用的效果（k.effects 的格式：condition、addiction、bridge、highlight……），落在戴的人身上；after_to: 'by' 改落在放狀態的人身上
 * 0km-AP：
 * - grants：有這個狀態時算帶著這些標籤（掛載的 grants 同一套）：skin（scene_skin）、beast（條件 beast）、tag:<傾向標籤 id>（條件 tendency_tag，例：tag:tg_doll）、style:<風格>（條件 style、skin_style 與風格一致）、
 *   tag:@pick／style:@pick 換成放的人的物品實例資料裡選的風格（style_pick；換裝包、快速換裝）
 * - grants_to: 'by'：標籤算在放狀態的人身上（自己戴的面具；沒寫是戴狀態的人）
 */
export type AfterFx = Record<string, unknown>
export interface StatePerRound { fit?: number; goal?: number; load?: number; if?: 'watched' }
export interface SceneState {
  id: string; blocks: string[]; load_mult: number
  per_round?: StatePerRound
  no_receive?: string[]
  no_talk?: true
  hold_below?: number
  self_remove?: false | number
  lock_dc?: number
  camera?: true
  after?: AfterFx[]
  after_to?: 'by'
  grants?: string[]
  grants_to?: 'by'
}
/** 座位上的一個狀態：加上放的人與哪件道具。 */
export interface SeatState extends SceneState { by: ActorId; source: string }
/** 同一個人身上最多幾個狀態（ITEMS 7.3 節規則 1） */
export const STATES_MAX = 3

/** 一件消耗品最多可以用幾次（item.uses；0ic） */
export const USES_MAX = 9
/** 用過幾次的計數器（核心 counter，鍵 use:<物品 id>）：uses 大於 1 的消耗品用到最後一次才從背包拿掉（end.ts 的 consumeChanges） */
export const USE_COUNTER = 'use:'

export const SOLO_VALUES = ['ok', 'audience', 'no'] as const

/** scene 欄位的格式問題；回傳整理好的結果。道具可以沒有部位（藥）：只有 on_use，不建立連接。 */
export function readSceneDef(raw: unknown, item: boolean): { def: SceneDef } | { problems: string[] } {
  const p: string[] = []
  if (!isRecord(raw)) return { problems: ['scene 要是物件'] }
  const ap = raw.ap === undefined ? 1 : raw.ap
  if (!isInt(ap) || ap < 0 || ap > 5) p.push('scene.ap 要是 0～5 的整數')
  const list = (key: string): string[] => {
    const v = raw[key]
    if (v === undefined) return []
    if (!textList(v) || v.length === 0) {
      p.push(`scene.${key} 要是部位 id 的陣列（至少一個）`)
      return []
    }
    return v
  }
  const myPart = list('my_part')
  // their_part: 'by_target'（M7-night-skills）：接對方哪個部位由對方選
  const byTarget = raw.their_part === 'by_target'
  const theirPart = byTarget ? [] : list('their_part')
  let asPart: string | undefined
  if (raw.as_part !== undefined) {
    if (!isText(raw.as_part)) p.push('scene.as_part 要是部位的 id')
    else asPart = raw.as_part
  }
  const hasLink = myPart.length > 0 || asPart !== undefined
  if (hasLink && theirPart.length === 0 && !byTarget) p.push('scene 有自己的部位（my_part 或 as_part），就要寫 their_part')
  if (!hasLink && (theirPart.length > 0 || byTarget)) p.push('scene 寫了 their_part，就要有 my_part 或 as_part')
  if (raw.use !== undefined && raw.use !== 'link') p.push('scene.use：這裡只讀連接的寫法（其他用法由 skillProblems 照用法查）')
  if (!item && !hasLink) p.push('夜課技能的 scene 要寫 my_part 與 their_part')
  const dice = (src: unknown, where: string, keys: string[]): Record<string, Die> => {
    const out: Record<string, Die> = {}
    if (src === undefined) return out
    if (!isRecord(src)) {
      p.push(`${where} 要是物件`)
      return out
    }
    // 一個骰或骰的陣列（M7-small-1 IN2：1d6＋1d3 寫成 ["1d6", "1d3"]，加起來）
    for (const key of keys) {
      const d = parseDice(src[key])
      if (!d) p.push(`${where}.${key} 要是骰（例：2d6、1d6、0）或骰的陣列（加起來，例：["1d6", "1d3"]）`)
      else out[key] = d
    }
    return out
  }
  const num = (src: unknown, where: string, key: string): number => {
    if (!isRecord(src) || src[key] === undefined) return 0
    if (!isInt(src[key])) {
      p.push(`${where}.${key} 要是整數`)
      return 0
    }
    return src[key] as number
  }
  const use = dice(raw.on_use, 'scene.on_use', ['my_load', 'their_load'])
  const link = raw.link === undefined ? null : dice(raw.link, 'scene.link', ['my_load', 'their_load'])
  if (raw.link !== undefined && !isRecord(raw.link)) p.push('scene.link 要是物件')
  if (raw.link !== undefined && !hasLink) p.push('scene.link 要有部位才有連接')
  let positions: string[] | null = null
  if (raw.positions !== undefined) {
    if (!textList(raw.positions)) p.push('scene.positions 要是體位 id 的陣列')
    else positions = raw.positions
  }
  if (raw.match_bonus !== undefined && !isInt(raw.match_bonus)) p.push('scene.match_bonus 要是整數')
  // needs：一串條件。條件的種類是不是有人註冊不在這裡查（沒有人註冊的當作不成立，用的時候才說原因；dev/adr/0019 P31）
  let needs: Condition[] = []
  if (raw.needs !== undefined) {
    if (!Array.isArray(raw.needs) || !raw.needs.every((c) => isRecord(c) && isText(c.kind))) p.push('scene.needs 要是條件的陣列：{ kind, ... }')
    else needs = raw.needs as Condition[]
  }
  // double：true 是觸手的例外（同一個部位可以有兩條）；物件是一次對同一個人兩條連接（M7-small-1 IN3，secondOf）
  const second = raw.double !== undefined && raw.double !== true && raw.double !== false ? secondOf(raw, item, hasLink, myPart, theirPart, byTarget, p) : undefined
  if (raw.double === true && !hasLink) p.push('scene.double 要有部位才有連接')
  if (raw.solo !== undefined && !(SOLO_VALUES as readonly unknown[]).includes(raw.solo)) p.push(`scene.solo 要是 ${SOLO_VALUES.join('、')} 其中一個`)
  const extra = linkExtras(raw, item, hasLink, p)
  const toy = item ? { ...toyExtras(raw, p), ...breakExtras(raw, hasLink, raw.link !== undefined, p) } : {}
  if (!item) for (const key of S5_KEYS) if (raw[key] !== undefined) p.push(`scene.${key}：夜課技能不收這個鍵（成人道具才有）`)
  if (!item && raw.mount !== undefined) p.push('scene.mount：夜課技能不收這個鍵（掛載是成人道具的）')
  if (raw.mount !== undefined && raw.mount !== false) {
    if (!hasLink) p.push('scene.mount 要有部位才有連接（掛載是道具接在對方部位上的連接）')
    if (raw.targets !== undefined || second) p.push('scene.mount 不和 targets、物件的 double 一起寫（掛載只掛在一個人的一個部位上）')
  }
  if (p.length > 0) return { problems: p }
  return {
    def: {
      ap: ap as number, my_part: myPart, their_part: theirPart, ...(asPart !== undefined ? { as_part: asPart } : {}),
      on_use: { my_load: use.my_load ?? NO_DIE, their_load: use.their_load ?? NO_DIE, fit: num(raw.on_use, 'scene.on_use', 'fit'), init: num(raw.on_use, 'scene.on_use', 'initiative'), ...extra.use },
      link: link ? { my_load: link.my_load ?? NO_DIE, their_load: link.their_load ?? NO_DIE, fit: num(raw.link, 'scene.link', 'fit') } : null,
      positions, match_bonus: isInt(raw.match_bonus) ? raw.match_bonus : null,
      needs: needs.map((c) => clone(c)), double: raw.double === true, solo: (raw.solo as SceneDef['solo'] | undefined) ?? null,
      ...extra.def, ...(second ? { second } : {}), ...toy,
    },
  }
}

const STATE_KEYS = ['id', 'blocks', 'load_mult', 'per_round', 'no_receive', 'no_talk', 'hold_below', 'self_remove', 'lock_dc', 'camera', 'after', 'after_to', 'grants', 'grants_to']

/** 狀態的新鍵（0kn-S2）：格式問題推進 p；讀好的併進 out（只有寫了才有）。blocks 是這個狀態已經讀好的 blocks（no_receive: true 要用）。 */
function stateRules(st: Record<string, unknown>, at: string, blocks: string[], out: SceneState, p: string[]): void {
  if (st.per_round !== undefined) {
    const r = st.per_round
    const keys = ['fit', 'goal', 'load', 'if']
    if (!isRecord(r) || Object.keys(r).length === 0 || Object.keys(r).some((key) => !keys.includes(key))) p.push(`${at}.per_round 要是 { fit?, goal?, load?, if? }（每回合結算；if 只能是 watched）`)
    else if (['fit', 'goal', 'load'].some((key) => r[key] !== undefined && !isInt(r[key]))) p.push(`${at}.per_round 的 fit、goal、load 要是整數`)
    else if (r.if !== undefined && r.if !== 'watched') p.push(`${at}.per_round.if 只能是 watched（有人在看才算）`)
    else if (r.fit === undefined && r.goal === undefined && r.load === undefined) p.push(`${at}.per_round 要寫 fit、goal 或 load`)
    else out.per_round = { ...(isInt(r.fit) && r.fit !== 0 ? { fit: r.fit } : {}), ...(isInt(r.goal) && r.goal !== 0 ? { goal: r.goal } : {}), ...(isInt(r.load) && r.load !== 0 ? { load: r.load } : {}), ...(r.if === 'watched' ? { if: 'watched' as const } : {}) }
  }
  if (st.no_receive !== undefined) {
    if (st.no_receive === true) {
      if (blocks.length === 0) p.push(`${at}.no_receive: true 要有 blocks（那幾個部位也不能被接）`)
      else out.no_receive = [...blocks]
    } else if (!textList(st.no_receive) || st.no_receive.length === 0) p.push(`${at}.no_receive 要是 true（blocks 全部）或部位 id 的陣列`)
    else out.no_receive = [...new Set(st.no_receive)]
  }
  if (st.no_talk !== undefined) {
    if (st.no_talk !== true) p.push(`${at}.no_talk 要是 true`)
    else out.no_talk = true
  }
  if (st.hold_below !== undefined) {
    if (!(isInt(st.hold_below) && st.hold_below >= 1 && st.hold_below <= 20)) p.push(`${at}.hold_below 要是 1～20 的整數（感載到上限前幾點停住）`)
    else out.hold_below = st.hold_below
  }
  if (st.self_remove !== undefined) {
    if (st.self_remove !== false && !(isInt(st.self_remove) && st.self_remove >= 0 && st.self_remove <= 5)) p.push(`${at}.self_remove 要是 false（自己拿不掉）或 0～5 的整數（自己拿掉要幾點行動點；沒寫是 1）`)
    else out.self_remove = st.self_remove as false | number
  }
  if (st.lock_dc !== undefined) {
    if (!(isInt(st.lock_dc) && st.lock_dc >= 1 && st.lock_dc <= 40)) p.push(`${at}.lock_dc 要是 1～40 的整數（機械檢定的 DC）`)
    else out.lock_dc = st.lock_dc
  }
  // 0kn-S5：鏡頭開著、場景結束時套用的效果
  if (st.camera !== undefined) {
    if (st.camera !== true) p.push(`${at}.camera 要是 true（鏡頭開著：算有人在看、也算錄影開著）`)
    else out.camera = true
  }
  if (st.after !== undefined) {
    if (!Array.isArray(st.after) || st.after.length === 0 || !st.after.every((e) => isRecord(e) && isText(e.kind))) p.push(`${at}.after 要是效果的陣列：[{ kind, ... }]（場景結束時套用，例：condition、addiction、bridge、highlight）`)
    else out.after = st.after.map((e) => clone(e as AfterFx))
  }
  if (st.grants !== undefined) {
    if (!textList(st.grants) || st.grants.length === 0) p.push(`${at}.grants 要是標籤的陣列（有這個狀態時算帶著；例：skin、beast、tag:tg_doll、style:vtuber）`)
    else out.grants = [...new Set(st.grants)]
  }
  if (st.grants_to !== undefined) {
    if (st.grants_to !== 'by') p.push(`${at}.grants_to 只能是 by（標籤算在放狀態的人身上；沒寫是戴狀態的人）`)
    else if (st.grants === undefined) p.push(`${at}.grants_to 要和 grants 一起寫`)
    else out.grants_to = 'by'
  }
  if (st.after_to !== undefined) {
    if (st.after_to !== 'by') p.push(`${at}.after_to 只能是 by（after 的效果改落在放狀態的人身上；沒寫是落在戴的人身上）`)
    else if (st.after === undefined) p.push(`${at}.after_to 要和 after 一起寫`)
    else out.after_to = 'by'
  }
}

/** scene.mount 的格式（0kn-S4）：true 或 { lock_dc?, key?, grants?, upkeep_per_use?, drop_on_climax? }；格式問題推進 p；回傳讀好的（沒問題才有）。 */
function mountDef(raw: unknown, p: string[]): MountDef | null {
  if (raw === false) return null
  if (raw === true) return {}
  if (!isRecord(raw)) {
    p.push('scene.mount 要是 true 或 { lock_dc?, key?, grants?, upkeep_per_use?, drop_on_climax? }（掛載）')
    return null
  }
  const bad = p.length
  const out: MountDef = {}
  for (const key of Object.keys(raw)) if (!(MOUNT_KEYS as readonly string[]).includes(key)) p.push(`scene.mount.${key}：只能寫 ${MOUNT_KEYS.join('、')}`)
  if (raw.lock_dc !== undefined) {
    if (!(isInt(raw.lock_dc) && raw.lock_dc >= 1 && raw.lock_dc <= 40)) p.push('scene.mount.lock_dc 要是 1～40 的整數（鎖的 DC：機械檢定）')
    else out.lock_dc = raw.lock_dc
  }
  if (raw.key !== undefined) {
    if (!isText(raw.key)) p.push('scene.mount.key 要是物品的 id（鑰匙；持有的人解開時免檢定）')
    else out.key = raw.key
  }
  if (raw.grants !== undefined) {
    if (!textList(raw.grants) || raw.grants.length === 0) p.push('scene.mount.grants 要是標籤的陣列（掛著時給戴的人的標籤，例：beast）')
    else out.grants = [...new Set(raw.grants)]
  }
  if (raw.upkeep_per_use !== undefined) {
    if (!(isInt(raw.upkeep_per_use) && raw.upkeep_per_use >= 1 && raw.upkeep_per_use <= 100000)) p.push('scene.mount.upkeep_per_use 要是 1 以上的整數（每次用出扣的錢）')
    else out.upkeep_per_use = raw.upkeep_per_use
  }
  if (raw.drop_on_climax !== undefined) {
    if (raw.drop_on_climax !== true) p.push('scene.mount.drop_on_climax 要是 true（戴的人高潮時拿掉；沒寫就不拿掉）')
    else out.drop_on_climax = true
  }
  return p.length > bad ? null : out
}

/** 0kn-S5 道具 scene 多的四個鍵（LEWD_SYSTEM 10.8）：夜課技能不收 */
const S5_KEYS = ['break_load', 'watched_up', 'misfire', 'call_free'] as const

/**
 * 0kn-S5 的道具鍵：break_load（連接斷開那一下，戴的人多受的感載；要有 link）、watched_up（有人在看或錄影時連接的骰升級；要有 link）、
 * misfire（短路：{ sides, load?, first_only?, repair? }）、call_free（叫人免檢定）。格式問題推進 p；回傳要併進 SceneDef 的（只有寫了才有）。
 */
function breakExtras(raw: Record<string, unknown>, hasLink: boolean, hasLinkDice: boolean, p: string[]): Partial<SceneDef> {
  const out: Partial<SceneDef> = {}
  if (raw.break_load !== undefined) {
    const d = parseDice(raw.break_load)
    if (d === null || isNoDie(d) || !dieHasDice(d)) p.push('scene.break_load 要是骰（例：1d3；連接斷開那一下，戴的人多受的感載）')
    else if (!hasLink || !hasLinkDice) p.push('scene.break_load 要有連接（寫 my_part 或 as_part，再寫 link）')
    else out.break_load = d
  }
  if (raw.watched_up !== undefined) {
    const n = raw.watched_up === true ? 1 : raw.watched_up
    if (!(isInt(n) && n >= 1 && n <= 3)) p.push('scene.watched_up 要是 true（升一級）或 1～3 的整數（有人在看或錄影時，連接每回合的骰升幾級）')
    else if (!hasLink || !hasLinkDice) p.push('scene.watched_up 要有連接（寫 my_part 或 as_part，再寫 link）')
    else out.watched_up = n
  }
  if (raw.misfire !== undefined) {
    const m = raw.misfire
    const at = 'scene.misfire'
    if (!isRecord(m)) p.push(`${at} 要是 { sides, load?, first_only?, repair? }（用出時擲一顆 sides 面的骰，出 1 就短路）`)
    else {
      const bad = p.length
      for (const key of Object.keys(m)) if (!['sides', 'load', 'first_only', 'repair'].includes(key)) p.push(`${at}.${key}：只能寫 sides、load、first_only、repair`)
      if (!(isInt(m.sides) && m.sides >= 2 && m.sides <= 100)) p.push(`${at}.sides 要是 2～100 的整數（擲幾面的骰，出 1 就短路）`)
      let load: Die | undefined
      if (m.load !== undefined) {
        const d = parseDice(m.load)
        if (d === null || isNoDie(d)) p.push(`${at}.load 要是骰（例：2d6；短路時雙方各受的感載）`)
        else load = d
      }
      if (m.first_only !== undefined && m.first_only !== true) p.push(`${at}.first_only 要是 true（這一場只有第一次用出才擲）`)
      if (m.repair !== undefined && !(isInt(m.repair) && m.repair >= 1 && m.repair <= 100000)) p.push(`${at}.repair 要是 1 以上的整數（送修的錢）`)
      if (p.length === bad) out.misfire = { sides: m.sides as number, ...(load ? { load } : {}), ...(m.first_only === true ? { first_only: true as const } : {}), ...(m.repair !== undefined ? { repair: m.repair as number } : {}) }
    }
  }
  if (raw.call_free !== undefined) {
    if (raw.call_free !== true) p.push('scene.call_free 要是 true（叫別圈的人過來免說話檢定）')
    else out.call_free = true
  }
  return out
}

/**
 * 成人道具多的五個鍵（0ic；ITEMS 7.3 節資料範例、DATA 3.3 節）：state、preinstall、remote、adds_parts、part_sense。格式問題推進 p；回傳要併進 SceneDef 的（只有寫了才有）。
 * state 可以寫一個物件或物件的陣列（一件道具兩個狀態，例：零）；blocks 是部位 id；load_mult 是 0～1 的倍率。
 */
function toyExtras(raw: Record<string, unknown>, p: string[]): Partial<SceneDef> {
  const out: Partial<SceneDef> = {}
  if (raw.state !== undefined) {
    const list = Array.isArray(raw.state) ? raw.state : [raw.state]
    const states: SceneState[] = []
    list.forEach((st, i) => {
      const at = `scene.state${Array.isArray(raw.state) ? `[${i}]` : ''}`
      if (!isRecord(st) || !isText(st.id)) return void p.push(`${at} 要是 { id, blocks?, load_mult? }（狀態：id 是狀態的名字）`)
      for (const key of Object.keys(st)) if (!STATE_KEYS.includes(key)) p.push(`${at}.${key}：只能寫 ${STATE_KEYS.join('、')}`)
      if (st.blocks !== undefined && !textList(st.blocks)) p.push(`${at}.blocks 要是部位 id 的陣列（這個狀態讓這幾個部位不能建立連接）`)
      if (st.load_mult !== undefined && !(typeof st.load_mult === 'number' && Number.isFinite(st.load_mult) && st.load_mult >= 0 && st.load_mult <= 1)) p.push(`${at}.load_mult 要是 0～1 的數字（受到的感載加幾成，0.1＝+10%）`)
      const blocks = textList(st.blocks) ? [...new Set(st.blocks)] : []
      const one: SceneState = { id: st.id as string, blocks, load_mult: typeof st.load_mult === 'number' ? st.load_mult : 0 }
      stateRules(st, at, blocks, one, p)
      states.push(one)
    })
    if (states.length > STATES_MAX) p.push(`scene.state 最多 ${STATES_MAX} 個（同一個人身上最多三個狀態）`)
    if (new Set(states.map((x) => x.id)).size !== states.length) p.push('scene.state 的 id 不能重複')
    if (states.length > 0) out.state = states
  }
  for (const key of ['preinstall', 'remote'] as const) {
    if (raw[key] === undefined) continue
    if (raw[key] !== true && raw[key] !== false) p.push(`scene.${key} 要是 true 或 false`)
    else if (raw[key] === true) out[key] = true
  }
  if (raw.adds_parts !== undefined) {
    if (!textList(raw.adds_parts) || raw.adds_parts.length === 0) p.push('scene.adds_parts 要是部位 id 的陣列（用這個道具會多出的部位）')
    else out.adds_parts = [...new Set(raw.adds_parts)]
  }
  if (raw.mount !== undefined) {
    const m = mountDef(raw.mount, p)
    if (m) out.mount = m
  }
  if (raw.part_sense !== undefined) {
    if (!isRecord(raw.part_sense) || Object.keys(raw.part_sense).length === 0 || Object.values(raw.part_sense).some((n) => !isInt(n) || n === 0)) p.push('scene.part_sense 要是 { 部位 id: 不是 0 的整數 }（這一場那個部位的敏感度加減）')
    else out.part_sense = { ...(raw.part_sense as Record<string, number>) }
  }
  return out
}

/**
 * scene.double 寫成物件（M7-small-1 IN3「兩邊都要」；dev/adr/0057 第二節）：{ my_part?, their_part?, same_part? }，一次對同一個人建立兩條連接。
 * 第二條的自己的部位從 double.my_part（沒寫照 my_part）挑、對方的部位從 double.their_part（沒寫照 their_part；by_target 是對方的任何部位）挑，兩端都要和第一條不同：
 * 所以兩份清單合起來至少要有兩個不同的部位才挑得出來。夜課技能才有（道具、as_part 不收）；不和 targets 一起寫（那是兩個人）。格式問題推進 p。
 * same_part: true（M7-small-2 SM2，纏身）：第二條用第一條的那個自己的部位，只有對方那一端要不同（不收 double.my_part，自己那邊不必兩個部位）。
 */
function secondOf(raw: Record<string, unknown>, item: boolean, hasLink: boolean, myPart: string[], theirPart: string[], byTarget: boolean, p: string[]): SceneDef['second'] | undefined {
  const d = raw.double
  const at = 'scene.double'
  if (!isRecord(d)) return void p.push(`${at} 要是 true（同一個部位再接一條）或 { my_part?, their_part?, same_part? }（一次對同一個人兩條連接）`)
  const bad = p.length
  for (const key of Object.keys(d)) if (key !== 'my_part' && key !== 'their_part' && key !== 'same_part') p.push(`${at}.${key}：只能寫 my_part、their_part、same_part`)
  // same_part（M7-small-2 SM2）：只收 true；第二條用同一個自己的部位，所以不寫 double.my_part
  const same = d.same_part === true
  if (d.same_part !== undefined && d.same_part !== true) p.push(`${at}.same_part 只能寫 true（第二條用同一個自己的部位；不寫就是用另一個部位）`)
  if (same && d.my_part !== undefined) p.push(`${at}：寫了 same_part（第二條用同一個自己的部位）就不寫 my_part`)
  const parts = (key: 'my_part' | 'their_part'): string[] | undefined => {
    if (d[key] === undefined) return undefined
    if (!textList(d[key]) || (d[key] as string[]).length === 0) {
      p.push(`${at}.${key} 要是部位 id 的陣列（至少一個）`)
      return undefined
    }
    return [...new Set(d[key] as string[])]
  }
  const mine = parts('my_part') ?? myPart
  const theirs = parts('their_part') ?? theirPart
  if (item) p.push(`${at}：道具不收物件的 double（夜課技能才有一次兩條連接）`)
  if (raw.as_part !== undefined) p.push(`${at}：寫成物件時不收 as_part（第二條要用另一個自己的部位）`)
  if (raw.targets !== undefined) p.push(`${at}：寫成物件（同一個人兩條）時不能和 targets（兩個人）一起寫`)
  if (!hasLink) p.push(`${at} 要有部位才有連接`)
  // 兩端都要和第一條不同：兩份清單合起來至少兩個不同的部位（same_part 只看對方那一端）
  else {
    if (!same && new Set([...myPart, ...mine]).size < 2) p.push(`${at}：第二條要用另一個自己的部位，my_part 與 double.my_part 合起來至少要有兩個部位`)
    if (!byTarget && new Set([...theirPart, ...theirs]).size < 2) p.push(`${at}：第二條要接對方另一個部位，their_part 與 double.their_part 合起來至少要有兩個部位`)
  }
  if (p.length > bad) return undefined
  const their_part = byTarget && d.their_part === undefined ? [] : [...theirs]
  return same ? { my_part: [], their_part, same_part: true } : { my_part: [...mine], their_part }
}

/** 連接技能多的鍵（M7-night-skills，AUD-S7）：格式問題推進 p；回傳要併進 SceneDef 的（只有寫了才有）與 on_use 多的。道具不收這些鍵。 */
function linkExtras(raw: Record<string, unknown>, item: boolean, hasLink: boolean, p: string[]): { def: Partial<SceneDef>; use: Partial<SceneDef['on_use']> } {
  const def: Partial<SceneDef> = {}
  const use: Partial<SceneDef['on_use']> = {}
  // 0kn-S2：道具開放 limit、once_per_target、targets、by_target、part_bonus、on_use.fit_if（夜課現成的寫法）；其餘還是夜課技能才有
  if (item) {
    for (const key of ['their_next_restrain', 'mark', 'favorite']) if (raw[key] !== undefined) p.push(`scene.${key}：道具不收這個鍵（夜課技能才有）`)
  }
  if (raw.their_part === 'by_target') def.by_target = true
  if (raw.limit !== undefined) {
    const l = raw.limit
    if (!isRecord(l) || Object.keys(l).length === 0 || Object.entries(l).some(([key, n]) => (key !== 'scene' && key !== 'round') || !(isInt(n) && n >= 1))) p.push('scene.limit 要是 { scene?, round? }（每場、每回合最多幾次，1 以上的整數）')
    else def.limit = { ...(isInt(l.scene) ? { scene: l.scene } : {}), ...(isInt(l.round) ? { round: l.round } : {}) }
  }
  if (raw.once_per_target !== undefined) {
    if (raw.once_per_target !== true) p.push('scene.once_per_target 要是 true')
    else def.once_per_target = true
  }
  if (raw.targets !== undefined) {
    if (raw.targets !== 2) p.push('scene.targets 只能是 2（一次接兩個不同的對象）')
    else if (!textList(raw.my_part) || raw.my_part.length < 2) p.push('scene.targets: 2 要寫兩個以上的 my_part（第一個接 target、第二個接另一個人）')
    else def.targets = 2
  }
  if (raw.their_next_restrain !== undefined) {
    if (!(typeof raw.their_next_restrain === 'number' && raw.their_next_restrain >= 0 && raw.their_next_restrain < 1)) p.push('scene.their_next_restrain 要是 0 以上、小於 1 的倍率（對方下一次克制的效果乘它）')
    else def.their_next_restrain = raw.their_next_restrain
  }
  if (raw.part_bonus !== undefined) {
    const bad = passiveExtraProblems({ part_bonus: raw.part_bonus })
    if (bad.length > 0) p.push(...bad)
    else def.part_bonus = readPartBonus(raw.part_bonus)
  }
  if (raw.mark !== undefined) {
    if (!(isInt(raw.mark) && raw.mark > 0)) p.push('scene.mark 要是 1 以上的整數（落款之後每一場的開場契合）')
    else def.mark = raw.mark
  }
  if (raw.favorite !== undefined) {
    if (raw.favorite !== true) p.push('scene.favorite 要是 true')
    else def.favorite = true
  }
  if ((raw.mark !== undefined || raw.part_bonus !== undefined || raw.targets !== undefined) && !hasLink) p.push('scene 的 mark、part_bonus、targets 要有部位才有連接')
  const u = raw.on_use
  if (isRecord(u)) {
    const allowed = ['my_load', 'their_load', 'fit', 'initiative', 'afterglow', 'service', 'fit_if', 'reveal']
    for (const key of Object.keys(u)) if (!allowed.includes(key)) p.push(`scene.on_use.${key}：只能寫 ${allowed.join('、')}`)
    if (item) for (const key of ['afterglow', 'service', 'reveal']) if (u[key] !== undefined) p.push(`scene.on_use.${key}：道具不收這個鍵（夜課技能才有）`)
    if (u.afterglow !== undefined) {
      if (!(isInt(u.afterglow) && u.afterglow !== 0)) p.push('scene.on_use.afterglow 要是不是 0 的整數（對方的餘韻加減幾層）')
      else use.afterglow = u.afterglow
    }
    if (u.service !== undefined) {
      if (!(isInt(u.service) && u.service >= 1)) p.push('scene.on_use.service 要是 1 以上的整數（算幾次服務）')
      else use.service = u.service
    }
    if (u.reveal !== undefined) {
      if (u.reveal !== 'sensitive') p.push('scene.on_use.reveal 只能是 sensitive（揭開對方最敏感的部位）')
      else use.reveal = 'sensitive'
    }
    if (u.fit_if !== undefined) {
      const list: unknown[] = Array.isArray(u.fit_if) ? u.fit_if : [u.fit_if]
      const good = list.length > 0 && list.every((x) => isRecord(x) && Array.isArray(x.when) && x.when.length > 0 && x.when.every((c) => isRecord(c) && isText(c.kind)) && isInt(x.fit) && Object.keys(x).every((key) => key === 'when' || key === 'fit'))
      if (!good) p.push('scene.on_use.fit_if 要是 { when: 條件的陣列, fit }（或這樣的陣列；條件成立時用出去的契合改成 fit，對方是 vs）')
      else use.fit_if = (list as Array<{ when: Condition[]; fit: number }>).map((x) => ({ when: clone(x.when), fit: x.fit }))
    }
  }
  return { def, use }
}

export interface SkillEntry extends ContentEntry {
  name: string
  tag?: string
  tags?: string[]
  scene?: unknown
}

/** 夜課技能的格式：scene、tag、tags、name，加上 nightclass 讀的 insight、requires、filters、deep（night.ts；M4-nightclass），其餘欄位收下不看。 */
export function skillProblems(e: Record<string, unknown>): string[] {
  const p: string[] = []
  if (!isText(e.name)) p.push('要有 name')
  if (e.tag !== undefined && !isText(e.tag)) p.push('tag 要是標籤的 id')
  if (e.tags !== undefined && !textList(e.tags)) p.push('tags 要是標籤的陣列')
  p.push(...nightFieldProblems(e))
  if (e.scene !== undefined) p.push(...nightSceneProblems(e.scene))
  // deep.scene（M7-night-skills）：非連接的用法，「深」的時候整份換掉；用法要和 scene 一樣
  if (isRecord(e.deep) && isRecord(e.deep.scene)) {
    if (useOfScene(e.scene) === 'link') p.push('deep.scene 只給非連接的用法（連接的寫 deep.on_use、deep.link）')
    else if (useOfScene(e.deep.scene) !== useOfScene(e.scene)) p.push('deep.scene.use 要和 scene.use 一樣')
    else p.push(...nightSceneProblems(e.deep.scene).map((x) => `deep.${x}`))
  }
  // 基本接觸（SC-contact；dev/adr/0080 第二節）：同一個 id 換掉內建的那一筆；每個人都會，所以不寫 branch、tier；一定是連接的用法
  if (typeof e.id === 'string' && isBasicContact(e.id)) {
    if (e.branch !== undefined || e.tier !== undefined) p.push(`基本接觸（${e.id}）不寫 branch、tier：每個人都會，不用學。`)
    if (e.scene === undefined || useOfScene(e.scene) !== 'link') p.push(`基本接觸（${e.id}）要有 scene，而且是連接的用法。`)
  }
  return p
}

/** 一份夜課技能的 scene 照用法（scene.use）查格式：連接走 readSceneDef、被動走共鳴的讀法（多 on、part_bonus、talk_link、focus）、其餘走 readUseDef。 */
/** 連接的夜課技能的 scene 收的鍵（use 寫 link 時也收 use）。 */
export const LINK_SCENE_KEYS: readonly string[] = ['ap', 'my_part', 'their_part', 'as_part', 'on_use', 'link', 'positions', 'match_bonus', 'needs', 'double', 'solo', 'limit', 'once_per_target', 'targets', 'their_next_restrain', 'part_bonus', 'mark', 'favorite']

/**
 * 一件成人道具的 scene 照用法查格式（0kn-S2）：連接（沒寫 use 或寫 link）走 readSceneDef；不建立連接的 use: item、active 走夜課現成的 readUseDef；其他用法道具沒有。
 */
export function itemSceneProblems(scene: unknown): string[] {
  if (isRecord(scene) && scene.use !== undefined && scene.use !== 'link') {
    if (scene.use !== 'item' && scene.use !== 'active') return ['scene.use：道具只能寫 link、item、active（被動、反應、說話、姿態是夜課技能的用法）']
    const r = readUseDef(scene)
    return 'problems' in r ? r.problems : []
  }
  const raw = isRecord(scene) && scene.use === 'link' ? Object.fromEntries(Object.entries(scene).filter(([key]) => key !== 'use')) : scene
  const r = readSceneDef(raw, true)
  return 'problems' in r ? r.problems : []
}

export function nightSceneProblems(scene: unknown): string[] {
  if (isRecord(scene) && scene.use !== undefined && !isUse(scene.use)) return [`scene.use 要是 ${NIGHT_USES.join('、')} 其中一個`]
  const use = useOfScene(scene)
  if (use === 'link') {
    const raw = isRecord(scene) && scene.use === 'link' ? Object.fromEntries(Object.entries(scene).filter(([key]) => key !== 'use')) : scene
    const r = readSceneDef(raw, false)
    // 連接只收連接的鍵（M7-night-skills：被動、說話這些用法的鍵寫在連接上是寫錯了用法）
    const extra = isRecord(raw) ? Object.keys(raw).filter((key) => !LINK_SCENE_KEYS.includes(key)) : []
    return [...('problems' in r ? r.problems : []), ...extra.map((key) => `scene.${key}：連接的技能只能寫 ${LINK_SCENE_KEYS.join('、')}（別的用法要寫 scene.use）`)]
  }
  if (use === 'passive') return resonanceSceneProblems(scene as Record<string, unknown>, true)
  const r = readUseDef(scene)
  return 'problems' in r ? r.problems : []
}


/**
 * 一件成人道具（物品寫 uses: N）還剩幾次（0ik：背包與道具說明寫「剩下的次數」）：一次就沒了的、沒有場景的回 null。
 * 次數的計數是 use:<物品 id>（consumeChanges 記的）；第 N 次才拿掉一件，所以 left 是這一件剩下的次數。
 */
export function toyUses(k: Pick<Kernel, 'content'>, state: Pick<GameState, 'counters'>, id: string): { total: number; left: number } | null {
  const total = sceneDefOf(k, 'item', id)?.uses ?? 1
  if (total < 2) return null
  return { total, left: Math.max(0, total - (state.counters[`${USE_COUNTER}${id}`] ?? 0)) }
}

/**
 * 一件東西（夜課技能或道具）在場景裡的定義；沒有、格式不對是 null。
 * 給了 actor（用的人），而且是掛在標籤上的技能、那個人的標籤是「深」、資料又有 deep：deep 寫的數字蓋掉 scene 裡對應的數字（M4-nightclass）。
 * tag 寫共通或軸的 id（common、relation、sense、body、costume）回 null：和 nightclass、night.ts 一樣當成沒有標籤——用的時候不要求人有、
 * 不算對方也有的契合加成、不記成這一場碰到的標籤（M7-small-1 IN4 (b)；dev/adr/0057 第三節）。
 */
export function sceneDefOf(k: Pick<Kernel, 'content'>, kind: 'skill' | 'item', id: string, actor?: Actor): { name: string; def: SceneDef; tag: string | null; tags: string[]; consumable: boolean; uses: number } | null {
  type Entry = ContentEntry & { name?: unknown; tag?: unknown; tags?: unknown; scene?: unknown; consumable?: unknown; uses?: unknown; deep?: unknown }
  // 內容沒有同 id 的才退回內建的基本接觸（SC-contact；整筆換掉、不合併）
  const e = k.content.get<Entry>(kind === 'skill' ? SKILL_KIND : 'item', id) ?? (kind === 'skill' && isBasicContact(id) ? (BASIC_CONTACTS[id] as unknown as Entry) : undefined)
  if (!e || e.scene === undefined) return null
  const tag = isText(e.tag) && !isAxisTag(e.tag) ? e.tag : null
  // uses（0ic）：一件消耗品可以用幾次（一瓶三次）；沒寫或不是 2～USES_MAX 的整數是 1（用一次就沒了）
  const uses = isInt(e.uses) && e.uses >= 2 && e.uses <= USES_MAX ? e.uses : 1
  const base = { name: typeof e.name === 'string' ? e.name : id, tag, tags: textList(e.tags) ? e.tags : [], consumable: e.consumable === true, uses }
  // 非連接的用法（M7-night-skills）：def 是沒有部位的一份（ap、needs、solo 照 scene），讀好的在 def.ud；被動沒有 ud（效果在 resonanceOf）
  // 0kn-S2：道具的 scene 也可以寫 use: item、active（不建立連接的用法，照夜課現成的寫法）；其他用法道具沒有
  const use = useOfScene(e.scene)
  if (kind === 'item' && use !== 'link' && use !== 'item' && use !== 'active') return null
  if (use !== 'link') {
    const scene = sceneFor(e, actor)
    if (nightSceneProblems(scene).length > 0) return null
    const ud = use === 'passive' ? undefined : (readUseDef(scene) as { def: NightUseDef }).def
    const def: SceneDef = {
      ap: ud?.ap ?? 0, my_part: [], their_part: [], on_use: { my_load: NO_DIE, their_load: NO_DIE, fit: 0, init: 0 }, link: null, positions: null, match_bonus: null,
      needs: ud ? ud.needs.map((c) => clone(c)) : [], double: false, solo: ud?.solo ?? (use === 'passive' ? 'ok' : null), use, ...(ud ? { ud } : {}), ...(ud && Object.keys(ud.limit).length > 0 ? { limit: { ...ud.limit } } : {}),
    }
    return { ...base, def }
  }
  const raw = isRecord(e.scene) && e.scene.use === 'link' ? Object.fromEntries(Object.entries(e.scene).filter(([key]) => key !== 'use')) : e.scene
  const r = readSceneDef(raw, kind === 'item')
  if ('problems' in r) return null
  const def = kind === 'skill' && actor && e.deep !== undefined && isDeepTag(actor, tag) ? applyDeep(r.def, e.deep) : r.def
  return { ...base, def }
}

// ---- 場景狀態（state.ext.scene，第二版） ----

export type EndReason = 'stop' | 'partner_quit' | 'pc_out' | 'partner_out' | 'interrupted' | 'skip' | 'bored'
export const END_NAME: Record<EndReason, string> = {
  stop: '你停了下來', partner_quit: '對方不玩了', pc_out: '你失神了', partner_out: '對方失神了', interrupted: '被外面的事打斷了', skip: '略過', bored: '你沒了興致',
}

export interface LinkRec {
  id: number
  /** 誰建立的（角色的 id）、接的是誰（角色的 id） */
  by: ActorId
  to: ActorId
  kind: 'talk' | 'skill' | 'item'
  source: string
  name: string
  /** by 的部位、to 的部位 */
  mine: string
  theirs: string
  /** 每回合自動生效的數值（說話沒有：0、0、0）；骰可以是骰的陣列（M7-small-1 IN2，parseDice 讀） */
  link: { my_load: DieSpec; their_load: DieSpec; fit: number }
  round: number
  /** 觸手那一種：同一個部位可以再接一條（LEWD_SYSTEM 3.5 節第四點） */
  double?: true
  /** 一次兩條連接（double 寫成物件；M7-small-1 IN3）的第二條：精簡版換體位重接時照第二條的部位挑。只在是第二條時才寫 */
  second?: true
  /** 部位的加成與說話的連接多的每回合對方感載（骰的陣列；M7-night-skills） */
  bonus?: string[]
  /**
   * 掛載（0kn-S4）：道具接在 to 的部位（theirs）上；by 的部位（mine）不被佔住、換體位不斷、不算「碰到彼此」、場景結束時存在 to 身上（actor.ext.scene_mounts）、下一場接回。
   * by 不在這一圈時（預裝、放的人離開了這一圈）每回合照 to 自己算。
   */
  mount?: true
}

/**
 * 整場紀錄的一句（ext.scene.lines）。said：主角說話時玩家寫的原文（FIX-scene-said；dev/adr/0079）：最多 SAID_LEN 字（saidText 收下的樣子）；
 * 只在主角說話而且寫了字的那一句才有（對方說話、沒寫字的、舊存檔都沒有）。text 照舊是中性的一句（「你對安說了幾句話。」），原文不放進 text。
 */
export interface SceneLine { round: number; who: ActorId; text: string; said?: string }

/** 一次說話收下的原文最多幾字（SceneLine.said、那一步報告的 input；照字算；和 scene_turn 的一句、寫法指令同一個上限；FIX-scene-said） */
export const SAID_LEN = 200
/** 整場說過的話（scene.end 報告的 input）最多幾句：超過時留頭 head 句、尾 tail 句，中間一行「（中間略過 n 句）」（同寫正文的 timeline 留頭尾的做法；數字暫定） */
export const SAID_KEEP = { head: 5, tail: 10 } as const

/** 玩家寫的一句原文收下的樣子（FIX-scene-said）：沒寫、全是空白的是 undefined；超過 SAID_LEN 字（照字算，不切開一個字）只留前面；其餘原樣（不去頭尾空白、不篩選）。 */
export function saidText(text: string | undefined): string | undefined {
  if (typeof text !== 'string' || text.trim() === '') return undefined
  const chars = Array.from(text)
  return chars.length > SAID_LEN ? chars.slice(0, SAID_LEN).join('') : text
}

/**
 * 整場說過的話（scene.end 報告的 input；FIX-scene-said；dev/adr/0079）：整場紀錄（lines）裡帶 said 的那幾句照順序一句一行；
 * 超過 SAID_KEEP 的句數時留頭尾、中間一行「（中間略過 n 句）」。一句都沒有是 undefined（舊存檔的紀錄沒有 said，就當沒說）。
 */
export function sceneSaid(s: Pick<SceneRaw, 'lines'>): string | undefined {
  const all = s.lines.flatMap((l) => (typeof l.said === 'string' && l.said !== '' ? [l.said] : []))
  if (all.length === 0) return undefined
  const { head, tail } = SAID_KEEP
  const kept = all.length <= head + tail ? all : [...all.slice(0, head), `（中間略過 ${all.length - head - tail} 句）`, ...all.slice(-tail)]
  return kept.join('\n')
}

/** 這一圈的一個人（第一個是主角）：行動點、同步檔位、這一場的記號。 */
export interface Seat {
  id: ActorId
  ap: number
  /** 同步檔位（CORE_RULES 第 5 節）：現在的檔、這一場開過的最高檔、這個回合換過檔了沒有、過載累積的沉溺（結算時加） */
  gear: SyncGear
  max_gear: SyncGear
  shifted: boolean
  sink_gain: number
  /** 到了幾次、受到的感載總量 */
  climax: number
  received: number
  /** 挑逗：下一個行動多一顆骰；克制：這回合連接的自動效果對自己減半 */
  teased: boolean
  restrained: boolean
  /** 退出了這一圈（多人的回合讀它；一對一不會有） */
  out?: boolean
  /** 共鳴（M4-nightclass）：這一場已經用掉幾次不花行動點的切換體位；已經建立過第一條有持續效果的連接（只在有對應的共鳴時才寫） */
  free_used?: number
  first_link?: true
  /** 共鳴 once 用過了：每場一次的記 1；每回合一次的記用在第幾回合（只在用過時才寫） */
  once?: Record<string, number>
  /** 這個人用過幾次主導與迎合（結算橋參數落在哪一項要看；只在用過時才寫，舊存檔沒有） */
  dom_used?: number
  yield_used?: number
  // ---- M7-night-skills（dev/adr/0050）：只在用到時才寫 ----
  /** 夜課技能用了幾次：n 是這一場、rn 是第 round 回合；to 是用在誰身上（每個對象一次、借過一下的最喜歡的人） */
  used?: Record<string, { n: number; round: number; rn: number; to?: ActorId[] }>
  /** 有回合數的效果（受到的感載倍率、借標籤、「有人在看」加倍、只能迎合、克制減半、用技能時契合、算是穿著那個風格） */
  fx?: SeatFx[]
  /** 開著的姿態（by 是放的人；放在對象身上時 by 不是自己） */
  stances?: Array<{ id: string; by: ActorId }>
  /** 揭開的部位：對象 → 部位（聽診、目光不放） */
  revealed?: Record<ActorId, string[]>
  /** 這一場多的部位（多長一個）、任何部位都可以當成需要的部位（都可以） */
  parts_extra?: string[]
  any_part?: true
  /** 道具給的（0ic；ITEMS 7.3 節）：部位的敏感修正（part_sense，只在這一場）、身上的狀態（state；最多 STATES_MAX 個，id 不重複；by 是放的人、source 是哪件道具） */
  part_sense?: Record<string, number>
  states?: SeatState[]
  /** 下一次主導多幾顆骰（咬牙忍住）、克制那一回合連接完全不生效（記回合）、每回合第一次主導或挑逗用過了（記回合）、對方切換時拿到的免費切換（換我在上面） */
  dom_dice?: number
  restrain_full?: number
  first_basic?: number
  free_grant?: number
  /** 對方的一步「等」過的回合（SC-contact；每回合只等一次：隔空撩撥或說話）。只在等過時才寫；舊存檔沒有，讀成沒等過 */
  waited?: number
  /** 用過之後這一場生效的部位加成（連接技能的 part_bonus） */
  bonus?: Array<PartBonus & { src: string }>
  /** 這一場算了幾次服務（on_use.service） */
  service?: number
  // ---- NS-FOLLOW-1（GNS-3）：只在用到時才寫 ----
  /** 關掉的反應技能（id）：反應預設是開的，玩家關掉的才記；時機到了也不自動用。全開時沒有這個欄位 */
  react_off?: string[]
}

/** 座位上一筆有回合數的效果：until 是到第幾回合為止（含）、uses 是還能用幾次；by 是給的人。 */
export interface SeatFx { kind: TimedKind; by: ActorId; value?: number; tag?: string; until?: number; uses?: number }

/** 主角對這一圈某個人的：契合 0～100、主動權 0～100（50 以上在主角手上）、第一次的記號（開始時主角的性經歷裡沒有這個人）。 */
export interface PairRec {
  fit: number; init: number; first: boolean
  /** 用道具碰過對方了（道具沒有接部位、不建連接時也算接觸；0in：用了暖流還寫「還沒碰到彼此」）。舊存檔沒有 = 沒有 */
  hand?: true
}

/**
 * 別的圈（不展開；P35）：圈裡的人、一個契合、每個人的高潮次數、這一回合的一行字。
 * out 是這一圈裡失神退出的人（結算時還是這一圈的人）。
 */
export interface CircleRec { id: string; people: ActorId[]; fit: number; climax: Record<ActorId, number>; line: string; out?: ActorId[] }

/** 存在 state.ext.scene 的樣子。 */
export interface SceneRaw {
  v: 2
  id: string
  mode: 'full' | 'simple'
  kind: SceneKind
  layer: SceneLayer
  pc: ActorId
  nature: Nature
  role: Role
  goal: Goal | null
  place?: string
  /** 內容篩選之後還在的標籤：這一場一開始就算碰到 */
  tags: string[]
  round: number
  /** 現在輪到誰（角色的 id） */
  turn: ActorId
  /** 走到第幾步（每一份場景報告加一）：骰子的用途是 scene/<id>/<step> */
  step: number
  /** 主角這一圈的每個人，第一個是主角；一對一時對方就是 seats[1] */
  seats: Seat[]
  /** 主角對這一圈每個人（不含主角自己）各一份 */
  pairs: Record<ActorId, PairRec>
  /** 目的的進度；沒有目的是 null */
  goal_progress: number | null
  position: string
  /** 體位裡的位置：誰在哪個位置（角色的 id） */
  roles: Record<ActorId, string>
  links: LinkRec[]
  link_seq: number
  /** 這個回合 NPC 的開頭處理過了沒有（換檔） */
  turn_began: boolean
  used_positions: string[]
  touched: string[]
  lines: SceneLine[]
  origin: Origin
  /** 別的圈（多人）、單人的節奏（0～100，單人才有）、最多幾回合、單人時有沒有人在看（直播開著；M5 之前沒有人會給 true） */
  circles: CircleRec[]
  pace?: number
  max_rounds?: number
  audience?: boolean
  /** 這一場走到現在有過人看或鏡頭開著（結束時加豔名看它；舊存檔沒有就看結束那一刻） */
  watched?: true
  /** 開這一場的那份報告已經加過豔名了（事件的選項、戰敗事件……）：結束時不再加 */
  fame_given?: true
  /** 內海的夢（流竄 AI 的夢，M4-scene-net）：沒有接入點、沒有甲板也開得起來；網內的行程結束時不跟著被打斷 */
  dream?: true
  /** 記憶被抹掉的場景（SceneSetup.amnesia）：結束時不寫性經歷、不長傾向、不加沉溺累計，報告的 outcome 多 amnesia: true */
  amnesia?: true
  /** 情境（M7-night-skills；SceneSetup.occasion：請客、還人情……；條件 scene_occasion 讀）、場所的種類（private、public、outside；條件 scene_place 與體位的 requires 讀） */
  occasion?: string[]
  place_kind?: string
  /** 開場指定的部位（只看這裡）：用的人 → 對象 → 部位 */
  focus?: Record<ActorId, Record<ActorId, string>>
  /** 開場的交代（0o；intro.ts 的 introOf 在開場那一刻算好、之後不變）：玩家看到的開場那一段字，和 AI 開著時 scene_turn 的 opening 同一份。單人與舊存檔沒有 */
  intro?: SceneIntro
  /**
   * 這一場接回過帶出場的掛載的人（0kn-S4）：開場坐在座位上的人，之後換圈、被叫過來的人（那時才接回）。結束時這些人身上的紀錄（actor.ext.scene_mounts）
   * 照場景裡的掛載連接重寫；沒有在這份名單上的人（一直在不展開的圈裡）不動。沒有掛載的場景沒有這個鍵
   */
  mounted?: ActorId[]
  /** 開場想接回、但接不回的帶出場掛載（道具資料沒了、部位沒了）：照原樣留著，結束時寫回，不弄丟玩家的紀錄 */
  mount_keep?: Array<{ who: ActorId; item: string; by: ActorId; mine: string; theirs: string }>
  /** 0kn-S5：短路的道具（misfire；這一場不能再用）、這一場已經擲過短路的道具（first_only 用）；沒有用到就沒有這兩個鍵 */
  shorted?: string[]
  tried?: string[]
}

export const MAX_LINES = 300

const num = (v: unknown, d = 0): number => (typeof v === 'number' && Number.isFinite(v) ? v : d)
const str = (v: unknown): string => (typeof v === 'string' ? v : '')

/** 舊的（M2、M3：沒有 v，pc 與 partner 兩格）轉成第二版。形狀不對的地方補預設，不丟例外。 */
export function upgradeScene(old: Record<string, unknown>): SceneRaw {
  const pc = str(old.pc)
  const partner = str(old.partner)
  const rec = (k: string): Record<string, unknown> => (isRecord(old[k]) ? (old[k] as Record<string, unknown>) : {})
  const who = (v: unknown): string => (v === 'pc' ? pc : v === 'partner' ? partner : str(v))
  const ap = rec('ap'), gear = rec('gear'), maxGear = rec('max_gear'), shifted = rec('shifted'), sinkGain = rec('sink_gain'), climax = rec('climax'), received = rec('received'), teased = rec('teased'), restrained = rec('restrained')
  const seat = (w: 'pc' | 'partner', id: string): Seat => ({
    id, ap: num(ap[w]), gear: gear[w] as SyncGear, max_gear: maxGear[w] as SyncGear, shifted: shifted[w] === true, sink_gain: num(sinkGain[w]), climax: num(climax[w]),
    received: num(received[w]), teased: teased[w] === true, restrained: restrained[w] === true,
  })
  const roles = rec('roles')
  const links = Array.isArray(old.links) ? (old.links as unknown[]).filter(isRecord).map((l): LinkRec => {
    const by = who(l.by)
    const { double, ...rest } = l as Record<string, unknown>
    return { ...(rest as unknown as LinkRec), by, to: by === pc ? partner : pc, ...(double === true ? { double: true as const } : {}) }
  }) : []
  const lines = Array.isArray(old.lines) ? (old.lines as unknown[]).filter(isRecord).map((l): SceneLine => ({ round: num(l.round), who: who(l.who), text: str(l.text), ...(typeof l.said === 'string' && l.said !== '' ? { said: l.said } : {}) })) : []
  const { partner: _p, ap: _a, gear: _g, max_gear: _mg, shifted: _sh, sink_gain: _sg, climax: _c, received: _r, teased: _t, restrained: _re, fit: _f, init: _i, first_person: _fp, ...keep } = old
  void [_p, _a, _g, _mg, _sh, _sg, _c, _r, _t, _re, _f, _i, _fp]
  return {
    ...(keep as unknown as SceneRaw), v: 2, kind: 'pair', layer: 'meat', pc,
    turn: who(old.turn), seats: [seat('pc', pc), seat('partner', partner)],
    pairs: { [partner]: { fit: num(old.fit), init: num(old.init, 50), first: old.first_person === true } },
    roles: { [pc]: str(roles.pc), [partner]: str(roles.partner) }, links, lines,
    tags: Array.isArray(old.tags) ? (old.tags as string[]) : [], used_positions: Array.isArray(old.used_positions) ? (old.used_positions as string[]) : [],
    touched: Array.isArray(old.touched) ? (old.touched as string[]) : [], link_seq: num(old.link_seq), turn_began: old.turn_began === true, circles: [],
  }
}

/**
 * 存在狀態裡的場景（第二版）；沒有場景是 null。讀到舊的就地轉成第二版（換掉 state.ext.scene）再回傳；狀態凍著、換不掉時回傳轉好的副本。
 * 只認得「有 id 的物件」，不另外驗形狀（引擎自己寫的）。
 */
export function sceneRawOf(state: Pick<GameState, 'ext'>): SceneRaw | null {
  const v = state.ext[EXT]
  if (!isRecord(v) || typeof v.id !== 'string') return null
  if (v.v === 2) return v as unknown as SceneRaw
  const up = upgradeScene(v)
  try {
    state.ext[EXT] = up
  } catch {
    /* 凍著的狀態：用副本 */
  }
  return up
}

export const beat = (actor: ActorId | undefined, text: string, tag?: string, data?: Record<string, unknown>): TimelineBeat => ({
  layer: 'meat', ...(actor ? { actor } : {}), text, ...(tag ? { tag } : {}), ...(data ? { data } : {}),
})

// ---- 讀角色身上的資料 ----

const FALLBACK_BRIDGE = 50

function bridgeValue(k: Pick<Kernel, 'stats'>, state: GameState, id: ActorId, param: 'sensitivity' | 'docility'): number {
  const a = state.actors[id]
  const raw = a && isRecord(a.ext.bridge) ? a.ext.bridge[param] : undefined
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return FALLBACK_BRIDGE
  const stat = `bridge_${param}`
  return k.stats.hasStat(stat) ? k.stats.stat(state, id, stat) : raw
}

/** 敏感度（有效值：橋參數的衍生數值，沒有人註冊時讀 ext.bridge；沒有橋是 50，和戰鬥一樣）。 */
export const sensitivityOf = (k: Pick<Kernel, 'stats'>, state: GameState, id: ActorId): number => bridgeValue(k, state, id, 'sensitivity')
/** 馴化（同上）。 */
export const docilityOf = (k: Pick<Kernel, 'stats'>, state: GameState, id: ActorId): number => bridgeValue(k, state, id, 'docility')
/** 對某一個人的馴化：馴化加上 docility_vs.<other>（調校「忠犬」的「對那個人的馴化視為 +30」；M7-tuning-engine E6；core/rules/vs.ts）。 */
export const docilityToward = (k: Pick<Kernel, 'stats'>, state: GameState, id: ActorId, other: ActorId): number => docilityOf(k, state, id) + vsStat(k.stats, state, id, DOCILITY_VS_PREFIX, other)

/** 衍生數值，沒有人註冊就照設計書的公式。 */
export function statOr(k: Pick<Kernel, 'stats'>, state: GameState, id: ActorId, stat: string, fallback: number): number {
  return k.stats.hasStat(stat) ? k.stats.stat(state, id, stat) : fallback
}

/** 這個人有沒有這個傾向標籤（有或深；DATA 第 8 節 tendency.tags 的格式）。 */
export function hasTendencyTag(actor: Actor | undefined, tag: string): boolean {
  const t = actor && isRecord(actor.ext.tendency) && isRecord(actor.ext.tendency.tags) ? actor.ext.tendency.tags[tag] : undefined
  return t === 'has' || t === 'deep'
}

/** actor.ext.scene：誰會什麼。 */
export interface KnowRec { positions: string[]; skills: string[]; parts: string[]; part_tags: Record<string, string[]> }
export function knowOf(actor: Actor | undefined): KnowRec {
  const r = actor?.ext[EXT]
  const list = (v: unknown): string[] => (textList(v) ? v : [])
  const tags: Record<string, string[]> = {}
  if (isRecord(r) && isRecord(r.part_tags)) for (const [part, v] of Object.entries(r.part_tags)) if (textList(v)) tags[part] = v
  return isRecord(r) ? { positions: list(r.positions), skills: list(r.skills), parts: list(r.parts), part_tags: tags } : { positions: [], skills: [], parts: [], part_tags: {} }
}

/** 場景裡這個人有哪些部位：基本的七個加改造多出來的（actor.ext.scene.parts）。 */
export const partsOf = (actor: Actor | undefined): string[] => [...new Set([...BASE_PARTS, ...knowOf(actor).parts])]

/**
 * 掛點 scene.body 的一個回答（義體、調校、化身……）：多出來的部位、各部位對敏感度的修正（加在人的敏感度上，P64）、各部位身上的標籤。
 * 好幾個回答合起來：部位取聯集、修正相加、標籤取聯集。
 */
export interface BodyAnswer {
  parts?: string[]
  sensitivity?: Record<string, number>
  tags?: Record<string, string[]>
}
export interface BodyRec { parts: string[]; sensitivity: Record<string, number>; tags: Record<string, string[]> }

declare module '../../core' {
  interface HookMap {
    /**
     * 成人場景問一個人的身體（掛點由 features/scene 宣告；義體、調校、內海的化身回答）：回傳多出來的部位、各部位的敏感度修正、各部位的標籤。
     * state 是現在的遊戲狀態，actor 是被問的人，layer 是這一場在現實（meat）還是內海（net）。沒有人回答時，部位只有基本的七個加 actor.ext.scene.parts。
     */
    'scene.body': [{ state: GameState; actor: ActorId; layer: 'meat' | 'net' }, BodyAnswer | void]
  }
}

/** 把好幾個回答合成一份（格式不對的欄位略過）。 */
export function mergeBody(answers: ReadonlyArray<BodyAnswer | null | undefined>): BodyRec {
  const out: BodyRec = { parts: [], sensitivity: {}, tags: {} }
  for (const a of answers) {
    if (!isRecord(a)) continue
    if (textList(a.parts)) for (const x of a.parts) if (!out.parts.includes(x)) out.parts.push(x)
    if (isRecord(a.sensitivity)) for (const [part, n] of Object.entries(a.sensitivity)) if (typeof n === 'number' && Number.isFinite(n)) out.sensitivity[part] = (out.sensitivity[part] ?? 0) + n
    if (isRecord(a.tags)) for (const [part, list] of Object.entries(a.tags)) if (textList(list)) out.tags[part] = [...new Set([...(out.tags[part] ?? []), ...list])]
  }
  return out
}

/** part_sense（與掛點 scene.body 的 sensitivity）裡「部位由對方選」的鍵：{ pick: 20 }（0kn-S3）。 */
export const PICK_PART = 'pick'

/**
 * 把 { pick: n } 落在這個人最敏感的部位上（部位由對方選的近似；一樣高取清單裡前面的）：回傳新的一份，pick 那一筆拿掉。沒有 pick 回傳原本那一份。
 * mod 是各部位已經有的修正（pick 以外的）。
 */
export function resolvePick(sense: Record<string, number>, parts: readonly string[], mod: (part: string) => number = (part) => sense[part] ?? 0): Record<string, number> {
  const n = sense[PICK_PART]
  if (n === undefined) return sense
  const { [PICK_PART]: _drop, ...rest } = sense
  let best: string | null = null
  for (const part of parts) if (best === null || mod(part) > mod(best)) best = part
  if (best !== null) rest[best] = (rest[best] ?? 0) + n
  return rest
}

/** 問一個人的身體（所有回答合起來；回答的 sensitivity 寫 { pick: n } 的落在他最敏感的部位）。 */
export function bodyOf(k: Pick<Kernel, 'hooks'>, state: GameState, actor: ActorId, layer: SceneLayer): BodyRec {
  const rec = mergeBody(k.hooks.run('scene.body', { state, actor, layer }).map((h) => h.result as BodyAnswer))
  if (rec.sensitivity[PICK_PART] !== undefined) rec.sensitivity = resolvePick(rec.sensitivity, [...new Set([...BASE_PARTS, ...knowOf(state.actors[actor]).parts, ...rec.parts])])
  return rec
}

/** 內容篩選：這些標籤有沒有被關掉。 */
export const filteredOut = (state: Pick<GameState, 'rules'>, tags: Array<string | null | undefined>): string | null =>
  tags.find((t): t is string => !!t && state.rules.contentOff.includes(t)) ?? null

/** 這個人會的體位：基本的（unlocked_by: null）每個人都會，加 actor.ext.scene.positions。只收這個人數的（預設兩個人）、內容篩選沒關掉的。 */
export function knownPositions(k: Pick<Kernel, 'content' | 'stats'>, state: GameState, id: ActorId, people = 2): PositionEntry[] {
  const learned = knowFor(k, state, id).positions
  return k.content
    .list<PositionEntry>(POSITION_KIND)
    .filter((p) => p.people === people && ((p.unlocked_by ?? null) === null || learned.includes(p.id)))
    .filter((p) => !filteredOut(state, [p.tag, ...(p.tags ?? [])]))
}

/** 這幾個人都會的體位（人數就是 ids 的個數）：基本的在前，照內容的順序。 */
export function knownAll(k: Pick<Kernel, 'content' | 'stats'>, state: GameState, ids: readonly ActorId[]): PositionEntry[] {
  if (ids.length < 2 || ids.length > 4) return []
  const sets = ids.map((id) => new Set(knownPositions(k, state, id, ids.length).map((x) => x.id)))
  const list = knownPositions(k, state, ids[0]!, ids.length).filter((x) => sets.every((st) => st.has(x.id)))
  return [...list.filter((x) => (x.unlocked_by ?? null) === null), ...list.filter((x) => (x.unlocked_by ?? null) !== null)]
}

/**
 * 這個人數的所有體位（不管誰會不會；使用者 2026-12-10：體位只在「玩家主動選」時才看玩家會不會）：基本的在前，照內容的順序；
 * 只扣掉被玩家的內容篩選關掉的（那是玩家自己的設定，不是「會不會」）。NPC 主動換體位、開場、被擺成什麼體位都從這裡挑。
 */
export function allPositions(k: Pick<Kernel, 'content'>, state: Pick<GameState, 'rules'>, people: number): PositionEntry[] {
  const list = k.content.list<PositionEntry>(POSITION_KIND).filter((p) => p.people === people && !filteredOut(state, [p.tag, ...(p.tags ?? [])]))
  return [...list.filter((x) => (x.unlocked_by ?? null) === null), ...list.filter((x) => (x.unlocked_by ?? null) !== null)]
}

/**
 * 這個人現在換得到的體位（只有玩家主動換才看會不會）：是主角就是他學會的（knownPositions）；不是主角（NPC）不看會不會，是這個人數的全部（allPositions）。
 * 外殼（shell/ai）給 AI 的合法行動與「他會的體位」要用它（NPC 不再被「會不會」限制）。
 */
export function switchablePositions(k: Pick<Kernel, 'content' | 'stats'>, state: GameState, id: ActorId, people: number, isPc: boolean): PositionEntry[] {
  return isPc ? knownPositions(k, state, id, people) : allPositions(k, state, people)
}

/**
 * 沒有人主動選體位時挑哪一個（開場沒寫起始體位、人數變了自動換、換圈與叫人之後；永遠不會因為「沒人會」而挑不出來）：
 * 一、全圈都會的（基本的在前，照內容的順序；原本的挑法）；二、主角會的（基本的在前）；三、這個人數的任何一個（基本的在前，照內容的順序）。
 * 一個這個人數的體位都沒有（資料沒寫，或全被內容篩選關掉）才是 null。
 */
export function defaultPosition(k: Pick<Kernel, 'content' | 'stats'>, state: GameState, ids: readonly ActorId[], pc: ActorId): PositionEntry | null {
  return knownAll(k, state, ids)[0] ?? knownPositions(k, state, pc, ids.length).sort((a, b) => Number((a.unlocked_by ?? null) !== null) - Number((b.unlocked_by ?? null) !== null))[0] ?? allPositions(k, state, ids.length)[0] ?? null
}

/**
 * 資料寫的起始體位（`adult_scene.start_position`；DATA 第 4 節）對到哪一個：依序對 id、體位名、名字後面接說明（「靠牆；她……」「並躺（……）」）時前面那段名字。
 * 對不上回傳 undefined（呼叫的人退回預設）。只做「對名字」，人數、內容篩選與學過與否由呼叫的人判。
 */
export function startPositionOf<T extends { id: string; name: string }>(list: readonly T[], wanted: unknown): T | undefined {
  if (typeof wanted !== 'string') return undefined
  const w = wanted.trim()
  if (!w) return undefined
  const lead = w.split(/[；;（(，,、。]/)[0]!.trim()
  return list.find((x) => x.id === w) ?? list.find((x) => x.name === w) ?? (lead && lead !== w ? list.find((x) => x.id === lead || x.name === lead) : undefined)
}

/**
 * 開場用的體位（LEWD_SYSTEM 3.5 節三）：資料寫了起始體位、人數對得上這一圈、玩家的內容篩選沒關掉它，就照資料開，**不要求這一圈的人學過**
 * （學過與否只管之後換得出來的清單；`requires` 是「換過去」的條件，開場不看）。對不上回傳 undefined，呼叫的人改用 defaultPosition 挑。
 */
export function openingPositionOf(k: Pick<Kernel, 'content'>, state: Pick<GameState, 'rules'>, people: number, wanted: unknown): PositionEntry | undefined {
  const all = k.content.list<PositionEntry>(POSITION_KIND).filter((x) => x.people === people && !filteredOut(state, [x.tag, ...(x.tags ?? [])]))
  return startPositionOf(all, wanted)
}

// ---- 單人姿勢（M4-scene-solo；LEWD_SYSTEM 3.5 節第九點「單人姿勢五個」，效果傾向暫定） ----

export const SOLO_POSE_KIND = 'solo_pose'
const HANDS: readonly string[] = ['hand_l', 'hand_r']

/**
 * 單人姿勢：只在單人模式用，一般的體位與體位技能在單人都不能用。每個人都會，不用學。
 * reach：不必用手就碰得到的部位（雙手本來就碰得到）；hand_only：要用一隻手（或道具）才碰得到。兩邊都沒列的部位在這個姿勢碰不到。
 * mult：受到的感載倍率；link_pace：這個部位有連接時，每回合節奏加多少（連接的哪一端是它都算）；
 * upkeep：每回合固定的（load 是自己的感載、pace 是節奏、link 是它算不算一條連接，給「沒有連接節奏就掉」那條規則看）；
 * faster_cut：加快時自己的感載減這顆骰的一半；slower_pace：放慢時節奏多加；drop_half：節奏掉的時候少掉一半；
 * no_dice_minus：只是記著設計書的「連接不用減骰」，單人沒有連著好幾個人的減骰，所以沒有效果（內建的跪姿已經不用它，改用 both_links）。
 * both_links：列的每一個部位這一回合都有連接（連接的哪一端是它都算）時，自己的感載另外加這顆骰（LEWD 3.5 節第九點：跪姿前後兩條連接都在，+1d4；使用者 2026-11-25）。
 */
export interface SoloPose {
  id: string
  name: string
  reach: string[]
  hand_only: string[]
  mult: number
  link_pace: Record<string, number>
  upkeep?: { load?: string | number; pace?: number; link?: boolean }
  faster_cut?: string
  slower_pace?: number
  drop_half?: boolean
  no_dice_minus?: boolean
  both_links?: { parts: string[]; load: string }
}

// ---- 三個基本接觸（SC-contact；dev/adr/0080 第二節；LEWD_SYSTEM 3.5 節第四點的表，數字暫定） ----

/** 基本接觸的 id，照這個順序列（knownSkills、SceneOptions.basics）。每個人都會、不用學；內容寫同一個 id 的 night_skill 就整筆換掉。 */
export const BASIC_CONTACT_IDS = ['basic_touch', 'basic_kiss', 'basic_press'] as const
export const isBasicContact = (id: string): boolean => (BASIC_CONTACT_IDS as readonly string[]).includes(id)

/** 內建的原始資料：形狀和內容的 night_skill 一樣（沒有 branch、tier、tag），照 sceneDefOf 讀（同 DEFAULT_SOLO_POSES 的做法）。 */
export const BASIC_CONTACTS: Readonly<Record<string, { id: string; name: string; scene: Record<string, unknown> }>> = {
  basic_touch: {
    id: 'basic_touch', name: '撫摸',
    scene: { ap: 1, my_part: ['hand_l', 'hand_r'], their_part: ['chest', 'front', 'back', 'legs', 'mouth'], on_use: { their_load: '1d6', my_load: '1d6', fit: 3 }, link: { their_load: '1d3' }, solo: 'ok' },
  },
  basic_kiss: {
    id: 'basic_kiss', name: '親吻',
    scene: { ap: 1, my_part: ['mouth'], their_part: ['mouth', 'chest'], on_use: { their_load: '1d3', my_load: '1d3', fit: 5 }, link: { fit: 1 }, solo: 'no' },
  },
  basic_press: {
    id: 'basic_press', name: '貼上去',
    scene: { ap: 2, my_part: ['front', 'addon'], their_part: ['front', 'back'], on_use: { their_load: '2d6', my_load: '1d6', fit: 2 }, link: { their_load: '1d3', my_load: '1d3' }, solo: 'no' },
  },
}

/** 內建的五個姿勢；資料（solo_pose 種類）寫同一個 id 就整筆換掉，寫新的 id 就多一個。 */
export const DEFAULT_SOLO_POSES: readonly SoloPose[] = [
  { id: 'solo_spread', name: '張腿仰躺', reach: ['front', 'chest', 'mouth', 'legs'], hand_only: [], mult: 1, link_pace: { front: 1 } },
  { id: 'solo_kneel', name: '跪姿', reach: ['front', 'back', 'chest', 'mouth'], hand_only: [], mult: 1, link_pace: {}, upkeep: { load: 1 }, both_links: { parts: ['front', 'back'], load: '1d4' } },
  { id: 'solo_prone', name: '趴伏翹臀', reach: ['back', 'legs'], hand_only: ['front'], mult: 1.1, link_pace: { back: 1 } },
  { id: 'solo_straddle', name: '跨坐抱枕', reach: ['front', 'legs', 'chest'], hand_only: ['back'], mult: 1, link_pace: {}, upkeep: { load: '1d3', pace: 1, link: true } },
  { id: 'solo_side', name: '側躺', reach: ['front', 'back', 'chest', 'mouth'], hand_only: [], mult: 1, link_pace: {}, faster_cut: '1d6', slower_pace: 1, drop_half: true },
]

const isNumberLike = (v: unknown): boolean => typeof v === 'number' && Number.isFinite(v)

/** 單人姿勢的格式（資料的 solo_pose 種類）。 */
export function soloPoseProblems(e: Record<string, unknown>): string[] {
  const p: string[] = []
  if (!isText(e.name)) p.push('要有 name')
  if (!textList(e.reach)) p.push('reach 要是部位 id 的陣列')
  if (e.hand_only !== undefined && !textList(e.hand_only)) p.push('hand_only 要是部位 id 的陣列')
  if (!(typeof e.mult === 'number' && e.mult > 0 && Number.isFinite(e.mult))) p.push('mult 要是大於 0 的數字')
  if (e.link_pace !== undefined && (!isRecord(e.link_pace) || !Object.values(e.link_pace).every(isNumberLike))) p.push('link_pace 要是 部位 → 數字 的物件')
  if (e.upkeep !== undefined) {
    const u = e.upkeep
    if (!isRecord(u)) p.push('upkeep 要是物件：{ load?, pace?, link? }')
    else {
      if (u.load !== undefined && parseDie(u.load) === null) p.push('upkeep.load 要是骰（例：1d3）或整數')
      if (u.pace !== undefined && !isNumberLike(u.pace)) p.push('upkeep.pace 要是數字')
      if (u.link !== undefined && typeof u.link !== 'boolean') p.push('upkeep.link 要是布林')
    }
  }
  if (e.both_links !== undefined) {
    const b = e.both_links
    if (!isRecord(b)) p.push('both_links 要是 { parts, load }')
    else {
      if (!textList(b.parts) || b.parts.length === 0) p.push('both_links.parts 要是部位 id 的非空陣列')
      if (parseDie(b.load) === null || isNoDie(parseDie(b.load)!)) p.push('both_links.load 要是骰（例：1d4）')
    }
  }
  if (e.faster_cut !== undefined && (parseDie(e.faster_cut) === null || isNoDie(parseDie(e.faster_cut)!))) p.push('faster_cut 要是骰（例：1d6）')
  if (e.slower_pace !== undefined && !isNumberLike(e.slower_pace)) p.push('slower_pace 要是數字')
  return p
}

function readPose(e: Record<string, unknown>): SoloPose {
  return {
    id: String(e.id), name: String(e.name), reach: textList(e.reach) ? [...e.reach] : [], hand_only: textList(e.hand_only) ? [...e.hand_only] : [], mult: e.mult as number,
    link_pace: isRecord(e.link_pace) ? { ...(e.link_pace as Record<string, number>) } : {},
    ...(isRecord(e.upkeep) ? { upkeep: clone(e.upkeep) as NonNullable<SoloPose['upkeep']> } : {}),
    ...(typeof e.faster_cut === 'string' ? { faster_cut: e.faster_cut } : {}), ...(typeof e.slower_pace === 'number' ? { slower_pace: e.slower_pace } : {}),
    ...(e.drop_half === true ? { drop_half: true } : {}), ...(e.no_dice_minus === true ? { no_dice_minus: true } : {}),
    ...(isRecord(e.both_links) && textList(e.both_links.parts) && typeof e.both_links.load === 'string' ? { both_links: { parts: [...e.both_links.parts], load: e.both_links.load } } : {}),
  }
}

/** 現在有哪些單人姿勢：內建的五個，資料寫了同一個 id 的換掉、寫了新 id 的接在後面；內容篩選關掉的標籤不影響姿勢。 */
export function soloPoses(k: Pick<Kernel, 'content'>): SoloPose[] {
  const out = new Map<string, SoloPose>(DEFAULT_SOLO_POSES.map((x) => [x.id, clone(x)]))
  for (const e of k.content.list(SOLO_POSE_KIND)) out.set(e.id, readPose(e as Record<string, unknown>))
  return [...out.values()]
}

export const soloPoseOf = (k: Pick<Kernel, 'content'>, id: string): SoloPose | undefined => soloPoses(k).find((x) => x.id === id)

/** 這個姿勢碰不碰得到「my 這個部位接 theirs 這個部位」（自己接自己；道具 asPart 算自己拿在手上的東西）。同一個部位不能接自己。 */
export function poseReaches(pose: SoloPose, mine: string, theirs: string, asPart?: string): boolean {
  if (mine === theirs) return false
  const handed = HANDS.includes(mine) || asPart === mine
  const source = handed || pose.reach.includes(mine)
  const target = HANDS.includes(theirs) || pose.reach.includes(theirs) || (handed && pose.hand_only.includes(theirs))
  return source && target
}

/** 這個姿勢上這個部位能不能碰到（畫面把部位分成碰得到與碰不到用）。 */
export const poseHasPart = (pose: SoloPose, part: string): boolean => HANDS.includes(part) || pose.reach.includes(part) || pose.hand_only.includes(part)

/** 開場的主動權：50 ＋（對方的馴化 − 自己的馴化）÷ 4，再照性質與身分調整（LEWD_SYSTEM 3.5 節第二點）。多人時主角對每個人各算一次。 */
/** 開場的設定多給的（M7-night-skills）：情境、場所的種類、目的，給共鳴與被動的 opening.when 判斷場景的條件。 */
export interface OpeningMore { occasion?: string[]; place_kind?: string; goal?: Goal | null; kind?: SceneKind; others?: string[] }

/** 開場前用設定拼出來的一份場景（條件 scene_* 讀；主動權還沒有，pairs 是空的）。 */
function openingScene(o: { pc: string; partner: string; nature: Nature; role: Role; layer?: SceneLayer } & OpeningMore): SceneLike {
  const others = o.others ?? [o.partner]
  return {
    pc: o.pc, kind: o.kind ?? (others.length > 1 ? 'group' : 'pair'), layer: o.layer ?? 'meat', nature: o.nature, role: o.role, goal: o.goal ?? null,
    ...(o.occasion ? { occasion: o.occasion } : {}), ...(o.place_kind ? { place_kind: o.place_kind } : {}), seats: [{ id: o.pc }, ...others.map((id) => ({ id }))], pairs: {},
  }
}

export function openingInit(k: Kernel, state: GameState, o: { pc: string; partner: string; nature: Nature; role: Role; layer?: SceneLayer } & OpeningMore): number {
  const r = sceneRules(k)
  // 性質是工作而沒寫身分，主角就是工作的人；work 的 −20 由身分給，不算兩次
  const role: Role = o.role === 'none' && o.nature === 'work' ? 'worker' : o.role
  const natureAdj = (r.nature_init[o.nature as PairNature] ?? 0) + r.role_init[role]
  // 共鳴 opening（夜課）：主角那一邊多、對方有共鳴的少（照這一場的性質與身分有沒有調整、穿著的風格）
  const layer = o.layer ?? 'meat'
  const scene = openingScene(o)
  const bonus = openingOf(k, state, o.pc, { adjusted: natureAdj !== 0, layer, solo: false, scene, vs: o.partner }).init - openingOf(k, state, o.partner, { adjusted: natureAdj !== 0, layer, solo: false, scene, vs: o.pc }).init
  // 衍生數值 scene_lead（特質「掌控全場」；M7-perk-stats）：主角的加、對方的減（不在 actors 裡的對方算 0）
  const lead = (id: string): number => (state.actors[id] ? statOr(k, state, id, LEAD_STAT, 0) : 0)
  // 兩邊的馴化是「對彼此的」（docility_vs；M7-tuning-engine E6）
  const v = r.init_base + (docilityToward(k, state, o.partner, o.pc) - docilityToward(k, state, o.pc, o.partner)) / r.init_docility_div + natureAdj + bonus + lead(o.pc) - lead(o.partner)
  return Math.max(0, Math.min(100, Math.round(v)))
}

/** 開場的契合：fit_start 加上這一對任何一邊的共鳴 opening.fit（主角與對象；單人用 openingPace），再加主角的衍生數值 scene_fit_start（暫時狀態；M7-engine-B）。 */
export function openingFit(k: Kernel, state: GameState, o: { pc: string; partner: string; nature: Nature; role: Role; layer?: SceneLayer } & OpeningMore): number {
  const r = sceneRules(k)
  const role: Role = o.role === 'none' && o.nature === 'work' ? 'worker' : o.role
  const adjusted = (r.nature_init[o.nature as PairNature] ?? 0) + r.role_init[role] !== 0
  const layer = o.layer ?? 'meat'
  const extra = state.actors[o.pc] ? statOr(k, state, o.pc, FIT_START_STAT, 0) : 0
  const scene = openingScene(o)
  // 落款（M7-night-skills，S7「落款」）：對方帶著主角的落款、或主角帶著對方的落款，這一對開場契合加落款寫的數
  const markA = markOf(state.actors[o.partner])
  const markB = markOf(state.actors[o.pc])
  const marks = (markA && markA.by === o.pc ? markA.fit : 0) + (markB && markB.by === o.partner ? markB.fit : 0)
  return Math.max(0, Math.min(100, r.fit_start + openingOf(k, state, o.pc, { adjusted, layer, solo: false, scene, vs: o.partner }).fit + openingOf(k, state, o.partner, { adjusted, layer, solo: false, scene, vs: o.pc }).fit + extra + marks))
}

/** 單人開場的節奏：pace_start 加共鳴 opening.fit（單人的契合讀成節奏）。 */
export function openingPace(k: Kernel, state: GameState, o: { pc: string; layer?: SceneLayer }): number {
  return Math.max(0, Math.min(100, sceneRules(k).solo.pace_start + openingOf(k, state, o.pc, { adjusted: false, layer: o.layer ?? 'meat', solo: true }).fit))
}

/**
 * 這個人在場景裡會的夜課技能：三個基本接觸（照 BASIC_CONTACT_IDS 的順序；每個人都會，SC-contact）＋學會的（去掉重複），
 * 再過 sceneDefOf 與內容篩選。對方沒寫 skills 時學會的是推出來的（night.ts 的 npcKnow，P32）。
 * 畫面的「學會的夜課」（PersonView.known.skills、SceneOptions 的技能那一組）自己去掉基本接觸。
 */
export function knownSkills(k: Pick<Kernel, 'content' | 'stats'>, state: GameState, id: ActorId): string[] {
  const learned = knowFor(k, state, id).skills.filter((s) => !isBasicContact(s))
  return [...BASIC_CONTACT_IDS, ...learned].filter((s) => {
    const d = sceneDefOf(k, 'skill', s)
    return !!d && !filteredOut(state, [d.tag, ...d.tags])
  })
}

// ---- 性經歷（actor.ext.sex_record；DATA 第 8 節） ----

export interface SexRecord {
  /** 對象的人數、次數、做過幾次服務（交易與工作）、第一次 */
  partners: number
  times: number
  service_times: number
  first?: { with: string; note: string }
  /** 和每個人幾次、用過哪些體位、碰過哪些標籤（算「第一次」用） */
  people: Record<string, number>
  positions: string[]
  tags: string[]
  /** 每種性質各幾次（M4-scene-close；單人的不算）、次數最多的那個人、對每個人的一句話（最多 NOTES_MAX 筆）、每個對象的身體與外表的性別（夜課的學習條件讀） */
  kinds?: Record<string, number>
  favorite?: string
  notes?: Record<string, string>
  looks?: Record<string, PartnerLook>
  /** 對象 id → 當時的名字（0ku-2：路人這類臨時的人場後就沒有了，畫面不能再顯示內部 id） */
  names?: Record<string, string>
  [more: string]: unknown
}

/** 對象的身體（masc、fem、andro；角色身上有 ext.body 才有）與外表的性別（角色的 gender）。 */
export interface PartnerLook { body?: string; look_gender?: string }

/** 一句話最多留幾筆、每句最長幾字。 */
export const NOTES_MAX = 20
export const NOTE_LEN = 80

export function sexRecordOf(actor: Actor | undefined): SexRecord {
  const r = actor?.ext.sex_record
  const o = isRecord(r) ? r : {}
  const people: Record<string, number> = {}
  if (isRecord(o.people)) for (const [id, n] of Object.entries(o.people)) if (typeof n === 'number' && n > 0) people[id] = Math.floor(n)
  const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0)
  return {
    ...clone(o), partners: Math.max(num(o.partners), Object.keys(people).length), times: num(o.times), service_times: num(o.service_times), people,
    positions: textList(o.positions) ? [...o.positions] : [], tags: textList(o.tags) ? [...o.tags] : [],
  }
}

/** 一場之後這個人的性經歷：加一次、這個對象、用過的體位與碰過的標籤；交易與工作算一次服務；第一次只記一回。對象的人數取較大值（建角給的起始人數不被蓋掉）。 */
export function recordScene(rec: SexRecord, o: { partner: string; partnerName: string; service: boolean; positions: string[]; tags: string[]; nature?: string; look?: PartnerLook }): SexRecord {
  const next = clone(rec)
  next.times += 1
  if (o.service) next.service_times += 1
  next.people[o.partner] = (next.people[o.partner] ?? 0) + 1
  next.partners = Math.max(rec.partners, Object.keys(next.people).length)
  if (!next.first && rec.times === 0) next.first = { with: o.partnerName, note: '' }
  for (const p of o.positions) if (!next.positions.includes(p)) next.positions.push(p)
  for (const t of o.tags) if (!next.tags.includes(t)) next.tags.push(t)
  if (o.nature) {
    const kinds = isRecord(next.kinds) ? (next.kinds as Record<string, number>) : {}
    kinds[o.nature] = (typeof kinds[o.nature] === 'number' ? kinds[o.nature]! : 0) + 1
    next.kinds = kinds
  }
  if (o.look && Object.keys(o.look).length > 0) next.looks = { ...(isRecord(next.looks) ? (next.looks as Record<string, PartnerLook>) : {}), [o.partner]: o.look }
  if (o.partnerName) next.names = { ...(isRecord(next.names) ? (next.names as Record<string, string>) : {}), [o.partner]: o.partnerName }
  return next
}

/** 次數最多的那個人；一樣多取 tie 給的值高的；再一樣取原本的最愛、再一樣取先出現的。沒有人是 undefined。 */
export function favoriteOf(rec: Pick<SexRecord, 'people' | 'favorite'>, tie?: (id: string) => number): string | undefined {
  let best: string | undefined
  for (const id of Object.keys(rec.people)) {
    if (best === undefined) { best = id; continue }
    const d = rec.people[id]! - rec.people[best]!
    if (d > 0) best = id
    else if (d === 0) {
      const t = (tie?.(id) ?? 0) - (tie?.(best) ?? 0)
      if (t > 0 || (t === 0 && id === rec.favorite)) best = id
    }
  }
  return best
}

/**
 * 多人的一場：次數加一次，每個對象各記一筆（對象的人數照實加，取較大值）；補這一場性質的次數、每個對象的身體與外表的性別；重新算最喜歡的人；
 * notes 是這一場給的一句話（對象 id → 一句；呼叫的人先驗過），最多留 NOTES_MAX 筆（舊的先丟）。
 */
export function recordSceneWith(
  rec: SexRecord,
  o: { partners: Array<{ id: string; name: string; look?: PartnerLook }>; service: boolean; positions: string[]; tags: string[]; nature?: string; notes?: Record<string, string>; tie?: (id: string) => number },
): SexRecord {
  const [first, ...rest] = o.partners
  const next = first ? recordScene(rec, { partner: first.id, partnerName: first.name, service: o.service, positions: o.positions, tags: o.tags, nature: o.nature, look: first.look }) : clone(rec)
  for (const x of rest) {
    next.people[x.id] = (next.people[x.id] ?? 0) + 1
    if (x.name) next.names = { ...(isRecord(next.names) ? (next.names as Record<string, string>) : {}), [x.id]: x.name }
    if (x.look && Object.keys(x.look).length > 0) next.looks = { ...(isRecord(next.looks) ? (next.looks as Record<string, PartnerLook>) : {}), [x.id]: x.look }
  }
  next.partners = Math.max(rec.partners, Object.keys(next.people).length)
  const fav = favoriteOf({ people: next.people, favorite: typeof rec.favorite === 'string' ? rec.favorite : undefined }, o.tie)
  if (fav !== undefined) next.favorite = fav
  if (o.notes && Object.keys(o.notes).length > 0) {
    const notes: Record<string, string> = isRecord(next.notes) ? { ...(next.notes as Record<string, string>) } : {}
    for (const [id, text] of Object.entries(o.notes)) {
      delete notes[id]
      notes[id] = text
    }
    const keys = Object.keys(notes)
    for (const id of keys.slice(0, Math.max(0, keys.length - NOTES_MAX))) delete notes[id]
    next.notes = notes
  }
  return next
}

/** 這個人單人用過哪些姿勢（算「第一次用某個姿勢」）。 */
export const soloPosesSeen = (rec: SexRecord): string[] => (textList(rec.solo_poses) ? rec.solo_poses : [])

/**
 * 單人的一場之後的性經歷（LEWD_SYSTEM 3.5 節第九點）：只加 solo_times、用過的姿勢與碰過的標籤；
 * 次數（times）、對象的人數（partners、people）、服務次數、第一次都不動，所以不能靠它開共通分支的階。
 */
export function recordSolo(rec: SexRecord, o: { poses: string[]; tags: string[] }): SexRecord {
  const next = clone(rec)
  next.solo_times = (typeof rec.solo_times === 'number' && Number.isFinite(rec.solo_times) ? Math.max(0, Math.floor(rec.solo_times)) : 0) + 1
  const seen = soloPosesSeen(rec)
  next.solo_poses = [...seen, ...o.poses.filter((x) => !seen.includes(x))]
  for (const t of o.tags) if (!next.tags.includes(t)) next.tags.push(t)
  return next
}

// ---- 模式（設定 scene_mode）：外殼的設定，不跟著存檔 ----

export type SceneMode = 'full' | 'simple'
export const isMode = (v: unknown): v is SceneMode => v === 'full' || v === 'simple'
const MODES = new WeakMap<object, SceneMode>()

/** 設定裡的「成人場景：完整／精簡」（預設精簡）。介面在設定改了就呼叫它；下一場開始時生效，進行中的不變。 */
export function setSceneMode(k: object, mode: SceneMode): void {
  if (!isMode(mode)) throw new Error(`scene_mode 只能是 full 或 simple（拿到 ${String(mode)}）`)
  MODES.set(k, mode)
}
export const sceneModeOf = (k: object): SceneMode => MODES.get(k) ?? 'simple'

/** 這個人所有有或深的傾向標籤（略過時算共同的標籤）。 */
export function tendencyTagIds(actor: Actor | undefined): string[] {
  const t = actor && isRecord(actor.ext.tendency) && isRecord(actor.ext.tendency.tags) ? actor.ext.tendency.tags : {}
  return Object.keys(t).filter((id) => hasTendencyTag(actor, id))
}

// ---- 同步檔位（核心的 rules/sync.ts 是表；這裡只管場景裡的落點） ----

/** 起始的檔位：標準；上限不到標準的人是淺（LEWD_SYSTEM 3.5 節第一點、CORE_RULES 第 5 節）。 */
export function startGear(cap: SyncGear): SyncGear {
  return syncGearIndex(cap) >= syncGearIndex('standard') ? 'standard' : 'shallow'
}

/** 舊存檔（座位上沒有檔位欄位的場景）補成標準檔，並確保每個座位的欄位齊全。 */
export function normalizeSeats(s: SceneRaw, cap: Record<ActorId, SyncGear>): void {
  for (const seat of s.seats) {
    const c = cap[seat.id] ?? 'standard'
    seat.gear = isSyncGear(seat.gear) ? seat.gear : startGear(c)
    seat.max_gear = isSyncGear(seat.max_gear) && syncGearIndex(seat.max_gear) >= syncGearIndex(seat.gear) ? seat.max_gear : seat.gear
    seat.shifted = seat.shifted === true
    seat.sink_gain = typeof seat.sink_gain === 'number' ? seat.sink_gain : 0
    seat.ap = typeof seat.ap === 'number' ? seat.ap : 0
    seat.climax = typeof seat.climax === 'number' ? seat.climax : 0
    seat.received = typeof seat.received === 'number' ? seat.received : 0
    seat.teased = seat.teased === true
    seat.restrained = seat.restrained === true
  }
  s.turn_began = s.turn_began === true
}

export { SYNC_GEARS }
export type { SyncGear }
export const gearIndexOf = syncGearIndex

/** 這個人的同步上限（核心的 syncCapOf：同步等級與敏感度；生成的 NPC 沒有同步的等級當 0 級，只到標準）。 */
export const gearCapOf = (k: Pick<Kernel, 'stats' | 'content'>, state: GameState, id: ActorId): SyncGear => syncCapOf(k, state, id)
