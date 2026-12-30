// L6 功能：探索的「這一格能做的事」與撬鎖、破門（SITES 12.5 節；COMMISSION_MAPS 1.5 節）。
//
// 每一種只留下狀態與報告：做過的標記記成 used、拿到的憑證進 ext.keys、帶走的人進 ext.carry、接管的區進 ext.controlled；
// 報告 grid.use 的時間軸有一拍標籤 mark:<標記>（做成了才有；沒做成的是 mark_fail:<標記>）。不知道這件事對哪個委託有什麼意義。

import type { Change, CheckRoll, GameState, GridCtx, GridKernel, GridUse, MarkerDef, ReportDraft, TimelineBeat } from '../../core'
import { ActionBlocked, DEGREE_NAME, clone, closeMap, gridHere, isHomeMapKind, isNetMapKind, isRideMapKind, meterOf, pointKey, rollCheck } from '../../core'
import { alertTail, clampGain, crossLine, withEntry } from './alert'
import type { AlertLogEntry } from './alert'
import type { Ext } from './ext'
import { CONTACT_PENDING, contactOf, dcBase, extChange, extOf, hasKey, isControlled, isLooped, strList, zoneKey } from './ext'
import { safeLoot, safeOpened } from './safe'
import { SURVEILLANCE_ALERT } from './walk'
import { doorName } from './words'

export const OPEN_ALERT = { pick_fail: 5, break: 10, hack_fail: 5 }

interface UseSpec { mark: string; id: string; name: string }
const USES: UseSpec[] = [
  { mark: 'T', id: 'take', name: '拿取' },
  { mark: 'D', id: 'plug', name: '插上資料埠' },
  { mark: 'K', id: 'key', name: '拿走憑證' },
  { mark: 'C', id: 'seize', name: '接管控制區' },
  { mark: '$', id: 'open', name: '打開' },
  { mark: '&', id: 'carry', name: '帶走' },
  { mark: 'X', id: 'leave', name: '離開' },
]
const ATTR_OF: Record<string, string> = { mechanics: 'tech', athletics: 'body', interface: 'intellect', stealth: 'reflex' }

const usedAt = (state: GameState, at: { map: string; sheet: string }, x: number, y: number): boolean =>
  !!state.maps.instances[at.map]?.sheets[at.sheet]?.cells[pointKey(x, y)]?.used

/**
 * 這一個 T 能不能「拿取」（0la-A；DECISIONS 2026-12-19）：開地圖的人在 ext.take 寫了這一段要拿的東西（標記 id；字串或字串的清單），而且就是這一個。
 * 沒寫的地圖（委託這一段的目標不是 take：打倒守衛、走到、動手的檢定、場景）T 上不列「拿取」，免得以為每個目標點都能拿；動手的檢定只留目標的按鈕。
 */
export function takeable(ext: Ext, markerId: string): boolean {
  const want = typeof ext.take === 'string' ? [ext.take] : strList(ext.take)
  return want.includes(markerId)
}

/** 這個標記現在能做的事（畫面走到上面立刻列出來，按了才做）。T 只在 takeable 時列「拿取」。 */
export function usesAt(_k: GridKernel, ctx: GridCtx, marker: MarkerDef): GridUse[] {
  if (isNetMapKind(ctx.map.kind) || isHomeMapKind(ctx.map.kind) || isRideMapKind(ctx.map.kind)) return []
  const spec = USES.find((u) => u.mark === marker.mark)
  if (!spec) return []
  if (marker.mark === 'T' && !takeable(extOf(ctx.state, ctx.at.map), marker.id)) return []
  if (contactOf(extOf(ctx.state, ctx.at.map))) return [{ id: spec.id, name: spec.name, block: CONTACT_PENDING }]
  if (marker.mark === 'X') return [{ id: spec.id, name: spec.name, block: null }]
  const done = usedAt(ctx.state, ctx.at, marker.at[0], marker.at[1]) || (marker.mark === '$' && safeOpened(ctx.state, extOf(ctx.state, ctx.at.map), ctx.at, marker.id))
  return [{ id: spec.id, name: spec.name, block: done ? `${marker.name}已經做過了。` : null }]
}

export interface Rolled { roll: CheckRoll; skill: string; roller: string }

const NO_MASTER = '沒有人會快駭（要有「主控」）。'

/**
 * 隊上會快駭的那一位（M7-netrun-ext 第二節）：衍生數值 master_tier（abilities 定義，沒有人定義就當沒有）最高、而且 ≥ 1 的人，同分取隊伍順序前面的；沒有是 null。
 * 數值夾在 0～5、取整數，不是有限數當 0。不看甲板與快駭程式，戰鬥外不算 RAM；netrun 另外讀 ext.paths 的備援，這裡不讀（explore 不認得 netrun 的規則表）。
 */
export function masterOf(k: GridKernel, state: GameState): string | null {
  if (!k.stats.hasStat('master_tier')) return null
  let best: string | null = null
  let top = 0
  for (const id of state.party) {
    if (!state.actors[id]) continue
    const v = k.stats.stat(state, id, 'master_tier')
    const tier = Number.isFinite(v) ? Math.max(0, Math.min(5, Math.floor(v))) : 0
    if (tier > top) { best = id; top = tier }
  }
  return best
}

/** 擲一次檢定（誰擲：主角，或給的 roller）。骰面從存檔的亂數導出：同一個狀態同一個用途一定一樣，報告裡的 rng 變更讓下一次換一顆。 */
export function rollFor(k: GridKernel, state: GameState, skills: string[], dc: number, purpose: string, tags: string[], roller: string | null = state.pc): Rolled {
  if (!roller || !state.actors[roller]) throw new ActionBlocked('還沒有主角。')
  let best: Rolled | undefined
  for (const skill of skills) {
    const attr = ((k.content.get('skill', skill)?.attr as string | undefined) ?? ATTR_OF[skill] ?? 'tech') as never
    const roll = rollCheck(k.stats, state, { actor: roller, attr, skill, dc, purpose, tags })
    // 幾種基本功都行時取合計最高的（同分取排前面的）
    if (!best || roll.total > best.roll.total) best = { roll, skill, roller }
  }
  return best!
}

/**
 * 擲骰的那一拍。skill_name 是這次用的基本功名：基本功 0 級時核心的骰值沒有那一項（值是 0 的加值被濾掉），日誌的「擲骰：○○」會退回屬性名或只寫「+ 0」；名字隨拍帶著（0ih，和 commission.roll 同一個做法）。
 * 傳了 k 才有名字（查不到就不寫）。
 */
export const rollBeat = (r: Rolled, text: string, data: Record<string, unknown>, k?: GridKernel): TimelineBeat => ({
  layer: 'meat', actor: r.roller, tag: 'grid.roll', roll: r.roll, data: k ? { ...data, skill: r.skill, skill_name: k.stats.skillName(r.skill) } : data,
  text: `${text}：${DEGREE_NAME[r.roll.degree]}（骰 ${r.roll.natural}，合計 ${r.roll.total}，對 DC ${r.roll.dc}）`,
})
export const passed = (r: Rolled): boolean => r.roll.degree === 'critical' || r.roll.degree === 'success'
export const alertChange = (map: string, delta: number): Change => ({ op: 'meter', kind: 'alert', key: map, delta })
export const rngChange: Change = { op: 'rng', advance: 1 }

/** 接管控制面板（標記 C）的那一次擲骰：機械或介面（取合計高的）對 DC 基準（useAt 真的擲、doorView 算成功率都用它）。 */
export function seizeRoll(k: GridKernel, state: GameState, markerId: string): { r: Rolled; dc: number } {
  const here = gridHere(k, state)
  if (!here) throw new ActionBlocked('現在不在格子地圖上。')
  const map = here.at.map
  const dc = dcBase(extOf(state, map))
  return { r: rollFor(k, state, ['mechanics', 'interface'], dc, `explore/use/${map}/${markerId}`, ['explore', 'seize', 'crack']), dc }
}

/** 做這一格能做的事。不成立丟 ActionBlocked 或錯（原因寫成給玩家看的句子）。 */
export function useAt(k: GridKernel, state: GameState, id: string): ReportDraft {
  const spec = USES.find((u) => u.id === id)
  if (!spec) throw new Error(`這一格沒有「${id}」可以做。`)
  const here = gridHere(k, state)
  const marker = here?.sheet.markerAt(here.at.x, here.at.y)
  if (spec.mark === 'X') {
    if (!here || !marker || marker.mark !== 'X') throw new Error('這一格不是撤離點，不能離開。')
    return {
      kind: 'action', action: 'grid.leave', location: clone(state.location), party: [], timeline: [],
      changes: closeMap(state, here.instance.id),
      outcome: { result: 'left', summary: `你從${marker.name}離開。` },
    }
  }
  if (!here || !marker || marker.mark !== spec.mark) throw new Error(`這一格沒有「${spec.name}」可以做。`)
  // 這一段要拿的不是這一個（或這一段的目標不是拿東西；0la-A）：和 usesAt 一樣不列，硬要做丟同一句
  if (spec.mark === 'T' && !takeable(extOf(state, here.at.map), marker.id)) throw new Error(`這一格沒有「${spec.name}」可以做。`)
  if (contactOf(extOf(state, here.at.map))) throw new ActionBlocked(CONTACT_PENDING)
  if (usedAt(state, here.at, marker.at[0], marker.at[1]) || (spec.mark === '$' && safeOpened(state, extOf(state, here.at.map), here.at, marker.id))) throw new ActionBlocked(`${marker.name}已經做過了。`)

  const map = here.at.map
  const ext = clone(extOf(state, map)) as Ext
  const cell: Change = { op: 'map.sheet', map, sheet: here.at.sheet, cells: { [pointKey(marker.at[0], marker.at[1])]: { used: true } } }
  const timeline: TimelineBeat[] = []
  const changes: Change[] = []
  let ok = true
  let summary: string
  let next: Ext | null = null

  const dc = dcBase(ext)
  const purpose = `explore/use/${map}/${marker.id}`
  switch (spec.mark) {
    case 'T':
      // 目標物是這件委託要的「東西」，不進背包（報酬在結算時給）：寫明白，不然玩家以為沒拿到（0i8；batch5 N8）
      summary = `你在${marker.name}拿到了要拿的東西（目標物算在這件委託上，不進背包）。`
      break
    case 'D':
      summary = `你把自己插上了${marker.name}。`
      break
    case 'K':
      next = { ...ext, keys: [...strList(ext.keys), marker.id] }
      summary = `你從${marker.name}拿到了憑證。`
      break
    case '&':
      next = { ...ext, carry: [...strList(ext.carry), marker.id] }
      summary = `你把人從${marker.name}帶走。`
      break
    case 'C': {
      const r = seizeRoll(k, state, marker.id).r
      timeline.push(rollBeat(r, `接管${marker.name}`, { marker: marker.id, dc }, k))
      changes.push(rngChange)
      ok = passed(r)
      if (ok) {
        const control = (here.sheet.def.controls ?? []).find((c) => c.id === marker.id)
        const zones = control && Array.isArray(control.zones) ? control.zones : [here.sheet.zoneAt(marker.at[0], marker.at[1])].filter((z): z is string => z !== undefined)
        const have = strList(ext.controlled)
        next = { ...ext, controlled: [...have, ...zones.map((z) => zoneKey(here.at.sheet, z)).filter((z) => !have.includes(z))] }
      }
      summary = ok ? `你接管了${marker.name}，那幾區的監視器與門鎖都聽你的。` : `接管${marker.name}沒有成功。`
      break
    }
    default: {
      // $：打開（機械對 DC 基準 ＋ 2）
      const r = rollFor(k, state, ['mechanics'], dc + 2, purpose, ['explore', 'open', 'unlock'])
      timeline.push(rollBeat(r, `打開${marker.name}`, { marker: marker.id, dc: dc + 2 }, k))
      changes.push(rngChange)
      ok = passed(r)
      // 委託的地圖給一件同級的東西（safe.ts；v0.1.7 F2）；沒有放東西的照實寫，不讓人以為漏了「得到…」（r55）
      const got = ok ? safeLoot(k, state, ext, here.at, marker.id) : null
      if (got) changes.push(...got.changes)
      summary = !ok ? `${marker.name}沒打開。` : got?.name ? `你打開了${marker.name}，拿走了裡面的${got.name}。` : `你打開了${marker.name}，裡面沒有值得帶走的東西。`
    }
  }
  if (ok) {
    changes.push(cell)
    if (next) changes.push(extChange(map, next))
  }
  timeline.push({ layer: 'meat', ...(state.pc ? { actor: state.pc } : {}), text: summary, tag: ok ? `mark:${spec.mark}` : `mark_fail:${spec.mark}`, data: { marker: marker.id, at: [marker.at[0], marker.at[1]], use: spec.id, ok } })
  return {
    kind: 'action', action: 'grid.use', location: clone(state.location), ...(state.pc ? { actor: state.pc } : {}), party: [], timeline, changes,
    outcome: { result: ok ? 'done' : 'failed', summary },
  }
}

/**
 * 不能對這一格門動手（pick、break、hack）的原因，一條一句，照順序回第一條；可以是 null（M7-engine-followups 第二輪第 8 項；unlock 先問它）：
 * 方式不對、不在格子地圖上、那一格不是上鎖的門、遭遇卡待選、不在門旁邊（上下左右）、潛行或交涉的路上破門（只有強攻）、有憑證或那一區已經接管（門會直接放行）、駭開但隊上沒有人會主控。
 * 不擲骰、不寫存檔。
 */
export function unlockBlock(k: GridKernel, state: GameState, at: [number, number], how: 'pick' | 'break' | 'hack'): string | null {
  if (how !== 'pick' && how !== 'break' && how !== 'hack') return '只能撬鎖（pick）、破門（break）或駭開（hack）。'
  const here = gridHere(k, state)
  if (!here) return '現在不在格子地圖上。'
  if (!Array.isArray(at) || at.length !== 2 || !Number.isInteger(at[0]) || !Number.isInteger(at[1])) return '那一格不是上鎖的門。'
  const [x, y] = at
  if (here.sheet.kindAt(x, y) !== 'door_locked') return '那一格不是上鎖的門。'
  const ext = extOf(state, here.at.map)
  if (contactOf(ext)) return CONTACT_PENDING
  if (Math.abs(x - here.at.x) + Math.abs(y - here.at.y) !== 1) return '要站在上鎖的門旁邊才能動手。'
  if (how === 'break' && ext.stealth === true) return '潛行或交涉的路上不能破門（只有強攻才能）。'
  if (hasKey(ext) || isControlled(ext, here.at.sheet, here.sheet.zoneAt(x, y))) return '你有憑證、或這一區已經接管了，門會直接放行，不必動手。'
  if (how === 'hack' && !masterOf(k, state)) return NO_MASTER
  return null
}

/** 撬機械鎖的檢定帶的標籤（0km-W14；開鎖工具組的 +N 認它）。 */
export const MECH_LOCK_TAG = 'mech_lock'

/** 對一格門動手的那一次擲骰（unlock 真的擲、doorView 算成功率都用它：DC、加值、擲幾顆是同一個來源）。駭開要有人會主控。 */
export function doorRoll(k: GridKernel, state: GameState, at: [number, number], how: 'pick' | 'break' | 'hack'): { r: Rolled; dc: number } {
  const here = gridHere(k, state)
  if (!here) throw new ActionBlocked('現在不在格子地圖上。')
  const [x, y] = at
  const map = here.at.map
  const dc = dcBase(extOf(state, map))
  if (how === 'hack') {
    const hacker = masterOf(k, state)
    if (!hacker) throw new ActionBlocked(NO_MASTER)
    // 駭開（M7-netrun-ext 第二節）：隊上要有人會「主控」，那一位擲智識＋介面；不加追蹤度，被發現就是失敗，加警戒
    // 帶 crack 標籤：背包裡的破解器（電子鎖的介面 +N；tool_cracker 的被動效果認這個標籤）才加得上（0ih：以前沒帶，擲出來 1d20 ＋ 0）
    // unlock：破解鎖與密碼（特質「記得住密碼」認它，和內海過閘門的破解同一個標籤）
    return { r: rollFor(k, state, ['interface'], dc, `explore/unlock/${map}/${x},${y}/hack`, ['explore', 'hack', 'crack', 'unlock'], hacker), dc }
  }
  return { r: rollFor(k, state, [how === 'pick' ? 'mechanics' : 'athletics'], dc, `explore/unlock/${map}/${x},${y}/${how}`, ['explore', how, ...(how === 'pick' ? [MECH_LOCK_TAG] : [])]), dc }
}

/**
 * 對身邊一格上鎖的門動手（SITES 12.5 節「門鎖」）：
 * pick 撬鎖：機械對 DC 基準，失敗警戒 +5；break 破門：運動對 DC 基準，不論成敗警戒 +10；hack 駭開：要有人會主控，智識＋介面對 DC 基準，失敗警戒 +5。成功門改成開的。
 * at 是那一格門的座標，要在身邊（上下左右）。已經有憑證或那一區被接管的門不必動手。加的警戒寫一筆原因進 ext.alert_log（pick_fail、break、hack_fail）。
 */
export function unlock(k: GridKernel, state: GameState, at: [number, number], how: 'pick' | 'break' | 'hack'): ReportDraft {
  const block = unlockBlock(k, state, at, how)
  if (block) throw new ActionBlocked(block)
  const here = gridHere(k, state)!
  const [x, y] = at
  const map = here.at.map
  const ext = extOf(state, map)
  const pick = how === 'pick'
  const { r, dc } = doorRoll(k, state, at, how)
  const ok = passed(r)
  const raise = how === 'hack' ? (ok ? 0 : OPEN_ALERT.hack_fail) : pick ? (ok ? 0 : OPEN_ALERT.pick_fail) : OPEN_ALERT.break
  const changes: Change[] = [rngChange]
  // 變化寫實際加上去的量（警戒在 100 就是 0、不寫），不寫「想加的」：日誌寫（警戒 +0）、小標籤寫「+10」對不起來（0i7）
  const nowAlert = raise ? meterOf(k, state, 'alert', map) : 0
  const gainAlert = raise ? clampGain(nowAlert, raise) : 0
  if (gainAlert !== 0) changes.push(alertChange(map, gainAlert))
  if (ok) changes.push({ op: 'map.sheet', map, sheet: here.at.sheet, cells: { [pointKey(x, y)]: { kind: 'door' } } })
  const name = how === 'hack' ? '駭開' : pick ? '撬鎖' : '破門'
  let summary = `${name}${ok ? '成功，門開了' : '沒成功，門還鎖著'}。`
  if (raise) {
    const now = nowAlert
    const gain = gainAlert
    const door = doorName(here.sheet, x, y)
    const body = how === 'hack' ? '駭開沒成，被發現了' : pick ? '撬鎖沒成，鎖頭響了一聲' : ok ? `你一腳踹開${door}` : `你踹了${door}一腳，沒踹開`
    const text = `${body}${alertTail(gain)}`
    const entry: AlertLogEntry = { why: how === 'hack' ? 'hack_fail' : pick ? 'pick_fail' : 'break', n: gain, text }
    changes.push(extChange(map, withEntry(ext, entry)))
    summary = `${text}。${crossLine(now, now + gain)}`
  }
  return {
    kind: 'action', action: 'grid.unlock', location: clone(state.location), ...(state.pc ? { actor: state.pc } : {}), party: [],
    timeline: [rollBeat(r, name, { at: [x, y], how, dc, ok }, k), { layer: 'meat', actor: r.roller, text: summary, tag: ok ? 'unlock' : 'unlock_fail', data: { at: [x, y], how, alert: raise } }],
    changes, outcome: { result: ok ? 'unlocked' : 'failed', summary },
  }
}

// ---- 迴圈監視器（戰鬥外快駭；M7-netrun-ext 第二節）----

/**
 * 不能迴圈這支監視器（S 標記的 id）的原因，一條一句，照順序回第一條；可以是 null：
 * 不在格子地圖上、遭遇卡待選、這張圖沒有這支、沒有人會快駭、那一區已經接管或迴圈了、主角不在那一區。
 */
export function loopBlock(k: GridKernel, state: GameState, markerId: string): string | null {
  const here = gridHere(k, state)
  if (!here) return '現在不在格子地圖上。'
  if (contactOf(extOf(state, here.at.map))) return CONTACT_PENDING
  const cam = (here.sheet.def.cells ?? []).find((m) => m.mark === 'S' && m.id === markerId)
  if (!cam) return '這裡沒有這支監視器。'
  if (!masterOf(k, state)) return NO_MASTER
  const zone = here.sheet.zoneAt(cam.at[0], cam.at[1])
  const ext = extOf(state, here.at.map)
  if (isControlled(ext, here.at.sheet, zone) || isLooped(ext, here.at.sheet, zone)) return '這支監視器已經迴圈了。'
  if (here.sheet.zoneAt(here.at.x, here.at.y) !== zone) return `要站在「${cam.name}」拍得到的那一區。`
  return null
}

/** 一支監視器（S 標記）在這張圖上的樣子（cameras 用）。 */
export interface CameraView {
  /** 標記的 id（loopBlock、loopCamera 收的） */
  id: string
  name: string
  at: [number, number]
  /** 拍得到的那一區（zones 的字元）；沒畫區塊是 null */
  zone: string | null
  /** 那一區的名字（zone_names 有寫才有） */
  zoneName?: string
  /** 拍得到的每一格（這一張圖頁上屬於那一區的格子（牆不算）；沒畫區塊是 []；畫面畫黃色斜紋用，不自己判斷哪一格屬於哪一區；0h8） */
  cells: Array<[number, number]>
  /** 那一格看過沒（迷霧揭開了） */
  seen: boolean
  /** 那一區已經迴圈了 */
  looped: boolean
  /** 那一區已經接管了（控制節點） */
  controlled: boolean
  /** 現在迴圈不了的原因（loopBlock）；可以迴圈是 null */
  block: string | null
}

/** 一張圖頁上屬於某一區的格子（zones 的字元相同；牆不算，門、掩體都算）。 */
export function zoneCells(sheet: { w: number; h: number; zoneAt(x: number, y: number): string | undefined; kindAt(x: number, y: number): string }, zone: string): Array<[number, number]> {
  const out: Array<[number, number]> = []
  for (let y = 0; y < sheet.h; y++) for (let x = 0; x < sheet.w; x++) if (sheet.zoneAt(x, y) === zone && sheet.kindAt(x, y) !== 'wall') out.push([x, y])
  return out
}

/**
 * 這一張圖上的監視器清單（M7-engine-followups 第二輪第 9 項）：照標記在定義裡的順序，連沒看過的也列（seen 給介面決定要不要藏）。
 * 不在格子地圖上是空陣列。唯讀。
 */
export function cameras(k: GridKernel, state: GameState): CameraView[] {
  const here = gridHere(k, state)
  if (!here) return []
  const ext = extOf(state, here.at.map)
  const seenRows = here.sheetState.seen
  return (here.sheet.def.cells ?? []).filter((m) => m.mark === 'S' && typeof m.id === 'string').map((m) => {
    const [x, y] = m.at
    const zone = here.sheet.zoneAt(x, y) ?? null
    const zoneName = zone !== null ? here.sheet.def.zone_names?.[zone] : undefined
    return {
      id: m.id, name: m.name, at: [x, y] as [number, number], zone,
      ...(typeof zoneName === 'string' ? { zoneName } : {}),
      cells: zone === null ? [] : zoneCells(here.sheet, zone),
      seen: seenRows[y]?.[x] === '1',
      looped: zone !== null && isLooped(ext, here.at.sheet, zone),
      controlled: zone !== null && isControlled(ext, here.at.sheet, zone),
      block: loopBlock(k, state, m.id),
    }
  })
}

/**
 * 把這一區的監視器駭成迴圈：隊上主控最高的人擲智識＋介面對 DC 基準。成功：那一區記進 ext.looped，走進去不再加警戒；失敗：警戒 +2。
 * 不花網內的探索回合、不加追蹤度。介面直接呼叫這個函式（這一格能做的事不列它）。
 */
export function loopCamera(k: GridKernel, state: GameState, markerId: string): ReportDraft {
  const block = loopBlock(k, state, markerId)
  if (block) throw new ActionBlocked(block)
  const here = gridHere(k, state)!
  const cam = (here.sheet.def.cells ?? []).find((m) => m.mark === 'S' && m.id === markerId)!
  const zone = here.sheet.zoneAt(cam.at[0], cam.at[1])!
  const map = here.at.map
  const ext = extOf(state, map)
  const dc = dcBase(ext)
  const r = rollFor(k, state, ['interface'], dc, `explore/loop/${map}/${markerId}`, ['explore', 'hack'], masterOf(k, state)!)
  const ok = passed(r)
  const changes: Change[] = [rngChange]
  let summary = `你把${cam.name}駭成迴圈，這一區不會再拍到你。`
  if (ok) changes.push(extChange(map, { ...clone(ext), looped: [...strList(ext.looped), zoneKey(here.at.sheet, zone)] }))
  else {
    const now = meterOf(k, state, 'alert', map)
    const gain = clampGain(now, SURVEILLANCE_ALERT)
    const text = `駭${cam.name}沒有成功，被拍到了${alertTail(gain)}`
    if (gain !== 0) changes.push(alertChange(map, gain))
    changes.push(extChange(map, withEntry(ext, { why: 'loop_fail', n: gain, text })))
    summary = `${text}。${crossLine(now, now + gain)}`
  }
  return {
    kind: 'action', action: 'explore.loop', location: clone(state.location), actor: r.roller, party: [],
    timeline: [rollBeat(r, `迴圈${cam.name}`, { marker: markerId, dc, ok }, k), { layer: 'meat', actor: r.roller, text: summary, tag: ok ? 'loop' : 'loop_fail', data: { marker: markerId, zone, alert: ok ? 0 : SURVEILLANCE_ALERT } }],
    changes, outcome: { result: ok ? 'looped' : 'failed', summary },
  }
}
