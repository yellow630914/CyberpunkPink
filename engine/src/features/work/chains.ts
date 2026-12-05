// L6 work 的任務鏈接縫（M7-chains-a；dev/adr/0029 第一、二節；AI_TASKS 3.13 節）。
//   路由：work.shift → work_shift（算關係、寫正文）。判定與小費照舊由程式算（dev/adr/0016 G15；M7-plan 9.18 CL）。work.promote 不登記，照舊走 narrated。
//   掛點 relate.cast：報告是 work.shift 而且有草稿時，找 timeline 裡 tag 是 work.shift 的那一拍，讀 data.job，
//   那份工作的雇主（employer）是狀態裡的角色就回 [雇主]。帶去的夥伴已經在草稿的 party 裡，不用回。

import type { Kernel } from '../../core'
import { isRecord } from '../../core'
import { SHIFT_ACTION, jobEntry } from './model'

export function installChains(k: Kernel, owner: string): void {
  k.chainRoutes.route({ action: SHIFT_ACTION, chain: 'work_shift', owner })
  k.hooks.on('relate.cast', owner, (q) => {
    if (q.action !== SHIFT_ACTION || !q.draft) return undefined
    const beat = q.draft.timeline.find((b) => b.tag === SHIFT_ACTION)
    const job = isRecord(beat?.data) ? beat.data.job : undefined
    const employer = typeof job === 'string' ? jobEntry(k, job)?.employer : undefined
    return employer && q.state.actors[employer] ? [employer] : undefined
  })
}
