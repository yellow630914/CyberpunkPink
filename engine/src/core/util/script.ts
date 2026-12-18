// L1 純工具：繁簡不分的比對（docs/art/UI.md 1.1 節「繁簡轉換」；工單 0ks-engine；dev/adr/0129）。
//
// 資料與存檔一律繁體；AI 的輸出語言是簡體時，送出的請求整份逐字轉成簡體（ui/src/i18n/outputScript.ts），AI 回傳的名字、照抄的一段字也是簡體。
// 引擎不帶字典（不 import opencc 或任何套件）：比對鍵（TextFold）由外殼注入——ui 建 Game 時給 GameOptions.textFold（逐字轉成簡體），
// 外殼放在 k.textFold；世界編輯器的純函式（studio）由呼叫的人傳進來。沒注入時只比原文，和以前完全一樣。
// 一律原文先比（寫法一樣的優先），對不上才比比對鍵；比對鍵只用來「認」，存的、顯示的照舊是資料裡的寫法。

/**
 * 比對鍵：把一段字換成比較用的寫法（ui 注入的是逐字轉成簡體）。約定：只換字形，不動英數與標點（id、數字照原樣），
 * 長度最好不變（搜尋的前後文照位置取；不同時只是前後文的位置偏一點）。丟錯或回傳的不是字串時當成沒有這把鍵（原樣）。
 */
export type TextFold = (text: string) => string

/** 只有 ASCII 的字：比對鍵不動它，不必換（搜尋的詞是 id、英文時省掉整份世界的換算）。 */
const ASCII_ONLY = /^[\x00-\x7f]*$/

/** 用比對鍵換一段字（沒有鍵、丟錯、回傳的不是字串都是原樣）。 */
export function foldText(text: string, fold?: TextFold): string {
  if (!fold || ASCII_ONLY.test(text)) return text
  try {
    const v = fold(text)
    return typeof v === 'string' ? v : text
  } catch {
    return text
  }
}

/**
 * q 在 hay 裡的位置：原文先找；找不到、而且 q 不是只有 ASCII 時，兩邊換成比對鍵再找一次。沒有是 -1；q 是空字串是 0。
 * 換過之後找到的位置是比對鍵那一份的位置（長度不變的鍵和原文同一個位置）。
 */
export function textIndexOf(hay: string, q: string, fold?: TextFold): number {
  const at = hay.indexOf(q)
  if (at >= 0 || !fold || ASCII_ONLY.test(q)) return at
  return foldText(hay, fold).indexOf(foldText(q, fold))
}

/** hay 裡有沒有 q（原文，或兩邊換成比對鍵之後）。q 是空字串一律有；hay 沒有字一律沒有。 */
export function textHas(hay: string | null | undefined, q: string, fold?: TextFold): boolean {
  if (!q) return true
  if (!hay) return false
  return textIndexOf(hay, q, fold) >= 0
}

/** 兩段字是不是同一個寫法（原文一樣，或比對鍵一樣）。 */
export function sameText(a: string, b: string, fold?: TextFold): boolean {
  if (a === b) return true
  if (!fold) return false
  return foldText(a, fold) === foldText(b, fold)
}

/**
 * 清單裡名字對得上 name 的那幾筆：名字（nameOf 的回傳，不是字串的不算）和 name 寫法完全一樣的優先；一筆都沒有時，比對鍵一樣的那幾筆。
 * 回傳照清單的順序；name 是空字串回空陣列。要「只有一筆才算」的呼叫的人自己看長度（例：同名的兩塊街區不猜）。
 */
export function matchByName<T>(list: readonly T[], name: string, nameOf: (x: T) => unknown, fold?: TextFold): T[] {
  if (name === '') return []
  const exact = list.filter((x) => nameOf(x) === name)
  if (exact.length > 0 || !fold || ASCII_ONLY.test(name)) return exact
  const key = foldText(name, fold)
  return list.filter((x) => {
    const n = nameOf(x)
    return typeof n === 'string' && n !== '' && foldText(n, fold) === key
  })
}

/** 在候選的名字裡找同一個名字（寫法一樣優先，再來比對鍵一樣的第一個），換成候選的寫法；都對不上時原樣傳回（照 ElondiaRPG 的 canonicalName）。 */
export function canonicalName(name: string, candidates: Iterable<string>, fold?: TextFold): string {
  const list = [...candidates]
  return matchByName(list, name, (c) => c, fold)[0] ?? name
}
