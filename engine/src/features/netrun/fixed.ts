// L6 功能 netrun：固定子網（內容種類 net_map；M6-net-maps）。手畫的網內地圖、有自己的 id；netrun 用 setup.fixed 開它，可以在前面接一段生成的路線（route）。
// 規格：DATA 14.4 節（net、net_map）；CYBERSPACE 8.10 節；dev/adr/0021 W97、W110～W112。
//
// 內容種類 net_map（不 overridable）：
//   { id, name, region: net_region 的 id（DC、遮蔽、壓力條、檔案庫的表照它）, grade: 1～5, faction?, map: special_map 的 id（kind 是 NET_MAP_KINDS 之一、每一張過 fixedNetProblems）,
//     foes?: { <圖的 id>: { <f 標記的 id>: { foes: UnitRef[], gate?: true } } }, trace?: 起始追蹤度, requires?: 條件或條件的陣列,
//     route?: { from: 群落（有 colony 的 net_site 的 id）, region: net_region 的 id, layers: 1～3 } }
//
// 開一趟（startRun 的 setup.fixed）：
//   - route 在 setup（只有群落那個入口給）而且 net_map 有寫 route：先照 route.region 生成 route.layers 層（和一般的層同一套 build；圖的 id 是 route_1……；每一層都有閘門接下一層），
//     這一段的壓力條、遮蔽與檔案庫的表照路線的區（runRegion 認 route_ 開頭的層；深海是沉溺）；後面固定的那幾張照 net_map.region。
//   - 固定的每一張：analyzeNetSheet 導出節點圖與保證的路；hidden、patrols 是空的；每個控制節點都是空的（不連到現實）；每一個遭遇點照 net_map.foes 或照區抽。
//   - 整份是一筆定義（sheets ＝ 路線的層加固定的每一張的複本；by: 'netrun'），place 是 { where: 'net', id: net_map 的 id, sheets: 固定的那幾張的 id }（路線不列在樓層裡）。
// 每次進去都重開（W112）：打過的、拿過的不留；劇情的進度靠任務點立的旗標。

import type { Condition, ContentEntry, GameState, Kernel, SheetDef, SpecialMapEntry, UnitRef } from '../../core'
import { ActionBlocked, NET_MAP_KINDS, analyzeNetSheet, clone, fixedNetProblems, isRecord, isSafeInt } from '../../core'
import type { NetRegion, NetRun, NetrunRules, RunKind } from './model'
import { NET_MAP_KIND, ROUTE_PREFIX, encounterAfter, nodeAt } from './model'
import { regionOf } from './rules'
import type { Built, Parsed, RefHook } from './start'
import { build, newNet } from './start'

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0

export interface NetMapFoe {
  foes: UnitRef[]
  /** 這一張的閘門守的就是這一場（有閘門的才有意義；一張最多一場） */
  gate?: true
}
export interface NetMapRoute {
  /** 從哪個群落進來的（有 colony 的 net_site 的 id） */
  from: string
  /** 路線那一段照哪一區生成 */
  region: string
  layers: number
}

export interface NetMapEntry extends ContentEntry {
  id: string
  name: string
  region: string
  grade: number
  faction?: string
  map: string
  foes?: Record<string, Record<string, NetMapFoe>>
  trace?: number
  requires?: Condition | Condition[]
  route?: NetMapRoute
}

/** 一個固定子網。查不到（或沒有這個內容種類）是 null。 */
export function netMapOf(k: Pick<Kernel, 'content'>, id: string): NetMapEntry | null {
  return k.content.hasKind(NET_MAP_KIND) ? (k.content.get<NetMapEntry>(NET_MAP_KIND, id) ?? null) : null
}

/** 每一個固定子網，照 id 排。 */
export function netMapsOf(k: Pick<Kernel, 'content'>): NetMapEntry[] {
  return k.content.hasKind(NET_MAP_KIND) ? k.content.list<NetMapEntry>(NET_MAP_KIND).sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)) : []
}

/** 這一個固定子網的地圖定義（special_map）；查不到是 null。 */
export function mapOfNet(k: Pick<Kernel, 'content'>, nm: Pick<NetMapEntry, 'map'>): SpecialMapEntry | null {
  return k.content.hasKind('special_map') ? (k.content.get<SpecialMapEntry>('special_map', nm.map) ?? null) : null
}

/** 路線每一層與固定的每一張的名字（setup.layers）：路線是「路上（第 i／n 層）」，固定的是那一張圖的名字。 */
export const routeLayerName = (i: number, n: number): string => `路上（第 ${i + 1}／${n} 層）`

// ---- 格式檢查（單筆；不查別的內容） ----

const UNIT_KEYS_MAX = 8

/** net_map 一筆的格式（載入時；不查別的內容）。 */
export function netMapProblems(k: Pick<Kernel, 'conditions'>, e: Record<string, unknown>): string[] {
  const p: string[] = []
  if (!isText(e.name)) p.push('要有 name')
  if (!isText(e.region)) p.push('要有 region（區的 id，net_region）')
  if (!(isSafeInt(e.grade) && e.grade >= 1 && e.grade <= 5)) p.push('grade 要是 1～5 的整數')
  if (e.faction !== undefined && !isText(e.faction)) p.push('faction 要是勢力的 id')
  if (!isText(e.map)) p.push('要有 map（地圖的 id，special_map）')
  if (e.trace !== undefined && !(isSafeInt(e.trace) && e.trace >= -30 && e.trace <= 100)) p.push('trace（起始的追蹤度）要是 -30～100 的整數')
  if (e.requires !== undefined) {
    if (Array.isArray(e.requires)) p.push(...e.requires.flatMap((c, i) => k.conditions.validate(c, `requires[${i}]`)))
    else p.push(...k.conditions.validate(e.requires, 'requires'))
  }
  if (e.foes !== undefined) {
    if (!isRecord(e.foes)) p.push('foes 要是 { <圖的 id>: { <遭遇點的 id>: { foes, gate? } } }')
    else {
      for (const [sheet, list] of Object.entries(e.foes)) {
        if (!isRecord(list)) {
          p.push(`foes.${sheet} 要是 { <遭遇點的 id>: { foes, gate? } }`)
          continue
        }
        let gates = 0
        for (const [id, f] of Object.entries(list)) {
          const at = `foes.${sheet}.${id}`
          if (!isRecord(f)) {
            p.push(`${at} 要是 { foes, gate? }`)
            continue
          }
          if (!Array.isArray(f.foes) || f.foes.length < 1 || f.foes.length > UNIT_KEYS_MAX || !f.foes.every((u) => isRecord(u) && isText(u.from))) {
            p.push(`${at}.foes 要是一到 ${UNIT_KEYS_MAX} 個敵人（每一個是 { from, ... }）`)
          }
          if (f.gate !== undefined && f.gate !== true) p.push(`${at}.gate 只能是 true`)
          if (f.gate === true) gates++
          for (const key of Object.keys(f)) if (key !== 'foes' && key !== 'gate') p.push(`${at}.${key} 不是這個欄位（foes、gate）`)
        }
        if (gates > 1) p.push(`foes.${sheet} 的 gate 最多一場（拿到 ${gates} 場）`)
      }
    }
  }
  if (e.route !== undefined) {
    const r = e.route
    if (!isRecord(r)) p.push('route 要是 { from, region, layers }')
    else {
      if (!isText(r.from)) p.push('route.from 要是群落（有 colony 的 net_site）的 id')
      if (!isText(r.region)) p.push('route.region 要是區的 id（net_region）')
      if (!(isSafeInt(r.layers) && r.layers >= 1 && r.layers <= 3)) p.push('route.layers 要是 1～3 的整數')
      for (const key of Object.keys(r)) if (!['from', 'region', 'layers'].includes(key)) p.push(`route.${key} 不是這個欄位（from、region、layers）`)
    }
  }
  return p
}

// ---- 載入之後的檢查（查別的內容） ----

/** 一張圖有沒有閘門（g 標記）。 */
const hasGate = (sheet: SheetDef): boolean => (sheet.cells ?? []).some((m) => m.mark === 'g')

/**
 * 載入之後的檢查：region 與 route.region 查得到、route.from 是有 colony 的 net_site；地圖查得到、kind 是網內的地圖、圖的 id 不以 route_ 開頭、
 * 每一張過 fixedNetProblems（句子帶 net_map 的 id）、除了最後一張每一張都有 g、路線加固定的總層數最多 8 層；
 * foes 的圖與遭遇點都在地圖上（遭遇點是 f）、敵人的單位來源有人提供、gate 要在有閘門的圖上。
 */
export function netMapReadyProblems(k: Kernel): string[] {
  const p: string[] = []
  const sources = (from: string): boolean => from === 'actor' || from === 'unit' || !!k.battle.getUnitSource(from)
  for (const nm of netMapsOf(k)) {
    const at = `${NET_MAP_KIND}/${nm.id}`
    const found = regionOf(k, nm.region)
    if ('problem' in found) p.push(`${at}：region ${nm.region} 查不到（net_region）`)
    if (nm.route) {
      if ('problem' in regionOf(k, nm.route.region)) p.push(`${at}：route.region ${nm.route.region} 查不到（net_region）`)
      const site = k.content.hasKind('net_site') ? k.content.get('net_site', nm.route.from) : undefined
      if (!k.content.hasKind('net_site')) p.push(`${at}：route.from ${nm.route.from} 查不到：還沒有網內地點的內容種類（net_site）`)
      else if (!site) p.push(`${at}：route.from ${nm.route.from} 查不到（net_site）`)
      else if (!isRecord(site.colony)) p.push(`${at}：route.from ${nm.route.from} 不是群落（net_site 沒有 colony）`)
    }
    const map = mapOfNet(k, nm)
    if (!map) {
      p.push(`${at}：map ${nm.map} 查不到（special_map）`)
      continue
    }
    if (!NET_MAP_KINDS.includes(String(map.kind))) p.push(`${at}：地圖 ${nm.map} 的 kind 要是網內的地圖（${NET_MAP_KINDS.join('、')}），拿到 ${String(map.kind)}`)
    if (map.sheets.length + (nm.route?.layers ?? 0) > 8) p.push(`${at}：路線加固定的圖最多 8 層（拿到 ${(nm.route?.layers ?? 0) + map.sheets.length}）`)
    map.sheets.forEach((sheet, i) => {
      if (sheet.id.startsWith(ROUTE_PREFIX)) p.push(`${at}：圖的 id（${sheet.id}）不能以 ${ROUTE_PREFIX} 開頭（路線那幾層用）`)
      p.push(...fixedNetProblems(sheet).map((m) => `${at}：${m}`))
      if (i < map.sheets.length - 1 && !hasGate(sheet)) p.push(`${at}：${sheet.id} 要有閘門（g）接下一張（只有最後一張可以沒有）`)
    })
    for (const [sheetId, list] of Object.entries(nm.foes ?? {})) {
      const sheet = map.sheets.find((s) => s.id === sheetId)
      if (!sheet) {
        p.push(`${at}：foes.${sheetId} 不是這張地圖的圖（${map.sheets.map((s) => s.id).join('、')}）`)
        continue
      }
      for (const [id, f] of Object.entries(list)) {
        const m = (sheet.cells ?? []).find((c) => c.id === id)
        if (!m || m.mark !== 'f') p.push(`${at}：foes.${sheetId}.${id} 不是這一張的遭遇點（f 標記）`)
        for (const u of f.foes ?? []) if (isRecord(u) && isText(u.from) && !sources(u.from)) p.push(`${at}：foes.${sheetId}.${id}：沒有「${u.from}」這種單位的來源（還沒有功能註冊它）`)
        if (f.gate === true && !hasGate(sheet)) p.push(`${at}：foes.${sheetId}.${id} 寫了 gate，但這一張沒有閘門（g）`)
      }
    }
  }
  return p
}

/**
 * 內容警告（不擋）：要地（site）寫了 subnet（SITES 15 節：對到子網）卻不是固定子網（net_map）的 id。
 * 要地與固定子網各自獨立（要地不讀 subnet，引擎沒有「從要地進它的子網」的入口）；這裡只查對得上，匯入時才不會留下指到空處的 id。
 */
export function netMapWarnings(k: Pick<Kernel, 'content'>): string[] {
  if (!k.content.hasKind('site')) return []
  return k.content.list('site')
    .filter((s) => isText(s.subnet) && !netMapOf(k, s.subnet))
    .sort((a, b) => (a.id < b.id ? -1 : 1))
    .map((s) => `要地 ${s.id}（${String(s.name)}）的 subnet ${String(s.subnet)} 不是固定子網（net_map）的 id。`)
}

// ---- 開一趟 ----

/** 把 setup.fixed 在的設定補上 net_map 的區、等級、勢力、追蹤度與層的名字（setup 自己寫了的蓋過它）；沒有 fixed 原樣回傳。 */
export function withFixed(k: Kernel, raw: unknown): { raw: unknown; nm: NetMapEntry | null; problems: string[] } {
  if (!isRecord(raw) || raw.fixed === undefined) return { raw, nm: null, problems: [] }
  if (!isText(raw.fixed)) return { raw, nm: null, problems: ['fixed 要是固定子網（net_map）的 id。'] }
  const nm = netMapOf(k, raw.fixed)
  if (!nm) return { raw, nm: null, problems: [`查不到固定子網「${raw.fixed}」（內容種類 net_map）。`] }
  const map = mapOfNet(k, nm)
  if (!map) return { raw, nm: null, problems: [`固定子網「${nm.name}」的地圖 ${nm.map} 查不到（special_map）。`] }
  const route = raw.route === true && nm.route ? nm.route : undefined
  const names = [...Array.from({ length: route?.layers ?? 0 }, (_, i) => routeLayerName(i, route!.layers)), ...map.sheets.map((s) => s.name as string)]
  const own = Object.fromEntries(Object.entries(raw).filter(([, v]) => v !== undefined))
  const merged: Record<string, unknown> = {
    region: nm.region, grade: nm.grade, ...(nm.faction ? { faction: nm.faction } : {}), ...(nm.trace !== undefined ? { trace: nm.trace } : {}),
    ...own, layers: names,
  }
  if (route) {
    merged.route = true
    merged.route_region = route.region
  } else {
    delete merged.route
    delete merged.route_region
  }
  return { raw: merged, nm, problems: [] }
}

/** 這一個固定子網現在開不開得了（requires）：擋住的原因，一條一句；成立是空的。 */
export function fixedBlock(k: Kernel, state: GameState, nm: NetMapEntry): string[] {
  if (nm.requires === undefined) return []
  const cond = { kind: 'all', of: Array.isArray(nm.requires) ? nm.requires : [nm.requires] }
  const ctx = { state, stats: k.stats, timeRules: k.timeRules }
  return k.conditions.test(cond, ctx) ? [] : [k.conditions.explain(cond, ctx) ?? '條件還沒有成立。']
}

/** 開一趟固定子網的計畫：地圖、固定的每一張（原樣的複本）、地圖的大小、前面接的路線（區與層數）。 */
export interface FixedPlan {
  nm: NetMapEntry
  map: SpecialMapEntry
  sheets: SheetDef[]
  size: [number, number]
  route: { region: NetRegion; layers: number } | null
}

export function fixedPlan(k: Kernel, nm: NetMapEntry, parsed: Pick<Parsed, 'route'>): FixedPlan | { problem: string } {
  const map = mapOfNet(k, nm)
  if (!map) return { problem: `固定子網「${nm.name}」的地圖 ${nm.map} 查不到。` }
  let route: FixedPlan['route'] = null
  if (parsed.route && nm.route) {
    const r = regionOf(k, nm.route.region)
    if ('problem' in r) return { problem: r.problem }
    route = { region: r.region, layers: nm.route.layers }
  }
  const sheets = clone(map.sheets)
  const size: [number, number] = [Math.max(...sheets.map((s) => s.size[0]), ...(route ? [route.region.size[0]] : [])), Math.max(...sheets.map((s) => s.size[1]), ...(route ? [route.region.size[1]] : []))]
  return { nm, map, sheets, size, route }
}

export interface FixedArgs {
  plan: FixedPlan
  /** net_map.region（固定的那幾張的區） */
  region: NetRegion
  kind: RunKind
  parsed: Parsed
  rules: NetrunRules
  seed: number
  mapId: string
  refHook?: RefHook
}

/**
 * 組一趟固定子網的每一層：路線（有的話）照 build 生成（和一般的層同一套），固定的每一張照資料導出。
 * 敵人：net_map.foes 指定的原樣；沒寫的照這一區、這一級的一般遭遇抽；這一張有閘門、而且資料沒指定守閘門的，沒寫的裡離入口最遠的那一場守閘門
 * （照守閘門的組合，最後一張照首領戰的組合；有 gate 旗標）。控制節點都是空的；看得到的陷阱（w、o）踩了照一般的規則算（不藏）。
 */
export function buildFixed(k: Kernel, a: FixedArgs): Built {
  void k
  const { plan, region, kind, parsed, rules, seed, mapId, refHook } = a
  const routeN = plan.route?.layers ?? 0
  let base: Built
  if (plan.route) {
    const { objective: _objective, layerCounts: _layerCounts, ...rest } = parsed
    const routeParsed: Parsed = { ...rest, controls: [], layers: parsed.layers.slice(0, routeN) }
    base = build(plan.route.region, kind, routeParsed, rules, seed, mapId, undefined, refHook, { sheetId: (i) => `${ROUTE_PREFIX}${i + 1}`, notLast: true })
    // 整張網一個 DC（照固定的那幾張的區）
    base.net.region = region.id
    base.net.dc = region.dc[parsed.grade - 1]!
  } else base = { sheets: [], results: [], refs: [], net: newNet(region, parsed.grade, parsed.faction) }
  const net = base.net
  const ranksFor = (guard: boolean, last: boolean) => encounterAfter(guard ? (parsed.encounter?.length ? parsed.encounter : last ? rules.encounter.boss : rules.encounter.guard) : rules.encounter.plain, parsed.fx)
  plan.sheets.forEach((src, j) => {
    const i = routeN + j
    const last = j === plan.sheets.length - 1
    const def = clone(src)
    if (def.sight === undefined) def.sight = region.sight
    let res: ReturnType<typeof analyzeNetSheet>
    try {
      res = analyzeNetSheet(def)
    } catch (e) {
      throw new ActionBlocked(`固定子網「${plan.nm.name}」的「${src.name}」開不起來（${(e as Error).message}）。`)
    }
    const id = res.sheet.id
    base.sheets.push(res.sheet)
    base.results.push(res)
    net.graph[id] = res.graph
    net.hidden[id] = []
    net.safe_path[id] = res.safe_path
    // 看得到的陷阱：版面上畫了 w、o 的節點，踩上去照一般的規則（不藏；沒有要察覺的）
    net.traps[id] = res.graph.nodes.filter((n) => n.trap && (n.kind === 'net_alarm' || n.kind === 'net_loop')).map((n) => ({ kind: n.kind as 'net_alarm' | 'net_loop', at: [n.at[0], n.at[1]] as [number, number], found: true as const, checked: true as const }))
    const cells = res.sheet.cells ?? []
    // 控制節點：不連到現實
    net.controls[id] = {}
    for (const m of cells.filter((x) => x.mark === 'c')) net.controls[id]![m.id] = {}
    // 遭遇點
    const given = plan.nm.foes?.[id] ?? {}
    const hasGivenGate = Object.values(given).some((f) => f.gate === true)
    const gateHere = cells.some((m) => m.mark === 'g')
    net.foes[id] = {}
    const fs = cells.filter((m) => m.mark === 'f').map((m) => ({ m, depth: nodeAt(net, id, m.at)?.depth ?? 0 }))
    for (const { m } of fs) {
      const f = given[m.id]
      if (!f) continue
      net.foes[id]![m.id] = { foes: clone(f.foes), ...(parsed.faction ? { faction: parsed.faction } : {}), ...(f.gate === true ? { gate: true as const } : {}) }
      base.refs.push(...clone(f.foes))
    }
    const drawn = fs.filter(({ m }) => !given[m.id]).sort((x, y) => y.depth - x.depth || (x.m.id < y.m.id ? -1 : 1))
    drawn.forEach(({ m }, n) => {
      const guard = n === 0 && gateHere && !hasGivenGate
      const ranks = ranksFor(guard, last)
      const layer = typeof parsed.layers[i] === 'string' && parsed.layers[i] ? parsed.layers[i]! : `第 ${i + 1} 層`
      const list: UnitRef[] = ranks.map((rank, idx) => {
        const ref: UnitRef = { from: 'enemy_pick', faction: parsed.faction ?? 'none', grade: parsed.grade, rank, seed: `${seed}/${i}/${m.id}/${idx}`, ...(parsed.color ? { color: parsed.color } : {}), layer }
        const extra = refHook?.({ layer: i, sheet: id, node: m.id, guard, last, index: idx, ranks, ref: clone(ref) })
        return extra ? { ...ref, ...clone(extra) } : ref
      })
      base.refs.push(...list)
      net.foes[id]![m.id] = { foes: list, ...(parsed.faction ? { faction: parsed.faction } : {}), ...(guard ? { gate: true as const } : {}) }
    })
  })
  return base
}

// ---- 事件的 move { net } ----

/**
 * 回答掛點 director.move 的 net：id 是固定子網（net_map）就回 { kind: 'netrun', setup: { fixed } }；寫了 floor、at 回一句原因（固定子網一律從第一張的入口進）；
 * 不是固定子網（網內的街區、群落、查不到）不回答。
 */
export function answerNetMove(k: Kernel, move: Record<string, unknown>): { kind: string; setup: Record<string, unknown> } | string | void {
  if (move.net === undefined || move.block !== undefined || !isText(move.net)) return
  const nm = netMapOf(k, move.net)
  if (!nm) return
  if (move.floor !== undefined || move.at !== undefined) return '固定子網一律從入口進。'
  return { kind: 'netrun', setup: { fixed: nm.id } }
}

// ---- 給畫面 ----

/** 這一趟的固定子網資訊（netrunView.fixed）：在路線上時 route 是 true、routeLeft 是路線還剩幾層（含現在這一層）；在固定的那幾張上 floor 是第幾張（從 1 起）。 */
export interface FixedView {
  id: string
  name: string
  route: boolean
  routeLeft: number
  floor: number | null
  floors: number
  text: string
}

export function fixedView(k: Pick<Kernel, 'content'>, run: NetRun): FixedView | null {
  if (run.fixed === undefined) return null
  const routeTotal = run.layers.filter((s) => s.startsWith(ROUTE_PREFIX)).length
  const floors = run.layers.length - routeTotal
  const on = run.layer < routeTotal
  const routeLeft = on ? routeTotal - run.layer : 0
  const floor = on ? null : run.layer - routeTotal + 1
  return {
    id: run.fixed, name: netMapOf(k, run.fixed)?.name ?? run.fixed, route: on, routeLeft, floor, floors,
    text: on ? `路上（還剩 ${routeLeft} 層）` : `第 ${floor}／${floors} 張`,
  }
}

/** 站在最後一張、而且這一張沒有閘門（只有一個房間之類）時，出口是保證的路的盡頭那一個節點（W110；走到那一點就能通過）。 */
export function exitWithoutGate(run: NetRun, graph: { nodes: Array<{ kind: string }> } | undefined, safePath: Array<[number, number]> | undefined, at: [number, number]): boolean {
  if (run.fixed === undefined || run.layer < run.layers.length - 1 || !graph || graph.nodes.some((n) => n.kind === 'net_gate')) return false
  const end = safePath?.[safePath.length - 1]
  return !!end && end[0] === at[0] && end[1] === at[1]
}
