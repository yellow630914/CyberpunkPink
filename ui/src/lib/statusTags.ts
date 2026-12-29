/**
 * 狀態記號（battle_status.tags；M7-DD1、GDD1-2 (a)）的下拉：技能條件與解狀態寫 `tag:<字>`，寫錯（`tag:mnd`）載入時擋不到，只是永遠不成立。
 * 所以世界編輯器挑選擇子時，記號只列「這個世界的狀態裡出現過的」（內建的加上現在這一包疊完之後生效的那一層）；
 * 種類（control、debuff…）是核心的固定幾個。純整理，不判斷條件成不成立。
 */
import { BATTLE_STATUS_KINDS, STATUS_DERIVED_KINDS, STATUS_TAG_PREFIX, statusSelectorName } from '@engine/src'
import type { WorldView } from '@engine/src'
import { winnerOf } from '@engine/src'

/** 欄位的鍵：值是狀態選擇子（技能條件 needs.status_kind、修正 when.other_status_kind、效果 unstatus 的 kinds） */
export const SELECTOR_KEYS: readonly string[] = ['status_kind', 'other_status_kind', 'kinds']

/** 這個世界的狀態裡出現過的記號（生效那一層的 tags；去重、排序） */
export function statusTagsOf(view: Pick<WorldView, 'kinds'>): string[] {
  const out = new Set<string>()
  for (const e of view.kinds.battle_status ?? []) {
    const tags = winnerOf(e).entry.tags
    if (Array.isArray(tags)) for (const t of tags) if (typeof t === 'string' && t.trim()) out.add(t)
  }
  return [...out].sort()
}

export interface SelectorOption { value: string; label: string }

/** 選擇子的下拉：核心的種類，加上 `tag:<字>`（只列出現過的記號）；label 是中文名，記號是世界自己取的字，連 `tag:` 照原字 */
export function selectorOptions(tags: readonly string[]): SelectorOption[] {
  const kinds = [...BATTLE_STATUS_KINDS, ...STATUS_DERIVED_KINDS]
  return [...kinds, ...tags.map((t) => `${STATUS_TAG_PREFIX}${t}`)].map((value) => ({ value, label: value.startsWith(STATUS_TAG_PREFIX) ? value : statusSelectorName(value) }))
}
