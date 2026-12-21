// L5 戰鬥：算一步。BattleRun 拿著戰鬥狀態的工作副本與這一步的紀錄，提供所有行動共用的基本動作：
// 擲骰、花行動點、攻擊（命中、要害、遮蔽、傷害、重創）、感載與過載、狀態、換位與推拉、補位、監視、倒下與分出結果。
// 功能註冊的行動只組合這些基本動作，不自己改戰鬥狀態的欄位以外的東西，也不碰 GameState：
// 一步算完之後，整份戰鬥狀態由一筆 battle 變更交給提交報告（dev/invariants.md 第 1 條）。
//
// 以第四版介面的 ui/src/lib/combat/real.ts、field.ts 當底，逐條對照 COMBAT_SYSTEM 改寫；和設計書對不上的地方列在 dev/adr/0013。

import type { AttrId, BattleCover, BattleDelay, BattleHull, BattleHullInit, BattleImplant, BattleOverlay, BattleOverlayInit, BattleSide, BattleState, BattleStatus, BattleUnit, BattleUntil, BattleWeapon, CheckRoll, CoverLevel, DamageType, GameState, HullEndWhy, HullPatch, ReportAct, RollPart, SkillId, TimelineBeat } from '../types'
import { ATTR_IDS, BATTLE_SLOTS, HULL_END_REASONS } from '../types'
import { attrMod, computeDegree, verdictOf } from '../rules/check'
import { battleAttr, isSyncGear, syncGearIndex } from '../rules/sync'
import { HURT_TAG, NET_TAG, SYNC_DEEP_TAG } from '../rules/stats'
import { AFTERGLOW_NONE, RESIST_CONTROL } from '../rules/tags'
import { deriveRng } from '../util/rng'
import { clamp, isRecord } from '../util/sanitize'
import { clone } from '../util/clone'
import { hullInitProblems, hullPatchProblems } from '../state/coreChanges'
import { BattleBlocked } from './act'
import { amount, runEffects } from './effects'
import { SIDE_NAME, afterglowFull, coverAt, coverBaseLevel, coverLevel, coverOf, currentUnit, cutKey, distance, hostileSide, hullArmor, hullTags, hullTrack, hullWeaponBlock, isCut, isWounded, onField, otherSide, overlayAt, poolName, rangeMod, standing, unitAt, unitTag, unitsOf, wielded } from './field'
import type { BattleEffectInput, BattleEffectLast, BattleEffectNumbers, BattleKernel, BattleView, BenchEntry, SinkBeforeOut, UnitSourceCtx } from './registry'
import type { BattleMode, BattleNumbers, BattleStatusRule, ModKind, ShiftOwnTurn, StatusSave, StatusTriggerOn, StatusTurnStart, StatusUntil } from './rules'
import { AREA_MAIN_TAG, AREA_SPLASH_TAG, AREA_TAG, IGNORE_GUARD, isAreaStrike, targetBlocks } from './targeting'
import { ABSENT, AFTERGLOW_DOUBLE, BURST_TAG, OUT_AS_ALLOWED, OVERLOADS, OVERLOAD_ROUND, DISMISSED, BREAKER_CRUDE, BREAKER_CRUDE_CHANCE, BREAKER_FIRST, FLASH, IGNORE_WOUND_PENALTY, IMPLANT_HARDENED, LOSE_TURN, PUMP_JAM, RESIST_TAGS, SHIFT_OWN_TURNS, STATUS_BREAK_ATTACK, STATUS_EFFECT_DEPTH, coverHpFor, damageTypeOf, modeOf, sinkRise, sinkStepOf, stackMult, stacksOf, statusImmunity, statusMod, statusOpposes, statusRuleOf, statusTriggerList } from './rules'
import type { UnitRef } from './units'
import { buildUnit, hullFist, resolveUnit } from './units'
import { markSameNames } from './names'

const sum = (parts: RollPart[]): number => parts.reduce((s, p) => s + p.value, 0)

/** 給的那一刻的數字（StatusOpts.n）留下有限數的 tier、grade、spent；一個都沒有回傳 undefined（M7-DD2）。 */
function numbersOf(n: BattleEffectNumbers | undefined): BattleEffectNumbers | undefined {
  if (!n) return undefined
  const out: BattleEffectNumbers = {}
  for (const key of ['tier', 'grade', 'spent'] as const) if (typeof n[key] === 'number' && Number.isFinite(n[key])) out[key] = n[key]
  return Object.keys(out).length ? out : undefined
}

/**
 * 兩筆數字逐鍵合起來：同一個鍵留絕對值大的（一樣大留後來的）。疊層的狀態再得一次時 data 與 turnStart 這樣合（M7-DD1：
 * 弱的那一招疊上去不會把強的那一層改弱）。a 沒有就是 b 的副本。
 */
function strongerEach<T extends Record<string, number | undefined>>(a: T | undefined, b: T | undefined): T | undefined {
  if (!a) return b ? { ...b } : undefined
  const out: Record<string, number | undefined> = { ...a }
  for (const [key, v] of Object.entries(b ?? {})) {
    if (v === undefined) continue
    const cur = out[key]
    if (cur === undefined || Math.abs(v) >= Math.abs(cur)) out[key] = v
  }
  return out as T
}

/** 先攻的順序：由高到低；一樣高時我方先、再照站位（COMBAT_SYSTEM 1.2 節）。負的是 a 先。 */
export function initiativeOrder(a: BattleUnit, b: BattleUnit): number {
  return b.initiative - a.initiative || (a.side === b.side ? a.slot - b.slot : a.side === 'ally' ? -1 : 1)
}

/** 一次攻擊的選項：行動與技能用這些組出各種打法（瞄準、連射、穿透、不耗彈……）。 */
export interface AttackOpts {
  /** 用哪一把；沒寫是手上那一把 */
  weapon?: BattleWeapon
  /** 這一擊算瞄準過的射擊：命中加上瞄準的加值，打出要害時重創（COMBAT_SYSTEM 第 6 節）。武器帶 aimed 特性時一律算 */
  aimed?: boolean
  /** 額外的命中加值 */
  hit?: number
  /** 目標這一次迴避的加減（小心後面！+3） */
  evade?: number
  /** 額外的傷害骰（連射：花掉的格數 − 1） */
  dice?: number
  /** 額外的固定傷害 */
  damage?: number
  /**
   * 這一擊自己帶的「造成的生命傷害多幾 %」（武器 fx 的 hp_dealt_pct、特殊彈；M7-DD3）：和做的人的修正 hp_dealt_pct 合計，一起夾在 numbers.hpPct。
   * 只算打在人（與他的機體）上的生命傷害；打和人重疊的東西不吃
   */
  hpDealtPct?: number
  pierce?: number
  /** 要害門檻的加減（負的更容易） */
  critMargin?: number
  /** 命中就一定算要害 */
  autoCrit?: boolean
  /** 不擲重創 */
  noWound?: boolean
  /** 重創的部位由攻擊者選（瞄準過的射擊） */
  part?: string
  /** 把目標那一格的遮蔽當成低幾級來算 */
  coverShift?: number
  /** 這一擊對遮蔽的倍率至少算多少 */
  coverMultMin?: number
  /**
   * 這一擊對遮蔽的倍率再乘幾倍（M7-skill-mech-a K2，破冰的「打防火牆節點時遮蔽倍率 ×2」）：先取武器的倍率與 coverMultMin 大的那個，再乘它。沒寫是 1
   */
  coverMultX?: number
  /**
   * 這一擊的優勢與劣勢（M7-skill-mech-a K4，dev/adr/0058 第二節）：正的是擲兩次 d20 取高，負的是取低；和修正 hit_adv（攻擊的人）、hit_adv_against（被打的人）加起來看正負，
   * 抵銷成 0 就只擲一次。給了 natural（已經擲好的骰面）時不看
   */
  adv?: number
  /** 這一擊不傷遮蔽 */
  noCoverDamage?: boolean
  /** 花彈匣幾格（預設 1）；0 是不耗彈 */
  spend?: number
  /** 換一種傷害類型（特殊彈） */
  type?: DamageType
  /** 紀錄上這一擊怎麼說（「連射」「瞄準射擊」「監視」） */
  label?: string
  /** 情境的標籤，給修正與掛點看：aimed、burst、reaction、watch、support……（burst 由核心標：有彈匣的武器花 2 格以上的一擊，BURST_TAG） */
  tags?: string[]
  /** 用已經擲好的 d20 面，不另外擲命中骰（投擲物：一顆骰對兩格）。自然 20 一定命中、自然 1 一定失手照舊 */
  natural?: number
  /** 目標的護甲乘幾倍再扣（空尖彈 2）；打掛著的東西時乘在它的護甲上 */
  armorMult?: number
  /**
   * 這一擊改打和人重疊的一台（由 attack.before 的處理函式設：無人機擋槍、立牌、替身）：照那一台自己的迴避與護甲算，原本的目標不受影響，
   * 彈匣只扣一次；結果帶 redirected: true。第一個設的算數（後面的處理函式再設不會蓋掉）；找不到、已經被擊落的就照原本的打
   */
  redirect?: { overlay: string }
  /**
   * 這一擊不打了（由 attack.before 的處理函式設：卡彈、炸膛、被禁止開火）：寫給玩家看的一句完整的話。設了之後核心結束這一擊——
   * 不擲任何骰、不發 attack.after、把這句話記成一拍、結果 aborted 並帶 cancelled，然後發 attack.cancel；彈匣已經扣了（扣在 attack.before 之前）。
   * 後面的 attack.before 處理函式不再跑。第一個設的算數
   */
  cancel?: string
  /** 取消那一拍多帶的資料欄位（jam: true、backfire: true）；只在 cancel 有設時用 */
  cancelData?: Record<string, unknown>
  /** 這一擊的傷害類型自己帶的沉溺（快感 +1）不加：由呼叫的人的效果決定（on_hit 帶定力檢定的 sink）。不經過 sink.before */
  noSink?: boolean
  /**
   * 這一擊瞄準的機體部位（攻擊的人選的：arm、leg、sensor、link；dev/adr/0021 第一節、W2）。核心不解讀，只放進 hull.hit 的 part；
   * 目標沒有機體、或這一擊沒有打在機體上時沒有作用。宣告這個 pick 的是瞄準的行動（features/combat）
   */
  hullPart?: string
  /**
   * 範圍（0km-W1 G3，dev/adr/0126）：這一擊另外波及目標那一方的這幾格（不含目標那一格；core/battle/area.ts 的 areaSlots 算）。
   * 目標照單點的一擊打（護衛、改打照舊）；那幾格裡的人在打之前就定下來，各打一次：命中骰用同一顆 d20（照各自的迴避比），
   * 傷害骰擲一次、各自扣各自的防護（要的骰比較多的人多擲的接在後面）；被波及的一擊帶 AREA_TAG 與 AREA_SPLASH_TAG（護衛不轉、潛行照打）、
   * 不扣彈匣，每一擊各發一次 attack.before、attack.after。「到下一次攻擊」的狀態在全部打完才用掉一層；
   * 後面還有被波及的人時目標那一擊另帶 AREA_MAIN_TAG（0km-FU1），功能的「用掉就結束」（abilities 的超頻、下一擊的 buff）看到它先不收。
   * 結果是目標那一擊的，splash 列出被波及的每一擊；目標那一擊沒有發生（aborted）就不波及
   */
  area?: { slots: number[] }
}

/**
 * 範圍的一擊共用的東西（attack 的 opts 物件當鍵；只有 run 自己設）：同一份傷害骰、全部打完才結束「到下一次攻擊」的狀態。
 * 用 WeakMap 而不是 opts 的欄位：處理函式另外組的 opts（反應的一擊）不會帶到
 */
interface StrikeShare {
  dice: number[]
}
const STRIKE_SHARE = new WeakMap<AttackOpts, StrikeShare>()

export interface AttackResult {
  /**
   * 這一擊沒有發生（攻擊者在擲骰之前退出了，或替身那一台被擊落、收走：run.gone；被 opts.cancel 取消；目標已經不在；
   * 機體的武器不能開火：停機或被打掉，hullWeaponBlock）。效果用 noteAttack 寫進 last，hit 留 undefined
   */
  aborted?: boolean
  hit: boolean
  /** 要害（超過迴避 margin 以上）。被擋下（negated）的一擊不算要害，是 false（0ky-B） */
  crit: boolean
  natural: number
  total: number
  evade: number
  /** 擲出來的傷害（還沒扣護甲） */
  raw: number
  /** 實際造成的量 */
  dealt: number
  /** 打在哪：hp、load、hull（被機體吃下：機體在場時整筆打在機體上，溢出丟掉）；none 是沒有效果（沒有橋的人吃神經傷害） */
  track: 'hp' | 'load' | 'hull' | 'none'
  wound: boolean
  /** 這一擊讓目標倒下 */
  downed: boolean
  /** 這一擊被改打到別的東西上（opts.redirect）：這份結果是那一台的；原本的目標不受影響，不發 attack.after */
  redirected?: boolean
  /** 命中了，但被 attack.hit 的處理函式擋下（out.negate）：沒有傷害、沒有重創、沒有推拉，也不算要害 */
  negated?: boolean
  /** 這一擊被 attack.before 的處理函式取消了（opts.cancel），值是那一句話；同時 aborted 也是 true */
  cancelled?: string
  /**
   * 這一擊被護衛擋下（M7-DD7）：from 是原本的目標（帶著 guard 狀態的人，沒有受影響），to 是替他挨這一擊的人；這份結果是 to 的。
   * attack.after 的 target 是 to。效果的 ctx.last 記下它（BattleEffectLast.swap），同一串後面 who: target 的效果改落在 to 身上
   */
  guard?: { from: string; to: string }
  /** 這一擊讓目標過載了（M7-skill-mech-a K10：傷害結算的這一段裡他的過載次數多了；被機體吃下、昏過去的那一次也算）。效果的 last.overloaded 讀它 */
  overloaded?: boolean
  /** 這一擊的命中擲了兩次（M7-skill-mech-a K4）：兩個骰面，natural 是取的那一個 */
  rolls?: [number, number]
  /** 被狀態的 on_attacked 擋下（效果 negate；0km-W1 G6-k）時，擋下它的狀態名字（negated 也是 true，沒打中的不寫） */
  negatedBy?: string
  /** 範圍的一擊（opts.area）：被波及的每一個人與那一擊的結果（照格子的順序）；目標那一擊的結果是外層這一份 */
  splash?: Array<{ unit: string; result: AttackResult }>
}

/** run.damage 的選項（攻擊帶過來的，與效果直接打的） */
export interface DamageOpts {
  pierce?: number
  /** 護甲的倍率（效果的 armor_mult：0.5 是護甲減半） */
  armorMult?: number
  /** 傷害類型自己帶的沉溺由呼叫的人決定（不另外加） */
  noSink?: boolean
  /** 打在機體上時給 hull.hit 的部位、要害、瞄準 */
  hullPart?: string
  crit?: boolean
  aimed?: boolean
  /** 這一筆自己帶的「造成的生命傷害 %」（AttackOpts.hpDealtPct；M7-DD3）：和做的人的修正合計一起夾 */
  hpDealtPct?: number
  /** 打出這一筆的武器與情境的標籤：給 hp_dealt_pct、hp_taken_pct 的修正看；tags 也帶進 damage.taken */
  weapon?: BattleWeapon
  tags?: string[]
}

export interface StatusOpts {
  by?: BattleUnit
  /** 幾個回合；沒寫照資料 */
  turns?: number
  /** 什麼時候結束；沒寫照資料 */
  until?: StatusUntil
  /** 這一筆自己的數字（蓋掉資料的預設） */
  data?: Record<string, number>
  /** 一次給幾層（M7-DD1）：沒寫是 1；疊上去之後夾在資料的 stacks_max */
  stacks?: number
  /** 這一次的回合開始發作（M7-DD1、M42）：逐鍵蓋掉資料的 turn_start */
  turnStart?: StatusTurnStart
  /**
   * 豁免（M7-DD1）：物件照它擲；'default' 用資料的 save（資料沒寫就不擲）；沒給不擲。
   * 效果 status 沒寫 save、傷害類型的 on_hit 給 'default'；功能自己擲過豁免的（掃射、壓制）不給
   */
  save?: StatusSave | 'default'
  /** 不看免疫、豁免、相反的狀態與首領的控制保護（過載的失去回合、閃斷） */
  force?: boolean
  /** 不記「某某：狀態名」那一拍（呼叫的人自己記一拍，例如 run.implantStatus 要寫是哪一件義體）；免疫擋下的那一拍照記 */
  quiet?: boolean
  /**
   * 給的那一刻的數字（樹階、等級、花掉的量；M7-DD2）：狀態帶著自己的效果（on_end、on_turn_start、on_attacked、on_hit_taken）時記在這一筆（BattleStatus.n），
   * 那些效果的公式照它算。效果 status 與技能的 apply 給；沒給的公式裡 tier 是 0。疊層時跟著給的人換成這一次的
   */
  n?: BattleEffectNumbers
  /**
   * 這一筆自己的每回合感載（M7-DD4；快駭的持續型）：記成 BattleStatus.dose，帶著的人每個自己的回合開始時照公式擲（run.statusDose）。
   * 疊層時換成這一次的；這一次沒給就留著原本的。有它的這一筆算持續傷害（dot），免疫 immune:dot 也照它擋
   */
  dose?: NonNullable<BattleStatus['dose']>
  /**
   * 改打的目標（M7-skill-mech-a K5，傀儡）：狀態帶 hijack 時，帶著的人下一次單點攻擊改打這個人（單位 id；記成 BattleStatus.aim）。
   * 疊層時換成這一次的；沒給就留著原本的
   */
  aim?: string
}

/** run.implantStatus 的選項（dev/adr/0015 第三節）。 */
export interface ImplantStatusOpts {
  /** 指定第幾件（implants 的索引）；最優先 */
  pick?: number
  /** 指定哪一種；沒有那一種就回傳 null */
  kind?: string
  by?: BattleUnit
  /** 幾個回合；沒寫照規則表 */
  turns?: number
  until?: StatusUntil
}

/** run.callIn 的選項。 */
export interface CallInOpts {
  /** 誰叫的（紀錄那一拍記他的角色）；沒寫就是沒有人（劇本、場地叫來的） */
  by?: BattleUnit
  /** 換掉叫人那一拍的句子（沒寫：「某某被叫來支援，下一輪開頭進場。」） */
  text?: string
}

/** 和人重疊的東西（無人機、砲塔）的標籤：機器（電磁加倍照這個算）。 */
const OVERLAY_TAGS: readonly string[] = ['machine']
/** 替身（和人重疊的東西自己開火時的攻擊者）的標籤。 */
const OVERLAY_STAND_IN_TAGS: readonly string[] = ['machine', 'overlay']

/**
 * 回灌的量（CORE_RULES 第 5 節；B094）：機體吃下的量 × 回灌比例，比例先化成整數百分比（四捨五入），再用整數算、.5 進位：
 * `pct = round(ratio × 100)`、`back = floor((soaked × pct + 50) / 100)`。
 */
export function hullBacklashOf(soaked: number, ratio: number): number {
  const pct = Math.round(ratio * 100)
  return Math.floor((soaked * pct + 50) / 100)
}

/**
 * attack.hit 的 out（處理函式改它）：negate 設成 true 擋下這一擊；negateLine 是擋下時取代通用句「X 擋下了這一擊，沒有受到傷害。」的那一拍
 * （功能給的完整一句，例：干擾武器寫「敵・X 的武器構裝被干擾，停用一個回合。」；tag 沒寫是 damage，data 併在核心那一拍的 target、amount 0、negated 後面）。
 * 好幾個處理函式都給 negateLine 時，最後給的算。wound 設成 false：重創改成一般的命中。0ky-B；dev/adr/0132
 */
export interface AttackHitOut {
  negate?: boolean
  wound?: boolean
  negateLine?: { text: string; tag?: string; data?: Record<string, unknown> }
}

/**
 * 紀錄裡這一擊的動詞（沒有給 opts.label 時）：近身的武器寫「攻擊」，其餘寫「射擊」（0ky-B）。
 * 近身＝武器有 melee 特性，或最遠只打得到 2 格（電擊鞭、鞭、費洛蒙霧：range [1, 2]，沒有 melee 特性，AI 的走位與傷害標籤照舊不當近戰）。
 * 只管紀錄的字；規則（近戰只能打近身、近戰的傷害標籤）照舊只看 melee 特性。
 */
export function strikeVerb(w: Pick<BattleWeapon, 'traits' | 'range'>): '攻擊' | '射擊' {
  return w.traits.includes('melee') || w.range[1] <= 2 ? '攻擊' : '射擊'
}

/** strikeVerb 會寫的兩個動詞（0ll-E）。 */
export const STRIKE_VERBS: readonly string[] = ['攻擊', '射擊']

/**
 * 紀錄裡「用」後面、目標前面那一段：武器名接動詞（opts.label，沒給照 strikeVerb）。打人與打無人機兩個開頭都用它（0ll-E）。
 * 武器名本身已經寫了動作就不再接，免得寫成「用定點射擊射擊」「用普通攻擊攻擊」：
 * 要接的是「攻擊」「射擊」（strikeVerb 的字，或 label 正好是其中一個）而武器名以「攻擊」或「射擊」結尾，或武器名正好以要接的字結尾。
 * 這時寫成「用定點射擊 阿蓮」。其餘照舊（「用手槍射擊」「用電擊爪攻擊」「用定點射擊掃射」「用普通攻擊監視攻擊」）。
 * 武器名是敵人構裝的名字（「定點射擊」），或技能的 strike 臨時武器（名字是技能名，例如「要害射擊」）。只管紀錄的字，規則不看。
 */
export function strikeWords(w: Pick<BattleWeapon, 'name' | 'traits' | 'range'>, label?: string): string {
  const verb = label ?? strikeVerb(w)
  const said = w.name.endsWith(verb) || (STRIKE_VERBS.includes(verb) && STRIKE_VERBS.some((v) => w.name.endsWith(v)))
  return said ? w.name : `${w.name}${verb}`
}

/**
 * 一擊的樣子（fx-1；dev/adr/0124）：命中、落空那一拍的 data 多帶的三個鍵。type 是實際打出去的傷害類型（特殊彈換過的照換過的），
 * melee 是武器有 melee 特性，area 是範圍的一擊（AREA_TAG）。只給特效與畫面讀，規則不看。
 */
function strikeLook(w: BattleWeapon, type: DamageType, tags: readonly string[]): { type: DamageType; melee?: true; area?: true } {
  return { type, ...(w.traits.includes('melee') ? { melee: true as const } : {}), ...(isAreaStrike(tags) ? { area: true as const } : {}) }
}

export class BattleRun implements BattleView {
  readonly mode: BattleMode
  readonly n: BattleNumbers
  /** 這一步的紀錄：一拍一句，帶事件的標籤 */
  readonly beats: TimelineBeat[] = []
  /** 這一步裡每一個行動做出來的那幾拍（performAction 記、草稿帶成 Report.acts；fx-1）。不是戰鬥狀態，不存檔 */
  readonly acts: ReportAct[] = []
  private exposedQueue: string[] = []
  private flushing = false
  /** 正在問 cover_level 的修正：修正的條件裡又問有效遮蔽時（in_cover）回答那一格本身的，不然會問不完 */
  private askingCover = false
  /** 這一步裡剛失去回合的那個人（beginTurn 設、advance 在發他的 turn.end 時用：帶 lost: true）。不是戰鬥狀態，不存檔 */
  skippedTurn?: string
  /** 開場的那一刻：setupBattle 發 battle.start 的期間是 true（sitOut 只在這時候能用）。不是戰鬥狀態，不存檔 */
  opening = false
  /** 正在做的事（誰、帶哪些標籤）：withActing 推進來、做完拿掉；overload 掛點的 tags 讀它。不是戰鬥狀態，不存檔（M7-skill-keys K13） */
  private acting: Array<{ unit: string; tags: string[] }> = []
  /** 正在做反應（run.reaction 包著的）的層數。不是戰鬥狀態，不存檔（M7-DD2） */
  private reactDepth = 0
  /** 正在擲命中之前的那幾擊（on_attacked 的效果 negate 找它；0km-W1 G6-k）：最裡面的在最後 */
  private strikes: Array<{ attacker: BattleUnit; target: BattleUnit; negate?: string }> = []

  /**
   * 正在做反應嗎（M7-DD2，dev/adr/0049）：技能的反應（features/abilities 的 do）、狀態的 on_attacked、on_hit_taken 做效果的期間是 true。
   * 這段時間裡發生的攻擊與傷害不再觸發反應，也不再觸發狀態的 on_attacked、on_hit_taken（反擊不會引來反擊）。兩邊都問這一個
   */
  get reacting(): boolean {
    return this.reactDepth > 0
  }

  /** 把 fn 當成反應來做（M7-DD2）：做的期間 run.reacting 是 true；可以疊，做完（丟錯也一樣）還原。 */
  reaction<T>(fn: () => T): T {
    this.reactDepth += 1
    try {
      return fn()
    } finally {
      this.reactDepth -= 1
    }
  }

  /**
   * 讓 unit 帶著這些標籤做一件事（M7-skill-keys K13）：fn 裡 unit 讓別人過載時，overload 掛點帶 tags（反應分得出「神經快駭讓目標過載」）。
   * performAction 把行動本身與 action.done 包在裡面（行動的標籤）；持續型快駭每回合跳的時候由 hack 包（施放時的標籤）。可以疊：問的是最裡層的那一件。
   */
  withActing<T>(unit: BattleUnit, tags: readonly string[], fn: () => T): T {
    this.acting.push({ unit: unit.id, tags: [...tags] })
    try {
      return fn()
    } finally {
      this.acting.pop()
    }
  }

  /** 這個人正在做的事的標籤（最裡層的那一件）；他現在沒有在做事（或沒給人）是空的。 */
  actingTags(u?: BattleUnit): string[] {
    if (!u) return []
    for (let i = this.acting.length - 1; i >= 0; i--) if (this.acting[i]!.unit === u.id) return [...this.acting[i]!.tags]
    return []
  }

  /** battle 是工作副本：呼叫的人先複製好；state 是這一步開始時的遊戲狀態，只讀。 */
  constructor(readonly k: BattleKernel, readonly state: GameState, readonly battle: BattleState) {
    const mode = modeOf(k.content, battle.mode)
    if (!mode) throw new Error(`沒有 ${battle.mode} 這個戰場`)
    this.mode = mode
    this.n = mode.numbers
  }

  // ---- 查詢 ----

  get over(): boolean {
    return !!this.battle.result
  }

  unit(id: string): BattleUnit {
    const u = this.battle.units[id]
    if (!u) throw new Error(`這場戰鬥沒有 ${id} 這個單位`)
    return u
  }

  current(): BattleUnit | undefined {
    return currentUnit(this.battle)
  }

  /** 這一方現在叫得到的候補（BattleView.bench）：每個來源合起來，去重，已經在這一場裡的不列。 */
  bench(side: BattleSide): BenchEntry[] {
    return this.k.battle.benchOf(this.state, this.battle, side)
  }

  statusRule(id: string): BattleStatusRule {
    const r = statusRuleOf(this.k.content, id)
    if (!r) throw new Error(`沒有 ${id} 這個狀態`)
    return r
  }

  // ---- 骰子：從（存檔的種子、游標、戰鬥 id、第幾次）導出；同一個狀態、同一串行動，骰面一定一樣 ----

  private rng() {
    return deriveRng(this.state.rng, `battle/${this.battle.id}/${this.battle.rolls++}`)
  }

  roll(count: number, sides: number): number[] {
    const r = this.rng()
    return Array.from({ length: Math.max(0, count) }, () => r.int(1, sides))
  }

  d20(): number {
    return this.roll(1, 20)[0]!
  }

  d6(count: number): number {
    return this.roll(count, 6).reduce((a, b) => a + b, 0)
  }

  /** 0～1 的亂數（AI 的加權抽選、擲部位） */
  rand(): number {
    return this.rng().next()
  }

  /** 加權抽一個；權重都不是正的回傳 undefined。 */
  pick<T>(items: readonly T[], weight: (item: T) => number): T | undefined {
    const ws = items.map((x) => Math.max(0, weight(x)))
    const total = ws.reduce((a, b) => a + b, 0)
    if (total <= 0) return undefined
    let r = this.rand() * total
    for (let i = 0; i < items.length; i++) {
      r -= ws[i]!
      if (r < 0) return items[i]
    }
    return items[items.length - 1]
  }

  // ---- 紀錄 ----

  /** 記一拍。tag 是事件（BATTLE_EVENTS），data 是事件的數字與對象。 */
  say(text: string, tag?: string, data?: Record<string, unknown>, by?: BattleUnit, roll?: CheckRoll): void {
    this.beats.push({ layer: this.mode.layer, text, ...(by?.actor ? { actor: by.actor } : {}), ...(roll ? { roll } : {}), ...(tag ? { tag } : {}), ...(data ? { data } : {}) })
  }

  // ---- 修正 ----

  /** 一個數字的所有加減：狀態、餘韻、重傷，加上功能註冊的修正（技能、義體、特質）。base：這個數字在修正之前是多少（只有 action_ap 會給）。 */
  mods(kind: ModKind, unit: BattleUnit, other?: BattleUnit, weapon?: BattleWeapon, tags: string[] = [], base?: number): RollPart[] {
    return this.modsWith(kind, unit, other, weapon, tags, base)
  }

  /** mods 的本體；check（這次檢定的屬性與基本功）只有 save 帶（ModQuery.attr、skill；M7-perk-stats）。 */
  private modsWith(kind: ModKind, unit: BattleUnit, other: BattleUnit | undefined, weapon: BattleWeapon | undefined, tags: string[], base: number | undefined, check?: { attr: AttrId; skill?: SkillId }): RollPart[] {
    const out: RollPart[] = []
    for (const s of unit.statuses) {
      const rule = statusRuleOf(this.k.content, s.id)
      const v = statusMod(rule, s, kind, tags)
      if (v) out.push({ label: rule?.name ?? s.id, value: v, source: 'status' })
    }
    if (kind === 'hit' || kind === 'evade' || kind === 'save') {
      // 餘韻每一層：現實是全屬性 −2（檢定 −1），內海是檢定 +1（CORE_RULES 4.2 節）
      if (unit.layers > 0 && this.mode.afterglow.roll) out.push({ label: '餘韻', value: unit.layers * this.afterglowPer(unit, this.mode.afterglow.roll), source: 'afterglow' })
    }
    // 重傷：生命值低於一半，所有檢定 −2（CORE_RULES 4.1 節）。迴避是對方檢定的目標值，不是自己的檢定，不扣。
    // 帶著標籤 ignore_wound_penalty 的人（痛覺編輯器）不算（M4-core-gaps 第 1 項；被動效果的 { unit_tag } 給）
    if ((kind === 'hit' || kind === 'save') && isWounded(unit) && !unit.tags.includes(IGNORE_WOUND_PENALTY)) out.push({ label: '重傷', value: -2, source: 'condition' })
    out.push(...this.k.battle.modifiers({ kind, view: this, unit, ...(other ? { other } : {}), ...(weapon ? { weapon } : {}), tags, ...(base !== undefined ? { base } : {}), ...(check ? { attr: check.attr, ...(check.skill ? { skill: check.skill } : {}) } : {}) }))
    return out.filter((p) => p.value !== 0)
  }

  /**
   * 這個單位擲一次戰鬥裡的檢定時，情境裡有哪些標籤（BattleView.checkTags；M7-perk-stats，dev/adr/0041 第四節）。
   * 軌道值以單位當下的為準：重傷看單位的生命，同步檔位看單位帶的 sync:<檔>；功能登記的（k.stats.addCheckTags）以 battle: true 問，
   * 讀角色身上軌道值的 provider 那時候不發。單位沒有角色（雜魚、無人機）就只有核心這幾個
   */
  checkTags(unit: BattleUnit, tags: readonly string[] = [], other?: BattleUnit, check?: { attr: AttrId; skill?: SkillId }): string[] {
    const out = [...tags]
    const add = (t: string): void => { if (t !== '' && !out.includes(t)) out.push(t) }
    if (this.mode.layer === 'net') add(NET_TAG)
    if (isWounded(unit)) add(HURT_TAG)
    for (const t of unit.tags) {
      if (!t.startsWith('sync:')) continue
      add(t)
      const g = t.slice('sync:'.length)
      if (isSyncGear(g) && syncGearIndex(g) >= syncGearIndex('deep')) add(SYNC_DEEP_TAG)
    }
    if (unit.actor && this.state.actors[unit.actor]) {
      // 沒有給是哪一項檢定時以定力問（戰鬥裡的豁免最常用的；登記的 provider 答的是情境，多半不看屬性）
      const ctx = { attr: check?.attr ?? ('resolve' as AttrId), ...(check?.skill ? { skill: check.skill } : {}), tags: [...out], ...(other?.actor ? { target: other.actor } : {}), battle: true as const }
      for (const t of this.k.stats.checkTags(this.state, unit.actor, ctx)) add(t)
    }
    return out
  }

  /**
   * 每層餘韻的一個數字（檢定加減、造成感載的百分比）：帶著標籤 afterglow_double 的人，正的（正面效果）加倍，負的照舊
   * （CORE_RULES 4.3 節 80～99「餘韻的正面效果加倍」；LEWD_SYSTEM 渴求；M4-core-gaps 第 8 項）。
   * 帶著標籤 afterglow_none 的人，正的一律是 0（冰后「餘韻沒有正面」；優先於 afterglow_double），負的照舊
   * （M7-tuning-engine E9；M7-tuning-core 從 features/tuning 的戰鬥修正搬回這裡，dev/adr/0061 第二節）。
   */
  afterglowPer(u: BattleUnit, n: number): number {
    if (n > 0 && u.tags.includes(AFTERGLOW_NONE)) return 0
    return n > 0 && u.tags.includes(AFTERGLOW_DOUBLE) ? n * 2 : n
  }

  /** 帶著「不能換位」的狀態嗎。 */
  cannotMove(u: BattleUnit): boolean {
    return u.statuses.some((s) => statusRuleOf(this.k.content, s.id)?.noMove)
  }

  /** 被釘在那一格嗎（帶著 hold_slot 的狀態：不補位、隊友不能和他換位；M7-skill-keys K13）。 */
  holdsSlot(u: BattleUnit): boolean {
    return u.statuses.some((s) => statusRuleOf(this.k.content, s.id)?.holdSlot)
  }

  /**
   * 這個單位現在吃到幾級遮蔽：他站的那一格本身的（煙霧算至少半掩體），加上 cover_level 的修正，夾在 0～2；開著機體的人永遠 0。
   * 加上去的級數只影響「算幾級」（迴避、暴露、AI、條件），不改那一格的遮蔽本身：遮蔽的耐久、被打穿、被拆都只看那一格自己的。
   */
  coverOf(u: BattleUnit): CoverLevel {
    const base = coverOf(this.battle, u)
    if (u.hull || this.askingCover || !onField(u) || this.isStandIn(u)) return base
    this.askingCover = true
    let bonus = 0
    try {
      bonus = sum(this.mods('cover_level', u))
    } finally {
      this.askingCover = false
    }
    return clamp(base + bonus, 0, 2) as CoverLevel
  }

  /** 站在暴露的格子上：有效遮蔽是 0。 */
  isExposed(u: BattleUnit): boolean {
    return onField(u) && this.coverOf(u) === 0
  }

  /** 攻擊的人不吃黑暗：有夜視的標籤，或 see_dark 的修正大於 0（other 是他的目標）。 */
  seesDark(by: BattleUnit, other?: BattleUnit): boolean {
    return by.tags.includes('night_vision') || sum(this.mods('see_dark', by, other)) > 0
  }

  /** 迴避 = 基礎（單位身上算好的）＋ 那一格的遮蔽 ＋ 黑暗 ＋ 修正。by 是攻擊的人（有夜視或 see_dark 的不算黑暗）。 */
  evadeOf(target: BattleUnit, by?: BattleUnit, o: { coverShift?: number; extra?: number } = {}): { total: number; parts: RollPart[]; cover: number } {
    const level = clamp(this.coverOf(target) - (o.coverShift ?? 0), 0, 2)
    const cover = this.n.coverBonus[level] ?? 0
    const parts: RollPart[] = [{ label: '迴避', value: target.evade, source: 'base' }]
    if (cover) parts.push({ label: this.mode.coverNames[level]!, value: cover, source: 'cover' })
    if (this.battle.field.dark && !(by && this.seesDark(by, target))) parts.push({ label: '黑暗', value: this.n.darkEvade, source: 'field' })
    if (o.extra) parts.push({ label: '掩護', value: o.extra, source: 'skill' })
    parts.push(...this.mods('evade', target, by))
    return { total: sum(parts), parts, cover }
  }

  /** 命中的所有加值（不含骰面）。 */
  hitParts(attacker: BattleUnit, target: BattleUnit, w: BattleWeapon, o: AttackOpts = {}): RollPart[] {
    const tags = o.tags ?? []
    const aimed = !!o.aimed || w.traits.includes('aimed')
    return [
      { label: w.name, value: w.hit, source: 'weapon' },
      { label: '距離', value: rangeMod(this.n, attacker, target, w), source: 'range' },
      ...(aimed ? [{ label: '瞄準', value: this.n.aimedHit, source: 'aim' }] : []),
      ...(o.hit ? [{ label: o.label ?? '加值', value: o.hit, source: 'skill' }] : []),
      ...this.mods('hit', attacker, target, w, aimed ? [...tags, 'aimed'] : tags),
      ...this.mods('hit_against', target, attacker, w, tags),
    ].filter((p) => p.value !== 0)
  }

  /** 命中率（%），夾在 5～95：畫面的提示與 AI 的打分用，不擲骰。 */
  hitChance(attacker: BattleUnit, target: BattleUnit, w: BattleWeapon | undefined = wielded(attacker), o: AttackOpts = {}): number {
    if (!w) return 0
    const need = this.evadeOf(target, attacker, { coverShift: o.coverShift, extra: o.evade }).total - sum(this.hitParts(attacker, target, w, o))
    const p = clamp((21 - need) * 5, 5, 95)
    // 優勢與劣勢（M7-skill-mech-a K4）：兩次取高是 1 −（1 − p）²，取低是 p²（四捨五入到整數，再夾 5～95）
    const adv = this.advOf(attacker, target, w, o)
    if (adv === 0) return p
    const q = p / 100
    return clamp(Math.round((adv > 0 ? 1 - (1 - q) * (1 - q) : q * q) * 100), 5, 95)
  }

  // ---- 花費 ----

  /** 花行動點與其他的池。不夠就丟錯（核心在行動之前已經檢查過；反應與技能自己花的要先看夠不夠）。 */
  spend(u: BattleUnit, cost: { ap?: number; [pool: string]: number | undefined }): void {
    for (const [key, v] of Object.entries(cost)) {
      if (!v) continue
      const pool = key === 'ap' ? u.ap : u.pools[key]
      if (!pool || pool.now < v) throw new Error(`${u.name} 的${poolName(key)}不夠（要 ${v}）`)
      pool.now -= v
    }
  }

  canAfford(u: BattleUnit, cost: { ap?: number; [pool: string]: number | undefined }): boolean {
    return Object.entries(cost).every(([key, v]) => !v || ((key === 'ap' ? u.ap : u.pools[key])?.now ?? 0) >= v)
  }

  /** 退還行動點（不超過上限）。 */
  refund(u: BattleUnit, ap: number): void {
    u.ap.now = Math.min(u.ap.max, u.ap.now + ap)
  }

  // ---- 攻擊（COMBAT_SYSTEM 第 3～6 節） ----

  /**
   * 一次攻擊：擲命中 → 要害 → 傷害骰 → 遮蔽受損 → 照傷害類型打在生命或感載上 → 重創 → 推拉。
   * 行動點由行動自己（或核心）扣；彈匣在這裡扣（o.spend，預設 1 格）。
   */
  attack(attacker: BattleUnit, aimedAt: BattleUnit, o: AttackOpts = {}): AttackResult {
    // 範圍（0km-W1 G3）：目標那一擊與被波及的每一擊（areaAttack 再一擊一擊叫回這裡，那幾份 opts 不帶 area）
    if (o.area?.slots.length) return this.areaAttack(attacker, aimedAt, o)
    // 範圍的一擊共用的傷害骰（areaAttack 設的；沒有就是一般的一擊）
    const share = STRIKE_SHARE.get(o)
    // 護衛（M7-DD7）會在擲命中之前把目標換成替他挨打的人：target 是實際挨這一擊的人
    let target = aimedAt
    // 目標是替身（和人重疊的東西自己開火時的攻擊者；反應打回去）：改走 attackOverlay，打的是那一台的耐久（dev/adr/0015 第三節）。
    // 那一台已經被擊落或收走了，這一擊就沒有發生（不會當成打人）
    if (this.isStandIn(target)) {
      const hung = this.battle.overlays.find((x) => x.id === target.ext.overlay)
      return hung ? this.attackOverlay(attacker, hung, o) : { hit: false, crit: false, natural: 0, total: 0, evade: 0, raw: 0, dealt: 0, track: 'none', wound: false, downed: false, aborted: true }
    }
    const w = o.weapon ?? wielded(attacker)
    if (!w) throw new Error(`${attacker.name} 手上沒有武器`)
    const none: AttackResult = { hit: false, crit: false, natural: 0, total: 0, evade: 0, raw: 0, dealt: 0, track: 'none', wound: false, downed: false }
    // 機體的武器不能開火（停機、被打掉）：這一擊沒有發生，不扣彈匣、不擲骰、不發掛點（行動的條件已經擋過；技能與監視直接叫 attack 時在這裡擋）
    if (this.hullJammed(attacker, w, target.id)) return { ...none, aborted: true }
    const spend = o.spend ?? 1
    if (w.mag && spend > 0) w.mag.now = Math.max(0, w.mag.now - spend)
    const opts: AttackOpts = { ...o, tags: [...(o.tags ?? [])] }
    if (share) STRIKE_SHARE.set(opts, share)
    // 改打（M7-skill-mech-a K5，傀儡）：帶著 hijack 狀態的人這一次單點攻擊改打狀態的 aim（可以是他自己的隊友）；用掉一層
    const hijacked = this.hijackOf(attacker, target, opts.tags)
    if (hijacked) target = hijacked
    // 被瞄準的人（M7-skill-mech-a K3）：護衛改打之前的那一個。「到下一次被攻擊」的狀態看他，先記下這一擊之前就帶著的
    const aimedUnit = target
    const attackedHeld = aimedUnit.statuses.filter((st) => st.until.at === 'attacked')
    // 花 2 格以上彈匣的一擊（連射、掃射）帶 burst：反應、修正、掛點都看得到（M7-DD3，GD3）
    if (w.mag && spend >= 2 && !opts.tags!.includes(BURST_TAG)) opts.tags!.push(BURST_TAG)
    // redirect 第一個設的算數：設過之後，後面的處理函式再寫不會蓋掉它
    let redirect = opts.redirect
    Object.defineProperty(opts, 'redirect', { enumerable: true, configurable: true, get: () => redirect, set: (v: AttackOpts['redirect']) => { if (!redirect && v) redirect = v } })
    // 反應在擲骰之前（掩護射擊、小心後面！）：可以改這一擊的加減，也可能先把攻擊的人打倒
    this.k.battle.emit('attack.before', { run: this, attacker, target, weapon: w, opts })
    if (opts.cancel !== undefined) return this.cancelStrike(attacker, target, w, opts, { ...none, aborted: true })
    // 攻擊的人在反應裡被打下來了（替身是那一台被擊落或收走）：這一擊沒有發生
    if (this.gone(attacker) || target.out || this.over) return { ...none, aborted: true }
    // 護衛（M7-DD7）：沒有改打掛著的東西時，帶著 guard 的人被單點攻擊，這一擊改打替他挨打的人（之後的 on_attacked、命中、傷害都是那個人的）
    let guarded: BattleUnit | undefined
    if (!(opts.redirect && this.battle.overlays.some((x) => x.id === opts.redirect!.overlay && !x.down))) {
      const g = this.guardSwap(attacker, target, opts.tags)
      if (g) {
        guarded = target
        target = g
      }
    }
    // 被攻擊的人身上狀態的 on_attacked（M7-DD2）：反應之後、擲命中之前；反擊把攻擊的人打下來了，這一擊一樣沒有發生。
    // 效果 negate（0km-W1 G6-k，誘餌）在這裡讓這一擊不算：照樣擲命中（骰序不變、範圍的一擊照樣共用這一顆），打中了也沒有傷害
    const frame: { attacker: BattleUnit; target: BattleUnit; negate?: string } = { attacker, target }
    this.strikes.push(frame)
    let reacted: boolean
    try {
      reacted = this.statusReact(target, 'attacked', attacker, opts.tags)
    } finally {
      this.strikes.pop()
    }
    if (reacted) {
      if (this.gone(attacker) || target.out || this.over) return { ...none, aborted: true }
    }
    const negatedBy = frame.negate
    // 改打掛著的東西（擋槍）：照它的迴避與護甲算，原本的目標不受影響；彈匣上面已經扣過了，不再扣。結算之後發 attack.redirected（不發 attack.after）
    const diverted = opts.redirect ? this.battle.overlays.find((x) => x.id === opts.redirect!.overlay && !x.down) : undefined
    if (diverted) {
      const result: AttackResult = { ...this.strikeOverlay(attacker, diverted, { ...opts, redirect: undefined, spend: 0 }), redirected: true }
      if (!share) this.endAttackStatuses(attacker)
      this.k.battle.emit('attack.redirected', { run: this, attacker, target, overlay: diverted, weapon: w, opts, result })
      return result
    }

    const aimed = !!opts.aimed || w.traits.includes('aimed')
    const tags = aimed ? [...opts.tags!, 'aimed'] : opts.tags!
    // 傷害類型當標籤（0km-W1 G6-g）：問傷害的修正（damage、damage_taken）時多帶 type:<id>；近戰的一擊另帶 melee（被打的人那一邊的修正看得到）
    const typeId = opts.type ?? w.type
    const dmgTags = [...tags, `type:${typeId}`, ...(w.traits.includes('melee') && !tags.includes('melee') ? ['melee'] : [])]
    // 「到被命中一次」（until: next_hit；0km-W1 G6-b）：擲命中之前就帶著的，這一擊命中了就用掉一層
    const hitHeld = target.statuses.filter((st) => st.until.at === 'hit')
    const parts = this.hitParts(attacker, target, w, opts)
    const ev = this.evadeOf(target, attacker, { coverShift: opts.coverShift, extra: opts.evade })
    // 優勢與劣勢（M7-skill-mech-a K4）：只看正負；給了 natural 的不看。只有正負不是 0 才多擲一顆，原本的骰序不變
    const adv = opts.natural === undefined ? this.advOf(attacker, target, w, opts) : 0
    let rolls: [number, number] | undefined
    let natural: number
    if (opts.natural !== undefined) natural = opts.natural
    else if (adv !== 0) {
      rolls = [this.d20(), this.d20()]
      natural = adv > 0 ? Math.max(...rolls) : Math.min(...rolls)
    } else natural = this.d20()
    const total = natural + sum(parts)
    // 自然 20 一定命中，自然 1 一定失手
    const hit = natural === 20 || (natural !== 1 && total >= ev.total)
    const margin = this.n.critMargin + (opts.critMargin ?? 0) + sum(this.mods('crit_margin', attacker, target, w, tags)) + sum(this.mods('crit_margin_against', target, attacker, w, dmgTags))
    // 要害：超過迴避 margin 以上。被擋下（negate）的一擊不算要害（0ky-B；dev/adr/0132）：沒有傷害、沒有重創，要害多的那一顆骰沒有地方用，
    // 紀錄不寫「要害！」、結果的 crit 是 false、傷害骰不多擲那一顆。問 attack.hit 之前就確定擋下的（狀態的 negate：誘餌）在掛點裡就不算
    let crit = hit && !negatedBy && (!!opts.autoCrit || total - ev.total >= margin)
    // 重創：自然 20，或瞄準過的射擊打出要害
    let wound = hit && !opts.noWound && (natural === 20 || (crit && aimed))
    // 命中確定、傷害還沒算：處理函式可以擋下這一擊（negate，可以帶取代通用句的那一拍 negateLine），或把重創改成一般的命中（wound = false）
    const hitOut: AttackHitOut = negatedBy ? { negate: true } : {}
    if (hit) {
      this.k.battle.emit('attack.hit', { run: this, attacker, target, weapon: w, opts, roll: { natural, total, evade: ev.total, crit, wound }, out: hitOut })
      if (hitOut.wound === false) wound = false
    }
    const negated = hit && !!hitOut.negate
    if (negated) {
      wound = false
      crit = false
    }
    const baseDice = w.far && distance(attacker, target) > w.far.beyond ? w.far.dice : w.dice
    // 這一擊的傷害類型自己帶的骰數（電磁與熱能的武器少一顆；COMBAT_SYSTEM 第 4 節）：照實際打出去的類型（特殊彈換了類型就照換過的）
    const typeDice = damageTypeOf(this.k.content, typeId).dice ?? 0
    // 要害多一顆；雜兵不擲部位，重創直接多一顆
    const dice = Math.max(1, baseDice + typeDice + (opts.dice ?? 0) + sum(this.mods('dice', attacker, target, w, tags)) + (crit ? 1 : 0) + (wound && target.rank === 'minion' ? 1 : 0))
    // 範圍的一擊（0km-W1 G3）：傷害骰擲一次，每一擊取前面 dice 顆（不夠的接著擲）
    const rolled = share ? this.sharedDice(share, dice) : this.d6(dice)
    const raw = Math.max(0, rolled + w.flat + (opts.damage ?? 0) + sum(this.mods('damage', attacker, target, w, dmgTags)) + sum(this.mods('damage_taken', target, attacker, w, dmgTags)))

    const roll: CheckRoll = {
      dice: '1d20', natural, parts, total, dc: ev.total, margin: total - ev.total,
      degree: natural === 1 ? 'fumble' : crit ? 'critical' : hit ? 'success' : 'fail',
      verdict: verdictOf(natural === 1 ? 'fumble' : crit ? 'critical' : hit ? 'success' : 'fail', total - ev.total),
      // 這一擊用的是哪個屬性與基本功（武器的；無人機的武器是操作者的操縱）
      attr: w.attr, skill: w.skill,
    }
    const head = `${unitTag(attacker)} 用${strikeWords(w, opts.label)} ${unitTag(target)}：`
    // 被護衛改打時，命中、落空那一拍帶 guard（原本的目標；M7-small-1，UI-BATTLE-TOKEN-2 的 UT2-1 (b)）：介面不必照前後兩拍接起來
    const ids = { attacker: attacker.id, target: target.id, weapon: w.class, ...(guarded ? { guard: guarded.id } : {}) }
    // 命中、落空那一拍帶這一擊的樣子（fx-1）：傷害類型、近戰、範圍。特效照它分屬性與動作，規則不看
    const look = strikeLook(w, opts.type ?? w.type, tags)
    let result: AttackResult = { ...none, hit, crit, natural, total, evade: ev.total, raw: hit ? raw : 0, wound, ...(guarded ? { guard: { from: guarded.id, to: target.id } } : {}), ...(rolls ? { rolls } : {}) }
    // 擲兩次的一擊（M7-skill-mech-a K4）：命中、落空那一拍帶 rolls 與 adv（正是優勢、負是劣勢）
    const advData = rolls ? { rolls, adv: adv > 0 ? 1 : -1 } : {}
    // 這一擊讓目標過載了嗎（M7-skill-mech-a K10）：傷害結算前後比他的過載次數
    const overloadsBefore = target.uses[OVERLOADS] ?? 0
    if (!hit) {
      const blocked = natural !== 1 && ev.cover > 0 && total >= ev.total - ev.cover
      this.say(`${head}${natural === 1 ? '自然 1，失手。' : blocked ? `被${this.mode.coverWord}擋下。` : '沒打中。'}`, 'miss', { ...ids, ...look, natural, blocked, ...advData }, attacker, roll)
    } else {
      this.say(`${head}${natural === 20 ? '自然 20！' : crit ? '要害！' : '命中。'}`, crit ? 'crit' : 'hit', { ...ids, ...look, natural, ...advData }, attacker, roll)
      if (negated) {
        // 擋下的那一句：處理函式給了 negateLine（干擾：停用了哪一類構裝）就照它寫，沒給是通用句（0ky-B）
        const line = hitOut.negateLine
        const data = { target: target.id, type: typeId, amount: 0, negated: true, ...(negatedBy ? { negated_by: negatedBy } : {}) }
        if (line) this.say(line.text, line.tag ?? 'damage', { ...data, ...line.data }, attacker)
        else this.say(`${unitTag(target)}${negatedBy ? `：${negatedBy}` : ' '}擋下了這一擊，沒有受到傷害。`, 'damage', data, attacker)
        result = { ...result, negated: true, ...(negatedBy ? { negatedBy } : {}) }
      } else {
        const before = !!target.out
        // 打在機體上時 hull.hit 帶 aimed（AttackOpts.aimed、武器的 aimed 特性、tags 含 aimed 三者任一；審查可選 14）
        const hullAimed = aimed || !!opts.tags?.includes('aimed')
        const d = this.damage(target, raw, opts.type ?? w.type, attacker, { pierce: w.pierce + (opts.pierce ?? 0) + sum(this.mods('pierce', attacker, target, w, tags)), ...(opts.armorMult !== undefined ? { armorMult: opts.armorMult } : {}), ...(opts.noSink ? { noSink: true } : {}), ...(opts.hullPart !== undefined ? { hullPart: opts.hullPart } : {}), crit, ...(hullAimed ? { aimed: true } : {}), ...(opts.hpDealtPct ? { hpDealtPct: opts.hpDealtPct } : {}), weapon: w, tags })
        result = { ...result, dealt: d.dealt, track: d.track, downed: !before && !!target.out }
        // 打在機體上的那一擊不擲重創：機師的身體沒有挨到（部位由 hull.hit 的 part 與 crit 交給功能；COMBAT_SYSTEM 9.4 節「部位」）
        if (wound && target.rank !== 'minion' && !target.out && d.dealt > 0 && d.track !== 'hull') this.k.battle.emit('wound', { run: this, attacker, target, aimed, ...(opts.part ? { part: opts.part } : {}) })
        // 被命中一次（next_hit）：傷害擋到 0、被機體吃下也算；被擋下（negate）的不算
        for (const st of hitHeld) if (target.statuses.includes(st) && st.until.at === 'hit') this.expireStatus(target, st.id, !!target.out, 1)
      }
    }
    // 任何攻擊都會傷到目標那一格的遮蔽，不管有沒有打中人：這一擊的傷害骰 × 武器的遮蔽倍率
    const mult = Math.max(w.coverMult, opts.coverMultMin ?? 0) * (opts.coverMultX ?? 1)
    if (!opts.noCoverDamage && mult > 0 && target.slot >= 1) this.hurtCover(target.side, target.slot, rolled * mult, attacker)
    if ((target.uses[OVERLOADS] ?? 0) > overloadsBefore) result = { ...result, overloaded: true }
    // 推與拉（霰彈把人往後推一格、電擊鞭把人拉近一格）
    if (hit && !target.out && result.dealt > 0) {
      if (w.traits.includes('push')) this.shift(target, +1, attacker)
      else if (w.traits.includes('pull')) this.shift(target, -1, attacker)
    }
    // 範圍的一擊：「到下一次攻擊」的狀態等全部打完（areaAttack）才用掉
    if (!share) this.endAttackStatuses(attacker)
    this.k.battle.emit('attack.after', { run: this, attacker, target, weapon: w, opts, result })
    // 沒打中之後（M7-skill-mech-a K3）：被打的人身上狀態的 on_missed（看錯人囉的反擊）；被護衛改打的那一擊，被瞄準的人沒有被打，不算
    if (!hit && !guarded && !this.over && !this.gone(attacker)) this.statusReact(target, 'missed', attacker, opts.tags)
    // 「到下一次被攻擊」的狀態（until: next_attacked）：這一擊之前就帶著的用掉一層
    this.endAttackedStatuses(aimedUnit, attacker, attackedHeld)
    return result
  }

  /**
   * 範圍的一擊（opts.area；0km-W1 G3，dev/adr/0126）：被波及的人先定下來（目標那一擊打倒人會補位），打目標（單點的一擊：護衛、改打照舊），
   * 再用同一顆 d20、同一份傷害骰一個一個打被波及的人（帶 AREA_TAG、AREA_SPLASH_TAG，不扣彈匣、不轉護衛）。目標那一擊沒有發生、戰鬥分出結果、
   * 攻擊的人退出就不再往下打；已經挨過這一擊的人（護衛替目標挨打、本來就站在波及的格子上）不再打一次。全部打完才結束「到下一次攻擊」的狀態。
   */
  private areaAttack(attacker: BattleUnit, aimedAt: BattleUnit, o: AttackOpts): AttackResult {
    // 被波及的那幾擊不帶：改打、取消、部位（只有目標那一擊是指定的）
    const rest: AttackOpts = { ...o }
    for (const key of ['area', 'redirect', 'cancel', 'cancelData', 'part', 'hullPart'] as const) delete rest[key]
    const side = aimedAt.side
    const victims = [...new Set(o.area!.slots)].sort((a, b) => a - b).flatMap((slot) => {
      const u = slot === aimedAt.slot ? undefined : unitAt(this.battle, side, slot)
      return u && u !== aimedAt && !u.out && !this.isStandIn(u) ? [u] : []
    })
    const share: StrikeShare = { dice: [] }
    const mainOpts: AttackOpts = { ...o }
    delete mainOpts.area
    // 後面還有被波及的人：目標那一擊帶 AREA_MAIN_TAG，功能的「用掉就結束」（超頻的下一擊）等整個範圍打完才收
    if (victims.length) mainOpts.tags = [...(o.tags ?? []).filter((t) => t !== AREA_MAIN_TAG), AREA_MAIN_TAG]
    STRIKE_SHARE.set(mainOpts, share)
    const main = this.attack(attacker, aimedAt, mainOpts)
    if (main.aborted) return main
    const w = o.weapon ?? wielded(attacker)
    const struck = new Set([main.guard?.to ?? aimedAt.id])
    const tags = [...(o.tags ?? []).filter((t) => t !== AREA_TAG && t !== AREA_SPLASH_TAG), AREA_TAG, AREA_SPLASH_TAG]
    if (w?.mag && (o.spend ?? 1) >= 2 && !tags.includes(BURST_TAG)) tags.push(BURST_TAG)
    const splash: Array<{ unit: string; result: AttackResult }> = []
    for (const v of victims) {
      if (this.over || this.gone(attacker)) break
      if (v.out || v.slot < 1 || struck.has(v.id)) continue
      struck.add(v.id)
      const so: AttackOpts = { ...rest, natural: main.natural, spend: 0, tags: [...tags] }
      STRIKE_SHARE.set(so, share)
      splash.push({ unit: v.id, result: this.attack(attacker, v, so) })
    }
    this.endAttackStatuses(attacker)
    return splash.length ? { ...main, splash } : main
  }

  /** 範圍的一擊共用的傷害骰：取前面 n 顆的合計，不夠的接著擲（擲出來的留給後面的人）。 */
  private sharedDice(share: StrikeShare, n: number): number {
    if (share.dice.length < n) share.dice.push(...this.roll(n - share.dice.length, 6))
    return share.dice.slice(0, n).reduce((a, b) => a + b, 0)
  }

  /**
   * 讓正在結算、還沒擲命中的這一擊不算（效果 negate；0km-W1 G6-k，dev/adr/0126）：只在被攻擊的人身上狀態的 on_attacked 裡有用
   * （holder 是被打的人）。那一擊照樣擲命中，打中了也沒有傷害、重創、推拉（AttackResult.negated、negatedBy），落空照常。
   * label 是記在那一拍的名字（狀態名）。回傳有沒有找到正在結算的那一擊。
   */
  negateStrike(holder: BattleUnit, label: string): boolean {
    for (let i = this.strikes.length - 1; i >= 0; i--) {
      const f = this.strikes[i]!
      if (f.target !== holder) continue
      f.negate ??= label
      return true
    }
    return false
  }

  /**
   * 掃射的壓制（0km-W1 G4；COMBAT_SYSTEM 第 5 節）：目標還在場上就擲定力（resolve ＋ composure）對 dc，標籤 resist:suppressed、provoked；
   * 沒過給壓制（suppressed，給的人是 by）。現實的掃射與內海的掃射都叫它；DC 由呼叫的人算（基本 13 ＋ 武器 fx 的 suppress_dc）。
   * 目標不在場上、是替身回傳 null；否則回傳過了沒、有沒有真的掛上壓制（免疫、首領的保護擋下的是 false）。
   */
  sweepSave(target: BattleUnit, dc: number, by?: BattleUnit): { ok: boolean; suppressed: boolean } | null {
    if (target.out || target.slot < 1 || this.isStandIn(target)) return null
    const s = this.save(target, 'resolve', 'composure', dc, '定力', [], ['resist:suppressed', 'provoked'])
    const suppressed = !s.ok && this.applyStatus(target, 'suppressed', by ? { by } : {})
    return { ok: s.ok, suppressed }
  }

  /**
   * 「到下一次被攻擊」（until: next_attacked；M7-skill-mech-a K3）：held 是這一擊之前就帶著的，打他的是敵人（hostileSide）才用掉一層。
   * 反應的一擊（tags 帶 reaction）也算被攻擊（鏡像擋的就是「下一次」）。
   */
  private endAttackedStatuses(u: BattleUnit, by: BattleUnit, held: readonly BattleStatus[]): void {
    if (!held.length || u.side !== hostileSide(by)) return
    for (const st of held) if (u.statuses.includes(st) && st.until.at === 'attacked') this.expireStatus(u, st.id, !!u.out, 1)
  }

  /**
   * 這一擊的優勢與劣勢的淨值（M7-skill-mech-a K4）：AttackOpts.adv ＋ 攻擊的人的 hit_adv ＋ 被打的人的 hit_adv_against。
   * 只用正負：正的擲兩次取高、負的取低、0 照常
   */
  advOf(attacker: BattleUnit, target: BattleUnit, w: BattleWeapon, o: AttackOpts = {}): number {
    const tags = o.tags ?? []
    return (o.adv ?? 0) + sum(this.mods('hit_adv', attacker, target, w, tags)) + sum(this.mods('hit_adv_against', target, attacker, w, tags))
  }

  /**
   * 改打（M7-skill-mech-a K5，傀儡；dev/adr/0058 第三節）：attacker 身上第一筆帶 hijack、有 aim 的狀態，aim 還在場上、不是攻擊的人自己、也不是原本的目標，
   * 這一擊是單點（不是範圍）、不是反應的一擊、目標不是替身：改打 aim，記一拍「某某的攻擊被改了目標」，用掉那一筆的一層（最後一層算到期）。不改回傳 undefined
   */
  private hijackOf(attacker: BattleUnit, target: BattleUnit, tags: readonly string[] | undefined): BattleUnit | undefined {
    if (this.isStandIn(attacker) || isAreaStrike(tags) || tags?.includes('reaction')) return undefined
    for (const st of attacker.statuses) {
      const rule = statusRuleOf(this.k.content, st.id)
      if (!rule?.hijack || !st.aim) continue
      const to = this.battle.units[st.aim]
      if (!to || to.out || to.slot < 1 || to.id === attacker.id || to.id === target.id) continue
      const by = st.by ? this.battle.units[st.by] : undefined
      this.say(`${unitTag(attacker)} 的攻擊被${by ? ` ${unitTag(by)} ` : ''}改了目標：改打 ${unitTag(to)}。`, 'status', { target: attacker.id, status: st.id, hijack: to.id, from: target.id, ...(by ? { by: by.id } : {}) }, by)
      this.expireStatus(attacker, st.id, false, 1)
      return to
    }
    return undefined
  }

  /**
   * 「到下一次攻擊」（until: next_attack）的狀態：這一次攻擊擲完、結算完就用掉一層（命中與否都算；卡彈、被取消、沒有發生的不算）。
   * 疊了好幾層的一次只掉一層，最後一層掉了才算到期（run.expireStatus；M7-DD1）。
   */
  private endAttackStatuses(attacker: BattleUnit): void {
    for (const st of [...attacker.statuses]) if (st.until.at === 'attack') this.expireStatus(attacker, st.id, false, 1)
    // 「打出一擊就結束」的（breaks_on: attack；潛行的預設，M7-DD7）
    this.breakStatuses(attacker, [STATUS_BREAK_ATTACK])
  }

  /**
   * 做了某件事就結束的狀態（breaks_on；M7-DD7）：words 是這件事（STATUS_BREAK_ATTACK，或行動的標籤），身上 breaks_on 對到其中一個的整筆結束
   * （疊了幾層都一起；算自然到期，做 on_end）。carried 給了的話只看那幾筆（行動開始之前就帶著的：這個行動自己給的不算）。
   * 記一拍「某某的潛行解除了。」（status.end，data { target, status, broken: 對到的字 }）。回傳結束了哪幾個。
   */
  breakStatuses(u: BattleUnit, words: readonly string[], carried?: ReadonlySet<BattleStatus>): string[] {
    const out: string[] = []
    if (!words.length) return out
    for (const st of [...u.statuses]) {
      if (carried && !carried.has(st)) continue
      const rule = statusRuleOf(this.k.content, st.id)
      const hit = rule?.breaksOn?.find((w) => words.includes(w))
      if (!rule || hit === undefined || !u.statuses.includes(st)) continue
      this.say(`${unitTag(u)} 的${rule.name}解除了。`, 'status.end', { target: u.id, status: st.id, broken: hit })
      this.expireStatus(u, st.id, true)
      out.push(st.id)
    }
    return out
  }

  /**
   * 護衛（M7-DD7，dev/adr/0055）：target 被 attacker 單點攻擊時，替他挨打的人；不轉回傳 undefined。
   * 照 target 身上的順序，第一筆帶 guard、給的人（by）還在場上（沒退出、站在格子上）、和 target 同一方、不是 target 也不是攻擊的人的狀態。
   * 不轉：攻擊的人不是 target 的敵方（hostileSide：誤傷、被操控時打自己人不算）、範圍的一擊（AREA_TAG）、攻擊的人帶 immune:guard、target 是替身。
   * 轉了記一拍「G 擋在 T 前面，替他挨這一擊。」（tag status，data { target, status, guard: G, attacker, charges? }）；寫了 charges 的算一次（用完掉一層，最後一層算到期）。
   */
  private guardSwap(attacker: BattleUnit, target: BattleUnit, tags: readonly string[] | undefined): BattleUnit | undefined {
    if (this.isStandIn(target) || target.side !== hostileSide(attacker) || isAreaStrike(tags) || attacker.tags.includes(IGNORE_GUARD)) return undefined
    for (const st of target.statuses) {
      const rule = statusRuleOf(this.k.content, st.id)
      if (!rule?.guard || !st.by) continue
      const g = this.battle.units[st.by]
      if (!g || g.out || g.slot < 1 || g.side !== target.side || g.id === target.id || g.id === attacker.id) continue
      const left = rule.charges ? rule.charges - (st.used ?? 0) - 1 : undefined
      const note = left !== undefined && left > 0 ? `（這一層還能再擋 ${left} 次）` : ''
      this.say(`${unitTag(g)} 擋在 ${unitTag(target)} 前面，替他挨這一擊${note}。`, 'status', { target: target.id, status: st.id, guard: g.id, attacker: attacker.id, ...(left !== undefined ? { charges: left } : {}) }, g)
      if (rule.charges) {
        const used = (st.used ?? 0) + 1
        if (used < rule.charges) st.used = used
        else {
          delete st.used
          this.expireStatus(target, st.id, false, 1)
        }
      }
      return g
    }
    return undefined
  }

  /**
   * 攻擊一個和人重疊的東西（無人機、砲塔；COMBAT_SYSTEM 9.1 節）：它永遠暴露、不吃那一格的遮蔽，也不傷那一格的遮蔽。
   * 命中對它自己的迴避（黑暗照算）；傷害扣它的護甲（穿甲只抵銷護甲）；耐久歸零就被擊落（overlay.down 掛點：操作者的回灌由功能做）。
   * 沒有要害與重創。彈匣照扣（先扣，之後才發 attack.before）。
   * 發 attack.before（目標是那一台的替身：武器的附帶效果、卡彈、反應都在這裡；不看 opts.redirect，打的就是這一台）與 attack.after（同一個替身）；
   * 沒有發生的（那一台已經被擊落、反應把攻擊的人打倒、被 opts.cancel 取消）回傳 aborted、不發 attack.after。
   */
  attackOverlay(attacker: BattleUnit, o: BattleOverlay, opts: AttackOpts = {}): AttackResult {
    const w = opts.weapon ?? wielded(attacker)
    if (!w) throw new Error(`${attacker.name} 手上沒有武器`)
    const none: AttackResult = { hit: false, crit: false, natural: 0, total: 0, evade: 0, raw: 0, dealt: 0, track: 'none', wound: false, downed: false }
    if (o.down) return { ...none, aborted: true }
    if (this.hullJammed(attacker, w, o.id)) return { ...none, aborted: true }
    const spend = opts.spend ?? 1
    if (w.mag && spend > 0) w.mag.now = Math.max(0, w.mag.now - spend)
    const o2: AttackOpts = { ...opts, tags: [...(opts.tags ?? [])], spend: 0 }
    // 花 2 格以上彈匣的一擊帶 burst（同 attack）
    if (w.mag && spend >= 2 && !o2.tags!.includes(BURST_TAG)) o2.tags!.push(BURST_TAG)
    const standIn = this.standIn(o)
    this.k.battle.emit('attack.before', { run: this, attacker, target: standIn, weapon: w, opts: o2 })
    if (o2.cancel !== undefined) return this.cancelStrike(attacker, standIn, w, o2, { ...none, aborted: true })
    if (this.gone(attacker) || o.down || this.over) return { ...none, aborted: true }
    const result = this.strikeOverlay(attacker, o, { ...o2, weapon: w })
    if (!result.aborted) {
      if (!STRIKE_SHARE.has(opts)) this.endAttackStatuses(attacker)
      this.k.battle.emit('attack.after', { run: this, attacker, target: standIn, weapon: w, opts: o2, result })
    }
    return result
  }

  /** 機體的武器不能開火（hullWeaponBlock）：記一拍原因、回傳 true（這一擊沒有發生）。可以開火回傳 false。 */
  private hullJammed(attacker: BattleUnit, w: BattleWeapon, target: string): boolean {
    const why = hullWeaponBlock(attacker, w)
    if (!why) return false
    this.say(`${unitTag(attacker)}：${why}`, 'hull', { attacker: attacker.id, target, weapon: w.class, blocked: true }, attacker)
    return true
  }

  /** attack.before 的處理函式取消了這一擊（opts.cancel）：把那一句話記成一拍、發 attack.cancel，回傳 aborted 的結果。 */
  private cancelStrike(attacker: BattleUnit, target: BattleUnit, w: BattleWeapon, opts: AttackOpts, none: AttackResult): AttackResult {
    const reason = opts.cancel!
    const hung = this.isStandIn(target)
    this.say(reason, undefined, { attacker: attacker.id, ...(hung ? { overlay: target.id } : { target: target.id }), weapon: w.class, cancelled: true, ...opts.cancelData }, attacker)
    this.k.battle.emit('attack.cancel', { run: this, attacker, target, weapon: w, opts, reason })
    return { ...none, cancelled: reason }
  }

  /** attackOverlay 的本體（不發 attack.before、attack.after；彈匣由呼叫的人先扣：改打的 redirect 也走這裡，已經扣過了）。 */
  private strikeOverlay(attacker: BattleUnit, o: BattleOverlay, opts: AttackOpts = {}): AttackResult {
    const w = opts.weapon ?? wielded(attacker)
    if (!w) throw new Error(`${attacker.name} 手上沒有武器`)
    const none: AttackResult = { hit: false, crit: false, natural: 0, total: 0, evade: 0, raw: 0, dealt: 0, track: 'none', wound: false, downed: false }
    if (o.down) return { ...none, aborted: true }
    const spend = opts.spend ?? 1
    if (w.mag && spend > 0) w.mag.now = Math.max(0, w.mag.now - spend)
    const tags = opts.tags ?? []
    const parts: RollPart[] = [
      { label: w.name, value: w.hit, source: 'weapon' },
      { label: '距離', value: rangeMod(this.n, attacker, o, w), source: 'range' },
      ...(opts.hit ? [{ label: opts.label ?? '加值', value: opts.hit, source: 'skill' }] : []),
      ...this.mods('hit', attacker, undefined, w, tags),
    ].filter((p) => p.value !== 0)
    const dark = this.battle.field.dark && !this.seesDark(attacker) ? this.n.darkEvade : 0
    const evade = o.evade + dark
    const natural = opts.natural ?? this.d20()
    const total = natural + sum(parts)
    const hit = natural === 20 || (natural !== 1 && total >= evade)
    const degree = natural === 1 ? 'fumble' : hit ? 'success' : 'fail'
    const roll: CheckRoll = { dice: '1d20', natural, parts, total, dc: evade, margin: total - evade, degree, verdict: verdictOf(degree, total - evade), attr: w.attr, skill: w.skill }
    const head = `${unitTag(attacker)} 用${strikeWords(w, opts.label)} ${o.name}：`
    const ids = { attacker: attacker.id, overlay: o.id, weapon: w.class }
    const look = strikeLook(w, opts.type ?? w.type, tags)
    if (!hit) {
      this.say(`${head}${natural === 1 ? '自然 1，失手。' : '沒打中。'}`, 'miss', { ...ids, ...look, natural }, attacker, roll)
      return { ...none, natural, total, evade }
    }
    const baseDice = w.far && distance(attacker, o) > w.far.beyond ? w.far.dice : w.dice
    const raw = Math.max(0, this.d6(Math.max(1, baseDice + (damageTypeOf(this.k.content, opts.type ?? w.type).dice ?? 0) + (opts.dice ?? 0))) + w.flat + (opts.damage ?? 0))
    // 照傷害類型算（COMBAT_SYSTEM 第 5 節）：和打人同一份算法；無人機與砲塔是機器；現實沒有橋，感載類的傷害對它無效（內海打得到：overlayHurt）
    const dealt = this.overlayHurt(o, raw, opts.type ?? w.type, attacker, { pierce: w.pierce + (opts.pierce ?? 0), ...(opts.armorMult !== undefined ? { armorMult: opts.armorMult } : {}) })
    this.say(`${head}命中，${o.name}受到 ${dealt} 點傷害。`, 'hit', { ...ids, ...look, natural, amount: dealt }, attacker, roll)
    const downed = o.hp.now <= 0
    if (downed) this.dropOverlay(o, attacker)
    return { ...none, hit: true, natural, total, evade, raw, dealt, track: 'hp', downed }
  }

  /**
   * 一筆傷害打在一台和人重疊的東西上的算法（不記拍、不擊落）：護甲（可以乘倍率）、穿甲、類型對機器的倍率、做的人的傷害倍率；扣耐久。回傳實際扣了多少。
   * 感載類（神經、快感）：現實沒有橋，無效（0）；內海（`mode.layer === 'net'`）守衛程式就是程式，打在它的耐久上，護甲照那一種傷害的 `armor` 比例
   * （神經與快感是 0，無視護甲），做的人的倍率用 `dmgMult.load`（dev/adr/0018 N27 與實作補記 M3-core-fix-a）。
   */
  private overlayHurt(o: BattleOverlay, raw: number, typeId: DamageType, by: BattleUnit | undefined, opts: { pierce?: number; armorMult?: number } = {}): number {
    const load = damageTypeOf(this.k.content, typeId).track === 'load'
    if (load && !this.overlayTakesLoad()) return 0
    const armor = opts.armorMult !== undefined ? Math.round(o.armor * opts.armorMult) : o.armor
    const dealt = this.hpDamage(raw, typeId, armor, OVERLAY_TAGS, by, { pierce: opts.pierce ?? 0, ...(load ? { mult: 'load' as const } : {}) })
    o.hp.now = Math.max(0, o.hp.now - dealt)
    return dealt
  }

  /** 感載類的傷害打不打得到掛著的東西：內海打得到（它是程式），現實沒有橋、無效。 */
  private overlayTakesLoad(): boolean {
    return this.mode.layer === 'net'
  }

  /**
   * 一筆直接的傷害打在一台和人重疊的東西上（不擲命中：效果的 damage、爆炸；dev/adr/0015）。算法和 attackOverlay 一樣
   * （照傷害類型扣它的護甲、穿甲抵銷護甲、電磁對機器加倍、做的人的傷害倍率；感載類的傷害在現實對它無效、沒有橋，在內海照 overlayHurt 打在它的耐久上）；
   * 耐久歸零就被擊落（overlay.down 掛點）。
   * 記一拍 damage；那一台已經被擊落回傳 { dealt: 0, downed: false }。回傳實際造成的量與有沒有擊落。
   */
  damageOverlay(o: BattleOverlay, raw: number, typeId: DamageType, by?: BattleUnit, opts: { pierce?: number; armorMult?: number } = {}): { dealt: number; downed: boolean } {
    if (o.down) return { dealt: 0, downed: false }
    const type = damageTypeOf(this.k.content, typeId)
    if (type.track === 'load' && !this.overlayTakesLoad()) {
      this.say(`${o.name}沒有橋，${type.name}傷害對它無效。`, 'damage', { overlay: o.id, type: typeId, amount: 0 }, by)
      return { dealt: 0, downed: false }
    }
    const dealt = this.overlayHurt(o, raw, typeId, by, opts)
    this.say(dealt > 0 ? `${o.name}受到 ${dealt} 點${type.name}傷害。` : `${o.name}的護甲擋下了這一擊。`, 'damage', { overlay: o.id, type: typeId, amount: dealt, left: o.hp.now, ...(by ? { by: by.id } : {}) }, by)
    const downed = o.hp.now <= 0
    if (downed) this.dropOverlay(o, by)
    return { dealt, downed }
  }

  /** 護甲照比例（type.armor 或 1）扣掉之後剩下的傷害；穿甲只抵銷護甲。 */
  private armorAfter(v: number, armor: number, share: number, pierce = 0): number {
    const eff = Math.floor(armor * share)
    return this.n.pierceOverflow ? Math.max(0, v - eff + pierce) : Math.max(0, v - Math.max(0, eff - pierce))
  }

  /**
   * 生命傷害的算法（打人與打和人重疊的東西共用）：照類型扣護甲 → 類型對標籤的倍率 → 攻擊者的位階與難度倍率。
   * o.mult 是讀攻擊者哪一個傷害倍率（沒寫是 hp；內海的感載類傷害打在掛著的東西上讀 load）。
   */
  private hpDamage(raw: number, typeId: DamageType, armor: number, tags: readonly string[], by?: BattleUnit, o: { pierce?: number; mult?: 'hp' | 'load' } = {}): number {
    const type = damageTypeOf(this.k.content, typeId)
    let dm = this.armorAfter(raw, armor, type.armor, o.pierce)
    for (const [tag, mult] of Object.entries(type.vs ?? {})) if (tags.includes(tag)) dm *= mult
    const mult = by ? by.dmgMult[o.mult ?? 'hp'] : 1
    if (by && dm > 0 && mult !== 1) dm = Math.max(1, Math.round(dm * mult))
    return Math.round(dm)
  }

  /**
   * 照傷害類型把一筆傷害打在目標身上（COMBAT_SYSTEM 第 4、5 節）。by 是造成傷害的人（敵人的傷害倍率、仇恨）。
   * 生命：扣護甲（穿甲只抵銷護甲）→ 類型對標籤的倍率 → 位階與難度的倍率 → 打在本人身上。
   * 感載：不看護甲（內海的防護照扣）→ 餘韻的加成 → 敏感度 → 過載；傷害類型帶沉溺的（快感）另外走 gainSink，o.noSink 是呼叫的人說「這一點由我決定」。
   * 機體（dev/adr/0021 第一節、W1、W14）：機體在場、沒開艙時，它吃的那一類傷害（track hp：生命類；track load：感載類）**整筆打在機體上**，
   * 溢出丟掉、不打本人；回灌照 backlash 變成本人準確的感載（不乘敏感度、不帶沉溺）。生命類打在機體上時 vs 倍率看單位的標籤加上機體的標籤
   * （電磁對機體加倍）；護甲加值只在沒停機、沒開艙時算。吃下之後發 hull.hit（o.hullPart、o.crit 從攻擊帶過來），歸零發 hull.break 再 dropHull('break')。
   * 另一類傷害照舊打本人（神經與快感打不到現實的機甲）。
   * 生命傷害的百分比（M7-DD3，dev/adr/0043 第一節）：位階與難度的倍率之後乘做的人那一邊（修正 hp_dealt_pct＋o.hpDealtPct），
   * 機體在場就整筆打在機體上（被打的人那一邊不乘），打在本人身上才乘被打的人那一邊（hp_taken_pct）；兩邊各自夾在 numbers.hpPct（hpPct）。
   * 實際扣到東西（dealt > 0）就發 damage.taken；扣到的是生命或感載，結算之後拿掉這一筆之前就帶著的 until: next_hit_taken 狀態（endHitStatuses）。
   */
  damage(target: BattleUnit, raw: number, typeId: DamageType, by?: BattleUnit, o: DamageOpts = {}): { dealt: number; track: AttackResult['track'] } {
    // 受傷之前（M7-skill-mech-a，dev/adr/0058 第五節）：反應與修正改這一下的原始量（開震動：快感的那一下 −8；媚態：你造成的快感傷害 +1d6）
    raw = this.beforeHit(target, raw, typeId, by, o.tags)
    // 「被命中一次就用掉」：先記下這一筆之前就帶著的（這一筆裡才上身的，例如傷害類型的 on_hit，不在這一次拿掉）
    const held = target.statuses.filter((s) => s.until.at === 'hit_taken').map((s) => s.id)
    // on_hit_taken（M7-DD2）也只看這一筆之前就帶著的
    const had = target.statuses.map((s) => s.id)
    const r = this.damageOn(target, raw, typeId, by, o)
    if (r.dealt > 0 && r.track !== 'none') {
      this.k.battle.emit('damage.taken', { run: this, target, ...(by ? { by } : {}), type: typeId, amount: r.dealt, track: r.track, ...(o.tags?.length ? { tags: [...o.tags] } : {}) })
      if (r.track === 'hp' || r.track === 'load') {
        // 先觸發、再用掉：「下一次被打到」的狀態自己的 on_hit_taken 看得到它還在（M7-DD3 第 8 節）
        this.statusReact(target, 'hit_taken', by, o.tags, had)
        this.endHitStatuses(target, held)
      }
    }
    return r
  }

  /**
   * 一下傷害打下去之前（M7-skill-mech-a）：raw 大於 0 才發 damage.before，處理函式在 out.add 加減原始量（不擲骰的反應減、擲骰的修正加），
   * 回傳加減完的量（最少 0）。run.damage 一開頭、效果 load 帶 type 的 addLoad 各發一次
   */
  private beforeHit(target: BattleUnit, raw: number, type: DamageType, by: BattleUnit | undefined, tags: readonly string[] | undefined): number {
    if (!(raw > 0) || target.out || this.isStandIn(target)) return raw
    const out = { add: 0 }
    this.k.battle.emit('damage.before', { run: this, target, ...(by ? { by } : {}), type, amount: raw, ...(tags?.length ? { tags: [...tags] } : {}), out })
    return Math.max(0, raw + (Number.isFinite(out.add) ? Math.round(out.add) : 0))
  }

  /**
   * 生命傷害的百分比，一個人、一個方向的合計（M7-DD3）：狀態與功能註冊的修正（kind 是 hp_dealt_pct 或 hp_taken_pct）加上 extra（這一擊自己帶的），
   * 夾在 numbers.hpPct（預設 −50～+100）。unit 沒有（沒有做的人的傷害）就只算 extra。other 是對手；weapon、tags 給修正看（被打的那一邊不帶武器）
   */
  hpPct(unit: BattleUnit | undefined, kind: 'hp_dealt_pct' | 'hp_taken_pct', other?: BattleUnit, extra = 0, weapon?: BattleWeapon, tags: string[] = []): number {
    const total = extra + (unit ? sum(this.mods(kind, unit, other, weapon, tags)) : 0)
    return Math.max(this.n.hpPct.min, Math.min(this.n.hpPct.max, Math.round(total)))
  }

  /**
   * 「到下一次受傷」（until: next_hit_taken）的狀態用掉一層：ids 是這一筆傷害之前就帶著的（damage 先記下來）。
   * 疊了好幾層的一次只掉一層，最後一層掉了才算到期（run.expireStatus；M7-DD1）
   */
  private endHitStatuses(target: BattleUnit, ids: readonly string[]): void {
    for (const id of ids) {
      const st = target.statuses.find((s) => s.id === id)
      if (st && st.until.at === 'hit_taken') this.expireStatus(target, id, !!target.out, 1)
    }
  }

  /** damage 的本體（百分比、機體、扣血、倒下）；damage.taken 與 next_hit_taken 由外層 damage 處理 */
  private damageOn(target: BattleUnit, raw: number, typeId: DamageType, by: BattleUnit | undefined, o: DamageOpts): { dealt: number; track: AttackResult['track'] } {
    if (target.out) return { dealt: 0, track: 'none' }
    const type = damageTypeOf(this.k.content, typeId)
    // 傷害類型當標籤（0km-W1 G6-g）：防護、做的人與被打的人的百分比都多帶 type:<id>，修正就能只對某一類傷害
    const typed = [...(o.tags ?? []), `type:${typeId}`]
    const armorBase = target.armor + hullArmor(target) + sum(this.mods('armor', target, by, undefined, typed))
    const armor = Math.max(0, o.armorMult !== undefined ? Math.round(armorBase * o.armorMult) : armorBase)
    // 這一筆由機體吃下嗎：機體在場、沒開艙、吃的是這一類
    const hull = target.hull && !target.hull.open && hullTrack(target.hull) === type.track ? target.hull : undefined
    if (type.track === 'load') {
      if (type.needsBridge && !target.load) {
        this.say(`${unitTag(target)} 沒有橋，${type.name}傷害對他無效。`, 'damage', { target: target.id, type: typeId, amount: 0 })
        return { dealt: 0, track: 'none' }
      }
      let v = this.mode.armorOnLoad ? this.armorAfter(raw, armor, 1, o.pierce) : raw
      if (by) v *= by.dmgMult.load * (1 + (by.layers * this.afterglowPer(by, this.mode.afterglow.loadDealtPct) + sum(this.mods('load_dealt_pct', by, target, o.weapon, typed))) / 100)
      // 構裝體（track load 的機體）：算好的感載（防護、做的人的倍率與餘韻的加成；不乘機師的敏感度）整筆打在機體上
      if (hull) return this.soakHull(target, hull, Math.max(0, Math.round(v)), typeId, by, o)
      const got = this.addLoad(target, v, by, { of: typeId, tags: o.tags ?? [] })
      // 傷害類型自己帶的沉溺（快感 +1）：走 gainSink（sink.before 擋得下）；noSink 是呼叫的人的效果自己決定
      if (got > 0 && type.sink && !o.noSink) this.gainSink(target, type.sink, { type: typeId, ...(by ? { by } : {}) })
      return { dealt: got, track: got > 0 ? 'load' : 'none' }
    }
    if (!target.hp) return { dealt: 0, track: 'none' }
    // 機體吃下的生命類傷害：vs 倍率多看機體的標籤（電磁 vs.machine 只加在機體上；B009）
    let dm = this.hpDamage(raw, typeId, armor, hull ? [...target.tags, ...hullTags(hull)] : target.tags, by, o)
    if (dm <= 0) {
      this.say(`${unitTag(target)} 的護甲擋下了這一擊。`, 'damage', { target: target.id, type: typeId, amount: 0 })
      return { dealt: 0, track: 'none' }
    }
    // 做的人那一邊的百分比（修正＋這一擊自己帶的）：在機體吃下之前（打機體也算做的人的強化）
    const dealtPct = by || o.hpDealtPct ? this.hpPct(by, 'hp_dealt_pct', target, o.hpDealtPct ?? 0, o.weapon, typed) : 0
    if (dealtPct) dm = Math.max(1, Math.round(dm * (100 + dealtPct) / 100))
    if (hull) return this.soakHull(target, hull, dm, typeId, by, o)
    // 被打的人那一邊：打在本人身上才乘（機體吃下的不乘，和構裝體不乘機師的 load_taken_pct 一致）
    const takenPct = this.hpPct(target, 'hp_taken_pct', by, 0, undefined, typed)
    if (takenPct) dm = Math.max(1, Math.round(dm * (100 + takenPct) / 100))
    if (by) by.uses.threat = (by.uses.threat ?? 0) + dm
    // 生命傷害結算的掛點（M4-core-gaps 第 11 項）：處理函式可以把其中 toLoad 點換成感載（痛覺轉譯：兩成）；換掉的不扣生命，改成同一個人的感載（不乘敏感度）
    const conv: { toLoad?: number } = {}
    this.k.battle.emit('damage.hp', { run: this, target, ...(by ? { by } : {}), type: typeId, amount: dm, out: conv })
    const toLoad = target.load ? Math.max(0, Math.min(dm - 1, Math.round(conv.toLoad ?? 0))) : 0
    dm -= toLoad
    const hpBefore = target.hp.now
    target.hp.now = Math.max(0, target.hp.now - dm)
    const at = this.beats.length
    this.say(`${unitTag(target)} 受到 ${dm} 點${type.name}傷害。`, 'damage', { target: target.id, type: typeId, amount: dm, left: target.hp.now, ...(toLoad ? { toLoad } : {}), ...(by ? { by: by.id } : {}), ...(dealtPct ? { dealt_pct: dealtPct } : {}), ...(takenPct ? { taken_pct: takenPct } : {}) }, by)
    // 生命歸零：先問有沒有人擋下（out.before）；擋下的生命拉回 1，這一拍記的剩餘生命跟著改
    const zero = target.hp.now <= 0
    const outHow = zero ? this.outAsk(target, 'down', by) : undefined
    const prevented = zero && outHow === null
    if (prevented && this.beats[at]?.data) this.beats[at]!.data!.left = target.hp.now
    if (zero && outHow) this.leave(target, outHow, by)
    else for (const s of type.onHit ?? []) if (statusRuleOf(this.k.content, s.status)) this.applyStatus(target, s.status, { ...(by ? { by } : {}), turns: s.turns, save: 'default' })
    // 換成感載的那幾點（痛覺轉譯）：還站著才加
    if (toLoad > 0 && !target.out) this.addLoad(target, toLoad, by, { exact: true, label: '痛覺轉譯' })
    // 被擋下（out.before）而生命拉回 1 的：實際扣掉的只有扣到 1 為止的那一段
    return { dealt: prevented ? hpBefore - target.hp.now : dm, track: 'hp' }
  }

  /**
   * 一筆傷害整筆打在機體上（damage 的後半；amount 是算好的量，生命類是扣過護甲與倍率的、感載類是算好的感載）：
   * 機體扣 min(耐久, amount)、溢出丟掉（W1）→ 記一拍 hull → 發 hull.hit → 歸零就發 hull.break、dropHull('break') →
   * 回灌照 backlash（hull.hit 的處理函式改過的照改過的）四捨五入加在本人的感載上（exact、不帶沉溺）。
   * 傷害類型的 on_hit 狀態不上身（打在機體上，不是本人）。回傳實際扣掉的（track: hull）；扣不到（0）回傳 none。
   */
  private soakHull(target: BattleUnit, hull: BattleHull, amount: number, typeId: DamageType, by: BattleUnit | undefined, o: { hullPart?: string; crit?: boolean; aimed?: boolean }): { dealt: number; track: AttackResult['track'] } {
    const type = damageTypeOf(this.k.content, typeId)
    const soaked = Math.max(0, Math.min(hull.hp.now, Math.round(amount)))
    if (soaked <= 0) {
      this.say(`${unitTag(target)} 的${hull.name}擋下了這一擊。`, 'hull', { target: target.id, type: typeId, amount: 0, left: hull.hp.now })
      return { dealt: 0, track: 'none' }
    }
    hull.hp.now -= soaked
    if (by) by.uses.threat = (by.uses.threat ?? 0) + soaked
    this.say(`${unitTag(target)} 的${hull.name}受到 ${soaked} 點${type.name}傷害（剩 ${hull.hp.now}）。`, 'hull', { target: target.id, type: typeId, amount: soaked, left: hull.hp.now, ...(by ? { by: by.id } : {}) }, by)
    // 0km-W15：溢出（這一筆比機體剩下的耐久多出來的量）只是告訴處理函式；核心照舊丟掉（共鳴機師的分擔由 abilities 讀；dev/adr/0127）
    const overflow = Math.max(0, Math.round(amount) - soaked)
    this.k.battle.emit('hull.hit', { run: this, unit: target, ...(by ? { by } : {}), amount: soaked, ...(overflow > 0 ? { overflow } : {}), type: typeId, ...(o.hullPart !== undefined ? { part: o.hullPart } : {}), crit: !!o.crit, ...(o.aimed ? { aimed: true } : {}) })
    // 回灌的比例在 hull.hit 之後讀（電磁讓回灌升一檔的處理函式改的算進這一下）；拿下機體之後還是照這一具的比例
    const ratio = hull.backlash
    if (hull.hp.now <= 0 && target.hull === hull) {
      this.k.battle.emit('hull.break', { run: this, unit: target, ...(by ? { by } : {}) })
      this.dropHull(target, 'break')
    }
    // 回灌（CORE_RULES 第 5 節；B094）：吃下的量 × 整數百分比，.5 進位。用整數算，不讓 0.35 × 10 這種浮點誤差把 3.5 算成 3
    const base = hullBacklashOf(soaked, ratio)
    // 每一下的加減（hull_backlash：回灌緩衝的內海欄）；照比例算出來是 0 的那一下不加
    const back = base > 0 ? Math.max(0, base + sum(this.mods('hull_backlash', target, by, undefined, [typeId]))) : 0
    if (back > 0) this.addLoad(target, back, undefined, { exact: true, label: '回灌' })
    return { dealt: soaked, track: 'hull' }
  }

  /**
   * 加感載（CORE_RULES 4.2 節）：受到的感載 = 原始值 ×（0.75 ＋ 敏感度 ÷ 200）；到達上限就過載。
   * exact：不乘敏感度（回灌、重創寫死的 +10）。回傳實際加了多少。
   * status：這一下是哪個狀態造成的（load_dot 的 dose、狀態的 turn_start.load），那一拍的 data 帶 status（M7-small-1，GDD7-12 (b)）。
   * of：這一下是哪一類傷害（run.damage 打下來的；不再發 damage.before）。type 或 of 有寫，問 load_taken_pct 時多帶 type:<id>（0km-W1 G6-g），tags 也一起帶。
   */
  addLoad(target: BattleUnit, raw: number, by?: BattleUnit, o: { exact?: boolean; label?: string; status?: string; type?: DamageType; of?: DamageType; tags?: string[] } = {}): number {
    if (!target.load || target.out) return 0
    // 效果直接打的感載（效果 load）帶了 type：和 run.damage 一樣先發 damage.before（M7-skill-mech-a）；run.damage 自己發過的不帶 type
    if (o.type) raw = this.beforeHit(target, raw, o.type, by, o.tags)
    const typeOf = o.type ?? o.of
    const loadTags = [...(o.tags ?? []), ...(typeOf ? [`type:${typeOf}`] : [])]
    const taken = o.exact ? raw : raw * (0.75 + target.sensitivity / 200) * Math.max(0, 1 + sum(this.mods('load_taken_pct', target, by, undefined, loadTags)) / 100)
    let v = Math.max(0, Math.round(taken))
    if (!v) return 0
    // 加上去之前（M7-skill-mech-a K17，dev/adr/0058 第五節）：處理函式可以把 out.amount 改小（應援：被接上的隊友這一下的一半由偶像承受）；只能改小、最少 0
    const pre = { amount: v }
    this.k.battle.emit('load.before', { run: this, target, ...(by ? { by } : {}), amount: v, ...(o.exact ? { exact: true } : {}), out: pre })
    v = Math.max(0, Math.min(v, Math.round(Number.isFinite(pre.amount) ? pre.amount : v)))
    if (!v) return 0
    target.load.now += v
    if (by) by.uses.threat = (by.uses.threat ?? 0) + v
    this.say(`${unitTag(target)}${o.label ? `（${o.label}）` : ''}感載 +${v}。`, 'load', { target: target.id, amount: v, now: Math.min(target.load.now, target.load.max), ...(by ? { by: by.id } : {}), ...(o.status ? { status: o.status } : {}) }, by)
    if (target.load.now >= target.load.max) this.overload(target, by)
    return v
  }

  /**
   * 加沉溺（傷害類型自己帶的快感 +1、快感的感載效果）：先發 sink.before（amount 是 sink_resist 算過的量），處理函式設 out.block 就不加（定力擋、免疫沉溺的人）；
   * 沒擋的話照處理函式給的倍率與上限改量（W56；牆外的沉溺區）：v = ceil(v × out.mult)，再 min(v, out.cap)。多個處理函式的倍率相乘、上限取最小
   * （out.mul、out.capAt）；沒有人給就和以前一樣。block 最優先。o.exact：量是規則已經算好、夾好的，只看 block，倍率與上限不套（掛點的 payload 帶 exact: true）。
   * 不記拍（沉溺是慢慢累積的，由呼叫的人決定要不要說）。回傳實際加了多少。對沒有 hp 與 load 的替身、已經退出的人沒有作用。
   */
  gainSink(unit: BattleUnit, amount: number, o: { type?: DamageType; by?: BattleUnit; exact?: boolean } = {}): number {
    let v = sinkRise(Math.max(0, Math.round(amount)), sinkStepOf(this.k.stats, this.state, unit.actor, unit.tags))
    if (!v || unit.out || this.isStandIn(unit)) return 0
    const out = sinkBeforeOut()
    this.k.battle.emit('sink.before', { run: this, unit, amount: v, ...(o.type ? { type: o.type } : {}), ...(o.by ? { by: o.by } : {}), ...(o.exact ? { exact: true } : {}), out })
    if (out.block) return 0
    // exact：這個量是規則已經算好、夾好的（例：沉溺區戰鬥中拔線失敗的 unplug.fail；dev/adr/0028 第二節），倍率與上限不再套
    if (!o.exact && out.mult !== undefined) v = ceilTimes(v, out.mult)
    if (!o.exact && out.cap !== undefined) v = Math.min(v, out.cap)
    if (v <= 0) return 0
    unit.sink += v
    return v
  }

  /**
   * 過載：感載歸零（多的不留）、疊一層餘韻；已經疊滿就倒下。沒倒下的照戰場的規則失去下一個回合（現實）或閃斷（內海）。
   * 閃斷（N3；dev/adr/0018）：flashPool 那一池歸零，給狀態 flash（到他下一個自己的回合結束前，RAM 不回復）；
   * 在別人的回合被灌到過載的，flash 到他的下一個回合結束；在自己的回合裡（回合開始的結算、自己的行動、反應）過載的，到這個回合結束。
   * overload 掛點帶 flash: { pool, before }（歸零的是哪一池、歸零之前有多少）：處理函式可以把池補回去（補的留著）、改 flash 的時間或拿掉它。
   */
  overload(target: BattleUnit, by?: BattleUnit): void {
    if (!target.load || target.out) return
    target.load.now = 0
    // 這一場過載了幾次、最後一次是第幾回合（M7-skill-mech-a K10）：技能的 needs.overloaded、when.other_overloaded 與攻擊回報的 overloaded 讀它。熔斷器吸收、昏過去的那一次也算
    target.uses[OVERLOADS] = (target.uses[OVERLOADS] ?? 0) + 1
    target.uses[OVERLOAD_ROUND] = this.battle.round
    // 「到下次過載」的狀態（紙鶴的標記）：過載一發生就用掉一層（最後一層掉了才算到期），不管接下來是失去回合還是昏過去
    for (const st of [...target.statuses]) if (st.until.at === 'overload') this.expireStatus(target, st.id, false, 1)
    // 熔斷器（M4-followups-2 第 3 項）：機械式的（breaker_first）吸收這一場的第一次過載，不疊餘韻、也不會昏過去
    const absorbed = target.tags.includes(BREAKER_FIRST) && !(target.uses[BREAKER_FIRST]! > 0)
    if (target.tags.includes(BREAKER_FIRST)) target.uses[BREAKER_FIRST] = (target.uses[BREAKER_FIRST] ?? 0) + 1
    if (!absorbed && afterglowFull(target)) {
      // 即將昏過去：有人擋下（out.before）就到此為止，感載已經歸零，其餘由處理函式自己改；被改成別的退出方式（拔線）照那一種退出
      const outHow = this.outAsk(target, 'burnout', by)
      if (outHow === null) return
      if (outHow === 'burnout') this.say(`${unitTag(target)} 餘韻疊滿之後再過載：昏了過去。`, 'overload', { target: target.id, layers: target.layers, down: true }, by)
      this.leave(target, outHow, by)
      return
    }
    // 黑市重接的熔斷器（breaker_crude）：疊餘韻的那一次有一成的機會多疊一層（不超過承受層數；沒有這個標籤的單位不擲，骰序不變）
    let crude = false
    if (!absorbed) {
      target.layers += 1
      if (target.tags.includes(BREAKER_CRUDE) && this.rand() < BREAKER_CRUDE_CHANCE && !afterglowFull(target)) {
        target.layers += 1
        crude = true
      }
    }
    const breakerNote = absorbed ? '機械熔斷器喀的一聲，這一次沒有疊餘韻。' : crude ? '重接的熔斷器沒擋住，多疊了一層。' : ''
    let flash: { pool: string; before: number } | undefined
    if (this.mode.overload === 'lose_turn') {
      this.say(`${unitTag(target)} 過載！失去下一個回合，餘韻 ${target.layers} 層。${breakerNote}`, 'overload', { target: target.id, layers: target.layers, ...(absorbed ? { breaker: 'first' } : crude ? { breaker: 'crude' } : {}) }, by)
      this.applyStatus(target, LOSE_TURN, { force: true, ...(by ? { by } : {}) })
    } else {
      const poolId = this.mode.flashPool
      const pool = poolId ? target.pools[poolId] : undefined
      if (poolId) flash = { pool: poolId, before: pool?.now ?? 0 }
      if (pool) pool.now = 0
      this.say(`${unitTag(target)} 過載！閃斷，餘韻 ${target.layers} 層。${breakerNote}`, 'overload', { target: target.id, layers: target.layers, flash: true, ...(absorbed ? { breaker: 'first' } : crude ? { breaker: 'crude' } : {}) }, by)
      // 閃斷的狀態：自己給自己的 own_turn_end 照一般的規矩會從下一個回合才開始數；閃斷不是，在自己的回合裡過載的就到這個回合結束
      if (this.applyStatus(target, FLASH, { quiet: true, force: true, ...(by ? { by } : {}) })) {
        const st = target.statuses.find((x) => x.id === FLASH)
        if (st && st.until.at === 'turn_end') delete st.until.skip
      }
    }
    const tags = this.actingTags(by)
    this.k.battle.emit('overload', { run: this, unit: target, ...(by ? { by } : {}), ...(flash ? { flash } : {}), ...(tags.length ? { tags } : {}) })
  }

  /**
   * 回生命值（不超過上限）。回傳實際回了多少。by 是做的人：帶了才吃他的 heal_dealt 修正（多回幾點；tags 是這次回復的標籤：
   * 道具是 ['item', …物品的標籤]）；不帶（狀態每回合的回復）不吃。
   */
  heal(target: BattleUnit, amount: number, by?: BattleUnit, tags: string[] = []): number {
    if (!target.hp || target.out) return 0
    let want = Math.round(amount)
    if (by && want > 0) want += sum(this.mods('heal_dealt', by, target, undefined, tags))
    const v = Math.max(0, Math.min(want, target.hp.max - target.hp.now))
    target.hp.now += v
    if (v) this.say(`${unitTag(target)} 生命 +${v}。`, 'heal', { target: target.id, amount: v, ...(by ? { by: by.id } : {}) }, by)
    return v
  }

  /** 排感載（不低於 0）。by 與 tags 同 heal，吃 vent_dealt 修正。 */
  vent(target: BattleUnit, amount: number, by?: BattleUnit, tags: string[] = []): number {
    if (!target.load || target.out) return 0
    // 斷藥（PUMP_JAM）：這段時間排不掉感載，除錯與回復對他都沒有效果
    if (target.statuses.some((s) => s.id === PUMP_JAM)) return 0
    let want = Math.round(amount)
    if (by && want > 0) want += sum(this.mods('vent_dealt', by, target, undefined, tags))
    const v = Math.max(0, Math.min(want, target.load.now))
    target.load.now -= v
    if (v) this.say(`${unitTag(target)} 感載 −${v}。`, 'load', { target: target.id, amount: -v, now: target.load.now, ...(by ? { by: by.id } : {}) }, by)
    return v
  }

  /**
   * 一次豁免或戰鬥裡的檢定：1d20 ＋ mod(屬性) ＋ 基本功 ＋ 修正 對 DC。自然 20 一定過、自然 1 一定不過。
   * tags 是這個檢定的標籤（subdue、resist:suppressed、morale、flee、hack……），修正（save）讀得到：只對某一類檢定加值的修正不會影響別的。
   * other 是「對誰擲的」（u 擲骰；other 是拿 DC 的那一方：被快駭、被誘惑的人，或是豁免裡下手的人）：帶了就在擲之前發 check.before 掛點
   * （unit 是 u、other 是 other；other 那一邊的反應在那裡改這一次的 DC 與加值，dev/adr/0015 補記）。
   */
  save(u: BattleUnit, attr: AttrId, skill: SkillId | undefined, dc: number, label: string, extra: RollPart[] = [], tags: string[] = [], other?: BattleUnit): { ok: boolean; roll: CheckRoll } {
    // 抵抗（M7-skill-mech-a K9）：對 other 擲的檢定，other 的修正 resist 加在 DC 上（反應改 DC 之前；檢定記下的 DC 是加過的）
    const resist = other ? sum(this.mods('resist', other, u, undefined, tags)) : 0
    const opts = { dc: dc + resist, bonus: 0 }
    if (other) this.k.battle.emit('check.before', { run: this, unit: u, other, tags, opts })
    // 這個戰場裡屬性由別的代替的（內海：體格由意志代替；CYBERSPACE 4.1 節）照換過的算；檢定記下的也是實際用的那一個
    attr = battleAttr(this.mode, attr)
    const parts: RollPart[] = [
      { label: this.k.stats.attrName(attr), value: attrMod(u.attrs[attr] ?? 10), source: 'attr' },
      ...(skill ? [{ label: this.k.stats.skillName(skill), value: u.skills[skill] ?? 0, source: 'skill' }] : []),
      ...this.modsWith('save', u, other, undefined, tags, undefined, { attr, ...(skill ? { skill } : {}) }), ...extra,
      ...(opts.bonus ? [{ label: '反應', value: opts.bonus, source: 'reaction' }] : []),
    ].filter((p) => p.value !== 0)
    const natural = this.d20()
    const total = natural + sum(parts)
    const degree = computeDegree(natural, total, opts.dc)
    const roll: CheckRoll = { dice: '1d20', natural, parts, total, dc: opts.dc, degree, verdict: verdictOf(degree, total - opts.dc), margin: total - opts.dc, attr, ...(skill ? { skill } : {}) }
    const ok = degree === 'critical' || degree === 'success'
    // 自然 20 一定過、自然 1 一定不過（computeDegree）：紀錄照命中骰的寫法標出來（0kw）；只在結果和骰面一致時標，文字不會和判定矛盾
    const verdict = natural === 20 && ok ? '自然 20，過了' : natural === 1 && !ok ? '自然 1，沒過' : ok ? '過了' : '沒過'
    this.say(`${unitTag(u)} ${label}：${total} 對 ${opts.dc}，${verdict}。`, undefined, { unit: u.id, ok }, u, roll)
    return { ok, roll }
  }

  // ---- 狀態 ----

  /**
   * 對 holder 給的 own_turn_end（到他的回合結束）要不要略過「現在這個回合的結束」：他自己的回合正在進行（battle.acting）、而且是他自己給自己的。
   * 是的話，計時從他下一個回合的結束才開始數（「到你下一回合結束前」給自己用時，不會在同一個回合就少掉一次）。
   * 別人給的（沒有 by 的也算別人）、不在他的回合裡給的、source_turn_end 與 own_turn_start 都不用它。功能自己另外算計時的東西（buff、守著）問這個。
   */
  skipsOwnTurnEnd(holder: BattleUnit, by?: BattleUnit): boolean {
    return this.battle.acting === holder.id && by?.id === holder.id && this.current()?.id === holder.id
  }

  /**
   * 給一個狀態（M7-DD1，dev/adr/0048）。順序：退出的人、替身給不上 → 免疫（單位標籤 immune:<id 或選擇子>，記一拍「不吃」）→
   * 豁免（o.save；過了就沒上身）→ 相反的狀態一層抵一層（抵完沒剩就沒上身）→ 首領的控制保護（ENEMIES 4.5 節）→ 疊上去。
   * o.force 跳過免疫、豁免、相反與首領的保護。
   * 疊：stacks_max 是 1 的（預設）照舊，再得一次整筆換新、只重算時間；大於 1 的層數加上去、夾在上限、重算時間、給的人換成這一次的，
   * data 與 turnStart 逐鍵留絕對值大的。疊到上限而且寫了 on_max：拿掉自己、記一拍「疊滿了」，給 on_max 那個狀態一層（照一般的規則，不擲豁免）。
   * 回傳有沒有給上去（疊滿換掉的也算 true）。
   */
  applyStatus(target: BattleUnit, id: string, o: StatusOpts = {}): boolean {
    if (target.out || this.isStandIn(target)) return false
    const rule = this.statusRule(id)
    const byData = o.by ? { by: o.by.id } : {}
    if (!o.force) {
      const immune = statusImmunity(rule, target.tags, { ...(o.turnStart ? { turnStart: o.turnStart } : {}), ...(o.dose ? { dose: o.dose } : {}) })
      if (immune) {
        this.say(`${unitTag(target)} 不吃${rule.name}。`, 'status', { target: target.id, status: id, blocked: true, immune, ...byData }, o.by)
        return false
      }
      const sv = o.save === 'default' ? rule.save : o.save
      if (sv && this.statusSave(target, rule, sv, o.by)) return false
    }
    const max = rule.stacksMax ?? 1
    let n = Math.max(1, Math.floor(Number.isFinite(o.stacks) ? o.stacks! : 1))
    if (!o.force) {
      n = this.cancelOpposite(target, rule, n)
      if (n <= 0) return false
    }
    let turns = o.turns ?? rule.turns
    if (rule.kind === 'control' && !o.force && target.rank === 'boss') {
      // 控制效果在首領身上最多 1 回合，之後免疫控制 1 回合
      if ((target.uses.control_immune ?? 0) >= this.battle.round) {
        this.say(`${unitTag(target)} 剛被控制過，這一次沒有用。`, 'status', { target: target.id, status: id, blocked: true })
        return false
      }
      turns = 1
      target.uses.control_immune = this.battle.round + 1
    }
    const kind = o.until ?? rule.until
    const of = kind.startsWith('source') ? (o.by?.id ?? target.id) : target.id
    // 他在自己的回合裡給自己的 own_turn_end：這個回合的結束不算（到他「下一個」回合結束），所以標 skip
    const until: BattleUntil = kind === 'battle_end' ? { at: 'battle_end' } : kind === 'next_overload' ? { at: 'overload' } : kind === 'next_attack' ? { at: 'attack' } : kind === 'next_hit_taken' ? { at: 'hit_taken' } : kind === 'next_attacked' ? { at: 'attacked' } : kind === 'next_hit' ? { at: 'hit' }
      : { at: kind.endsWith('start') ? 'turn_start' : 'turn_end', of, turns, ...(kind === 'own_turn_end' && this.skipsOwnTurnEnd(target, o.by) ? { skip: true as const } : {}) }
    const old = max > 1 ? target.statuses.find((s) => s.id === id) : undefined
    const stacks = Math.min(max, (old ? stacksOf(old) : 0) + n)
    const data = old ? strongerEach(old.data, o.data) : o.data ? { ...o.data } : undefined
    const turnStart = old ? strongerEach(old.turnStart, o.turnStart) : o.turnStart ? { ...o.turnStart } : undefined
    // 給的那一刻的數字跟著給的人（M7-DD2）：只有帶著自己的效果的狀態（on_end、on_turn_start、on_attacked、on_hit_taken）才記。
    // 疊層時這一層已經觸發過幾次（charges）留著，整筆換新的從頭算
    // 每回合感載（dose；M7-DD4）：這一次給的換掉原本的，沒給留著原本的；帶著它的也記給的那一刻的數字（公式照它算）
    const dose = o.dose ? { ...o.dose, ...(o.dose.tags ? { tags: [...o.dose.tags] } : {}) } : old?.dose
    const nums = rule.onEnd || rule.onTurnStart || rule.onAttacked || rule.onHitTaken || rule.onMissed || dose ? numbersOf(o.n) : undefined
    // 改打的目標（M7-skill-mech-a K5）：這一次給的換掉原本的，沒給留著原本的
    const aim = o.aim ?? old?.aim
    const status: BattleStatus = {
      id, until, ...byData, ...(data && Object.keys(data).length ? { data } : {}), ...(stacks > 1 ? { stacks } : {}),
      ...(turnStart && Object.keys(turnStart).length ? { turnStart } : {}), ...(nums ? { n: nums } : {}), ...(old?.used ? { used: old.used } : {}),
      ...(dose ? { dose } : {}), ...(aim ? { aim } : {}),
    }
    target.statuses = [...target.statuses.filter((s) => s.id !== id), status]
    if (rule.onMax && max > 1 && stacks >= max) {
      // 疊滿：換成 on_max 那個狀態（恍惚疊滿換成失去回合）。被擋下（免疫、首領的保護）的話，原本的照樣拿掉
      this.say(`${unitTag(target)} 的${rule.name}疊滿了（${stacks} 層）。`, 'status', { target: target.id, status: id, stacks, full: true, to: rule.onMax, ...byData }, o.by)
      this.removeStatus(target, id, true)
      this.applyStatus(target, rule.onMax, { ...(o.by ? { by: o.by } : {}) })
      return true
    }
    if (id !== LOSE_TURN && !o.quiet) {
      const layers = max > 1 ? `（${stacks} 層）` : ''
      this.say(`${unitTag(target)}：${rule.name}${layers}。`, 'status', { target: target.id, status: id, ...byData, ...(max > 1 ? { stacks } : {}) }, o.by)
    }
    return true
  }

  /**
   * 狀態的豁免（applyStatus 用；和效果 status 的 save 同一套）：label 是基本功的名字（沒寫是屬性的名字）；控制類帶 resist_control、
   * tags 寫了 RESIST_TAGS 的鍵（persuade、tease、hack:control）的帶對應的抵抗標籤；給的人不是自己時是「對他擲的」（check.before）。回傳過了沒（過了就沒上身）。
   */
  private statusSave(target: BattleUnit, rule: BattleStatusRule, sv: StatusSave, by?: BattleUnit): boolean {
    const tags = [...(sv.tags ?? [])]
    if (rule.kind === 'control' && !tags.includes(RESIST_CONTROL)) tags.push(RESIST_CONTROL)
    for (const t of [...tags]) {
      const r = RESIST_TAGS[t]
      if (r && !tags.includes(r)) tags.push(r)
    }
    const label = sv.skill ? this.k.stats.skillName(sv.skill) : this.k.stats.attrName(sv.attr)
    return this.save(target, sv.attr, sv.skill, sv.dc, label, [], tags, by && by.id !== target.id ? by : undefined).ok
  }

  /** 相反的狀態一層抵一層（M7-DD1）：照身上的順序抵；回傳抵完還剩幾層要給。抵掉的記一拍 status.end（data 帶 left、cancel）。 */
  private cancelOpposite(target: BattleUnit, rule: BattleStatusRule, n: number): number {
    for (const s of [...target.statuses]) {
      if (n <= 0) break
      const other = statusRuleOf(this.k.content, s.id)
      if (!other || !statusOpposes(rule, other)) continue
      const take = Math.min(n, stacksOf(s))
      const left = stacksOf(s) - take
      this.removeStatus(target, s.id, true, take)
      this.say(`${unitTag(target)} 的${other.name}被${rule.name}抵掉了${left > 0 ? ` ${take} 層（剩 ${left} 層）` : ''}。`, 'status.end', { target: target.id, status: s.id, left, cancel: rule.id, stacks: take })
      n -= take
    }
    return n
  }

  /**
   * 拿掉一個狀態。layers 有給（M7-DD1）：只拿掉那麼多層，剩下的留著（記一拍「少了 N 層」，data 帶 left）；layers 不少於層數就整個拿掉。
   * layers 給 0 或負的什麼都不做。這是「被拿掉」（解除、抵掉、換掉）：不做 on_end；自然到期走 run.expireStatus。
   */
  removeStatus(target: BattleUnit, id: string, quiet = false, layers?: number): boolean {
    const st = target.statuses.find((s) => s.id === id)
    if (!st) return false
    const have = stacksOf(st)
    if (layers !== undefined) {
      const drop = Math.floor(Number.isFinite(layers) ? layers : 0)
      if (drop <= 0) return false
      if (drop < have) {
        const left = have - drop
        if (left > 1) st.stacks = left
        else delete st.stacks
        if (!quiet) this.say(`${unitTag(target)} 的${statusRuleOf(this.k.content, id)?.name ?? id}少了 ${drop} 層（剩 ${left} 層）。`, 'status.end', { target: target.id, status: id, left })
        return true
      }
    }
    target.statuses = target.statuses.filter((s) => s.id !== id)
    if (!quiet && id !== LOSE_TURN) this.say(`${unitTag(target)} 的${statusRuleOf(this.k.content, id)?.name ?? id}結束了。`, 'status.end', { target: target.id, status: id })
    return true
  }

  /**
   * 狀態自然到期（M7-DD1）：時間到（回合數數完、整輪結束、once 發作完）、用掉（下一次攻擊、受傷、過載、失去的回合；layers 給 1）。
   * 拿掉的方式同 removeStatus；整個拿掉了（最後一層）而且帶著的人還在、戰鬥還沒分出結果，做資料的 on_end（run.statusEffects）。
   * 解除、抵掉、疊滿換掉、退出、給的人離場而提早結束的不算到期（走 removeStatus）。
   */
  expireStatus(target: BattleUnit, id: string, quiet = false, layers?: number): boolean {
    const st = target.statuses.find((s) => s.id === id)
    if (!st || !this.removeStatus(target, id, quiet, layers)) return false
    if (target.statuses.includes(st)) return true
    const rule = statusRuleOf(this.k.content, id)
    if (rule?.onEnd?.length && !target.out && !this.over) this.statusEffects(target, st, rule.onEnd)
    return true
  }

  private statusDepth = 0

  /**
   * 狀態自己帶的效果（M7-DD1 的 on_end；M7-DD2 的 on_turn_start、on_attacked、on_hit_taken 也走這裡）：
   * 做的人是給的人（還在場上），不在了就是帶著的人（more.user 可以指定）；目標是帶著的人；來源 { kind: 'status', id, name }；
   * 公式的數字是這一筆記著的給的那一刻的（st.n；M7-DD2），沒有記是 {}。
   * more 可以補 user、attacker、victim、last、n、pick。一層套一層超過 STATUS_EFFECT_DEPTH 的不做（回傳 undefined），戰鬥分出結果之後也不做。
   */
  statusEffects(holder: BattleUnit, st: BattleStatus, list: readonly Record<string, unknown>[], more: Partial<Pick<BattleEffectInput, 'user' | 'attacker' | 'victim' | 'last' | 'n' | 'pick'>> = {}): BattleEffectLast | undefined {
    if (this.over || this.statusDepth >= STATUS_EFFECT_DEPTH) return undefined
    const giver = st.by ? this.battle.units[st.by] : undefined
    const user = giver && !giver.out ? giver : holder
    this.statusDepth += 1
    try {
      return this.effects(list, { user, target: { unit: holder.id }, source: { kind: 'status', id: st.id, name: statusRuleOf(this.k.content, st.id)?.name ?? st.id }, n: st.n ? { ...st.n } : {}, ...more })
    } finally {
      this.statusDepth -= 1
    }
  }

  /**
   * 一個狀態觸發一次（M7-DD2，dev/adr/0049）：on 是 turn_start（beginTurn 呼叫）、attacked、hit_taken（run.attack、run.damage 經 statusReact 呼叫）。
   * 身上沒有這個狀態、資料沒寫這個時候的效果、帶著的人退出了、戰鬥分出結果了，回傳 false、什麼都不做。
   * 記一拍「某某的反擊架式發動。」（tag status，data { target, status, trigger: on, charges? }），再做效果（run.statusEffects）：
   * turn_start 的做的人是給的人（不在了就是帶著的人）；attacked、hit_taken 的做的人是帶著的人，attacker 是打他的人、victim 是帶著的人，
   * 而且當成反應做（run.reaction：裡面的攻擊與傷害不再觸發反應與狀態）。
   * 寫了 charges 的：這一層觸發過的次數（BattleStatus.used）加一，到 charges 就用掉一層（run.expireStatus(…, 1)：最後一層做 on_end）。
   */
  statusTrigger(holder: BattleUnit, id: string, on: StatusTriggerOn, attacker?: BattleUnit): boolean {
    const st = holder.statuses.find((s) => s.id === id)
    const rule = statusRuleOf(this.k.content, id)
    const list = rule && statusTriggerList(rule, on)
    if (!st || !rule || !list || holder.out || this.over) return false
    const left = rule.charges ? rule.charges - (st.used ?? 0) - 1 : undefined
    // M7-small-8（MA14）：on_missed 沒打中也算一次，次數句要說清楚
    const note = left !== undefined && left > 0 ? `（這一層還能再發動 ${left} 次${on === 'missed' ? '；沒打中也算一次' : ''}）` : ''
    this.say(`${unitTag(holder)} 的${rule.name}發動${note}。`, 'status', { target: holder.id, status: id, trigger: on, ...(left !== undefined ? { charges: left } : {}) }, holder)
    if (on === 'turn_start') this.statusEffects(holder, st, list)
    else this.reaction(() => this.statusEffects(holder, st, list, { user: holder, victim: holder, ...(attacker ? { attacker } : {}) }))
    if (rule.charges) {
      const cur = holder.statuses.find((s) => s.id === id)
      if (cur) {
        const used = (cur.used ?? 0) + 1
        if (used < rule.charges) cur.used = used
        else {
          delete cur.used
          this.expireStatus(holder, id, false, 1)
        }
      }
    }
    return true
  }

  /**
   * 一筆狀態自己的每回合感載（BattleStatus.dose；M7-DD4，dev/adr/0051 第四節；beginTurn 在數字的發作之後呼叫）：照層數擲幾次公式（每次四捨五入、負的當 0）加起來，
   * 公式的數字是這一筆記的（st.n），骰子落在帶著的人身上（hp_max、load_max 看他）。做的人是給的人（已經退出的也算，歸屬照舊），
   * 用給的那一刻的行動標籤（dose.tags）包著加感載（run.withActing：他讓人過載時 overload 的 tags 分得出是哪一種快駭）；給的人不在這一場就是沒有歸屬。
   * 不是 exact：照帶著的人的敏感度與 load_taken_pct 換算。紀錄那一拍括號裡是 dose.label（沒寫是狀態名）。
   * 沒有 dose、沒有感載軌、退出了、戰鬥分出結果了不做。回傳實際加了多少。
   */
  statusDose(holder: BattleUnit, st: BattleStatus): number {
    const dose = st.dose
    if (!dose || !holder.load || holder.out || this.over) return 0
    const rule = this.statusRule(st.id)
    const giver = st.by ? this.battle.units[st.by] : undefined
    const n = st.n ? { ...st.n } : {}
    let v = 0
    for (let i = 0; i < stackMult(rule, st); i++) v += Math.max(0, Math.round(amount({ run: this, user: giver ?? holder, n, unit: holder }, dose.load)))
    if (v <= 0) return 0
    const label = dose.label ?? rule.name
    return giver ? this.withActing(giver, dose.tags ?? [], () => this.addLoad(holder, v, giver, { label, status: st.id })) : this.addLoad(holder, v, undefined, { label, status: st.id })
  }

  /**
   * 被敵人攻擊、被敵人打到時，問他身上的狀態（M7-DD2）：on_attacked、on_hit_taken 照身上的順序各觸發一次（statusTrigger）。
   * 不觸發：沒有打他的人、打他的是自己人（誤傷）或自己、他是替身、正在做反應（run.reacting）、這一擊帶 reaction 標籤（反應的攻擊）。
   * only 給了的話只問這幾個 id（run.damage 給的是這一筆傷害之前就帶著的）。打他的人倒下、他退出、戰鬥分出結果就停。回傳有沒有觸發任何一個
   */
  private statusReact(target: BattleUnit, on: 'attacked' | 'hit_taken' | 'missed', by: BattleUnit | undefined, tags: readonly string[] | undefined, only?: readonly string[]): boolean {
    if (!by || by.side === target.side || this.reacting || this.isStandIn(target) || tags?.includes('reaction')) return false
    let fired = false
    for (const s of [...target.statuses]) {
      if (only && !only.includes(s.id)) continue
      if (this.statusTrigger(target, s.id, on, by)) fired = true
      if (target.out || this.over || this.gone(by)) break
    }
    return fired
  }

  /** 解掉可以被 by 解的狀態（急救止血：first_aid）。回傳解掉了哪幾個。 */
  cleanse(target: BattleUnit, by: string): string[] {
    const gone = target.statuses.filter((s) => statusRuleOf(this.k.content, s.id)?.cleansedBy?.includes(by)).map((s) => s.id)
    for (const id of gone) this.removeStatus(target, id)
    return gone
  }

  // ---- 義體（dev/adr/0015 第三節） ----

  /**
   * 讓目標的一件義體失效（off）或超頻（boost）：挑一件（opts.pick 指定第幾件 → opts.kind 指定哪一種 → 第一件還沒帶這個狀態的），
   * 給單位狀態 off_<種類> 或 boost_<種類>（規則表沒有的退回 off_generic、boost_generic）；每一種義體差多少是規則表的資料，核心不寫數字。
   * 回傳挑到的那一件（就是 target.implants 裡的那個物件）；沒有可挑的（沒有義體、指定的那一件或那一種沒有、每一件都已經帶著這個狀態、
   * 目標已經退出）回傳 null，不記拍。「還沒帶這個狀態」看的是狀態 id：同一種的兩件、或都退回 _generic 的兩件，共用同一個狀態，
   * 第二次就沒有可挑的（要換掉第一件的時間，用 pick 指定）。狀態查不到（連 _generic 都沒有）丟錯，訊息寫出要哪一個狀態 id。記一拍 status。
   * 打不壞的（標籤 implant_hardened 或 implant_hardened:<種類>，只對 off）：沒指定時略過它去挑下一件，指定到它回傳 null、不記拍。
   */
  implantStatus(target: BattleUnit, mode: 'off' | 'boost', opts: ImplantStatusOpts = {}): BattleImplant | null {
    const list = target.implants ?? []
    if (!list.length || target.out) return null
    const statusOf = (i: BattleImplant): string => {
      const own = `${mode}_${i.kind}`
      const generic = `${mode}_generic`
      if (statusRuleOf(this.k.content, own)) return own
      if (statusRuleOf(this.k.content, generic)) return generic
      throw new Error(`義體「${i.name}」要 ${own} 這個狀態（規則表沒有的退回 ${generic}），兩個都查不到：先在規則表（battle_status）補上`)
    }
    // 打不壞的義體（M4-core-gaps 第 2 項）：單位帶著標籤 implant_hardened（全部）或 implant_hardened:<種類>（那一種；皮下裝甲）的，失效（off）一律不挑它；超頻不受影響
    const hardened = (i: BattleImplant): boolean => mode === 'off' && (target.tags.includes(IMPLANT_HARDENED) || target.tags.includes(`${IMPLANT_HARDENED}:${i.kind}`))
    let chosen: BattleImplant | undefined
    if (opts.pick !== undefined) chosen = Number.isInteger(opts.pick) ? list[opts.pick] : undefined
    else if (opts.kind !== undefined) chosen = list.find((i) => i.kind === opts.kind)
    else chosen = list.find((i) => !hardened(i) && !target.statuses.some((st) => st.id === statusOf(i)))
    if (!chosen || hardened(chosen)) return null
    const id = statusOf(chosen)
    const given = this.applyStatus(target, id, { ...(opts.by ? { by: opts.by } : {}), ...(opts.turns !== undefined ? { turns: opts.turns } : {}), ...(opts.until ? { until: opts.until } : {}), quiet: true })
    if (!given) return null
    const word = mode === 'off' ? '失效了' : '超頻了'
    this.say(`${unitTag(target)} 的${chosen.name}${word}。`, 'status', { target: target.id, status: id, implant: chosen.kind, mode, ...(opts.by ? { by: opts.by.id } : {}) }, opts.by)
    return chosen
  }

  // ---- 倒下、退出與結果 ----

  /**
   * 這個人退出戰鬥。how：down（生命歸零倒下）、burnout（餘韻疊滿再過載，昏過去）、subdued（被制伏）、
   * surrendered（投降）、fled（逃走）、removed（被帶走）；內海另有 jacked_out（拔線）與 pinned（被釘住，登不出去；紀錄標籤 pin）。
   * 戰鬥中沒有人會死（COMBAT_SYSTEM 8.2 節）。
   * 先問 out.before 掛點有沒有人擋下：擋下的回傳 false、什麼都不做（生命歸零而來的，生命至少 1；其餘由處理函式自己改）。
   * 回傳這一次有沒有讓他退出（已經退出的也回傳 false）。
   */
  setOut(u: BattleUnit, how: string, by?: BattleUnit): boolean {
    if (u.out || this.isStandIn(u)) return false
    const as = this.outAsk(u, how, by)
    if (as === null) return false
    this.leave(u, as, by)
    return true
  }

  /**
   * 開戰時留在場外（這一場不在場；dev/adr/0028 第一節）：只能在開場的那一刻用——掛點 battle.start 的處理函式裡（run.opening），其餘時候丟錯。
   * 例：深海回聲廳被聲音叫走的人（features/deep）。他沒有打這一場：out 記 ABSENT（'absent'）、離開站位與先攻順序、狀態清空；
   * 他的機體拿下（hull 那一拍照記）、他放的東西收掉（不記拍）；開打的人數（origin.headcount）少一；記一拍 absent（text 是那一句，data 併進那一拍、帶 unit 與 side）；
   * 排列當作他不在：站在他後面的人各往前一格（不看遮蔽：遮蔽是格子的，留在原地；不記拍、不發 compacted），後方排隊的人補進空格（reinforce）。
   * 不問 out.before、不發 out、不看結果（setOut 是「打到一半退出」，這裡不是）。戰鬥結束時核心不把他的三條軌寫回角色；全隊拔線的脫離不看他。
   * 已經退出的、替身、或他是這一方最後一個還在的人時不做、回傳 false（總得有人打；要誰留下由呼叫的人先決定）。
   */
  sitOut(u: BattleUnit, text: string, data: Record<string, unknown> = {}): boolean {
    if (!this.opening) throw new Error('sitOut 只能在開場的時候用（掛點 battle.start 的處理函式裡）；打到一半退出用 setOut')
    if (u.out || this.isStandIn(u)) return false
    if (standing(this.battle, u.side) <= 1) return false
    const b = this.battle
    const had = u.slot
    if (u.hull) this.dropHull(u, 'out')
    for (const o of b.overlays) if (o.owner === u.id && !o.down) this.dropOverlay(o, undefined, true)
    u.out = ABSENT
    u.slot = 0
    u.statuses = []
    delete u.watch
    b.order = b.order.filter((id) => id !== u.id)
    b.reserve[u.side] = b.reserve[u.side].filter((id) => id !== u.id)
    if (b.called?.includes(u.id)) {
      b.called = b.called.filter((id) => id !== u.id)
      if (!b.called.length) delete b.called
    }
    if (b.origin.headcount) b.origin.headcount[u.side] = Math.max(0, b.origin.headcount[u.side] - 1)
    this.say(text, 'absent', { ...data, unit: u.id, side: u.side })
    if (had >= 1) {
      for (const x of unitsOf(b, u.side)) if (x.slot > had) x.slot -= 1
      this.reinforce(u.side)
    }
    return true
  }

  /**
   * 即將退出：問 out.before。擋下（out.prevent）回傳 null（因為生命歸零而來的，生命拉回至少 1）；沒擋回傳實際的退出方式：
   * 處理函式把 out.as 設成另一種退出方式（M7-skill-mech-a K7，還不准睡：網內倒下改成拔線 jacked_out）就照它退出，沒設是原本的 how。
   * out.as 只收 OUT_AS_ALLOWED 裡的字（現在是 jacked_out），其餘不理
   */
  private outAsk(u: BattleUnit, how: string, by?: BattleUnit): string | null {
    const out: { prevent?: boolean; as?: string } = {}
    this.k.battle.emit('out.before', { run: this, unit: u, how, ...(by ? { by } : {}), out })
    if (out.prevent) {
      if (how === 'down' && u.hp && u.hp.now < 1) u.hp.now = 1
      return null
    }
    if (out.as !== undefined && out.as !== how && (OUT_AS_ALLOWED as readonly string[]).includes(out.as)) {
      this.say(`${unitTag(u)} 沒有${how === 'burnout' ? '昏過去' : '倒在這裡'}：${out.as === 'jacked_out' ? '他被強制斷線，回到了現實。' : '他用別的方式退出了。'}`, 'status', { target: u.id, how, as: out.as })
      return out.as
    }
    return how
  }

  /** 退出的後半（沒有人擋下之後）：記下 out、停機、發 out 掛點、補位、看結果。 */
  private leave(u: BattleUnit, how: string, by?: BattleUnit): void {
    if (u.out) return
    u.out = how
    delete u.watch
    // 叫來還沒進場的人在後方就退出了（被帶走）：不再等著進場，也不留在後方排隊
    if (this.battle.called?.includes(u.id)) {
      this.battle.called = this.battle.called.filter((id) => id !== u.id)
      if (!this.battle.called.length) delete this.battle.called
      this.battle.reserve[u.side] = this.battle.reserve[u.side].filter((id) => id !== u.id)
    }
    u.statuses = u.statuses.filter((s) => s.id !== LOSE_TURN)
    const words: Record<string, string> = { down: u.side === 'foe' ? '被打倒了' : '倒下了', burnout: '昏了過去', subdued: '被制伏，退出戰鬥', surrendered: '投降了', fled: '逃走了', removed: '被帶走了', jacked_out: '拔線離開了', pinned: '被釘住了，退出戰鬥，登不出去', dismissed: '支援的時間到了，離開了戰場' }
    const tag = how === 'subdued' ? 'subdue' : how === 'surrendered' ? 'surrender' : how === 'fled' ? 'flee' : how === 'jacked_out' ? 'jack_out' : how === 'pinned' ? 'pin' : how === DISMISSED ? 'leave' : 'down'
    if (how !== 'burnout') this.say(`${unitTag(u)} ${words[how] ?? '退出了戰鬥'}。`, tag, { target: u.id, how, rank: u.rank, side: u.side, ...(by ? { by: by.id } : {}) }, by)
    else this.say(`${unitTag(u)} 倒下了。`, 'down', { target: u.id, how, rank: u.rank, side: u.side, ...(by ? { by: by.id } : {}) }, by)
    // 開著機體的人退出：機體跟著拿下（dev/adr/0021 第一節）。發的時候 out 已經記了，處理函式對他加感載不會再讓他過載一次
    if (u.hull) this.dropHull(u, 'out')
    // 操作者退出（COMBAT_SYSTEM 9.1 節；dev/adr/0015 第三節）：他的東西，autonomous 的沒有操作者、自己動（自律）；其餘的停機
    for (const o of this.battle.overlays) {
      if (o.owner !== u.id || o.down) continue
      if (o.autonomous) this.orphan(o)
      else this.dropOverlay(o, undefined, true)
    }
    // 他再也沒有回合了：給別人的、「到他的回合開始／結束」的狀態沒有人會數，現在結束（和監視、守著一樣；W012）
    for (const holder of Object.values(this.battle.units)) {
      if (holder === u) continue
      // 已經退出的人身上的不再記拍（沒有人看得到）
      for (const st of [...holder.statuses]) if ((st.until.at === 'turn_start' || st.until.at === 'turn_end') && st.until.of === u.id) this.removeStatus(holder, st.id, !!holder.out)
    }
    // 照他的回合拿掉的暫時升降也一樣（M7-tuning-core MA17；原本 abilities 的 cover_temp，W012）
    this.expireShifts(u.id)
    this.k.battle.emit('out', { run: this, unit: u, how, ...(by ? { by } : {}) })
    this.compact(u.side)
    this.checkResult()
  }

  /**
   * 把因為生命歸零倒下的人救回來（out 是 down 的才收；burnout、subdued 與還在場上的回傳 false）。
   * 回到場上：有空格放最後面的空格（和增援同一條，dev/adr/0013 C6），沒有空格就排進後方的最前面；
   * 生命是給的數字（最少 1、不超過上限），行動點 0，狀態與姿態清空，先攻的順位不變。戰鬥已經分出結果之後不能救。
   * 最後發 revive 掛點：功能記在他身上的限時的東西（buff、持續型快駭）在那裡清（dev/adr/0015 補記 M1b-review-core）。
   */
  revive(u: BattleUnit, hp: number): boolean {
    if (!u.hp) return false
    // 給的數字不是有限數（NaN、無限）當 1（dev/adr/0015 第二節；M7-red-sweep：rejoin 把它當「沒給」會照退出時的生命）
    return this.rejoin(u, 'down', { hp: Number.isFinite(hp) ? hp : 1 })
  }

  /**
   * 把以 from 這種方式退出的人拉回場上（M7-skill-keys K11；revive 是 from 為 down 的這一種）：out 不是 from 的回傳 false。
   * 回到場上的做法和 revive 一樣（最後面的空格或後方的最前面、行動點 0、狀態與姿態清空、先攻的順位不變）；
   * 給了 hp 才改生命（最少 1、不超過上限），沒給就照他退出時的生命（至少 1）。戰鬥已經分出結果之後不能拉。
   * 記一拍 revive（data 帶 from）；最後發 revive 掛點（帶 from）。
   */
  rejoin(u: BattleUnit, from: string, o: { hp?: number } = {}): boolean {
    if (this.over || !u.out || u.out !== from || this.isStandIn(u)) return false
    const b = this.battle
    delete u.out
    u.slot = 0
    if (u.hp) u.hp.now = clamp(o.hp !== undefined && Number.isFinite(o.hp) ? Math.round(o.hp) : Math.max(1, u.hp.now), 1, u.hp.max)
    u.ap.now = 0
    u.statuses = []
    delete u.stance
    // 最後面的空格（被斷路的格子跳過：補位進不去）
    const slot = this.lastFreeSlot(u.side)
    if (slot) u.slot = slot
    else b.reserve[u.side].unshift(u.id)
    const back = from === 'down' ? `重新站了起來（生命 ${u.hp?.now ?? 0}）` : from === 'pinned' ? '身上的釘子拆掉了，回到戰鬥' : '回到戰鬥'
    this.say(`${unitTag(u)} ${back}${slot ? `，回到第 ${slot} 格` : '，在後方等著補上來'}。`, 'revive', { unit: u.id, ...(u.hp ? { hp: u.hp.now } : {}), slot, side: u.side, ...(from !== 'down' ? { from } : {}) }, u)
    if (slot) {
      this.exposed(u)
      this.compact(u.side)
    }
    // 功能自己記在他身上的限時的東西（buff、持續型快駭）也屬於「狀態清空」：由功能在這個掛點清
    this.k.battle.emit('revive', { run: this, unit: u, from })
    return true
  }

  /**
   * 叫一個人來增援（dev/adr/0016 第五節；dev/adr/0013 C6）：照開戰時同一條路把 ref 解成單位（來源查不到丟錯；沒有空格時不解，直接回傳 null），排進這一方後方的最前面，
   * 記一拍 call_in；**下一輪開頭**（round.start 之前）補進最後面的空格：先攻當場擲（照一般的補位）、行動點從上限開始、照先攻排進順序，
   * 那一輪他就輪得到。回傳這個單位（還在後方：slot 是 0、不在先攻的順序裡；id 是新發的 a5、f5……）。
   * 這一方現在沒有空格（站在場上的加上後方等著的〔含已經叫了還沒進場的〕，已經有四個）：回傳 null，什麼都不動。
   * 到下一輪開頭時空格被別人佔了（倒下的人被救回來）：他留在後方，照平常的補位等（有人倒下才進場）。
   * 叫來的人在叫來的那一刻發一次 unit.ready（功能把自己的資料掛上去）。戰鬥已經分出結果之後回傳 null。
   * 叫得動誰（候補名單、叫了幾次、花什麼）由呼叫的功能先查：這裡不看 view.bench 的 blocks。
   */
  callIn(side: BattleSide, ref: UnitRef, opts: CallInOpts = {}): BattleUnit | null {
    const b = this.battle
    if (this.over) return null
    // 空格 = 四格 − 站在場上的 − 在後方等著補上來的（含叫了還沒進場的：他們已經佔了一個空格）
    if (unitsOf(b, side).length + b.reserve[side].length >= BATTLE_SLOTS) return null
    // 有空格才解（解的時候不改任何狀態；來源查不到丟錯，狀態還是沒有動）
    const ctx: UnitSourceCtx = { k: this.k, state: this.state, side, mode: b.mode, grade: b.grade, allyCount: b.origin.headcount?.ally ?? Object.values(b.units).filter((x) => x.side === 'ally').length }
    const init = resolveUnit(this.k, this.state, ref, ctx, this.mode)
    let n = Object.values(b.units).filter((x) => x.side === side).length + 1
    const prefix = side === 'ally' ? 'a' : 'f'
    while (b.units[`${prefix}${n}`]) n += 1
    const u = buildUnit(init, ref, `${prefix}${n}`, side, 0)
    // 剛上場的人行動點從上限開始（C6）；功能在 unit.ready 裡可以再改
    u.ap.now = u.ap.max
    b.units[u.id] = u
    b.reserve[side].unshift(u.id)
    b.called = [...(b.called ?? []), u.id]
    // 功能把自己的資料掛上去；那一邊記的拍子（和開打時一樣）不進紀錄
    const mark = this.beats.length
    this.k.battle.emit('unit.ready', { run: this, unit: u })
    this.beats.length = mark
    // 同名的敵人接上編號（0ky-B）：場上已經有一個同名、還沒編號的，那一個補上「甲」
    markSameNames(b)
    this.say(opts.text ?? `${unitTag(u)} 被叫來支援，下一輪開頭進場。`, 'call_in', { unit: u.id, side, ...(opts.by ? { by: opts.by.id } : {}) }, opts.by)
    return u
  }

  /**
   * 叫來還沒進場的人（run.callIn）在一輪的開頭補進場（startRound 在 round.start 之前呼叫）：照叫的順序，各補進最後面的空格；
   * 那一輪他就輪得到（開頭的時候誰都還沒動）。沒有空格的（被別人佔了）留在後方，不再算「叫來的」，之後照平常的補位。
   */
  admitCalled(): void {
    const b = this.battle
    const list = b.called
    if (!list) return
    delete b.called
    for (const id of list) {
      const u = b.units[id]
      if (!u || u.out || u.slot >= 1 || this.over) continue
      const slot = this.lastFreeSlot(u.side)
      if (!slot) continue
      const queue = b.reserve[u.side]
      const at = queue.indexOf(id)
      if (at >= 0) queue.splice(at, 1)
      this.enter(u, slot, true)
    }
  }

  // ---- 和人重疊的東西（COMBAT_SYSTEM 第 9 節；dev/adr/0015 第三節） ----

  /**
   * 掛上一台和人重疊的東西（無人機、砲塔、立牌、內海的守衛程式）：發 id、查那一格有沒有別台、有操作者時問他的修正。
   * 那一格已經掛著一台沒被擊落的丟 BattleBlocked（狀態不變）。有 owner 時耐久（現在與上限）、護甲、迴避各加他的修正
   * overlay_hp、overlay_armor、overlay_evade（標籤是 [種類]）；沒有操作者的照給的數字，不問。
   * 記一拍 overlay；text 可以換掉那一句（沒寫：有操作者是「某某 放出…，掛在第 N 格。」，沒有是「…掛在我方第 N 格。」）。回傳掛上去的那一台。
   * 連得住幾台（overlay_cap）由放它的功能先查；這裡只管每格一台。
   */
  addOverlay(init: BattleOverlayInit, o: { text?: string } = {}): BattleOverlay {
    const b = this.battle
    if (!Number.isInteger(init.slot) || init.slot < 1 || init.slot > BATTLE_SLOTS) throw new Error(`${init.name} 要掛在第 1～${BATTLE_SLOTS} 格，不是 ${String(init.slot)}`)
    if (overlayAt(b, init.side, init.slot)) throw new BattleBlocked(['這一格已經掛著一台了。'])
    const owner = init.owner !== undefined ? this.unit(init.owner) : undefined
    const tags = [init.kind]
    const plus = (kind: 'overlay_hp' | 'overlay_armor' | 'overlay_evade'): number => (owner ? sum(this.mods(kind, owner, undefined, undefined, tags)) : 0)
    const hp = plus('overlay_hp')
    const max = Math.max(1, init.hp.max + hp)
    const overlay: BattleOverlay = {
      ...init, id: `o${(b.seq += 1)}`,
      hp: { now: clamp(init.hp.now + hp, 1, max), max }, armor: Math.max(0, init.armor + plus('overlay_armor')), evade: init.evade + plus('overlay_evade'),
      ...(init.weapon ? { weapon: clone(init.weapon) } : {}), ...(init.ext ? { ext: clone(init.ext) } : {}),
      used: false, down: false,
    }
    if (overlay.owner === undefined) delete overlay.owner
    b.overlays.push(overlay)
    const text = o.text ?? (owner ? `${owner.name} 放出${overlay.name}，掛在第 ${overlay.slot} 格。` : `${overlay.name}掛在${SIDE_NAME[overlay.side]}第 ${overlay.slot} 格。`)
    this.say(text, 'overlay', { overlay: overlay.id, kind: overlay.kind, slot: overlay.slot }, owner)
    return overlay
  }

  /** 和人重疊的東西被擊落或停機。 */
  dropOverlay(o: BattleOverlay, by?: BattleUnit, quiet = false): void {
    if (o.down) return
    o.down = true
    this.say(quiet ? `${o.name}停機了。` : `${o.name}被擊落了。`, 'overlay.down', { overlay: o.id, kind: o.kind, ...(o.owner ? { owner: o.owner } : {}), ...(by ? { by: by.id } : {}) }, by)
    if (!quiet) this.k.battle.emit('overlay.down', { run: this, overlay: o, ...(by ? { by } : {}) })
  }

  /** 操作者退出之後自律（autonomous 的那一台）：沒有操作者、每一輪自己動（auto）、ext.orphan。不發 overlay.down、不停機。 */
  private orphan(o: BattleOverlay): void {
    delete o.owner
    o.auto = true
    o.ext = { ...o.ext, orphan: true }
    this.say(`${o.name}失去了操作者，進入自律模式。`, 'overlay', { overlay: o.id, kind: o.kind, slot: o.slot, orphan: true })
  }

  /**
   * 替身：和人重疊的東西自己開火時的攻擊者，由核心臨時組出來，不在 battle.units 裡、不寫進戰鬥狀態。
   * 名字、哪一方、哪一格、迴避、護甲照那一台；武器是它自己的；傷害倍率照 ext.dmgMult（{ hp, load }，或一個數字當生命的倍率；沒寫都是 1）；
   * 標籤 machine、overlay；ext.overlay 是那一台的 id。沒有 hp 與 load（對它做回復、感載、傷害都沒有效果），
   * 狀態給不上去（applyStatus 回傳 false）、推拉不動（shift、place 回傳 false）。凡是拿到 attacker 的掛點都可能拿到替身：
   * 要對攻擊者做攻擊以外的事的功能先看 ext.overlay（或 run.overlayOfStandIn）。
   */
  standIn(o: BattleOverlay): BattleUnit {
    const m = o.ext?.dmgMult
    const mult = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 1)
    const dmgMult = typeof m === 'number' ? { hp: mult(m), load: 1 } : isRecord(m) ? { hp: mult(m.hp), load: mult(m.load) } : { hp: 1, load: 1 }
    return {
      id: o.id, side: o.side, slot: o.slot, name: o.name, control: 'ai', grade: this.battle.grade, rank: 'minion',
      attrs: Object.fromEntries(ATTR_IDS.map((id) => [id, 10])) as BattleUnit['attrs'], skills: {},
      armor: o.armor, layers: 0, layersMax: 0, sensitivity: 50, sink: 0,
      ap: { now: 0, max: 0, regen: 0 }, pools: {}, weapons: o.weapon ? [o.weapon] : [], wield: 0,
      evade: o.evade, initBonus: 0, initiative: 0, statuses: [], dmgMult, tags: [...OVERLAY_STAND_IN_TAGS], quick: [], uses: {}, wounds: {},
      ext: { overlay: o.id },
    }
  }

  /** 這個單位是不是替身（核心臨時組的，不在 battle.units 裡）。 */
  isStandIn(u: BattleUnit): boolean {
    return typeof u.ext?.overlay === 'string' && this.battle.units[u.id] !== u
  }

  /** 替身對應的那一台（掛著、還沒被擊落的）；不是替身，或那一台已經被擊落、不見了就是 undefined。 */
  overlayOfStandIn(u: BattleUnit): BattleOverlay | undefined {
    if (!this.isStandIn(u)) return undefined
    return this.battle.overlays.find((x) => x.id === u.ext.overlay && !x.down)
  }

  /**
   * 這個單位已經不能再出手了：人退出了（倒下、制伏、逃走……），或是替身而那一台已經被擊落、收走。
   * 攻擊者在反應裡被打下來之後，「攻擊的人已經退出就停」問的是這個：只看 `u.out` 對替身永遠不成立（替身沒有 out，被擊落的是那一台）。
   * 不在戰鬥裡的單位（後方排隊的）不算退出。
   */
  gone(u: BattleUnit): boolean {
    return !!u.out || (this.isStandIn(u) && !this.overlayOfStandIn(u))
  }

  /**
   * 這一台自己開火：用它自己的武器（opts.weapon 可以換）、傷害乘 ext.dmgMult；攻擊者是替身（standIn），
   * attack.before、attack.after 拿到的 attacker 帶 ext.overlay。其餘和 run.attack 一樣（命中、要害、遮蔽、重創、反應）。
   * 這一台已經被擊落回傳 aborted；沒有武器丟錯。對方的反應用 run.attack 打回去時，打的是這一台的耐久。
   */
  overlayAttack(o: BattleOverlay, target: BattleUnit, opts: AttackOpts = {}): AttackResult {
    const weapon = opts.weapon ?? o.weapon
    if (!weapon) throw new Error(`${o.name} 沒有武器`)
    if (o.down) return { hit: false, crit: false, natural: 0, total: 0, evade: 0, raw: 0, dealt: 0, track: 'none', wound: false, downed: false, aborted: true }
    return this.attack(this.standIn(o), target, { ...opts, weapon })
  }

  /** 一方全部倒下或退出：分出結果。 */
  checkResult(): void {
    if (this.battle.result) return
    if (standing(this.battle, 'ally') === 0) {
      // 個人的脫離（N12）：我方每一個人都是用 mode.leave.out 退出（內海：全員拔線）才算脫離，待遇照 fled；有一個人不是（倒下、被釘住、被制伏）就是戰敗
      const leave = this.mode.leave
      // 開戰時就不在場的人（sitOut，out 是 ABSENT）沒有打這一場，不算進這一隊
      const mine = Object.values(this.battle.units).filter((u) => u.side === 'ally' && u.out !== ABSENT)
      if (leave && mine.length > 0 && mine.every((u) => u.out === leave.out)) this.finish(leave.outcome, '全隊都平安離開了這場戰鬥。')
      else this.finish('lose', '全隊倒下：戰敗。')
    } else if (standing(this.battle, 'foe') === 0) this.finish('win', '敵人全部倒下或退出：勝利。')
  }

  /**
   * 這場戰鬥分出結果了（勝、敗、脫離、投降，或功能自己的結果）。之後不再有人行動；結束的報告由外殼提交。
   * 還掛著機體的人在這裡拿下（dropHull(u, 'battle_end')；在 battle.result 與結果那一拍之後）：結束的處理函式（k.battle.onEnd）看到的單位已經沒有機體、
   * 武器是原本的，功能在 hull.end 記下的東西（unit.ext）跟著戰鬥狀態走到那裡（dev/adr/0021 第一節）。
   */
  finish(outcome: string, text: string): void {
    if (this.battle.result) return
    this.battle.result = { outcome, text }
    for (const u of Object.values(this.battle.units)) delete u.watch
    this.k.battle.emit('battle.result', { run: this, outcome })
    this.say(text, 'battle.end', { outcome })
    for (const u of Object.values(this.battle.units)) if (u.hull) this.dropHull(u, 'battle_end')
  }

  // ---- 機體（機甲、內海的構裝體；COMBAT_SYSTEM 9.3、9.4 節；dev/adr/0021 第一節） ----

  /**
   * 掛上一具機體（啟動機甲、構裝體；開場就掛著的墳場殘骸也用它）：記下單位原本的武器與手上那一把（hull.saved），
   * 換成 init.weapons（手上拿第一把）；沒給武器時，有生命那一條的戰場（現實）是一把拳頭（hullFist：近戰 2d6 物理），內海就是沒有武器。
   * 記一拍 hull（data: { target, mount: true, name, hp: { now, max } }；text 可以換掉那一句），再發 hull.mount。回傳掛上去的那一筆（就是 u.hull）。
   * 已經有機體、已經退出、戰鬥已經分出結果、格式不對（耐久至少 1、回灌 0～1……）都丟錯：條件由啟動的功能先查（灰掉的原因是它的事）。
   */
  mountHull(u: BattleUnit, init: BattleHullInit, o: { text?: string } = {}): BattleHull {
    if (u.hull) throw new Error(`${u.name} 已經有機體了（${u.hull.name}）`)
    if (u.out || this.over) throw new Error(`${u.name} 不在戰鬥裡，掛不上機體`)
    const bad = hullInitProblems(init)
    if (bad.length) throw new Error(`機體的格式不對：${bad.join('；')}`)
    const { weapons, ...rest } = clone(init)
    const hull: BattleHull = { ...rest, saved: { weapons: u.weapons, wield: u.wield } }
    u.weapons = weapons?.length ? weapons : this.mode.tracks.includes('hp') ? [hullFist(u)] : []
    u.wield = 0
    u.hull = hull
    this.say(o.text ?? `${unitTag(u)} 啟動了${hull.name}（機體 ${hull.hp.now}／${hull.hp.max}）。`, 'hull', { target: u.id, mount: true, name: hull.name, hp: { now: hull.hp.now, max: hull.hp.max } }, u)
    this.k.battle.emit('hull.mount', { run: this, unit: u, hull })
    return hull
  }

  /** 正在拿下機體的單位（dropHull 的處理函式裡又叫到同一個單位的 dropHull 時不重複）。不是戰鬥狀態，不存檔。 */
  private dropping = new Set<string>()

  /**
   * 拿下機體：why 是 time（時間到）、break（歸零）、manual（自己解除）、eject（逃生艙）、out（機師退出）、battle_end（戰鬥結束）之一，別的值丟錯。
   * 沒有機體什麼都不做。先記一拍 hull（data: { target, end: why }；text 可以換掉那一句），再發 hull.end（**這時 u.hull 還在**、武器還是機甲的），
   * 然後把武器換回記下的（hull.saved；直接寫在單位上、沒有經過 mountHull 的機體不動武器）、拿掉 u.hull。
   * 同一個單位的 dropHull 在 hull.end 的處理函式裡又被叫（損毀的感載讓機師昏過去而退出）時不重複發。
   */
  dropHull(u: BattleUnit, why: HullEndWhy, o: { text?: string } = {}): void {
    if (!(HULL_END_REASONS as readonly string[]).includes(why)) throw new Error(`dropHull 的原因只能是 ${HULL_END_REASONS.join('、')}，不是 ${String(why)}`)
    const hull = u.hull
    if (!hull || this.dropping.has(u.id)) return
    const words: Record<HullEndWhy, string> = {
      time: `${unitTag(u)} 的${hull.name}時間到，解除了。`,
      break: `${unitTag(u)} 的${hull.name}損毀，解除了。`,
      manual: `${unitTag(u)} 解除了${hull.name}。`,
      eject: `${unitTag(u)} 從${hull.name}彈射出來。`,
      out: `${unitTag(u)} 的${hull.name}跟著解除了。`,
      battle_end: `${unitTag(u)} 的${hull.name}隨著戰鬥結束解除了。`,
    }
    this.say(o.text ?? words[why], 'hull', { target: u.id, end: why }, u)
    this.dropping.add(u.id)
    try {
      this.k.battle.emit('hull.end', { run: this, unit: u, why, hull })
    } finally {
      this.dropping.delete(u.id)
    }
    // 處理函式已經把它換掉了（不該這樣做；保險起見只拿掉同一具）
    if (u.hull !== hull) return
    if (hull.saved) {
      u.weapons = hull.saved.weapons
      u.wield = hull.saved.wield >= 0 && hull.saved.wield < u.weapons.length ? hull.saved.wield : 0
    }
    delete u.hull
  }

  /**
   * 改機體的幾個欄位：只收 stalled、open、backlash、off、turns、ap、ext（其他鍵丟錯；沒有機體丟錯）。
   * 值是 undefined 的拿掉那個欄位（turns 拿掉就是不再倒數）；stalled、open 是 false、off 是空的也拿掉。ext 是淺層合併（值是 undefined 的鍵拿掉）。
   * 不記拍：給玩家看的話由呼叫的人說。回傳改好的那一筆。
   */
  patchHull(u: BattleUnit, patch: HullPatch): BattleHull {
    const hull = u.hull
    if (!hull) throw new Error(`${u.name} 沒有機體`)
    const bad = hullPatchProblems(patch)
    if (bad.length) throw new Error(`patchHull：${bad.join('；')}`)
    const has = (k: keyof HullPatch) => Object.prototype.hasOwnProperty.call(patch, k)
    for (const flag of ['stalled', 'open'] as const) {
      if (!has(flag)) continue
      if (patch[flag]) hull[flag] = true
      else delete hull[flag]
    }
    if (has('backlash') && patch.backlash !== undefined) hull.backlash = patch.backlash
    if (has('off')) {
      if (patch.off?.length) hull.off = [...new Set(patch.off)]
      else delete hull.off
    }
    for (const num of ['turns', 'ap'] as const) {
      if (!has(num)) continue
      if (patch[num] === undefined) delete hull[num]
      else hull[num] = patch[num]
    }
    if (has('ext')) {
      if (patch.ext === undefined) delete hull.ext
      else {
        const ext: Record<string, unknown> = { ...(hull.ext ?? {}) }
        for (const [key, v] of Object.entries(patch.ext)) {
          if (v === undefined) delete ext[key]
          else ext[key] = clone(v)
        }
        if (Object.keys(ext).length) hull.ext = ext
        else delete hull.ext
      }
    }
    return hull
  }

  // ---- 先攻的順序 ----

  /** 對調兩個人在先攻順序裡的位置；現在輪到的人不變（他還是現在輪到的那一個）。兩個人有一個不在順序裡回傳 false。 */
  swapOrder(a: BattleUnit, b: BattleUnit): boolean {
    const order = this.battle.order
    const i = order.indexOf(a.id)
    const j = order.indexOf(b.id)
    if (a.id === b.id || i < 0 || j < 0) return false
    const current = order[this.battle.turn]
    order[i] = b.id
    order[j] = a.id
    if (current) this.battle.turn = order.indexOf(current)
    this.say(`${unitTag(a)} 和 ${unitTag(b)} 對調了行動的順序。`, undefined, { a: a.id, b: b.id })
    return true
  }

  /** 這一輪已經動過、或正在動：順位在現在輪到的人之前、或就是他。不在先攻順序裡（還在後方排隊、已經不在了）回傳 false。 */
  hasActed(u: BattleUnit): boolean {
    const i = this.battle.order.indexOf(u.id)
    return i >= 0 && i <= this.battle.turn
  }

  /**
   * 把這一輪還沒動過的人排到現在輪到的人後面一位（下一個就輪到他）。
   * 動過沒有，預設看現在的順位；對調順位之後要問的是「對調之前」動過沒有（大局：被換到前面的人，原本在後面才算還沒動過），
   * 這時由呼叫的人在對調之前用 hasActed 問好，把結果用 opts.acted 帶進來。
   * 已經動過的、正在動的、已經退出或不在場上的、不在順序裡的回傳 false，順序不動。他本來排在現在輪到的人前面（對調過）時，
   * 要把輪到的人的指標跟著修正，輪到的還是原來那個人。
   */
  actNext(u: BattleUnit, opts: { acted?: boolean } = {}): boolean {
    const b = this.battle
    const i = b.order.indexOf(u.id)
    const cur = b.order[b.turn]
    if (i < 0 || cur === undefined || u.id === cur || (opts.acted ?? i <= b.turn) || !onField(u)) return false
    if (i !== b.turn + 1) {
      b.order.splice(i, 1)
      b.turn = b.order.indexOf(cur)
      b.order.splice(b.turn + 1, 0, u.id)
    }
    this.say(`${unitTag(u)} 排到下一個行動。`, undefined, { unit: u.id })
    return true
  }

  /**
   * 延後到這一輪最後（M7-DD5；效果 order { to: 'last' }）。這一輪還沒動過的：排到先攻順序的最後面；已經動過或正在動的：下一輪排最後
   * （那一輪開始前才移過去）。那一輪結束時放回原來的位置（settleDelays）。已經延後的（這一輪的、或排到下一輪的）不重複；
   * 退出的、不在場上的、不在順序裡的回傳 false。這兩種都不記拍。
   */
  delayToEnd(u: BattleUnit): boolean {
    const b = this.battle
    const i = b.order.indexOf(u.id)
    if (i < 0 || u.out || !onField(u) || b.delayed?.some((d) => d.unit === u.id && d.round >= b.round)) return false
    const list = b.delayed ?? []
    if (i > b.turn) {
      list.push({ unit: u.id, round: b.round, prev: i > 0 ? b.order[i - 1]! : null })
      b.order.splice(i, 1)
      b.order.push(u.id)
      b.delayed = list
      this.say(`${unitTag(u)} 被延後到這一輪最後。`, undefined, { unit: u.id, delay: 'now' })
      return true
    }
    list.push({ unit: u.id, round: b.round + 1 })
    b.delayed = list
    this.say(`${unitTag(u)} 下一輪會排在最後。`, undefined, { unit: u.id, delay: 'next' })
    return true
  }

  /**
   * 一輪結束時（turn.ts 的 endRound，round 還沒加 1）：這一輪延後的人放回原來的位置（延後之前排在他前面的人之後，倒著放回，
   * 原本的相對順序不變；那個人不在順序裡了就照先攻插回去），再把排到下一輪的移到最後面。這時誰都還沒動（turn 是 0）。
   */
  settleDelays(): void {
    const b = this.battle
    if (!b.delayed?.length) return
    const now = b.delayed.filter((d) => d.round <= b.round)
    const later = b.delayed.filter((d) => d.round > b.round)
    for (const d of [...now].reverse()) {
      const u = b.units[d.unit]
      const at = b.order.indexOf(d.unit)
      if (!u || at < 0) continue
      b.order.splice(at, 1)
      if (d.prev === null) b.order.unshift(d.unit)
      else if (d.prev !== undefined && b.order.includes(d.prev)) b.order.splice(b.order.indexOf(d.prev) + 1, 0, d.unit)
      else {
        const to = b.order.findIndex((id) => b.units[id] && initiativeOrder(u, b.units[id]!) < 0)
        if (to < 0) b.order.push(d.unit)
        else b.order.splice(to, 0, d.unit)
      }
    }
    const next: BattleDelay[] = []
    for (const d of later) {
      const at = b.order.indexOf(d.unit)
      const u = b.units[d.unit]
      if (!u || at < 0 || u.out) continue
      next.push({ unit: d.unit, round: d.round, prev: at > 0 ? b.order[at - 1]! : null })
      b.order.splice(at, 1)
      b.order.push(d.unit)
    }
    if (next.length) b.delayed = next
    else delete b.delayed
  }

  // ---- 效果（dev/adr/0015 第一節） ----

  /**
   * 照順序做一串效果（道具、技能、招牌行動、武器的附帶效果、快駭的 { op, ... }）：解析每一筆的 who（落在誰身上）與 if（看上一筆的結果），
   * 再呼叫註冊的處理函式。op 查不到、who 或 if 不在清單裡丟錯。回傳最後的 last（上一筆攻擊或檢定的結果）。詳見 effects.ts。
   */
  effects(list: readonly Record<string, unknown>[], input: BattleEffectInput): BattleEffectLast {
    return runEffects(this, list, input)
  }

  // ---- 遮蔽與站位（COMBAT_SYSTEM 第 2 節） ----

  private coverMax(c: BattleCover, level: 1 | 2): number {
    return c.max?.[level - 1] ?? coverHpFor(this.n, level, this.battle.grade)
  }

  /** 遮蔽受傷：沒人站的格子傷害加倍；打穿一級就降一級，多的傷害算到下一級。打不破的（煙霧、人群）不受傷。 */
  hurtCover(side: BattleSide, slot: number, dmg: number, by?: BattleUnit): void {
    const c = this.battle.cover[side][slot - 1]
    if (!c || c.soft || c.level === 0) return
    let v = Math.round(dmg)
    if (v <= 0) return
    if (!unitAt(this.battle, side, slot)) v *= this.n.emptyCoverMult
    // 造這一格的人（M7-skill-mech-a K2；BattleCover.by）還在場上：照他的 cover_taken_pct 乘（值機 −50），最少 0
    const builder = c.by ? this.battle.units[c.by] : undefined
    if (builder && !builder.out) {
      const pct = sum(this.mods('cover_taken_pct', builder, by))
      if (pct) v = Math.max(0, Math.round(v * (100 + pct) / 100))
      if (v <= 0) return
    }
    c.hp -= v
    this.say(`${SIDE_NAME[side]}第 ${slot} 格的${this.mode.coverWord}受到 ${v} 點傷害。`, 'cover.hit', { side, slot, amount: v, ...(by ? { by: by.id } : {}) })
    while (c.level > 0 && c.hp <= 0) {
      c.level = (c.level - 1) as 0 | 1
      if (c.level > 0) c.hp += this.coverMax(c, c.level as 1)
      else c.hp = 0
      this.say(`${SIDE_NAME[side]}第 ${slot} 格的${this.mode.coverWord}被打成${this.mode.coverNames[c.level]}。`, 'cover.break', { side, slot, level: c.level, ...(by ? { by: by.id } : {}) }, by)
      if (c.level === 0) {
        // 打爛了：立這一格的記號跟著拿掉（之後在同一格另外立起來的遮蔽不算原本那一個；BattleCover.tag、by）
        delete c.tag
        delete c.by
        const u = unitAt(this.battle, side, slot)
        if (u) this.exposed(u)
      }
    }
    this.compact(side)
  }

  /**
   * 把一格的遮蔽升幾級（最高到掩體），耐久補滿。tag（M7-gaps-core；BattleCover.tag）：帶了就寫上這是誰立的；沒帶時保留原本的
   * （工兵補一格車的掩體，車還是那台車）。升完還是暴露（levels 是 0 或負的）時不寫、並拿掉原本的：暴露的格子沒有記號。
   */
  raiseCover(side: BattleSide, slot: number, levels = 1, max?: [number, number], tag?: string, by?: BattleUnit): void {
    const c = this.battle.cover[side][slot - 1]
    if (!c) return
    c.level = clamp(c.level + levels, 0, 2) as 0 | 1 | 2
    if (max) c.max = max
    c.hp = c.level > 0 ? this.coverMax(c, c.level as 1 | 2) : 0
    if (c.level === 0) {
      delete c.tag
      delete c.by
    } else {
      if (typeof tag === 'string' && tag) c.tag = tag
      // 造的人（M7-skill-mech-a K2）：帶了才寫（值機讀它）；沒帶保留原本的
      if (by && !this.isStandIn(by)) c.by = by.id
    }
    this.say(`${SIDE_NAME[side]}第 ${slot} 格現在是${this.mode.coverNames[c.level]}。`, 'cover.raise', { side, slot, level: c.level })
  }

  /** 把一格的遮蔽降幾級，不必過耐久（拆牆、技能）。 */
  lowerCover(side: BattleSide, slot: number, levels = 1, by?: BattleUnit): void {
    const c = this.battle.cover[side][slot - 1]
    if (!c || c.level === 0) return
    c.level = clamp(c.level - levels, 0, 2) as 0 | 1 | 2
    c.hp = c.level > 0 ? this.coverMax(c, c.level as 1 | 2) : 0
    this.say(`${SIDE_NAME[side]}第 ${slot} 格的${this.mode.coverWord}被拆成${this.mode.coverNames[c.level]}。`, 'cover.break', { side, slot, level: c.level, ...(by ? { by: by.id } : {}) }, by)
    if (c.level === 0) {
      delete c.tag
      delete c.by
      const u = unitAt(this.battle, side, slot)
      if (u) this.exposed(u)
    }
    this.compact(side)
  }

  /**
   * 一格的遮蔽暫時升降幾級（M7-skill-mech-a K1、K2；BattleCover.shift）：levels 正的是升、負的是降。算遮蔽時加在那一格本身的級數上、夾在暴露～掩體；
   * 本身的級數與耐久不動（打不破、拆不掉）；補位時跟著格子走。同一格再給一次就換成這一次的。
   * span 是多久：數字是輪數，到第 round ＋ span − 1 回合結束時拿掉（turn.ts 的 endRound；和煙霧一樣）；
   * 'own_turn_start'／'own_turn_end' 是照 by 的回合（M7-tuning-core MA17，原本 abilities 的 cover_temp）：到他的下一個回合開始／結束時拿掉
   * （在他自己的回合裡給、到回合結束的，這個回合的結束不算：skipsOwnTurnEnd），他退出戰鬥時也拿掉；沒有 by 不做。
   * levels 是 0、輪數不到 1、格子不在 1～4 什麼都不做。記一拍 field（data 帶 kind: shift、levels、照輪的 until 或照回合的 turn、現在的 level）
   */
  shiftCover(side: BattleSide, slot: number, levels: number, span: number | ShiftOwnTurn, by?: BattleUnit): void {
    const c = this.battle.cover[side][slot - 1]
    const lv = Math.round(levels)
    if (!c || !lv) return
    const before = coverLevel(c)
    let when: string
    if (typeof span === 'number') {
      const n = Math.round(span)
      if (!(n >= 1)) return
      c.shift = { levels: lv, until: this.battle.round + n - 1 }
      when = n === 1 ? '這一輪' : `到第 ${c.shift.until} 回合結束前`
    } else {
      if (!by || !(SHIFT_OWN_TURNS as readonly string[]).includes(span)) return
      const at = span === 'own_turn_start' ? 'turn_start' : 'turn_end'
      c.shift = { levels: lv, turn: { of: by.id, at, ...(at === 'turn_end' && this.skipsOwnTurnEnd(by, by) ? { skip: true as const } : {}) } }
      when = `到 ${by.name} 的下一回合${at === 'turn_start' ? '開始' : '結束'}`
    }
    const now = coverLevel(c)
    this.say(`${SIDE_NAME[side]}第 ${slot} 格的${this.mode.coverWord}${lv > 0 ? `暫時升了 ${lv} 級` : '暫時失效'}（${when}）：現在算${this.mode.coverNames[now]}。`, 'field', { side, slot, kind: 'shift', levels: lv, ...(c.shift.until !== undefined ? { until: c.shift.until } : {}), ...(c.shift.turn ? { turn: { ...c.shift.turn } } : {}), level: now, ...(by ? { by: by.id } : {}) }, by)
    if (before > 0 && now === 0) {
      const u = unitAt(this.battle, side, slot)
      if (u) this.exposed(u)
    }
  }

  /**
   * 照某一個人的回合拿掉的暫時升降（BattleCover.shift.turn；M7-tuning-core MA17）：of 的回合開始（turn_start）或結束（turn_end）時，turn.ts 呼叫；
   * 他退出戰鬥時（at 不寫）全部拿掉。turn_end 帶 skip 的這一次只拿掉記號。拿掉的記一拍 field（kind: unshift）；那一格因此變成暴露的，站在上面的人排進監視（run.exposed）。
   */
  expireShifts(of: string, at?: 'turn_start' | 'turn_end'): void {
    for (const side of ['ally', 'foe'] as const) {
      this.battle.cover[side].forEach((c, i) => {
        const t = c.shift?.turn
        if (!t || t.of !== of || (at !== undefined && t.at !== at)) return
        if (at === 'turn_end' && t.skip) {
          delete t.skip
          return
        }
        const before = coverLevel(c)
        delete c.shift
        this.say(`${SIDE_NAME[side]}第 ${i + 1} 格的${this.mode.coverWord}恢復原狀。`, 'field', { side, slot: i + 1, kind: 'unshift' })
        // 和原本 cover_temp 用 lowerCover 拿回來一樣：站在上面的人變成暴露的，排進監視
        if (before > 0 && coverLevel(c) === 0) {
          const u = unitAt(this.battle, side, i + 1)
          if (u) this.exposed(u)
        }
      })
    }
  }

  /** 打不破的遮蔽（煙霧：一格暫時的半掩體，持續幾回合後自己散掉；COMBAT_SYSTEM 2.5 節）。 */
  softCover(side: BattleSide, slot: number, kind: string, rounds?: number): void {
    const c = this.battle.cover[side][slot - 1]
    if (!c) return
    c.soft = { kind, ...(rounds !== undefined ? { until: this.battle.round + rounds - 1 } : {}) }
    this.say(`${SIDE_NAME[side]}第 ${slot} 格起了${kind === 'smoke' ? '煙霧' : kind === 'crowd' ? '人群' : kind}：算打不破的${this.mode.coverNames[1]}。`, 'field', { side, slot, kind })
  }

  /**
   * 斷路（dev/adr/0018 第一節；兩個戰場都能用）：把某一方的某一格「凍結」到第 untilRound 回合結束為止——
   * 站在上面的人換不了位（moveBlock 的原因一句；run.move、shift、place 也擋），別人換不進來，補位與增援跳過它。
   * 記在 battle.field 的 cut:<方>:<格>（值是到第幾輪結束為止）；那一輪結束時自動解除。這一格已經被斷路的，取比較晚的期限。
   * untilRound 比現在的輪還早（已經過了）什麼都不做；格子不在 1～4 丟錯。
   */
  cutSlot(side: BattleSide, slot: number, untilRound: number, by?: BattleUnit): void {
    if (!Number.isInteger(slot) || slot < 1 || slot > BATTLE_SLOTS) throw new Error(`斷路要指定第 1～${BATTLE_SLOTS} 格，不是 ${String(slot)}`)
    if (!Number.isFinite(untilRound) || untilRound < this.battle.round) return
    const key = cutKey(side, slot)
    const old = this.battle.field[key]
    const until = Math.round(typeof old === 'number' && old >= this.battle.round ? Math.max(old, untilRound) : untilRound)
    this.battle.field[key] = until
    this.say(`${SIDE_NAME[side]}第 ${slot} 格被斷路了：${until <= this.battle.round ? '這一輪' : `到第 ${until} 回合結束前`}，站在這一格的人換不了位，後面的人也補不進來。`, 'field', { side, slot, kind: 'cut', until }, by)
  }

  /**
   * 一輪結束時解除到期的斷路（turn.ts 的 endRound 在回合數加一之前呼叫）：記一拍，並讓被擋住的補位補回來。
   */
  releaseCuts(): void {
    const b = this.battle
    const freed: BattleSide[] = []
    for (const side of ['ally', 'foe'] as const) {
      for (let slot = 1; slot <= BATTLE_SLOTS; slot++) {
        const key = cutKey(side, slot)
        const v = b.field[key]
        if (v === undefined || (typeof v === 'number' && v > b.round)) continue
        delete b.field[key]
        this.say(`${SIDE_NAME[side]}第 ${slot} 格的斷路解除了。`, 'field', { side, slot, kind: 'uncut' })
        if (!freed.includes(side)) freed.push(side)
      }
    }
    for (const side of freed) this.compact(side)
  }

  /** 有人站上暴露的格子：記下來，這個動作結算完再交給監視。 */
  exposed(u: BattleUnit): void {
    if (this.isExposed(u) && !this.exposedQueue.includes(u.id)) this.exposedQueue.push(u.id)
  }

  /**
   * 換位：和相鄰那一格的隊友交換，或移到相鄰的空格。合不合法由呼叫的人先用 moveBlock 檢查（原因一句，給玩家看）。
   * 被斷路的格子（run.cutSlot）不能進出：這一格或目的格被斷路時什麼都不做、回傳 false；做了回傳 true。
   */
  move(u: BattleUnit, to: number): boolean {
    if (isCut(this.battle, u.side, u.slot) || isCut(this.battle, u.side, to)) return false
    const other = unitAt(this.battle, u.side, to)
    // 被定住的人換不了位，隊友也不能和他交換（moveBlock 先擋；這裡是保險）
    if (this.holdsSlot(u) || (other && this.holdsSlot(other))) return false
    const from = u.slot
    if (other) other.slot = from
    u.slot = to
    this.say(other ? `${unitTag(u)} 和 ${other.name} 換位。` : `${unitTag(u)} 移到第 ${to} 格。`, 'move', { unit: u.id, from, to, ...(other ? { swap: other.id } : {}) }, u)
    this.exposed(u)
    if (other) this.exposed(other)
    this.k.battle.emit('moved', { run: this, unit: u, from, to, by: 'action' })
    this.compact(u.side)
    return true
  }

  /** 推（+1 往後）或拉（−1 往前）一格；目的格有人就兩個人交換（COMBAT_SYSTEM 2.4 節）。到底了就不動。 */
  shift(u: BattleUnit, delta: number, by?: BattleUnit): boolean {
    return this.place(u, u.slot + delta, by)
  }

  /** 把人放到某一格（抓捕索把後排的人拉到第 1 格）；那一格有人就交換。 */
  place(u: BattleUnit, to: number, by?: BattleUnit): boolean {
    if (!onField(u) || this.isStandIn(u) || to < 1 || to > BATTLE_SLOTS || to === u.slot) return false
    // 被斷路的格子不能進出：推不動、拉不動（斷路：run.cutSlot）
    if (isCut(this.battle, u.side, u.slot) || isCut(this.battle, u.side, to)) {
      this.say(`${unitTag(u)} 所在的格子被斷路了，推拉都動不了他。`, 'field', { unit: u.id, kind: 'cut_hold', from: u.slot, to }, by)
      return false
    }
    const other = unitAt(this.battle, u.side, to)
    // 被定住的人推拉不動，也不和隊友交換位置（傀儡的定住）
    const held = this.holdsSlot(u) ? u : other && this.holdsSlot(other) ? other : undefined
    if (held) {
      this.say(`${unitTag(held)} 被定住了，${held === u ? '推拉都動不了他' : `${u.name}換不到他那一格`}。`, 'field', { unit: u.id, kind: 'hold', held: held.id, from: u.slot, to }, by)
      return false
    }
    const from = u.slot
    if (other) other.slot = from
    u.slot = to
    this.say(`${unitTag(u)} 被${to > from ? '推到' : '拉到'}第 ${to} 格${other ? `，和 ${other.name} 換了位置` : ''}。`, to > from ? 'push' : 'pull', { unit: u.id, from, to, ...(by ? { by: by.id } : {}) }, by)
    this.exposed(u)
    if (other) this.exposed(other)
    this.k.battle.emit('moved', { run: this, unit: u, from, to, by: 'forced' })
    this.compact(u.side)
    return true
  }

  /**
   * 補位：前面那一格沒有單位、也沒有遮蔽時，後面的單位自動往前遞補，而且帶著自己那一格的遮蔽一起往前；
   * 最後面空出來的那一格是暴露。前面那一格空了但遮蔽還在（煙霧也算），後面的人留在原地。
   * 全部補完、狀態整理好之後，對每個往前移動的單位發一次 compacted（from、to 是這一次 compact 的淨移動，照原本的格由前往後）。
   */
  compact(side: BattleSide): void {
    const c = this.battle.cover[side]
    const from = new Map<string, number>()
    for (let guard = 0; guard < 8; guard++) {
      let moved = false
      for (let s = 1; s < BATTLE_SLOTS && !moved; s++) {
        // 暫時的升降不算（BattleCover.shift）：被干擾而暫時失效的格子本身還有遮蔽，不被補位吃掉
        if (unitAt(this.battle, side, s) || coverBaseLevel(coverAt(this.battle, side, s)) > 0) continue
        const back = unitsOf(this.battle, side).filter((u) => u.slot > s)
        if (!back.length) continue
        // 被斷路的格子（run.cutSlot）出不去也進不來：這一排只要有一格被斷路，這一次就不補（整排連同遮蔽往前移會動到它）
        if (this.anyCut(side, s)) continue
        // 被定住的人不補位（整排連同遮蔽一起往前移，會動到他）：同樣跳過
        if (back.some((u) => this.holdsSlot(u))) continue
        for (const u of back) {
          if (!from.has(u.id)) from.set(u.id, u.slot)
          u.slot -= 1
        }
        // 和人重疊的東西跟著它掛的那一格走：後面的往前一格；掛在空出來那一格的，那一格轉到最後面，它也跟著到最後面。
        // 這樣每格還是最多一台（COMBAT_SYSTEM 第 2 節；設計書沒寫人倒下之後掛在他那一格的怎麼辦，dev/adr/0013 C13）
        const orphans: BattleOverlay[] = []
        for (const o of this.battle.overlays) {
          if (o.side !== side || o.down) continue
          if (o.slot > s) o.slot -= 1
          else if (o.slot === s) {
            o.slot = BATTLE_SLOTS
            orphans.push(o)
          }
        }
        for (let i = s - 1; i < BATTLE_SLOTS - 1; i++) c[i] = c[i + 1]!
        c[BATTLE_SLOTS - 1] = { level: 0, hp: 0 }
        this.say(`${SIDE_NAME[side]}後排連同${this.mode.coverWord}往前補位。`, 'compact', { side, slot: s })
        for (const o of orphans) this.say(`${o.name}退到${SIDE_NAME[side]}的第 ${BATTLE_SLOTS} 格。`, 'overlay', { overlay: o.id, kind: o.kind, from: s, slot: BATTLE_SLOTS })
        for (const u of back) this.exposed(u)
        moved = true
      }
      if (!moved) break
    }
    // 狀態都整理好了才發：處理函式（守著一格的反擊）可以放心做會動到站位的事
    for (const [id, was] of [...from].sort((a, b) => a[1] - b[1])) {
      const u = this.battle.units[id]
      if (u && u.slot < was) this.k.battle.emit('compacted', { run: this, side, unit: u, from: was, to: u.slot })
    }
  }

  /** 這一方最後面的空格（沒有就是 0）。被斷路的格子（run.cutSlot）跳過：補位、增援、救回來的人都進不去。 */
  private lastFreeSlot(side: BattleSide): number {
    for (let s = BATTLE_SLOTS; s >= 1; s--) if (!unitAt(this.battle, side, s) && !isCut(this.battle, side, s)) return s
    return 0
  }

  /** 從第 from 格到最後一格，有沒有被斷路的。 */
  private anyCut(side: BattleSide, from: number): boolean {
    for (let s = from; s <= BATTLE_SLOTS; s++) if (isCut(this.battle, side, s)) return true
    return false
  }

  /**
   * 一個在後方的人站上場：放進這一格；還不在先攻順序裡的當場擲先攻（1d20 ＋ mod(反應) ＋ 修正，和開打時同一條算式）並排進去；補位。
   * roundStart：一輪開頭才進場的（run.callIn 叫來的）。那時誰都還沒動，輪到的指標不必讓位：他的順位排在最前面就是這一輪第一個動。
   */
  private enter(u: BattleUnit, slot: number, roundStart = false): void {
    const b = this.battle
    u.slot = slot
    // 救回來之後排在後方的人（revive）本來就在先攻的順序裡，順位不變
    if (!b.order.includes(u.id)) {
      u.initiative = this.d20() + u.initBonus + sum(this.mods('initiative', u))
      // 排在第一個先攻比他低的人前面（一樣高照開打時的規矩：我方先、再照站位）；都不比他低就排最後
      const at = b.order.findIndex((id) => initiativeOrder(u, b.units[id]!) < 0)
      if (at < 0) b.order.push(u.id)
      else {
        b.order.splice(at, 0, u.id)
        // 插在輪到的人前面（或正好是他的位置）：指標跟著往後一格，輪到的還是原來那個人
        if (at <= b.turn && !roundStart) b.turn += 1
      }
    }
    this.say(`${unitTag(u)} 從後方補上來，站到第 ${slot} 格。`, 'reinforce', { unit: u.id, side: u.side, slot, ...(roundStart ? { called: true } : {}) })
    this.exposed(u)
    this.compact(u.side)
  }

  /**
   * 後方排隊的人補上來：有空格才補，從最後面的空格進場；行動點從上限開始。
   * 先攻當場擲（1d20 ＋ mod(反應) ＋ 修正，和開打時同一條算式），照它排進先攻的順序：
   * 他的順位在這一輪已經過了，下一輪才動；還沒到，這一輪就輪得到他（COMBAT_SYSTEM 1.2 節；dev/adr/0013 C6）。
   * 叫來還沒進場的人（run.callIn）不在這裡補：他們等下一輪開頭（admitCalled）；排在他們後面的人照常先補。
   */
  reinforce(side: BattleSide): void {
    const b = this.battle
    const queue = b.reserve[side]
    while (!this.over && unitsOf(b, side).length < BATTLE_SLOTS) {
      const id = queue.find((x) => !b.called?.includes(x))
      const slot = this.lastFreeSlot(side)
      if (id === undefined || !slot) break
      queue.splice(queue.indexOf(id), 1)
      this.enter(this.unit(id), slot)
    }
  }

  /**
   * 監視（COMBAT_SYSTEM 1.3 節）：每個站上暴露格子的人，對面每一個正在監視的人各自朝他做一次監視的動作（不另花行動點）。
   * 觸發的那一刻做不到（彈匣空了、打不到）就不算，繼續等。之後交給其他的反應（exposed 掛點）。
   */
  flushWatch(): void {
    if (this.flushing) return
    this.flushing = true
    try {
      for (let guard = 0; guard < 24 && this.exposedQueue.length && !this.over; guard++) {
        const t = this.battle.units[this.exposedQueue.shift()!]
        if (!t || !this.isExposed(t)) continue
        // 潛行的人（M7-DD7）：看不穿的監視者不會朝他開火
        const watchers = this.battle.order.map((id) => this.battle.units[id]!).filter((w) => w && w.side === otherSide(t.side) && onField(w) && w.watch && !w.statuses.some((s) => s.id === LOSE_TURN) && !targetBlocks(this, w, t).length)
        for (const w of watchers) {
          if (t.out || !this.isExposed(t) || this.over) break
          const def = this.k.battle.getAction(w.watch!.action)
          if (!def?.auto) continue
          this.say(`${unitTag(w)} 監視觸發：${unitTag(t)} 站上了暴露的格子。`, 'watch.fire', { unit: w.id, target: t.id }, w)
          const mark = this.beats.length
          if (def.auto(this, w, t)) delete w.watch
          else this.beats.splice(mark - 1, 1)
        }
        if (!t.out && !this.over) this.k.battle.emit('exposed', { run: this, unit: t })
      }
      this.exposedQueue = []
    } finally {
      this.flushing = false
    }
  }

  /** 一個動作做完之後的收尾：監視、後方補位、分出結果。 */
  settle(): void {
    this.flushWatch()
    this.reinforce('ally')
    this.reinforce('foe')
    this.flushWatch()
    this.checkResult()
  }
}

// 機體的格式檢查（hullInitProblems、hullPatchProblems）在 core/state/coreChanges.ts：存檔的 battleProblems 也要用（L3 不能 import L5）。

/**
 * sink.before 的 out（W56）：block 可以直接設；倍率與上限只能經由 mul（乘上去）與 capAt（取最小）改，mult、cap 是唯讀的合計（沒有人給是 undefined）。
 * mul 收 0 以上的有限數字、capAt 收 0 以上的整數，別的丟錯（資料的數字由給的功能在載入時查過）。
 */
function sinkBeforeOut(): SinkBeforeOut {
  let mult: number | undefined
  let cap: number | undefined
  return {
    get mult() { return mult },
    get cap() { return cap },
    mul(m: number) {
      if (!(typeof m === 'number' && Number.isFinite(m) && m >= 0)) throw new Error(`sink.before 的 out.mul 要給 0 以上的數字，不是 ${String(m)}`)
      mult = (mult ?? 1) * m
    },
    capAt(c: number) {
      if (!(Number.isSafeInteger(c) && c >= 0)) throw new Error(`sink.before 的 out.capAt 要給 0 以上的整數，不是 ${String(c)}`)
      cap = Math.min(cap ?? c, c)
    },
  }
}

/** ceil(v × m)：先四捨五入到小數六位再進位，避免 1.1 × 10 這種浮點誤差多進一位。 */
const ceilTimes = (v: number, m: number): number => Math.ceil(Math.round(v * m * 1e6) / 1e6)
