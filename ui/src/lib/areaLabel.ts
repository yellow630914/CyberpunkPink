/**
 * 地圖上房間名放哪一格（家園；fix-v016 S7 續）：預設在房間看得到的那一塊的左上角；那裡有家具時，換到同一個房間裡不蓋到家具的地方，
 * 找不到整塊空的就至少不蓋到家具中間的圖示，再沒有才照原樣放左上角。單位都是格（可以有小數）。只是畫面的擺法，不是規則。
 */
export interface Box { x: number; y: number; w: number; h: number }

const hit = (a: Box, b: Box): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
/** 家具的圖示佔的那一塊：在家具正中間，邊長 icon 格（不超過家具自己） */
const iconOf = (o: Box, icon: number): Box => { const w = Math.min(icon, o.w), h = Math.min(icon, o.h); return { x: o.x + (o.w - w) / 2, y: o.y + (o.h - h) / 2, w, h } }

/** room：房間看得到的那一塊；tag：標籤的寬高；icon：圖示的邊長。free 是 false 代表怎麼放都會蓋到圖示 */
export function labelSpot(room: Box, tag: { w: number; h: number }, things: readonly Box[], icon: number): { x: number; y: number; free: boolean } {
  const xs = [...Array(Math.max(1, Math.floor(room.w - tag.w) + 1)).keys()].map((i) => room.x + i)
  const ys = [...Array(Math.max(1, Math.floor(room.h - tag.h) + 1)).keys()].map((i) => room.y + i)
  const clear = (blocks: readonly Box[]): { x: number; y: number } | undefined => {
    for (const y of ys) for (const x of xs) if (!blocks.some((b) => hit({ x, y, ...tag }, b))) return { x, y }
    return undefined
  }
  const at = clear(things) ?? clear(things.map((o) => iconOf(o, icon)))
  return at ? { ...at, free: true } : { x: room.x, y: room.y, free: false }
}
