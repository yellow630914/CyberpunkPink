// L2 內容：描述欄位（給 AI 的事實）的欄位定義與格式檢查（DATA 1.4 節；dev/adr/0036；dev/work/M7-context-core.md 第 2 項）。
//
// 描述欄位是某一筆內容（一個人、一個勢力、一個地方）的事實，寫在那一筆自己的欄位裡；程式照任務與情況挑幾筆、每筆挑幾個欄位，放在請求的場景層（PROMPTS 3.5 節）。
// 這裡只定義「有哪些欄、建議幾字、上限幾字」與載入時的格式檢查：有寫的要是字串（台詞是字串的陣列）、字數與句數不超過上限。
// **不看建議字數、不看內容**：玩家或世界包寫的描述原樣送，不掃詞、不改寫（最高準則）。建議字數只給世界編輯器提醒。
// 字數一律用 Array.from(text).length（一個中文字、一個表情符號都是一個字）。

import { isId, isRecord } from '../util/sanitize'

/** 描述的一欄（DATA 1.4 節的表；k.prompts.desc 的 DescribeDef.fields 也用這個形狀）。 */
export interface DescField {
  /** /^[a-z][a-z0-9_]{1,39}$/ */
  id: string
  /** 送給 AI 的標籤，也是編輯器的中文名（外觀、性格……） */
  name: string
  /** 建議字數（編輯器提醒，不擋）；list 的是每一句 */
  suggest: number
  /** 上限（validate 擋）；suggest <= max。list 的是每一句 */
  max: number
  /** 字串的陣列（台詞）：建議與上限的「幾句」；每句的字數照 suggest／max */
  list?: { suggest: number; max: number }
  /** 不是字串的兩欄：secret 是 { text, gate }，knows 是 [{ npc, rel }] */
  special?: 'secret' | 'knows'
  /** 只在成人路由送 */
  adult?: true
}

export const DESC_FIELD_ID_PATTERN = /^[a-z][a-z0-9_]{1,39}$/

/** 字數：Array.from(text).length（不是 UTF-16 的長度）。 */
export const descChars = (text: string): number => Array.from(text).length

/** 人物（npc）的描述欄位：照 DATA 1.4 節的順序（送給 AI 也照這個順序）。數字暫定。 */
export const NPC_DESC_FIELDS: readonly DescField[] = [
  { id: 'appearance', name: '外觀', suggest: 150, max: 400 },
  { id: 'outfit', name: '穿著', suggest: 80, max: 200 },
  { id: 'personality', name: '性格', suggest: 120, max: 300 },
  { id: 'background', name: '來歷', suggest: 100, max: 300 },
  { id: 'work', name: '營生', suggest: 80, max: 200 },
  { id: 'wants', name: '想要', suggest: 60, max: 150 },
  { id: 'fears', name: '怕', suggest: 60, max: 150 },
  { id: 'leanings', name: '傾向', suggest: 80, max: 200 },
  { id: 'hook', name: '鉤子', suggest: 80, max: 200 },
  { id: 'lines', name: '台詞', suggest: 40, max: 80, list: { suggest: 4, max: 6 } },
  { id: 'pitch', name: '委託的口吻', suggest: 80, max: 200 },
  { id: 'adult_notes', name: '成人向', suggest: 120, max: 300, adult: true },
  { id: 'secret', name: '秘密', suggest: 120, max: 300, special: 'secret' },
  // 認識的人（P1）：每筆的關係 40 字、最多 8 筆（暫定）；送的時候由回答描述的功能組成「認識：名字（關係）、……」一行
  { id: 'knows', name: '認識', suggest: 40, max: 40, list: { suggest: 8, max: 8 }, special: 'knows' },
]

/** 勢力（faction）的描述欄位：照 DATA 1.4 節的順序。數字暫定。 */
export const FACTION_DESC_FIELDS: readonly DescField[] = [
  { id: 'business', name: '本業', suggest: 80, max: 200 },
  { id: 'look', name: '樣子', suggest: 100, max: 300 },
  { id: 'history', name: '來歷', suggest: 100, max: 300 },
  { id: 'creed', name: '信念', suggest: 60, max: 150 },
  { id: 'leader', name: '負責人', suggest: 60, max: 150 },
  { id: 'inside', name: '內部的矛盾', suggest: 80, max: 200 },
  { id: 'hold', name: '怎麼拴住人', suggest: 80, max: 200 },
  { id: 'rivals', name: '仇家與生意', suggest: 80, max: 200 },
  { id: 'culture', name: '文化', suggest: 80, max: 200 },
  { id: 'voice', name: '說話的方式', suggest: 80, max: 200 },
]

/** 秘密的上限（字數）與認識的人的上限（筆數、每筆關係的字數）。 */
export const SECRET_MAX = 300
export const KNOWS_MAX = 8
export const KNOWS_REL_MAX = 40

/**
 * 一筆內容的描述欄位格式（載入檢查）：有寫的要是字串（list 是字串的陣列），字數不超過上限、句數不超過上限；
 * special 的兩欄交給 secretProblems、knowsProblems。不看建議字數、不看內容；沒寫的欄位不檢查，不認得的鍵不管（別的檢查管）。
 */
export function descFieldProblems(entry: Record<string, unknown>, fields: readonly DescField[]): string[] {
  const p: string[] = []
  for (const f of fields) {
    const v = entry[f.id]
    if (v === undefined) continue
    if (f.special === 'secret') { p.push(...secretProblems(v, f.id)); continue }
    if (f.special === 'knows') { p.push(...knowsProblems(v, f.id)); continue }
    if (f.list) {
      if (!Array.isArray(v) || !v.every((x) => typeof x === 'string')) { p.push(`${f.id}（${f.name}）要是字串的陣列（一句一個）`); continue }
      if (v.length > f.list.max) p.push(`${f.id}（${f.name}）最多 ${f.list.max} 句（現在 ${v.length} 句）`)
      v.forEach((x: string, i) => { if (descChars(x) > f.max) p.push(`${f.id}[${i}]（${f.name}）每句最多 ${f.max} 字（現在 ${descChars(x)} 字）`) })
      continue
    }
    if (typeof v !== 'string') { p.push(`${f.id}（${f.name}）要是字串`); continue }
    if (descChars(v) > f.max) p.push(`${f.id}（${f.name}）最多 ${f.max} 字（現在 ${descChars(v)} 字）`)
  }
  return p
}

/** 秘密：{ text, gate: { flags?: 旗標的陣列, minSink?: 0～100 的整數 } }；text 是 1～300 字。gate 的讀法照世界書的揭露條件（core/rules/reveal.ts 的 gateHolds）。 */
export function secretProblems(v: unknown, at = 'secret'): string[] {
  if (!isRecord(v)) return [`${at}（秘密）要是 { text, gate: { flags?, minSink? } }`]
  const p: string[] = []
  if (typeof v.text !== 'string' || v.text.trim() === '') p.push(`${at}.text 要是一段字`)
  else if (descChars(v.text) > SECRET_MAX) p.push(`${at}.text 最多 ${SECRET_MAX} 字（現在 ${descChars(v.text)} 字）`)
  for (const key of Object.keys(v)) if (key !== 'text' && key !== 'gate') p.push(`${at}.${key}：沒有這個欄位（只有 text、gate）`)
  const g = v.gate
  if (!isRecord(g)) p.push(`${at}.gate 要是 { flags?, minSink? }（沒有條件就寫 {}）`)
  else {
    for (const key of Object.keys(g)) if (key !== 'flags' && key !== 'minSink') p.push(`${at}.gate.${key}：沒有這個欄位（只有 flags、minSink）`)
    if (g.flags !== undefined && !(Array.isArray(g.flags) && g.flags.every((x) => typeof x === 'string' && x.trim() !== ''))) p.push(`${at}.gate.flags 要是旗標的陣列`)
    if (g.minSink !== undefined && !(typeof g.minSink === 'number' && Number.isInteger(g.minSink) && g.minSink >= 0 && g.minSink <= 100)) p.push(`${at}.gate.minSink 要是 0～100 的整數`)
  }
  return p
}

/** 認識的人：[{ npc: 'npc_' 開頭的 id, rel: 1～40 字 }]，最多 8 筆（暫定）。有沒有這個人由引用檢查管。 */
export function knowsProblems(v: unknown, at = 'knows'): string[] {
  if (!Array.isArray(v)) return [`${at}（認識）要是 [{ npc, rel }] 的陣列`]
  const p: string[] = []
  if (v.length > KNOWS_MAX) p.push(`${at}（認識）最多 ${KNOWS_MAX} 筆（現在 ${v.length} 筆）`)
  v.forEach((x, i) => {
    if (!isRecord(x)) { p.push(`${at}[${i}] 要是 { npc, rel }`); return }
    if (!isId(x.npc) || !x.npc.startsWith('npc_')) p.push(`${at}[${i}].npc 要是具名人物的 id（npc_ 開頭）`)
    if (typeof x.rel !== 'string' || x.rel.trim() === '') p.push(`${at}[${i}].rel 要是一句關係（1～${KNOWS_REL_MAX} 字）`)
    else if (descChars(x.rel) > KNOWS_REL_MAX) p.push(`${at}[${i}].rel 最多 ${KNOWS_REL_MAX} 字（現在 ${descChars(x.rel)} 字）`)
  })
  return p
}
