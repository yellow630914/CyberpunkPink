// L6 功能 series 的效果 series_start 與條件 series。
//   效果 series_start { series, who }：生活系列的開頭（生命軌跡的結果帶 series 時，建角提交會變成這個效果；who 是那條結果生成的 NPC）。
//         記下這個系列綁的是誰，系列變成可見。內建專用（ai: false）。
//   條件 series { id, status?, bound? }：status 是 visible（看得到）、done（收進已完成）；bound 是 true／false（有沒有綁人）。都沒寫是 visible；寫了幾個要全部成立。

import type { Change, Condition, Effect, Kernel } from '../../core'
import { BIND_OP } from './state'
import { OWNER, SERIES_STATUSES, isText, readSeries, seriesOf } from './model'
import { seriesDone, seriesVisible } from './status'

interface StartEffect extends Effect {
  series: string
  who: string
}

export const START = 'series_start'

export function registerEffect(k: Kernel): void {
  k.effects.register<StartEffect>({
    kind: START, owner: OWNER, ai: false,
    validate(raw) {
      const p = Object.keys(raw).filter((f) => !['kind', 'asked', 'series', 'who'].includes(f)).map((f) => `${f}：沒有這個欄位（可以寫：series、who）`)
      if (!isText(raw.series)) p.push('series 要是系列的 id')
      if (!isText(raw.who)) p.push('who 要是人物的 id（生活系列綁的那一位）')
      return p
    },
    toChanges: (e): Change[] => [{ op: BIND_OP, series: e.series, who: e.who }],
    // 內部記號（建角時的那一筆）：不寫成一行
    describe: () => '',
  })
}

interface SeriesCond extends Condition {
  kind: 'series'
  id: string
  status?: (typeof SERIES_STATUSES)[number]
  bound?: boolean
}

export function registerCondition(k: Kernel): void {
  k.conditions.register<SeriesCond>({
    kind: 'series', owner: OWNER,
    validate(raw) {
      const p: string[] = Object.keys(raw).filter((f) => !['kind', 'id', 'status', 'bound'].includes(f)).map((f) => `${f}：沒有這個欄位`)
      if (!isText(raw.id)) p.push('id 要是系列的 id')
      if (raw.status !== undefined && !(SERIES_STATUSES as readonly unknown[]).includes(raw.status)) p.push(`status 要是 ${SERIES_STATUSES.join('、')} 其中一個（visible 看得到、done 收進已完成）`)
      if (raw.bound !== undefined && typeof raw.bound !== 'boolean') p.push('bound 要是 true 或 false（有沒有綁人）')
      return p
    },
    test(c, { state }) {
      const bound = readSeries(state).bound[c.id] !== undefined
      if (c.bound !== undefined && bound !== c.bound) return false
      const def = c.status !== undefined || c.bound === undefined ? seriesOf(k, c.id) : undefined
      if (c.status === 'done') return def !== undefined && seriesDone(k, state, def)
      if (c.status === 'visible' || c.bound === undefined) return def !== undefined && seriesVisible(k, state, def)
      return true
    },
    describe(c) {
      const name = seriesOf(k, c.id)?.name ?? c.id
      const parts: string[] = []
      if (c.bound !== undefined) parts.push(c.bound ? `「${name}」要綁了人` : `「${name}」還沒綁人`)
      if (c.status === 'done') parts.push(`「${name}」要已經完成`)
      else if (c.status === 'visible' || c.bound === undefined) parts.push(`「${name}」要已經開始`)
      return parts.join('，')
    },
  })
}
