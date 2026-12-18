// L4 規則核心：區域狀態（DOWNTIME 第 6 節；dev/adr/0025；dev/work/M7-district-state.md）。
//
// 每一區有一組有期限的狀態（火拼、臨檢、斷貨……），改物價、掃描、事件、店開不開、時薪、交通、聲量、潛網、惡意程式。
// 核心管四件事，下游各功能只透過這裡的查詢讀（功能之間不互相 import）：
//   1. 內容種類 district_state（每一種狀態的名字、期限、隨機權重、效果欄位）與規則表 district_state_rule（每週幾個、AI 加的上限）
//   2. 每週隨機（只看存檔種子、區、第幾週；不存，查的時候現算）＋加上去的（事件、委託的餘波、輿論戰、城市的大事；存在 state.districts）
//   3. 查詢：districtStates（現在有哪幾個）、districtMods（合起來的倍率與旗標）、districtPriceMults、districtEventMult、districtShopClosed、
//      districtStateView、cityStateView（畫面）、districtStateText（AI 的變數）
//   4. 寫入：變更 district.add、district.end；效果 district_state（事件與任務加一區的狀態幾小時到幾天，或提早結束）；
//      條件 district_state（這一區正在發生什麼）；檢定修正 district（狀態的 checks：主角與同伴在那一區時算）
//
// 效果欄位怎麼合起來（同一區同時有幾個狀態）：倍率相乘、scan 相加、sink_check 取最小、power_out 與 no_drive 有一個就算；
// trade、goods、shops、events、checks、bridges 是清單，讀的人照自己的對象挑（查詢函式已經挑好）。
//
// 區與街區的常駐修正（M7-engine-E；dev/adr/0045）：district、block 的選填欄位 mods 寫效果欄位的子集（STANDING_MOD_KEYS），
// districtStatesAt 把它們當成兩筆不會結束的狀態（source standing）放在最前面，所以讀效果的人都不用改；districtStates 不列它們
// （條件 district_state、畫面、{{district_state}}、district.end 只看有期限的區域狀態）。格式檢查 standingModsProblems 由 world 的 validate 呼叫。

import type { ActorId, AttrId, Change, ClampNote, GameState, DistrictStateInst, DistrictStateLog } from '../types'
import { ATTR_IDS } from '../types'
import type { ContentEntry, ContentRegistry } from '../content/registry'
import { ITEM_CATEGORIES, LEGALITIES } from '../content/kinds'
import type { ChangeRegistry } from '../state/changes'
import { clone } from '../util/clone'
import { hash32, Rng } from '../util/rng'
import { isId, isRecord, isSafeInt } from '../util/sanitize'
import type { TimeRules } from '../util/time'
import { fromMinutes, MINUTES_PER_DAY, segmentOf, toMinutes, weekNumberOf, weekStartOf } from '../util/time'
import type { Condition, ConditionRegistry } from './conditions'
import type { Effect, EffectDef, EffectRegistry, EffectStepCtx } from './effects'
import type { CheckCtx, StatRegistry } from './stats'
import type { RollPart } from '../types'

export const DISTRICT_STATE_KIND = 'district_state'
export const DISTRICT_STATE_RULE_KIND = 'district_state_rule'
/** 規則表的那一筆的 id。 */
export const DISTRICT_STATE_RULE_ID = 'default'
/** 誰加的：每週隨機的那一份。 */
export const DISTRICT_SOURCE_WEEK = 'week'
/** 一種狀態最長幾天（加上去的）。 */
export const DISTRICT_STATE_MAX_DAYS = 60
/** 會被每週隨機抽到的（weight > 0）最長幾天：決定查詢往回看幾週，也決定存檔留多久。 */
export const DISTRICT_STATE_MAX_RANDOM_DAYS = 14
/** 結束超過這麼多天的紀錄在下一次寫入時清掉（要比 DISTRICT_STATE_MAX_RANDOM_DAYS 長：提早結束的隨機狀態的紀錄清掉之後不會復活）。 */
export const DISTRICT_KEEP_DAYS = 21
/** why、text 最長幾個字。 */
export const DISTRICT_TEXT_MAX = 80

/** 倍率類的效果欄位（同時有幾個就相乘；沒寫是 1）。讀的人見各欄的註解。 */
export const DISTRICT_MULT_FIELDS = [
  /** 保安：被看到之後敵對值的增量（security 的 hostility 量表 adjust） */
  'hostility_mult',
  /** 打工：時薪（work） */
  'work_mult',
  /** 交通：移動時間（步行、交通、開車、計程車） */
  'travel_mult',
  /** 惡意程式：中毒的機率（malware、二手義體） */
  'malware_mult',
  /** 惡意程式：清除的費用 */
  'clean_fee',
  /** 豔名的增量（lewd） */
  'fame_mult',
  /** 直播的觀眾（live） */
  'live_audience',
  /** 發布與動態的觸及（social、media） */
  'reach_mult',
  /** 天使急救的帳單（0kq-AN；defeat）：天使急救的戰敗事件裡每一筆帳單 ×；0 是這裡沒有急救（天使事件不選），其餘欄位的倍率都要大於 0 */
  'angel_bill',
] as const
export type DistrictMultField = (typeof DISTRICT_MULT_FIELDS)[number]

// ---- 內容的格式 ----

export interface DistrictVarChoice {
  id: string
  /** 給玩家看的名字；沒寫時勢力用短名，其餘用 id */
  name?: string
}

export interface DistrictGoodsMod {
  mult: number
  /** 物品的合法性（free、register、permit、banned）；沒寫是不限 */
  legal?: string[]
  /** 店的種類（設施種類的 id）；沒寫是不限 */
  types?: string[]
  /** 物品的類別（core 的 ITEM_CATEGORIES）；沒寫是不限 */
  item_categories?: string[]
  /** 物品的標籤（有一個對上就算）；沒寫是不限 */
  tags?: string[]
  /** true：只算二手的成品；false：只算不是二手的；沒寫是不限 */
  used?: boolean
}

export interface DistrictShopMod {
  /** 每一間對上的店關門的機率（0～1；照狀態與店的 id 雜湊決定，同一個狀態同一間店結果固定） */
  close: number
  /** 店的種類（設施種類的 id）；沒寫是不限 */
  types?: string[]
  /** 只算這個勢力撐腰的店（店的 backer）；可以寫 $變數（抗議的 $faction） */
  faction?: string
}

export interface DistrictEventMod {
  mult: number
  /** 事件的範圍（event_scope 的 id）；沒寫是不限 */
  scopes?: string[]
  /** 事件的類型（director 的 category）；沒寫是不限 */
  categories?: string[]
  /** 事件的標籤（有一個對上就算）；沒寫是不限 */
  tags?: string[]
  /** 事件的 id；沒寫是不限 */
  ids?: string[]
  /** day：清晨到下午；night：黃金時段與深夜；沒寫是整天 */
  when?: 'day' | 'night'
}

export interface DistrictCheckMod {
  /** 檢定的加減（−5～+5，不是 0） */
  amount: number
  /** 基本功的 id（有一個對上就算）；沒寫是不限 */
  skills?: string[]
  /** 屬性的 id；沒寫是不限 */
  attrs?: AttrId[]
  /** 檢定情境的標籤（有一個對上就算）；沒寫是不限 */
  tags?: string[]
}

export interface DistrictBridgeMod {
  /** 封幾座橋（這一區通往別區的橋；整數）或 all（全部） */
  close: number | 'all'
  /** close 是 all 時仍開著的橋（街區的 id） */
  open?: string[]
  /** 硬闖的檢定 DC；沒寫用預設 16（world 的 DEFAULT_BRIDGE_DC） */
  dc?: number
  /** 付錢過的價錢範圍（照狀態擲一次）；沒寫用預設 [50, 200]（world 的 DEFAULT_BRIDGE_FEE）；null ＝不收錢、不能付錢過，只能硬闖（戒嚴；使用者 2026-12-04） */
  fee?: [number, number] | null
}

export interface DistrictStateDef extends ContentEntry {
  name: string
  /** 給玩家看的一句話（區資訊、商店行情、AI 的變數） */
  text: string
  /** 天數範圍 [最少, 最多]（每週隨機擲一次；效果沒寫期限時也擲） */
  days: [number, number]
  /** 每週隨機的權重；0 或沒寫是不會被隨機抽到（只由事件、委託、城市的大事加） */
  weight?: number
  /** 只會出現在這幾區（隨機與 AI 都看）；沒寫是每一區 */
  districts?: string[]
  tags?: string[]
  /** 變數：每個變數一串可選的值（隨機時擲一個；效果可以指定） */
  vars?: Record<string, DistrictVarChoice[]>
  /** 互斥的組：同一組、變數相同的兩種狀態不並存（先來的算；清倉與斷貨） */
  exclusive?: string
  /** AI 生成的結果能不能加這一種（預設可以） */
  ai?: boolean
  /** 這個狀態進行中時，每週隨機抽其他狀態的權重倍率（城市的大事用：{ martial_law: 3 }） */
  weights?: Record<string, number>
  hostility_mult?: number
  work_mult?: number
  travel_mult?: number
  malware_mult?: number
  clean_fee?: number
  fame_mult?: number
  live_audience?: number
  reach_mult?: number
  /** 天使急救的帳單倍率（0 是沒有急救）；DISTRICT_MULT_FIELDS 的 angel_bill */
  angel_bill?: number
  /** 掃描點的強度加減（−3～+3；EQUIPMENT 6.3 節，最後夾在 0～3） */
  scan?: number
  /** 鎮溺隊清查：沉溺到這個數字以上，過掃描點與上街會被攔（0～100） */
  sink_check?: number
  /** 停電：潛網的接入艙、充電、電子的店 */
  power_out?: boolean
  /** 不能開車（自己的車與計程車） */
  no_drive?: boolean
  /** 貿易類別的行情倍率（鍵是貿易類別的 id，或 $變數） */
  trade?: Record<string, number>
  goods?: DistrictGoodsMod[]
  shops?: DistrictShopMod[]
  events?: DistrictEventMod[]
  checks?: DistrictCheckMod[]
  bridges?: DistrictBridgeMod
}

export interface DistrictStateRule {
  /** 每週每區抽幾個狀態的權重：[0 個, 1 個, 2 個, …] */
  counts: number[]
  /** AI 生成的結果加一個狀態最長幾小時 */
  ai_max_hours: number
}

export const DEFAULT_DISTRICT_STATE_RULE: DistrictStateRule = { counts: [2, 5, 3], ai_max_hours: 72 }

const DEF_KEYS = new Set([
  'id', 'name', 'text', 'days', 'weight', 'districts', 'tags', 'vars', 'exclusive', 'ai', 'weights', ...DISTRICT_MULT_FIELDS,
  'scan', 'sink_check', 'power_out', 'no_drive', 'trade', 'goods', 'shops', 'events', 'checks', 'bridges',
])
const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0
const isMult = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0 && v <= 10
const idList = (v: unknown): v is string[] => Array.isArray(v) && v.length > 0 && v.every(isId)
const textList = (v: unknown): v is string[] => Array.isArray(v) && v.length > 0 && v.every(isText)
const VAR_NAME = /^[a-z][a-z0-9_]{0,39}$/
/** $變數：寫在 trade 的鍵與 shops.faction。 */
const varRef = (v: string): string | null => (v.startsWith('$') && VAR_NAME.test(v.slice(1)) ? v.slice(1) : null)

function closedKeys(at: string, raw: Record<string, unknown>, keys: readonly string[]): string[] {
  return Object.keys(raw).filter((k) => !keys.includes(k)).map((k) => `${at}${k}：沒有這個欄位（可以寫的：${keys.join('、')}）`)
}

function listOf(at: string, v: unknown, keys: readonly string[], one: (x: Record<string, unknown>, at: string) => string[]): string[] {
  if (!Array.isArray(v) || v.length === 0) return [`${at} 要是一個非空的陣列`]
  return v.flatMap((x, i) => (isRecord(x) ? [...closedKeys(`${at}[${i}].`, x, keys), ...one(x, `${at}[${i}]`)] : [`${at}[${i}] 要是一個物件`]))
}

// ---- 效果欄位的檢查（區域狀態與區、街區的常駐修正 mods 共用；pre 是訊息前面的路徑，區域狀態是空字串、常駐修正是 mods.） ----

/** 貿易類別的鍵怎麼查（區域狀態收 $變數，常駐修正不收）。 */
type TradeKeyOk = (at: string, key: string) => string[]

/** 可以寫 0 的倍率欄位（angel_bill：0 是沒有急救）。 */
const ZERO_OK: readonly string[] = ['angel_bill']
const multProblems = (e: Record<string, unknown>, pre: string, fields: readonly string[]): string[] =>
  fields.filter((f) => e[f] !== undefined && !(isMult(e[f]) || (ZERO_OK.includes(f) && e[f] === 0)))
    .map((f) => (ZERO_OK.includes(f) ? `${pre}${f} 要是 0 以上、最多 10 的倍率（0 是沒有急救）` : `${pre}${f} 要是大於 0、最多 10 的倍率`))

const scanProblems = (e: Record<string, unknown>, pre: string): string[] =>
  e.scan !== undefined && !(Number.isInteger(e.scan) && (e.scan as number) >= -3 && (e.scan as number) <= 3 && e.scan !== 0) ? [`${pre}scan 要是 −3～+3 的整數（不是 0）`] : []

function tradeProblems(e: Record<string, unknown>, pre: string, shape: string, keyOk: TradeKeyOk): string[] {
  if (e.trade === undefined) return []
  if (!isRecord(e.trade) || Object.keys(e.trade).length === 0) return [`${pre}trade 要是 ${shape}`]
  return Object.entries(e.trade).flatMap(([k, v]) => [...keyOk(`${pre}trade.${k}`, k), ...(isMult(v) ? [] : [`${pre}trade.${k} 要是大於 0、最多 10 的倍率`])])
}

function goodsProblems(e: Record<string, unknown>, pre: string): string[] {
  if (e.goods === undefined) return []
  return listOf(`${pre}goods`, e.goods, ['mult', 'legal', 'types', 'item_categories', 'tags', 'used'], (g, at) => [
    ...(isMult(g.mult) ? [] : [`${at}.mult 要是大於 0、最多 10 的倍率`]),
    ...(g.legal === undefined || (Array.isArray(g.legal) && g.legal.length > 0 && g.legal.every((x) => (LEGALITIES as readonly unknown[]).includes(x))) ? [] : [`${at}.legal 只能寫 ${LEGALITIES.join('、')}`]),
    ...(g.types === undefined || idList(g.types) ? [] : [`${at}.types 要是店的種類（設施種類的 id）的陣列`]),
    ...(g.item_categories === undefined || (Array.isArray(g.item_categories) && g.item_categories.length > 0 && g.item_categories.every((x) => (ITEM_CATEGORIES as readonly unknown[]).includes(x))) ? [] : [`${at}.item_categories 只能寫 ${ITEM_CATEGORIES.join('、')}`]),
    ...(g.tags === undefined || textList(g.tags) ? [] : [`${at}.tags 要是物品標籤的陣列`]),
    ...(g.used === undefined || typeof g.used === 'boolean' ? [] : [`${at}.used 要是 true 或 false`]),
  ])
}

function eventsProblems(e: Record<string, unknown>, pre: string): string[] {
  if (e.events === undefined) return []
  return listOf(`${pre}events`, e.events, ['mult', 'scopes', 'categories', 'tags', 'ids', 'when'], (x, at) => [
    ...(typeof x.mult === 'number' && Number.isFinite(x.mult) && x.mult >= 0 && x.mult <= 10 ? [] : [`${at}.mult 要是 0～10 的倍率`]),
    ...(['scopes', 'categories', 'ids'] as const).flatMap((f) => (x[f] === undefined || idList(x[f]) ? [] : [`${at}.${f} 要是 id 的陣列`])),
    ...(x.tags === undefined || textList(x.tags) ? [] : [`${at}.tags 要是事件標籤的陣列`]),
    ...(x.when === undefined || x.when === 'day' || x.when === 'night' ? [] : [`${at}.when 只能是 day 或 night`]),
  ])
}

function checksProblems(e: Record<string, unknown>, pre: string): string[] {
  if (e.checks === undefined) return []
  return listOf(`${pre}checks`, e.checks, ['amount', 'skills', 'attrs', 'tags'], (c, at) => [
    ...(Number.isInteger(c.amount) && c.amount !== 0 && (c.amount as number) >= -5 && (c.amount as number) <= 5 ? [] : [`${at}.amount 要是 −5～+5 的整數（不是 0）`]),
    ...(c.skills === undefined || idList(c.skills) ? [] : [`${at}.skills 要是基本功的 id 的陣列`]),
    ...(c.attrs === undefined || (Array.isArray(c.attrs) && c.attrs.length > 0 && c.attrs.every((a) => (ATTR_IDS as readonly unknown[]).includes(a))) ? [] : [`${at}.attrs 只能寫 ${ATTR_IDS.join('、')}`]),
    ...(c.tags === undefined || textList(c.tags) ? [] : [`${at}.tags 要是檢定標籤的陣列`]),
  ])
}

/** district_state 一筆的格式（欄位是封閉清單：沒有的欄位、寫錯的值都擋）。 */
export function districtStateProblems(e: Record<string, unknown>): string[] {
  const p: string[] = []
  const name = (e as { name?: unknown }).name
  if (!isText(name)) p.push('要有 name（狀態的名字）')
  for (const key of Object.keys(e)) if (!DEF_KEYS.has(key)) p.push(`${key}：沒有這個欄位（區域狀態的欄位是封閉清單，見 DOWNTIME 6.2 節）`)
  if (!(isText(e.text) && Array.from(e.text).length <= DISTRICT_TEXT_MAX)) p.push(`要有 text（給玩家看的一句話，最多 ${DISTRICT_TEXT_MAX} 字）`)
  const weight = e.weight === undefined ? 0 : e.weight
  if (!(typeof weight === 'number' && Number.isFinite(weight) && weight >= 0)) p.push('weight 要是 0 以上的數字（0 是不會被每週隨機抽到）')
  const d = e.days
  if (!(Array.isArray(d) && d.length === 2 && d.every((x) => Number.isInteger(x) && x >= 1 && x <= DISTRICT_STATE_MAX_DAYS) && d[0] <= d[1])) {
    p.push(`days 要是 [最少, 最多] 兩個 1～${DISTRICT_STATE_MAX_DAYS} 的整數，最少不比最多大`)
  } else if (typeof weight === 'number' && weight > 0 && (d[1] as number) > DISTRICT_STATE_MAX_RANDOM_DAYS) {
    p.push(`會被每週隨機抽到的狀態（weight 大於 0）最多 ${DISTRICT_STATE_MAX_RANDOM_DAYS} 天`)
  }
  if (e.districts !== undefined && !idList(e.districts)) p.push('districts 要是區的 id 的陣列')
  if (e.tags !== undefined && !textList(e.tags)) p.push('tags 要是標籤的陣列')
  const vars = new Set<string>()
  if (e.vars !== undefined) {
    if (!isRecord(e.vars) || Object.keys(e.vars).length === 0) p.push('vars 要是 { 變數: [可選的值] }')
    else {
      for (const [key, list] of Object.entries(e.vars)) {
        if (!VAR_NAME.test(key)) p.push(`vars.${key}：變數的名字要是小寫英文開頭的小寫英數與底線`)
        vars.add(key)
        p.push(...listOf(`vars.${key}`, list, ['id', 'name'], (c, at) => [
          ...(isId(c.id) ? [] : [`${at}.id 要是 id`]),
          ...(c.name === undefined || isText(c.name) ? [] : [`${at}.name 要是非空的文字`]),
        ]))
        if (Array.isArray(list) && new Set(list.map((c) => (isRecord(c) ? c.id : c))).size !== list.length) p.push(`vars.${key}：可選的值重複`)
      }
    }
  }
  const varOk = (at: string, v: string): string[] => {
    const name = varRef(v)
    if (v.startsWith('$')) return name && vars.has(name) ? [] : [`${at}：${v} 不是這個狀態的變數（vars 裡要有 ${v.slice(1)}）`]
    return isId(v) ? [] : [`${at}：${JSON.stringify(v)} 要是 id 或 $變數`]
  }
  if (e.exclusive !== undefined && !isId(e.exclusive)) p.push('exclusive 要是互斥組的 id')
  if (e.ai !== undefined && typeof e.ai !== 'boolean') p.push('ai 要是 true 或 false')
  if (e.weights !== undefined && !(isRecord(e.weights) && Object.entries(e.weights).every(([k, v]) => isId(k) && typeof v === 'number' && Number.isFinite(v) && v >= 0))) {
    p.push('weights 要是 { 狀態的 id: 0 以上的倍率 }')
  }
  p.push(...multProblems(e, '', DISTRICT_MULT_FIELDS), ...scanProblems(e, ''))
  if (e.sink_check !== undefined && !(Number.isInteger(e.sink_check) && (e.sink_check as number) >= 0 && (e.sink_check as number) <= 100)) p.push('sink_check 要是 0～100 的整數')
  for (const f of ['power_out', 'no_drive'] as const) if (e[f] !== undefined && e[f] !== true) p.push(`${f} 只能寫 true（沒有就不寫）`)
  p.push(...tradeProblems(e, '', '{ 貿易類別或 $變數: 倍率 }', varOk), ...goodsProblems(e, ''))
  if (e.shops !== undefined) {
    p.push(...listOf('shops', e.shops, ['close', 'types', 'faction'], (s, at) => [
      ...(typeof s.close === 'number' && s.close > 0 && s.close <= 1 ? [] : [`${at}.close 要是大於 0、最多 1 的機率`]),
      ...(s.types === undefined || idList(s.types) ? [] : [`${at}.types 要是店的種類（設施種類的 id）的陣列`]),
      ...(s.faction === undefined ? [] : typeof s.faction === 'string' ? varOk(`${at}.faction`, s.faction) : [`${at}.faction 要是勢力的 id 或 $變數`]),
    ]))
  }
  p.push(...eventsProblems(e, ''), ...checksProblems(e, ''))
  if (e.bridges !== undefined) {
    const b = e.bridges
    if (!isRecord(b)) p.push('bridges 要是 { close, open?, dc?, fee? }')
    else {
      p.push(...closedKeys('bridges.', b, ['close', 'open', 'dc', 'fee']))
      if (!(b.close === 'all' || (Number.isInteger(b.close) && (b.close as number) >= 1))) p.push('bridges.close 要是 1 以上的整數或 all')
      if (b.open !== undefined && !(idList(b.open) && b.close === 'all')) p.push('bridges.open 要是街區的 id 的陣列，只在 close 是 all 時寫')
      if (b.dc !== undefined && !(Number.isInteger(b.dc) && (b.dc as number) >= 5 && (b.dc as number) <= 30)) p.push('bridges.dc 要是 5～30 的整數')
      const f = b.fee
      if (f !== undefined && f !== null && !(Array.isArray(f) && f.length === 2 && f.every((x) => isSafeInt(x) && x >= 0) && f[0] <= f[1])) p.push('bridges.fee 要是 [最少, 最多] 兩個 0 以上的整數，或 null（不能付錢過）')
    }
  }
  return p
}

/** district_state_rule 一筆的格式（id 只能是 default）。 */
export function districtStateRuleProblems(e: Record<string, unknown>): string[] {
  const p: string[] = []
  if (e.id !== DISTRICT_STATE_RULE_ID) p.push(`id 只能是 ${DISTRICT_STATE_RULE_ID}（規則表只有一筆）`)
  p.push(...closedKeys('', e, ['id', 'counts', 'ai_max_hours']))
  if (e.counts !== undefined && !(Array.isArray(e.counts) && e.counts.length >= 1 && e.counts.length <= 6 && e.counts.every((x) => typeof x === 'number' && Number.isFinite(x) && x >= 0) && e.counts.some((x) => (x as number) > 0))) {
    p.push('counts 要是 1～6 個 0 以上的權重（[0 個, 1 個, 2 個…]），至少一個大於 0')
  }
  if (e.ai_max_hours !== undefined && !(Number.isInteger(e.ai_max_hours) && (e.ai_max_hours as number) >= 1 && (e.ai_max_hours as number) <= DISTRICT_STATE_MAX_DAYS * 24)) {
    p.push(`ai_max_hours 要是 1～${DISTRICT_STATE_MAX_DAYS * 24} 的整數`)
  }
  return p
}

// ---- 區與街區的常駐修正 mods（M7-engine-E；dev/adr/0045；DISTRICTS 1.1 節、SITES 1.2 節、DATA 第 12 節） ----

/** 誰加的：區與街區的常駐修正（districtStatesAt 放在最前面的那幾筆）。 */
export const DISTRICT_SOURCE_STANDING = 'standing'
/** 常駐修正寫在哪兩種內容上（world 的內容種類）。 */
export const STANDING_KINDS = ['district', 'block'] as const
export type StandingKind = (typeof STANDING_KINDS)[number]
/** 區的 mods 收的鍵：區域狀態效果欄位的子集（倍率照 DISTRICT_MULT_FIELDS 的順序）。 */
export const STANDING_MOD_KEYS = ['work_mult', 'travel_mult', 'fame_mult', 'live_audience', 'reach_mult', 'angel_bill', 'scan', 'trade', 'goods', 'events', 'checks'] as const
export type StandingModKey = (typeof STANDING_MOD_KEYS)[number]
export type StandingMods = Partial<Pick<DistrictStateDef, StandingModKey>>
/** 街區的 mods 不收 fame_mult：豔名的量表照區記，查詢不帶街區（lewd 的 adjust 問 { district }）。 */
const BLOCK_MOD_KEYS: readonly StandingModKey[] = STANDING_MOD_KEYS.filter((key) => key !== 'fame_mult')
/** 這一種內容的 mods 收哪些鍵。 */
export const standingModKeys = (kind: StandingKind): readonly StandingModKey[] => (kind === 'block' ? BLOCK_MOD_KEYS : STANDING_MOD_KEYS)
/** 常駐的項目的結束時間（「一直」；存得進 JSON 的最大整數）。 */
export const STANDING_UNTIL = Number.MAX_SAFE_INTEGER

/** 只有區域狀態收的鍵（有期限的事）：寫在常駐修正裡擋下，訊息說為什麼。 */
const STATE_ONLY_KEYS = ['malware_mult', 'clean_fee', 'sink_check', 'power_out', 'no_drive', 'shops', 'bridges']

/** 常駐修正的 trade 只收貿易類別的 id（沒有變數）。 */
const standingTradeKey: TradeKeyOk = (at, key) =>
  key.startsWith('$') ? [`${at}：常駐修正沒有變數，要寫貿易類別的 id`] : isId(key) ? [] : [`${at}：${JSON.stringify(key)} 要是貿易類別的 id`]

/**
 * 區或街區的 mods 一筆的格式（world 的 districtProblems、blockProblems 呼叫；訊息以 mods. 開頭）。沒寫（undefined）是沒問題。
 * 每一個鍵的檢查和區域狀態同一組函式、同樣的訊息；鍵是封閉清單（不認得的、只有區域狀態收的、街區的 fame_mult 都擋，訊息說該寫在哪）；
 * 空的 {} 擋（不要就整個不寫）。
 */
export function standingModsProblems(raw: unknown, kind: StandingKind): string[] {
  if (raw === undefined) return []
  if (!isRecord(raw)) return ['mods 要是一個物件 { 修正: 值 }（區域狀態效果欄位的子集；DOWNTIME 6.3 節）']
  const keys = standingModKeys(kind)
  const p: string[] = []
  if (Object.keys(raw).length === 0) p.push('mods 至少要寫一個修正（不要就整個不寫）')
  for (const key of Object.keys(raw)) {
    if ((keys as readonly string[]).includes(key)) continue
    if (key === 'fame_mult') p.push('mods.fame_mult：街區的常駐修正不收；豔名照區記，寫在區的 mods')
    else if (key === 'hostility_mult') p.push('mods.hostility_mult：常駐修正不收；敵對值的倍率寫在區自己的 hostility_mult（{ 勢力的 id 或 *: 倍率 }；FACTIONS 6.2 節）')
    else if (STATE_ONLY_KEYS.includes(key)) p.push(`mods.${key}：只有區域狀態收（有期限的事），常駐修正不收`)
    else p.push(`mods.${key}：沒有這個欄位（可以寫的：${keys.join('、')}）`)
  }
  const mults = DISTRICT_MULT_FIELDS.filter((f) => (keys as readonly string[]).includes(f))
  p.push(
    ...multProblems(raw, 'mods.', mults), ...scanProblems(raw, 'mods.'),
    ...tradeProblems(raw, 'mods.', '{ 貿易類別: 倍率 }', standingTradeKey), ...goodsProblems(raw, 'mods.'),
    ...eventsProblems(raw, 'mods.'), ...checksProblems(raw, 'mods.'),
  )
  return p
}

/** 現在生效的規則表：資料 district_state_rule/default 蓋掉預設（沒寫的欄位照預設）。 */
export function districtStateRule(content: Pick<ContentRegistry, 'get'>): DistrictStateRule {
  const e = content.get<ContentEntry & Partial<DistrictStateRule>>(DISTRICT_STATE_RULE_KIND, DISTRICT_STATE_RULE_ID)
  return { counts: e?.counts ?? DEFAULT_DISTRICT_STATE_RULE.counts, ai_max_hours: e?.ai_max_hours ?? DEFAULT_DISTRICT_STATE_RULE.ai_max_hours }
}

/**
 * 定義兩個內容種類（createRulesKernel 呼叫）。引用只查狀態之間（weights）與勢力（shops.faction）：
 * districts 與 bridges.open 寫的區、街區**不當成引用**——核心包（CORE_PACK）沒有街區，區在世界包裡；查不到的區只是不會出現（randomDistrictStates），
 * 世界編輯器照欄位表的 x-cpp.ref 提醒（dev/adr/0025）。
 */
export function registerDistrictKinds(content: ContentRegistry): void {
  content.defineKind<DistrictStateDef>({
    kind: DISTRICT_STATE_KIND, owner: 'core', overridable: true, validate: districtStateProblems,
    refs: (e) => [
      ...Object.keys(e.weights ?? {}).map((s) => [DISTRICT_STATE_KIND, s] as [string, string]),
      ...(content.hasKind('faction') ? (e.shops ?? []).flatMap((s) => (s.faction && !s.faction.startsWith('$') ? [['faction', s.faction] as [string, string]] : [])) : []),
    ],
  })
  content.defineKind({ kind: DISTRICT_STATE_RULE_KIND, owner: 'core', overridable: true, validate: districtStateRuleProblems })
}

// ---- 存檔 ----

type DK = { content: Pick<ContentRegistry, 'get' | 'has' | 'hasKind' | 'list'>; timeRules: TimeRules }

/** state.districts 的唯讀版（沒有、壞掉的當空的；壞掉的單筆略過）。 */
export function districtLogOf(state: Pick<GameState, 'districts'>): DistrictStateLog {
  const raw = state.districts as unknown
  if (!isRecord(raw)) return { added: [], ended: {}, seq: 0 }
  const added = Array.isArray(raw.added) ? raw.added.filter((a): a is DistrictStateInst =>
    isRecord(a) && typeof a.key === 'string' && typeof a.state === 'string' && typeof a.district === 'string' && isSafeInt(a.from) && isSafeInt(a.until) && typeof a.source === 'string') : []
  const ended: Record<string, number> = {}
  if (isRecord(raw.ended)) for (const [k, v] of Object.entries(raw.ended)) if (isSafeInt(v)) ended[k] = v
  return { added, ended, seq: isSafeInt(raw.seq) && raw.seq >= 0 ? raw.seq : 0 }
}

const nowOf = (state: Pick<GameState, 'time'>): number => toMinutes(state.time)

// ---- 每週隨機 ----

export interface DistrictStateDraw extends DistrictStateInst {
  week: number
}

const defsOf = (k: DK): DistrictStateDef[] => (k.content.list(DISTRICT_STATE_KIND) as DistrictStateDef[])

/** 每週隨機的那一份要往回看幾週（看資料裡隨機狀態最長幾天）。 */
function lookbackWeeks(defs: readonly DistrictStateDef[]): number {
  const maxDays = defs.reduce((m, d) => ((d.weight ?? 0) > 0 ? Math.max(m, d.days[1]) : m), 0)
  return maxDays > 0 ? Math.ceil((6 + maxDays) / 7) - 1 : 0
}

/** 狀態的變數穩定的寫法（比對「同一個」用）。 */
const varsKey = (v: Record<string, string> | undefined): string => (v ? Object.keys(v).sort().map((k) => `${k}=${v[k]}`).join('&') : '')
const blocksKey = (b: string[] | undefined): string => (b ? [...b].sort().join(',') : '')

/**
 * 某一區某一週隨機抽到的狀態（DOWNTIME 6.1 節）：亂數只看存檔種子、區、第幾週（hash32(seed, 'district_state', 區, 週)），不存。
 * 步驟（順序固定，改了就換掉每一份存檔的城市）：
 *   1. 照規則表的 counts 抽這週幾個（0、1、2……，不超過候選的種類數）
 *   2. 候選：weight 大於 0、districts 沒寫或寫了這一區的狀態，照 id 排序；權重 × 那一週開始時這一區進行中的加上去的狀態的 weights 倍率
 *   3. 每抽一個（不放回）：開始的那一天（週一起 0～6 天，都是 06:00）、天數（days 範圍）、變數（每個變數照鍵的順序擲一個值）
 * key 是 r<週>:<區>:<第幾個>。區有內容種類時，查不到的區沒有隨機狀態。
 * 網內的區（district 內容的 net: true；world 定義的欄位，DATA 第 12 節，0cr、dev/adr/0092）也沒有：封鎖、斷貨、降流這些都是城裡的事。
 * 和常駐修正讀區的 mods 一樣，核心只讀 district 內容的這一欄，不認得 world。
 */
export function randomDistrictStates(k: DK, state: Pick<GameState, 'rng' | 'districts'>, district: string, week: number): DistrictStateDraw[] {
  if (week < 0) return []
  if (k.content.hasKind('district') && !k.content.has('district', district)) return []
  if (k.content.hasKind('district') && k.content.get<ContentEntry & { net?: unknown }>('district', district)?.net === true) return []
  const defs = defsOf(k).filter((d) => (d.weight ?? 0) > 0 && (!d.districts || d.districts.includes(district))).sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
  if (defs.length === 0) return []
  const rule = districtStateRule(k.content)
  const start = weekStartOf(week, k.timeRules)
  const season = seasonMults(k, state, district, start)
  const rng = new Rng(hash32(state.rng.seed, 'district_state', district, week))
  const n = Math.min(rng.weighted(rule.counts.map((w, i) => ({ i, w })), (x) => x.w).i, defs.length)
  const pool = defs.map((d) => ({ d, w: (d.weight ?? 0) * (season[d.id] ?? 1) })).filter((x) => x.w > 0)
  const out: DistrictStateDraw[] = []
  for (let i = 0; i < n && pool.length > 0; i++) {
    const pick = rng.weighted(pool, (x) => x.w)
    pool.splice(pool.indexOf(pick), 1)
    const from = start + rng.int(0, 6) * MINUTES_PER_DAY
    const until = from + rng.int(pick.d.days[0], pick.d.days[1]) * MINUTES_PER_DAY
    const vars: Record<string, string> = {}
    for (const key of Object.keys(pick.d.vars ?? {}).sort()) vars[key] = rng.pick(pick.d.vars![key]!).id
    out.push({ key: `r${week}:${district}:${i}`, state: pick.d.id, district, from, until, source: DISTRICT_SOURCE_WEEK, week, ...(Object.keys(vars).length ? { vars } : {}) })
  }
  return out
}

/** 那一刻這一區進行中的「加上去的」狀態給的每週隨機權重倍率（相乘）。 */
function seasonMults(k: DK, state: Pick<GameState, 'districts'>, district: string, at: number): Record<string, number> {
  const out: Record<string, number> = {}
  for (const a of districtLogOf(state).added) {
    if (a.district !== district || !(a.from <= at && at < a.until)) continue
    const w = (k.content.get(DISTRICT_STATE_KIND, a.state) as DistrictStateDef | undefined)?.weights
    for (const [id, m] of Object.entries(w ?? {})) out[id] = (out[id] ?? 1) * m
  }
  return out
}

// ---- 查詢 ----

export interface ActiveDistrictState {
  /** 第一筆的 key（同一個狀態接連的幾筆合成一筆時，keys 是全部） */
  key: string
  keys: string[]
  /** 狀態的 id */
  id: string
  /** 名字，帶變數的名字（「斷貨（電子）」） */
  name: string
  text: string
  district: string
  blocks?: string[]
  from: number
  until: number
  /** 還剩幾分鐘（查詢的那一刻起） */
  left: number
  /** week（每週隨機）、event、commission、city…… */
  source: string
  vars: Record<string, string>
  /** 這一筆固定的雜湊（下游要「照狀態擲一次」時用：封哪座橋、付錢過要多少） */
  roll: number
  why?: string
  def: DistrictStateDef
}

export interface DistrictQueryOpts {
  /** 查哪一刻（總分鐘數）；沒給是現在 */
  at?: number
}

/** 變數的名字：選項寫了 name 用它；沒寫時是勢力的就用短名；都沒有用 id。 */
function varName(k: DK, def: DistrictStateDef, key: string, value: string): string {
  const c = def.vars?.[key]?.find((x) => x.id === value)
  if (c?.name) return c.name
  const f = k.content.hasKind('faction') ? (k.content.get('faction', value) as { short?: unknown } | undefined) : undefined
  return typeof f?.short === 'string' && f.short ? f.short : value
}

function displayName(k: DK, def: DistrictStateDef, vars: Record<string, string>): string {
  const names = Object.keys(vars).sort().map((key) => varName(k, def, key, vars[key]!))
  return names.length ? `${def.name}（${names.join('、')}）` : def.name
}

interface Candidate extends DistrictStateInst {
  def: DistrictStateDef
  /** 實際結束（提早結束的算進去） */
  end: number
  random: boolean
}

/** 一區在 at 那一刻可能有關的每一筆（隨機的往回看兩倍的週數，作廢的判斷要用）。 */
function candidates(k: DK, state: Pick<GameState, 'rng' | 'districts'>, district: string, at: number): Candidate[] {
  const log = districtLogOf(state)
  const defs = defsOf(k)
  const L = lookbackWeeks(defs)
  const w = weekNumberOf(at, k.timeRules)
  const out: Candidate[] = []
  for (let week = Math.max(0, w - 2 * L); week <= w; week++) {
    for (const r of randomDistrictStates(k, state, district, week)) {
      const def = k.content.get(DISTRICT_STATE_KIND, r.state) as DistrictStateDef | undefined
      if (!def) continue
      const stop = log.ended[r.key]
      const { week: _w, ...inst } = r
      out.push({ ...inst, def, end: stop === undefined ? r.until : Math.min(r.until, stop), random: true })
    }
  }
  for (const a of log.added) {
    if (a.district !== district) continue
    const def = k.content.get(DISTRICT_STATE_KIND, a.state) as DistrictStateDef | undefined
    if (def) out.push({ ...a, def, end: a.until, random: false })
  }
  // 先來的在前；同一刻加上去的比隨機的先
  return out.sort((a, b) => a.from - b.from || Number(a.random) - Number(b.random) || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
}

/** 隨機的一筆作廢：同一區有別種、同一個互斥組、變數一樣的狀態在它開始那一刻已經在進行（DOWNTIME 6.1 節「清倉與斷貨不並存」）。 */
function isVoid(x: Candidate, all: readonly Candidate[]): boolean {
  if (!x.random || !x.def.exclusive) return false
  const vk = varsKey(x.vars)
  for (const y of all) {
    if (y === x) break
    if (y.state !== x.state && y.def.exclusive === x.def.exclusive && varsKey(y.vars) === vk && y.from <= x.from && x.from < y.end) return true
  }
  return false
}

/**
 * 一區現在（或 opts.at 那一刻）進行中的狀態（DOWNTIME 第 6 節）：每週隨機的＋加上去的，扣掉提早結束的與作廢的；
 * 同一種、變數一樣、街區一樣的幾筆合成一筆（開始取最早、結束取最晚）。沒給 district 是主角所在的那一區。照開始的時間排。
 * 這是下游讀區域狀態的唯一入口（交易、保安、事件、打工、交通、直播與發布、潛網、惡意程式都經它或下面幾個包裝讀）。
 */
export function districtStates(k: DK, state: Pick<GameState, 'rng' | 'districts' | 'time' | 'location'>, district?: string, opts: DistrictQueryOpts = {}): ActiveDistrictState[] {
  const d = district ?? state.location?.district
  if (typeof d !== 'string' || !d || !state.time) return []
  // 沒有任何一種狀態的資料、也沒有加上去的：一定是空的（檢定修正每次都問，先擋掉）
  if (defsOf(k).length === 0) return []
  const at = opts.at ?? nowOf(state)
  const all = candidates(k, state, d, at)
  const live = all.filter((x) => x.from <= at && at < x.end && !isVoid(x, all))
  const groups = new Map<string, Candidate[]>()
  for (const x of live) {
    const id = `${x.state}|${varsKey(x.vars)}|${blocksKey(x.blocks)}`
    groups.set(id, [...(groups.get(id) ?? []), x])
  }
  const out: ActiveDistrictState[] = []
  for (const g of groups.values()) {
    const first = g[0]!
    const until = Math.max(...g.map((x) => x.end))
    const vars = first.vars ?? {}
    const why = g.find((x) => x.why)?.why
    out.push({
      key: first.key, keys: g.map((x) => x.key), id: first.state, name: displayName(k, first.def, vars), text: first.def.text, district: d,
      ...(first.blocks ? { blocks: [...first.blocks] } : {}),
      from: Math.min(...g.map((x) => x.from)), until, left: until - at, source: first.source, vars: { ...vars }, roll: hash32('district_state', first.key) >>> 0,
      ...(why ? { why } : {}), def: first.def,
    })
  }
  return out.sort((a, b) => a.from - b.from || (a.key < b.key ? -1 : 1))
}

export interface DistrictPlace {
  /** 沒給是主角所在的那一區 */
  district?: string
  /** 在哪一塊街區（只在幾塊街區生效的狀態看它；沒給時只算整區的狀態） */
  block?: string
  at?: number
}

/** 常駐的項目的 key 與 id：standing:<district|block>:<id>。 */
export const standingKey = (kind: StandingKind, id: string): string => `standing:${kind}:${id}`

/** 這一筆是不是區或街區的常駐修正（不是有期限的區域狀態）。 */
export const isStandingState = (s: Pick<ActiveDistrictState, 'source'>): boolean => s.source === DISTRICT_SOURCE_STANDING

type StandingEntry = ContentEntry & { name?: unknown; district?: unknown; mods?: unknown }

/** 一筆區或街區的常駐修正當成區域狀態的 def（只取這一種收的鍵；沒寫 mods、或收的鍵一個都沒有是 null）。days 沒有意思，只為了型別。 */
function standingDef(kind: StandingKind, e: StandingEntry): DistrictStateDef | null {
  if (!isRecord(e.mods)) return null
  const mods: Record<string, unknown> = {}
  for (const key of standingModKeys(kind)) if (e.mods[key] !== undefined) mods[key] = e.mods[key]
  if (Object.keys(mods).length === 0) return null
  const name = `${typeof e.name === 'string' && e.name ? e.name : e.id}（常駐）`
  return { id: standingKey(kind, e.id), name, text: kind === 'district' ? '這一區平常就是這樣。' : '這一塊街區平常就是這樣。', days: [1, 1], ...mods } as DistrictStateDef
}

/**
 * 一個地方的常駐修正（M7-engine-E；dev/adr/0045）：先那一區的 mods、再那一塊街區的 mods，各一筆 ActiveDistrictState（source standing）。
 * 街區要屬於這一區才算；沒有 district、block 這兩種內容（沒裝 world）是空的。at 只用來算 left。
 */
export function standingStates(k: DK, district: string | undefined, block: string | undefined, at = 0): ActiveDistrictState[] {
  if (!district) return []
  const out: ActiveDistrictState[] = []
  const push = (kind: StandingKind, e: StandingEntry | undefined): void => {
    const def = e ? standingDef(kind, e) : null
    if (!def) return
    out.push({
      key: def.id, keys: [def.id], id: def.id, name: def.name, text: def.text, district, ...(kind === 'block' ? { blocks: [e!.id] } : {}),
      from: 0, until: STANDING_UNTIL, left: Math.max(0, STANDING_UNTIL - at), source: DISTRICT_SOURCE_STANDING, vars: {}, roll: hash32('district_state', def.id) >>> 0, def,
    })
  }
  if (k.content.hasKind('district')) push('district', k.content.get<StandingEntry>('district', district))
  if (block !== undefined && k.content.hasKind('block')) {
    const b = k.content.get<StandingEntry>('block', block)
    if (b && b.district === district) push('block', b)
  }
  return out
}

/**
 * 這個地方適用的狀態：最前面是常駐的項目（區的、再街區的；standingStates），然後是整區的區域狀態，加上限定街區而且對上 block 的。
 * 街區照同一條規則認：place.block，或沒給 place.district 時主角所在的街區（給了區、沒給街區就只算整區的）。
 * 讀區域狀態的效果（districtMods、districtEventMult、districtCheckParts、districtPriceMults、districtShopClosed）都經這裡，所以常駐修正自動算進去；
 * districtStates（條件 district_state、畫面、{{district_state}}、district.end）不列常駐的。
 */
export function districtStatesAt(k: DK, state: Pick<GameState, 'rng' | 'districts' | 'time' | 'location'>, place: DistrictPlace = {}): ActiveDistrictState[] {
  const block = place.block ?? (place.district === undefined ? state.location?.block : undefined)
  const district = place.district ?? state.location?.district
  const at = place.at ?? (state.time ? nowOf(state) : 0)
  const standing = standingStates(k, typeof district === 'string' && district ? district : undefined, block, at)
  const live = districtStates(k, state, place.district, place.at === undefined ? {} : { at: place.at }).filter((s) => !s.blocks || (block !== undefined && s.blocks.includes(block)))
  return standing.length ? [...standing, ...live] : live
}

export type DistrictMods = Record<DistrictMultField, number> & {
  states: ActiveDistrictState[]
  /** 掃描點強度的加減（合計；讀的人夾在 0～3） */
  scan: number
  /** 鎮溺隊清查的門檻（取最小；null 是沒有） */
  sink_check: number | null
  power_out: boolean
  no_drive: boolean
}

/** 這個地方合起來的效果（倍率相乘、scan 相加、sink_check 取最小、旗標有一個就算）。清單類的欄位用下面的專用查詢。 */
export function districtMods(k: DK, state: Pick<GameState, 'rng' | 'districts' | 'time' | 'location'>, place: DistrictPlace = {}): DistrictMods {
  const states = districtStatesAt(k, state, place)
  const out = { states, scan: 0, sink_check: null as number | null, power_out: false, no_drive: false } as DistrictMods
  for (const f of DISTRICT_MULT_FIELDS) out[f] = states.reduce((m, s) => m * (s.def[f] ?? 1), 1)
  for (const s of states) {
    out.scan += s.def.scan ?? 0
    if (s.def.sink_check !== undefined) out.sink_check = out.sink_check === null ? s.def.sink_check : Math.min(out.sink_check, s.def.sink_check)
    if (s.def.power_out) out.power_out = true
    if (s.def.no_drive) out.no_drive = true
  }
  return out
}

/** $變數換成這一筆的值（沒有值是 null）。 */
const resolveVar = (s: ActiveDistrictState, v: string): string | null => {
  const name = varRef(v)
  return name === null ? v : s.vars[name] ?? null
}

export interface DistrictPriceItem {
  /** 貿易類別的 id（trade 的 tradeCategoryOf） */
  category: string
  legal?: string
  item_category?: string
  tags?: readonly string[]
  /** 二手的成品 */
  used?: boolean
  /** 店的種類（設施種類的 id） */
  shop_type?: string
}

/**
 * 物價的倍率（TRADE 4.2 節；DOWNTIME 6.2 節）：每一個對上的狀態一筆（trade 的貿易類別 × goods 對上的每一條），倍率是 1 的不列。
 * 交易的報價把每一筆當成一步（「區域狀態：斷貨（電子）×1.5」），買與賣都乘；最後照交易自己的行情上下限夾。
 */
export function districtPriceMults(k: DK, state: Pick<GameState, 'rng' | 'districts' | 'time' | 'location'>, place: DistrictPlace, item: DistrictPriceItem): Array<{ state: ActiveDistrictState; mult: number }> {
  const out: Array<{ state: ActiveDistrictState; mult: number }> = []
  for (const s of districtStatesAt(k, state, place)) {
    let m = 1
    for (const [key, v] of Object.entries(s.def.trade ?? {})) if (resolveVar(s, key) === item.category) m *= v
    for (const g of s.def.goods ?? []) {
      if (g.legal && !(item.legal !== undefined && g.legal.includes(item.legal))) continue
      if (g.types && !(item.shop_type !== undefined && g.types.includes(item.shop_type))) continue
      if (g.item_categories && !(item.item_category !== undefined && g.item_categories.includes(item.item_category))) continue
      if (g.tags && !(item.tags && g.tags.some((t) => item.tags!.includes(t)))) continue
      if (g.used !== undefined && g.used !== (item.used === true)) continue
      m *= g.mult
    }
    if (m !== 1) out.push({ state: s, mult: m })
  }
  return out
}

/** 只看貿易類別的倍率（相乘；沒有是 1）。 */
export function districtTradeMult(k: DK, state: Pick<GameState, 'rng' | 'districts' | 'time' | 'location'>, district: string, category: string): number {
  return districtPriceMults(k, state, { district }, { category }).reduce((m, x) => m * x.mult, 1)
}

export interface DistrictShopRef {
  id: string
  district: string
  block?: string
  /** 店的種類（設施種類的 id） */
  type?: string
  /** 撐腰的勢力 */
  backer?: string
}

/**
 * 這間店是不是因為區域狀態關門（DOWNTIME 6.2 節：火拼兩成的店關、抗議那個勢力的店關、掃蕩黑市關）：回傳讓它關門的那個狀態，沒關是 null。
 * 每一條 shops 對上的店：hash32(狀態的 key, 店的 id) 換成 0～1，小於 close 就關。同一個狀態、同一間店結果固定。
 */
export function districtShopClosed(k: DK, state: Pick<GameState, 'rng' | 'districts' | 'time' | 'location'>, shop: DistrictShopRef, opts: DistrictQueryOpts = {}): ActiveDistrictState | null {
  for (const s of districtStatesAt(k, state, { district: shop.district, ...(shop.block !== undefined ? { block: shop.block } : {}), ...(opts.at !== undefined ? { at: opts.at } : {}) })) {
    for (const m of s.def.shops ?? []) {
      if (m.types && !(shop.type !== undefined && m.types.includes(shop.type))) continue
      if (m.faction !== undefined) {
        const f = resolveVar(s, m.faction)
        if (f === null || shop.backer !== f) continue
      }
      if (m.close >= 1 || (hash32('district_shop', s.key, shop.id) >>> 0) / 4294967296 < m.close) return s
    }
  }
  return null
}

export interface DistrictEventRef {
  id: string
  scope?: string
  category?: string
  tags?: readonly string[]
}

/** 事件的權重倍率（EVENTS 3.7 節；director 的 eventWeight 乘它）：每一條對上的 events 相乘；沒有是 1。night 是黃金時段與深夜。 */
export function districtEventMult(k: DK, state: Pick<GameState, 'rng' | 'districts' | 'time' | 'location'>, ev: DistrictEventRef, place: DistrictPlace = {}): number {
  const at = place.at ?? nowOf(state)
  const seg = segmentOf(fromMinutes(at), k.timeRules)
  const night = seg === 'prime' || seg === 'late'
  let m = 1
  for (const s of districtStatesAt(k, state, place)) {
    for (const e of s.def.events ?? []) {
      if (e.when && (e.when === 'night') !== night) continue
      if (e.ids && !e.ids.includes(ev.id)) continue
      if (e.scopes && !(ev.scope !== undefined && e.scopes.includes(ev.scope))) continue
      if (e.categories && !(ev.category !== undefined && e.categories.includes(ev.category))) continue
      if (e.tags && !(ev.tags && e.tags.some((t) => ev.tags!.includes(t)))) continue
      m *= e.mult
    }
  }
  return m
}

/** 封橋：這一區進行中的每一條 bridges（帶著狀態，下游照 roll 決定封哪幾座、付錢過要多少）。 */
export function districtBridgeMods(k: DK, state: Pick<GameState, 'rng' | 'districts' | 'time' | 'location'>, district: string, opts: DistrictQueryOpts = {}): Array<{ state: ActiveDistrictState; bridges: DistrictBridgeMod }> {
  return districtStates(k, state, district, opts).filter((s) => s.def.bridges).map((s) => ({ state: s, bridges: s.def.bridges! }))
}

/** 檢定的修正（狀態的 checks）：主角與隊伍裡的人在那一區（與街區）時算；每個對上的狀態一個 RollPart，source 是 district。 */
export function districtCheckParts(k: DK, state: GameState, actor: ActorId, ctx: CheckCtx): RollPart[] {
  if (!(actor === state.pc || state.party?.includes(actor))) return []
  const out: RollPart[] = []
  for (const s of districtStatesAt(k, state)) {
    let v = 0
    for (const c of s.def.checks ?? []) {
      if (c.skills && !(ctx.skill !== undefined && c.skills.includes(ctx.skill))) continue
      if (c.attrs && !c.attrs.includes(ctx.attr)) continue
      if (c.tags && !c.tags.some((t) => ctx.tags.includes(t))) continue
      v += c.amount
    }
    if (v !== 0) out.push({ label: `區域狀態：${s.name}`, value: v, source: 'district' })
  }
  return out
}

// ---- 畫面 ----

/** 還剩多久的白話：一天以上「剩 N 天」（無條件進位）、一小時以上「剩 N 小時」、不到一小時「剩不到 1 小時」。 */
export function districtLeftText(left: number): string {
  if (left >= MINUTES_PER_DAY) return `剩 ${Math.ceil(left / MINUTES_PER_DAY)} 天`
  if (left >= 60) return `剩 ${Math.ceil(left / 60)} 小時`
  return '剩不到 1 小時'
}

export interface DistrictStateRow {
  key: string
  id: string
  name: string
  text: string
  left: number
  leftText: string
  until: number
  source: string
  blocks?: string[]
  why?: string
}

export interface DistrictStateViewData {
  district: string
  /** 區的名字（有 district 內容時；沒有是 id） */
  name: string
  rows: DistrictStateRow[]
}

const districtName = (k: DK, id: string): string => {
  const n = k.content.hasKind('district') ? (k.content.get('district', id) as { name?: unknown } | undefined)?.name : undefined
  return typeof n === 'string' && n ? n : id
}

/** 一區的狀態給畫面（區資訊、商店行情、這裡）：名字、一句話、剩幾天。 */
export function districtStateView(k: DK, state: Pick<GameState, 'rng' | 'districts' | 'time' | 'location'>, district?: string): DistrictStateViewData {
  const d = district ?? state.location?.district ?? ''
  return {
    district: d, name: d ? districtName(k, d) : '',
    rows: districtStates(k, state, d || undefined).map((s) => ({
      key: s.key, id: s.id, name: s.name, text: s.text, left: s.left, leftText: districtLeftText(s.left), until: s.until, source: s.source,
      ...(s.blocks ? { blocks: s.blocks } : {}), ...(s.why ? { why: s.why } : {}),
    })),
  }
}

/** 全城（城市地圖）：每一區一份（有 district 內容時照內容的順序；沒有時是有加上去的狀態的那幾區）。 */
export function cityStateView(k: DK, state: Pick<GameState, 'rng' | 'districts' | 'time' | 'location'>): DistrictStateViewData[] {
  const ids = k.content.hasKind('district') ? k.content.list('district').map((d) => d.id) : [...new Set(districtLogOf(state).added.map((a) => a.district))]
  return ids.map((d) => districtStateView(k, state, d))
}

/** AI 的變數 {{district_state}}：主角所在那一區的狀態，一個一句（「火拼（剩 2 天）：……」），沒有是空字串。 */
export function districtStateText(k: DK, state: Pick<GameState, 'rng' | 'districts' | 'time' | 'location'>): string {
  return districtStates(k, state).map((s) => `${s.name}（${districtLeftText(s.left)}）：${s.text}`).join('\n')
}

// ---- 變更 ----

export interface DistrictAddChange extends Change {
  op: 'district.add'
  inst: Omit<DistrictStateInst, 'key'>
}
export interface DistrictEndChange extends Change {
  op: 'district.end'
  keys: string[]
  /** 結束的那一刻；沒給是現在 */
  at?: number
}

const RANDOM_KEY = /^r\d+:[a-z0-9][a-z0-9_.:-]*:\d+$/

function instProblems(i: unknown): string[] {
  if (!isRecord(i)) return ['inst 要是一個物件']
  const p: string[] = []
  p.push(...closedKeys('inst.', i, ['state', 'district', 'from', 'until', 'source', 'vars', 'blocks', 'why']))
  if (!isId(i.state)) p.push('inst.state 要是狀態的 id')
  if (!isId(i.district)) p.push('inst.district 要是區的 id')
  if (!(isSafeInt(i.from) && isSafeInt(i.until) && i.from < i.until)) p.push('inst.from、inst.until 要是整數的分鐘數，from 比 until 早')
  if (!isText(i.source)) p.push('inst.source 要是非空的文字')
  if (i.vars !== undefined && !(isRecord(i.vars) && Object.entries(i.vars).every(([k, v]) => VAR_NAME.test(k) && isId(v)))) p.push('inst.vars 要是 { 變數: id }')
  if (i.blocks !== undefined && !idList(i.blocks)) p.push('inst.blocks 要是街區的 id 的陣列')
  if (i.why !== undefined && !(isText(i.why) && Array.from(i.why).length <= DISTRICT_TEXT_MAX)) p.push(`inst.why 要是最多 ${DISTRICT_TEXT_MAX} 字的一句話`)
  return p
}

/** 套用時順手清掉結束超過 DISTRICT_KEEP_DAYS 天的紀錄。 */
function prune(log: DistrictStateLog, now: number): void {
  const cut = now - DISTRICT_KEEP_DAYS * MINUTES_PER_DAY
  log.added = log.added.filter((a) => a.until >= cut)
  for (const [key, at] of Object.entries(log.ended)) if (at < cut) delete log.ended[key]
}

function writableLog(state: GameState): DistrictStateLog {
  const log = districtLogOf(state)
  state.districts = log
  return log
}

/** 變更 district.add、district.end（createRulesKernel 呼叫）。 */
export function registerDistrictChanges(changes: ChangeRegistry, content: Pick<ContentRegistry, 'has'>): void {
  changes.register<DistrictAddChange>({
    op: 'district.add', owner: 'core',
    validate: (_s, c) => {
      const p = instProblems(c.inst)
      if (p.length === 0 && !content.has(DISTRICT_STATE_KIND, c.inst.state)) p.push(`沒有 ${c.inst.state} 這種區域狀態`)
      return p
    },
    // 同一種、同一區、變數與街區一樣、時間接得上的加上去的那一筆：延長它（不另開一筆）
    apply: (state, c) => {
      const log = writableLog(state)
      const i = c.inst
      const same = log.added.find((a) => a.state === i.state && a.district === i.district && varsKey(a.vars) === varsKey(i.vars) && blocksKey(a.blocks) === blocksKey(i.blocks) && a.from <= i.from && i.from <= a.until)
      if (same) same.until = Math.max(same.until, i.until)
      else {
        log.added.push({ key: `a${log.seq}`, ...clone(i) })
        log.seq += 1
      }
      prune(log, nowOf(state))
    },
    describe: () => null,
  })
  changes.register<DistrictEndChange>({
    op: 'district.end', owner: 'core',
    validate: (state, c) => {
      const p: string[] = []
      if (!(Array.isArray(c.keys) && c.keys.length > 0 && c.keys.every((k) => typeof k === 'string'))) return ['keys 要是狀態的 key 的陣列']
      if (c.at !== undefined && !isSafeInt(c.at)) p.push('at 要是整數的分鐘數')
      const log = districtLogOf(state)
      for (const key of c.keys) if (!RANDOM_KEY.test(key) && !log.added.some((a) => a.key === key)) p.push(`沒有 ${key} 這一筆區域狀態`)
      return p
    },
    apply: (state, c) => {
      const log = writableLog(state)
      const at = c.at ?? nowOf(state)
      for (const key of c.keys) {
        const a = log.added.find((x) => x.key === key)
        // 還沒開始就結束的：until 等於 from（長度 0，永遠不生效）
        if (a) a.until = Math.max(a.from, Math.min(a.until, at))
        else log.ended[key] = Math.min(log.ended[key] ?? at, at)
      }
      prune(log, nowOf(state))
    },
    describe: () => null,
  })
}

// ---- 效果 district_state ----

export interface DistrictStateEffect extends Effect {
  kind: 'district_state'
  state: string
  district?: string
  hours?: number
  days?: number
  blocks?: string[]
  vars?: Record<string, string>
  why?: string
  /** true：提早結束這一區進行中的這一種（只有內建的能用） */
  end?: true
  /** 加上去的來源（預設 event；委託的餘波寫 commission、城市的大事寫 city） */
  source?: string
}

const EFFECT_KEYS = ['kind', 'asked', 'state', 'district', 'hours', 'days', 'blocks', 'vars', 'why', 'end', 'source']

function effectProblems(raw: Record<string, unknown>, content: Pick<ContentRegistry, 'get' | 'has' | 'hasKind'>): string[] {
  const p = closedKeys('', raw, EFFECT_KEYS)
  const def = isId(raw.state) ? (content.get(DISTRICT_STATE_KIND, raw.state) as DistrictStateDef | undefined) : undefined
  if (!def) return [...p, `state：${JSON.stringify(raw.state)} 不是區域狀態的 id`]
  if (raw.district !== undefined && !(isId(raw.district) && (!content.hasKind('district') || content.has('district', raw.district)))) p.push(`district：${JSON.stringify(raw.district)} 查不到這一區`)
  if (raw.end !== undefined) {
    if (raw.end !== true) p.push('end 只能寫 true')
    for (const f of ['hours', 'days', 'blocks', 'vars', 'source']) if (raw[f] !== undefined) p.push(`${f}：提早結束（end）時不寫`)
    return p
  }
  if (raw.hours !== undefined && raw.days !== undefined) p.push('hours 與 days 只寫一個')
  if (raw.hours !== undefined && !(Number.isInteger(raw.hours) && (raw.hours as number) >= 1 && (raw.hours as number) <= DISTRICT_STATE_MAX_DAYS * 24)) p.push(`hours 要是 1～${DISTRICT_STATE_MAX_DAYS * 24} 的整數`)
  if (raw.days !== undefined && !(Number.isInteger(raw.days) && (raw.days as number) >= 1 && (raw.days as number) <= DISTRICT_STATE_MAX_DAYS)) p.push(`days 要是 1～${DISTRICT_STATE_MAX_DAYS} 的整數`)
  if (raw.blocks !== undefined && !(idList(raw.blocks) && (!content.hasKind('block') || raw.blocks.every((b) => content.has('block', b))))) p.push('blocks 要是查得到的街區的 id 的陣列')
  if (raw.vars !== undefined) {
    if (!isRecord(raw.vars)) p.push('vars 要是 { 變數: 值 }')
    else for (const [key, v] of Object.entries(raw.vars)) {
      const choices = def.vars?.[key]
      if (!choices) p.push(`vars.${key}：${def.id} 沒有這個變數`)
      else if (!choices.some((c) => c.id === v)) p.push(`vars.${key}：只能是 ${choices.map((c) => c.id).join('、')}`)
    }
  }
  if (raw.why !== undefined && !(isText(raw.why) && Array.from(raw.why).length <= DISTRICT_TEXT_MAX)) p.push(`why 要是最多 ${DISTRICT_TEXT_MAX} 字的一句話`)
  if (raw.source !== undefined && !isId(raw.source)) p.push('source 要是 id（event、commission、city……）')
  return p
}

/** 沒寫期限時擲的天數（只看種子、流水號、狀態、區：同一份存檔同一個時候結果固定）。 */
function rolledMinutes(state: GameState, def: DistrictStateDef, district: string): number {
  const [lo, hi] = def.days
  const h = hash32(state.rng.seed, 'district_state/effect', districtLogOf(state).seq, def.id, district) >>> 0
  return (lo + (h % (hi - lo + 1))) * MINUTES_PER_DAY
}

const effectMinutes = (e: DistrictStateEffect, state: GameState, def: DistrictStateDef, district: string): number =>
  e.hours !== undefined ? e.hours * 60 : e.days !== undefined ? e.days * MINUTES_PER_DAY : rolledMinutes(state, def, district)

/** 效果的區（沒寫是主角所在的那一區）。 */
const effectDistrict = (e: DistrictStateEffect, state: GameState): string | undefined => e.district ?? state.location?.district

/** 效果 district_state 與條件 district_state（createRulesKernel 呼叫）。 */
export function registerDistrictRules(k: DK, effects: EffectRegistry, conditions: ConditionRegistry): void {
  const defOf = (id: string) => k.content.get(DISTRICT_STATE_KIND, id) as DistrictStateDef
  const noteOf = (notice: string): { effect: null; note: Omit<ClampNote, 'path'> } => ({ effect: null, note: { from: 'district_state', to: null, notice } })
  const effect: EffectDef<DistrictStateEffect> = {
    kind: 'district_state', owner: 'core',
    // 算回報的輸出那一句列的寫法（待修 #23；dev/adr/0087）
    guide: { name: '區域狀態', fields: { state: '區域狀態的 id（資料裡有的）', hours: '選填，1 以上的整數（小時），不寫照這一種的天數', why: '選填，一句話：為什麼' } },
    validate: (raw, ctx) => effectProblems(raw, ctx.content),
    clamp: (e, ctx: EffectStepCtx) => {
      const def = defOf(e.state)
      const d = effectDistrict(e, ctx.state)
      if (!d) return noteOf('不在任何一區，區域狀態沒有變')
      if (e.end) {
        if (ctx.level !== 'builtin') return noteOf(`「${def.name}」不能由 AI 或玩家的要求提早結束`)
        return districtStates(k, ctx.state, d).some((s) => s.id === e.state) ? { effect: e } : noteOf(`${districtName(k, d)}現在沒有「${def.name}」`)
      }
      if (ctx.level !== 'cap') return { effect: e }
      // AI 生成的（與夾值開著時玩家要的）：只能加在主角所在的這一區、這一種要允許 AI、期限最長 min(ai_max_hours, 這一種最多的天數)
      if (def.ai === false) return noteOf(`「${def.name}」只能由事件與劇情加上`)
      if (d !== ctx.state.location?.district) return noteOf('區域狀態只能加在主角所在的這一區')
      if (def.districts && !def.districts.includes(d)) return noteOf(`「${def.name}」不會出現在${districtName(k, d)}`)
      const max = Math.min(districtStateRule(k.content).ai_max_hours, def.days[1] * 24) * 60
      const minutes = effectMinutes(e, ctx.state, def, d)
      if (minutes <= max) return { effect: e }
      const { days: _d, ...rest } = e
      return { effect: { ...rest, hours: Math.floor(max / 60) }, note: { from: minutes / 60, to: Math.floor(max / 60), limit: Math.floor(max / 60), notice: `「${def.name}」最多持續 ${Math.floor(max / 60)} 小時` } }
    },
    toChanges: (e, ctx) => {
      const d = effectDistrict(e, ctx.state)!
      const now = nowOf(ctx.state)
      if (e.end) return [{ op: 'district.end', keys: districtStates(k, ctx.state, d).filter((s) => s.id === e.state).flatMap((s) => s.keys), at: now }]
      const def = defOf(e.state)
      const vars: Record<string, string> = { ...(e.vars ?? {}) }
      // 沒指定的變數照狀態的可選值擲（只看種子、流水號）
      for (const key of Object.keys(def.vars ?? {}).sort()) {
        if (vars[key] !== undefined) continue
        const list = def.vars![key]!
        vars[key] = list[(hash32(ctx.state.rng.seed, 'district_state/var', districtLogOf(ctx.state).seq, def.id, key) >>> 0) % list.length]!.id
      }
      const out: Change[] = []
      // 同一個互斥組、變數一樣的別種狀態：先結束（新的蓋掉舊的；清倉取代斷貨）
      if (def.exclusive) {
        const vk = varsKey(vars)
        const clash = districtStates(k, ctx.state, d).filter((s) => s.id !== def.id && s.def.exclusive === def.exclusive && varsKey(s.vars) === vk)
        if (clash.length) out.push({ op: 'district.end', keys: clash.flatMap((s) => s.keys), at: now })
      }
      const inst: Omit<DistrictStateInst, 'key'> = {
        state: def.id, district: d, from: now, until: now + effectMinutes(e, ctx.state, def, d), source: e.source ?? 'event',
        ...(Object.keys(vars).length ? { vars } : {}), ...(e.blocks ? { blocks: [...e.blocks] } : {}), ...(e.why ? { why: e.why } : {}),
      }
      out.push({ op: 'district.add', inst })
      return out
    },
    describe: (e, ctx) => {
      const def = defOf(e.state)
      const d = effectDistrict(e, ctx.state) ?? ''
      if (e.end) return `${districtName(k, d)}的「${def.name}」結束了`
      const m = effectMinutes(e, ctx.state, def, d)
      const len = m >= MINUTES_PER_DAY && m % MINUTES_PER_DAY === 0 ? `${m / MINUTES_PER_DAY} 天` : `${Math.ceil(m / 60)} 小時`
      return `${districtName(k, d)}：${def.name}，持續 ${len}${e.why ? `（${e.why}）` : ''}`
    },
  }
  effects.register(effect)

  conditions.register<Condition & { state?: string | string[]; tag?: string; district?: string; text?: string }>({
    kind: 'district_state', owner: 'core',
    validate: (raw) => [
      ...closedKeys('', raw, ['kind', 'state', 'tag', 'district', 'text']),
      ...(raw.text === undefined || (isText(raw.text) && Array.from(raw.text).length <= DISTRICT_TEXT_MAX) ? [] : [`text 要是最多 ${DISTRICT_TEXT_MAX} 字的一句話（給玩家看的說明句）`]),
      ...(raw.state === undefined || isId(raw.state) || idList(raw.state) ? [] : ['state 要是狀態的 id 或 id 的陣列']),
      ...(raw.tag === undefined || isText(raw.tag) ? [] : ['tag 要是狀態的標籤']),
      ...(raw.district === undefined || isId(raw.district) ? [] : ['district 要是區的 id']),
    ],
    // 這一區（沒寫是主角所在的那一區）現在有沒有對上的狀態；state 與 tag 都沒寫是「有任何一個」
    test: (c, { state }) => {
      const ids = c.state === undefined ? null : Array.isArray(c.state) ? c.state : [c.state]
      return districtStates(k, state, c.district).some((s) => (!ids || ids.includes(s.id)) && (c.tag === undefined || (s.def.tags ?? []).includes(c.tag)))
    },
    describe: (c, { state }) => {
      if (c.text !== undefined) return c.text
      const d = c.district ?? state.location?.district ?? ''
      const ids = c.state === undefined ? [] : Array.isArray(c.state) ? c.state : [c.state]
      const names = ids.map((id) => (k.content.get(DISTRICT_STATE_KIND, id) as DistrictStateDef | undefined)?.name ?? id)
      return `${districtName(k, d) || '這一區'}要正在${names.length ? `「${names.join('」或「')}」` : c.tag !== undefined ? `有「${c.tag}」的狀況` : '有區域狀態'}`
    },
  })
}

/** 檢定修正 district（createRulesKernel 呼叫）。 */
export function registerDistrictCheck(k: DK, stats: Pick<StatRegistry, 'addCheckModifier'>): void {
  stats.addCheckModifier('district', (state, actor, ctx) => districtCheckParts(k, state, actor, ctx))
}
