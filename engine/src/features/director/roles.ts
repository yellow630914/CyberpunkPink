// L6 功能 director：登場角色的屬性代號（M7-engine-I BP8；dev/adr/0056 第五節）。
//
// 效果、條件、指示裡可以寫 $a.faction 這種「登場角色（或代號綁到的人）的某個屬性」：導演對每個代號是角色 id 的（登場角色、代號綁到在場角色的、$pc）
// 問掛點 director.role，回答的功能給一份 { 屬性: 值 }（npcs 答 faction）；換代號用的表多 'a.faction' 這種鍵（核心的 fillPlaceholders 認得一個「.屬性」）。
// 沒有人答、或答的值不是字串的，那個代號照舊換不到：效果整筆略過、戰鬥的敵人退成沒有勢力（tokens.ts），和換不到的 $faction 一樣。
// 和 director.bind 同一個慣例：回答是平的 { 鍵: 字串 }，鍵是小寫英數與底線；處理函式只讀，不改狀態。

import type { GameState, Kernel } from '../../core'
import { isRecord, usesPlaceholder } from '../../core'

declare module '../../core' {
  interface HookMap {
    /**
     * 一個在場角色的屬性（M7-engine-I BP8）：回答 { faction: 勢力的 id, … }（npcs 照 npcOf 答 faction）。導演把它變成 $<代號>.<屬性>。
     * 同一個屬性好幾個功能都答時取第一個（照登記的順序）。處理函式只讀，不改狀態。
     */
    'director.role': [{ state: GameState; actor: string }, Record<string, string> | void]
  }
}

const ATTR_KEY = /^[a-z][a-z0-9_]*$/

/** 每個值是在場角色的代號（鍵不帶「.」的），問一次 director.role，回傳 { '<代號>.<屬性>': 值 }。 */
export function roleAttrs(k: Pick<Kernel, 'hooks'>, state: GameState, ids: Readonly<Record<string, string>>): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [role, id] of Object.entries(ids)) {
    if (role.includes('.') || !Object.hasOwn(state.actors, id)) continue
    for (const { result } of k.hooks.run('director.role', { state, actor: id })) {
      if (!isRecord(result)) continue
      for (const [key, v] of Object.entries(result)) {
        const at = `${role}.${key}`
        if (ATTR_KEY.test(key) && typeof v === 'string' && v.length > 0 && out[at] === undefined) out[at] = v
      }
    }
  }
  return out
}

/** 換代號用的表加上屬性代號（ids 本身的鍵優先）。 */
export const withRoleAttrs = (k: Pick<Kernel, 'hooks'>, state: GameState, ids: Readonly<Record<string, string>>): Record<string, string> => ({ ...roleAttrs(k, state, ids), ...ids })

/** 這份結構有沒有用到屬性代號（$x.y）：沒有就不必問 director.role。 */
export const usesRoleAttr = (value: unknown): boolean => {
  if (!usesPlaceholder(value)) return false
  const walk = (v: unknown): boolean => (typeof v === 'string' ? /\$[a-z][a-z0-9_]*\.[a-z]/.test(v) : Array.isArray(v) ? v.some(walk) : isRecord(v) ? Object.entries(v).some(([k2, x]) => /\$[a-z][a-z0-9_]*\.[a-z]/.test(k2) || walk(x)) : false)
  return walk(value)
}
