// L6 功能 deep 的資料：名字、狀態 state.ext.deep 的形狀、兩種內容（deep_rule 規則表、deep_sea 八個海域）的預設值與格式檢查、讀狀態的函式。
// 規格：CYBERSPACE 8.6 節（一趟潛水、海域表、海況、沉積、深海的規則）、8.1 節；DATA 第 10 節；NETRUNNING 第 7 節；dev/adr/0021 第十節、W64～W70；dev/work/M6-deep.md。
//
// 這個功能不 import 別的功能：netrun 只經由活動名字、掛點（netrun.foe_ref、netrun.finish_request）、地圖實例 ext.net 與 setup 的格式；
// 敵人只讀 k.content 的 enemy（fragment 欄位）；群落只問活動名字 colony 與 k.content 的 net_site；潛入只問活動名字 dive。
//
// 狀態 state.ext.deep（只經由報告裡的 ext 變更寫）：
//   run   進行中的一趟潛水（活動 deep 進行中＝有它）：形狀見 DeepRun
//   seq   開過幾趟（run 的 id 用它編）
//   last  上一趟怎麼結束的（deep.end 的報告讀它）

import type { ActorId, Change, ContentEntry, GameState, Kernel } from '../../core'
import { clone, isId, isRecord, isSafeInt, toMinutes } from '../../core'

export const OWNER = 'deep'
export const EXT = 'deep'
/** 一趟潛水的活動（order 52：netrun 50 之後、reef 55 之前）。 */
export const ACT_DEEP = 'deep'
export const ACT_NETRUN = 'netrun'
export const ACT_DIVE = 'dive'
/** 群落的活動（features/colony；沒有人登記就不列「去群落」）。 */
export const ACT_COLONY = 'colony'
/** netrun 的 origin.by 就是這個功能自己（hook 的 payload 看它分辨是不是這個功能開的那一趟）。 */
export const ORIGIN_BY = OWNER
export const RULE_KIND = 'deep_rule'
export const SEA_KIND = 'deep_sea'
export const ENEMY_KIND = 'enemy'
export const ITEM_KIND = 'item'
export const DEFEAT_KIND = 'defeat_event'
export const SITE_KIND = 'net_site'
export const SEDIMENT_EFFECT = 'deep_sediment'
/** 越過牆的旗標（W63；wreck 立，這裡開始時確認在不在）。 */
export const FLAG_WALL = 'story:wall_crossed'
/** 戰敗事件的 id（W68）。 */
export const DEFEAT_EVENT = 'df_polluted_deep'
/** 觸發點（EVENTS 3.1；範圍 net）。 */
export const TRIGGER_SEA = 'deep_sea'
export const DAY_MINUTES = 1440

export const ACTIONS = { sea: 'deep.sea', choice: 'deep.choice', surface: 'deep.surface', end: 'deep.end' } as const
/** 站在格子上能做、與畫面三個入口的 id。 */
export const USES = { surface: 'deep.surface', current: 'deep.current', colony: 'deep.colony', ferry: 'deep.ferry', deeper: 'deep.deeper' } as const
/** 群落的規則表（只讀 default 的 deep_sink：「往更深處」要主角沉溺到這個數字；0ct）。 */
export const COLONY_RULE_KIND = 'colony_rule'
/** 「往更深處」的預設門檻（colony_rule 的 deep_sink 沒寫或格式不對時；SPEC-0cl-sea 決定 9、NPCS 8.3 節的沉溺 100）。 */
export const DEFAULT_DEEPER_SINK = 100

/** 一個海域走兩層：外圍與中心（層的名字）。 */
export const LAYER_NAMES: readonly string[] = ['海域的外圍', '海域的中心']

/** 戰鬥單位上記「這一場攻擊過了」的鍵（溫和只到他先動手為止）。 */
export const ATTACKED = 'deep.attacked'

export const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0
export const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && isSafeInt(v)
const isObj = (v: unknown): v is Record<string, unknown> => isRecord(v)

// ---- 軸 ----

/** 海域的軸。碎片的 fragment.axis 寫 costume（enemies 的字），海域與群落寫 look（工單與設計書的字）：兩邊對得上的就是同一軸。 */
export const AXES = ['relation', 'sense', 'body', 'look'] as const
export type Axis = (typeof AXES)[number]
const AXIS_ALIAS: Record<string, Axis> = { relation: 'relation', rel: 'relation', sense: 'sense', body: 'body', look: 'look', costume: 'look' }
/** 軸的各種寫法換成四個標準名字；不認得是 null。 */
export const axisOf = (v: unknown): Axis | null => (typeof v === 'string' && Object.hasOwn(AXIS_ALIAS, v) ? AXIS_ALIAS[v]! : null)

// ---- 規則表 ----

export type BossKind = 'whale' | 'vortex'
export const BOSS_KINDS: readonly BossKind[] = ['whale', 'vortex']

/** 海況的效果（封閉的鍵；AI 與資料都寫不出別的）。 */
export interface StateEffects {
  /** 這個海域裡事件與快感傷害給的沉溺各多 +N（漲潮） */
  sink_plus?: number
  /** 每個沉積多擲 N 次（漲潮） */
  sediment_plus?: number
  /** 進海域時發一件事件的觸發點（有流竄 AI 路過；牠不是敵人） */
  event?: true
  /** 第一層多一個「人」節點（另一個潛水的人） */
  person?: true
  /** 首領固定是這一種（鯨的歌：鯨落） */
  boss?: BossKind
  /** 每場遭遇多一隻浮游的殘夢、每個沉積多一份夢的樣本（夢雨） */
  dream_rain?: true
  /** 第一層一定有浮點（潮間） */
  float_first?: true
  /** 碰到的敵人等級 +N、首領多掉一件（牆在震） */
  grade_plus?: number
}
export const STATE_KEYS = ['sink_plus', 'sediment_plus', 'event', 'person', 'boss', 'dream_rain', 'float_first', 'grade_plus'] as const

export interface StateRow {
  id: string
  name?: string
  effects: StateEffects
}

/** 沉積 d6 的一列：sea 是「這個海域特有的」（取 deep_sea.sediment）；items 是物品 id（資料；查不到略過）。 */
export interface SedimentRow {
  sea?: true
  items?: string[]
  /** 給玩家看的名字 */
  name?: string
}

// ---- 八種地形（M6-deep-seas；CYBERSPACE 8.6 節「地形與危險」；dev/adr/0021 W66） ----

/** 地形的八個鍵（deep_sea.terrain 的鍵；值都是 true）：繫線、呼名、溫水、無聲、塑形、花粉、換裝、鏡面。 */
export const TERRAIN_KEYS = ['tether', 'call', 'warm', 'silent', 'shape', 'pollen', 'wardrobe', 'mirror'] as const
export type TerrainKey = (typeof TERRAIN_KEYS)[number]
/** 這個海域有哪幾種地形（只認 true；順序照八個鍵）。 */
export const terrainKeys = (sea: { terrain?: unknown } | undefined | null): TerrainKey[] => {
  const t = sea?.terrain
  return isObj(t) ? TERRAIN_KEYS.filter((key) => t[key] === true) : []
}

/** 八種地形的數字（deep_rule.terrain；資料蓋在預設上）。 */
export interface TerrainRules {
  /** tether：相鄰時互相協助的命中加成 */
  tether_hit: number
  /** warm：戰鬥每輪開始雙方每個人加的感載 */
  warm_load: number
  /** warm：冷卻類（每回合的感載消退）減掉百分之幾（進位） */
  warm_cooling_pct: number
  /** silent：視野半徑 */
  silent_sight: number
  /** silent：距離到這個數字以上的攻擊吃懲罰 */
  silent_far: number
  /** silent：遠距離的命中減幾點（正數） */
  silent_hit: number
  /** silent：離開海域時每個人加的感載 */
  silent_exit_load: number
  /** shape：累積到幾處時沉溺上升、歸零 */
  shape_limit: number
  /** shape：到了之後的沉溺 */
  shape_sink: number
  /** shape：每一處外觀變化的文字（照固定亂數挑） */
  shape_marks: string[]
  /** wardrobe：臨時外觀的風格值 */
  wardrobe_value: number
  /** wardrobe：表演與社交檢定的加成 */
  wardrobe_check: number
  /** wardrobe：每場戰鬥結束的沉溺 */
  wardrobe_sink: number
  /** wardrobe：迴廊的幾套衣服（照固定亂數挑） */
  wardrobe_styles: string[]
  /** wardrobe：算「表演與社交」的基本功 */
  wardrobe_skills: string[]
  /** wardrobe：算「表演與社交」的檢定標籤 */
  wardrobe_tags: string[]
  /** mirror：鏈路是鏡面的比例（進位） */
  mirror_share: number
  /** mirror：走過鏡面的鏈路擲 d6，擲到這個數字以下多一場倒影 */
  mirror_roll: number
  /**
   * mirror：倒影（敵人的 id）。一個（每個深度都是它），或陣列：第 1 項是深度 1，往後的深度用最後一項（和 grade_by_depth 同一個讀法；
   * IMP-18 AP1：深一點的倒影是 V 級的那一隻；M7-engine-A 第 7 節）。用 mirrorFoeAt 讀。
   */
  mirror_foe: string | string[]
}

/** 這個深度的倒影是哪一隻（mirror_foe 寫陣列時照深度挑）。 */
export function mirrorFoeAt(t: Pick<TerrainRules, 'mirror_foe'>, depth: number): string {
  const v = t.mirror_foe
  if (!Array.isArray(v)) return v
  return v[Math.min(Math.max(1, depth), v.length) - 1] ?? v[v.length - 1] ?? ''
}

/** mirror_foe 指到的每一隻（載入檢查用；不重複）。 */
export const mirrorFoes = (t: Pick<TerrainRules, 'mirror_foe'>): string[] => [...new Set(Array.isArray(t.mirror_foe) ? t.mirror_foe : [t.mirror_foe])]

export const DEFAULT_TERRAIN: TerrainRules = {
  tether_hit: 1, warm_load: 2, warm_cooling_pct: 50, silent_sight: 1, silent_far: 3, silent_hit: 2, silent_exit_load: 10,
  shape_limit: 3, shape_sink: 2, shape_marks: ['一圈花紋', '一對鰭', '換一個顏色'],
  wardrobe_value: 4, wardrobe_check: 2, wardrobe_sink: 1, wardrobe_styles: ['舞衣', '制服', '睡袍', '禮服'], wardrobe_skills: ['perform'], wardrobe_tags: ['social'],
  mirror_share: 0.5, mirror_roll: 2, mirror_foe: 'en_deep_reflection',
}

const TERRAIN_INTS: Record<string, [number, number]> = {
  tether_hit: [0, 6], warm_load: [0, 20], warm_cooling_pct: [0, 100], silent_sight: [1, 9], silent_far: [2, 4], silent_hit: [0, 6], silent_exit_load: [0, 50],
  shape_limit: [1, 10], shape_sink: [0, 20], wardrobe_value: [0, 10], wardrobe_check: [0, 6], wardrobe_sink: [0, 20], mirror_roll: [0, 6],
}
const TERRAIN_LISTS = ['shape_marks', 'wardrobe_styles', 'wardrobe_skills', 'wardrobe_tags'] as const

/** deep_rule.terrain 的格式（每一個鍵都不必填；不認得的鍵也算問題）。 */
export function terrainRuleProblems(v: unknown): string[] {
  if (!isObj(v)) return ['terrain 要是一個物件（八種地形的數字）']
  const p: string[] = []
  for (const [key, x] of Object.entries(v)) {
    const range = TERRAIN_INTS[key]
    if (range) {
      if (!(isInt(x) && x >= range[0] && x <= range[1])) p.push(`terrain.${key} 要是 ${range[0]}～${range[1]} 的整數`)
    } else if ((TERRAIN_LISTS as readonly string[]).includes(key)) {
      if (!(Array.isArray(x) && x.length >= 1 && x.length <= 20 && x.every(isText))) p.push(`terrain.${key} 要是一到二十個文字的陣列`)
    } else if (key === 'mirror_share') {
      if (!(typeof x === 'number' && x >= 0 && x <= 1)) p.push('terrain.mirror_share 要是 0～1 的數字')
    } else if (key === 'mirror_foe') {
      if (!(isText(x) || (Array.isArray(x) && x.length >= 1 && x.length <= 20 && x.every(isText)))) p.push('terrain.mirror_foe 要是敵人的 id，或依深度的一到二十個敵人 id（第 1 項是深度 1，往後用最後一項）')
    } else p.push(`terrain.${key} 不是可以用的鍵`)
  }
  return p
}

export interface DeepRules {
  /** net_region 的那一筆（深海）；資料只寫改了的欄位，sink、layer 往下合併一層 */
  region: Record<string, unknown>
  /** 每場遭遇是碎片的機率 */
  fragment_share: number
  /** 碎片的軸：這個海域的軸佔的比例（其餘三軸平分剩下的） */
  axis_share: number
  /** 第一層有浮點的機率 */
  float_layer1: number
  /** 沉溺到這個數字以上，深海對他溫和、撈沉積多擲一次 */
  calm_at: number
  /** 戰敗被接受：每個人沉溺加多少 */
  down_sink: number
  /** 戰敗帶回的習慣（狀況 habit:<標籤>）幾天 */
  habit_days: number
  /** 「去群落」要全隊沉溺到這個數字 */
  colony_sink: number
  /** 浮游的殘夢（夢雨的海況每場多一隻；敵人的 id） */
  dream_foe: string
  /** 首領戰的兩種首領（d6：1～3 鯨落、4～6 漩渦之心）：每一種是敵人 id 的清單，多個就抽一個 */
  bosses: Record<BossKind, string[]>
  /** 海況 d8（每進一個海域擲一次；實際列數不限，擲的是 1～列數） */
  states: StateRow[]
  /** 沉積 d6 的六列 */
  sediment: SedimentRow[]
  /** 敵人的等級：照深度（第 1 項是深度 1，之後的深度用最後一項） */
  grade_by_depth: number[]
  /** 八種地形的數字（M6-deep-seas） */
  terrain: TerrainRules
}

/** 深海這一區：11×9、carve 24～34、沉溺（DATA 第 10 節的深海數字）、浮點由這個功能處理（handled: b）、檔案庫給沉積（效果 deep_sediment）。密度照 CYBERSPACE 8.1 節深海那一列。 */
export const DEFAULT_REGION: Record<string, unknown> = {
  id: 'deep', name: '深海', map_kind: 'deep', size: [11, 9], carve: [24, 34], sight: 2, loops: 2,
  pressure: 'sink', cover: 'medium', dc: [10, 13, 16, 19, 22], handled: ['b'],
  sink: { enter: 0, layer: 0, battle: 0, pleasure_mult: 1, hit_cap: 6, unplug: { base: 10, div: 10, cap: 25, fail: 1 } },
  layer: { foe: [2, 3], patrol: [1, 1], archive: [1, 2], trap: [0, 0], rest: [1, 1], safe: [0, 0], control: [0, 0], person: [0, 0] },
  archive_table: [{ weight: 1, name: '沉積', give: [{ kind: SEDIMENT_EFFECT }] }],
}

export const DEFAULT_STATES: StateRow[] = [
  { id: 'calm', name: '平靜', effects: {} },
  { id: 'high_tide', name: '漲潮', effects: { sink_plus: 1, sediment_plus: 1 } },
  { id: 'passing_ai', name: '有流竄 AI 路過', effects: { event: true } },
  { id: 'other_diver', name: '另一個潛水的人', effects: { person: true } },
  { id: 'whale_song', name: '鯨的歌', effects: { boss: 'whale' } },
  { id: 'dream_rain', name: '夢雨', effects: { dream_rain: true } },
  { id: 'neap', name: '潮間', effects: { float_first: true } },
  { id: 'wall_quake', name: '牆在震', effects: { grade_plus: 1 } },
]

export const DEFAULT_SEDIMENT: SedimentRow[] = [
  { sea: true, name: '這個海域特有的' }, { sea: true, name: '這個海域特有的' },
  { items: [], name: '牆外的構裝' }, { items: [], name: '夢的樣本' }, { items: [], name: '牆外的 SKIN' }, { items: [], name: '一段印記，或一個名字' },
]

export const DEFAULT_DEEP: DeepRules = {
  region: DEFAULT_REGION,
  fragment_share: 0.5,
  axis_share: 0.6,
  float_layer1: 0.1,
  calm_at: 60,
  down_sink: 2,
  habit_days: 7,
  colony_sink: 50,
  dream_foe: 'en_deep_drift',
  bosses: { whale: [], vortex: [] },
  states: DEFAULT_STATES,
  sediment: DEFAULT_SEDIMENT,
  grade_by_depth: [4, 4, 5],
  terrain: DEFAULT_TERRAIN,
}

// ---- 格式檢查 ----

const idList = (v: unknown, at: string, min = 0): string[] => (Array.isArray(v) && v.length >= min && v.every(isText) ? [] : [`${at} 要是 id 的陣列${min ? '（至少一個）' : ''}`])

function stateEffectsProblems(v: unknown, at: string): string[] {
  if (!isObj(v)) return [`${at} 要是海況的效果（可以寫：${STATE_KEYS.join('、')}）`]
  const p: string[] = []
  for (const [key, x] of Object.entries(v)) {
    if (!(STATE_KEYS as readonly string[]).includes(key)) p.push(`${at}.${key} 不是可以用的鍵（${STATE_KEYS.join('、')}）`)
    else if (key === 'sink_plus' || key === 'sediment_plus' || key === 'grade_plus') {
      if (!(isInt(x) && x >= 0 && x <= 6)) p.push(`${at}.${key} 要是 0～6 的整數`)
    } else if (key === 'boss') {
      if (!(BOSS_KINDS as readonly unknown[]).includes(x)) p.push(`${at}.boss 要是 ${BOSS_KINDS.join('、')}`)
    } else if (x !== true) p.push(`${at}.${key} 要是 true`)
  }
  return p
}

export function deepRuleProblems(e: Record<string, unknown>): string[] {
  const p: string[] = []
  if (e.region !== undefined) {
    const r = e.region
    if (!isObj(r)) p.push('region 要是 net_region 的那一筆（物件）')
    else {
      if (r.map_kind !== undefined && r.map_kind !== 'deep') p.push("region.map_kind 要是 'deep'")
      if (r.pressure !== undefined && r.pressure !== 'sink') p.push("region.pressure 要是 'sink'（深海的壓力條是沉溺）")
    }
  }
  for (const f of ['fragment_share', 'axis_share', 'float_layer1'] as const) {
    if (e[f] !== undefined && !(typeof e[f] === 'number' && (e[f] as number) >= 0 && (e[f] as number) <= 1)) p.push(`${f} 要是 0～1 的數字`)
  }
  for (const [f, hi] of [['calm_at', 100], ['colony_sink', 100], ['down_sink', 20], ['habit_days', 365]] as const) {
    if (e[f] !== undefined && !(isInt(e[f]) && (e[f] as number) >= 0 && (e[f] as number) <= hi)) p.push(`${f} 要是 0～${hi} 的整數`)
  }
  if (e.dream_foe !== undefined && !isText(e.dream_foe)) p.push('dream_foe 要是敵人的 id')
  if (e.bosses !== undefined) {
    const b = e.bosses
    if (!isObj(b)) p.push('bosses 要是 { whale: [敵人 id], vortex: [敵人 id] }')
    else {
      for (const key of Object.keys(b)) if (!(BOSS_KINDS as readonly string[]).includes(key)) p.push(`bosses.${key} 不是這個鍵（whale 鯨落、vortex 漩渦之心）`)
      for (const kind of BOSS_KINDS) if (b[kind] !== undefined) p.push(...idList(b[kind], `bosses.${kind}`))
    }
  }
  if (e.states !== undefined) {
    if (!Array.isArray(e.states) || e.states.length < 1 || e.states.length > 20) p.push('states 要是一到二十列的海況（d8 是八列）')
    else {
      const seen = new Set<string>()
      e.states.forEach((row, i) => {
        if (!isObj(row) || !isText(row.id)) { p.push(`states[${i}] 要是 { id, effects, name? }`); return }
        if (seen.has(row.id)) p.push(`states[${i}].id ${row.id} 重複`)
        seen.add(row.id)
        if (row.name !== undefined && !isText(row.name)) p.push(`states[${i}].name 要有名字`)
        p.push(...stateEffectsProblems(row.effects ?? {}, `states[${i}].effects`))
      })
    }
  }
  if (e.sediment !== undefined) {
    if (!Array.isArray(e.sediment) || e.sediment.length !== 6) p.push('sediment 要是六列（d6）')
    else {
      e.sediment.forEach((row, i) => {
        if (!isObj(row)) { p.push(`sediment[${i}] 要是 { sea?, items?, name? }`); return }
        if (row.sea !== undefined && row.sea !== true) p.push(`sediment[${i}].sea 要是 true`)
        if (row.items !== undefined) p.push(...idList(row.items, `sediment[${i}].items`))
        if (row.name !== undefined && !isText(row.name)) p.push(`sediment[${i}].name 要有名字`)
        if (row.sea === undefined && row.items === undefined) p.push(`sediment[${i}] 要寫 sea: true 或 items（物品 id 的陣列）`)
      })
    }
  }
  if (e.terrain !== undefined) p.push(...terrainRuleProblems(e.terrain))
  if (e.grade_by_depth !== undefined && !(Array.isArray(e.grade_by_depth) && e.grade_by_depth.length >= 1 && e.grade_by_depth.length <= 20 && e.grade_by_depth.every((n) => isInt(n) && n >= 1 && n <= 5))) {
    p.push('grade_by_depth 要是等級（1～5）的陣列，第一項是深度 1')
  }
  return p
}

/** deep_sea（八個海域各一筆）的格式。terrain 是封閉的八個鍵（值是 true；M6-deep-seas）。 */
export function deepSeaProblems(e: Record<string, unknown>): string[] {
  const p: string[] = []
  if (!isText(e.name)) p.push('name 要有海域的名字')
  if (axisOf(e.axis) === null) p.push(`axis 要是 ${AXES.join('、')} 其中一個（碎片的 costume 也收，等於 look）`)
  if (e.terrain !== undefined) {
    if (!isObj(e.terrain)) p.push(`terrain 要是一個物件（地形的鍵：${TERRAIN_KEYS.join('、')}；值是 true）`)
    else {
      for (const [key, v] of Object.entries(e.terrain)) {
        if (!(TERRAIN_KEYS as readonly string[]).includes(key)) p.push(`terrain.${key} 不是可以用的地形（${TERRAIN_KEYS.join('、')}）`)
        else if (v !== true) p.push(`terrain.${key} 要是 true`)
      }
    }
  }
  if (e.sediment !== undefined && !(isText(e.sediment) || idList(e.sediment, 'sediment').length === 0)) p.push('sediment 要是物品 id，或物品 id 的陣列（這個海域特有的沉積）')
  if (e.habit !== undefined && !(isText(e.habit) && isId(e.habit))) p.push('habit 要是習慣標籤（小寫英數與 _ . : -；戰敗時狀況寫成 habit:<標籤>）')
  if (e.creatures !== undefined) p.push(...idList(e.creatures, 'creatures'))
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

/** 規則表（deep_rule，id: default）蓋在預設上。region 只有寫了的欄位蓋在預設的區上（sink、layer 往下合併一層）。 */
export function deepRules(k: Pick<Kernel, 'content'>): DeepRules {
  const e = k.content.hasKind(RULE_KIND) ? k.content.get<ContentEntry & Record<string, unknown>>(RULE_KIND, 'default') : undefined
  const bad = e ? badKeys(deepRuleProblems(e)) : new Set<string>()
  const out = overlay(DEFAULT_DEEP, e, bad)
  if (e && isObj(e.region) && !bad.has('region')) {
    const base = clone(DEFAULT_REGION)
    const over = clone(e.region)
    out.region = { ...base, ...over }
    for (const key of ['sink', 'layer'] as const) if (isObj(base[key]) && isObj(over[key])) out.region[key] = { ...(base[key] as object), ...(over[key] as object) }
  }
  // bosses 的兩種各自：資料只寫一種時，另一種是空的（不是預設）
  out.bosses = { whale: [], vortex: [], ...(isObj(out.bosses) ? out.bosses : {}) } as DeepRules['bosses']
  return out
}

// ---- 海域 ----

export interface DeepSea extends ContentEntry {
  id: string
  name: string
  axis: string
  terrain?: Record<string, unknown>
  sediment?: string | string[]
  habit?: string
  creatures?: string[]
}

/** 內容裡的海域（內容裡的順序；deep_sea 沒有人登記是空的）。 */
export function seasOf(k: Pick<Kernel, 'content'>): DeepSea[] {
  return k.content.hasKind(SEA_KIND) ? k.content.list<DeepSea>(SEA_KIND) : []
}

export const seaById = (k: Pick<Kernel, 'content'>, id: string): DeepSea | undefined => (k.content.hasKind(SEA_KIND) ? k.content.get<DeepSea>(SEA_KIND, id) : undefined)

/** 這個海域特有的沉積（物品 id 清單）。 */
export const seaSediment = (sea: Pick<DeepSea, 'sediment'> | undefined): string[] => (sea === undefined || sea.sediment === undefined ? [] : Array.isArray(sea.sediment) ? sea.sediment.filter(isText) : isText(sea.sediment) ? [sea.sediment] : [])

// ---- 狀態 ----

/**
 * 一趟潛水。id 是 d<seq>；since 是開始的總分鐘；depth 是現在第幾個海域（深度）；seas 走過的海域（含現在的）；sea、state 現在的海域與海況（deep_rule.states 的 id）；
 * layer 現在在海域的第幾層（1 或 2）；map、net 是這個海域的 netrun 開的地圖實例與行程 id（沒有在走的時候沒有）；
 * boss 這個海域的首領是鯨落還是漩渦之心；float1 第一層有沒有浮點；seed 這個海域用的固定亂數；
 * pending 這個海域走完了、等著選（三選一）；leaving 已經要求 netrun 收掉這一趟（站上浮點上浮）。
 * 八個海域的地形（M6-deep-seas，terrain.ts）把自己的記錄接在這份後面（tether、call、costume、mirror、left；離開海域時清掉）。塑形的累計在 DeepState.marks，不在這裡。
 */
export interface DeepRun {
  id: string
  since: number
  depth: number
  seas: string[]
  sea: string
  state: string
  layer: number
  map?: string
  net?: string
  boss: BossKind
  float1: boolean
  seed: number
  pending?: 'current'
  leaving?: 'surface'
  /** 打輸（或投降）那一場因過載倒下的人（核心的戰後結算已經替他們加過倒下的沉溺；戰敗被接受時 down_sink 不再重複加）；沒有打輸過是沒有這個欄位 */
  downed?: string[]
  [field: string]: unknown
}

/** 一趟怎麼收的：surface 上浮、logout 登出、defeat 戰敗被接受、colony 三選一的「回渡口」（人沒登出，東西在身上，交給渡口）。 */
export type EndHow = 'surface' | 'logout' | 'defeat' | 'colony'

/** 上一趟的結尾（deep.end 讀）。 */
export interface DeepLast {
  how: EndHow
  depth: number
  seas: string[]
  since: number
  /** deep.end 已經為這一份 last 發過了（之後別的報告原樣帶著 last 寫 ext.deep，例：SKIN 店重設化身，不會再接一份假的 deep.end） */
  reported?: true
}

export interface DeepState {
  run?: DeepRun
  seq: number
  last?: DeepLast
  /**
   * 塑形（軟珊瑚原）累積的外觀變化：角色 id → 每一處的文字。**不隨一趟結束清掉**（上浮回港灣也在，要到 SKIN 店重設：deep.reset_shape）；
   * 沒有任何人有就沒有這個欄位。
   */
  marks?: Record<string, string[]>
}

const strList = (v: unknown): string[] => (Array.isArray(v) ? v.filter(isText) : [])

/** 讀 state.ext.deep：壞的欄位當沒有。回傳的是複製品。 */
export function readDeep(state: Pick<GameState, 'ext'>): DeepState {
  const raw = state.ext[EXT]
  const out: DeepState = { seq: 0 }
  if (!isObj(raw)) return out
  if (isInt(raw.seq) && raw.seq >= 0) out.seq = raw.seq
  const l = raw.last
  if (isObj(l) && (l.how === 'surface' || l.how === 'logout' || l.how === 'defeat' || l.how === 'colony') && isInt(l.depth)) {
    out.last = { how: l.how, depth: l.depth, seas: strList(l.seas), since: isInt(l.since) ? l.since : 0, ...(l.reported === true ? { reported: true } : {}) }
  }
  if (isObj(raw.marks)) {
    const marks: Record<string, string[]> = {}
    for (const [id, list] of Object.entries(raw.marks)) {
      const texts = strList(list)
      if (texts.length) marks[id] = texts
    }
    if (Object.keys(marks).length) out.marks = marks
  }
  const r = raw.run
  if (isObj(r) && isText(r.id) && isInt(r.since) && isInt(r.depth) && isText(r.sea) && isText(r.state) && isInt(r.layer) && isInt(r.seed)) {
    const run = clone(r) as DeepRun
    run.seas = strList(r.seas)
    run.boss = r.boss === 'vortex' ? 'vortex' : 'whale'
    run.float1 = r.float1 === true
    if (r.pending !== 'current') delete run.pending
    if (r.leaving !== 'surface') delete run.leaving
    if (!isText(r.map)) delete run.map
    if (!isText(r.net)) delete run.net
    if (Array.isArray(r.downed)) run.downed = strList(r.downed)
    else delete run.downed
    out.run = run
  }
  return out
}

/** 寫狀態的變更；什麼都沒有是清掉（null）。 */
export function deepChange(d: DeepState): Change {
  const empty = !d.run && !d.last && !d.marks && d.seq === 0
  return { op: 'ext', key: EXT, value: empty ? null : (clone(d) as unknown as Record<string, unknown>) }
}

/** 現在進行中的一趟（沒有是 null）。 */
export const runOf = (state: Pick<GameState, 'ext'>): DeepRun | null => readDeep(state).run ?? null

/** 一份草稿套上之後的狀態：草稿自己寫了 ext.deep 就用它最後一筆，沒有就是現在的。 */
export function deepAfter(state: GameState, changes: readonly Change[]): DeepState {
  let last: DeepState | null = null
  for (const c of changes) if (c.op === 'ext' && c.key === EXT) last = readDeep({ ext: { [EXT]: c.value } })
  return last ?? readDeep(state)
}

/** 這一個海況的效果（找不到 id 是空的）。 */
export const stateEffects = (rules: DeepRules, id: string): StateEffects => rules.states.find((s) => s.id === id)?.effects ?? {}

/** 這一趟現在的海況效果。 */
export const effectsOf = (rules: DeepRules, run: Pick<DeepRun, 'state'>): StateEffects => stateEffects(rules, run.state)

/** 這個深度的敵人等級（1～5）。 */
export function gradeAt(rules: DeepRules, depth: number): number {
  const list = rules.grade_by_depth
  return list[Math.min(Math.max(1, depth), list.length) - 1] ?? list[list.length - 1] ?? 4
}

/** 進深海的人（照隊伍的順序）：隊上有角色資料、有橋的（ext.bridge 明寫 null 才是沒有橋，和核心的 battleEntryBlock 同一條）；沒有橋的隊友留在艙外，不擲骰、不上場、不加沉溺、不算人數。 */
export const partyIds = (state: GameState): ActorId[] => state.party.filter((id) => !!state.actors[id] && state.actors[id]!.ext.bridge !== null)

export const nameOf = (state: GameState, id: ActorId): string => state.actors[id]?.name ?? id

export const nowOf = (state: Pick<GameState, 'time'>): number => toMinutes(state.time)
