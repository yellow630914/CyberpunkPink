// L6 功能 idol 的變更種類（model.ts 檔頭列了三種）。只動 state.ext.idol，疊在同一份報告裡也不會互相蓋掉（一份報告可以先動用、再歸零）。
// 數字不會被扣成負的：扣超過的整份報告不收（動用次數的上限由 useGuard 與效果 guard_use 照人氣擋，這裡只守非負）。

import type { Change, GameState, Kernel } from '../../core'
import { isSafeInt } from '../../core'
import type { IdolState } from './model'
import { EXT, OWNER, guardRow, idolValue, isText, readIdol } from './model'

const write = (state: GameState, fn: (s: IdolState) => void): void => {
  const s = readIdol(state)
  fn(s)
  state.ext[EXT] = idolValue(s)
}

const whoOk = (v: unknown): v is string => isText(v) && v !== '__proto__'

export function installOps(k: Kernel): void {
  void k
  k.changes.register<Change & { who: string; used?: number; far?: number; bonus?: number }>({
    op: 'idol.guard', owner: OWNER,
    validate: (s, c) => {
      if (!whoOk(c.who)) return ['who 要是角色的 id']
      const p: string[] = []
      for (const f of ['used', 'far', 'bonus'] as const) if (c[f] !== undefined && !isSafeInt(c[f])) p.push(`${f} 要是整數（加減幾）`)
      if (p.length) return p
      const row = guardRow(readIdol(s), c.who)
      if (row.used + (c.used ?? 0) < 0) p.push(`動用次數不能扣成負的：有 ${row.used}，要扣 ${-(c.used ?? 0)}`)
      if (row.went_too_far + (c.far ?? 0) < 0) p.push(`做過頭的次數不能扣成負的：有 ${row.went_too_far}，要扣 ${-(c.far ?? 0)}`)
      if (row.bonus + (c.bonus ?? 0) < 0) p.push(`多的次數不能扣成負的：有 ${row.bonus}，要扣 ${-(c.bonus ?? 0)}`)
      return p
    },
    apply: (s, c) => write(s, (st) => {
      const row = guardRow(st, c.who)
      st.guard[c.who] = { used: row.used + (c.used ?? 0), went_too_far: row.went_too_far + (c.far ?? 0), bonus: row.bonus + (c.bonus ?? 0) }
    }),
  })

  k.changes.register<Change & { who: string }>({
    op: 'idol.shown', owner: OWNER,
    validate: (_s, c) => (whoOk(c.who) ? [] : ['who 要是角色的 id']),
    apply: (s, c) => write(s, (st) => { st.week[c.who] = { shown: true } }),
  })

  k.changes.register<Change & { reset: true }>({
    op: 'idol.week', owner: OWNER,
    validate: (_s, c) => (c.reset === true ? [] : ['要寫 reset: true']),
    apply: (s) => write(s, (st) => {
      for (const id of Object.keys(st.guard)) st.guard[id] = { ...st.guard[id]!, used: 0, bonus: 0 }
      st.week = {}
    }),
  })
}
