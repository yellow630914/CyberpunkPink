/**
 * 直播目標小窗的位置與大小（UI 1.1 的直播容器）：拖出畫面或拉到比最小尺寸還小，放手後夾回畫面內與最小尺寸。
 * 只是視窗幾何，不是遊戲規則。
 */
export interface WinRect { x: number; y: number; w: number; h: number }
export interface WinSize { w: number; h: number }

/** 最小尺寸（和 LiveGoals 的 CSS min-width 同一個數；高度夠放標題列與一行字） */
export const LIVE_WIN_MIN: WinSize = { w: 220, h: 88 }

const clamp = (n: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, n))

/** 把一個小窗夾進畫面：寬高不小於 min、不大於畫面；左上角使整個小窗都在畫面內（畫面比最小尺寸小時貼左上）。 */
export function clampWindow(r: WinRect, view: WinSize, min: WinSize = LIVE_WIN_MIN): WinRect {
  const w = clamp(r.w, min.w, Math.max(min.w, view.w))
  const h = clamp(r.h, min.h, Math.max(min.h, view.h))
  return { x: clamp(r.x, 0, Math.max(0, view.w - w)), y: clamp(r.y, 0, Math.max(0, view.h - h)), w, h }
}

/** 夾完有沒有變 */
export const sameRect = (a: WinRect, b: WinRect): boolean => a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h
