/**
 * 日誌的畫面層（M7-log-ui；M7-plan 9.32 EO、ES 的畫面那一半）：方向、一次畫幾則、捲動的判斷。
 * 只管「怎麼擺、畫多少」，不碰任何遊戲規則；紀錄本身（內容、順序的來源）全是引擎的。
 * 傳進來的紀錄一律是「新的在前」（store 的 `log` 就是這個順序）；方向只決定畫出來時的擺法。
 */

/** 一次畫幾則；按「載入更早的紀錄」再多畫這麼多（照 ElondiaRPG LogView 的 PAGE = 30）。M7-log-ui-2 起兩個數字都可以在設定「顯示」頁調，這是預設 */
export const LOG_PAGE = 30
/** 一次畫幾則、每次多載幾則的範圍（M7-log-ui-2；EZ）：太少要一直按、太多一次畫太久；步進 5 */
export const LOG_PAGE_RANGE = { min: 10, max: 200, step: 5 } as const
/** 存起來的值不認得、超出範圍就夾回來（整數；不是數字用預設） */
export function normalizePage(v: unknown, def = LOG_PAGE): number {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN
  if (!Number.isFinite(n)) return def
  return Math.min(LOG_PAGE_RANGE.max, Math.max(LOG_PAGE_RANGE.min, Math.round(n)))
}
export type LogOrder = 'newTop' | 'newBottom'
export const LOG_ORDERS: ReadonlyArray<{ id: LogOrder; name: string }> = [{ id: 'newTop', name: '新的在最上面' }, { id: 'newBottom', name: '新的在最下面' }]
export const DEFAULT_LOG_ORDER: LogOrder = 'newBottom'
/** 離最新的那一頭多近算「停在最新那邊」（像素）；照 Elondia 的 160 */
export const FOLLOW_SLACK = 160

/** 存起來的值不認得就用預設（舊的存檔沒有這個欄位）；玩家存過的 newTop 照他存的 */
export const normalizeOrder = (v: unknown): LogOrder => (v === 'newTop' || v === 'newBottom' ? v : DEFAULT_LOG_ORDER)

/**
 * 實際要畫幾則：至少是 shown（沒有那麼多就是全部）；寫作中的那一則（序號是新的在前的 index）更舊時，
 * 一路畫到它，寫作中的那一格永遠在畫面裡。沒有寫作中的傳 -1。
 */
export function windowCount(total: number, shown: number, oldestWritingIndex = -1): number {
  const want = Math.max(Math.floor(shown), oldestWritingIndex + 1, 0)
  return Math.min(total, want)
}
/** 按一次「載入更早的紀錄」之後的 shown：在目前畫出的則數上加 more 則（設定的「每次多載幾則」），不超過全部 */
export const shownAfterLoad = (total: number, count: number, more = LOG_PAGE): number => Math.min(total, count + more)
/** 封存的紀錄（M7-log-ui-2）還有幾筆沒畫、標題與按鈕的字 */
export const archiveLabel = (n: number): string => `封存的紀錄（${n} 則）`
export const archiveMoreLabel = (left: number): string => `載入封存的紀錄（還有 ${left} 筆）`
/** 還有幾筆沒畫出來 */
export const olderLeft = (total: number, count: number): number => Math.max(0, total - count)
export const olderLabel = (n: number): string => `載入更早的紀錄（還有 ${n} 筆）`

/** 新的在前的紀錄 → 畫出來的順序：newTop 照原樣取最新的 count 則；newBottom 取同樣那幾則再倒過來（最新的在最後） */
export function layoutEntries<T>(newestFirst: readonly T[], count: number, order: LogOrder): T[] {
  const slice = newestFirst.slice(0, Math.max(0, count))
  return order === 'newBottom' ? slice.reverse() : slice
}

/** 一個矩形的上下緣（視窗座標）：捲動容器的可視範圍、日誌那一塊 */
export interface Band { top: number; bottom: number }
/**
 * 使用者是不是停在最新的那一頭附近（才跟著捲）：
 * newTop：日誌的上緣沒有被捲到可視範圍上方太遠；newBottom：日誌的下緣沒有落在可視範圍下方太遠。
 * 往回翻的使用者（離最新那頭超過 slack）回 false，畫面不拉回。
 */
export function isFollowing(order: LogOrder, view: Band, log: Band, slack = FOLLOW_SLACK): boolean {
  return order === 'newTop' ? log.top >= view.top - slack : log.bottom <= view.bottom + slack
}
/**
 * 要把最新那一頭（日誌的邊，視窗座標的 top）帶進畫面，scrollTop 要動多少（0dy；LogView 的 revealLatest）：
 * newTop 最新在上，邊被捲到可視範圍上方才往上拉；newBottom 最新在下，邊落在可視範圍下方才往下拉；已經看得到就是 0。
 */
export const revealShift = (order: LogOrder, view: Band, edgeTop: number): number =>
  order === 'newTop' ? (edgeTop < view.top ? edgeTop - view.top : 0) : (edgeTop > view.bottom ? edgeTop - view.bottom : 0)
/**
 * 內容長了或短了之後要把 scrollTop 補多少，才能讓錨點留在畫面上原來的位置：
 * 錨點的位置（相對可視範圍上緣）從 before 變成 after，捲動量就加上差。
 */
export const anchorShift = (before: number, after: number): number => after - before

/**
 * 摘要的顯示整理（0as U26）：引擎把轉折、傳聞等句子接成一段，句子本身已帶句號時會變成「。。」，轉折與傳聞是同一句時也會講兩次。
 * 只動顯示：連續的句號收成一個；某一句是另一句的後半（「聽到一則傳聞：X」與「X」）就只留較長的那一句。句子的來源在引擎，這裡不改內容。
 */
export function tidySummary(text: string): string {
  const t = text.replace(/[。.]{2,}/g, '。').replace(/。\s*。/g, '。')
  const parts = t.split(/(?<=。)/).map((x) => x.trim()).filter((x) => x !== '')
  const core = (x: string): string => x.replace(/。$/, '')
  const keep = parts.filter((p, i) => {
    const c = core(p)
    if (c === '') return false
    return !parts.some((q, j) => {
      if (i === j) return false
      const d = core(q)
      return d === c ? j < i : d.length > c.length && (d.endsWith(`：${c}`) || d.endsWith(`:${c}`))
    })
  })
  return keep.join('')
}
