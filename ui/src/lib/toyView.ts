/**
 * 成人道具給玩家看的字（0ik ⑥）：名字很詩意（晚安、暖流、咬咬），要讓人一眼看出是什麼。
 * 純函式，只讀內容與計數器：叫法是說明（desc）開頭那一句（0ig 把「眼罩」「按摩油」寫在說明最前面），
 * 剩幾次是內容的 uses 減去引擎記的計數器（引擎的 USE_COUNTER，鍵 use:<物品 id>）；不判斷能不能用、不算效果。
 */

/** 引擎記「這個道具用過幾次」的計數器前綴（features/scene/model.ts 的 USE_COUNTER；一瓶幾次的道具用到最後一次才從背包拿掉） */
export const TOY_USE_COUNTER = 'use:'

interface ToyLike { id?: string; name?: string; category?: string; desc?: string; uses?: number; consumable?: boolean; scene?: unknown }

/** 說明開頭那一句（到第一個句號為止）；太長或帶冒號、逗號的是在講效果，不是叫法 */
function firstSentence(desc: string): string | null {
  const i = desc.indexOf('。')
  const s = (i < 0 ? desc : desc.slice(0, i)).trim()
  if (s === '' || s.length > 10 || /[：:，,、；;（()）\d+-]/.test(s)) return null
  return s
}

/** 成人道具的叫法（說明開頭那一句，例如晚安→眼罩）；不是成人道具、沒有叫法、叫法和名字一樣是 null */
export function toyAlias(item: ToyLike | null | undefined): string | null {
  if (!item || item.category !== 'toy' || typeof item.desc !== 'string') return null
  const s = firstSentence(item.desc)
  return s && s !== item.name ? s : null
}

/** 名字旁加上叫法：晚安（眼罩）；沒有叫法就是原名 */
export function nameWithAlias(name: string, item: ToyLike | null | undefined): string {
  const a = toyAlias(item)
  return a ? `${name}（${a}）` : name
}

/** 說明拿掉開頭的叫法（標題已經寫了，不重複）；拿掉會變空就原樣 */
export function descWithoutAlias(item: ToyLike): string {
  const desc = item.desc ?? ''
  if (toyAlias(item) === null) return desc
  const i = desc.indexOf('。')
  const rest = desc.slice(i + 1).trim()
  return rest === '' ? desc : rest
}

/** 場景裡的成人道具：一份可以用幾次（內容的 uses；沒寫是 1）、還剩幾次（總次數減引擎記的計數）。不是消耗品（用不完）是 null。 */
export function toyUses(item: ToyLike | null | undefined, counters: Readonly<Record<string, number>> | undefined): { total: number; left: number } | null {
  if (!item || item.scene === undefined || item.consumable !== true) return null
  const total = typeof item.uses === 'number' && item.uses >= 2 ? item.uses : 1
  const done = item.id ? counters?.[`${TOY_USE_COUNTER}${item.id}`] ?? 0 : 0
  return { total, left: Math.max(1, total - done) }
}
