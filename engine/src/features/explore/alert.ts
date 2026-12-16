// L6 功能：探索的警戒明細（ext.alert_log；SITES 12.5 節「警戒從哪來」；dev/adr/0111 第四、六節）。
//
// 每一次警戒的變化都有一筆原因，加總等於警戒的變化（開圖那一刻的值由委託的 run.alert_parts 說明）。
// explore 自己加的（監視器、被看到、撬鎖失敗、破門、駭開失敗、迴圈失敗）在同一份報告裡寫明細；
// 別人加的（事件、AI 的效果、連動）由 report.before 的對帳補上（reconcile）。

import type { Change, GameState, GridKernel, ReportDraft } from '../../core'
import { clone, meterOf, nextMeterValue } from '../../core'
import type { Ext } from './ext'
import { extOf, isRec } from './ext'

export type AlertWhy = 'camera' | 'seen' | 'pick_fail' | 'break' | 'hack_fail' | 'loop_fail' | 'other'

export interface AlertLogEntry {
  why: AlertWhy
  /** 實際加上去的量（夾在 0～100 之後；可以是負的） */
  n: number
  /** 日誌那一行（explore 自己的句子結尾一律是「（警戒 ±N）」） */
  text: string
  /** 監視器：同一區連續走的合成一筆 */
  sheet?: string
  zone?: string
  steps?: number
}

const WHYS: readonly string[] = ['camera', 'seen', 'pick_fail', 'break', 'hack_fail', 'loop_fail', 'other']

/** 「（警戒 +5）」：句子結尾的那一段。 */
export const alertTail = (n: number): string => `（警戒 ${n < 0 ? '-' : '+'}${Math.abs(n)}）`
const TAIL = /（警戒 [+-]?\d+）$/

/** 讀 ext.alert_log；壞掉的筆丟掉。 */
export function alertLogOf(ext: Ext | undefined): AlertLogEntry[] {
  const raw = ext?.alert_log
  if (!Array.isArray(raw)) return []
  const out: AlertLogEntry[] = []
  for (const e of raw) {
    if (!isRec(e) || typeof e.why !== 'string' || !WHYS.includes(e.why) || typeof e.n !== 'number' || !Number.isFinite(e.n) || typeof e.text !== 'string') continue
    out.push({
      why: e.why as AlertWhy, n: e.n, text: e.text,
      ...(typeof e.sheet === 'string' ? { sheet: e.sheet } : {}),
      ...(typeof e.zone === 'string' ? { zone: e.zone } : {}),
      ...(typeof e.steps === 'number' && Number.isFinite(e.steps) ? { steps: e.steps } : {}),
    })
  }
  return out
}

export const alertSum = (log: readonly AlertLogEntry[]): number => log.reduce((s, e) => s + e.n, 0)

/** 這一格能加多少警戒（夾在 0～100 之後實際加上去的量）。 */
export const clampGain = (now: number, raise: number): number => Math.max(0, Math.min(100, now + raise)) - now

/** 在 ext 的明細後面加一筆（回傳新的 ext，不改傳進來的）。 */
export function withEntry(ext: Ext, entry: AlertLogEntry): Ext {
  return { ...ext, alert_log: [...alertLogOf(ext), entry] }
}

/**
 * 到 60、到 100 的那一拍多寫一句（不是一筆警戒的變化，不進明細；SITES 12.5 節）。
 * 60：增援加進下一場；100：目標轉移或最後一段變難一級（委託那邊處理，這裡只說一句）。
 */
export function crossLine(before: number, after: number): string {
  // 0iu-C：只寫「到頂了」玩家不知道代表什麼；寫出後果（最後一段的遭遇升一級、動手的檢定變難一級）與結算的扣分
  if (before < 100 && after >= 100) return '警戒到頂了：這件委託最後一個階段的遭遇升一級，要動手的檢定也變難一級；結算的評價會扣分。'
  if (before < 60 && after >= 60) return '警戒到了 60，下一場會有增援。'
  return ''
}

// ---- report.before 的對帳 ----

/** 草稿裡 map 的最後一筆 map.ext 的值（沒有是 undefined）。 */
function lastExt(changes: readonly Change[], map: string): { value: Ext | null } | undefined {
  let found: { value: Ext | null } | undefined
  for (const c of changes) {
    if (c.op === 'map.ext' && c.map === map) found = { value: isRec(c.value) ? (c.value as Ext) : null }
  }
  return found
}

/**
 * 對帳（dev/adr/0111 第六節）：這份草稿裡每一張被改到警戒的地圖，實際的變化（照順序套 set／delta、每一步夾在量表的範圍）
 * 與已經記的明細的加總之差不是 0 時補上：這份草稿自己有寫明細的，差額算進它的最後一筆；沒寫的加一筆 other（text 用報告的摘要）。
 * 同一份草稿開了或關了那張地圖的跳過。改了就回一筆 map.ext，接在草稿最後、以最新的那一份 ext 為底。
 */
export function reconcile(k: GridKernel, state: GameState, draft: Pick<ReportDraft, 'changes' | 'outcome'>): Change[] | undefined {
  const def = k.meters.get('alert')
  if (!def) return undefined
  const maps: string[] = []
  for (const c of draft.changes) if (c.op === 'meter' && c.kind === 'alert' && typeof c.key === 'string' && !maps.includes(c.key)) maps.push(c.key)
  if (!maps.length) return undefined
  const out: Change[] = []
  for (const map of maps) {
    const instance = state.maps.instances[map]
    if (!instance) continue
    if (draft.changes.some((c) => (c.op === 'map.open' && (c.instance as { id?: string } | undefined)?.id === map) || (c.op === 'map.close' && c.id === map))) continue
    // 實際的變化
    const start = meterOf(k, state, 'alert', map)
    let value = start
    for (const c of draft.changes) {
      if (c.op !== 'meter' || c.kind !== 'alert' || c.key !== map) continue
      const scratch = { ...state, meters: { ...state.meters, alert: { ...state.meters.alert, [map]: value } } } as GameState
      value = nextMeterValue(k.meters, scratch, def, map, { ...(typeof c.delta === 'number' ? { delta: c.delta } : {}), ...(typeof c.set === 'number' ? { set: c.set } : {}) })
    }
    const actual = value - start
    // 已經記的
    const before = alertLogOf(extOf(state, map))
    const written = lastExt(draft.changes, map)
    const baseExt: Ext = written ? (written.value ?? {}) : extOf(state, map)
    const log = alertLogOf(baseExt)
    const diff = actual - (alertSum(log) - alertSum(before))
    if (diff === 0) continue
    const own = JSON.stringify(log) !== JSON.stringify(before)
    let next: AlertLogEntry[]
    if (own && log.length) {
      const last = log[log.length - 1]!
      const n = last.n + diff
      next = [...log.slice(0, -1), { ...last, n, text: TAIL.test(last.text) ? last.text.replace(TAIL, alertTail(n)) : last.text }]
    } else {
      const summary = draft.outcome?.summary
      next = [...log, { why: 'other', n: diff, text: typeof summary === 'string' && summary !== '' ? summary : '警戒有了變化。' }]
    }
    out.push({ op: 'map.ext', map, value: { ...clone(baseExt), alert_log: next } })
  }
  return out.length ? out : undefined
}
