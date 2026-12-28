// L2 內容：M0 用到的內容種類與它們的格式（等於這幾種資料的 schema）。資料檔在 engine/data/rules/，由 cpp-data 從設計書轉寫。
// 之後的批次要新的內容種類：功能自己用 content.defineKind 註冊，或回報給 cpp-architect 加在這裡。
//
// | kind | 檔案 | 出處 |
// |---|---|---|
// | attribute | attributes.json | CORE_RULES 第 1 節；DATA 第 1 節（id） |
// | skill | skills.json | CORE_RULES 第 2 節 |
// | perk | perks.json | CHARACTER 第 4、5.2、5.3、6 節 |
// | origin | origins.json | CHARACTER 第 2、6 節 |
// | creation_rule | creation.json | CHARACTER 第 1、5 節 |
// | effect_cap | effect_caps.json | EVENTS 2.4 節 |
// | action_kind | actions.json | AI_TASKS 3.1 節；CORE_RULES 第 3 節 |
// | faction | factions.json | DATA 1.1 節的勢力表（FACTIONS 第 1 節的 id） |
// | npc | npcs.json | DATA 1.1 節的具名 NPC 與流竄 AI 的 id 表。現在只有 id 與名字；NPC 的完整格式（DATA 第 8 節）在 M2 補 |
// | item | items.json | ITEMS 第 5 節（消耗品、彈藥、日用品）；EQUIPMENT 第 4、6 節（大小、合法性、快取格）。M1 加 |
// | style_tag | style_tags.json | LEWD_SYSTEM 第 2 節的風格表。M7-small-7 加（規則表，可蓋；在 core/content/styles.ts） |
// | battle_mode、damage_type、battle_status | 在 core/battle/rules.ts | COMBAT_SYSTEM 第 1～7 節。M1 加 |
// | special_map | 在 core/grid/model.ts | DATA 9.3 節；COMMISSION_MAPS。M1 加 |
// | sync_rule | 在 core/rules/sync.ts | CORE_RULES 第 5 節；CYBERSPACE 6.4 節。M3 加（規則表） |
// | blueprint、part、quirk | 在 core/content/product.ts | CRAFTING 第 1～6、14 節；DATA 7.1、7.2 節。M4 從 features/gear 搬進核心（dev/adr/0019 第一節） |

import { ATTR_IDS, GENDER_IDS } from '../types/ids'
import { isId, isRecord } from '../util/sanitize'
import type { ContentEntry, ContentRegistry } from './registry'
import { fillItem } from './provisional'
import type { CLOTHING_WEAR_SLOTS } from './legal'
import { clothingWearProblems } from './legal'
import { FACTION_DESC_FIELDS, NPC_DESC_FIELDS, descFieldIssues } from './desc'
import type { StylePick } from './styles'
import { registerStyleKind, stylePickProblems, styleTagOf } from './styles'

const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v)
const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0
const isAttr = (v: unknown) => (ATTR_IDS as readonly unknown[]).includes(v)
const idList = (v: unknown) => Array.isArray(v) && v.every(isId)

/**
 * 委託類型 id 的前綴。內建內容提到類型時多半寫去掉它的短碼（rescue），也可以寫全 id（ct_type_rescue；示意世界與玩家的包的寫法）：
 * special_map 的 fits（features/fixer 的 mapFitsType）、事件的 where.kind（features/commission 的 stageWhere）都兩種照收。
 */
export const TYPE_ID_PREFIX = 'ct_type_'
/** 類型 id 的短碼：去掉 `ct_type_` 前綴（沒有這個前綴的 id 原樣）。 */
export const typeShortCode = (id: string): string => (id.startsWith(TYPE_ID_PREFIX) ? id.slice(TYPE_ID_PREFIX.length) : id)

/**
 * 一件東西買不買得到的限制（物品與設計圖的 available；建角的物品、義體、甲板用，CHARACTER 5.4 節）：{ origins?: 出身 id 的陣列, faction?: 勢力 id }。
 * origins 與 faction 都對上才選得到（沒寫的那一邊不限）；格式與有沒有這個出身、勢力在這裡查，怎麼擋由建角的功能做。
 */
export function availableProblems(raw: unknown, at = 'available'): string[] {
  if (!isRecord(raw)) return [`${at} 要是 { origins?, faction? }`]
  const p: string[] = []
  for (const key of Object.keys(raw)) if (key !== 'origins' && key !== 'faction') p.push(`${at}.${key}：沒有這個欄位（只有 origins、faction）`)
  if (raw.origins !== undefined && !(Array.isArray(raw.origins) && raw.origins.length > 0 && raw.origins.every(isText))) p.push(`${at}.origins 要是出身 id 的陣列（至少一個）`)
  if (raw.faction !== undefined && !isText(raw.faction)) p.push(`${at}.faction 要是勢力的 id`)
  return p
}

/** available 引用到的出身與勢力（引用檢查用）。 */
export function availableRefs(raw: unknown): Array<[kind: string, id: string]> {
  if (!isRecord(raw)) return []
  return [
    ...(Array.isArray(raw.origins) ? raw.origins.filter(isText).map((o): [string, string] => ['origin', o]) : []),
    ...(isText(raw.faction) ? [['faction', raw.faction] as [string, string]] : []),
  ]
}

/** 特質的分類（CHARACTER 4.2 節）；缺陷另外用 flaw 標。 */
export const PERK_CATEGORIES = ['street', 'social', 'body', 'bridge', 'craft', 'net', 'media', 'desire', 'origin'] as const
/** 勢力的三類（DATA 1.1 節）。 */
export const FACTION_CLASSES = ['corp', 'street', 'public'] as const
/** 起始的身分（CHARACTER 第 2 節；LIFE 第 2 節）。 */
export const ORIGIN_STATUSES = ['citizen', 'unregistered'] as const
/** DC 的檔位（CORE_RULES 第 3 節）。和 rules/check.ts 的 DC_TIERS 同一組鍵。 */
export const DC_TIER_IDS = ['easy', 'normal', 'hard', 'extreme', 'legendary', 'mythic'] as const
/** 成功程度，加上「成功但差距不到 3」的 narrow（參考範圍可以另外寫）。 */
export const HINT_KEYS = ['critical', 'success', 'narrow', 'fail', 'fumble'] as const

export interface AttributeEntry extends ContentEntry { name: string; desc: string }
export interface SkillEntry extends ContentEntry { name: string; attr: (typeof ATTR_IDS)[number]; desc: string }
export interface PerkEntry extends ContentEntry {
  name: string
  category: (typeof PERK_CATEGORIES)[number]
  /** 特質的價錢或缺陷退的點數，1～3（CHARACTER 5.3 節） */
  cost: number
  flaw: boolean
  desc: string
  /** 某一類檢定的加值：指定基本功，或指定情境的標籤（兩個都寫就是都要符合） */
  checks?: { skills?: string[]; tags?: string[]; bonus: number }
  /** 衍生數值的加減，鍵是數值的 id（max_hp、load_cap、ram_max……）：等於 effects 裡的 { stat: id, amount } */
  stats?: Record<string, number>
  /**
   * 被動效果（M7-perk-stats；dev/adr/0041 第一節）：和義體、藥同一套五種（attr、stat、check、mod、unit_tag，可以帶 if、label、per；core/rules/passive.ts），
   * 來源是 perk。戰鬥的命中、迴避、先攻寫 { mod: 'hit' | 'evade' | 'initiative', amount, layer? }。格式在 features/perks 的 ready 查
   */
  effects?: unknown[]
  /** 取得時結算一次的效果（內建來源、落在取得的人身上；拿掉不退回；core/rules/perkGrant.ts）。每一筆的種類在 features/perks 的 ready 查 */
  grant?: Array<{ kind: string; [key: string]: unknown }>
  /** 受內容篩選控制的成人特質 */
  adult?: boolean
  /** 內容篩選的標籤（CONTENT_TAGS 或內容自己的標籤）：其中任何一個被玩家關掉，這個特質建角時照樣列出但灰掉、選不了（使用者 2026-11-26：保留、不選） */
  tags?: string[]
  /** 設計書裡沒有、先借來讓遊戲能跑的示意資料 */
  provisional?: boolean
}
export interface FactionEntry extends ContentEntry {
  /** 全名（緋櫻重工） */
  name: string
  /** 短名：介面、出身與內文裡平常的叫法（緋櫻） */
  short: string
  class: (typeof FACTION_CLASSES)[number]
}
export interface NpcEntry extends ContentEntry {
  name: string
  /** 願意上鏡（DATA 第 8 節；dev/adr/0026 6.4 節，暫定）：直播與發文不必先問他。讀的人經 core/rules/consent.ts 的 willingOnCamera */
  stream_ok?: boolean
}
export interface OriginEntry extends ContentEntry {
  name: string
  line: string
  skill_bonus: Record<string, number>
  status: (typeof ORIGIN_STATUSES)[number]
  /** 身分後面的附註（顯示用，選填；引擎不讀，例「曾是社員」；CHARACTER 2.2 節、FIX-demo） */
  class_note?: string
  home: string
  /** 好感給哪個勢力：choose_one 是勢力的 id（DATA 1.1 節），兩個以上時建角要選一個 */
  favor: { choose_one: string[]; value: number }
  perk: string
  /** 開場就在名冊上的人：具名 NPC 的 id（npc_ 開頭，DATA 1.1 節） */
  roster: string[]
  lifepath_extra?: string[]
  /** 出身白給的東西（建角第 9 步照單給、不花點數、不檢查等級與類別；CHARACTER 5.4 節）：物品、設計圖、甲板的 id 與數量（沒寫是 1）；認不得的 id 由各功能略過 */
  kit_free?: Array<{ id: string; qty?: number; gender?: string[] }>
  /**
   * 出身的建議組合（M4 收尾修正批；使用者 2026-11-26 裁決 11）：建角第 6、9 步「用建議組合」填進草稿的東西。bridge 是橋的設計圖 id（null 是不要橋）、
   * cyber 是其他義體（部位是左右的要寫 side）、gear 是裝備的 id 與數量。超過點數的由引擎照順序裁到放得下（features/creation 的 suggestedKit）。
   */
  suggested?: { bridge?: string | null; cyber?: Array<{ blueprint: string; side?: 'l' | 'r' }>; gear?: Array<{ id: string; qty?: number }> }
}
export interface CreationRuleEntry extends ContentEntry {
  attr_array: number[]
  attr_free: number
  attr_max: number
  attr_min: number
  skill_points: number
  skill_max: number
  perk_points: number
  perk_max: number
  flaw_max: number
  min_age: number
  start_money: number
  /** 起始的裝備點數（CHARACTER 5.4 節：12 點）。沒寫用預設值 */
  gear_points?: number
  /** 沒花完的義體點數每點換多少現金（CHARACTER 5.4 節：C$500） */
  cyber_point_cash?: number
  /** 沒花完的裝備點數每點換多少現金（CHARACTER 5.4 節：C$150） */
  gear_point_cash?: number
  /** 一件義體沒寫 creation_points 時：（成品價 × cyber_install_mult）÷ cyber_point_price 進位，最少 1 點（features/creation 的預設 500；M4-core-gaps 第 9 項進核心的格式檢查） */
  cyber_point_price?: number
  cyber_install_mult?: number
  /** 一件裝備：目錄價 ÷ gear_point_price 進位，最少 1 點（預設 250） */
  gear_point_price?: number
  /** 建角第 9 步只收到幾級（預設 2） */
  gear_grade_max?: number
  /** 建角第 9 步收哪些類別（預設見 features/creation） */
  gear_kinds?: string[]
  /** 建角外觀的句子用的文字（features/creation 的 creationLook；沒寫用內建的預設）：牌子的外殼描寫（鍵是牌子的名字，二手與同人另外認）、獸化的系的情緒與耳朵的動作 */
  look?: { brand_lines?: Record<string, string>; beast_lines?: Record<string, { mood: string; move: string }> }
}
export type ActionHint = Partial<Record<(typeof HINT_KEYS)[number], Array<Record<string, unknown>>>>
export interface ActionKindEntry extends ContentEntry {
  name: string
  attr: (typeof ATTR_IDS)[number]
  skill?: string
  dc: (typeof DC_TIER_IDS)[number]
  minutes: number
  max_minutes: number
  tags?: string[]
  /** 能不能做的條件（規則核心的條件格式） */
  requires?: Record<string, unknown>
  /** 擋住時給玩家看的句子 */
  blocked_text?: string
  /** 參考範圍：每個成功程度平常給什麼效果。這是 I 級的區 */
  hint?: ActionHint
  /** 其他等級的區的參考範圍，鍵是 2～5；沒寫的等級用比它低、最近的那一級 */
  hint_by_grade?: Record<string, ActionHint>
  /**
   * 這種行動走哪一條任務鏈（AI_TASKS 3.1 節的表「鏈」那一欄）。沒寫就是自由行動的鏈（free_action）。
   * 寫了別的鏈的種類先只是資料：那一條鏈搬進來之前不會註冊成可以做的行動。
   */
  chain?: string
  /**
   * 這一筆由哪個功能自己註冊（功能的 id；dev/adr/0016）。寫了的那一筆，features/actions 不註冊它，留給那個功能：
   * 它要加照對象算的 DC、每天的次數這類行動種類本身表達不了的東西（NPC 互動、名冊）。那個功能沒裝，這一筆就只是資料。
   */
  owner?: string
  /** 參考範圍裡引擎現在還表達不了的部分（情報、物品、親密度、狀態……），照設計書的原文記下來，等那個系統搬進來再改寫成效果。鍵和 hint 一樣 */
  hint_note?: Partial<Record<(typeof HINT_KEYS)[number], string>>
}

/** 物品的大類（ITEMS；EQUIPMENT 第 4 節）。設計圖、零件與怪癖另有自己的內容種類（core/content/product.ts）；這裡是目錄上的一件東西。drug 是藥（M4；成癮與戒斷由 drugs 功能讀）。 */
export const ITEM_CATEGORIES = ['weapon', 'armor', 'clothing', 'accessory', 'consumable', 'drug', 'ammo', 'tool', 'part', 'blueprint', 'cargo', 'misc', 'toy'] as const
/** 合法性（LIFE 3.1 節）：自由、登記、許可、違禁。 */
export const LEGALITIES = ['free', 'register', 'permit', 'banned'] as const
/** 合法性的中文名（LIFE 3.1 節；條件 has_item 的說明句用，M7-small-9）。 */
export const LEGALITY_NAMES: Readonly<Record<(typeof LEGALITIES)[number], string>> = { free: '自由', register: '登記', permit: '許可', banned: '違禁' }
/** 無人機的種類（COMBAT_SYSTEM 9.1 節；ITEMS 3.2 節）：攻擊、護盾、偵察、醫療、干擾。features/summons 的 DroneKind 就是它。 */
export const DRONE_KINDS = ['attack', 'shield', 'scout', 'medic', 'jammer'] as const
/**
 * 物品的 drone 欄（M7-engine-D）：這件物品是一台無人機的型號。放在快取格，開打時變成 summons 的一台（DroneDef）。
 * grade 1～4（I～IV；生命與護甲照 summons 的 DRONE_STATS）；net: true 是內海的守衛程式（只在內海列）；ram 是內海指揮它開火花的 RAM。
 */
export interface ItemDrone { kind: (typeof DRONE_KINDS)[number]; grade: 1 | 2 | 3 | 4; net?: boolean; ram?: number }
const DRONE_FIELDS = ['kind', 'grade', 'net', 'ram']

function droneProblems(v: unknown): string[] {
  if (!isRecord(v)) return ['drone 要是 { kind, grade, net?, ram? }']
  const p: string[] = []
  for (const key of Object.keys(v)) if (!DRONE_FIELDS.includes(key)) p.push(`drone 不認得的欄位 ${key}（可以寫：${DRONE_FIELDS.join('、')}）`)
  if (!(DRONE_KINDS as readonly unknown[]).includes(v.kind)) p.push(`drone.kind 只能是 ${DRONE_KINDS.join('、')}`)
  if (!isInt(v.grade) || v.grade < 1 || v.grade > 4) p.push('drone.grade 要是 1～4（I～IV 級）')
  if (v.net !== undefined && typeof v.net !== 'boolean') p.push('drone.net 要是布林值')
  if (v.ram !== undefined && !(isInt(v.ram) && v.ram >= 0)) p.push('drone.ram 要是 0 以上的整數')
  return p
}

/** 戰鬥中用道具時可以選的對象。 */
export const ITEM_USE_TARGETS = ['self', 'ally', 'foe', 'ally_slot', 'foe_slot', 'slot'] as const
/** use 分層的層（戰場的 layer；0km-W12 G11、0km-FU2；dev/adr/0128）。 */
export const ITEM_USE_LAYERS = ['meat', 'net'] as const

/**
 * 道具在一個戰場的一份完整用法（EQUIPMENT 4.1 節；COMBAT_SYSTEM 1.3 節「使用道具／急救 1～2」）：
 * 花幾點行動點（ap；替相鄰的人用是 ap_other）、對誰用、做什麼。effects 是一串 { op, ... }，由戰鬥的功能解讀
 *（heal、vent、afterglow、cleanse、status、soft_cover、attack……）；不認得的 op 在功能載入內容時擋下。
 */
export interface ItemUseDef {
  ap: number
  ap_other?: number
  target: (typeof ITEM_USE_TARGETS)[number]
  /** 對一個敵人用（target: foe）時，目標要在這個距離裡 [近, 遠]；沒寫不限 */
  range?: [number, number]
  /** 只在這幾個戰場用（戰場的 id）；分層的用法（meat、net）不寫，由層決定 */
  modes?: string[]
  /** 目標要符合的條件（0km-W12；只有 target 是 foe、ally 的能寫）：目標帶著其中一個戰鬥狀態才用得了。格式由 features/combat 載入時查 */
  needs?: { status: string[] }
  /** 用的人要帶著這個單位標籤才用得了（0km-W12；腳本當成快駭用要有 quickhack）。格式由 features/combat 載入時查 */
  tag_required?: string
  effects: Array<Record<string, unknown>>
}

/**
 * item.use 的寫法（dev/adr/0128）：
 *   - use 本身（ItemUseDef）：每個戰場都用它（照 use.modes）；
 *   - use 本身＋分層覆蓋：`meat`、`net` 那一層寫了，就整份蓋過 use 本身；
 *   - 只有分層：`{ meat?, net? }`，use 本身的 ap、target、effects 都不寫，沒寫的那一層用不了。
 * **讀的人一律經核心的 itemUseFor（core/battle/itemUse.ts）取這個戰場的那一份**，不要直接讀 use.ap、use.effects：
 * 只有分層的寫法 use 本身沒有這些鍵。型別先把 use 本身的鍵當必填，因為還有功能直接讀它（features/netcombat 的腳本；工單 0km-FU2-net 換掉之後改成誠實的聯集）。
 */
export type ItemUseField = ItemUseDef & { meat?: ItemUseDef; net?: ItemUseDef }

/** 飾品與工具在戰鬥中的動作（0km-W12；features/gear 的行動 gear_use 讀、載入時查格式）。不是消耗品，不進快取格。 */
export interface ItemBattleUse {
  ap: number
  /** 沒寫是 foe */
  target?: 'self' | 'ally' | 'foe'
  range?: [number, number]
  per_battle?: number
  per_turn?: number
  needs?: { status: string[] }
  /** 行動列上的名字（沒寫用物品的名字） */
  name?: string
  do: Array<Record<string, unknown>>
}

export interface ItemEntry extends ContentEntry {
  name: string
  desc: string
  category: (typeof ITEM_CATEGORIES)[number]
  /** 等級 I～V（1～5）；AI 給的物品不超過主角所在那一區的等級（EVENTS 2.4 節） */
  grade: number
  /** 大小（藏匿用，0～4；EQUIPMENT 6.1 節） */
  size: number
  weight?: number
  legal: (typeof LEGALITIES)[number]
  price?: number
  /** 標籤：restraint（束帶、鎖橋器）、medical、throwable、script…… */
  tags?: string[]
  /** 用掉就沒了（預設是；鎖橋器這類工具寫 false） */
  consumable?: boolean
  /** 建角買不買得到的限制（出身、勢力）；沒寫不限 */
  available?: { origins?: string[]; faction?: string }
  /**
   * 戰鬥中從快取格拿出來用（ItemUseDef；可以分層，見 ItemUseField）。讀的人經 itemUseFor（core/battle/itemUse.ts）取這個戰場的那一份。
   */
  use?: ItemUseField
  /** 一包可以用幾次（2～99；0km-W12）：一般的消耗品與醫療包由 features/combat 查，成人道具（有 scene）由 features/scene 查（要 consumable: true、最多 9）。沒寫是用一次就沒了 */
  uses?: number
  /** 飾品與工具在戰鬥中的動作（0km-W12；features/gear 載入時查） */
  battle_use?: ItemBattleUse
  /** 制伏時對被制伏的人做的戰鬥效果（0km-W12；只有帶 restraint 標籤的物品能寫，features/combat 載入時查；例：鎖橋器） */
  on_subdue?: Array<Record<string, unknown>>
  /**
   * 一直生效的被動效果（來源 gear；格式見 rules/passive.ts，features/gear 載入時檢查）。只有飾品與工具能寫：飾品戴著才算；
   * 工具（category: tool；0ic，ITEMS 第 6 節「工具放在背包，用的時候自動算」）放在背包裡就算，隊上每個人都吃得到（背包是隊伍共用的）
   */
  effects?: Array<Record<string, unknown>>
  /** 無人機的型號（放在快取格，開打時變成一台；COMBAT_SYSTEM 9.1 節） */
  drone?: ItemDrone
  /**
   * 拿到的時候要選風格（M7-tuning-core MA13；ITEMS 第 9 節：一夜限定的換裝包選一個、快速換裝存三套）：count 個，from 寫了只能從裡面選。
   * 選的寫進那一疊的實例資料 data.style／data.styles（core/content/styles.ts），features/gear 的 has_outfit 讀
   */
  style_pick?: StylePick
  /**
   * 服裝怎麼穿（M7-small-16；dev/adr/0072；只有 category clothing 能寫，格式見 legal.ts 的 clothingWearProblems）：
   * covers 佔哪幾個穿著格（護甲格除外）、exposure 曝露度 0～3、long 長外套。features/gear 把寫了 covers 的服裝當成「護甲 0 的設計圖」穿；
   * 風格照舊寫 style { tag, value }（和飾品一樣）。襪這類戴在飾品格的服裝不寫 covers，寫標籤 acc:leg。
   */
  covers?: Array<(typeof CLOTHING_WEAR_SLOTS)[number]>
  exposure?: number
  long?: boolean
}

/** 一份完整的用法（use 本身，或分層的那一層）的格式：ap、ap_other、target、range、effects。needs、tag_required 與效果的種類由 features/combat 載入時查。 */
function oneUseProblems(u: Record<string, unknown>, at: string): string[] {
  if (!isInt(u.ap) || u.ap < 0 || u.ap > 3) return [`${at}.ap 要是 0～3 的整數`]
  const p: string[] = []
  if (u.ap_other !== undefined && !(isInt(u.ap_other) && u.ap_other >= 0 && u.ap_other <= 3)) p.push(`${at}.ap_other 要是 0～3 的整數`)
  if (!(ITEM_USE_TARGETS as readonly unknown[]).includes(u.target)) p.push(`${at}.target 只能是 ${ITEM_USE_TARGETS.join('、')}`)
  const r = u.range
  if (r !== undefined && !(Array.isArray(r) && r.length === 2 && r.every(isInt) && (r[0] as number) >= 1 && (r[0] as number) <= (r[1] as number))) p.push(`${at}.range 要是 [近, 遠]：兩個整數，近至少 1、不超過遠`)
  if (r !== undefined && u.target !== 'foe') p.push(`${at}.range 只有對一個敵人用的道具（target: foe）才能寫`)
  if (!(Array.isArray(u.effects) && u.effects.length > 0 && u.effects.every((x) => isRecord(x) && isText(x.op)))) p.push(`${at}.effects 要是 { op, ... } 的陣列（至少一筆）`)
  return p
}

/**
 * item.use 的格式（dev/adr/0128）：use 本身的 ap、target、effects 有寫任何一個（或沒有任何一層），就是「use 本身」的寫法，三個都要對；
 * 另外寫了 meat、net 的那一層各自是一份完整的用法。只有分層（use 本身三個都沒寫）時，至少要有一層，也不寫 modes（由層決定哪個戰場用）。
 */
export function itemUseProblems(raw: unknown): string[] {
  if (!isRecord(raw)) return ['use 要是 { ap, target, effects, … }，或分層寫 { meat?, net? }']
  const layers = ITEM_USE_LAYERS.filter((l) => raw[l] !== undefined)
  const base = layers.length === 0 || raw.ap !== undefined || raw.target !== undefined || raw.effects !== undefined
  const p: string[] = base ? oneUseProblems(raw, 'use') : raw.modes !== undefined ? ['use.modes：只寫分層（meat、net）時由層決定哪個戰場用，不寫 modes'] : []
  for (const l of layers) {
    const u = raw[l]
    if (!isRecord(u)) p.push(`use.${l} 要是一份完整的用法 { ap, target, effects, … }`)
    else p.push(...oneUseProblems(u, `use.${l}`))
  }
  return p
}

function lookRuleProblems(v: unknown): string[] {
  if (!isRecord(v)) return ['look 要是 { brand_lines?, beast_lines? }']
  const p: string[] = []
  if (v.brand_lines !== undefined && !(isRecord(v.brand_lines) && Object.values(v.brand_lines).every(isText))) p.push('look.brand_lines 要是「牌子 → 一句外殼的描寫」')
  if (v.beast_lines !== undefined && !(isRecord(v.beast_lines) && Object.values(v.beast_lines).every((x) => isRecord(x) && isText(x.mood) && isText(x.move)))) p.push('look.beast_lines 要是「系 → { mood, move }」')
  return p
}

export function registerCoreKinds(content: ContentRegistry): void {
  // 風格表（規則表 style_tag；M7-small-7，dev/adr/0063）：別的種類寫到的風格 id 對這一張（core/content/styles.ts）
  registerStyleKind(content)

  content.defineKind<AttributeEntry>({
    kind: 'attribute', owner: 'core',
    validate: (e) => [...(isAttr(e.id) ? [] : [`id 只能是 ${ATTR_IDS.join('、')}`]), ...(isText(e.name) ? [] : ['要有 name']), ...(isText(e.desc) ? [] : ['要有 desc'])],
  })

  content.defineKind<SkillEntry>({
    kind: 'skill', owner: 'core',
    validate: (e) => [...(isText(e.name) ? [] : ['要有 name']), ...(isAttr(e.attr) ? [] : [`attr 只能是 ${ATTR_IDS.join('、')}`]), ...(isText(e.desc) ? [] : ['要有 desc'])],
  })

  content.defineKind<PerkEntry>({
    kind: 'perk', owner: 'core',
    validate: (e) => {
      const p: string[] = []
      if (!isText(e.name)) p.push('要有 name')
      if (!isText(e.desc)) p.push('要有 desc（完整的句子）')
      if (!(PERK_CATEGORIES as readonly unknown[]).includes(e.category)) p.push(`category 只能是 ${PERK_CATEGORIES.join('、')}`)
      if (!isInt(e.cost) || e.cost < 1 || e.cost > 3) p.push('cost 要是 1～3')
      if (typeof e.flaw !== 'boolean') p.push('flaw 要是布林值')
      if (e.checks !== undefined) {
        const c = e.checks
        if (!isRecord(c) || !isInt(c.bonus) || c.bonus === 0) p.push('checks.bonus 要是不為 0 的整數')
        else {
          if (c.skills !== undefined && !idList(c.skills)) p.push('checks.skills 要是基本功 id 的陣列')
          if (c.tags !== undefined && !(Array.isArray(c.tags) && c.tags.every(isText))) p.push('checks.tags 要是標籤的陣列')
          if (!c.skills && !c.tags) p.push('checks 要寫 skills 或 tags 其中一個')
          // 特質只有好處、缺陷只有壞處（CHARACTER 4.3 節）
          if (e.flaw === true && c.bonus > 0) p.push('缺陷的 checks.bonus 要是負的')
          if (e.flaw === false && c.bonus < 0) p.push('特質的 checks.bonus 要是正的')
        }
      }
      if (e.stats !== undefined && !(isRecord(e.stats) && Object.values(e.stats).every((v) => typeof v === 'number' && v !== 0))) p.push('stats 的值要是不為 0 的數字')
      // effects 每一筆的格式（五種、條件、戰鬥修正的種類）要等功能都裝上才查得了：features/perks 的 ready 用 passiveProblems 查
      if (e.effects !== undefined && !Array.isArray(e.effects)) p.push('effects 要是被動效果的陣列')
      if (e.grant !== undefined && !(Array.isArray(e.grant) && e.grant.every((x) => isRecord(x) && isText(x.kind)))) p.push('grant 要是效果的陣列（每一筆是 { kind, … }）')
      if (e.tags !== undefined && !(Array.isArray(e.tags) && e.tags.every(isText))) p.push('tags 要是內容篩選標籤的陣列')
      return p
    },
    refs: (e) => (e.checks?.skills ?? []).map((s) => ['skill', s]),
  })

  content.defineKind<OriginEntry>({
    kind: 'origin', owner: 'core',
    validate: (e) => {
      const p: string[] = []
      for (const f of ['name', 'line', 'home'] as const) if (!isText(e[f])) p.push(`要有 ${f}`)
      if (!isRecord(e.skill_bonus) || !Object.keys(e.skill_bonus).length || Object.values(e.skill_bonus).some((v) => !isInt(v) || v < 1)) p.push('skill_bonus 要是「基本功 id → 正整數」')
      if (!(ORIGIN_STATUSES as readonly unknown[]).includes(e.status)) p.push(`status 只能是 ${ORIGIN_STATUSES.join('、')}`)
      if (e.class_note !== undefined && !isText(e.class_note)) p.push('class_note 要是不空的文字')
      // 勢力與 NPC 一律用 DATA 1.1 節 id 表的 id（不收中文名）；找不找得到由引用檢查擋
      if (!isRecord(e.favor) || !Array.isArray(e.favor.choose_one) || !e.favor.choose_one.length || !e.favor.choose_one.every(isId) || !isInt(e.favor.value)) p.push('favor 要有 choose_one（勢力 id 的陣列，至少一個）與 value')
      if (!isId(e.perk)) p.push('要有 perk（出身特質的 id）')
      if (!(Array.isArray(e.roster) && e.roster.every((x) => isId(x) && x.startsWith('npc_')))) p.push('roster 要是具名 NPC 的 id 的陣列（npc_ 開頭）')
      if (e.lifepath_extra !== undefined && !idList(e.lifepath_extra)) p.push('lifepath_extra 要是 id 的陣列')
      if (e.kit_free !== undefined) {
        if (!Array.isArray(e.kit_free)) p.push('kit_free 要是 { id, qty? } 的陣列')
        else e.kit_free.forEach((x, i) => {
          if (!isRecord(x) || !isText(x.id)) p.push(`kit_free[${i}] 要是 { id, qty? }，id 是東西的 id`)
          else if (x.qty !== undefined && !(isInt(x.qty) && x.qty >= 1 && x.qty <= 99)) p.push(`kit_free[${i}].qty 要是 1～99 的整數`)
          else if (x.gender !== undefined && !(Array.isArray(x.gender) && x.gender.length >= 1 && x.gender.every((g) => typeof g === 'string' && (GENDER_IDS as readonly string[]).includes(g)))) p.push(`kit_free[${i}].gender 要是性別代號的陣列（${GENDER_IDS.join('、')}），至少一個`)
        })
      }
      if (e.suggested !== undefined) {
        const sg = e.suggested
        if (!isRecord(sg)) p.push('suggested 要是 { bridge?, cyber?, gear? }')
        else {
          if (sg.bridge !== undefined && sg.bridge !== null && !isText(sg.bridge)) p.push('suggested.bridge 要是橋的設計圖 id，或 null（不要橋）')
          if (sg.cyber !== undefined) {
            if (!Array.isArray(sg.cyber)) p.push('suggested.cyber 要是 { blueprint, side? } 的陣列')
            else sg.cyber.forEach((x, i) => { if (!isRecord(x) || !isText(x.blueprint) || (x.side !== undefined && x.side !== 'l' && x.side !== 'r')) p.push(`suggested.cyber[${i}] 要是 { blueprint, side?: 'l' | 'r' }`) })
          }
          if (sg.gear !== undefined) {
            if (!Array.isArray(sg.gear)) p.push('suggested.gear 要是 { id, qty? } 的陣列')
            else sg.gear.forEach((x, i) => { if (!isRecord(x) || !isText(x.id) || (x.qty !== undefined && !(isInt(x.qty) && x.qty >= 1 && x.qty <= 99))) p.push(`suggested.gear[${i}] 要是 { id, qty?（1～99） }`) })
          }
        }
      }
      return p
    },
    refs: (e) => [
      ...Object.keys(e.skill_bonus).map((s) => ['skill', s] as [string, string]), ['perk', e.perk],
      ...e.favor.choose_one.map((f) => ['faction', f] as [string, string]), ...e.roster.map((n) => ['npc', n] as [string, string]),
    ],
  })

  content.defineKind<FactionEntry>({
    kind: 'faction', owner: 'core',
    validate: (e) => [
      ...(isText(e.name) ? [] : ['要有 name（全名）']), ...(isText(e.short) ? [] : ['要有 short（短名）']),
      ...((FACTION_CLASSES as readonly unknown[]).includes(e.class) ? [] : [`class 只能是 ${FACTION_CLASSES.join('、')}`]),
    ],
    // 描述欄位（DATA 1.4 節；M7-context-core、W10）：只看格式與硬上限，不看內容；有問題只丟那一欄
    fieldProblems: (e) => descFieldIssues(e, FACTION_DESC_FIELDS),
  })

  // npc 可以被後載入的包同 id 取代整筆（dev/adr/0017 M2 修正批 14）：人物是世界內容，示意包與模組要能換掉核心包裡同 id 的那幾位（以前要先把核心包同 id 的濾掉）
  content.defineKind<NpcEntry>({
    kind: 'npc', owner: 'core', overridable: true,
    validate: (e) => [
      ...(typeof e.id === 'string' && /^(npc|gen)_/.test(e.id) ? [] : ['id 要以 npc_（具名）或 gen_（生成）開頭']), ...(isText(e.name) ? [] : ['要有 name']),
    ],
    // 描述欄位（DATA 1.4 節；M7-context-core、W10）：有寫的要是字串、不超過硬上限；secret 與 knows 另外檢查。只看格式，不看內容；有問題只丟那一欄
    fieldProblems: (e) => descFieldIssues(e, NPC_DESC_FIELDS),
  })

  content.defineKind<ItemEntry>({
    kind: 'item', owner: 'core',
    validate: (e) => {
      const p: string[] = []
      if (!isText(e.name)) p.push('要有 name')
      // desc、grade、size、legal 選填：沒寫時載入補暫定值（provisional.ts 的 fillItem；M7-engine-followups-4，待平衡）
      if (e.desc !== undefined && !isText(e.desc)) p.push('desc 要是完整的句子（選填）')
      if (!(ITEM_CATEGORIES as readonly unknown[]).includes(e.category)) p.push(`category 只能是 ${ITEM_CATEGORIES.join('、')}`)
      if (e.grade !== undefined && (!isInt(e.grade) || e.grade < 1 || e.grade > 5)) p.push('grade 要是 1～5')
      if (e.size !== undefined && (!isInt(e.size) || e.size < 0 || e.size > 4)) p.push('size 要是 0～4')
      if (e.legal !== undefined && !(LEGALITIES as readonly unknown[]).includes(e.legal)) p.push(`legal 只能是 ${LEGALITIES.join('、')}`)
      if (e.price !== undefined && !(isInt(e.price) && e.price >= 0)) p.push('price 要是 0 以上的整數')
      if (e.weight !== undefined && !(typeof e.weight === 'number' && e.weight >= 0)) p.push('weight 要是 0 以上的數字')
      if (e.tags !== undefined && !(Array.isArray(e.tags) && e.tags.every(isText))) p.push('tags 要是標籤的陣列')
      if (e.consumable !== undefined && typeof e.consumable !== 'boolean') p.push('consumable 要是布林值')
      if (e.available !== undefined) p.push(...availableProblems(e.available))
      if (e.drone !== undefined) p.push(...droneProblems(e.drone))
      if (e.style_pick !== undefined) p.push(...stylePickProblems(e.style_pick))
      // 服裝怎麼穿：covers、exposure、long（M7-small-16；只有服裝能寫）
      p.push(...clothingWearProblems(e))
      if (e.effects !== undefined && !Array.isArray(e.effects)) p.push('effects 要是陣列')
      else if (e.effects !== undefined && e.category !== 'accessory' && e.category !== 'tool') p.push('effects 只有飾品與工具能寫（飾品戴著、工具放在背包裡就一直生效；0ic）；武器與護甲的 effects 寫在設計圖與零件上')
      if (e.use !== undefined) p.push(...itemUseProblems(e.use))
      return p
    },
    fill: fillItem,
    // 背包種類的第一個（效果 item、條件 has_item 先找它；M7-engine-D）
    bag: true,
    refs: (e) => availableRefs(e.available),
    // 寫到的風格（M7-small-7；查不到只警告）：style_pick 的 from，與飾品的 style.tag（features/gear 讀的 { tag, value }）
    styles: (e) => {
      const out: Array<[string, string]> = Array.isArray(e.style_pick?.from) ? e.style_pick.from.map((s, i): [string, string] => [`style_pick.from[${i}]`, s]) : []
      const tag = styleTagOf((e as Record<string, unknown>).style)
      if (tag) out.push(['style.tag', tag])
      return out
    },
  })

  const CREATION_INTS = ['attr_free', 'attr_max', 'attr_min', 'skill_points', 'skill_max', 'perk_points', 'perk_max', 'flaw_max', 'min_age', 'start_money'] as const
  content.defineKind<CreationRuleEntry>({
    kind: 'creation_rule', owner: 'core', overridable: true,
    validate: (e) => [
      ...(Array.isArray(e.attr_array) && e.attr_array.length === ATTR_IDS.length && e.attr_array.every(isInt) ? [] : [`attr_array 要是 ${ATTR_IDS.length} 個整數`]),
      ...CREATION_INTS.filter((f) => !isInt(e[f]) || (e[f] as number) < 0).map((f) => `${f} 要是 0 以上的整數`),
      ...(['gear_points', 'cyber_point_cash', 'gear_point_cash'] as const).filter((f) => e[f] !== undefined && (!isInt(e[f]) || (e[f] as number) < 0)).map((f) => `${f} 要是 0 以上的整數`),
      ...(isInt(e.min_age) && e.min_age < 18 ? ['min_age 不能低於 18：所有角色都是成年人'] : []),
      // 建角的義體與裝備點數（features/creation 讀；沒寫用它的預設）：價錢與倍率要是大於 0 的數字，等級上限 1～5 的整數，類別是字串的陣列
      ...(['cyber_point_price', 'cyber_install_mult', 'gear_point_price'] as const).filter((f) => e[f] !== undefined && !(typeof e[f] === 'number' && Number.isFinite(e[f]) && (e[f] as number) > 0)).map((f) => `${f} 要是大於 0 的數字`),
      ...(e.gear_grade_max !== undefined && !(isInt(e.gear_grade_max) && e.gear_grade_max >= 1 && e.gear_grade_max <= 5) ? ['gear_grade_max 要是 1～5 的整數'] : []),
      ...(e.gear_kinds !== undefined && !(Array.isArray(e.gear_kinds) && e.gear_kinds.every(isText)) ? ['gear_kinds 要是類別的字串陣列'] : []),
      ...(e.look === undefined ? [] : lookRuleProblems(e.look)),
    ],
  })

  content.defineKind({
    kind: 'effect_cap', owner: 'core', overridable: true,
    validate: (e) => (isRecord(e.by_grade) && ['1', '2', '3', '4', '5'].every((g) => isInt((e.by_grade as Record<string, unknown>)[g])) ? [] : ['by_grade 要有 1～5 五個等級的整數']),
  })

  content.defineKind<ActionKindEntry>({
    kind: 'action_kind', owner: 'core', overridable: true,
    validate: (e) => {
      const p: string[] = []
      if (!isText(e.name)) p.push('要有 name')
      if (!isAttr(e.attr)) p.push(`attr 只能是 ${ATTR_IDS.join('、')}`)
      if (e.skill !== undefined && !isId(e.skill)) p.push('skill 要是基本功的 id')
      if (!(DC_TIER_IDS as readonly unknown[]).includes(e.dc)) p.push(`dc 只能是 ${DC_TIER_IDS.join('、')}`)
      if (!isInt(e.minutes) || e.minutes < 0 || !isInt(e.max_minutes) || e.max_minutes < (e.minutes as number)) p.push('minutes 與 max_minutes 要是整數，而且 max_minutes 不小於 minutes')
      if (e.tags !== undefined && !(Array.isArray(e.tags) && e.tags.every(isText))) p.push('tags 要是標籤的陣列')
      if (e.requires !== undefined && !isRecord(e.requires)) p.push('requires 要是一個條件')
      if (e.requires !== undefined && !isText(e.blocked_text)) p.push('有 requires 就要寫 blocked_text（擋住時給玩家看的句子）')
      const hintProblems = (hint: unknown, at: string) => {
        if (!isRecord(hint)) return void p.push(`${at} 要是一個物件`)
        for (const [k, list] of Object.entries(hint)) {
          if (!(HINT_KEYS as readonly string[]).includes(k)) p.push(`${at}.${k}：只能是 ${HINT_KEYS.join('、')}`)
          else if (!Array.isArray(list) || list.some((x) => !isRecord(x) || typeof x.kind !== 'string')) p.push(`${at}.${k}：要是效果的陣列`)
        }
      }
      if (e.chain !== undefined && !isId(e.chain)) p.push('chain 要是任務鏈的 id')
      if (e.owner !== undefined && !isId(e.owner)) p.push('owner 要是功能的 id')
      if (e.hint_note !== undefined && !(isRecord(e.hint_note) && Object.entries(e.hint_note).every(([key, v]) => (HINT_KEYS as readonly string[]).includes(key) && isText(v)))) p.push(`hint_note 的鍵只能是 ${HINT_KEYS.join('、')}，值是一段字`)
      if (e.hint !== undefined) hintProblems(e.hint, 'hint')
      if (e.hint_by_grade !== undefined) {
        if (!isRecord(e.hint_by_grade)) p.push('hint_by_grade 要是一個物件')
        else for (const [g, hint] of Object.entries(e.hint_by_grade)) {
          if (!['2', '3', '4', '5'].includes(g)) p.push(`hint_by_grade.${g}：等級只能是 2～5`)
          else hintProblems(hint, `hint_by_grade.${g}`)
        }
      }
      return p
    },
    refs: (e) => (e.skill ? [['skill', e.skill]] : []),
  })
}
