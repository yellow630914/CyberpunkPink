// L7 外殼：正文正則與輸出清理（PROMPTS 6.8 節、2.6 節「輸出清理」；dev/work/M7-core-prompts.md）。
//
// 寫正文（narrate、polish）的輸出在驗證與存檔之前經過 processProse：
//   0. 本文裡的思考一律拿掉（think.ts 的 stripThinking；W3）：不存成正文，清完只剩空的就是沒寫成
//   1. 先取出結尾的 <covered>（對照用，不靠正則；PROMPTS 6.8 節），處理完再接回去，驗證照舊讀它
//   2. 內建的兩條正則（刪 <think…>…</think>；把 <net>…</net> 換成段落標記），玩家只能停用
//   3. 提示詞組的正則：套在 AI 輸出（places 有 output 或沒寫）、改存檔的正文（scope 是 store 或沒寫）、套用到這個任務的
//   4. 輸出清理：剝掉整段的 HTML 文件、<script>、<style>，清單裡 strip 的標籤整段剝、unwrap 的只剝殼
//   清完是空的就退回原文（只拿掉 <covered>）。
//   0e3（dev/adr/0102）：寫正文的報告在網內（net 有 where）時，第 1 步之後先補 <net>（wrapNet）：整段在網內（沒有 edge）而正文一個 <net> 都沒有，
//   整段包起來；有 <net> 卻沒關、或開頭少了 <net>，補成成對的。在正則之前做，玩家停用內建那一條時存下的也是包好的 <net>。
// scope 是 prompt（只改送給模型的歷史）、display（只改顯示）與 places 是 input（玩家輸入）的正則由用到的地方呼叫 applyRegex（M7-st-chat、介面）。
// 正則編不過的跳過（不丟錯）；不做內容審查。

import { NET_BEAT_MARK } from '../../core'
import type { CleanTag, RegexRule } from './promptset'
import { stripThinking } from './think'

/** 網內段落的標記（PROMPTS 6.3 節；**暫定**：照 11.1 節 AI 關時戰報的寫法，網內的每一段前面加「〔網〕」）。和 AI 關著時的戰報（core 的 foldDigest）同一個字。 */
export const NET_MARK = NET_BEAT_MARK

/** 內建的兩條（PROMPTS 6.8 節）。find 只是給 AI 工坊顯示的；實際做法在 builtinApply。 */
export const BUILTIN_REGEX: readonly RegexRule[] = [
  { id: 'builtin_think', name: '刪掉思考標籤', builtin: 'think', find: '<think[^>]*>[\\s\\S]*?</think[^>]*>', replace: '', on: true },
  { id: 'builtin_net', name: '把 <net> 換成段落標記', builtin: 'net', find: '<net>([\\s\\S]*?)</net>', replace: `${NET_MARK}$1`, on: true },
]

/** 正則預設套用的任務（tasks 沒寫時）。 */
export const PROSE_TASKS: readonly string[] = ['narrate', 'polish']

const THINK_RE = /<(think[\w-]*)\b[^>]*>[\s\S]*?<\/\1\s*>/gi
const THINK_OPEN_RE = /^\s*<(think[\w-]*)\b[^>]*>[\s\S]*$/i
const NET_RE = /<net>([\s\S]*?)<\/net>/g

const NET_LEAD_RE = new RegExp(`^(?:${NET_MARK}[^\\S\\n]*)+`)

function netBlock(inner: string): string {
  const lines = inner.split('\n').map((l) => l.trim()).filter((l) => l !== '')
  // 0jg：模型已經在這一行開頭寫了〔網〕就不再加一個（標記只留一個）
  return lines.length ? `\n${lines.map((l) => `${NET_MARK}${l.replace(NET_LEAD_RE, '')}`).join('\n')}\n` : ''
}

function builtinApply(kind: 'think' | 'net', text: string): string {
  if (kind === 'think') {
    const t = text.replace(THINK_RE, '')
    // 只開了頭沒有收尾的思考（被截斷）：整段拿掉
    return THINK_OPEN_RE.test(t) ? '' : t
  }
  return text.replace(NET_RE, (_, inner: string) => netBlock(inner)).replace(/\n{3,}/g, '\n\n')
}

/** 編一條正則；編不過回 null。 */
export function compileRegex(rule: Pick<RegexRule, 'find' | 'flags'>): RegExp | null {
  try {
    const flags = [...new Set(`g${rule.flags ?? ''}`.split(''))].join('')
    return new RegExp(rule.find, flags)
  } catch {
    return null
  }
}

/** 套用的地方：任務、位置（input／output）、要改的那一份（store／prompt／display）。 */
export interface RegexWhere {
  task: string
  place: 'input' | 'output'
  scope: 'store' | 'prompt' | 'display'
}

/** 這一條套不套在這裡。 */
export function regexApplies(rule: RegexRule, where: RegexWhere): boolean {
  if (!rule.on) return false
  if (rule.builtin) return where.place === 'output' && where.scope === 'store' && PROSE_TASKS.includes(where.task)
  const places = rule.places?.length ? rule.places : ['output']
  if (!places.includes(where.place)) return false
  if ((rule.scope ?? 'store') !== where.scope) return false
  const tasks = rule.tasks?.length ? rule.tasks : PROSE_TASKS
  return tasks.includes(where.task)
}

/**
 * 實際生效的正則：內建的兩條在前（提示詞組裡寫了同一個 builtin 的，只看它的 on），之後是提示詞組的其他條，照順序。
 */
export function effectiveRegex(set: readonly RegexRule[] | undefined): RegexRule[] {
  const list = set ?? []
  const builtins = BUILTIN_REGEX.map((b) => {
    const mine = list.find((r) => r.builtin === b.builtin)
    return mine ? { ...b, on: mine.on } : { ...b }
  })
  return [...builtins, ...list.filter((r) => !r.builtin)]
}

/** 照順序套用每一條套在這裡的正則（編不過的跳過）。trimStrings 在取代之後從結果裡刪掉。 */
export function applyRegex(text: string, rules: readonly RegexRule[], where: RegexWhere): string {
  let out = text
  for (const r of rules) {
    if (!regexApplies(r, where)) continue
    if (r.builtin) {
      out = builtinApply(r.builtin, out)
      continue
    }
    const re = compileRegex(r)
    if (!re) continue
    out = out.replace(re, r.replace)
    for (const t of r.trimStrings ?? []) if (t) out = out.split(t).join('')
  }
  return out
}

const escape = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/**
 * 輸出清理（PROMPTS 2.6 節）：整段的 HTML 文件、<script>、<style> 剝掉；strip 的標籤整段剝；unwrap 的只剝殼留內文。
 * 清完變空（只剩空白）就回原文。
 */
export function cleanOutput(text: string, tags: readonly CleanTag[]): string {
  let out = text
    .replace(/<!DOCTYPE[^>]*>/gi, '')
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, '')
    .replace(/<\/?(html|head|body)\b[^>]*>/gi, '')
    // 0lh-B：模型的內部標籤 <result_check>（整段剝掉；沒閉合的剝到那一段結束），不靠提示詞組的清單
    .replace(/<result_check\b[^>]*>[\s\S]*?<\/result_check\s*>/gi, '')
    .replace(/<result_check\b[^>]*>[\s\S]*?(?:\n\s*\n|$)/gi, '')
    .replace(/<\/result_check\s*>/gi, '')
  for (const t of tags) {
    if (!t.on) continue
    const name = escape(t.tag)
    if (t.mode === 'strip') out = out.replace(new RegExp(`<${name}(?=[\\s/>])[^>]*>[\\s\\S]*?</${name}\\s*>`, 'gi'), '')
    else out = out.replace(new RegExp(`</?${name}(?=[\\s/>])[^>]*>`, 'gi'), '')
  }
  out = out.replace(/\n{3,}/g, '\n\n').trim()
  return out === '' ? text : out
}

const COVERED_TAIL = /<covered>[\s\S]*?<\/covered>\s*$|<covered>[^\n<]*\s*$/

const NET_OPEN = '<net>'
const NET_CLOSE = '</net>'

/**
 * 補 <net>（0e3；見檔頭）。how 是報告在網內的樣子（net.ts 的 netWrapOf）：沒有就原樣回。
 *   正文一個 <net>／</net> 都沒有：whole 而且沒有〔網〕記號時整段包成 <net>…</net>；part 不動（哪幾段在網內只有模型知道）。
 *   有標記：照順序補成成對的——開頭先出現 </net> 補一個 <net> 在最前面；已經開著又出現的 <net>、沒開著又出現的 </net> 拿掉；最後還開著補 </net>。
 * 不改正文的字，只動標記。
 */
export function wrapNet(body: string, how: 'whole' | 'part' | undefined): string {
  if (!how) return body
  const text = body.trim()
  if (text === '') return body
  const parts = text.split(/(<\/?net>)/)
  if (parts.length === 1) return how === 'whole' && !text.includes(NET_MARK) ? `${NET_OPEN}\n${text}\n${NET_CLOSE}` : body
  let out = ''
  let open = false
  let seen = false
  for (const p of parts) {
    if (p === NET_OPEN) {
      if (!open) out += p
      open = true
    } else if (p === NET_CLOSE) {
      if (open) out += p
      else if (!seen) out = `${NET_OPEN}${out}${p}`
      open = false
    } else {
      out += p
      continue
    }
    seen = true
  }
  return open ? `${out.trimEnd()}\n${NET_CLOSE}` : out
}

/**
 * 寫正文的輸出存檔前的處理（見檔頭）：先拿掉思考、取出結尾的 <covered>，補 <net>（net：報告在網內的樣子；0e3），正則與清理只動正文，最後接回去。
 * 正文清完是空的就用原本的正文。
 */
export function processProse(raw: string, task: string, rules: readonly RegexRule[], clean: readonly CleanTag[], net?: 'whole' | 'part'): string {
  const said = stripThinking(raw)
  const m = COVERED_TAIL.exec(said)
  const body = wrapNet(m ? said.slice(0, m.index) : said, net)
  const tail = m ? m[0].trim() : ''
  let out = applyRegex(body, rules, { task, place: 'output', scope: 'store' })
  out = cleanOutput(out, clean)
  if (out.trim() === '') out = body.trim()
  return tail ? `${out.trim()}\n${tail}` : out.trim()
}
