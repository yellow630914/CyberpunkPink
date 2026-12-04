// SPreset 的標記（M7-st-import 第 3 項；PROMPTS 2.6 對應表的 SPreset 兩列）。
// 標記的寫法是 `<<<|<名字>|<種類>:<內容>>>`，名字不寫死（樣本是 catgodml）。只認得 menu 與 radio：條目開頭的那一個變成分組；
// 其餘的標記（含不在開頭的 menu、radio）拿掉標記本身、留下其餘文字，依種類計數。標記只在一行之內。

/** 一個標記（只在一行之內；名字最多 40 字、內容最多 2000 字，避免一個沒收尾的標記吃掉整條）。 */
const MARK = /<<<\|([^|\n]{1,40})\|([^\n]{0,2000}?)>>>/g
const LEADING_GROUP = /^\s*<<<\|[^|\n]{1,40}\|(menu|radio):([^\n]{0,2000}?)>>>[ \t]*(?:\r?\n)?/

export interface SpresetStrip {
  text: string
  /** 條目開頭的 menu／radio */
  group?: { name: string; label: string; exclusive: boolean }
  /** 拿掉的標記，依種類（group 那一個也算） */
  kinds: Record<string, number>
}

const kindOf = (body: string): string => {
  const k = body.split(':', 1)[0]!.trim()
  return /^[A-Za-z][\w-]{0,39}$/.test(k) ? k : 'other'
}

/** 拿掉一條文字裡的 SPreset 標記。 */
export function stripSpreset(text: string): SpresetStrip {
  const kinds: Record<string, number> = {}
  const bump = (k: string) => void (kinds[k] = (kinds[k] ?? 0) + 1)
  let rest = text
  let group: SpresetStrip['group']
  const g = LEADING_GROUP.exec(rest)
  if (g) {
    const body = g[2]!
    const at = body.indexOf(':')
    const groupName = at > 0 ? body.slice(0, at).trim() : ''
    const label = at > 0 ? body.slice(at + 1).trim() : ''
    if (groupName && label) {
      group = { name: groupName, label, exclusive: g[1] === 'radio' }
      bump(g[1]!)
      rest = rest.slice(g[0].length)
    }
  }
  if (!rest.includes('<<<|')) return { text: rest, ...(group ? { group } : {}), kinds }
  // 其餘的標記：拿掉標記本身；標記獨佔一行時連那一行的換行一起拿掉
  let out = ''
  let last = 0
  MARK.lastIndex = 0
  for (let m = MARK.exec(rest); m; m = MARK.exec(rest)) {
    bump(kindOf(m[2]!))
    let start = m.index
    let end = m.index + m[0].length
    const lineStart = rest.lastIndexOf('\n', start - 1) + 1
    const before = rest.slice(lineStart, start)
    const nl = rest.indexOf('\n', end)
    const after = rest.slice(end, nl < 0 ? rest.length : nl)
    if (/^[ \t]*$/.test(before) && /^[ \t\r]*$/.test(after) && start >= last) {
      start = Math.max(lineStart, last)
      end = nl < 0 ? rest.length : nl + 1
    }
    out += rest.slice(last, start)
    last = end
    MARK.lastIndex = end
  }
  out += rest.slice(last)
  return { text: out, ...(group ? { group } : {}), kinds }
}
