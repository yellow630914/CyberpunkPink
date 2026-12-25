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

/**
 * 視窗的這一邊要畫幾格：地圖只比視窗大一兩格時整邊都畫（格子小一點點），不為了這一兩格把最右、最下的格子（交通站、出口）切在視窗外面
 * （0ir：13 × 9 的街區在 11 × 8 的視窗裡，站在 (11,6) 的輕軌站要走到右邊才看得到、點不到）。比這大的地圖照舊捲動：
 * 捲到盡頭時視窗貼邊（原點最大是 地圖 − 視窗，最右、最下一格一定在裡面）。
 */
export const EDGE_SLACK = 2
export const fitSpan = (mapSize: number, view: number, slack: number = EDGE_SLACK): number => (mapSize <= view + slack ? mapSize : view)

/** 視窗這一邊從第幾格畫起：要看的那一格盡量在中間，靠邊貼邊 */
export const viewStart = (center: number, mapSize: number, view: number): number => Math.max(0, Math.min(mapSize - view, center - Math.floor((view - 1) / 2)))

/** 用手指點的家園格子至少這麼大（px）；格子之間另外有 2px 的縫 */
export const HOME_MIN_CELL = 32
const HOME_PITCH = HOME_MIN_CELL + 2
/** 家園地圖的視窗：寬 width、高 height 的地方放得下幾格；整張放得下時 fitSpan 畫整張 */
export const homeViewport = (width: number, height: number): { w: number; h: number } => ({ w: Math.max(3, Math.floor(width / HOME_PITCH)), h: Math.max(3, Math.floor(height / HOME_PITCH)) })

/** 縮小到這個邊長（px）還不夠，就改成少畫幾列、跟著人捲動 */
export const FIT_MIN_CELL = 24
const FIT_MIN_ROWS = 5
/**
 * 地圖加方向鍵要一次看得到（fix-v016 S7 續）：寬 width、高 height 的地方放 cols × rows 格。
 * 放得下照原樣；差一點的縮小格子（回傳高度上限）；縮到 FIT_MIN_CELL 還不夠的，格子照原本的大小、少畫幾列。
 */
export function fitRows(cols: number, rows: number, maxCell: number, width: number, height: number): { rows: number; maxHeight: number | null } {
  const cell = Math.min(maxCell, width / cols)
  if (width <= 0 || height <= 0 || cell * rows <= height) return { rows, maxHeight: null }
  if (height / rows >= Math.min(cell, FIT_MIN_CELL)) return { rows, maxHeight: height }
  return { rows: Math.min(rows, Math.max(FIT_MIN_ROWS, Math.floor(height / cell))), maxHeight: null }
}
