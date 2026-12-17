/**
 * 收播結算卡（浮在右下）什麼時候自己收掉（0kd-B）。
 * 宿主（委託、戰鬥）結束時引擎替玩家收播，卡片浮在畫面上；玩家離開那一頁（例：委託結算頁按「回到街上」）就算看過了，卡片收掉。
 * 卡片出現的同一刻畫面自己換頁（宿主結束後自動導頁）不算離開：要等卡片出現超過 SETTLE_GRACE_MS。時段直播的對話框裡那一張不浮動，不走這裡。
 */
export const SETTLE_GRACE_MS = 1000

/** 換頁時要不要把卡片收掉：shownAt 是卡片出現的時間，now 是換頁的時間（毫秒） */
export function settleClosesOnLeave(shownAt: number, now: number): boolean {
  return now - shownAt >= SETTLE_GRACE_MS
}
