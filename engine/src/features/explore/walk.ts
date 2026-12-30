// L6 功能：探索的走路規則（SITES 12.5 節：監視器、被看到、走到守衛旁邊、巡邏、門鎖、警戒的原因）。
// 掛在 k.grid.onEnter（每走進一格）、passRule('door_locked')、stepRule（遭遇卡待選、守衛站的那一格）與 map.arrive；
// 開戰不在這裡：被看到或走到旁邊只跳遭遇卡（ext.contact）並停下，選了開戰才由 contact.ts 開（SITES 12.5 節「什麼時候開戰」）。
//
// 一段路好幾格時，掛點每一格各呼叫一次，而讀到的 state 都是這一段路開始之前的：所以這一段路累積的東西
// （警戒、巡邏的人走到哪、ext 的新值）記在 Walk 裡，每一格都回傳「到這一格為止」的完整值（後面的變更蓋過前面的）。
// 「被看到」的算法（SITES 12.5 節）：一步結束時有守衛和你在同一個區塊、中間沒有擋視線的東西、而且夠近（站崗 3、巡邏 2，黑暗再減 1；core/grid/sight.ts）；
// 每個守衛只算一次（ext.seen_by）；潛行或交涉過了改成警戒 +5、不跳卡。剛進圖也算一步（arrive）。

import type { Change, GameState, GridCtx, GridEffect, GridKernel, ReportDraft } from '../../core'
import { chebyshev, clone, gridHere, guardDark, guardSight, isHomeMapKind, isNetMapKind, isRideMapKind, meterOf, pointKey, sees } from '../../core'
import { alertLogOf, alertTail, clampGain, crossLine, withEntry } from './alert'
import type { Contact, Ext } from './ext'
import { CONTACT_PENDING, contactOf, extChange, extOf, hasKey, isControlled, isLooped, strList } from './ext'
import type { Unit } from './guards'
import { blockerAt, groupName, moverOf, unitsOn } from './guards'
import type { Mover, Pt } from './sight'
import { samePt, startMover, stepMover } from './sight'
import { cardLine, doorName, zoneName } from './words'

export const SURVEILLANCE_ALERT = 2
export const SPOTTED_ALERT = 5
export const REINFORCE_AT = 60

export const manhattan = (a: readonly [number, number], b: readonly [number, number]): number => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1])

export interface Walk {
  state: GameState
  map: string
  sheet: string
  ext: Ext
  movers: Record<string, Mover>
  /** 這一段路開始時的警戒 */
  base: number
  /** 這一段路累積加的警戒（夾值之後實際加上去的，還沒套用） */
  gained: number
  /** 上一格（這一段路的第一格是走之前站的那一格；換圖或不是走路是 null）：「退開」回到這裡 */
  prev: Pt | null
  /** 還沒寫進這一步的報告摘要的監視器那一句（連續走在同一區的，走完才寫一次） */
  camText: string | null
  /** 這一趟（這一段路）在現在這一區的監視器底下走了幾格、警戒加了多少：摘要那一句只算這一趟（0io；警戒原因記錄 alert_log 的合併不變） */
  camTrip: { steps: number; n: number } | null
}

export const alertKey = (map: string) => ({ kind: 'alert', key: map })

export function newWalk(k: GridKernel, ctx: GridCtx, prev: Pt | null = null): Walk {
  const movers: Record<string, Mover> = {}
  for (const [id, raw] of Object.entries(ctx.state.maps.instances[ctx.at.map]?.sheets[ctx.at.sheet]?.movers ?? {})) {
    const m = moverOf(raw)
    if (m) movers[id] = m
  }
  return { state: ctx.state, map: ctx.at.map, sheet: ctx.at.sheet, ext: clone(extOf(ctx.state, ctx.at.map)), movers, base: meterOf(k, ctx.state, 'alert', ctx.at.map), gained: 0, prev, camText: null, camTrip: null }
}

/** 這一張圖上放了人、還在的守衛成員（位置照這一段路累積的巡邏狀態）。 */
function liveUnits(ctx: GridCtx, w: Walk): Unit[] {
  return unitsOn(ctx.state, ctx.at.map, ctx.sheet, ctx.at.sheet, w.ext)
    .filter((u) => !u.gone)
    .map((u) => {
      const m = w.movers[u.marker.id]
      return m ? { ...u, mover: m, at: m.at } : u
    })
}

export type Mode = 'step' | 'arrival' | 'wait' | 'back'

/**
 * 一步（或剛到地圖、原地等一拍、退開那一步）的結算。
 * step／back：開門、監視器、巡邏的人走一格、再看有沒有被看到、有沒有人走到旁邊；wait：沒有移動，不算門與監視器，其餘照一般；
 * arrival：剛進圖，只看守衛看不看得到你、在不在你旁邊（不算監視器、不巡邏、不開門）。
 * 被看到或走到旁邊只跳遭遇卡（寫 ext.contact、停下）；潛行或交涉過了被看到只加警戒（每個守衛一次）。
 */
export function evaluate(k: GridKernel, ctx: GridCtx, w: Walk, mode: Mode): GridEffect | void {
  const me: Pt = [ctx.at.x, ctx.at.y]
  const { sheet } = ctx
  let extDirty = mode === 'back'
  let gainedNow = 0
  const movedNow: Record<string, Mover> = {}
  const cells: Record<string, { kind: string }> = {}
  const lines: string[] = []

  // 這一步的變更（每一種都是「到這一步為止的完整值」或加量，後面的蓋過前面的）；ext 一定放最後
  const flush = (): Change[] => [
    ...(Object.keys(cells).length ? [{ op: 'map.sheet', map: ctx.at.map, sheet: ctx.at.sheet, cells } as Change] : []),
    ...(Object.keys(movedNow).length ? [{ op: 'map.sheet', map: ctx.at.map, sheet: ctx.at.sheet, movers: clone(movedNow) } as Change] : []),
    ...(gainedNow ? [{ op: 'meter', ...alertKey(ctx.at.map), delta: gainedNow } as Change] : []),
    ...(extDirty ? [extChange(ctx.at.map, w.ext)] : []),
  ]
  /** 加警戒（夾在 0～100 之後實際加上去的量）；回傳實際量。 */
  const addAlert = (raise: number): number => {
    const before = w.base + w.gained
    const gain = clampGain(before, raise)
    gainedNow += gain
    w.gained += gain
    const cross = crossLine(before, before + gain)
    if (cross) lines.push(cross)
    return gain
  }
  const flushCam = (): void => {
    if (w.camText) lines.push(`${w.camText}。`)
    w.camText = null
    w.camTrip = null
  }
  const done = (): GridEffect | void => {
    const changes = flush()
    return changes.length || lines.length ? { ...(changes.length ? { changes } : {}), ...(lines.length ? { line: lines.join('') } : {}) } : undefined
  }

  let camera = false
  if (mode === 'step' || mode === 'back') {
    // 站上上鎖的門（鑰匙或接管讓它放行）：門改成開的
    if (sheet.kindAt(me[0], me[1]) === 'door_locked') cells[pointKey(me[0], me[1])] = { kind: 'door' }

    // 監視器：走進有 S 的區塊，而那一區沒被接管、也沒被迴圈（駭成迴圈，M7-netrun-ext），每走一格警戒 +2；寫一筆原因（同一區連續走的合成一筆）
    const zone = sheet.zoneAt(me[0], me[1])
    if (zone !== undefined && !isControlled(w.ext, ctx.at.sheet, zone) && !isLooped(w.ext, ctx.at.sheet, zone) && (sheet.def.cells ?? []).some((m) => m.mark === 'S' && sheet.zoneAt(m.at[0], m.at[1]) === zone)) {
      camera = true
      const gain = addAlert(SURVEILLANCE_ALERT)
      const log = alertLogOf(w.ext)
      const last = log[log.length - 1]
      // 只合併「一直待在這一區」的（0i8；0ew-8 的問）：中間離開過（cam_in 被清掉）再回來是新的一筆
      const camKey = `${ctx.at.sheet}:${zone}`
      const merge = last && last.why === 'camera' && last.sheet === ctx.at.sheet && last.zone === zone && w.ext.cam_in === camKey
      const steps = merge ? (last.steps ?? 1) + 1 : 1
      const n = merge ? last.n + gain : gain
      const text = `在${zoneName(sheet, zone)}的監視器底下走了 ${steps} 格${alertTail(n)}`
      // 摘要那一句只算這一趟：記錄裡的合併（上面的 steps、n）可能接著上一趟，摘要不接
      const trip = { steps: (w.camTrip?.steps ?? 0) + 1, n: (w.camTrip?.n ?? 0) + gain }
      w.camTrip = trip
      const entry = { why: 'camera' as const, n, text, sheet: ctx.at.sheet, zone, steps }
      w.ext = { ...w.ext, cam_in: camKey, alert_log: merge ? [...log.slice(0, -1), entry] : [...log, entry] }
      extDirty = true
      w.camText = `在${zoneName(sheet, zone)}的監視器底下走了 ${trip.steps} 格${alertTail(trip.n)}`
    } else if (w.ext.cam_in !== undefined) {
      // 走出了監視器的區：下一次再走進來是新的一筆
      const { cam_in: _gone, ...rest } = w.ext
      w.ext = rest as typeof w.ext
      extDirty = true
    }
  }
  if (!camera) flushCam()

  // 巡邏：每走一格（或等一拍），有路線的守衛往下一個區塊走一格
  const units = liveUnits(ctx, w)
  if (mode !== 'arrival') {
    for (const u of units) {
      if (!u.patrol) continue
      const next = stepMover(sheet, u.patrol, w.movers[u.marker.id] ?? startMover(sheet, u.marker.at, u.patrol))
      w.movers[u.marker.id] = next
      movedNow[u.marker.id] = next
      u.at = next.at
      u.mover = next
    }
  }

  // 黑暗：這一張圖視野比平常短、而且隊上沒有光（守衛的視線再減 1）；沒有守衛時不必問
  const dark = units.length > 0 && guardDark(k, ctx)
  const rangeOf = (u: Unit): number => guardSight(k.content, { patrol: !!u.patrol, dark })
  const seesYou = (u: Unit): boolean => sees(sheet, u.at, me, rangeOf(u))

  // 潛行繞過成功的組：走到一格不在任何成員的視線裡、而且和每個成員的 Chebyshev 距離都大於 1（斜角也算旁邊）才拿掉
  const slipped = strList(w.ext.slipped)
  if (slipped.length) {
    const keep = slipped.filter((id) => units.some((u) => u.group.id === id && (seesYou(u) || chebyshev(u.at, me) <= 1)))
    if (keep.length !== slipped.length) {
      w.ext = { ...w.ext, slipped: keep }
      extDirty = true
    }
  }
  const slippedNow = strList(w.ext.slipped)
  const active = units.filter((u) => !slippedNow.includes(u.group.id))

  const noticed = (u: Unit): boolean => strList(w.ext.seen_by).includes(u.marker.id)
  const markNoticed = (u: Unit): void => {
    w.ext = { ...w.ext, seen_by: [...strList(w.ext.seen_by), u.marker.id] }
    extDirty = true
  }
  const stealth = w.ext.stealth === true
  const cover = w.ext.cover === 'talk' ? 'talk' : 'stealth'

  /** 跳遭遇卡：寫 ext.contact、停下，日誌寫標題、怎麼發現的、誰佔先機。 */
  const card = (u: Unit, how: Contact['how'], seen = false): GridEffect => {
    flushCam()
    const prev = w.prev
    const back = how === 'near' && mode === 'step' && prev && !samePt(prev, me) && manhattan(prev, u.at) > 1 ? prev : null
    const contact: Contact = { group: u.group.id, by: u.marker.id, how, at: [u.at[0], u.at[1]], ...(back ? { back: [back[0], back[1]] as [number, number] } : {}), ...(seen ? { seen: true as const } : {}) }
    w.ext = { ...w.ext, contact }
    extDirty = true
    lines.push(cardLine(how, false, groupName(u.group, u.marker), zoneName(sheet, sheet.zoneAt(u.at[0], u.at[1])), w.ext.edge))
    return { changes: flush(), stop: true, line: lines.join('') }
  }

  // 代勞：出發就站在守衛旁邊，進圖那一步跳「要先動手嗎」
  // 潛行或交涉已經過了（stealth）就不用硬開打：落到下面「走到旁邊：要先動手嗎」那張有「繞過去」的卡（0in：交涉成功後只剩「先動手」一個選項）
  if (mode === 'arrival' && w.ext.direct === true && !stealth) {
    const near = active.find((u) => manhattan(u.at, me) <= 1)
    if (near) return card(near, 'direct')
  }

  if (stealth) {
    // 走到旁邊：要先動手嗎（繞過去的守衛不再問）
    const waved = strList(w.ext.waved)
    const near = active.find((u) => manhattan(u.at, me) <= 1 && !waved.includes(u.marker.id))
    // 潛行或交涉過了：看到你的守衛每人警戒 +5 一次、不跳卡，日誌一行
    // 這一步要跳「要先動手嗎」的那一個守衛先不算（0ll-D）：「擺擺手讓你過去」與警戒 +5 等玩家選「繞過去」才寫，選「先動手」就不會有前後矛盾的紀錄
    let seenByNear = false
    for (const u of active) {
      if (!seesYou(u) || noticed(u)) continue
      if (u === near) { seenByNear = true; continue }
      markNoticed(u)
      const gain = addAlert(SPOTTED_ALERT)
      const who = groupName(u.group, u.marker)
      const text = `${who}${cover === 'talk' ? '擺擺手讓你過去' : '看了你一眼，你低頭走過去'}${alertTail(gain)}`
      w.ext = withEntry(w.ext, { why: 'seen', n: gain, text })
      lines.push(`${text}。`)
    }
    if (near) return card(near, 'ask', seenByNear)
    return done()
  }

  // 強攻（或潛行、交涉沒過）：看得到你（每個守衛一次）是被發現了；沒看到而走到旁邊是摸到他們旁邊
  const seen = active.find((u) => seesYou(u) && !noticed(u))
  if (seen) {
    markNoticed(seen)
    return card(seen, 'seen')
  }
  const near = active.find((u) => manhattan(u.at, me) <= 1)
  if (near) return card(near, 'near')
  return done()
}

/**
 * 剛進圖也算一步：進圖的人（開地圖的功能）在 enterMap 之後問這個，入口那一格被守衛看到（潛行時是警戒 +5）或就在守衛旁邊（代勞）時回傳一份報告
 * （強攻是遭遇卡，不會直接開打），沒事回傳 null。core 的 openMap 不呼叫掛點，所以要開地圖的人自己呼叫並提交。
 */
export function arrive(k: GridKernel, state: GameState): ReportDraft | null {
  const here = gridHere(k, state)
  if (!here || isNetMapKind(here.map.kind) || isHomeMapKind(here.map.kind) || isRideMapKind(here.map.kind)) return null
  if (contactOf(extOf(state, here.at.map))) return null
  const effect = evaluate(k, here, newWalk(k, here), 'arrival')
  if (!effect?.changes?.length) return null
  const carded = effect.stop === true
  return {
    kind: 'action', action: 'grid.arrive', location: clone(state.location), ...(state.pc ? { actor: state.pc } : {}), party: [], timeline: [],
    changes: effect.changes, outcome: { result: carded ? 'contact' : 'seen', summary: effect.line ?? '' },
  }
}

/** 這一步結算要用的 GridCtx：現在這一張圖、站在 at（退開那一格）。 */
export function ctxAt(here: GridCtx, at: Pt): GridCtx {
  return { ...here, at: { ...here.at, x: at[0], y: at[1] }, step: 1, last: true }
}

/** 安裝走路的規則。每個 kernel 一份狀態（這一段路的累積）。 */
export function installWalk(k: GridKernel, owner: string): void {
  let walk: Walk | null = null

  k.grid.onEnter(owner, (ctx): GridEffect | void => {
    if (isNetMapKind(ctx.map.kind) || isHomeMapKind(ctx.map.kind) || isRideMapKind(ctx.map.kind)) return
    if (!ctx.state.maps.instances[ctx.at.map]) return
    if (ctx.step <= 1 || !walk || walk.state !== ctx.state || walk.map !== ctx.at.map || walk.sheet !== ctx.at.sheet) {
      // 這一段路第一格：上一格是走之前站的那一格（同一張圖）
      const from = ctx.state.maps.at
      walk = newWalk(k, ctx, ctx.step <= 1 && from && from.map === ctx.at.map && from.sheet === ctx.at.sheet ? [from.x, from.y] : null)
    }
    const effect = evaluate(k, ctx, walk, 'step')
    walk.prev = [ctx.at.x, ctx.at.y]
    // 這一段路到這一格為止：把還沒寫的監視器那一句補上（卡片那一步已經補過）
    // 路上被停下來的那一格（這一步的效果要停、接著開別的，或站上有掛點的標記）也是這一段路的最後一步，不能把監視器那一句留著不寫（0ik）
    const marker = ctx.sheet.markerAt(ctx.at.x, ctx.at.y)
    const stops = !!effect && (!!effect.stop || !!effect.followUps?.length || !!effect.launch?.length || !!effect.battle)
    const ends = ctx.last || stops || (!!marker && k.grid.markTriggers(marker.mark).length > 0)
    if (ends && walk.camText) {
      const text = `${walk.camText}。`
      walk.camText = null
      return effect ? { ...effect, line: `${effect.line ?? ''}${text}` } : { line: text }
    }
    return effect
  })

  // 走格規則：遭遇卡待選時任何一格都先決定要不要動手；守衛站的那一格走不進去，交涉後放行的除外（SITES 12.5 節「一次走好幾格」）
  k.grid.stepRule(owner, (ctx, x, y) => {
    if (isNetMapKind(ctx.map.kind) || isHomeMapKind(ctx.map.kind) || isRideMapKind(ctx.map.kind)) return null
    if (!ctx.state.maps.instances[ctx.at.map]) return null
    const ext = extOf(ctx.state, ctx.at.map)
    if (contactOf(ext)) return CONTACT_PENDING
    const u = blockerAt(ctx, ext, x, y)
    // 交涉過了、也擺擺手讓你過去的那一個：他站的那一格走得過去（唯一的通道被他擋著時不是死路；長局第二輪 B20）
    if (u && ext.stealth === true && ext.cover === 'talk' && strList(ext.waved).includes(u.marker.id)) return null
    return u ? `${groupName(u.group, u.marker)}擋在那裡。` : null
  })

  // 上鎖的門（%）：拿到憑證（K）或那一區被接管就放行（走過去時門改成開的）；否則擋下，原因只寫「<門>鎖著。」（開法在 doorView）
  k.grid.passRule('door_locked', owner, (ctx, x, y) => {
    if (isNetMapKind(ctx.map.kind) || isHomeMapKind(ctx.map.kind) || isRideMapKind(ctx.map.kind)) return '這裡不是現實的門。'
    const ext = extOf(ctx.state, ctx.at.map)
    if (hasKey(ext) || isControlled(ext, ctx.at.sheet, ctx.sheet.zoneAt(x, y))) return null
    return `${doorName(ctx.sheet, x, y)}鎖著。`
  })
}
