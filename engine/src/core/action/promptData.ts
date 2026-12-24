// L5 行動核心：注入配方的資料種類（dev/adr/0027 第六節；PROMPTS 3.2 節；dev/work/M7-ai-wiring.md）。
//
// 注入配方是一個任務在 Agent 關時程式附上的資料清單：每一類一個子標籤，放進請求的 <data>（PROMPTS 3.1 節第 11 項）。
// 這裡只登記「資料的種類」：每一種給一個 rows(state, q)，照它的挑法排好一行一筆（最相關的在前）；每一個任務要哪幾類、幾筆、多少字，
// 是外殼的配方（預設資料 tasks/<任務>.json 的 recipe、提示詞組的調整）決定，外殼取前幾筆、照字數截掉後面的。
// 種類的 id 照 PROMPTS 3.2 節的表（actor、cast、relations、memories、here、faction、inventory、commission……）；
// 外殼內建只靠核心狀態就算得出來的幾種（actor、cast、here、continuity），其餘由擁有那份資料的功能登記（npcs 的 relations、memories……）。
// rows 是純函式：不改狀態。玩家自己寫的字（稱呼、描述、記憶）原樣放進去，不篩選、不改寫。

import type { GameState } from '../types'
import type { Probe } from '../state/probe'
import { SCENE_KINDS, isSceneKind } from './describe'

/** 問一類資料時帶的：哪個任務、提示詞組的鍵、這一次涉及的人（actor id；任務自己給）、走不走成人路由、比對用的文字（這一次請求的各段）。 */
export interface PromptDataQuery {
  task: string
  target: string
  who: readonly string[]
  adult: boolean
  scan: string
  /** 玩家這一次打的原話（任務自己給；有才有）：共同記憶照它找話裡提到的人 */
  said?: string
  /** 這一份寫的是內海時，沒跟進去、留在外面的隊友（任務自己給；有才有）：潛入那一步的狀態還在現實，光看狀態會把他們寫成跟著走 */
  outside?: readonly string[]
}

export interface PromptDataDef {
  /** 資料的種類（PROMPTS 3.2 節的 id）：小寫英文開頭，小寫英數與底線 */
  id: string
  owner: string
  /** 中文名（AI 工坊的配方表） */
  name: string
  /** 只在成人路由附（actor_adult、cast_adult） */
  adult?: boolean
  /** 照挑法排好的資料，一行一筆（最相關的在前）。沒有就是空陣列。純函式 */
  rows(state: GameState, q: PromptDataQuery): string[]
}

export const PROMPT_DATA_ID_PATTERN = /^[a-z][a-z0-9_]{1,39}$/

export class PromptDataRegistry {
  private defs = new Map<string, PromptDataDef>()

  constructor(private probe: Probe) {}

  /** 登記一種資料。id 不合格、重複、沒有 rows 都丟錯。 */
  define(def: PromptDataDef): void {
    if (typeof def.id !== 'string' || !PROMPT_DATA_ID_PATTERN.test(def.id)) throw new Error(`注入配方的資料種類 id 不合格：${String(def.id)}`)
    // 場景層的三種（place_desc、person_desc、faction_desc）是外殼內建的配方種類，查的是描述欄位（k.prompts.desc），不進 <data>（M7-context-core）
    if (isSceneKind(def.id)) throw new Error(`注入配方的資料種類 ${def.id}：${SCENE_KINDS.join('、')} 是場景層內建的種類（描述欄位請登記到 k.prompts.desc）`)
    const old = this.defs.get(def.id)
    if (old) throw new Error(`注入配方的資料種類重複登記：${def.id}（已經由 ${old.owner} 登記）`)
    if (typeof def.name !== 'string' || def.name.trim() === '') throw new Error(`注入配方的資料種類 ${def.id}：要有 name`)
    if (typeof def.rows !== 'function') throw new Error(`注入配方的資料種類 ${def.id}：要有 rows（純函式）`)
    this.defs.set(def.id, def)
    this.probe.emit('core/action/promptData', 'registry.register', { registry: 'prompt_data', id: def.id, owner: def.owner })
  }

  get(id: string): PromptDataDef | undefined {
    return this.defs.get(id)
  }

  has(id: string): boolean {
    return this.defs.has(id)
  }

  list(): PromptDataDef[] {
    return [...this.defs.values()]
  }
}
