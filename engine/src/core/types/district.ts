// L0 型別：區域狀態在存檔裡的樣子（DOWNTIME 第 6 節；dev/adr/0025；dev/work/M7-district-state.md）。
//
// 每週隨機的那一份**不存**：它只看存檔種子、區、第幾週，查的時候現算（core/rules/district.ts 的 districtStates）。
// 存檔只記兩樣：別人加上去的（事件、委託的餘波、輿論戰、城市的大事），與提早結束的隨機狀態。

/** 加上去的一筆區域狀態。時間都是總分鐘數（第 1 天 00:00 是 0）。 */
export interface DistrictStateInst {
  /** a<流水號>：同一份存檔裡不重複 */
  key: string
  /** 狀態的 id（內容種類 district_state） */
  state: string
  district: string
  /** 從什麼時候起（含）到什麼時候（不含） */
  from: number
  until: number
  /** 誰加的：event（事件與任務的效果 district_state）、commission（委託的餘波）、city（城市的大事）、system……；給畫面分組，不影響規則 */
  source: string
  /** 狀態的變數（例：斷貨的 category、抗議的 faction、封鎖的 bridge）；沒寫的由狀態的 vars 擲 */
  vars?: Record<string, string>
  /** 只在這幾塊街區生效（沒寫是整區） */
  blocks?: string[]
  /** 給玩家看的「為什麼」：一句話 */
  why?: string
}

/** state.districts：沒有這個欄位等於空的（舊存檔、從來沒加過）。 */
export interface DistrictStateLog {
  added: DistrictStateInst[]
  /** 提早結束的隨機狀態：key（r<週>:<區>:<第幾個>）→ 結束的那一刻 */
  ended: Record<string, number>
  /** 下一筆加上去的流水號 */
  seq: number
}
