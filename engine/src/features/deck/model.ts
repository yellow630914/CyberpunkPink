// L6 功能 deck：資料的型別、內容種類的格式檢查、角色身上的 ext.deck 怎麼讀與寫、規則表 deck_rule。
// 規格：CYBERSPACE 4.2、4.3 節；ITEMS 11.1、11.9 節；DATA 7.3、7.4 節；dev/adr/0018 第三節（甲板在 M3 是一件成品）。
// 內容種類：deck（成品格式，暫定）、construct（構裝）、skin（化身的穿著）、deck_rule（規則的數字）。
// actor.ext.deck 只經由核心的 actor.ext 變更寫；讀的時候壞掉的資料一律讀成沒有／空的，不丟錯。

import type { ContentEntry, GameState, Kernel } from '../../core'
import { INVASIVENESS, LEGALITIES, MOD_KINDS, isRecord } from '../../core'

export const OWNER = 'deck'
export const EXT = 'deck'

export const DECK_KIND = 'deck'
/**
 * 構裝體在給玩家看的句子裡的名字（0ho）：資料裡的名字已經帶「構裝體「…」」這種框的照原樣，沒有框的才包「構裝體「…」」。
 * 和 netcombat 的 constructLabel 同一個規則；功能之間不能互相 import，所以各寫一份。
 */
export const bodyLabel = (name: string): string => (/^[^「」]{1,6}「.*」$/.test(name) ? name : `構裝體「${name}」`)

export const CONSTRUCT_KIND = 'construct'
export const SKIN_KIND = 'skin'
export const RULE_KIND = 'deck_rule'
/** 快駭程式的內容種類由 features/hack 定義；這裡只認 id，沒有人定義這個種類時不收。 */
export const QUICKHACK_KIND = 'quickhack'
/** 衍生數值 master_tier（features/abilities 定義：主控的樹階；沒有人定義就不限制）。快駭程式的等級顯示用（state.ts 的 hackLevelOf）。 */
export const MASTER_TIER_STAT = 'master_tier'
/** 腳本：帶這個標籤的道具（ITEMS 5.2 節）。 */
export const SCRIPT_TAG = 'script'

/** 構裝體的特性（ITEMS 11.6 節四款；封閉的鍵）：gate_trace_5 啟動時追蹤度 +5、lasting_plus_1 持續時間 +1 回合、deep_only 深檔以上才能啟動、no_move 啟動期間不能換位、backlash_plus_10 回灌另外 +10 個百分點（天使像沒有安全限制；M7-net-gaps 第 9 項）。 */
export const BODY_TRAITS = ['gate_trace_5', 'lasting_plus_1', 'deep_only', 'no_move', 'backlash_plus_10'] as const
export type BodyTrait = (typeof BODY_TRAITS)[number]
/** 構裝體的 needs 寫法：unique:<專屬構裝>、sync>=N。 */
export const BODY_NEEDS_PATTERN = /^(unique:[A-Za-z0-9_]+|sync>=[1-6])$/
/** 構裝體佔幾個構裝槽。 */
export const BODY_SLOTS = 2

export const CONSTRUCT_CLASSES = ['weapon', 'defense', 'tool', 'hack', 'body', 'unique'] as const
export type ConstructClass = (typeof CONSTRUCT_CLASSES)[number]
/** 武器構裝的傷害類型寫法：干擾（jam）在戰鬥裡是神經加特性 jam（CYBERSPACE 6.5 節）。 */
export const WEAPON_TYPES = ['neural', 'pleasure', 'jam'] as const
export type ConstructWeaponType = (typeof WEAPON_TYPES)[number]
/**
 * 工具構裝的目標（戰鬥行動的目標種類）。ally 是自己以外的隊友；ally_self（0km-FU3）是自己或隊友（不含敵人；unit 是任何單位）；
 * ally_pinned（0km-FU3）是被釘住的隊友（退出戰鬥、不在場上的人，拆釘鉗用；被釘住的人沒有站位，adjacent 不看他）；
 * other（0km-FU3）是自己以外的任何單位，隊友或敵人（鉤索：換位）。
 */
export const TOOL_TARGETS = ['none', 'foe', 'ally', 'ally_self', 'ally_pinned', 'other', 'unit', 'self', 'foe_slot', 'ally_slot', 'overlay', 'node', 'mixed'] as const
export const SKIN_CUTS = ['female', 'male', 'femboy', 'neutral', 'custom'] as const

/** 駭入程式（admin）可以寫的管理行動：七種已經做的，加上 rewrite、scramble（W4 的新行動；這裡只認名字）。 */
export const ADMIN_KEYS = ['wall', 'breach', 'cut', 'seize', 'crack', 'wipe', 'mark', 'rewrite', 'scramble'] as const
export type AdminKey = (typeof ADMIN_KEYS)[number]

// ---- 內容的型別 ----

export interface DeckEntry extends ContentEntry {
  name: string
  desc: string
  /** 等級 1～4 */
  grade: number
  /** 構裝槽 */
  slots: number
  /** 防火牆（抵擋快駭與反駭的 DC） */
  firewall: number
  /** RAM 的加值：max 加在 ram_max、regen 加在 ram_regen */
  ram?: { max?: number; regen?: number }
  /** 散熱：潛入時每回合（戰鬥與探索）感載多消退幾點。是內海感載消退量（衍生數值 net_load_decay）的一個來源；內海的基礎消退是 0（M3 修正批） */
  cooling?: number
  brand?: string
  legal: string
  price?: number
  /** 裝進腦部時的沉溺成本（M4-cyber-deck；沒寫照規則表 cyber_rule 的 deck_sink_default，6）。features/cyberware 讀它，這裡只負責格式檢查 */
  sink_cost?: number
  /** 侵入度（沒寫是 invasive）：決定裝進腦部之後休養多久。features/cyberware 讀它 */
  invasiveness?: string
}

/**
 * 掛點 deck.source 的回答（M4-cyber-deck；dev/adr/0019 第三節）：這個人腦裡那一件甲板的數字。features/cyberware 回答，
 * 這裡只認名字與格式（功能之間不互相 import）。ready 是 false（休養中）的回答當成沒有甲板。id 沒寫時用 uid。
 */
export interface DeckSource {
  uid: string
  id?: string
  name: string
  grade: number
  slots: number
  firewall: number
  ram?: { max?: number; regen?: number }
  cooling?: number
  ready: boolean
}

declare module '../../core' {
  interface HookMap {
    /** 這個人腦裡裝著的甲板的數字（沒有就不回答）。有人掛這個掛點時，deck 的來源不再看背包（state.ts 的 rawDeck）。好幾個人回答時用第一個。 */
    'deck.source': [{ state: GameState; actor: string }, DeckSource | void]
  }
}

/** 構裝的檔位限制（0km-W2 G5）：min_gear 與 gear_mods 用。 */
export const GEAR_LIMITS = ['deep', 'full'] as const
export type GearLimit = (typeof GEAR_LIMITS)[number]

/** 帶在構裝上的「可以做的事」的一整塊（0km-W2 G1）：基本的一塊與進階（advanced）、終極（ultimate）的一塊收一樣的鍵（target、min_gear、admin 只有基本的一塊有）。 */
export type EffectList = Array<Record<string, unknown>>
export interface ModEntry {
  /** 命中時（武器）或使用時（工具）做的效果。效果可以多寫 vs（對方有其中一個單位標籤才做）、subnet（在這個子網才做）；on_attack 裡的效果還可以寫 when_tags */
  do?: EffectList
  /** 修正（修正的種類 → 數字）；武器構裝的只在拿在手上、而且用這一把時算，防護構裝的在開著時算，被動工具的裝著就算 */
  mods?: Partial<Record<string, number>>
  /** mods 只在情境的標籤有其中一個時算（例：['pin']） */
  mod_tags?: string[]
  /** 開打時掛上的戰鬥狀態：狀態 id，或 { status, turns? } */
  start_status?: Array<string | { status: string; turns?: number }>
  /** 每次用這一把攻擊之後做（命中與否） */
  on_attack?: EffectList
  /** 裝著的人每回合開始時做 */
  on_turn_start?: EffectList
  /** 過載之後做：效果陣列（每次），或 { once?: true, do: [...] }（once 是每場一次）；效果裡讀 amount: 'spent' 是閃斷之前的 RAM */
  on_overload?: EffectList | { once?: boolean; do: EffectList }
  /** 構裝體啟動時做（只有 class: body） */
  on_activate?: EffectList
  /** 看檔位的修正：deep 在深檔與全檔都算，full 只在全檔算（再加在 deep 上面）；不看等級 */
  gear_mods?: { deep?: Partial<Record<string, number>>; full?: Partial<Record<string, number>> }
  /** 對方（被打的人、問修正時的對手）有其中一個單位標籤才算：mods、gear_mods 與 do 都看 */
  vs?: string[]
  /** 戰場在這個子網（faction）才算：一個 id 或一串 id（夜鶯 nightingale、崑崙 kunlun） */
  subnet?: string | string[]
  /** 打和人重疊的東西時，遮蔽的倍率（武器）：wall 是 net_hit_wall、node 是打防火牆節點 */
  vs_overlay?: { kinds?: Array<'wall' | 'node'>; cover_mult: number }
  /** 範圍攻擊：打目標的格加相鄰一格（cells 2），或兩邊都打（cells 3） */
  area?: { cells: 2 | 3 }
  /** 這一把武器不被「停用武器」的干擾停用（破損照舊） */
  jam_immune?: boolean
  /** 干擾（type: jam）停用幾個回合（沒寫一回合） */
  jam_turns?: number
  /** 干擾一次停用幾類構裝（沒寫一類；第二類由 pick.jam2 選） */
  jam_count?: number
  /** 裝著（而且用得上）時，單位多帶的標籤（例 breaker_first、no_pin、no_sink:pleasure） */
  unit_tags?: string[]
  /** mods、gear_mods 只在「有人在看」（直播中、舞台上、人群中；核心的 audienceOf，任何級距）時才算（0km-FU3；例：彈幕的「有人在直播時傷害 +2」） */
  watched?: boolean
  /** 主動的工具（不是 passive）的 mods 也裝著就算（0km-FU3；例：還原點用出去是主動、但「拔線檢定 +2」是被動的那一半）；沒寫時主動工具的 mods 不算 */
  mods_always?: boolean
  /** 這一塊用得上時，戰場的區（origin.ext.net.region：subnet、wreck、deep……）是其中一個，追蹤度的上升減半（0km-FU3；例：最後一班 `["wreck","deep"]`） */
  trace_half?: string[]
}

export interface ConstructEntry extends ContentEntry, ModEntry {
  class: ConstructClass
  name: string
  desc?: string
  series?: string
  /** 等級 1～5（V 是具名，只從特殊任務來） */
  grade: number
  /** 佔幾個構裝槽（預設 1；構裝體 2） */
  slots?: number
  brand?: string
  legal: string
  price?: number
  // 武器
  archetype?: string
  type?: ConstructWeaponType
  ram?: number
  dice?: number | string
  /** 遠距骰（M7-engine-followups-4，import-plan T7）：距離超過 beyond 時改用 dice 顆（和 weapon_class、機甲武器的 far 一樣；等級多的骰照樣加） */
  far?: { beyond: number; dice: number }
  range?: [number, number]
  cover_mult?: number
  traits?: string[]
  // 防護
  guard?: number
  // 工具
  ap?: number
  passive?: boolean
  target?: string
  /** 工具的目標只列相鄰一格的人（0km-FU3；只有基本的一塊）：同一邊是站位差 1，對面是距離（我的格＋他的格−1）不超過 2；被釘住的人沒有站位，不看 */
  adjacent?: boolean
  /** 檔位限制（只有基本的一塊）：武器的攻擊行動與工具行動要這個檔位以上才能用，防護與被動的修正檔位不夠時不給 */
  min_gear?: GearLimit
  // 駭入程式（M3-netadmin 讀）：{ <管理行動的名字>: 數字、數字陣列，或 { ram?, bonus?, levels?, slots?, turns?, amount?, targets?, fail_trace? } }
  admin?: Partial<Record<AdminKey, unknown>>
  // 構裝體（M6-construct；ITEMS 11.6 節）
  /** 耐久：一個數，或「等級 → 耐久」的陣列（第 1 項是 I 級；比陣列長的取最後一項） */
  durability?: number | number[]
  /** 構裝體自己的防護（加在機體的護甲上） */
  guard_bonus?: number
  /** 構裝體的武器：一件武器構裝的 id，或內嵌的一筆 */
  weapon?: string | BodyWeaponDef
  /** 啟動要的條件：unique:<專屬構裝的 id 或系列>、sync>=N（沒寫是 ['unique:cockpit']） */
  needs?: string[]
  /** 送修的價（表上的修復費）；沒寫照規則表 body_repair 算 */
  repair_fee?: number
  /** 修理係數（CRAFTING 15.2 節的牌子係數；沒寫是 1） */
  repair_coef?: number
  // 共通
  advanced?: ModEntry | null
  ultimate?: ModEntry | null
  quirk?: unknown
}

/** 內嵌的構裝體武器（DATA 7.3 節的 weapon 欄）。 */
export interface BodyWeaponDef {
  name: string
  dice: number | string
  type: ConstructWeaponType
  ram: number
  range?: [number, number]
  archetype?: string
  cover_mult?: number
  traits?: string[]
  /** 構裝體武器命中時做的效果（和武器構裝的 do 一樣） */
  do?: EffectList
  /** 範圍攻擊（和武器構裝的 area 一樣） */
  area?: { cells: 2 | 3 }
}

export interface SkinEntry extends ContentEntry {
  name: string
  /** 風格：DATA 7.4 節寫成標籤字串加 style_value（1～5）；也收 { tag, value }（M4-scene-net 工單的寫法）。空白 SKIN 標籤是 custom */
  style?: string | { tag: string; value: number }
  style_value?: number
  /** 曝露度 0～3；空白 SKIN 寫 custom（讀成 0） */
  exposure?: number | 'custom'
}

// ---- 規則表 deck_rule ----

export interface GradeBonus {
  hit: number
  dice: number
}

export interface DeckRules {
  /** 構裝等級的加值（ITEMS 11.1 節）：鍵是等級 1～5 */
  grade_bonus: Record<number, GradeBonus>
  /** 腳本最多帶「甲板等級 ＋ 這個數」支（ITEMS 5.2 節） */
  script_extra: number
  /** 裝上或卸下一件構裝花幾分鐘（ITEMS 11.9 節） */
  swap_minutes: number
  /** 每回合 RAM 回復的基本值（NETRUNNING 第 1 節） */
  ram_regen: number
  /**
   * 構裝等級高過甲板時，是不是照甲板的等級算加值。ITEMS 11.9 節只寫了快駭程式「照甲板的等級跑」（由 features/hack 做），
   * 構裝沒有寫；M3 預設不夾（M3-deck 驗收：II 級甲板上的 III 級步槍照 III 級算），資料要夾就把它設成 true。
   */
  cap_construct_grade: boolean
  /** 帶潛一次最多借幾槽（NETRUNNING 第 3 節「帶潛」；M7-netrun-ext 第一節；暫定 2）：1～8 */
  carry_slots: number
}

export const DEFAULT_DECK_RULES: DeckRules = {
  grade_bonus: { 1: { hit: 0, dice: 0 }, 2: { hit: 1, dice: 0 }, 3: { hit: 1, dice: 1 }, 4: { hit: 2, dice: 2 }, 5: { hit: 2, dice: 2 } },
  script_extra: 1,
  swap_minutes: 1,
  ram_regen: 2,
  cap_construct_grade: true,
  carry_slots: 2,
}

const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v)
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
export const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0

function gradeBonusProblems(v: unknown): string[] {
  if (!isRecord(v)) return ['grade_bonus 要是「等級 → { hit, dice }」']
  const p: string[] = []
  for (const [g, b] of Object.entries(v)) {
    if (!/^[1-5]$/.test(g)) p.push(`grade_bonus.${g}：等級只能是 1～5`)
    else if (!(isRecord(b) && isInt(b.hit) && isInt(b.dice) && b.dice >= 0)) p.push(`grade_bonus.${g} 要是 { hit: 整數, dice: 0 以上的整數 }`)
  }
  return p
}

export function ruleProblems(e: Record<string, unknown>): string[] {
  const p: string[] = []
  if (e.grade_bonus !== undefined) p.push(...gradeBonusProblems(e.grade_bonus))
  for (const f of ['script_extra', 'swap_minutes', 'ram_regen'] as const) if (e[f] !== undefined && !(isInt(e[f]) && (e[f] as number) >= 0)) p.push(`${f} 要是 0 以上的整數`)
  if (e.cap_construct_grade !== undefined && typeof e.cap_construct_grade !== 'boolean') p.push('cap_construct_grade 要是布林值')
  if (e.carry_slots !== undefined && !(isInt(e.carry_slots) && e.carry_slots >= 1 && e.carry_slots <= 8)) p.push('carry_slots 要是 1～8 的整數')
  if (e.body_repair !== undefined) p.push(...bodyRepairProblems(e.body_repair))
  return p
}

// ---- 構裝體的修復（規則表 deck_rule 的 body_repair；ITEMS 11.6 節、CRAFTING 15.2 節；M6-construct） ----

/**
 * per_point 每點耐久的修理費（等級 → 數，I 12、II 40、III 130、IV 480）；factor 乘上去的係數（0.5：程式不吃板材與零件）；round 四捨五入到幾位（10）；
 * self_pct 自己修付送修價的幾 %（50）；minutes 修一次要多久（一個晚上，480）；dc_base、dc_per_grade 自己修的介面檢定 DC ＝ dc_base ＋ 級 × dc_per_grade（10、2）。
 * 暫定：不併進 DeckRules（資料檔 deck_rule 的逐格對照還沒有這一欄；M6-data-rules 補資料時再決定），讀它用 bodyRepairRules。
 */
export interface BodyRepairRules {
  per_point: Record<number, number>
  factor: number
  round: number
  self_pct: number
  minutes: number
  dc_base: number
  dc_per_grade: number
  /** 原廠修：表價（送修價）× factory_mult（1.5；M7-net-gaps 第 8 項），當場修好 */
  factory_mult: number
}

export const DEFAULT_BODY_REPAIR: BodyRepairRules = {
  per_point: { 1: 12, 2: 40, 3: 130, 4: 480, 5: 480 }, factor: 0.5, round: 10, self_pct: 50, minutes: 480, dc_base: 10, dc_per_grade: 2, factory_mult: 1.5,
}

const BODY_REPAIR_KEYS = ['per_point', 'factor', 'round', 'self_pct', 'minutes', 'dc_base', 'dc_per_grade', 'factory_mult']

export function bodyRepairProblems(v: unknown): string[] {
  if (!isRecord(v)) return [`body_repair 要是 { ${BODY_REPAIR_KEYS.join('、')} }`]
  const p: string[] = []
  for (const key of Object.keys(v)) if (!BODY_REPAIR_KEYS.includes(key)) p.push(`body_repair.${key}：沒有這個欄位（可以寫的：${BODY_REPAIR_KEYS.join('、')}）`)
  if (v.per_point !== undefined) {
    if (!isRecord(v.per_point)) p.push('body_repair.per_point 要是「等級 → 每點耐久的修理費」')
    else for (const [g, n] of Object.entries(v.per_point)) if (!/^[1-5]$/.test(g) || !(isInt(n) && n >= 0)) p.push(`body_repair.per_point.${g}：等級要是 1～5，費用要是 0 以上的整數`)
  }
  if (v.factor !== undefined && !(isNum(v.factor) && v.factor >= 0 && v.factor <= 10)) p.push('body_repair.factor 要是 0～10 的數字')
  if (v.round !== undefined && !(isInt(v.round) && v.round >= 1)) p.push('body_repair.round 要是 1 以上的整數')
  if (v.self_pct !== undefined && !(isInt(v.self_pct) && v.self_pct >= 0 && v.self_pct <= 100)) p.push('body_repair.self_pct 要是 0～100 的整數')
  if (v.minutes !== undefined && !(isInt(v.minutes) && v.minutes >= 0 && v.minutes <= 1440)) p.push('body_repair.minutes 要是 0～1440 的整數')
  for (const f of ['dc_base', 'dc_per_grade'] as const) if (v[f] !== undefined && !(isInt(v[f]) && (v[f] as number) >= 0 && (v[f] as number) <= 40)) p.push(`body_repair.${f} 要是 0～40 的整數`)
  if (v.factory_mult !== undefined && !(isNum(v.factory_mult) && v.factory_mult >= 1 && v.factory_mult <= 10)) p.push('body_repair.factory_mult 要是 1～10 的數字')
  return p
}

/** 現在生效的構裝體修復規則：資料（deck_rule/default 的 body_repair）有寫、格式沒壞的蓋掉預設。 */
export function bodyRepairRules(k: Pick<Kernel, 'content'>): BodyRepairRules {
  const out: BodyRepairRules = { ...DEFAULT_BODY_REPAIR, per_point: { ...DEFAULT_BODY_REPAIR.per_point } }
  const e = k.content.hasKind(RULE_KIND) ? k.content.get<ContentEntry & Record<string, unknown>>(RULE_KIND, 'default') : undefined
  const v = e?.body_repair
  if (!isRecord(v) || bodyRepairProblems(v).length > 0) return out
  if (isRecord(v.per_point)) for (const [g, n] of Object.entries(v.per_point)) out.per_point[Number(g)] = n as number
  for (const f of ['factor', 'round', 'self_pct', 'minutes', 'dc_base', 'dc_per_grade', 'factory_mult'] as const) if (v[f] !== undefined) out[f] = v[f] as number
  return out
}

/** 規則的數字：資料（deck_rule/default）有寫、而且格式沒壞的欄位蓋掉內建的預設。 */
export function deckRules(k: Pick<Kernel, 'content'>): DeckRules {
  const out: DeckRules = { ...DEFAULT_DECK_RULES, grade_bonus: { ...DEFAULT_DECK_RULES.grade_bonus } }
  const e = k.content.get<ContentEntry & Record<string, unknown>>(RULE_KIND, 'default')
  if (!e) return out
  const bad = new Set(ruleProblems(e).map((m) => m.split(/[ .：]/)[0]))
  if (e.grade_bonus !== undefined && !bad.has('grade_bonus')) {
    for (const [g, b] of Object.entries(e.grade_bonus as Record<string, GradeBonus>)) out.grade_bonus[Number(g)] = { hit: b.hit, dice: b.dice }
  }
  for (const f of ['script_extra', 'swap_minutes', 'ram_regen'] as const) if (e[f] !== undefined && !bad.has(f)) out[f] = e[f] as number
  if (e.cap_construct_grade !== undefined && !bad.has('cap_construct_grade')) out.cap_construct_grade = e.cap_construct_grade as boolean
  if (e.carry_slots !== undefined && !bad.has('carry_slots')) out.carry_slots = e.carry_slots as number
  return out
}

/** 等級的加值：等級 5 以上用表上最高的那一級。 */
export function gradeBonus(rules: DeckRules, grade: number): GradeBonus {
  for (let g = Math.max(1, Math.min(5, Math.floor(grade))); g >= 1; g--) if (rules.grade_bonus[g]) return rules.grade_bonus[g]!
  return { hit: 0, dice: 0 }
}

// ---- 內容種類的格式檢查 ----

export function deckProblems(e: Record<string, unknown>): string[] {
  const p: string[] = []
  if (!isText(e.name)) p.push('要有 name')
  if (!isText(e.desc)) p.push('要有 desc（完整的句子）')
  if (!(isInt(e.grade) && e.grade >= 1 && e.grade <= 4)) p.push('grade 要是 1～4')
  if (!(isInt(e.slots) && e.slots >= 0 && e.slots <= 32)) p.push('slots（構裝槽）要是 0～32 的整數')
  if (!(isInt(e.firewall) && e.firewall >= 0)) p.push('firewall 要是 0 以上的整數')
  if (e.ram !== undefined) {
    if (!isRecord(e.ram)) p.push('ram 要是 { max?, regen? }')
    else for (const f of ['max', 'regen']) if (e.ram[f] !== undefined && !(isInt(e.ram[f]) && (e.ram[f] as number) >= 0)) p.push(`ram.${f} 要是 0 以上的整數`)
  }
  if (e.cooling !== undefined && !(isInt(e.cooling) && e.cooling >= 0)) p.push('cooling 要是 0 以上的整數')
  if (e.brand !== undefined && !isText(e.brand)) p.push('brand 要是字串')
  if (!(LEGALITIES as readonly unknown[]).includes(e.legal)) p.push(`legal 只能是 ${LEGALITIES.join('、')}`)
  if (e.price !== undefined && !(isInt(e.price) && e.price >= 0)) p.push('price 要是 0 以上的整數')
  if (e.sink_cost !== undefined && !(isInt(e.sink_cost) && e.sink_cost >= 0 && e.sink_cost <= 100)) p.push('sink_cost（裝進腦部的沉溺成本）要是 0～100 的整數')
  if (e.invasiveness !== undefined && !(INVASIVENESS as readonly unknown[]).includes(e.invasiveness)) p.push(`invasiveness（侵入度）只能是 ${INVASIVENESS.join('、')}`)
  return p
}

function modsProblems(v: unknown, at: string): string[] {
  if (!isRecord(v)) return [`${at} 要是 { 修正的種類: 數字 }`]
  const p: string[] = []
  for (const [key, n] of Object.entries(v)) {
    if (!(MOD_KINDS as readonly string[]).includes(key)) p.push(`${at}.${key}：只能是 ${MOD_KINDS.join('、')}`)
    else if (!isNum(n) || n === 0) p.push(`${at}.${key} 要是不為 0 的數字`)
  }
  return p
}

/**
 * 效果多帶的「條件」鍵（0km-W2 G2、G7、G9）：vs（單位標籤的字串陣列）、subnet（字串或字串陣列）、when_tags（只有 on_attack 讀；字串陣列）。
 * 它們不是核心效果的欄位，格式檢查與執行效果之前要拿掉（netcombat/construct.ts 的 stripEffectMeta 做同一件事）。
 * combat 的 check 效果自己有 vs（不是字串陣列），所以 vs 只有是字串陣列時才當條件。
 */
const textList = (v: unknown): v is string[] => Array.isArray(v) && v.length > 0 && v.every(isText)

function effectListProblems(k: Pick<Kernel, 'battle'>, v: unknown, at: string, whenTags: boolean): string[] {
  if (!Array.isArray(v)) return k.battle.effectProblems(v).map((m) => `${at}：${m}`)
  const p: string[] = []
  const clean: Array<Record<string, unknown>> = []
  v.forEach((raw, i) => {
    if (!isRecord(raw)) {
      clean.push(raw as never)
      return
    }
    const e = { ...raw }
    if (Array.isArray(e.vs)) {
      if (!textList(e.vs)) p.push(`${at}[${i}].vs 要是單位標籤的字串陣列`)
      delete e.vs
    }
    if (e.subnet !== undefined && (Array.isArray(e.subnet) || typeof e.subnet === 'string')) {
      if (!(isText(e.subnet) || textList(e.subnet))) p.push(`${at}[${i}].subnet 要是子網的 id（字串或字串陣列）`)
      delete e.subnet
    }
    if (e.when_tags !== undefined) {
      if (!whenTags) p.push(`${at}[${i}].when_tags 只有 on_attack 裡的效果能寫`)
      else if (!textList(e.when_tags)) p.push(`${at}[${i}].when_tags 要是標籤的字串陣列`)
      delete e.when_tags
    }
    clean.push(e)
  })
  return [...p, ...k.battle.effectProblems(clean).map((m) => `${at}：${m}`)]
}

const BLOCK_KEYS = ['do', 'mods', 'mod_tags', 'start_status', 'on_attack', 'on_turn_start', 'on_overload', 'on_activate', 'gear_mods', 'vs', 'subnet', 'vs_overlay', 'area', 'jam_immune', 'jam_turns', 'jam_count', 'unit_tags', 'watched', 'mods_always', 'trace_half']
/** 基本的一塊多收、進階與終極不收的鍵。 */
const BASIC_ONLY_KEYS = ['target', 'adjacent', 'min_gear', 'admin']

const areaProblems = (v: unknown, at: string): string[] => (isRecord(v) && Object.keys(v).every((x) => x === 'cells') && (v.cells === 2 || v.cells === 3) ? [] : [`${at} 要是 { cells: 2 或 3 }`])

/**
 * 一整塊（基本的一塊在構裝本身，進階與終極各一塊）的格式檢查。prefix 是訊息的前綴（基本的一塊是空的，進階是 'advanced.'）；
 * cls 是構裝的 class：area、vs_overlay、jam_* 只有武器（與 area 加上構裝體）、on_activate 只有構裝體能寫。
 */
function blockProblems(k: Pick<Kernel, 'battle'>, e: Record<string, unknown>, prefix: string, cls: unknown): string[] {
  const p: string[] = []
  const at = (key: string): string => `${prefix}${key}`
  if (e.do !== undefined) p.push(...effectListProblems(k, e.do, at('do'), false))
  if (e.mods !== undefined) p.push(...modsProblems(e.mods, at('mods')))
  if (e.mod_tags !== undefined && !textList(e.mod_tags)) p.push(`${at('mod_tags')} 要是標籤的字串陣列（不能是空的）`)
  if (e.start_status !== undefined) {
    const v = e.start_status
    if (!Array.isArray(v) || v.length === 0) p.push(`${at('start_status')} 要是狀態的陣列（狀態 id，或 { status, turns? }）`)
    else {
      v.forEach((s, i) => {
        if (isText(s)) return
        if (!(isRecord(s) && isText(s.status) && Object.keys(s).every((x) => x === 'status' || x === 'turns') && (s.turns === undefined || (isInt(s.turns) && s.turns >= 1)))) p.push(`${at('start_status')}[${i}] 要是狀態 id，或 { status, turns?（1 以上的整數） }`)
      })
    }
  }
  for (const key of ['on_attack', 'on_turn_start', 'on_activate'] as const) if (e[key] !== undefined) p.push(...effectListProblems(k, e[key], at(key), key === 'on_attack'))
  if (e.on_activate !== undefined && cls !== 'body') p.push(`${at('on_activate')} 只有構裝體（class: body）能寫`)
  if (e.on_overload !== undefined) {
    const v = e.on_overload
    if (isRecord(v) && !Array.isArray(v)) {
      for (const key of Object.keys(v)) if (key !== 'once' && key !== 'do') p.push(`${at('on_overload')}.${key} 不是可以用的鍵（只有 once、do）`)
      if (v.once !== undefined && typeof v.once !== 'boolean') p.push(`${at('on_overload')}.once 要是布林值`)
      if (v.do === undefined) p.push(`${at('on_overload')}.do 要有（效果的陣列）`)
      else p.push(...effectListProblems(k, v.do, at('on_overload.do'), false))
    } else p.push(...effectListProblems(k, v, at('on_overload'), false))
  }
  if (e.gear_mods !== undefined) {
    const v = e.gear_mods
    if (!isRecord(v)) p.push(`${at('gear_mods')} 要是 { deep?: mods, full?: mods }`)
    else {
      for (const key of Object.keys(v)) {
        if (key !== 'deep' && key !== 'full') p.push(`${at('gear_mods')}.${key} 不是可以用的鍵（只有 deep、full）`)
        else p.push(...modsProblems(v[key], at(`gear_mods.${key}`)))
      }
    }
  }
  if (e.vs !== undefined && !textList(e.vs)) p.push(`${at('vs')} 要是單位標籤的字串陣列（對方有其中一個才算）`)
  if (e.subnet !== undefined && !(isText(e.subnet) || textList(e.subnet))) p.push(`${at('subnet')} 要是子網的 id（字串或字串陣列）`)
  if (e.unit_tags !== undefined && !textList(e.unit_tags)) p.push(`${at('unit_tags')} 要是標籤的字串陣列`)
  for (const key of ['watched', 'mods_always'] as const) if (e[key] !== undefined && typeof e[key] !== 'boolean') p.push(`${at(key)} 要是布林值`)
  if (e.mods_always !== undefined && cls !== 'tool') p.push(`${at('mods_always')} 只有工具構裝能寫（武器、防護、被動工具的 mods 本來就照各自的規則算）`)
  if (e.trace_half !== undefined && !textList(e.trace_half)) p.push(`${at('trace_half')} 要是區的 id 的字串陣列（例：["wreck", "deep"]）`)
  if (e.vs_overlay !== undefined) {
    const v = e.vs_overlay
    if (cls !== 'weapon') p.push(`${at('vs_overlay')} 只有武器構裝能寫`)
    if (!(isRecord(v) && Object.keys(v).every((x) => x === 'kinds' || x === 'cover_mult') && isNum(v.cover_mult) && v.cover_mult >= 0 && (v.kinds === undefined || (Array.isArray(v.kinds) && v.kinds.length > 0 && v.kinds.every((x) => x === 'wall' || x === 'node'))))) p.push(`${at('vs_overlay')} 要是 { kinds?: ['wall', 'node'], cover_mult: 0 以上的數字 }`)
  }
  if (e.area !== undefined) {
    if (cls !== 'weapon' && cls !== 'body') p.push(`${at('area')} 只有武器構裝與構裝體能寫`)
    p.push(...areaProblems(e.area, at('area')))
  }
  if (e.jam_immune !== undefined) {
    if (cls !== 'weapon') p.push(`${at('jam_immune')} 只有武器構裝能寫`)
    if (typeof e.jam_immune !== 'boolean') p.push(`${at('jam_immune')} 要是布林值`)
  }
  for (const key of ['jam_turns', 'jam_count'] as const) {
    if (e[key] === undefined) continue
    if (cls !== 'weapon') p.push(`${at(key)} 只有武器構裝能寫`)
    if (!(isInt(e[key]) && (e[key] as number) >= 1 && (e[key] as number) <= (key === 'jam_turns' ? 6 : 3))) p.push(`${at(key)} 要是 1～${key === 'jam_turns' ? 6 : 3} 的整數`)
  }
  return p
}

function tierProblems(k: Pick<Kernel, 'battle'>, v: unknown, name: string, cls: unknown): string[] {
  if (v === null || v === undefined) return []
  if (!isRecord(v)) return [`${name} 要是 { ${BLOCK_KEYS.join('、')} }（或 null）`]
  const p: string[] = []
  for (const key of Object.keys(v)) {
    if (BASIC_ONLY_KEYS.includes(key)) p.push(`${name}.${key} 只有基本的一塊（構裝本身）能寫，進階與終極不收`)
    else if (!BLOCK_KEYS.includes(key)) p.push(`${name}.${key} 不是可以用的鍵（可以寫的：${BLOCK_KEYS.join('、')}）`)
  }
  return [...p, ...blockProblems(k, v, `${name}.`, cls)]
}

function adminProblems(v: unknown): string[] {
  if (!isRecord(v)) return ['admin 要是 { 管理行動的名字: 數字、數字陣列或欄位表 }']
  const p: string[] = []
  for (const [key, n] of Object.entries(v)) {
    if (!(ADMIN_KEYS as readonly string[]).includes(key)) p.push(`admin.${key}：管理行動只有 ${ADMIN_KEYS.join('、')}`)
    else if (!(isNum(n) || isRecord(n) || (Array.isArray(n) && n.every(isNum)))) p.push(`admin.${key} 要是數字、數字陣列，或 { ram?, bonus?, levels?, slots?, turns?, amount?, targets?, fail_trace? }`)
  }
  return p
}

const parseDice = (v: unknown): boolean => (isInt(v) && v >= 1) || (typeof v === 'string' && /^[1-9]\d*d6$/.test(v))
/** 骰數：整數，或「Nd6」的寫法（DATA 7.3 節的範例）。 */
export const diceOf = (v: unknown): number | undefined => (isInt(v) && v >= 1 ? v : typeof v === 'string' && /^[1-9]\d*d6$/.test(v) ? Number(v.slice(0, -2)) : undefined)

/** 內嵌的構裝體武器的格式檢查（武器構裝的欄位的子集）。 */
function bodyWeaponProblems(k: Pick<Kernel, 'battle'>, w: unknown): string[] {
  if (typeof w === 'string') return isText(w) ? [] : ['weapon 要是武器構裝的 id（不是空字串）']
  if (!isRecord(w)) return ['weapon 要是一件武器構裝的 id，或 { name, dice, type, ram, range?, archetype?, cover_mult?, traits?, do?, area? }']
  const p: string[] = []
  const keys = ['name', 'dice', 'type', 'ram', 'range', 'archetype', 'cover_mult', 'traits', 'do', 'area']
  for (const key of Object.keys(w)) if (!keys.includes(key)) p.push(`weapon.${key}：沒有這個欄位（可以寫的：${keys.join('、')}）`)
  if (!isText(w.name)) p.push('weapon.name 要有名字')
  if (!parseDice(w.dice)) p.push('weapon.dice 要是 1 以上的整數，或「Nd6」')
  if (!(WEAPON_TYPES as readonly unknown[]).includes(w.type)) p.push(`weapon.type 只能是 ${WEAPON_TYPES.join('、')}`)
  if (!(isInt(w.ram) && w.ram >= 0)) p.push('weapon.ram 要是 0 以上的整數')
  if (w.range !== undefined && !(Array.isArray(w.range) && w.range.length === 2 && w.range.every(isInt) && (w.range[0] as number) >= 1 && (w.range[0] as number) <= (w.range[1] as number) && (w.range[1] as number) <= 7)) p.push('weapon.range 要是 [近, 遠]，在 1～7 之間')
  if (w.archetype !== undefined && !isText(w.archetype)) p.push('weapon.archetype 要是 weapon_class 的 id')
  if (w.cover_mult !== undefined && !(isNum(w.cover_mult) && w.cover_mult >= 0)) p.push('weapon.cover_mult 要是 0 以上的數字')
  if (w.traits !== undefined && !(Array.isArray(w.traits) && w.traits.every(isText))) p.push('weapon.traits 要是特性的字串陣列')
  if (w.do !== undefined) p.push(...effectListProblems(k, w.do, 'weapon.do', false))
  if (w.area !== undefined) p.push(...areaProblems(w.area, 'weapon.area'))
  return p
}

/** 構裝體（class: body；ITEMS 11.6 節、DATA 7.3 節）的欄位：耐久、防護加值、武器、啟動條件、修復費、四款特性。 */
function bodyProblems(k: Pick<Kernel, 'battle'>, e: Record<string, unknown>): string[] {
  const p: string[] = []
  // 欄位都不是載入時必填（舊的資料與別的工單的測試只寫 class: body）：沒寫耐久或武器的構裝體，net_body 說「資料不完整」、啟動不了
  const d = e.durability
  if (Array.isArray(d)) {
    if (!(d.length >= 1 && d.length <= 5 && d.every((n) => isInt(n) && n >= 1))) p.push('durability 的陣列要是 1～5 項、每一項 1 以上的整數（第 1 項是 I 級）')
  } else if (d !== undefined && !(isInt(d) && d >= 1)) p.push('durability 要是 1 以上的整數，或「等級 → 耐久」的陣列')
  if (e.guard_bonus !== undefined && !(isInt(e.guard_bonus) && e.guard_bonus >= 0 && e.guard_bonus <= 20)) p.push('guard_bonus 要是 0～20 的整數')
  if (e.weapon !== undefined) p.push(...bodyWeaponProblems(k, e.weapon))
  if (e.needs !== undefined) {
    if (!Array.isArray(e.needs)) p.push('needs 要是字串的陣列（例：["unique:cockpit"]）')
    else for (const n of e.needs) if (typeof n !== 'string' || !BODY_NEEDS_PATTERN.test(n)) p.push(`needs「${String(n)}」：只能寫 unique:<專屬構裝> 或 sync>=N`)
  }
  if (e.repair_fee !== undefined && !(isInt(e.repair_fee) && e.repair_fee >= 0)) p.push('repair_fee 要是 0 以上的整數')
  if (e.repair_coef !== undefined && !(isNum(e.repair_coef) && e.repair_coef > 0)) p.push('repair_coef 要是大於 0 的數字')
  if (e.slots !== undefined && e.slots !== BODY_SLOTS) p.push(`構裝體佔 ${BODY_SLOTS} 個構裝槽（slots 不寫或寫 ${BODY_SLOTS}）`)
  if (e.traits !== undefined) {
    if (!Array.isArray(e.traits)) p.push(`traits 要是特性的字串陣列（只有 ${BODY_TRAITS.join('、')}）`)
    else {
      for (const t of e.traits) if (!(BODY_TRAITS as readonly unknown[]).includes(t)) p.push(`traits「${String(t)}」：構裝體只有 ${BODY_TRAITS.join('、')} 這 ${BODY_TRAITS.length} 款特性`)
      if (new Set(e.traits).size !== e.traits.length) p.push('traits 不能重複')
    }
  }
  return p
}

export function constructProblems(k: Pick<Kernel, 'battle'>, e: Record<string, unknown>): string[] {
  const p: string[] = []
  if (!(CONSTRUCT_CLASSES as readonly unknown[]).includes(e.class)) p.push(`class 只能是 ${CONSTRUCT_CLASSES.join('、')}`)
  if (!isText(e.name)) p.push('要有 name')
  if (e.series !== undefined && !isText(e.series)) p.push('series 要是字串')
  if (!(isInt(e.grade) && e.grade >= 1 && e.grade <= 5)) p.push('grade 要是 1～5')
  if (e.slots !== undefined && !(isInt(e.slots) && e.slots >= 1 && e.slots <= 4)) p.push('slots（佔幾個構裝槽）要是 1～4')
  if (e.brand !== undefined && !isText(e.brand)) p.push('brand 要是字串')
  if (!(LEGALITIES as readonly unknown[]).includes(e.legal)) p.push(`legal 只能是 ${LEGALITIES.join('、')}`)
  if (e.price !== undefined && !(isInt(e.price) && e.price >= 0)) p.push('price 要是 0 以上的整數')
  if (e.class === 'weapon') {
    if (!isText(e.archetype)) p.push('武器要寫 archetype（weapon_class 的 id）')
    if (!(WEAPON_TYPES as readonly unknown[]).includes(e.type)) p.push(`type 只能是 ${WEAPON_TYPES.join('、')}`)
    if (!(isInt(e.ram) && e.ram >= 0)) p.push('ram 要是 0 以上的整數（每次攻擊花幾點 RAM）')
    if (e.dice !== undefined && !parseDice(e.dice)) p.push('dice 要是 1 以上的整數，或「Nd6」')
    if (e.far !== undefined && !(isRecord(e.far) && isInt(e.far.beyond) && e.far.beyond >= 1 && e.far.beyond <= 7 && isInt(e.far.dice) && e.far.dice >= 1 && e.far.dice <= 30)) p.push('far 要是 { beyond: 1～7, dice: 1～30 }（距離超過 beyond 時改用的骰數）')
    if (e.range !== undefined && !(Array.isArray(e.range) && e.range.length === 2 && e.range.every(isInt) && (e.range[0] as number) >= 1 && (e.range[0] as number) <= (e.range[1] as number) && (e.range[1] as number) <= 7)) p.push('range 要是 [近, 遠]，在 1～7 之間')
    if (e.cover_mult !== undefined && !(isNum(e.cover_mult) && e.cover_mult >= 0)) p.push('cover_mult 要是 0 以上的數字')
    if (e.traits !== undefined && !(Array.isArray(e.traits) && e.traits.every(isText))) p.push('traits 要是特性的字串陣列')
  }
  if (e.class === 'body') p.push(...bodyProblems(k, e))
  if (e.class === 'defense' && !(isInt(e.guard) && e.guard >= 0)) p.push('防護要寫 guard（0 以上的整數）')
  if (e.class === 'tool') {
    if (!(isInt(e.ap) && e.ap >= 0 && e.ap <= 4)) p.push('工具要寫 ap（0～4 的整數）')
    if (!(isInt(e.ram) && e.ram >= 0)) p.push('工具要寫 ram（0 以上的整數）')
    if (e.passive !== undefined && typeof e.passive !== 'boolean') p.push('passive 要是布林值')
    if (e.target !== undefined && !(TOOL_TARGETS as readonly unknown[]).includes(e.target)) p.push(`target 只能是 ${TOOL_TARGETS.join('、')}`)
    if (e.adjacent !== undefined && typeof e.adjacent !== 'boolean') p.push('adjacent 要是布林值')
  }
  if (e.min_gear !== undefined && !(GEAR_LIMITS as readonly unknown[]).includes(e.min_gear)) p.push(`min_gear 只能是 ${GEAR_LIMITS.join('、')}`)
  if (e.admin !== undefined) p.push(...adminProblems(e.admin))
  p.push(...blockProblems(k, e, '', e.class))
  p.push(...tierProblems(k, e.advanced, 'advanced', e.class), ...tierProblems(k, e.ultimate, 'ultimate', e.class))
  return p
}

export function skinProblems(e: Record<string, unknown>): string[] {
  const p: string[] = []
  if (!isText(e.name)) p.push('要有 name')
  if (e.style !== undefined) {
    if (isRecord(e.style)) {
      if (!isText(e.style.tag)) p.push('style.tag 要是風格標籤（字串）')
      if (!(isInt(e.style.value) && e.style.value >= 1 && e.style.value <= 5)) p.push('style.value 要是 1～5')
      if (e.style_value !== undefined) p.push('style 寫成 { tag, value } 時不用再寫 style_value')
    } else if (!isText(e.style)) p.push('style 要是字串')
  }
  if (e.style_value !== undefined && !(isInt(e.style_value) && e.style_value >= 1 && e.style_value <= 5)) p.push('style_value 要是 1～5')
  if (e.exposure !== undefined && e.exposure !== 'custom' && !(isInt(e.exposure) && e.exposure >= 0 && e.exposure <= 3)) p.push('exposure 要是 0～3（空白 SKIN 寫 custom）')
  if (e.cut !== undefined && !(SKIN_CUTS as readonly unknown[]).includes(e.cut)) p.push(`cut 只能是 ${SKIN_CUTS.join('、')}`)
  if (e.adult !== undefined && typeof e.adult !== 'boolean') p.push('adult 要是布林值')
  if (e.forms !== undefined && !(Array.isArray(e.forms) && e.forms.every((f) => isRecord(f) && isText(f.id) && isText(f.name)))) p.push('forms 要是 { id, name } 的陣列')
  if (e.real_twin !== undefined && !(Array.isArray(e.real_twin) && e.real_twin.every(isText))) p.push('real_twin 要是字串的陣列')
  if (e.price !== undefined && e.price !== null && !(isInt(e.price) && e.price >= 0)) p.push('price 要是 0 以上的整數，或 null（不賣）')
  return p
}

// ---- actor.ext.deck ----

export interface ScriptEntry {
  item: string
  qty: number
}

/** 角色身上的甲板資料（整理過的樣子）。 */
export interface DeckExt {
  /** 背包裡那一副甲板的 data.uid */
  uid?: string
  /** 租來的甲板（蓋過自己的） */
  rental?: { deck: string }
  /** 裝在構裝槽裡的東西（構裝與快駭程式，照槽的順序） */
  slots: string[]
  skin?: string
  scripts: ScriptEntry[]
  /** 打爛了、還沒修好的構裝體的 id（M6-construct；啟動不了，要到構裝店修，deck.body_repair） */
  wrecked?: string[]
  /** 在原廠修過、登記過的構裝體 id（M7-net-gaps 第 8 項；暫定：只記、不讀，「會登記」的後果等設計） */
  registered?: string[]
  /** 帶潛（M7-netrun-ext 第一節）：把自己甲板上裝著的幾件構裝借給隊友（to），借來的人用自己沒有的甲板；ids 去重、只收字串，空的不寫 */
  lend?: { to: string; ids: string[] }
  /**
   * 館方借的比賽版構裝（0ct 併入的 0i1 ①；CYBERSPACE 8.2、ITEMS 11.1「館方發的比賽版」）：有它的時候槽裡算的是這幾件（不看背包，借的不是自己的東西），
   * 自己 slots 裡的那幾件先不算（清單不變，收回之後照舊）。效果 deck_kit 寫與收（只有內建的來源，迷宮館報名時借、結算時收）；ids 去重、只收字串，空的不寫
   */
  kit?: string[]
}

/** 把存檔裡的東西整理成 DeckExt：壞掉的欄位直接丟掉（slots 不是陣列就是空的），同一件裝兩次只留第一次。 */
export function readExt(raw: unknown): DeckExt {
  const out: DeckExt = { slots: [], scripts: [] }
  if (!isRecord(raw)) return out
  if (isText(raw.uid)) out.uid = raw.uid
  if (isRecord(raw.rental) && isText(raw.rental.deck)) out.rental = { deck: raw.rental.deck }
  if (Array.isArray(raw.slots)) for (const s of raw.slots) if (isText(s) && !out.slots.includes(s)) out.slots.push(s)
  if (isText(raw.skin)) out.skin = raw.skin
  if (Array.isArray(raw.wrecked)) {
    const wrecked: string[] = []
    for (const w of raw.wrecked) if (isText(w) && !wrecked.includes(w)) wrecked.push(w)
    if (wrecked.length > 0) out.wrecked = wrecked
  }
  if (Array.isArray(raw.registered)) {
    const registered: string[] = []
    for (const w of raw.registered) if (isText(w) && !registered.includes(w)) registered.push(w)
    if (registered.length > 0) out.registered = registered
  }
  if (isRecord(raw.lend) && isText(raw.lend.to) && Array.isArray(raw.lend.ids)) {
    const ids: string[] = []
    for (const id of raw.lend.ids) if (isText(id) && !ids.includes(id)) ids.push(id)
    if (ids.length > 0) out.lend = { to: raw.lend.to, ids }
  }
  if (Array.isArray(raw.scripts)) {
    for (const s of raw.scripts) if (isRecord(s) && isText(s.item) && Number.isSafeInteger(s.qty) && (s.qty as number) >= 1) out.scripts.push({ item: s.item, qty: s.qty as number })
  }
  if (Array.isArray(raw.kit)) {
    const kit: string[] = []
    for (const id of raw.kit) if (isText(id) && !kit.includes(id)) kit.push(id)
    if (kit.length > 0) out.kit = kit
  }
  return out
}

/** 角色現在的 ext.deck（整理過）。沒有這個角色是空的。 */
export const extOf = (state: GameState, actor: string): DeckExt => readExt(state.actors[actor]?.ext[EXT])

/**
 * 要寫回 actor.ext.deck 的值：照角色現在的原始資料，蓋上 patch 寫了的欄位（值是 null 就是拿掉）。
 * 原始資料裡不認得的鍵原樣留著（之後的功能加的欄位，例如 skins；化身 avatar 只有 patch.avatar 寫了才動）。
 */
export function extValue(state: GameState, actor: string, patch: { uid?: string | null; rental?: { deck: string } | null; slots?: string[]; skin?: string | null; scripts?: ScriptEntry[]; wrecked?: string[]; registered?: string[]; lend?: { to: string; ids: string[] } | null; avatar?: Record<string, unknown> | null; kit?: string[] | null }): Record<string, unknown> {
  const raw = state.actors[actor]?.ext[EXT]
  const cur = readExt(raw)
  const base: Record<string, unknown> = isRecord(raw) ? { ...raw } : {}
  const next: DeckExt = {
    ...(cur.uid !== undefined ? { uid: cur.uid } : {}), ...(cur.rental ? { rental: cur.rental } : {}), slots: cur.slots,
    ...(cur.skin !== undefined ? { skin: cur.skin } : {}), scripts: cur.scripts, ...(cur.wrecked ? { wrecked: cur.wrecked } : {}), ...(cur.registered ? { registered: cur.registered } : {}),
    ...(cur.lend ? { lend: cur.lend } : {}), ...(cur.kit ? { kit: cur.kit } : {}),
  }
  if (patch.uid !== undefined) patch.uid === null ? delete next.uid : (next.uid = patch.uid)
  if (patch.rental !== undefined) patch.rental === null ? delete next.rental : (next.rental = patch.rental)
  if (patch.slots !== undefined) next.slots = patch.slots
  if (patch.skin !== undefined) patch.skin === null ? delete next.skin : (next.skin = patch.skin)
  if (patch.scripts !== undefined) next.scripts = patch.scripts
  if (patch.wrecked !== undefined) patch.wrecked.length > 0 ? (next.wrecked = patch.wrecked) : delete next.wrecked
  if (patch.registered !== undefined) patch.registered.length > 0 ? (next.registered = patch.registered) : delete next.registered
  if (patch.lend !== undefined) {
    if (patch.lend === null) delete next.lend
    else {
      const ids = [...new Set(patch.lend.ids.filter(isText))]
      ids.length > 0 && isText(patch.lend.to) ? (next.lend = { to: patch.lend.to, ids }) : delete next.lend
    }
  }
  if (patch.kit !== undefined) {
    const ids = patch.kit === null ? [] : [...new Set(patch.kit.filter(isText))]
    ids.length > 0 ? (next.kit = ids) : delete next.kit
  }
  for (const key of ['uid', 'rental', 'skin', 'wrecked', 'registered', 'lend', 'kit']) delete base[key]
  // 化身（M4-scene-net）：只有 patch 寫了才動，其餘原樣留著
  if (patch.avatar !== undefined) patch.avatar === null ? delete base.avatar : (base.avatar = patch.avatar)
  // wrecked、registered 空的不寫（存檔和以前一樣）
  return { ...base, ...next, ...(next.wrecked ? { wrecked: [...next.wrecked] } : {}), ...(next.registered ? { registered: [...next.registered] } : {}), ...(next.lend ? { lend: { to: next.lend.to, ids: [...next.lend.ids] } } : {}), ...(next.kit ? { kit: [...next.kit] } : {}), slots: [...next.slots], scripts: next.scripts.map((s) => ({ ...s })) }
}
