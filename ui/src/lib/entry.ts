import type { Router } from 'vue-router'

/**
 * 啟動的流程：打開遊戲落在標題畫面，沒有進行中的局時不進任何遊戲裡的頁面。
 * 標題、開新局、世界編輯器與 AI 工坊不需要局；其他全頁（主畫面、家園、子網、地點、委託、戰鬥……）要有一局（主角存在）才進得去，沒有就導到 `#/title`。
 * 帶查詢參數的網址（`#/?dialog=shop`、`#/combat?enc=warehouse` 這類測試與截圖用的深連結）不攔：它們直接看墊底的那一局。
 * 只看「有沒有一局」這個旗標，不判斷任何規則。
 */
export const NO_GAME_PAGES: readonly string[] = ['/title', '/newgame', '/editor', '/workshop']
export function entryRedirect(to: { path: string; query: Record<string, unknown> }, hasGame: boolean): string | null {
  if (hasGame || NO_GAME_PAGES.includes(to.path) || Object.keys(to.query).length > 0) return null
  return '/title'
}

/** 讀檔成功之後要去哪：人在標題畫面（還沒有在局裡的頁面）就導到主遊戲畫面；在遊戲中讀檔維持原處（null）。待修清單 0l */
export function afterLoadTarget(path: string): string | null {
  return path === '/title' ? '/' : null
}

/** 註冊進場守衛；hasGame 每次導向時才問（讀檔、開新局之後就變了） */
export function installEntryGuard(r: Router, hasGame: () => boolean): void {
  r.beforeEach((to) => entryRedirect(to, hasGame()) ?? true)
}
