// L6 功能 netrun 的資料：活動的名字、狀態的形狀、區的規則表（net_region）與探索的數字（netrun_rule）。
// 規格：CYBERSPACE 8.1 節（生成的規則、密度表、節點）、8.3 節（一般子網）；NETRUNNING 第 5 節（追蹤度）；dev/adr/0018 第六、七節與 N2、N5、N26。
//
// 一趟網內的行程（活動 face.net 與 netrun 共用同一份狀態 state.ext.netrun）：
//   - 整趟是一份地圖實例（trace 量表的鍵就是它），每一層是實例裡的一張圖（sheet）；往下一層是把人放到下一張圖的入口，追蹤度不歸零。
//   - 生成器吐出的節點圖、藏起來的東西、保證的路存在實例的 ext.net（不在版面裡），每一個遭遇節點放誰也在那裡。
// 這個功能不 import 別的功能：敵人只經由單位來源 enemy_pick、副本的事只從 setup 與 origin 來、甲板只問衍生數值 deck_grade。
// 第二張（M3-netrun-nodes）加了：檔案庫的表（net_region.archive_table）、陷阱的數字（net_region.trap）、六種目標、控制節點、人、陷阱、巡邏、後門鑰匙與憑證、
// 擦痕跡與破解、帶出去才算數；它們的狀態在地圖實例的 ext.net（traps、patrols、controls、keys、wiped、used、opened）與這一趟的 goal、loot。

import type { ActivityEndMerged, ActorId, Change, ContentEntry, DescField, GameState, GenResult, GridPoint, Origin, UnitRef } from '../../core'
import { clone, isRecord } from '../../core'

export const OWNER = 'netrun'
/** state.ext 的鍵：一趟網內的行程（沒有在進行是沒有這個鍵）。 */
export const EXT = 'netrun'
export const ACT_NET = 'netrun'
export const ACT_FACE = 'face.net'
export const REGION_KIND = 'net_region'
export const RULE_KIND = 'netrun_rule'
/** 自己去挖的子網（M3-netrun-dig）：設施類型（CYBERSPACE 8.3 節的表）與詞條 */
export const FACILITY_KIND = 'net_facility'
export const AFFIX_KIND = 'net_affix'
export const TRACE = 'trace'
/** 給玩家看的追蹤度：負的是比 0 還低的緩衝，寫成 0 與還有多少緩衝，不寫負數（v0.1.7 重驗 F25；數值規則不變） */
export const traceText = (v: number): string => (v < 0 ? `0（還有 ${-v} 點緩衝）` : String(v))
/** 固定子網（M6-net-maps）：內容種類 net_map；前面接的生成路線那幾層的圖 id 用這個開頭（固定的圖不能用） */
export const NET_MAP_KIND = 'net_map'
export const ROUTE_PREFIX = 'route_'
/** 網內的戰場（核心的 battle_mode）。 */
export const NET_MODE = 'net'

/** 網內的區的描述欄位（DATA 1.4 節；P2；M7-context-features）：建議／上限只在編輯器提醒。欄位表標 desc 的要和這裡一樣。 */
export const NET_REGION_DESC_FIELDS: readonly DescField[] = [{ id: 'look', name: '樣子', suggest: 120, max: 300 }]

/**
 * 有追蹤度的一趟（使用者 2026-12-03 裁決，M6-trace-scope）：只有委託的內海段（活動 face.net，origin.by 是 commission）與沉船帶（origin.by 是 wreck），
 * 或 setup 明寫 traced: true。其餘的 pressure: 'trace' 區（自己去挖的子網、非委託的固定子網）這一趟一律當成沒有追蹤度（等同 pressure: 'none'）。
 */
export const TRACED_ORIGINS: readonly string[] = ['commission', 'wreck']
/** 訊號死角在版面上的名字（放成休息點那一種格子，netrun 靠 ext.net.blind 認它；CYBERSPACE 8.1 節） */
export const BLIND_NAME = '訊號死角'

export type Rank = 'minion' | 'elite' | 'boss'
export const RANKS: readonly Rank[] = ['minion', 'elite', 'boss']
export type Range2 = [number, number]

// ---- 區的規則表 ----

/** 一層放什麼（CYBERSPACE 8.1 節的密度表）：每一項是 [最少, 最多]。patrol 這一張不放（下一張 M3-netrun-nodes 的巡邏是會動的東西，不是格子）。 */
export interface LayerCounts {
  foe: Range2
  patrol: Range2
  archive: Range2
  trap: Range2
  rest: Range2
  safe: Range2
  control: Range2
  person: Range2
}
export const COUNT_KEYS: readonly (keyof LayerCounts)[] = ['foe', 'patrol', 'archive', 'trap', 'rest', 'safe', 'control', 'person']

export type Pressure = 'trace' | 'sink' | 'none'
export const PRESSURES: readonly Pressure[] = ['trace', 'sink', 'none']

/** 沉溺區的數字（DATA 第 10 節「區的規則表」的 sink；數字暫定）。 */
export interface SinkRule {
  /** 進區時一次 */
  enter: number
  /** 每進一層加多少；從第 deep_from 層（從 1 數）起改加 layer_deep */
  layer: number
  layer_deep?: number
  deep_from?: number
  /** 探索回合每累計 every 個加 add（整趟累計；休息點的時間不算） */
  step?: { every: number; add: number }
  /** 每場戰鬥結束，在場與倒下的每個人加多少 */
  battle: number
  /** 這一區的戰鬥裡，沉溺增量的倍率（進位；回答 sink.before 的 mult） */
  pleasure_mult: number
  /** 單一來源對同一個人一次最多加多少（乘過倍率之後；回答 sink.before 的 cap，也夾這一區自己寫的每一項） */
  hit_cap: number
  /** 拔線：DC ＝ base ＋ 沉溺 ÷ div（捨去）、最高 cap；失敗沉溺 +fail、這一層不能再拔 */
  unplug: { base: number; div: number; cap: number; fail: number }
  /** 沉溺到 at 以上的人每層開始過 basic 的檢定（dc: 'grade' 照等級），失敗這一層他不能主動拔線 */
  lock?: { at: number; basic: string; dc: 'grade' | number }
}

/** 拔線表的一列（trace 區；W58）：追蹤度 ≤ max 的第一列。沒寫 dc 是照常（不用檢定）；blocked 是不能拔線；load、sink 是失敗的代價（每個失敗的人）。 */
export interface UnplugRow {
  max: number
  dc?: number
  load?: number
  sink?: number
  blocked?: true
}

export interface NetRegion {
  id: string
  name: string
  /** 地圖的種類（NET_MAP_KINDS：subnet、maze、wreck、deep） */
  map_kind: string
  size: [number, number]
  /** 挖幾步（決定節點的多寡） */
  carve: Range2
  /** 視野的半徑（N26：子網 2 格） */
  sight: number
  /** 鏈路裡單向的、走過就斷的比例（0～1；生成器放得下幾個還看圖）、挖完之後最多再打通幾處讓路成環（0～6）。沒寫就是沒有單向、沒有會斷的 */
  oneway?: number
  fragile?: number
  loops?: number
  /** 壓力條：trace 是追蹤度，sink 是沉溺（每個人自己一條；M6-netrun-sink），none 沒有 */
  pressure: Pressure
  /** 只有 trace 區可以寫（預設 true）：false 時追蹤度照漲，但 30、60、90 的門檻不發增援、不發 pressure 觸發點、不定位（沉船帶） */
  pursuit?: boolean
  /** pressure 是 sink 才要有：沉溺的各項數字（DATA 第 10 節的表） */
  sink?: SinkRule
  /** trace 區的拔線表（沉船帶；W58）：照追蹤度找第一列 */
  unplug_trace?: UnplugRow[]
  /** true：這一區開的戰鬥帶場地效果 safe（倒下不加沉溺；迷宮館的熔斷保護） */
  safe?: boolean
  /** 每一層放幾個機關（net_puzzle；迷宮館的謎題，走不上去、解開才變地板）。沒寫是沒有 */
  puzzle?: Range2
  /** 這一區的主人自己處理的標記（例：迷宮館處理 a 寶箱與 m 機關）：這個功能不列它們的用途，也不替它們做事 */
  handled?: string[]
  /** 遭遇的遮蔽：COVER_LAYOUTS 的名字，或八格逐格寫 */
  cover: string | { ally: number[]; foe: number[] }
  /** DC 照等級（I～V） */
  dc: number[]
  layer: LayerCounts
  /** 委託的階段用的那一組（蓋掉 layer） */
  commission?: LayerCounts
  /** 檔案庫的表（CYBERSPACE 8.3 節「檔案庫」d6）：每個檔案庫擲一次（照權重）；give 是一串效果（內建來源），數字可以寫照等級的五個值。沒有表的區開了是空的 */
  archive_table?: ArchiveRow[]
  /** 陷阱的數字（8.1 節：警報節點追蹤度 +10；迴圈碎片感載 +8，I 級的數字，照等級乘） */
  trap?: { alarm: number; loop_load: number }
  /** 這一區的詞條表（net_affix 的 id；自己去挖時擲一次）。沒寫是 net_affix 裡 region 等於這一區的那幾條 */
  affixes?: string[]
  /** 各家企業的脾氣裡寫得出來的（照勢力 id；效果只收詞條的封閉的鍵）：自己去挖那家企業的子網時一律套用 */
  temper?: Record<string, AffixFx>
}

/**
 * 詞條的效果（內容種類 net_affix 的 fx；只收這些封閉的鍵，AI 與資料都寫不出別的）。
 * 數字的加減都是「每一層」：foe_plus 每層多幾場遭遇、patrol_plus 每層多幾隊巡邏、archive_plus／archive_minus 每層檔案庫加減、trap_minus 每層陷阱少幾個。
 * 同時有好幾條時：數字相加、旗標有一條就算、oneway 取最高。
 */
export interface AffixFx {
  foe_plus?: number
  foe_minus?: number
  patrol_plus?: number
  no_patrol?: true
  archive_plus?: number
  archive_minus?: number
  trap_minus?: number
  /** 陷阱一開始就看得到（不必擲察覺） */
  trap_marked?: true
  /** 層數 +1（多的那一層在最後一層之前；最後一層的檔案庫多擲一次） */
  layer_plus?: number
  /** 單向的鏈路的比例（0～1） */
  oneway?: number
  /** 閘門的 DC 加減 */
  gate_dc?: number
  /** 追蹤度的起始加減 */
  trace_start?: number
  /** 每一層多幾隻白蕾絲 */
  white_plus?: number
  /** 蕾絲全是粉的 */
  all_pink?: true
  /** 介面的檢定加減（訊號不穩 −1） */
  check_mod?: number
  /** 第一場遭遇我方佔先機 */
  first_ambush?: true
  /** 一場遭遇的敵人等級 +1，那一場後面的檔案庫多擲一次 */
  hot_spot?: true
}
export const AFFIX_NUMBER_KEYS = ['foe_plus', 'foe_minus', 'patrol_plus', 'archive_plus', 'archive_minus', 'trap_minus', 'layer_plus', 'white_plus'] as const
export const AFFIX_SIGNED_KEYS = ['gate_dc', 'trace_start', 'check_mod'] as const
export const AFFIX_FLAG_KEYS = ['no_patrol', 'trap_marked', 'all_pink', 'first_ambush', 'hot_spot'] as const
export const AFFIX_KEYS: readonly string[] = [...AFFIX_NUMBER_KEYS, ...AFFIX_SIGNED_KEYS, ...AFFIX_FLAG_KEYS, 'oneway']

/** 設施類型（CYBERSPACE 8.3 節「設施類型」的表）：層的名字、隔離區從幾級起可能有、每一層放幾個控制節點。內容種類 net_facility。 */
export interface NetFacility extends ContentEntry {
  id: string
  name: string
  layers: string[]
  airgap_at?: number
  controls: number
}

export interface NetAffix extends ContentEntry {
  id: string
  name: string
  region?: string
  fx: AffixFx
}

export interface ArchiveRow {
  weight: number
  name: string
  give: Array<Record<string, unknown>>
}

export const DEFAULT_TRAP = { alarm: 10, loop_load: 8 }

/** 內建的一般子網（CYBERSPACE 8.1 節「每一層的密度」一般子網那一列；委託的階段照 N2：只有階段寫的那一場，加一隊可以躲的巡邏與一兩個陷阱）。 */
export const DEFAULT_REGIONS: Record<string, NetRegion> = {
  subnet: {
    id: 'subnet', name: '一般子網', map_kind: 'subnet', size: [11, 9], carve: [30, 40], sight: 2, pressure: 'trace', cover: 'medium', dc: [10, 13, 16, 19, 22],
    layer: { foe: [2, 3], patrol: [1, 1], archive: [1, 2], trap: [1, 2], rest: [1, 1], safe: [0, 0], control: [0, 0], person: [0, 0] },
    commission: { foe: [1, 1], patrol: [1, 1], archive: [0, 0], trap: [1, 2], rest: [1, 1], safe: [0, 0], control: [0, 0], person: [0, 0] },
  },
}

// ---- 探索的數字（規則表 netrun_rule） ----

export interface NetrunRules {
  /** 每個探索回合感載消退的基礎量（預設 0；使用者 2026-11-24：內海裡感載不自然消退）。實際的消退 = decay ＋ 衍生數值 net_load_decay（甲板的散熱、技能、構裝、藥、狀態），不再加 mod(意志) */
  decay: number
  /** 追蹤度的三個門檻（NETRUNNING 第 5 節；戰鬥那一份在 netcombat_rule，兩邊一樣） */
  t1: number
  t2: number
  t3: number
  /** 被定位之後倒數幾個探索回合（N15） */
  locate_rounds: number
  /** 追蹤度到 t1 之後閘門的 DC 加幾 */
  gate_t1_dc: number
  /** 贏了之後被釘住的隊友自動拆釘子多算幾個探索回合（N22） */
  unpinned_rounds: number
  /** 潛行繞過用的基本功（全隊各擲，取合計最高的那一項） */
  sneak_skills: string[]
  /** 遭遇的組合（位階；ENEMIES 第 13 節的點數：一般 4 點、層主 6 點、最後一場的首領戰 8 點）：plain 一般、guard 閘門前的層主、boss 最後一層的閘門守衛、boss_1 自己去的 I 級那一趟最後一層（委託的階段照 boss） */
  encounter: { plain: Rank[]; guard: Rank[]; boss: Rank[]; boss_1: Rank[] }
  // ---- 第二張：節點 ----
  /** 下載與放東西沒寫 turns 時要做幾次「繼續」（8.1 節：2～4 個回合；放東西 2 個） */
  download_turns: number
  plant_turns: number
  /** 下載每回合追蹤度 +幾（放東西不加） */
  download_trace: number
  /** 管理行動（破解、接管、擦痕跡、對人快駭）每做一次追蹤度 +幾；檢定失敗再 +幾（CYBERSPACE 6.6 節、N23）；交涉與找人的檢定失敗也照失敗的數字 */
  admin_trace: number
  fail_trace: number
  /** 擦痕跡降多少 */
  wipe: number
  /** 巡邏：隊伍每過幾個探索回合走一個節點、路線幾個節點（最少、最多）、一隊的組合（位階；隨機挑一種）、追蹤度到 t1 時每層多幾隊 */
  patrol_every: number
  patrol_route: Range2
  patrol: Rank[][]
  patrol_t1: number
  /** 帶出去才算數：擲 d6，這個數字以下丟掉（1～3） */
  lose_max: number
  /** 戰鬥的等級倍率（BALANCE 2.1 節：×1、1.22、1.49、1.82、2.22）；陷阱的感載照它乘 */
  load_mult: number[]
  /** 主控屬於哪一路數（actor.ext.paths 的 path；階數就是管理行動的次數與檢定的加值） */
  master_path: string
  /** 各種檢定看哪幾項基本功（取加值最高的那一項） */
  talk_skills: string[]
  admin_skills: string[]
  hack_skills: string[]
  // ---- 第三張：自己去挖的子網（M3-netrun-dig） ----
  /** 自己的那一趟每個探索回合算幾分鐘（N35；委託的階段不算） */
  round_minutes: number
  /** 離開之後子網留幾天（過了就清掉，下次重新生成） */
  keep_days: number
  /** 再進去：追蹤度從上次離開時的幾分之幾起算（0.5 是一半，向下取整；和敵對值分段的起始值取高的） */
  revisit_trace: number
  /** 被定位過的子網，保留期間每一場遭遇多幾個雜兵 */
  located_foe_plus: number
  /** 離開時每多少追蹤度那家的敵對值 +1（進位）、最多加幾；被定位另外加幾 */
  leave_hostility: number
  leave_hostility_max: number
  located_hostility: number
  /** 被定位之後每個後門被清掉的機會（0～1；骰面由種子、層與第幾次進去固定） */
  backdoor_clear: number
  /** 自己去挖的每一層檔案庫多幾個（沒有委託的目標：8.3 節「每一層的檔案庫多一個」） */
  dig_archive_plus: number
  // ---- 訊號死角（M6-trace-scope；CYBERSPACE 8.1 節）：只有有追蹤度的一趟才生成 ----
  /** 每一層生成一個訊號死角的機會（0～1；骰面由種子、層固定，不碰生成器的亂數） */
  blind_spot_chance: number
  /** 停在訊號死角上一個探索回合（動作「躲一下」）追蹤度減多少 */
  blind_spot_trace: number
  /** 被定位（倒數中）時用，倒數另外延後幾個探索回合 */
  blind_spot_delay: number
}

export const DEFAULT_RULES: NetrunRules = {
  decay: 0, t1: 30, t2: 60, t3: 90, locate_rounds: 3, gate_t1_dc: 2, unpinned_rounds: 1, sneak_skills: ['stealth'],
  encounter: { plain: ['minion', 'minion', 'minion', 'minion'], guard: ['elite', 'elite', 'minion'], boss: ['boss', 'minion', 'minion', 'minion'], boss_1: ['elite', 'elite', 'minion', 'minion'] },
  download_turns: 3, plant_turns: 2, download_trace: 2, admin_trace: 1, fail_trace: 5, wipe: 5,
  patrol_every: 3, patrol_route: [3, 5], patrol: [['elite'], ['minion', 'minion']], patrol_t1: 1,
  lose_max: 3, load_mult: [1, 1.22, 1.49, 1.82, 2.22], master_path: 'netrunner', talk_skills: ['negotiate'], admin_skills: ['interface'], hack_skills: ['interface'],
  round_minutes: 5, keep_days: 7, revisit_trace: 0.5, located_foe_plus: 1, leave_hostility: 20, leave_hostility_max: 5, located_hostility: 5, backdoor_clear: 0.5, dig_archive_plus: 1,
  blind_spot_chance: 0.34, blind_spot_trace: 10, blind_spot_delay: 1,
}

// ---- 設定與狀態 ----

/** 連動給這一段的效果（M3-commission-net 算好給；dev/adr/0018 第九節）。 */
export interface Fx {
  half?: boolean
  minus?: number
  skip?: boolean
  trace_start?: number
  trace_half?: boolean
  /** 詞條：這一段追蹤度每次上升加減（M7-engine-followups-5 GP10；先減半再加減，最少 0） */
  trace_rise?: number
  lace_down?: boolean
  gate_open?: boolean
  near_core?: boolean
  /** 這一段生效的連動的名字（委託給的；只用來在進場那一句寫「連動生效：……」，不影響規則；0ll-D） */
  from?: string[]
}

export type RunKind = typeof ACT_NET | typeof ACT_FACE

/** 目標的種類（CYBERSPACE 8.1 節「把固定目標放進生成的地圖」的表）。pass（通過這一層的閘門；委託的階段預設）與 clear（走完最後一層；自己去的那一趟預設）不放節點。 */
export const OBJECTIVE_KINDS = ['download', 'seize', 'find', 'defeat', 'plant', 'extract'] as const
export type ObjectiveKind = (typeof OBJECTIVE_KINDS)[number]

/**
 * 這一趟的目標。除了 pass 與 clear，六種都在生成時放進一個節點，位置記在 at（圖的 id、標記的 id、格子）。
 * turns 是下載與放東西要做幾次「繼續」（沒寫照規則表）；progress 是做了幾次（離開那一格歸零）；foe 是打倒要指定的敵人（enemy 的 id）；
 * item 是帶出來要的東西（物品的 id；沒有這個物品就只記在 loot）；node 是接管對到現實的哪個控制節點；got 是帶出來已經拿到了；done 是完成了。
 */
export interface Goal {
  kind: string
  done?: boolean
  turns?: number
  progress?: number
  foe?: string
  item?: string
  node?: string
  got?: boolean
  layer?: string
  at?: { sheet: string; id: string; pos: [number, number] }
  [field: string]: unknown
}

/** 這一趟拿到的東西的一件（帶出去才算數：倒下與被定位時每一件擲一次 d6）。goal 是目標的那一件（帶出來：倒下一定丟）。 */
export interface LootEntry {
  kind: 'item' | 'cred' | 'cash'
  /** 物品的 id（kind 是 item 時） */
  id?: string
  qty: number
  name: string
  goal?: true
  /** 從哪個節點來（圖的 id／標記的 id） */
  from?: string
}

export interface NetRun {
  id: string
  kind: RunKind
  /** 當初是誰發起的（交回 activity.end 時原樣帶回去） */
  origin: Origin
  /** 區的 id（整筆區是別的功能自己帶來的時候是它自己給的 id） */
  region: string
  grade: number
  faction?: string
  /** 固定子網（M6-net-maps）：這一趟開的是哪一個 net_map；沒寫是生成的 */
  fixed?: string
  /** 這一趟的地圖實例（追蹤度的鍵） */
  map: string
  /**
   * 事件從街上開進固定子網（move { net }）時，出發的那一格（B074；dev/adr/0022 F7）：走完（收掉這一趟）回到這一格。
   * 沒有（自己潛進去、委託的內海段、本來就在網內）是沒有這個欄位。
   */
  from?: { map: string; sheet: string; x: number; y: number }
  /** 每一層的圖的 id，由淺到深 */
  layers: string[]
  /** 現在在第幾層（從 0 起算） */
  layer: number
  /** 探索回合數 */
  round: number
  goal: Goal
  /** 開始時的設定（整份留著：區是整筆給的、fx、where、stealth 之後都要讀） */
  setup: Record<string, unknown>
  /** 這一趟拿到的東西（檔案庫與目標；帶出去才算數） */
  loot: LootEntry[]
  /** 追蹤度最高到過多少 */
  peak: number
  /** 被定位之後還剩幾個探索回合；沒有被定位是沒有這個欄位 */
  located?: number
  /** 已經發過 enter_floor 觸發點的圖（自己的那一趟進每一層的第一步發一次） */
  entered: string[]
  /** setup.stealth 的第一次自動成功用掉了 */
  stealth_used?: boolean
  /** 寂靜（first_ambush）：第一場遭遇的先機已經用掉了 */
  ambush_used?: true
  /** 沉溺區（pressure: sink）的這一趟的帳：沒有是沒有這個欄位 */
  sink?: SinkRun
  /** 戰鬥裡全員拔線：這一趟要結束了（戰鬥的結算套用之後由 report.after 接著收尾）。retreat 是委託副本（N13）、left 是自己去的那一趟 */
  over?: 'retreat' | 'left' | 'defeat'
  /**
   * 事件要這一趟做的事（效果 net_logout／net_descend；M6-data-seams 第 4 項，asked.ts）：那一份報告套用之後由 report.after 接著做——
   * logout 照拔線的規則登出（要檢定的照擲，被擋的不登出）、descend 往下一層（不用站在閘門上，其餘照往下一層）。做了（或做不成）就拿掉。
   */
  asked?: 'logout' | 'descend'
}

/**
 * 沉溺區這一趟的帳（NetRun.sink）：steps 是累計的探索回合（休息點的不算）；locked 是每一層開始時沒撐住（lock 檢定失敗）的人，這一層不能主動拔線；
 * failed 是拔線失敗過的層（這一層不能再拔）。
 */
export interface SinkRun {
  steps: number
  locked: Record<string, string[]>
  failed: string[]
}

export interface FoeNode {
  foes: UnitRef[]
  faction?: string
  /** 守著這一層的閘門的那一場 */
  gate?: true
  /** 處理過了（打贏、繞過） */
  done?: true
}

/** 看不到的陷阱（N8；生成器放的 hidden）：found 是察覺了（那一格改成看得到的 net_alarm 或 net_loop）、checked 是察覺的檢定擲過了、used 是踩過了（失效）。 */
export interface TrapState {
  kind: 'net_alarm' | 'net_loop'
  at: [number, number]
  found?: true
  checked?: true
  used?: true
}

/** 一隊巡邏（會動的遭遇；CYBERSPACE 8.1 節）：route 是節點圖上的節點 id（來回走）、at 是現在在哪個節點、step 是走了幾步（路線的位置由它導出）。calm 是剛擦身而過、離開之前不再擲。 */
export interface Patrol {
  id: string
  sheet: string
  route: string[]
  foes: UnitRef[]
  faction?: string
  at: string
  step: number
  calm?: true
  /** 打贏了、沒有了（留著紀錄，編號不重複） */
  gone?: true
}

/** 控制節點：node 是對到現實的哪個控制節點（副本的 cn_ 開頭），taken 是接管了。 */
export interface ControlState {
  node?: string
  name?: string
  taken?: true
}

/** 地圖實例的 ext.net（這個功能寫）。圖、藏起來的東西與遭遇各自照圖（sheet）的 id 分開：一份實例有好幾層。 */
export interface NetExt {
  region: string
  grade: number
  faction?: string
  /** 這張地圖的 DC（照等級；N10） */
  dc: number
  graph: Record<string, GenResult['graph']>
  hidden: Record<string, GenResult['hidden']>
  safe_path: Record<string, Array<[number, number]>>
  /** 每一個遭遇節點放誰：圖的 id → 標記 id → 那一場 */
  foes: Record<string, Record<string, FoeNode>>
  /** 休息過的圖 */
  rested: string[]
  t30?: true
  t60?: true
  /** 追蹤度到過 90（只為了 trace 觸發點只發一次；沉船帶沒有定位，不能用 located 判斷） */
  t90?: true
  /** 追蹤度到 30 時多放的巡邏已經放過了（再進去又跨過 30 不再放） */
  t30_patrols?: true
  /** 看不到的陷阱：圖的 id → 每一個 */
  traps: Record<string, TrapState[]>
  /** 巡邏（每一隊記自己在哪一層） */
  patrols: Patrol[]
  /** 控制節點：圖的 id → 標記 id */
  controls: Record<string, Record<string, ControlState>>
  /** 拿到的憑證（交涉或快駭人拿到的；過閘門用掉一張） */
  keys: string[]
  /** 擦痕跡做了幾次：圖的 id → 次數（每一層最多主控的階數次） */
  wiped: Record<string, number>
  /** 處理過的檔案庫與人：圖的 id → 標記 id */
  used: Record<string, string[]>
  /** 閘門已經開了的圖（破解、憑證、後門鑰匙；守著它的遭遇還在） */
  opened: string[]
  /** 訊號死角（M6-trace-scope）：圖的 id → 那一層的訊號死角的標記 id（版面上是休息點那一種格子）。用過的記在 used。沒有追蹤度的一趟沒有這一項 */
  blind?: Record<string, string[]>
  /** 留下的後門：圖的 id（下次可以直接從那一層進來，追蹤度從 0 起算）。只有自己去挖的子網有 */
  backdoors: string[]
  /** 自己去挖的子網記的東西（沒有是委託或迷宮館那種一次用完的） */
  dig?: DigInfo
  /** 上次離開的時候：at 是總分鐘、trace 是離開時的追蹤度、located 是被定位了。人在裡面時沒有這一項 */
  left?: { at: number; trace: number; located?: true }
}

/**
 * 自己去挖的子網（地圖實例 ext.net.dig）：七天內再進去用同一份。
 * site 是鍵；facility 是設施類型的 id；names 是每一層的名字（含詞條多出來的）；affixes 是這座子網擲到的詞條、fx 是合起來的效果（執行時讀）；
 * setup 是生成時的設定（再進去照它重開一趟）；visits 是進去過幾次；rolls 是檔案庫多擲幾次（圖的 id → 標記 id → 次數）；
 * located_plus 是被定位之後多放的雜兵已經放過了。
 */
export interface DigInfo {
  site: string
  facility: string
  names: string[]
  affixes: string[]
  fx: AffixFx
  setup: Record<string, unknown>
  visits: number
  rolls: Record<string, Record<string, number>>
  located_plus?: true
}

// ---- 讀寫 ----

/** 現在進行中的一趟（沒有是 null）。 */
export function readRun(state: GameState): NetRun | null {
  const v = state.ext[EXT]
  return isRecord(v) && typeof v.id === 'string' && typeof v.map === 'string' ? (v as unknown as NetRun) : null
}

/** 把這一趟整份換掉（null 是清掉）。 */
export const runChange = (run: NetRun | null): Change => ({ op: 'ext', key: EXT, value: run ? clone(run) : null })

/** 地圖實例的 ext.net（不是這個功能開的地圖是 null）。 */
export function netExt(state: GameState, map: string): NetExt | null {
  const v = state.maps.instances[map]?.ext?.net
  if (!isRecord(v) || !isRecord(v.graph) || !isRecord(v.foes)) return null
  // 第二張才有的欄位：舊的存檔沒有就補空的（拷貝，不動存檔裡的）
  return { traps: {}, patrols: [], controls: {}, keys: [], wiped: {}, used: {}, opened: [], backdoors: [], ...v } as unknown as NetExt
}

/** 這個遭遇節點就是這一趟還沒達成的「打倒」目標：不能繞過，破解脫身也不清掉（清掉了目標就再也做不到）。 */
export const isDefeatTarget = (run: Pick<NetRun, 'goal'>, sheetId: string, id: string): boolean =>
  run.goal.kind === 'defeat' && run.goal.done !== true && run.goal.at?.sheet === sheetId && run.goal.at.id === id

/** 換掉實例的 ext.net（其餘的鍵不動）。 */
export function netExtChange(state: GameState, map: string, net: NetExt): Change {
  return { op: 'map.ext', map, value: { ...clone(state.maps.instances[map]?.ext ?? {}), net: clone(net) } }
}

/** 一張圖上這一格是不是節點（節點圖上的格子：有標記的、入口、沒標記的路口與死路、藏起來的東西佔的）。 */
export function nodeAt(net: NetExt, sheet: string, p: GridPoint | [number, number]): GenResult['graph']['nodes'][number] | undefined {
  const [x, y] = Array.isArray(p) ? p : [p.x, p.y]
  return net.graph[sheet]?.nodes.find((n) => n.at[0] === x && n.at[1] === y)
}

// ---- 小工具 ----

export const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0
export const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v)
const isRange = (v: unknown, lo: number, hi: number): v is Range2 => Array.isArray(v) && v.length === 2 && isInt(v[0]) && isInt(v[1]) && v[0] >= lo && v[1] >= v[0] && v[1] <= hi

const ROMAN: Record<string, number> = { I: 1, II: 2, III: 3, IV: 4, V: 5 }
/** 等級（1～5）：寫數字或羅馬數字都收；壞掉的是 undefined。 */
export function gradeOf(v: unknown): number | undefined {
  if (typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= 5) return v
  if (typeof v === 'string' && Object.hasOwn(ROMAN, v)) return ROMAN[v]
  return undefined
}

/** 位階降一級（蕾絲降一級：首領變精英、精英變雜兵）。 */
export const rankDown = (r: Rank): Rank => (r === 'boss' ? 'elite' : 'minion')

/** 套上連動之後的遭遇：先少一半（進位留下），再少幾個；有遭遇的至少留一個（和現實面同一個算法）；蕾絲降一級。 */
export function encounterAfter(ranks: readonly Rank[], fx: Pick<Fx, 'half' | 'minus' | 'lace_down'>): Rank[] {
  if (ranks.length === 0) return []
  let n = ranks.length
  if (fx.half) n = Math.ceil(n / 2)
  n = Math.max(1, n - Math.max(0, Math.floor(fx.minus ?? 0)))
  const out = ranks.slice(0, n)
  return fx.lace_down ? out.map(rankDown) : out
}

// ---- 規則表的檢查 ----

const COVER_NAMES = ['dense', 'medium', 'sparse', 'one_sided']

export function countsProblems(v: unknown, at: string): string[] {
  if (!isRecord(v)) return [`${at} 要是一個物件（${COUNT_KEYS.join('、')} 各是 [最少, 最多]）`]
  const p: string[] = []
  for (const key of Object.keys(v)) if (!(COUNT_KEYS as readonly string[]).includes(key)) p.push(`${at}.${key} 不是這一層會放的東西（${COUNT_KEYS.join('、')}）`)
  for (const key of COUNT_KEYS) if (v[key] !== undefined && !isRange(v[key], 0, 20)) p.push(`${at}.${key} 要是 [最少, 最多]，0～20 的整數`)
  return p
}

/** 一筆區的格式檢查（內容種類 net_region）。 */
export function regionProblems(e: Record<string, unknown>): string[] {
  const p: string[] = []
  if (!isText(e.name)) p.push('要有 name')
  if (!isText(e.map_kind)) p.push('map_kind 要是地圖的種類（subnet、maze、wreck、deep）')
  if (!(Array.isArray(e.size) && e.size.length === 2 && e.size.every((n) => isInt(n) && n >= 5 && n <= 41))) p.push('size 要是 [寬, 高]，各 5～41 的整數')
  if (!isRange(e.carve, 1, 500)) p.push('carve 要是 [最少, 最多]，1～500 的整數')
  if (e.sight !== undefined && !(isInt(e.sight) && e.sight >= 1 && e.sight <= 9)) p.push('sight 要是 1～9 的整數')
  for (const f of ['oneway', 'fragile'] as const) if (e[f] !== undefined && !(typeof e[f] === 'number' && e[f] >= 0 && e[f] <= 1)) p.push(`${f} 要是 0～1 的數字`)
  if (e.loops !== undefined && !(isInt(e.loops) && e.loops >= 0 && e.loops <= 6)) p.push('loops 要是 0～6 的整數')
  if (!(PRESSURES as readonly unknown[]).includes(e.pressure)) p.push("pressure 只能是 'trace'、'sink' 或 'none'")
  p.push(...pressureProblems(e))
  if (e.safe !== undefined && typeof e.safe !== 'boolean') p.push('safe 要是布林值')
  if (e.puzzle !== undefined && !isRange(e.puzzle, 0, 20)) p.push('puzzle 要是 [最少, 最多]，0～20 的整數')
  if (e.handled !== undefined && !(Array.isArray(e.handled) && e.handled.every((m) => typeof m === 'string' && m.length === 1))) p.push('handled 要是標記（一個字元）的陣列')
  if (e.cover !== undefined) {
    const c = e.cover
    const okName = typeof c === 'string' && COVER_NAMES.includes(c)
    const okRows = isRecord(c) && ['ally', 'foe'].every((s) => Array.isArray(c[s]) && (c[s] as unknown[]).length === 4 && (c[s] as unknown[]).every((n) => isInt(n) && n >= 0 && n <= 2))
    if (!okName && !okRows) p.push(`cover 要是 ${COVER_NAMES.join('、')} 之一，或 { ally, foe } 各四格（0～2）`)
  }
  if (!(Array.isArray(e.dc) && e.dc.length === 5 && e.dc.every((n) => isInt(n) && n >= 0 && n <= 60))) p.push('dc 要是五個整數（I～V 級各一）')
  p.push(...countsProblems(e.layer, 'layer'))
  if (e.commission !== undefined) p.push(...countsProblems(e.commission, 'commission'))
  if (e.archive_table !== undefined) {
    if (!Array.isArray(e.archive_table)) p.push('archive_table 要是一串列：{ weight, name, give }')
    else {
      e.archive_table.forEach((row, i) => {
        const at = `archive_table[${i}]`
        if (!isRecord(row)) p.push(`${at} 要是 { weight, name, give }`)
        else {
          if (!(typeof row.weight === 'number' && Number.isFinite(row.weight) && row.weight > 0)) p.push(`${at}.weight 要是大於 0 的數字`)
          if (!isText(row.name)) p.push(`${at}.name 要有名字`)
          if (!(Array.isArray(row.give) && row.give.every(isRecord))) p.push(`${at}.give 要是一串效果（每一筆是一個物件）`)
        }
      })
    }
  }
  if (e.affixes !== undefined && !(Array.isArray(e.affixes) && e.affixes.length <= 40 && e.affixes.every(isText))) p.push('affixes 要是詞條（net_affix）的 id 的陣列')
  if (e.temper !== undefined) {
    if (!isRecord(e.temper)) p.push('temper 要是 { 勢力的 id: 詞條的效果 }')
    else for (const [faction, fx] of Object.entries(e.temper)) p.push(...affixFxProblems(fx).map((m) => `temper.${faction}.${m}`))
  }
  if (e.trap !== undefined) {
    const t = e.trap
    if (!isRecord(t)) p.push('trap 要是 { alarm, loop_load }')
    else {
      for (const key of Object.keys(t)) if (key !== 'alarm' && key !== 'loop_load') p.push(`trap.${key} 不認得（alarm、loop_load）`)
      for (const key of ['alarm', 'loop_load'] as const) if (t[key] !== undefined && !(isInt(t[key]) && t[key] >= 0 && t[key] <= 100)) p.push(`trap.${key} 要是 0～100 的整數`)
    }
  }
  return p
}

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const intIn = (v: unknown, lo: number, hi: number): boolean => isInt(v) && v >= lo && v <= hi

/** 壓力欄位（pursuit、sink、unplug_trace）的格式檢查：寫在哪一種區、每個數字的範圍。 */
function pressureProblems(e: Record<string, unknown>): string[] {
  const p: string[] = []
  if (e.pursuit !== undefined) {
    if (typeof e.pursuit !== 'boolean') p.push('pursuit 要是布林值')
    else if (e.pressure !== 'trace') p.push("pursuit 只有 pressure 是 'trace' 的區可以寫")
  }
  if (e.pressure === 'sink' && e.sink === undefined) p.push("pressure 是 'sink' 的區要寫 sink（沉溺的各項數字）")
  if (e.sink !== undefined) {
    if (e.pressure !== 'sink') p.push("sink 只有 pressure 是 'sink' 的區可以寫")
    else p.push(...sinkRuleProblems(e.sink))
  }
  if (e.unplug_trace !== undefined) {
    if (e.pressure !== 'trace') p.push("unplug_trace 只有 pressure 是 'trace' 的區可以寫")
    else p.push(...unplugTraceProblems(e.unplug_trace))
  }
  return p
}

/** sink 的格式檢查（每一項 DATA 第 10 節）。 */
export function sinkRuleProblems(v: unknown): string[] {
  if (!isRecord(v)) return ['sink 要是 { enter, layer, battle, pleasure_mult, hit_cap, unplug, ... }']
  const p: string[] = []
  const known = ['enter', 'layer', 'layer_deep', 'deep_from', 'step', 'battle', 'pleasure_mult', 'hit_cap', 'unplug', 'lock']
  for (const key of Object.keys(v)) if (!known.includes(key)) p.push(`sink.${key} 不認得（${known.join('、')}）`)
  for (const key of ['enter', 'layer', 'battle'] as const) if (!intIn(v[key], 0, 50)) p.push(`sink.${key} 要是 0～50 的整數`)
  if (v.layer_deep !== undefined && !intIn(v.layer_deep, 0, 50)) p.push('sink.layer_deep 要是 0～50 的整數')
  if (v.deep_from !== undefined && !intIn(v.deep_from, 1, 9)) p.push('sink.deep_from 要是 1～9 的整數（從第幾層起）')
  if ((v.layer_deep === undefined) !== (v.deep_from === undefined)) p.push('sink.layer_deep 與 deep_from 要一起寫')
  if (v.step !== undefined) {
    const s = v.step
    if (!isRecord(s) || !intIn(s.every, 1, 50) || !intIn(s.add, 1, 50)) p.push('sink.step 要是 { every: 1～50, add: 1～50 }')
  }
  if (!(isNum(v.pleasure_mult) && v.pleasure_mult > 0 && v.pleasure_mult <= 10)) p.push('sink.pleasure_mult 要是大於 0、最多 10 的數字')
  if (!intIn(v.hit_cap, 1, 100)) p.push('sink.hit_cap 要是 1～100 的整數')
  const u = v.unplug
  if (!isRecord(u)) p.push('sink.unplug 要是 { base, div, cap, fail }')
  else {
    if (!intIn(u.base, 0, 60)) p.push('sink.unplug.base 要是 0～60 的整數')
    if (!intIn(u.div, 1, 100)) p.push('sink.unplug.div 要是 1～100 的整數')
    if (!intIn(u.cap, 1, 60)) p.push('sink.unplug.cap 要是 1～60 的整數')
    if (!intIn(u.fail, 0, 20)) p.push('sink.unplug.fail 要是 0～20 的整數')
  }
  if (v.lock !== undefined) {
    const l = v.lock
    if (!isRecord(l)) p.push('sink.lock 要是 { at, basic, dc }')
    else {
      if (!intIn(l.at, 1, 500)) p.push('sink.lock.at 要是 1～500 的整數')
      if (!isText(l.basic)) p.push('sink.lock.basic 要是基本功的 id')
      if (!(l.dc === 'grade' || intIn(l.dc, 0, 60))) p.push("sink.lock.dc 要是 'grade'（照等級）或 0～60 的整數")
    }
  }
  return p
}

/** 拔線表的格式檢查：一串列、max 由小到大。 */
export function unplugTraceProblems(v: unknown): string[] {
  if (!(Array.isArray(v) && v.length >= 1 && v.length <= 12)) return ['unplug_trace 要是一到十二列：{ max, dc?, load?, sink?, blocked? }']
  const p: string[] = []
  let last = -Infinity
  v.forEach((row, i) => {
    const at = `unplug_trace[${i}]`
    if (!isRecord(row)) return void p.push(`${at} 要是 { max, dc?, load?, sink?, blocked? }`)
    for (const key of Object.keys(row)) if (!['max', 'dc', 'load', 'sink', 'blocked'].includes(key)) p.push(`${at}.${key} 不認得（max、dc、load、sink、blocked）`)
    const max = row.max
    if (!(isInt(max) && max >= -30 && max <= 100)) p.push(`${at}.max 要是 −30～100 的整數（追蹤度）`)
    else if (max <= last) p.push(`${at}.max 要比上一列大（由小到大）`)
    else last = max
    if (row.dc !== undefined && !intIn(row.dc, 0, 60)) p.push(`${at}.dc 要是 0～60 的整數`)
    if (row.load !== undefined && !intIn(row.load, 0, 100)) p.push(`${at}.load 要是 0～100 的整數`)
    if (row.sink !== undefined && !intIn(row.sink, 0, 20)) p.push(`${at}.sink 要是 0～20 的整數`)
    if (row.blocked !== undefined && row.blocked !== true) p.push(`${at}.blocked 要是 true`)
  })
  return p
}

type NumericRule = 'decay' | 't1' | 't2' | 't3' | 'locate_rounds' | 'gate_t1_dc' | 'unpinned_rounds' | 'download_turns' | 'plant_turns' | 'download_trace' | 'admin_trace' | 'fail_trace' | 'wipe'
  | 'patrol_every' | 'patrol_t1' | 'lose_max' | 'round_minutes' | 'keep_days' | 'located_foe_plus' | 'leave_hostility' | 'leave_hostility_max' | 'located_hostility' | 'dig_archive_plus'
  | 'blind_spot_trace' | 'blind_spot_delay'
export const RATIO_RULES = ['revisit_trace', 'backdoor_clear', 'blind_spot_chance'] as const
export const NUMERIC_RULES: Array<[NumericRule, number, number]> = [
  ['decay', 0, 20], ['t1', 1, 100], ['t2', 1, 100], ['t3', 1, 100], ['locate_rounds', 1, 20], ['gate_t1_dc', 0, 10], ['unpinned_rounds', 0, 5],
  ['download_turns', 1, 10], ['plant_turns', 1, 10], ['download_trace', 0, 20], ['admin_trace', 0, 20], ['fail_trace', 0, 30], ['wipe', 0, 30],
  ['patrol_every', 1, 20], ['patrol_t1', 0, 3], ['lose_max', 0, 6],
  ['round_minutes', 0, 120], ['keep_days', 1, 60], ['located_foe_plus', 0, 3], ['leave_hostility', 1, 100], ['leave_hostility_max', 0, 20], ['located_hostility', 0, 20], ['dig_archive_plus', 0, 3],
  ['blind_spot_trace', 0, 50], ['blind_spot_delay', 0, 5],
]
export const TEXT_LIST_RULES = ['sneak_skills', 'talk_skills', 'admin_skills', 'hack_skills'] as const

/** 探索的數字的格式檢查（內容種類 netrun_rule）。 */
export function ruleProblems(e: Record<string, unknown>): string[] {
  const p: string[] = []
  for (const [key, lo, hi] of NUMERIC_RULES) if (e[key] !== undefined && !(isInt(e[key]) && e[key] >= lo && e[key] <= hi)) p.push(`${key} 要是 ${lo}～${hi} 的整數`)
  for (const key of RATIO_RULES) if (e[key] !== undefined && !(typeof e[key] === 'number' && Number.isFinite(e[key]) && e[key] >= 0 && e[key] <= 1)) p.push(`${key} 要是 0～1 的數字`)
  for (const key of TEXT_LIST_RULES) if (e[key] !== undefined && !(Array.isArray(e[key]) && (e[key] as unknown[]).length > 0 && (e[key] as unknown[]).every(isText))) p.push(`${key} 要是至少一個基本功 id 的陣列`)
  if (e.patrol_route !== undefined && !isRange(e.patrol_route, 2, 8)) p.push('patrol_route 要是 [最少, 最多]，2～8 個節點')
  if (e.patrol !== undefined && !(Array.isArray(e.patrol) && e.patrol.length > 0 && e.patrol.every((g) => Array.isArray(g) && g.length >= 1 && g.length <= 4 && g.every((r) => (RANKS as readonly unknown[]).includes(r))))) p.push(`patrol 要是一串巡邏的組合（每一組是 1～4 個位階：${RANKS.join('、')}）`)
  if (e.load_mult !== undefined && !(Array.isArray(e.load_mult) && e.load_mult.length === 5 && e.load_mult.every((n) => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 20))) p.push('load_mult 要是五個數字（I～V 級各一）')
  if (e.master_path !== undefined && !isText(e.master_path)) p.push('master_path 要是路數的 id')
  if (e.encounter !== undefined) {
    const en = e.encounter
    if (!isRecord(en)) p.push('encounter 要是 { plain?, guard?, boss?, boss_1? }')
    else {
      for (const key of Object.keys(en)) if (!['plain', 'guard', 'boss', 'boss_1'].includes(key)) p.push(`encounter.${key} 不認得（plain、guard、boss、boss_1）`)
      for (const key of ['plain', 'guard', 'boss', 'boss_1']) {
        const v = en[key]
        if (v !== undefined && !(Array.isArray(v) && v.length <= 8 && v.every((r) => (RANKS as readonly unknown[]).includes(r)))) p.push(`encounter.${key} 要是位階（${RANKS.join('、')}）的陣列，最多八個`)
      }
    }
  }
  return p
}

/** 詞條的效果的格式檢查（只收封閉的鍵）。 */
export function affixFxProblems(fx: unknown): string[] {
  if (!isRecord(fx)) return ['fx 要是一個物件（只收：' + AFFIX_KEYS.join('、') + '）']
  const p: string[] = []
  for (const key of Object.keys(fx)) {
    const v = fx[key]
    if (!AFFIX_KEYS.includes(key)) p.push(`fx.${key} 不認得（只收：${AFFIX_KEYS.join('、')}）`)
    else if ((AFFIX_FLAG_KEYS as readonly string[]).includes(key)) {
      if (v !== true) p.push(`fx.${key} 要是 true`)
    } else if (key === 'oneway') {
      if (!(typeof v === 'number' && v >= 0 && v <= 1)) p.push('fx.oneway 要是 0～1 的數字（單向的鏈路的比例）')
    } else if ((AFFIX_SIGNED_KEYS as readonly string[]).includes(key)) {
      if (!(isInt(v) && v >= -30 && v <= 30)) p.push(`fx.${key} 要是 −30～30 的整數`)
    } else if (!(isInt(v) && v >= 0 && v <= 4)) p.push(`fx.${key} 要是 0～4 的整數`)
  }
  return p
}

/** 一筆詞條的格式檢查（內容種類 net_affix）。 */
export function affixProblems(e: Record<string, unknown>): string[] {
  const p: string[] = []
  if (!isText(e.name)) p.push('要有 name')
  if (e.region !== undefined && !isText(e.region)) p.push('region 要是區的 id（沒寫是共通詞條）')
  p.push(...affixFxProblems(e.fx))
  return p
}

/** 一筆設施類型的格式檢查（內容種類 net_facility）。 */
export function facilityProblems(e: Record<string, unknown>): string[] {
  const p: string[] = []
  if (!isText(e.name)) p.push('要有 name')
  if (!(Array.isArray(e.layers) && e.layers.length >= 1 && e.layers.length <= 6 && e.layers.every(isText))) p.push('layers 要是一到六個層的名字（guest、staff、control、core 或自己的名字）')
  if (e.airgap_at !== undefined && !(isInt(e.airgap_at) && e.airgap_at >= 1 && e.airgap_at <= 5)) p.push('airgap_at 要是 1～5 的整數（從幾級起可能有隔離區）')
  if (e.controls !== undefined && !(isInt(e.controls) && e.controls >= 0 && e.controls <= 4)) p.push('controls 要是 0～4 的整數（每一層放幾個控制節點）')
  return p
}

/** 結束時問 netrun.close 的處理函式回傳的東西。 */
export interface CloseReturn {
  changes?: Change[]
  lines?: string[]
  /** 換掉這一趟收尾的那一句開頭（SUMMARY 的字不符合這個區的實際結果時用；迷宮館拔線不是「東西都帶走了」、沒人倒下就不寫「倒下的人要歇」；0ll-D）。好幾個回答時後面的蓋前面的。 */
  head?: string
}

export type CloseOutcome = 'done' | 'left' | 'retreat' | 'located' | 'defeat'

/**
 * 掛點 netrun.trace_mod 的回答（M4-core-gaps 第 4 項）：義體讓這一趟的追蹤度變快或變慢。
 * when 是 start 時只看 add（起跳加幾，回報後門 +5）；是 rise 時 add 加在每一次上升的量上、mult 再乘（0 就是不漲）；好幾個回答合起來：add 相加、mult 相乘。
 */
export interface TraceModAnswer {
  add?: number
  mult?: number
}

/** 掛點 net.hacked 的回答（M4-core-gaps 第 20 項）：被駭時對方讀走了什麼（給畫面與事件）、要加的變更、給玩家看的句子。 */
export interface HackedAnswer {
  read?: Array<{ source: string; name: string; what?: string }>
  changes?: Change[]
  lines?: string[]
}

declare module '../../core' {
  interface HookMap {
    /**
     * 網內的一趟過了一個探索回合（站上一個節點、下載、休息……）：之後的區（迷宮館的計時、沉船帶的訊號）回答，回傳要加的變更。
     * state 是這一段路開始之前的狀態（一段路好幾格時每一格各問一次，讀到的 run.round 是這一段路開始時的）。
     */
    'netrun.round': [{ state: GameState; run: NetRun }, Change[] | void]
    /** 事件要拔線、但沒有一趟 netrun（在公開的內海走動；0lz）：讓主角待在網內的功能回 { changes } 或 { block: 原因 } */
    'netrun.logout_outside': [{ state: GameState }, { changes?: Change[]; block?: string } | void]
    /**
     * 這一趟結束了：outcome 是怎麼結束的（done、left、retreat、located；戰敗被接受是 defeat）。回答的人回傳要加的變更與給玩家看的句子
     * （迷宮館結算評價、押金）。run 是結束之前的那一趟，唯讀。lost 是這一趟倒下或被定位時丟掉的東西（帶出去才算數；沒有丟東西的時候沒有這個欄位）。
     */
    'netrun.close': [{ state: GameState; run: NetRun; outcome: CloseOutcome; lost?: LootEntry[] }, CloseReturn | void]
    /**
     * 這一趟的追蹤度要加之前（起跳與之後每一次上升；下載、警報節點、管理行動）：隊上每個人的義體（回報後門）回答。party 是這一趟的隊員，faction 是這一趟的勢力
     * （沒有是 undefined）；回答照 TraceModAnswer。處理函式只讀，不改狀態。
     */
    'netrun.trace_mod': [{ state: GameState; party: ActorId[]; faction?: string; when: 'start' | 'rise'; amount: number }, TraceModAnswer | void]
    /**
     * 隊伍在網內被駭了（被定位、被強制斷線，或這一趟的戰鬥打輸被接受；熔斷的場地不算）：身上的東西可能被對方讀走（記憶庫）。
     * 回答的人回傳讀走了什麼（read）、要加的變更與句子；netrun 把句子併進結束的報告、read 放進活動結果的 read。處理函式只讀，不改狀態。
     */
    'net.hacked': [{ state: GameState; run: NetRun; outcome: 'located' | 'defeat'; party: ActorId[] }, HackedAnswer | void]
    /**
     * 別的功能要求以 done 收掉這一趟（簾後館：場熱到 0，觀眾散場）：回答 true 的功能，這一趟在下一次報告套用之後以 done 收場（和走完出口一樣：交回 done、問 netrun.close）。
     * 處理函式只讀，不改狀態；沒有人回答 true 什麼都不發生。
     */
    'netrun.finish_request': [{ state: GameState; run: NetRun }, boolean | void]
    /**
     * 問「這一趟現在能不能往下一層」：回答的功能回傳不能的原因（給玩家看的一句；永晝園：這一層的帳沒結清），可以就不回傳。第一個非空的原因算數。
     * 格子上的「往下一層」灰掉用它，往下一層本身（站在閘門上、事件的 net_descend）也問它，擋下時丟 ActionBlocked。處理函式只讀，不改狀態；
     * 最後一層沒有下一層，不問。
     */
    'netrun.descend_block': [{ state: GameState; run: NetRun }, string | void]
    /**
     * 生成時每放一隻遭遇的敵人（遭遇節點的每個位階各一次；巡邏與稽核的白蕾絲不問）：發起這一趟的功能（看 origin.by）可以回傳要蓋在這一筆 UnitRef 上的欄位
     * （單位來源 from、grade、culture……）。多個回答照順序合併。state 是開始之前的狀態，setup 是這一趟原本的設定，唯讀。
     */
    'netrun.foe_ref': [{ state: GameState; origin: Origin; setup: Record<string, unknown>; layer: number; sheet: string; node: string; guard: boolean; last: boolean; index: number; ranks: Rank[]; ref: UnitRef }, Partial<UnitRef> | void]
  }
}

export type { ActivityEndMerged }
