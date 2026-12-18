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

/** 快取的上限：世界編輯器的 ⌘K 每打一個字就把整個世界的文字欄位換一次（正式包約兩萬多段不同的中文），快取要裝得下才不會每次重算 */
const CACHE_MAX = 60000
/** 太長的一段（AI 寫的正文之類）不進快取 */
const CACHE_LEN_MAX = 2000
const simpCache = new Map<string, string>()
function simpKey(t: string): string {
  // 沒有中文的不用換，也不佔快取（id、英文、數字）
  if (!CJK.test(t)) return t
  if (t.length > CACHE_LEN_MAX) return toSimplifiedText(t)
  let v = simpCache.get(t)
  if (v === undefined) {
    v = toSimplifiedText(t)
    if (simpCache.size >= CACHE_MAX) simpCache.clear()
    simpCache.set(t, v)
  }
  return v
}

/**
 * 引擎用的比對鍵（0ks-engine；dev/adr/0129）：逐字轉成簡體（有快取）。建 Game 時注入（GameOptions.textFold：AI 回傳的名字、照抄的一段字對資料），
 * 世界編輯器的 ⌘K（searchWorld 的 fold）與任務設計師找人（designerPeopleGroups）也傳它，和這裡的 textHas 是同一把。
 * 只換中文字（英數、標點照原樣），長度不變。
 */
export const textKey = (text: string): string => simpKey(text)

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
