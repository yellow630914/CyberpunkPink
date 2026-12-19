import { fromMinutes } from '@engine/src'
import type { ChannelGrade, ChannelRole, ChannelTier, Episode } from '@engine/src/features/channel'
import { pctOf, signed } from './format'
export const pctText = pctOf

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
/** 製作帶著開一集的加值句（數字是規則表 producer 的，不寫死） */
export const producerBonusText = (p: { bonus: number; media_bonus: number }): string => `檢定 ${signed(p.bonus)}（對方是主播或偶像的路數 ${signed(p.media_bonus)}）`
/** 空的位子怎麼補（UI 6.2：空的寫怎麼補）；數字讀規則表 */
export const roleHow = (role: ChannelRole, rules: { producer: { bonus: number; media_bonus: number } }): string => ({
  producer: `請名冊上的人或認識的人坐上來：開一集時帶著對方，${producerBonusText(rules.producer)}。`,
  source: '請一個人當線人：每週帶回一段素材（要領得到薪水）。',
  pr: '請一個人當公關：危機事件發生時由對方出面。',
})[role]
export const GEAR_CLASS_ORDER = ['lens', 'mic', 'light', 'edit', 'stream'] as const
export const GEAR_TEXT: Record<(typeof GEAR_CLASS_ORDER)[number], string> = { lens: '鏡頭', mic: '收音', light: '燈光', edit: '剪輯機', stream: '串流' }
export const GEAR_GRADE_TEXT = ['', '消費級', '專業級', '企業級'] as const

/** 一個有正負號的數字（變化用） */
export const money = (n: number): string => n.toLocaleString('en-US')
/** 機率（引擎給的百分比整數）寫成字 */

/**
 * 最近幾集的訂閱曲線（log 由舊到新）：每一集引擎記了「開完之後的訂閱」（subs_after）就直接用它（含每週的流失與成長）；
 * 沒記的（舊存檔）從後面的值往回推（只算每一集的變化）。最後一點一定是現在的訂閱。
 */
export function subsCurve(log: readonly Pick<Episode, 'subs' | 'subs_after'>[], now: number): number[] {
  const after: number[] = new Array(log.length)
  let v = now
  for (let i = log.length - 1; i >= 0; i--) {
    after[i] = log[i]!.subs_after ?? v
    v = after[i]! - log[i]!.subs
  }
  const out = log.length > 0 ? [v, ...after] : []
  if (out[out.length - 1] !== now) out.push(now)
  return out.length > 0 ? out : [now]
}
/** 曲線轉成 SVG polyline 的點（0～100 × 0～30） */
export function curvePoints(values: readonly number[]): string {
  if (values.length < 2) return ''
  const lo = Math.min(...values)
  const hi = Math.max(...values)
  return values.map((v, i) => `${(i / (values.length - 1)) * 100},${28 - ((v - lo) / Math.max(1, hi - lo)) * 26}`).join(' ')
}

/** 推薦權重的格子：引擎給的範圍（reco_range）每一整數一格，由小到大 */
export const recoCells = (r: { min: number; max: number }): number[] => { const out: number[] = []; for (let n = r.min; n <= r.max; n++) out.push(n); return out }

/** 一筆最近的集數是哪一天 */
export const episodeDay = (e: Pick<Episode, 'at'>): number => fromMinutes(e.at).day

/** 每週結算的每一行（引擎記的那一拍的 tag）寫成哪一類（帳單對話框的「頻道這一週」） */
export const WEEKLY_TAG: Record<string, string> = {
  'channel.sponsor': '撥款', 'channel.wage': '薪水', 'channel.unpaid': '薪水', 'channel.source': '線人', 'channel.loss': '流失', 'channel.growth': '自然成長', 'channel.reco': '推薦權重',
}
export function weeklyRows(report: { timeline: ReadonlyArray<{ text: string; tag?: string }> } | null): Array<{ label: string; text: string; tag: string }> {
  if (!report) return []
  return report.timeline.flatMap((b) => (b.tag && WEEKLY_TAG[b.tag] ? [{ label: WEEKLY_TAG[b.tag]!, text: b.text, tag: b.tag }] : []))
}

export { signed }
