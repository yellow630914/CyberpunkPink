/**
 * 副本模式的判斷與換頁（0ew-5；UI 3.1 節「副本模式」、7.4 節）。
 * 只管「畫面現在該在哪一頁」：有沒有副本、這一段選的是哪一面、副本剛開始或剛結束要去哪。
 * 規則（能不能做、成功率、★ 在哪）都不在這裡，一律讀引擎。
 */

/** inRunMode 讀的欄位（引擎 commissionView 的子集；測試只給這幾個） */
export interface RunModeView {
  step: string
  faces: ReadonlyArray<{ face: string; chosen: boolean }>
}

/**
 * 主畫面現在是不是副本模式：有副本、不是做完了；選面與選路（不管選了哪一面，階段對話框在主畫面跳）都是；
 * 玩的時候只有這一段選的是現實面（meat）才是（內海、輿論面各有自己的頁）。
 */
export function inRunMode(view: RunModeView | null | undefined): boolean {
  if (!view || view.step === 'done') return false
  if (view.step === 'face' || view.step === 'branch') return true
  if (view.step === 'play') return view.faces.some((f) => f.face === 'meat' && f.chosen)
  return false
}

/** 委託從沒有變成有（例如召集頁按「出發」）而且人在委託頁：換到主畫面。其餘 null（不換頁；任務線開出來的本來就在 /） */
export function routeOnRunStart(prevId: string | null | undefined, nextId: string | null | undefined, path: string): string | null {
  if (prevId || !nextId) return null
  return path === '/commission' || path.startsWith('/commission?') ? '/' : null
}

/** 結算頁的網址（中間人的委託另帶 settled=<job id>） */
export const settleRoute = (settledJob: string | null | undefined): string => (settledJob ? `/commission?tab=settle&settled=${encodeURIComponent(settledJob)}` : '/commission?tab=settle')

/**
 * 委託從有變成沒有：最新一份委託報告是做完（commission.finish）或失敗（commission.failed）換到結算分頁；撤退（與其他）留在主畫面，回傳 null。
 */
export function routeOnRunEnd(prevId: string | null | undefined, nextId: string | null | undefined, lastAction: string | null | undefined, settledJob: string | null | undefined): string | null {
  if (!prevId || nextId) return null
  return lastAction === 'commission.finish' || lastAction === 'commission.failed' ? settleRoute(settledJob) : null
}

/** 報告清單裡最新的一份委託報告的 action（commission.*；沒有是 null） */
export function lastCommissionAction(reports: ReadonlyArray<{ action?: string }>): string | null {
  for (let i = reports.length - 1; i >= 0; i--) {
    const a = reports[i]!.action ?? ''
    if (a.startsWith('commission.') && a !== 'commission.breathe') return a
  }
  return null
}

/** 目標狀態列的「走法」一句（引擎 cover 的三種；字是 UI 7.4.2 節的） */
export const COVER_TEXT: Readonly<Record<string, string>> = {
  assault: '強攻：被看到就開打',
  stealth: '潛行：被看到只加警戒',
  talk: '交涉：他們當你是收帳的',
}
