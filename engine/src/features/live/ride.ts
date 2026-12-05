// L6 功能 live 回答 transit 的「車上能做的事」（掛點 transit.ride_uses；M7-engine-followups-feature 第二節、DISTRICTS 1.2.1）：開直播。
// 照開播前的檢查（slotOptions：沒有主角、已經在直播、頻道沒開、這裡不准錄影……；回第一句）；車上做得到，月台上也可以。
// 活動 ride 放行開播與收播的報告：live 的 commit:live. 本來就由 allowEverywhere 放行每一種活動，不另外加。transit 的型別不 import：形狀照抄。唯讀。

import type { GameState, Kernel } from '../../core'
import { OWNER } from './model'
import { slotOptions } from './slot'

export const START_USE = 'live.start'

interface RideAnswer { id: string; name: string; block?: string | null; minutes?: number; hint?: string }

export function installRide(k: Kernel): void {
  const onHook = k.hooks.on.bind(k.hooks) as unknown as (name: string, owner: string, fn: (p: { state: GameState }) => RideAnswer[]) => void
  onHook('transit.ride_uses', OWNER, ({ state }) => {
    const options = slotOptions(k, state)
    const block = options.some((o) => o.can) ? null : (options.find((o) => o.why)?.why ?? '現在沒有能開的直播。')
    return [{ id: START_USE, name: '開直播', block, hint: '在車上也能開一場時段直播。' }]
  })
}
