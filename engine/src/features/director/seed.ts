// L6 功能 director 的效果 event_seed { id, p? }（M6-director-seams；W42；dev/adr/0021 第五節）：讓一件事件「長出來」。
// later 的 event、NPC 日子的 spawn、事件結果都用它。照 p 擲（沒寫是 1；固定亂數＝存檔種子＋事件 id＋那一筆的序號），
// 中了把事件 id 記進 state.ext.director.seeded；那件事件下一次它的觸發點出現時，導演直接放行（flow.ts 的 collect）：
// 略過範圍的機率與冷卻、通知的每回合上限，requires、where、when 與內容篩選照查；放行一次就拿掉。一直沒有觸發的不過期。
// ai: false：AI 與玩家要的結果不能用（封閉清單，B022）。
//
// 欄位：id（資料裡的事件 id，要查得到）、p（0～1，選填）、seq（選填的整數，給同一件事件同一份報告裡擲好幾次的人錯開亂數；沒寫用報告的序號）。
// 已經在 seeded 裡的同一件不重複記；沒擲中的整筆拿掉（沒有白話、沒有提醒：這是看不見的機制）。

import type { Change, Effect, Kernel } from '../../core'
import { clone, deriveRng, isSafeInt, toMinutes } from '../../core'
import { EVENT_KIND, EXT, OWNER, directorOf } from './model'

export const EVENT_SEED = 'event_seed'

interface SeedEffect extends Effect {
  id: string
  p?: number
  seq?: number
}

export function registerEventSeed(k: Kernel): void {
  k.effects.register<SeedEffect>({
    kind: EVENT_SEED, owner: OWNER, ai: false,
    validate(raw, ctx) {
      const p: string[] = []
      if (typeof raw.id !== 'string' || raw.id.trim().length === 0) p.push('id 要是事件的 id')
      else if (!ctx.content.has(EVENT_KIND, raw.id)) p.push(`id：沒有「${raw.id}」這件事件（event_seed 只能讓資料裡的事件長出來）`)
      if (raw.p !== undefined && !(typeof raw.p === 'number' && Number.isFinite(raw.p) && raw.p >= 0 && raw.p <= 1)) p.push('p 要是 0～1 的數字（沒寫是 1）')
      if (raw.seq !== undefined && !isSafeInt(raw.seq)) p.push('seq 要是整數')
      return p
    },
    // 擲 p（固定亂數）；已經長出來的同一件不重複
    clamp(e, ctx) {
      if ((directorOf(ctx.state).seeded ?? []).some((x) => x.id === e.id)) return { effect: null }
      const p = e.p ?? 1
      if (p >= 1) return { effect: e }
      if (p <= 0) return { effect: null }
      return deriveRng(ctx.state.rng, `director/event_seed/${e.id}/${e.seq ?? ctx.state.seq.report}`).chance(p) ? { effect: e } : { effect: null }
    },
    toChanges(e, ctx): Change[] {
      const d = directorOf(ctx.state)
      return [{ op: 'ext', key: EXT, value: { ...clone(d), seeded: [...(d.seeded ?? []), { id: e.id, since: toMinutes(ctx.state.time) }] } }]
    },
    // 看不見的機制：沒有白話（呼叫的人略過空字串）
    describe: () => '',
  })
}
