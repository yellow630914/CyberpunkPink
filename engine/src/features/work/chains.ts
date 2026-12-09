// L6 work 的任務鏈接縫（M7-chains-a；dev/adr/0029 第一、二節；AI_TASKS 3.13 節）。
//   路由：work.shift → work_shift（算關係、寫正文）。判定與小費照舊由程式算（dev/adr/0016 G15；M7-plan 9.18 CL）。work.promote 不登記，照舊走 narrated。
//   掛點 relate.cast：報告是 work.shift 而且有草稿時，找 timeline 裡 tag 是 work.shift 的那一拍，讀 data.job，
//   那份工作的雇主（employer，或 employer_role 生成、記在工作狀態上的那一位；M7-small-6）是狀態裡的角色就回 [雇主]。帶去的夥伴已經在草稿的 party 裡，不用回。
//   第一次上班才生的那一位：草稿帶著生他的變更（actor.add）與記下他的工作狀態，外殼算關係時先把草稿套在一份複本上再問這個掛點（shell/draftChains.ts castStateOf；待修 #26），所以第一班就算他。

import type { Kernel } from '../../core'
import { isRecord } from '../../core'
import { SHIFT_ACTION, jobEntry } from './model'
import { employerOf } from './employer'

export function installChains(k: Kernel, owner: string): void {
  k.chainRoutes.route({ action: SHIFT_ACTION, chain: 'work_shift', owner })
  k.hooks.on('relate.cast', owner, (q) => {
    if (q.action !== SHIFT_ACTION || !q.draft) return undefined
    const beat = q.draft.timeline.find((b) => b.tag === SHIFT_ACTION)
    const job = isRecord(beat?.data) ? beat.data.job : undefined
    const entry = typeof job === 'string' ? jobEntry(k, job) : undefined
    const employer = entry ? employerOf(q.state, entry) : undefined
    return employer && q.state.actors[employer] ? [employer] : undefined
  })
}
