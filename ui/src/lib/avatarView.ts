// 小頭像（G1；PortraitAvatar.vue）的純整理：沒有圖時顯示名字第一個字、尺寸的檔位、立繪的主體（誰是主角用 player，其他都是 npc）。
// 沒有任何規則：有沒有圖、哪一版是目前，都是引擎的圖庫給的（stores/engine.ts 的 images）。

export const AVATAR_SIZES = ['sm', 'md', 'lg'] as const
export type AvatarSize = (typeof AVATAR_SIZES)[number]

/** 名字的第一個字（照碼位取，不會把代理對切成亂碼）；空的名字回「？」。 */
export function avatarGlyph(name: string | null | undefined): string {
  const first = [...(name ?? '').trim()][0]
  return first ?? '？'
}

/** 立繪的主體：主角是 player，其他人（隊員、NPC）都是 npc（和引擎的 image.subject 一致）。 */
export function avatarSubject(id: string, isPlayer = false): { kind: 'player' | 'npc'; id: string } {
  return { kind: isPlayer ? 'player' : 'npc', id }
}
