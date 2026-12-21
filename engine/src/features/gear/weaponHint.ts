// 沒有武器的提醒（0fu；K15、K2）：開局可以不選武器（CHARACTER 5.4 節：起始裝備自由選，出身白給的沒有武器），沒選的人戰鬥裡是空手。
// 這裡只做兩件事：從內容找出「買得到武器的店在哪」（資料驅動，世界包換了店就跟著換），與建角第 9 步的提醒句。
// 只讀內容（shop、shop_type、block、district），不 import 別的功能；規格：TRADE 第 2 節（槍店、夜市碼頭的二手武器攤收現金）。

import type { ContentEntry, Kernel } from '../../core'

interface ShopLike extends ContentEntry { name?: string; type?: string; district?: string; block?: string }
interface ShopTypeLike extends ContentEntry { catalog?: string[]; buys?: string[]; cash?: boolean | 'only'; black?: boolean }
interface NamedLike extends ContentEntry { name?: string }

export interface WeaponShop {
  id: string
  /** 店名（例：二手武器攤） */
  name: string
  /** 在哪（區名加街區名，例：舊港夜市碼頭） */
  place: string
  /** 收不收現金（開局的錢全是現金晶片，帳戶是 0；只收帳戶的店第一天買不了） */
  cash: boolean
}

/**
 * 買得到武器的店：賣武器、也收武器的一般店（槍店一類）。黑市（要資格、貴）與原廠直營（只賣市民以上、不收舊品）不算。
 * 收現金的排前面（開局身上只有現金）。內容沒有店或沒有種類時是空的。
 */
export function weaponShops(k: Pick<Kernel, 'content'>): WeaponShop[] {
  const c = k.content
  if (!c.hasKind('shop') || !c.hasKind('shop_type')) return []
  const types = new Map(c.list<ShopTypeLike>('shop_type').map((t) => [t.id, t]))
  const out: WeaponShop[] = []
  for (const s of c.list<ShopLike>('shop')) {
    const t = s.type === undefined ? undefined : types.get(s.type)
    if (!t || t.black === true || !(t.catalog ?? []).includes('weapon') || !(t.buys ?? []).includes('weapon')) continue
    const district = s.district && c.hasKind('district') ? c.get<NamedLike>('district', s.district)?.name ?? '' : ''
    const block = s.block && c.hasKind('block') ? c.get<NamedLike>('block', s.block)?.name ?? '' : ''
    out.push({ id: s.id, name: s.name ?? s.id, place: `${district}${block}`, cash: t.cash === true || t.cash === 'only' })
  }
  return out.sort((a, b) => Number(b.cash) - Number(a.cash))
}

/** 「買得到武器的地方：舊港夜市碼頭的二手武器攤（收現金）。」；內容裡沒有這樣的店時是空字串。 */
export function weaponShopLine(k: Pick<Kernel, 'content'>): string {
  const shops = weaponShops(k)
  if (shops.length === 0) return ''
  return `買得到武器的地方：${shops.map((s) => `${s.place}${s.place ? '的' : ''}${s.name}${s.cash ? '（收現金）' : '（只收帳戶，要先洗錢）'}`).join('、')}。`
}

/**
 * 建角時身上沒有任何武器的提醒（不擋，只是提醒；錢與裝備那一步和別的步驟的側欄都會看到，所以只寫步驟的名字、不寫第幾步：0ll-C）：說清楚開局會空手、沒花的點數去哪、之後到哪買。
 * pointPrice 是每一點換多少現金（limits.gearPointPrice）。
 */
export function noWeaponCreationNote(k: Pick<Kernel, 'content'>, pointPrice: number): string {
  const shops = weaponShopLine(k)
  return `目前沒有武器：開局會空手，戰鬥裡只能打近身、傷害很低。要挑的話，到「錢與裝備」選一把；不挑的話沒花完的點數會換成現金（每點 C$${pointPrice}），之後到槍店買也行（買好到角色的「裝備」頁拿到攜帶格）。${shops}`
}
