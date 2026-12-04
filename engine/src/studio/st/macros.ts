// 巨集（M7-st-import 第 4 項；PROMPTS 2.6 對應表「巨集」、2.9）。
// 匯入時不展開：原文留在條目的 text，送出時由 M7-st-chat 照組裝的順序算。這裡只計數、列出認不得的、提醒快取與沒設過就讀的變數。

import type { StReportBuilder } from './report'
import type { StEntry } from './types'

/** 認得的酒館巨集（小寫 → 正式的寫法）。 */
export const ST_KNOWN_MACROS: Readonly<Record<string, string>> = Object.fromEntries(
  ['user', 'char', 'lastUserMessage', 'random', 'roll', 'setvar', 'getvar', 'addvar', 'incvar', 'trim', 'newline', 'noop', '//', 'time', 'date']
    .map((n) => [n.toLowerCase(), n]),
)

/** 每次請求都不同的巨集：前段有它們會讓快取失效（PROMPTS 2.6、Q17(b)）。 */
export const ST_VOLATILE_MACROS: readonly string[] = ['random', 'roll', 'time', 'date', 'lastUserMessage']

export interface StMacro {
  /** 認得的是正式的寫法；認不得的是原文的名字（最多 40 字） */
  name: string
  known: boolean
  args: string[]
}

/** 一段文字裡的巨集（巢狀的裡外都算；沒收尾的不算）。 */
export function scanMacros(text: string): StMacro[] {
  const out: StMacro[] = []
  const stack: number[] = []
  for (let i = 0; i < text.length - 1;) {
    if (text[i] === '{' && text[i + 1] === '{') { stack.push(i); i += 2; continue }
    if (text[i] === '}' && text[i + 1] === '}' && stack.length) {
      const start = stack.pop()!
      const m = macroOf(text.slice(start + 2, i))
      if (m) out.push(m)
      i += 2
      continue
    }
    i++
  }
  return out
}

/** 照 `::` 切開，巢狀的巨集裡面的 `::` 不算。 */
function splitTop(s: string): string[] {
  const out: string[] = []
  let depth = 0, last = 0
  for (let i = 0; i < s.length; i++) {
    if (s.startsWith('{{', i)) { depth++; i++ }
    else if (s.startsWith('}}', i) && depth > 0) { depth--; i++ }
    else if (depth === 0 && s.startsWith('::', i)) { out.push(s.slice(last, i)); last = i + 2; i++ }
  }
  out.push(s.slice(last))
  return out
}

function macroOf(body: string): StMacro | null {
  const b = body.replace(/^\s+/, '')
  if (b.startsWith('//')) return { name: '//', known: true, args: [] }
  const m = /^([A-Za-z_][\w-]*)/.exec(b)
  const name = m ? m[1]! : b.split(/[:\s]/, 1)[0]!.slice(0, 40)
  if (!name) return null
  const rest = b.slice(name.length)
  const args = rest.startsWith('::') ? splitTop(rest.slice(2)) : rest.startsWith(':') ? [rest.slice(1)] : rest.trim() ? [rest.trim()] : []
  const known = ST_KNOWN_MACROS[name.toLowerCase()]
  return known ? { name: known, known: true, args } : { name, known: false, args }
}

/** 一段文字裡有沒有每次請求都不同的（認得的）巨集。 */
const hasVolatileMacro = (text: string): boolean => scanMacros(text).some((m) => m.known && ST_VOLATILE_MACROS.includes(m.name))

/**
 * 會讓快取失效的條目：開著、不是槽位、放在前段、文字有 ST_VOLATILE_MACROS 的巨集（照原順序）。
 * 匯入報告（reportStMacros）與介面（stView 的「會讓快取失效」）共用這一個判斷。
 * 參數只要有 entries 的形狀：StBlock、shell 的 StChatBlock、讀回的 imported 都可以。
 */
export function stVolatileEntries<E extends Pick<StEntry, 'on' | 'place' | 'text'> & { marker?: string }>(block: { entries: readonly E[] }): E[] {
  return block.entries.filter((e) => e.on && !e.marker && e.place === 'front' && hasVolatileMacro(e.text))
}

/** 匯入時對開著的條目（與預填）做的三件事：計數、認不得的警告、快取提醒；另外提醒沒有 setvar 過就 getvar 的變數。 */
export function reportStMacros(entries: readonly StEntry[], prefill: { text: string } | undefined, r: StReportBuilder): void {
  const texts: Array<{ name: string; text: string }> = entries
    .filter((e) => e.on && !e.marker)
    .map((e) => ({ name: e.name, text: e.text }))
  if (prefill) texts.push({ name: '預填', text: prefill.text })
  const unknown = new Map<string, number>()
  const set = new Set<string>(), got = new Map<string, number>()
  const volatileAt = stVolatileEntries({ entries }).map((e) => e.name)
  const seen = new Set<string>()
  for (const t of texts) {
    for (const m of scanMacros(t.text)) {
      if (!m.known) {
        r.count('unknownMacro')
        unknown.set(m.name, (unknown.get(m.name) ?? 0) + 1)
        continue
      }
      r.count(`macro.${m.name}`)
      seen.add(m.name)
      const v = (m.args[0] ?? '').trim()
      if (v && (m.name === 'setvar' || m.name === 'addvar' || m.name === 'incvar')) set.add(v)
      if (v && m.name === 'getvar') got.set(v, (got.get(v) ?? 0) + 1)
    }
  }
  for (const [name, n] of unknown) r.warn('macro', `認不得的巨集，保留原文（${n} 處）`, name, n)
  if (volatileAt.length) {
    r.warn('macro', `這幾條在前段、每次請求都不同（random、roll、time、date、lastUserMessage），會讓快取失效：${volatileAt.join('、')}`, undefined, volatileAt.length)
  }
  for (const [v, n] of got) if (!set.has(v)) r.warn('macro', `getvar 讀了沒有 setvar 過的變數（${n} 處），送出時是空的`, v, n)
  if (seen.has('time') || seen.has('date')) r.adapted('macro', '{{time}}、{{date}} 送出時用遊戲裡的時間（暫定）')
  if (seen.has('user') || seen.has('char')) r.adapted('macro', '{{user}}、{{char}} 原文保留，送出時換成本遊戲的主角與對象')
  if (seen.has('setvar') || seen.has('getvar') || seen.has('addvar') || seen.has('incvar')) r.adapted('macro', 'setvar、getvar 的變數只活在那一份請求')
}
