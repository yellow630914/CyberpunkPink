// L6 功能 mech：整備要的東西去哪裡買（零件、整備架、放得下機甲的住處）。只讀內容（shop、shop_type、district、block、residence、item），不寫死店名、不 import 別的功能；
// 內容沒有這幾種時是空的，呼叫的人就不寫那一段。fix-v017 F14：大修缺零件只寫「缺致動器」，玩家在城裡找了半天不知道哪裡有賣。

import type { ContentEntry, Kernel } from '../../core'
import type { Need } from './parts'

type Cx = Pick<Kernel, 'content'>
interface ShopLike extends ContentEntry { name?: string; type?: string; district?: string; block?: string; fixed?: string[]; brand?: string | string[] }
interface ShopTypeLike extends ContentEntry { catalog?: string[]; grade_max?: number; black?: boolean }
interface NamedLike extends ContentEntry { name?: string }

/** 一次最多寫幾間店 */
const MAX_SHOPS = 3

function placeOf(k: Cx, s: ShopLike): string {
  const name = (kind: string, id: string | undefined): string => (id && k.content.hasKind(kind) ? (k.content.get<NamedLike>(kind, id)?.name ?? '') : '')
  return `${name('district', s.district)}${name('block', s.block)}的${s.name ?? s.id}`
}

/** 一般人買得了的店（黑市要資格、掛牌子的原廠直營只賣市民以上，不列）與它的種類。 */
function openShops(k: Cx): Array<{ s: ShopLike; t: ShopTypeLike }> {
  const c = k.content
  if (!c.hasKind('shop') || !c.hasKind('shop_type')) return []
  const types = new Map(c.list<ShopTypeLike>('shop_type').map((t) => [t.id, t]))
  return c.list<ShopLike>('shop').flatMap((s) => {
    const t = s.type === undefined ? undefined : types.get(s.type)
    return t && t.black !== true && s.brand === undefined ? [{ s, t }] : []
  })
}

/** 這一串零件去哪買：賣得齊的店先寫，同一塊街區好幾間只寫一間；沒有一間賣得齊時寫賣得最多種的。每天的貨不一定有，所以寫的是「賣這些的店」。 */
export function partShops(k: Cx, needs: readonly Pick<Need, 'type' | 'grade'>[]): string[] {
  const want = [...new Map(needs.map((n) => [n.type, n])).values()]
  if (want.length === 0) return []
  const rows = openShops(k).map(({ s, t }) => {
    const cat = t.catalog ?? []
    return { s, n: want.filter((w) => (t.grade_max ?? 0) >= w.grade && (cat.includes('part') || cat.includes(`part:${w.type}`))).length }
  }).filter((r) => r.n > 0)
  const best = Math.max(0, ...rows.map((r) => r.n))
  const blocks = new Set<string>()
  const out: string[] = []
  for (const r of rows.filter((x) => x.n === best)) {
    if (blocks.has(r.s.block ?? '')) continue
    blocks.add(r.s.block ?? '')
    out.push(placeOf(k, r.s))
    if (out.length >= MAX_SHOPS) break
  }
  return out
}

/** 固定賣這樣東西的店。 */
export const fixedShops = (k: Cx, item: string): string[] => openShops(k).filter(({ s }) => (s.fixed ?? []).includes(item)).map(({ s }) => placeOf(k, s)).slice(0, MAX_SHOPS)

/** 「：哪幾種住處放得下、擺哪一件家具、去哪買」；內容沒有就是空的（只剩「要有自己的車庫」）。 */
export function rackHint(k: Cx): string {
  const c = k.content
  const rack = c.hasKind('item') ? c.list<ContentEntry & { name?: string; furniture?: { function?: unknown } }>('item').find((i) => Array.isArray(i.furniture?.function) && i.furniture.function.includes('mechrack')) : undefined
  const homes = c.hasKind('residence') ? c.list<NamedLike & { garage?: boolean }>('residence').filter((r) => r.garage === true).map((r) => r.name ?? r.id) : []
  if (!rack || homes.length === 0) return ''
  const shops = fixedShops(k, rack.id)
  return `：放得下機甲的住處（${homes.join('、')}）擺上${rack.name ?? rack.id}就是車庫${shops.length ? `，${rack.name ?? rack.id}在${shops.join('、')}買得到` : ''}`
}
