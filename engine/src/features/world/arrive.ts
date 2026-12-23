// L6 功能 world：到一塊街區。開（或沿用）那一塊的地圖實例、站到指定的標記、改 location。
// 同一塊街區的實例整局只有一份（記在 state.ext.world.instances），看過的格子留著；回到原來那一塊是同一份實例。

import type { Change, GameState, GridKernel, MapInstance, MarkerDef, ReportDraft, ReportTrigger, SheetDef } from '../../core'
import { ActionBlocked, SIGHT, Sheet, clone, closeMap, facilityRoomDef, instanceDef, openMap } from '../../core'
import type { BlockEntry, DistrictEntry } from './model'
import { DISTRICT_KIND, OWNER, ROOM_OWNER, blockEntry, facilitiesOf, facilityOpen, isNetDistrict, markerOf, sheetOfBlock, worldOf } from './model'
import { roomsOf } from './room'

type Kx = GridKernel

declare module '../../core' {
  interface HookMap {
    /**
     * 要走進一塊街區之前問：有沒有只限某種條件才進得去的規矩（例：這塊街區只有自己的甲板進得去；0ds）。回答的人回傳不能進的原因（完整的句子）；沒意見回傳 undefined。
     * world 的 arrive（所有「到一塊街區」的路）照問一次；第一個有原因的擋下。沒有人回答就當沒事。
     * by（0gx）：效果 move 問的時候帶，是這一筆前往的來源（ai、player；內建的事件與內容不帶）。「人在自己家裡時，AI 與玩家要的前往不放行」這一類只限 AI 與玩家的規矩看它。
     */
    'world.enter_block': [{ state: GameState; block: string; by?: 'ai' | 'player' }, string | void]
  }
}

const inNetDistrict = (k: Kx, district: string | undefined): boolean => !!district && isNetDistrict(k.content.get<DistrictEntry>(DISTRICT_KIND, district))

/**
 * 現在到不到得了這塊街區（0ds；dev/adr/0100）：到得了是 null，否則是完整的句子。所有不走效果 move 的「到」（出口、付錢過、硬闖、畫面與測試直接呼叫 arrive）都經過這裡：
 * - 網內的區的街區：只有人已經站在網內的區裡（網內的街區之間的出口），或呼叫的人明說是潛入的路（net，效果 move 寫 net: true 的那一條）才進得去；
 *   從現實的街直接「抵達」進不去（沒有潛入就沒有身體躺著、沒有甲板可以驗）。
 * - 問掛點 world.enter_block：潛入的功能回答網內的街區各自的條件（net_site 的 need：只有自己的甲板、要有甲板、訪客也行）。
 * 不問 net_site 的 when（那是列不列在清單裡的條件，不是進不進得去）。
 */
export function arriveReason(k: Kx, state: GameState, blockId: string, o: { net?: boolean } = {}): string | null {
  const block = blockEntry(k, blockId)
  if (!block) return null
  if (inNetDistrict(k, block.district) && !(o.net === true || inNetDistrict(k, state.location.district))) return `${block.name}在內海裡，要從潛入的去處進去。`
  return enterRuleReason(k, state, block.id)
}

/** 掛點 world.enter_block 的回答裡第一個不能進的原因；沒有是 null。效果 move 的檢查也走這裡（潛入的去處寫 net: true 之後，條件照樣要驗）。 */
export function enterRuleReason(k: Pick<Kx, 'hooks'>, state: GameState, blockId: string, by?: 'ai' | 'player'): string | null {
  const reasons = k.hooks.run('world.enter_block', { state, block: blockId, ...(by ? { by } : {}) }).map((h) => h.result).filter((r): r is string => typeof r === 'string' && r !== '')
  return reasons[0] ?? null
}

export interface ArrivePlan {
  block: BlockEntry
  marker: MarkerDef
  changes: Change[]
}

/** 站的位置：指定的標記；沒指定是版面上第一個入口（E），都沒有就是第一個標記。 */
function pickMarker(block: BlockEntry, sheet: SheetDef, at: string | undefined): MarkerDef {
  const cells = sheet.cells ?? []
  if (at !== undefined) {
    const m = markerOf(sheet, at)
    if (!m) throw new Error(`${block.name}（${block.id}）的版面上沒有 ${at} 這個標記。`)
    return m
  }
  const m = cells.find((c) => c.mark === 'E') ?? cells[0]
  if (!m) throw new Error(`${block.name}（${block.id}）的版面上沒有可以站的標記。`)
  return m
}

/** 站到這一格之後看得到的格子，併進原本看過的。 */
function revealed(sheet: Sheet, seen: string[], at: { x: number; y: number }): string[] {
  const rows = (seen.length === sheet.h ? seen : sheet.def.layout.map((row) => '0'.repeat([...row].length))).map((r) => [...r])
  for (const key of sheet.visibleFrom(at, sheet.def.dark ? SIGHT.dark : SIGHT.lit)) {
    const [x, y] = key.split(',').map(Number) as [number, number]
    if (rows[y]?.[x] !== undefined) rows[y]![x] = '1'
  }
  return rows.map((r) => r.join(''))
}

/**
 * 店單上每一間的門（0ka；dev/adr/0123）：到過的街區，店單（block.facilities：區域地圖「店與設施」、城市地圖右欄、worldView 都讀它）上每一間
 * 在版面上的那一格 F 都算看過。只標門那一格，旁邊的格子照視野與迷霧；出口、人、別的標記不受影響。
 * seen 的列數不對（還沒有、或壞的）時從整張沒看過算起。回傳新的陣列，不改傳進來的。
 */
export function withDoors(block: BlockEntry, def: SheetDef, seen: readonly string[]): string[] {
  const rows = (seen.length === def.layout.length ? [...seen] : def.layout.map((row) => '0'.repeat([...row].length))).map((r) => [...r])
  for (const marker of Object.keys(facilitiesOf(block))) {
    const m = markerOf(def, marker)
    if (m && rows[m.at[1]]?.[m.at[0]] !== undefined) rows[m.at[1]]![m.at[0]] = '1'
  }
  return rows.map((r) => r.join(''))
}

/**
 * 讀檔補門（0ka；舊存檔）：每一塊到過的街區（state.ext.world.instances 記著的實例），店單上的門有還沒看過的，補一筆 map.sheet。
 * 都看過了（改了之後的存檔）是空的，不產生修復的報告。實例或地圖查不到的那一塊略過。
 */
export function doorRepairs(k: Kx, state: GameState): Change[] {
  const out: Change[] = []
  for (const [blockId, mapId] of Object.entries(worldOf(state).instances)) {
    const block = blockEntry(k, blockId)
    const inst = state.maps.instances[mapId]
    const def = block ? sheetOfBlock(k, block)?.sheet : undefined
    if (!block || !inst || !def) continue
    const old = inst.sheets[def.id]?.seen ?? []
    const seen = withDoors(block, def, old)
    if (seen.join('\n') !== old.join('\n')) out.push({ op: 'map.sheet', map: mapId, sheet: def.id, seen })
  }
  return out
}

/** 這份實例在這一局的內容裡還查得到這一張圖嗎；查不到是 undefined。 */
function usable(k: Kx, instance: MapInstance | undefined, sheet: string): MapInstance | undefined {
  if (!instance) return undefined
  try {
    return instanceDef(k, instance).sheets.some((s) => s.id === sheet) ? instance : undefined
  } catch {
    return undefined
  }
}

/**
 * 到一塊街區要做的變更（純函式，不改狀態）：沒有實例就開一份（owner 是 world），有就沿用並把站的位置附近記成看過；
 * 接著 map.at、location、world.visit。state 是呼叫當下的狀態：一批效果裡好幾個 move 照順序套時，後面的看得到前面的結果。
 * 設施的小地圖（0r；dev/adr/0081 D13）：最前面先關掉所有店的實例；標記是有小地圖的 F 時，街區之後再開店的實例（直接放進店裡，不發 enter_facility）。
 */
export function planArrive(k: Kx, state: GameState, blockId: string, at?: string): ArrivePlan {
  const block = blockEntry(k, blockId)
  if (!block) throw new Error(`沒有 ${blockId} 這塊街區。`)
  const found = sheetOfBlock(k, block)
  if (!found) throw new Error(`${block.name}（${block.id}）用的地圖 ${block.map} 找不到。`)
  const { sheet: def } = found
  const marker = pickMarker(block, def, at)
  const known = worldOf(state).instances[block.id]
  // 記著的那一份實例指到這份內容裡沒有的地圖（換了包；S1-1）：當沒有，重開一份
  const existing = known ? usable(k, state.maps.instances[known], def.id) : undefined
  const changes: Change[] = roomsOf(state).flatMap((i) => closeMap(state, i.id))
  // 到過就知道這一塊有哪些店（區域地圖的店單去過才列）：店單上每一間的門都算看過（0ka；withDoors）
  if (existing) {
    const state0 = existing.sheets[def.id]
    const sheet = new Sheet(def, state0?.cells ?? {})
    if (!sheet.walkable(marker.at[0], marker.at[1])) throw new Error(`${block.id} 的 ${marker.id} 站不上去。`)
    changes.push(
      { op: 'map.sheet', map: existing.id, sheet: def.id, seen: withDoors(block, def, revealed(sheet, state0?.seen ?? [], { x: marker.at[0], y: marker.at[1] })) },
      { op: 'map.at', to: { map: existing.id, sheet: def.id, x: marker.at[0], y: marker.at[1] } },
      { op: 'world.visit', block: block.id },
    )
  } else {
    const opened = openMap(k, state, block.map, { owner: OWNER, sheet: def.id, at: marker.id, ext: { block: block.id } })
    const first = opened.changes.map((c) => (c.op === 'map.sheet' && c.map === opened.id && Array.isArray(c.seen) ? { ...c, seen: withDoors(block, def, c.seen as string[]) } : c))
    changes.push(...first, { op: 'world.visit', block: block.id, instance: opened.id })
  }
  const onFacility = marker.id in facilitiesOf(block)
  const fac = onFacility ? facilitiesOf(block)[marker.id] : undefined
  const room = fac ? facilityRoomDef(k, block.id, marker.id) : null
  if (fac && room) {
    // 這一批裡剛開了街區的實例：用 seq + 1 的狀態去開店的，兩份實例的 id 才會接著、不撞
    const base = existing ? state : { ...state, maps: { ...state.maps, seq: state.maps.seq + 1 } }
    changes.push(...openMap(k, base, room.builtin ? room.map : room.map.id, { owner: ROOM_OWNER, by: OWNER, ext: { room: { block: block.id, facility: marker.id, open: facilityOpen(k, state, fac) } } }).changes)
  }
  changes.push({ op: 'location', to: { district: block.district, block: block.id, ...(onFacility ? { facility: marker.id } : {}) } })
  return { block, marker, changes }
}

/**
 * 走進、走動一塊街區的觸發點（where 是 { district, block }；走進橋接區那一下另外帶 from＝上一塊街區的 id：事件靠它分「從哪一邊進來」，例如冠冕門只查從外面進去的人，0ff）：內海的公開區（block.net_zone；M7-engine-G BM5）換成
 * enter_floor { face: 'net', region, district, block }，街頭的 enter_block、enter_bridge、walk 都不發。
 */
export function blockTrigger(block: BlockEntry, point: string, from?: string): ReportTrigger {
  const where = { district: block.district, block: block.id, ...(from !== undefined && from !== block.id ? { from } : {}) }
  // 內海的前台（block.faction；0ct 後續）：多帶 faction（事件的 $faction 換成那一家）。不帶 fixed：前台是街區，不是固定子網，
  // 環礁四件（where.fixed）仍然只在子網裡抽；前台自己的是 nt_atoll_frontdesk（where { face: net, region: atoll }）
  const front = typeof block.net_zone === 'string' && typeof block.faction === 'string' ? { faction: block.faction } : {}
  return typeof block.net_zone === 'string' ? { point: 'enter_floor', where: { face: 'net', region: block.net_zone, ...front, ...where } } : { point, where }
}

/**
 * 把人帶到一塊街區（報告 world.arrive）：開或沿用地圖實例、站到 at 這個標記（沒寫是第一個入口）、改 location。
 * 帶 enter_block 或（橋接區）enter_bridge 的觸發點，where 是 { district, block }；橋接區的另外帶 from（動身前站的那一塊街區；同一塊或不在街區上時沒有）。
 * 有活動擋著時（副本、事件視窗……）提交會被活動的白名單擋下，這裡不另外問。
 */
export function arrive(k: Kx, state: GameState, blockId: string, at?: string): ReportDraft {
  const why = arriveReason(k, state, blockId)
  if (why) throw new ActionBlocked(why)
  const { block, changes } = planArrive(k, state, blockId, at)
  return {
    kind: 'action', action: 'world.arrive', location: clone(state.location), ...(state.pc ? { actor: state.pc } : {}), party: [], timeline: [], changes,
    outcome: { result: 'arrived', summary: `到了${block.name}。` },
    triggers: [block.kind === 'bridge' ? blockTrigger(block, 'enter_bridge', state.location.block) : blockTrigger(block, 'enter_block')],
  }
}
