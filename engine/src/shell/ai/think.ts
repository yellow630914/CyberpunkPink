// L7 外殼：拿掉回應本文裡的思考（W3，使用者 2026-12-23：AI 的思考一律拿掉，不存成正文，也不妨礙讀 JSON）。
// 部分相容 OpenAI 的服務與本機模型把思考寫在本文裡。只拿掉 <think…> 思考標記包住的部分，其他字不動：這是整理格式，不是審核內容。
// 共用的一份：寫正文（regex.ts 的 processProse）、讀 JSON（tasks.ts 的 parseJsonLoose）、畫面上寫到一半的正文（live.ts 的 shownText）、生圖讀回覆都可以用。

const SELF_CLOSED = /<think[\w-]*\b[^>]*\/>/gi
const BLOCK = /<(think[\w-]*)\b[^>]*>[\s\S]*?<\/\1\s*>/gi
/** 只有收尾（開頭的標籤在模型的樣板裡）：收尾之前的都是思考 */
const CLOSE_ONLY = /^[\s\S]*<\/think[\w-]*\s*>/i
/** 只開了頭沒有收尾（到了輸出上限）：之後的都是思考 */
const OPEN_ONLY = /<think[\w-]*\b[^>]*>[\s\S]*$/i

/** 沒有思考標記的文字原樣回傳（一個字都不改）；有的話拿掉之後把前後的空白修掉。只剩思考的回應回空字串。 */
export function stripThinking(text: string): string {
  const out = text.replace(SELF_CLOSED, '').replace(BLOCK, '').replace(CLOSE_ONLY, '').replace(OPEN_ONLY, '')
  return out === text ? text : out.trim()
}
