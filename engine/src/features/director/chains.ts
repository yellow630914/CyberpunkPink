// L6 director 的任務鏈接縫（M7-chains-a；dev/adr/0029 第一、二節；AI_TASKS 3.12 節）。
//   路由：event.choose → 鏈 event（進不進場景、算關係、寫正文）。event.open 等其餘的報告不登記，照舊走 narrated。
//   掛點 relate.cast：事件進行中（報告是 event.choose，或玩家送出「我要做別的」的自由行動）回事件登場的人。
// 暫定（M7-chains-a 第四節）：不回臨時角色（沒有人認領、只有名字的 ext.event_temp 角色）；沒有開著的事件不回答。
// 回答只讀狀態：openEventOf 回的是複本。

import type { Kernel } from '../../core'
import { openEventOf } from './run'

/** 帶臨時角色標記的角色（導演開事件時沒人回答 director.cast 的登場角色）。 */
const TEMP_FLAG = 'event_temp'

export function installChains(k: Kernel, owner: string): void {
  k.chainRoutes.route({ action: 'event.choose', chain: 'event', owner })
  k.hooks.on('relate.cast', owner, (q) => {
    if (q.action !== 'event.choose' && q.input === undefined) return undefined
    const open = openEventOf(q.state)
    if (!open) return undefined
    return Object.values(open.cast).filter((id) => q.state.actors[id]?.ext?.[TEMP_FLAG] !== true)
  })
}
