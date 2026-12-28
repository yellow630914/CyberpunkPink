// L6 功能 media 的夾著的攝影臂與針孔（ITEMS 第 6 節；MEDIA 2.2 節；dev/work/M5-media-cam.md 要做的 1；M6-fix-carry W91）：夾上、藏下、收回。
//   攝影臂      戴著是隨身鏡頭（飾品通用格，被動效果 arm_rec；不在這裡管）。拆下來夾在定點是固定機位：夾上的那一刻那一件離開背包（item −1），
//               記進狀態 placed：{ id, kind: 'arm', item, grade, at: { district, block, facility }, since }；要回到同一個地點才錄、才收得回（收回＝item +1、拿掉那一筆）。
//               夾上不花時間；品質上限＝攝影臂的等級（I 級 1）。戰鬥中收合與拆裝花 cam.arm_ap 點行動點：那是戰鬥的行動（battle.ts），不是這裡的報告
//   針孔        自己藏的監視器：花 cam.pinhole_minutes 分鐘、戰鬥中不能藏；針孔那件物品用掉（item −1），placed 記一筆（沒有 item）；在這個地點才錄，
//               視角是監視器，品質上限 1，不能開直播；回到同一個地點「拆掉」只是拿掉那一筆（物品不回來）
//   被發現      走進有 placed 的地點時，那一份報告帶觸發點 cam_found_chance（record.ts 的 foundTriggers）；不自己擲，事件用效果 cam_lost { id } 拿掉那一筆（攝影臂不回背包）
// 攝影臂與針孔都是背包裡的物品（物品寫 camera: arm｜pinhole，等級用物品的 grade）。戴著的攝影臂佔背包裡的一件：同一件東西不能同時戴著又夾著。
// 回到格子上：usesOf 在放著東西的那個地點列「收回攝影臂」「拆掉針孔」（不在那個地點就沒有）。

import type { Change, GameState, GridUse, Kernel, MarkerDef, ReportDraft, ReportTrigger } from '../../core'
import { ActionBlocked, countItem, isRecord } from '../../core'
import { draftOf } from './chain'
import { armStock, camItem, lensesOf, placeNow, samePlace, wearers } from './lens'
import type { CamKind, CamPlace, Placed } from './model'
import { CAM_ACTION, CAM_NAME, EXT, camKindOf, isText, mediaRules, peekMedia, readMedia } from './model'

export interface CamInput {
  /** 背包裡的攝影臂或針孔的物品 id */
  item: string
  /** 已經夾好的不能搬到別處（要回到那個地點收回來再夾）：帶了 uid 一律擋下（舊介面留著的欄位，W91） */
  uid?: string
}

export interface CamPlan {
  block: string | null
  kind: CamKind | null
  minutes: number
}

/** 這一台現在夾不夾得起來、藏不藏得下：每一條擋住的原因是完整的一句。 */
export function camBlock(k: Kernel, state: GameState, o: CamInput): CamPlan {
  const none = (block: string): CamPlan => ({ block, kind: null, minutes: 0 })
  const act = k.activity.blockOf(state, `commit:${CAM_ACTION}`)
  if (act) return none(act)
  if (!state.pc || !state.actors[state.pc]) return none('還沒有主角，沒有人可以夾攝影臂或藏針孔。')
  if (o.uid !== undefined) {
    return readMedia(state).placed.some((c) => c.id === o.uid) ? none('夾好的要回到那個地點收回來，才能再放到別處。') : none('沒有這一台夾著或藏好的鏡頭。')
  }
  const it = isText(o.item) ? camItem(k, o.item) : null
  if (!it) return none('那不是攝影臂或針孔攝影機。')
  const kind: CamKind = it.kind === 'arm' ? 'clamp' : 'pinhole'
  if (countItem(state.inventory, o.item) < 1) return none(`背包裡沒有多的${it.name}了。`)
  if (kind === 'clamp') {
    const free = armStock(k, state).reduce((n, a) => n + a.qty, 0) - wearers(k, state).length
    if (free <= 0) return none('背包裡的攝影臂都是戴著的：先把戴著的拆下來。')
  }
  const rules = mediaRules(k)
  return { block: null, kind, minutes: kind === 'pinhole' ? rules.cam.pinhole_minutes : 0 }
}

/** 夾上或藏下：那一件物品離開背包，記進 media 的 placed。回傳報告草稿 media.cam；不成立丟 ActionBlocked。 */
export function setCamera(k: Kernel, state: GameState, o: CamInput): ReportDraft {
  const plan = camBlock(k, state, o)
  if (plan.block !== null || !plan.kind) throw new ActionBlocked(plan.block ?? '現在夾不了攝影臂、藏不了針孔。')
  const it = camItem(k, o.item)!
  const at: CamPlace = placeNow(state)
  const text = plan.kind === 'clamp'
    ? '你把攝影臂拆下來，夾在這裡：這個地點的事它都錄得到。'
    : '你把針孔攝影機藏在這裡：這個地點的事它都錄得到。'
  const set = plan.kind === 'clamp' ? { kind: 'arm' as const, item: o.item, grade: it.grade, at } : { kind: 'pinhole' as const, grade: it.grade, at }
  const changes: ReportDraft['changes'] = [
    ...(plan.minutes > 0 ? [{ op: 'time', minutes: plan.minutes } as const] : []),
    { op: 'item', id: o.item, qty: -1 },
    { op: 'media.cam', set },
  ]
  return draftOf(state, CAM_ACTION, changes, plan.kind === 'clamp' ? 'cam_clamp' : 'cam_pinhole', text, { narration: { results: [text] } })
}

/** 這一台現在收不收得回來（收回攝影臂、拆掉針孔）：原因是完整的一句，可以收是 null。要回到放它的那個地點。 */
export function retrieveBlock(k: Kernel, state: GameState, id: string): string | null {
  const act = k.activity.blockOf(state, `commit:${CAM_ACTION}`)
  if (act) return act
  const p = readMedia(state).placed.find((c) => c.id === id)
  if (!p) return '沒有這一台夾著或藏好的鏡頭。'
  if (!samePlace(p.at, placeNow(state))) return p.kind === 'arm' ? '夾著的攝影臂在別的地方，要回到那裡才收得回來。' : '針孔藏在別的地方，要回到那裡才拆得掉。'
  return null
}

/** 收回夾著的攝影臂（回到背包）、拆掉針孔（拿掉那一筆，物品不回來）：回傳報告草稿 media.cam；不成立丟 ActionBlocked。 */
export function retrieveCamera(k: Kernel, state: GameState, id: string): ReportDraft {
  const block = retrieveBlock(k, state, id)
  if (block) throw new ActionBlocked(block)
  const p = readMedia(state).placed.find((c) => c.id === id)!
  const arm = p.kind === 'arm' && isText(p.item)
  const text = arm ? '你把夾著的攝影臂收了回來，放回背包：它不再錄。' : p.kind === 'arm' ? '你把夾著的攝影臂收走了：它不再錄。' : '你把針孔攝影機拆掉了：它不再錄。'
  const changes: ReportDraft['changes'] = [{ op: 'media.cam', drop: id }, ...(arm ? [{ op: 'item', id: p.item!, qty: 1 } as const] : [])]
  return draftOf(state, CAM_ACTION, changes, 'cam_drop', text, { narration: { results: [text] } })
}

/** 舊名：收回（W91 之前叫放下，不分地點）。 */
export const dropCamera = retrieveCamera

export interface CamRow {
  /** 留在現場那一筆的 id（舊介面叫 uid） */
  uid: string
  /** 攝影臂的物品 id；針孔沒有物品，是空字串 */
  item: string
  kind: CamKind
  name: string
  place: CamPlace | null
  /** 現在有沒有在錄（人在那個地點） */
  recording: boolean
  /** 在這個地點可以收回或拆掉嗎（原因是完整的一句；可以是 null） */
  retrieve: string | null
}

/** 夾著的攝影臂與藏好的針孔的清單（畫面用）。 */
export function camRows(k: Kernel, state: GameState): CamRow[] {
  const on = new Set(lensesOf(k, state).filter((l) => l.kind === 'clamp' || l.kind === 'pinhole').map((l) => l.id))
  return peekMedia(state).placed.map((c) => {
    const kind = camKindOf(c.kind)
    return {
      uid: c.id, item: c.item ?? '', kind, name: c.item ? (camItem(k, c.item)?.name ?? CAM_NAME[kind]) : CAM_NAME[kind], place: { ...c.at },
      recording: on.has(`${kind}:${c.id}`), retrieve: retrieveBlock(k, state, c.id),
    }
  })
}

// ---- 格子：回到放它的地點，列「收回攝影臂」「拆掉針孔」 ----

export const RETRIEVE_USE = 'media.arm_retrieve'
export const REMOVE_USE = 'media.pinhole_remove'

/** 站在放著東西的那個地點（三欄都一樣；放在設施裡的要站在那個設施上）才有這兩項；不在那個地點就沒有。 */
export function usesOfPlace(k: Kernel, state: GameState, marker: MarkerDef): GridUse[] {
  const here = placeNow(state)
  const out: GridUse[] = []
  for (const p of peekMedia(state).placed) {
    if (!samePlace(p.at, here)) continue
    if (p.at.facility !== undefined && marker.id !== p.at.facility) continue
    out.push(p.kind === 'arm' ? { id: `${RETRIEVE_USE}:${p.id}`, name: '收回攝影臂', block: retrieveBlock(k, state, p.id) } : { id: `${REMOVE_USE}:${p.id}`, name: '拆掉針孔', block: retrieveBlock(k, state, p.id) })
  }
  return out
}

/** 留在現場的東西（給事件的 cam_lost 與觸發點用）。 */
export const placedHere = (state: GameState): Placed[] => readMedia(state).placed.filter((p) => samePlace(p.at, placeNow(state)))

// ---- 走進放著東西的地點：觸發點 cam_found_chance（範圍 street；不自己擲被發現，交給事件） ----

export const FOUND_POINT = 'cam_found_chance'

/** 這份報告把人換到哪個地點（最後一個 location 變更）；沒有換地點、或換了還是同一個地點是 null。 */
function arrivalOf(state: Pick<GameState, 'location'>, draft: Pick<ReportDraft, 'changes'>): CamPlace | null {
  let to: unknown
  for (const c of draft.changes) if (c.op === 'location') to = (c as Change & { to?: unknown }).to
  if (!isRecord(to)) return null
  const dest = placeNow({ location: to })
  return samePlace(dest, placeNow(state)) ? null : dest
}

/** 這份報告把人帶進一個放著攝影臂或針孔的地點：每一台一個觸發點，where 帶 district、block、facility（有的才帶）與那一筆的 placed id。 */
export function foundTriggers(state: GameState, draft: Pick<ReportDraft, 'changes'>): ReportTrigger[] {
  const dest = arrivalOf(state, draft)
  if (!dest) return []
  return readMedia(state).placed.filter((p) => samePlace(p.at, dest)).map((p): ReportTrigger => ({ point: FOUND_POINT, where: { ...p.at, placed: p.id } }))
}

// ---- 舊存檔：夾著的資料在 cams 裡（讀檔時搬進 placed，物品若還在背包照舊扣一件） ----

/** 讀檔：state.ext.media 還有舊的 cams（沒有 placed）時，寫回 placed 並把還在背包裡的物品各扣一件（攝影臂只扣不是戴著的那幾件；針孔用掉）。 */
export function migrateCams(k: Kernel, state: GameState): Change[] | undefined {
  const raw = state.ext?.[EXT]
  if (!isRecord(raw) || raw.placed !== undefined || !Array.isArray(raw.cams)) return undefined
  const m = readMedia(state)
  const taken = new Map<string, number>()
  let spareArms = armStock(k, state).reduce((n, a) => n + a.qty, 0) - wearers(k, state).length
  const items: Change[] = []
  const placed: Placed[] = m.placed.map((p) => {
    const name = isText(p.item) ? p.item : undefined
    const legacy = (raw.cams as unknown[]).find((c) => isRecord(c) && c.uid === p.id) as Record<string, unknown> | undefined
    const itemId = p.kind === 'arm' ? name : isText(legacy?.item) ? (legacy!.item as string) : undefined
    const it = itemId ? camItem(k, itemId) : null
    if (itemId && it) {
      const want = (taken.get(itemId) ?? 0) + 1
      const room = p.kind === 'arm' ? spareArms > 0 : true
      if (countItem(state.inventory, itemId) >= want && room) {
        taken.set(itemId, want)
        if (p.kind === 'arm') spareArms -= 1
        items.push({ op: 'item', id: itemId, qty: -1 })
      }
    }
    return { ...p, grade: it?.grade ?? p.grade }
  })
  return [...items, { op: 'ext', key: EXT, value: JSON.parse(JSON.stringify({ ...m, placed })) }]
}
