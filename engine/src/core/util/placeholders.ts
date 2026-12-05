// L1 純工具：內容裡的代號（M7-engine-A 第 5 節；dev/adr/0040 第五節；AUDIT-quests Q5／AJ3）。
//
// 事件的登場角色（$a～$d、$pc）、觸發點帶來的代號（$faction、$npc）、日子的列的 $self：內容寫代號，結算時換成 id。
// 兩種寫法：
//   整個字串剛好是 $鍵                      → 換成那個 id（'$a' → 'npc_mugi'）
//   結尾是 _$鍵（前面不含空白與 $）          → 結尾換成 _<id>（'ntr_kuga_accept_$a' → 'ntr_kuga_accept_npc_mugi'）：旗標名、計數器名「每個人一份」
// 物件的鍵只認結尾的寫法（later 的 flags: { ntr_kuga_guilt_$a: false }）。句子裡夾著的 $（「$500」「$a 笑了」）都不算，留給呼叫的人（feed 換名字）。
// 鍵可以帶一個屬性（M7-engine-I BP8；dev/adr/0056 第五節）：'$a.faction' 的鍵是 'a.faction'，呼叫的人在 ids 裡放 'a.faction' 才換得到（導演問掛點 director.role）。
// 導演（director）與 NPC 的日子（npcs）共用這一份，免得兩邊各寫一套。

import { isRecord } from './sanitize'

/** 代號的鍵：小寫英文開頭，小寫英數與底線；可以接一個「.屬性」（同樣的寫法；$a.faction）。 */
const KEY = '[a-z][a-z0-9_]*(?:\\.[a-z][a-z0-9_]*)?'
const WHOLE = new RegExp(`^\\$(${KEY})$`)
const SUFFIX = new RegExp(`^([^\\s$]+_)\\$(${KEY})$`)

/** 一個字串照代號換：整個或結尾對上、而且 ids 有那個鍵才換；不是代號或鍵沒有的回傳 null。 */
export function placeholderIn(s: string, ids: Readonly<Record<string, string>>): string | null {
  const whole = WHOLE.exec(s)
  if (whole) return Object.prototype.hasOwnProperty.call(ids, whole[1]!) ? ids[whole[1]!]! : null
  const tail = SUFFIX.exec(s)
  if (tail) return Object.prototype.hasOwnProperty.call(ids, tail[2]!) ? `${tail[1]}${ids[tail[2]!]}` : null
  return null
}

/** 這個字串是不是代號（整個或結尾）；key 給了就只看那個鍵。 */
export function isPlaceholder(s: string, key?: string): boolean {
  const m = WHOLE.exec(s) ?? SUFFIX.exec(s)
  if (!m) return false
  return key === undefined || m[m.length - 1] === key
}

/** 物件的鍵照代號換：只認結尾的 _$鍵（旗標名當鍵：later 的 flags）；整個是 $鍵 的鍵不換。 */
export const placeholderKey = (key: string, ids: Readonly<Record<string, string>>): string => (SUFFIX.test(key) ? (placeholderIn(key, ids) ?? key) : key)

/**
 * 整份結構往下找，把代號（整個字串、結尾的 _$鍵、物件的鍵結尾的 _$鍵）換成 ids 裡的 id。對不上的原樣留著。
 * 回傳新的，不改傳進來的。
 */
export function fillPlaceholders<T>(value: T, ids: Readonly<Record<string, string>>): T {
  if (typeof value === 'string') return (placeholderIn(value, ids) ?? value) as T
  if (Array.isArray(value)) return value.map((v) => fillPlaceholders(v, ids)) as unknown as T
  if (isRecord(value)) {
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(value)) out[placeholderKey(k, ids)] = fillPlaceholders(v, ids)
    return out as T
  }
  return value
}

/** 整份結構裡還有沒有代號（整個字串、結尾、物件的鍵結尾）；key 給了只找那個鍵。 */
export function usesPlaceholder(value: unknown, key?: string): boolean {
  if (typeof value === 'string') return isPlaceholder(value, key)
  if (Array.isArray(value)) return value.some((v) => usesPlaceholder(v, key))
  if (isRecord(value)) return Object.entries(value).some(([k, v]) => (SUFFIX.test(k) && isPlaceholder(k, key)) || usesPlaceholder(v, key))
  return false
}
