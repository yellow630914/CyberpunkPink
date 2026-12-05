// L6 功能 gear 回答 transit 的「車上能做的事」（掛點 transit.ride_uses；M7-engine-followups-feature 第二節、DISTRICTS 1.2.1）：整理背包。
// 一直都可以（月台上、車上都可以）；介面打開背包，不是報告，不用放行。transit 的型別不 import：形狀照抄。唯讀。

import type { Kernel } from '../../core'
import { OWNER } from './model'

export const SORT_USE = 'gear.sort'

interface RideAnswer { id: string; name: string; block?: string | null; minutes?: number; hint?: string }

export function installRide(k: Kernel): void {
  const onHook = k.hooks.on.bind(k.hooks) as unknown as (name: string, owner: string, fn: () => RideAnswer[]) => void
  onHook('transit.ride_uses', OWNER, () => [{ id: SORT_USE, name: '整理背包', block: null, hint: '看一看身上帶了什麼，換一換。' }])
}
