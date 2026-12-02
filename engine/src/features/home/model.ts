// L6 功能 home 的資料與純函式：內容的型別與格式檢查、規則（內建的預設加資料蓋掉）、狀態的形狀（state.ext.home）、住處的查詢。
// 規格：DOWNTIME 7.1～7.3 節、第 5、8、9 節；FIXER 第 9 節；dev/adr/0020 第十節、V46、V47、D6；dev/work/M5-home-base.md。
//
// 不碰登錄表（登記在 index.ts）。
//
// 內容種類：
//   residence  { id, name, district, block, facility?, level: 0|1|2|3, rent, cash_ok?, start?,
//                max_level?, buy?: number | null, conceal?, comfort?, pay?, requires?, shop_ok?, garage?, layouts? }
//              （從 rest 接手；原本的欄位照收，新欄位都可以不寫：max_level 沒寫是 level、conceal 沒寫是 0、pay 沒寫就看 cash_ok、buy 沒寫是週租 × buy_weeks、
//               layouts 沒寫就是還沒畫版面：進不了門、也沒有地圖）
//   home_rule  { id: 'default', ... }：蓋掉下面 DEFAULT_HOME_RULES 的數字（規則表，後載入的取代前面的）
//   home_mod   { id, name, cost, days, effect: { key, value? } }：五種改裝；沒有資料時用內建的 DEFAULT_MODS，資料裡同 id 的整筆取代
// M5-home-furnish 多的：
//   item.furniture  { function, comfort, size, beds?, style?, rooms?, storage?, safe?, seats?, fixed?, adult? }（格式在 furn.ts）
//   special_map.rooms（kind 為 home 的版面）{ <zones 的小寫字母>: { name, slots, fixed_use?, garage?, store? } }：沒有列在 rooms 的區塊是走廊
//   home_rule 多：uses（用途九種的條件與順序）、tiers（舒適度三段）、set_size／set_bonus、crowd_each、bedroom_bonus、store_bonus、slots_default、hidden_slots

import type { Change, Condition, ContentEntry, GameState, GridPos, ItemStack, Kernel } from '../../core'
import { isRecord, isSafeInt, toMinutes } from '../../core'

export const OWNER = 'home'
/** state.ext 的鍵 */
export const EXT = 'home'
export const RESIDENCE_KIND = 'residence'
export const RULE_KIND = 'home_rule'
export const MOD_KIND = 'home_mod'
export const BLOCK_KIND = 'block'
export const DISTRICT_KIND = 'district'
export const MAP_KIND = 'special_map'

/**
 * 舊存檔裡住處放的地方（M2 的 rest）與它的「住處」欄位。只有 save.loaded 的搬家讀它一次、搬完清掉；
 * 名字刻意不帶 EXT：state.ext 的歸屬檢查（testkit 的 checkExtReads）認的是 `const EXT = '鍵'`，這裡讀的是存檔的格式，不是 rest 現在的狀態。
 */
export const LEGACY_SLOT = 'rest'
export const LEGACY_FIELD = 'home'

export type Pool = 'cred' | 'cash'
export type Level = 0 | 1 | 2 | 3
export const LEVELS: readonly Level[] = [0, 1, 2, 3]
export const POOL_NAME: Record<Pool, string> = { cred: '帳戶', cash: '現金' }
export type PayKind = 'cred' | 'cash' | 'either' | 'favor'
export const PAY_KINDS: readonly PayKind[] = ['cred', 'cash', 'either', 'favor']

export const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0
const isRatio = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1

// ---- 內容：住處 ----

export interface ResidenceEntry extends ContentEntry {
  name: string
  district: string
  block: string
  facility?: string
  /** 起始的等級 */
  level: Level
  /** 週租 */
  rent: number
  /** 舊寫法：不寫是只收帳戶、true 帳戶與現金都收、'only' 只收現金。有 pay 時看 pay */
  cash_ok?: boolean | 'only'
  start?: boolean
  /** 等級的上限（DOWNTIME 7.2 的「起始等級→上限」）；沒寫是 level（不能升） */
  max_level?: Level
  /** 買斷價：沒寫是週租 × buy_weeks；null 是不賣 */
  buy?: number | null
  /** 隱蔽（0～6）；沒寫是 0 */
  conceal?: number
  /** 住處自帶的舒適度（DOWNTIME 7.6：玻璃岸 +5、貨櫃屋與防空室 −1；可以是負的） */
  comfort?: number
  /** 付哪一種錢；沒寫就照 cash_ok */
  pay?: PayKind
  /** 租的條件（例：野良好感 20 以上）；不成立租不到 */
  requires?: Condition
  /** 三級的一樓能開哪幾種店面；沒寫是不限 */
  shop_ok?: string[]
  /** 放得下機甲的房間（garage 寫在版面的 rooms 上；這個欄位留給之後的店面與機甲用） */
  garage?: boolean
  /** 各級的版面：等級 → special_map 的 id */
  layouts?: Partial<Record<'1' | '2' | '3', string>>
}

/** 等級的上限。 */
export const maxLevelOf = (r: Pick<ResidenceEntry, 'level' | 'max_level'>): Level => (r.max_level ?? r.level) as Level

/** 住處付哪一種錢（pay 沒寫就看舊的 cash_ok）。 */
export function payKindOf(r: Pick<ResidenceEntry, 'cash_ok' | 'pay'>): PayKind {
  if (r.pay !== undefined) return r.pay
  return r.cash_ok === 'only' ? 'cash' : r.cash_ok === true ? 'either' : 'cred'
}

/** 住處收哪幾種錢；用人情付的（pay: 'favor'）不收錢，是空的。 */
export function residencePools(r: Pick<ResidenceEntry, 'cash_ok' | 'pay'>): Pool[] {
  const p = payKindOf(r)
  return p === 'cash' ? ['cash'] : p === 'either' ? ['cred', 'cash'] : p === 'favor' ? [] : ['cred']
}

/** 帳單裡這一項從哪裡扣（掛點 bill.collect 的 pay）；人情付的先當帳戶（租不到，不會真的出現在帳單上）。 */
export const billPayOf = (r: Pick<ResidenceEntry, 'cash_ok' | 'pay'>): 'cred' | 'cash' | 'either' => {
  const p = payKindOf(r)
  return p === 'favor' ? 'cred' : p
}

export function residenceProblems(e: Record<string, unknown>): string[] {
  const p: string[] = []
  if (!isText(e.name)) p.push('要有 name')
  if (!isText(e.district)) p.push('要有 district（區的 id）')
  if (!isText(e.block)) p.push('要有 block（街區的 id）')
  if (e.facility !== undefined && !isText(e.facility)) p.push('facility 要是設施的標記 id')
  if (!(LEVELS as readonly unknown[]).includes(e.level)) p.push('level 要是 0、1、2、3')
  if (!(isSafeInt(e.rent) && e.rent >= 0)) p.push('rent（週租）要是 0 以上的整數')
  if (e.cash_ok !== undefined && e.cash_ok !== true && e.cash_ok !== false && e.cash_ok !== 'only') p.push("cash_ok 要是 true、false 或 'only'")
  if (e.start !== undefined && typeof e.start !== 'boolean') p.push('start 要是布林值')
  if (e.max_level !== undefined) {
    if (!(LEVELS as readonly unknown[]).includes(e.max_level)) p.push('max_level 要是 0、1、2、3')
    else if (LEVELS.includes(e.level as Level) && (e.max_level as number) < (e.level as number)) p.push('max_level 不能低於 level')
  }
  if (e.buy !== undefined && e.buy !== null && !(isSafeInt(e.buy) && e.buy >= 0)) p.push('buy（買斷價）要是 0 以上的整數，或 null（不賣）')
  if (e.conceal !== undefined && !(isSafeInt(e.conceal) && e.conceal >= 0 && e.conceal <= 6)) p.push('conceal（隱蔽）要是 0～6 的整數')
  if (e.comfort !== undefined && !(isSafeInt(e.comfort) && e.comfort >= -20 && e.comfort <= 20)) p.push('comfort（住處自帶的舒適度）要是 -20～20 的整數')
  if (e.pay !== undefined && !(PAY_KINDS as readonly unknown[]).includes(e.pay)) p.push("pay 要是 'cred'、'cash'、'either' 或 'favor'")
  if (e.requires !== undefined && !isRecord(e.requires)) p.push('requires 要是一個條件（物件）')
  if (e.shop_ok !== undefined && !(Array.isArray(e.shop_ok) && e.shop_ok.every(isText))) p.push('shop_ok 要是店面種類的 id 陣列')
  if (e.garage !== undefined && typeof e.garage !== 'boolean') p.push('garage 要是布林值')
  if (e.layouts !== undefined) {
    if (!isRecord(e.layouts)) p.push('layouts 要是 { 等級: special_map 的 id }')
    else {
      for (const [lv, id] of Object.entries(e.layouts)) {
        if (!['1', '2', '3'].includes(lv)) p.push(`layouts.${lv}：等級只有 1、2、3`)
        else if (!isText(id)) p.push(`layouts.${lv} 要是 special_map 的 id`)
      }
      // 版面要涵蓋 level 到 max_level 的每一級（等級 0 的地方沒有版面）
      if ((LEVELS as readonly unknown[]).includes(e.level) && (e.max_level === undefined || (LEVELS as readonly unknown[]).includes(e.max_level))) {
        const lo = Math.max(1, e.level as number)
        const hi = (e.max_level ?? e.level) as number
        for (let lv = lo; lv <= hi; lv++) if (!isText((e.layouts as Record<string, unknown>)[String(lv)])) p.push(`layouts 缺 ${lv} 級的版面`)
      }
    }
  }
  return p
}

// ---- 規則 ----

export interface UpgradeCost {
  cost: number
  days: number
}

export interface LevelLimits {
  residents: number
  chores: number
}

/** 房間的用途（DOWNTIME 7.4 的表）：順序就是預設的優先（越專門的越前面）。條件：房間裡有帶 any 其中一種功能的家具 min 件以上；room 要房間標了 garage；guest 要有人睡在這間。 */
export interface UseRule {
  id: string
  name: string
  /** 家具的功能（任何一種都算）；沒寫表示不看功能（只看 room、guest） */
  any?: string[]
  /** 至少幾件（預設 1） */
  min?: number
  /** 房間要有這個旗標（garage） */
  room?: 'garage'
  /** 要有住戶或留宿的人睡在這間（M5-home-people 給資料） */
  guest?: boolean
  /** 內容篩選的標籤：其中任何一個被玩家關掉，這個用途不出現 */
  tags?: string[]
  /** 給玩家看的「要什麼」「有什麼用」 */
  need?: string
  effect?: string
}

/** 舒適度的一段（DOWNTIME 7.6）：第幾段就是狀況 rested_<第幾段>。 */
export interface ComfortTier {
  at: number
  name: string
  /** 這一次睡一覺的回復率加幾個百分點（衍生數值 sleep_recover_pct） */
  recover_pct: number
  /** 感載上限加幾 */
  load_cap: number
  /** 定力（基本功 composure）的檢定加幾 */
  composure: number
  /** 「安穩」：每週沉溺自然下降再 −幾（寫計數器 snug:<週>，sink 讀它是 M5-home-links） */
  sink_decay: number
  /** 生體件算「好的生活」（CRAFTING 8.3） */
  bio_life?: boolean
}

export interface HomeRules {
  /** 買斷 = 週租 × 幾 */
  buy_weeks: number
  /** 買斷之後每週的管理費是週租的幾成 */
  fee_ratio: number
  /** 賣回是買價的幾成 */
  sell_ratio: number
  /** 租的時候先付幾週的房租當押金 */
  deposit_weeks: number
  /** 房租欠幾週門鎖被換掉 */
  lock_weeks: number
  /** 房租在每週帳單裡排第幾項（DOWNTIME 5.1：第 1 項） */
  rent_order: number
  /** 搬家：自己搬幾小時 */
  move_self_hours: number
  /** 搬家：請人搬幾小時（半天；暫定 4 小時，見 dev/work/M5-home-base.md 回報） */
  move_hired_hours: number
  /** 搬家：請人搬每件家具的費用 */
  move_hired_each: number
  /** 安全屋最多幾處 */
  safe_max: number
  /** 隱蔽的上限 */
  conceal_max: number
  /** 用假身分租加幾點隱蔽 */
  fake_id_conceal: number
  /** 升到這一級要付的錢與工期（鍵是目標等級；費用乘那一區的 price_mult） */
  upgrades: Record<string, UpgradeCost>
  /** 各級的住戶與家務上限（下一張用） */
  limits: Record<string, LevelLimits>
  /** 房間用途的條件與順序 */
  uses: UseRule[]
  /** 舒適度的段（由低到高） */
  tiers: ComfortTier[]
  /** 套組：同一個風格的家具幾件以上 */
  set_size: number
  /** 套組加的舒適 */
  set_bonus: number
  /** 擁擠：住的人比床位多，每多一人減 */
  crowd_each: number
  /** 臥室加的舒適（每間算一張床） */
  bedroom_bonus: number
  /** 倉庫用途的房間，儲物容量加幾成 */
  store_bonus: number
  /** 版面的房間沒寫 slots 時的家具位 */
  slots_default: number
  /** 暗格的容量（種）；改裝的 effect.value 有寫就用它 */
  hidden_slots: number
}

export const FURN_FUNCS = ['bed', 'workbench', 'surgery', 'netpod', 'stream', 'storage', 'safe', 'restraint', 'mechrack', 'kitchen', 'seat', 'decor', 'charger', 'tank'] as const

export const DEFAULT_USES: readonly UseRule[] = [
  { id: 'garage', name: '車庫', any: ['mechrack'], room: 'garage', need: '整備架；只有放得下機甲的房間', effect: '機甲與載具停在這裡；可以在家修理、大修、換裝與升級機甲' },
  { id: 'clinic', name: '診療室', any: ['surgery'], need: '手術椅或醫療床', effect: '在家睡一覺算傷口處理過；改造師可以在這裡裝侵入度「一般」以下的義體' },
  { id: 'netroom', name: '接入室', any: ['netpod'], need: '接入艙', effect: '從家裡潛入：身體有鎖、有維生，可以多人一起潛' },
  { id: 'workshop', name: '工作間', any: ['workbench', 'surgery', 'mechrack'], need: '工作台', effect: '組裝難度 −1；換零件的時間減半' },
  { id: 'studio', name: '攝影間', any: ['stream'], need: '直播桌', effect: '放得下棚內設備，每類一件' },
  { id: 'playroom', name: '遊戲間', any: ['restraint'], tags: ['contract_dom'], need: '拘束類家具', effect: '契約面板與居家事件多一些選項' },
  { id: 'storeroom', name: '倉庫', any: ['storage'], min: 2, need: '兩件以上的儲物家具', effect: '這間的儲物容量 +25%' },
  { id: 'guest', name: '客房', any: ['bed'], guest: true, need: '床，而且有住戶或留宿的訪客睡在這間', effect: '住客房的人每週親密度額外 +1' },
  { id: 'bedroom', name: '臥室', any: ['bed'], need: '床', effect: '那張床的舒適 +1（每間算一張）' },
]

export const DEFAULT_TIERS: readonly ComfortTier[] = [
  { at: 6, name: '睡得好', recover_pct: 10, load_cap: 5, composure: 0, sink_decay: 0 },
  { at: 12, name: '精神飽滿', recover_pct: 20, load_cap: 5, composure: 1, sink_decay: 0 },
  { at: 20, name: '安穩', recover_pct: 30, load_cap: 10, composure: 1, sink_decay: 1, bio_life: true },
]

export const DEFAULT_HOME_RULES: HomeRules = {
  buy_weeks: 60, fee_ratio: 0.1, sell_ratio: 0.7, deposit_weeks: 2, lock_weeks: 2, rent_order: 1,
  move_self_hours: 8, move_hired_hours: 4, move_hired_each: 50, safe_max: 2, conceal_max: 6, fake_id_conceal: 2,
  upgrades: { '2': { cost: 3000, days: 5 }, '3': { cost: 10000, days: 10 } },
  limits: { '0': { residents: 0, chores: 0 }, '1': { residents: 1, chores: 1 }, '2': { residents: 3, chores: 2 }, '3': { residents: 5, chores: 4 } },
  uses: DEFAULT_USES.map((u) => ({ ...u, ...(u.any ? { any: [...u.any] } : {}), ...(u.tags ? { tags: [...u.tags] } : {}) })),
  tiers: DEFAULT_TIERS.map((t) => ({ ...t })),
  set_size: 4, set_bonus: 2, crowd_each: 2, bedroom_bonus: 1, store_bonus: 0.25, slots_default: 6, hidden_slots: 4,
}

const INT_FIELDS: Array<[keyof HomeRules, number, number]> = [
  ['buy_weeks', 1, 1000], ['deposit_weeks', 0, 52], ['lock_weeks', 1, 52], ['rent_order', 1, 10],
  ['move_self_hours', 0, 72], ['move_hired_hours', 0, 72], ['move_hired_each', 0, 100000], ['safe_max', 0, 10], ['conceal_max', 0, 20], ['fake_id_conceal', 0, 20],
  ['set_size', 1, 100], ['set_bonus', 0, 100], ['crowd_each', 0, 100], ['bedroom_bonus', 0, 100], ['slots_default', 0, 100], ['hidden_slots', 0, 100],
]
const RATIO_FIELDS: Array<keyof HomeRules> = ['fee_ratio', 'sell_ratio', 'store_bonus']

const isUpgrade = (v: unknown): v is UpgradeCost => isRecord(v) && isSafeInt(v.cost) && v.cost >= 0 && isSafeInt(v.days) && v.days >= 0
const isIntIn = (v: unknown, lo: number, hi: number): v is number => isSafeInt(v) && v >= lo && v <= hi
const textList = (v: unknown): v is string[] => Array.isArray(v) && v.every(isText)

function useProblems(v: unknown, path: string): string[] {
  if (!isRecord(v)) return [`${path} 要是一筆用途 { id, name, any?, min?, room?, guest?, tags? }`]
  const p: string[] = []
  if (!isText(v.id)) p.push(`${path}.id 要是用途的 id`)
  if (!isText(v.name)) p.push(`${path}.name 要有名字`)
  if (v.any !== undefined && !(textList(v.any) && v.any.every((f) => (FURN_FUNCS as readonly string[]).includes(f)))) p.push(`${path}.any 要是家具功能的陣列（${FURN_FUNCS.join('、')}）`)
  if (v.min !== undefined && !isIntIn(v.min, 1, 99)) p.push(`${path}.min 要是 1～99 的整數`)
  if (v.room !== undefined && v.room !== 'garage') p.push(`${path}.room 只能是 garage`)
  if (v.guest !== undefined && typeof v.guest !== 'boolean') p.push(`${path}.guest 要是布林值`)
  if (v.tags !== undefined && !textList(v.tags)) p.push(`${path}.tags 要是標籤的陣列`)
  if (v.need !== undefined && typeof v.need !== 'string') p.push(`${path}.need 要是字串`)
  if (v.effect !== undefined && typeof v.effect !== 'string') p.push(`${path}.effect 要是字串`)
  return p
}

function tierProblems(v: unknown, path: string): string[] {
  if (!isRecord(v)) return [`${path} 要是一段 { at, name, recover_pct, load_cap, composure, sink_decay }`]
  const p: string[] = []
  if (!isIntIn(v.at, -99, 999)) p.push(`${path}.at（舒適度的門檻）要是整數`)
  if (!isText(v.name)) p.push(`${path}.name 要有名字`)
  for (const f of ['recover_pct', 'load_cap', 'composure', 'sink_decay'] as const) if (!isIntIn(v[f], -100, 100)) p.push(`${path}.${f} 要是整數`)
  if (v.bio_life !== undefined && typeof v.bio_life !== 'boolean') p.push(`${path}.bio_life 要是布林值`)
  return p
}

const isLimits = (v: unknown): v is LevelLimits => isRecord(v) && isSafeInt(v.residents) && v.residents >= 0 && isSafeInt(v.chores) && v.chores >= 0

export function ruleProblems(e: Record<string, unknown>): string[] {
  const p: string[] = []
  for (const [key, lo, hi] of INT_FIELDS) if (e[key] !== undefined && !(isSafeInt(e[key]) && e[key] >= lo && e[key] <= hi)) p.push(`${key} 要是 ${lo}～${hi} 的整數`)
  for (const key of RATIO_FIELDS) if (e[key] !== undefined && !isRatio(e[key])) p.push(`${key} 要是 0～1 的數字`)
  if (e.upgrades !== undefined) {
    if (!isRecord(e.upgrades)) p.push('upgrades 要是 { 目標等級: { cost, days } }')
    else {
      for (const [lv, v] of Object.entries(e.upgrades)) {
        if (!['1', '2', '3'].includes(lv)) p.push(`upgrades.${lv}：目標等級只有 1、2、3`)
        else if (!isUpgrade(v)) p.push(`upgrades.${lv} 要是 { cost: 0 以上的整數, days: 0 以上的整數 }`)
      }
    }
  }
  if (e.limits !== undefined) {
    if (!isRecord(e.limits)) p.push('limits 要是 { 等級: { residents, chores } }')
    else {
      for (const [lv, v] of Object.entries(e.limits)) {
        if (!(LEVELS as readonly number[]).includes(Number(lv))) p.push(`limits.${lv}：等級只有 0～3`)
        else if (!isLimits(v)) p.push(`limits.${lv} 要是 { residents: 0 以上的整數, chores: 0 以上的整數 }`)
      }
    }
  }
  if (e.uses !== undefined) {
    if (!Array.isArray(e.uses) || e.uses.length === 0) p.push('uses 要是一串用途（越專門的越前面）')
    else {
      e.uses.forEach((u, i) => p.push(...useProblems(u, `uses.${i}`)))
      const ids = e.uses.map((u) => (isRecord(u) ? u.id : undefined))
      if (new Set(ids).size !== ids.length) p.push('uses 裡的用途 id 不能重複')
    }
  }
  if (e.tiers !== undefined) {
    if (!Array.isArray(e.tiers) || e.tiers.length === 0 || e.tiers.length > 9) p.push('tiers 要是 1～9 段舒適度（由低到高）')
    else {
      e.tiers.forEach((t, i) => p.push(...tierProblems(t, `tiers.${i}`)))
      const ats = e.tiers.map((t) => (isRecord(t) ? t.at : undefined))
      if (ats.some((a, i) => typeof a === 'number' && i > 0 && typeof ats[i - 1] === 'number' && a <= (ats[i - 1] as number))) p.push('tiers 的 at 要由低到高')
    }
  }
  return p
}

type Cx = Pick<Kernel, 'content'>

/**
 * 現在生效的規則：內建的預設，再加 rest_rule 裡舊的三個鍵（deposit_weeks、lock_weeks、rent_order；
 * 規則表搬家之前資料還寫在那裡，M5-data-rules 會移到 home_rule），最後是資料 home_rule/default（格式不對的欄位忽略）。
 */
export function homeRules(k: Cx): HomeRules {
  const out: HomeRules = { ...DEFAULT_HOME_RULES, upgrades: { ...DEFAULT_HOME_RULES.upgrades }, limits: { ...DEFAULT_HOME_RULES.limits }, uses: DEFAULT_HOME_RULES.uses, tiers: DEFAULT_HOME_RULES.tiers }
  const legacy = k.content.get<ContentEntry & Record<string, unknown>>('rest_rule', 'default')
  if (legacy) {
    for (const [key, lo, hi] of INT_FIELDS) {
      if ((key === 'deposit_weeks' || key === 'lock_weeks' || key === 'rent_order') && isSafeInt(legacy[key]) && legacy[key] >= lo && legacy[key] <= hi) (out[key] as unknown) = legacy[key]
    }
  }
  const e = k.content.get<ContentEntry & Record<string, unknown>>(RULE_KIND, 'default')
  if (!e) return out
  const bad = new Set(ruleProblems(e).map((m) => m.split(/[ .：]/)[0]))
  for (const key of Object.keys(out) as Array<keyof HomeRules>) {
    if (e[key] === undefined || bad.has(key)) continue
    if (key === 'upgrades') {
      for (const [lv, v] of Object.entries(e.upgrades as Record<string, unknown>)) if (['1', '2', '3'].includes(lv) && isUpgrade(v)) out.upgrades[lv] = { cost: v.cost, days: v.days }
    } else if (key === 'limits') {
      for (const [lv, v] of Object.entries(e.limits as Record<string, unknown>)) if ((LEVELS as readonly number[]).includes(Number(lv)) && isLimits(v)) out.limits[lv] = { residents: v.residents, chores: v.chores }
    } else if (key === 'uses') {
      out.uses = (e.uses as UseRule[]).map((u) => ({ ...u, ...(u.any ? { any: [...u.any] } : {}), ...(u.tags ? { tags: [...u.tags] } : {}) }))
    } else if (key === 'tiers') {
      out.tiers = (e.tiers as ComfortTier[]).map((t) => ({ ...t }))
    } else (out[key] as unknown) = e[key]
  }
  return out
}

// ---- 內容：改裝 ----

export interface ModEntry extends ContentEntry {
  name: string
  cost: number
  days: number
  /** 效果的鍵與數值：conceal（隱蔽加幾點）、stash（暗格）、power（獨立電源）、door_dc（闖空門難度加幾）、camera（監視器）；其他功能照鍵讀 */
  effect: { key: string; value?: number }
}

export const DEFAULT_MODS: readonly ModEntry[] = [
  { id: 'hidden', name: '暗格', cost: 800, days: 1, effect: { key: 'stash' } },
  { id: 'shield', name: '訊號屏蔽', cost: 1500, days: 2, effect: { key: 'conceal', value: 1 } },
  { id: 'power', name: '獨立電源', cost: 1200, days: 1, effect: { key: 'power' } },
  { id: 'door', name: '加固門', cost: 600, days: 1, effect: { key: 'door_dc', value: 4 } },
  { id: 'camera', name: '監視器', cost: 400, days: 1, effect: { key: 'camera' } },
]

export function modProblems(e: Record<string, unknown>): string[] {
  const p: string[] = []
  if (!isText(e.name)) p.push('要有 name')
  if (!(isSafeInt(e.cost) && e.cost >= 0)) p.push('cost 要是 0 以上的整數')
  if (!(isSafeInt(e.days) && e.days >= 0)) p.push('days（工期，天）要是 0 以上的整數')
  if (!isRecord(e.effect) || !isText(e.effect.key)) p.push('effect 要是 { key, value? }')
  else if (e.effect.value !== undefined && !(typeof e.effect.value === 'number' && Number.isFinite(e.effect.value))) p.push('effect.value 要是數字')
  return p
}

/** 現在的改裝表：內建的五種，資料裡同 id 的整筆取代、新的 id 加進去。 */
export function modTable(k: Cx): ModEntry[] {
  const out = new Map<string, ModEntry>(DEFAULT_MODS.map((m) => [m.id, m]))
  if (k.content.hasKind(MOD_KIND)) for (const m of k.content.list<ModEntry>(MOD_KIND)) out.set(m.id, m)
  return [...out.values()]
}

export const modEntry = (k: Cx, id: string): ModEntry | undefined => modTable(k).find((m) => m.id === id)

// ---- 狀態 ----

export interface Construction {
  /** 數字是升到哪一級；文字是改裝的 id */
  to: number | string
  /** 完工的時間（總分鐘） */
  done_at: number
}

export type Rot = 0 | 90 | 180 | 270
export const ROTS: readonly Rot[] = [0, 90, 180, 270]

/** 一件擺好的家具：uid 是這一處自己的編號（f1、f2……），sheet 是版面裡哪一張圖，x、y 是左上角，rot 是轉了幾度；data 是背包裡那一疊的實例資料（染色之類，收起來時還回去）。 */
export interface FurnitureRow {
  uid: string
  item: string
  sheet: string
  x: number
  y: number
  rot: Rot
  data?: Record<string, unknown>
}

export interface Base {
  /** 就是住處（residence）的 id：一個人同一處只租一次 */
  id: string
  residence: string
  district: string
  block: string
  facility?: string
  level: Level
  max_level: Level
  /** 家（true）或安全屋（false） */
  home: boolean
  owned: boolean
  /** 週租（買斷之後每週付的是它的 fee_ratio） */
  rent_weekly: number
  /** 付了多少押金（買斷之後是 0） */
  deposit: number
  /** 押金、買價是用哪一種錢付的，退回去時退這一種 */
  pool: Pool
  /** 房租連續欠了幾週 */
  arrears: number
  /** 門鎖被換掉了：進不去、不能睡，付清才開 */
  locked: boolean
  /** 住處自己的隱蔽（不含改裝與假身分；總數看 concealOf） */
  conceal: number
  /** 蓋好了的改裝 */
  mods: string[]
  exposed_to: string[]
  fake_id?: boolean
  /** 施工中（升級或改裝）；同一處同時只有一件 */
  construction: Construction | null
  /** 買斷時付的價錢（賣回的底價） */
  buy_price?: number
  /** 三級一樓選的店面種類（M5-shop 讀） */
  shop?: string
  /** 擺好的家具（M5-home-furnish） */
  furniture: FurnitureRow[]
  /** 玩家改選的房間用途，鍵是版面 zones 的字母；條件不再滿足（或和預設一樣）時會被拿掉 */
  rooms: Record<string, { use?: string }>
  /** 儲物：鍵是儲物家具的 uid，或 'hidden'（暗格）；每一格是一串物品（id 加實例資料一樣的併成一疊） */
  stash: Record<string, ItemStack[]>
  /** 保險箱裡的現金晶片（不算身上的錢） */
  safe_cash: number
}

export interface HomeInside {
  /** 在哪一處（base 的 id） */
  base: string
  /** 家的地圖實例的 id */
  map: string
  /** 進門之前站在街區地圖上的位置（出門時站回去）；沒有格子地圖時是 null */
  back: GridPos | null
}

export interface HomeState {
  bases: Record<string, Base>
  /** 家（home: true 的那一處）；沒有任何住處是 null */
  main: string | null
  /** 之後給家具、住戶、店面編號用 */
  seq: number
  inside: HomeInside | null
}

export const blankHome = (): HomeState => ({ bases: {}, main: null, seq: 0, inside: null })

const nat = (v: unknown): number => (isSafeInt(v) && v > 0 ? v : 0)

function readGridPos(v: unknown): GridPos | null {
  if (!isRecord(v) || !isText(v.map) || !isText(v.sheet) || !isSafeInt(v.x) || !isSafeInt(v.y) || v.x < 0 || v.y < 0) return null
  return { map: v.map, sheet: v.sheet, x: v.x, y: v.y }
}

function readBase(id: string, raw: unknown): Base | null {
  if (!isRecord(raw) || !isText(raw.residence) || !isText(raw.block) || !isText(raw.district)) return null
  const level = (LEVELS as readonly unknown[]).includes(raw.level) ? (raw.level as Level) : 0
  const max = (LEVELS as readonly unknown[]).includes(raw.max_level) && (raw.max_level as number) >= level ? (raw.max_level as Level) : level
  const c = isRecord(raw.construction) && (isText(raw.construction.to) || isSafeInt(raw.construction.to)) && isSafeInt(raw.construction.done_at)
    ? { to: raw.construction.to as number | string, done_at: raw.construction.done_at }
    : null
  return {
    id, residence: raw.residence, district: raw.district, block: raw.block, ...(isText(raw.facility) ? { facility: raw.facility } : {}),
    level, max_level: max, home: raw.home === true, owned: raw.owned === true, rent_weekly: nat(raw.rent_weekly), deposit: nat(raw.deposit),
    pool: raw.pool === 'cash' ? 'cash' : 'cred', arrears: nat(raw.arrears), locked: raw.locked === true, conceal: nat(raw.conceal),
    mods: Array.isArray(raw.mods) ? raw.mods.filter(isText) : [], exposed_to: Array.isArray(raw.exposed_to) ? raw.exposed_to.filter(isText) : [],
    ...(raw.fake_id === true ? { fake_id: true } : {}), construction: c,
    ...(isSafeInt(raw.buy_price) && raw.buy_price >= 0 ? { buy_price: raw.buy_price } : {}), ...(isText(raw.shop) ? { shop: raw.shop } : {}),
    furniture: readFurniture(raw.furniture), rooms: readRoomChoices(raw.rooms), stash: readStash(raw.stash), safe_cash: nat(raw.safe_cash),
  }
}

function readFurniture(v: unknown): FurnitureRow[] {
  if (!Array.isArray(v)) return []
  const seen = new Set<string>()
  const out: FurnitureRow[] = []
  for (const r of v) {
    if (!isRecord(r) || !isText(r.uid) || seen.has(r.uid) || !isText(r.item) || !isText(r.sheet)) continue
    if (!isSafeInt(r.x) || !isSafeInt(r.y) || r.x < 0 || r.y < 0 || !(ROTS as readonly unknown[]).includes(r.rot)) continue
    seen.add(r.uid)
    out.push({ uid: r.uid, item: r.item, sheet: r.sheet, x: r.x, y: r.y, rot: r.rot as Rot, ...(isRecord(r.data) ? { data: JSON.parse(JSON.stringify(r.data)) as Record<string, unknown> } : {}) })
  }
  return out
}

function readRoomChoices(v: unknown): Record<string, { use?: string }> {
  const out: Record<string, { use?: string }> = {}
  if (isRecord(v)) for (const [id, r] of Object.entries(v)) if (isRecord(r) && isText(r.use)) out[id] = { use: r.use }
  return out
}

function readStash(v: unknown): Record<string, ItemStack[]> {
  const out: Record<string, ItemStack[]> = {}
  if (!isRecord(v)) return out
  for (const [box, list] of Object.entries(v)) {
    if (!Array.isArray(list)) continue
    const stacks: ItemStack[] = []
    for (const s of list) {
      if (!isRecord(s) || !isText(s.id) || !isSafeInt(s.qty) || s.qty <= 0) continue
      stacks.push({ id: s.id, qty: s.qty, ...(isRecord(s.data) ? { data: JSON.parse(JSON.stringify(s.data)) as Record<string, unknown> } : {}) })
    }
    if (stacks.length > 0) out[box] = stacks
  }
  return out
}

/** 讀 state.ext.home：沒有、或形狀不對的部分當成空的（回傳的是複製品，改它不會動到狀態）。main 一定指到真的有的那一處；沒有就用第一處。 */
export function readHome(state: Pick<GameState, 'ext'>): HomeState {
  const raw = state.ext[EXT]
  const r = isRecord(raw) ? raw : {}
  const bases: Record<string, Base> = {}
  if (isRecord(r.bases)) for (const [id, b] of Object.entries(r.bases)) { const base = readBase(id, b); if (base) bases[id] = base }
  const ids = Object.keys(bases)
  const main = isText(r.main) && bases[r.main] ? r.main : (ids.find((id) => bases[id]!.home) ?? ids[0] ?? null)
  for (const id of ids) bases[id]!.home = id === main
  const i = isRecord(r.inside) && isText(r.inside.base) && bases[r.inside.base] && isText(r.inside.map)
    ? { base: r.inside.base, map: r.inside.map, back: readGridPos(r.inside.back) }
    : null
  return { bases, main, seq: nat(r.seq), inside: i }
}

export const writeHome = (h: HomeState): Change => ({ op: 'ext', key: EXT, value: JSON.parse(JSON.stringify(h)) as Record<string, unknown> })

/** 每一處的次序：家排第一，其餘照租的先後。 */
export function orderedBases(h: HomeState): Base[] {
  const all = Object.values(h.bases)
  return [...all.filter((b) => b.id === h.main), ...all.filter((b) => b.id !== h.main)]
}

/** 家（main）；沒有是 null。 */
export const mainBase = (state: Pick<GameState, 'ext'>): Base | null => {
  const h = readHome(state)
  return h.main ? (h.bases[h.main] ?? null) : null
}

// ---- 查詢 ----

export const residenceEntry = (k: Cx, id: string | undefined): ResidenceEntry | undefined => (id ? k.content.get<ResidenceEntry>(RESIDENCE_KIND, id) : undefined)

/**
 * 現在的家（舊名字照留，M2 以來的入口都用它）：狀態裡有、內容裡也查得到才算。
 * residence 是內容的那一筆，但 level 換成這一處現在的等級（升過級之後內容裡的 level 還是起始的）。
 */
export function homeOf(k: Cx, state: Pick<GameState, 'ext'>): { home: Base; residence: ResidenceEntry } | null {
  const home = mainBase(state)
  const residence = home ? residenceEntry(k, home.residence) : undefined
  return home && residence ? { home, residence: { ...residence, level: home.level } } : null
}

/** 站在住處上：同一塊街區，而且（住處寫了設施的話）站在那一間設施上。 */
export function standingAt(state: Pick<GameState, 'location'>, r: Pick<ResidenceEntry, 'block' | 'facility'>): boolean {
  const loc = state.location
  if (!loc.block || loc.block !== r.block) return false
  return r.facility === undefined || loc.facility === r.facility
}

/** 現在人所在的住處（站在它的設施上，或在它的地圖裡）；家排前面。沒有是空陣列。 */
export function basesHere(state: Pick<GameState, 'ext' | 'location' | 'maps'>): Base[] {
  const h = readHome(state)
  const inside = h.inside && state.maps.at?.map === h.inside.map ? h.inside.base : null
  return orderedBases(h).filter((b) => b.id === inside || standingAt(state, b))
}

/** 這一處每週的錢：租的是週租，買斷的是管理費（週租的 fee_ratio，進位）。 */
export const weeklyCharge = (k: Cx, b: Pick<Base, 'owned' | 'rent_weekly'>): number => (b.owned ? Math.ceil(b.rent_weekly * homeRules(k).fee_ratio - 1e-9) : b.rent_weekly)

/** 租這個住處要付的押金（週租 × deposit_weeks 週）。畫面與租的流程用同一份。 */
export const depositOf = (k: Cx, r: Pick<ResidenceEntry, 'rent'>): number => r.rent * homeRules(k).deposit_weeks

/** 買斷價：寫了 buy 用它、null 不賣、沒寫是週租 × buy_weeks。 */
export function buyPriceOf(k: Cx, r: Pick<ResidenceEntry, 'rent' | 'buy'>): number | null {
  if (r.buy === null) return null
  return r.buy !== undefined ? r.buy : r.rent * homeRules(k).buy_weeks
}

/** 這一處的隱蔽：住處的 ＋ 蓋好的改裝（訊號屏蔽 +1）＋ 假身分 +2，上限 conceal_max。 */
export function concealOf(k: Cx, base: Pick<Base, 'conceal' | 'mods' | 'fake_id'>): number {
  const rules = homeRules(k)
  const mods = base.mods.reduce((s, id) => {
    const m = modEntry(k, id)
    return s + (m && m.effect.key === 'conceal' ? (m.effect.value ?? 0) : 0)
  }, 0)
  return Math.min(rules.conceal_max, base.conceal + mods + (base.fake_id ? rules.fake_id_conceal : 0))
}

/** 這一處某一級的版面（special_map 的 id）；沒畫是 null。 */
export function layoutOf(k: Cx, base: Pick<Base, 'residence'>, level: number): string | null {
  const r = residenceEntry(k, base.residence)
  const id = r?.layouts?.[String(level) as '1']
  return isText(id) ? id : null
}

/** 付一筆錢用哪一種：指定的就用指定的（不夠回 null）；沒指定先帳戶、不夠再現金。 */
export function payFor(money: GameState['money'], cost: number, want?: Pool, allowed: Pool[] = ['cred', 'cash']): Pool | null {
  if (cost <= 0) return want ?? allowed[0] ?? 'cred'
  const pools = want ? [want] : allowed
  return pools.find((p) => allowed.includes(p) && money[p] >= cost) ?? null
}

/** 把數字寫成「3 週」。 */
export const weeksText = (n: number): string => (n === 2 ? '兩週' : `${n} 週`)

/** 該區的物價倍率（內容 district 的 price_mult；沒寫是 1）。 */
export function priceMultOf(k: Cx, districtId: string): number {
  const d = k.content.get<ContentEntry & { price_mult?: unknown }>(DISTRICT_KIND, districtId)
  return d && typeof d.price_mult === 'number' && Number.isFinite(d.price_mult) && d.price_mult > 0 ? d.price_mult : 1
}

/** 總分鐘（現在）。 */
export const nowOf = (state: Pick<GameState, 'time'>): number => toMinutes(state.time)

/** 舊的住處欄位的形狀（M2 的 readRest(state).home）：測試與舊畫面對照用。沒有家是 null。 */
export interface LegacyHome {
  id: string
  deposit: number
  pool: Pool
  arrears: number
  locked: boolean
}
export function legacyHome(state: Pick<GameState, 'ext'>): LegacyHome | null {
  const b = mainBase(state)
  return b ? { id: b.residence, deposit: b.deposit, pool: b.pool, arrears: b.arrears, locked: b.locked } : null
}
