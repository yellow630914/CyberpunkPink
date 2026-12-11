import { CLASS_NAME } from '@engine/src/features/security'
import { GENDER_NAME } from './engineView'

/**
 * 建角「出身」那一步的說明卡（UI-formal-2）：名稱、說明、起始身分與住處、白給的東西、建議組合，全部讀引擎現在的 origin 內容
 * （正式世界是正式包的 origin；示意世界是示意包補了 kit_free、suggested 的 origin），介面不再另寫一份出身的字。
 * 只是把引擎給的資料排成字；不判斷能不能選、價格、點數（那些是引擎的）。
 */
export interface OriginSource {
  id: string
  name: string
  line: string
  status: string
  /** 身分後面的附註（選填，只給人看；引擎不讀；FIX-demo） */
  class_note?: string
  home: string
  kit_free?: Array<{ id: string; qty?: number; gender?: string[] }>
  suggested?: { bridge?: string | null; cyber?: Array<{ blueprint: string; side?: 'l' | 'r' }>; gear?: Array<{ id: string; qty?: number }> }
}
export interface OriginCard {
  id: string
  name: string
  line: string
  /** 起始身分的說法（引擎的身分名：市民、無籍…） */
  status: string
  /** 附註：出身資料的 class_note 原樣；沒寫是空字串（出身卡在「起始身分」下另起一行，標題「附註」） */
  note: string
  home: string
  /** 出身白給的東西：「名字×數量」 */
  kitFree: string[]
  /** 建議組合：橋、其他義體、裝備各一列（沒寫的不列） */
  suggested: Array<{ label: string; items: string[] }>
  /** 開局送、已經擺在家裡的家具（FIX-start-bed 的 start_furniture）：名字（內容查；查不到顯示 id） */
  startFurniture: string[]
}
/** 東西可能是物品、設計圖、甲板（construct）或外觀（skin）：照這個順序找名字，都沒有就顯示 id */
export const ITEM_KINDS = ['item', 'blueprint', 'construct', 'skin'] as const
/** 性別的叫法和建角性別選單同一張表（TS、偽娘（含男娘）；0i7：不再各叫各的） */
const GENDER_LABEL: Record<string, string> = GENDER_NAME
/** 依性別給的白給（0hu-2）：名字後面註明給哪幾個性別 */
const withGender = (text: string, gender?: string[]): string => (gender?.length ? `${text}（${gender.map((g) => GENDER_LABEL[g] ?? g).join('、')}）` : text)
const withQty = (name: string, qty?: number): string => (qty !== undefined && qty > 1 ? `${name}×${qty}` : name)

export function originCard(o: OriginSource, nameOf: (id: string) => string | undefined, startFurniture: readonly string[] = []): OriginCard {
  const nm = (id: string): string => nameOf(id) ?? id
  const sg = o.suggested
  const suggested: OriginCard['suggested'] = []
  if (sg?.bridge) suggested.push({ label: '橋', items: [nm(sg.bridge)] })
  if (sg?.cyber?.length) suggested.push({ label: '義體', items: sg.cyber.map((c) => nm(c.blueprint)) })
  if (sg?.gear?.length) suggested.push({ label: '裝備', items: sg.gear.map((g) => withQty(nm(g.id), g.qty)) })
  return {
    id: o.id, name: o.name, line: o.line, home: o.home,
    status: (CLASS_NAME as Record<string, string>)[o.status] ?? o.status,
    note: o.class_note ?? '',
    kitFree: (o.kit_free ?? []).map((k) => withGender(withQty(nm(k.id), k.qty), k.gender)),
    suggested,
    startFurniture: startFurniture.map(nm),
  }
}
