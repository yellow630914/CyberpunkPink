/**
 * 全頁的清單（UI 規則 2；右上選單與測試讀這份）。對話框不在路由裡：它們疊在目前的全頁上（stores/ui.ts）。
 * 路由本身在 router.ts（用 hash 路由：dist/ 放在任何路徑底下、直接用靜態伺服器打開都能用）；清單獨立成檔，測試不必建路由。
 */
/** dev：只在開發用的整頁跳轉（直接跳進戰鬥、內海、成人場景這類要有前提才進得去的頁面）；右上的選單在正式遊玩時不列（0ap U20，lib/entry.ts 的 menuPages） */
export interface FullPage { path: string; name: string; legacy?: string; pending?: string; dev?: boolean }

export const FULL_PAGES: FullPage[] = [
  { path: '/title', name: '標題畫面' },
  { path: '/', name: '主畫面與城市地圖' },
  { path: '/home', name: '家園地圖' },
  { path: '/subnet', name: '子網地圖', dev: true },
  { path: '/site', name: '地點：要地與任務區域', dev: true },
  { path: '/outside', name: '牆外：暗礁、深海與群落', dev: true },
  { path: '/commission', name: '委託', dev: true },
  { path: '/combat', name: '現實戰鬥', dev: true },
  { path: '/netcombat', name: '內海戰鬥', dev: true },
  { path: '/opinion', name: '輿論戰', dev: true },
  { path: '/scene', name: '成人場景', dev: true },
  { path: '/newgame', name: '開新局與建角' },
  { path: '/editor', name: '世界編輯器' },
  { path: '/workshop', name: 'AI 工坊' },
]
