import type { HereOption } from './here'
export { roomCells, roomCorner, pointKey, furnitureSet, walkableKind, spotIn, stepToward } from './home'

/**
 * 家園畫面要的整理（M5-ui-home）：引擎給什麼就顯示什麼；這裡只有版面幾何（哪一格屬於哪間房、人的標記站哪一格）、
 * 格子種類換成畫面的樣式、引擎的入口 id 換成要開的畫面，沒有放得下放不下、用途、舒適度、儲物、機率的判斷。
 */

/** 房間的底色：只用設計代幣（地圖的淡色區域、房名的顏色、側欄的色條） */
export const ROOM_TINTS = ['var(--b)', 'var(--ram)', 'var(--ap)', 'var(--a)', 'var(--sink)', 'var(--ok)'] as const
/** 房間的順序（版面裡 rooms 的順序）決定顏色；不在 rooms 裡的區塊（走廊）沒有顏色 */
export function roomTint(order: readonly string[], zone: string | null | undefined): string | undefined {
  if (!zone) return undefined
  const i = order.indexOf(zone)
  return i < 0 ? undefined : ROOM_TINTS[i % ROOM_TINTS.length]
}

/** 一張圖的格子資料（stores/engine 的 home.layout 的一張圖，或引擎的 gridView 加上 zones） */
export interface SheetCells { w: number; h: number; kinds: ReadonlyArray<ReadonlyArray<string | null>>; zones: ReadonlyArray<ReadonlyArray<string | null>> }

/** GridMap 的一格長什麼樣子 */
export interface HomeCell { kind: string; tint?: string; title?: string; mark?: string }

/** 引擎的格子種類 → 畫面的樣式。沒看過的（null）是空白；家具那一格在底下是地板（家具由 objects 畫在上面）。 */
export function homeCellOf(kind: string | null, zone: string | null | undefined, order: readonly string[]): HomeCell {
  if (!kind) return { kind: 'void' }
  switch (kind) {
    case 'wall': case 'window': return { kind: 'wall' }
    case 'door': case 'door_locked': return { kind: 'door', title: '門' }
    case 'entry': return { kind: 'entrance', title: '大門' }
    default: { const tint = roomTint(order, zone); return { kind: 'room', ...(tint ? { tint } : {}) } }
  }
}

/** 引擎的機率（0～1）寫成百分比 */
export const pct = (chance: number): string => `${Math.round(chance * 100)}%`

/** 工期（分鐘）寫成「N 天」或「N 小時」 */
export function leftText(minutes: number): string {
  if (minutes >= 1440) return `${Math.ceil(minutes / 1440)} 天`
  if (minutes >= 60) return `${Math.ceil(minutes / 60)} 小時`
  return `${Math.max(1, minutes)} 分鐘`
}

/** 引擎的入口 id（hereUses）對應到要開的畫面。店面的入口開店面的分頁（M5-ui-away-shop）。 */
export const USE_NAME: Readonly<Record<string, string>> = { sleep: '睡一覺', stash: '打開箱子', channel: '打開頻道', craft: '組裝', surgery: '自己動刀', dive: '潛入', shop: '在自己的店工作' }

export interface UseHandlers {
  /** 每個入口做不成的原因（引擎的；做得成是 null） */
  reason: (id: string) => string | null
  run: (id: string, item: string | null, furniture: string | null) => void
}
/** 站在家具旁邊的入口轉成「這裡」的選項：同一個入口只列一次，名字加上是哪一件家具 */
export function useOptions(uses: ReadonlyArray<{ id: string; furniture: string | null; item: string | null; name: string }>, h: UseHandlers): HereOption[] {
  const out: HereOption[] = []
  for (const u of uses) {
    const name = USE_NAME[u.id]
    if (!name || out.some((o) => o.id === `use:${u.id}:${u.furniture ?? ''}`)) continue
    out.push({ id: `use:${u.id}:${u.furniture ?? ''}`, name, sub: u.name, reason: h.reason(u.id), run: () => h.run(u.id, u.item, u.furniture) })
  }
  return out
}

/** 家具的圖示（第 2 層的通用圖標，之後換成家具自己的圖）：照它的功能挑 */
const FUNC_ICON: Record<string, string> = {
  bed: 'ic-fac_hotel', seat: 'ic-fac_bar', workbench: 'ic-tool', mechrack: 'ic-fac_garage', surgery: 'ic-fac_clinic', netpod: 'ic-fac_netcafe', stream: 'ic-footage',
  storage: 'ic-cargo', safe: 'ic-cargo', decor: 'ic-fac_shrine', kitchen: 'ic-fac_food', shower: 'ic-fac_hotel',
}
export function furnIcon(funcs: readonly string[]): string {
  for (const f of funcs) if (FUNC_ICON[f]) return FUNC_ICON[f]!
  return 'ic-cargo'
}

/** 擺設時家具的佔地（轉 90、270 度寬高對調）：預覽的方塊大小；放不放得下是引擎的 placeCheck */
export const footOf = (w: number, h: number, rot: number): { w: number; h: number } => (rot === 90 || rot === 270 ? { w: h, h: w } : { w, h })

/** 舒適度一段的效果寫成一句（數字都是引擎規則表的 tiers）：只排字，不算 */
export function tierEffect(t: { recover_pct: number; load_cap: number; composure: number; sink_decay: number; bio_life?: boolean }): string {
  const parts = [`睡一覺回復 +${t.recover_pct}%`, `感載上限 +${t.load_cap}`]
  if (t.composure) parts.push(`定力檢定 +${t.composure}`)
  if (t.sink_decay) parts.push(`沉溺每週多降 ${t.sink_decay}`)
  if (t.bio_life) parts.push('生體件算「好的生活」')
  return parts.join('、')
}

/** 舒適度「?」裡的拆解：引擎 comfortView 的每一項照順序（擁擠是扣掉的量，前面加負號），最後是合計。只排字，不算。 */
export function comfortRows(c: { furniture: number; sets: number; bedrooms: number; built: number; people: number; crowding: number; total: number }): Array<{ key: string; label: string; value: string }> {
  return [
    { key: 'furniture', label: '家具', value: String(c.furniture) },
    { key: 'sets', label: '套組', value: String(c.sets) },
    { key: 'bedrooms', label: '臥室', value: String(c.bedrooms) },
    { key: 'built', label: '住處自帶', value: String(c.built) },
    { key: 'people', label: '住戶與家務', value: String(c.people) },
    { key: 'crowding', label: '擁擠', value: c.crowding > 0 ? `−${c.crowding}` : '0' },
    { key: 'total', label: '合計', value: String(c.total) },
  ]
}
