// L6 功能 director 的掛點 director.preview（M6 收尾修正批・丙；dev/adr/0022 庚組補記第 5 項）：唯讀地問「這個範圍、這個觸發點現在會抽到什麼」。
// 別的功能（channel 的 episodePreview）問 { state, scope, point, where? }，導演回答 { chance, events: [{ id, name, weight_pct }] }：
//   chance        範圍在這個觸發點擲中的機率（0～1）；範圍不存在、觸發點不在表裡、副本裡不放行、今天的件數滿了、還在冷卻是 0
//   events        現在過得了篩選（內容篩選、重複天數、where、when、requires、別的功能合成的候選）的候選，weight_pct 是權重占的百分比（加起來 100，一位小數）；沒有候選是空陣列
//   整件事的機率 ＝ chance × weight_pct / 100（和導演放行時「先擲範圍的機率、再從候選抽」同一個算法）
// 走和導演放行（flow.ts 的 collect）同一條篩選（scopeOpen、weightedPool），但不擲骰、不改狀態。where 裡沒有的鍵（例：播出前還不知道的 grade）比不到，寫了那個鍵的事件不算在候選裡。

import type { GameState, Kernel } from '../../core'
import { isRecord } from '../../core'
import type { ScopePreview } from './flow'
import { previewScope } from './flow'

declare module '../../core' {
  interface HookMap {
    /** 唯讀：這個範圍、這個觸發點現在的機率與候選（見 preview.ts 檔頭）。導演回答；沒有那個範圍也回答（chance 0、events 空）。 */
    'director.preview': [{ state: GameState; scope: string; point: string; where?: Record<string, unknown> }, ScopePreview | void]
  }
}

export type { ScopePreview } from './flow'

/** 回答掛點 director.preview（index.ts 的 install 呼叫）。 */
export function installPreview(k: Kernel, owner: string): void {
  k.hooks.on('director.preview', owner, ({ state, scope, point, where }) => previewScope(k, state, scope, point, isRecord(where) ? where : undefined))
}
