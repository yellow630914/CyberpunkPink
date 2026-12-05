// L6 功能 netcombat：內海戰鬥的群眾讓場上的人被看著（M7-tuning-engine 下游 B，由 M7-tuning-core 做；LEWD_SYSTEM 第 4 節第 1 條「戰鬥裡場上有圍觀的人」；
// CYBERSPACE 6.9 節；dev/adr/0059 第一節、dev/adr/0061 第四節）。
//
// 回答核心的掛點 audience（core/state/hooks.ts）：有已提交的戰鬥（state.battle）、戰場是內海（mode.layer net）、battle.field 有群眾
// （圍觀 crowd:watch 或召集 crowd:rally，crowdstate.ts 的 crowdOf 讀得出來的才算）、問的這個人有一個單位還在場上（onField）→ 級距 0，by netcombat。
// 圍觀的是全場：被圍觀、受益的是哪一邊都算。讀的是 state.battle（已提交的那一份）：施放圍觀、召集的那一個行動之內看不到，下一個行動開始算。
// 核心照回答發檢定標籤 watched 與條件 watched（core/rules/audience.ts），這裡不自己發標籤。

import type { Kernel } from '../../core'
import { modeOf, onField } from '../../core'
import { crowdOf } from './crowdstate'
import { OWNER } from './model'

/** 群眾給的觀眾級距（0：有人在看，不加級距）。 */
export const CROWD_AUDIENCE_TIER = 0

export function installAudience(k: Kernel): void {
  k.hooks.on('audience', OWNER, ({ state, actor }) => {
    const b = state.battle
    if (!b || modeOf(k.content, b.mode)?.layer !== 'net') return
    const c = crowdOf(b)
    if (!c.watch && !c.rally) return
    if (!Object.values(b.units).some((u) => u.actor === actor && onField(u))) return
    return { tier: CROWD_AUDIENCE_TIER, by: OWNER }
  })
}
