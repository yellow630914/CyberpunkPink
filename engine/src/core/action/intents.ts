// L5 行動核心：判讀的登錄表（dev/adr/0020 第十一節；dev/work/M5-core-ai.md）。
//
// 判讀把玩家寫的一段文字判成功能宣告的「封閉清單裡的值」：功能宣告這個入口有哪幾欄、每一欄的清單（可以照狀態算）、每一欄挑幾個、AI 用不了時的退路；
// 外殼（Game.readIntent）跑一個通用的任務，結果經 check 驗過才交出去。它只挑值、不給任何數字：數字照挑到的值去查規則表。
// 判讀是唯讀的：define 進來的 fields、fallback、adult 都是純函式，呼叫前後狀態逐位元組相同（不變式）。
// 功能的入口照常收 picks（例：時段直播的 plan）；判讀本身不提交任何東西。

import type { GameState } from '../types'
import type { Probe } from '../state/probe'
import { isRecord } from '../util/sanitize'

/** 呼叫判讀時功能自己帶的情境（哪一個頻道、哪一份素材……）；形狀由功能定義，fields／fallback／adult 讀它。 */
export type IntentCtx = Record<string, unknown>

/** 一欄清單裡的一個選項：id 是回傳的值，name 是給 AI 看的名字，hint 是一句補充（可以沒有）。 */
export interface IntentOption {
  id: string
  name: string
  hint?: string
}

/** 一欄：叫什麼、可以挑哪些、至少挑幾個、最多挑幾個。 */
export interface IntentField {
  name: string
  from: IntentOption[]
  min: number
  max: number
}

export interface IntentDef {
  id: string
  /** 誰登記的（功能 id） */
  owner: string
  /** 中文名（AI 工坊一個判讀一頁的頁名；PROMPTS 2.3）。沒寫照 id 顯示；寫了要是不空的文字 */
  name?: string
  /** 給 AI 的一句說明：這是在判什麼 */
  describe: string
  /** 每一欄的清單與數量（照狀態算：同一個判讀在不同的狀態下可以收不一樣的值）。純函式 */
  fields(state: GameState, ctx: IntentCtx): Record<string, IntentField>
  /** AI 不可用（關著、被關掉、逾時、被拒絕、驗證不過）時的值：每一欄一串 id。純函式；要自己過得了 check */
  fallback(state: GameState, ctx: IntentCtx): Record<string, string[]>
  /** 這一次要不要走成人路由（沒寫是 false）。純函式 */
  adult?(state: GameState, ctx: IntentCtx): boolean
  /**
   * 玩家沒寫字（空字串或只有空白）時，要不要照樣問 AI（沒寫是 false：沒字就直接走退路，不發請求）。
   * 給「本來就沒有玩家的字、照現況挑」的判讀用；寫了的話沒有字時給 AI 的請求是一句「（玩家沒有寫字：照現況挑最合理的）」。
   */
  askWithoutText?: boolean
}

export interface IntentCheck {
  /** 通過時每一欄的值（照清單的 id）；有問題時是空的物件：半套的結果不交出去 */
  picks: Record<string, string[]>
  /** 每一條一句話，引用欄位的路徑（picks.<欄>），重試時原樣帶回給 AI */
  problems: string[]
}

/**
 * 驗一份 picks（純函式）：形狀是 { 欄: [id…] }，不能有清單以外的欄（只認 fields 自己的鍵：Object.hasOwn）、每一欄是字串陣列、每個值都在那一欄的清單裡、數量在 min～max。
 * 重複的值先去重（保留第一次出現的順序）再比數量與清單，不算錯（M5 收尾修正批：AI 偶爾會把同一個 id 寫兩次，去重之後仍合格就收）。
 * 缺的欄當成空陣列（min 是 0 才算數）。fields 是 IntentDef.fields 算出來的。
 */
export function checkIntentPicks(fields: Record<string, IntentField>, raw: unknown): IntentCheck {
  const problems: string[] = []
  if (!isRecord(raw)) return { picks: {}, problems: ['picks：期望一個物件，每一欄一個陣列'] }
  for (const key of Object.keys(raw)) if (!Object.hasOwn(fields, key)) problems.push(`picks.${key}：沒有這一欄（可以有的欄：${Object.keys(fields).join('、')}）`)
  const picks: Record<string, string[]> = {}
  for (const [key, f] of Object.entries(fields)) {
    const at = `picks.${key}`
    const got = Object.hasOwn(raw, key) ? raw[key] ?? [] : []
    if (!Array.isArray(got) || got.some((x) => typeof x !== 'string')) { problems.push(`${at}：期望一個字串陣列（清單裡的 id）`); continue }
    const v = [...new Set(got as string[])]
    const ids = new Set(f.from.map((o) => o.id))
    const bad = v.filter((x) => !ids.has(x))
    if (bad.length) problems.push(`${at}：${bad.map((x) => JSON.stringify(x)).join('、')} 不在清單裡（可以挑：${f.from.map((o) => o.id).join('、')}）`)
    if (v.length < f.min || v.length > f.max) problems.push(`${at}：要挑 ${f.min === f.max ? f.min : `${f.min}～${f.max}`} 個，拿到 ${v.length} 個`)
    picks[key] = v
  }
  return problems.length ? { picks: {}, problems } : { picks, problems }
}

export class IntentRegistry {
  private defs = new Map<string, IntentDef>()

  constructor(private probe: Probe) {}

  /** 登記一個判讀。id 重複丟錯；缺 describe、fields、fallback 丟錯。 */
  define(def: IntentDef): void {
    const old = this.defs.get(def.id)
    if (old) throw new Error(`判讀重複登記：${def.id}（已經由 ${old.owner} 登記）`)
    if (typeof def.id !== 'string' || !def.id) throw new Error('判讀要有 id')
    if (typeof def.describe !== 'string' || !def.describe) throw new Error(`判讀 ${def.id}：要有 describe（給 AI 的一句說明）`)
    if (def.name !== undefined && (typeof def.name !== 'string' || def.name.trim() === '')) throw new Error(`判讀 ${def.id}：name 要是不空的文字`)
    if (typeof def.fields !== 'function' || typeof def.fallback !== 'function') throw new Error(`判讀 ${def.id}：要有 fields 與 fallback（都是純函式）`)
    this.defs.set(def.id, def)
    this.probe.emit('core/action/intents', 'registry.register', { registry: 'intents', id: def.id, owner: def.owner })
  }

  get(id: string): IntentDef | undefined {
    return this.defs.get(id)
  }

  list(): IntentDef[] {
    return [...this.defs.values()]
  }

  /** 照狀態算出清單，驗一份 raw（{ 欄: [id…] }）。純函式，不改任何東西。 */
  check(def: IntentDef, state: GameState, ctx: IntentCtx, raw: unknown): IntentCheck {
    return checkIntentPicks(def.fields(state, ctx), raw)
  }
}
