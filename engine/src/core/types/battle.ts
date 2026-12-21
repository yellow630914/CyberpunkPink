// L0 型別：戰鬥（COMBAT_SYSTEM；CYBERSPACE 第 6 節）。現實與內海是同一套戰鬥：這裡的型別兩邊共用，
// 差別（生命與感載兩條或只有感載、彈匣或 RAM、過載之後失去回合或閃斷）由戰場（mode）的資料與登錄表決定。dev/adr/0010。
// 戰鬥狀態是純 JSON，放在 GameState.battle；只經由提交報告改變（op: battle）。

import type { ActorId, AttrId, Grade, SkillId } from './ids'

/** 雙方各一排四格的縱深（COMBAT_SYSTEM 第 2 節）。 */
export const BATTLE_SLOTS = 4
/** ally：玩家這一邊；foe：對面。 */
export const BATTLE_SIDES = ['ally', 'foe'] as const
export type BattleSide = (typeof BATTLE_SIDES)[number]

/** 遮蔽：0 暴露、1 半掩體、2 掩體（內海是防火牆節點，數字相同）。 */
export type CoverLevel = 0 | 1 | 2
export interface BattleCover {
  level: CoverLevel
  /** 這一級剩下的耐久；暴露是 0 */
  hp: number
  /** 這一格每一級的耐久另外算（載具叫來的掩體比較厚）：[半掩體, 掩體]。沒寫照場景的等級 */
  max?: [number, number]
  /** 打不破的遮蔽（煙霧、人群）：算至少半掩體，在的時候這一格的遮蔽不受傷害。until 是第幾回合結束時散掉（沒寫就是整場） */
  soft?: { kind: string; until?: number }
  /**
   * 誰立的這一格遮蔽（功能自己的記號，例：summons 叫來的車寫 `vehicle:<單位 id>`；M7-gaps-core）。核心只存：補位時跟著格子一起移動；
   * 這一格被打成或拆成暴露時清掉（hurtCover、lowerCover），所以 level > 0 的格子才會有 tag。run.raiseCover 的第五個參數寫上；沒帶時保留原本的。
   * 選填：舊的快照沒有這一欄照讀
   */
  tag?: string
  /**
   * 誰造的這一格遮蔽（M7-skill-mech-a K2；單位 id）：run.raiseCover 帶了 by 才寫；這一格被打成或拆成暴露時清掉，補位時跟著格子移動。
   * 遮蔽受傷時問造的人的修正 cover_taken_pct（值機：自己造的牆受到的傷害減半）
   */
  by?: string
  /**
   * 暫時的升降（M7-skill-mech-a K1、K2；run.shiftCover）：levels 是升（正）或降（負）幾級、until 是第幾回合結束時拿掉。
   * 算遮蔽（coverLevel）時加上去、夾在暴露～掩體；不是那一格本身的級數：打不破、拆不掉，耐久也照本身的級數算。
   * 煙幕護航的「防火牆節點升一級 2 回合」、灌流的「節點被干擾一回合」（降到暴露）。
   * turn（M7-tuning-core MA17；dev/adr/0061 第六節）：照某一個人的回合拿掉，不照輪（這時沒有 until）——到 of 這個單位的下一個回合開始（turn_start）
   * 或結束（turn_end）；skip 是「這一次的回合結束不算」（他在自己的回合裡給、到回合結束：run.skipsOwnTurnEnd）；他退出戰鬥時也拿掉。
   * 跑位射擊的「到你的下一回合開始前遮蔽高一級」（原本 abilities 的 cover_temp）
   */
  shift?: { levels: number; until?: number; turn?: BattleShiftTurn }
}

/** 暫時的升降照某一個人的回合拿掉（BattleCover.shift.turn）。 */
export interface BattleShiftTurn {
  /** 單位 id（給的人） */
  of: string
  at: 'turn_start' | 'turn_end'
  /** 這一次的回合結束不算（在他自己的回合裡給、到回合結束） */
  skip?: true
}

/** 五種傷害類型（COMBAT_SYSTEM 第 5 節；DATA 第 1 節的 id）。每一種怎麼算是資料（內容種類 damage_type）。 */
export const DAMAGE_TYPES = ['physical', 'thermal', 'em', 'neural', 'pleasure'] as const
export type DamageType = (typeof DAMAGE_TYPES)[number]

/** 位階（ENEMIES 1.1 節）。我方的人在「精英與首領才有的條件」上當成精英（ENEMIES 4.5 節；dev/adr/0013）。 */
export const UNIT_RANKS = ['minion', 'elite', 'boss'] as const
export type UnitRank = (typeof UNIT_RANKS)[number]

export interface BattleMeter {
  now: number
  max: number
}

/** 會自己回的一池資源：RAM。regen 是每回合回多少。 */
export interface BattlePool extends BattleMeter {
  regen: number
}

/**
 * 一把武器在這場戰鬥裡的樣子（開打時算好的快照：設計圖加零件、敵人資料）。內海的武器構裝用同一個形狀。
 * 命中的加值（hit）已經是合計：主角是 mod(屬性) ＋ 基本功 ＋ 武器修正，敵人是那一級的攻擊加值加兵種的修正。
 */
export interface BattleWeapon {
  /** 這場戰鬥裡的 id（同一個單位身上不重複） */
  id: string
  name: string
  /** 武器的類型：melee、pistol、smg、shotgun、rifle、sniper、lmg、heavy、neural_gun、neural_melee……（資料裡的 class） */
  class: string
  /** 傷害骰的顆數（d6）；已經含槍管的等級骰 */
  dice: number
  /** 距離超過 beyond 時改用的骰數（霰彈槍：距離 3 以上 3d6） */
  far?: { beyond: number; dice: number }
  /** 固定的傷害加值（槍管的份量、近戰的 mod(體格)） */
  flat: number
  type: DamageType
  /** 適用距離 [近, 遠]；超出每一格 −2 */
  range: [number, number]
  pierce: number
  /** 命中的合計加值（不含距離、遮蔽、狀態） */
  hit: number
  /** 檢定要回頭算時用哪一組（特質與技能的修正看這兩個） */
  attr: AttrId
  skill: SkillId
  /** 彈匣（格）。沒有就是不用彈匣（近戰、鞭、霧；內海的構裝花 RAM） */
  mag?: BattleMeter
  /** 每次攻擊從哪一池花多少（內海：{ ram: 1 }） */
  pool?: Record<string, number>
  /** 打在遮蔽上的倍率 */
  coverMult: number
  /**
   * 特性：long（長槍，站在第 1 格 −4）、melee（只能打近身）、push（命中把目標往後推一格）、pull、
   * aimed（每一槍都算瞄準過：命中 +3、要害時重創）、sweep（輕機槍的掃射）、blast（打相鄰的兩格）、silent、heavy……
   * 核心只認 long、melee、aimed；其餘由註冊行動的功能解讀。
   */
  traits: string[]
  /** 這把武器開一槍花的行動點（狙擊槍 3）；沒寫照行動表 */
  ap?: number
  /**
   * 範圍（0km-W1 G3，dev/adr/0126）：一擊打到目標那一格以外的幾格。cells 2 是目標與左右其中一格（玩家選 pick.also；在邊上自動挑），
   * cells 3 是目標與左右兩格。核心的 areaPick、areaSlots 算格子，run.attack 的 opts.area 打：一顆 d20、傷害擲一次，各自比迴避、扣防護。
   * 武器的類型（weapon_class 的 area）、設計圖、構裝都可以給；行動自己決定要不要用（列 pick、帶 opts.area）
   */
  area?: { cells: 2 | 3 }
  /** 裝著的特殊彈種（物品 id）；沒有就是普通彈 */
  ammo?: string
  /** 背包裡對應的物品實例（戰後寫回彈匣、耗損用）；敵人的沒有 */
  item?: string
  ext?: Record<string, unknown>
}

/** 狀態什麼時候結束。 */
export type BattleUntil =
  /**
   * 某個單位的回合開始（或結束）過了 turns 次之後：「到他的下一回合結束前」是 { at: 'turn_end', of: 他, turns: 1 }。
   * skip：這個狀態是他在自己的回合裡給自己的 own_turn_end，這個回合的結束不算（下一次輪到他的回合結束才開始數）；數到第一次時拿掉這個記號
   */
  | { at: 'turn_start' | 'turn_end'; of: string; turns: number; skip?: true }
  /** 第幾回合結束時 */
  | { at: 'round_end'; round: number }
  /** 整場 */
  | { at: 'battle_end' }
  /** 帶著它的人下一次過載的時候（紙鶴的標記：到他下次過載或戰鬥結束）；過載一發生就拿掉，沒有過載就留到整場結束 */
  | { at: 'overload' }
  /** 帶著它的人下一次攻擊（擲過命中、結算完）之後（M4-core-gaps：挑的「下一次命中 −1」）；沒有攻擊就留到整場結束 */
  | { at: 'attack' }
  /**
   * 帶著它的人下一次受了傷之後（until: next_hit_taken；M7-DD3）：run.damage 這一筆實際扣到他的生命或感載。被機體吃下、被護甲擋光、
   * 每回合發作的持續傷害不算；沒有受傷就留到整場結束
   */
  | { at: 'hit_taken' }
  /**
   * 帶著它的人下一次被敵人攻擊（擲過命中、結算完；命中與否都算）之後（until: next_attacked；M7-skill-mech-a K3，看錯人囉的鏡像）。
   * 被護衛改打時算原本被瞄準的那一個；沒有被攻擊就留到整場結束
   */
  | { at: 'attacked' }
  /**
   * 帶著它的人下一次被攻擊命中之後（until: next_hit；0km-W1 G6-b）：命中就算，傷害被防護擋到 0、被機體吃下也算；被擋下（negate）、沒打中的不算。
   * 沒有被命中就留到整場結束
   */
  | { at: 'hit' }

export interface BattleStatus {
  /** 狀態的 id（內容種類 battle_status） */
  id: string
  /** 誰給的（單位 id） */
  by?: string
  until: BattleUntil
  /** 這一筆自己的數字，蓋掉資料裡的預設（例：標記的命中 +2 改成 +1） */
  data?: Record<string, number>
  /** 疊了幾層（M7-DD1）：只有 2 以上才寫，沒寫是 1。不超過資料的 stacks_max */
  stacks?: number
  /** 這一筆自己的回合開始發作（效果 status 的 turn_start；M7-DD1、M42）：逐鍵蓋掉資料的 turn_start，再照層數乘 */
  turnStart?: { ap?: number; hp?: number; hpDice?: number; load?: number }
  /** 這一層已經觸發過幾次（資料的 charges；M7-DD2）：1 以上才寫，到 charges 就用掉一層、從頭算 */
  used?: number
  /** 給的那一刻的數字（樹階、等級、花掉的量；M7-DD2）：狀態自己的效果的公式照它算 */
  n?: { tier?: number; grade?: number; spent?: number }
  /**
   * 這一筆自己的每回合感載（M7-DD4，dev/adr/0051 第四節；快駭的持續型 hack.dot）：帶著的人每個自己的回合開始時照公式擲，每一層擲一次加起來；
   * 公式照 n 算，做的人是給的人（tags 是給的那一刻的行動標籤，過載時分得出是哪一種快駭），label 是紀錄那一拍括號裡的名字（那一招的名字）。有它就算持續傷害（選擇子 dot）
   */
  dose?: { load: number | string; tags?: string[]; label?: string }
  /** 改打的目標（M7-skill-mech-a K5；狀態帶 hijack 時才有）：單位 id，帶著的人下一次單點攻擊改打他 */
  aim?: string
}

/** 敵人 AI 的參數（ENEMIES 第 4 節）。 */
export interface BattleUnitAi {
  /** 受仇恨牽引的程度；越低越亂打 */
  focus: number
  floor: number
  /** 偏好的目標：weakest、netrunner、overloaded、leader、nearest、bridged */
  prefer?: string
  /** 身上有這個標籤時偏好改成對應的值（M7-engine-followups-5，X7：換色的蕾絲照顏色）；照寫的順序，第一個對得上的算 */
  prefer_by_tag?: Record<string, string>
  /** 打法：lethal 看生命，neural 看感載，capture 看感載並且優先制伏 */
  mode: 'lethal' | 'neural' | 'capture'
  /** 生命比例低於這個數字就想走 */
  fleeBelow: number
  neverFlee?: boolean
  /** 偏好站在哪幾格 */
  prefer_slots: number[]
  /** 多在乎掩體（0～1） */
  coverUse: number
  ext?: Record<string, unknown>
}

/**
 * 掛在單位身上的機體（機甲、內海的構裝體）：機師本人的強化狀態，不是另一個單位（COMBAT_SYSTEM 9.3 節；dev/adr/0021 第一節）。
 * 核心只管這個容器：怎麼掛上與拿下（run.mountHull、run.dropHull、run.patchHull）、怎麼吃傷害（run.damage）、回合的行動點與倒數（turn.ts）。
 * 啟動的條件、數字、檔位、部位的後果是功能的事（現實的機甲 features/mech、內海的構裝體 features/netcombat）。
 * 功能不要直接改這一筆的欄位：掛上用 mountHull、改用 patchHull（只收 stalled、open、backlash、off、turns、ap、ext）、拿下用 dropHull。
 */
export interface BattleHull {
  id: string
  name: string
  hp: BattleMeter
  /** 啟動期間加在護甲上的值（停機、開艙時不算） */
  armor: number
  /** 回灌：機體受到的傷害有多少比例變成機師的感載（0.2 是 20%；同步檔位的倍率由功能乘好），0～1 */
  backlash: number
  /** 還剩幾個自己的回合；沒寫就是不倒數。停機時不倒數，到 0 由核心 dropHull(u, 'time') */
  turns?: number
  /** 吃哪一類傷害：hp 是現實的機甲（生命類的傷害先打它；預設），load 是內海的構裝體（感載類的傷害先打它） */
  track?: 'hp' | 'load'
  /** 每個自己的回合開始多回的行動點：不算進 TEMPO_SOURCES 的全身 +1（設計書明寫的例外），仍受 ap.max 管；停機時不給 */
  ap?: number
  /** 停機（機師過載）：護甲加值不算、行動點加值不給、turns 不倒數、用武器攻擊一次的行動不能用 */
  stalled?: boolean
  /** 開艙：傷害不經機體、直接打機師本人；護甲加值不算 */
  open?: boolean
  /** 被打掉的武器的 id（掛上之後單位的 weapons 裡的那一把）：那一把不能開火 */
  off?: string[]
  /**
   * 機體自己的標籤（machine、hull）：機體在場、沒開艙、吃下這一筆傷害時，傷害類型的 vs 倍率看「單位的標籤 ＋ 這一組」
   * （電磁 vs.machine 只加在機體上）。沒寫當作 ['machine', 'hull']（HULL_DEFAULT_TAGS；B009）
   */
  tags?: string[]
  /** 連結量（無人機的上限要扣的台數；summons 讀，核心只存）：機甲 2、鵲橋 1 */
  links?: number
  /** 掛上它的功能 id（mech、netcombat）：功能的處理函式先看這個，不處理別人的機體 */
  owner?: string
  /**
   * 部位（瞄準時可以選的那幾個）的名稱與說明，給選目標的提示用（M7-gaps-core）。掛上機體的功能寫（mech 在啟動時寫），核心只存；
   * 戰鬥的功能（combat 的瞄準）讀它來填 hint.desc，不必 import 別的功能。run.mountHull 照原樣存下來、dropHull 跟著機體一起拿掉。
   * 選填：舊的快照沒有這一欄照讀；格式由 hullInitProblems／hullStateProblems 查（每一筆 id、name 非空字串，desc 字串，id 不重複）
   */
  parts?: BattleHullPart[]
  /**
   * **核心專用**：掛上之前單位自己的武器與手上那一把（run.mountHull 記下、run.dropHull 換回）。功能不要讀寫。
   * 直接寫在單位上（沒有經過 mountHull）的機體沒有這一筆，拿下時武器不動
   */
  saved?: { weapons: BattleWeapon[]; wield: number }
  ext?: Record<string, unknown>
}

/** 機體的一個部位（BattleHull.parts）：id 和瞄準選項的值一樣（combat 的 HULL_PART_IDS），name 是畫面上的名字，desc 是一句說明。 */
export interface BattleHullPart {
  id: string
  name: string
  desc: string
}

/** 機體沒寫 tags 時當作的標籤（電磁對 machine 加倍；B009）。 */
export const HULL_DEFAULT_TAGS: readonly string[] = ['machine', 'hull']

/**
 * run.mountHull 收的：一具機體的樣子。weapons 是機甲的武器（掛上時換掉單位的武器，手上拿第一把；沒寫或是空的：
 * 有生命那一條的戰場〔現實〕換成一把拳頭 HULL_FIST，內海就是沒有武器）。停機、開艙、被打掉的武器一開始都沒有（之後用 run.patchHull）。
 */
export type BattleHullInit = Omit<BattleHull, 'stalled' | 'open' | 'off' | 'saved'> & { weapons?: BattleWeapon[] }

/** run.patchHull 收的：只有這幾個鍵（其他鍵丟錯）。值是 undefined 的拿掉那個欄位（backlash 不能拿掉）。 */
export interface HullPatch {
  stalled?: boolean
  open?: boolean
  backlash?: number
  off?: string[]
  turns?: number
  ap?: number
  /** 淺層合併進 hull.ext；值是 undefined 的鍵拿掉 */
  ext?: Record<string, unknown>
}
/** run.patchHull 收的鍵。 */
export const HULL_PATCH_KEYS = ['stalled', 'open', 'backlash', 'off', 'turns', 'ap', 'ext'] as const

/** 機體怎麼下來（dev/adr/0021 第一節）：時間到、機體歸零、自己解除、逃生艙、機師退出、戰鬥結束。 */
export const HULL_END_REASONS = ['time', 'break', 'manual', 'eject', 'out', 'battle_end'] as const
export type HullEndWhy = (typeof HULL_END_REASONS)[number]

/**
 * 身上裝著的一件義體在這場戰鬥裡的樣子（開打時的快照；dev/adr/0015 第三節）。失效與超頻是單位身上的狀態
 * （off_<kind>、boost_<kind>；run.implantStatus），不寫在這裡。來源：敵人資料的 cyber、角色的由 M4 的義體功能經 loadout 給
 */
export interface BattleImplant {
  /** 義體的種類（eye、arm、leg、spine、deck……）：失效與超頻的狀態照它找（off_<kind>），規則表沒有的退回 off_generic */
  kind: string
  name: string
  /** 契約義體（授權鎖）：改造師的技能看這個 */
  contract?: boolean
}

export interface BattleUnit {
  /** 這場戰鬥裡的 id：a1～（我方）、f1～（敵方） */
  id: string
  side: BattleSide
  /** 站在第幾格（1～4）；0 是不在場上（在後方排隊、倒下、退出） */
  slot: number
  /** 紀錄、敵卡、選項上的名字。同一場裡同名的敵人已經接上編號（「保全 甲」；nameMark） */
  name: string
  /**
   * 同名敵人的編號（0ky-B；dev/adr/0132）：同一場裡名字相同的敵人有兩個以上時，開打或增援進來那一刻核心給的（甲、乙、丙……），name 的結尾已經接上「 甲」。
   * 編了就不再改（讀檔不重編）；沒有同名的人沒有這一欄。功能換掉顯示的名字時用 markedName 接回去，要編號前的名字用 unitBaseName
   */
  nameMark?: string
  /** 對到 state.actors 的角色（主角、夥伴、名冊上的人）。戰鬥結束時三條軌寫回他身上 */
  actor?: ActorId
  /** 對到敵人資料的 id（內容種類 enemy） */
  enemy?: string
  /** 誰操縱：player 等玩家下指令，ai 由程式選 */
  control: 'player' | 'ai'
  /**
   * 這個回合被遠端操控（掛點 turn.control）：記著本來是誰操縱（回合結束時還原）。操控中的單位由敵方 AI 替他做這一回合：
   * 目標挑的是自己這一方的別人（不是對面），做完回合結束時 control 還原、這個欄位拿掉
   */
  puppet?: { control: 'player' | 'ai'; why?: string }
  /**
   * 這個回合由 AI 接手（掛點 turn.control 的 out.auto；M6-core-gaps，殘響接手 W106）：記著本來是誰操縱（回合結束時還原）。
   * 和 puppet 不一樣：敵我不變（hostileSide 只看 puppet），AI 照他自己這一方打。本來就是 ai 的單位不會有這個欄位；同一回合 puppet 優先
   */
  autopilot?: { control: 'player' | 'ai'; why?: string }
  /**
   * 現在鎖定誰（M4 收尾修正批）：AI 這一步挑的目標的單位 id（先挑要打誰，再挑做什麼；真的送出的行動有指定單位時以那個為準）。玩家的單位不寫。
   * 敵人的雙形象看它：名牌與形象跟著鎖定的人換（features/enemies 的 unitFormView）。目標退出之後這個欄位還留著，讀的人自己看那個單位還在不在。
   */
  lock?: string
  grade: Grade
  rank: UnitRank
  /** 開打時的有效屬性與基本功等級（豁免與戰鬥中的檢定用） */
  attrs: Record<AttrId, number>
  skills: Record<SkillId, number>
  /** 生命。內海的單位沒有這一條 */
  hp?: BattleMeter
  /** 護甲值（內海是防護） */
  armor: number
  /** 感載。沒有橋的（機器、純人）沒有這一條：神經與快感對他無效 */
  load?: BattleMeter
  /**
   * 這個人每回合自然消退的感載（只有戰場寫了 decayStat 才有：內海。單位建立時從那個衍生數值抄進來，沒寫是 0；使用者 2026-11-24：內海的基礎消退是 0，
   * 消退量只來自技能、構裝、藥、狀態與甲板的散熱）。現實的消退照 decayBase ＋ mod(意志)，不看這一欄
   */
  decay?: number
  /** 餘韻的層數與承受層數 */
  layers: number
  layersMax: number
  /** 敏感度：受到的感載 ×（0.75 ＋ 敏感度 ÷ 200）；沒寫的是 50（×1） */
  sensitivity: number
  /**
   * 身上裝著幾件義體；沒寫是 0。敵人 AI 的偏好 bridged（ENEMIES 4.1 節）與敵方潛網者快駭的分數（4.3 節）看這個。
   * 角色的數字來自衍生數值 cyber_count（義體的功能在 M4 註冊；算不算橋本體由它定），在那之前都是 0。
   * 沒寫、但有 implants 時，開打時補成 implants 的件數（dev/adr/0015 第三節）
   */
  cyber?: number
  /** 身上裝著的義體（開打時的快照；沒有就是沒有義體）。run.implantStatus 從這裡挑一件讓它失效或超頻 */
  implants?: BattleImplant[]
  ap: BattlePool
  /** 其他會回的資源，鍵是池的 id（ram） */
  pools: Record<string, BattlePool>
  weapons: BattleWeapon[]
  /** 手上拿的是第幾把（weapons 的索引） */
  wield: number
  /** 迴避（不含遮蔽與狀態）：主角是 10 ＋ mod(反應) ＋ 義體；敵人是那一級的迴避加兵種的修正 */
  evade: number
  /** 先攻的加值（mod(反應) 加上技能與狀態給的） */
  initBonus: number
  /** 擲出來的先攻 */
  initiative: number
  statuses: BattleStatus[]
  /**
   * 造成傷害時的倍率：hp 乘在扣掉護甲之後的生命傷害上（位階的傷害倍率 × 難度 × 強度係數，四捨五入、最少 1）；
   * load 乘在感載上（難度 × 強度係數；不吃位階的倍率）。我方都是 1
   */
  dmgMult: { hp: number; load: number }
  /**
   * 倒下或退出：out 寫的是怎麼退出的。down 是生命歸零倒下；burnout 是餘韻疊滿之後再過載、昏過去（沒受傷）；
   * subdued 被制伏、surrendered 投降、fled 逃走、removed 被帶走、jacked_out 拔線離開（內海；我方每一個人都這樣退出時這一場是 jack_out，不是戰敗）；absent 是開戰時就留在場外（run.sitOut，沒打這一場）。戰鬥中沒有人會死（COMBAT_SYSTEM 8.2 節）
   */
  out?: string
  /** 這場戰鬥裡沉溺加了多少（快感傷害每次命中 +1）；結束時寫回角色 */
  sink: number
  /** 標籤：unbridged、machine、humanoid、contract、night_vision、no_capture…… */
  tags: string[]
  /** 快取格：戰鬥中只能用這裡的道具（EQUIPMENT 4.1 節） */
  quick: Array<{ item: string; qty: number }>
  /** 正在監視：觸發時自動做哪一個行動 */
  watch?: { action: string }
  /** 開著的姿態（技能的 id）；同時只能開一個 */
  stance?: string
  /** 這一場用過幾次（每場次數的技能、招牌、每回合一次的東西用 turn: 前綴，回合開始時清掉） */
  uses: Record<string, number>
  /** 重創：部位 → 1 輕、2 重 */
  wounds: Record<string, number>
  /** 機體（機甲、構裝體）；啟動中才有 */
  hull?: BattleHull
  ai?: BattleUnitAi
  /** 功能自己的資料（技能的階數、同步檔位……），鍵是功能 id */
  ext: Record<string, unknown>
}

/**
 * 和人重疊的東西（COMBAT_SYSTEM 第 9 節）：無人機、接管來的砲塔、內海的守衛程式。掛在某一格上，不佔格、
 * 不算進四個單位的上限，每格最多一台；永遠暴露；可以被單獨瞄準、擊落。dev/adr/0015 第三節。
 */
export interface BattleOverlay {
  id: string
  side: BattleSide
  slot: number
  /**
   * 操作者（單位 id）。沒有就是沒有操作者（裝在場景上的、巡邏用的、自律之後的）。
   * 操作者退出時：autonomous 的改成沒有操作者、自己動；其餘的停機（核心不再一律停機，由放它的功能決定）
   */
  owner?: string
  /** 種類：attack、shield、scout、medic、jammer、turret…… 由註冊行動的功能解讀 */
  kind: string
  name: string
  hp: BattleMeter
  armor: number
  evade: number
  /** 它自己的武器（敵方的、砲塔）：run.overlayAttack 用它開火，不用操作者的操縱。沒有就沒有武器（我方的無人機用操作者的） */
  weapon?: BattleWeapon
  /** 每一輪自己做一個動作（沒有操作者的巡邏機、砲塔）；做什麼、怎麼做由功能掛在 round.start 上，核心只存這個旗標 */
  auto?: boolean
  /** 操作者退出時不停機：改成沒有操作者、auto 開著、ext.orphan = true（自律：命中 −2、不移動由功能照 ext.orphan 做），不發 overlay.down */
  autonomous?: boolean
  /** 這一回合動過了（每台每回合一次） */
  used: boolean
  down: boolean
  /** 背包裡對應的物品（戰後要修） */
  item?: string
  /**
   * 功能自己的資料。核心認得的鍵：dmgMult（{ hp, load }：它自己開火時的傷害倍率，照位階與難度；沒寫都是 1）、
   * orphan（true：操作者退出之後自律）
   */
  ext?: Record<string, unknown>
}

/**
 * run.addOverlay 收的：一台的樣子，不含核心發的 id 與狀態（used、down 一開始都是 false）。
 * hp、armor、evade 是基本值；有 owner 時核心再問他的修正（overlay_hp、overlay_armor、overlay_evade）加上去
 */
export type BattleOverlayInit = Omit<BattleOverlay, 'id' | 'used' | 'down'>

/** 控制節點（COMBAT_SYSTEM 2.4 節）：被潛網者拿下之後可以改變戰場（關燈、放防爆門、接管砲塔）。 */
export interface BattleNode {
  id: string
  /** light、door、turret…… */
  kind: string
  name: string
  taken: boolean
  used: boolean
  ext?: Record<string, unknown>
}

/** 這場戰鬥怎麼開的（開打之後不變）。 */
export interface BattleOrigin {
  /** 遭遇的 id（內容種類 encounter）；臨時組的沒有 */
  encounter?: string
  /** 地點的一句話（紀錄用） */
  place?: string
  /** 誰埋伏誰：ally 是我方埋伏敵方 */
  ambush?: BattleSide
  /** 能不能脫離（副本裡的戰鬥不能，只能撤退） */
  escapable: boolean
  /** 要活的：這幾個敵人要制伏、不能打倒 */
  capture?: string[]
  /** 贏的一方的勢力（戰敗事件用）；沒寫由敵人的資料決定 */
  faction?: string
  /**
   * 開打時每一方的人數（上場的加上在後方等的）。士氣的「同伴倒了一半」用這個當分母（ENEMIES 4.4 節）：
   * 之後叫來的增援不會把分母墊高。開打時由核心記下，之後不變
   */
  headcount?: Record<BattleSide, number>
  /**
   * 發起的功能自己要記的東西（委託副本的階段、地圖上的遭遇點……）。核心不讀（除了 by 與 ref：結束時發給 activity.end 的 origin），
   * 但發起的與聽結果的功能約定這幾個鍵（dev/adr/0016 第五節；誰發起誰填，聽的人照名字讀、不 import 對方）：
   * - `by`：發起的功能的 id（activity.end 的 origin.by 取自這裡，沒寫就是 core）；`ref`：發起的人自己的指標（可以沒有）。
   * - `commission`：這一場屬於哪一件委託（技能「每件委託 1 次」的次數照這個鍵記；dev/adr/0015 E3）。
   * - `stage`：委託副本的第幾個階段；`face`：這一段是哪一個面（meat、net、opinion）。
   * - `pre`：開打前的事，`{ spotted?: boolean; disguise?: boolean }`：開打前被識破了沒有（spotted 為 true 時偽裝不生效）、有沒有喬裝。
   * - `defeat_event`：這一場輸了要走哪一件戰敗事件（副本自訂的；沒寫照勢力的預設）。
   * - `escort`：這一場的帶潛，借來的位置（核心 battle/entry.ts 的 BattleEscort 與讀法 battleEscortOf；開戰的功能寫、features/deck 在 unit.ready 讀；0dn）。
   * - `foe`：這一組敵人是誰、為什麼在這裡，`{ name: string; why?: string }`（現實面委託的一組守衛；explore 開戰時寫，外殼的寫正文讀 battleFoeOf；dev/adr/0111）。
   * 這一批不加程式；別的鍵各功能自己加，名字寫在自己的工單裡。
   */
  ext?: Record<string, unknown>
}

/** jack_out：內海的全員拔線（戰場的 leave.outcome；待遇照 fled，不是戰敗）。 */
export type BattleOutcome = 'win' | 'lose' | 'fled' | 'surrender' | 'jack_out' | string

export interface BattleState {
  /** 這場戰鬥的 id：b1、b2…… */
  id: string
  /** 戰場：meat 現實、net 內海（登錄表裡註冊過的） */
  mode: string
  /** 場景的等級：遮蔽的耐久照它 */
  grade: Grade
  round: number
  /** 先攻的順序（單位 id，由高到低）；倒下與退出的留在裡面，輪到時跳過 */
  order: string[]
  /** 輪到 order 的第幾個 */
  turn: number
  units: Record<string, BattleUnit>
  /** 還在後方排隊的單位（照順序補上來；叫來還沒進場的在最前面） */
  reserve: Record<BattleSide, string[]>
  /**
   * 叫來還沒進場的單位 id，照叫的順序（run.callIn；dev/adr/0016 第五節）。他們也在 reserve 裡（最前面），但平常的補位（reinforce）不理他們，
   * 下一輪開頭（round.start 之前）才補進最後面的空格；補進去、或沒有空格（被別人佔了）時整個欄位拿掉，之後留在後方的照平常補位。
   * 沒有人在等時沒有這個欄位（舊的存檔也沒有）
   */
  called?: string[]
  /** 每一方四格的遮蔽；索引 0 是第 1 格 */
  cover: Record<BattleSide, BattleCover[]>
  overlays: BattleOverlay[]
  nodes: BattleNode[]
  /**
   * 場地效果（COMBAT_SYSTEM 2.5 節）：dark 黑暗；safe 這一場倒下不加沉溺（迷宮館的熔斷保護）；cut:<方>:<格> 被斷路到第幾輪結束（run.cutSlot）；
   * reveal:<方> 那一方的狀態對另一方攤開（core/battle/field.ts 的 revealed；M7-skill-keys K3）；
   * 內海的 trace、t30、t60、located 由 features/netcombat 與開戰的人用（dev/adr/0018 第十三節）；其餘由功能加
   */
  field: Record<string, boolean | number | string>
  /** 這場戰鬥已經擲了幾次骰：下一顆的種子從（存檔的種子、游標、戰鬥 id、這個數字）導出 */
  rolls: number
  /** 流水號：單位、和人重疊的東西 */
  seq: number
  /** 這一步輪到的單位（AI 的）已經做了幾個動作；換人時歸零 */
  aiSteps: number
  /**
   * 回合正在進行的單位 id：輪到他、回合開始的結算做完之後設，回合結束的結算做完（狀態與 buff 的計時數完）才拿掉；
   * 還沒輪到、失去回合跳過的人不算。對自己給的 own_turn_end 看它決定這個回合的結束算不算（run.skipsOwnTurnEnd）
   */
  acting?: string
  /**
   * 延後到這一輪最後的人（run.delayToEnd；M7-DD5）。round：排在最後的那一輪；prev：延後之前排在他前面的人（null 是他本來第一個），
   * 那一輪結束時照它放回去；排到下一輪的在那一輪開始前才填。沒有人延後時沒有這個欄位（舊的存檔也沒有）
   */
  delayed?: BattleDelay[]
  /** 這場戰鬥每一步的報告 id：結束時收成一份 */
  steps: string[]
  origin: BattleOrigin
  /** 已經分出結果（等結束的報告提交之後才從狀態裡拿掉） */
  result?: { outcome: BattleOutcome; text: string }
}

/** 延後到一輪最後的一筆（BattleState.delayed）。 */
export interface BattleDelay {
  unit: string
  round: number
  prev?: string | null
}

/** 一個行動的目標。 */
export type BattleTarget =
  | { unit: string }
  | { side: BattleSide; slot: number }
  | { overlay: string }
  | { node: string }

/** 玩家（或 AI）送出的一步。 */
export interface BattleInput {
  /** 行動的 id（登錄表裡註冊過的）；結束回合是 end_turn */
  action: string
  target?: BattleTarget
  /** 這一步其他的選擇（換哪一把武器、用哪一件道具、指定哪個部位、分配幾點……） */
  pick?: Record<string, unknown>
}

/**
 * 戰鬥發出的事件（報告的 timeline 每一拍的 tag）。直播、成就、任務目標聽這些：要害、過載、打倒、制伏……
 * （MEDIA 1.2 節：亮點來自引擎本來就會發出的事件）。清單是封閉的：新的事件加在這裡。
 */
export const BATTLE_EVENTS = [
  'battle.start', 'battle.end', 'round', 'turn', 'turn.skip',
  'attack', 'hit', 'miss', 'crit', 'graze', 'wound', 'damage', 'heal',
  'load', 'overload', 'down', 'subdue', 'surrender', 'flee', 'flee.fail',
  'cover.hit', 'cover.break', 'cover.raise', 'compact', 'reinforce',
  'move', 'push', 'pull', 'reload', 'swap', 'item', 'watch', 'watch.fire',
  'status', 'status.end', 'skill', 'support', 'overlay', 'overlay.down', 'node', 'field', 'hull', 'hull.break',
  // 機體的掛上與拿下（M6-core-hull）：紀錄的拍子一律記成 hull（data.mount 是掛上、data.end 是怎麼下來的），這兩個是同名的掛點
  'hull.mount', 'hull.end',
  'revive',
  // 叫來增援（run.callIn：排進後方，下一輪開頭才進場；進場那一拍是 reinforce，data.called 是 true）
  'call_in',
  // 功能自己的事件：angel（天使急救的小隊把倒下的人帶走）、tease（誘惑沒有橋或太遠）、trait（開戰時敵人特徵上身）
  'angel', 'tease', 'trait',
  // 內海的事件（dev/adr/0018 第一節；行動表在 features/netcombat）：shift 換同步檔位、jam 干擾（構裝停用）、break 破損（構裝槽失效）、
  // pin 釘住、tether 扣線（倒下也不能斷線）、jack_out 拔線離開、admin 管理行動、trace 追蹤度上升、located 被定位（倒數開始）
  'shift', 'jam', 'break', 'pin', 'tether', 'jack_out', 'admin', 'trace', 'located',
  // 內海全隊構裝都破損、沒有東西可以還手的一次提醒（features/netcombat/stalemate.ts；0lh-C、0ll-乙只提示不投降）
  'disarmed',
  // 媒體的事件：攝影臂收合、展開、夾上、收回（MEDIA 2.2；features/media/battle.ts，data.arm 是 fold／unfold／clamp／unclamp）
  'media',
  // 深海的地形：呼名、花粉、繫線（CYBERSPACE 8.6；features/deep/battle.ts）
  'deep.call', 'deep.pollen', 'deep.tether',
  // 開戰時留在場外（run.sitOut；dev/adr/0028 第一節）：data.unit 是那個人，功能可以加 why（例：deep.call）
  'absent',
] as const
export type BattleEvent = (typeof BATTLE_EVENTS)[number]
