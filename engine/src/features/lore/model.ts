// 世界書條目的格式、檢查與讀法（PROMPTS 9.2、9.3、9.5、13.1；DATA 第 15 節）。
//
// 條目照 SillyTavern 的世界書（uid、comment、key、keysecondary、content、order、constant、disable），本遊戲的欄位放在 extensions.cpp；
// 比 13.1 多的只有一個字串 id（內容登錄表的鍵）與每種內容都能寫的 name。
//
// 檢查只看格式（DATA 1.1：載入的檢查不管數值）。ST 匯進來的條目常常什麼 cpp 欄位都沒有，所以 extensions 與 mode 都可以不寫：
//   沒寫 mode 時：disable → off、constant → constant、其餘 keyword。

import type { LoreMode } from '../../core'
import { LORE_MODES, isRecord } from '../../core'

export const OWNER = 'lore'
export const KIND = 'lore_entry'

/** 注入方式：核心的 LORE_MODES（studio 的「世界書的範圍」讀同一份）。 */
export const MODES = LORE_MODES
export type { LoreMode }
export const LAYERS = ['net', 'meat'] as const
export type LoreLayer = (typeof LAYERS)[number]

/**
 * 字數預算（PROMPTS 9.6；M7-context-features 降成常駐 2,000／依區＋依層 1,000／關鍵字 3,000，合計 6,000，暫定）。
 * 城市常駐 1,500 是外殼那一塊（<city>），不在這裡；成人常駐 2,000 另計。
 */
export const CAPS = { constant: 2000, region: 1000, keyword: 3000, adult: 2000 } as const

/** 短版的建議字數與上限（PROMPTS 9.3；只在編輯器與 AI 工坊的檢查提醒，不擋載入、不截）。 */
export const BRIEF_SUGGEST = 150
export const BRIEF_MAX = 300

export interface LoreVariant {
  flags: string[]
  content?: string
  replace?: Array<[string, string]>
  /** 這個變體生效時的短版（沒寫就看條目的 brief） */
  brief?: string
}

export interface LoreEntry {
  id: string
  uid: number
  /** 給玩家看的名字：name，沒寫就用 comment，再沒有就是 id */
  name: string
  key: string[]
  keysecondary: string[]
  content: string
  /** 短版（extensions.cpp.brief；選填）：lore.form 是 brief 的任務送它，沒寫送全文 */
  brief?: string
  order: number
  mode: LoreMode
  adult: boolean
  topics: string[]
  tasks: string[]
  districts: string[]
  layer?: LoreLayer
  gate: { flags: string[]; minSink: number }
  variants: LoreVariant[]
}

const isStr = (v: unknown): v is string => typeof v === 'string'
const isText = (v: unknown): v is string => typeof v === 'string' && v.trim() !== ''
const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v)
const strList = (v: unknown): v is string[] => Array.isArray(v) && v.every(isText)

/** 格式檢查（register 的 validate）。id、name 與年齡由核心查。 */
export function entryProblems(e: Record<string, unknown>): string[] {
  const p: string[] = []
  if (!isInt(e.uid)) p.push('uid 要是整數（酒館的條目編號）')
  if (!isStr(e.content)) p.push('content 要是文字（條目的散文）')
  if (e.comment !== undefined && !isStr(e.comment)) p.push('comment 要是文字')
  if (e.key !== undefined && !strList(e.key)) p.push('key 要是不空的文字的陣列（關鍵字）')
  if (e.keysecondary !== undefined && !strList(e.keysecondary)) p.push('keysecondary 要是不空的文字的陣列（次關鍵字）')
  if (e.order !== undefined && !(typeof e.order === 'number' && Number.isFinite(e.order))) p.push('order 要是數字（排序，小的在前）')
  for (const k of ['constant', 'disable'] as const) if (e[k] !== undefined && typeof e[k] !== 'boolean') p.push(`${k} 要是 true 或 false`)
  if (e.extensions === undefined) return p
  if (!isRecord(e.extensions)) return [...p, 'extensions 要是物件']
  const cpp = e.extensions.cpp
  if (cpp === undefined) return p
  if (!isRecord(cpp)) return [...p, 'extensions.cpp 要是物件']
  const at = 'extensions.cpp'
  if (cpp.mode !== undefined && !(MODES as readonly unknown[]).includes(cpp.mode)) p.push(`${at}.mode 要是 ${MODES.join('、')} 其中之一`)
  if (cpp.adult !== undefined && typeof cpp.adult !== 'boolean') p.push(`${at}.adult 要是 true 或 false`)
  if (cpp.brief !== undefined && !isStr(cpp.brief)) p.push(`${at}.brief 要是文字（短版；字數只在編輯器提醒）`)
  for (const k of ['topics', 'tasks', 'districts'] as const) if (cpp[k] !== undefined && !strList(cpp[k])) p.push(`${at}.${k} 要是不空的文字的陣列`)
  if (cpp.layer !== undefined && !(LAYERS as readonly unknown[]).includes(cpp.layer)) p.push(`${at}.layer 要是 ${LAYERS.join('、')} 其中之一`)
  if (cpp.mode === 'district' && !(Array.isArray(cpp.districts) && cpp.districts.length > 0)) p.push(`${at}.districts：district 模式要列出至少一個區`)
  if (cpp.mode === 'layer' && cpp.layer === undefined) p.push(`${at}.layer：layer 模式要寫 net 或 meat`)
  if (cpp.gate !== undefined) {
    if (!isRecord(cpp.gate)) p.push(`${at}.gate 要是物件（flags、minSink）`)
    else {
      if (cpp.gate.flags !== undefined && !strList(cpp.gate.flags)) p.push(`${at}.gate.flags 要是不空的文字的陣列（旗標，全部要有）`)
      if (cpp.gate.minSink !== undefined && !(isInt(cpp.gate.minSink) && cpp.gate.minSink >= 0)) p.push(`${at}.gate.minSink 要是 0 以上的整數（主角沉溺的下限）`)
    }
  }
  if (cpp.variants !== undefined) {
    if (!Array.isArray(cpp.variants)) p.push(`${at}.variants 要是陣列`)
    else {
      cpp.variants.forEach((v, i) => {
        const vat = `${at}.variants[${i}]`
        if (!isRecord(v)) return void p.push(`${vat} 要是物件（flags、content、replace）`)
        if (v.flags !== undefined && !strList(v.flags)) p.push(`${vat}.flags 要是不空的文字的陣列`)
        if (v.content !== undefined && !isStr(v.content)) p.push(`${vat}.content 要是文字`)
        if (v.brief !== undefined && !isStr(v.brief)) p.push(`${vat}.brief 要是文字（短版）`)
        if (v.replace !== undefined && !(Array.isArray(v.replace) && v.replace.every((r) => Array.isArray(r) && r.length === 2 && isText(r[0]) && isStr(r[1])))) {
          p.push(`${vat}.replace 要是 [原文, 換成] 的陣列（原文不能是空的）`)
        }
        if (v.content === undefined && v.replace === undefined && v.brief === undefined) p.push(`${vat}：要寫 content（換整段）、replace（換幾句）或 brief（短版）`)
      })
    }
  }
  return p
}

/** 把一筆（通過 entryProblems 的）讀成 LoreEntry。 */
export function readEntry(raw: Record<string, unknown>): LoreEntry {
  const cpp = isRecord(raw.extensions) && isRecord(raw.extensions.cpp) ? raw.extensions.cpp : {}
  const list = (v: unknown): string[] => (Array.isArray(v) ? v.filter(isText) : [])
  const gate = isRecord(cpp.gate) ? cpp.gate : {}
  const mode: LoreMode = (MODES as readonly unknown[]).includes(cpp.mode)
    ? (cpp.mode as LoreMode)
    : raw.disable === true ? 'off' : raw.constant === true ? 'constant' : 'keyword'
  const variants: LoreVariant[] = []
  for (const v of Array.isArray(cpp.variants) ? cpp.variants : []) {
    if (!isRecord(v)) continue
    variants.push({
      flags: list(v.flags),
      ...(isStr(v.content) ? { content: v.content } : {}),
      ...(isStr(v.brief) && v.brief.trim() !== '' ? { brief: v.brief } : {}),
      ...(Array.isArray(v.replace) ? { replace: v.replace.filter((r): r is [string, string] => Array.isArray(r) && isText(r[0]) && isStr(r[1])).map((r) => [r[0], r[1]] as [string, string]) } : {}),
    })
  }
  const name = (raw as { name?: unknown }).name
  return {
    id: String(raw.id),
    uid: isInt(raw.uid) ? raw.uid : 0,
    name: isText(name) ? name : isText(raw.comment) ? raw.comment : String(raw.id),
    key: list(raw.key),
    keysecondary: list(raw.keysecondary),
    content: isStr(raw.content) ? raw.content : '',
    ...(isStr(cpp.brief) && cpp.brief.trim() !== '' ? { brief: cpp.brief } : {}),
    order: typeof raw.order === 'number' && Number.isFinite(raw.order) ? raw.order : 100,
    mode: raw.disable === true ? 'off' : mode,
    adult: cpp.adult === true,
    topics: list(cpp.topics),
    tasks: list(cpp.tasks),
    districts: list(cpp.districts),
    ...((LAYERS as readonly unknown[]).includes(cpp.layer) ? { layer: cpp.layer as LoreLayer } : {}),
    gate: { flags: list(gate.flags), minSink: isInt(gate.minSink) && gate.minSink > 0 ? gate.minSink : 0 },
    variants,
  }
}

/**
 * 提示詞組的 lore 那一塊（PROMPTS 13.3；原樣放在 Promptset.lore，外殼原樣轉交 LoreQuery.overrides）：
 *   { overrides?: [{ uid 或 id, content?, key?, keysecondary?, order?, constant?, disable?, comment?, name?, extensions?: { cpp?: {…} } }],
 *     added?: [一個完整的條目（lore_entry 的格式；uid 必填，id 沒寫就是 `user_<uid>`）] }
 * overrides 改現有的條目（uid 或 id 指到哪一筆；沒有這一筆就略過；extensions.cpp 一欄一欄蓋掉）；added 新增（id 與現有的相同就整筆取代）。
 * 格式不對的項目（改完那一筆格式不合格、新增的不合格）整項略過、那一筆照原樣，不丟錯（提示詞組來自玩家的匯入，AI 工坊的檢查另外提醒）。
 */
export interface LoreOverrides {
  overrides?: Array<Record<string, unknown>>
  added?: Array<Record<string, unknown>>
}

/**
 * 一個任務在提示詞組裡的世界書設定（PROMPTS 13.2 的 lore；Promptset.tasks[鍵].lore，外殼原樣轉交 LoreQuery.taskLore）：
 *   { modes?: LoreMode[]（這個任務收哪幾種方式；沒寫是全部；不在清單裡的方式回 idle）, match?: string[]（比對哪些欄位：任務頁的提示，
 *     比對的文字由外殼組好放在 LoreQuery.scan，這裡不用）, maxChars?: 這個任務的合計預算，取它和 LoreQuery.budget 較小的 }
 */
export interface TaskLore {
  modes?: LoreMode[]
  match?: string[]
  maxChars?: number
}

export function readTaskLore(v: unknown): TaskLore {
  if (!isRecord(v)) return {}
  const out: TaskLore = {}
  if (Array.isArray(v.modes)) out.modes = v.modes.filter((m): m is LoreMode => (MODES as readonly unknown[]).includes(m))
  if (Array.isArray(v.match)) out.match = v.match.filter(isText)
  if (typeof v.maxChars === 'number' && Number.isFinite(v.maxChars) && v.maxChars >= 0) out.maxChars = Math.floor(v.maxChars)
  return out
}

/** 登錄表的條目加上提示詞組的覆寫與新增，回傳這一份請求要看的全部條目（讀的人不改傳進來的東西）。 */
export function applyOverrides(base: Array<Record<string, unknown>>, ov: unknown): LoreEntry[] {
  // name 在登錄表裡是讀得到、列舉不到的（核心的 hideName），展開會掉，所以另外帶
  const raws: Array<Record<string, unknown>> = base.map((e) => ({ ...e, ...(isText(e.name) ? { name: e.name } : {}) }))
  if (isRecord(ov)) {
    const find = (p: Record<string, unknown>): number => raws.findIndex((e) => (isInt(p.uid) && e.uid === p.uid) || (isText(p.id) && e.id === p.id))
    for (const p of Array.isArray(ov.overrides) ? ov.overrides : []) {
      if (!isRecord(p)) continue
      const i = find(p)
      if (i < 0) continue
      const { uid: _u, id: _i, extensions, ...rest } = p
      const old = raws[i]!
      const oldExt = isRecord(old.extensions) ? old.extensions : {}
      const oldCpp = isRecord(oldExt.cpp) ? oldExt.cpp : {}
      // name 在登錄表裡是讀得到、列舉不到的（核心的 hideName），展開會掉，所以另外帶
      const merged: Record<string, unknown> = { ...old, ...rest }
      if (isRecord(extensions)) merged.extensions = { ...oldExt, ...extensions, cpp: { ...oldCpp, ...(isRecord(extensions.cpp) ? extensions.cpp : {}) } }
      if (entryProblems(merged).length === 0) raws[i] = merged // 改完格式不對的（例：content 改成數字）略過這一項，那一筆照原樣
    }
    for (const a of Array.isArray(ov.added) ? ov.added : []) {
      if (!isRecord(a) || !isInt(a.uid)) continue
      const e = { ...a, id: isText(a.id) ? a.id : `user_${a.uid}` }
      if (entryProblems(e).length > 0) continue
      const i = raws.findIndex((r) => r.id === e.id)
      if (i >= 0) raws[i] = e
      else raws.push(e)
    }
  }
  return raws.filter((e) => entryProblems(e).length === 0).map(readEntry)
}
