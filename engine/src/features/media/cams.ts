// L6 功能 media 的夾著的攝影臂與針孔（ITEMS 第 6 節；MEDIA 2.2 節；dev/work/M5-media-cam.md 要做的 1）：夾上、換地方、放下。
//   攝影臂      戴著是隨身鏡頭（飾品通用格，被動效果 arm_rec；不在這裡管）。拆下來夾在定點是固定機位：記區、街區、設施，要在這個地點才錄。
//               第一次夾上不花時間；換地方（帶 uid 重夾）花一個時段（cam.clamp_minutes），戰鬥中不能換。品質上限＝攝影臂的等級（I 級 1）
//               戰鬥中收合與拆裝花 cam.arm_ap 點行動點：那是戰鬥的行動（battle.ts），不是這裡的報告（戰鬥中提交別的報告是被擋的）
//   針孔        自己藏的監視器：花 cam.pinhole_minutes 分鐘、戰鬥中不能藏；記區、街區、設施，在這個地點才錄；視角是監視器，品質上限 1，不能開直播
// 攝影臂與針孔都是背包裡的物品（物品寫 camera: arm｜pinhole，等級用物品的 grade）；架設的狀態記在 state.ext.media.cams（變更 media.cam）。
// 背包裡沒有那一件了、換了地方，那一台就不錄（lens.ts）。戴著的攝影臂佔一件、夾著的各佔一件：同一件東西不能同時戴著又夾著。

import type { GameState, Kernel, ReportDraft } from '../../core'
import { ActionBlocked, countItem } from '../../core'
import { draftOf } from './chain'
import { armStock, camItem, lensesOf, placeNow, samePlace, wearers } from './lens'
import type { Cam, CamKind, CamPlace } from './model'
import { CAM_ACTION, CAM_NAME, isText, mediaRules, readMedia } from './model'

export interface CamInput {
  /** 背包裡的攝影臂或針孔的物品 id */
  item: string
  /** 換地方：帶現有的那一台的 uid */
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
  const it = isText(o.item) ? camItem(k, o.item) : null
  if (!it) return none('那不是攝影臂或針孔攝影機。')
  const kind: CamKind = it.kind === 'arm' ? 'clamp' : 'pinhole'
  const m = readMedia(state)
  const old = o.uid !== undefined ? m.cams.find((c) => c.uid === o.uid) : undefined
  if (o.uid !== undefined && !old) return none('沒有這一台夾著或藏好的鏡頭。')
  if (old && old.item !== o.item) return none('換地方要用原來那一件。')
  if (old?.place && samePlace(old.place, placeNow(state))) return none(`${CAM_NAME[kind]}已經在這裡了。`)
  if (!old) {
    const claimed = m.cams.filter((c) => c.item === o.item).length
    if (countItem(state.inventory, o.item) <= claimed) return none(`背包裡沒有多的${it.name}了。`)
    if (kind === 'clamp') {
      const free = armStock(k, state).reduce((n, a) => n + a.qty, 0) - wearers(k, state).length - m.cams.filter((c) => c.kind === 'clamp').length
      if (free <= 0) return none('背包裡的攝影臂不是戴著，就是已經夾在別的地方了：先把戴著的拆下來。')
    }
  }
  const rules = mediaRules(k)
  const minutes = kind === 'pinhole' ? rules.cam.pinhole_minutes : old ? rules.cam.clamp_minutes : 0
  return { block: null, kind, minutes }
}

/** 夾上、藏下、或換地方（帶 uid）：回傳報告草稿 media.cam；不成立丟 ActionBlocked。 */
export function setCamera(k: Kernel, state: GameState, o: CamInput): ReportDraft {
  const plan = camBlock(k, state, o)
  if (plan.block !== null || !plan.kind) throw new ActionBlocked(plan.block ?? '現在夾不了攝影臂、藏不了針孔。')
  const place: CamPlace = placeNow(state)
  const set: Cam & { uid?: string } = { uid: o.uid as string, item: o.item, kind: plan.kind, place }
  if (o.uid === undefined) delete (set as { uid?: string }).uid
  const text = plan.kind === 'clamp'
    ? `你把攝影臂拆下來，${o.uid !== undefined ? '換了個地方夾好' : '夾在這裡'}：這個地點的事它都錄得到。`
    : `你把針孔攝影機${o.uid !== undefined ? '換了個地方藏好' : '藏在這裡'}：這個地點的事它都錄得到。`
  const changes: ReportDraft['changes'] = [...(plan.minutes > 0 ? [{ op: 'time', minutes: plan.minutes } as const] : []), { op: 'media.cam', set }]
  return draftOf(state, CAM_ACTION, changes, plan.kind === 'clamp' ? 'cam_clamp' : 'cam_pinhole', text, { narration: { results: [text] } })
}

/** 放下夾著的攝影臂、收走針孔（放下就不錄）：回傳報告草稿 media.cam；不成立丟 ActionBlocked。 */
export function dropCamera(k: Kernel, state: GameState, uid: string): ReportDraft {
  const act = k.activity.blockOf(state, `commit:${CAM_ACTION}`)
  if (act) throw new ActionBlocked(act)
  const cam = readMedia(state).cams.find((c) => c.uid === uid)
  if (!cam) throw new ActionBlocked('沒有這一台夾著或藏好的鏡頭。')
  const text = cam.kind === 'clamp' ? '你把夾著的攝影臂收了回來：它不再錄。' : '你把針孔攝影機收走了：它不再錄。'
  return draftOf(state, CAM_ACTION, [{ op: 'media.cam', drop: uid }], 'cam_drop', text, { narration: { results: [text] } })
}

export interface CamRow {
  uid: string
  item: string
  kind: CamKind
  name: string
  place: CamPlace | null
  /** 現在有沒有在錄（物品還在背包、人在那個地點） */
  recording: boolean
}

/** 夾著的攝影臂與藏好的針孔的清單（畫面用）。 */
export function camRows(k: Kernel, state: GameState): CamRow[] {
  const on = new Set(lensesOf(k, state).filter((l) => l.kind === 'clamp' || l.kind === 'pinhole').map((l) => l.id))
  return readMedia(state).cams.map((c) => ({
    uid: c.uid, item: c.item, kind: c.kind, name: camItem(k, c.item)?.name ?? CAM_NAME[c.kind], place: c.place ? { ...c.place } : null,
    recording: on.has(`${c.kind}:${c.uid}`),
  }))
}
