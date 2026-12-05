// L3 狀態核心：待處理清單（UI 3.3 節；M7-engine-followups 第二輪第 2 項；dev/adr/0030 第二節）。
//
// 「要玩家回應的事」（帳單付不出來、人情被討、名冊上的人出事、頻道的事件、委託等結算、戰敗等著選、契約的指令到期……）散在各個功能，
// 核心只給一個收集的掛點 pending.list：每個功能回答自己那一塊（一個陣列），核心驗格式、去重、排序。功能之間不互相 import。
// 「處理」不在這裡：介面照 kind 與 ref 打開那個功能自己的畫面；「稍後」只是介面不再跳出來，不寫存檔。
// 唯讀：不寫存檔、不擲骰。

import type { GameState } from '../types'
import { isRecord } from '../util/sanitize'
import { guardHooks } from './commit'
import type { StateKernel } from './kernel'

/** 一件待處理的事（功能回答掛點 pending.list 的一列）。 */
export interface PendingEntry {
  /** 穩定的 id：同一件事每次問都一樣（建議 `<功能>:<那一件的 id>`）；同一個 id 只留第一個 */
  id: string
  /** 種類（給程式的）：bill、favor、roster、channel、commission、defeat、contract、event……；介面照它挑色塊與入口 */
  kind: string
  /** 一句標題 */
  title: string
  /** 一兩句說明（選填） */
  body?: string
  /** 擋住行動（不處理不能做別的事；介面觸發時直接開對話框，左邊一條紅線）；沒寫是 false */
  blocking?: boolean
  /** 期限（總分鐘，同 toMinutes）；沒有期限是 null 或不寫 */
  due?: number | null
  /** 那一件在功能裡的 id（介面開對應的畫面用；選填） */
  ref?: string
  /**
   * 這一件是誰的事：人、中間人這一類的 id（介面直接開那一位的畫面用；選填；M7-engine-followups-3 第 8 項）。
   * 例：中間人指名找你、做完等入帳的委託，是那位中間人的 id
   */
  who?: string
}

/** pendingList 回的一列：驗過、補上回答的功能（owner）。 */
export interface PendingItem {
  id: string
  kind: string
  title: string
  body?: string
  blocking: boolean
  due: number | null
  ref?: string
  /** 這一件是誰的事（PendingEntry.who） */
  who?: string
  /** 回答的功能 id */
  owner: string
}

const ID_RE = /^[A-Za-z0-9][A-Za-z0-9_.:@#/-]{0,127}$/
const KIND_RE = /^[a-z][a-z0-9_]{0,31}$/
const isText = (v: unknown): v is string => typeof v === 'string' && v.trim() !== ''

/** 一列合不合格：id、kind 的格式，title 要有字，body、ref 是文字，blocking 是布林，due 是整數或 null。 */
export function pendingEntryProblems(e: unknown): string[] {
  if (!isRecord(e)) return ['要是一個物件']
  const p: string[] = []
  if (typeof e.id !== 'string' || !ID_RE.test(e.id)) p.push('id 要是英數開頭、1～128 字的識別字')
  if (typeof e.kind !== 'string' || !KIND_RE.test(e.kind)) p.push('kind 要是小寫英文開頭的識別字')
  if (!isText(e.title)) p.push('title 要有字')
  if (e.body !== undefined && typeof e.body !== 'string') p.push('body 要是文字')
  if (e.ref !== undefined && !isText(e.ref)) p.push('ref 要是文字')
  if (e.who !== undefined && !isText(e.who)) p.push('who 要是文字（人或中間人的 id）')
  if (e.blocking !== undefined && typeof e.blocking !== 'boolean') p.push('blocking 要是布林')
  if (e.due !== undefined && e.due !== null && !Number.isSafeInteger(e.due)) p.push('due 要是整數（總分鐘）或 null')
  return p
}

/**
 * 現在待處理的事（問掛鉤 pending.list，見檔頭）。格式不對的列丟掉（探針記一筆 pending.bad）、同一個 id 只留第一個；
 * 排序：擋路的在前，再照期限（早的在前，沒有期限的最後），同時的照回答的功能、再照 id。沒有人回答是空陣列。
 */
export function pendingList(k: StateKernel, state: GameState): PendingItem[] {
  const out: PendingItem[] = []
  const seen = new Set<string>()
  const results = guardHooks(k, state, 'pending.list', () => k.hooks.run('pending.list', { state }))
  for (const { owner, result } of results) {
    if (result === undefined || result === null) continue
    if (!Array.isArray(result)) {
      k.probe.emit('core/state/pending', 'pending.bad', { owner, problems: ['回答要是陣列'] })
      continue
    }
    for (const e of result as unknown[]) {
      const problems = pendingEntryProblems(e)
      if (problems.length > 0) {
        k.probe.emit('core/state/pending', 'pending.bad', { owner, problems })
        continue
      }
      const x = e as PendingEntry
      if (seen.has(x.id)) continue
      seen.add(x.id)
      out.push({
        id: x.id, kind: x.kind, title: x.title, ...(x.body ? { body: x.body } : {}), blocking: x.blocking === true,
        due: typeof x.due === 'number' ? x.due : null, ...(x.ref !== undefined ? { ref: x.ref } : {}), ...(x.who !== undefined ? { who: x.who } : {}), owner,
      })
    }
  }
  const dueKey = (d: number | null): number => (d === null ? Number.POSITIVE_INFINITY : d)
  return out.sort((a, b) =>
    Number(b.blocking) - Number(a.blocking) || dueKey(a.due) - dueKey(b.due) || (a.owner < b.owner ? -1 : a.owner > b.owner ? 1 : 0) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
}
