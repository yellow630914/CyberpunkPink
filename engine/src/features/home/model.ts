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
// M5-home-people 多的：
//   staff_job  { id, name, wage, effect: { key, value? }, alt?, needs?, spy_chance?, faction?, spy_for?, hackable?, contract?, wage_range? }：家務六種（overridable；內建的 DEFAULT_STAFF_JOBS 在 install 時登記進 k.content，資料裡同 id 的整筆取代）
//   home_rule 多：people（住戶、同居、家務、訪客、上門、闖空門的數字；格式見 PeopleRules）
//   Base 多：residents（留宿、同居）、staff（家務）、visitors（訪客）、asked（這一週問過的人）

import type { Change, Condition, ContentEntry, GameState, GridPos, ItemStack, Kernel, SpecialMapEntry } from '../../core'
import { isRecord, isSafeInt, toMinutes } from '../../core'
import { DEFAULT_HOME_LAYOUTS } from './defaults'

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
 * 名字用 LEGACY_EXT 開頭、不叫 EXT：state.ext 的歸屬檢查（testkit 的 checkExtReads）認的是 `const EXT = '鍵'`，這裡讀的是存檔的格式，不是 rest 現在的狀態；
 * 這一筆在 testkit 的 EXT_READ_EXCEPTIONS 明列了（功能 home、鍵 rest），不靠取名躲過掃描。
 */
export const LEGACY_EXT = 'rest'
export const LEGACY_FIELD = 'home'

export type Pool = 'cred' | 'cash'
export type Level = 0 | 1 | 2 | 3
export const LEVELS: readonly Level[] = [0, 1, 2, 3]
/** limits 的鍵：只認 '0'～'3'（查的時候用 String(level)；寫成 '01'、'1.0' 會整格沒有作用，B123）。 */
const LEVEL_KEYS: readonly string[] = LEVELS.map(String)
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

/** 住戶、家務、訪客、上門與闖空門的數字（DOWNTIME 7.8～7.10；M5-home-people；都是暫定的預設，資料 home_rule.people 可以蓋掉其中幾個）。 */
export interface PeopleRules {
  /** 留宿：家要幾級以上 */
  lodge_level: number
  /** 留宿：忠誠要幾以上 */
  lodge_loyalty: number
  /** 留宿的人忠誠低於這個數自己走 */
  lodge_leave: number
  /** 留宿的人每週忠誠加幾 */
  lodge_week: number
  /** 同居：家要幾級以上 */
  cohabit_level: number
  /** 同居：親密度要幾以上 */
  cohabit_affinity: number
  /** 同居：DC 的底（18 − ⌊(親密度 − 門檻) ÷ cohabit_step⌋） */
  cohabit_dc: number
  cohabit_step: number
  /** 已經是戀人再減幾 */
  cohabit_lover: number
  /** 同居的人親密度低於這個數搬走 */
  cohabit_leave: number
  /** 請同居的人搬走，親密度減幾 */
  cohabit_ask_off: number
  /** 同居：每天親密度加幾 */
  cohabit_day: number
  /** 同居：每週最多加幾 */
  cohabit_week_max: number
  /** 同居的人給的舒適度（每位） */
  cohabit_comfort: number
  /** 住在客房的人每週親密度額外加幾 */
  guest_affinity: number
  /** 請熟人做家務：親密度要幾以上 */
  ask_affinity: number
  /** 請熟人做家務：DC = ask_dc − ⌊親密度 ÷ ask_per⌋ */
  ask_dc: number
  ask_per: number
  /** 帶人回來：DC = bring_dc − ⌊親密度 ÷ bring_per⌋；風格合他的偏好再減 bring_style */
  bring_dc: number
  bring_per: number
  bring_style: number
  /** 訪客一次待幾小時（最少、最多） */
  visit_hours: [number, number]
  /** 訪客結束時親密度加幾（最少、最多） */
  visit_gain: [number, number]
  /** 舒適度到了這一段（第幾段，1 起）再加 visit_comfort_bonus */
  visit_comfort_tier: number
  visit_comfort_bonus: number
  /** 上門的機率 = 最高的敵對值 − visit_base − 隱蔽 × visit_conceal − 看門的（家務 guard 的效果值，預設 15）（%，最低 0） */
  visit_base: number
  visit_conceal: number
  /** 敵對值到了這個數再擲一次 */
  visit_double: number
  /** 曝光的倍率 */
  visit_expose_mult: number
  /** 曝光在敵對值降到這個數以下解除 */
  visit_expose_clear: number
  /** 欠繳到幾週，那一週必有一件討債 */
  debt_arrears: number
  /** 同居的人給的「家的溫暖」：在家睡一覺之後到下次睡一覺，所有檢定加幾 */
  warm_check: number
  /** 「吃得好」：生命上限加幾（到下次睡一覺） */
  fed_hp: number
  /** 闖空門拿走幾種（最少、最多） */
  burgle_n: [number, number]
  /** 看家的機娘或加固門在時，闖空門的檢定：1d20 + burgle_bonus 對 burgle_dc（+ 加固門的 door_dc + 看家的 burgle_watch） */
  burgle_dc: number
  burgle_watch: number
  burgle_bonus: number
  /** 主動上門（M7-npc-gaps；DOWNTIME 7.9）：熟人的親密度要幾以上、每週一擲中的機率（%） */
  dropin_affinity: number
  dropin_pct: number
  /** 看門的：每週工錢付成了，那個勢力對主角的好感加幾 */
  guard_favor: number
  /** 家用機娘每週被駭的機率（%）；換同人韌體的費用 */
  hack_pct: number
  reflash_cost: number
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
  /** 住戶、家務、訪客、上門（M5-home-people） */
  people: PeopleRules
}

export const DEFAULT_PEOPLE: PeopleRules = {
  lodge_level: 2, lodge_loyalty: 40, lodge_leave: 20, lodge_week: 1,
  cohabit_level: 1, cohabit_affinity: 80, cohabit_dc: 18, cohabit_step: 5, cohabit_lover: 4, cohabit_leave: 40, cohabit_ask_off: 15, cohabit_day: 1, cohabit_week_max: 3, cohabit_comfort: 1,
  guest_affinity: 1, ask_affinity: 20, ask_dc: 14, ask_per: 10, bring_dc: 16, bring_per: 10, bring_style: 2,
  visit_hours: [2, 4], visit_gain: [1, 3], visit_comfort_tier: 2, visit_comfort_bonus: 1,
  visit_base: 30, visit_conceal: 8, visit_double: 80, visit_expose_mult: 2, visit_expose_clear: 30, debt_arrears: 2,
  warm_check: 1, fed_hp: 2, burgle_n: [1, 3], burgle_dc: 12, burgle_watch: 4, burgle_bonus: 0,
  dropin_affinity: 50, dropin_pct: 30, guard_favor: 2, hack_pct: 5, reflash_cost: 800,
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
  people: DEFAULT_PEOPLE,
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

const PEOPLE_PAIRS: Array<keyof PeopleRules> = ['visit_hours', 'visit_gain', 'burgle_n']
const isPair = (v: unknown): v is [number, number] => Array.isArray(v) && v.length === 2 && v.every((x) => isSafeInt(x) && x >= 0 && x <= 1000) && (v[0] as number) <= (v[1] as number)

export function peopleProblems(v: unknown): string[] {
  if (!isRecord(v)) return ['people 要是一個物件（住戶、同居、家務、訪客、上門的數字）']
  const p: string[] = []
  for (const key of Object.keys(v)) {
    if (!Object.hasOwn(DEFAULT_PEOPLE, key)) p.push(`people.${key}：沒有這個欄位`)
    else if ((PEOPLE_PAIRS as string[]).includes(key)) {
      if (!isPair(v[key])) p.push(`people.${key} 要是 [最少, 最多] 兩個 0～1000 的整數`)
    } else if (!isIntIn(v[key], -1000, 1000)) p.push(`people.${key} 要是 −1000～1000 的整數`)
  }
  return p
}

/** 房租的債權人（討債的 weekly 帶 where.creditor；M7-engine-G BM9）：EVENTS_CITY 討債那一件「房租是緋櫻銀行」 */
export const DEFAULT_RENT_CREDITOR = 'hizakura'

/** 房租的債權人：home_rule 的 rent_creditor（沒寫是 DEFAULT_RENT_CREDITOR）；勢力的內容查不到回 undefined（事件的 $creditor 換不到，那一筆效果略過）。 */
export function rentCreditor(k: Pick<Kernel, 'content'>): string | undefined {
  const raw = k.content.get<ContentEntry & { rent_creditor?: unknown }>(RULE_KIND, 'default')?.rent_creditor
  const id = typeof raw === 'string' && raw.trim() !== '' ? raw : DEFAULT_RENT_CREDITOR
  return k.content.hasKind('faction') && k.content.has('faction', id) ? id : undefined
}

export function ruleProblems(e: Record<string, unknown>): string[] {
  const p: string[] = []
  if (e.people !== undefined) p.push(...peopleProblems(e.people))
  if (e.rent_creditor !== undefined && !isText(e.rent_creditor)) p.push('rent_creditor 要是勢力的 id（房租的債權人）')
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
        if (!LEVEL_KEYS.includes(lv)) p.push(`limits.${lv}：等級只有 0～3`)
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
  const legacy = k.content.get<ContentEntry & Record<string, unknown>>('rest_rule', 'default')
  const e = k.content.get<ContentEntry & Record<string, unknown>>(RULE_KIND, 'default')
  let per = RULES_BY_ENTRY.get(e ?? NO_ENTRY)
  if (!per) RULES_BY_ENTRY.set(e ?? NO_ENTRY, (per = new WeakMap()))
  let r = per.get(legacy ?? NO_ENTRY)
  if (!r) per.set(legacy ?? NO_ENTRY, (r = deepFreeze(buildHomeRules(legacy, e))))
  return r
}

const deepFreeze = <T,>(v: T): T => {
  if (v !== null && typeof v === 'object' && !Object.isFrozen(v)) {
    Object.freeze(v)
    for (const x of Object.values(v)) deepFreeze(x)
  }
  return v
}
/** 合好的規則表照內容那兩筆（rest_rule/default 與 home_rule/default）的物件身分快取（0df：畫面每步都問，以前每問一次就複製預設、逐鍵驗證）；沒有那一筆時用 NO_ENTRY 代替。回傳的是唯讀的（凍結）：要改請自己複製。 */
const NO_ENTRY: object = Object.freeze({})
const RULES_BY_ENTRY = new WeakMap<object, WeakMap<object, HomeRules>>()

function buildHomeRules(legacy: (ContentEntry & Record<string, unknown>) | undefined, e: (ContentEntry & Record<string, unknown>) | undefined): HomeRules {
  const out: HomeRules = {
    ...DEFAULT_HOME_RULES, upgrades: { ...DEFAULT_HOME_RULES.upgrades }, limits: { ...DEFAULT_HOME_RULES.limits }, uses: DEFAULT_HOME_RULES.uses, tiers: DEFAULT_HOME_RULES.tiers,
    people: { ...DEFAULT_PEOPLE, visit_hours: [...DEFAULT_PEOPLE.visit_hours], visit_gain: [...DEFAULT_PEOPLE.visit_gain], burgle_n: [...DEFAULT_PEOPLE.burgle_n] },
  }
  if (legacy) {
    for (const [key, lo, hi] of INT_FIELDS) {
      if ((key === 'deposit_weeks' || key === 'lock_weeks' || key === 'rent_order') && isSafeInt(legacy[key]) && legacy[key] >= lo && legacy[key] <= hi) (out[key] as unknown) = legacy[key]
    }
  }
  if (!e) return out
  const bad = new Set(ruleProblems(e).map((m) => m.split(/[ .：]/)[0]))
  for (const key of Object.keys(out) as Array<keyof HomeRules>) {
    if (e[key] === undefined || (bad.has(key) && key !== 'people')) continue
    if (key === 'upgrades') {
      for (const [lv, v] of Object.entries(e.upgrades as Record<string, unknown>)) if (['1', '2', '3'].includes(lv) && isUpgrade(v)) out.upgrades[lv] = { cost: v.cost, days: v.days }
    } else if (key === 'limits') {
      for (const [lv, v] of Object.entries(e.limits as Record<string, unknown>)) if (LEVEL_KEYS.includes(lv) && isLimits(v)) out.limits[lv] = { residents: v.residents, chores: v.chores }
    } else if (key === 'uses') {
      out.uses = (e.uses as UseRule[]).map((u) => ({ ...u, ...(u.any ? { any: [...u.any] } : {}), ...(u.tags ? { tags: [...u.tags] } : {}) }))
    } else if (key === 'tiers') {
      out.tiers = (e.tiers as ComfortTier[]).map((t) => ({ ...t }))
    } else if (key === 'people') {
      // 逐欄收：格式對的欄位蓋掉預設，其餘（沒有這個欄位、型別不對）忽略
      for (const [f, val] of Object.entries(e.people as Record<string, unknown>)) {
        if (!Object.hasOwn(DEFAULT_PEOPLE, f)) continue
        if ((PEOPLE_PAIRS as string[]).includes(f)) {
          if (isPair(val)) (out.people as unknown as Record<string, unknown>)[f] = [...val]
        } else if (isIntIn(val, -1000, 1000)) (out.people as unknown as Record<string, unknown>)[f] = val
      }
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

// ---- 內容：家務 ----

export const STAFF_KIND = 'staff_job'
/** 家務的效果：comfort 舒適度、watch 看家（闖空門先過一次檢定）、fed 吃得好、guard 上門的機率減、shop 店面照常營業（M5-shop 讀）、chores 家務上限 */
export const JOB_EFFECTS = ['comfort', 'watch', 'fed', 'guard', 'shop', 'chores'] as const
export type JobEffectKey = (typeof JOB_EFFECTS)[number]

export interface JobEffect {
  key: JobEffectKey
  value?: number
}

export interface StaffJobEntry extends ContentEntry {
  name: string
  /** 每週的工錢（家用機娘的韌體訂閱也算在這裡：售價 6,000 的 3%） */
  wage: number
  /** 工錢可以談的範圍（看門的 100～300）；沒寫是固定的 */
  wage_range?: [number, number]
  effect: JobEffect
  /** 另一種模式的效果（家用機娘設成「看家」） */
  alt?: JobEffect
  /** 要什麼家具功能（廚房組 kitchen、充電座 charger） */
  needs?: string
  /** 雇的時候是耳目的機率（0～1） */
  spy_chance?: number
  /** 這個職位是對哪個勢力的生意（女僕公會跟著緋櫻、看門的是保護費）；看門的沒指定勢力時用它給好感（M7-npc-gaps） */
  faction?: string
  /** 耳目旗標成立時，替哪個勢力通風報信（女僕：緋櫻；M7-npc-gaps） */
  spy_for?: string
  /** 韌體會被駭（家用機娘；M7-npc-gaps） */
  hackable?: boolean
  /** 契約人可以做（不用工錢、不佔上限） */
  contract?: boolean
  /** 給畫面看的：怎麼請、另一面 */
  how?: string
  note?: string
}

export const DEFAULT_STAFF_JOBS: readonly StaffJobEntry[] = [
  { id: 'maid', name: '派遣女僕', wage: 250, effect: { key: 'comfort', value: 2 }, spy_chance: 0.1, spy_for: 'hizakura', contract: true, how: '女僕公會（白手套）', note: '公會跟著緋櫻：10% 是家政課的耳目，你在家說的事緋櫻會知道' },
  { id: 'robot', name: '家用機娘', wage: 180, effect: { key: 'comfort', value: 2 }, alt: { key: 'watch' }, needs: 'charger', hackable: true, how: '向織女買（6,000），另付韌體訂閱（每週 3%）', note: '會被駭：竊聽、半夜開門。換同人韌體可以拔掉回報' },
  { id: 'cook', name: '廚師', wage: 200, effect: { key: 'fed' }, needs: 'kitchen', contract: true, how: '熟人、桃子屋的外包', note: '要有廚房組' },
  { id: 'guard', name: '看門的', wage: 200, wage_range: [100, 300], effect: { key: 'guard', value: 15 }, contract: true, how: '保護費：孤星連（蜂巢東側）、特攻姬（櫻町）、胭脂堂（舊港）', note: '這是對那個勢力的生意；斷了，上門的機率回升' },
  { id: 'manager', name: '店長', wage: 400, effect: { key: 'shop' }, how: '名冊上的人，或雇人', note: '三級店面一定要' },
  { id: 'clerk', name: '帳房', wage: 300, effect: { key: 'chores', value: 1 }, how: '名冊上的掮客、胭脂堂介紹', note: '他看得到你的帳' },
]

const isEffect = (v: unknown): v is JobEffect => isRecord(v) && (JOB_EFFECTS as readonly unknown[]).includes(v.key) && (v.value === undefined || (typeof v.value === 'number' && Number.isFinite(v.value)))

export function staffJobProblems(e: Record<string, unknown>): string[] {
  const p: string[] = []
  if (!isText(e.name)) p.push('要有 name')
  if (!(isSafeInt(e.wage) && e.wage >= 0)) p.push('wage（週薪）要是 0 以上的整數')
  if (!isEffect(e.effect)) p.push(`effect 要是 { key: ${JOB_EFFECTS.join('、')}, value? }`)
  if (e.alt !== undefined && !isEffect(e.alt)) p.push('alt 要是 { key, value? }')
  if (e.wage_range !== undefined && !(isPair(e.wage_range))) p.push('wage_range 要是 [最少, 最多]')
  if (e.needs !== undefined && !(isText(e.needs) && (FURN_FUNCS as readonly string[]).includes(e.needs))) p.push(`needs 要是家具的功能（${FURN_FUNCS.join('、')}）`)
  if (e.spy_chance !== undefined && !isRatio(e.spy_chance)) p.push('spy_chance 要是 0～1 的數字')
  if (e.faction !== undefined && !isText(e.faction)) p.push('faction 要是勢力的 id')
  if (e.spy_for !== undefined && !isText(e.spy_for)) p.push('spy_for 要是勢力的 id')
  if (e.hackable !== undefined && typeof e.hackable !== 'boolean') p.push('hackable 要是布林值')
  if (e.contract !== undefined && typeof e.contract !== 'boolean') p.push('contract 要是布林值')
  return p
}

/** 現在的家務表：只讀 k.content（內建的六種在 install 時登記進去；資料裡同 id 整筆取代、新的 id 加在後面）。 */
export function staffJobs(k: Cx): StaffJobEntry[] {
  return k.content.hasKind(STAFF_KIND) ? k.content.list<StaffJobEntry>(STAFF_KIND) : []
}

/** 付保護費的帳單叫什麼（事件 hm_nb_protection* 的 bill 效果寫的 name）：付著時上門的機率照看門的減。 */
export const GUARD_BILL = '看門的保護費'

export const staffJob = (k: Cx, id: string): StaffJobEntry | undefined => staffJobs(k).find((j) => j.id === id)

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

/** 待擺放的家具（搬家時舊家的家具收到新家的清單；DOWNTIME 7.2）：還沒有位置，保留原本的 uid（箱子的內容照那個 uid 跟著走）與實例資料。 */
export interface PendingFurn {
  uid: string
  item: string
  data?: Record<string, unknown>
}

export type ResidentKind = 'lodger' | 'cohabit'
export const RESIDENT_KINDS: readonly ResidentKind[] = ['lodger', 'cohabit']

/** 住戶：留宿的名冊成員（lodger）或同居的人（cohabit）。契約人不存在這裡（每次從掛點 home.people 問）。 */
export interface Resident {
  npc: string
  kind: ResidentKind
  /** 住進來的時間（總分鐘） */
  since: number
  /** 固定睡哪一間（區塊的字母）；沒寫就照床位分 */
  room?: string
  /** 同居的人這一週已經加了幾次親密度（每週最多 cohabit_week_max） */
  gain?: { week: number; n: number }
}

/** 家務：一個人或一個派遣的名額。 */
export interface StaffRow {
  /** 這一處自己的編號（s1、s2……）；帳單的項目是 staff:<id> */
  id: string
  /** 熟人（角色的 id）；派遣、機娘沒有 */
  npc?: string
  job: string
  /** 每週的工錢 */
  wage: number
  /** 雇的時候擲出來的耳目旗標（只存著，後果是內容） */
  spy?: boolean
  since: number
  /** 家用機娘的模式：沒寫是預設的效果，'alt' 是 alt（看家） */
  mode?: string
  /** 看門的：付保護費給哪個勢力（雇的時候指定；M7-npc-gaps） */
  faction?: string
  /** 家用機娘的韌體被駭了（M7-npc-gaps：外洩、看家失靈）；換成同人韌體（firmware）才清得掉 */
  hacked?: boolean
  /** 'doujin'：換過同人韌體，不再被駭、不再外洩 */
  firmware?: string
}

/** 訪客：帶回家的人。 */
export interface Visitor {
  npc: string
  /** 待到什麼時候（總分鐘） */
  until: number
  overnight?: boolean
  /** 過夜時和主角同床（不佔床位） */
  shared?: boolean
}

/** 店面一週結算留下的紀錄（shopModel.ts 的 ShopLast 就是它）。 */
export interface ShopLast {
  /** 結算的是哪一週（帳單的週編號） */
  week: number
  /** 經營結果：四級，或沒有營業（closed） */
  result: 'critical' | 'success' | 'fail' | 'fumble' | 'closed'
  /** 沒營業的原因：沒有店長也沒有人待滿一班（no_manager）、營運費沒付成（upkeep） */
  closed?: 'no_manager' | 'upkeep'
  /** 誰擲的 */
  by?: 'pc' | 'manager' | 'hired'
  natural?: number
  total?: number
  dc?: number
  income: number
  upkeep: number
}

/** 一間開起來的店面（M5-shop；DOWNTIME 7.11）。 */
export interface ShopRow {
  /** shop_kind 的 id */
  kind: string
  /** 名冊上的人當店長（雇來的店長是家務裡的 manager，不記在這裡） */
  manager?: string
  /** 人偶館：內容篩選關掉「人偶晶片的失憶工作」時只能開清醒的店 */
  awake?: boolean
  /** 開店的時間（總分鐘） */
  opened: number
  /** 這一週主角待在店裡工作的分鐘（每個週一結算後歸零） */
  week: { minutes: number }
  /** 現在在第幾階段（從 0 起算） */
  stage: number
  /** 在自己的店累計工作的分鐘 */
  minutes_total: number
  last?: ShopLast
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
  /** 三級一樓選的店面種類（升級時選的；開店的時候照它，shop.open 可以改選；M5-shop） */
  shop?: string
  /** 開起來的店面（shop.open 之後才有；工單寫成 Base.shop，名字已經被上面那一欄用掉了；M5-shop） */
  store?: ShopRow
  /** 擺好的家具（M5-home-furnish） */
  furniture: FurnitureRow[]
  /** 待擺放的家具（搬家時舊家的家具收到這裡，由玩家重新擺；擺好之前箱子裡的東西照樣在、可以取用；M5-home-links） */
  pending: PendingFurn[]
  /** 玩家改選的房間用途，鍵是版面 zones 的字母；條件不再滿足（或和預設一樣）時會被拿掉 */
  rooms: Record<string, { use?: string }>
  /** 儲物：鍵是儲物家具的 uid，或 'hidden'（暗格）；每一格是一串物品（id 加實例資料一樣的併成一疊） */
  stash: Record<string, ItemStack[]>
  /** 保險箱裡的現金晶片（不算身上的錢） */
  safe_cash: number
  /** 留宿與同居的住戶（M5-home-people；契約人不存在這裡） */
  residents: Resident[]
  /** 家務 */
  staff: StaffRow[]
  /** 訪客 */
  visitors: Visitor[]
  /** 這一週問過的人：鍵是人（同居）或 staff:<人>（請熟人做家務），值是問的那一週的編號 */
  asked: Record<string, number>
}

export interface HomeInside {
  /** 在哪一處（base 的 id） */
  base: string
  /** 家的地圖實例的 id */
  map: string
  /** 進門之前站在街區地圖上的位置（出門時站回去）；沒有格子地圖時是 null */
  back: GridPos | null
  /** 進門的時間（總分鐘）：在家待滿 3 小時的觸發點從這裡算起（M5-home-people；舊的存檔沒有，就不發） */
  since?: number
}

/** 寄放處（DOWNTIME 7.13；B049）：放不下又不能丟的東西暫時待的地方。不是家具、不佔地圖、不在任何一處住處裡；沒有上限；寄放處的東西不算身上的錢與東西。 */
export interface Depot {
  /** 家具（含固定設備），保留實例的 uid 與資料 */
  furniture: PendingFurn[]
  /** 東西：同一種（id 加實例資料一樣）併成一疊 */
  stacks: ItemStack[]
  /** 現金晶片（要存進保險箱才算你的錢；不能直接領出來花） */
  cash: number
}

export const blankDepot = (): Depot => ({ furniture: [], stacks: [], cash: 0 })

export interface HomeState {
  bases: Record<string, Base>
  /** 家（home: true 的那一處）；沒有任何住處是 null */
  main: string | null
  /** 之後給家具、住戶、店面編號用 */
  seq: number
  inside: HomeInside | null
  /** 寄放處（舊存檔沒有，讀進來當空的） */
  depot: Depot
}

export const blankHome = (): HomeState => ({ bases: {}, main: null, seq: 0, inside: null, depot: blankDepot() })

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
    ...(isSafeInt(raw.buy_price) && raw.buy_price >= 0 ? { buy_price: raw.buy_price } : {}), ...(isText(raw.shop) ? { shop: raw.shop } : {}), ...readStore(raw.store),
    furniture: readFurniture(raw.furniture), pending: readPending(raw.pending), rooms: readRoomChoices(raw.rooms), stash: readStash(raw.stash), safe_cash: nat(raw.safe_cash),
    residents: readResidents(raw.residents), staff: readStaff(raw.staff), visitors: readVisitors(raw.visitors), asked: readAsked(raw.asked),
  }
}

const RESULTS = ['critical', 'success', 'fail', 'fumble', 'closed']
const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined)

function readLast(v: unknown): ShopLast | undefined {
  if (!isRecord(v) || !isSafeInt(v.week) || !RESULTS.includes(v.result as string)) return undefined
  const roll = ['natural', 'total', 'dc'].map((f) => [f, num(v[f])] as const).filter(([, n]) => n !== undefined)
  return {
    week: v.week, result: v.result as ShopLast['result'], ...(v.closed === 'no_manager' || v.closed === 'upkeep' ? { closed: v.closed } : {}),
    ...(v.by === 'pc' || v.by === 'manager' || v.by === 'hired' ? { by: v.by } : {}), ...Object.fromEntries(roll), income: nat(v.income), upkeep: nat(v.upkeep),
  } as ShopLast
}

/** 店面的欄位：格式不對的整個略過（回傳要攤進 Base 的片段）。 */
function readStore(v: unknown): { store?: ShopRow } {
  if (!isRecord(v) || !isText(v.kind)) return {}
  const w = isRecord(v.week) && isSafeInt(v.week.minutes) && v.week.minutes > 0 ? v.week.minutes : 0
  const last = readLast(v.last)
  return {
    store: {
      kind: v.kind, ...(isText(v.manager) ? { manager: v.manager } : {}), ...(v.awake === true ? { awake: true } : {}), opened: nat(v.opened), week: { minutes: w },
      stage: isSafeInt(v.stage) && v.stage >= 0 && v.stage <= 9 ? v.stage : 0, minutes_total: nat(v.minutes_total), ...(last ? { last } : {}),
    },
  }
}

function readResidents(v: unknown): Resident[] {
  if (!Array.isArray(v)) return []
  const seen = new Set<string>()
  const out: Resident[] = []
  for (const r of v) {
    if (!isRecord(r) || !isText(r.npc) || seen.has(r.npc) || !(RESIDENT_KINDS as readonly unknown[]).includes(r.kind) || !isSafeInt(r.since)) continue
    seen.add(r.npc)
    const g = isRecord(r.gain) && isSafeInt(r.gain.week) && isSafeInt(r.gain.n) && r.gain.n > 0 ? { week: r.gain.week, n: r.gain.n } : undefined
    out.push({ npc: r.npc, kind: r.kind as ResidentKind, since: r.since, ...(isText(r.room) ? { room: r.room } : {}), ...(g ? { gain: g } : {}) })
  }
  return out
}

function readStaff(v: unknown): StaffRow[] {
  if (!Array.isArray(v)) return []
  const seen = new Set<string>()
  const out: StaffRow[] = []
  for (const r of v) {
    if (!isRecord(r) || !isText(r.id) || seen.has(r.id) || !isText(r.job) || !isSafeInt(r.wage) || r.wage < 0 || !isSafeInt(r.since)) continue
    seen.add(r.id)
    out.push({
      id: r.id, ...(isText(r.npc) ? { npc: r.npc } : {}), job: r.job, wage: r.wage, ...(r.spy === true ? { spy: true } : {}), since: r.since, ...(isText(r.mode) ? { mode: r.mode } : {}),
      ...(isText(r.faction) ? { faction: r.faction } : {}), ...(r.hacked === true ? { hacked: true } : {}), ...(r.firmware === 'doujin' ? { firmware: 'doujin' } : {}),
    })
  }
  return out
}

function readVisitors(v: unknown): Visitor[] {
  if (!Array.isArray(v)) return []
  const seen = new Set<string>()
  const out: Visitor[] = []
  for (const r of v) {
    if (!isRecord(r) || !isText(r.npc) || seen.has(r.npc) || !isSafeInt(r.until)) continue
    seen.add(r.npc)
    out.push({ npc: r.npc, until: r.until, ...(r.overnight === true ? { overnight: true } : {}), ...(r.shared === true ? { shared: true } : {}) })
  }
  return out
}

function readAsked(v: unknown): Record<string, number> {
  const out: Record<string, number> = {}
  if (isRecord(v)) for (const [k, w] of Object.entries(v)) if (isSafeInt(w) && k) out[k] = w
  return out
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

function readPending(v: unknown): PendingFurn[] {
  if (!Array.isArray(v)) return []
  const seen = new Set<string>()
  const out: PendingFurn[] = []
  for (const r of v) {
    if (!isRecord(r) || !isText(r.uid) || seen.has(r.uid) || !isText(r.item)) continue
    seen.add(r.uid)
    out.push({ uid: r.uid, item: r.item, ...(isRecord(r.data) ? { data: JSON.parse(JSON.stringify(r.data)) as Record<string, unknown> } : {}) })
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

/** 寄放處：沒有、或形狀不對的部分當成空的（家具照 uid 去重，東西照種類併疊）。 */
export function readDepot(v: unknown): Depot {
  if (!isRecord(v)) return blankDepot()
  const stacks = readStash({ depot: v.stacks }).depot ?? []
  return { furniture: readPending(v.furniture), stacks, cash: nat(v.cash) }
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
    ? { base: r.inside.base, map: r.inside.map, back: readGridPos(r.inside.back), ...(isSafeInt(r.inside.since) && r.inside.since >= 0 ? { since: r.inside.since } : {}) }
    : null
  return { bases, main, seq: nat(r.seq), inside: i, depot: readDepot(r.depot) }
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

/** 這一處某一級的版面，住處的資料自己寫的（special_map 的 id）；沒寫是 null。要讀版面的人用 homeLayout（沒寫的有內建的）。 */
export function layoutOf(k: Cx, base: Pick<Base, 'residence'>, level: number): string | null {
  const r = residenceEntry(k, base.residence)
  const id = r?.layouts?.[String(level) as '1']
  return isText(id) ? id : null
}

/**
 * 這一處某一級的版面（dev/adr/0023 P12）：住處自己寫的 layouts[等級]（內容的 special_map，要是 kind home）→ 內建的 DEFAULT_HOME_LAYOUTS[等級]（0～3 級）。
 * 每個住處每一級都有版面，所以只有住處寫了版面而內容裡找不到（載入檢查會擋）或 kind 不是 home 才是 null。
 * 內建的不在內容裡：開家的實例用 openMap 整筆存進 gen（開的人用 layoutDef 決定傳 id 還是整筆）。
 */
export function homeLayout(k: Cx, base: Pick<Base, 'residence'>, level: number): SpecialMapEntry | null {
  const id = layoutOf(k, base, level)
  if (id !== null) {
    const map = k.content.get<SpecialMapEntry>(MAP_KIND, id)
    return map && map.kind === 'home' ? map : null
  }
  return DEFAULT_HOME_LAYOUTS[level as 0 | 1 | 2 | 3] ?? null
}

/** 開這一級版面的實例時給 openMap 的定義：住處自己寫的用 id（內容裡的 special_map）；內建的給整筆（存進實例的 gen）。 */
export function layoutDef(k: Cx, base: Pick<Base, 'residence'>, level: number): string | SpecialMapEntry | null {
  const map = homeLayout(k, base, level)
  return map ? (layoutOf(k, base, level) !== null ? map.id : map) : null
}

/** 付一筆錢用哪一種：指定的就用指定的（不夠回 null）；沒指定先帳戶、不夠再現金。 */
export function payFor(money: GameState['money'], cost: number, want?: Pool, allowed: Pool[] = ['cred', 'cash']): Pool | null {
  if (cost <= 0) return want ?? allowed[0] ?? 'cred'
  const pools = want ? [want] : allowed
  return pools.find((p) => allowed.includes(p) && money[p] >= cost) ?? null
}

/**
 * 錢不夠時補在原因後面的一句（0f9）：身上有現金晶片、而這筆付不出來，就說現金換成帳戶要去洗錢、在哪裡看。
 * 這裡不查洗錢據點（功能之間不互相 import）：地方與現在能不能洗，每週帳單視窗的「補上差額」是引擎給的。
 */
export const launderTip = (money: GameState['money'], pools: readonly Pool[] = ['cred', 'cash']): string => (money.cash > 0 && pools.includes('cred') ? '現金晶片要換成帳戶得去洗錢（每週帳單的「補上差額」列出地方與現在能不能洗）。' : '')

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

/** 這一處的店面沒了（退租、賣掉）：名冊上的店長放回去，拿掉他的 busy（M5-shop）。 */
export function storeReleaseChanges(state: Pick<GameState, 'actors'>, b: Pick<Base, 'store'>): Change[] {
  const m = b.store?.manager
  return m && state.actors[m] ? [{ op: 'actor.condition', id: m, condition: 'busy', remove: true }] : []
}
