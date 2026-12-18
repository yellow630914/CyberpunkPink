// L6 功能 scene：回答掛點 audience（M7-tuning-engine E1；dev/adr/0059 第一節；LEWD_SYSTEM 第 4 節第 1 條「成人場景有人在看」）。
// 進行中的成人場景裡、還在場的人（座位上沒有離場的，或在旁邊的圈子裡），這一場「有人在看」（場景的 audience）或不是單人、在場的有三人以上時，級距 0。
// 直播中的「有人在看」由 live 自己回答（級距照觀看數），這裡不重算；核心取最高的那一個。

import type { Kernel } from '../../core'
import { OWNER, sceneRawOf } from './model'
import { cameraOn } from './watch'

/** 三人以上的場也算被看著（night.ts 的 condEnv 同一條）。 */
export const CROWD_MIN = 3

export function installSceneAudience(k: Kernel): void {
  k.hooks.on('audience', OWNER, ({ state, actor }) => {
    const s = sceneRawOf(state)
    if (!s) return
    const here = s.seats.some((x) => x.id === actor && !x.out) || s.circles.some((c) => c.people.includes(actor) && !(c.out ?? []).includes(actor))
    if (!here) return
    const crowd = s.kind !== 'solo' && s.seats.filter((y) => !y.out).length >= CROWD_MIN
    return s.audience === true || cameraOn(s) || crowd ? { tier: 0, by: OWNER } : undefined
  })
}
