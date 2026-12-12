// L6 功能 world 的資料與純函式：內容的型別與格式檢查、狀態的形狀、查詢。不碰登錄表（登錄在 index.ts）。
// 規格：DISTRICTS 1.1、1.2、1.3、1.4 節；DATA 第 12 節（設施的種類）；dev/adr/0012（格子地圖）、0016 第六節與 G8；dev/work/M2-world.md。
//
// 內容種類：
//   district       { id, name, grade, price_mult?, step_minutes?, blocks: [街區 id], factions?: [勢力 id],
//                    map_x?, map_y?（城市地圖上的位置，畫面的熱點用）, security?（治安的一句話）, style?（主場風格）,
//                    mods?（常駐修正：核心的 districtStatesAt 讀，格式是核心的 standingModsProblems；M7-engine-E） }
//   block          { id, district, name, kind: 'block' | 'bridge', map: 地圖 id（special_map）, exits, facilities, mods?（同上，不收 fame_mult） }
//                  exits       { [標記 id]: { to: 街區 id, arrive: 對面的標記 id } }（版面上的 E）
//                  facilities  { [標記 id]: { type, name, npc?, open?: { time?: [時段], weekday?: [0～6] }, map?, staff?, bgm?, icon? } }（版面上的 F，核心的 facility 格）
//   facility_type  { id, name, functions?, hours?, map?, staff? }（清單是資料；別的功能多讀的欄位照樣放這裡；0r：hours 是營業時間的預設、map 是小地圖）
// 一塊街區用的版面是那張地圖的第一張圖（sheets[0]）。
//
// 狀態 state.ext.world：{ instances: { [街區 id]: 地圖實例 id }, visited: [街區 id], steps: 走了幾格 }。

import type { ContentEntry, DescField, GameState, Kernel, SegmentId, Weekday } from '../../core'
import { SEGMENT_HOURS, SEGMENT_IDS, isFacilityMapKind, isId, isRecord, isSafeInt, segmentOf, segmentWeekdayOf, standingModsProblems } from '../../core'
import type { MarkerDef, SheetDef, SpecialMapEntry, StandingMods } from '../../core'

export const OWNER = 'world'
export const EXT = 'world'
export const DISTRICT_KIND = 'district'
export const BLOCK_KIND = 'block'
export const FACILITY_TYPE_KIND = 'facility_type'

/**
 * 描述欄位（給 AI 的事實；DATA 1.4 節；M7-context-features）：照這個順序送。建議字數與上限（字數）都只在編輯器提醒，載入照收、送出照配方的 each 截（M7-plan 9.41 W10）。
 * 欄位表（engine/data/schemas）標 desc 的欄位、maxLength、suggest 要和這裡一樣（M7-context-data 的測試比對）。
 */
export const DISTRICT_DESC_FIELDS: readonly DescField[] = [
  { id: 'summary', name: '概況', suggest: 40, max: 100 },
  { id: 'look', name: '樣子', suggest: 150, max: 400 },
  { id: 'rulers', name: '誰管', suggest: 80, max: 200 },
  { id: 'customs', name: '規矩', suggest: 100, max: 300 },
  { id: 'street', name: '街上', suggest: 100, max: 300 },
  { id: 'landmarks', name: '地標', suggest: 100, max: 300 },
]
export const BLOCK_DESC_FIELDS: readonly DescField[] = [{ id: 'look', name: '樣子', suggest: 100, max: 300 }]
/** 設施種類的說明（DATA 1.4：「已有，照舊」；數字暫定） */
export const FACILITY_TYPE_DESC_FIELDS: readonly DescField[] = [{ id: 'desc', name: '說明', suggest: 80, max: 200 }]

/** 走一格花幾分鐘（G8）：區的資料 step_minutes 沒寫時用這個。 */
export const DEFAULT_STEP_MINUTES = 1
/** 在街區裡每走這麼多格帶一個 walk 的觸發點（EVENTS 3.1 節）。 */
export const WALK_TRIGGER_EVERY = 10
/** 設施的小地圖的實例（0r；ADR 0081 第二節）：owner 是它，ext.room = { block, facility, open }。 */
export const ROOM_OWNER = 'world:room'

/** 時段的中文名（營業時段的字；核心沒有時段的中文名，只在 world 裡）。 */
export const SEGMENT_TEXT: Record<SegmentId, string> = { dawn: '清晨', morning: '上午', noon: '中午', afternoon: '下午', prime: '黃金時段', late: '深夜' }
/** 星期的中文名（0 是週一）。 */
export const WEEKDAY_TEXT = ['週一', '週二', '週三', '週四', '週五', '週六', '週日'] as const

/** 一圈上的值切成連續的段（SITES 16.6「營業時段的字」）：每段從「前一格沒有」的那一格開始，照起點的位置排；一格寫名字，兩格以上寫「起～迄」，段之間用「、」。 */
function ringText(has: boolean[], names: readonly string[]): string {
  const n = has.length
  const parts: string[] = []
  for (let i = 0; i < n; i++) {
    if (!has[i] || has[(i + n - 1) % n]) continue
    let end = i
    while (has[(end + 1) % n]) end += 1
    parts.push(end === i ? names[i]! : `${names[i]!}～${names[end % n]!}`)
  }
  return parts.join('、')
}

/** 每一段的鐘點（「19:00～03:00」）：連續的段合成一個，段之間用「、」；起點是 dawnHour 加每段幾小時（核心的時間規則）。 */
function clockText(has: boolean[], rules: Pick<Kernel['timeRules'], 'dawnHour'>): string {
  const n = has.length
  const hh = (i: number): string => `${String((((rules.dawnHour + SEGMENT_HOURS * i) % 24) + 24) % 24).padStart(2, '0')}:00`
  const parts: string[] = []
  for (let i = 0; i < n; i++) {
    if (!has[i] || has[(i + n - 1) % n]) continue
    let end = i
    while (has[(end + 1) % n]) end += 1
    parts.push(`${hh(i)}～${hh(end + 1)}`)
  }
  return parts.join('、')
}

/**
 * 營業時段的字（SITES 16.6 節；畫面與原因句共用）：時段沒寫或六個都有是「全天」，連續的寫「上午～下午」（深夜之後接清晨），不連續用「、」接；
 * 星期沒寫或七天都有就不寫，有就寫在前面（「週六的黃金時段～深夜」；只有星期寫「週六全天」）。
 * 給 rules（k.timeRules）時，時段名後面括號寫鐘點（「黃金時段～深夜（19:00～03:00）」）；不給是原本的字。
 */
export function hoursText(h: OpenDef | undefined, rules?: Pick<Kernel['timeRules'], 'dawnHour'>): string {
  const times: unknown[] = Array.isArray(h?.time) ? h.time : []
  const days: unknown[] = Array.isArray(h?.weekday) ? h.weekday : []
  const timeHas = SEGMENT_IDS.map((s) => times.includes(s))
  const timeAll = timeHas.every(Boolean) || !timeHas.some(Boolean)
  // 給了時間規則就在時段名後面括號寫鐘點（0gr：「黃金時段」玩家不知道是幾點）
  const timeText = timeAll ? '全天' : `${ringText(timeHas, SEGMENT_IDS.map((s) => SEGMENT_TEXT[s]))}${rules ? `（${clockText(timeHas, rules)}）` : ''}`
  const dayHas = WEEKDAY_TEXT.map((_, i) => days.includes(i))
  if (dayHas.every(Boolean) || !dayHas.some(Boolean)) return timeText
  const dayText = ringText(dayHas, WEEKDAY_TEXT)
  return timeAll ? `${dayText}全天` : `${dayText}的${timeText}`
}

/** 設施沒開時給玩家看的原因（帶營業時段的字；text 是 hoursText 的結果）。 */
export const closedReason = (text: string): string => `現在沒有開。營業時間：${text}。`

export interface DistrictEntry extends ContentEntry {
  name: string
  /** 1～5；核心的 areaGrade 讀它 */
  grade: number
  price_mult?: number
  step_minutes?: number
  blocks: string[]
  factions?: string[]
  /** 在城市地圖（1600 × 1000）上的位置：畫面的熱點用，引擎不讀 */
  map_x?: number
  map_y?: number
  /** 治安：給玩家看的一句話 */
  security?: string
  /** 主場風格：給玩家看的一句話 */
  style?: string
  /** 常駐修正（M7-engine-E）：核心的 districtStatesAt 讀 */
  mods?: StandingMods
  /**
   * 網內的區（0cr；DISTRICTS 第 14 節「內海」；dev/adr/0092）：底下的街區都在內海裡，只有潛入去得了（net_site 的 kind block）。
   * 城市地圖與區的列表（cityGraph）不列它；它的街區不能和現實的街區用出口相連（worldProblems）；AI 生成與玩家要求的 move 走不進它的街區（內建的來源可以，例：潛入的去處）；核心的隨機區域狀態不抽它。
   */
  net?: boolean
}

/** 這個區是網內的區（district.net）。 */
export const isNetDistrict = (d: Pick<DistrictEntry, 'net'> | undefined | null): boolean => d?.net === true

export interface ExitDef {
  to: string
  arrive: string
}

export interface OpenDef {
  time?: SegmentId[]
  weekday?: Weekday[]
}

export interface FacilityDef {
  type: string
  name: string
  npc?: string
  /** 營業時間：寫了就蓋掉種類的 hours；`{}` 是全天 */
  open?: OpenDef
  /** 小地圖（0r；SITES 17.2）：special_map 的 id（kind: facility）、true（內建的通用小房間）、false（這一間不要）；沒寫看種類的 map */
  map?: string | boolean
  /** 沒有具名的人顧店時，無名店員的稱呼；false 是這一間沒有店員 */
  staff?: string | false
  /** 這一間自己的曲子（音樂的 id）；先留欄位 */
  bgm?: string
  /** 這一間在地圖與區域地圖上的圖示（0du；圖示庫的 id）；沒寫看種類的圖示（介面的對照表），引擎不讀 */
  icon?: string
}

export interface BlockEntry extends ContentEntry {
  district: string
  name: string
  kind: 'block' | 'bridge'
  map: string
  exits: Record<string, ExitDef>
  facilities: Record<string, FacilityDef>
  /** 常駐修正（M7-engine-E）：核心的 districtStatesAt 讀；不收 fame_mult */
  mods?: StandingMods
  /**
   * 內海的公開區（港灣、大街、樂園島；M7-engine-G BM5，dev/adr/0052 第七節）：寫了就是網內的街區，走進來與走動的觸發點換成
   * enter_floor { face: 'net', region: <這個值>, district, block }（不發 enter_block、enter_bridge、walk：街頭的事不在網內發生）
   */
  net_zone?: string
  /**
   * 前台的企業（0ct 後續；勢力的 id，要同時寫 net_zone）：這一塊是那家企業在內海的前台，走進來與走動的 enter_floor 多帶 faction（事件的 $faction 換成這一家；
   * EVENTS_CITY「子網與內海」的 nt_atoll_frontdesk）。不帶 fixed：前台是街區，環礁四件（where.fixed）仍然只在固定子網抽
   */
  faction?: string
}

export interface FacilityTypeEntry extends ContentEntry {
  name: string
  /** 這一種設施提供的功能（DATA 第 12 節：buy、sell、work、rest、heal、modify、info、job_board、train、travel、dive……）；選填，沒寫是空的 */
  functions?: string[]
  /** 這一種的營業時間預設（形狀同 FacilityDef.open；那一間寫了 open 就蓋掉） */
  hours?: OpenDef
  /** 這一種的小地圖：special_map 的 id、true（內建的通用小房間）、false（沒有） */
  map?: string | boolean
  /** 無名店員的稱呼；false 是沒有店員 */
  staff?: string | false
  /** 這一種設施是做什麼的（給畫面在沒有可以用的服務時寫一句；0ik⑨：老攤的水道圖在「暗礁」那一欄買） */
  desc?: string
}

export interface WorldState {
  /** 每一塊街區開過的地圖實例（整局只有一份） */
  instances: Record<string, string>
  /** 去過的街區，照第一次去的順序 */
  visited: string[]
  /** 在街區裡一共走了幾格 */
  steps: number
}

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0
const isIdList = (v: unknown): v is string[] => Array.isArray(v) && v.every(isText)

/** 讀 state.ext.world：沒有、或形狀不對的部分當成空的（回傳的是複製品，改它不會動到狀態）。 */
export function worldOf(state: Pick<GameState, 'ext'>): WorldState {
  const raw = state.ext[EXT]
  const r = isRecord(raw) ? raw : {}
  const instances: Record<string, string> = {}
  if (isRecord(r.instances)) for (const [b, id] of Object.entries(r.instances)) if (isText(id)) instances[b] = id
  return {
    instances,
    visited: Array.isArray(r.visited) ? r.visited.filter(isText) : [],
    steps: isSafeInt(r.steps) && r.steps >= 0 ? r.steps : 0,
  }
}

// ---- 內容的格式檢查（單筆） ----

export function districtProblems(e: Record<string, unknown>): string[] {
  const p: string[] = []
  if (!isText(e.name)) p.push('要有 name')
  if (!(isSafeInt(e.grade) && e.grade >= 1 && e.grade <= 5)) p.push('grade 要是 1～5 的整數')
  if (e.price_mult !== undefined && !(typeof e.price_mult === 'number' && Number.isFinite(e.price_mult) && e.price_mult > 0)) p.push('price_mult 要是大於 0 的數字')
  if (e.step_minutes !== undefined && !(isSafeInt(e.step_minutes) && e.step_minutes >= 1 && e.step_minutes <= 60)) p.push('step_minutes 要是 1～60 的整數')
  if (!isIdList(e.blocks) || e.blocks.length === 0) p.push('blocks 要是街區 id 的陣列，每個區至少一塊街區')
  else if (new Set(e.blocks).size !== e.blocks.length) p.push('blocks 的街區 id 不能重複')
  if (e.factions !== undefined && !isIdList(e.factions)) p.push('factions 要是勢力 id 的陣列')
  for (const key of ['map_x', 'map_y'] as const) if (e[key] !== undefined && !(typeof e[key] === 'number' && Number.isFinite(e[key]) && (e[key] as number) >= 0)) p.push(`${key} 要是 0 以上的數字（城市地圖上的位置）`)
  for (const key of ['security', 'style'] as const) if (e[key] !== undefined && !isText(e[key])) p.push(`${key} 要是一句話（字串）`)
  if (e.net !== undefined && typeof e.net !== 'boolean') p.push('net 要是 true 或 false（網內的區）')
  p.push(...standingModsProblems(e.mods, 'district'))
  return p
}

/** 營業時間的格式（DATA 12 節）：物件、只收 time 與 weekday、陣列非空、值不重複。label 是句子前面的名字（open 寫 `facilities/F1：open`、種類寫 `hours`）。 */
function hoursProblems(v: unknown, label: string): string[] {
  if (!isRecord(v)) return [`${label} 要是 { time?, weekday? }`]
  const p: string[] = []
  const extra = Object.keys(v).filter((key) => key !== 'time' && key !== 'weekday')
  if (extra.length > 0) p.push(`${label} 只收 time 與 weekday（多了 ${extra.join('、')}）`)
  const dup = (a: unknown[]) => new Set(a).size !== a.length
  if (v.time !== undefined) {
    if (!(Array.isArray(v.time) && v.time.length > 0 && v.time.every((s) => (SEGMENT_IDS as readonly unknown[]).includes(s)))) p.push(`${label}.time 要是時段 id 的陣列（${SEGMENT_IDS.join('、')}）`)
    else if (dup(v.time)) p.push(`${label}.time 有重複的時段`)
  }
  if (v.weekday !== undefined) {
    if (!(Array.isArray(v.weekday) && v.weekday.length > 0 && v.weekday.every((d) => Number.isInteger(d) && (d as number) >= 0 && (d as number) <= 6))) p.push(`${label}.weekday 要是 0～6 的陣列（0 是週一）`)
    else if (dup(v.weekday)) p.push(`${label}.weekday 有重複的星期`)
  }
  return p
}

/** map 與 staff 的格式（設施的那一間與種類共用；prefix 是句子前面的名字，種類不帶）。 */
function mapStaffProblems(v: Record<string, unknown>, prefix: string): string[] {
  const p: string[] = []
  if (v.map !== undefined && !(typeof v.map === 'boolean' || isText(v.map))) p.push(`${prefix}map 要是 special_map 的 id、true 或 false`)
  if (v.staff !== undefined && !(v.staff === false || isText(v.staff))) p.push(`${prefix}staff 要是非空字串（無名店員的稱呼）或 false`)
  return p
}

function facilityProblems(marker: string, f: unknown): string[] {
  const at = `facilities/${marker}`
  if (!isRecord(f)) return [`${at}：要是一個物件`]
  const p: string[] = []
  if (!isText(f.type)) p.push(`${at}：要有 type（設施的種類）`)
  if (!isText(f.name)) p.push(`${at}：要有 name`)
  if (f.npc !== undefined && !isText(f.npc)) p.push(`${at}：npc 要是 NPC 的 id`)
  if (f.open !== undefined) p.push(...hoursProblems(f.open, `${at}：open`))
  p.push(...mapStaffProblems(f, `${at}：`))
  if (f.bgm !== undefined && !isId(f.bgm)) p.push(`${at}：bgm 要是曲子的 id（小寫英文、數字、底線）`)
  if (f.icon !== undefined && !isText(f.icon)) p.push(`${at}：icon 要是圖示的 id（非空字串）`)
  return p
}

export function blockProblems(e: Record<string, unknown>): string[] {
  const p: string[] = []
  if (!isText(e.district)) p.push('要有 district（區的 id）')
  if (!isText(e.name)) p.push('要有 name')
  if (e.kind !== 'block' && e.kind !== 'bridge') p.push("kind 只能是 'block' 或 'bridge'")
  if (e.net_zone !== undefined && !(typeof e.net_zone === 'string' && /^[a-z][a-z0-9_]*$/.test(e.net_zone))) p.push('net_zone 要是內海公開區的 id（小寫英數與底線，例 harbor、avenue、paradise）')
  if (e.faction !== undefined && !(isText(e.faction) && typeof e.net_zone === 'string')) p.push('faction 要是勢力的 id，而且要同時寫 net_zone（只有內海的前台有企業）')
  if (!isText(e.map)) p.push('要有 map（地圖 id）')
  const exits = e.exits === undefined ? {} : e.exits
  if (!isRecord(exits)) p.push('exits 要是 { [標記 id]: { to, arrive } }')
  else {
    for (const [marker, x] of Object.entries(exits)) {
      if (!isRecord(x) || !isText(x.to) || !isText(x.arrive)) p.push(`exits/${marker}：要有 to（街區 id）與 arrive（對面的標記 id）`)
    }
  }
  const facilities = e.facilities === undefined ? {} : e.facilities
  if (!isRecord(facilities)) p.push('facilities 要是 { [標記 id]: { type, name } }')
  else {
    for (const [marker, f] of Object.entries(facilities)) {
      p.push(...facilityProblems(marker, f))
      if (isRecord(exits) && marker in exits) p.push(`${marker}：不能同時是出口與設施`)
    }
  }
  p.push(...standingModsProblems(e.mods, 'block'))
  return p
}

export function facilityTypeProblems(e: Record<string, unknown>): string[] {
  const p = isText(e.name) ? [] : ['要有 name']
  if (e.functions !== undefined && !isIdList(e.functions)) p.push('functions 要是功能名字（文字）的陣列')
  if (e.hours !== undefined) p.push(...hoursProblems(e.hours, 'hours'))
  p.push(...mapStaffProblems(e, ''))
  return p
}

/** 一塊街區的出口與設施（欄位沒寫就是空的）。 */
export const exitsOf = (b: BlockEntry): Record<string, ExitDef> => (isRecord(b.exits) ? b.exits : {})
export const facilitiesOf = (b: BlockEntry): Record<string, FacilityDef> => (isRecord(b.facilities) ? b.facilities : {})

// ---- 查詢 ----

type Cx = Pick<Kernel, 'content'>

export const blockEntry = (k: Cx, id: string | undefined): BlockEntry | undefined => (id ? k.content.get<BlockEntry>(BLOCK_KIND, id) : undefined)
export const districtEntry = (k: Cx, id: string | undefined): DistrictEntry | undefined => (id ? k.content.get<DistrictEntry>(DISTRICT_KIND, id) : undefined)

/** 一塊街區用的那張圖（地圖的第一張）。找不到回傳 undefined。 */
export function sheetOfBlock(k: Cx, block: BlockEntry): { map: SpecialMapEntry; sheet: SheetDef } | undefined {
  const map = k.content.get<SpecialMapEntry>('special_map', block.map)
  const sheet = map?.sheets?.[0]
  return map && sheet ? { map, sheet } : undefined
}

export const markerOf = (sheet: SheetDef, id: string): MarkerDef | undefined => (sheet.cells ?? []).find((m) => m.id === id)

/** 走一格花幾分鐘：那一區的 step_minutes，沒寫照 G8。 */
export function stepMinutes(k: Cx, block: BlockEntry | undefined): number {
  const d = districtEntry(k, block?.district)
  return d && isSafeInt(d.step_minutes) && d.step_minutes >= 1 ? d.step_minutes : DEFAULT_STEP_MINUTES
}

/** 一間設施的營業時間：那一間寫了 open 就用它（`{}` 是全天），沒寫用種類的 hours；都沒寫是 undefined（全天）。 */
export function facilityHours(k: Cx, f: FacilityDef): OpenDef | undefined {
  if (f.open !== undefined) return f.open
  const h = k.content.get<FacilityTypeEntry>(FACILITY_TYPE_KIND, f.type)?.hours
  return isRecord(h) ? (h as OpenDef) : undefined
}

/** 設施現在開不開：營業時間（facilityHours）沒寫或 `{}` 就一直開；時段與星期都要在裡面（星期照時段算，深夜跨過午夜的那一段算前一天）。 */
export function facilityOpen(k: Pick<Kernel, 'content' | 'timeRules'>, state: GameState, f: FacilityDef): boolean {
  const o = facilityHours(k, f)
  if (!o) return true
  if (o.time && !o.time.includes(segmentOf(state.time, k.timeRules))) return false
  if (o.weekday && !o.weekday.includes(segmentWeekdayOf(state.time, k.timeRules))) return false
  return true
}

/** 現在站的這一份地圖實例是不是 world 開的；是的話回傳它是哪一塊街區。 */
export function worldBlockAt(k: Cx, state: GameState, mapId: string | undefined): BlockEntry | undefined {
  const inst = mapId ? state.maps.instances[mapId] : undefined
  if (!inst || inst.owner !== OWNER) return undefined
  const id = isRecord(inst.ext) ? inst.ext.block : undefined
  return typeof id === 'string' ? blockEntry(k, id) : undefined
}

// ---- 內容的整體檢查（跨筆） ----

/**
 * 載入之後的整體檢查：出口與設施的標記在版面上找得到、`to` 指得到、出口成對（從甲走到乙，乙也有回甲的出口）、區與街區互相對得上、
 * 每個區至少一塊街區。回傳問題的清單，每一條寫出是哪一筆（空的就是沒問題）。
 */
export function worldProblems(k: Cx): string[] {
  const p: string[] = []
  const districts = k.content.list<DistrictEntry>(DISTRICT_KIND)
  const blocks = k.content.list<BlockEntry>(BLOCK_KIND)
  const has = (kind: string, id: string) => k.content.has(kind, id)

  for (const d of districts) {
    if (!Array.isArray(d.blocks) || d.blocks.length === 0) {
      p.push(`district/${d.id}：每個區至少要有一塊街區`)
      continue
    }
    for (const bid of d.blocks) {
      const b = blockEntry(k, bid)
      if (!b) p.push(`district/${d.id}：blocks 裡的 ${bid} 沒有這塊街區`)
      else if (b.district !== d.id) p.push(`district/${d.id}：blocks 列了 ${bid}，但 block/${bid} 的 district 是 ${b.district}`)
    }
  }

  for (const b of blocks) {
    const d = districtEntry(k, b.district)
    if (!d) p.push(`block/${b.id}：district ${b.district} 沒有這個區`)
    else if (!d.blocks.includes(b.id)) p.push(`block/${b.id}：district/${d.id} 的 blocks 沒有列它`)
    const sheet = sheetOfBlock(k, b)
    if (!sheet) {
      p.push(`block/${b.id}：map ${b.map} 找不到（或沒有圖）`)
      continue
    }
    const cells = sheet.sheet.cells ?? []
    for (const [marker, x] of Object.entries(exitsOf(b))) {
      const cell = cells.find((c) => c.id === marker)
      if (!cell) p.push(`block/${b.id}：出口 ${marker} 在 ${b.map} 的版面上找不到`)
      else if (cell.mark !== 'E') p.push(`block/${b.id}：出口 ${marker} 在版面上不是 E（是 ${cell.mark}）`)
      const to = blockEntry(k, x.to)
      if (!to) {
        p.push(`block/${b.id}：出口 ${marker} 通到 ${x.to}，沒有這塊街區`)
        continue
      }
      const away = sheetOfBlock(k, to)
      if (away && !markerOf(away.sheet, x.arrive)) p.push(`block/${b.id}：出口 ${marker} 到了 ${x.to} 要站在 ${x.arrive}，那一塊的版面上找不到`)
      if (!Object.values(exitsOf(to)).some((back) => back.to === b.id)) p.push(`block/${b.id}：出口 ${marker} 通到 ${x.to}，但 ${x.to} 沒有通回 ${b.id} 的出口（出口要成對）`)
      // 網內的區與現實的區不用出口相連（0cr）：網內的街區只從潛入去得了
      if (d && isNetDistrict(d) !== isNetDistrict(districtEntry(k, to.district))) p.push(`block/${b.id}：出口 ${marker} 通到 ${x.to}，一邊在網內的區、一邊在現實的區（網內的街區只從潛入去得了，不能用出口和現實相連）`)
    }
    for (const [marker, f] of Object.entries(facilitiesOf(b))) {
      const cell = cells.find((c) => c.id === marker)
      if (!cell) p.push(`block/${b.id}：設施 ${marker}（${f.name}）在 ${b.map} 的版面上找不到`)
      else if (cell.mark !== 'F') p.push(`block/${b.id}：設施 ${marker}（${f.name}）在版面上要是 F（設施的標記），拿到的是 ${cell.mark}${cell.mark === 'E' ? '，那是出口的標記' : ''}`)
      if (!has(FACILITY_TYPE_KIND, f.type)) p.push(`block/${b.id}：設施 ${marker}（${f.name}）的種類 ${f.type} 沒有這筆 facility_type`)
      const room = typeof f.map === 'string' ? k.content.get<SpecialMapEntry>('special_map', f.map) : undefined
      if (room && !isFacilityMapKind(room.kind)) p.push(`block/${b.id}：設施 ${marker}（${f.name}）的 map ${f.map} 不是設施的小地圖（kind 要是 facility，現在是 ${String(room.kind)}）`)
    }
  }
  for (const t of k.content.list<FacilityTypeEntry>(FACILITY_TYPE_KIND)) {
    const room = typeof t.map === 'string' ? k.content.get<SpecialMapEntry>('special_map', t.map) : undefined
    if (room && !isFacilityMapKind(room.kind)) p.push(`facility_type/${t.id}：map ${t.map} 不是設施的小地圖（kind 要是 facility，現在是 ${String(room.kind)}）`)
  }
  return p
}
