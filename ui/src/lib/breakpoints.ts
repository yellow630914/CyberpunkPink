/**
 * 斷點的唯一來源（UI.md 2.3 節）。樣式寫 `@media (--bp-phone)`，程式用 matchMedia 查同一條字串：
 * vite.config.ts 的 PostCSS 外掛（bpMedia）把下面的名字換成條件。只是畫面的尺寸，不是規則。
 */
export const BREAKPOINTS = {
  /** 手機版面（單欄加底部分頁、整頁視窗）：窄畫面，或很矮的觸控畫面（手機橫放） */
  '--bp-phone': '(max-width: 720px), (max-height: 500px) and (pointer: coarse)',
  /** 手機橫放：手機版面裡，高度比寬度更缺的那一種 */
  '--bp-phone-low': '(max-height: 500px) and (pointer: coarse)',
  /** 地圖那幾頁（主畫面、子網、地點、牆外）收成較少欄 */
  '--bp-map-narrow': '(max-width: 1180px)',
  /** 戰鬥的手機版面（敵上我下）：八格排成一列要到這個寬度以上，名字才看得到；成人場景收成一欄也用這個寬度 */
  '--bp-battle-phone': '(max-width: 1100px)',
  /** 用手指點的畫面（和大小無關）：按鈕放大、不寫按鍵、先預覽再做 */
  '--bp-touch': '(hover: none), (pointer: coarse)',
} as const
export type Breakpoint = keyof typeof BREAKPOINTS

/** 樣式裡的名字換成條件；不認得的名字原樣留著（測試會抓） */
export const expandMedia = (params: string): string => params.replace(/\((--bp-[a-z-]+)\)/g, (all, name: string) => BREAKPOINTS[name as Breakpoint] ?? all)
/** 給 vite 的 PostCSS 外掛 */
export const bpMedia = { postcssPlugin: 'bp-media', AtRule: { media: (rule: { params: string }) => { const to = expandMedia(rule.params); if (to !== rule.params) rule.params = to } } }

export const mediaOf = (name: Breakpoint): MediaQueryList | null => (typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia(BREAKPOINTS[name]) : null)
/** 現在是不是手機版面（沒有 matchMedia 的環境照桌機） */
export const isPhone = (): boolean => !!mediaOf('--bp-phone')?.matches
/** 現在是不是用手指點（沒有 matchMedia 的環境照滑鼠） */
export const isTouch = (): boolean => !!mediaOf('--bp-touch')?.matches
/** 說明後面的按鍵「（Esc）」：用手指點的畫面不寫 */
export const withKey = (text: string, key: string): string => (isTouch() ? text : `${text}（${key}）`)
