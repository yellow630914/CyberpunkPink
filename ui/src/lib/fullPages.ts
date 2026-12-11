/**
 * 全頁的清單（UI 規則 2；右上選單與測試讀這份）。對話框不在路由裡：它們疊在目前的全頁上（stores/ui.ts）。
 * 路由本身在 router.ts（用 hash 路由：dist/ 放在任何路徑底下、直接用靜態伺服器打開都能用）；清單獨立成檔，測試不必建路由。
 */
/** 全頁的路由清單；右上選單不列（0hq；選單只留存讀檔、設定、帳單、備忘錄、回標題，世界編輯器與 AI 工坊在標題畫面）。0cy：開發跳轉的標記 dev 已拿掉，這些頁面只剩遊戲裡的入口 */
export interface FullPage { path: string; name: string; legacy?: string; pending?: string }

export const FULL_PAGES: FullPage[] = [
  { path: '/title', name: '標題畫面' },
  { path: '/', name: '主畫面與城市地圖' },
  { path: '/subnet', name: '子網地圖' },
  { path: '/site', name: '地點：要地與任務區域' },
  { path: '/outside', name: '牆外：暗礁、深海與群落' },
  { path: '/commission', name: '委託' },
  { path: '/combat', name: '現實戰鬥' },
  { path: '/netcombat', name: '內海戰鬥' },
  { path: '/opinion', name: '輿論戰' },
  { path: '/scene', name: '成人場景' },
  { path: '/newgame', name: '開新局與建角' },
  { path: '/editor', name: '世界編輯器' },
  { path: '/workshop', name: 'AI 工坊' },
]
