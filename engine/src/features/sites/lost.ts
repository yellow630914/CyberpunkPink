// L6 功能 sites：站的那一處要地（或任務區域）不在這份內容裡了（v0.1.7 SD-3）。
// 進行中的那一趟（state.ext.sites.run）存的是它的 id 與地圖實例。存檔之後那一處或它的地圖從內容裡拿掉了：沒有入口可以離開，活動 site 又擋著別的事，人出不來。
// 收掉那一趟，人回到街上：先試進來的那個入口外面，再試狀態記著的那塊街區；都不行就先不站，由 world 的讀檔修復補位置。
// 兩個時機：讀檔（save.loaded，save.repair 那一份多一句是哪一處）；在這裡接下的委託做完、人放回來的時候（report.after；戰鬥、委託還在進行時不動，做完才收）。

import type { Change, GameState, Kernel, ReportDraft } from '../../core'
import { closeMap, effectCtx, gridHere } from '../../core'
import { areaOf } from './areas'
import { beat, draftOf, streetEntry } from './enter'
import { ACT_THROWN, OWNER, defaultEntry, isStreetFrom, readRun, readSites, siteOf, sitesChange, sitesWithoutRun } from './model'
import type { SiteRun } from './model'

function standable(k: Kernel, state: GameState): boolean {
  try { return gridHere(k, state) !== null } catch { return false }
}

/**
 * 現在這一趟的那一處不在了、或人在那一處卻沒有圖可以站：它的名字（查不到用 id）；沒有在一處裡、好好的、戰鬥中、委託進行中是 null。
 * loading：讀檔時人站的那一張圖查不到，外殼已經先從圖上下來了（maps.at 是空的），也算。
 */
export function lostPlace(k: Kernel, state: GameState, loading = false): string | null {
  const run = readRun(state)
  if (!run || state.battle || k.activity.get('commission')?.active(state)) return null
  const place = run.kind === 'area' ? areaOf(k, run.id) : siteOf(k, run.id)
  if (!place) return run.id
  // 站到別張圖上去的（被搬走了）照舊由 report.after 的「已經不在裡面」收
  const at = state.maps.at?.map
  return (at === run.map || (loading && at === undefined)) && !standable(k, state) ? place.name : null
}

function outsides(k: Kernel, state: GameState, run: SiteRun): Array<{ block: string; at?: string }> {
  const out: Array<{ block: string; at?: string }> = []
  if (run.kind === 'area') {
    const area = areaOf(k, run.id)
    if (area) out.push({ block: area.entrance.block, at: area.entrance.facility })
  } else {
    const site = siteOf(k, run.id)
    const entry = site ? streetEntry(k, site.entries.find((e) => e.id === run.entry) ?? defaultEntry(site)) : null
    if (entry && isStreetFrom(entry.from)) out.push({ block: entry.from.block, at: entry.from.facility })
  }
  if (state.location.block) out.push({ block: state.location.block })
  return out
}

/** 收掉這一趟、人回到街上的變更。存著不關的那一份實例（任務區域的 kept）留著：包裝回來還接得上。 */
export function lostPlaceChanges(k: Kernel, state: GameState): Change[] {
  const run = readRun(state)!
  const kept = Object.values(readSites(state).kept ?? {}).includes(run.map)
  const changes: Change[] = !kept && state.maps.instances[run.map] ? closeMap(state, run.map) : state.maps.at?.map === run.map ? [{ op: 'map.at', to: null }] : []
  changes.push(sitesChange(sitesWithoutRun(state)))
  if (!k.effects.has('move')) return changes
  for (const to of outsides(k, state, run)) {
    const res = k.effects.resolve([{ kind: 'move', ...to }], effectCtx(k, state, { source: 'builtin' }))
    if (res.errors.length === 0) return [...changes, ...res.changes]
  }
  return changes
}

const lostText = (name: string): string => `你剛才在的地方「${name}」在這份內容裡找不到了（多半是拿掉或改過世界包），你回到了外面。`

/** report.after：戰鬥或委託做完，人在一處已經不在的地方。 */
export function lostPlaceDraft(k: Kernel, state: GameState): ReportDraft | null {
  const name = lostPlace(k, state)
  if (name === null) return null
  const text = lostText(name)
  return draftOf(state, ACT_THROWN, text, 'cleared', lostPlaceChanges(k, state), { timeline: [beat(state, 'site.thrown', text, { site: readRun(state)!.id })] })
}

export function installLostPlace(k: Kernel): void {
  k.hooks.on('save.loaded', OWNER, ({ state }) => (lostPlace(k, state, true) !== null ? lostPlaceChanges(k, state) : undefined))
  k.hooks.on('report.before', OWNER, ({ state, draft }) => {
    const name = draft.action === 'save.repair' ? lostPlace(k, state, true) : null
    return name === null ? undefined : { changes: [], lines: [lostText(name)] }
  })
}
