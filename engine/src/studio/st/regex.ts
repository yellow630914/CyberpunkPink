// 正則（M7-st-import 第 5 項；PROMPTS 2.6 對應表「正則」、6.8）：酒館的 regex_scripts 變成 RegexRule。
// 只用 new RegExp 試編（不拿任何文字去跑）；可能很慢的用樣式的語法檢查找，不量時間。

import { isRecord } from '../../core'
import type { RegexRule } from '../../shell'
import type { StReportBuilder } from './report'
import { nameOf } from './report'
import { ST_FROM, ST_LIMITS } from './types'

/** 替換字串是 HTML 介面的（前端美化）：匯入但停用。 */
export const ST_HTML_REPLACE = /<\s*(script|style|div|span|html|body|iframe|link|img|table|details|button|svg)\b|javascript:|\son[a-z]+\s*=/i

/** RegexRule.find 的長度上限（sanitizePromptset 的規則）。 */
const FIND_MAX = 4000

/** `/pattern/flags` 拆開；不是這個樣子的整段當樣式、沒有旗標。 */
export function splitStRegex(src: string): { pattern: string; flags: string } {
  const m = /^\/([\s\S]+)\/([a-z]*)$/.exec(src)
  return m ? { pattern: m[1]!, flags: m[2]! } : { pattern: src, flags: '' }
}

/**
 * 可能很慢的樣式（巢狀的量詞）：一組括號後面接沒有上限的量詞（`*`、`+`、`{n,}`），而括號裡（不算前後看）又有沒有上限的量詞，
 * 例：`(a+)+`、`(.*)*`、`(?:\s*\w+)*`；或那一組的選項有完全相同、或一個是另一個開頭的（`(a|a)*`、`(a|ab)+`）。只看語法，不跑。
 */
export function stSlowReason(pattern: string): string | null {
  interface Frame { look: boolean; unbounded: boolean; alts: string[]; cur: string }
  const stack: Frame[] = [{ look: false, unbounded: false, alts: [], cur: '' }]
  const top = () => stack[stack.length - 1]!
  // 讀一個量詞；回傳 [長度, 有沒有上限]，不是量詞回 null
  const quant = (i: number): [number, boolean] | null => {
    const c = pattern[i]
    let len = 0, unbounded = false
    if (c === '*' || c === '+') { len = 1; unbounded = true }
    else if (c === '?') len = 1
    else if (c === '{') {
      const m = /^\{(\d+)(,(\d*))?\}/.exec(pattern.slice(i, i + 24))
      if (!m) return null
      len = m[0].length
      unbounded = m[2] !== undefined && m[3] === ''
    } else return null
    if (pattern[i + len] === '?' || pattern[i + len] === '+') len++
    return [len, unbounded]
  }
  for (let i = 0; i < pattern.length;) {
    const c = pattern[i]!
    if (c === '\\') { top().cur += pattern.slice(i, i + 2); i += 2; continue }
    if (c === '[') {
      let j = i + 1
      if (pattern[j] === '^') j++
      if (pattern[j] === ']') j++
      while (j < pattern.length && pattern[j] !== ']') j += pattern[j] === '\\' ? 2 : 1
      top().cur += pattern.slice(i, j + 1)
      i = j + 1
      continue
    }
    if (c === '(') {
      const look = /^\(\?(?:=|!|<=|<!)/.test(pattern.slice(i, i + 4))
      stack.push({ look, unbounded: false, alts: [], cur: '' })
      const head = pattern.slice(i, i + 4)
      if (/^\(\?(?:<=|<!)/.test(head)) i += 4
      else if (/^\(\?[=!:]/.test(head)) i += 3
      else if (/^\(\?<[A-Za-z_]/.test(head)) { const gt = pattern.indexOf('>', i); i = gt < 0 ? i + 1 : gt + 1 }
      else i += 1
      continue
    }
    if (c === '|') { const f = top(); f.alts.push(f.cur); f.cur = ''; i++; continue }
    if (c === ')' && stack.length > 1) {
      const f = stack.pop()!
      f.alts.push(f.cur)
      const q = quant(i + 1)
      const len = q ? q[0] : 0
      if (q && q[1] && !f.look) {
        if (f.unbounded) return '括號裡有重複、括號外又接重複（巢狀的量詞，例如 (a+)+）'
        const alts = f.alts.filter((a) => a !== '')
        for (let x = 0; x < alts.length; x++) {
          for (let y = 0; y < alts.length; y++) {
            if (x !== y && alts[y]!.startsWith(alts[x]!)) return '重複的括號裡有重疊的選項（例如 (a|ab)*）'
          }
        }
      }
      const parent = top()
      if (!f.look && (f.unbounded || (q && q[1]))) parent.unbounded = true
      parent.cur += `(${f.alts.join('|')})${pattern.slice(i + 1, i + 1 + len)}`
      i += 1 + len
      continue
    }
    const q = quant(i)
    if (q) {
      if (q[1]) top().unbounded = true
      top().cur += pattern.slice(i, i + q[0])
      i += q[0]
      continue
    }
    top().cur += c
    i++
  }
  return null
}

const nonNegInt = (v: unknown): number | undefined => (typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : undefined)

/** 從錯誤訊息拿第一行（不超過 160 字）。 */
const firstLine = (e: unknown): string => String((e as Error)?.message ?? e).split('\n', 1)[0]!.slice(0, 160)

/**
 * 轉一批酒館的正則。sources 是 regex_scripts 接上 SPreset.RegexBinding（和前面同 id 或同 scriptName 的只匯一次）。
 * counts：regex（匯入的原始條數）、regexOff（檔案裡關著的）、regexHtml、regexBad（編不過）、regexSlow（可能很慢）。
 */
export function convertStRegex(scripts: unknown[], binding: unknown[], r: StReportBuilder): RegexRule[] {
  const list: Record<string, unknown>[] = []
  const seenId = new Set<string>(), seenName = new Set<string>()
  for (const s of scripts) {
    if (!isRecord(s)) continue
    list.push(s)
    if (typeof s.id === 'string') seenId.add(s.id)
    if (typeof s.scriptName === 'string') seenName.add(s.scriptName)
  }
  let dup = 0
  for (const s of binding) {
    if (!isRecord(s)) continue
    if ((typeof s.id === 'string' && seenId.has(s.id)) || (typeof s.scriptName === 'string' && seenName.has(s.scriptName))) { dup++; continue }
    list.push(s)
    if (typeof s.id === 'string') seenId.add(s.id)
    if (typeof s.scriptName === 'string') seenName.add(s.scriptName)
  }
  if (dup) r.adapted('regex', `SPreset 的正則綁定（RegexBinding）和正則重複的 ${dup} 條只匯一次`, 'SPreset.RegexBinding', dup)
  if (list.length > ST_LIMITS.regex) {
    r.warn('regex', `正則超過 ${ST_LIMITS.regex} 條，只收前 ${ST_LIMITS.regex} 條`, undefined, list.length)
    list.length = ST_LIMITS.regex
  }

  const out: RegexRule[] = []
  const ids = new Set<string>()
  list.forEach((s, i) => {
    const name = nameOf(s.scriptName, `正則 ${i + 1}`)
    r.count('regex')
    if (s.disabled === true) r.count('regexOff')
    if (typeof s.findRegex !== 'string' || s.findRegex === '') return void r.skipped('regex', '沒有查找的樣式，略過', name)
    const { pattern, flags: rawFlags } = splitStRegex(s.findRegex)
    if (pattern.length > FIND_MAX) return void r.skipped('regex', `查找的樣式超過 ${FIND_MAX} 字，略過`, name, pattern.length)
    if (rawFlags.includes('v')) return void r.skipped('regex', '用了 v 旗標，本遊戲不支援，略過', name)
    const flags = [...new Set(rawFlags.replace(/[^gimsuy]/g, ''))].join('')
    try {
      // 只編、不跑
      void new RegExp(pattern, flags.includes('g') ? flags : `${flags}g`)
    } catch (e) {
      r.count('regexBad')
      return void r.skipped('regex', `編不過，略過：${firstLine(e)}`, name)
    }
    // 套在哪：1 玩家輸入、2 AI 輸出；其餘（指令、世界書、推理）不支援
    const placement = Array.isArray(s.placement) ? s.placement : []
    const places: Array<'input' | 'output'> = []
    if (placement.includes(1)) places.push('input')
    if (placement.includes(2)) places.push('output')
    const other = placement.filter((p) => p !== 1 && p !== 2)
    if (!places.length) return void r.skipped('regex', '只作用在本遊戲沒有的地方（指令、世界書或推理），略過', name)
    if (other.length) r.adapted('regex', `作用位置 ${other.join('、')} 本遊戲沒有，那幾個略過`, name)

    const notes: string[] = []
    let on = s.disabled !== true
    const replace = typeof s.replaceString === 'string' ? s.replaceString : ''
    if (ST_HTML_REPLACE.test(replace)) {
      r.count('regexHtml')
      if (on) notes.push('前端美化，匯入但停用')
      else notes.push('前端美化')
      on = false
    }
    const slow = stSlowReason(pattern)
    if (slow) {
      r.count('regexSlow')
      notes.push(`可能很慢，匯入成停用（${slow}）`)
      on = false
    }
    if (pattern === '(?!)') notes.push('空規則（永遠比對不到）')
    if (/\\\\[sSdDwWbB/]/.test(pattern)) r.warn('regex', '樣式看起來跳脫了兩次（\\\\s 這種），編得過但可能比對不到', name)

    let base = typeof s.id === 'string' && s.id ? `st_${s.id}` : `st_${i + 1}`
    while (ids.has(base)) base = `${base}_${i + 1}`
    ids.add(base)
    const rule: RegexRule = { id: base, name, find: pattern, ...(flags ? { flags } : {}), replace, on, places, from: ST_FROM }
    const minDepth = nonNegInt(s.minDepth), maxDepth = nonNegInt(s.maxDepth)
    if (minDepth !== undefined) rule.minDepth = minDepth
    if (maxDepth !== undefined) rule.maxDepth = maxDepth
    const trim = Array.isArray(s.trimStrings) ? s.trimStrings.filter((x): x is string => typeof x === 'string' && x !== '') : []
    if (trim.length) rule.trimStrings = trim
    const sub = nonNegInt(s.substituteRegex)
    if (sub !== undefined) rule.substituteRegex = sub
    if (notes.length) rule.note = notes.join('；')

    // 改哪一份：promptOnly 只改送給模型的歷史、markdownOnly 只改顯示、兩個都沒有改存檔的正文；兩個都有拆成兩條
    const md = s.markdownOnly === true, po = s.promptOnly === true
    if (md && po) {
      const ida = `${base}:display`, idb = `${base}:prompt`
      ids.add(ida); ids.add(idb)
      out.push({ ...rule, id: ida, scope: 'display' }, { ...rule, id: idb, scope: 'prompt', ...(rule.trimStrings ? { trimStrings: [...rule.trimStrings] } : {}) })
      r.adapted('regex', '同時「只改顯示」與「只改送給模型的歷史」：拆成兩條', name)
    } else {
      out.push({ ...rule, scope: md ? 'display' : po ? 'prompt' : 'store' })
    }
    if (!on && s.disabled !== true) r.adapted('regex', notes.join('；'), name)
    else if (notes.length) r.kept('regex', `照原樣匯入（${notes.join('；')}）`, name)
    else r.kept('regex', s.disabled === true ? '照原樣匯入（原本就關著）' : '照原樣匯入', name)
  })
  return out
}
