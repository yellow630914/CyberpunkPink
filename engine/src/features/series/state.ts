// L6 功能 series 的三種變更（照現況合併，不整份覆蓋）：
//   series.bind { series, who }       生活系列綁到那一位（建角時由效果 series_start 帶來）
//   series.done { member, status }    一個委託成員做完（done）或失敗（failed）；已經記過的不改（on_done、on_fail 只套一次）
//   series.seen { event }             一件成員事件走過了（出現過、收尾過）

import type { Change, GameState, Kernel } from '../../core'
import { clone } from '../../core'
import { EXT, OWNER, isText, readSeries } from './model'

export const BIND_OP = 'series.bind'
export const DONE_OP = 'series.done'
export const SEEN_OP = 'series.seen'

function write(s: GameState, f: (cur: ReturnType<typeof readSeries>) => void): void {
  const cur = readSeries(s)
  f(cur)
  s.ext[EXT] = clone({ bound: cur.bound, done: cur.done, seen: cur.seen })
}

export function registerOps(k: Kernel): void {
  k.changes.register<Change & { series: string; who: string }>({
    op: BIND_OP, owner: OWNER,
    validate: (_s, c) => [...(isText(c.series) ? [] : ['series 要是系列的 id']), ...(isText(c.who) ? [] : ['who 要是人物的 id'])],
    apply: (s, c) => write(s, (cur) => {
      cur.bound[c.series] = c.who
    }),
    describe: () => null,
  })
  k.changes.register<Change & { member: string; status: 'done' | 'failed' }>({
    op: DONE_OP, owner: OWNER,
    validate: (_s, c) => [...(isText(c.member) ? [] : ['member 要是委託成員的 id']), ...(c.status === 'done' || c.status === 'failed' ? [] : ['status 要是 done 或 failed'])],
    apply: (s, c) => write(s, (cur) => {
      if (cur.done[c.member] === undefined) cur.done[c.member] = c.status
    }),
    describe: () => null,
  })
  k.changes.register<Change & { event: string }>({
    op: SEEN_OP, owner: OWNER,
    validate: (_s, c) => (isText(c.event) ? [] : ['event 要是事件的 id']),
    apply: (s, c) => write(s, (cur) => {
      if (!cur.seen.includes(c.event)) cur.seen.push(c.event)
    }),
    describe: () => null,
  })
}
