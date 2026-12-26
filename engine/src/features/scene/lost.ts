// L6 功能 scene：讀檔時進行中的場景用的體位不在了（v0.1.7 SD-3）。
// 場景存的是體位的 id；存檔之後那個體位從內容裡拿掉了，畫面與每一步（連「停下」）都查不到它，玩家出不來。
// 讀檔時（save.loaded）改用這一圈挑得到的體位（和沒有人主動選時同一套：Play.positionFor），連接、契合、回合都照舊；save.repair 那一份報告多一句（report.before）。
// 這個人數一個體位都沒有時不換：Play.pos 退到一份空的，場景照樣做得完、停得下來。單人的姿勢查不到時本來就退到第一個（Play.pose）。

import type { Change, GameState, Kernel } from '../../core'
import { EXT, OWNER, POSITION_KIND, sceneRawOf } from './model'
import type { PositionEntry } from './model'
import { Play, diceOf } from './play'

/** 進行中的場景的體位不在這份內容裡：換成哪一個；還在、單人、沒有場景、沒有可換的是 null。 */
function lostPosition(k: Kernel, state: GameState): { play: Play; next: PositionEntry } | null {
  const s = sceneRawOf(state)
  if (!s || s.kind === 'solo' || k.content.has(POSITION_KIND, s.position)) return null
  const play = new Play(k, state, s, diceOf(state, s))
  const next = play.positionFor(play.activeIds())
  return next ? { play, next } : null
}

export function installLostPosition(k: Kernel): void {
  k.hooks.on('save.loaded', OWNER, ({ state }) => {
    const lost = lostPosition(k, state)
    if (!lost) return
    const { play: p, next } = lost
    p.s.position = next.id
    p.s.roles = p.assignRoles(next, p.decider())
    if (!p.s.used_positions.includes(next.id)) p.s.used_positions.push(next.id)
    return [{ op: 'ext', key: EXT, value: p.s } as Change]
  })
  k.hooks.on('report.before', OWNER, ({ state, draft }) => {
    const lost = draft.action === 'save.repair' ? lostPosition(k, state) : null
    return lost ? { changes: [], lines: [`這一場用的體位「${lost.play.s.position}」在這份內容裡找不到了（多半是拿掉或改過世界包），改成「${lost.next.name}」。`] } : undefined
  })
}
