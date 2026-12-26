// L6 功能 quest：任務點「在哪、幾點」的提示（0g9；A2、A3）。純函式：只讀內容，不 import 別的 L6（人的出沒表、設施的營業時間都照內容的欄位讀）。
//
// - at 跟著人（where: npc）：照那個人的出沒表（內容 npc.haunts）寫「平常：19:00～03:00 在半夢（中城段・北）；……」（每一筆都寫，不截；0ki）。
//   沒寫設施的寫「千本通的街上」；排在店裡、店那時沒開的時段拆出來寫街上（和 npcs 的 resolveHaunt 一致；使用者 2026-12-21）。
//   只讀內容那一筆（存檔裡替他改過出沒表的不算）；沒有出沒表、不是固定的人沒有這一句。
// - at 是街區裡的一間設施：設施有營業時間（那一間的 open，沒寫看種類的 hours），寫「營業 19:00～07:00」；一直開的沒有。
// 時段換成鐘點：清晨從 timeRules.dawnHour 起，每 4 小時一段（核心的 SEGMENT_IDS、SEGMENT_HOURS）。

import type { Kernel, SegmentId } from '../../core'
import { SEGMENT_HOURS, SEGMENT_IDS, isRecord } from '../../core'

type Raw = Record<string, unknown>

const WEEKDAY_TEXT = ['週一', '週二', '週三', '週四', '週五', '週六', '週日'] as const
const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0
const hh = (h: number): string => `${String(((h % 24) + 24) % 24).padStart(2, '0')}:00`

/**
 * 一組時段換成鐘點的字：連續的接成一段「19:00～07:00」，不連續的用「、」接；六段都有、或沒寫是 null（全天，呼叫的人決定寫不寫）。
 * 段與段的順序照時段的圈（清晨、上午、中午、下午、黃金時段、深夜），一段從「前一格沒有」的那一格開始。
 */
export function clockText(k: Pick<Kernel, 'timeRules'>, segments: readonly unknown[] | undefined): string | null {
  const has = SEGMENT_IDS.map((s) => (segments ?? []).includes(s))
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

/** 星期的字（「週六」「週五、週六」）；沒寫或七天都有是空字串。 */
export function weekdayText(days: unknown): string {
  if (!Array.isArray(days)) return ''
  const set = [...new Set(days.filter((d): d is number => typeof d === 'number' && d >= 0 && d <= 6))].sort((a, b) => a - b)
  return set.length === 0 || set.length === 7 ? '' : set.map((d) => WEEKDAY_TEXT[d]).join('、')
}

const nameOfContent = (k: Pick<Kernel, 'content'>, kind: string, id: string): string => {
  const e = k.content.hasKind(kind) ? (k.content.get(kind, id) as { name?: unknown } | undefined) : undefined
  return isText(e?.name) ? e.name : id
}

/** 出沒表一筆寫的設施標記在那一塊街區裡的那一間（寫設施種類、查不到是 null）。 */
function facilityOf(k: Pick<Kernel, 'content'>, block: string | null, facility: string | null): Raw | null {
  if (!block || !facility || !k.content.hasKind('block')) return null
  const b = k.content.get('block', block) as { facilities?: unknown } | undefined
  return b && isRecord(b.facilities) && isRecord(b.facilities[facility]) ? (b.facilities[facility] as Raw) : null
}

/**
 * 出沒表一筆的地點：「設施名（街區名）」（設施寫標記 id 就查那一塊街區的設施，寫種類就用種類名）；
 * 沒寫設施是「街區名的街上」（人在街上走動，要去街上找；使用者 2026-12-21，r47）；只寫區的是區名。street 是當作沒寫設施（那間店那時沒開）。
 */
function hauntPlace(k: Pick<Kernel, 'content'>, h: Raw, street = false): string {
  const district = isText(h.district) ? h.district : null
  const block = isText(h.block) ? h.block : null
  const facility = !street && isText(h.facility) ? h.facility : null
  let fac = ''
  if (facility) {
    const f = facilityOf(k, block, facility)
    fac = f && isText(f.name) ? f.name : nameOfContent(k, 'facility_type', facility)
  }
  if (fac) return `${fac}（${block ? nameOfContent(k, 'block', block) : district ? nameOfContent(k, 'district', district) : ''}）`
  return block ? `${nameOfContent(k, 'block', block)}的街上` : district ? nameOfContent(k, 'district', district) : ''
}

/**
 * 一筆出沒在設施的時段，拆成「店開著」與「店沒開」兩組（和引擎 npcs 的 resolveHaunt 一致：排在沒開的設施的人改站街上；使用者 2026-12-21）：
 * 只拆寫了設施標記、不是顧店（post: host）、那一間有營業時段（open.time，沒寫看種類的 hours）而且不限星期的；其他回 null（照舊一列）。
 */
function splitByHours(k: Pick<Kernel, 'content'>, h: Raw): { open: string[]; closed: string[] } | null {
  if (h.post === 'host') return null
  const f = facilityOf(k, isText(h.block) ? h.block : null, isText(h.facility) ? h.facility : null)
  if (!f) return null
  const type = isText(f.type) && k.content.hasKind('facility_type') ? (k.content.get('facility_type', f.type) as { hours?: unknown } | undefined) : undefined
  const hours = isRecord(f.open) ? f.open : isRecord(type?.hours) ? (type!.hours as Raw) : null
  if (!hours || !Array.isArray(hours.time) || Array.isArray(hours.weekday)) return null
  const segs: string[] = Array.isArray(h.time) && h.time.length > 0 ? h.time.filter(isText) : [...SEGMENT_IDS]
  const open = segs.filter((s) => (hours.time as unknown[]).includes(s))
  const closed = segs.filter((s) => !(hours.time as unknown[]).includes(s))
  return closed.length === 0 ? null : { open, closed }
}

/**
 * 跟著這個人走的提示：「平常：19:00～03:00 在半夢（中城段・北）；…」。沒有出沒表是 undefined。
 * 給了 only（街區 id）只寫他在那一塊的時段（開頭寫了地點的線：別的地方找到他也談不了）；他在那一塊只顧店的回 undefined（營業時間就是他的時段）。
 */
export function npcHint(k: Pick<Kernel, 'content' | 'timeRules'>, npc: string, only?: string): string | undefined {
  const e = k.content.hasKind('npc') ? (k.content.get('npc', npc) as { haunts?: unknown } | undefined) : undefined
  const all = e && Array.isArray(e.haunts) ? e.haunts.filter(isRecord) : []
  const haunts = only === undefined ? all : all.filter((h) => h.block === only)
  if (only !== undefined && haunts.every((h) => h.post === 'host')) return undefined
  const rows: string[] = []
  for (const h of haunts) {
    const day = weekdayText(h.weekday)
    const row = (segs: readonly unknown[] | undefined, street = false): void => {
      const place = hauntPlace(k, h, street)
      if (place) rows.push(`${day ? `${day}的` : ''}${clockText(k, segs) ?? '全天'} 在${place}`)
    }
    const split = splitByHours(k, h)
    if (!split) row(Array.isArray(h.time) ? h.time : undefined)
    else {
      if (split.open.length > 0) row(split.open)
      row(split.closed, true)
    }
  }
  if (rows.length === 0) return undefined
  // 0ki：全部寫出來（以前最多 4 筆、多的用「…」帶過：出沒六處的人，最要緊的時段被截掉，玩家找不到人；畫面會換行）
  return `平常：${rows.join('；')}`
}

/** 街區裡一間設施的營業提示：「營業 19:00～07:00；沒開的時候進不去，這一步要進店才做得了」（後半句只有有小地圖的店，而且人還不在裡面：alreadyIn）；一直開、查不到是 undefined。 */
export function facilityHint(k: Pick<Kernel, 'content' | 'timeRules'>, block: string, marker: string, alreadyIn = false): string | undefined {
  const b = k.content.hasKind('block') ? (k.content.get('block', block) as { facilities?: unknown } | undefined) : undefined
  const f = b && isRecord(b.facilities) && isRecord(b.facilities[marker]) ? (b.facilities[marker] as Raw) : null
  if (!f) return undefined
  const type = isText(f.type) && k.content.hasKind('facility_type') ? (k.content.get('facility_type', f.type) as { hours?: unknown; map?: unknown } | undefined) : undefined
  const open = isRecord(f.open) ? f.open : isRecord(type?.hours) ? (type!.hours as Raw) : null
  if (!open) return undefined
  const clock = clockText(k, Array.isArray(open.time) ? (open.time as SegmentId[]) : undefined)
  const day = weekdayText(open.weekday)
  if (clock === null && day === '') return undefined
  // 有小地圖的店（走上門口不算「在店裡」，要開著才進得去；站在店裡才做得了掛在這一間的任務點）：寫明沒開的時候做不了
  const room = f.map !== undefined ? f.map : type?.map
  const mustEnter = !alreadyIn && room !== undefined && room !== false && room !== null
  return `營業 ${day ? `${day}的` : ''}${clock ?? '全天'}${mustEnter ? '；沒開的時候進不去，這一步要進店才做得了' : ''}`
}
