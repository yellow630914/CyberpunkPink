/**
 * 戰鬥打完回哪一頁（0fv）。網址的 from 只是「從哪一頁被帶進來」的提示：讀檔從標題進來、重新整理、深連結都會給出沒有意義的值
 * （/title、/combat、/scene…），所以這裡只收「真的是一頁玩的畫面」的 from，其餘照引擎的狀態決定：
 * 引擎還有進行中的委託副本（戰敗失敗回到入口時就沒有了）就回委託頁，否則回主畫面。
 * （戰鬥的 origin 沒有「誰發起」這個欄位；副本進行中時世界是鎖在副本裡的，所以看委託還在不在。）
 * 只整理路徑，不判斷規則；規則（委託還在不在、這一場是誰發起的）是引擎的。
 */

/** 不能當作「打完回去」的頁：標題、建角、編輯器、工坊、三個戰場、成人場景 */
export const NOT_A_RETURN = ['/title', '/newgame', '/editor', '/workshop', '/combat', '/netcombat', '/opinion', '/scene'] as const

/** 這個 from 能不能當作打完回去的頁 */
export function usableFrom(from: string | undefined): from is string {
  if (!from || !from.startsWith('/')) return false
  return !NOT_A_RETURN.some((p) => from === p || from.startsWith(`${p}?`) || from.startsWith(`${p}/`))
}

const okFrom = (x: string): boolean => usableFrom(x)

/**
 * 沿著 from 往回拆（0hi）：from 本身是戰鬥頁的網址（「/netcombat?from=/subnet」，待處理的戰敗入口 push 到 /combat 時把當時的整個網址當 from，
 * 換成內海戰場之後 from 就套了一層）時，取它裡面的 from；最多拆四層，拆不出能用的就是主畫面。
 */
export function unwrapFrom(from: string | undefined): string {
  let cur: string = from ?? ''
  for (let i = 0; i < 4; i++) {
    if (okFrom(cur)) return cur
    const q = cur.indexOf('?')
    if (!cur.startsWith('/') || q < 0) return '/'
    cur = new URLSearchParams(cur.slice(q + 1)).get('from') ?? ''
  }
  return '/'
}

export interface BattleReturnState {
  /** 引擎還有進行中的委託副本 */
  commission: boolean
}

/**
 * 現實戰鬥打完回哪一頁。0ew-6：副本在主畫面的副本模式玩，所以委託的戰鬥也回主畫面（不再回委託頁）；
 * commission 欄位留著不影響結果（舊呼叫的形狀不變）。
 */
export function battleReturn(from: string | undefined, _st: BattleReturnState): string {
  return unwrapFrom(from)
}
