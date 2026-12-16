// L6 功能 npcs：稱呼範例 call_example（0cs-6A；NPC_SYSTEM 7.0 節、dev/work/0cs-6-call-examples.md）。
// 編輯器與詳情裡「你怎麼叫他」「他怎麼叫你」旁邊可以點的字：點了只是填進輸入框，玩家照樣自由改、自由寫。
// **範例不是白名單**（最高準則）：這裡只管範例清單怎麼列；玩家存的稱呼只看字數（callNamesBlock），不查有沒有在範例裡、不篩字、不改寫。
// 內容篩選（tags 被玩家關掉）只讓範例不列，不影響玩家自己打同樣的字。
// 內容種類 call_example（owner npcs，不可蓋）：id（call_ 開頭）、side（them 你怎麼叫他／me 他怎麼叫你／both）、text（1～CALL_MAX 字）、group、tags、order。
// 對外：callExamples。

import type { ContentEntry, GameState, Kernel } from '../../core'
import { isSafeInt, tagsAllowed } from '../../core'
import { CALL_MAX, OWNER } from './model'

export const CALL_EXAMPLE_KIND = 'call_example'
export const CALL_EXAMPLE_SIDES = ['them', 'me', 'both'] as const
export type CallExampleSide = (typeof CALL_EXAMPLE_SIDES)[number]

export interface CallExampleView {
  id: string
  text: string
  group: string | null
}

const sideOk = (v: unknown): v is CallExampleSide => (CALL_EXAMPLE_SIDES as readonly unknown[]).includes(v)

function problems(e: ContentEntry): string[] {
  const p: string[] = []
  if (!e.id.startsWith('call_')) p.push('id 要以 call_ 開頭')
  if (typeof e.name !== 'string' || e.name.trim() === '') p.push('name 要是不空的字串（編輯器清單裡看的名字）')
  if (!sideOk(e.side)) p.push(`side 要是 ${CALL_EXAMPLE_SIDES.join('、')} 其中一個（them 你怎麼叫他、me 他怎麼叫你、both 兩邊都能用）`)
  if (typeof e.text !== 'string' || e.text.length < 1 || e.text.length > CALL_MAX) p.push(`text 要是 1～${CALL_MAX} 個字的字串（範例的字）`)
  if (e.group !== undefined && (typeof e.group !== 'string' || e.group.trim() === '')) p.push('group 要是不空的字串（分組的名字），或不寫')
  if (e.order !== undefined && !(isSafeInt(e.order))) p.push('order 要是整數（組裡的順序），或不寫')
  if (e.tags !== undefined && (!Array.isArray(e.tags) || e.tags.some((t) => typeof t !== 'string' || t.trim() === ''))) p.push('tags 要是字串的陣列（內容篩選的標籤），或不寫')
  return p
}

export function installCallExamples(k: Kernel): void {
  k.content.defineKind({ kind: CALL_EXAMPLE_KIND, owner: OWNER, validate: problems })
}

/**
 * 這一邊可以點的範例：side 是 them 的列 them 與 both，me 的列 me 與 both。
 * 排序：組照「第一次出現的順序」（內容的順序），沒寫 group 的排最後（group: null）；組裡照 order，沒寫 order 的排組裡最後，再照 id。
 * 內容篩選關掉的不列；沒有範例是空陣列。只管清單：玩家自己寫的稱呼不看這份清單。
 */
export function callExamples(k: Pick<Kernel, 'content'>, state: Pick<GameState, 'rules'>, side: 'them' | 'me'): CallExampleView[] {
  if (!k.content.hasKind(CALL_EXAMPLE_KIND)) return []
  const rows = k.content.list<ContentEntry & { side: CallExampleSide; text: string; group?: string; order?: number; tags?: string[] }>(CALL_EXAMPLE_KIND)
    .filter((e) => (e.side === side || e.side === 'both') && tagsAllowed(state.rules, e.tags))
  const groupAt = new Map<string, number>()
  for (const e of rows) if (typeof e.group === 'string' && !groupAt.has(e.group)) groupAt.set(e.group, groupAt.size)
  const gi = (e: { group?: string }): number => (typeof e.group === 'string' ? groupAt.get(e.group)! : Number.MAX_SAFE_INTEGER)
  const oi = (e: { order?: number }): number => (typeof e.order === 'number' ? e.order : Number.MAX_SAFE_INTEGER)
  return [...rows]
    .sort((a, b) => gi(a) - gi(b) || oi(a) - oi(b) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    .map((e) => ({ id: e.id, text: e.text, group: typeof e.group === 'string' ? e.group : null }))
}
