/**
 * 成人記號 🔞 只標在選項上（使用者 2026-12-11 裁決，0hg）：結果彈窗與任務日誌不帶它。
 * 選項的名字（label）本來就帶這個記號，引擎照原樣把名字寫進「選了…」；顯示結果與日誌時在這裡拿掉。純顯示整理，不判斷任何規則。
 */
export const ADULT_MARK = /\u{1F51E}️?\s*/gu

/** 拿掉 🔞（連帶後面的空白） */
export function withoutAdultMark(text: string): string {
  return text.replace(ADULT_MARK, '').trim()
}
