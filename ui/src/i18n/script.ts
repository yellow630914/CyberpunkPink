// 繁簡不分的比對與提示詞用的逐字轉換（docs/ui/I18N.md 第 2、4 節）：只逐字轉（OpenCC 台灣字形 → 大陸簡體），不換用語。
// 資料與存檔一律繁體；畫面上的名字轉成簡體、玩家在搜尋框輸入簡體時，兩邊轉成簡體再比一次。

import { Converter } from 'opencc-js/t2cn'
import { fixChainChar } from './chainChar'

const toHans = Converter({ from: 'tw', to: 'cn' })
const CJK = /[\u3400-\u9fff\uf900-\ufaff]/

/** 逐字轉成簡體（提示詞與名字比對共用）；沒有中文時原樣傳回 */
export function toSimplifiedText(text: string): string {
  return CJK.test(text) ? toHans(fixChainChar(text)) : text
}

const simpCache = new Map<string, string>()
function simpKey(t: string): string {
  if (t.length > 200) return toSimplifiedText(t)
  let v = simpCache.get(t)
  if (v === undefined) {
    v = toSimplifiedText(t)
    if (simpCache.size > 20000) simpCache.clear()
    simpCache.set(t, v)
  }
  return v
}

/** 搜尋：hay 裡有沒有 q（寫法一樣，或換成簡體之後一樣：輸入簡體也找得到繁體的資料） */
export function textHas(hay: string | null | undefined, q: string): boolean {
  if (!q) return true
  if (!hay) return false
  return hay.includes(q) || simpKey(hay).includes(simpKey(q))
}

/** 在候選的名字裡找同一個名字（寫法一樣優先，再來繁簡不分）；找不到時原樣傳回 */
export function canonicalName(name: string, candidates: Iterable<string>): string {
  const list = [...candidates]
  if (list.includes(name)) return name
  const key = simpKey(name)
  return list.find((c) => simpKey(c) === key) ?? name
}
