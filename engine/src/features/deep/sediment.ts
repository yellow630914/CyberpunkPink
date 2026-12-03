// L6 功能 deep 的沉積（CYBERSPACE 8.6 節「沉積」；dev/adr/0021 W67）。
//
// 每個檔案庫（deep 的 net_region 的 archive_table 只有一列，給效果 deep_sediment）擲沉積：
//   次數 = 1 + (深度 − 1) + 海況的 sediment_plus（漲潮）+ 全隊沉溺 ≥ calm_at 的人數（60 以上的人撈沉積多擲一次，每個人一次）；首領起算是 2 次，牆在震再多 1 件。
//   每一次擲 d6：照 rules.sediment 的列（1～2 海域特有的、3 牆外的構裝、4 夢的樣本、5 牆外的 SKIN、6 印記或名字）；列裡的物品 id 是資料，查不到的略過。
//   海況「夢雨」：每個沉積再多一份夢的樣本（第 4 列）。
// 擲骰用固定亂數：這一趟、站的那一格、第幾次。

import type { GameState, Kernel } from '../../core'
import { deriveRng } from '../../core'
import type { DeepRules, DeepRun, SedimentRow } from './model'
import { SEDIMENT_EFFECT, deepRules, effectsOf, partyIds, readDeep, seaById, seaSediment } from './model'
import { itemExists, itemName } from './util'

const MAX_ROLLS = 24
/** d6 的第 4 列是夢的樣本（夢雨多給的那一份固定擲這一列）。 */
const DREAM_ROW = 3

export interface SedimentOpts {
  /** 首領保證 2 次 */
  boss?: boolean
  /** 擲骰用的鍵（站的那一格、首領是哪一場） */
  cell: string
}

export interface SedimentResult {
  /** 實際撈到的物品（一件一筆；查不到的略過） */
  items: string[]
  /** 擲了幾次（含夢雨多的） */
  rolls: number
  /** 全隊沉溺到溫和的門檻以上的人數（每人多擲一次） */
  calm: number
}

/** 一次沉積要擲幾次（不含夢雨多的那一份）。 */
export function sedimentCount(rules: DeepRules, run: Pick<DeepRun, 'depth' | 'state'>, calm: number, boss: boolean): number {
  const fx = effectsOf(rules, run)
  return Math.min(MAX_ROLLS, (boss ? 2 : 1) + Math.max(0, run.depth - 1) + (fx.sediment_plus ?? 0) + calm + (boss && (fx.grade_plus ?? 0) > 0 ? 1 : 0))
}

/** 全隊沉溺 ≥ calm_at 的人數。 */
export const calmCount = (state: GameState, rules: Pick<DeepRules, 'calm_at'>): number => partyIds(state).filter((id) => (state.actors[id]?.sink ?? 0) >= rules.calm_at).length

function pickFrom(k: Pick<Kernel, 'content'>, row: SedimentRow | undefined, seaItems: string[], rng: { pick<T>(l: readonly T[]): T }): string | null {
  if (!row) return null
  const list = (row.sea ? seaItems : row.items ?? []).filter((id) => itemExists(k, id))
  return list.length ? rng.pick(list) : null
}

/** 擲沉積（純函式：同一個狀態、同一個 cell 擲出一樣的東西）。不在一趟潛水裡是空的。 */
export function rollSediment(k: Pick<Kernel, 'content'>, state: GameState, o: SedimentOpts): SedimentResult {
  const run = readDeep(state).run
  const out: SedimentResult = { items: [], rolls: 0, calm: 0 }
  if (!run) return out
  const rules = deepRules(k)
  const fx = effectsOf(rules, run)
  const seaItems = seaSediment(seaById(k, run.sea))
  out.calm = calmCount(state, rules)
  const n = sedimentCount(rules, run, out.calm, o.boss === true)
  for (let i = 0; i < n; i++) {
    const rng = deriveRng(state.rng, `deep/${run.id}/sediment/${o.cell}/${i}`)
    const d = rng.int(1, 6)
    const id = pickFrom(k, rules.sediment[d - 1], seaItems, rng)
    out.rolls += 1
    if (id) out.items.push(id)
  }
  if (fx.dream_rain === true) {
    const rng = deriveRng(state.rng, `deep/${run.id}/sediment/${o.cell}/dream`)
    const id = pickFrom(k, rules.sediment[DREAM_ROW], seaItems, rng)
    out.rolls += 1
    if (id) out.items.push(id)
  }
  return out
}

/** 撈到的東西換成變更（同一種物品合成一筆）。 */
export function sedimentChanges(items: readonly string[]): Array<{ op: 'item'; id: string; qty: number }> {
  const count = new Map<string, number>()
  for (const id of items) count.set(id, (count.get(id) ?? 0) + 1)
  return [...count].map(([id, qty]) => ({ op: 'item' as const, id, qty }))
}

/** 撈到什麼的一句話。 */
export function sedimentLine(k: Pick<Kernel, 'content'>, r: SedimentResult): string {
  if (!r.items.length) return '沉積裡什麼也沒有，只有一點很輕的東西從指縫流走。'
  const names = [...new Set(r.items)].map((id) => `${itemName(k, id)}${r.items.filter((x) => x === id).length > 1 ? ` ×${r.items.filter((x) => x === id).length}` : ''}`)
  return `撈到沉積：${names.join('、')}${r.calm > 0 ? `（沉溺夠深的人多撈了 ${r.calm} 次）` : ''}`
}

/** 效果 deep_sediment（ai: false，只有內建的來源收）：站的這一格擲一份沉積。 */
export function registerSediment(k: Kernel, owner: string): void {
  const cellOf = (state: GameState): string => {
    const at = state.maps.at
    return at ? `${at.map}/${at.sheet}/${at.x}/${at.y}` : 'none'
  }
  k.effects.register({
    kind: SEDIMENT_EFFECT, owner, ai: false,
    validate: (raw) => Object.keys(raw).filter((f) => f !== 'kind' && f !== 'asked').map((f) => `${f}：沒有這個欄位（deep_sediment 不用寫別的）`),
    toChanges: (_e, ctx) => sedimentChanges(rollSediment(k, ctx.state, { cell: cellOf(ctx.state) }).items),
    describe: (_e, ctx) => sedimentLine(k, rollSediment(k, ctx.state, { cell: cellOf(ctx.state) })),
  })
}
