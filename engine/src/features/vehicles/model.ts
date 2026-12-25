// L6 功能 vehicles：型別、內容種類的格式、規則表、存檔的讀與夾值、算出來的數字（specOf）。
// 規格：dev/work/M7-vehicles.md「新的格式與鍵」；dev/adr/0024 D8 與文末「實作補記：M7-vehicles」。
// 存檔 state.ext.vehicles：{ seq, active?, owned: [{ uid, id, since, cargo, mods, wrecked? }] }；讀的時候夾值（壞的丟掉、不崩）。

import type { Change, Condition, ContentEntry, GameState, ItemStack, Kernel } from '../../core'
import { clone, isRecord, isSafeInt } from '../../core'

export const OWNER = 'vehicles'
export const EXT = 'vehicles'
export const VEHICLE_KIND = 'vehicle'
export const MOD_KIND = 'vehicle_mod'
export const SHOP_KIND = 'vehicle_shop'
export const RULE_KIND = 'vehicle_rule'

export const CLASSES = ['motorcycle', 'car', 'hover'] as const
export type VehicleClass = (typeof CLASSES)[number]
export const CLASS_SET: readonly string[] = CLASSES
/** 種類給人看的名字 */
export const CLASS_NAME: Readonly<Record<VehicleClass, string>> = { motorcycle: '機車', car: '汽車', hover: '浮空車' }

export const CARGO_MAX = 60
export const COVER_MAX = 200
/** 舊的欄位（不用了、不算錯；contentWarnings 提醒一次）。 */
export const OLD_FIELDS: Record<string, string> = {
  summon_ap: '叫車一律 2 行動點（編隊固定花 2 行動點）',
  leg_time_min: '改用 trip_min（城裡一趟幾分鐘）',
  chase: '沒有逐段開車與追逐',
}

// ---- 內容 ----

export interface VehicleEntry extends ContentEntry {
  name: string
  class: VehicleClass
  brand: string
  grade: number
  price: number
  trip_min: number
  cargo: number
  cover_hp: number
  mech_carry?: boolean
  seats?: number
  traits?: Array<Record<string, unknown>>
  /** 叫進戰鬥時對敵方第 1 格的人做的戰鬥效果（0km-W10，G13；summons 的 vehicle.call 做） */
  on_call?: Array<Record<string, unknown>>
  /** 擁有時一直生效的被動效果（0km-W10；來源 gear，名字寫載具；一筆剛好是被動效果七種的其中一種） */
  effects?: Array<Record<string, unknown>>
  /** 駭得了嗎（0km-W10）：false 是沒有電子零件、駭不了。現在沒有任何行動能駭載具，引擎只存、不讀 */
  hackable?: boolean
}

export interface ModEffect { trip_mult?: number; cargo_add?: number; cover_add?: number }
export const MOD_EFFECT_KEYS = ['trip_mult', 'cargo_add', 'cover_add'] as const

export interface VehicleModEntry extends ContentEntry {
  name: string
  price: number
  effect: ModEffect & Record<string, unknown>
  classes?: VehicleClass[]
  desc?: string
}

export interface VehicleShopEntry extends ContentEntry {
  sells?: string[]
  mods?: string[]
}

export interface ModDiscount { when: Condition; mult: number }

export interface VehicleRule {
  sell_mult: number
  sell_round: number
  district_mult: Record<string, number>
  no_drive: Record<VehicleClass, string[]>
  call_ability: string
  repair_at: string[]
  repair_mult: number
  mod_slots: number
  mod_discounts: ModDiscount[]
}

export const DEFAULT_VEHICLE_RULE: VehicleRule = {
  sell_mult: 0.325,
  sell_round: 10,
  district_mult: {},
  no_drive: { motorcycle: [], car: [], hover: [] },
  call_ability: 'sk_pilot_formation',
  repair_at: ['gas_garage'],
  repair_mult: 0.15,
  mod_slots: 3,
  mod_discounts: [],
}

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const isIntIn = (v: unknown, min: number, max: number): v is number => isSafeInt(v) && v >= min && v <= max
const nat = (v: unknown): number => (isSafeInt(v) && v >= 0 ? v : 0)

export function vehicleProblems(e: Record<string, unknown>): string[] {
  const p: string[] = []
  if (typeof e.id === 'string' && !e.id.startsWith('vh_')) p.push('id 要以 vh_ 開頭')
  if (!isText(e.name)) p.push('name 要是文字（不能是空的）')
  if (!(typeof e.class === 'string' && CLASS_SET.includes(e.class))) p.push(`class 要是 ${CLASSES.join('、')} 其中一個`)
  if (!isText(e.brand)) p.push('brand 要是牌子的 id（文字）')
  if (!isIntIn(e.grade, 1, 3)) p.push('grade 要是 1～3 的整數')
  if (!isSafeInt(e.price) || e.price < 1) p.push('price 要是正整數')
  if (!isIntIn(e.trip_min, 1, 240)) p.push('trip_min 要是 1～240 的整數（城裡一趟幾分鐘）')
  if (!isIntIn(e.cargo, 0, 40)) p.push('cargo 要是 0～40 的整數（後車廂能放幾種）')
  if (!isIntIn(e.cover_hp, 1, COVER_MAX)) p.push(`cover_hp 要是 1～${COVER_MAX} 的整數（叫進戰鬥時掩體的耐久）`)
  if (e.mech_carry !== undefined && typeof e.mech_carry !== 'boolean') p.push('mech_carry 要是 true 或 false')
  if (e.seats !== undefined && !(isSafeInt(e.seats) && e.seats >= 1)) p.push('seats 要是正整數')
  if (e.traits !== undefined && !(Array.isArray(e.traits) && e.traits.every(isRecord))) p.push('traits 要是物件的陣列')
  // 效果的內容（戰鬥效果的種類與被動效果的條件）要等功能都裝好才查得出，在 vehiclesFeature.ready 查；這裡只看是不是物件的陣列
  if (e.on_call !== undefined && !(Array.isArray(e.on_call) && e.on_call.length > 0 && e.on_call.every(isRecord))) p.push('on_call 要是戰鬥效果（{ op, … }）的陣列，至少一筆')
  if (e.effects !== undefined && !(Array.isArray(e.effects) && e.effects.every(isRecord))) p.push('effects 要是被動效果的陣列')
  if (e.hackable !== undefined && typeof e.hackable !== 'boolean') p.push('hackable 要是 true 或 false')
  return p
}

export function modProblems(e: Record<string, unknown>): string[] {
  const p: string[] = []
  if (typeof e.id === 'string' && !e.id.startsWith('vm_')) p.push('id 要以 vm_ 開頭')
  if (!isText(e.name)) p.push('name 要是文字（不能是空的）')
  if (!isSafeInt(e.price) || e.price < 1) p.push('price 要是正整數')
  if (!isRecord(e.effect)) p.push('effect 要是物件')
  else {
    const f = e.effect
    if (!MOD_EFFECT_KEYS.some((key) => f[key] !== undefined)) p.push(`effect 至少要有一個鍵（${MOD_EFFECT_KEYS.join('、')}）`)
    if (f.trip_mult !== undefined && !(isNum(f.trip_mult) && f.trip_mult >= 0.5 && f.trip_mult <= 1)) p.push('effect.trip_mult 要是 0.5～1 的數字')
    if (f.cargo_add !== undefined && !isIntIn(f.cargo_add, 1, 20)) p.push('effect.cargo_add 要是 1～20 的整數')
    if (f.cover_add !== undefined && !isIntIn(f.cover_add, 1, 60)) p.push('effect.cover_add 要是 1～60 的整數')
  }
  if (e.classes !== undefined && !(Array.isArray(e.classes) && e.classes.every((c) => typeof c === 'string' && CLASS_SET.includes(c)))) p.push(`classes 要是 ${CLASSES.join('、')} 的陣列`)
  if (e.desc !== undefined && typeof e.desc !== 'string') p.push('desc 要是文字')
  return p
}

export function shopProblems(e: Record<string, unknown>): string[] {
  const p: string[] = []
  const list = (key: string): string[] => {
    const v = e[key]
    if (v === undefined) return []
    if (!Array.isArray(v) || !v.every(isText)) {
      p.push(`${key} 要是 id 的陣列`)
      return []
    }
    return v
  }
  if (list('sells').length + list('mods').length === 0 && p.length === 0) p.push('sells 與 mods 至少要有一個不是空的')
  return p
}

export function ruleProblems(k: Pick<Kernel, 'conditions'>, e: Record<string, unknown>): string[] {
  const p: string[] = []
  const num = (key: string, lo: number, hi: number): void => {
    if (e[key] !== undefined && !(isNum(e[key]) && (e[key] as number) >= lo && (e[key] as number) <= hi)) p.push(`${key} 要是 ${lo}～${hi} 的數字`)
  }
  num('sell_mult', 0, 1)
  num('repair_mult', 0, 1)
  if (e.sell_round !== undefined && !isIntIn(e.sell_round, 1, 1000)) p.push('sell_round 要是 1～1000 的整數')
  if (e.mod_slots !== undefined && !isIntIn(e.mod_slots, 1, 6)) p.push('mod_slots 要是 1～6 的整數')
  if (e.call_ability !== undefined && !isText(e.call_ability)) p.push('call_ability 要是技能的 id')
  if (e.repair_at !== undefined && !(Array.isArray(e.repair_at) && e.repair_at.every(isText))) p.push('repair_at 要是設施種類的 id 陣列')
  if (e.district_mult !== undefined) {
    if (!isRecord(e.district_mult) || !Object.values(e.district_mult).every((v) => isNum(v) && v > 0)) p.push('district_mult 要是 { 區的 id: 正數 }')
  }
  if (e.no_drive !== undefined) {
    if (!isRecord(e.no_drive)) p.push('no_drive 要是 { 類: [區的 id] }')
    else for (const [key, v] of Object.entries(e.no_drive)) if (!CLASS_SET.includes(key) || !Array.isArray(v) || !v.every(isText)) p.push(`no_drive.${key} 要是 motorcycle、car、hover 其中一類，值是區的 id 陣列`)
  }
  if (e.mod_discounts !== undefined) {
    if (!Array.isArray(e.mod_discounts)) p.push('mod_discounts 要是陣列')
    else e.mod_discounts.forEach((d, i) => {
      if (!isRecord(d)) return void p.push(`mod_discounts[${i}] 要是物件`)
      p.push(...k.conditions.validate(d.when, `mod_discounts[${i}].when`))
      if (!(isNum(d.mult) && d.mult >= 0.1 && d.mult <= 1)) p.push(`mod_discounts[${i}].mult 要是 0.1～1 的數字`)
    })
  }
  return p
}

/** 規則表：資料（vehicle_rule/default）蓋掉預設，壞的欄位退回預設。 */
export function ruleOf(k: Pick<Kernel, 'content'>): VehicleRule {
  const d = DEFAULT_VEHICLE_RULE
  const e = k.content.hasKind(RULE_KIND) && k.content.has(RULE_KIND, 'default') ? (k.content.get(RULE_KIND, 'default') as unknown as Record<string, unknown>) : {}
  const numIn = (v: unknown, lo: number, hi: number, fb: number): number => (isNum(v) && v >= lo && v <= hi ? v : fb)
  const noDrive = isRecord(e.no_drive) ? e.no_drive : {}
  const texts = (v: unknown, fb: string[]): string[] => (Array.isArray(v) ? v.filter(isText) : fb)
  return {
    sell_mult: numIn(e.sell_mult, 0, 1, d.sell_mult),
    sell_round: isIntIn(e.sell_round, 1, 1000) ? e.sell_round : d.sell_round,
    district_mult: isRecord(e.district_mult) ? Object.fromEntries(Object.entries(e.district_mult).filter(([, v]) => isNum(v) && v > 0)) as Record<string, number> : {},
    no_drive: { motorcycle: texts(noDrive.motorcycle, []), car: texts(noDrive.car, []), hover: texts(noDrive.hover, []) },
    call_ability: isText(e.call_ability) ? e.call_ability : d.call_ability,
    repair_at: texts(e.repair_at, d.repair_at),
    repair_mult: numIn(e.repair_mult, 0, 1, d.repair_mult),
    mod_slots: isIntIn(e.mod_slots, 1, 6) ? e.mod_slots : d.mod_slots,
    mod_discounts: Array.isArray(e.mod_discounts)
      ? e.mod_discounts.filter((x): x is Record<string, unknown> => isRecord(x) && isRecord(x.when) && isNum(x.mult)).map((x) => ({ when: clone(x.when as Condition), mult: Math.min(1, Math.max(0.1, x.mult as number)) }))
      : [],
  }
}

// ---- 存檔 ----

export interface OwnedVehicle {
  uid: string
  id: string
  since: number
  cargo: ItemStack[]
  mods: string[]
  wrecked?: true
}

export interface VehicleStore {
  seq: number
  active?: string
  owned: OwnedVehicle[]
}

function readCargo(raw: unknown): ItemStack[] {
  if (!Array.isArray(raw)) return []
  const out: ItemStack[] = []
  for (const s of raw) {
    if (!isRecord(s) || !isText(s.id) || !isSafeInt(s.qty) || s.qty < 1) continue
    out.push({ id: s.id, qty: s.qty, ...(isRecord(s.data) ? { data: clone(s.data) } : {}) })
  }
  return out
}

/** 讀 state.ext.vehicles：形狀不對的部分當成空的、壞的項目丟掉（回傳的是複製品，改它不會動到狀態）。modSlots 是每台最多幾個改裝（規則表的 mod_slots）。 */
export function readVehicles(state: Pick<GameState, 'ext'>, modSlots: number = DEFAULT_VEHICLE_RULE.mod_slots): VehicleStore {
  const raw = state.ext[EXT]
  const r = isRecord(raw) ? raw : {}
  const owned: OwnedVehicle[] = []
  const seen = new Set<string>()
  if (Array.isArray(r.owned)) {
    for (const o of r.owned) {
      if (!isRecord(o) || !isText(o.uid) || !isText(o.id) || seen.has(o.uid)) continue
      seen.add(o.uid)
      const mods = Array.isArray(o.mods) ? [...new Set(o.mods.filter(isText))].slice(0, modSlots) : []
      owned.push({ uid: o.uid, id: o.id, since: nat(o.since), cargo: readCargo(o.cargo), mods, ...(o.wrecked === true ? { wrecked: true as const } : {}) })
    }
  }
  // seq 不比已經用掉的 uid（v<數字>）小，新的 uid 才不會撞
  let seq = nat(r.seq)
  for (const o of owned) {
    const m = /^v(\d+)$/.exec(o.uid)
    if (m && Number(m[1]) > seq) seq = Number(m[1])
  }
  const active = isText(r.active) && seen.has(r.active) ? r.active : undefined
  return { seq, ...(active ? { active } : {}), owned }
}

export const writeVehicles = (s: VehicleStore): Change => ({ op: 'ext', key: EXT, value: JSON.parse(JSON.stringify(s)) as Record<string, unknown> })

export const modSlotsOf = (k: Pick<Kernel, 'content'>): number => ruleOf(k).mod_slots

// ---- 查內容 ----

export const vehicleEntry = (k: Pick<Kernel, 'content'>, id: string): VehicleEntry | undefined =>
  k.content.hasKind(VEHICLE_KIND) && k.content.has(VEHICLE_KIND, id) ? k.content.get<VehicleEntry>(VEHICLE_KIND, id) : undefined
export const modEntry = (k: Pick<Kernel, 'content'>, id: string): VehicleModEntry | undefined =>
  k.content.hasKind(MOD_KIND) && k.content.has(MOD_KIND, id) ? k.content.get<VehicleModEntry>(MOD_KIND, id) : undefined
export const shopEntries = (k: Pick<Kernel, 'content'>): VehicleShopEntry[] => (k.content.hasKind(SHOP_KIND) ? k.content.list<VehicleShopEntry>(SHOP_KIND) : [])

/** 背包裡的東西不只物品：設計圖（武器框、護甲）、零件、構裝、SKIN、快駭、甲板都有名字，不露代號（0ku-1；和 home 的儲物同一個寫法，功能之間不互相 import）。 */
const NAME_KINDS = ['item', 'blueprint', 'part', 'construct', 'skin', 'quickhack', 'deck'] as const
export const itemName = (k: Pick<Kernel, 'content'>, id: string): string => {
  for (const kind of NAME_KINDS) {
    if (!k.content.hasKind(kind) || !k.content.has(kind, id)) continue
    const n = (k.content.get(kind, id) as { name?: unknown }).name
    if (typeof n === 'string' && n) return n
  }
  return id
}

/** 這台車載不載得下機甲：資料明寫的照寫；沒寫時機車不行，汽車與浮空車可以。 */
export const mechCarryOf = (v: VehicleEntry): boolean => (typeof v.mech_carry === 'boolean' ? v.mech_carry : v.class !== 'motorcycle')

export const ownedByUid = (s: VehicleStore, uid: string): OwnedVehicle | undefined => s.owned.find((o) => o.uid === uid)

/** 現在開的那一台：active 指到的；沒有就是第一台資料還在的；再沒有就是第一台（資料不見的）。沒有車是 undefined。 */
export function activeOf(k: Pick<Kernel, 'content'>, s: VehicleStore): OwnedVehicle | undefined {
  return ownedByUid(s, s.active ?? '') ?? s.owned.find((o) => vehicleEntry(k, o.id)) ?? s.owned[0]
}

// ---- 算出來的數字 ----

export interface Spec { trip: number; cargo: number; cover: number }

/** 只算資料找得到、而且 classes 符合這台車的改裝。 */
export function activeMods(k: Pick<Kernel, 'content'>, owned: OwnedVehicle, v: VehicleEntry): VehicleModEntry[] {
  return owned.mods.flatMap((id) => {
    const m = modEntry(k, id)
    return m && (!m.classes || m.classes.includes(v.class)) ? [m] : []
  })
}

const round2 = (n: number): number => Math.round(n * 100) / 100

/** 這台車的速度、後車廂、掩體耐久（畫面、開車、叫車都用它）。資料不見的車算不出來，回 null。 */
export function specOfEntry(k: Pick<Kernel, 'content'>, owned: OwnedVehicle, v: VehicleEntry): Spec {
  let trip = v.trip_min
  let cargo = v.cargo
  let cover = v.cover_hp
  for (const m of activeMods(k, owned, v)) {
    if (isNum(m.effect.trip_mult)) trip *= m.effect.trip_mult
    if (isNum(m.effect.cargo_add)) cargo += m.effect.cargo_add
    if (isNum(m.effect.cover_add)) cover += m.effect.cover_add
  }
  return { trip: round2(trip), cargo: Math.min(CARGO_MAX, cargo), cover: Math.min(COVER_MAX, cover) }
}

/** 資料不見的車回 { trip: 0, cargo: 0, cover: 0 }。 */
export function specOf(k: Pick<Kernel, 'content'>, owned: OwnedVehicle): Spec {
  const v = vehicleEntry(k, owned.id)
  return v ? specOfEntry(k, owned, v) : { trip: 0, cargo: 0, cover: 0 }
}

/** 捨入到 sell_round 的倍數。 */
export const roundTo = (n: number, step: number): number => Math.round(n / step + 1e-9) * step

/** 賣回價：買價 × sell_mult 捨入；打爛的再扣修理費，最少 0。 */
export function sellPrice(rule: VehicleRule, v: VehicleEntry, wrecked: boolean): number {
  const base = roundTo(v.price * rule.sell_mult, rule.sell_round)
  return Math.max(0, wrecked ? base - repairFee(rule, v) : base)
}

/** 修理費：買價 × repair_mult 捨入，最少 sell_round。 */
export const repairFee = (rule: VehicleRule, v: VehicleEntry): number => Math.max(rule.sell_round, roundTo(v.price * rule.repair_mult, rule.sell_round))

export const wreckedText = (name: string): string => `${name}被打爛了，要先修好。`
export const GONE = '這台車的資料不見了。'
