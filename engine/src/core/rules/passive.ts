// L4 規則核心：被動效果的來源（dev/adr/0019 第二節；dev/work/M4-core-passive.md）。
// 義體、藥、調校、怪癖、惡意韌體、沉溺的分段、戒斷、傷勢、契約、裝備、暫時狀態、特質，都是「這個人身上有某樣東西時，一直生效的一串加減」。
// 特質（perk，M7-perk-stats；dev/adr/0041 第一節）：perk 的 stats 與 effects 都從這裡進來；perk 的 checks（基本功與標籤都要對上）另由 features/perks 掛。
// 功能只用 k.passives.register 登記「這個人現在身上屬於我的是哪幾筆」；核心在建 kernel 時替它接到屬性、衍生數值、檢定修正（這一檔），
// 戰鬥的修正與單位的標籤（core/kernel.ts：戰鬥是 L5）。來源拿掉，每個數字就回到原值：登記表裡沒有人，這幾個 provider 什麼都不回。
//
// 一筆被動效果（PassiveEffect）剛好是七種的其中一種：
//   { attr, amount }                                           有效屬性加減
//   { stat, amount }                                           任何衍生數值的 id 加減
//   { check: { skills?, tags?, attrs?, vs?, at?, style? }, amount }
//                                                              檢定修正：基本功對上、情境標籤有一個對上、或檢定用的屬性對上（有一邊對上就算；attrs 讓「體格與反應的檢定」直接用屬性的也算）；
//                                                              vs 寫字串（角色 id）還要「這次檢定的對象（CheckCtx.target）是那個人」（M7-DD7，GNS-1：只對同場那個人的檢定）；
//                                                              下面三個是 0km-W1 G10 加的「另外還要」（全部成立才算）：
//                                                              vs 寫陣列：對方的標籤或陣營有一個對上（情境標籤 target:<字>：npcs 發 target:<勢力類別>、target:<勢力 id>，戰鬥裡對手的單位標籤也發成 target:<標籤>）；
//                                                              at：人在其中一個地區（情境標籤 place:<地區 id>，world 發）；style：身上的打扮有其中一種風格（條件 style，gear 註冊）。
//                                                              skills、tags、attrs 都沒寫時，只看這幾個「另外還要」：符合就對每一個檢定都算
//   { mod, amount, tags?, layer? }                             戰鬥的修正（MOD_KINDS 之一）；tags 要全部在問的情境標籤裡；layer 有寫就只在那一層的戰場算
//   { unit_tag }                                               戰鬥單位多一個標籤（unit.ready）
//   { battle_status, turns? }                                  開打時掛上這個戰鬥狀態（0km-W1 G10；核心在 battle.start 掛，單位要有角色、在場上；turns 蓋掉資料的回合數）。沒有數字
//   { affinity, amount }                                       親和（0km-W1 G10；四類 meat、net、social、media）：和零件的親和同一個讀法（core/rules/partStats.ts）——
//                                                              換成那一類相關基本功的檢定 { check: { skills: AFFINITY_CHECK_SKILLS[類] } }，best 預設 part:affinity:<類>（和零件的親和一類一件）
// 每一筆可以再帶 if（條件的陣列，全部成立才算）與 label（給玩家看的來源名字；沒寫用登記時給的，再沒給用來源的名字）。
// best（0em；dev/adr/0114）：「一類一件」的分組鍵。這個人身上同一個 best 的幾筆（不分來源），正的只留數字最大的那一筆（一樣大留先登記的），
// 負的每一筆都算；沒寫 best 的照舊相加。零件的數值鍵換成的檢定與先攻（core/rules/partStats.ts）帶 part:<鍵>：兩隻義臂的體格類檢定不疊，代價照扣。
// unit_tag、battle_status 沒有數字，不能寫 best。
// attr、stat、check、mod 四種的 amount 可以改寫成 per（依軌道值縮放；M4-core-gaps 第 12 項）：{ per: { track: 'load', every: 10, amount: 1 } } ＝ 每 10 點感載 +1
// （軌道是 hp、load、sink、afterglow；值是 floor(軌道值 ÷ every) × amount；amount 與 per 剛好寫一個）。k.passives.of 回傳時已經算成 amount（算出來是 0 的那一筆不列）；
// 戰鬥的修正（modParts）與戰鬥裡的豁免（checkParts 帶 tracks；M7-tuning-core TE-1）用單位在這一場當下的軌道值（生命、感載、餘韻），其餘讀角色的。
//
// 感載消退的加點有固定的寫法（dev/adr/0019 P65）：內海 { stat: 'net_load_decay', amount }、現實 { mod: 'decay', amount, layer: 'meat' }；
// mod 'decay' 沒寫 layer: 'meat' 的算問題（不然內海的戰鬥會算兩次、探索回合又算不到）。
//
// 繞圈：if 的條件可能又去讀衍生數值而回到這裡。同一個人正在算的時候再進來，只回傳「不帶 if 的那幾筆」（來源的函式照樣再問一次）；
// 再繞第二圈（來源的函式自己又讀衍生數值）就什麼都不回。不快取（例外：呼叫的人用 reuse／reuseAll 包起來的那一段，見 reuse；0cc、0dj）。

import type { ActorId, AttrId, GameState, RollPart } from '../types'
import { ATTR_IDS } from '../types'
import type { ContentRegistry } from '../content/registry'
import type { Probe } from '../state/probe'
import type { StateKernel } from '../state/kernel'
import { deepEqual } from '../util/clone'
import { isRecord } from '../util/sanitize'
import type { TrackId } from '../state/coreChanges'
import { TRACKS } from '../state/coreChanges'
import type { Condition, ConditionRegistry } from './conditions'
import type { AffinityKey } from '../content/product'
import { AFFINITY_KEYS } from '../content/product'
import { AFFINITY_CHECK_SKILLS, partBestKey } from './partStats'
import type { CheckCtx, StatRegistry } from './stats'

/** 被動效果的來源（封閉）。source 會原樣寫進 RollPart.source，畫面照它分組。 */
export const PASSIVE_SOURCES = ['cyber', 'drug', 'tuning', 'quirk', 'malware', 'sink', 'withdrawal', 'wound', 'contract', 'gear', 'night', 'condition', 'perk'] as const
export type PassiveSource = (typeof PASSIVE_SOURCES)[number]
export const isPassiveSource = (v: unknown): v is PassiveSource => (PASSIVE_SOURCES as readonly unknown[]).includes(v)

/** 來源的名字（沒寫 label 時給玩家看的）。 */
export const PASSIVE_SOURCE_NAMES: Record<PassiveSource, string> = {
  cyber: '義體', drug: '藥物', tuning: '調校', quirk: '怪癖', malware: '惡意韌體', sink: '沉溺', withdrawal: '戒斷', wound: '傷勢', contract: '契約', gear: '裝備', night: '夜課', condition: '狀態', perk: '特質',
}

/**
 * 節奏資源的來源（RollPart.source）：每回合回復的行動點（ap_regen）與 RAM（ram_regen）這兩種修正，這幾個來源的正值合計全身最多算 +1
 * （CRAFTING 5.5 節、ITEMS 4.1 節；dev/adr/0019 P13）。其餘來源（技能、同步檔位、機甲、掮客讓出來的）照舊不限。construct 是甲板裡的工具構裝（features/deck）；
 * quirk 是義體與成品帶著的怪癖（M4 收尾修正批 建議 1：怪癖掛在義體上，一筆 ap_regen +1 的怪癖不能繞過全身合計）。
 * condition 是暫時狀態（features/condition；M7-engine-B：「被包過」的 RAM +1 和義體、藥一起最多 +1）。
 */
export const TEMPO_SOURCES = ['cyber', 'drug', 'gear', 'construct', 'quirk', 'condition'] as const
/** 節奏資源的正值合計最多算幾點。 */
export const TEMPO_CAP = 1
/**
 * 不准寫 { stat: 'ap_regen' | 'ram_regen' } 的來源（M4-followups-2 第 1 項）：衍生數值 ram_regen 是基礎回復，不經 regenTotal 的 +1 夾法，
 * 義體、藥、裝備的內容要給每回合回復一律寫戰鬥的修正 { mod }，不然會繞過全身合計最多 +1。passiveProblems 的 source 參數看這一份。
 */
export const TEMPO_STAT_BLOCKED = ['cyber', 'drug', 'gear'] as const
/** 被擋的兩個衍生數值與給玩家（內容作者）看的說法。 */
const REGEN_STATS: Record<string, string> = { ap_regen: '每回合的行動點回復', ram_regen: '每回合的 RAM 回復' }

/** layer 能寫的值：只在現實（meat）或只在內海（net）的戰場算。 */
export const PASSIVE_LAYERS = ['meat', 'net'] as const
export type PassiveLayer = (typeof PASSIVE_LAYERS)[number]

/** 七種的鍵（每一筆剛好寫其中一個；battle_status、affinity 是 0km-W1 G10 加的）。 */
export const PASSIVE_KEYS = ['attr', 'stat', 'check', 'mod', 'unit_tag', 'battle_status', 'affinity'] as const
/** 檢定修正的「另外還要」的情境標籤前綴（0km-W1 G10）：地區（world 發）與對方（npcs、戰鬥裡對手的單位標籤）。 */
export const PLACE_TAG_PREFIX = 'place:'
export const VS_TAG_PREFIX = 'target:'

export interface PassiveCommon {
  /** 條件的陣列，全部成立才算（看的是身上有這筆的那個人） */
  if?: Condition[]
  /** 給玩家看的來源名字 */
  label?: string
  /** 一類一件的分組鍵（0em）：同一個 best 的正值只算最大的一筆，負值都算（見檔頭） */
  best?: string
}
/** 依軌道值縮放的寫法（取代 amount）：每 every 點 track 加 amount。 */
export interface PassivePer {
  track: PassiveTrack
  every: number
  amount: number
}
/** per 能讀的軌道（和 actor.track 的軌道同一份）。 */
export const PASSIVE_TRACKS = TRACKS
export type PassiveTrack = TrackId
const isTrack = (v: unknown): v is PassiveTrack => (TRACKS as readonly unknown[]).includes(v)
/**
 * 檢定修正對上哪些檢定：skills、tags、attrs 有一邊對上就算（至少寫一個）；vs 寫了另外要這次檢定的對象（CheckCtx.target）是那個人（M7-DD7）。
 * 只寫 vs（三個都沒寫）：對那個人的每一個檢定都算（M7-tuning-engine；dev/adr/0059 第三節）。
 * 對象由發起檢定的功能給（npcs 的互動、急救……）；沒給對象的檢定，寫了 vs 的那幾筆都不算。
 */
export interface PassiveCheck {
  skills?: string[]
  tags?: string[]
  attrs?: AttrId[]
  /** 字串：只對這個角色（CheckCtx.target）的檢定；陣列：對方的標籤或陣營有一個對上（情境標籤 target:<字>；0km-W1 G10） */
  vs?: ActorId | string[]
  /** 人在其中一個地區（情境標籤 place:<地區 id>；0km-W1 G10） */
  at?: string[]
  /** 身上的打扮有其中一種風格（條件 style 的 tag；0km-W1 G10） */
  style?: string[]
}
/** 數字：amount（固定）或 per（依軌道值）二選一。 */
export type PassiveAmount = { amount: number; per?: undefined } | { per: PassivePer; amount?: undefined }
export type PassiveEffect = PassiveCommon & (
  | ({ attr: AttrId } & PassiveAmount)
  | ({ stat: string } & PassiveAmount)
  | ({ check: PassiveCheck } & PassiveAmount)
  | ({ mod: string; tags?: string[]; layer?: PassiveLayer } & PassiveAmount)
  | { unit_tag: string }
  | { battle_status: string; turns?: number }
  | ({ affinity: AffinityKey } & PassiveAmount)
)

/**
 * k.passives.of 回傳的一筆：登記時的來源與主人、整理好的名字；amount 一律是算好的數字（per 已經照軌道值算掉了，不帶 per）。
 * 親和（affinity）已經換成檢定（check），所以這裡沒有 affinity 這一種。
 */
export type PassiveEntry = (
  | PassiveCommon & ({ attr: AttrId } | { stat: string } | { check: PassiveCheck } | { mod: string; tags?: string[]; layer?: PassiveLayer }) & { amount: number }
  | PassiveCommon & { unit_tag: string }
  | PassiveCommon & { battle_status: string; turns?: number }
) & { source: PassiveSource; owner: string; label: string }

/** 軌道值的覆蓋：戰鬥的修正用單位當下的值（生命、感載、餘韻），沒給的軌道讀角色的。 */
export type PassiveTracks = Partial<Record<PassiveTrack, number>>

export type PassiveFn = (state: GameState, actor: ActorId) => PassiveEffect[]

interface Registered {
  owner: string
  source: PassiveSource
  label: string
  fn: PassiveFn
}

/** 問戰鬥的修正時帶的情境：這一場的戰場（meat 或 net）、問的人帶的情境標籤。 */
export interface PassiveModQuery {
  layer?: string
  tags?: readonly string[]
  /** 單位在這一場當下的軌道值（per 用；沒給的軌道讀角色的） */
  tracks?: PassiveTracks
}

/**
 * 一筆被動效果現在的數字：寫 amount 的就是 amount，寫 per 的是 floor(軌道值 ÷ every) × amount（軌道值負的當 0），unit_tag 沒有數字回傳 0。
 * 直接讀內容裡的 effects 的功能（戰鬥裡這一場才生效的藥）用它，不要自己讀 .amount。tracks 是單位當下的軌道值（沒給的軌道讀角色的）。
 */
export function passiveAmount(e: PassiveEffect, state: GameState, actor: ActorId, tracks?: PassiveTracks): number {
  if ('unit_tag' in e || 'battle_status' in e) return 0
  return e.per !== undefined ? perAmount(e.per, state, actor, tracks) : (e.amount ?? 0)
}

/** per 算出來的數字：floor(軌道值 ÷ every) × amount（軌道值負的當 0）。 */
function perAmount(per: PassivePer, state: GameState, actor: ActorId, tracks?: PassiveTracks): number {
  const raw = tracks?.[per.track] ?? state.actors[actor]?.[per.track] ?? 0
  const n = Math.floor(Math.max(0, raw) / per.every) * per.amount
  return Number.isFinite(n) ? n : 0
}

/**
 * reuse 的一層（0cc；0dj 加 reuseAll 與 isolate）：這一份狀態、這個人（reuseAll 是 null：這份狀態的每一個人）、開這一層時每個人的計算深度，
 * 與每個人在那個深度第一次 of() 的結果。state 是 null 的是隔離層（isolate）：往外找到它就停，外面開的層在裡面都不用。
 */
interface ReuseFrame {
  state: GameState | null
  actor: ActorId | null
  /** 開這一層時的深度表（depthKey）：只有深度表和它一樣的 of() 會用、會記 */
  key: string
  /** 開這一層時深度表有幾個人（先比這個，不一樣就不必組 depthKey 的字串） */
  size: number
  /** 每個人在那個深度第一次 of() 的結果；還沒問過的人不在裡面 */
  entries: Map<ActorId, PassiveEntry[]>
}

export class PassiveRegistry {
  private sources: Registered[] = []
  private mods: readonly string[] | null = null
  /** 每個人現在算到第幾層（1：正在算；2：繞了一圈回來又在算） */
  private depth = new Map<ActorId, number>()
  /** reuse 開著的那幾層（最裡面的在最後） */
  private reuses: ReuseFrame[] = []

  /** time：核心的狀態層（timeRules；strict 是嚴格模式，reuse 的命中照樣重算一次比對） */
  constructor(private probe: Probe, private stats: StatRegistry, private conditions: ConditionRegistry, private time: Pick<StateKernel, 'timeRules'> & Partial<Pick<StateKernel, 'strict'>>) {}

  /**
   * 登記一個來源：fn(state, actor) 回傳這個人現在身上屬於 source 的每一筆。同一個 source 可以由不同的 owner 各登記一個。
   * source 不在 PASSIVE_SOURCES 裡丟錯。label 是這個登記的預設名字（沒給用 source 的名字）。
   */
  register(owner: string, source: PassiveSource, fn: PassiveFn, label?: string): void {
    if (!isPassiveSource(source)) throw new Error(`被動效果的來源 ${String(source)} 不在清單裡（${PASSIVE_SOURCES.join('、')}；${owner} 登記的）`)
    this.sources.push({ owner, source, label: label ?? PASSIVE_SOURCE_NAMES[source], fn })
    this.probe.emit('core/rules/passive', 'registry.register', { registry: 'passives', id: source, owner })
  }

  /** 登記了哪些來源（owner 與 source）。 */
  registered(): Array<{ owner: string; source: PassiveSource }> {
    return this.sources.map((s) => ({ owner: s.owner, source: s.source }))
  }

  /** 戰鬥的修正種類（MOD_KINDS）：戰鬥是 L5，由 createKernel 交進來，passiveProblems 用它查 mod 的名字。 */
  defineMods(kinds: readonly string[]): void {
    this.mods = [...kinds]
  }

  modKinds(): readonly string[] | null {
    return this.mods
  }

  /**
   * 這個人現在身上的每一筆（帶 source、owner、label；if 不成立的已經拿掉；per 已經算成 amount、算出來是 0 的不列）。人不存在、沒有任何來源是空的。
   * tracks：軌道值的覆蓋（戰鬥的修正用單位當下的值）。
   */
  of(state: GameState, actor: ActorId, tracks?: PassiveTracks): PassiveEntry[] {
    if (!this.sources.length || !state.actors[actor]) return []
    const depth = this.depth.get(actor) ?? 0
    // 第二圈：來源的函式自己又讀衍生數值而繞回來，不再往下算
    if (depth >= 2) return []
    // reuse 裡同一份狀態、同一個人、深度表和開那一層時一樣：第一次照算並記下，之後回記下的（陣列是新的，元素共用；0cc）
    const frame = tracks === undefined && this.reuses.length > 0 ? this.frameOf(state, actor) : undefined
    const hit = frame !== undefined && frame.size === this.depth.size && frame.key === this.depthKey()
    const kept = hit ? frame.entries.get(actor) : undefined
    if (kept) {
      // 嚴格模式：照樣重算一次比對，對不上就丟錯（抓「包起來的那一段裡狀態被改了、或情況不一樣」；0dj）
      if (this.time.strict && !deepEqual(kept, this.build(state, actor, depth, tracks))) {
        throw new Error(`k.passives.reuse 記下的 ${actor} 的被動效果和重算的不一樣：包起來的那一段裡狀態被改了，或同樣的深度下情況不一樣（模組層級的守門要用 isolate 隔開）`)
      }
      return [...kept]
    }
    const out = this.compute(state, actor, depth, tracks)
    if (!hit) return out
    frame.entries.set(actor, out)
    return [...out]
  }

  /**
   * 在 fn 執行的期間，同一份狀態、同一個人、在「開這一層時的計算深度」問的 of()（不帶 tracks）只算一次（0cc）：第一次算出來的那一份，
   * 之後同樣深度的呼叫都回它（陣列是新的，元素共用：of() 的呼叫者都只讀）。算的當中繞回來的（深度不一樣）照算、不記。fn 結束就丟掉。
   * 巢狀的 reuse 各自一層，只看最裡面那一層對得上這份狀態與這個人的。
   * 給「一段計算裡會在同樣的情況下問好幾次同一個人的被動效果」的地方用：gear 的超重判斷（carry_load 的加減、carry_cap 的基礎讀體格、carry_cap 的加減，
   * 三次都是 fn 直接叫的 StatRegistry 問的，彼此之間沒有東西改狀態或模組層級的守門）。**呼叫的人要保證 fn 裡那幾次同深度的 of() 情況完全一樣**：
   * 狀態不會被改（of 與來源都是唯讀的）、各功能模組層級的守門（gear 的 computing、核心 facility.ts 的 depth、tuning 的 echoing）在那幾次呼叫之間
   * 不會換（它們都在 try／finally 裡開關，回到 fn 這一層時都和進來時一樣）。結果和不用 reuse 完全一樣（tests/features/0cc-move-lag-3）。
   */
  reuse<T>(state: GameState, actor: ActorId, fn: () => T): T {
    return this.within({ state, actor, key: this.depthKey(), size: this.depth.size, entries: new Map() }, fn)
  }

  /**
   * 和 reuse 一樣，但這一份狀態的**每一個人**都算（0dj）：畫面每步都問的唯讀視圖（媒體視圖 mediaView、畫面的小隊列）一次問同一批人好幾個衍生數值，
   * 每一個數值都要從頭算一遍那個人的被動效果；包起來之後，同一個人在開這一層時的深度（通常是「沒有人正在算」）只算一次。
   * 條件和 reuse 一樣，由呼叫的人保證：fn 只讀不改狀態（視圖、查詢）；模組層級的守門在 fn 這一層開著的那段時間要和進來時一樣——
   * 核心與功能裡會在「沒有人正在算被動效果」時開關、又會讓被動效果的來源讀到不一樣的守門，都要用 isolate 把那一段隔開
   * （核心 facility.ts 的 facilityUsesHere 已經隔開；gear 的 computing 只在被動效果的計算裡開，深度表一定不一樣；清單見 tests/features/0dj-step-queries）。
   * 嚴格模式下每一次命中都重算比對（見 of）。結果和不包完全一樣。
   * 最裡面那一層已經是同一份狀態、同樣深度的 reuseAll（或 keepAll）時不另開一層，用它記下的（v0.1.8 P2：幾個視圖包在一起時共用）。
   */
  reuseAll<T>(state: GameState, fn: () => T): T {
    const top = this.reuses.at(-1)
    if (top && top.state === state && top.actor === null && top.size === this.depth.size && top.key === this.depthKey()) return fn()
    return this.within({ state, actor: null, key: this.depthKey(), size: this.depth.size, entries: new Map() }, fn)
  }

  /**
   * 分好幾次問、彼此共用的 reuseAll（v0.1.8 P2）：回傳的函式每叫一次就包一層，記下的那一份留到下一次。畫面的小隊、素材、潛入各自要畫的時候才問，
   * 隊上同一個人的被動效果還是只算一次。狀態的內容整份換過（提交、讀檔、回退都會換掉 actors）就從頭記，不會拿到舊的。其餘的條件與嚴格模式的比對同 reuseAll。
   */
  keepAll(state: GameState): <T>(fn: () => T) => T {
    const frame: ReuseFrame = { state, actor: null, key: this.depthKey(), size: this.depth.size, entries: new Map() }
    let actors = state.actors
    return (fn) => {
      if (state.actors !== actors) {
        frame.entries.clear()
        actors = state.actors
      }
      return this.within(frame, fn)
    }
  }

  /**
   * fn 執行的期間，外面開的 reuse／reuseAll 都不用（0dj）：會在「沒有人正在算被動效果」時開關模組層級守門的地方用（例：facilityUsesHere 的 depth），
   * 守門開著時算出來的被動效果不會頂替、也不會被外面記下的頂替。fn 裡面自己再開的 reuse 照常。
   */
  isolate<T>(fn: () => T): T {
    if (this.reuses.length === 0) return fn()
    return this.within({ state: null, actor: null, key: '', size: 0, entries: new Map() }, fn)
  }

  private within<T>(frame: ReuseFrame, fn: () => T): T {
    this.reuses.push(frame)
    try {
      return fn()
    } finally {
      this.reuses.pop()
    }
  }

  /** 最裡面那一層對得上這份狀態與這個人的（reuseAll 的層對得上每一個人）；先碰到隔離層就是沒有。 */
  private frameOf(state: GameState, actor: ActorId): (ReuseFrame & { state: GameState }) | undefined {
    for (let i = this.reuses.length - 1; i >= 0; i--) {
      const f = this.reuses[i]!
      if (f.state === null) return undefined
      if (f.state === state && (f.actor === null || f.actor === actor)) return f as ReuseFrame & { state: GameState }
    }
    return undefined
  }

  /** 每個人現在的計算深度（照人排好；reuse 比對「情況一樣」用）。 */
  private depthKey(): string {
    return [...this.depth].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)).map(([id, n]) => `${id}:${n}`).join('|')
  }

  private compute(state: GameState, actor: ActorId, depth: number, tracks?: PassiveTracks): PassiveEntry[] {
    return this.build(state, actor, depth, tracks)
  }

  /** compute 的本體；嚴格模式比對 reuse 的命中時直接叫它（不算進 compute 的次數：tests/features/0cc-move-lag-3 數的是真的少算了幾次）。 */
  private build(state: GameState, actor: ActorId, depth: number, tracks?: PassiveTracks): PassiveEntry[] {
    this.depth.set(actor, depth + 1)
    try {
      const out: PassiveEntry[] = []
      for (const reg of this.sources) {
        for (const raw of reg.fn(state, actor)) {
          if (raw.if?.length) {
            // 繞回來的（同一個人正在算）：不帶 if 的那幾筆照算，帶 if 的先不算，不然條件讀的數字又要問自己
            if (depth > 0 || !this.holds(raw.if, state, actor)) continue
          }
          let eff: PassiveEffect = raw
          if ('per' in raw && raw.per !== undefined) {
            const n = perAmount(raw.per, state, actor, tracks)
            if (n === 0) continue
            const { per: _per, ...rest } = raw
            void _per
            eff = { ...rest, amount: n } as PassiveEffect
          }
          // 親和（0km-W1 G10）：換成那一類的檢定（和零件的親和同一個讀法），best 沒寫用零件的那一組
          if ('affinity' in eff) {
            const { affinity, ...rest } = eff as PassiveCommon & { affinity: AffinityKey; amount: number }
            const skills = AFFINITY_CHECK_SKILLS[affinity]
            if (!skills) continue
            eff = { ...rest, check: { skills: [...skills] }, best: rest.best ?? partBestKey(`affinity:${affinity}`) } as PassiveEffect
          }
          out.push({ ...eff, source: reg.source, owner: reg.owner, label: raw.label ?? reg.label } as PassiveEntry)
        }
      }
      return pickBest(out)
    } finally {
      if (depth === 0) this.depth.delete(actor)
      else this.depth.set(actor, depth)
    }
  }

  private holds(list: Condition[], state: GameState, actor: ActorId): boolean {
    const ctx = { state, actor, stats: this.stats, timeRules: this.time.timeRules }
    return list.every((c) => this.conditions.test(c, ctx))
  }

  /** attr 或 stat 這兩種的加減（給畫面列「這個數字是哪些東西加起來的」；屬性與衍生數值的 provider 也是它）。 */
  parts(state: GameState, actor: ActorId, kind: 'attr' | 'stat', id: string): RollPart[] {
    const out: RollPart[] = []
    for (const e of this.of(state, actor)) {
      if (kind === 'attr' ? 'attr' in e && e.attr === id : 'stat' in e && e.stat === id) out.push({ label: e.label, value: (e as { amount: number }).amount, source: e.source })
    }
    return out
  }

  /**
   * 檢定修正：check.skills 對檢定的基本功、check.tags 對檢定的標籤、check.attrs 對檢定用的屬性，有一邊對上就算；check.vs 寫了還要對象（ctx.target）是那個人。
   * tracks：軌道值的覆蓋（戰鬥裡的豁免用單位當下的值；M7-tuning-core TE-1，dev/adr/0061 第一節），per 照它算；沒給讀角色的。
   */
  checkParts(state: GameState, actor: ActorId, ctx: Pick<CheckCtx, 'skill' | 'tags'> & Partial<Pick<CheckCtx, 'attr' | 'target'>>, tracks?: PassiveTracks): RollPart[] {
    const out: RollPart[] = []
    for (const e of this.of(state, actor, tracks)) {
      if (!('check' in e)) continue
      const c = e.check
      if (typeof c.vs === 'string' && c.vs !== ctx.target) continue
      // 另外還要（0km-W1 G10）：對方的標籤或陣營、地區、打扮
      if (Array.isArray(c.vs) && !c.vs.some((x) => ctx.tags.includes(`${VS_TAG_PREFIX}${x}`))) continue
      if (c.at && !c.at.some((x) => ctx.tags.includes(`${PLACE_TAG_PREFIX}${x}`))) continue
      if (c.style && !c.style.some((tag) => this.styleHolds(state, actor, tag))) continue
      // 只寫「另外還要」的（vs、at、style）：符合就對每一個檢定都算
      if (c.skills === undefined && c.tags === undefined && c.attrs === undefined) { out.push({ label: e.label, value: e.amount, source: e.source }); continue }
      const bySkill = !!ctx.skill && !!e.check.skills?.includes(ctx.skill)
      const byTag = !!e.check.tags?.some((t) => ctx.tags.includes(t))
      const byAttr = ctx.attr !== undefined && !!e.check.attrs?.includes(ctx.attr)
      if (bySkill || byTag || byAttr) out.push({ label: e.label, value: e.amount, source: e.source })
    }
    return out
  }

  /**
   * 戰鬥的修正：問的是 kind 這一種。layer 有寫的只在那一層的戰場算（沒寫兩層都算）；tags 有寫的要全部在問的情境標籤裡。
   */
  modParts(state: GameState, actor: ActorId, kind: string, q: PassiveModQuery = {}): RollPart[] {
    const out: RollPart[] = []
    for (const e of this.of(state, actor, q.tracks)) {
      if (!('mod' in e) || e.mod !== kind) continue
      if (e.layer !== undefined && e.layer !== q.layer) continue
      if (e.tags && !e.tags.every((t) => q.tags?.includes(t))) continue
      out.push({ label: e.label, value: e.amount, source: e.source })
    }
    return out
  }

  /** 戰鬥單位要加的標籤（unit_tag）。 */
  unitTags(state: GameState, actor: ActorId): string[] {
    return this.of(state, actor).flatMap((e) => ('unit_tag' in e ? [e.unit_tag] : []))
  }

  /** 開打時要掛的戰鬥狀態（battle_status；0km-W1 G10）：照登記的順序，turns 有寫才帶。核心在 battle.start 掛（core/kernel.ts）。 */
  battleStatuses(state: GameState, actor: ActorId): Array<{ id: string; turns?: number; label: string }> {
    return this.of(state, actor).flatMap((e) => ('battle_status' in e ? [{ id: e.battle_status, ...(e.turns !== undefined ? { turns: e.turns } : {}), label: e.label }] : []))
  }

  /** 檢定修正的 style（0km-W1 G10）：條件 style（gear 註冊）；沒有人註冊這種條件就不成立。 */
  private styleHolds(state: GameState, actor: ActorId, tag: string): boolean {
    if (!this.conditions.kinds().includes('style')) return false
    return this.conditions.test({ kind: 'style', tag } as Condition, { state, actor, stats: this.stats, timeRules: this.time.timeRules })
  }
}

/**
 * best 的分組（0em）：同一個 best 的幾筆，正的只留數字最大的那一筆（一樣大留前面的），負的與 0 都留；沒寫 best 的、unit_tag 照舊。
 * 順序不變。沒有任何一筆寫 best 時原樣回傳。
 */
export function pickBest<T extends { best?: string; amount?: number }>(list: T[]): T[] {
  let top: Map<string, number> | undefined
  list.forEach((e, i) => {
    if (e.best === undefined || 'unit_tag' in e || 'battle_status' in e) return
    top ??= new Map()
    const amount = e.amount ?? 0
    if (amount <= 0) return
    const j = top.get(e.best)
    if (j === undefined || amount > (list[j]!.amount ?? 0)) top.set(e.best, i)
  })
  if (!top) return list
  const keep = top
  return list.filter((e, i) => e.best === undefined || 'unit_tag' in e || 'battle_status' in e || (e.amount ?? 0) <= 0 || keep.get(e.best) === i)
}

// ---- 格式檢查 ----

/** passiveProblems 要查的東西：整個 kernel 都符合（條件的登錄表；戰鬥的修正種類由 createKernel 交給 passives）。 */
export interface PassiveDeps {
  conditions: Pick<ConditionRegistry, 'validate'>
  passives: Pick<PassiveRegistry, 'modKinds'>
}

const COMMON_KEYS = ['amount', 'per', 'if', 'label', 'best']
const CHECK_KEYS = ['skills', 'tags', 'attrs', 'vs', 'at', 'style']
const MOD_ONLY_KEYS = ['tags', 'layer']
const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0
const isTextList = (v: unknown): v is string[] => Array.isArray(v) && v.every(isText)

/**
 * 一筆或一串被動效果的格式問題（每一條寫出是第幾筆、哪個欄位）；空的就是合格。
 * 擋的是：鍵不是七種之一、兩種以上的鍵並存、amount 不對、mod 不在清單裡、layer 不是 meat 或 net、mod decay 沒寫 layer meat、if 的條件格式不對（含沒有人註冊的條件種類）、
 * 不認得的欄位。條件種類要等功能都裝上才知道，所以這個檢查放在 ready 之後（core/kernel.ts 的 readyFeatures）。
 */
export function passiveProblems(deps: PassiveDeps, raw: unknown, path = 'effects', source?: PassiveSource): string[] {
  if (Array.isArray(raw)) return raw.flatMap((e, i) => oneProblems(deps, e, `${path}[${i}]`, source))
  return oneProblems(deps, raw, path, source)
}

function oneProblems(deps: PassiveDeps, e: unknown, at: string, source?: PassiveSource): string[] {
  if (!isRecord(e)) return [`${at}：要是 { ${PASSIVE_KEYS.join('｜')}, … } 的物件`]
  const p: string[] = []
  const keys = PASSIVE_KEYS.filter((k) => e[k] !== undefined)
  if (keys.length === 0) return [`${at}：要寫 ${PASSIVE_KEYS.join('、')} 其中一個`]
  if (keys.length > 1) return [`${at}：${keys.join('、')} 只能寫一個（一筆剛好是一種）`]
  const key = keys[0]!
  const allowed = new Set<string>([key, ...COMMON_KEYS, ...(key === 'mod' ? MOD_ONLY_KEYS : []), ...(key === 'battle_status' ? ['turns'] : [])])
  if (key === 'unit_tag' || key === 'battle_status') { allowed.delete('amount'); allowed.delete('per'); allowed.delete('best') }
  for (const f of Object.keys(e)) if (!allowed.has(f)) p.push(`${at}：${key} 這一種沒有 ${f} 這個欄位`)
  if (key === 'unit_tag') {
    if (!isText(e.unit_tag)) p.push(`${at}.unit_tag：要是標籤的名字`)
  } else if (key === 'battle_status') {
    // 開打時掛的戰鬥狀態（0km-W1 G10）：狀態查不查得到由核心在開打時看（查不到的不掛）；資料的整體檢查另外查 id
    if (!isText(e.battle_status)) p.push(`${at}.battle_status：要是戰鬥狀態的 id`)
    if (e.turns !== undefined && !(typeof e.turns === 'number' && Number.isSafeInteger(e.turns) && e.turns >= 1)) p.push(`${at}.turns：要是 1 以上的整數（蓋掉資料的回合數）`)
  } else if (e.per !== undefined) {
    // 依軌道值縮放（P-core-gaps 12）：per 取代 amount，兩個剛好寫一個
    if (e.amount !== undefined) p.push(`${at}：amount 與 per 只能寫一個（per 就是「每 every 點 track 加 amount」）`)
    const per = e.per
    if (!isRecord(per)) p.push(`${at}.per：要是 { track, every, amount }`)
    else {
      for (const f of Object.keys(per)) if (!['track', 'every', 'amount'].includes(f)) p.push(`${at}.per：沒有 ${f} 這個欄位（只有 track、every、amount）`)
      if (!isTrack(per.track)) p.push(`${at}.per.track：要是 ${TRACKS.join('、')} 其中一個`)
      if (typeof per.every !== 'number' || !Number.isSafeInteger(per.every) || per.every < 1) p.push(`${at}.per.every：要是 1 以上的整數（每幾點）`)
      if (typeof per.amount !== 'number' || !Number.isFinite(per.amount) || per.amount === 0) p.push(`${at}.per.amount：要是不為 0 的有限數字`)
    }
  } else if (typeof e.amount !== 'number' || !Number.isFinite(e.amount) || e.amount === 0) {
    p.push(`${at}.amount：要是不為 0 的有限數字（或寫 per）`)
  }
  if (key === 'attr' && !(ATTR_IDS as readonly unknown[]).includes(e.attr)) p.push(`${at}.attr：要是 ${ATTR_IDS.join('、')} 其中一個`)
  if (key === 'affinity' && !(AFFINITY_KEYS as readonly unknown[]).includes(e.affinity)) p.push(`${at}.affinity：要是 ${AFFINITY_KEYS.join('、')} 其中一個（現實、內海、社交、媒體）`)
  if (key === 'stat' && !isText(e.stat)) p.push(`${at}.stat：要是衍生數值的 id`)
  // 節奏資源（M4-followups-2 第 1 項）：義體、藥、裝備不准寫 stat ap_regen／ram_regen（會繞過全身合計最多 +1 的上限）
  if (key === 'stat' && typeof e.stat === 'string' && e.stat in REGEN_STATS && source !== undefined && (TEMPO_STAT_BLOCKED as readonly string[]).includes(source)) {
    p.push(`${at}.stat：${REGEN_STATS[e.stat]}請用修正 { mod: '${e.stat}' }，不是 { stat }（stat 不經全身合計最多 +1 的夾法）。`)
  }
  if (key === 'check') {
    const c = e.check
    if (!isRecord(c)) p.push(`${at}.check：要是 { skills?, tags?, attrs?, vs?, at?, style? }`)
    else {
      for (const f of Object.keys(c)) if (!CHECK_KEYS.includes(f)) p.push(`${at}.check：沒有 ${f} 這個欄位（只有 ${CHECK_KEYS.join('、')}）`)
      if (c.vs !== undefined && !isText(c.vs) && !(isTextList(c.vs) && c.vs.length > 0)) p.push(`${at}.check.vs：要是角色的 id（只對這個人的檢定），或對方的標籤、陣營的陣列（target:<字>）`)
      for (const f of ['skills', 'tags'] as const) if (c[f] !== undefined && !isTextList(c[f])) p.push(`${at}.check.${f}：要是字串的陣列`)
      for (const f of ['at', 'style'] as const) if (c[f] !== undefined && !(isTextList(c[f]) && (c[f] as unknown[]).length > 0)) p.push(`${at}.check.${f}：要是字串的陣列，至少一個（${f === 'at' ? '地區的 id' : '風格標籤'}）`)
      if (Array.isArray(c.style)) c.style.forEach((tag, i) => { if (isText(tag)) p.push(...deps.conditions.validate({ kind: 'style', tag }, `${at}.check.style[${i}]`)) })
      if (c.attrs !== undefined && !(Array.isArray(c.attrs) && c.attrs.every((a) => (ATTR_IDS as readonly unknown[]).includes(a)))) p.push(`${at}.check.attrs：要是 ${ATTR_IDS.join('、')} 裡的屬性陣列`)
      const has = (f: 'skills' | 'tags' | 'attrs') => Array.isArray(c[f]) && (c[f] as unknown[]).length > 0
      // 只寫 vs、at、style（M7-tuning-engine；dev/adr/0059 第三節；0km-W1 G10）：符合就對每一個檢定都算（忠犬「你對他擲的檢定也 +4」）；寫了空的清單照舊不合格
      const onlyFilters = (c.vs !== undefined || c.at !== undefined || c.style !== undefined) && c.skills === undefined && c.tags === undefined && c.attrs === undefined
      if (!onlyFilters && !has('skills') && !has('tags') && !has('attrs')) p.push(`${at}.check：skills、tags、attrs 至少要寫一個、不能是空的（或只寫 vs、at、style：符合就對每一個檢定都算）`)
    }
  }
  if (key === 'mod') {
    const kinds = deps.passives.modKinds()
    if (!isText(e.mod)) p.push(`${at}.mod：要是戰鬥修正的種類`)
    else if (kinds && !kinds.includes(e.mod)) p.push(`${at}.mod：「${e.mod}」不是戰鬥修正的種類（可以寫：${kinds.join('、')}）`)
    if (e.tags !== undefined && !isTextList(e.tags)) p.push(`${at}.tags：要是字串的陣列`)
    if (e.layer !== undefined && !(PASSIVE_LAYERS as readonly unknown[]).includes(e.layer)) p.push(`${at}.layer：要是 ${PASSIVE_LAYERS.join(' 或 ')}`)
    // 感載消退（P65）：現實寫 mod decay 加 layer meat，內海另寫 { stat: 'net_load_decay' }
    if (e.mod === 'decay' && e.layer !== 'meat') p.push(`${at}：mod 'decay' 一定要寫 layer: 'meat'（內海的消退是衍生數值 net_load_decay，要另外寫一筆 { stat: 'net_load_decay', amount }；不然內海的戰鬥會算兩次、探索回合又算不到）`)
  }
  if (e.label !== undefined && !isText(e.label)) p.push(`${at}.label：要是一句話`)
  if (e.best !== undefined && !isText(e.best)) p.push(`${at}.best：要是分組的名字（同一個 best 的正值只算最大的一筆）`)
  if (e.if !== undefined) {
    if (!Array.isArray(e.if)) p.push(`${at}.if：要是條件的陣列`)
    else e.if.forEach((c, i) => p.push(...deps.conditions.validate(c, `${at}.if[${i}]`)))
  }
  return p
}

/** 內容種類裡帶 effects 的三種：設計圖（義體）、零件、怪癖（dev/adr/0019 第一節）。 */
const EFFECT_KINDS = ['blueprint', 'part', 'quirk'] as const

/**
 * 載入之後的整體檢查（readyFeatures 在所有功能的 ready 之後問）：設計圖、零件、怪癖的 effects 都要是合格的被動效果。
 * 每一條以「<kind>/<id>：」開頭（載入的過濾靠它找出是哪一筆）。別的種類（藥、調校、惡意韌體）的 effects 由那些功能自己用 passiveProblems 查。
 */
export function passiveContentProblems(k: PassiveDeps & { content: ContentRegistry }): string[] {
  const out: string[] = []
  for (const kind of EFFECT_KINDS) {
    for (const e of k.content.list<{ id: string; effects?: unknown }>(kind)) {
      if (e.effects === undefined) continue
      // 設計圖、零件、怪癖都是身上的東西（義體；裝備與藥的副作用也走這三種）：一律當義體來源查節奏資源
      out.push(...passiveProblems(k, e.effects, 'effects', 'cyber').map((m) => `${kind}/${e.id}：${m}`))
      // 開打時掛的戰鬥狀態（0km-W1 G10）要查得到
      const list: unknown[] = Array.isArray(e.effects) ? e.effects : [e.effects]
      list.forEach((x, i) => {
        if (isRecord(x) && isText(x.battle_status) && !k.content.get('battle_status', x.battle_status)) out.push(`${kind}/${e.id}：effects[${i}].battle_status：查不到「${x.battle_status}」這個戰鬥狀態`)
      })
    }
  }
  return out
}

// ---- 節奏資源的夾法 ----

/**
 * 每回合回復的行動點、RAM 這兩種修正的合計：來源屬於 TEMPO_SOURCES 的正值合計最多算 +1（TEMPO_CAP），負值照算，其他來源照算。
 * parts 是 run.mods('ap_regen', …) 或 run.mods('ram_regen', …) 的結果。
 */
export function regenTotal(parts: ReadonlyArray<{ value: number; source?: string }>): number {
  let tempo = 0
  let rest = 0
  for (const p of parts) {
    if (p.value > 0 && p.source !== undefined && (TEMPO_SOURCES as readonly string[]).includes(p.source)) tempo += p.value
    else rest += p.value
  }
  return Math.min(TEMPO_CAP, tempo) + rest
}
