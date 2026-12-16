// 系列的顯示用字（0cs-3D）：只放名稱對照與排序，不判斷任何規則（哪些系列可見、成員什麼狀態都是引擎的 features/series）。

export const SERIES_KIND_NAME: Record<string, string> = {
  story: '故事系列',
  legend: '傳奇系列',
  commission_series: '委託系列',
  life: '生活系列',
  contract: '契約系列',
}
/** 種類的排列順序（沒列到的接在最後） */
export const SERIES_KIND_ORDER = ['story', 'legend', 'commission_series', 'life', 'contract']
/** 備忘錄「任務」頁在任務日誌之外另列的種類：故事與傳奇系列就是任務日誌裡的一條線一組，不重複 */
export const SERIES_EXTRA_KINDS = ['commission_series', 'life', 'contract']

export const MEMBER_TYPE_NAME: Record<string, string> = { quest: '任務', commission: '委託', event: '事件', lead: '線索' }
export const MEMBER_STATUS_NAME: Record<string, string> = {
  active: '進行中', waiting: '等你去接', done: '完成', failed: '失敗', seen: '見過了', known: '已得知', gone: '線索過期',
}

export const kindName = (k: string): string => SERIES_KIND_NAME[k] ?? k
export const kindRank = (k: string): number => { const i = SERIES_KIND_ORDER.indexOf(k); return i < 0 ? SERIES_KIND_ORDER.length : i }
