// L6 功能 director：一則傳聞（M7-event-effects；EVENTS 第 3 節的表、dev/adr/0025「後果」；不變式 1514）。
//   效果  rumor { text?, district? }：主角聽到一則傳聞（計數器 rumor:heard +1，報告一行）；AI 也能用
// 暫定佔位：SERIES 的線索池做好之後改成從池子挑；現在 text 是事件或 AI 寫的一句話，沒寫就只記一次「聽到了」。

import type { Effect, Kernel } from '../../core'
import { OWNER } from './model'

export const RUMOR_HEARD = 'rumor:heard'
export const RUMOR_MAX = 80

interface RumorEffect extends Effect { text?: string; district?: string }

export function registerRumor(k: Kernel): void {
  k.effects.register<RumorEffect>({
    kind: 'rumor', owner: OWNER,
    validate(raw, ctx) {
      const p = Object.keys(raw).filter((f) => f !== 'kind' && f !== 'asked' && f !== 'text' && f !== 'district').map((f) => `${f}：沒有這個欄位（可以寫：text、district）`)
      if (raw.text !== undefined) {
        if (typeof raw.text !== 'string' || raw.text.trim().length === 0) p.push('text 要是非空的一句話')
        else if ([...raw.text].length > RUMOR_MAX) p.push(`text 最多 ${RUMOR_MAX} 字`)
      }
      if (raw.district !== undefined) {
        if (typeof raw.district !== 'string' || raw.district.trim().length === 0) p.push('district 要是區的 id')
        else if (ctx.content.hasKind('district') && !ctx.content.has('district', raw.district)) p.push(`district：查不到區 ${raw.district}`)
      }
      return p
    },
    toChanges: () => [{ op: 'counter', key: RUMOR_HEARD, delta: 1 }],
    describe: (e) => (e.text !== undefined ? `聽到一則傳聞：${e.text}` : '聽到一則傳聞。'),
  })
}
