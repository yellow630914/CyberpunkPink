// L7 外殼：寫正文收回來之後，對「請求自己用的標籤」的整理（dev/work/0bo-empty-results.md）。
//
// 模型有時把請求的格式帶進回答：正文前後殘留 </results>，或整段是在說明請求的格式（「目前 <results> 是空的……」）。
// 這裡只看「形狀」：文字裡出現了本請求用過的標籤名（角括號的 <results>、</results>），不看內容講什麼、不掃詞、不審題材。
// - 單獨殘留（在整段的頭尾、或自己占一行）：拿掉標籤，正文照留。
// - 整段包在一對標籤裡（開頭是開標籤、結尾是關標籤）：拿掉這一對，裡面的字照留。
// - 其餘（標籤夾在句子中間、包著一小段、被反引號包住）：這一段是在講請求的格式，不是這一步的正文；回 meta，由寫正文的檢查當成這次失敗（重試或退路），不寫進日誌。
// 標籤名只取請求裡真的用過的（組裝的段落與 system 的區塊）；<covered> 由 splitCovered 處理，不在這裡。
//
// 另一種同類的格式整理（0br；cleanBreakTags）：模型有時寫出 HTML 的換行標籤（<br>、<br/>、<br />、</br>，大小寫不拘），正文就多出一行 `</br>`。
// 只看標籤的形狀、不看內容：每一個都換成換行（標籤前後的空白一併收掉），因此多出來的空行收成一個空行、頭尾的空行去掉。其他標籤一律不動。
//
// 第三種（0gp；cleanStrayTail）：模型有時在正文後面多寫一行不是正文的話（真 AI 10 次裡 1 次，「Wait — format: covered line should list numbers; …」，
// 夾在正文與 <covered> 之間或接在 <covered> 後面），玩家在日誌最底下看得到。約定的格式是「正文，最後一行 <covered>」，這一行不屬於格式。
// 只看形狀，不看內容講什麼、不掃詞：正文用的是中日韓的字（規則要求全用輸出語言寫），結尾那幾行完全沒有中日韓的字、卻有四個以上的拉丁字詞，
// 就是正文以外的東西，拿掉；前面的正文本身沒有中日韓的字（輸出語言是英文之類）時整個不動。

/** 請求裡用過的標籤名（system 的區塊、user 的段落）。 */
export const REQUEST_TAGS: readonly string[] = [
  'results', 'report', 'mode', 'bystanders', 'story', 'written', 'direction', 'input', 'text', 'protagonist', 'actor', 'cast', 'people', 'places', 'data', 'worldbook',
  'lore', 'place', 'faction', 'person', 'instructions', 'notes', 'previous_error', 'content_limits', 'city', 'style', 'hard_rules', 'adult_scene',
  'adult_style', 'role', 'framework', 'execution', 'negative', 'legal', 'cap',
]

const TAG_RE = new RegExp(`(\`?)<(\\/?)(${REQUEST_TAGS.join('|')})(?:\\s[^<>]*)?>(\`?)`, 'gi')

interface Hit { index: number; end: number; close: boolean; name: string; quoted: boolean }

function hitsOf(text: string): Hit[] {
  const out: Hit[] = []
  for (const m of text.matchAll(TAG_RE)) out.push({ index: m.index!, end: m.index! + m[0].length, close: m[2] === '/', name: m[3]!.toLowerCase(), quoted: m[1] === '`' || m[4] === '`' })
  return out
}

/** 這一個標籤單獨占一行（前後到行首、行尾都只有空白）。 */
function alone(text: string, h: Hit): boolean {
  const before = text.slice(0, h.index)
  const after = text.slice(h.end)
  const lead = before.slice(before.lastIndexOf('\n') + 1)
  const nl = after.indexOf('\n')
  const tail = nl < 0 ? after : after.slice(0, nl)
  return lead.trim() === '' && tail.trim() === ''
}

export interface TagClean {
  /** 拿掉殘留標籤之後的正文（meta 時是原文） */
  text: string
  /** 這一段是在講請求的格式：不是這一步的正文 */
  meta: boolean
  /** 拿掉了幾個標籤 */
  removed: number
}

/** 整理一段正文裡請求用過的標籤；沒有任何標籤時原樣回傳（逐字相同）。 */
export function cleanRequestTags(raw: string): TagClean {
  const hits = hitsOf(raw)
  if (hits.length === 0) return { text: raw, meta: false, removed: 0 }
  const meta = { text: raw, meta: true, removed: 0 }
  if (hits.some((h) => h.quoted)) return meta
  const trimmed = raw.trim()
  const lead = raw.indexOf(trimmed)
  const first = lead
  const last = lead + trimmed.length
  const drop: Hit[] = []
  const used = new Set<Hit>()
  // 成對的：開標籤配它後面第一個同名的關標籤
  for (const open of hits) {
    if (open.close || used.has(open)) continue
    const close = hits.find((h) => h.close && h.name === open.name && h.index >= open.end && !used.has(h))
    if (!close) continue
    used.add(open); used.add(close)
    const inner = raw.slice(open.end, close.index)
    const whole = open.index === first && close.end === last
    if (inner.trim() !== '' && !whole) return meta
    drop.push(open, close)
  }
  // 單獨的：整段的頭尾、或自己占一行；夾在句子中間的是在講格式
  for (const h of hits) {
    if (used.has(h)) continue
    const edge = h.index === first || h.end === last
    if (!edge && !alone(raw, h)) return meta
    drop.push(h)
  }
  let text = raw
  for (const h of drop.sort((a, b) => b.index - a.index)) text = text.slice(0, h.index) + text.slice(h.end)
  return { text: text.trim(), meta: false, removed: drop.length }
}

const BREAK_RE = /[ \t]*<\/?br\s*\/?>[ \t]*/gi

/**
 * 把 HTML 的換行標籤（<br>、<br/>、<br />、</br>）換成換行（0br）。沒有這種標籤時原樣回傳（逐字相同）；有時多出來的空行收成一個空行、頭尾去空白。
 * 只看標籤的形狀，不看內容講什麼。
 */
export function cleanBreakTags(raw: string): { text: string; removed: number } {
  let removed = 0
  const swapped = raw.replace(BREAK_RE, () => { removed++; return '\n' })
  if (removed === 0) return { text: raw, removed: 0 }
  return { text: swapped.replace(/\n{3,}/g, '\n\n').trim(), removed }
}

const CJK_RE = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u
const LATIN_WORD_RE = /[A-Za-z]+(?:['’-][A-Za-z]+)*/g
/** 結尾的一行要有幾個拉丁字詞才算「一句話」（招牌、店名、口頭禪這種一兩個字詞的不算）。 */
export const STRAY_MIN_WORDS = 4

/** 這一行是不是整行都不是正文的語言：沒有中日韓的字，而且有 STRAY_MIN_WORDS 個以上的拉丁字詞。 */
function strayLine(line: string): boolean {
  const t = line.trim()
  return t !== '' && !CJK_RE.test(t) && (t.match(LATIN_WORD_RE)?.length ?? 0) >= STRAY_MIN_WORDS
}

/**
 * 拿掉正文結尾不是正文語言的行（0gp）。從最後一行往前，連續符合 strayLine 的行都拿掉，遇到第一個不符合的行就停（中間的段落不動）；
 * 剩下的正文要有中日韓的字，否則（輸出語言不是中日韓、或整段都是這種行）原樣不動。沒有時原樣回傳（逐字相同）。
 * 只看字的種類與行數，不看內容、不掃詞。
 */
export function cleanStrayTail(raw: string): { text: string; removed: number } {
  const lines = raw.split('\n')
  let end = lines.length
  let removed = 0
  while (end > 0) {
    const line = lines[end - 1]!
    if (line.trim() === '') { end--; continue }
    if (!strayLine(line)) break
    end--
    removed++
  }
  if (removed === 0) return { text: raw, removed: 0 }
  const kept = lines.slice(0, end).join('\n')
  if (!CJK_RE.test(kept)) return { text: raw, removed: 0 }
  return { text: kept.trimEnd(), removed }
}
