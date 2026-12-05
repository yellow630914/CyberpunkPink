// L6 功能 media 回答 transit 的「車上能做的事」（掛點 transit.ride_uses；M7-engine-followups-feature 第二節、DISTRICTS 1.2.1）：看帶子。
// 身上有可以用的素材（materialsOf 不是空的）才做得到；沒有就回「你身上沒有可以看的帶子。」。介面打開素材的畫面（mediaView）；
// 只是看，不寫報告，不用放行活動 ride；之後要在車上做的動作（剪、發布……）要寫報告時再放行 commit:media.。transit 的型別不 import：形狀照抄。唯讀。

import type { GameState, Kernel } from '../../core'
import { materialsOf } from './chain'
import { OWNER } from './model'

export const TAPES_USE = 'media.tapes'

interface RideAnswer { id: string; name: string; block?: string | null; minutes?: number; hint?: string }

export function installRide(k: Kernel): void {
  const onHook = k.hooks.on.bind(k.hooks) as unknown as (name: string, owner: string, fn: (p: { state: GameState }) => RideAnswer[]) => void
  onHook('transit.ride_uses', OWNER, ({ state }) => [{
    id: TAPES_USE, name: '看帶子', block: materialsOf(k, state).length > 0 ? null : '你身上沒有可以看的帶子。', hint: '翻一翻手上錄好的帶子與剪好的片。',
  }])
}
