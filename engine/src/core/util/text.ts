// L1 純工具：句子的接法（B083：戰鬥結算的行尾不重複句號；B115 用同一個工具）。
// 功能交給核心的「一行」有的已經帶句號、有的沒有；核心把它們接成一段時，用這裡補，不要自己加「。」。

/** 一句話結尾算「已經收尾」的字：句號、驚嘆號、問號（全形、半形）、刪節號、引號的收尾。 */
const SENTENCE_ENDS = new Set(['。', '！', '？', '!', '?', '…', '」', '』'])
const QUOTE_ENDS = new Set(['」', '』'])

/** 冒號收尾的一行是接下去的一行的引言（例：「箱子裡的東西是你的：」後面接拿到的東西）：不補句號，不然變成「你的：。」（0kx-A）。 */
const LEAD_INS = new Set(['：', ':'])

/**
 * 一句話：最後一個字已經是句末的標點（。！？!?…）就原樣，否則補一個「。」。冒號收尾的引言也原樣。頭尾的空白先去掉；空字串原樣回傳。
 * 引號（」』）收尾的看引號裡面那一個字：「走吧。」原樣，「走吧」與「客服腔」在引號外面補「。」（v0.1.7 重驗：以前引號收尾一律不補，和下一句黏在一起）。
 */
export function endSentence(s: string): string {
  const t = s.trim()
  if (!t) return t
  const chars = Array.from(t)
  if (LEAD_INS.has(chars.at(-1)!)) return t
  while (chars.length > 0 && QUOTE_ENDS.has(chars.at(-1)!)) chars.pop()
  return chars.length > 0 && SENTENCE_ENDS.has(chars.at(-1)!) ? t : `${t}。`
}

/** 把幾行接成一段：每一行照 endSentence 收尾、直接相接（中文不加空白）；空的行略過。 */
export function joinSentences(lines: readonly string[]): string {
  return lines.map(endSentence).filter((l) => l.length > 0).join('')
}

/** 一句話去掉頭尾空白與句末的標點（SENTENCE_ENDS，連著幾個都去掉），比對用。 */
function sentenceCore(s: string): string {
  const chars = Array.from(s.trim())
  while (chars.length > 0 && SENTENCE_ENDS.has(chars.at(-1)!)) chars.pop()
  return chars.join('').trim()
}

/** 兩句是不是同一句：去掉頭尾空白與句末的標點再比（「X。」和「X」是同一句）。有一邊是空的就不是。 */
export function sameSentence(a: string, b: string): boolean {
  const x = sentenceCore(a)
  return x !== '' && x === sentenceCore(b)
}

/**
 * 這一句是不是已經寫在那一行裡（摘要去重用；U26）：整行就是這一句，或那一行是「標籤：內容」而內容就是這一句（例：「聽到一則傳聞：X」與「X。」）。
 * 只比整句，不找片段。
 */
export function sentenceInLine(sentence: string, line: string): boolean {
  if (sameSentence(sentence, line)) return true
  const at = line.indexOf('：')
  return at >= 0 && sameSentence(sentence, line.slice(at + 1))
}
