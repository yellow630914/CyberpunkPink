import { COMBAT_ROUTES } from './keys'

/**
 * 自動跳出的視窗（每週帳單、擋路的待處理）現在能不能開：在戰鬥、等著選戰敗、成人場景與場景後的回顧裡都先等，那件事結束再開（v0.1.8）。
 * 還停在戰鬥或場景那幾頁（戰利品、戰敗的面板）也等：離開那一頁會把對話框全關掉，先開了也看不到。
 */
export function popupsWait(eng: { inBattle: boolean; pendingDefeat: unknown; scene: { active(): boolean; debrief(): unknown } }, path: string): boolean {
  return eng.inBattle || !!eng.pendingDefeat || eng.scene.active() || eng.scene.debrief() !== null || COMBAT_ROUTES.has(path) || path === '/scene'
}
