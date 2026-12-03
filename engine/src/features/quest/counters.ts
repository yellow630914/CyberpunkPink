// L6 功能 quest：劇情計數器（DATA 14.8；dev/adr/0021 第四節、W38）。
//   效果 counters   `{ kind: 'counters', values: { <id>: ±n }, source? }`（ai: false）：每個計數器算 applied（夾值之後實際動的量；已在邊界是 0，照記），
//                   出核心的 story_counter 變更，並在 state.ext.quest.counter_log 記一筆 { id, applied, source, day }（最多 counter_log_max 筆）。報告卡上沒有數字（遊戲裡不直接顯示數字）。
//   存檔修復        game.new：起始值不是 0 的計數器寫起始值；save.loaded：世界包改了範圍之後，讀進來的舊值重新夾一次，並出一條警告（探針）。

import type { Change, Effect, GameState, Kernel } from '../../core'
import { clamp, isRecord, isSafeInt, storyCounter, storyCounterKey } from '../../core'
import { OWNER, counterDef, counterDefs, questRules, readStore, storeChange } from './model'

interface CountersEffect extends Effect {
  values: Record<string, number>
  source?: string
}

const SOURCE_MAX = 80

/** 一組計數器變動的變更：每個計數器一筆 story_counter（照 id 排序，結果和寫的順序無關），加上 counter_log 與整份進度的 ext 變更。 */
export function counterChanges(k: Kernel, state: GameState, values: Record<string, number>, source: string | null): Change[] {
  const rules = questRules(k)
  const store = readStore(state)
  const out: Change[] = []
  for (const id of Object.keys(values).sort()) {
    const def = counterDef(k, id)
    const delta = values[id]
    if (!def || delta === undefined) continue
    const now = storyCounter(state, id)
    const applied = clamp(now + delta, def.min, def.max) - now
    out.push({ op: 'story_counter', id, delta, applied, min: def.min, max: def.max })
    store.counter_log.push({ id, applied, source, day: state.time.day })
  }
  if (out.length === 0) return out
  if (store.counter_log.length > rules.counter_log_max) store.counter_log.splice(0, store.counter_log.length - rules.counter_log_max)
  return [...out, storeChange(store)]
}

/** 效果 counters 的格式（載入檢查與註冊都用）：values 是 { 計數器 id: 非 0 整數 }；refs 時計數器要有宣告。 */
export function countersProblems(k: Kernel, raw: Record<string, unknown>, refs = true): string[] {
  const p: string[] = []
  if (!isRecord(raw.values) || Object.keys(raw.values).length === 0) p.push('values 要是 { 計數器的 id: ±整數 }（至少一個）')
  else {
    for (const [id, d] of Object.entries(raw.values)) {
      if (!(isSafeInt(d) && d !== 0)) p.push(`values.${id} 要是非 0 的整數`)
      if (refs && !counterDef(k, id)) p.push(`values.${id}：沒有宣告這個計數器（內建的有 wall、hizakura、contract、truth）`)
    }
  }
  if (raw.source !== undefined && !(typeof raw.source === 'string' && raw.source.trim() && raw.source.length <= SOURCE_MAX)) p.push(`source 要是一句短的來源（例：fx_lian.2、fx_lian.ending；最多 ${SOURCE_MAX} 字）`)
  for (const key of Object.keys(raw)) if (!['kind', 'values', 'source', 'asked'].includes(key)) p.push(`${key}：不認得的欄位（只有 values、source）`)
  return p
}

export function installCounters(k: Kernel): void {
  k.effects.register<CountersEffect>({
    // 計數器只有內建的內容能動（AI、玩家的結果、later、NPC 的日子、介面都不行；DATA 14.8「誰能改」）
    kind: 'counters', owner: OWNER, ai: false,
    validate: (raw) => countersProblems(k, raw),
    toChanges: (e, ctx) => counterChanges(k, ctx.state, e.values, e.source ?? null),
    // 遊戲裡不直接顯示數字：沒有一行白話（有人要列結果時自己略過空字串）
    describe: () => '',
  })
}

/** 計數器存檔值的修復：起始值不是 0 的、還沒有存過的寫起始值；存著的值超出現在的範圍就夾回去（回傳變更與給探針的警告）。 */
export function counterFixups(k: Kernel, state: GameState, mode: 'new' | 'load'): { changes: Change[]; warnings: string[] } {
  const changes: Change[] = []
  const warnings: string[] = []
  for (const def of counterDefs(k)) {
    const key = storyCounterKey(def.id)
    const has = Object.prototype.hasOwnProperty.call(state.counters, key)
    const now = state.counters[key] ?? 0
    if (!has) {
      if (def.start !== 0) changes.push({ op: 'story_counter', id: def.id, delta: def.start, applied: def.start, min: def.min, max: def.max })
      continue
    }
    if (mode === 'new' || (now >= def.min && now <= def.max)) continue
    const to = clamp(now, def.min, def.max)
    changes.push({ op: 'story_counter', id: def.id, delta: to - now, applied: to - now, min: def.min, max: def.max })
    warnings.push(`計數器 ${def.id} 讀進來的值 ${now} 超出現在的範圍 ${def.min}～${def.max}，已經夾成 ${to}。`)
  }
  return { changes, warnings }
}
