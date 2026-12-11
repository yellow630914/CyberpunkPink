/**
 * 子網頁要不要放副本抬頭（0ew-7 第二部分；UI 7.4.2、5 節）：
 * 只有委託的內海面（網內行程的種類是 face.net）而且副本還在、這一段選的是內海面時放；自己潛進去的（挖、迷宮館、永晝園）不放。
 * 能不能撤退、警戒與追蹤度等內容都是 RunHeader 讀引擎，這裡只判斷放不放。
 */

/** 判斷用的欄位（引擎 commissionView 的子集；測試只給這幾個） */
export interface NetHeadView {
  step: string
  faces: ReadonlyArray<{ face: string; chosen: boolean }>
}

export function showRunHeadOnNet(netKind: string | null | undefined, cv: NetHeadView | null | undefined): boolean {
  if (netKind !== 'face.net' || !cv || cv.step === 'done') return false
  return cv.faces.some((f) => f.face === 'net' && f.chosen)
}
