// L6 功能 quest：給 AI 的 <story> 先把遊戲的數字拿掉（待修 0h6；PROMPTS 4 節 H4：擲骰、DC、遊戲機制的數值不寫進文字）。
//
// 任務點的 text、選項與結果的字是寫給玩家在視窗讀的，裡面可以寫「DC 13」「II 級」「×1.5」（UI 3 節：難度與倍率是遊戲裡的詞，不動）；
// 同一段字原樣放進寫正文的 <story>（0cn）時 AI 可能把它抄進正文。所以放進 narration.story 之前（只有放進去的這一份）拿掉三種數字：
//   DC（難度）：「DC 13」「DC −4」連同前面的「的」；
//   級別：「I 級」到「V 級」（括號結尾的「，II 級」整段拿掉、其餘只拿掉「II 級」三個字，名詞留著）；
//   倍率：「×1.5」。
// 玩家在視窗讀到的字、存檔、任務的資料都不動；只處理任務的內容文字（任務點、選項、結果、開頭那一幕），不碰玩家自己寫的背景與別的來源的 story。
// 這是遊戲規則（H4 對所有寫文字的任務一視同仁），不是審核：不看字的內容，只認「DC／級別／倍率」這三種寫法的記號。
// 純函式。

const SIGN = '[+＋\\-−－]?'
/** DC 13、DC −4、DC+2（DC 前後的空白一起算；前面接「的」時也拿掉，例：「修橋的 DC −4」→「修橋」） */
const DC = new RegExp(`(?:的\\s*)?\\bDC\\s*${SIGN}\\s*\\d+`, 'g')
/** 級別：I～V 級（前面不接英文字母，避免誤傷英文單字） */
const GRADE_WORD = '(?<![A-Za-z])(?:IV|V|I{1,3})\\s*級'
/** 括號或子句結尾的「，II 級」「、V 級以內」整段拿掉 */
const GRADE_TAIL = new RegExp(`[，、]\\s*${GRADE_WORD}(?:以內|以上|以下)?(?=\\s*[）)；。，」])`, 'g')
/** 剩下的「II 級武器」只拿掉「II 級」，名詞留著 */
const GRADE = new RegExp(`\\s*${GRADE_WORD}`, 'g')
/** 倍率：×1.5、×2（前面的空白一起拿掉） */
const MULT = /\s*×\s*\d+(?:\.\d+)?(?![\d.])/g
/** 拿掉之後留下的空括號與連續空白 */
const EMPTY_PAREN = /[（(]\s*[）)]/g
const SPACES = /[ \t]{2,}/g
/** 括號開頭被拿掉東西後剩下的逗號：（，兩層）→（兩層） */
const LEAD_COMMA = /([（(])\s*[，、]\s*/g

/**
 * 選項名字寫進摘要、日誌與給 AI 的字時拿掉 🔞（連帶後面的空白）：🔞 只標在選項本身（使用者 2026-12-11 裁決，0hg），結果與日誌不標（0i8；0i3 C）。
 * 只改顯示用的字串，選項比對仍用原來的 label。
 */
export function noAdultMark(label: string): string {
  return label.includes('\u{1F51E}') ? label.replace(/\u{1F51E}\uFE0F?\s*/gu, '').trim() : label
}

/** 給 AI 的 <story> 用：拿掉 DC、級別、倍率；沒有這些記號時原樣回傳（逐字相同）。 */
export function forStory(text: string): string {
  if (!/DC|級|×/.test(text)) return text
  const out = text
    .replace(DC, '')
    .replace(GRADE_TAIL, '')
    .replace(GRADE, '')
    .replace(MULT, '')
    .replace(LEAD_COMMA, '$1')
    .replace(EMPTY_PAREN, '')
    .replace(SPACES, ' ')
  return out === text ? text : out.replace(/\s+([，。；、）)」])/g, '$1').trim()
}

/**
 * 任務點的 design_note 裡寫給 AI 的「寫法」指示（0hk）：作者用「（工單 NNN 設計備註：寫法：…）」圈起來的那一句。
 * 以前這種指示夾在玩家看的 text 裡（琥珀的桌子：「在哪裡碰面就照哪裡寫…」），玩家讀得到；現在放在 design_note（玩家畫面不顯示），
 * 寫正文的請求（<story>）才帶。只認「設計備註：寫法：」開頭的括號，其餘的設計說明（旗標、算式）不外送。
 */
const HINT = /[（(]\s*工單\s*[0-9a-z]+\s*設計備註\s*[：:]\s*寫法\s*[：:]\s*([^（）()]*?)\s*[）)]/g
export function writeHints(note: unknown): string[] {
  if (typeof note !== 'string' || !note.includes('寫法')) return []
  return [...note.matchAll(HINT)].map((m) => m[1]!.trim()).filter((t) => t !== '')
}
