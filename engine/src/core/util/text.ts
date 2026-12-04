// L1 純工具：句子的接法（B083：戰鬥結算的行尾不重複句號；B115 用同一個工具）。
// 功能交給核心的「一行」有的已經帶句號、有的沒有；核心把它們接成一段時，用這裡補，不要自己加「。」。

/** 一句話結尾算「已經收尾」的字：句號、驚嘆號、問號（全形、半形）、刪節號、引號的收尾。 */
const SENTENCE_ENDS = new Set(['。', '！', '？', '!', '?', '…', '」', '』'])

/** 一句話：最後一個字已經是句末的標點（。！？!?…」』）就原樣，否則補一個「。」。頭尾的空白先去掉；空字串原樣回傳。 */
export function endSentence(s: string): string {
  const t = s.trim()
  if (!t) return t
  const last = Array.from(t).at(-1)!
  return SENTENCE_ENDS.has(last) ? t : `${t}。`
}

/** 把幾行接成一段：每一行照 endSentence 收尾、直接相接（中文不加空白）；空的行略過。 */
export function joinSentences(lines: readonly string[]): string {
  return lines.map(endSentence).filter((l) => l.length > 0).join('')
}
