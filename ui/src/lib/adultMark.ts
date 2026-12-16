/**
 * 成人記號 🔞 只標在選項上（使用者 2026-12-11 裁決，0hg）：結果彈窗與任務日誌不帶它。
 * 選項的名字（label）本來就帶這個記號時，引擎照原樣把名字寫進「選了…」；顯示結果與日誌時在這裡拿掉。純顯示整理，不判斷任何規則。
 */
export const ADULT_MARK = /\u{1F51E}️?\s*/gu

/** 拿掉 🔞（連帶後面的空白） */
export function withoutAdultMark(text: string): string {
  return text.replace(ADULT_MARK, '').trim()
}

/**
 * 選項上的 🔞（使用者 2026-12-16，0iu-B）：只標「選了會進成人場景」的選項，記號跟著引擎給的 `adult`（任務）／`scene`（事件）旗標走，
 * 不是寫在選項名字上的字。名字已經自己帶了（世界包的作者寫的）就照原樣顯示，不重複加；沒有場景的選項我們不替它加或拿。
 */
export function withAdultMark(text: string, adult: boolean | undefined): string {
  return adult === true && !text.startsWith('\u{1F51E}') ? `\u{1F51E} ${text}` : text
}
