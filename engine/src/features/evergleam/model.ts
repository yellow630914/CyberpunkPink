// L6 功能 evergleam 的資料：名字、狀態 state.ext.evergleam 的形狀、兩種內容（evergleam_rule 規則表、evergleam_zone 園區的給與取）的預設值與格式檢查、讀狀態的函式。
// 規格：CYBERSPACE 8.9 節（M6 的範圍、遊程、園區表、沉積、沉溺怎麼漲、休息室、打輸會怎樣）、8.7 節；DATA 第 10 節、6.2 節；dev/adr/0021 第十一節、W70～W77；dev/work/M6-evergleam.md。
//
// 這個功能不 import 別的功能：netrun 只經由活動名字、掛點（netrun.foe_ref、netrun.finish_request、netrun.round、netrun.close）、地圖實例 ext.net 與 setup 的格式；
// 敵人只讀 k.content 的 enemy（fragment 與 loot 欄位）；群落只讀 k.content 的 colony_rule、活動名字 colony 與標記的 colony_door 欄位；傾向只讀條件 tendency_tag 與效果 tendency（有人註冊才用）。
//
// 狀態 state.ext.evergleam（只經由報告裡的 ext 變更寫）：
//   run   進行中的一趟（有它就是在園裡）：形狀見 EvRun
//   seq   進過幾趟（run 的 id 用它編）
//   last  上一趟怎麼結束的（evergleam.end、evergleam.close 的報告讀它）

import type { ActorId, Change, ContentEntry, GameState, Kernel } from '../../core'
import { clone, isId, isRecord, isSafeInt } from '../../core'

export const OWNER = 'evergleam'
export const EXT = 'evergleam'
export const RULE_KIND = 'evergleam_rule'
export const ZONE_KIND = 'evergleam_zone'
export const ENEMY_KIND = 'enemy'
export const ITEM_KIND = 'item'
export const DEFEAT_KIND = 'defeat_event'
export const ROGUE_KIND = 'rogue_ai'
export const TAG_KIND = 'tendency_tag'
export const COLONY_RULE_KIND = 'colony_rule'
export const SEDIMENT_EFFECT = 'evergleam_sediment'
export const TENDENCY_EFFECT = 'tendency'

export const ACT_NETRUN = 'netrun'
export const ACT_COLONY = 'colony'
export const ACT_DEEP = 'deep'
export const ACT_DIVE = 'dive'
/** 群落開的地圖實例的 owner 前綴（colony 的資料慣例：`colony:<net_site 的 id>`）。 */
export const COLONY_OWNER = 'colony:'

export const DAY_MINUTES = 1440
export const BUSY = '正在戰鬥，先把這一場打完。'
/** 這一層的帳沒結清時往下一層被擋下的原因（trip.ts 擋下時丟的、evergleamView.tollBlock 給畫面的是同一句；M6-data-seams） */
export const TOLL_BLOCK = '這一層的帳還沒結清：每一筆都要交出那一件，或用沉溺抵，才能往下一層。'

/** 和 colony 的 NOT_YET、CLOSED_TODAY、NO_ROAD 逐字相同（兩邊對同一組狀態答案一樣；M6-evergleam 工單第 1 項）。 */
export const NOT_YET = '門推不開。居民笑著說還不到時候。'
export const CLOSED_TODAY = '這扇門今天不開。'
export const NO_ROAD = '這扇門後面還沒有路。'

export const ACTIONS = {
  enter: 'evergleam.enter', layer: 'evergleam.layer', stay: 'evergleam.stay', toll: 'evergleam.toll', bell: 'evergleam.bell', close: 'evergleam.close', end: 'evergleam.end',
} as const
/** 格子上的項目 id（evergleam.enter:<園區>、evergleam.toll:item｜sink）。 */
export const USES = { enter: 'evergleam.enter', stay: 'evergleam.stay', toll: 'evergleam.toll', bell: 'evergleam.bell' } as const
export const TRIGGER = 'evergleam'

/** 單位身上的記號（戰鬥裡）：這一場攻擊過了、這一輪被照亮。 */
export const ATTACKED = 'evergleam.attacked'
export const SPOT = 'evergleam.spot'

export const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0
export const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && isSafeInt(v)
const isObj = isRecord

// ---- 軸與園區 ----

export const AXES = ['relation', 'sense', 'body', 'look'] as const
export type Axis = (typeof AXES)[number]
/** 碎片的軸寫 costume 的是永晝園的寫法（扮相），等於 look。 */
const AXIS_ALIAS: Record<string, Axis> = { relation: 'relation', sense: 'sense', body: 'body', look: 'look', costume: 'look' }
export const axisOf = (v: unknown): Axis | null => (typeof v === 'string' && Object.hasOwn(AXIS_ALIAS, v) ? AXIS_ALIAS[v]! : null)

export const ZONES = ['welcome', 'bath', 'specimen', 'parade'] as const
export type Zone = (typeof ZONES)[number]
export const isZone = (v: unknown): v is Zone => typeof v === 'string' && (ZONES as readonly string[]).includes(v)
/** 園區屬於哪一軸（和 colony 的 ZONE_AXIS 同一張表；門開不開問的是這一軸的流竄 AI 與傾向）。 */
export const ZONE_AXIS: Record<Zone, Axis> = { welcome: 'relation', bath: 'sense', specimen: 'body', parade: 'look' }
export const ZONE_NAME: Record<Zone, string> = { welcome: '歡迎回來廳', bath: '湯屋', specimen: '標本室', parade: '遊行大道' }
export const AXIS_NAME: Record<Axis, string> = { relation: '關係', sense: '感官', body: '身體', look: '扮相' }

/** 一趟的四層：1 前庭、2 園區 A、3 園區 B、4 原點。 */
export const LAYER_COUNT = 4
export const YARD = 1
export const ORIGIN = 4

// ---- 園區的給與取（evergleam_zone） ----

export const GIVE_KEYS = ['battle_hp_pct', 'battle_load', 'sediment_plus', 'rest_full_hp', 'spotlight'] as const
export const TAKE_KEYS = ['battle_sink', 'leave_toll', 'no_load_decay', 'step_sink', 'spotlight'] as const

export interface ZoneGive {
  /** 每場戰鬥開始時全隊生命 +N%（上限內） */
  battle_hp_pct?: number
  /** 每場戰鬥開始時全隊感載加減（−5 是排掉 5 點） */
  battle_load?: number
  /** 這一層的沉積多擲幾次 */
  sediment_plus?: number
  /** 休息室的短休生命回滿 */
  rest_full_hp?: true
  /** 每輪被照亮的人命中 +N */
  spotlight?: number
}
export interface ZoneTake {
  /** 每場戰鬥結束時每人沉溺 +N（在 netrun 的 battle 之外） */
  battle_sink?: number
  /** 離開這一層時每個這一層拿到的沉積一筆帳：交出那一件，或沉溺 +N */
  leave_toll?: number
  /** 這一層探索回合感載不消退 */
  no_load_decay?: true
  /** 每 every 個探索回合沉溺 +add（在 netrun 的 step 之外） */
  step_sink?: { every: number; add: number }
  /** 被照亮的人受到的感載 +N% */
  spotlight?: number
}
export interface EvZone extends ContentEntry {
  id: string
  name?: string
  axis: string
  give: ZoneGive
  take: ZoneTake
}

export const DEFAULT_ZONES: Record<string, EvZone> = {
  welcome: {
    id: 'welcome', name: ZONE_NAME.welcome, axis: 'relation',
    give: { battle_hp_pct: 10, battle_load: -5, sediment_plus: 1 },
    take: { battle_sink: 1, leave_toll: 2 },
  },
  bath: {
    id: 'bath', name: ZONE_NAME.bath, axis: 'sense',
    give: { rest_full_hp: true, spotlight: 1 },
    take: { no_load_decay: true, step_sink: { every: 3, add: 1 }, spotlight: 50 },
  },
}

const intIn = (v: unknown, lo: number, hi: number): boolean => isInt(v) && v >= lo && v <= hi

function sideProblems(v: unknown, at: string, keys: readonly string[]): string[] {
  if (!isObj(v)) return [`${at} 要是一個物件（可以寫：${keys.join('、')}）`]
  const p: string[] = []
  for (const [key, x] of Object.entries(v)) {
    if (!keys.includes(key)) p.push(`${at}.${key} 不是可以用的鍵（${keys.join('、')}）`)
    else if (key === 'battle_hp_pct') { if (!intIn(x, 0, 100)) p.push(`${at}.${key} 要是 0～100 的整數`) }
    else if (key === 'battle_load') { if (!intIn(x, -50, 50)) p.push(`${at}.${key} 要是 −50～50 的整數（負的是排掉）`) }
    else if (key === 'sediment_plus') { if (!intIn(x, 0, 5)) p.push(`${at}.${key} 要是 0～5 的整數`) }
    else if (key === 'battle_sink') { if (!intIn(x, 0, 6)) p.push(`${at}.${key} 要是 0～6 的整數`) }
    else if (key === 'leave_toll') { if (!intIn(x, 0, 10)) p.push(`${at}.${key} 要是 0～10 的整數`) }
    else if (key === 'spotlight') { if (!intIn(x, 0, 100)) p.push(`${at}.${key} 要是 0～100 的整數`) }
    else if (key === 'step_sink') {
      if (!isObj(x) || !intIn(x.every, 1, 50) || !intIn(x.add, 1, 6)) p.push(`${at}.${key} 要是 { every: 1～50, add: 1～6 }`)
    } else if (x !== true) p.push(`${at}.${key} 要是 true`)
  }
  return p
}

export function zoneProblems(e: Record<string, unknown>): string[] {
  const p: string[] = []
  if (!isZone(e.id)) p.push(`id 要是園區（${ZONES.join('、')}）`)
  if (axisOf(e.axis) === null) p.push(`axis 要是 ${AXES.join('、')} 其中一個（costume 也收，等於 look）`)
  if (e.name !== undefined && !isText(e.name)) p.push('name 要有名字')
  if (e.give !== undefined) p.push(...sideProblems(e.give, 'give', GIVE_KEYS))
  if (e.take !== undefined) p.push(...sideProblems(e.take, 'take', TAKE_KEYS))
  return p
}

/** 一個園區的給與取（內容的蓋在預設上；格式壞的整筆退回預設；兩邊都沒有的園區是 null）。 */
export function zoneOf(k: Pick<Kernel, 'content'>, id: string | null | undefined): EvZone | null {
  if (!id) return null
  const e = k.content.hasKind(ZONE_KIND) ? k.content.get<EvZone>(ZONE_KIND, id) : undefined
  if (e && zoneProblems(e as unknown as Record<string, unknown>).length === 0) {
    return { ...clone(e), give: { ...(e.give ?? {}) }, take: { ...(e.take ?? {}) } }
  }
  const d = DEFAULT_ZONES[id]
  return d ? clone(d) : null
}

export const zoneName = (k: Pick<Kernel, 'content'>, id: string): string => zoneOf(k, id)?.name ?? ZONE_NAME[id as Zone] ?? id
/** 園區那一軸（內容寫的優先；沒有園區資料用 colony 同一張表）。 */
export const zoneAxis = (k: Pick<Kernel, 'content'>, id: string): Axis => axisOf(zoneOf(k, id)?.axis) ?? (isZone(id) ? ZONE_AXIS[id] : 'relation')

// ---- 規則表（evergleam_rule） ----

export interface SedimentRow {
  name?: string
  /** 這一列給的物品（id；查不到或被篩掉的略過） */
  items?: string[]
  /** 每個園區特有的物品：園區 id → 物品 id */
  zone?: Record<string, string[]>
  /** 這一列沒有東西可給（舊母帶沒有）時，改擲第幾列（1～6） */
  fallback?: number
}

export interface EvRules {
  /** net_region 的那一筆（永晝園）；資料只寫改了的欄位，sink、layer 往下合併一層 */
  region: Record<string, unknown>
  /** 四層：名字與等級（前庭、園區 A、園區 B、原點） */
  layers: Array<{ name: string; grade: number }>
  /** 門 → [園區 A, 園區 B] */
  doors: Record<string, [Zone, Zone]>
  /** 有出口鈴的層（從 1 數） */
  bells: number[]
  stay: { sink: number; tendency: number; clear: string[] }
  defeat: { event: string; sink: [number, number, number]; down: number; habit_days: number; loss: [number, number] }
  calm_at: number
  sediment: SedimentRow[]
  /** 前庭的敵人（enemy 的 id）與原點首領的備案（內容裡沒有 zone: origin 的碎片時用）；測試資料與資料自己給 */
  foes: { yard: string[]; boss: string[] }
}

/** 永晝園這一區：11×9、carve 28～36、沉溺（DATA 第 10 節的永晝園那一欄）、出口鈴由這個功能處理（handled: b）、檔案庫給沉積（效果 evergleam_sediment）。 */
export const DEFAULT_REGION: Record<string, unknown> = {
  id: 'evergleam', name: '永晝園', map_kind: 'evergleam', size: [11, 9], carve: [28, 36], sight: 2, loops: 2,
  pressure: 'sink', cover: 'medium', dc: [7, 10, 13, 16, 19], handled: ['b'],
  sink: {
    enter: 2, layer: 3, layer_deep: 4, deep_from: 3, step: { every: 4, add: 1 }, battle: 1, pleasure_mult: 1.5, hit_cap: 6,
    unplug: { base: 12, div: 8, cap: 25, fail: 2 }, lock: { at: 80, basic: 'composure', dc: 'grade' },
  },
  layer: { foe: [2, 3], patrol: [1, 1], archive: [1, 2], trap: [0, 0], rest: [1, 1], safe: [0, 0], control: [0, 0], person: [0, 0] },
  archive_table: [{ weight: 1, name: '沉積', give: [{ kind: SEDIMENT_EFFECT }] }],
}

export const DEFAULT_SEDIMENT: SedimentRow[] = [
  { name: '這個園區特有的零件', zone: {} }, { name: '這個園區特有的零件', zone: {} },
  { name: '牆外的構裝', items: [] }, { name: '夢的樣本', items: [] }, { name: '舊平台的 SKIN', items: [] },
  { name: '舊母帶', items: [], fallback: 4 },
]

export const DEFAULT_EVERGLEAM: EvRules = {
  region: DEFAULT_REGION,
  layers: [{ name: '前庭', grade: 4 }, { name: '園區 A', grade: 4 }, { name: '園區 B', grade: 5 }, { name: '原點', grade: 5 }],
  doors: { welcome: ['welcome', 'bath'], bath: ['bath', 'welcome'] },
  bells: [1, 2],
  stay: { sink: 2, tendency: 1, clear: ['wound_', 'injured', 'net_burn', 'net_broken'] },
  defeat: { event: 'df_polluted_evergleam_plain', sink: [1, 4, 4], down: 2, habit_days: 7, loss: [1, 4] },
  calm_at: 60,
  sediment: DEFAULT_SEDIMENT,
  foes: { yard: [], boss: [] },
}

const idList = (v: unknown, at: string): string[] => (Array.isArray(v) && v.every(isText) ? [] : [`${at} 要是 id 的陣列`])

export function ruleProblems(e: Record<string, unknown>): string[] {
  const p: string[] = []
  if (e.region !== undefined) {
    const r = e.region
    if (!isObj(r)) p.push('region 要是 net_region 的那一筆（物件）')
    else {
      if (r.map_kind !== undefined && r.map_kind !== 'evergleam') p.push("region.map_kind 要是 'evergleam'")
      if (r.pressure !== undefined && r.pressure !== 'sink') p.push("region.pressure 要是 'sink'（永晝園的壓力條是沉溺）")
    }
  }
  if (e.layers !== undefined) {
    if (!Array.isArray(e.layers) || e.layers.length !== LAYER_COUNT) p.push(`layers 要是 ${LAYER_COUNT} 層（前庭、園區 A、園區 B、原點）：{ name, grade }`)
    else e.layers.forEach((row, i) => {
      if (!isObj(row) || !isText(row.name) || !intIn(row.grade, 1, 5)) p.push(`layers[${i}] 要是 { name, grade（1～5）}`)
    })
  }
  if (e.doors !== undefined) {
    if (!isObj(e.doors)) p.push('doors 要是 { 門: [園區 A, 園區 B] }')
    else for (const [door, pair] of Object.entries(e.doors)) {
      if (!isZone(door)) p.push(`doors.${door} 不是園區（${ZONES.join('、')}）`)
      else if (!Array.isArray(pair) || pair.length !== 2 || !pair.every(isZone) || pair[0] === pair[1]) p.push(`doors.${door} 要是兩個不同園區的陣列 [A, B]`)
    }
  }
  if (e.bells !== undefined && !(Array.isArray(e.bells) && e.bells.every((n) => intIn(n, 1, LAYER_COUNT)))) p.push(`bells 要是層（1～${LAYER_COUNT}）的陣列`)
  if (e.stay !== undefined) {
    const s = e.stay
    if (!isObj(s)) p.push('stay 要是 { sink, tendency, clear }')
    else {
      if (s.sink !== undefined && !intIn(s.sink, 0, 20)) p.push('stay.sink 要是 0～20 的整數')
      if (s.tendency !== undefined && !intIn(s.tendency, 0, 1)) p.push('stay.tendency 要是 0 或 1（一件事同一個標籤最多長一點）')
      if (s.clear !== undefined) p.push(...idList(s.clear, 'stay.clear').map((m) => `${m}（狀況 id 的前綴）`))
    }
  }
  if (e.defeat !== undefined) {
    const d = e.defeat
    if (!isObj(d)) p.push('defeat 要是 { event, sink, down, habit_days, loss }')
    else {
      if (d.event !== undefined && !isText(d.event)) p.push('defeat.event 要是戰敗事件的 id')
      if (d.sink !== undefined && !(Array.isArray(d.sink) && d.sink.length === 3 && intIn(d.sink[0], 1, 6) && intIn(d.sink[1], 1, 20) && intIn(d.sink[2], 0, 40))) p.push('defeat.sink 要是 [骰數, 面數, 加值]（1d4＋4 寫成 [1, 4, 4]）')
      if (d.down !== undefined && !intIn(d.down, 0, 20)) p.push('defeat.down 要是 0～20 的整數')
      if (d.habit_days !== undefined && !intIn(d.habit_days, 1, 365)) p.push('defeat.habit_days 要是 1～365 的整數')
      if (d.loss !== undefined && !(Array.isArray(d.loss) && d.loss.length === 2 && intIn(d.loss[0], 1, 6) && intIn(d.loss[1], 1, 6) && (d.loss[0] as number) <= (d.loss[1] as number))) p.push('defeat.loss 要是 [最小, 最大]（d6 擲到這個範圍丟東西）')
    }
  }
  if (e.calm_at !== undefined && !intIn(e.calm_at, 0, 100)) p.push('calm_at 要是 0～100 的整數')
  if (e.sediment !== undefined) {
    if (!Array.isArray(e.sediment) || e.sediment.length !== 6) p.push('sediment 要是六列（d6）')
    else e.sediment.forEach((row, i) => {
      if (!isObj(row)) { p.push(`sediment[${i}] 要是 { items?, zone?, fallback?, name? }`); return }
      if (row.items !== undefined) p.push(...idList(row.items, `sediment[${i}].items`))
      if (row.zone !== undefined) {
        if (!isObj(row.zone)) p.push(`sediment[${i}].zone 要是 { 園區: [物品 id] }`)
        else for (const [z, list] of Object.entries(row.zone)) p.push(...idList(list, `sediment[${i}].zone.${z}`))
      }
      if (row.fallback !== undefined && !intIn(row.fallback, 1, 6)) p.push(`sediment[${i}].fallback 要是 1～6 的整數`)
      if (row.name !== undefined && !isText(row.name)) p.push(`sediment[${i}].name 要有名字`)
      if (row.items === undefined && row.zone === undefined) p.push(`sediment[${i}] 要寫 items 或 zone`)
    })
  }
  if (e.foes !== undefined) {
    const f = e.foes
    if (!isObj(f)) p.push('foes 要是 { yard: [敵人 id], boss: [敵人 id] }')
    else for (const key of ['yard', 'boss']) if (f[key] !== undefined) p.push(...idList(f[key], `foes.${key}`))
  }
  return p
}

/** 一筆規則表（內容種類，id: default）蓋在預設上：每一個頂層的鍵各自檢查，壞的鍵退回預設；物件欄位再往下合併一層。 */
function overlay<T extends object>(base: T, entry: Record<string, unknown> | undefined, bad: Set<string>): T {
  const out = clone(base) as Record<string, unknown>
  if (!entry) return out as T
  for (const [key, v] of Object.entries(entry)) {
    if (key === 'id' || key === 'name' || key === 'desc' || bad.has(key) || v === undefined) continue
    const cur = out[key]
    out[key] = isObj(cur) && isObj(v) && !Array.isArray(cur) && !Array.isArray(v) ? { ...cur, ...clone(v) } : clone(v)
  }
  return out as T
}

const badKeys = (problems: string[]): Set<string> => new Set(problems.map((m) => m.split(/[ .[：]/)[0]!))

/** 規則表（evergleam_rule，id: default）蓋在預設上。region 只有寫了的欄位蓋在預設的區上（sink、layer 往下合併一層）。 */
export function evRules(k: Pick<Kernel, 'content'>): EvRules {
  const e = k.content.hasKind(RULE_KIND) ? k.content.get<ContentEntry & Record<string, unknown>>(RULE_KIND, 'default') : undefined
  const bad = e ? badKeys(ruleProblems(e)) : new Set<string>()
  const out = overlay(DEFAULT_EVERGLEAM, e, bad)
  if (e && isObj(e.region) && !bad.has('region')) {
    const base = clone(DEFAULT_REGION)
    const over = clone(e.region)
    out.region = { ...base, ...over }
    for (const key of ['sink', 'layer'] as const) if (isObj(base[key]) && isObj(over[key])) out.region[key] = { ...(base[key] as object), ...(over[key] as object) }
  }
  return out
}

// ---- 狀態 ----

/**
 * 一趟。id 是 e<seq>；door 是哪一扇門進來的、zones 是 [園區 A, 園區 B]；layer 現在在第幾層（1～4）；bells 有出口鈴的層；seed 這一趟用的固定亂數；
 * map、net 是這一趟的 netrun 開的地圖實例與行程 id（沒有在走的時候沒有）；toll 這一層還沒結清的帳（每一筆是一件這一層拿到的沉積）；
 * boss_tag 層主那一位的傾向標籤（進園區那一層時記）；（湯屋這一輪被照亮的人記在戰鬥單位的 uses['evergleam.spot']，跟著戰鬥狀態進存檔，這裡不另記；M7-net-gaps 第 5 項）
 * leaving 已經要求 netrun 收掉這一趟（站上出口鈴）；stayed 留過一會兒的層；steps0 進這一層時 netrun 累計的探索回合數（每 N 個探索回合的起點）；
 * downed 打輸那一場倒下的人（核心已經替他們加過倒下的沉溺）；
 * sink0 進場時全隊每個人的沉溺（散場結算頁的「從」；舊的存檔沒有，散場的 sink 是空陣列）；max_layer 這一趟到過最深的一層（舊的存檔沒有，用 layer）。
 */
export interface EvRun {
  id: string
  door: Zone
  zones: [Zone, Zone]
  layer: number
  bells: number[]
  seed: number
  map?: string
  net?: string
  toll?: Array<{ item: string }>
  boss_tag?: string
  leaving?: 'bell'
  stayed?: number[]
  steps0?: number
  downed?: string[]
  sink0?: Record<string, number>
  max_layer?: number
}

/** 一趟怎麼收的：bell 出口鈴、clear 通關（散場）、logout 拔線登出、defeat 戰敗被接受。 */
export type EndHow = 'bell' | 'clear' | 'logout' | 'defeat'

/** 散場結算頁的一筆物品：item 是物品 id、name 是名字、qty 是件數。 */
export interface EvItemRow {
  item: string
  name: string
  qty: number
}

/**
 * 上一趟的結算（evergleam.end、evergleam.close 的報告讀它；M7-gaps-feature 第 5 項）：how 怎麼收的、layer 收的時候在第幾層、max_layer 到過最深的一層、
 * sink 每個人的沉溺從進場到散場、got 帶走的（這一趟 evergleam 與 netrun 的報告加進背包、散場時還在的）、lost 丟掉的（戰敗時 netrun 丟的加上這個功能補丟的）。
 */
export interface EvLast {
  how: EndHow
  layer: number
  max_layer: number
  sink: Array<{ id: string; name: string; from: number; to: number }>
  got: EvItemRow[]
  lost: EvItemRow[]
}

export interface EvState {
  run?: EvRun
  seq: number
  last?: EvLast
}

/** 物品的一筆筆（壞的丟掉：id 要有字、件數要是正整數；名字沒有用 id）。 */
const itemRows = (v: unknown): EvItemRow[] => (Array.isArray(v)
  ? v.filter(isObj).filter((x) => isText(x.item) && isInt(x.qty) && x.qty > 0).map((x) => ({ item: x.item as string, name: isText(x.name) ? x.name : (x.item as string), qty: x.qty as number }))
  : [])

const strList = (v: unknown): string[] => (Array.isArray(v) ? v.filter(isText) : [])

/** 讀 state.ext.evergleam：壞的欄位當沒有。回傳的是複製品。 */
export function readEvergleam(state: Pick<GameState, 'ext'>): EvState {
  const raw = state.ext[EXT]
  const out: EvState = { seq: 0 }
  if (!isObj(raw)) return out
  if (isInt(raw.seq) && raw.seq >= 0) out.seq = raw.seq
  const l = raw.last
  if (isObj(l) && (l.how === 'bell' || l.how === 'clear' || l.how === 'logout' || l.how === 'defeat') && isInt(l.layer)) {
    out.last = {
      how: l.how, layer: l.layer, max_layer: isInt(l.max_layer) && l.max_layer >= l.layer && l.max_layer <= LAYER_COUNT ? l.max_layer : l.layer,
      sink: Array.isArray(l.sink) ? l.sink.filter(isObj).filter((x) => isText(x.id) && isInt(x.from) && isInt(x.to)).map((x) => ({ id: x.id as string, name: isText(x.name) ? x.name : (x.id as string), from: x.from as number, to: x.to as number })) : [],
      got: itemRows(l.got), lost: itemRows(l.lost),
    }
  }
  const r = raw.run
  if (isObj(r) && isText(r.id) && isZone(r.door) && Array.isArray(r.zones) && r.zones.length === 2 && r.zones.every(isZone) && isInt(r.layer) && isInt(r.seed)) {
    const run = clone(r) as unknown as EvRun
    run.zones = [r.zones[0] as Zone, r.zones[1] as Zone]
    run.bells = Array.isArray(r.bells) ? r.bells.filter((n): n is number => isInt(n)) : []
    if (!isText(r.map)) delete run.map
    if (!isText(r.net)) delete run.net
    if (Array.isArray(r.toll)) run.toll = r.toll.filter((x): x is { item: string } => isObj(x) && isText(x.item)).map((x) => ({ item: x.item }))
    else delete run.toll
    if (run.toll && !run.toll.length) delete run.toll
    // 舊的存檔可能有沒用到的 spot（M7-net-gaps 之前留的欄位）：拿掉
    delete (run as { spot?: unknown }).spot
    if (!isText(r.boss_tag)) delete run.boss_tag
    if (r.leaving !== 'bell') delete run.leaving
    if (Array.isArray(r.stayed)) run.stayed = r.stayed.filter((n): n is number => isInt(n))
    else delete run.stayed
    if (!isInt(r.steps0)) delete run.steps0
    if (Array.isArray(r.downed)) run.downed = strList(r.downed)
    else delete run.downed
    // 散場結算用的：進場的沉溺（只收有字的鍵與非負整數）、到過最深的一層（1～4，壞的丟掉；用的時候沒有就是 layer）
    if (isObj(r.sink0)) {
      run.sink0 = Object.fromEntries(Object.entries(r.sink0).filter(([id, n]) => isText(id) && id !== '__proto__' && isInt(n) && n >= 0)) as Record<string, number>
    } else delete run.sink0
    if (!(isInt(r.max_layer) && r.max_layer >= 1 && r.max_layer <= LAYER_COUNT)) delete run.max_layer
    out.run = run
  }
  return out
}

/** 寫狀態的變更；什麼都沒有是清掉（null）。 */
export function evergleamChange(s: EvState): Change {
  const empty = !s.run && !s.last && s.seq === 0
  return { op: 'ext', key: EXT, value: empty ? null : (clone(s) as unknown as Record<string, unknown>) }
}

/** 一份草稿套上之後的狀態：草稿自己寫了 ext.evergleam 就用它最後一筆，沒有就是現在的。 */
export function evAfter(state: GameState, changes: readonly Change[]): EvState {
  let last: EvState | null = null
  for (const c of changes) if (c.op === 'ext' && c.key === EXT) last = readEvergleam({ ext: { [EXT]: c.value } })
  return last ?? readEvergleam(state)
}

/** 現在進行中的一趟（沒有是 null）。 */
export const runOf = (state: Pick<GameState, 'ext'>): EvRun | null => readEvergleam(state).run ?? null

/** 第 layer 層（從 1 數）是哪個園區（前庭與原點是 null）。 */
export const zoneAtLayer = (run: Pick<EvRun, 'zones'>, layer: number): Zone | null => (layer === 2 ? run.zones[0] : layer === 3 ? run.zones[1] : null)

/** 進永晝園的人（照隊伍的順序）：隊上有角色資料、有橋的（ext.bridge 明寫 null 才是沒有橋，和核心的 battleEntryBlock 同一條）；沒有橋的隊友留在艙外，不擲骰、不上場、不加沉溺、不算人數。 */
export const partyIds = (state: GameState): ActorId[] => state.party.filter((id) => !!state.actors[id] && state.actors[id]!.ext.bridge !== null)
export const nameOf = (state: GameState, id: ActorId): string => state.actors[id]?.name ?? id

/** 一個物品的名字（查不到用 id）。 */
export const itemName = (k: Pick<Kernel, 'content'>, id: string): string => (k.content.hasKind(ITEM_KIND) ? String(k.content.get<{ id: string; name?: unknown }>(ITEM_KIND, id)?.name ?? id) : id)

/** 狀況的 id 可以用（habit:<標籤>）。 */
export const conditionId = (tag: string): string | null => (isId(`habit:${tag}`) ? `habit:${tag}` : null)
