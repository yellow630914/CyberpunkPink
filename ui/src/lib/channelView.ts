import { fromMinutes } from '@engine/src'
import type { ChannelGrade, ChannelRole, ChannelTier, Episode } from '@engine/src/features/channel'

/**
 * 頻道的畫面用字、顏色與排列（M5-ui-channel）：只有顯示的名字、顏色與排版，沒有規則——機率、評價的結果、能不能開、灰掉的原因、算式的每一項都讀引擎（stores/engine.ts 的 channel）。
 */

/** 四種評價的色塊（UI 6.2：翻車橘、普通灰、好薄荷、爆粉；用設計代幣） */
export const GRADE_COLOR: Record<ChannelGrade, string> = { flop: 'var(--warn)', ok: 'var(--ink-3)', good: 'var(--ram)', hit: 'var(--a)' }
export const GRADE_ORDER: ChannelGrade[] = ['flop', 'ok', 'good', 'hit']
export const GRADE_TEXT: Record<ChannelGrade, string> = { flop: '翻車', ok: '普通', good: '好', hit: '爆' }
export const TIER_TEXT: Record<ChannelTier, string> = { all: '全年齡', edgy: '擦邊', adult: '成人' }
export const TIER_ORDER: ChannelTier[] = ['all', 'edgy', 'adult']
export const ROLE_TEXT: Record<ChannelRole, string> = { producer: '製作', source: '線人', pr: '公關' }
export const ROLE_ORDER: ChannelRole[] = ['producer', 'source', 'pr']
/** 空的位子怎麼補（UI 6.2：空的寫怎麼補） */
export const ROLE_HOW: Record<ChannelRole, string> = {
  producer: '請名冊上的人或認識的人坐上來：開一集時帶著他，檢定 +2（他是主播或偶像的路數 +4）。',
  source: '請一個人當線人：每週帶回一段素材（要領得到薪水）。',
  pr: '請一個人當公關：危機事件發生時由他出面。',
}
export const GEAR_CLASS_ORDER = ['lens', 'mic', 'light', 'edit', 'stream'] as const
export const GEAR_TEXT: Record<(typeof GEAR_CLASS_ORDER)[number], string> = { lens: '鏡頭', mic: '收音', light: '燈光', edit: '剪輯機', stream: '串流' }
export const GEAR_GRADE_TEXT = ['', '消費級', '專業級', '企業級'] as const

/** 一個有正負號的數字（變化用） */
export const signed = (n: number): string => (n > 0 ? `+${n.toLocaleString('en-US')}` : n < 0 ? `−${Math.abs(n).toLocaleString('en-US')}` : '0')
export const money = (n: number): string => n.toLocaleString('en-US')
/** 機率（引擎給的百分比整數）寫成字 */
export const pctText = (n: number): string => `${n}%`

/** 最近幾集的訂閱曲線：引擎的 log 只記每一集的訂閱增減，所以從現在的訂閱往回推（只算每一集的變化，不含每週的流失與成長）。 */
export function subsCurve(log: readonly Pick<Episode, 'subs'>[], now: number): number[] {
  const out: number[] = [now]
  let v = now
  for (let i = log.length - 1; i >= 0; i--) { v -= log[i]!.subs; out.unshift(v) }
  return out
}
/** 曲線轉成 SVG polyline 的點（0～100 × 0～30） */
export function curvePoints(values: readonly number[]): string {
  if (values.length < 2) return ''
  const lo = Math.min(...values)
  const hi = Math.max(...values)
  return values.map((v, i) => `${(i / (values.length - 1)) * 100},${28 - ((v - lo) / Math.max(1, hi - lo)) * 26}`).join(' ')
}

/** 推薦權重的七格（−3～+3） */
export const RECO_CELLS = [-3, -2, -1, 0, 1, 2, 3] as const

/** 一筆最近的集數是哪一天 */
export const episodeDay = (e: Pick<Episode, 'at'>): number => fromMinutes(e.at).day

/** 可支領額度的條：公帳裡的錢是整條，額度內（拿了沒代價）的是實色，其餘（超過額度才拿得到）是斜紋。引擎只給現在剩的額度，已經拿掉的部分它沒有記。 */
export function quotaBar(cred: number, quota: number): { free: number; over: number } {
  const free = Math.max(0, Math.min(cred, quota))
  return { free, over: Math.max(0, cred - free) }
}

/** 每週結算的每一行（引擎記的那一拍的 tag）寫成哪一類（帳單對話框的「頻道這一週」） */
export const WEEKLY_TAG: Record<string, string> = {
  'channel.sponsor': '撥款', 'channel.wage': '薪水', 'channel.unpaid': '薪水', 'channel.source': '線人', 'channel.loss': '流失', 'channel.growth': '自然成長', 'channel.reco': '推薦權重',
}
export function weeklyRows(report: { timeline: ReadonlyArray<{ text: string; tag?: string }> } | null): Array<{ label: string; text: string; tag: string }> {
  if (!report) return []
  return report.timeline.flatMap((b) => (b.tag && WEEKLY_TAG[b.tag] ? [{ label: WEEKLY_TAG[b.tag]!, text: b.text, tag: b.tag }] : []))
}
