// L6 功能 netrun：給畫面的 netrunView。畫面照這個顯示，不自己判斷（規則寫在引擎，不寫在元件）。
// 規格：UI 第 5 節（子網的右欄：追蹤度、層、這一格能做的事）；dev/adr/0018 N6（站在遭遇節點旁邊列出開戰與潛行繞過）、N13（登出算撤退）。

import type { GameState, GridUse, Kernel } from '../../core'
import { NET_LEGEND, instanceDef, meterOf, sightOf } from '../../core'
import { layerName, runRegion } from './common'
import { controlsTaken, logoutBlock, logoutNote } from './close'
import type { FixedView } from './fixed'
import { fixedView } from './fixed'
import { isDigRun } from './dig'
import type { LootEntry, NetRun, Pressure } from './model'
import { TRACE, netExt, readRun } from './model'
import { nodePos } from './patrol'
import { netrunRules } from './rules'
import { sinkRuleOf, unplugDc } from './sink'
import { partyOf, setupOf } from './start'
import { unplugBlock, unplugInfo } from './unplug'
import { freeUses, gateOpen, hereOf, nearFoes, nodeUses } from './uses'

export interface NodeRef {
  id: string
  name: string
  /** 標記的字母（g 閘門、r 休息點、f 遭遇……） */
  mark: string
}

/**
 * 地圖上的一個標記（和 sites 的 MarkerView 同一個形狀；M7-gaps-feature 第 1 項）：id、標記種類、座標，加上名稱、用過沒、圖例的種類。
 * 沒看過的 mark 是 'unknown'、kind 是 'unknown'、used 是 false，沒有 name（不洩漏是什麼）。
 */
export interface MarkerView {
  id: string
  mark: string
  at: { x: number; y: number }
  /** 格子定義裡寫的名字（沒看過的不給） */
  name?: string
  /** 這一層的格子狀態 cells["x,y"].used */
  used: boolean
  /** 圖例的種類：NET_LEGEND[mark] ?? 'floor'；沒看過的是 'unknown' */
  kind: string
}

export interface NetrunView {
  id: string
  kind: string
  region: { id: string; name: string }
  grade: number
  layer: { index: number; total: number; name: string; names: string[] }
  /** 這一區的壓力條：追蹤度、沉溺（每個人自己一條）、沒有 */
  pressure: Pressure
  /** 沉溺區每個人的沉溺（超過 100 的 over100 是超出的部分，畫面顯示「100＋N」）與現在拔線的 DC；不是沉溺區是空的 */
  sink: Array<{ id: string; name: string; value: number; over100: number; dc: number }>
  /** 拔線：現在要過的 DC（全隊裡最高的那一個；不用檢定是 null）與不能拔的原因（這一層失敗過、有人不想走、拔線表說不能拔） */
  unplug: { dc: number | null; block: string | null }
  /** 追蹤度：這一區沒有追蹤度時 value 是 null */
  trace: { value: number | null; peak: number; marks: [number, number, number]; stage: 'quiet' | 'suspect' | 'alert' | 'located' | null; located: number | null }
  /** 探索回合數 */
  round: number
  goal: { kind: string; text: string; done: boolean; progress: number | null; turns: number | null; got: boolean; at: { sheet: string; id: string; pos: [number, number] } | null }
  /** 這一趟進網的隊員（id）：委託的內海面只帶選去的人，不等於 state.party（0in：右欄不能列沒進網的人） */
  party: string[]
  /** 這一層所有的標記（由上到下、由左到右）；還沒看過的格子只給 mark: 'unknown'（M6 收尾修正批・丁 21） */
  markers: MarkerView[]
  /** 站的這一格：標記與能做的事（遭遇節點站不上去，在 near） */
  here: { marker: NodeRef | null; uses: GridUse[] }
  /** 相鄰的遭遇節點各能做什麼（開戰、潛行繞過）與做不了的原因 */
  near: Array<NodeRef & { uses: GridUse[] }>
  /** 這一層的閘門開了沒有（守著它的遭遇處理過了，或連動讓它不用破解） */
  gate: { open: boolean; last: boolean }
  rested: boolean
  /** 不在哪一格都能做的事（探索中的管理行動：擦痕跡；沒有主控的隊伍沒有）與做不了的原因 */
  admin: GridUse[]
  /** 這一層的巡邏：站的節點與格子；visible 是現在看得到（在視野裡） */
  patrols: Array<{ id: string; node: string; at: [number, number]; visible: boolean; calm: boolean }>
  /** 這一趟拿到的東西、手上的憑證數、接管了哪些控制節點 */
  loot: LootEntry[]
  keys: number
  controls: Array<{ id: string; sheet: string; name?: string; node?: string }>
  /** 能不能登出與原因；note 是登出會怎樣的一句（委託的階段：會回到進副本之前） */
  logout: { block: string | null; note: string | null }
  /** 自己去挖的子網：鍵、設施類型、擲到的詞條（名字）、留了後門的層（名字）、進去過幾次。不是自己去挖的是 null */
  dig: { site: string; facility: string; affixes: Array<{ id: string; name: string }>; backdoors: string[]; visits: number } | null
  /** 固定子網（M6-net-maps）：net_map 的名字、在路線上還剩幾層（route、routeLeft）、在固定的第幾張／共幾張（floor、floors）、一句話（text）；不是固定子網是 null */
  fixed: FixedView | null
}

const GOAL_TEXT = (run: NetRun): string => {
  const g = run.goal
  switch (g.kind) {
    case 'pass': return '通過這一層的閘門。'
    case 'clear': return run.layers.length > 1 ? `走完 ${run.layers.length} 層，從最後的出口離開。` : '走到出口離開。'
    case 'download': return `下載：待在目標的檔案庫上，做滿 ${g.turns ?? 1} 次（離開那一格進度歸零；每回合追蹤度會漲）。`
    case 'plant': return `放東西：待在目標的節點上，上傳 ${g.turns ?? 1} 個回合。`
    case 'seize': return '接管目標的控制節點。'
    case 'find': return '找到目標的人：走到他那裡，交涉或快駭。'
    case 'defeat': return g.foe ? '打倒守著目標的那一場，指定的敵人就在裡面。' : '打倒守著目標的那一場。'
    case 'extract': return g.got ? '東西拿到了：走到出口或安全點，倒下的話這一件一定會丟。' : '拿到目標的東西，再走到出口或安全點。'
    default: return `目標：${g.kind}。`
  }
}

function patrolsView(state: GameState, run: NetRun, net: NonNullable<ReturnType<typeof netExt>>, sheetId: string): NetrunView['patrols'] {
  const at = state.maps.at
  const def = state.maps.instances[run.map]?.gen?.map.sheets.find((x) => x.id === sheetId)
  const radius = def ? sightOf(def) : 2
  return net.patrols.filter((p) => p.sheet === sheetId && !p.gone).flatMap((p) => {
    const pos = nodePos(net, sheetId, p.at)
    if (!pos) return []
    const visible = !!at && at.sheet === sheetId && Math.abs(pos[0] - at.x) + Math.abs(pos[1] - at.y) <= radius
    return [{ id: p.id, node: p.at, at: [pos[0], pos[1]] as [number, number], visible, calm: p.calm === true }]
  })
}

/** 這一層的標記清單：照由上到下、由左到右的順序；seen 是這一層看過的格子（核心的 sheetState.seen，每列一個 '0'／'1' 字串）。 */
function markersOf(k: Kernel, state: GameState, run: NetRun, sheetId: string): MarkerView[] {
  const inst = state.maps.instances[run.map]
  const def = inst ? instanceDef(k, inst).sheets.find((x) => x.id === sheetId) : undefined
  const seen = inst?.sheets[sheetId]?.seen
  const cells = inst?.sheets[sheetId]?.cells
  return [...(def?.cells ?? [])]
    .sort((a, b) => a.at[1] - b.at[1] || a.at[0] - b.at[0])
    .map((m): MarkerView => {
      const at = { x: m.at[0], y: m.at[1] }
      if (seen?.[m.at[1]]?.[m.at[0]] !== '1') return { id: m.id, mark: 'unknown', at, used: false, kind: 'unknown' }
      return { id: m.id, mark: m.mark, at, name: m.name, used: cells?.[`${m.at[0]},${m.at[1]}`]?.used === true, kind: NET_LEGEND[m.mark] ?? 'floor' }
    })
}

/** 現在這一趟的畫面資料；沒有在網內的行程是 null。 */
export function netrunView(k: Kernel, state: GameState): NetrunView | null {
  const run = readRun(state)
  const net = run ? netExt(state, run.map) : null
  if (!run || !net) return null
  const region = runRegion(k, run)
  const rules = netrunRules(k)
  const sheetId = run.layers[run.layer]!
  const here = hereOf(k, state)
  const marker = here?.sheet.markerAt(here.at.x, here.at.y)
  const hasTrace = region.pressure === 'trace' && k.meters.has(TRACE)
  const v = hasTrace ? meterOf(k, state, TRACE, run.map) : null
  const stage = v === null ? null : run.located !== undefined ? 'located' : v >= rules.t2 ? 'alert' : v >= rules.t1 ? 'suspect' : 'quiet'
  const names = setupOf(run).layers
  const sinkRule = sinkRuleOf(region)
  return {
    id: run.id, kind: run.kind, region: { id: run.region, name: region.name }, grade: run.grade,
    pressure: region.pressure, party: partyOf(state),
    sink: sinkRule ? partyOf(state).map((id) => {
      const value = state.actors[id]!.sink
      return { id, name: state.actors[id]!.name, value, over100: Math.max(0, value - 100), dc: unplugDc(sinkRule, value) }
    }) : [],
    unplug: unplugInfo(k, state, run),
    layer: { index: run.layer + 1, total: run.layers.length, name: layerName(run), names: names.map((_, i) => layerName({ ...run, layer: i })) },
    trace: { value: v, peak: Math.max(run.peak, v ?? 0), marks: [rules.t1, rules.t2, rules.t3], stage, located: run.located ?? null },
    round: run.round,
    goal: {
      kind: run.goal.kind, text: GOAL_TEXT(run), done: run.goal.done === true, progress: typeof run.goal.progress === 'number' ? run.goal.progress : null,
      turns: typeof run.goal.turns === 'number' ? run.goal.turns : null, got: run.goal.got === true, at: run.goal.at ? { ...run.goal.at, pos: [...run.goal.at.pos] } : null,
    },
    markers: markersOf(k, state, run, sheetId),
    here: { marker: marker ? { id: marker.id, name: marker.name, mark: marker.mark } : null, uses: nodeUses(k, state) },
    near: nearFoes(k, state).map(({ marker: m, uses }) => ({ id: m.id, name: m.name, mark: m.mark, uses })),
    gate: { open: gateOpen(run, net, sheetId), last: run.layer >= run.layers.length - 1 },
    rested: net.rested.includes(sheetId),
    admin: freeUses(k, state),
    patrols: patrolsView(state, run, net, sheetId),
    loot: run.loot.map((l) => ({ ...l })),
    keys: net.keys.length,
    controls: controlsTaken(net),
    logout: { block: logoutBlock(state) ?? unplugBlock(k, state), note: logoutNote(run) },
    fixed: fixedView(k, run),
    dig: net.dig && isDigRun(run)
      ? {
          site: net.dig.site, facility: net.dig.facility, visits: net.dig.visits,
          affixes: net.dig.affixes.map((id) => ({ id, name: String(k.content.get('net_affix', id)?.name ?? id) })),
          backdoors: net.backdoors.map((sheet) => layerName({ ...run, layer: Math.max(0, run.layers.indexOf(sheet)) })),
        }
      : null,
  }
}
