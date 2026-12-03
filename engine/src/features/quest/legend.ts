// L6 功能 quest：傳奇終幕的選版（M6-legend；DATA 14.9、14.7、14.12；dev/adr/0021 第四節「傳奇的選版」、W37；SERIES 第 6 節）。
//
// `kind: commission` 的任務點寫 `variants` 時（不寫 `commission`）：
//   進入那一步（run.ts 的 launchDraft，原本 launch 委託的地方）由上而下取第一個 `when` 成立的版本，沒有就取預設版（不寫 `when` 的那一個）；
//   `picked[<點>] = 版本 id`（state.ext.quest.active[<線>].picked）與 launch 委託（那一版的 commission）寫在同一份報告；
//   委託做完照那一版的 `ending` 結算（結局的 reward.set_flags 立世界旗標 end_<計數器>_<版本>）。
// 入口只預告一句（story_rule.legend_hint；視窗的 hint），不給計數器的數字、不列版本。
// 撤退與委託失敗回到「進入之前」的快照時 picked 跟著回去：快照是委託開始那一刻存的，晚於這一份 launch 報告，所以裡面還有 picked，
//   掛點 rewind.keep 在回去之後的狀態上把它拿掉（有 reason 才算：副本內戰敗回到階段開始、重來戰鬥都沒有 reason，picked 留著，不重選）。
// 這個檔只放純函式與掛點；不 import 別的 L6。

import type { Condition, GameState, Kernel } from '../../core'
import { isRecord } from '../../core'
import { conditionReads, convertRequires, requiresHold } from './convert'
import { OWNER, counterDef, peekStore, questRules, readStore, storeChange } from './model'

export interface Variant {
  id: string
  /** null：預設版（沒寫 when） */
  when: Condition[] | null
  commission: string
  ending: string | null
}

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0

/** 任務點的 variants（照資料的順序）；沒寫或不是陣列是 null。壞掉的版本（不是物件、沒有 id）略過，載入檢查早就擋下了。 */
export function variantsOf(k: Kernel, raw: unknown): Variant[] | null {
  if (!Array.isArray(raw)) return null
  const out: Variant[] = []
  for (const v of raw) {
    if (!isRecord(v) || !isText(v.id)) continue
    out.push({
      id: v.id,
      when: v.when === undefined ? null : convertRequires(k, v.when, { refs: false }).conditions,
      commission: isText(v.commission) ? v.commission : '',
      ending: isText(v.ending) ? v.ending : null,
    })
  }
  return out
}

/**
 * 現在會選到哪一版（純函式）：由上而下第一個 when 成立的，沒有就預設版；兩個都沒有是 null（載入檢查擋得到的都擋了，
 * 剩下的是 when 讀了計數器以外的東西、執行時剛好都不成立的情形：這一步灰掉）。
 */
export function pickVariant(k: Kernel, state: GameState, variants: readonly Variant[]): Variant | null {
  for (const v of variants) if (v.when !== null && requiresHold(k, state, v.when)) return v
  return variants.find((v) => v.when === null) ?? null
}

/** 這一點存著的版本 id（沒有是 null）。 */
export function pickedOf(state: Pick<GameState, 'ext'>, quest: string, node: string): string | null {
  return peekStore(state).active[quest]?.picked[node] ?? null
}

/** 入口的預告（一句話；不給數字、不列版本）。 */
export const legendHint = (k: Pick<Kernel, 'content'>): string => questRules(k).legend_hint

/** 沒有版本選得出來時，給玩家看的原因。 */
export const NO_VARIANT = '這一趟現在還不能開始。'

// ---- 載入檢查：每個整數恰好落在一個版本 ----

/** 一串條件在給定的計數器值下成立嗎；看不懂的條件（旗標、量表……）是 null（算不出來）。 */
function evalCounters(c: unknown, values: Readonly<Record<string, number>>): boolean | null {
  if (!isRecord(c)) return null
  switch (c.kind) {
    case 'counter': {
      if (typeof c.key !== 'string' || !c.key.startsWith('story:')) return null
      const v = values[c.key.slice('story:'.length)]
      if (v === undefined) return null
      return (typeof c.min !== 'number' || v >= c.min) && (typeof c.max !== 'number' || v <= c.max)
    }
    case 'all': case 'any': {
      const rs = (Array.isArray(c.of) ? c.of : []).map((x) => evalCounters(x, values))
      if (c.kind === 'all') return rs.includes(false) ? false : rs.includes(null) ? null : true
      return rs.includes(true) ? true : rs.includes(null) ? null : false
    }
    case 'not': {
      const r = evalCounters(c.of, values)
      return r === null ? null : !r
    }
    default: return null
  }
}

/** 組合太多就不枚舉（四個內建計數器全部同時讀也只有 19×7×7×7 種，遠低於這個數）。 */
const ENUM_MAX = 200_000

/**
 * 版本的涵蓋（DATA 14.9、14.12）：讀到的計數器在宣告的範圍內，每一種組合恰好落在一個版本；
 * 有預設版時只擋重疊（沒有成立的版本都歸預設版）。回傳問題句（不帶欄位路徑）。
 * 只看得懂計數器的條件（counter、all、any、not）：任何一個 when 讀了旗標、量表之類算不出來的東西，整段略過（不能靜態證明，也不能亂擋）。
 */
export function variantCoverageProblems(k: Kernel, variants: readonly Variant[]): string[] {
  const named = variants.filter((v): v is Variant & { when: Condition[] } => v.when !== null)
  const hasDefault = variants.some((v) => v.when === null)
  const ids = [...new Set(named.flatMap((v) => conditionReads(v.when).counters))].sort()
  if (ids.length === 0) return []
  const defs = ids.map((id) => counterDef(k, id))
  if (defs.some((d) => d === undefined)) return []
  const ranges = defs.map((d) => d!)
  let total = 1
  for (const d of ranges) total *= d.max - d.min + 1
  if (total > ENUM_MAX) return []

  const gaps: string[] = []
  const overlaps: string[] = []
  const values: Record<string, number> = {}
  const label = (): string => ids.map((id) => `${id}＝${values[id]}`).join('、')
  const walk = (i: number): boolean => {
    if (i === ids.length) {
      const hits: string[] = []
      for (const v of named) {
        // 每個 when 是一串條件，全部成立才算
        const r = evalCounters({ kind: 'all', of: v.when }, values)
        if (r === null) return false
        if (r) hits.push(v.id)
      }
      if (hits.length > 1) overlaps.push(`${label()} 時 ${hits.join('、')} 同時成立`)
      else if (hits.length === 0 && !hasDefault) gaps.push(label())
      return true
    }
    const d = ranges[i]!
    for (let n = d.min; n <= d.max; n++) {
      values[ids[i]!] = n
      if (!walk(i + 1)) return false
    }
    return true
  }
  if (!walk(0)) return []

  const out: string[] = []
  const show = (list: string[]): string => `${list.slice(0, 3).join('；')}${list.length > 3 ? `……（共 ${list.length} 種）` : ''}`
  if (gaps.length > 0) out.push(`版本有漏：${show(gaps)} 時沒有任何版本成立，又沒有預設版（不寫 when 的那一個）`)
  if (overlaps.length > 0) out.push(`版本有重疊：${show(overlaps)}`)
  return out
}

// ---- 掛點 ----

/** 撤退與失敗回到入口之後：快照裡的 picked 拿掉（重新進入時重新讀計數器重選）。視窗留著，讓 activity.end 的失敗結算照舊找得到它。 */
export function installLegend(k: Kernel): void {
  k.hooks.on('rewind.keep', OWNER, ({ restored, reason }) => {
    if (reason === undefined) return
    const w = peekStore(restored).window
    if (!w || w.step !== 'wait' || w.launched !== 'commission') return
    const store = readStore(restored)
    const a = store.active[w.quest]
    if (!a || a.picked[w.node] === undefined) return
    delete a.picked[w.node]
    return [storeChange(store)]
  })
}
