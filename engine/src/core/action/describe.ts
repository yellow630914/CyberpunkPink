// L5 行動核心：描述欄位的登錄表 k.prompts.desc（dev/adr/0036；PROMPTS 3.5 節；DATA 1.4 節；dev/work/M7-context-core.md 第 1 項）。
//
// 描述欄位是某一筆內容（一個人、一個勢力、一個地方）給 AI 的事實。擁有那一種內容的功能登記一個 DescribeDef：
// 有哪些欄（DescField）、怎麼讀一筆（read）、主角現在在哪幾筆（here，只有地點）、一筆連到哪些勢力（links）。
// 外殼的場景層（shell/ai/scene.ts）照任務的配方（place_desc、person_desc、faction_desc 三種）挑幾筆、每筆挑幾個欄位，一筆一塊放在 user 訊息的最前面。
// read、here、links 都是純函式（組裝時在嚴格模式用 readGuard 包起來，改了狀態丟錯）。描述的字原樣送，不篩選、不改寫（最高準則）。
// 功能之間只透過這張表接上：npcs 登記 npc、world 登記 district 與 block、sites 登記 site、netrun 登記 net_region；外殼內建 pc 與 faction。

import type { DescField } from '../content/desc'
import { DESC_FIELD_ID_PATTERN } from '../content/desc'
import type { GameState } from '../types'
import type { Probe } from '../state/probe'

export type { DescField } from '../content/desc'

/** 描述的三種角色：地點、人、勢力（場景層的三類）。 */
export const DESC_ROLES = ['place', 'person', 'faction'] as const
export type DescRole = (typeof DESC_ROLES)[number]

/** 場景層的三種配方種類（注入配方的 kind；不進 <data>，PromptDataRegistry 不收這三個 id）。 */
export const SCENE_KINDS = ['place_desc', 'person_desc', 'faction_desc'] as const
export type SceneRecipeKind = (typeof SCENE_KINDS)[number]
/** 三種的中文名（AI 工坊的配方表） */
export const SCENE_KIND_NAMES: Readonly<Record<SceneRecipeKind, string>> = { place_desc: '地點', person_desc: '人', faction_desc: '勢力' }
/** 配方的種類對到描述的角色 */
export const SCENE_KIND_ROLE: Readonly<Record<SceneRecipeKind, DescRole>> = { place_desc: 'place', person_desc: 'person', faction_desc: 'faction' }
export const isSceneKind = (kind: string): kind is SceneRecipeKind => (SCENE_KINDS as readonly string[]).includes(kind)

/** 指到一筆描述：描述的 kind 與那一筆的 id（地點、勢力是內容的 id；人是 actor id）。 */
export interface DescRef {
  kind: string
  id: string
}

/** 讀一筆時帶的：哪個任務、提示詞組的鍵、走不走成人路由。 */
export interface DescQuery {
  task: string
  target: string
  adult: boolean
}

/**
 * 一筆的描述：名字與照 fields 的順序、有字的欄位。值是一段字；list 的欄位（台詞）可以給字串的陣列，場景層用「／」接起來。
 * 回答的功能自己決定 special 的兩欄怎麼送（秘密沒揭露時不給這一欄；認識的人組成一行字）。
 */
export interface DescText {
  name: string
  fields: Array<[field: string, text: string | readonly string[]]>
}

export interface DescribeDef {
  /** 內容種類（npc、faction、district……），或 pc */
  kind: string
  /** 中文名（AI 工坊的配方表、世界編輯器顯示；例：人物、區）。必填（M7-engine-followups-6，CU1） */
  name: string
  owner: string
  role: DescRole
  /** 同一個 role 裡的順序（小的在前） */
  rank: number
  fields: readonly DescField[]
  /** 純讀。place、faction 的 id 是內容的 id；person 的 id 是 actor id（不是我管的人回 null） */
  read(state: GameState, id: string, q: DescQuery): DescText | null
  /** 只有 place：主角現在在的那幾筆（外到內） */
  here?(state: GameState): string[]
  /** 這一筆連到的勢力（人 → 他的勢力、要地 → 擁有者、區 → district.factions） */
  links?(state: GameState, id: string): DescRef[]
}

export const DESC_KIND_PATTERN = /^[a-z][a-z0-9_]{1,39}$/

export class DescribeRegistry {
  private defs = new Map<string, DescribeDef>()

  constructor(private probe: Probe) {}

  /** 登記一種描述。kind 不合格、重複、沒有中文名（name）、role 不對、欄位 id 不合格或重複、suggest > max、read 不是函式都丟錯（點名 kind 與 owner）。 */
  define(def: DescribeDef): void {
    const who = `描述 ${String(def.kind)}（${String(def.owner)}）`
    if (typeof def.kind !== 'string' || !DESC_KIND_PATTERN.test(def.kind)) throw new Error(`${who}：kind 要是小寫英文開頭、小寫英數與底線（2～40 字）`)
    const old = this.defs.get(def.kind)
    if (old) throw new Error(`${who}：重複登記（已經由 ${old.owner} 登記）`)
    if (typeof def.owner !== 'string' || def.owner.trim() === '') throw new Error(`${who}：要有 owner`)
    if (typeof def.name !== 'string' || def.name.trim() === '') throw new Error(`${who}：要有 name（中文名，例：人物、區）`)
    if (!(DESC_ROLES as readonly string[]).includes(def.role)) throw new Error(`${who}：role 只能是 ${DESC_ROLES.join('、')}`)
    if (typeof def.rank !== 'number' || !Number.isFinite(def.rank)) throw new Error(`${who}：rank 要是數字`)
    if (!Array.isArray(def.fields)) throw new Error(`${who}：fields 要是欄位的陣列`)
    const seen = new Set<string>()
    for (const f of def.fields) {
      if (typeof f?.id !== 'string' || !DESC_FIELD_ID_PATTERN.test(f.id)) throw new Error(`${who}：欄位 id 不合格：${String(f?.id)}`)
      if (seen.has(f.id)) throw new Error(`${who}：欄位 ${f.id} 重複`)
      seen.add(f.id)
      if (typeof f.name !== 'string' || f.name.trim() === '') throw new Error(`${who}：欄位 ${f.id} 要有 name`)
      if (!(Number.isInteger(f.suggest) && Number.isInteger(f.max) && f.suggest >= 1 && f.suggest <= f.max)) throw new Error(`${who}：欄位 ${f.id} 的 suggest 與 max 要是正整數，而且 suggest <= max`)
      if (f.list && !(Number.isInteger(f.list.suggest) && Number.isInteger(f.list.max) && f.list.suggest >= 1 && f.list.suggest <= f.list.max)) throw new Error(`${who}：欄位 ${f.id} 的 list 要是 { suggest, max }，而且 suggest <= max`)
      if (f.special !== undefined && f.special !== 'secret' && f.special !== 'knows') throw new Error(`${who}：欄位 ${f.id} 的 special 只能是 secret、knows`)
    }
    if (typeof def.read !== 'function') throw new Error(`${who}：要有 read（純函式）`)
    if (def.here !== undefined && typeof def.here !== 'function') throw new Error(`${who}：here 要是函式`)
    if (def.links !== undefined && typeof def.links !== 'function') throw new Error(`${who}：links 要是函式`)
    this.defs.set(def.kind, def)
    this.probe.emit('core/action/describe', 'registry.register', { registry: 'prompt_desc', id: def.kind, owner: def.owner })
  }

  get(kind: string): DescribeDef | undefined {
    return this.defs.get(kind)
  }

  has(kind: string): boolean {
    return this.defs.has(kind)
  }

  /** 全部（登記的順序） */
  list(): DescribeDef[] {
    return [...this.defs.values()]
  }

  /** 一個 role 的描述：照 rank 再照 kind */
  byRole(role: DescRole): DescribeDef[] {
    return this.list().filter((d) => d.role === role).sort((a, b) => a.rank - b.rank || (a.kind < b.kind ? -1 : a.kind > b.kind ? 1 : 0))
  }
}
