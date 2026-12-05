/**
 * 主畫面街區圖的視窗大小（UI-LOG-1；UI.md 3.1 節）：寬螢幕（> 720px）固定 11 × 8，等於一般手機（390px 寬）算出來的那一級；窄螢幕照畫面寬度算（至少 9 × 7、至多 15 × 11），行為和以前一樣。
 * 只是畫面的尺寸，不是規則。
 */
export const MAP_VIEWPORT = { w: 11, h: 8 } as const
/** 手機（720px 以下）的格子邊長估計與左右留白，用來算窄螢幕放得下幾欄 */
const NARROW = 720
const CELL_PX = 30
const GUTTER = 40
/** 格子的最大邊長（px）：11 欄 × 36 ＝ 約 396px，桌機的整張圖和一般手機（390px 寬）看到的差不多大；手機被容器寬度夾住，不受影響 */
export const MAP_MAX_CELL = 36

export function mapViewport(screenWidth: number): { w: number; h: number } {
  if (screenWidth > NARROW) return { w: MAP_VIEWPORT.w, h: MAP_VIEWPORT.h }
  const cols = Math.max(9, Math.min(15, Math.floor((screenWidth - GUTTER) / CELL_PX)))
  return { w: cols, h: Math.max(7, Math.min(11, Math.round(cols * 0.73))) }
}
