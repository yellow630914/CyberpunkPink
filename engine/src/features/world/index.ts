// L6 功能：世界（一座連在一起的城市；DISTRICTS 1.1、1.2、1.3、1.4 節；DATA 第 12 節；EVENTS 3.1 節；UI 1.1 節；dev/adr/0012、0016；dev/work/M2-world.md）。
//
// 區、街區、橋接區、設施的資料；在街區圖上走、走到邊緣換到隔壁那一塊、走上設施；走路花時間並帶著事件的觸發點。
// 街區的版面是 special_map（同一種格式）：出口是版面上的 E，設施是版面上的 F（核心的 facility 格，預設圖例就有）。
// 這個功能只管「在城裡的位置」：每一種設施裡做什麼由各功能自己用 k.grid.usesOf 接；公共交通、區域狀態、封鎖、追逐、要地都不在這裡。
//
// 接上核心的地方：
//   內容  district、block、facility_type（格式與整體檢查見 model.ts；載入之後 ready 跑 worldProblems，有問題整批擋下並寫出是哪一筆）
//   變更  world.visit（記下街區用的地圖實例與去過）、world.steps（走了幾格）
//   效果  move：{ kind, block, at? } 把人帶到一塊街區（EVENTS 2.4 節）。AI 與玩家要的：block 寫的是唯一一塊街區的名字時換成 id（保底，names.ts）；
//         和走過去同一套規矩（封住的橋、進行中的活動不放行世界的移動就不能走）；前往現在站的這一塊整筆拿掉（0ec；dev/adr/0103）。
//         算回報的 <places>（可以填的街區）由 movePlaces 列（外殼的 rewardFormat.ts 組進請求）。
//         at 是一間店或設施（0fp；dev/adr/0112）：同一塊街區裡也算移動（站上那一格、有小地圖的直接進店）；現在沒開的店 AI 與玩家要的擋下；那一行寫到店名。
//         可以進的店與設施由 moveSpots 列（算回報的 <facilities>）
//   條件  in_district { districts }、in_block { blocks }、at_facility { types? }
//   格子  onEnter（只管自己開的實例）：每一格加時間、每 10 格 walk、走上出口換街區（這一段路到出口為止）、走上設施（不擋路；停在最後一格才算到）；usesOf：站在出口上列「前往」（world.go）、設施沒開時列一項灰掉的
//   掛點  director.bind（M7-engine-H BO7）：自己發的觸發點，事件的 $faction 預設是那一區的主要勢力（districtBind；district.factions 的第一個）
// 報告：world.arrive（到一塊街區；走路本身是核心的 grid.move）。
// 封橋（bridges.ts；M7-district-move、不變式 1509）：走上通往封住的橋的出口時人停在出口上；出口上多兩個動作與報告
//   world.pay（付錢過：payBridge，扣過路費再接 world.arrive）、world.force（硬闖：forceBridge，威嚇或交涉擲一次，過了才接 world.arrive）。
// 走路的分鐘數乘那一塊街區的區域狀態 travel_mult（walkStepMinutes）。
//
// location.facility 放的是設施的標記 id（那一塊街區裡的哪一間，例：F1）；設施的種類查 block 的 facilities[標記].type。
// 觸發點的 where：{ district, block }，走上設施的另外帶 facility（設施的種類）與 marker（那一間的標記 id，例：F5；0ls）。

import type { Change, Condition, ConditionCtx, Effect, EffectCtx, Feature, GameState, GridCtx, GridEffect, GridKernel, GridUse, Kernel, MarkerDef, ReportDraft, ReportTrigger } from '../../core'
import { ActionBlocked, ContentError, addMinutes, clone, compareText, districtMods, facilityRoomDef, formatAmount, gridHere, inFacilityRoom, isSafeInt } from '../../core'
import { arrive, blockTrigger, doorRepairs, enterRuleReason, planArrive } from './arrive'
import { blockFieldProblems, districtFieldProblems, facilityTypeFieldProblems, installDescribers } from './describe'
import { FORCE_USE, PAY_USE, exitClosed } from './bridges'
import { normalizeMove } from './names'
import type { BlockEntry, DistrictEntry, FacilityDef, FacilityTypeEntry } from './model'
import {
  BLOCK_KIND, DISTRICT_KIND, EXT, FACILITY_TYPE_KIND, OWNER, ROOM_OWNER, WALK_TRIGGER_EVERY,
  blockEntry, blockProblems, closedReason, districtEntry, districtProblems, exitsOf, facilitiesOf, facilityHours, facilityOpen, facilityTypeProblems, hoursText, isNetDistrict, markerOf, sheetOfBlock,
  stepMinutes, worldBlockAt, worldOf, worldProblems,
} from './model'
import { repairStreetPosition } from './repair'
import { CLOSED_OUT, ENTER_USE, LEAVE_USE, closedOutDraft, currentRoom, doorReason, enterFacility, leaveFacility, roomInfo, shutReason } from './room'

export { arrive, arriveReason, blockTrigger, doorRepairs, enterRuleReason, planArrive, withDoors } from './arrive'
export { DEFAULT_BRIDGE_DC, DEFAULT_BRIDGE_FEE, FORCE_ACTION, FORCE_USE, PAY_ACTION, PAY_USE, bridgeClosed, bridgeToll, bridgesOf, exitClosed, forceBridge, payBridge } from './bridges'
export { BLOCK_DESC_FIELDS, DEFAULT_STEP_MINUTES, DISTRICT_DESC_FIELDS, FACILITY_TYPE_DESC_FIELDS, ROOM_OWNER, SEGMENT_TEXT, WALK_TRIGGER_EVERY, WEEKDAY_TEXT, closedReason, facilityHours, facilityOpen, hoursText, isNetDistrict, stepMinutes, worldOf, worldProblems } from './model'
export { CLOSED_OUT, ENTER_USE, LEAVE_USE, closedOutDraft, currentRoom, enterFacility, leaveFacility, roomInfo, roomsOf } from './room'
export { descTextOf, facilityTypeHere } from './describe'
export { OPPOSITE as REGION_OPPOSITE, markerSide, regionView } from './region'
export type { RegionDir, RegionEdge, RegionNode, RegionOut, RegionView } from './region'
export { MOVE_PLACES_MAX, MOVE_PLACES_SAID, MOVE_SPOTS_MAX, MOVE_SPOTS_SAID, blockByName, movePlaces, moveSpots, moveTarget, normalizeMove, spotNamesSaid } from './names'
export type { MoveSpot } from './names'
export type { BlockEntry, DistrictEntry, ExitDef, FacilityDef, FacilityTypeEntry, OpenDef, WorldState } from './model'

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0

/** world 自己發的觸發點（where 是 { district, block }，走上設施的多 facility）。 */
export const WORLD_POINTS: readonly string[] = ['enter_block', 'enter_bridge', 'walk', 'enter_facility']

/**
 * 掛點 director.bind 的回答（BO7）：world 自己的觸發點，回那一區的主要勢力 { faction }（district.factions 的第一個；npcs 讀「主場」也是第一個）。
 * 是底子（一個物件）：契約這類範圍答的候選、觸發點 where 自己帶的 faction 都蓋掉它。別的觸發點、那一區沒寫 factions 不回。
 */
export function districtBind(k: Pick<Kernel, 'content'>, point: string, where: Record<string, unknown> | undefined): { faction: string } | undefined {
  if (!WORLD_POINTS.includes(point) || typeof where?.district !== 'string') return undefined
  const faction = districtEntry(k, where.district)?.factions?.[0]
  return isText(faction) ? { faction } : undefined
}

// ---- 對外：現在在哪、城市怎麼連 ----

export interface WorldView {
  district: { id: string; name: string; grade: number; price_mult?: number } | null
  block: { id: string; name: string; kind: 'block' | 'bridge' } | null
  /**
   * 現在站的那一間設施（location.facility）。functions 是設施種類的功能清單（facility_type 的 functions；M7-engine-followups 第二輪第 4 項），
   * npc 是街區資料替這一間寫的主人（有寫才有；例：中間人的店，fixer 的 fixersHere 照它對）
   */
  facility: { marker: string; name: string; type: string; typeName: string; functions: string[]; npc?: string; desc?: string } | null
  /** 這一塊的出口通到哪 */
  exits: Array<{
    marker: string; at: [number, number] | null; to: string; toName: string; toDistrict: string; toKind: 'block' | 'bridge'; arrive: string
    /** 通往的橋現在被區域狀態封住時：原因、狀態的 id、硬闖的 DC、付錢過的價；沒封是 null */
    closed: { reason: string; state: string; dc: number; fee: number | null } | null
    /**
     * 從現在站的地方走不到這個出口的原因（完整的句子，畫面灰掉出口時寫上去；0ff）：人在店裡（先從門口出去）、路上有上鎖的門（寫放行規則給的辦法）、被牆水擺設隔開。
     * 走得到、或人不在這一塊街區的格子圖上（沒有路可算）是 null。和 closed 是兩回事：closed 是橋被封，走得到出口但過不去。
     */
    blocked: string | null
  }>
  /** 這一塊的設施與現在開不開；沒開的 reason 是給玩家看的原因 */
  facilities: Array<{
    marker: string; at: [number, number] | null; name: string; type: string; typeName: string; functions: string[]; npc?: string; desc?: string; open: boolean
    /** 沒開的原因（帶營業時段的字）；開著是 null */
    reason: string | null
    /** 有沒有小地圖（走上 F 會進店） */
    room: boolean
    /** 營業時段的字（全天、上午～下午、週六全天……） */
    hours: string
  }>
  /** 人在店裡（小地圖）時是這一間；不在是 null（0r；UI 3.16 節）。facility、exits、facilities 照舊是街上那一塊的 */
  room: { marker: string; name: string; type: string; typeName: string; hours: string; open: boolean } | null
  /** 在街區裡一共走了幾格 */
  steps: number
  /** 去過的街區 */
  visited: string[]
}

const typeName = (k: Pick<Kernel, 'content'>, type: string): string => k.content.get<FacilityTypeEntry>(FACILITY_TYPE_KIND, type)?.name ?? type

/** 這一種設施的說明（facility_type.desc；沒寫是空物件，展開用）：畫面在沒有可以用的服務時寫它，不寫「沒有可以用的服務」讓玩家以為壞了（0ik⑨）。 */
const typeDesc = (k: Pick<Kernel, 'content'>, type: string): { desc?: string } => {
  const d = k.content.get<FacilityTypeEntry>(FACILITY_TYPE_KIND, type)?.desc
  return typeof d === 'string' && d.trim() !== '' ? { desc: d } : {}
}

/** 一種設施的功能清單（facility_type 的 functions；沒有這一種、沒寫、寫壞的是空的）。 */
export function facilityFunctions(k: Pick<Kernel, 'content'>, type: string): string[] {
  const f = k.content.get<FacilityTypeEntry>(FACILITY_TYPE_KIND, type)?.functions
  return Array.isArray(f) ? f.filter((x): x is string => typeof x === 'string' && x.length > 0) : []
}

/** 人站的實例是店的小地圖、而且 location.facility 有值時，是那一間；否則 null。world 認得自己的 owner，不必問核心的 inFacilityRoom。 */
function roomView(k: Pick<Kernel, 'content' | 'timeRules'>, state: GameState, block: BlockEntry | undefined): WorldView['room'] {
  const marker = state.location.facility
  if (!block || !marker || !currentRoom(state)) return null
  const f = facilitiesOf(block)[marker]
  if (!f) return null
  return { marker, name: f.name, type: f.type, typeName: typeName(k, f.type), hours: hoursText(facilityHours(k, f), k.timeRules), open: facilityOpen(k, state, f) }
}

/**
 * 從現在站的那一格走不走得到街區圖上的一格（出口）；走得到是 null，否則是原因（0ff）。
 * 規則和核心走路用的同一條：能走的格子，加上放行規則（k.grid.passRules）答 null 的上鎖的格子。不在這一塊街區的圖上（在家、在網內、坐車）不算，回 null。
 * 先算店裡：站在店的小地圖上，街上的出口一律要先從門口出去。
 */
function unreachableReason(k: GridKernel, state: GameState, block: BlockEntry, to: [number, number], toName: string): string | null {
  if (currentRoom(state)) return `你在店裡，先從門口出去，才走得到往${toName}的出口。`
  const here = gridHere(k, state)
  if (!here || worldBlockAt(k, state, here.at.map)?.id !== block.id) return null
  const { sheet } = here
  const from = { x: here.at.x, y: here.at.y }
  const dest = { x: to[0], y: to[1] }
  const pass = (x: number, y: number, f?: { x: number; y: number }): boolean => {
    const t = sheet.traitsAt(x, y)
    if (t.walk) return true
    if (!t.locked) return false
    const ctx = { ...here, at: f ? { ...here.at, x: f.x, y: f.y } : here.at }
    return k.grid.passRules(sheet.kindAt(x, y)).some((rule) => rule(ctx, x, y) === null)
  }
  if (sheet.findPath(from, dest, pass)) return null
  // 走不到：把上鎖的格子當成走得過去找一次路，路上第一道鎖就是原因（放行規則寫的辦法）；沒有路（牆、水、擺設）就只能說被擋住
  const bare = sheet.findPath(from, dest, (x, y) => { const t = sheet.traitsAt(x, y); return t.walk || t.locked === true })
  const lock = bare?.find((p) => sheet.traitsAt(p.x, p.y).locked === true)
  if (lock) {
    const reasons = k.grid.passRules(sheet.kindAt(lock.x, lock.y)).map((rule) => rule(here, lock.x, lock.y))
    const why = reasons.find((r): r is string => typeof r === 'string' && r !== '') ?? sheet.traitsAt(lock.x, lock.y).lockedReason ?? '門鎖著。'
    return `往${toName}的路上有一道過不去的門：${why}`
  }
  return `從這裡走不到往${toName}的出口，中間被擋住了。`
}

/** 現在在哪一區哪一塊、這一塊的出口通到哪、這一塊的設施與開不開（給畫面的「這裡」與街區資訊用）。不在任何街區上時 district 與 block 是 null。 */
export function worldView(k: GridKernel, state: GameState): WorldView {
  const w = worldOf(state)
  const block = blockEntry(k, state.location.block)
  const district = districtEntry(k, block?.district ?? state.location.district)
  const sheet = block ? sheetOfBlock(k, block)?.sheet : undefined
  const at = (marker: string): [number, number] | null => {
    const m = sheet ? markerOf(sheet, marker) : undefined
    return m ? [m.at[0], m.at[1]] : null
  }
  const here = block && state.location.facility ? facilitiesOf(block)[state.location.facility] : undefined
  return {
    district: district ? { id: district.id, name: district.name, grade: district.grade, ...(district.price_mult !== undefined ? { price_mult: district.price_mult } : {}) } : null,
    block: block ? { id: block.id, name: block.name, kind: block.kind } : null,
    facility: block && here && state.location.facility
      ? { marker: state.location.facility, name: here.name, type: here.type, typeName: typeName(k, here.type), functions: facilityFunctions(k, here.type), ...typeDesc(k, here.type), ...(here.npc !== undefined ? { npc: here.npc } : {}) }
      : null,
    exits: block ? Object.entries(exitsOf(block)).map(([marker, x]) => {
      const to = blockEntry(k, x.to)
      const c = exitClosed(k, state, x.to)
      const pos = at(marker)
      return {
        marker, at: pos, to: x.to, toName: to?.name ?? x.to, toDistrict: to?.district ?? '', toKind: to?.kind ?? 'block', arrive: x.arrive,
        closed: c ? { reason: c.reason, state: c.state.id, dc: c.dc, fee: c.fee } : null,
        blocked: pos && block ? unreachableReason(k, state, block, pos, to?.name ?? x.to) : null,
      }
    }) : [],
    facilities: block ? Object.entries(facilitiesOf(block)).map(([marker, f]) => {
      const open = facilityOpen(k, state, f)
      const hours = hoursText(facilityHours(k, f), k.timeRules)
      return {
        marker, at: at(marker), name: f.name, type: f.type, typeName: typeName(k, f.type), functions: facilityFunctions(k, f.type), ...typeDesc(k, f.type), ...(f.npc !== undefined ? { npc: f.npc } : {}),
        open, reason: shutReason(k, state, block.id, marker) ?? (open ? null : closedReason(hours)), room: facilityRoomDef(k, block.id, marker) !== null, hours,
      }
    }) : [],
    room: roomView(k, state, block),
    steps: w.steps,
    visited: w.visited,
  }
}

export interface CityGraph {
  districts: Array<{ id: string; name: string; grade: number; blocks: string[] }>
  blocks: Array<{ id: string; name: string; district: string; kind: 'block' | 'bridge' }>
  /** 街區與街區之間的每一條走道（一條只出現一次） */
  links: Array<{ a: string; b: string; aMarker: string; bMarker: string }>
  /** 區與區怎麼連（有走道跨過去的兩個區；一對只出現一次） */
  districtLinks: Array<[string, string]>
}

/**
 * 區與街區怎麼連（給城市地圖用）：每個區有哪些街區、每塊街區的種類、每一條走道、哪兩個區相連。
 * 網內的區（district.net，0cr）與它的街區不列：那不是現實裡走得到的地方（只從潛入去）。
 */
export function cityGraph(k: Pick<Kernel, 'content'>): CityGraph {
  const real = k.content.list<DistrictEntry>(DISTRICT_KIND).filter((d) => !isNetDistrict(d))
  const districts = real.map((d) => ({ id: d.id, name: d.name, grade: d.grade, blocks: [...d.blocks] }))
  const inReal = new Set(real.map((d) => d.id))
  const blocks = k.content.list<BlockEntry>(BLOCK_KIND).filter((b) => inReal.has(b.district))
  const links: CityGraph['links'] = []
  const seen = new Set<string>()
  const pairs = new Set<string>()
  const districtLinks: Array<[string, string]> = []
  for (const b of blocks) {
    for (const [marker, x] of Object.entries(exitsOf(b))) {
      const ends: Array<[string, string]> = [[b.id, marker], [x.to, x.arrive]]
      ends.sort((p, q) => compareText(`${p[0]}:${p[1]}`, `${q[0]}:${q[1]}`))
      const key = ends.map(([id, m]) => `${id}:${m}`).join('|')
      if (!seen.has(key)) {
        seen.add(key)
        links.push({ a: ends[0]![0], b: ends[1]![0], aMarker: ends[0]![1], bMarker: ends[1]![1] })
      }
      const to = blockEntry(k, x.to)
      if (to && to.district !== b.district) {
        const pair = [b.district, to.district].sort() as [string, string]
        const pk = pair.join('|')
        if (!pairs.has(pk)) {
          pairs.add(pk)
          districtLinks.push(pair)
        }
      }
    }
  }
  return { districts, blocks: blocks.map((b) => ({ id: b.id, name: b.name, district: b.district, kind: b.kind })), links, districtLinks }
}

/**
 * 路網上的遠近（掛點 route.hops；0ct 併入的 0i1 ③）：從 from 到 to 裡每一塊街區要過幾個出口（cityGraph 的走道，雙向、廣度優先、最少塊數）。
 * 只算現實的街區（網內的區不在 cityGraph 裡）；不看橋現在封不封（和 shell/whereabouts 的帶路同一個做法）。from 不是現實的街區、或一塊都走不到是 undefined。
 */
export function routeHops(k: Pick<Kernel, 'content'>, from: string, to: readonly string[]): Record<string, number> | undefined {
  const g = cityGraph(k)
  if (!g.blocks.some((b) => b.id === from)) return undefined
  const adj = new Map<string, string[]>()
  const link = (a: string, b: string): void => { adj.set(a, [...(adj.get(a) ?? []), b]) }
  for (const l of g.links) { link(l.a, l.b); link(l.b, l.a) }
  const dist = new Map<string, number>([[from, 0]])
  const queue = [from]
  for (let i = 0; i < queue.length; i++) {
    const cur = queue[i]!
    for (const n of adj.get(cur) ?? []) {
      if (dist.has(n)) continue
      dist.set(n, dist.get(cur)! + 1)
      queue.push(n)
    }
  }
  const out: Record<string, number> = {}
  for (const id of to) if (dist.has(id)) out[id] = dist.get(id)!
  return Object.keys(out).length ? out : undefined
}

// ---- 走路 ----

/** 走一格花幾分鐘：區的 step_minutes（沒寫照 G8）乘那一塊街區現在的區域狀態 travel_mult，向上取整。 */
export function walkStepMinutes(k: Pick<Kernel, 'content' | 'timeRules'>, state: GameState, block: BlockEntry): number {
  return Math.ceil(stepMinutes(k, block) * districtMods(k, state, { district: block.district, block: block.id }).travel_mult)
}

/** 這一格站的是不是店的小地圖（owner 是 ROOM_OWNER）。 */
const inRoomMap = (ctx: GridCtx): boolean => ctx.state.maps.instances[ctx.at.map]?.owner === ROOM_OWNER

/**
 * 走到出口那一步的一句話：內海兩個公開區之間（net_zone 不同：大街↔企業環礁、大街↔樂園島）是搭接駁船過去，不是走過去（0ik⑨）；
 * 其餘（同一區的出口、現實的街區）照舊寫「從出口走向」。
 */
export function exitLine(block: BlockEntry, to: BlockEntry | undefined, toId: string): string {
  const name = to?.name ?? toId
  if (typeof block.net_zone === 'string' && typeof to?.net_zone === 'string' && block.net_zone !== to.net_zone) return `在出口搭上接駁船，前往${name}。`
  return `從出口走向${name}。`
}

/** 走出口、進店的那一段路不發的觸發點：街上閒逛的事，人已經不在那條街上了（4408） */
const LEFT_BEHIND: readonly string[] = ['walk']

function onEnter(ctx: GridCtx): GridEffect | void {
  // 店裡（0r；SITES 17.3）：走路不花時間、不加 world.steps、不發 walk；走上門口 E 就出店（這一段路到 E 為止，接著提交 world.leave）
  // 走進、走出店與走出口換街區都把人帶到別的地方（relocates；0ll-F）：路上碰到的事在人到了之後才開，記的是到了的地方
  if (inRoomMap(ctx)) return ctx.sheet.markerAt(ctx.at.x, ctx.at.y)?.mark === 'E' ? { stop: true, followUps: [leaveFacility(ctx.k, ctx.state)], relocates: true } : undefined
  const block = worldBlockAt(ctx.k, ctx.state, ctx.at.map)
  if (!block) return
  const k = ctx.k as GridKernel
  const where = { district: block.district, block: block.id }
  const changes: Change[] = [{ op: 'time', minutes: walkStepMinutes(k, ctx.state, block) }, { op: 'world.steps', n: 1 }]
  const triggers: ReportTrigger[] = []

  const marker = ctx.sheet.markerAt(ctx.at.x, ctx.at.y)
  // 出口只在這一段路的最後一格才算（0in②：入港廣場的接駁船碼頭整排都是出口，從碼頭出發走去商店街，最短路會先踩到隔壁的接駁船出口，
  // 以前一踩上去就搭船走了；路過的出口和路過的設施一樣只是地板）
  const exit = marker && ctx.last ? exitsOf(block)[marker.id] : undefined
  const fac = marker ? facilitiesOf(block)[marker.id] : undefined
  // 有小地圖的 F 是連接格（0r；dev/adr/0081 D4）：走上去（路上任何一步）這一段路停在那一格；location 照沒有設施寫，開著就接著進店（world.enter），關著留一句原因
  const room = fac && marker ? facilityRoomDef(k, block.id, marker.id) : null
  // location.facility：停在設施上（這一段路計畫的最後一格）才設成它；路過的、被停下來沒走到終點的不算到了，離開原本站的那一格清掉
  const onFacility = !!(fac && marker && ctx.last && !room)
  const base = { ...ctx.state.location, district: block.district, block: block.id }
  delete (base as { facility?: string }).facility
  // 內海的公開區（net_zone）走動發 enter_floor（在那一區裡閒逛；M7-engine-G BM5），不發街頭的 walk
  if ((worldOf(ctx.state).steps + ctx.step) % WALK_TRIGGER_EVERY === 0) triggers.push(blockTrigger(block, 'walk'))
  if (onFacility && marker) changes.push({ op: 'location', to: { ...base, facility: marker.id } })
  else if (ctx.state.location.facility !== undefined) changes.push({ op: 'location', to: base })

  if (exit) {
    const to = blockEntry(k, exit.to)
    // 通往封住的橋：人停在出口上（不換街區）；世界畫面照 worldView 的 closed 列付錢過、硬闖
    const closed = exitClosed(k, ctx.state, exit.to)
    if (closed) return { changes, triggers, stop: true, line: closed.reason }
    // 換街區：這一步走到出口為止，到了隔壁那一塊是接著提交的另一份報告（world.arrive）。
    // 照套完走路之後的狀態算（GridFollowUp 的函式形式；U29、dev/adr/0088）：報告的 location 是出口那一格（不是動身前站的設施）、時間與要關的小地圖都是走過去之後的
    return { changes, triggers, followUps: [(at) => arrive(k, at, exit.to, exit.arrive)], relocates: true, leavesBehind: LEFT_BEHIND, stop: true, line: exitLine(block, to, exit.to) }
  }
  if (fac && marker && room) {
    // 開沒開照走到門口的時間算（0ls）：路上每一格都花時間，出發時還沒開、走到時開了就進得去（反過來也一樣）
    const at: GameState = { ...ctx.state, time: addMinutes(ctx.state.time, walkStepMinutes(k, ctx.state, block) * ctx.step) }
    const why = doorReason(k, at, block.id, marker.id, fac)
    if (why === null) return { changes, triggers, stop: true, followUps: [enterFacility(k, at, marker.id)], relocates: true, leavesBehind: LEFT_BEHIND }
    return { changes, triggers, stop: true, line: `到了${fac.name}。${why}` }
  }
  if (fac && onFacility) {
    // 設施不擋路：路過的設施照走，只有停在最後一格才算到了（帶 enter_facility、設 location.facility）
    triggers.push({ point: 'enter_facility', where: { ...where, facility: fac.type, marker: marker.id } })
    return { changes, triggers, line: `到了${fac.name}。` }
  }
  return { changes, triggers }
}

/**
 * 站在這一格上能做的事（這個功能管的兩種）：
 * - 設施不在營業時間：列一項灰掉的；開著的時候不列任何事（各功能自己列）；
 * - 出口：列「前往<隔壁那塊街區>」（id 是 world.go；畫面照它呼叫 arrive(出口的 to, 出口的 arrive)）。
 *   平常走上出口那一格就換街區（這一步走到出口為止），人站在出口上是剛從隔壁過來、或是被帶到出口那一格（move 效果），這時可以再走回去。
 */
/** 別的活動（潛入中……）擋著這個提交時的原因；沒擋是 null。畫面的項目就灰掉並寫它（0i9），不是按了才沒反應。 */
const activityBlock = (ctx: GridCtx, use: string): string | null => (ctx.k as unknown as Kernel).activity.blockOf(ctx.state, `commit:${use}`)

function hereUses(ctx: GridCtx, marker: MarkerDef): GridUse[] {
  // 店裡：門口 E 列「回到街上」，其他格沒有 world 的事
  if (inRoomMap(ctx)) return marker.mark === 'E' ? [{ id: LEAVE_USE, name: '回到街上', block: activityBlock(ctx, LEAVE_USE) }] : []
  const block = worldBlockAt(ctx.k, ctx.state, ctx.at.map)
  if (!block) return []
  const exit = exitsOf(block)[marker.id]
  if (exit) {
    const closed = exitClosed(ctx.k, ctx.state, exit.to)
    const go: GridUse = { id: GO_USE, name: `前往${blockEntry(ctx.k, exit.to)?.name ?? exit.to}`, block: closed ? closed.reason : activityBlock(ctx, GO_USE) }
    if (!closed) return [go]
    // fee 是 null（戒嚴）：不收錢、不能付錢過，只列硬闖
    const pay: GridUse[] = closed.fee === null ? [] : [{ id: PAY_USE, name: `付錢過（${formatAmount(closed.fee)}）`, block: null }]
    return [go, ...pay, { id: FORCE_USE, name: '硬闖', block: null }]
  }
  const fac = facilitiesOf(block)[marker.id]
  if (!fac) return []
  // 有小地圖的 F 是門：列一項「進去：<店名>」（打烊灰掉、帶營業時間）。人已經在店裡時，核心轉過來問的這一格（顧店的人用）不再列「進去」
  if (facilityRoomDef(ctx.k, block.id, marker.id) !== null) {
    if (inFacilityRoom(ctx.k, ctx.state)) return []
    return [{ id: ENTER_USE, name: `進去：${fac.name}`, block: doorReason(ctx.k, ctx.state, block.id, marker.id, fac) ?? activityBlock(ctx, ENTER_USE) }]
  }
  // 一格的設施：開著不列任何事（各功能自己列），沒開列一項灰掉的
  return facilityOpen(ctx.k, ctx.state, fac) ? [] : [{ id: 'closed', name: '進去', block: closedReason(hoursText(facilityHours(ctx.k, fac), ctx.k.timeRules)) }]
}

/**
 * 條件掛點 works_here（使用者 2026-12-09：打烊只請客人）：主角有沒有一份工作的工作地點是這一間。world 不 import work，條件由 work 註冊回答；
 * 問的時候帶 { block（街區 id）, facility（標記 id）, type（設施的種類） }，工作的 facility 寫種類或「街區 id/標記 id」，兩種都要對得上。沒有人註冊時當成客人（不是在這裡打工）。
 */
export const WORKS_HERE = 'works_here'

function worksHere(k: Kernel, state: GameState, block: BlockEntry, marker: string, f: FacilityDef): boolean {
  if (!k.conditions.kinds().includes(WORKS_HERE)) return false
  return k.conditions.test({ kind: WORKS_HERE, block: block.id, facility: marker, type: f.type }, { state, stats: k.stats, timeRules: k.timeRules })
}

/**
 * 打烊請出去（回合結束）：人在店的小地圖裡、進門時開著（ext.room.open）、現在沒開、活動沒擋、而且不是在這一間打工的人，回一份 world.closed_out。
 * 被事件帶進打烊中的店（open: false）不請；活動進行中（事件、場景、戰鬥）延到之後的回合；在這一間有打工的工作的人不是客人，照樣待著。
 */
function closedOut(k: Kernel, state: GameState): ReportDraft[] | undefined {
  const room = currentRoom(state)
  const info = room ? roomInfo(room) : undefined
  if (!info || !info.open) return undefined
  const block = blockEntry(k, info.block)
  const f = block ? facilitiesOf(block)[info.facility] : undefined
  if (!block || !f || facilityOpen(k, state, f)) return undefined
  if (k.activity.blockOf(state, `commit:${CLOSED_OUT}`) !== null) return undefined
  if (worksHere(k, state, block, info.facility, f)) return undefined
  return [closedOutDraft(k, state)]
}

/** 站在出口上「前往」的項目 id。 */
export const GO_USE = 'world.go'

/**
 * 站在出口那一格上「前往」（GO_USE）：走到隔壁那一塊（world.arrive），和走上出口那一步一樣花一格的時間、算一步（r47：原本不花時間，站在出口上來回點不用錢也不用時間）。
 * 不在出口上、出口封著（橋）丟 ActionBlocked 帶原因；其餘照 arrive（進不去的街區一樣丟原因）。
 */
export function goExit(k: GridKernel & Kernel, state: GameState): ReportDraft {
  const h = gridHere(k, state)
  const block = h ? worldBlockAt(k, state, h.at.map) : undefined
  const marker = h ? h.sheet.markerAt(h.at.x, h.at.y) : undefined
  const exit = block && marker ? exitsOf(block)[marker.id] : undefined
  if (!block || !exit) throw new ActionBlocked('這一格不是出口。')
  const closed = exitClosed(k, state, exit.to)
  if (closed) throw new ActionBlocked(closed.reason)
  const d = arrive(k, state, exit.to, exit.arrive)
  return { ...d, changes: [{ op: 'time', minutes: walkStepMinutes(k, state, block) }, { op: 'world.steps', n: 1 }, ...d.changes] }
}

// ---- 效果與條件 ----

/** net（0cr）：要走進網內的區的街區時要寫 true，而且只有內建的來源算數（潛入的去處 dive.go 寫的）；其他內建的移動（開車、計程車、事件）沒寫，進不去。 */
interface MoveEffect extends Effect { block: string; at?: string; net?: boolean }

/** AI 與玩家要的「前往」照問活動的那一件事（0ec）：和走出口到隔壁那一塊同一份報告（world.arrive），放不放行看進行中的活動。 */
const ARRIVE_DOING = 'commit:world.arrive'
/** 效果的檢查回的原因不帶句號（外殼接成「沒去成：<原因>。」）：掛點與活動給的完整句子拿掉最後的句號。 */
const bareReason = (s: string): string => s.trim().replace(/[。．.]+$/u, '')

const listOf = (c: Record<string, unknown>, plural: string, singular: string): string[] | undefined =>
  Array.isArray(c[plural]) ? (c[plural] as string[]) : typeof c[singular] === 'string' ? [c[singular] as string] : undefined

function listProblem(raw: Record<string, unknown>, plural: string, singular: string): string[] {
  const l = listOf(raw, plural, singular)
  return l && l.length > 0 && l.every(isText) ? [] : [`${plural} 要是 id 的陣列（或寫 ${singular}）`]
}

export const worldFeature: Feature = {
  id: OWNER,
  install(kernel) {
    const k = kernel as Kernel

    // 移動的報告走任務鏈 move：只有走進新的區、街區或設施的那一份寫正文（外殼看草稿裡最後一筆 location 變更判斷；M7-chains-a）
    k.chainRoutes.route({ action: 'world.*', chain: 'move', owner: OWNER })
    // 檢定的情境標籤 place:<區>（M7-perk-stats；CHARACTER 4.5）：主角與隊上的人擲檢定時，主角所在的區
    k.stats.addCheckTags(OWNER, (state, actor) => (state.location.district && (actor === state.pc || state.party.includes(actor)) ? [`place:${state.location.district}`] : []))
    // 事件代號的底子（掛點 director.bind；M7-engine-H BO7、dev/adr/0054 第三節）：自己發的觸發點，$faction 是那一區的主要勢力
    const onHook = k.hooks.on.bind(k.hooks) as unknown as (name: string, owner: string, fn: (payload: never) => unknown) => void
    onHook('director.bind', OWNER, (({ point, where }: { point: string; where?: Record<string, unknown> }) => districtBind(k, point, where)) as never)

    k.content.defineKind<DistrictEntry>({
      kind: DISTRICT_KIND, owner: OWNER, validate: districtProblems, fieldProblems: districtFieldProblems,
      refs: (e) => [...e.blocks.map((b): [string, string] => ['block', b]), ...(e.factions ?? []).map((f): [string, string] => ['faction', f])],
    })
    k.content.defineKind<BlockEntry>({
      kind: BLOCK_KIND, owner: OWNER, validate: blockProblems, fieldProblems: blockFieldProblems,
      refs: (e) => [
        ['district', e.district], ['special_map', e.map],
        ...(typeof e.faction === 'string' ? [['faction', e.faction] as [string, string]] : []),
        ...Object.values(exitsOf(e)).map((x): [string, string] => ['block', x.to]),
        ...Object.values(facilitiesOf(e)).flatMap((f): Array<[string, string]> => [
          [FACILITY_TYPE_KIND, f.type], ...(f.npc !== undefined ? [['npc', f.npc] as [string, string]] : []), ...(typeof f.map === 'string' ? [['special_map', f.map] as [string, string]] : []),
        ]),
      ],
    })
    k.content.defineKind<FacilityTypeEntry>({
      kind: FACILITY_TYPE_KIND, owner: OWNER, overridable: true, validate: facilityTypeProblems, fieldProblems: facilityTypeFieldProblems,
      refs: (e) => (typeof e.map === 'string' ? [['special_map', e.map]] : []),
    })
    installDescribers(k)

    k.changes.register<Change & { block: string; instance?: string }>({
      op: 'world.visit', owner: OWNER,
      validate: (state, c) => [
        ...(isText(c.block) ? [] : ['block 要是街區的 id']),
        ...(c.instance === undefined || (isText(c.instance) && state.maps.instances[c.instance]) ? [] : [`沒有 ${String(c.instance)} 這份地圖`]),
      ],
      apply(state, c) {
        const w = worldOf(state)
        if (c.instance !== undefined) w.instances[c.block] = c.instance
        if (!w.visited.includes(c.block)) w.visited.push(c.block)
        state.ext[EXT] = w
      },
    })
    k.changes.register<Change & { n: number }>({
      op: 'world.steps', owner: OWNER,
      validate: (state, c) => (isSafeInt(c.n) && c.n >= 1 && isSafeInt(worldOf(state).steps + c.n) ? [] : ['n 要是 1 以上的整數']),
      apply(state, c) {
        const w = worldOf(state)
        w.steps += c.n
        state.ext[EXT] = w
      },
    })

    k.effects.register<MoveEffect>({
      kind: 'move', owner: OWNER,
      guide: { name: '前往', fields: { block: '街區的 id（必填）', at: '版面上的標記 id（選填）' } },
      // AI 與玩家要的「前往」把街區寫成名字（請求的 <places> 有 id，模型偶爾還是寫名字）：和唯一一塊街區的名字完全相同才換成 id，其餘原樣交給驗證（0ec；names.ts、dev/adr/0103）
      normalize: (raw, ctx) => normalizeMove(k, raw, ctx),
      validate(raw, ctx: EffectCtx) {
        if (!isText(raw.block)) return ['block 要是街區的 id']
        const b = ctx.content.get<BlockEntry>(BLOCK_KIND, raw.block)
        if (!b) return [`沒有 ${raw.block} 這塊街區`]
        if (raw.net !== undefined && typeof raw.net !== 'boolean') return ['net 要是 true 或 false（走進網內的街區；只有潛入的去處寫）']
        // AI 與玩家要的（來源不是 builtin），照遊戲當下的狀態驗（只驗格式時沒有）
        const live = ctx.source !== 'builtin' && !ctx.formatOnly ? ctx.state : undefined
        // 要「前往」現在站的地方（這一塊沒寫 at，或 at 就是現在站著的那一間；0fp）：不是移動，驗證放行、夾值那一步拿掉（0ec：已經在鯨落裡說「我前往鯨落」，不寫成沒去成）。
        // at 是同一塊街區裡的另一間店（0fp：進店）照樣是移動，下面幾條照問
        if (live && live.location.block === b.id && (raw.at === undefined || raw.at === live.location.facility)) return []
        // 網內的區的街區（0cr；dev/adr/0092）：只有內建的來源、又寫了 net: true 的 move 放得進去（潛入的去處 dive.go）；
        // AI 生成與玩家要求的 move、沒寫 net 的內建移動（開車、計程車、事件）都走不進內海
        if (isNetDistrict(ctx.content.get<DistrictEntry>(DISTRICT_KIND, b.district)) && !(ctx.source === 'builtin' && raw.net === true)) return [`${b.name}在內海裡，要從潛入的去處進去`]
        // 這塊街區自己的進入條件（0ds；掛點 world.enter_block：例，鯨落只有自己的甲板進得去）：潛入的去處寫了 net: true 也一樣要驗
        const enterWhy = ctx.state ? enterRuleReason(k, ctx.state, b.id, live && ctx.source !== 'builtin' ? ctx.source : undefined) : null
        if (enterWhy) return [bareReason(enterWhy)]
        if (live) {
          // AI 與玩家要的「前往」和自己走過去同一套規矩（0ec；請求的 <places> 給了 id、前往真的會動之後，這兩條才真的走得到）：
          // 封住的橋不能繞過付錢過、硬闖；進行中的活動不放行世界的移動（車上、副本、潛入時身體躺在接入點……）就不能走
          const closed = exitClosed(k, live, b.id)
          if (closed) return [bareReason(closed.reason)]
          const busy = k.activity.blockOf(live, ARRIVE_DOING)
          if (busy) return [bareReason(busy)]
        }
        if (raw.at === undefined) return []
        if (!isText(raw.at)) return ['at 要是標記的 id']
        const sheet = sheetOfBlock(ctx, b)?.sheet
        if (!sheet || !markerOf(sheet, raw.at)) return [`${raw.block} 的版面上沒有 ${raw.at} 這個標記`]
        // 進一間現在沒開的店（0fp）：AI 與玩家要的擋下（原因寫營業時間；在這一間打工的人照樣進得去，和打烊請出去同一條）。內建的照寫的做
        const fac = facilitiesOf(b)[raw.at]
        const shut = live && fac && !worksHere(k, live, b, raw.at, fac) ? shutReason(k, live, b.id, raw.at) : null
        if (shut) return [bareReason(shut)]
        if (live && fac && !facilityOpen(k, live, fac) && !worksHere(k, live, b, raw.at, fac)) return [bareReason(`${fac.name}${closedReason(hoursText(facilityHours(k, fac), k.timeRules))}`)]
        return []
      },
      // AI 與玩家要「前往」現在站的地方（這一塊沒寫 at，或 at 是現在站著的那一間）：整筆拿掉，不改位置、不寫一行（0ec、0fp）。內建的照寫的做（事件可能就是要把人帶回入口）
      clamp: (e, ctx) => (ctx.level !== 'builtin' && ctx.state.location.block === e.block && (e.at === undefined || e.at === ctx.state.location.facility) ? { effect: null } : { effect: e }),
      toChanges: (e, ctx) => planArrive(k, ctx.state, e.block, e.at).changes,
      // at 是一間店或設施時寫到店名（0fp：「前往：市場的商行的門面」；正文照這一行寫進了店），其餘寫街區名
      describe: (e, ctx) => {
        const b = blockEntry(ctx, e.block)
        const f = b && e.at !== undefined ? facilitiesOf(b)[e.at] : undefined
        return `前往：${b?.name ?? e.block}${f && isText(f.name) ? `的${f.name}` : ''}`
      },
    })

    k.conditions.register<Condition & { districts?: string[]; district?: string }>({
      kind: 'in_district', owner: OWNER,
      validate: (raw) => listProblem(raw, 'districts', 'district'),
      test: (c, { state }) => !!state.location.district && (listOf(c, 'districts', 'district') ?? []).includes(state.location.district),
    })
    k.conditions.register<Condition & { blocks?: string[]; block?: string }>({
      kind: 'in_block', owner: OWNER,
      validate: (raw) => listProblem(raw, 'blocks', 'block'),
      test: (c, { state }) => !!state.location.block && (listOf(c, 'blocks', 'block') ?? []).includes(state.location.block),
    })
    // at_facility：站在哪一種設施上；open: true 是這個設施現在開著（open 的時段與星期，沒寫 open 的設施一直開）、open: false 是現在沒開（M4-followups-2 第 10 項：機構的營業時段）
    k.conditions.register<Condition & { types?: string[]; type?: string; open?: boolean }>({
      kind: 'at_facility', owner: OWNER,
      validate: (raw) => [
        ...(raw.types === undefined && raw.type === undefined ? [] : listProblem(raw, 'types', 'type')),
        ...(raw.open === undefined || typeof raw.open === 'boolean' ? [] : ['open 要是 true（現在開著）或 false（現在沒開）']),
      ],
      test(c, { state }: ConditionCtx) {
        const marker = state.location.facility
        if (!marker) return false
        const block = blockEntry(k, state.location.block)
        const f = block ? facilitiesOf(block)[marker] : undefined
        if (c.open !== undefined && !(f && facilityOpen(k, state, f) === c.open)) return false
        const want = listOf(c, 'types', 'type')
        if (!want) return true
        return !!f && want.includes(f.type)
      },
    })

    k.grid.onEnter(OWNER, onEnter)
    k.grid.usesOf(OWNER, hereUses)

    // 打烊請出去（D10；SITES 16.6）：排在導演前面（order -10），這一回合的事做完、事件開出來之前先請出去
    // 這一份是要回到快照的報告（rewind）時不請：狀態馬上要被換掉
    k.hooks.on('turn.end', OWNER, ({ state, report }) => (report.rewind ? undefined : closedOut(k, state)), -10)

    // 讀檔修復（0ft）：人在街區上卻不在任何格子地圖上（舊版委託做完留下的），站回那塊街區的入口。
    // 0ka：到過的街區，店單上的門補成看過（舊存檔）；放在前面，站回入口的那一筆（planArrive，也帶門）蓋在它後面
    k.hooks.on('save.loaded', OWNER, ({ state }) => [...doorRepairs(k, state), ...(repairStreetPosition(k, state) ?? [])])
    // 別的功能在同一次讀檔裡收掉了擋著的活動（站的要地、開著的事件不在這份內容裡了；v0.1.7 SD-3）：收完再看一次，人還不在任何地圖上就站回街上
    k.hooks.on('report.after', OWNER, ({ state, report }) => {
      const changes = report.action === 'save.repair' ? repairStreetPosition(k, state) : undefined
      if (!changes?.length) return
      return [{ kind: 'system', action: 'save.repair', location: clone(state.location), party: [], timeline: [], changes, outcome: { result: 'repaired', summary: '已經把你移到安全的地方。' } }]
    })
    // 路網上的遠近（0ct 併入的 0i1 ③）：給要「最近的」的功能（dive 的接入點清單）
    k.hooks.on('route.hops', OWNER, ({ from, to }) => routeHops(k, from, to))
  },

  ready(k) {
    const problems = worldProblems(k)
    if (problems.length) throw new ContentError(problems)
  },
}
