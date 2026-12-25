// L6 功能 fixer：中間人的店現在開不開（0in⑤；LIFE 第 1.1 節、SITES 16.6 節「營業時間」）。
// 店的營業時間是 world 的設施資料（街區 facilities[標記].open，沒寫看種類 facility_type.hours）；fixer 不 import world，照內容的欄位讀、和 world 的 facilityOpen 同一個規矩：
// 時段與星期都要在裡面，沒寫或 `{}` 一直開（星期照時段算，深夜跨過午夜的那一段算前一天）。
// 以前只有走進店裡才查營業時間；委託頁（接案）從街上也進得去，阿蓮下午休息時照樣列案子、接得成。

import type { GameState, Kernel } from '../../core'
import { SEGMENT_HOURS, SEGMENT_IDS, isRecord, segmentOf, segmentWeekdayOf } from '../../core'
import type { FixerEntry } from './model'

const WEEKDAY_TEXT = ['週一', '週二', '週三', '週四', '週五', '週六', '週日'] as const
const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0

interface Open { time?: unknown; weekday?: unknown }
interface ShopAt { name: string; open: Open | undefined; /** 街區 facilities 的標記（F1…）與那一塊街區 */ marker: string; block: string }

/** 這位中間人的店（街區 facilities 裡 npc 是她的那一間；fixer.block 有寫先看那一塊）。找不到是 null。 */
function shopOf(k: Pick<Kernel, 'content'>, fixer: FixerEntry): ShopAt | null {
  if (!k.content.hasKind('block')) return null
  const blocks = fixer.block !== undefined ? [k.content.get('block', fixer.block)] : k.content.list('block')
  for (const b of blocks) {
    const facilities = (b as { facilities?: unknown } | undefined)?.facilities
    const list: Record<string, unknown> = isRecord(facilities) ? facilities : {}
    for (const [marker, f] of Object.entries(list)) {
      if (!isRecord(f) || f.npc !== fixer.npc) continue
      const type = isText(f.type) && k.content.hasKind('facility_type') ? (k.content.get('facility_type', f.type) as { hours?: unknown } | undefined) : undefined
      const open = isRecord(f.open) ? (f.open as Open) : isRecord(type?.hours) ? (type!.hours as Open) : undefined
      return { name: isText(f.name) ? f.name : (fixer.name ?? fixer.id), open, marker, block: String((b as { id?: unknown } | undefined)?.id ?? '') }
    }
  }
  return null
}

/** 主角現在是不是就站在這位中間人自己的店（別人的店裡問她在不在，和她的店沒有關係）。 */
export function atShopOf(k: Pick<Kernel, 'content'>, state: Pick<GameState, 'location'>, fixer: FixerEntry): boolean {
  const shop = shopOf(k, fixer)
  return shop !== null && state.location.block === shop.block && state.location.facility === shop.marker
}

const hh = (h: number): string => `${String(((h % 24) + 24) % 24).padStart(2, '0')}:00`

/** 一組開著的時段換成鐘點的字：連續的接成一段（「19:00～15:00」），不連續用「、」；沒寫或六段都有是 null。 */
function clockOf(k: Pick<Kernel, 'timeRules'>, time: unknown): string | null {
  const has = SEGMENT_IDS.map((s) => Array.isArray(time) && time.includes(s))
  if (!has.some(Boolean) || has.every(Boolean)) return null
  const n = has.length
  const parts: string[] = []
  for (let i = 0; i < n; i++) {
    if (!has[i] || has[(i + n - 1) % n]) continue
    let end = i
    while (has[(end + 1) % n]) end += 1
    parts.push(`${hh(k.timeRules.dawnHour + i * SEGMENT_HOURS)}～${hh(k.timeRules.dawnHour + (end + 1) * SEGMENT_HOURS)}`)
  }
  return parts.join('、')
}

function weekdayOf(days: unknown): string {
  if (!Array.isArray(days)) return ''
  const set = [...new Set(days.filter((d): d is number => typeof d === 'number' && d >= 0 && d <= 6))].sort((a, b) => a - b)
  return set.length === 0 || set.length === 7 ? '' : set.map((d) => WEEKDAY_TEXT[d]).join('、')
}

/**
 * 這位中間人的店現在沒開時給玩家看的原因（「阿蓮雜貨現在沒有開。營業時間：19:00～15:00。」）；開著、沒寫營業時間、查不到店都是 null。
 * 接案頁（board）與站在店門口的 fixersHere 都問它：打烊的店不給案子、也接不了。
 */
export function shopClosedReason(k: Pick<Kernel, 'content' | 'timeRules'>, state: GameState, fixer: FixerEntry): string | null {
  const shop = shopOf(k, fixer)
  const o = shop?.open
  if (!shop || !o) return null
  const timeOk = !Array.isArray(o.time) || o.time.length === 0 || o.time.includes(segmentOf(state.time, k.timeRules))
  const dayOk = !Array.isArray(o.weekday) || o.weekday.length === 0 || o.weekday.includes(segmentWeekdayOf(state.time, k.timeRules))
  if (timeOk && dayOk) return null
  return `${shop.name}現在沒有開。營業時間：${hoursText(k, o)}。`
}

function hoursText(k: Pick<Kernel, 'timeRules'>, o: Open): string {
  const clock = clockOf(k, o.time)
  const days = weekdayOf(o.weekday)
  return days && clock ? `${days}的${clock}` : days ? `${days}全天` : (clock ?? '全天')
}

/** 這位中間人的店的營業時間（「19:00～15:00」）；查不到店或沒寫營業時間是 null。本人不在店裡的原因（fixerAway）接在後面讓玩家知道什麼時候來（0ji）。 */
export function shopHoursText(k: Pick<Kernel, 'content' | 'timeRules'>, fixer: FixerEntry): string | null {
  const o = shopOf(k, fixer)?.open
  return o ? hoursText(k, o) : null
}

/**
 * 店沒寫營業時間（一直開）、可是中間人本人現在不在時，她平常待在這間店的時段（「03:00～15:00、19:00～23:00」；0jn）：讀 npc 的出沒表裡
 * 這一塊街區、這一間設施的幾列，時段合起來；沒有出沒表、沒有對上這間店的列、每一段都可能在別處、或全天都在是 null。接在「現在不在店裡」後面，才不會和地圖寫的「全天」互相矛盾。
 */
export function presenceHoursText(k: Pick<Kernel, 'content' | 'timeRules'>, fixer: FixerEntry): string | null {
  const shop = shopOf(k, fixer)
  if (!shop || !k.content.hasKind('npc')) return null
  const npc = k.content.get('npc', fixer.npc) as { haunts?: unknown } | undefined
  const rows = Array.isArray(npc?.haunts) ? npc!.haunts.filter(isRecord) : []
  const times = new Set<string>()
  const elsewhere = new Set<unknown>()
  for (const h of rows) {
    if (h.block !== shop.block || h.facility !== shop.marker) {
      if (Array.isArray(h.time)) for (const t of h.time) elsewhere.add(t)
      continue
    }
    if (!Array.isArray(h.time)) return null
    for (const t of h.time) if (typeof t === 'string') times.add(t)
  }
  // 同一段時間也可能在別的地方（出沒表抽一處）：那一段不算「平常在店裡」（v016-S6；瑪拉的早上與中午）
  const sure = [...times].filter((t) => !elsewhere.has(t))
  return sure.length > 0 ? clockOf(k, sure) : null
}
