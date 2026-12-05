// L5 行動核心：報告走哪一條任務鏈的路由表（dev/adr/0029 第一節；dev/work/M7-chains.md；AI_TASKS 第 3 節）。
//
// 功能把結算好的報告草稿交給外殼寫正文（Game.commitNarrated）時，外殼照草稿的 action 查這張表，決定跑哪一條鏈：
//   移動 world.arrive → move、交易 trade.* → trade、睡一覺 rest.sleep → rest_long、事件的選項 event.choose → event……
// 沒登記的照舊走通用的 narrated（或要問進不進場景的 narrated_gate），什麼都不變。
//
// 功能只寫「我的哪一種報告是 AI_TASKS 的哪一條鏈」，不 import 外殼、也不 import 別的功能：鏈的步驟由外殼定（L7），表放在核心（L5）。
// 行動種類（ActionKindDef.chain）是另一條路：玩家送出的主動行動（Game.act）照它選鏈；這張表管的是功能算好的草稿。

import type { GameState, ReportDraft } from '../types'
import type { Probe } from '../state/probe'

/** 一條路由。 */
export interface ChainRoute {
  /**
   * 報告的 action：寫完整的（'trade.checkout'）只對那一種；寫前綴加 '.*'（'opinion.*'）對這個前綴底下的每一種。
   * 查的時候完整的優先，其次是最長的前綴。
   */
  action: string
  /** 外殼登記的任務鏈的 id（AI_TASKS 第 3 節的那幾條；外殼建遊戲時檢查這條鏈存在、而且收報告草稿） */
  chain: string
  /** 誰登記的（功能 id） */
  owner: string
  /**
   * 這一份才算（可以沒有）：同一種 action 有時是這條、有時是別條時用（例：輿論戰的收買，對手接受了就是戰役結束 pr_end，沒接受是一步 pr_round）。
   * 回 false 時接著查下一個符合的（完整的之後是最長的前綴）。只讀，不改狀態與草稿；同一份輸入要得到同一個答案。
   */
  when?(state: GameState, draft: ReportDraft): boolean
}

/** 查路由時給 when 看的：鏈開始時的狀態與這一份草稿。沒給就不問 when（AI 工坊列「用在哪」時）。 */
export interface ChainRouteAt {
  state: GameState
  draft: ReportDraft
}

/** action 的格式：小寫英數與底線，用點分段；前綴的寫法最後多一段 '.*'。 */
export const ROUTE_ACTION_PATTERN = /^[a-z][a-z0-9_]*(\.[a-z0-9_]+)*(\.\*)?$/
/** 鏈的 id：小寫英文開頭，小寫英數與底線，2～40 字（和外殼的模板 id 同一個格式）。 */
export const ROUTE_CHAIN_PATTERN = /^[a-z][a-z0-9_]{1,39}$/

export class ChainRouteRegistry {
  private exact = new Map<string, ChainRoute>()
  private prefix = new Map<string, ChainRoute>()

  constructor(private probe: Probe) {}

  /**
   * 登記一條路由。action、chain 的格式不對、owner 是空的、同一個 action（同一個前綴）已經有人登記，都丟錯（點名是誰先登記的）。
   * 只寫 '.*' 不算前綴（不能整張表都包下來）。
   */
  route(r: ChainRoute): void {
    if (typeof r.action !== 'string' || !ROUTE_ACTION_PATTERN.test(r.action)) throw new Error(`任務鏈的路由：action 的格式不對：${String(r.action)}（小寫英數與底線，用點分段；前綴寫成 'xxx.*'）`)
    if (typeof r.chain !== 'string' || !ROUTE_CHAIN_PATTERN.test(r.chain)) throw new Error(`任務鏈的路由 ${r.action}：chain 的格式不對：${String(r.chain)}`)
    if (typeof r.owner !== 'string' || r.owner.trim() === '') throw new Error(`任務鏈的路由 ${r.action}：要有 owner`)
    if (r.when !== undefined && typeof r.when !== 'function') throw new Error(`任務鏈的路由 ${r.action}：when 要是函式`)
    const isPrefix = r.action.endsWith('.*')
    const key = isPrefix ? r.action.slice(0, -2) : r.action
    const table = isPrefix ? this.prefix : this.exact
    const old = table.get(key)
    if (old) throw new Error(`任務鏈的路由重複登記：${r.action}（已經由 ${old.owner} 登記到 ${old.chain}）`)
    table.set(key, { action: r.action, chain: r.chain, owner: r.owner, ...(r.when ? { when: r.when } : {}) })
    this.probe.emit('core/action/chainRoutes', 'registry.register', { registry: 'chainRoutes', id: r.action, owner: r.owner, chain: r.chain })
  }

  /**
   * 這一種報告走哪一條路由：完整的優先，其次是最長的前綴（'a.b.*' 比 'a.*' 先）；寫了 when 的，給了 at 才問，回 false 就接著查下一個。
   * 都沒有回 undefined。回的是複本。
   */
  of(action: string, at?: ChainRouteAt): ChainRoute | undefined {
    const ok = (r: ChainRoute | undefined): r is ChainRoute => !!r && (!r.when || !at || r.when(at.state, at.draft) === true)
    const hit = this.exact.get(action)
    if (ok(hit)) return { ...hit }
    const parts = action.split('.')
    for (let n = parts.length - 1; n >= 1; n--) {
      const p = this.prefix.get(parts.slice(0, n).join('.'))
      if (ok(p)) return { ...p }
    }
    return undefined
  }

  /** 走到這一條鏈的每一條路由（AI 工坊任務鏈分頁的「用在哪」），照登記的順序：完整的在前，前綴在後。 */
  uses(chain: string): ChainRoute[] {
    return this.list().filter((r) => r.chain === chain)
  }

  /** 全部的路由（複本）：完整的在前，前綴在後，各自照登記的順序。 */
  list(): ChainRoute[] {
    return [...this.exact.values(), ...this.prefix.values()].map((r) => ({ ...r }))
  }
}
