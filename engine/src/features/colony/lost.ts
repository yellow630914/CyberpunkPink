// L6 功能 colony：站的那個群落（或渡口、無燈海）不在這份內容裡了（v0.1.7 SD-3）。
// 這一次造訪（state.ext.colony.visit）存的是群落的 id 與地圖實例。存檔之後群落或它的地圖從內容裡拿掉了：沒有入口可以走，活動 colony 又擋著別的事，人出不來。
// 收掉這一次造訪，和「回到海流」一樣：人放回走進來之前站的那一格（那份實例還站得上去才放），沒有就站回狀態記著的那塊街區；深海、潛入還在的照樣進行中，上浮、登出都不靠群落。
// 兩個時機：讀檔（save.loaded，save.repair 那一份多一句是哪一個）；從群落走出去的那一趟網內走完、要放回來的時候（report.after；那一趟與戰鬥進行中不動）。

import type { Change, GameState, GridPos, Kernel, ReportDraft } from '../../core'
import { clone, closeMap, effectCtx, gridHere } from '../../core'
import { draftOf } from './common'
import { ACTIONS, ACT_NETRUN, OWNER, colonyById, colonyChange, nameOfSite, readColony, readVisit } from './model'

function standable(k: Kernel, state: GameState, at: GridPos | null): boolean {
  if (!at) return false
  try { return gridHere(k, { ...state, maps: { ...state.maps, at } } as GameState) !== null } catch { return false }
}

/** 這一次造訪的群落不在了、或它的地圖站不上去：名字（查不到用 id）；沒有在群落裡、好好的、網內的一趟或戰鬥還在進行是 null。 */
export function lostColony(k: Kernel, state: GameState): string | null {
  const v = readVisit(state)
  if (!v || state.battle || k.activity.active(state).some((a) => a.kind === ACT_NETRUN)) return null
  if (!colonyById(k, v.site)) return v.site
  if (state.maps.at && state.maps.at.map !== v.map && !v.out) return null
  const at = state.maps.at?.map === v.map ? state.maps.at : (v.out?.at ?? null)
  return standable(k, state, at) ? null : nameOfSite(k, v.site)
}

export function lostColonyChanges(k: Kernel, state: GameState): Change[] {
  const v = readVisit(state)!
  const changes: Change[] = [...(state.maps.instances[v.map] ? closeMap(state, v.map) : []), colonyChange({ seq: readColony(state).seq })]
  // 人不在群落的地圖上、又好好站在別的地方的，不搬
  if (state.maps.at && state.maps.at.map !== v.map) return changes
  if (v.from && v.from.map !== v.map && standable(k, state, v.from)) return [...changes, { op: 'map.at', to: clone(v.from) }]
  if (!state.location.block || !k.effects.has('move')) return changes
  const res = k.effects.resolve([{ kind: 'move', block: state.location.block }], effectCtx(k, state, { source: 'builtin' }))
  return res.errors.length === 0 ? [...changes, ...res.changes] : changes
}

const lostText = (name: string): string => `你剛才在的地方「${name}」在這份內容裡找不到了（多半是拿掉或改過世界包），你離開了那裡。`

export function installLostColony(k: Kernel): void {
  k.hooks.on('save.loaded', OWNER, ({ state }) => (lostColony(k, state) !== null ? lostColonyChanges(k, state) : undefined))
  k.hooks.on('report.before', OWNER, ({ state, draft }) => {
    const name = draft.action === 'save.repair' ? lostColony(k, state) : null
    return name === null ? undefined : { changes: [], lines: [lostText(name)] }
  })
}

/** report.after：網內的一趟走完了，要放回的群落已經不在。 */
export function lostColonyDraft(k: Kernel, state: GameState): ReportDraft | null {
  const name = lostColony(k, state)
  return name === null ? null : draftOf(state, ACTIONS.back, 'back', lostText(name), lostColonyChanges(k, state))
}
