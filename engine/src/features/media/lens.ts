// L6 功能 media 的鏡頭來源（MEDIA 2.2 節；ITEMS 第 6 節；dev/work/M5-media-cam.md，取代 M5-media-pov 的四種攝影機）：一件事結束時，在場的每一個鏡頭各記一則紀錄。
//   錄影義體    隊上每個 rec_grade 大於 0 的人。拍的人是主角：主角的 POV（self_pov）；是隊友：跟拍（follow）
//   攝影臂      戴著：隊上每個 arm_rec 大於 0 的人（飾品通用格的攝影臂，被動效果給 arm_rec）= 隨身鏡頭（worn，拍佩戴者）；
//               拆下來夾在定點（state.ext.media.cams 的 clamp）：在同一個地點才錄 = 固定機位（fixed），背包裡要真的有那一件
//   無人機      隊上每個 drone_rec 大於 0 的人帶著的錄影無人機（感測器的等級）：視角 drone（空拍）。戰鬥中被擊落的那一則標 cut_short
//   監視器      自己藏的針孔（cams 的 pinhole）：在同一個地點才錄，視角 cctv，品質上限 media_rule.pov.cctv_grade（1）；既有的監控畫面由事件給（record.pov，見 record.ts）
//   別人的 POV  只定義種類；取得的入口由事件給
// 戰鬥中收合、拆裝的攝影臂（battle.ts）以 LensAdjust 帶進來：收合的人沒有隨身鏡頭、這一場夾上的多一台固定機位、這一場收走的少一台。
// 這裡只有純函式，不改狀態。

import type { BattleState, GameState, ItemEntry, Kernel } from '../../core'
import { countItem } from '../../core'
import type { Cam, CamPlace, LensInfo } from './model'
import { ARM_REC_STAT, DRONE_REC_STAT, REC_STAT, isText, mediaRules, partyOf, readMedia } from './model'
import type { Pov } from './pov'
import { povText } from './pov'

export interface Lens {
  /** 鏡頭的鍵：implant:<角色>、drone:<角色>、arm:<角色>、clamp:<uid>、pinhole:<uid>（戰鬥中新夾的是 clamp:new:<n>） */
  id: string
  kind: 'implant' | 'drone' | 'arm' | 'clamp' | 'pinhole'
  label: string
  pov: Pov
  /** 持有的人（義體與無人機的主人、戴著攝影臂的人；夾在定點與針孔的是主角） */
  by: string
  grade: number
  /** 這個鏡頭能不能開直播（監視器與別人的義眼不能） */
  live: boolean
}

/** 戰鬥中攝影臂的收合與拆裝（battle.ts 記在單位身上，戰鬥結束時交給紀錄）。 */
export interface LensAdjust {
  /** 這一場收合了攝影臂的人（角色 id）：沒有隨身鏡頭 */
  folded?: string[]
  /** 這一場夾在這個地點的攝影臂（物品 id） */
  clamped?: string[]
  /** 這一場收走的夾著的攝影臂（架設的 uid） */
  unclamped?: string[]
}

export const ARM_MAX = 3

const statOf = (k: Kernel, state: GameState, actor: string, id: string): number => (k.stats.hasStat(id) && state.actors[actor] ? Math.max(0, Math.floor(k.stats.stat(state, actor, id))) : 0)
const nameOf = (state: GameState, id: string): string => state.actors[id]?.name ?? id

/** 現在站的地方（和架設時記下的比）。 */
export function placeNow(state: Pick<GameState, 'location'>): CamPlace {
  const l = state.location
  return { ...(isText(l.district) ? { district: l.district } : {}), ...(isText(l.block) ? { block: l.block } : {}), ...(isText(l.facility) ? { facility: l.facility } : {}) }
}
export const samePlace = (a: CamPlace, b: CamPlace): boolean => a.district === b.district && a.block === b.block && a.facility === b.facility

/** 一件鏡頭物品的種類與等級（物品寫 camera: arm｜pinhole；等級用物品的 grade，攝影臂最高 III）；不是這兩種是 null。 */
export function camItem(k: Kernel, item: string): { kind: 'arm' | 'pinhole'; grade: number; name: string } | null {
  const e = k.content.hasKind('item') ? k.content.get<ItemEntry & Record<string, unknown>>('item', item) : undefined
  if (!e) return null
  const kind = e.camera
  if (kind !== 'arm' && kind !== 'pinhole') return null
  const grade = Math.min(kind === 'arm' ? ARM_MAX : 5, Math.max(1, Math.floor(Number(e.grade) || 1)))
  return { kind, grade, name: typeof e.name === 'string' && e.name ? e.name : item }
}

/** 背包裡的攝影臂（物品寫 camera: arm）：每一種的數量與等級。 */
export function armStock(k: Kernel, state: GameState): Array<{ item: string; qty: number; grade: number; name: string }> {
  const out: Array<{ item: string; qty: number; grade: number; name: string }> = []
  for (const s of state.inventory) {
    const it = camItem(k, s.id)
    if (!it || it.kind !== 'arm') continue
    const hit = out.find((o) => o.item === s.id)
    if (hit) hit.qty += s.qty
    else out.push({ item: s.id, qty: s.qty, grade: it.grade, name: it.name })
  }
  return out
}

/** 隊上現在戴著攝影臂的人（arm_rec 大於 0）。 */
export const wearers = (k: Kernel, state: GameState): string[] => partyOf(state).filter((id) => statOf(k, state, id, ARM_REC_STAT) > 0)

/**
 * 一台架好的鏡頭（夾著的攝影臂、針孔）現在有沒有在錄：物品還在背包、在這個地點。回傳那個鏡頭，沒在錄是 null。
 * pinhole 與 clamp 一樣要背包裡真的有那一件（同一件東西架了幾台，背包裡就要有幾件）。
 */
function camLens(k: Kernel, state: GameState, cam: Cam, seen: Map<string, number>, spare: { arms: number }): Lens | null {
  const it = camItem(k, cam.item)
  if (!it || (cam.kind === 'clamp') !== (it.kind === 'arm')) return null
  const used = (seen.get(cam.item) ?? 0) + 1
  seen.set(cam.item, used)
  if (countItem(state.inventory, cam.item) < used) return null
  // 戴著的攝影臂佔一件：背包裡的攝影臂扣掉戴著的，剩下的才夾得住
  if (cam.kind === 'clamp') { if (spare.arms <= 0) return null; spare.arms -= 1 }
  const pc = state.pc
  if (!pc || !cam.place || !samePlace(cam.place, placeNow(state))) return null
  if (cam.kind === 'clamp') return { id: `clamp:${cam.uid}`, kind: 'clamp', label: `夾在這裡的${it.name}`, pov: { kind: 'fixed' }, by: pc, grade: it.grade, live: true }
  return { id: `pinhole:${cam.uid}`, kind: 'pinhole', label: it.name, pov: { kind: 'cctv' }, by: pc, grade: mediaRules(k).pov.cctv_grade, live: false }
}

/**
 * 現在在場的每一個鏡頭（錄影的開關與「不准錄」不在這裡看，由 record.ts 看）：義體、攝影臂、無人機、夾著的攝影臂與針孔，照這個順序。
 * 同一個人的義體、攝影臂與無人機各是一個鏡頭。
 */
export function lensesOf(k: Kernel, state: GameState, adj: LensAdjust = {}): Lens[] {
  const out: Lens[] = []
  const party = partyOf(state)
  for (const id of party) {
    const g = statOf(k, state, id, REC_STAT)
    if (g > 0) out.push({ id: `implant:${id}`, kind: 'implant', label: `${nameOf(state, id)}的錄影義體`, pov: id === state.pc ? { kind: 'self_pov', who: id } : { kind: 'follow' }, by: id, grade: Math.min(5, g), live: true })
  }
  for (const id of party) {
    const g = statOf(k, state, id, ARM_REC_STAT)
    if (g > 0 && !(adj.folded ?? []).includes(id)) out.push({ id: `arm:${id}`, kind: 'arm', label: `${nameOf(state, id)}的攝影臂`, pov: { kind: 'worn', who: id }, by: id, grade: Math.min(ARM_MAX, g), live: true })
  }
  for (const id of party) {
    const g = statOf(k, state, id, DRONE_REC_STAT)
    if (g > 0) out.push({ id: `drone:${id}`, kind: 'drone', label: `${nameOf(state, id)}的錄影無人機`, pov: { kind: 'drone' }, by: id, grade: Math.min(5, g), live: true })
  }
  const seen = new Map<string, number>()
  const spare = { arms: Math.max(0, armStock(k, state).reduce((n, a) => n + a.qty, 0) - wearers(k, state).length) }
  for (const cam of readMedia(state).cams) {
    if ((adj.unclamped ?? []).includes(cam.uid)) continue
    const l = camLens(k, state, cam, seen, spare)
    if (l) out.push(l)
  }
  const pc = state.pc
  if (pc) {
    ;(adj.clamped ?? []).forEach((item, i) => {
      const it = camItem(k, item)
      if (it) out.push({ id: `clamp:new:${i}`, kind: 'clamp', label: `夾在這裡的${it.name}`, pov: { kind: 'fixed' }, by: pc, grade: it.grade, live: true })
    })
  }
  return out
}

/** 戰鬥單位身上記的攝影臂動作（unit.ext.media；battle.ts 寫、這裡讀）。 */
export interface ArmUnitExt { folded?: true; clamp?: string[]; unclamp?: string[] }

/** 讀一個戰鬥單位的 ext.media（壞的形狀當沒有）。 */
export function armExtOf(u: { ext?: Record<string, unknown> }): ArmUnitExt {
  const raw = u.ext?.media
  if (typeof raw !== 'object' || raw === null) return {}
  const r = raw as Record<string, unknown>
  const list = (v: unknown): string[] => (Array.isArray(v) ? v.filter(isText) : [])
  return { ...(r.folded === true ? { folded: true as const } : {}), ...(list(r.clamp).length > 0 ? { clamp: list(r.clamp) } : {}), ...(list(r.unclamp).length > 0 ? { unclamp: list(r.unclamp) } : {}) }
}

/** 一場戰鬥結束時，每個我方單位在戰鬥中收合與拆裝的攝影臂（交給紀錄）。 */
export function adjustOf(battle: Pick<BattleState, 'units'>): LensAdjust | undefined {
  const folded: string[] = []
  const clamped: string[] = []
  const unclamped: string[] = []
  for (const u of Object.values(battle.units)) {
    if (u.side !== 'ally') continue
    const e = armExtOf(u)
    if (e.folded && u.actor) folded.push(u.actor)
    clamped.push(...(e.clamp ?? []))
    unclamped.push(...(e.unclamp ?? []))
  }
  return folded.length + clamped.length + unclamped.length > 0 ? { folded, clamped, unclamped } : undefined
}

/** 這場戰鬥裡被擊落的無人機的主人：鏡頭的鍵 drone:<角色>（一台自己放出去的無人機被擊落，操作者倒下之後也記著他是誰）。 */
export function downedDrones(battle: Pick<BattleState, 'overlays' | 'units'>): string[] {
  const out = new Set<string>()
  for (const o of battle.overlays) {
    if (!o.down || typeof o.ext?.drone !== 'number') continue
    const unit = battle.units[String(o.ext.operator ?? o.owner ?? '')]
    if (unit?.actor && unit.side === 'ally') out.add(`drone:${unit.actor}`)
  }
  return [...out]
}

/** 給畫面與掛點 media.cameras 的鏡頭清單：掛點只列能開直播的（監視器不能；MEDIA 第 6 節），畫面（all）全列、用 live 標出能不能開播。 */
export function lensInfos(k: Kernel, state: GameState, all = false): LensInfo[] {
  return lensesOf(k, state).filter((l) => all || l.live).map((l) => ({
    id: l.id, label: l.label, pov: { ...l.pov }, pov_text: povText(state, l.pov), by: l.by, grade: l.grade, first_person: l.pov.kind === 'self_pov' && l.pov.who === state.pc, live: l.live,
  }))
}

/** 這些鏡頭的預設選用：有第三人稱的鏡頭時用第一個第三人稱的，否則第一個。 */
export const defaultLens = <T extends { first_person: boolean }>(list: readonly T[]): T | undefined => list.find((l) => !l.first_person) ?? list[0]

