// L6 功能 world：設施的小地圖的進出（0r-2；SITES 16.6、17.3 節；dev/adr/0081 第二、五節）。
// 店的實例：owner 是 ROOM_OWNER，ext.room = { block, facility, open }（open 是開這份實例那一刻店開不開）。街區的實例照舊開著。
// 進店 world.enter、出店 world.leave、打烊請出去 world.closed_out 都是報告草稿（純函式，不改狀態）；走路的 onEnter 在 index.ts。

import type { Change, GameState, GridKernel, MapInstance, ReportDraft } from '../../core'
import { ActionBlocked, clone, closeMap, compareNatural, facilityRoomDef, gridHere, isRecord, openMap } from '../../core'
import type { BlockEntry, FacilityDef } from './model'
import { OWNER, ROOM_OWNER, blockEntry, closedReason, facilitiesOf, facilityHours, facilityOpen, hoursText, markerOf, sheetOfBlock, worldOf } from './model'

export const ENTER_USE = 'world.enter'
export const LEAVE_USE = 'world.leave'
export const CLOSED_OUT = 'world.closed_out'

declare module '../../core' {
  interface HookMap {
    /**
     * 要走進一間設施之前問：除了營業時間，還有沒有別的原因今天沒開（例：這一區在火拼，裡面的店全關了）。回答的人回傳完整的句子；沒意見回傳 undefined。
     * facility 是設施的標記。world 進門的每一條路（走到門口、站在門上「進去」、AI 與玩家要的前往）都問；沒有人回答就當沒事。
     */
    'world.enter_facility': [{ state: GameState; block: string; facility: string }, string | void]
    /** 有人說今天沒開之後才問：有沒有非讓他進去不可的理由（現在做得了的任務點在裡面）。有人回答 true 就照開；只解除 world.enter_facility 的原因，營業時間照舊。 */
    'world.enter_facility.allow': [{ state: GameState; block: string; facility: string }, boolean | void]
  }
}

/** 掛點 world.enter_facility 的回答裡第一個今天沒開的原因；沒有是 null。 */
export function shutReason(k: Pick<GridKernel, 'hooks'>, state: GameState, block: string, facility: string): string | null {
  const why = k.hooks.run('world.enter_facility', { state, block, facility }).map((h) => h.result).find((r): r is string => typeof r === 'string' && r !== '') ?? null
  return why !== null && k.hooks.run('world.enter_facility.allow', { state, block, facility }).some((h) => h.result === true) ? null : why
}

/** 這間店現在進不去的原因（完整的句子）：別的功能說今天沒開（區域狀態……）先講，其次是營業時間；進得去是 null。 */
export function doorReason(k: Pick<GridKernel, 'hooks' | 'content' | 'timeRules'>, state: GameState, block: string, facility: string, f: FacilityDef): string | null {
  return shutReason(k, state, block, facility) ?? (facilityOpen(k, state, f) ? null : closedReason(hoursText(facilityHours(k, f), k.timeRules)))
}

/** 現在開著的店的實例（owner 是 ROOM_OWNER），照 id 的數字排。 */
export function roomsOf(state: GameState): MapInstance[] {
  return Object.keys(state.maps.instances).sort(compareNatural).map((id) => state.maps.instances[id]!).filter((i) => i.owner === ROOM_OWNER)
}

/** 人現在站的那一份是店的實例就回它，否則 undefined。 */
export function currentRoom(state: GameState): MapInstance | undefined {
  const at = state.maps.at
  const inst = at ? state.maps.instances[at.map] : undefined
  return inst?.owner === ROOM_OWNER ? inst : undefined
}

/** 店的實例記的是哪一塊街區的哪一間（ext.room；寫壞的回 undefined）。 */
export function roomInfo(inst: MapInstance): { block: string; facility: string; open: boolean } | undefined {
  const r = isRecord(inst.ext) ? inst.ext.room : undefined
  if (!isRecord(r) || typeof r.block !== 'string' || typeof r.facility !== 'string') return undefined
  return { block: r.block, facility: r.facility, open: r.open === true }
}

/** 人現在站在街區的實例上、腳下那一格的標記 id（要是這一塊街區的設施）；不是的回 undefined。 */
function standingFacility(k: GridKernel, state: GameState, block: BlockEntry): string | undefined {
  const here = gridHere(k, state)
  if (!here || here.instance.owner !== OWNER) return undefined
  const marker = here.sheet.markerAt(here.at.x, here.at.y)
  return marker && marker.id in facilitiesOf(block) ? marker.id : undefined
}

/**
 * 進店（報告 world.enter）：先關掉所有店的實例，開那一間的小地圖、站到第一個 E、location 帶設施、發 enter_facility。
 * facility 是設施的標記：走路的 onEnter 傳它（那時草稿是照走之前的狀態做的，人還沒走到 F，不看腳下）；沒傳就看腳下。
 * 沒有小地圖、不在門上丟 ActionBlocked('這裡沒有可以進去的店。')；關著（營業時間，或 world.enter_facility 說今天沒開）丟 ActionBlocked(原因句)。
 */
export function enterFacility(k: GridKernel, state: GameState, facility?: string): ReportDraft {
  const block = blockEntry(k, state.location.block)
  const marker = block ? (facility ?? standingFacility(k, state, block)) : undefined
  const def = block && marker ? facilityRoomDef(k, block.id, marker) : null
  const f = block && marker ? facilitiesOf(block)[marker] : undefined
  if (!block || !marker || !def || !f) throw new ActionBlocked('這裡沒有可以進去的店。')
  const why = doorReason(k, state, block.id, marker, f)
  if (why) throw new ActionBlocked(why)
  const changes: Change[] = roomsOf(state).flatMap((i) => closeMap(state, i.id))
  changes.push(
    ...openMap(k, state, def.builtin ? def.map : def.map.id, { owner: ROOM_OWNER, by: OWNER, ext: { room: { block: block.id, facility: marker, open: true } } }).changes,
    { op: 'location', to: { district: block.district, block: block.id, facility: marker } },
  )
  return {
    kind: 'action', action: ENTER_USE, location: clone(state.location), ...(state.pc ? { actor: state.pc } : {}), party: [], timeline: [], changes,
    outcome: { result: 'entered', summary: `走進${f.name}。` },
    triggers: [{ point: 'enter_facility', where: { district: block.district, block: block.id, facility: f.type, marker } }],
  }
}

/** 店裡要回街上時的資料：店的名字、街區、街上那一格 F 的座標與街區實例。找不到（資料壞了）丟 ActionBlocked。 */
function streetDoor(k: GridKernel, state: GameState): { block: BlockEntry; f: FacilityDef; room: MapInstance; to: Change } {
  const room = currentRoom(state)
  if (!room) throw new ActionBlocked('你不在店裡。')
  const info = roomInfo(room)
  const block = blockEntry(k, info?.block)
  const f = block && info ? facilitiesOf(block)[info.facility] : undefined
  const found = block ? sheetOfBlock(k, block) : undefined
  const door = found && info ? markerOf(found.sheet, info.facility) : undefined
  const streetId = block ? worldOf(state).instances[block.id] : undefined
  if (!block || !f || !found || !door || !streetId || !state.maps.instances[streetId]) throw new ActionBlocked('找不到店外面的街。')
  return { block, f, room, to: { op: 'map.at', to: { map: streetId, sheet: found.sheet.id, x: door.at[0], y: door.at[1] } } }
}

/** 出店（報告 world.leave）：關掉小地圖、站回街上那一間的 F、location 不帶設施。不在店裡丟 ActionBlocked('你不在店裡。')。 */
export function leaveFacility(k: GridKernel, state: GameState): ReportDraft {
  const { block, f, room, to } = streetDoor(k, state)
  return {
    kind: 'action', action: LEAVE_USE, location: clone(state.location), ...(state.pc ? { actor: state.pc } : {}), party: [], timeline: [],
    changes: [...closeMap(state, room.id), to, { op: 'location', to: { district: block.district, block: block.id } }],
    outcome: { result: 'left', summary: `從${f.name}出來，回到街上。` },
  }
}

/**
 * 打烊請出去（報告 world.closed_out，kind system）：同 leaveFacility，但不關店的實例——同一回合的其他 turn.end 草稿（事件的 move……）
 * 是照還在店裡的狀態算的，裡面可能有關這份實例的變更，先關掉它們會不合法。舊實例在下次進店、出店或 planArrive 時清掉。
 */
export function closedOutDraft(k: GridKernel, state: GameState): ReportDraft {
  const { block, f, to } = streetDoor(k, state)
  return {
    kind: 'system', action: CLOSED_OUT, location: clone(state.location), ...(state.pc ? { actor: state.pc } : {}), party: [], timeline: [],
    changes: [to, { op: 'location', to: { district: block.district, block: block.id } }],
    outcome: { result: 'closed_out', summary: `${f.name}打烊了，你被請回街上。` },
  }
}
