// L4 規則核心：願意上鏡（dev/adr/0026 6.4 節最後一條；DATA 第 8 節 npc 的 stream_ok；不變式 1538）。
//
// 有的人不在意你把有他的帶子發出去：npc 內容寫 stream_ok: true，或存檔裡的角色 ext.stream_ok === true（生成的人）。
// 直播的同意（features/live 的 consentOf）與擅自發布的原諒（features/media 的 consentCheck）讀同一個函式，功能之間不互相 import。
// 暫定（使用者 2026-12-04；dev/adr/0026）。

import type { GameState } from '../types'
import type { ContentRegistry } from '../content/registry'

/** 這個人願不願意上鏡：npc 內容（有 npc 種類時）的 stream_ok 是 true，或存檔角色的 ext.stream_ok 是 true。其他都是 false（'yes' 也是 false）。唯讀。 */
export function willingOnCamera(k: { content: Pick<ContentRegistry, 'get' | 'hasKind'> }, state: Pick<GameState, 'actors'>, who: string): boolean {
  if (typeof who !== 'string' || !who) return false
  if (k.content.hasKind('npc') && (k.content.get('npc', who) as { stream_ok?: unknown } | undefined)?.stream_ok === true) return true
  const a = state.actors && Object.hasOwn(state.actors, who) ? state.actors[who] : undefined
  return a?.ext?.stream_ok === true
}
