// L6 commission 的任務鏈接縫（M7-chains-a；dev/adr/0029 第一、二節；AI_TASKS 3.18 節）。
//   路由：commission.* → gig_stage（階段）；commission.finish／failed → gig_end（結束：算關係、寫正文 gig）；commission.breathe → rest_short（階段之間的喘口氣：不寫、不算一樓）。
//   掛點 relate.cast：commission.finish／failed 時，回副本裡輔助面去過的人（run.aux.log 每一筆的 people，去掉主角）。
// 暫定（M7-chains-a 第四節）：人選只算輔助面去過的人；不含委託人（employer 是勢力的 id，不是角色）。
// 補一個工單沒寫的：commission.failed 套用時副本已經回到入口（狀態裡沒有 run），輔助面的紀錄在失敗的記號 result.aux_log 裡（resultOf 帶進去的），
//   沒有 run 時改讀那裡；兩處都沒有紀錄就不回答。

import type { GameState, Kernel } from '../../core'
import { isRecord } from '../../core'
import { failedOf } from './close'
import { readRun } from './model'

const FINISH = 'commission.finish'
const FAILED = 'commission.failed'

/** 輔助面的紀錄（每一筆有 people）：進行中讀 run.aux.log，副本已經收掉的失敗讀失敗的記號。 */
function auxLog(state: GameState, action: string): unknown[] {
  const run = readRun(state)
  if (run) return run.aux?.log ?? []
  if (action !== FAILED) return []
  const log = failedOf(state)?.result.aux_log
  return Array.isArray(log) ? log : []
}

export function installChains(k: Kernel, owner: string): void {
  // 完整的優先於前綴
  k.chainRoutes.route({ action: FINISH, chain: 'gig_end', owner })
  k.chainRoutes.route({ action: FAILED, chain: 'gig_end', owner })
  k.chainRoutes.route({ action: 'commission.breathe', chain: 'rest_short', owner })
  k.chainRoutes.route({ action: 'commission.*', chain: 'gig_stage', owner })

  k.hooks.on('relate.cast', owner, (q) => {
    if (q.action !== FINISH && q.action !== FAILED) return undefined
    const people: string[] = []
    for (const r of auxLog(q.state, q.action)) {
      if (isRecord(r) && Array.isArray(r.people)) for (const id of r.people) if (typeof id === 'string' && id !== q.state.pc && !people.includes(id)) people.push(id)
    }
    return people.length > 0 ? people : undefined
  })
}
