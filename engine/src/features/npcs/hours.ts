// L6 功能 npcs：一間設施現在開不開、營業時間怎麼寫（0jj；說話面板的指路句要說「店現在沒開」）。
// 營業時間是 world 的設施資料（街區 facilities[標記].open，沒寫看種類 facility_type.hours）；npcs 不 import world，照內容的欄位讀，
// 規矩與說法和 world 的 facilityOpen／hoursText 一字不差（門口灰掉的那句與這裡同一份；engine/tests/features/0jj-closed-hint.test.ts 逐間比對）。

import type { GameState, Kernel, SegmentId } from '../../core'
import { SEGMENT_HOURS, SEGMENT_IDS, isRecord, segmentOf, segmentWeekdayOf } from '../../core'

type Cx = Pick<Kernel, 'content' | 'timeRules'>

const SEGMENT_TEXT: Record<SegmentId, string> = { dawn: '清晨', morning: '上午', noon: '中午', afternoon: '下午', prime: '黃金時段', late: '深夜' }
const WEEKDAY_TEXT = ['週一', '週二', '週三', '週四', '週五', '週六', '週日'] as const

interface Open { time?: unknown; weekday?: unknown }

/** 一圈上的值切成連續的段（每段從「前一格沒有」的那一格開始）：一格寫名字，兩格以上寫「起～迄」，段之間用「、」。 */
function ringText(has: boolean[], names: readonly string[]): string {
  const n = has.length
  const parts: string[] = []
  for (let i = 0; i < n; i++) {
    if (!has[i] || has[(i + n - 1) % n]) continue
    let end = i
    while (has[(end + 1) % n]) end += 1
    parts.push(end === i ? names[i]! : `${names[i]!}～${names[end % n]!}`)
  }
  return parts.join('、')
}

function clockText(has: boolean[], dawnHour: number): string {
  const n = has.length
  const hh = (i: number): string => `${String((((dawnHour + SEGMENT_HOURS * i) % 24) + 24) % 24).padStart(2, '0')}:00`
  const parts: string[] = []
  for (let i = 0; i < n; i++) {
    if (!has[i] || has[(i + n - 1) % n]) continue
    let end = i
    while (has[(end + 1) % n]) end += 1
    parts.push(`${hh(i)}～${hh(end + 1)}`)
  }
  return parts.join('、')
}

/** 營業時段的字（同 world 的 hoursText，帶鐘點）：「黃金時段～深夜（19:00～03:00）」；時段沒寫或六個都有是「全天」；星期沒寫或七天都有不寫。 */
export function hoursLabel(k: Pick<Kernel, 'timeRules'>, h: Open | undefined): string {
  const times: unknown[] = Array.isArray(h?.time) ? h.time : []
  const days: unknown[] = Array.isArray(h?.weekday) ? h.weekday : []
  const timeHas = SEGMENT_IDS.map((s) => times.includes(s))
  const timeAll = timeHas.every(Boolean) || !timeHas.some(Boolean)
  const timeText = timeAll ? '全天' : `${ringText(timeHas, SEGMENT_IDS.map((s) => SEGMENT_TEXT[s]))}（${clockText(timeHas, k.timeRules.dawnHour)}）`
  const dayHas = WEEKDAY_TEXT.map((_, i) => days.includes(i))
  if (dayHas.every(Boolean) || !dayHas.some(Boolean)) return timeText
  const dayText = ringText(dayHas, WEEKDAY_TEXT)
  return timeAll ? `${dayText}全天` : `${dayText}的${timeText}`
}

/** 設施（街區 facilities 的一筆）的營業時間：那一間寫了 open 就用它，沒寫用種類的 hours；都沒寫是 undefined（全天）。 */
function hoursOf(k: Cx, f: Record<string, unknown>): Open | undefined {
  if (f.open !== undefined) return isRecord(f.open) ? (f.open as Open) : undefined
  const type = typeof f.type === 'string' && k.content.hasKind('facility_type') ? (k.content.get('facility_type', f.type) as { hours?: unknown } | undefined) : undefined
  return isRecord(type?.hours) ? (type!.hours as Open) : undefined
}

/** 這間設施現在沒開時的營業時間字（「黃金時段～深夜（19:00～03:00）」）；開著、沒寫營業時間都是 null（規矩同 world 的 facilityOpen）。 */
export function closedHoursNow(k: Cx, state: GameState, f: Record<string, unknown>): string | null {
  const o = hoursOf(k, f)
  if (!o) return null
  if (Array.isArray(o.time) && !o.time.includes(segmentOf(state.time, k.timeRules))) return hoursLabel(k, o)
  if (Array.isArray(o.weekday) && !o.weekday.includes(segmentWeekdayOf(state.time, k.timeRules))) return hoursLabel(k, o)
  return null
}
