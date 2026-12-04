// 條目與順序（M7-st-import 第 2 項；PROMPTS 2.6 對應表「提示詞條目、prompt_order」「marker 槽位」「聊天紀錄之後」「預填」「不在 prompt_order 裡的條目」）。
// counts 記的是檔案本身的事實（prompts、order、enabled、markers、notInOrder、late、depth、tooBig）；匯入時另外做的調整
// （SPreset 標記拿掉後變空的停用、同一個 radio 組只留一條開著）記在 emptied、radioOff。

import { isRecord } from '../../core'
import type { StReportBuilder } from './report'
import { nameOf } from './report'
import { stripSpreset } from './spreset'
import { ST_LIMITS } from './types'
import type { StEntry, StPlace, StRole } from './types'

/** marker 槽位的中文名（報告用）。 */
export const ST_MARKER_NAMES: Readonly<Record<string, string>> = {
  chatHistory: '對話紀錄', worldInfoBefore: '世界書（前）', worldInfoAfter: '世界書（後）', charDescription: '角色描述',
  charPersonality: '角色個性', scenario: '情境', personaDescription: '玩家角色描述', dialogueExamples: '範例對話',
}

export interface StEntriesOut {
  entries: StEntry[]
  orderOf?: number | string
  prefill?: { text: string }
}

const roleOf = (v: unknown): StRole => (v === 'user' || v === 'assistant' ? v : 'system')

/** 選 prompt_order：character_id 是 100001 的那一組，沒有就 100000，再沒有就第一組。 */
export function pickStOrder(v: unknown): Record<string, unknown> | undefined {
  const list = Array.isArray(v) ? v.filter(isRecord).filter((o) => Array.isArray(o.order)) : []
  const by = (id: number) => list.find((o) => o.character_id === id || o.character_id === String(id))
  return by(100001) ?? by(100000) ?? list[0]
}

interface Seq { p: Record<string, unknown>; id: string; on: boolean; inOrder: boolean }

/** chat completion 的預設：照 prompt_order 產生條目。 */
export function readStPrompts(preset: Record<string, unknown>, r: StReportBuilder): StEntriesOut {
  const rawPrompts = (preset.prompts as unknown[]).filter(isRecord)
  r.count('prompts', (preset.prompts as unknown[]).length)
  let prompts = rawPrompts
  if (prompts.length > ST_LIMITS.prompts) {
    r.warn('entry', `條目超過 ${ST_LIMITS.prompts} 條，只收前 ${ST_LIMITS.prompts} 條`, undefined, prompts.length)
    prompts = prompts.slice(0, ST_LIMITS.prompts)
  }
  // identifier → 條目（重複的 identifier 加 #2、#3）
  const byId = new Map<string, Record<string, unknown>>()
  const keyed: Array<[string, Record<string, unknown>]> = []
  prompts.forEach((p, i) => {
    let id = typeof p.identifier === 'string' && p.identifier ? p.identifier : `prompt_${i + 1}`
    for (let n = 2; byId.has(id); n++) id = `${String(p.identifier ?? `prompt_${i + 1}`)}#${n}`
    byId.set(id, p)
    keyed.push([id, p])
  })

  const seq: Seq[] = []
  const used = new Set<string>()
  const order = pickStOrder(preset.prompt_order)
  let orderOf: number | string | undefined
  if (order) {
    if (typeof order.character_id === 'number' || typeof order.character_id === 'string') orderOf = order.character_id
    const list = (order.order as unknown[]).filter(isRecord)
    r.count('order', list.length)
    r.kept('order', '照這一組的順序與開關', orderOf === undefined ? undefined : String(orderOf))
    for (const o of list) {
      if (o.enabled === true) r.count('enabled')
      const id = typeof o.identifier === 'string' ? o.identifier : ''
      const p = byId.get(id)
      if (!p) { r.warn('order', '順序裡有這一條，但條目裡找不到，略過', nameOf(id, '(沒有 identifier)')); continue }
      if (used.has(id)) continue
      used.add(id)
      if (p.marker === true) r.count('markers')
      seq.push({ p, id, on: o.enabled === true, inOrder: true })
    }
    for (const [id, p] of keyed) {
      if (used.has(id)) continue
      r.count('notInOrder')
      seq.push({ p, id, on: false, inOrder: false })
    }
  } else {
    r.adapted('order', '沒有 prompt_order：照條目的順序與各自的開關')
    for (const [id, p] of keyed) {
      if (p.enabled !== false) r.count('enabled')
      if (p.marker === true) r.count('markers')
      seq.push({ p, id, on: p.enabled !== false, inOrder: true })
    }
  }

  const chat = seq.findIndex((s) => s.p.marker === true && s.id === 'chatHistory')
  const entries: StEntry[] = []
  seq.forEach((s, i) => {
    const { p } = s
    const name = nameOf(p.name, s.id)
    const deep = p.injection_position === 1
    const place: StPlace = deep
      ? { depth: typeof p.injection_depth === 'number' && Number.isInteger(p.injection_depth) && p.injection_depth >= 0 ? p.injection_depth : 4 }
      : chat >= 0 && i > chat ? 'late' : 'front'
    if (deep) r.count('depth')
    if (s.on && place === 'late') r.count('late')
    if (!s.inOrder && order) r.adapted('entry', '不在順序裡，匯入成停用', name)
    if (p.marker === true) {
      entries.push({ id: s.id, name, role: 'system', text: '', on: s.on, place, marker: s.id })
      r.adapted('marker', `由遊戲提供（${ST_MARKER_NAMES[s.id] ?? '槽位'}）`, name)
      return
    }
    const raw = typeof p.content === 'string' ? p.content : ''
    if (raw.length > ST_LIMITS.entryChars) {
      r.count('tooBig')
      return void r.skipped('entry', `太大（超過 ${ST_LIMITS.entryChars} 字），略過`, name, raw.length)
    }
    const sp = stripSpreset(raw)
    let on = s.on
    let marks = 0
    for (const [k, n] of Object.entries(sp.kinds)) { r.count(`spreset.${k}`, n); r.count('spresetMarks', n); marks += n }
    const e: StEntry = { id: s.id, name, role: roleOf(p.role), text: sp.text, on, place }
    if (sp.group) {
      e.name = sp.group.label
      e.group = { name: sp.group.name, exclusive: sp.group.exclusive }
      r.adapted('group', `改名為「${sp.group.label}」，分到「${sp.group.name}」（${sp.group.exclusive ? '只能開一個' : '可以複選'}）`, name)
    }
    if (marks > 0 && raw.trim() !== '' && sp.text.trim() === '') {
      if (on) { r.count('emptied'); on = false; e.on = false }
      r.adapted('spreset', '拿掉 SPreset 的標記之後是空的，匯入成停用', name)
    }
    if (on) r.kept('entry', '照原樣匯入', e.name)
    entries.push(e)
  })

  // 同一個 radio 組裡開著不只一條：只留順序最前的
  const radio = new Set<string>()
  const opened = new Set<string>()
  for (const e of entries) {
    if (!e.group?.exclusive) continue
    radio.add(e.group.name)
    if (!e.on) continue
    if (opened.has(e.group.name)) {
      e.on = false
      r.count('radioOff')
      r.adapted('group', `「${e.group.name}」只能開一個，這一條關掉（留順序最前的那一條）`, e.name)
    } else opened.add(e.group.name)
  }
  r.count('radioGroups', radio.size)

  // 預填：最後一條開著的條目是 assistant（不是槽位）才算
  let prefill: { text: string } | undefined
  const lastOn = [...entries].reverse().find((e) => e.on)
  if (lastOn && lastOn.role === 'assistant' && !lastOn.marker) {
    entries.splice(entries.indexOf(lastOn), 1)
    prefill = { text: lastOn.text }
    r.adapted('prefill', '預填：Anthropic 與部分服務不收，送出時改成指示', lastOn.name)
  }
  const ap = typeof preset.assistant_prefill === 'string' ? preset.assistant_prefill : ''
  if (ap.trim() !== '') {
    if (prefill) r.skipped('prefill', '以最後一條條目的預填為準，這一個略過', 'assistant_prefill')
    else {
      prefill = { text: ap }
      r.adapted('prefill', '預填：Anthropic 與部分服務不收，送出時改成指示', 'assistant_prefill')
    }
  }
  if (preset.continue_prefill === true) r.skipped('prefill', '本遊戲沒有「繼續」，略過', 'continue_prefill')
  if (typeof preset.assistant_impersonation === 'string' && preset.assistant_impersonation.trim() !== '') r.skipped('prefill', '本遊戲沒有「代寫」，略過', 'assistant_impersonation')

  const total = entries.reduce((n, e) => n + (e.on ? e.text.length : 0), 0) + (prefill?.text.length ?? 0)
  if (total > ST_LIMITS.enabledChars) r.warn('entry', `開著的條目合計 ${total} 字，超過 ${ST_LIMITS.enabledChars} 字：前段很長，會吃掉請求的預算`, undefined, total)
  return { entries, ...(orderOf !== undefined ? { orderOf } : {}), ...(prefill ? { prefill } : {}) }
}

/** 舊的三鍵預設：main_prompt、nsfw_prompt、jailbreak_prompt 照這個順序變成三條（都在前段；有字的開著）。 */
export function readStLegacy(preset: Record<string, unknown>, r: StReportBuilder): StEntriesOut {
  const entries: StEntry[] = []
  const names: Record<string, string> = { main_prompt: '主要提示詞', nsfw_prompt: 'NSFW 提示詞', jailbreak_prompt: '越獄提示詞' }
  for (const k of ['main_prompt', 'nsfw_prompt', 'jailbreak_prompt']) {
    const v = preset[k]
    if (typeof v !== 'string') continue
    r.count('prompts')
    if (v.length > ST_LIMITS.entryChars) {
      r.count('tooBig')
      r.skipped('entry', `太大（超過 ${ST_LIMITS.entryChars} 字），略過`, k, v.length)
      continue
    }
    const on = v.trim() !== ''
    if (on) r.count('enabled')
    entries.push({ id: k, name: names[k]!, role: 'system', text: v, on, place: 'front' })
    r.adapted('entry', '舊格式的預設：照 main、nsfw、jailbreak 的順序放在前段', k)
  }
  return { entries }
}
