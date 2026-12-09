import { slotName } from './gearView'

/**
 * 建角第 9 步「錢與裝備」清單的排序與篩選（FIX-ui-3 0c）。只整理與排序：價格、點數、部位、曝露度、買不買得到都是引擎目錄給的（creationCatalog 的列），
 * 這裡不判斷。部位的順序照引擎的穿著格順序（WEAR_SLOTS 加飾品格、攜帶格），沒有部位的排在最後。
 */

/** 清單的一張卡要的欄位（GearStep 的 Card 的子集） */
export interface PickCard { id: string; name: string; grade: number; points: number; price: number; slots: string[]; exposure?: number; block: string | null }

export type PickSort = 'default' | 'slot' | 'price' | 'exposure'
export const PICK_SORTS: ReadonlyArray<{ id: PickSort; name: string }> = [
  { id: 'default', name: '預設（等級、價錢）' }, { id: 'slot', name: '部位' }, { id: 'price', name: '價格（低到高）' }, { id: 'exposure', name: '曝露度（高到低）' },
]

export interface PickFilter {
  /** 部位：空字串是全部 */
  slot: string
  /** 曝露度：null 是全部；數字是只留那一級（只有寫了曝露度的卡才有） */
  exposure: number | null
  /** 只看現在買得到的（引擎的 block 是 null） */
  onlyAvailable: boolean
}
export const NO_FILTER: PickFilter = { slot: '', exposure: null, onlyAvailable: false }
export const isFiltered = (f: PickFilter): boolean => f.slot !== '' || f.exposure !== null || f.onlyAvailable

/** 部位的順序：穿著格、飾品格、攜帶格（引擎的格子 id，由呼叫的人傳進來，免得這裡重複一份） */
export function slotRank(order: readonly string[], c: Pick<PickCard, 'slots'>): number {
  const ranks = c.slots.map((s) => order.indexOf(s)).filter((i) => i >= 0)
  return ranks.length ? Math.min(...ranks) : order.length
}

/** 篩選後排序。穩定：同分的照原本（引擎的）順序。 */
export function arrange<T extends PickCard>(cards: readonly T[], sort: PickSort, filter: PickFilter, slotOrder: readonly string[]): T[] {
  const kept = cards.filter((c) =>
    (filter.slot === '' || c.slots.includes(filter.slot)) &&
    (filter.exposure === null || c.exposure === filter.exposure) &&
    (!filter.onlyAvailable || c.block === null))
  const idx = new Map(cards.map((c, i) => [c.id, i] as const))
  const key = (c: T): number => (sort === 'slot' ? slotRank(slotOrder, c) : sort === 'price' ? c.price : sort === 'exposure' ? -(c.exposure ?? -1) : 0)
  return [...kept].sort((a, b) => key(a) - key(b) || idx.get(a.id)! - idx.get(b.id)!)
}

/** 篩選用的部位選單：這一批卡裡出現過的部位，照穿著格順序 */
export function slotChoices(cards: readonly Pick<PickCard, 'slots'>[], slotOrder: readonly string[]): Array<{ id: string; name: string }> {
  const seen = new Set(cards.flatMap((c) => c.slots))
  return [...seen].sort((a, b) => (slotOrder.indexOf(a) < 0 ? 99 : slotOrder.indexOf(a)) - (slotOrder.indexOf(b) < 0 ? 99 : slotOrder.indexOf(b))).map((id) => ({ id, name: slotName(id) }))
}

/** 篩選用的曝露度選單：這一批卡裡出現過的級數，小到大 */
export function exposureChoices(cards: readonly Pick<PickCard, 'exposure'>[]): number[] {
  return [...new Set(cards.flatMap((c) => (c.exposure === undefined ? [] : [c.exposure])))].sort((a, b) => a - b)
}

/** 這張卡選了之後會把誰換下來（同類同部位已經有的）：引擎的 owned 列（出身白給的在前、這一次選的依序在後）裡，同類而且部位重疊的 */
export interface OwnedLike { id: string; name: string; category: string; slots?: string[]; from: 'kit' | 'pick' }
export function replacedBy(c: { id: string; category: string; slots: string[] }, owned: readonly OwnedLike[], wearable: ReadonlySet<string>): OwnedLike[] {
  return owned.filter((o) => o.id !== c.id && (c.slots.length && o.slots?.length ? o.category === c.category && c.slots.some((s) => o.slots!.includes(s)) : wearable.has(c.category) && o.category === c.category))
}
