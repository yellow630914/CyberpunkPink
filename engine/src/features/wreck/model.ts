// L6 功能 wreck 的資料：名字、狀態 state.ext.wreck 的形狀、兩張規則表（reef_rule、wreck_rule）的預設值與格式檢查、讀狀態的函式。
// 規格：CYBERSPACE 8.4 節（暗礁的通路）、8.5 節（沉船帶；末尾「M6 的最小版」的表是範圍）、8.6 節開頭（牆）、8.1 節；DATA 第 10 節；NETRUNNING 7.1 節；dev/adr/0021 第十節、W59～W63。
//
// 這個功能不 import 別的功能：netrun 只經由活動名字、掛點（netrun.foe_ref、netrun.finish_request）、地圖實例 ext.net 與設定 setup 的格式；
// 潛入只問活動名字 dive；深海只用活動名字 deep（沒有人登記就是「勸回頭」）。
//
// 狀態 state.ext.wreck（只經由報告裡的 ext 變更寫）：
//   chart    { reach, until }  水道圖（until 是總分鐘，到期失效；水道搬家作廢）
//   passage  { id, back, legs, leg, grade, ... }  暗礁的通路（活動 reef 進行中就有）
//   ship     { seed, trace, grade, ... }  沉船帶的這一趟（開了一趟 netrun 之後到收掉為止）
//   big      string[]  這一趟撈到的大件東西（物品 id，每一件一筆）
//   haul     string[]  這一趟撈到的東西（物品 id；「交出一件東西」只能交這裡有的）

import type { ActorId, Change, ContentEntry, GameState, Kernel } from '../../core'
import { clone, isRecord, isSafeInt, toMinutes } from '../../core'

export const OWNER = 'wreck'
export const EXT = 'wreck'
/** 暗礁的通路的活動（order 55）。 */
export const ACT_REEF = 'reef'
export const ACT_DIVE = 'dive'
export const ACT_NETRUN = 'netrun'
/** 深海的活動（features/deep；沒有人登記就只剩「勸回頭」）。 */
export const ACT_DEEP = 'deep'
/** 群落的活動與潛網點的內容種類（features/colony；渡口是有 colony.wall: true 的 net_site，只讀格式；沒有渡口時過牆照舊直接進深海）。 */
export const ACT_COLONY = 'colony'
export const SITE_KIND = 'net_site'
/** netrun 的 origin.by 就是這個功能自己（hook 的 payload 看它分辨是不是這個功能開的那一趟）。 */
export const ORIGIN_BY = OWNER
export const REEF_RULE_KIND = 'reef_rule'
export const WRECK_RULE_KIND = 'wreck_rule'
export const CHART_EFFECT = 'reef_chart'
/** 碰到快感漩渦的碎片（M6-trace-scope）：沉船帶這一趟的追蹤度 +wreck_rule.trace.vortex_trace；只有內建的來源收（事件、殘骸表的資料寫它） */
export const VORTEX_EFFECT = 'wreck_vortex'
export const FACILITY_TYPE_KIND = 'facility_type'
export const BLOCK_KIND = 'block'
export const ITEM_KIND = 'item'
export const TRACE = 'trace'
/** 越過牆的旗標（W63）。 */
export const FLAG_WALL = 'story:wall_crossed'
export const DAY_MINUTES = 1440
/** 大件的東西的標籤（物品的 tags 帶它，或物品資料 big: true）。 */
export const BIG_TAG = 'big'

export const ACTIONS = {
  buy: 'reef.buy', start: 'reef.start', leg: 'reef.leg', event: 'reef.event', done: 'reef.done',
  enter: 'wreck.enter', wall: 'wreck.wall', back: 'wreck.back',
} as const

export const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0
export const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && isSafeInt(v)

// ---- 規則表 ----

export type ReefChoice = 'give_item' | 'fight' | 'pay'
export const CHOICES: readonly ReefChoice[] = ['give_item', 'fight', 'pay']
export type EffectRow = Record<string, unknown> & { kind: string }

/** 處理的結果（失敗時、或沒有檢定的事件直接套）。 */
export interface Resolution {
  effects?: EffectRow[]
  /** 二選一（或三選一）：只有一個時不用選、直接做 */
  choose?: ReefChoice[]
  /** 水道搬家：這一張水道圖作廢 */
  void_chart?: boolean
}

export interface ReefEvent extends Resolution {
  id: string
  name: string
  text?: string
  /** 全隊的檢定：who 是 party（沒寫；任何一個人沒過就算沒過）或 each（每個人各自，失敗的人各自吃 fail 的效果）。dc 是 'grade'（照船的等級）或數字 */
  check?: { skill: string; attr?: string; dc: 'grade' | number; who?: 'party' | 'each' }
  fail?: Resolution
  /** 付錢：每一級多少現金；free_sink 是隊上有人沉溺到這個數就免費 */
  pay?: { per_grade: number; free_sink?: number }
  /** 打一場：foes 是單位的清單（UnitRef），沒寫 mode 是內海；grade 沒寫是船的等級 */
  fight?: { foes: Array<Record<string, unknown>>; grade?: number }
}

export interface ReachRule {
  /** 幾段 */
  legs: number
  /** 每一段的 DC */
  dc: number
  /** 船的等級（兩個數，含） */
  grade: [number, number]
  /** 追蹤度的起點 */
  trace: number
}

export interface ReefRules {
  reach: { wall: ReachRule }
  chart_days: number
  /** 另一個人協助的加值 */
  assist: number
  events: ReefEvent[]
  /** 回程的 DC 加減 */
  back_dc: number
}

export interface DropRow {
  item: string
  qty?: number
  weight?: number
}

export interface DebrisRow {
  name: string
  /** 一串效果（內建來源，數字可以寫照等級的五個值） */
  give: EffectRow[]
}

export interface ShipRule {
  name: string
  /** 四層的名字（甲板、船艙、底艙、船心） */
  layers: string[]
  /** 遭遇表貼牆那一欄：雜兵、精英、首領的敵人 id */
  minion: string[]
  elite: string[]
  boss: string[]
  /** 殘骸 d6 的六列；第 6 列（船上特有的）重擲，所以實際只在前五列裡抽 */
  debris: DebrisRow[]
  /** 船心首領必掉的構裝（一件）；row.big 或物品標籤 big 就算大件 */
  drop: Array<DropRow & { big?: boolean }>
  /** 另外算大件的物品 id（資料不想改物品時用） */
  big: string[]
}

export interface WallRule {
  /** 全隊每個人的沉溺都要到這個數才過得去 */
  sink_min: number
  /** 第一次過牆，這個勢力的敵對值下限加多少 */
  floor: number
  faction: string
}

export interface WreckRules {
  ship: ShipRule
  /** net_region 的那一筆（沉船帶）。archive_table 沒寫就由 ship.debris 的前五列導出 */
  region: Record<string, unknown>
  /** 追蹤度的上升：往下一層 +descend；碰到快感漩渦的碎片 +vortex_trace（效果 wreck_vortex）。戰鬥的回合（沿用全域的 +3）、白蕾絲的警報是 netcombat 與敵人的事，不在這裡 */
  trace: { descend: number; vortex_trace: number }
  wall: WallRule
}

export const DEFAULT_REEF: ReefRules = {
  reach: { wall: { legs: 3, dc: 16, grade: [4, 5], trace: 40 } },
  chart_days: 3,
  assist: 2,
  back_dc: -2,
  events: [
    {
      id: 'sweep', name: '貞網局的掃蕩', text: '貞網局的人在水道口掃蕩。',
      check: { skill: 'stealth', dc: 'grade', who: 'party' },
      fail: { effects: [{ kind: 'hostility', key: 'netvigil', amount: 3 }], choose: ['give_item', 'fight'] },
      fight: { foes: [{ from: 'enemy_pick', faction: 'netvigil', rank: 'minion', color: 'black' }, { from: 'enemy_pick', faction: 'netvigil', rank: 'minion', color: 'black' }, { from: 'enemy_pick', faction: 'netvigil', rank: 'elite' }] },
    },
    {
      id: 'toll', name: '牆語者的收費站', text: '牆語者在水道上設了收費站。',
      pay: { per_grade: 100, free_sink: 60 }, choose: ['pay', 'give_item', 'fight'],
      fight: { foes: [{ from: 'enemy', id: 'en_whisper_salvager' }, { from: 'enemy', id: 'en_whisper_salvager' }, { from: 'enemy', id: 'en_whisper_navigator' }] },
    },
    {
      id: 'scavenger', name: '別的拾荒客', text: '水道裡碰上了別的拾荒客。',
      check: { skill: 'negotiate', dc: 13, who: 'party' }, fail: { choose: ['fight'] },
      fight: { foes: [{ from: 'enemy', id: 'en_whisper_salvager' }, { from: 'enemy', id: 'en_whisper_salvager' }] },
    },
    { id: 'drift', name: '水道搬家', text: '節點搬了家，你們迷了路。', effects: [{ kind: 'time', hours: 1 }], void_chart: true },
    {
      id: 'drifter', name: '漂流的遺魂', text: '水道裡漂來了遺魂。', choose: ['fight'],
      fight: { foes: [{ from: 'enemy', id: 'en_ghost_wreck' }, { from: 'enemy', id: 'en_ghost_wreck' }] },
    },
    {
      id: 'shard', name: '漩渦的碎片擦過', text: '快感漩渦的碎片從水道旁擦了過去。',
      check: { skill: 'composure', attr: 'resolve', dc: 13, who: 'each' }, fail: { effects: [{ kind: 'load', amount: 10 }, { kind: 'sink', amount: 1 }] },
    },
  ],
}

/** 沉船帶這一區：11×9、追蹤度（沒有人在追）、拔線表（8.5 節）、接縫是船心的人節點（handled: p）。數字照 8.1 節的密度表。 */
export const DEFAULT_REGION: Record<string, unknown> = {
  id: 'wreck', name: '沉船帶', map_kind: 'wreck', size: [11, 9], carve: [30, 40], sight: 2, oneway: 0.1, fragile: 0.1, loops: 2,
  pressure: 'trace', pursuit: false, handled: ['p'], cover: 'medium', dc: [10, 13, 16, 19, 22],
  layer: { foe: [2, 4], patrol: [0, 1], archive: [2, 3], trap: [1, 2], rest: [1, 1], safe: [1, 1], control: [0, 0], person: [0, 0] },
  unplug_trace: [{ max: 40 }, { max: 70, dc: 13, load: 10 }, { max: 99, dc: 16, load: 10, sink: 1 }, { max: 100, blocked: true }],
}

export const DEFAULT_WRECK: WreckRules = {
  ship: {
    name: '無名的船',
    layers: ['甲板', '船艙', '底艙', '船心'],
    minion: ['en_ghost_oldhound', 'en_lace_wild_lamp', 'en_lace_wild_maid', 'en_whisper_salvager'],
    elite: ['en_ghost_oldhound', 'en_lace_wild_lamp', 'en_lace_wild_maid', 'en_whisper_salvager', 'en_ghost_sysop', 'en_lace_wild_veil', 'en_whisper_navigator', 'en_ghost_imprint'],
    boss: ['en_ghost_shipheart', 'en_lace_wild_nest'],
    debris: [
      { name: '失落的資料', give: [{ kind: 'cash', amount: [100, 200, 400, 800, 1600] }] },
      { name: '舊帳戶', give: [{ kind: 'cred', amount: [50, 100, 200, 400, 800] }] },
      { name: '大潮崩之前的構裝', give: [] },
      { name: '舊網的設計圖', give: [] },
      { name: '印記', give: [] },
      { name: '船上特有的', give: [] },
    ],
    drop: [],
    big: [],
  },
  region: DEFAULT_REGION,
  trace: { descend: 15, vortex_trace: 10 },
  wall: { sink_min: 50, floor: 10, faction: 'netvigil' },
}

// ---- 格式檢查 ----

const isObj = (v: unknown): v is Record<string, unknown> => isRecord(v)
const effectsProblems = (v: unknown, at: string): string[] => (Array.isArray(v) && v.every((e) => isObj(e) && isText(e.kind)) ? [] : [`${at} 要是效果的陣列（每一筆有 kind）`])
const idsProblems = (v: unknown, at: string): string[] => (Array.isArray(v) && v.length >= 1 && v.every(isText) ? [] : [`${at} 要是 id 的陣列（至少一個）`])

function resolutionProblems(r: unknown, at: string): string[] {
  if (!isObj(r)) return [`${at} 要是 { effects?, choose?, void_chart? }`]
  const p: string[] = []
  if (r.effects !== undefined) p.push(...effectsProblems(r.effects, `${at}.effects`))
  if (r.choose !== undefined && !(Array.isArray(r.choose) && r.choose.length >= 1 && r.choose.every((c) => (CHOICES as readonly unknown[]).includes(c)))) p.push(`${at}.choose 要是 ${CHOICES.join('、')} 的陣列`)
  if (r.void_chart !== undefined && typeof r.void_chart !== 'boolean') p.push(`${at}.void_chart 要是布林值`)
  return p
}

function eventProblems(e: unknown, at: string): string[] {
  if (!isObj(e)) return [`${at} 要是一個事件`]
  const p: string[] = []
  if (!isText(e.id)) p.push(`${at}.id 要有 id`)
  if (!isText(e.name)) p.push(`${at}.name 要有名字`)
  p.push(...resolutionProblems(e, at).filter((m) => !m.includes('要是 {')))
  if (e.fail !== undefined) p.push(...resolutionProblems(e.fail, `${at}.fail`))
  if (e.check !== undefined) {
    const c = e.check
    if (!isObj(c) || !isText(c.skill)) p.push(`${at}.check 要是 { skill, attr?, dc, who? }`)
    else {
      if (!(c.dc === 'grade' || (isInt(c.dc) && c.dc >= 0 && c.dc <= 40))) p.push(`${at}.check.dc 要是 'grade' 或 0～40 的整數`)
      if (c.who !== undefined && c.who !== 'party' && c.who !== 'each') p.push(`${at}.check.who 要是 party 或 each`)
    }
  } else if (e.fail !== undefined) p.push(`${at}.fail 要和 check 一起寫（沒有檢定的事件直接寫 effects、choose）`)
  if (e.pay !== undefined && !(isObj(e.pay) && isInt(e.pay.per_grade) && e.pay.per_grade >= 0 && (e.pay.free_sink === undefined || isInt(e.pay.free_sink)))) p.push(`${at}.pay 要是 { per_grade, free_sink? }`)
  if (e.fight !== undefined && !(isObj(e.fight) && Array.isArray(e.fight.foes) && e.fight.foes.length >= 1 && e.fight.foes.every((f) => isObj(f) && isText(f.from)))) p.push(`${at}.fight 要是 { foes: [{ from, ... }], grade? }`)
  const choose = [...(Array.isArray(e.choose) ? e.choose : []), ...(isObj(e.fail) && Array.isArray(e.fail.choose) ? e.fail.choose : [])]
  if (choose.includes('fight') && e.fight === undefined) p.push(`${at}：choose 有 fight 就要寫 fight`)
  if (choose.includes('pay') && e.pay === undefined) p.push(`${at}：choose 有 pay 就要寫 pay`)
  return p
}

export function reefRuleProblems(e: Record<string, unknown>): string[] {
  const p: string[] = []
  if (e.reach !== undefined) {
    const w = isObj(e.reach) ? e.reach.wall : undefined
    if (!isObj(w)) p.push('reach 要是 { wall: { legs?, dc?, grade?, trace? } }（這一版只有貼牆）')
    else {
      if (w.legs !== undefined && !(isInt(w.legs) && w.legs >= 1 && w.legs <= 6)) p.push('reach.wall.legs 要是 1～6 的整數')
      if (w.dc !== undefined && !(isInt(w.dc) && w.dc >= 0 && w.dc <= 40)) p.push('reach.wall.dc 要是 0～40 的整數')
      if (w.grade !== undefined && !(Array.isArray(w.grade) && w.grade.length === 2 && w.grade.every((n) => isInt(n) && n >= 1 && n <= 5) && (w.grade as number[])[0]! <= (w.grade as number[])[1]!)) p.push('reach.wall.grade 要是 [最低, 最高]（1～5）')
      if (w.trace !== undefined && !(isInt(w.trace) && w.trace >= 0 && w.trace <= 100)) p.push('reach.wall.trace 要是 0～100 的整數')
    }
  }
  if (e.chart_days !== undefined && !(isInt(e.chart_days) && e.chart_days >= 1 && e.chart_days <= 30)) p.push('chart_days 要是 1～30 的整數')
  if (e.assist !== undefined && !(isInt(e.assist) && e.assist >= 0 && e.assist <= 10)) p.push('assist 要是 0～10 的整數')
  if (e.back_dc !== undefined && !(isInt(e.back_dc) && Math.abs(e.back_dc) <= 20)) p.push('back_dc 要是 −20～20 的整數')
  if (e.events !== undefined) {
    if (!Array.isArray(e.events) || e.events.length !== 6) p.push('events 要是六列（d6）')
    else e.events.forEach((row, i) => p.push(...eventProblems(row, `events[${i}]`)))
  }
  return p
}

export function wreckRuleProblems(e: Record<string, unknown>): string[] {
  const p: string[] = []
  if (e.ship !== undefined) {
    const s = e.ship
    if (!isObj(s)) p.push('ship 要是 { name, layers, minion, elite, boss, debris, drop, big }')
    else {
      if (s.name !== undefined && !isText(s.name)) p.push('ship.name 要有名字')
      if (s.layers !== undefined && !(Array.isArray(s.layers) && s.layers.length >= 1 && s.layers.length <= 8 && s.layers.every(isText))) p.push('ship.layers 要是一到八個層的名字')
      for (const f of ['minion', 'elite', 'boss'] as const) if (s[f] !== undefined) p.push(...idsProblems(s[f], `ship.${f}`))
      if (s.debris !== undefined) {
        if (!Array.isArray(s.debris) || s.debris.length !== 6) p.push('ship.debris 要是六列（d6）')
        else s.debris.forEach((r, i) => {
          if (!isObj(r) || !isText(r.name)) p.push(`ship.debris[${i}] 要是 { name, give }`)
          else p.push(...effectsProblems(r.give, `ship.debris[${i}].give`))
        })
      }
      if (s.drop !== undefined) {
        if (!Array.isArray(s.drop)) p.push('ship.drop 要是 { item, qty?, weight?, big? } 的陣列')
        else s.drop.forEach((r, i) => {
          if (!isObj(r) || !isText(r.item) || (r.qty !== undefined && !(isInt(r.qty) && r.qty >= 1)) || (r.weight !== undefined && !(typeof r.weight === 'number' && r.weight > 0)) || (r.big !== undefined && typeof r.big !== 'boolean')) p.push(`ship.drop[${i}] 要是 { item, qty?, weight?, big? }`)
        })
      }
      if (s.big !== undefined && !(Array.isArray(s.big) && s.big.every(isText))) p.push('ship.big 要是物品 id 的陣列')
    }
  }
  if (e.region !== undefined && !isObj(e.region)) p.push('region 要是 net_region 的那一筆（物件）')
  if (e.trace !== undefined) {
    const t = e.trace
    const bad = !isObj(t) || Object.keys(t).some((key) => key !== 'descend' && key !== 'vortex_trace')
      || (t.descend !== undefined && !(isInt(t.descend) && t.descend >= 0 && t.descend <= 100)) || (t.vortex_trace !== undefined && !(isInt(t.vortex_trace) && t.vortex_trace >= 0 && t.vortex_trace <= 100))
    if (bad) p.push('trace 要是 { descend?, vortex_trace? }（往下一層加多少、碰到快感漩渦的碎片加多少，各 0～100）')
  }
  if (e.wall !== undefined) {
    const w = e.wall
    if (!isObj(w)) p.push('wall 要是 { sink_min, floor, faction }')
    else {
      if (w.sink_min !== undefined && !(isInt(w.sink_min) && w.sink_min >= 0 && w.sink_min <= 100)) p.push('wall.sink_min 要是 0～100 的整數')
      if (w.floor !== undefined && !(isInt(w.floor) && w.floor >= 0 && w.floor <= 100)) p.push('wall.floor 要是 0～100 的整數')
      if (w.faction !== undefined && !isText(w.faction)) p.push('wall.faction 要是勢力的 id')
    }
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
    out[key] = isObj(cur) && isObj(v) && !Array.isArray(cur) ? { ...cur, ...clone(v) } : clone(v)
  }
  return out as T
}

const badKeys = (problems: string[]): Set<string> => new Set(problems.map((m) => m.split(/[ .[：]/)[0]!))


const deepFreeze = <T,>(v: T): T => {
  if (v !== null && typeof v === 'object' && !Object.isFrozen(v)) {
    Object.freeze(v)
    for (const x of Object.values(v)) deepFreeze(x)
  }
  return v
}
/** 合好的規則表照內容那一筆的物件身分快取（0bh：以前每問一次就複製預設、逐鍵驗證；畫面每次重算都問）。沒有那一筆時共用一份預設。回傳的是唯讀的（凍結）：要改請自己複製。 */
const REEF_BY_ENTRY = new WeakMap<object, ReefRules>()
const WRECK_BY_ENTRY = new WeakMap<object, WreckRules>()
let REEF_DEFAULT: ReefRules | undefined
let WRECK_DEFAULT: WreckRules | undefined

export function reefRules(k: Pick<Kernel, 'content'>): ReefRules {
  const e = k.content.hasKind(REEF_RULE_KIND) ? k.content.get<ContentEntry & Record<string, unknown>>(REEF_RULE_KIND, 'default') : undefined
  if (!e) return (REEF_DEFAULT ??= deepFreeze(overlay(DEFAULT_REEF, undefined, new Set())))
  let r = REEF_BY_ENTRY.get(e)
  if (!r) {
    const bad = badKeys(reefRuleProblems(e))
    const out = overlay(DEFAULT_REEF, e, bad)
    if (isObj(e.reach) && isObj(e.reach.wall) && !bad.has('reach')) out.reach = { wall: { ...DEFAULT_REEF.reach.wall, ...(clone(e.reach.wall) as Partial<ReachRule>) } }
    REEF_BY_ENTRY.set(e, (r = deepFreeze(out)))
  }
  return r
}

export function wreckRules(k: Pick<Kernel, 'content'>): WreckRules {
  const e = k.content.hasKind(WRECK_RULE_KIND) ? k.content.get<ContentEntry & Record<string, unknown>>(WRECK_RULE_KIND, 'default') : undefined
  if (!e) return (WRECK_DEFAULT ??= deepFreeze(overlay(DEFAULT_WRECK, undefined, new Set())))
  let r = WRECK_BY_ENTRY.get(e)
  if (!r) {
    const bad = badKeys(wreckRuleProblems(e))
    const out = overlay(DEFAULT_WRECK, e, bad)
    // region 整筆換掉的話（資料自己寫了一整筆）不和預設混：只有寫了的欄位蓋在預設的區上
    if (isObj(e.region) && !bad.has('region')) out.region = { ...clone(DEFAULT_REGION), ...clone(e.region) }
    WRECK_BY_ENTRY.set(e, (r = deepFreeze(out)))
  }
  return r
}

// ---- 狀態 ----

export interface Chart {
  reach: 'wall'
  /** 到期的總分鐘 */
  until: number
}

/** 眼前等著選的事（水道上的事件、處理方式是二選一）。 */
export interface PendingEvent {
  /** 擲到第幾列（1～6） */
  row: number
  options: ReefChoice[]
  /** 失敗的人（check.who 是 each 時才有；效果各自吃） */
  failed?: ActorId[]
}

export interface Passage {
  id: string
  /** 回程 */
  back: boolean
  legs: number
  /** 已經過了幾段 */
  leg: number
  /** 船的等級（IV～V；去程擲出來、回程沿用） */
  grade: number
  /** 最後一段的事件是打一場：打贏之後才收尾（進沉船帶）。 */
  fin?: boolean
  event?: PendingEvent
}

export interface Ship {
  /** 開 netrun 用的種子與等級（遭遇的挑選看它） */
  seed: number
  grade: number
  /** 追蹤度的起點（錨點回到這裡） */
  trace: number
  /** 還沒進去（reef.done 開了 netrun、wreck.enter 還沒發） */
  pending?: true
  /** 這一趟的地圖實例與 netrun 的 id */
  map?: string
  run?: string
  /** 接縫在哪一張圖的哪一個標記（船心的人節點） */
  seam?: { sheet: string; id: string }
  /** 斷了的錨點（圖的 id／標記的 id） */
  used: string[]
  /** 這一趟要怎麼收：wall 過牆、back 走回程 */
  leaving?: 'wall' | 'back'
}

export interface WreckState {
  chart?: Chart
  passage?: Passage
  ship?: Ship
  big: string[]
  haul: string[]
}

const strList = (v: unknown): string[] => (Array.isArray(v) ? v.filter(isText) : [])

/** 讀 state.ext.wreck：壞的欄位當沒有。回傳的是複製品。 */
export function readWreck(state: Pick<GameState, 'ext'>): WreckState {
  const raw = state.ext[EXT]
  const out: WreckState = { big: [], haul: [] }
  if (!isObj(raw)) return out
  out.big = strList(raw.big)
  out.haul = strList(raw.haul)
  const c = raw.chart
  if (isObj(c) && c.reach === 'wall' && isSafeInt(c.until)) out.chart = { reach: 'wall', until: c.until }
  const p = raw.passage
  if (isObj(p) && isText(p.id) && isInt(p.legs) && isInt(p.leg) && isInt(p.grade)) {
    const ev = p.event
    out.passage = {
      id: p.id, back: p.back === true, legs: p.legs, leg: p.leg, grade: p.grade, ...(p.fin === true ? { fin: true } : {}),
      ...(isObj(ev) && isInt(ev.row) && Array.isArray(ev.options) ? { event: { row: ev.row, options: ev.options.filter((o): o is ReefChoice => (CHOICES as readonly unknown[]).includes(o)), ...(Array.isArray(ev.failed) ? { failed: strList(ev.failed) } : {}) } } : {}),
    }
  }
  const s = raw.ship
  if (isObj(s) && isInt(s.seed) && isInt(s.grade) && isInt(s.trace)) {
    const seam = s.seam
    out.ship = {
      seed: s.seed, grade: s.grade, trace: s.trace, used: strList(s.used),
      ...(s.pending === true ? { pending: true as const } : {}), ...(isText(s.map) ? { map: s.map } : {}), ...(isText(s.run) ? { run: s.run } : {}),
      ...(isObj(seam) && isText(seam.sheet) && isText(seam.id) ? { seam: { sheet: seam.sheet, id: seam.id } } : {}),
      ...(s.leaving === 'wall' || s.leaving === 'back' ? { leaving: s.leaving } : {}),
    }
  }
  return out
}

/** 寫狀態的變更；什麼都沒有是清掉（null）。 */
export function wreckChange(w: WreckState): Change {
  const empty = !w.chart && !w.passage && !w.ship && w.big.length === 0 && w.haul.length === 0
  return { op: 'ext', key: EXT, value: empty ? null : (clone(w) as unknown as Record<string, unknown>) }
}

/** 一份草稿套上之後的狀態：草稿自己寫了 ext.wreck 就用它最後一筆，沒有就是現在的。 */
export function wreckAfter(state: GameState, changes: readonly Change[]): WreckState {
  let last: WreckState | null = null
  for (const c of changes) if (c.op === 'ext' && c.key === EXT) last = readWreck({ ext: { [EXT]: c.value } })
  return last ?? readWreck(state)
}

export const nowOf = (state: Pick<GameState, 'time'>): number => toMinutes(state.time)

/** 水道圖現在有效嗎（沒到期）。 */
export const chartValid = (state: GameState, w: WreckState = readWreck(state)): boolean => !!w.chart && w.chart.until > nowOf(state)

/** 這個物品算大件嗎：資料標了 big（big: true 或標籤 big）、或規則表列了。 */
export function isBigItem(k: Pick<Kernel, 'content'>, id: string, rules: WreckRules = wreckRules(k)): boolean {
  if (rules.ship.big.includes(id) || rules.ship.drop.some((d) => d.item === id && d.big === true)) return true
  if (!k.content.hasKind(ITEM_KIND)) return false
  const def = k.content.get<ContentEntry & { big?: unknown; tags?: unknown }>(ITEM_KIND, id)
  return !!def && (def.big === true || (Array.isArray(def.tags) && def.tags.includes(BIG_TAG)))
}

/** 進過礁與沉船帶的人（照隊伍的順序）：隊上有角色資料、有橋的（ext.bridge 明寫 null 才是沒有橋，和核心的 battleEntryBlock 同一條）；沒有橋的隊友留在艙外，不擲骰、不上場、不加沉溺、不算人數。 */
export const partyIds = (state: GameState): ActorId[] => state.party.filter((id) => !!state.actors[id] && state.actors[id]!.ext.bridge !== null)

export const nameOf = (state: GameState, id: ActorId): string => state.actors[id]?.name ?? id
