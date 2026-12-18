// L5 戰鬥：戰場（mode）、數字、傷害類型與狀態。全部是資料驅動的：核心帶著照設計書寫的預設值，
// 資料（內容種類 battle_mode、damage_type、battle_status）載入之後以資料為準（和 effect_cap 同一個做法）。
//
// 現實與內海是同一套戰鬥（MIGRATION 第 5 節第 2 點；CYBERSPACE 第 6 節「不另外做一套」）：兩個戰場只差在這個檔的 BattleMode 的幾個欄位，
// 以及功能各自註冊的行動（射擊與換彈、攻擊與回填……）。dev/adr/0010。

import type { AttrId, BattleStatus, BattleUnit, DamageType, GameState, Grade, UnitRank } from '../types'
import type { StatRegistry } from '../rules/stats'
import { ATTR_IDS, DAMAGE_TYPES, UNIT_RANKS } from '../types'
import type { ContentEntry, ContentRegistry } from '../content/registry'
import { isRecord } from '../util/sanitize'
import { battleAttr } from '../rules/sync'
import { RESIST_CONTROL, RESIST_LURE, TEASE_TAG } from '../rules/tags'

/** 戰鬥的數字（COMBAT_SYSTEM 第 1～7 節；ENEMIES 1.5 節）。每一個戰場各一份，沒寫的用這裡的預設。 */
export interface BattleNumbers {
  /** 每回合回復的行動點（起始值；技能、義體、裝備可以提高）：3 */
  apRegen: number
  /** 被埋伏的一方第一回合從「上限 − 2」開始 */
  apAmbushed: number
  /** 一個人一個回合最多讓 AI 做幾步（ENEMIES 第 4 節） */
  aiMaxSteps: number
  /** 迴避的基礎：10 */
  evadeBase: number
  /** 超過迴避這麼多是要害：5 */
  critMargin: number
  /** 超出適用距離每一格的修正：−2 */
  rangeStep: number
  /** 長槍站在第 1 格的修正：−4 */
  longAtFront: number
  /** 瞄準過的射擊的命中加值：+3 */
  aimedHit: number
  /** 遮蔽給的迴避：[暴露, 半掩體, 掩體] */
  coverBonus: [number, number, number]
  /** 遮蔽每一級的耐久，照場景的等級 I～V */
  coverHp: { half: number[]; full: number[] }
  /** 沒有人站的那一格，遮蔽受到的傷害倍率：2 */
  emptyCoverMult: number
  /** 指定打遮蔽：倍率乘多少、至少多少（×2、至少 ×1） */
  aimCover: { mult: number; min: number }
  /** 黑暗：全場迴避 +2（有夜視的攻擊不算） */
  darkEvade: number
  /**
   * 感載每回合自然消退的基礎。現實：decayBase ＋ mod(意志)（CORE_RULES 4.2 節）；最少 0。
   * 戰場寫了 decayStat 的（內海）：decayBase ＋ 那個衍生數值（單位的 decay）＋ 修正 decay，沒有 mod(意志)；內海的 decayBase 是 0（使用者 2026-11-24：內海裡感載不自然消退）
   */
  decayBase: number
  /** 穿甲超過護甲的部分算不算額外的傷害。false：穿甲只抵銷護甲（BALANCE 的模擬照這個算）。dev/adr/0013 */
  pierceOverflow: boolean
  /** 位階的傷害倍率：敵人造成的生命傷害扣掉護甲之後乘（ENEMIES 1.5 節）。內海不用（都是 1） */
  rankDamage: Record<UnitRank, number>
  /** 制伏（內海是釘住）的 DC：base ＋ 目標的等級 × perGrade，精英與首領再加 */
  subdueDc: { base: number; perGrade: number; elite: number; boss: number }
  /** 脫離的 DC：base ＋ 敵方最高的等級 × perGrade */
  fleeDc: { base: number; perGrade: number }
  /**
   * 生命傷害的百分比（修正 hp_dealt_pct、hp_taken_pct，加上這一擊自己帶的 AttackOpts.hpDealtPct）：一個人同一個方向的合計夾在 min～max
   * （暫定 −50～+100；CORE_RULES 7.4 節、AUDIT-dd2 AR5；M7-DD3）。做的人那一邊與被打的人那一邊各自夾、各自乘
   */
  hpPct: { min: number; max: number }
}

export const DEFAULT_NUMBERS: BattleNumbers = {
  apRegen: 3,
  apAmbushed: -2,
  aiMaxSteps: 6,
  evadeBase: 10,
  critMargin: 5,
  rangeStep: -2,
  longAtFront: -4,
  aimedHit: 3,
  coverBonus: [0, 2, 4],
  coverHp: { half: [15, 15, 20, 25, 30], full: [30, 30, 40, 50, 60] },
  emptyCoverMult: 2,
  aimCover: { mult: 2, min: 1 },
  darkEvade: 2,
  decayBase: 2,
  pierceOverflow: false,
  rankDamage: { minion: 0.4, elite: 0.6, boss: 1 },
  subdueDc: { base: 10, perGrade: 2, elite: 2, boss: 4 },
  fleeDc: { base: 10, perGrade: 2 },
  hpPct: { min: -50, max: 100 },
}

/** 一個戰場（現實、內海）。 */
export interface BattleMode {
  id: string
  name: string
  /** 報告的 timeline 標哪一層 */
  layer: 'meat' | 'net'
  /** 這個戰場的單位有哪幾條軌：現實是生命與感載，內海只有感載 */
  tracks: Array<'hp' | 'load'>
  /** 過載之後（感載歸零、疊一層餘韻、還沒倒下）：lose_turn 失去下一個回合（現實）；flash 閃斷，一池資源歸零、不失去回合（內海） */
  overload: 'lose_turn' | 'flash'
  /** 閃斷歸零的是哪一池 */
  flashPool?: string
  /** 餘韻每一層：roll 是所有檢定（命中、迴避、豁免）的加減（現實全屬性 −2，就是 −1；內海 +1）；loadDealtPct 是自己造成的感載多幾 % */
  afterglow: { roll: number; loadDealtPct: number }
  /** 護甲（防護）擋不擋感載：現實不擋，內海的防護構裝直接減感載 */
  armorOnLoad: boolean
  /** 遮蔽三級的名字：[暴露, 半掩體, 掩體]；內海是防火牆節點 */
  coverNames: [string, string, string]
  /** 「遮蔽」這個字在這個戰場怎麼說 */
  coverWord: string
  numbers: BattleNumbers
  /**
   * 這個戰場裡某個屬性由另一個代替（內海：體格由意志代替，CYBERSPACE 4.1 節；dev/adr/0018 第一節）。
   * run.save 在這個戰場把屬性照它換過再算；組武器的功能（構裝的命中與固定傷害）用 battleAttr（rules/sync.ts）查。沒寫就是不換
   */
  attrAs?: Partial<Record<AttrId, AttrId>>
  /** 角色的護甲（防護）讀哪一個衍生數值（unitFromActor）：現實是 armor（裝備的功能註冊），內海是 net_guard（防護構裝）。沒有人註冊那個數值就是 0 */
  guardStat?: string
  /**
   * 感載每回合自然消退讀哪一個衍生數值（單位的 decay；unitFromActor 抄進來）。有寫的戰場：消退 = numbers.decayBase ＋ 這個數值 ＋ 修正 decay，沒有 mod(意志)。
   * 內海是 net_load_decay（基本 0；甲板的散熱、技能、構裝、藥、狀態可以加）。沒有人註冊那個數值就是 0。沒寫的戰場（現實）照 decayBase ＋ mod(意志)
   */
  decayStat?: string
  /**
   * 個人的脫離（N12）：我方每一個人都是用 out 這種方式退出、而且一方在場與後方都沒有人時，這一場的結果是 outcome，不是 lose
   * （待遇照 fled：不是戰敗、不留等著選的戰敗）。有人是別的方式退出（倒下、被釘住、被制伏）就照舊是 lose。內海是 { out: 'jacked_out', outcome: 'jack_out' }
   */
  leave?: { out: string; outcome: string }
  /**
   * 這個戰場是窄的：機甲進不來（COMBAT_SYSTEM 9.4 節第 5 項「標成窄的格子與要地的部分地圖不讓機甲進」；features/mech 讀）。
   * 核心不讀它。一場一場標的另外寫在開打的 origin.ext.narrow（mech 兩個都看）。沒寫是不窄
   */
  narrow?: boolean
  /**
   * 誰上得了這個戰場（開打前的查詢 battleEntryBlock、battleEntrants；entry.ts；0dk，dev/adr/0097）：那個人的衍生數值 stat 要大於 0，
   * 不然缺的是 lack（「沒有甲板」）。沒有人註冊那個數值時不看（這個世界沒有那個玩法）。內海是 { stat: 'deck_grade', lack: '沒有甲板' }
   * （CYBERSPACE 2.3 節：訪客沒有甲板，不能戰鬥）；沒寫的戰場（現實）不看。資料的 battle_mode 沒有這一欄：modeOf 照這個戰場的核心預設，
   * layer 是 net 的照內海的。核心的開打（startBattle）不讀它：要過濾我方的功能自己問
   */
  entry?: { stat: string; lack: string }
}

/** 核心帶的兩個戰場（CORE_RULES 4.2 節的表；CYBERSPACE 6.1 節的對照表）。資料裡有 battle_mode 時以資料為準。 */
export const DEFAULT_MODES: Record<string, BattleMode> = {
  meat: {
    id: 'meat', name: '現實', layer: 'meat', tracks: ['hp', 'load'], overload: 'lose_turn',
    afterglow: { roll: -1, loadDealtPct: 10 }, armorOnLoad: false,
    coverNames: ['暴露', '半掩體', '掩體'], coverWord: '遮蔽', numbers: DEFAULT_NUMBERS,
    guardStat: 'armor',
  },
  net: {
    id: 'net', name: '內海', layer: 'net', tracks: ['load'], overload: 'flash', flashPool: 'ram',
    afterglow: { roll: 1, loadDealtPct: 10 }, armorOnLoad: true,
    coverNames: ['暴露', '半防火牆', '防火牆'], coverWord: '防火牆',
    numbers: { ...DEFAULT_NUMBERS, decayBase: 0, rankDamage: { minion: 1, elite: 1, boss: 1 } },
    attrAs: { body: 'resolve' }, guardStat: 'net_guard', decayStat: 'net_load_decay', leave: { out: 'jacked_out', outcome: 'jack_out' },
    entry: { stat: 'deck_grade', lack: '沒有甲板' },
  },
}

/** 一種傷害怎麼算（COMBAT_SYSTEM 第 5 節的表）。 */
export interface DamageTypeRule {
  id: DamageType
  name: string
  /** 打哪一條 */
  track: 'hp' | 'load'
  /** 護甲算幾成：1 照扣、0.5 無視一半、0 不看 */
  armor: number
  /** 對沒有橋的目標無效 */
  needsBridge?: boolean
  /** 對帶著這個標籤的目標傷害乘多少（電磁對 machine ×2） */
  vs?: Record<string, number>
  /** 命中而且有傷害時給的狀態（熱能的燃燒、電磁的失效）：狀態的 id 與幾個回合 */
  onHit?: Array<{ status: string; turns: number }>
  /** 每次命中沉溺加多少（快感）。戰鬥結束時寫回角色 */
  sink?: number
  /** 這一種傷害的攻擊，傷害骰多幾顆（負的是少）：電磁與熱能的武器少一顆（COMBAT_SYSTEM 第 4 節）。最少還是擲一顆 */
  dice?: number
}

export const DEFAULT_DAMAGE_TYPES: Record<DamageType, DamageTypeRule> = {
  physical: { id: 'physical', name: '物理', track: 'hp', armor: 1 },
  thermal: { id: 'thermal', name: '熱能', track: 'hp', armor: 0.5, onHit: [{ status: 'burning', turns: 2 }], dice: -1 },
  em: { id: 'em', name: '電磁', track: 'hp', armor: 0, vs: { machine: 2 }, onHit: [{ status: 'jammed', turns: 1 }], dice: -1 },
  neural: { id: 'neural', name: '神經', track: 'load', armor: 0, needsBridge: true },
  pleasure: { id: 'pleasure', name: '快感', track: 'load', armor: 0, needsBridge: true, sink: 1 },
}

/**
 * 重創的四個部位（COMBAT_SYSTEM 第 6 節）。id 是戰鬥共用的語彙：瞄準過的射擊由攻擊者指定部位（AttackOpts.part、wound 掛點的 part），
 * 每個部位輕重兩級的效果由註冊 wound 掛點的功能做。
 */
export const WOUND_PARTS = [
  { id: 'limb', name: '肢體' },
  { id: 'head', name: '頭' },
  { id: 'torso', name: '軀幹' },
  { id: 'bridge', name: '橋' },
] as const

/**
 * 核心認得的幾個單位標籤（被動效果 { unit_tag } 給；dev/adr/0019 實作補記 M4-core-gaps）。功能不在核心裡 import 彼此，約定寫在這裡：
 *   ignore_wound_penalty   重傷（生命低於一半）的檢定 −2 對他不算（痛覺編輯器）
 *   implant_hardened       他的義體不會被特殊效果打壞（run.implantStatus 的 off 一律不挑）；寫成 implant_hardened:<種類> 只保護那一種義體（皮下裝甲）
 *   afterglow_double       每層餘韻的正面效果加倍（沉溺 80～99、渴求）：內海的檢定 +1、兩個戰場的「造成的感載 +10%」；現實的檢定 −1 是負面的，不加倍
 *   afterglow_none         每層餘韻的正面效果一律是 0（冰后的反面；優先於 afterglow_double），負的照算（core/rules/tags.ts 的 AFTERGLOW_NONE；run.afterglowPer 讀）
 *   sink_resist            沉溺每次上升 −1、最少 1（調校的 sink_resist）：戰鬥裡 run.gainSink 與戰後的昏倒 +2、角色的 sink 效果（往上加的那一邊）讀它；
 *                          下限（sink_floor）把沉溺抬上去不算「上升」，不受它影響。和衍生數值 sink_gain（特質）相加（sinkStepOf）
 */
export const IGNORE_WOUND_PENALTY = 'ignore_wound_penalty'
export const IMPLANT_HARDENED = 'implant_hardened'
export const AFTERGLOW_DOUBLE = 'afterglow_double'
export const SINK_RESIST = 'sink_resist'

/**
 * 熔斷器的三種標籤（M4-followups-2 第 3 項；CYBERSPACE 6「精神污染」、CYBERWARE 7.1、7.5 節）。每一座橋出廠都有熔斷器（大潮崩之後的規定）；
 * 下面三個是「熔斷器和一般的不一樣」的橋，被動效果 { unit_tag } 給（橋的設計圖 effects 寫）：
 *   breaker_first   機械式熔斷器（織女 初鳴）：每場戰鬥第一次過載不疊餘韻（感載照樣歸零、照樣失去回合或閃斷；這一次也不會因為餘韻疊滿而昏過去）
 *   breaker_crude   黑市重接的熔斷器（野戰・無鎖）：每次過載（疊餘韻的那一種）有 BREAKER_CRUDE_CHANCE 的機會多疊 1 層（疊到承受層數為止，不會因此昏過去）
 *   no_breaker      沒有熔斷器（聖堂自製、赤線系列）：戰鬥裡沒有特別的規則；掃橋時掃不過閘門（features/security 的 scan.person 的 breaker: false，只剩掉頭）。
 *                   「拔掉的人只是讓自己能被殺」：引擎裡沒有死亡，這一半沒有做
 */
export const BREAKER_FIRST = 'breaker_first'
export const BREAKER_CRUDE = 'breaker_crude'
export const NO_BREAKER = 'no_breaker'
/** 黑市熔斷器每次過載多疊一層的機會（CYBERWARE 7.5 節：一成）。 */
export const BREAKER_CRUDE_CHANCE = 0.1

/**
 * 「斷藥」狀態的 id 約定（程式「斷藥」、腳本「斷藥」；ITEMS 11.5 節；M4-core-gaps 第 5 項）：資料（battle_status）定義它的名字、說明與持續幾回合（兩回合；III 三回合）。
 * 帶著它的單位：run.vent 排不掉感載（除錯、回復都沒有效果）；義體功能讀它——藥泵（cyber_pump）與標了 jammable 的行動（冷卻迴路）這段時間不能用。
 * 規則表沒有這個狀態時，給這個狀態的效果會丟「查不到狀態」，不會悄悄沒事。
 */
export const PUMP_JAM = 'pump_jam'

/**
 * 連射的標籤（M7-DD3；M7-engine-D GD3）：武器有彈匣、這一擊花 2 格以上（連射、掃射）時，run.attack 與 run.attackOverlay 在 attack.before 之前
 * 替這一擊的 opts.tags 加上它（不重複）；技能的 free_mag（花掉的格數照算、不扣彈匣）由 abilities 自己帶。
 * 零件的「後座力」寫成被動效果 { mod: 'hit', amount: N, tags: ['burst'] }，只在這一擊算。
 */
export const BURST_TAG = 'burst'

/**
 * 檢定的標籤 → 抵抗標籤（M4-followups-2 第 6 項；CORE_RULES 4.3 節「兩種抵抗」；dev/adr/0061 第三節）。沉溺的分段、調校、藥給的是被動效果
 * { check: { tags: ['resist_lure'] } } 這類抵抗標籤的加減，由「被打的人」擲檢定（豁免）或「打的人」對他的防守值擲檢定時算：
 *   被打的人自己擲（狀態的豁免 run.statusSave）：控制類（kind: control）的狀態帶 resist_control；save.tags 寫了這張表的鍵就帶對應的抵抗標籤（persuade、tease → resist_lure）。
 *   對他的防守值擲（效果 check 的 vs: will、firewall；features/combat）：檢定的標籤對到這張表，他身上對應標籤的檢定加減就加進他的防守值
 *   （抵抗 −2 就是防守 −2，對他的 DC 低 2）。只有單位有對到角色（主角、夥伴、名冊上的人）才有被動效果可讀。
 *   hack:control 是快駭的控制類，persuade 是勸降，tease 是誘惑攻擊（M7-tuning-core 從 features/combat 搬回；冰后的「抵抗誘惑」）。
 * 和戰鬥修正 resist（抵抗修正：別人對他擲帶 other 的檢定時，加在 DC 上；技能與狀態寫）是兩件事。
 * 契約指令的抗拒帶 resist_contract，不在這裡（使用者 2026-11-25：沉溺的 −2 不套在契約指令上）。
 */
export const RESIST_TAGS: Readonly<Record<string, string>> = { 'hack:control': RESIST_CONTROL, persuade: RESIST_LURE, [TEASE_TAG]: RESIST_LURE }

/**
 * 沉溺每一次上升的加減（衍生數值；CHARACTER 5.2 節「沉溺每次上升的量 −1（最少 1）」與缺陷的 +1；M7-perk-stats）：features/character 定義（−5～5，基礎 0），
 * 特質、義體、藥用 { stat: 'sink_gain', amount } 給。核心讀它的地方和 sink_resist 一樣（sinkStepOf）。
 */
export const SINK_GAIN_STAT = 'sink_gain'

/**
 * 沉溺這一次要上升 amount 點：step 是加減（sinkStepOf 算的；舊的寫法傳布林值＝帶著 sink_resist 時 −1）。上升的量最少 1（amount 本來不到 1 的不變）。
 */
export const sinkRise = (amount: number, step: number | boolean): number => {
  const d = typeof step === 'boolean' ? (step ? -1 : 0) : step
  return amount > 0 && d !== 0 ? Math.max(1, amount + d) : amount
}

/**
 * 這個人沉溺每一次上升的加減：帶著 sink_resist 標籤 −1，加上衍生數值 sink_gain（有人定義時；actor 不在狀態裡就不讀）。
 * tags 是他的單位標籤（戰鬥裡的單位）或被動效果的 unit_tag（戰鬥外）。
 */
export function sinkStepOf(stats: Pick<StatRegistry, 'hasStat' | 'stat'>, state: GameState | undefined, actor: string | undefined, tags: readonly string[]): number {
  const resist = tags.includes(SINK_RESIST) ? -1 : 0
  if (!state || !actor || !Object.hasOwn(state.actors, actor) || !stats.hasStat(SINK_GAIN_STAT)) return resist
  const v = stats.stat(state, actor, SINK_GAIN_STAT)
  return resist + (Number.isFinite(v) ? v : 0)
}

/**
 * 過載的紀錄（M7-skill-mech-a K10，dev/adr/0058 第四節）：BattleUnit.uses 的兩個鍵，run.overload 一開頭寫——這一場過載了幾次、最後一次是第幾回合。
 * 「這一場過載過」「這一回合過載過」照它判斷（技能的 needs.overloaded、when.other_overloaded；攻擊回報 AttackResult.overloaded 比前後的次數）
 */
export const OVERLOADS = 'overloads'
/** out.before 的 out.as 收得下的退出方式（M7-skill-mech-a K7）：倒下或昏過去改成拔線（還不准睡） */
export const OUT_AS_ALLOWED = ['jacked_out'] as const
export const OVERLOAD_ROUND = 'overload_round'

/** 這個人這一場（battle）或這一回合（round）過載過嗎。 */
export function overloadedIn(u: Pick<BattleUnit, 'uses'>, round: number, span: 'round' | 'battle'): boolean {
  return span === 'battle' ? (u.uses[OVERLOADS] ?? 0) > 0 : u.uses[OVERLOAD_ROUND] === round
}

/** 修正的種類：狀態、技能、義體用這些鍵加減戰鬥裡的數字。 */
export const MOD_KINDS = [
  /** 自己攻擊的命中 */ 'hit',
  /** 別人打他時攻擊者的命中（標記 +2） */ 'hit_against',
  /** 迴避 */ 'evade',
  /** 傷害骰的顆數 */ 'dice',
  /** 固定的傷害 */ 'damage',
  /** 穿甲 */ 'pierce',
  /** 護甲 */ 'armor',
  /** 要害的門檻（負的是更容易） */ 'crit_margin',
  /** 豁免與戰鬥裡的檢定 */ 'save',
  /** 先攻 */ 'initiative',
  /** 每回合回復的行動點（來源是義體、藥、裝備、構裝的正值合計全身最多 +1：TEMPO_SOURCES） */ 'ap_regen',
  /** 每回合回復的 RAM（夾法同 ap_regen：dev/adr/0019 P13） */ 'ram_regen',
  /** 自己造成的感載（百分比） */ 'load_dealt_pct',
  /** 自己受到的感載（百分比；同步檔位的 ×0.5 是 −50） */ 'load_taken_pct',
  /**
   * 自己造成的生命傷害（百分比；問的是做傷害的人，other 是被打的人）。run.damage 扣完護甲與倍率之後乘，合計夾在 numbers.hpPct（M7-DD3；AUDIT-dd2 DD3）。
   * 強化「下一擊 +50%」寫成 { hp_dealt_pct: 50 } 加 until: next_attack
   */ 'hp_dealt_pct',
  /**
   * 自己受到的生命傷害（百分比；問的是被打的人，other 是做傷害的人）。做的人那一邊乘完、機體沒有吃下時再乘，合計夾在 numbers.hpPct。
   * 格擋「被命中一次 −50%」寫成 { hp_taken_pct: -50 } 加 until: next_hit_taken
   */ 'hp_taken_pct',
  /** 感載每回合的自然消退 */ 'decay',
  /** 換位花的行動點（負的是減免） */ 'move_ap',
  /**
   * 任何一個行動花的行動點（負的是減免；最少 0）。問的時候 tags 是 [行動的 id, 'group:<圈>', 行動自己宣告的標籤…]
   * （核心定的標籤：weapon_attack，用手上那一把武器攻擊一次），目標是自己以外的人時再多一個 'other'（替別人用道具）；
   * weapon 是手上那一把，base 是行動自己算的行動點。技能的「退還或減免行動點」（SKILLS 1.8 節）掛在這裡；
   * 「每回合第一次才便宜」的次數在 action.done 掛點記
   */ 'action_ap',
  /**
   * 行動花的 RAM 加減（負的是減免）：只在這個行動本來就花 RAM 的時候算，最少 1（花 0 點的行動不會因此多花）。
   * 問的時候帶的標籤與 action_ap 一樣（dev/adr/0015 第二節）
   */ 'action_ram',
  /** 自己造成的回復多幾點（做的人的修正；問的時候 other 是被回復的人，tags 是 run.heal 帶的標籤：道具是 ['item', …物品的標籤]）。不帶「誰做的」的回復不吃這個 */ 'heal_dealt',
  /** 自己造成的排感載多幾點（同 heal_dealt） */ 'vent_dealt',
  /** 敵人 AI 挑目標時，這個人（候選）的權重加減幾個百分點：問的是候選人，other 是正在挑的 AI。−100 就是不挑他；候選全部都是 0 時當成沒有這個修正（dev/adr/0015 第二節） */ 'ai_target_pct',
  /** 大於 0 的人攻擊時不吃黑暗（和 night_vision 標籤並存） */ 'see_dark',
  /** 目標的防火牆加減（快駭與內海的檢定對它）；問的是被擲檢定的那一方 */ 'firewall',
  /** 重創的級數加減（−1：重的改成輕的）；features/combat 擲部位時問 */ 'wound_grade',
  /**
   * 操作者放出一台和人重疊的東西時，那一台的耐久（現在與上限）、護甲、迴避加減幾點（run.addOverlay 問；問的是操作者，標籤是 [種類]）。
   * 沒有操作者的不問（dev/adr/0015 第三節）
   */ 'overlay_hp', 'overlay_armor', 'overlay_evade',
  /** 同時連得住幾台和人重疊的東西，加減幾台（features/summons 問放出的上限；問的是操作者，標籤是 [種類]，支援型多一個 support） */ 'overlay_cap',
  /** 自己放的一台被擊落時，操作者受的感載（基本 5 點）加減幾點，最少 0（features/summons 問；問的是操作者，標籤是 [種類]） */ 'overlay_backlash',
  /**
   * 機體每吃一下傷害、回灌到本人身上的感載加減幾點（每一下；照比例算出來是 0 的那一下不加；加完最少 0）。
   * 核心的機體結算問（問的是本人，標籤是 [傷害類型]；dev/adr/0028 第四節）：技能「回灌緩衝」的內海欄（構裝體每次 −2）
   */ 'hull_backlash',
  /**
   * 站在這一格的人吃到的遮蔽多（負的是少）幾級，最高到掩體、最低暴露（問的是站在那一格的人，run.coverOf 問；堡壘姿態：後面那一格高一級，
   * 寫成 { kind: 'cover_level', value: 1, who: 'behind' }）。多出來的級數是加上去的、不是那一格的遮蔽本身：打不破（遮蔽的耐久只看那一格自己的），
   * 修正一消失（姿態關了、換了位）就沒了；迴避、暴露（監視）、AI 挑目標看的是加過的（技能的 in_cover、other_exposed 條件還看那一格本身的，見 dev/adr/0015 補記）
   */ 'cover_level',
  /**
   * 內海的六種（dev/adr/0018 第一節）：核心只認得名字（狀態、技能的資料寫得進來），用到的是 features/netcombat 與 features/netrun。
   * admin_uses：每回合管理行動的次數加減幾次（問的是做管理行動的人）
   */ 'admin_uses',
  /** 回填多回幾點 RAM（問的是回填的人；負的是少） */ 'refill',
  /** 戰鬥每回合加的追蹤度加減幾點（問的是開戰的那一方的人；netcombat 每回合問一次） */ 'trace_round',
  /** 每次管理行動加的追蹤度加減幾點（問的是做管理行動的人） */ 'trace_admin',
  /** 每次快駭（帶 hack 標籤的行動）加的追蹤度加減幾點（問的是做快駭的人，標籤是行動的標籤；算出來最少 0；features/hack 問；M7-skill-keys K13 靜默） */ 'trace_hack',
  /** 同步檔位的上限加減幾級（問的是換檔的人；和 rules/sync.ts 的 syncCapOf 算出來的上限相加，最高到全檔） */ 'sync_cap',
  /** 每回合可以換檔幾次的加減（基本 1 次；問的是換檔的人） */ 'sync_shifts',
  /**
   * 命中的優勢與劣勢（M7-skill-mech-a K4，dev/adr/0058 第二節）：問的是攻擊的人（other 是被打的人）。和 hit_adv_against、AttackOpts.adv 加起來，
   * 正的擲兩次 d20 取高、負的取低、0 照常（只看正負，不看大小）
   */ 'hit_adv',
  /** 別人打他時的優勢與劣勢（問的是被打的人，other 是攻擊的人）：看錯人囉的鏡像寫 −1（對方取低） */ 'hit_adv_against',
  /**
   * 抵抗修正（M7-skill-mech-a K9；CORE_RULES 4.3 節「兩種抵抗」）：別人對他擲帶 other 的檢定（run.save 的 other：釘住、勸降、快駭、誘惑）時，DC 加幾點
   * （問的是 other，other 是擲骰的人，標籤是這次檢定的標籤）。我很清醒：抵抗勸降與釘住 +1 寫成 { resist: 1, tags_any: [persuade, pin] }。
   * 他自己擲的豁免不算（那是 save）。和抵抗標籤 resist_*（被動效果 { check: { tags } }；RESIST_TAGS）不是同一件事
   */ 'resist',
  /**
   * 自己造的遮蔽受到的傷害（百分比；M7-skill-mech-a K2，值機的「你造的牆受到的傷害減半」寫 −50）：run.hurtCover 問造那一格的人（BattleCover.by；
   * 他還在場上才問），other 是打牆的人。乘完四捨五入，最少 0
   */ 'cover_taken_pct',
  /** 大於 0 的人這一場戰敗時不會被扣線（M7-skill-mech-a K6，備份；features/netcombat 在結算扣線時問，問的是我方每一個人） */ 'no_tether',
  /**
   * 被打的人受到的攻擊傷害固定多幾點（0km-W1 G6-f；合唱的「受到的傷害 +1」）：run.attack 擲完傷害骰、加上攻擊的人的 damage 之後再加（問的是被打的人，other 是攻擊的人，
   * 標籤同這一擊的，加上 type:<傷害類型>）。只算攻擊（效果直接打的傷害不算），和 damage 一樣在扣護甲之前
   */ 'damage_taken',
  /**
   * 別人打他時要害的門檻加減（0km-W1 G6-f；負的是更容易被打出要害）：問的是被打的人，other 是攻擊的人，標籤同這一擊的（近戰的一擊帶 melee）。
   * 和攻擊的人的 crit_margin 相加
   */ 'crit_margin_against',
] as const
export type ModKind = (typeof MOD_KINDS)[number]

/**
 * 狀態什麼時候結束的幾種寫法（資料用）。next_overload：帶著它的人下一次過載的時候，沒有過載就到整場結束。
 * next_attack：帶著它的人自己的下一次攻擊結算完（命中與否都算）。next_hit_taken（M7-DD3）：帶著它的人下一次受了傷
 * （run.damage 實際扣到他的生命或感載；被機體吃下、被護甲擋光、持續傷害不算）之後。next_attacked（M7-skill-mech-a K3）：帶著它的人下一次被敵人攻擊
 * （擲過命中、結算完，命中與否都算；被護衛改打時算原本被瞄準的人）之後。「下一次」沒有發生就留到整場結束。
 */
/**
 * 暫時的升降（run.shiftCover、效果 cover 的 until）照給的人的回合拿掉的兩種（M7-tuning-core MA17；dev/adr/0061 第六節）：
 * own_turn_start 到他的下一個回合開始、own_turn_end 到他的回合結束（在他自己的回合裡給的，這個回合的結束不算）。原本 abilities 的 cover_temp
 */
export const SHIFT_OWN_TURNS = ['own_turn_start', 'own_turn_end'] as const
export type ShiftOwnTurn = (typeof SHIFT_OWN_TURNS)[number]

/**
 * next_hit（0km-W1 G6-b）：帶著它的人下一次被攻擊命中之後就結束，傷害被防護擋到 0、被機體吃下也算（next_hit_taken 要真的扣到才算）；
 * 被擋下（negate）、沒打中的不算。「把一次的感載降到 0」這種狀態寫它，才不會因為那一下是 0 而一直留著
 */
export const STATUS_UNTILS = ['own_turn_end', 'own_turn_start', 'source_turn_start', 'source_turn_end', 'battle_end', 'next_overload', 'next_attack', 'next_hit_taken', 'next_attacked', 'next_hit'] as const
export type StatusUntil = (typeof STATUS_UNTILS)[number]

/** 一個戰鬥中的狀態（壓制、暈眩、流血、標記、失去回合……）：資料驅動，核心照這幾個欄位算。 */
export interface BattleStatusRule {
  id: string
  name: string
  desc: string
  /** 帶著的時候的加減，鍵是修正的種類 */
  mods?: Partial<Record<ModKind, number>>
  /** 不能換位（壓制） */
  noMove?: boolean
  /** 釘在那一格（M7-skill-keys K13，傀儡的定住）：他不補位（他那一排的補位跳過），隊友也不能和他交換位置（換位、推拉都擋） */
  holdSlot?: boolean
  /** 失去回合：輪到他時直接跳過，並拿掉這個狀態（過載、癱瘓） */
  loseTurn?: boolean
  /** 帶著它的人，回合開始時這幾池不回復（池的 id：ram；ap 是行動點）。閃斷用它：RAM 斷了，到他的回合結束前不回 */
  noRegen?: string[]
  /** 每個自己的回合開始時：行動點加減、生命加減（流血 −2）、擲幾顆骰扣生命（燃燒 1d6）、感載加減 */
  turnStart?: { ap?: number; hp?: number; hpDice?: number; load?: number }
  /** turnStart 只發生一次，發生完就拿掉（暈眩：下回合行動點 −2） */
  once?: boolean
  /** 預設什麼時候結束、幾個回合 */
  until: StatusUntil
  turns: number
  /** 種類：control（控制：首領有控制保護）、debuff、buff、wound（重創的輕的那一級）、mark */
  kind: BattleStatusKind
  /** 什麼可以解掉它（first_aid 止血；cleanse 一律可以） */
  cleansedBy?: string[]
  /** 最多疊幾層（M7-DD1）：沒寫是 1，就是「再得一次只重算時間」。1～STATUS_STACKS_MAX */
  stacksMax?: number
  /** mods 與 turnStart 照層數乘（M7-DD1）：沒寫時 stacksMax 大於 1 就乘（stackMult） */
  perStack?: boolean
  /** 疊滿時換成這個狀態（M7-DD1；恍惚疊滿換成失去回合）：拿掉自己、給它一層。只有 stacksMax 2 以上才有 */
  onMax?: string
  /** 自然到期時做的效果（M7-DD1；run.expireStatus）：做的人是給的人（不在了就是帶著的人），目標是帶著的人 */
  onEnd?: Record<string, unknown>[]
  /** 相反的狀態（M7-DD1；格擋↔易傷）：給上時先一層抵一層，抵完還有剩的才給上去。兩邊寫一邊就夠 */
  opposite?: string
  /** 這個狀態預設的豁免（M7-DD1）：效果 status 沒寫 save 時用它；寫 save: false 就不擲 */
  save?: StatusSave
  /** 給條件讀的記號（M7-DD1）：選擇子寫 tag:<字>（STATUS_TAG_PREFIX），免疫寫 immune:tag:<字> */
  tags?: string[]
  /** 帶著的人每個自己的回合開始時做的效果（M7-DD2）：做的人是給的人（不在了就是帶著的人），目標是帶著的人 */
  onTurnStart?: Record<string, unknown>[]
  /** 帶著的人被敵人攻擊、擲命中之前做的效果（M7-DD2）：做的人是帶著的人，attacker 是打他的人 */
  onAttacked?: Record<string, unknown>[]
  /** 帶著的人被敵人打到、生命或感載真的扣了之後做的效果（M7-DD2）：做的人是帶著的人，attacker 是打他的人 */
  onHitTaken?: Record<string, unknown>[]
  /**
   * 帶著的人被敵人攻擊、那一擊沒打中之後做的效果（M7-skill-mech-a K3，看錯人囉的「沒打中就立刻反擊」）：結算完（attack.after 之後）才做；
   * 做的人是帶著的人，attacker 是打他的人。沒發生的一擊（aborted）、被護衛改打的那一擊（他沒有被打）不算
   */
  onMissed?: Record<string, unknown>[]
  /**
   * 改打（M7-skill-mech-a K5，傀儡）：帶著的人下一次單點攻擊（不是範圍、不是反應）改打這一筆的 aim（BattleStatus.aim；效果 status 的 aim 給），
   * 可以是他自己的隊友；aim 不在場上就照原本的打。改打之後拿掉一層。通常配 until: next_attack
   */
  hijack?: boolean
  /**
   * 每一層觸發幾次（on_turn_start、on_attacked、on_hit_taken 任何一個發動都算一次）就用掉一層（M7-DD2）；1～STATUS_CHARGES_MAX。
   * 護衛（guard）替人擋下一擊也算一次（M7-DD7）
   */
  charges?: number
  /**
   * 護衛（M7-DD7，dev/adr/0055）：帶著的人被敵人單點攻擊時，這一擊改打給這個狀態的人（BattleStatus.by；要在場、同一方、不是攻擊的人）。
   * 範圍攻擊（標籤 area）不轉；轉過一次就不再轉（不連鎖）。寫了 charges 的，每擋一次算一次
   */
  guard?: boolean
  /** 嘲諷（M7-DD7）：敵方單點指定的行動打得到帶著的人時，只能選帶嘲諷的人（其餘的敵方目標灰掉）；AI 也一樣 */
  taunt?: boolean
  /** 潛行（M7-DD7）：敵方不能單點指定他（玩家的選單、AI、自動的東西都一樣）；範圍、who: foes、照格子打的照樣打得到 */
  stealth?: boolean
  /**
   * 做了什麼就結束（M7-DD7）：attack（STATUS_BREAK_ATTACK）是他自己打出任何一擊（行動、反應、監視都算；結算完才拿掉），
   * 其餘的字是行動的標籤（actionTags：行動 id、group:<圈>、行動的 tags），他做完一個帶著那個標籤的行動就結束。
   * 只看那一刻之前就帶著的；結束算自然到期（做 on_end）。潛行沒寫時是 [attack]；寫 [] 就是做什麼都不結束
   */
  breaksOn?: string[]
  /**
   * 帶著的人不能做的行動（0km-W1 G6-c）：行動的標籤（actionTags：行動 id、group:<圈>、行動的 tags）對到其中一個就灰掉，原因寫狀態的名字。
   * 玩家的選單、battleAct、AI、performAction 都擋（registry.ts 的 noTagsBlock）
   */
  noTags?: string[]
  /** 帶著的人不能單點指定給他這個狀態的人（BattleStatus.by；0km-W1 G6-j，迴圈攝影機）：targeting.ts 的 targetBlocks 擋，選單、picks、AI 都一樣 */
  cannotTargetSource?: boolean
  /**
   * mods 的某幾種只在問的標籤對上其中一個時才算（0km-W1 G6-g）：例 { load_taken_pct: ['type:pleasure'] } 是「受到的快感傷害」才 −50%。
   * 傷害類型的標籤是 type:<id>（防護、load_taken_pct、hp_taken_pct、hp_dealt_pct、load_dealt_pct、damage、damage_taken 都帶）
   */
  modTags?: Partial<Record<ModKind, string[]>>
}

/** 狀態的 tags 裡這個字（0km-W1 G6-i，單一目標看穿）：帶著這種狀態的人，他的細節對另一方攤開（shown.ts；探針、掃描器） */
export const STATUS_REVEALED_TAG = 'revealed'

/** 狀態的豁免（M7-DD1）：帶著的人擲 1d20 ＋ 屬性 ＋ 基本功 對 dc，過了就沒有上身。tags 是這次檢定的標籤（控制類自動帶 resist_control）。 */
export interface StatusSave {
  attr: AttrId
  skill?: string
  dc: number
  tags?: string[]
}

/** 回合開始時的發作（BattleStatusRule.turnStart；也是 BattleStatus.turnStart 這一筆自己的強度）。 */
export type StatusTurnStart = NonNullable<BattleStatusRule['turnStart']>

/** 一個狀態最多疊幾層的上限（battle_status.stacks_max 收 1～這個數）。 */
export const STATUS_STACKS_MAX = 9
/** 狀態的 tags 當選擇子時的前綴（M7-DD1）：`tag:move`。和五種 kind、推導的 dot 分開寫，種類寫錯了載入時擋得到 */
export const STATUS_TAG_PREFIX = 'tag:'
/** 免疫的單位標籤前綴（M7-DD1）：immune:<狀態 id> 或 immune:<選擇子>（control、dot、tag:move……）。敵人特徵的 tags、被動效果的 { unit_tag } 給 */
export const IMMUNE_PREFIX = 'immune:'
/** 狀態的 tags 的一個字：小寫英文開頭，小寫英文、數字、底線，最多 40 個字 */
const STATUS_TAG_RE = /^[a-z][a-z0-9_]{0,39}$/
/** 狀態效果（on_end；DD2 的 on_turn_start 等也用）一層套一層最多幾層：超過的不做（防止互相觸發停不下來） */
export const STATUS_EFFECT_DEPTH = 4
/** 每一層最多觸發幾次（battle_status.charges 收 1～這個數；M7-DD2）。 */
export const STATUS_CHARGES_MAX = 9
/** 「用一次就掉」的時機（M7-DD2，GDD1-4 (b)）：until 是這幾種的狀態，層數是次數，per_stack 沒寫時不照層數乘。 */
export const STATUS_UNTILS_ONCE = ['next_attack', 'next_hit_taken', 'next_overload', 'next_attacked', 'next_hit'] as const
/** 狀態會在哪幾個時候觸發（M7-DD2）：回合開始、被攻擊（擲命中之前）、被打到之後。資料的鍵是 on_<這個字>。 */
export const STATUS_TRIGGERS = ['turn_start', 'attacked', 'hit_taken', 'missed'] as const
export type StatusTriggerOn = (typeof STATUS_TRIGGERS)[number]
/** breaks_on 的特別字（M7-DD7）：他自己打出任何一擊（run.attack、run.attackOverlay、改打掛著的東西；結算完）。其餘的字是行動的標籤 */
export const STATUS_BREAK_ATTACK = 'attack'
/** 目標規則的三個旗標（M7-DD7）：護衛、嘲諷、潛行。代幣的 flags 照這個順序列 */
export const STATUS_FLAGS = ['guard', 'taunt', 'stealth'] as const
export type StatusFlag = (typeof STATUS_FLAGS)[number]

/** 這個狀態帶著哪幾個目標規則的旗標（照 STATUS_FLAGS 的順序；沒有是空的）。 */
export function statusFlags(rule: Pick<BattleStatusRule, StatusFlag> | undefined): StatusFlag[] {
  return rule ? STATUS_FLAGS.filter((f) => rule[f] === true) : []
}

/** 這個狀態在這個時候要做的效果（沒有是 undefined）。 */
export function statusTriggerList(rule: Pick<BattleStatusRule, 'onTurnStart' | 'onAttacked' | 'onHitTaken' | 'onMissed'>, on: StatusTriggerOn): Record<string, unknown>[] | undefined {
  const list = on === 'turn_start' ? rule.onTurnStart : on === 'attacked' ? rule.onAttacked : on === 'missed' ? rule.onMissed : rule.onHitTaken
  return list?.length ? list : undefined
}

/** 這一筆疊了幾層（沒寫是 1）。 */
export function stacksOf(s: Pick<BattleStatus, 'stacks'>): number {
  return s.stacks ?? 1
}

/**
 * 這個狀態的 mods 與 turnStart 照不照層數乘：perStack 沒寫時 stacksMax 大於 1 就乘，
 * 但 until 是用一次就掉的（STATUS_UNTILS_ONCE：格擋、蓄勢這類，層數是次數）不乘（M7-DD2，GDD1-4 (b)）。
 */
export function perStackOf(rule: Pick<BattleStatusRule, 'perStack' | 'stacksMax'> & { until?: StatusUntil }): boolean {
  if (rule.perStack !== undefined) return rule.perStack
  return (rule.stacksMax ?? 1) > 1 && !(STATUS_UNTILS_ONCE as readonly string[]).includes(rule.until ?? '')
}

/** 這一筆的強度乘幾倍：照層數乘的狀態是層數，其餘是 1。 */
export function stackMult(rule: (Pick<BattleStatusRule, 'perStack' | 'stacksMax'> & { until?: StatusUntil }) | undefined, s: Pick<BattleStatus, 'stacks'>): number {
  return rule && perStackOf(rule) ? stacksOf(s) : 1
}

/** 這一筆實際的回合開始發作（還沒乘層數）：這一筆自己的 turnStart 逐鍵蓋掉資料的。兩邊都沒有是 undefined。 */
export function statusTurnStart(rule: Pick<BattleStatusRule, 'turnStart'> | undefined, s?: Pick<BattleStatus, 'turnStart'>): StatusTurnStart | undefined {
  const own = s?.turnStart
  if (!own) return rule?.turnStart
  return { ...(rule?.turnStart ?? {}), ...own }
}

/** 戰鬥狀態的五種 kind（資料 battle_status.kind 只能寫這幾個）。 */
export const BATTLE_STATUS_KINDS = ['control', 'debuff', 'buff', 'wound', 'mark'] as const
export type BattleStatusKind = (typeof BATTLE_STATUS_KINDS)[number]

/**
 * 推導的種類（M7-DD5）：不寫在資料裡，照狀態的欄位推。dot（持續傷害）：回合開始時扣生命（turn_start.hp 小於 0）、
 * 擲骰扣生命（turn_start.hp_dice 大於 0）或加感載（turn_start.load 大於 0）的狀態——流血、燃燒；身上那一筆帶著每回合感載（dose）的
 * 也算（感載的持續傷害 load_dot；M7-DD4，statusIs）。
 */
export const STATUS_DERIVED_KINDS = ['dot'] as const

/**
 * 狀態的選擇子（M7-DD5）：條件與效果挑「某一類」狀態用（技能的 needs.status_kind、修正的 when.other_status_kind、效果 unstatus 的 kinds）。
 * 五種 kind 加上推導的種類；M7-DD1 起另外收 `tag:<字>`（battle_status.tags 裡有那個字的狀態；statusMatches、statusSelectorProblem）。
 */
export const STATUS_SELECTORS = [...BATTLE_STATUS_KINDS, ...STATUS_DERIVED_KINDS] as const
export type StatusSelector = (typeof STATUS_SELECTORS)[number]

/** 選擇子的中文名（灰掉的原因、畫面用）。tag:<字> 沒有中文名，畫面照字顯示。 */
export const STATUS_KIND_NAMES: Record<StatusSelector, string> = { control: '控制', debuff: '減益', buff: '增益', wound: '傷勢', mark: '標記', dot: '持續傷害' }

/** 選擇子給人看的名字：種類用 STATUS_KIND_NAMES；tag:<字> 是那個字（tags 沒有中文名；M7-DD1）。 */
export function statusSelectorName(sel: string): string {
  return STATUS_KIND_NAMES[sel as StatusSelector] ?? (sel.startsWith(STATUS_TAG_PREFIX) ? sel.slice(STATUS_TAG_PREFIX.length) : sel)
}

/**
 * 「要帶著……」那一句的受詞（M7-DD2，GDD1-7 (c)）：種類寫「任何一種控制或減益類的狀態」；記號 tag:<字> 列出帶著那個記號的狀態名
 * （資料裡照順序，「恍惚或恐懼」），沒有任何狀態帶那個記號時寫「帶 <字> 記號的狀態」。兩種都有時用「或」接起來。
 */
export function statusSelectorPhrase(content: ContentRegistry, sels: readonly string[]): string {
  const kinds = sels.filter((x) => !x.startsWith(STATUS_TAG_PREFIX))
  const parts = kinds.length ? [`任何一種${kinds.map(statusSelectorName).join('或')}類的狀態`] : []
  const names: string[] = []
  for (const sel of sels) {
    if (!sel.startsWith(STATUS_TAG_PREFIX)) continue
    const tag = sel.slice(STATUS_TAG_PREFIX.length)
    const found = content.list<BattleStatusEntry>('battle_status').filter((e) => e.tags?.includes(tag)).map((e) => e.name)
    for (const n of found.length ? found : [`帶 ${tag} 記號的狀態`]) if (!names.includes(n)) names.push(n)
  }
  return [...parts, ...names].join('或')
}

/** 這個狀態算不算這一類：kind 就是它、推導的種類成立，或選擇子是 tag:<字> 而 tags 裡有那個字（M7-DD1）。 */
export function statusMatches(rule: Pick<BattleStatusRule, 'kind' | 'turnStart'> & { tags?: readonly string[] }, sel: string): boolean {
  if (rule.kind === sel) return true
  if (sel === 'dot') {
    const t = rule.turnStart
    return !!t && ((t.hp ?? 0) < 0 || (t.hpDice ?? 0) > 0 || (t.load ?? 0) > 0)
  }
  if (sel.startsWith(STATUS_TAG_PREFIX)) return !!rule.tags?.includes(sel.slice(STATUS_TAG_PREFIX.length))
  return false
}

/**
 * 身上這一筆算不算這一類：和 statusMatches 一樣，只是 dot 看這一筆實際的回合開始發作（效果 status 的 turn_start 蓋過的；M7-DD1），
 * 帶著自己的每回合感載（dose：快駭的持續型；M7-DD4）的也算 dot。
 */
export function statusIs(rule: BattleStatusRule, s: Pick<BattleStatus, 'turnStart' | 'dose'>, sel: string): boolean {
  if (sel === 'dot' && s.dose) return true
  return statusMatches(s.turnStart ? { ...rule, turnStart: statusTurnStart(rule, s) } : rule, sel)
}

/**
 * 選擇子寫得對不對：對就回傳 null，不對回傳一句話（給資料作者看）。tag:<字> 只看字的形狀：載入時看不到別的種類，
 * 寫錯的字（沒有一個狀態的 tags 有它）擋不到，只是永遠不成立（dev/adr/0048 第三節）。
 */
export function statusSelectorProblem(v: unknown): string | null {
  if (typeof v === 'string' && (STATUS_SELECTORS as readonly string[]).includes(v)) return null
  if (typeof v === 'string' && v.startsWith(STATUS_TAG_PREFIX) && STATUS_TAG_RE.test(v.slice(STATUS_TAG_PREFIX.length))) return null
  return `「${String(v)}」不是狀態的種類（可以寫：${STATUS_SELECTORS.join('、')}，或 ${STATUS_TAG_PREFIX}<狀態的 tags 裡的字>）`
}

/**
 * 這個人身上屬於這一類的戰鬥狀態（只看 unit.statuses）。技能的 buff 這些別的來源也要算的，問代幣登錄表（k.battle.tokensOf、tokenMatches；M7-DD4）。
 */
export function unitStatusesOf(content: ContentRegistry, unit: Pick<BattleUnit, 'statuses'>, sel: string): BattleStatus[] {
  return unit.statuses.filter((s) => {
    const rule = statusRuleOf(content, s.id)
    return !!rule && statusIs(rule, s, sel)
  })
}

/**
 * 這個人吃不吃這個狀態（M7-DD1）：單位標籤 immune:<狀態 id> 或 immune:<選擇子>（種類、dot、tag:<字>）擋下。
 * 回傳擋下的那個標籤（沒有擋回傳 null）。own 是這一次給的這一筆自己的強度（turnStart、dose；dot 照它算，M7-DD4）。
 */
export function statusImmunity(rule: BattleStatusRule, tags: readonly string[], own: Pick<BattleStatus, 'turnStart' | 'dose'> = {}): string | null {
  for (const t of tags) {
    if (!t.startsWith(IMMUNE_PREFIX)) continue
    const x = t.slice(IMMUNE_PREFIX.length)
    if (x === rule.id || statusIs(rule, own, x)) return t
  }
  return null
}

/** 兩個狀態是不是相反的（M7-DD1）：任何一邊的 opposite 寫了另一邊。 */
export function statusOpposes(a: Pick<BattleStatusRule, 'id' | 'opposite'>, b: Pick<BattleStatusRule, 'id' | 'opposite'>): boolean {
  return a.id !== b.id && (a.opposite === b.id || b.opposite === a.id)
}

/**
 * 這個狀態的相反（M7-DD4 的反轉用）：自己寫了 opposite 就是它；沒寫的話，找資料裡 opposite 寫了自己的第一個（照資料的順序；兩邊寫一邊就夠，DD1）。
 * 沒有相反的（或寫的那一個查不到）回傳 undefined。
 */
export function statusOppositeOf(content: ContentRegistry, id: string): string | undefined {
  const own = statusRuleOf(content, id)?.opposite
  if (own) return statusRuleOf(content, own) ? own : undefined
  return content.list<BattleStatusEntry>('battle_status').find((e) => e.opposite === id && e.id !== id)?.id
}

/**
 * 開戰時留在場外的人（run.sitOut；dev/adr/0028 第一節）的 out：他沒有打這一場。
 * 和其他的 out 不同：沒發 out.before、out，不算「全隊拔線」的那一隊，戰鬥結束時核心不把他的三條軌寫回角色。
 */
export const ABSENT = 'absent'

/**
 * 叫來支援的人時間到了、自己離開戰場的 out（M7-skill-keys K9：增援的 call_in turns）。和逃走一樣不是倒下：
 * 照一般的 setOut 走（out.before、out 都發），紀錄標籤 leave。
 */
export const DISMISSED = 'dismissed'

/**
 * 核心一定有的狀態：過載之後的失去回合（現實）、閃斷（內海）、感載的持續傷害（快駭的持續型；M7-DD4）。其餘（壓制、暈眩、流血、標記、燃燒……）由資料給。
 * 資料寫了同一個 id 的，以資料為準（statusRuleOf）。
 */
export const LOSE_TURN = 'lose_turn'
/** 閃斷（CYBERSPACE 6.2 節；dev/adr/0018 N3）：內海過載之後的狀態。RAM 歸零，到他下一個自己的回合結束前不回復（那個回合照樣能做不花 RAM 的事）。 */
export const FLASH = 'flash'
/**
 * 感載的持續傷害（M7-DD4，GDD1-1 (a)；dev/adr/0051 第四節）：快駭的持續型（hack.dot）給的戰鬥狀態。量不寫在這裡：每一筆帶自己的 dose（那一招的公式），
 * 每個自己的回合開始時照它擲、每層一次；最多疊 3 層（AUDIT-dd2 AR2），再掛一次層數加一、時間重算、公式換成新的那一招。種類是減益，算持續傷害（dot）。
 */
export const LOAD_DOT = 'load_dot'
export const DEFAULT_STATUSES: Record<string, BattleStatusRule> = {
  [LOSE_TURN]: { id: LOSE_TURN, name: '失去回合', desc: '這個人動不了：輪到他的時候直接跳過。這段時間可以被制伏。', loseTurn: true, until: 'own_turn_start', turns: 1, kind: 'control' },
  [FLASH]: { id: FLASH, name: '閃斷', desc: '剛被灌到過載，RAM 斷了：到他下一個自己的回合結束前，RAM 不回復，只能做不花 RAM 的事（換位、換檔、回填）。', noRegen: ['ram'], until: 'own_turn_end', turns: 1, kind: 'debuff' },
  [LOAD_DOT]: { id: LOAD_DOT, name: '感載持續傷害', desc: '被持續型的快駭纏上：每個自己的回合開始時受一次感載（量照那一招；疊幾層就擲幾次），最多疊 3 層。', until: 'own_turn_start', turns: 3, kind: 'debuff', stacksMax: 3 },
}

/** 遭遇點的四種遮蔽配置（SITES 12.2 節；COMMISSION_MAPS 1.3 節）：每一方四格，索引 0 是第 1 格（最前面）。 */
export const COVER_LAYOUTS: Record<string, { ally: [number, number, number, number]; foe: [number, number, number, number] }> = {
  dense: { ally: [1, 1, 2, 2], foe: [1, 1, 2, 2] },
  medium: { ally: [0, 1, 1, 2], foe: [0, 1, 1, 2] },
  sparse: { ally: [0, 0, 0, 1], foe: [0, 0, 0, 1] },
  one_sided: { ally: [0, 0, 0, 1], foe: [2, 2, 1, 1] },
}

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0

// ---- 內容種類（資料的格式） ----

export interface BattleModeEntry extends ContentEntry {
  name: string
  layer: 'meat' | 'net'
  tracks: Array<'hp' | 'load'>
  overload: 'lose_turn' | 'flash'
  flash_pool?: string
  afterglow: { roll: number; load_dealt_pct: number }
  armor_on_load?: boolean
  cover_names: [string, string, string]
  cover_word: string
  /** 只寫和預設不同的數字；鍵和 BattleNumbers 一樣 */
  numbers?: Partial<BattleNumbers>
  /** 這個戰場裡某個屬性由另一個代替（內海：{ body: 'resolve' }）。沒寫照這個戰場的核心預設；寫 {} 是不換 */
  attr_as?: Partial<Record<AttrId, AttrId>>
  /** 角色的護甲讀哪一個衍生數值（現實 armor、內海 net_guard）。沒寫照這個戰場的核心預設 */
  guard_stat?: string
  decay_stat?: string
  /** 個人的脫離：我方每一個人都以 out 退出時，結果是 outcome（不是戰敗）。沒寫照這個戰場的核心預設 */
  leave?: { out: string; outcome: string }
  /** 這個戰場是窄的（機甲進不來）。沒寫照這個戰場的核心預設（核心的兩個都不窄） */
  narrow?: boolean
}

export interface DamageTypeEntry extends ContentEntry {
  name: string
  track: 'hp' | 'load'
  armor: number
  needs_bridge?: boolean
  vs?: Record<string, number>
  on_hit?: Array<{ status: string; turns: number }>
  sink?: number
  /** 傷害骰多幾顆（負的是少）：電磁與熱能 −1 */
  dice?: number
}

export interface BattleStatusEntry extends ContentEntry {
  name: string
  desc: string
  mods?: Partial<Record<ModKind, number>>
  no_move?: boolean
  /** 釘在那一格：不補位、隊友不能和他換位（holdSlot） */
  hold_slot?: boolean
  lose_turn?: boolean
  /** 帶著它的人，回合開始時這幾池不回復 */
  no_regen?: string[]
  turn_start?: { ap?: number; hp?: number; hp_dice?: number; load?: number }
  once?: boolean
  until: StatusUntil
  turns?: number
  kind: BattleStatusRule['kind']
  cleansed_by?: string[]
  /** M7-DD1：最多疊幾層（1～9，預設 1） */
  stacks_max?: number
  /** M7-DD1：mods 與 turn_start 照層數乘（預設 stacks_max 大於 1 就乘） */
  per_stack?: boolean
  /** M7-DD1：疊滿時換成的狀態（stacks_max 要 2 以上） */
  on_max?: string
  /** M7-DD1：自然到期時做的效果 */
  on_end?: Record<string, unknown>[]
  /** M7-DD1：相反的狀態 */
  opposite?: string
  /** M7-DD1：預設的豁免 */
  save?: StatusSave
  /** M7-DD1：給條件讀的記號 */
  tags?: string[]
  /** M7-DD2：回合開始時做的效果 */
  on_turn_start?: Record<string, unknown>[]
  /** M7-DD2：被攻擊（擲命中之前）時做的效果 */
  on_attacked?: Record<string, unknown>[]
  /** M7-DD2：被打到之後做的效果 */
  on_hit_taken?: Record<string, unknown>[]
  /** M7-skill-mech-a K3：被攻擊、沒打中之後做的效果 */
  on_missed?: Record<string, unknown>[]
  /** M7-skill-mech-a K5：改打（帶著的人下一次單點攻擊改打 aim） */
  hijack?: boolean
  /** M7-DD2：每一層觸發幾次就用掉一層（1～9）；M7-DD7：護衛每擋一次也算一次 */
  charges?: number
  /** M7-DD7：護衛（被單點攻擊時改打給的人） */
  guard?: boolean
  /** M7-DD7：嘲諷（敵方單點指定的行動打得到他時只能選他） */
  taunt?: boolean
  /** M7-DD7：潛行（敵方不能單點指定他） */
  stealth?: boolean
  /** M7-DD7：做了什麼就結束（attack 或行動的標籤；潛行沒寫是 [attack]） */
  breaks_on?: string[]
  /** 0km-W1 G6-c：帶著的人不能做帶這些標籤的行動 */
  no_tags?: string[]
  /** 0km-W1 G6-j：帶著的人不能單點指定給他狀態的人 */
  cannot_target_source?: boolean
  /** 0km-W1 G6-g：mods 的某幾種只在問的標籤對上其中一個時才算（例 type:pleasure） */
  mod_tags?: Partial<Record<ModKind, string[]>>
}

/** 狀態觸發的三個鍵（M7-DD2）：資料的鍵 → STATUS_TRIGGERS。 */
const TRIGGER_KEYS = [['on_turn_start', 'turn_start'], ['on_attacked', 'attacked'], ['on_hit_taken', 'hit_taken'], ['on_missed', 'missed']] as const
/** 效果的陣列（on_end 與三個觸發）的形狀：非空、每一筆 { op, ... }。 */
const effectListOk = (v: unknown): boolean => Array.isArray(v) && v.length > 0 && v.every((x) => isRecord(x) && isText(x.op))

/** battle_status 的豁免（save）寫得對不對（M7-DD1）：{ attr, skill?, dc（1～40 的整數）, tags? }，不認得的鍵擋。 */
function statusSaveProblems(v: unknown): string[] {
  if (!isRecord(v)) return ['save 要是 { attr, skill?, dc, tags? }']
  const p: string[] = []
  for (const key of Object.keys(v)) if (!['attr', 'skill', 'dc', 'tags'].includes(key)) p.push(`save.${key}：不認得的鍵（可以寫：attr、skill、dc、tags）`)
  if (!(ATTR_IDS as readonly unknown[]).includes(v.attr)) p.push(`save.attr 要是 ${ATTR_IDS.join('、')} 的其中一個`)
  if (v.skill !== undefined && !isText(v.skill)) p.push('save.skill 要是基本功的 id')
  if (!(Number.isInteger(v.dc) && (v.dc as number) >= 1 && (v.dc as number) <= 40)) p.push('save.dc 要是 1～40 的整數')
  if (v.tags !== undefined && !(Array.isArray(v.tags) && v.tags.every(isText))) p.push('save.tags 要是標籤的陣列')
  return p
}

export function registerBattleKinds(content: ContentRegistry): void {
  content.defineKind<BattleModeEntry>({
    kind: 'battle_mode', owner: 'core', overridable: true,
    validate: (e) => {
      const p: string[] = []
      if (!isText(e.name)) p.push('要有 name')
      if (e.layer !== 'meat' && e.layer !== 'net') p.push('layer 只能是 meat、net')
      if (!(Array.isArray(e.tracks) && e.tracks.length > 0 && e.tracks.every((t) => t === 'hp' || t === 'load'))) p.push('tracks 要是 hp、load 的陣列（至少一條）')
      if (e.overload !== 'lose_turn' && e.overload !== 'flash') p.push('overload 只能是 lose_turn、flash')
      if (e.overload === 'flash' && !isText(e.flash_pool)) p.push('overload 是 flash 時要寫 flash_pool（歸零的是哪一池）')
      if (!isRecord(e.afterglow) || !isNum(e.afterglow.roll) || !isNum(e.afterglow.load_dealt_pct)) p.push('afterglow 要有 roll 與 load_dealt_pct')
      if (!(Array.isArray(e.cover_names) && e.cover_names.length === 3 && e.cover_names.every(isText))) p.push('cover_names 要是三個名字（暴露、半掩體、掩體）')
      if (!isText(e.cover_word)) p.push('要有 cover_word')
      if (e.numbers !== undefined) {
        if (!isRecord(e.numbers)) p.push('numbers 要是一個物件')
        else for (const key of Object.keys(e.numbers)) if (!(key in DEFAULT_NUMBERS)) p.push(`numbers.${key}：沒有這個數字（可以寫的：${Object.keys(DEFAULT_NUMBERS).join('、')}）`)
        // 生命傷害百分比的夾值（M7-DD3）：{ min, max } 兩個整數，−100 ≤ min ≤ 0 ≤ max
        const hp = isRecord(e.numbers) ? e.numbers.hpPct : undefined
        if (hp !== undefined && !(isRecord(hp) && Number.isInteger(hp.min) && Number.isInteger(hp.max) && (hp.min as number) >= -100 && (hp.min as number) <= 0 && (hp.max as number) >= 0)) {
          p.push('numbers.hpPct 要是 { min, max } 兩個整數，−100 ≤ min ≤ 0 ≤ max（生命傷害的百分比一個人同一個方向的合計夾在這裡）')
        }
      }
      if (e.attr_as !== undefined) {
        if (!isRecord(e.attr_as)) p.push('attr_as 要是 { 屬性: 屬性 }（例：{ body: "resolve" }）')
        else for (const [from, to] of Object.entries(e.attr_as)) {
          if (!(ATTR_IDS as readonly string[]).includes(from)) p.push(`attr_as.${from}：不是屬性的 id（${ATTR_IDS.join('、')}）`)
          else if (!(ATTR_IDS as readonly unknown[]).includes(to)) p.push(`attr_as.${from}：要代替的屬性要是 ${ATTR_IDS.join('、')} 的其中一個`)
        }
      }
      if (e.guard_stat !== undefined && !isText(e.guard_stat)) p.push('guard_stat 要是衍生數值的 id（現實 armor、內海 net_guard）')
      if (e.decay_stat !== undefined && !isText(e.decay_stat)) p.push('decay_stat 要是衍生數值的 id（內海 net_load_decay；有寫的戰場感載的自然消退只來自這個數值與修正）')
      if (e.narrow !== undefined && typeof e.narrow !== 'boolean') p.push('narrow 要是 true 或 false（窄的戰場機甲進不來）')
      if (e.leave !== undefined) {
        if (!isRecord(e.leave) || !isText(e.leave.out) || !isText(e.leave.outcome)) p.push('leave 要是 { out, outcome }（怎麼退出的、這一場的結果）')
        else {
          if (['down', 'burnout'].includes(e.leave.out)) p.push('leave.out 不能是 down 或 burnout（那是倒下，不是脫離）')
          if (['win', 'lose', 'surrender'].includes(e.leave.outcome)) p.push('leave.outcome 不能是 win、lose、surrender（脫離不是勝利，也不是戰敗；內海寫 jack_out）')
        }
      }
      return p
    },
  })

  content.defineKind<DamageTypeEntry>({
    kind: 'damage_type', owner: 'core', overridable: true,
    validate: (e) => {
      const p: string[] = []
      if (!(DAMAGE_TYPES as readonly unknown[]).includes(e.id)) p.push(`id 只能是 ${DAMAGE_TYPES.join('、')}`)
      if (!isText(e.name)) p.push('要有 name')
      if (e.track !== 'hp' && e.track !== 'load') p.push('track 只能是 hp、load')
      if (!isNum(e.armor) || e.armor < 0 || e.armor > 1) p.push('armor 要是 0～1（護甲算幾成）')
      if (e.vs !== undefined && !(isRecord(e.vs) && Object.values(e.vs).every(isNum))) p.push('vs 要是「標籤 → 倍率」')
      if (e.on_hit !== undefined && !(Array.isArray(e.on_hit) && e.on_hit.every((x) => isRecord(x) && isText(x.status) && Number.isInteger(x.turns) && (x.turns as number) > 0))) p.push('on_hit 要是 { status, turns } 的陣列')
      if (e.sink !== undefined && !Number.isInteger(e.sink)) p.push('sink 要是整數')
      if (e.dice !== undefined && !Number.isInteger(e.dice)) p.push('dice 要是整數（傷害骰多幾顆；負的是少）')
      return p
    },
    refs: (e) => (e.on_hit ?? []).map((x) => ['battle_status', x.status]),
  })

  content.defineKind<BattleStatusEntry>({
    kind: 'battle_status', owner: 'core', overridable: true,
    validate: (e) => {
      const p: string[] = []
      if (!isText(e.name)) p.push('要有 name')
      if (!isText(e.desc)) p.push('要有 desc（完整的句子）')
      // guard、taunt、stealth 是單位標籤 immune:<字> 的意思（不被護衛改打、不受嘲諷、看得穿潛行；M7-DD7）：狀態用這三個 id 會和 DD1 的免疫撞名（M7-small-1，GDD7-1 (c)）
      if (typeof e.id === 'string' && (STATUS_FLAGS as readonly string[]).includes(e.id)) p.push(`id 不能是 ${STATUS_FLAGS.join('、')}：這三個字留給單位標籤 immune:${e.id}（不被護衛改打、不受嘲諷、看得穿潛行），狀態用它當 id 會和免疫撞名；換一個 id（例：guarding、taunting、cloaked），旗標寫 ${e.id}: true`)
      if (e.mods !== undefined) {
        if (!isRecord(e.mods)) p.push('mods 要是一個物件')
        else for (const [key, v] of Object.entries(e.mods)) {
          if (!(MOD_KINDS as readonly string[]).includes(key)) p.push(`mods.${key}：只能是 ${MOD_KINDS.join('、')}`)
          else if (!isNum(v) || v === 0) p.push(`mods.${key} 要是不為 0 的數字`)
        }
      }
      if (e.turn_start !== undefined && !(isRecord(e.turn_start) && Object.entries(e.turn_start).every(([key, v]) => ['ap', 'hp', 'hp_dice', 'load'].includes(key) && Number.isInteger(v)))) p.push('turn_start 只能寫 ap、hp、hp_dice、load，值是整數')
      if (!(STATUS_UNTILS as readonly unknown[]).includes(e.until)) p.push(`until 只能是 ${STATUS_UNTILS.join('、')}`)
      if (e.turns !== undefined && !(Number.isInteger(e.turns) && (e.turns as number) >= 1)) p.push('turns 要是 1 以上的整數')
      if (!(BATTLE_STATUS_KINDS as readonly unknown[]).includes(e.kind)) p.push(`kind 只能是 ${BATTLE_STATUS_KINDS.join('、')}`)
      for (const f of ['no_move', 'hold_slot', 'lose_turn', 'once'] as const) if (e[f] !== undefined && typeof e[f] !== 'boolean') p.push(`${f} 要是布林值`)
      if (e.no_regen !== undefined && !(Array.isArray(e.no_regen) && e.no_regen.every(isText))) p.push('no_regen 要是池的 id 的陣列（ram、ap）')
      // M7-DD1：層數、疊滿、到期、相反、預設的豁免、記號。on_end 的每一筆效果、on_max 與 opposite 查不查得到，在 ready 查（battleStatusContentProblems）
      const max: unknown = e.stacks_max
      if (max !== undefined && !(typeof max === 'number' && Number.isInteger(max) && max >= 1 && max <= STATUS_STACKS_MAX)) p.push(`stacks_max 要是 1～${STATUS_STACKS_MAX} 的整數（最多疊幾層）`)
      if (e.per_stack !== undefined && typeof e.per_stack !== 'boolean') p.push('per_stack 要是布林值')
      if (e.on_max !== undefined) {
        if (!isText(e.on_max)) p.push('on_max 要是狀態的 id')
        else if (e.on_max === e.id) p.push('on_max 不能是自己')
        if (!(Number.isInteger(max) && (max as number) >= 2)) p.push('on_max 要和 stacks_max 2 以上一起寫（疊滿才換）')
      }
      if (e.on_end !== undefined && !effectListOk(e.on_end)) p.push('on_end 要是效果的陣列（每一筆 { op, ... }，至少一筆）')
      // M7-DD2：回合開始、被攻擊、被打到時做的效果；每一層觸發幾次就用掉。效果本身與 who 在 ready 查（battleStatusContentProblems）
      for (const [key] of TRIGGER_KEYS) if (e[key] !== undefined && !effectListOk(e[key])) p.push(`${key} 要是效果的陣列（每一筆 { op, ... }，至少一筆）`)
      if (e.charges !== undefined) {
        const c: unknown = e.charges
        if (!(typeof c === 'number' && Number.isInteger(c) && c >= 1 && c <= STATUS_CHARGES_MAX)) p.push(`charges 要是 1～${STATUS_CHARGES_MAX} 的整數（每一層觸發幾次就用掉）`)
        if (!TRIGGER_KEYS.some(([key]) => e[key] !== undefined) && e.guard !== true) p.push('charges 要和 on_turn_start、on_attacked、on_hit_taken、on_missed、guard 其中一個一起寫（觸發或擋下才會用掉；on_missed 是沒打中也算一次）')  // M7-small-8（MA14）：句子提 on_missed
      }
      // M7-DD7：護衛、嘲諷、潛行三個旗標與 breaks_on（attack 或行動的標籤）
      for (const f of STATUS_FLAGS) if (e[f] !== undefined && typeof e[f] !== 'boolean') p.push(`${f} 要是布林值`)
      if (e.hijack !== undefined && typeof e.hijack !== 'boolean') p.push('hijack 要是布林值（改打：帶著的人下一次單點攻擊改打給的人指定的目標）')
      if (e.breaks_on !== undefined) {
        if (!(Array.isArray(e.breaks_on) && e.breaks_on.every(isText))) p.push(`breaks_on 要是字的陣列（${STATUS_BREAK_ATTACK}，或行動的標籤：行動 id、group:<圈>、行動的 tags）`)
        else if (new Set(e.breaks_on).size !== e.breaks_on.length) p.push('breaks_on 有重複的字')
      }
      // 0km-W1：不能做的行動、不能指定給的人、修正的標籤
      if (e.no_tags !== undefined) {
        if (!(Array.isArray(e.no_tags) && e.no_tags.length > 0 && e.no_tags.every(isText))) p.push('no_tags 要是行動標籤的陣列（行動 id、group:<圈>、行動的 tags），至少一個')
        else if (new Set(e.no_tags).size !== e.no_tags.length) p.push('no_tags 有重複的字')
      }
      if (e.cannot_target_source !== undefined && typeof e.cannot_target_source !== 'boolean') p.push('cannot_target_source 要是布林值（帶著的人不能指定給他狀態的人）')
      if (e.mod_tags !== undefined) {
        if (!isRecord(e.mod_tags)) p.push('mod_tags 要是「修正的種類 → 標籤的陣列」')
        else for (const [key, v] of Object.entries(e.mod_tags)) {
          if (!isRecord(e.mods) || (e.mods as Record<string, unknown>)[key] === undefined) p.push(`mod_tags.${key}：mods 裡沒有這一種（只能限定 mods 寫了的）`)
          if (!(Array.isArray(v) && v.length > 0 && v.every(isText))) p.push(`mod_tags.${key} 要是標籤的陣列（例 type:pleasure），至少一個`)
        }
      }
      if (e.opposite !== undefined) {
        if (!isText(e.opposite)) p.push('opposite 要是狀態的 id')
        else if (e.opposite === e.id) p.push('opposite 不能是自己')
      }
      if (e.save !== undefined) p.push(...statusSaveProblems(e.save))
      if (e.tags !== undefined) {
        if (!Array.isArray(e.tags)) p.push('tags 要是記號的陣列')
        else {
          for (const t of e.tags) {
            if (typeof t !== 'string' || !STATUS_TAG_RE.test(t)) p.push(`tags：「${String(t)}」要是小寫英文開頭的字（小寫英文、數字、底線）`)
            else if ((STATUS_SELECTORS as readonly string[]).includes(t)) p.push(`tags：「${t}」是狀態的種類，不能當記號`)
          }
          if (new Set(e.tags).size !== e.tags.length) p.push('tags 有重複的字')
        }
      }
      return p
    },
  })
}

/**
 * 戰鬥狀態在 ready 才查得到的問題（M7-DD1；readyFeatures 呼叫，和 passiveContentProblems 同一個時候）：
 * on_end 的每一筆效果（effectProblems；who 不能寫 attacker、victim：到期沒有攻擊的人）、on_max 與 opposite 指的狀態在不在（資料或核心預設的 lose_turn、flash）。
 * 訊息開頭是「battle_status/<id>：」。
 */
export function battleStatusContentProblems(k: { content: ContentRegistry; battle: { effectProblems(list: unknown): string[] } }): string[] {
  const out: string[] = []
  for (const e of k.content.list<BattleStatusEntry>('battle_status')) {
    const at = `battle_status/${e.id}：`
    if (e.on_end !== undefined) {
      for (const m of k.battle.effectProblems(e.on_end)) out.push(`${at}on_end：${m}`)
      e.on_end.forEach((x, i) => {
        if (x.who === 'attacker' || x.who === 'victim') out.push(`${at}on_end 第 ${i + 1} 筆：到期的時候沒有攻擊的人與被打的人（who 不能寫 ${String(x.who)}）`)
      })
    }
    // M7-DD2：三個觸發的效果；回合開始沒有攻擊的人（who 不能寫 attacker、victim），被攻擊、被打到的可以寫 attacker（打他的人）與 victim（帶著的人）
    for (const [key, on] of TRIGGER_KEYS) {
      const list = e[key]
      if (list === undefined) continue
      for (const m of k.battle.effectProblems(list)) out.push(`${at}${key}：${m}`)
      if (on === 'turn_start') list.forEach((x, i) => {
        if (x.who === 'attacker' || x.who === 'victim') out.push(`${at}${key} 第 ${i + 1} 筆：回合開始的時候沒有攻擊的人與被打的人（who 不能寫 ${String(x.who)}）`)
      })
    }
    for (const key of ['on_max', 'opposite'] as const) {
      const ref = e[key]
      if (typeof ref === 'string' && !statusRuleOf(k.content, ref)) out.push(`${at}${key} 寫的 ${ref} 不是戰鬥狀態`)
    }
  }
  return out
}

// ---- 查詢：資料優先，沒有就用核心的預設 ----

export function modeOf(content: ContentRegistry, id: string): BattleMode | undefined {
  const e = content.get<BattleModeEntry>('battle_mode', id)
  if (!e) return DEFAULT_MODES[id]
  const preset = DEFAULT_MODES[id]
  const base = preset?.numbers ?? DEFAULT_NUMBERS
  // 屬性的代替、護甲讀的數值、個人的脫離：資料沒寫的照這個戰場的核心預設（和 numbers 一樣只蓋寫了的）
  const attrAs = e.attr_as ?? preset?.attrAs
  const guardStat = e.guard_stat ?? preset?.guardStat ?? (e.layer === 'net' ? 'net_guard' : 'armor')
  const decayStat = e.decay_stat ?? preset?.decayStat ?? (e.layer === 'net' ? 'net_load_decay' : undefined)
  const leave = e.leave ?? preset?.leave
  const narrow = e.narrow ?? preset?.narrow
  // 誰上得了（0dk）：資料沒有這一欄，照這個戰場的核心預設；資料自己定的戰場照 layer（net 的照內海的）
  const entry = preset ? preset.entry : e.layer === 'net' ? DEFAULT_MODES.net!.entry : undefined
  return {
    id: e.id, name: e.name, layer: e.layer, tracks: [...e.tracks], overload: e.overload, ...(e.flash_pool ? { flashPool: e.flash_pool } : {}),
    afterglow: { roll: e.afterglow.roll, loadDealtPct: e.afterglow.load_dealt_pct }, armorOnLoad: e.armor_on_load ?? false,
    coverNames: [...e.cover_names] as [string, string, string], coverWord: e.cover_word, numbers: { ...base, ...(e.numbers ?? {}) },
    ...(attrAs && Object.keys(attrAs).length ? { attrAs: { ...attrAs } } : {}), ...(guardStat ? { guardStat } : {}), ...(decayStat ? { decayStat } : {}), ...(leave ? { leave: { ...leave } } : {}),
    ...(narrow ? { narrow: true } : {}), ...(entry ? { entry: { ...entry } } : {}),
  }
}

/** 這個戰場裡實際用哪個屬性（戰鬥外、同一個世界的檢定也照它換：內海的機關、節點、潛行用意志代替體格；CYBERSPACE 4.1 節）。沒有這個戰場就是原本的。 */
export function modeAttr(content: ContentRegistry, modeId: string, attr: AttrId): AttrId {
  return battleAttr(modeOf(content, modeId), attr)
}

export function damageTypeOf(content: ContentRegistry, id: DamageType): DamageTypeRule {
  const e = content.get<DamageTypeEntry>('damage_type', id)
  if (!e) return DEFAULT_DAMAGE_TYPES[id]
  return {
    id, name: e.name, track: e.track, armor: e.armor, ...(e.needs_bridge ? { needsBridge: true } : {}), ...(e.vs ? { vs: { ...e.vs } } : {}),
    ...(e.on_hit ? { onHit: e.on_hit.map((x) => ({ ...x })) } : {}), ...(e.sink ? { sink: e.sink } : {}), ...(e.dice ? { dice: e.dice } : {}),
  }
}

export function statusRuleOf(content: ContentRegistry, id: string): BattleStatusRule | undefined {
  const e = content.get<BattleStatusEntry>('battle_status', id)
  if (!e) return DEFAULT_STATUSES[id]
  const t = e.turn_start
  return {
    id: e.id, name: e.name, desc: e.desc, ...(e.mods ? { mods: { ...e.mods } } : {}), ...(e.no_move ? { noMove: true } : {}), ...(e.hold_slot ? { holdSlot: true } : {}), ...(e.lose_turn ? { loseTurn: true } : {}),
    ...(e.no_regen ? { noRegen: [...e.no_regen] } : {}),
    ...(t ? { turnStart: { ...(t.ap !== undefined ? { ap: t.ap } : {}), ...(t.hp !== undefined ? { hp: t.hp } : {}), ...(t.hp_dice !== undefined ? { hpDice: t.hp_dice } : {}), ...(t.load !== undefined ? { load: t.load } : {}) } } : {}),
    ...(e.once ? { once: true } : {}), until: e.until, turns: e.turns ?? 1, kind: e.kind, ...(e.cleansed_by ? { cleansedBy: [...e.cleansed_by] } : {}),
    ...(e.stacks_max !== undefined && e.stacks_max !== 1 ? { stacksMax: e.stacks_max } : {}), ...(e.per_stack !== undefined ? { perStack: e.per_stack } : {}),
    ...(e.on_max ? { onMax: e.on_max } : {}), ...(e.on_end ? { onEnd: e.on_end.map((x) => ({ ...x })) } : {}), ...(e.opposite ? { opposite: e.opposite } : {}),
    ...(e.save ? { save: { ...e.save, ...(e.save.tags ? { tags: [...e.save.tags] } : {}) } } : {}), ...(e.tags ? { tags: [...e.tags] } : {}),
    ...(e.on_turn_start ? { onTurnStart: e.on_turn_start.map((x) => ({ ...x })) } : {}), ...(e.on_attacked ? { onAttacked: e.on_attacked.map((x) => ({ ...x })) } : {}),
    ...(e.on_hit_taken ? { onHitTaken: e.on_hit_taken.map((x) => ({ ...x })) } : {}), ...(e.on_missed ? { onMissed: e.on_missed.map((x) => ({ ...x })) } : {}),
    ...(e.charges !== undefined ? { charges: e.charges } : {}), ...(e.hijack ? { hijack: true } : {}),
    ...(e.guard ? { guard: true } : {}), ...(e.taunt ? { taunt: true } : {}), ...(e.stealth ? { stealth: true } : {}),
    // 潛行沒寫 breaks_on 是「他打出一擊就結束」（M7-DD7）；寫 [] 是做什麼都不結束
    ...(e.breaks_on ? { breaksOn: [...e.breaks_on] } : e.stealth ? { breaksOn: [STATUS_BREAK_ATTACK] } : {}),
    ...(e.no_tags ? { noTags: [...e.no_tags] } : {}), ...(e.cannot_target_source ? { cannotTargetSource: true } : {}),
    ...(e.mod_tags ? { modTags: Object.fromEntries(Object.entries(e.mod_tags).map(([key, v]) => [key, [...(v ?? [])]])) } : {}),
  }
}

/** 這個單位身上有沒有帶 revealed 記號的狀態（0km-W1 G6-i）：有的話他的細節對另一方攤開（shown.ts 的 shownBattle）。 */
export function statusRevealed(content: ContentRegistry, u: Pick<BattleUnit, 'statuses'>): boolean {
  return u.statuses.some((s) => statusRuleOf(content, s.id)?.tags?.includes(STATUS_REVEALED_TAG))
}

/**
 * 一個狀態這一筆的某一種修正：自己的 data 蓋掉資料的預設，再照層數乘（照層數乘的狀態；M7-DD1）。
 * tags 給了而且資料的 mod_tags 限定了這一種（0km-W1 G6-g）：限定的標籤有一個在 tags 裡才算，不然是 0（run.mods 一律給 tags，沒帶標籤的問法就不算）。
 * 沒給 tags 的不看限定（畫面列數字用）
 */
export function statusMod(rule: BattleStatusRule | undefined, status: BattleStatus, kind: ModKind, tags?: readonly string[]): number {
  const need = rule?.modTags?.[kind]
  if (need && tags && !need.some((t) => tags.includes(t))) return 0
  return (status.data?.[kind] ?? rule?.mods?.[kind] ?? 0) * stackMult(rule, status)
}

/** 遮蔽某一級在這個等級的場景裡的耐久。 */
export function coverHpFor(n: BattleNumbers, level: 1 | 2, grade: Grade): number {
  const list = level === 2 ? n.coverHp.full : n.coverHp.half
  return list[Math.min(list.length, Math.max(1, grade)) - 1] ?? list[0]!
}

export const RANK_NAME: Record<UnitRank, string> = { minion: '雜兵', elite: '精英', boss: '首領' }
export { UNIT_RANKS }

// ---- 武器的類型（COMBAT_SYSTEM 第 5 節的表）：設計圖與敵人的武器都從這張表起算，內海的武器構裝沿用同樣的原型 ----

export interface WeaponClassEntry extends ContentEntry {
  name: string
  /** 基礎的傷害骰（顆數，d6） */
  dice: number
  /** 距離超過 beyond 時改用的骰數（霰彈槍：距離 1～2 是 5d6，3 以上 3d6） */
  far?: { beyond: number; dice: number }
  type: DamageType
  range: [number, number]
  /** 彈匣（格）；近戰、鞭、霧不寫 */
  mag?: number
  cover_mult: number
  pierce: number
  /** 特性：long、melee、push、pull、aimed、sweep、blast、heavy、silent、concealable…… */
  traits: string[]
  /** 命中用哪一組：槍械是 reflex ＋ firearms；近戰是 body ＋ brawl；重武器是 body ＋ heavy */
  attr: 'body' | 'reflex' | 'tech' | 'intellect' | 'resolve' | 'charm'
  skill: string
  /** 一槍花的行動點（狙擊槍 3）；沒寫照行動表 */
  ap?: number
  /** 範圍（0km-W1 G3）：{ cells: 2 }（目標與相鄰的一格）或 { cells: 3 }（目標與左右兩格）。重武器的原型 heavy 寫 2（COMBAT_SYSTEM 第 5 節） */
  area?: { cells: 2 | 3 }
}

/** 範圍能寫的格數（BattleWeapon.area.cells）：2 是目標與相鄰的一格、3 是目標與左右兩格。 */
export const AREA_CELLS = [2, 3] as const

/** 範圍寫得對不對（weapon_class 的 area、其他給 BattleWeapon.area 的地方共用）：{ cells: 2 | 3 }。 */
export function areaProblems(v: unknown, at = 'area'): string[] {
  if (!isRecord(v)) return [`${at} 要是 { cells: 2 } 或 { cells: 3 }`]
  const p: string[] = []
  for (const key of Object.keys(v)) if (key !== 'cells') p.push(`${at}.${key}：不認得的鍵（只有 cells）`)
  if (!(AREA_CELLS as readonly unknown[]).includes(v.cells)) p.push(`${at}.cells 要是 2（目標與相鄰的一格）或 3（目標與左右兩格）`)
  return p
}

export function registerWeaponClassKind(content: ContentRegistry): void {
  content.defineKind<WeaponClassEntry>({
    kind: 'weapon_class', owner: 'core', overridable: true,
    validate: (e) => {
      const p: string[] = []
      const int = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v)
      if (!isText(e.name)) p.push('要有 name')
      if (!int(e.dice) || e.dice < 1) p.push('dice 要是 1 以上的整數（幾顆 d6）')
      if (e.far !== undefined && !(isRecord(e.far) && int(e.far.beyond) && int(e.far.dice))) p.push('far 要有 beyond 與 dice')
      if (!(DAMAGE_TYPES as readonly unknown[]).includes(e.type)) p.push(`type 只能是 ${DAMAGE_TYPES.join('、')}`)
      if (!(Array.isArray(e.range) && e.range.length === 2 && e.range.every(int) && e.range[0]! >= 1 && e.range[0]! <= e.range[1]! && e.range[1]! <= 7)) p.push('range 要是 [近, 遠]，在 1～7 之間')
      if (e.mag !== undefined && !(int(e.mag) && e.mag >= 1 && e.mag <= 4)) p.push('mag 要是 1～4（格）')
      if (!isNum(e.cover_mult) || e.cover_mult < 0) p.push('cover_mult 要是 0 以上的數字')
      if (!int(e.pierce) || e.pierce < 0) p.push('pierce 要是 0 以上的整數')
      if (!(Array.isArray(e.traits) && e.traits.every(isText))) p.push('traits 要是特性的陣列')
      if (!['body', 'reflex', 'tech', 'intellect', 'resolve', 'charm'].includes(e.attr as string)) p.push('attr 要是屬性的 id')
      if (!isText(e.skill)) p.push('要有 skill（基本功的 id）')
      if (e.ap !== undefined && !(int(e.ap) && e.ap >= 1 && e.ap <= 4)) p.push('ap 要是 1～4')
      if (e.area !== undefined) p.push(...areaProblems(e.area))
      return p
    },
    refs: (e) => [['skill', e.skill]],
  })
}

export interface WeaponBuild {
  /** 這場戰鬥裡的 id；沒寫用類型的 id */
  id?: string
  name?: string
  /** 命中的合計加值 */
  hit: number
  /** 槍管的等級骰（III +1、IV +2、V +3），或其他多出來的骰 */
  extraDice?: number
  flat?: number
  pierce?: number
  type?: DamageType
  range?: [number, number]
  mag?: number
  traits?: string[]
  item?: string
  /** 範圍：蓋掉類型的（設計圖、構裝自己寫的；0km-W1 G3） */
  area?: { cells: 2 | 3 }
}

/** 槍管的等級骰（COMBAT_SYSTEM 第 5 節；BALANCE 2.1 節）：決定傷害的零件是 III 級 +1 顆、IV 級 +2 顆、V 級 +3 顆。敵我共用。 */
export const GRADE_DICE: readonly number[] = [0, 0, 1, 2, 3]
export function gradeDice(grade: number): number {
  return GRADE_DICE[Math.min(5, Math.max(1, Math.floor(grade))) - 1]!
}

/** 從武器的類型（COMBAT_SYSTEM 第 5 節的表）組出一把戰鬥裡的武器。設計圖加零件、敵人的資料都從這裡起算。 */
export function weaponFromClass(content: ContentRegistry, classId: string, b: WeaponBuild): import('../types').BattleWeapon {
  const c = content.get<WeaponClassEntry>('weapon_class', classId)
  if (!c) throw new Error(`沒有 ${classId} 這種武器的類型`)
  const extra = b.extraDice ?? 0
  const mag = b.mag ?? c.mag
  const area = b.area ?? c.area
  return {
    id: b.id ?? c.id, name: b.name ?? c.name, class: c.id, dice: c.dice + extra, ...(c.far ? { far: { beyond: c.far.beyond, dice: c.far.dice + extra } } : {}),
    flat: b.flat ?? 0, type: b.type ?? c.type, range: [...(b.range ?? c.range)] as [number, number], pierce: c.pierce + (b.pierce ?? 0), hit: b.hit,
    attr: c.attr, skill: c.skill, ...(mag ? { mag: { now: mag, max: mag } } : {}), coverMult: c.cover_mult,
    traits: [...new Set([...c.traits, ...(b.traits ?? [])])], ...(c.ap ? { ap: c.ap } : {}), ...(b.item ? { item: b.item } : {}),
    ...(area ? { area: { cells: area.cells } } : {}),
  }
}
