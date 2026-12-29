/**
 * 「全部顯示」按一次就記住（減量方案；工坊的「進階」與「顯示全部任務」用）：一個地方一個名字，存在這個瀏覽器，不進存檔、不進匯出。
 * 別的畫面要用：自己取一個名字，讀 readShownAll('名字')、寫 writeShownAll('名字', 開不開)；各記各的，互不影響。
 * 私密視窗或擋掉網站資料時讀不到、寫不進去，就當收著，畫面照樣能用。
 */
const KEY = 'cpp.shownAll'

function read(): string[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []
  } catch { return [] }
}
export const readShownAll = (area: string): boolean => read().includes(area)
export function writeShownAll(area: string, on: boolean): void {
  const rest = read().filter((x) => x !== area)
  try { localStorage.setItem(KEY, JSON.stringify(on ? [...rest, area] : rest)) } catch { /* 存不了就算了 */ }
}
