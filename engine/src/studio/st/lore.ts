// 世界書（M7-st-import 第 9 項；PROMPTS 第 9 節、13.1；features/lore/model.ts 的 lore_entry 格式）。
// 酒館世界書的 entries（物件或陣列）變成 lore_entry：uid、comment、key、keysecondary、content、order、constant、disable 照搬，
// 本遊戲的欄位放 extensions.cpp（mode 照 disable → off、constant → constant、其餘 keyword；adult 預設 false）。
// 任何深度的 age 欄位低於 18：照收，那個 age 不帶過來（條目只取下面列的欄位），報告記一筆（使用者 2026-12-04：不擋，免得匯入失敗；H5 照舊由引擎固定接「所有人物都是成年人」）。不檢查文字的內容。

import { MIN_AGE, isRecord, underageAt } from '../../core'
import type { StReportBuilder } from './report'
import { nameOf, safeKey } from './report'
import { ST_LIMITS } from './types'
import type { StLoreEntry } from './types'

/** 照搬或用到的欄位（其餘有意義的值列進報告）。 */
const MAPPED = ['uid', 'key', 'keysecondary', 'comment', 'content', 'order', 'constant', 'disable', 'selective', 'selectiveLogic', 'name', 'id']
/** 不影響意思的欄位（不列）。 */
const IGNORED = ['displayIndex', 'addMemo', 'extensions', 'vectorized', 'automationId', 'triggers', 'outletName']
/** 這些值是酒館的預設，等於預設時不列。 */
const DEFAULTS: Record<string, unknown> = { position: 0, depth: 4, probability: 100, useProbability: true, role: null, scanDepth: null, caseSensitive: null, matchWholeWords: null, useGroupScoring: null, groupWeight: 100, ignoreBudget: false }

const keyList = (v: unknown): string[] => {
  const list = Array.isArray(v) ? v : typeof v === 'string' ? v.split(',') : []
  return list.filter((x): x is string => typeof x === 'string').map((x) => x.trim()).filter((x) => x !== '')
}

const meaningful = (k: string, v: unknown): boolean => {
  if (k in DEFAULTS && v === DEFAULTS[k]) return false
  if (v === undefined || v === null || v === false || v === '' || v === 0) return false
  if (Array.isArray(v) && v.length === 0) return false
  if (isRecord(v) && Object.keys(v).length === 0) return false
  return true
}

export function convertStLore(raw: Record<string, unknown>, r: StReportBuilder): StLoreEntry[] {
  const entries = Array.isArray(raw.entries) ? raw.entries : isRecord(raw.entries) ? Object.values(raw.entries) : []
  let list = entries
  if (list.length > ST_LIMITS.lore) {
    r.warn('lore', `世界書的條目超過 ${ST_LIMITS.lore} 條，只收前 ${ST_LIMITS.lore} 條`, undefined, list.length)
    list = list.slice(0, ST_LIMITS.lore)
  }
  const out: StLoreEntry[] = []
  const unmapped = new Map<string, number>()
  const ids = new Set<string>()
  let logic = 0
  list.forEach((e, i) => {
    if (!isRecord(e)) return void r.skipped('lore', '不是一個條目（物件），略過', `#${i + 1}`)
    const uid = typeof e.uid === 'number' && Number.isInteger(e.uid) ? e.uid : i
    const name = nameOf(e.name ?? e.comment, `條目 ${uid}`)
    const under = underageAt(e)
    if (under.length) {
      r.count('loreUnderage')
      r.adapted('lore', `${under.join('、')} 低於 ${MIN_AGE}：年齡不帶過來（所有人物都是成年人），條目照收`, name)
    }
    if (typeof e.content !== 'string') return void r.skipped('lore', '沒有內容（content），略過', name)
    if (e.content.length > ST_LIMITS.entryChars) return void r.skipped('lore', `太大（超過 ${ST_LIMITS.entryChars} 字），略過`, name, e.content.length)
    let id = `st_${uid}`.toLowerCase().replace(/[^a-z0-9_.:-]/g, '_')
    while (ids.has(id)) id = `${id}_${i + 1}`
    ids.add(id)
    const disable = e.disable === true || e.enabled === false
    const constant = e.constant === true
    const key = keyList(e.key)
    // selective 是 false 時酒館不看次關鍵字
    const second = e.selective === false ? [] : keyList(e.keysecondary)
    if (second.length && typeof e.selectiveLogic === 'number' && e.selectiveLogic !== 0) logic++
    const entry: StLoreEntry = {
      id, name, uid,
      ...(typeof e.comment === 'string' && e.comment ? { comment: e.comment } : {}),
      key, ...(second.length ? { keysecondary: second } : {}),
      content: e.content,
      order: typeof e.order === 'number' && Number.isFinite(e.order) ? e.order : 100,
      constant, disable,
      extensions: { cpp: { mode: disable ? 'off' : constant ? 'constant' : 'keyword', adult: false } },
    }
    out.push(entry)
    r.kept('lore', disable ? '照原樣匯入（停用）' : constant ? '照原樣匯入（常駐）' : '照原樣匯入（關鍵字）', name)
    for (const [k, v] of Object.entries(e)) {
      if (MAPPED.includes(k) || IGNORED.includes(k) || k === 'enabled') continue
      if (meaningful(k, v)) unmapped.set(k, (unmapped.get(k) ?? 0) + 1)
    }
  })
  if (logic) r.adapted('lore', `次關鍵字的邏輯本遊戲只有「再命中其中一個」，${logic} 條改用這個`, 'selectiveLogic', logic)
  for (const [k, n] of unmapped) r.skipped('lore', `本遊戲的世界書沒有這個設定，略過（${n} 條）`, safeKey(k), n)
  r.count('lore', out.length)
  return out
}
