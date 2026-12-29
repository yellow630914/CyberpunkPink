import type { CommissionView, PreviewView, RouteEntry, StageLogEntry } from '@engine/src/features/commission'
import { traceText } from './commissionView'
import type { CellLayer } from '../components/GridMap.vue'

/**
 * 委託頁與階段對話框的整理（0ew-6；UI 7.4.3、7.4.6 節）。
 * 只做排序與對照：分頁有哪幾個、對話框有哪幾步、上一段做了什麼、日誌裡最新一份結算；
 * 能不能選、成功率、原因一律是引擎的 commissionView 給的，這裡不判斷。
 */

// ---- 委託頁的分頁（沒有副本分頁：副本在主畫面玩） ----

export interface CommissionTab { id: 'take' | 'scout' | 'call' | 'settle'; label: string }
export const COMMISSION_TABS: readonly CommissionTab[] = [
  { id: 'take', label: '1 接案' },
  { id: 'scout', label: '2 踩點' },
  { id: 'call', label: '3 召集' },
  { id: 'settle', label: '4 結算' },
]

/** 主畫面的委託條（還沒出發：接案、踩點、召集、副本）點第幾格到委託頁的哪一頁；沒有這一頁、手上沒有委託時照委託頁自己決定（null） */
export const stripTab = (index: number, hasJob: boolean): CommissionTab['id'] | null => (hasJob ? (['take', 'scout', 'call'] as const)[index] ?? null : null)

/** 舊存檔、舊連結的 `/commission?tab=run` 導回主畫面（副本模式在那裡）；其餘是 null（留在委託頁） */
export const tabRedirect = (tab: unknown): string | null => (tab === 'run' ? '/' : null)

// ---- 階段對話框的步驟 ----

export interface StageStep { id: 'prev' | 'face' | 'aux' | 'branch'; label: string; state: 'done' | 'now' | 'todo' }
type FlowView = Pick<CommissionView, 'stage' | 'step' | 'faces' | 'aux'>

/**
 * 每一段開頭的步驟條：「上一段做完了」（第 2 段起）→ 選面 → 輔助結算（沒有輔助面的人就整步跳過）→ 選路（選了輿論面叫「準備」）。
 * 號碼照實際有的步驟排（跳過輔助時選路是 ②）。引擎的 step 是 face、branch、play、done：face 時第一步是現在，branch 時最後一步是現在，之後全做完。
 */
export function stageSteps(v: FlowView): StageStep[] {
  const hasAux = v.aux.some((a) => a.people.length > 0)
  const opinion = v.faces.some((f) => f.chosen && f.face === 'opinion')
  const rows: Array<Omit<StageStep, 'state' | 'label'> & { name: string }> = [
    ...(v.stage >= 2 ? [{ id: 'prev' as const, name: '上一段做完了' }] : []),
    { id: 'face', name: '選面' },
    ...(hasAux ? [{ id: 'aux' as const, name: '輔助結算' }] : []),
    { id: 'branch', name: opinion ? '準備' : '選路' },
  ]
  const nowId: StageStep['id'] = v.step === 'face' ? 'face' : 'branch'
  const nowAt = rows.findIndex((r) => r.id === nowId)
  const past = v.step === 'face' || v.step === 'branch' ? -1 : rows.length
  const NUM = ['①', '②', '③', '④']
  let n = 0
  return rows.map((r, i): StageStep => {
    const label = r.id === 'prev' ? r.name : `${NUM[n++] ?? ''}${r.name}`
    const state = i < nowAt || i < past ? 'done' : i === nowAt ? 'now' : 'todo'
    return { id: r.id, label, state }
  })
}

export interface PrevStage { stage: number; face: RouteEntry['face']; branch: string; kind: RouteEntry['kind']; roll: RouteEntry['roll'] | null; stealth: boolean; links: string[] }

/** 上一段做到什麼（「上一段做完了」那一格）：選了哪一面、哪條路、潛行或交涉有沒有成功、那一段拿到的連動 id；第 1 段是 null */
export function prevStage(v: Pick<CommissionView, 'stage' | 'route' | 'links'>): PrevStage | null {
  if (v.stage <= 1) return null
  const n = v.stage - 1
  const r = v.route.filter((x) => x.stage === n).at(-1)
  if (!r) return null
  return { stage: n, face: r.face, branch: r.branch, kind: r.kind, roll: r.roll ?? null, stealth: r.stealth === true, links: v.links.filter((l) => l.from === n).map((l) => l.id) }
}

// ---- 結算：日誌裡最新一份做完或失敗的報告（任務線的委託沒有中間人的入帳時用） ----

interface ReportLike { id: string; action?: string; outcome?: { result?: string; summary?: string }; narration?: { results?: unknown } }
export interface SettleLine { id: string; action: 'commission.finish' | 'commission.failed'; result: string; summary: string; results: string[] }

/** 最新一份 commission.finish 或 commission.failed（報告照時間排，最後的最新）；沒有是 null。摘要與結果行逐字是引擎寫的 */
export function latestSettle(reports: readonly ReportLike[]): SettleLine | null {
  for (let i = reports.length - 1; i >= 0; i--) {
    const r = reports[i]!
    if (r.action !== 'commission.finish' && r.action !== 'commission.failed') continue
    const lines = Array.isArray(r.narration?.results) ? (r.narration!.results as unknown[]).filter((x): x is string => typeof x === 'string') : []
    return { id: r.id, action: r.action, result: r.outcome?.result ?? '', summary: r.outcome?.summary ?? '', results: lines }
  }
  return null
}

const KIND_NAME: Record<string, string> = { assault: '強攻', stealth: '潛行', talk: '交涉', linked: '連動的路', scouted: '踩點的路' }
/** 上一段走的路的一句：沒有分支名（做完的階段不在現在的清單裡）時寫種類；潛行與交涉寫成敗（引擎記的 roll） */
export function prevRouteText(p: PrevStage, branchName: string): string {
  const how = branchName || KIND_NAME[p.kind] || ''
  const res = p.roll === 'pass' ? '，成功了' : p.roll === 'fail' ? '，沒成功，照強攻走' : ''
  return `${how}${res}`
}

// ---- 選路時的地圖預覽（對話框後面） ----

/**
 * 預覽地圖每一格的圖層：每條路的入口（滑過或選了的那條亮起來）、踩點看過的守衛、★。
 * 位置全是引擎 preview() 給的（入口、守衛、★）；這裡只擺上去，不算視線也不推路線。
 */
export function previewLayers(p: Pick<PreviewView, 'entries' | 'guards' | 'goal'> | null, hot: string | null, labelOf: (branch: string) => string, nameOf: (branch: string) => string): (x: number, y: number) => CellLayer | undefined {
  const map = new Map<string, CellLayer>()
  const at = (x: number, y: number): CellLayer => { const k = `${x},${y}`; let l = map.get(k); if (!l) { l = {}; map.set(k, l) } return l }
  for (const g of p?.guards ?? []) at(g.at[0], g.at[1]).guard = { label: '守', count: g.count, patrol: g.patrol, title: `${g.patrol ? '巡邏' : '站崗'}（踩點看過）` }
  if (p?.goal) at(p.goal.at[0], p.goal.at[1]).star = true
  // 幾條路共用同一個入口格（押金第 1 段的攻與談都是 E3；0i8）：同一格合成一個標籤（攻談），滑過任何一條都亮，提示寫全部的路
  const here = new Map<string, Array<(typeof entries)[number]>>()
  const entries = p?.entries ?? []
  for (const en of entries) { const k = `${en.at[0]},${en.at[1]}`; here.set(k, [...(here.get(k) ?? []), en]) }
  for (const list of here.values()) {
    const first = list[0]!
    const label = [...new Set(list.map(en => labelOf(en.branch)))].join('')
    at(first.at[0], first.at[1]).entry = { label, hot: list.some(en => en.branch === hot), title: `入口：${list.map(en => `${nameOf(en.branch)}${en.scouted ? '（踩點揭開）' : ''}`).join('、')}` }
  }
  return (x, y) => map.get(`${x},${y}`)
}

// ---- 選路時每條路的擲骰說明（0hi）：成功率與沒成功的代價都是引擎 branchViews 算好的，這裡只排字 ----

type RollBranch = Pick<CommissionView['branches'][number], 'kind' | 'roll' | 'alert_cost' | 'fail_text'>

/** 成功率寫成「約 N%」（引擎給 0~1 的小數；夾在 1%～99% 不寫 0 或 100，因為天然 1 與 20 另有規則時不保證） */
export const chanceText = (chance: number): string => `約 ${Math.round(Math.min(0.99, Math.max(0.01, chance)) * 100)}%`

/**
 * 這條路要擲什麼：強攻不擲；潛行與交涉寫「出發時擲 A、B 取較好的・成功率約 N%」，沒成功的代價另一句（警戒 +N，照強攻走）。
 * 引擎沒給 roll（連動、踩點的路不擲）就不寫數字。
 */
export function rollLine(b: RollBranch, skillName: (id: string) => string): { how: string; fail: string } {
  if (b.kind === 'assault') return { how: '不擲骰', fail: '' }
  if (!b.roll) return { how: '', fail: '' }
  const names = b.roll.skills.map(skillName)
  const which = names.length > 1 ? `${names.join('、')}取較好的` : names[0] ?? ''
  return { how: `出發時擲${which}・成功率${chanceText(b.roll.chance)}`, fail: b.fail_text ?? (b.alert_cost > 0 ? `沒成功警戒 +${b.alert_cost}，照強攻走。` : '') }
}

/** 沒揭開的路：只告訴有幾條，名字與條件不寫（UI 7.4：不存在的就當不存在，踩點之後才看得到） */
export const hiddenText = (n: number): string => (n > 0 ? `還有 ${n} 條路沒揭開，踩點之後才看得到。` : '')

/** 一段的警戒與追蹤度變化：「警戒 20 → 35（+15）；追蹤度 0 → 2」。追蹤度沒變又不在內海的局不寫 */
export function stageLogText(e: StageLogEntry, withTrace: boolean): string {
  const d = (a: number, b: number): string => `${a} → ${b}${b !== a ? `（${b > a ? '+' : ''}${b - a}）` : ''}`
  const t = (a: number, b: number): string => (a < 0 || b < 0 ? `${traceText(a)}${a < 0 ? '' : ' '}→ ${traceText(b)}` : d(a, b))
  return `警戒 ${d(e.alert_from, e.alert_to)}${withTrace ? `；追蹤度 ${t(e.trace_from, e.trace_to)}` : ''}`
}
