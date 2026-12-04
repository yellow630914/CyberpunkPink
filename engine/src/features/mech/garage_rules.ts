// L6 功能 mech：整備與備援路線的規則數字（mech_rule 的另一半；M6-mech-garage）。
// CRAFTING 15.2～15.4；ITEMS 14.6；dev/adr/0021 第三節、W17～W19、W83～W85。數字照設計書，資料（mech_rule/default）有寫、格式沒壞的欄位蓋掉。
// 鍵都在 mech_rule 的頂層（和戰鬥的那一半同一筆）；這個檔只管格式檢查與預設，model.ts 把兩半接起來。

import { isRecord } from '../../core'

const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v)
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0
const isTextList = (v: unknown): v is string[] => Array.isArray(v) && v.every(isText)

/** 修理的地方四種（設施種類的欄位 mech_service，W17）。 */
export const SERVICES = ['rack', 'shop', 'yard', 'factory'] as const
export type Service = (typeof SERVICES)[number]
export const SERVICE_NAME: Record<Service, string> = { rack: '自己的整備架', shop: '修車廠', yard: '整備坑', factory: '原廠的整備庫' }

export interface OverhaulRule {
  /** 修滿的修理費乘幾倍（2；自己修照 rack_mult 減半） */
  mult: number
  /** 修車廠、自己修各幾天（3、7） */
  days_shop: number
  days_self: number
  /** 要的零件類型各一件（致動器、電源、機械神經元）；等級至少是骨架的級減一 */
  parts: string[]
  /** 壞掉的武器：修理費是那件武器價的幾成（0.2） */
  weapon_pct: number
}

export interface UpgradeRule {
  /** 下一級的骨架價乘幾倍（3） */
  mult: number
  days_shop: number
  days_self: number
  /** 要的零件類型各一件（板材、致動器、電源）；等級至少是下一級 */
  parts: string[]
}

export interface YardRoute {
  /** 墳場每週抽三具的型號清單：骨架（mech_frame）的 id，一級一筆 */
  pool: string[]
  count: number
  /** 最高幾級（3） */
  max_grade: number
  /** 殘骸價 ＝ 骨架價 × price_mult（0.5） */
  price_mult: number
  /** 街頭信譽至少幾階（0～5；熟面孔 1）；沒有信譽這一項時不問 */
  rep_min: number
}

export interface RetireRoute {
  pool: string[]
  max_grade: number
  /** 整台價 ＝ 骨架價 × price_mult（6） */
  price_mult: number
  /** 一季幾天（只用來找「每季第一個週五」；預設 91＝13 週） */
  quarter_days: number
  /** 信譽至少幾階（有號 2），而且任一位中間人的親密度至少 affinity_min */
  rep_min: number
  affinity_min: number
  /** 中間人是哪幾位（npc 的 id）；沒寫就只看信譽（W18） */
  guarantors: string[]
}

export interface AuctionRoute {
  /** 起標價 ＝ 骨架價 × start_mult（3） */
  start_mult: number
  /** 交涉的基本功與 DC（14）；成功最多壓 max_discount（0.2） */
  skill: string
  dc: number
  max_discount: number
  /** 買下之後原主勢力（骨架的牌子）的敵對值加多少（10） */
  hostility: number
  /** 一筆出價有效幾天（7） */
  days: number
  /** 同時最多幾筆出價在等（3） */
  max_open: number
  /** 多次出價（M7-economy-gaps）：每加一階是起標價的幾成（0.1）；對手固定一位，預算是起標價 × (1 + 區間內的一個固定亂數)；每一輪對手追價的機率；最多幾輪 */
  bid_step: number
  rival_cap_min: number
  rival_cap_max: number
  rival_chance: number
  max_rounds: number
}

/** 以機代酬（M7-economy-gaps；ITEMS 14.6 三、暫定）：委託人的勢力給哪個型號（內容補；預設空 → 不開）。 */
export interface PayRoute {
  /** 委託至少幾級（3） */
  grade_min: number
  /** 生成時擲中的機率（0.5） */
  chance: number
  /** 現金報酬要不少於那台標售價的幾成（0.5） */
  ratio: number
  /** 給的機體最高幾級（3；級 ＝ 委託等級 − 1，再夾到骨架的級） */
  grade_cap: number
  /** 委託人的勢力 id → 骨架 id */
  by: Record<string, string>
}

export interface RoutesRule {
  yard: YardRoute
  retire: RetireRoute
  auction: AuctionRoute
  pay: PayRoute
  /** 不能綁通用機體的機師（固定夥伴：他們只開自己的獨特機甲） */
  exclude: string[]
}

export interface GarageRules {
  /** 每點耐久的修理費 ＝ repair_base[級] × repair_per × 修理係數 × 地方倍率 */
  repair_base: [number, number, number, number, number]
  repair_per: number
  /** 每週的整備費 ＝ upkeep_base[級] × upkeep_rate × 修理係數（upkeep_base 是 LIFE 1.3 的每週固定開銷） */
  upkeep_base: [number, number, number, number, number]
  upkeep_rate: number
  /** 帳單的順序（DOWNTIME 5.1 的表沒有這一項，放在「其他」那一格：10） */
  upkeep_order: number
  /** 欠整備費：每週耐久上限減 owed_cut，最多 owed_max */
  owed_cut: number
  owed_max: number
  /** 器靈訂閱（CRAFTING 15.2；暫定的實作讀法見 ADR 0022「實作補記：器靈訂閱」）：這些牌子的骨架每週另付 骨架價 × spirit_rate（義體訂閱同一個 3%）；帳單的順序 spirit_order（1～10） */
  spirit_brands: string[]
  spirit_rate: number
  spirit_order: number
  /** 自己的整備架、修車廠與整備坑、原廠的修理費倍率 */
  rack_mult: number
  shop_mult: number
  factory_mult: number
  /** 每 20 點耐久（不滿也算）幾小時 */
  hours_per_20: { rack: number; shop: number; factory: number }
  /** 自己修失敗多花幾小時（8） */
  fail_hours: number
  /** 檢定的 DC ＝ base ＋ 級 × per_grade（10、2；修理、緊急處理、換骨架、重啟核心共用） */
  check_dc: { base: number; per_grade: number }
  overhaul: OverhaulRule
  upgrade: UpgradeRule
  /** 緊急處理：回幾點、花幾分鐘 */
  patch: { hp: number; minutes: number }
  /** 換裝的分鐘：武器、板材、輔助 */
  refit_minutes: { weapon: number; plate: number; aux: number }
  /** 板材加的耐久：I～IV 級 */
  plate_hp: [number, number, number, number]
  /** 板材連同骨架最多是同級精英生命 × cap_mult；elite_hp 是 I～V 級的精英生命 */
  cap_mult: number
  elite_hp: [number, number, number, number, number]
  /** 輔助槽的效果：感測器命中、致動器迴避加幾、電源持續加幾回合、機械神經元回灌減幾個百分點（CRAFTING 15.4） */
  aux: { sensor_hit: number; actuator_evade: number; power_turns: number; neuron_backlash: number }
  /** 零件不能高過骨架的級；帶這個招牌（過頭、超規）的骨架可以高一級 */
  overspec_trait: string
  /** 有授權鎖的牌子（修理只吃同牌子的零件） */
  locked_brands: string[]
  /** 換骨架：舊骨架賣回骨架價的幾成（0.5） */
  reframe_sell: number
  /** 換骨架花的分鐘（4 小時；暫定，CRAFTING 沒寫） */
  reframe_minutes: number
  routes: RoutesRule
}

export const DEFAULT_GARAGE_RULES: GarageRules = {
  repair_base: [150, 500, 1600, 6000, 19000], repair_per: 0.08,
  upkeep_base: [250, 700, 2400, 7800, 25000], upkeep_rate: 0.25, upkeep_order: 10,
  owed_cut: 5, owed_max: 15,
  spirit_brands: ['kunlun'], spirit_rate: 0.03, spirit_order: 10,
  rack_mult: 0.5, shop_mult: 1, factory_mult: 1.5,
  hours_per_20: { rack: 8, shop: 4, factory: 2 }, fail_hours: 8,
  check_dc: { base: 10, per_grade: 2 },
  overhaul: { mult: 2, days_shop: 3, days_self: 7, parts: ['actuator', 'power', 'neuron'], weapon_pct: 0.2 },
  upgrade: { mult: 3, days_shop: 3, days_self: 7, parts: ['plate', 'actuator', 'power'] },
  patch: { hp: 10, minutes: 60 },
  refit_minutes: { weapon: 120, plate: 60, aux: 60 },
  plate_hp: [3, 4, 5, 6], cap_mult: 0.4, elite_hp: [110, 130, 167, 207, 250],
  aux: { sensor_hit: 1, actuator_evade: 1, power_turns: 1, neuron_backlash: 5 },
  overspec_trait: 'overspec', locked_brands: ['hizakura'], reframe_sell: 0.5, reframe_minutes: 240,
  routes: {
    yard: { pool: [], count: 3, max_grade: 3, price_mult: 0.5, rep_min: 1 },
    retire: { pool: [], max_grade: 3, price_mult: 6, quarter_days: 91, rep_min: 2, affinity_min: 40, guarantors: [] },
    auction: { start_mult: 3, skill: 'negotiate', dc: 14, max_discount: 0.2, hostility: 10, days: 7, max_open: 3, bid_step: 0.1, rival_cap_min: 0.8, rival_cap_max: 1.3, rival_chance: 0.7, max_rounds: 6 },
    pay: { grade_min: 3, chance: 0.5, ratio: 0.5, grade_cap: 3, by: {} },
    exclude: [],
  },
}

export const GARAGE_FIELDS = ['repair_base', 'repair_per', 'upkeep_base', 'upkeep_rate', 'upkeep_order', 'owed_cut', 'owed_max', 'spirit_brands', 'spirit_rate', 'spirit_order', 'rack_mult', 'shop_mult', 'factory_mult', 'hours_per_20', 'fail_hours', 'check_dc', 'overhaul', 'upgrade', 'patch', 'refit_minutes', 'plate_hp', 'cap_mult', 'elite_hp', 'aux', 'overspec_trait', 'locked_brands', 'reframe_sell', 'reframe_minutes', 'routes'] as const

/** 一個物件的鍵都要在清單裡（回傳每個多餘的鍵一條）。 */
function strict(at: string, o: Record<string, unknown>, keys: readonly string[]): string[] {
  return Object.keys(o).filter((key) => !keys.includes(key)).map((key) => `${at}.${key}：沒有這個欄位（可以寫的：${keys.join('、')}）`)
}

/** 一組由內建值長出來的巢狀物件：只取格式沒壞的欄位。 */
function pick<T extends object>(base: T, raw: unknown, ok: (key: string, v: unknown) => boolean): T {
  const out = { ...base } as Record<string, unknown>
  if (isRecord(raw)) for (const key of Object.keys(base)) if (raw[key] !== undefined && ok(key, raw[key])) out[key] = Array.isArray(raw[key]) ? [...(raw[key] as unknown[])] : raw[key]
  return out as T
}

const posInt = (v: unknown, max = 9999): boolean => isInt(v) && v >= 0 && v <= max
const nonNeg = (v: unknown): boolean => isNum(v) && v >= 0 && v <= 1e7
const fixedList = (v: unknown, n: number, ok: (x: unknown) => boolean): boolean => Array.isArray(v) && v.length === n && v.every(ok)

/** 整備那一半的格式檢查：回傳每一個問題一條，沒有問題是空的。 */
export function garageRuleProblems(e: Record<string, unknown>): string[] {
  const p: string[] = []
  if (e.repair_base !== undefined && !fixedList(e.repair_base, 5, (x) => isNum(x) && x >= 0)) p.push('repair_base 要是 5 個 0 以上的數字（I～V 級的修理基準）')
  if (e.upkeep_base !== undefined && !fixedList(e.upkeep_base, 5, (x) => isNum(x) && x >= 0)) p.push('upkeep_base 要是 5 個 0 以上的數字（I～V 級每週的固定開銷）')
  if (e.elite_hp !== undefined && !fixedList(e.elite_hp, 5, (x) => isInt(x) && x >= 1)) p.push('elite_hp 要是 5 個 1 以上的整數（I～V 級的精英生命）')
  if (e.plate_hp !== undefined && !fixedList(e.plate_hp, 4, (x) => isInt(x) && x >= 0 && x <= 99)) p.push('plate_hp 要是 4 個 0～99 的整數（板材 I～IV 級加的耐久）')
  for (const f of ['repair_per', 'upkeep_rate', 'rack_mult', 'shop_mult', 'factory_mult', 'cap_mult', 'reframe_sell'] as const) if (e[f] !== undefined && !(isNum(e[f]) && (e[f] as number) >= 0 && (e[f] as number) <= 100)) p.push(`${f} 要是 0～100 的數字`)
  for (const f of ['upkeep_order', 'owed_cut', 'owed_max', 'fail_hours', 'reframe_minutes'] as const) if (e[f] !== undefined && !posInt(e[f], 1000)) p.push(`${f} 要是 0～1000 的整數`)
  if (e.overspec_trait !== undefined && !isText(e.overspec_trait)) p.push('overspec_trait 要是文字（招牌 id）')
  if (e.locked_brands !== undefined && !isTextList(e.locked_brands)) p.push('locked_brands 要是牌子 id 的陣列')
  if (e.spirit_brands !== undefined && !isTextList(e.spirit_brands)) p.push('spirit_brands 要是牌子 id 的陣列（有器靈訂閱的牌子）')
  if (e.spirit_rate !== undefined && !(isNum(e.spirit_rate) && e.spirit_rate >= 0 && e.spirit_rate <= 1)) p.push('spirit_rate 要是 0～1 的數字（器靈訂閱每週付骨架價的幾成）')
  if (e.spirit_order !== undefined && !(isInt(e.spirit_order) && e.spirit_order >= 1 && e.spirit_order <= 10)) p.push('spirit_order 要是 1～10 的整數（帳單的順序）')
  const group = (key: string, keys: readonly string[], check: (k: string, v: unknown) => string | null): void => {
    const v = e[key]
    if (v === undefined) return
    if (!isRecord(v)) return void p.push(`${key} 要是 { ${keys.join('、')} }`)
    p.push(...strict(key, v, keys))
    for (const [k2, x] of Object.entries(v)) {
      if (!keys.includes(k2)) continue
      const why = check(k2, x)
      if (why) p.push(`${key}.${k2} ${why}`)
    }
  }
  group('hours_per_20', ['rack', 'shop', 'factory'], (_k, v) => (posInt(v, 1000) ? null : '要是 0～1000 的整數（小時）'))
  group('check_dc', ['base', 'per_grade'], (_k, v) => (posInt(v, 60) ? null : '要是 0～60 的整數'))
  group('patch', ['hp', 'minutes'], (_k, v) => (posInt(v, 100000) ? null : '要是 0 以上的整數'))
  group('refit_minutes', ['weapon', 'plate', 'aux'], (_k, v) => (posInt(v, 100000) ? null : '要是 0 以上的整數（分鐘）'))
  group('aux', ['sensor_hit', 'actuator_evade', 'power_turns', 'neuron_backlash'], (_k, v) => (isInt(v) && v >= 0 && v <= 100 ? null : '要是 0～100 的整數'))
  group('overhaul', ['mult', 'days_shop', 'days_self', 'parts', 'weapon_pct'], (k2, v) => (k2 === 'parts' ? (isTextList(v) ? null : '要是零件類型的陣列') : nonNeg(v) ? null : '要是 0 以上的數字'))
  group('upgrade', ['mult', 'days_shop', 'days_self', 'parts'], (k2, v) => (k2 === 'parts' ? (isTextList(v) ? null : '要是零件類型的陣列') : nonNeg(v) ? null : '要是 0 以上的數字'))
  const r = e.routes
  if (r !== undefined) {
    if (!isRecord(r)) p.push('routes 要是 { yard、retire、auction、pay、exclude }')
    else {
      p.push(...strict('routes', r, ['yard', 'retire', 'auction', 'pay', 'exclude']))
      if (r.exclude !== undefined && !isTextList(r.exclude)) p.push('routes.exclude 要是角色 id 的陣列')
      const sub = (key: 'yard' | 'retire' | 'auction' | 'pay', keys: readonly string[], check: (k: string, v: unknown) => string | null): void => {
        const v = r[key]
        if (v === undefined) return
        if (!isRecord(v)) return void p.push(`routes.${key} 要是物件`)
        p.push(...strict(`routes.${key}`, v, keys))
        for (const [k2, x] of Object.entries(v)) {
          if (!keys.includes(k2)) continue
          const why = check(k2, x)
          if (why) p.push(`routes.${key}.${k2} ${why}`)
        }
      }
      sub('yard', ['pool', 'count', 'max_grade', 'price_mult', 'rep_min'], (k2, v) => (k2 === 'pool' ? (isTextList(v) ? null : '要是骨架 id 的陣列') : k2 === 'price_mult' ? (nonNeg(v) ? null : '要是 0 以上的數字') : posInt(v, 5) ? null : '要是 0～5 的整數'))
      sub('retire', ['pool', 'max_grade', 'price_mult', 'quarter_days', 'rep_min', 'affinity_min', 'guarantors'], (k2, v) => (k2 === 'pool' || k2 === 'guarantors' ? (isTextList(v) ? null : '要是 id 的陣列') : k2 === 'price_mult' ? (nonNeg(v) ? null : '要是 0 以上的數字') : k2 === 'quarter_days' ? (isInt(v) && v >= 7 && v <= 1000 ? null : '要是 7～1000 的整數') : k2 === 'affinity_min' ? (isInt(v) && v >= 0 && v <= 100 ? null : '要是 0～100 的整數') : posInt(v, 5) ? null : '要是 0～5 的整數'))
      const unit = (v: unknown): boolean => isNum(v) && v >= 0 && v <= 1
      sub('auction', ['start_mult', 'skill', 'dc', 'max_discount', 'hostility', 'days', 'max_open', 'bid_step', 'rival_cap_min', 'rival_cap_max', 'rival_chance', 'max_rounds'], (k2, v) => (k2 === 'skill' ? (isText(v) ? null : '要是基本功的 id') : k2 === 'start_mult' ? (nonNeg(v) ? null : '要是 0 以上的數字') : k2 === 'max_discount' || k2 === 'rival_chance' ? (unit(v) ? null : '要是 0～1 的數字') : k2 === 'bid_step' ? (isNum(v) && v > 0 && v <= 1 ? null : '要是大於 0、最多 1 的數字') : k2 === 'max_rounds' ? (isInt(v) && v >= 1 && v <= 1000 ? null : '要是 1～1000 的整數') : k2 === 'rival_cap_min' || k2 === 'rival_cap_max' ? (isNum(v) && v >= 0 && v <= 10 ? null : '要是 0～10 的數字') : posInt(v, 1000) ? null : '要是 0 以上的整數'))
      sub('pay', ['grade_min', 'chance', 'ratio', 'grade_cap', 'by'], (k2, v) => (k2 === 'by' ? (isRecord(v) && Object.values(v).every(isText) ? null : '要是 { 勢力 id: 骨架 id }') : k2 === 'chance' ? (unit(v) ? null : '要是 0～1 的數字') : k2 === 'ratio' ? (nonNeg(v) ? null : '要是 0 以上的數字') : posInt(v, 5) ? null : '要是 0～5 的整數'))
      const au = isRecord(r.auction) ? r.auction : undefined
      if (au && isNum(au.rival_cap_min) && isNum(au.rival_cap_max) && au.rival_cap_min > au.rival_cap_max) p.push('routes.auction.rival_cap_min 不能大於 rival_cap_max')
    }
  }
  return p
}

/** 資料有寫、而且這個欄位的格式沒壞的蓋掉內建；格式壞的欄位整個忽略（整份資料的檢查在 ruleProblems）。 */
export function readGarageRules(e: Record<string, unknown> | undefined): GarageRules {
  const d = DEFAULT_GARAGE_RULES
  const out: GarageRules = {
    ...d, repair_base: [...d.repair_base], upkeep_base: [...d.upkeep_base], elite_hp: [...d.elite_hp], plate_hp: [...d.plate_hp], locked_brands: [...d.locked_brands], spirit_brands: [...d.spirit_brands],
    hours_per_20: { ...d.hours_per_20 }, check_dc: { ...d.check_dc }, overhaul: { ...d.overhaul, parts: [...d.overhaul.parts] }, upgrade: { ...d.upgrade, parts: [...d.upgrade.parts] },
    patch: { ...d.patch }, refit_minutes: { ...d.refit_minutes }, aux: { ...d.aux },
    routes: { yard: { ...d.routes.yard, pool: [] }, retire: { ...d.routes.retire, pool: [], guarantors: [] }, auction: { ...d.routes.auction }, pay: { ...d.routes.pay, by: {} }, exclude: [] },
  }
  if (!e) return out
  const bad = new Set(garageRuleProblems(e).map((m) => m.split(/[ .：]/)[0]))
  const okTop = (key: string): boolean => e[key] !== undefined && !bad.has(key)
  for (const f of ['repair_base', 'upkeep_base', 'elite_hp', 'plate_hp'] as const) if (okTop(f)) (out[f] as number[]) = [...(e[f] as number[])]
  for (const f of ['repair_per', 'upkeep_rate', 'upkeep_order', 'owed_cut', 'owed_max', 'spirit_rate', 'spirit_order', 'rack_mult', 'shop_mult', 'factory_mult', 'fail_hours', 'cap_mult', 'reframe_sell', 'reframe_minutes'] as const) if (okTop(f)) out[f] = e[f] as number
  if (okTop('overspec_trait')) out.overspec_trait = e.overspec_trait as string
  if (okTop('locked_brands')) out.locked_brands = [...(e.locked_brands as string[])]
  if (okTop('spirit_brands')) out.spirit_brands = [...(e.spirit_brands as string[])]
  if (okTop('hours_per_20')) out.hours_per_20 = pick(d.hours_per_20, e.hours_per_20, () => true)
  if (okTop('check_dc')) out.check_dc = pick(d.check_dc, e.check_dc, () => true)
  if (okTop('patch')) out.patch = pick(d.patch, e.patch, () => true)
  if (okTop('refit_minutes')) out.refit_minutes = pick(d.refit_minutes, e.refit_minutes, () => true)
  if (okTop('aux')) out.aux = pick(d.aux, e.aux, () => true)
  if (okTop('overhaul')) out.overhaul = pick(d.overhaul, e.overhaul, () => true)
  if (okTop('upgrade')) out.upgrade = pick(d.upgrade, e.upgrade, () => true)
  if (okTop('routes') && isRecord(e.routes)) {
    const r = e.routes
    out.routes = {
      yard: pick(d.routes.yard, r.yard, () => true), retire: pick(d.routes.retire, r.retire, () => true), auction: pick(d.routes.auction, r.auction, () => true),
      pay: { ...pick(d.routes.pay, r.pay, () => true), by: isRecord(r.pay) && isRecord(r.pay.by) && Object.values(r.pay.by).every(isText) ? { ...(r.pay.by as Record<string, string>) } : {} },
      exclude: isTextList(r.exclude) ? [...r.exclude] : [],
    }
  }
  return out
}
