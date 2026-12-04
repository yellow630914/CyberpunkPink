// L6 功能 npcs：世界編輯器的「誰會擲」（M7-engine-followups 第 2 項；NPC_SYSTEM 第 9 節；UI 15.2.2「NPC 的日子」的右欄）。
//
// lifeRowReach(view, row)：npc_life 的一列（還沒存的樣子也行）照 who 會擲到世界裡的哪幾個 NPC。比對和執行時同一條（lifeRows.ts 的 whoHits）：
//   沒寫 who 是所有人；寫了 id 是那個人；寫了身分類（runner、citizen、staff）是資料的 kind 是那一類的人（沒寫 kind 的舊資料算 citizen）；
//   寫了空的（[]、空字串）是誰都不擲（執行時也是）。
// 只看資料：世界裡的 npc（每一筆生效的那一層）。執行時才知道的不在這裡，用 runtime 標出來：
//   - 執行時才生成的人（每區的名單）與沒有資料、走路數的角色（名冊上的人）也會被身分類或「所有人」擲到；
//   - 一個人實際會不會擲還要看他是不是「會過自己日子的人」（名冊、被關注、親密度門檻、持約；life.ts 的 lifeSubjects）、
//     這一列的 tags、intimate、cooldown_days、requires 與機率。這些都是擲的時候才看，這裡不判斷。
// 功能的公開匯出（engine/src/index.ts 從 features 匯出）：studio 不 import 功能，世界編輯器直接用這個函式。
// view 只要有 WorldView（studio/world）的 kinds 那一部分；功能不 import studio，所以這裡寫成結構相同的型別。純函式。

import { isRecord } from '../../core'
import { WHO_KINDS, whoHits } from './lifeRows'
import { NPC_KIND, NPC_KINDS } from './model'
import type { NpcKind } from './model'

/** lifeRowReach 讀的世界：studio 的 WorldView 直接傳進來就好（每一種的每一筆，layers 最後一個是生效的）。 */
export interface ReachView {
  kinds: Readonly<Record<string, ReadonlyArray<{ id: string; layers: ReadonlyArray<{ entry: unknown }> }>>>
}

/** 會擲到的一個 NPC。 */
export interface LifeReachNpc {
  id: string
  /** 資料的名字（沒寫是 id） */
  name: string
  /** 資料的 kind（沒寫或寫錯算 citizen，和載入時一樣） */
  kind: NpcKind
  /** who 的哪幾個值對上他（id 或身分類，照 who 的順序）；沒寫 who 時是空陣列 */
  by: string[]
}

export interface LifeReach {
  /** 沒寫 who：每一個會過自己日子的人都會擲（npcs 列出世界裡全部的 NPC）。寫了空的 who 不算（誰都不擲） */
  all: boolean
  /** 世界裡 who 對得上的 NPC（照世界的順序） */
  npcs: LifeReachNpc[]
  /** 寫了的身分類（runner、citizen、staff；照 who 的順序、不重複） */
  classes: string[]
  /** 點名了、世界裡卻沒有這筆 NPC 的 id（可能是執行時才生成的人、名冊上沒有資料的角色，或寫錯；照 who 的順序、不重複） */
  missing: string[]
  /** 執行時才知道的人也會被擲到（沒寫 who，或寫了身分類）：生成的名單與沒有資料的角色 */
  runtime: boolean
}

const whoList = (who: unknown): string[] => [...new Set((typeof who === 'string' ? [who] : Array.isArray(who) ? who : []).filter((w): w is string => typeof w === 'string' && w !== ''))]

/** npc_life 的一列（還沒存的樣子也行；不是物件當作沒寫 who）會擲到世界裡的哪幾個 NPC（見檔頭）。 */
export function lifeRowReach(view: ReachView, row: unknown): LifeReach {
  const who = isRecord(row) ? row.who : undefined
  const list = whoList(who)
  // 和執行時（life.ts 的 whoMatches）一樣：只有沒寫 who 才是所有人；寫了空陣列、空字串或不是字串的值是誰都對不上
  const all = who === undefined
  const classes = list.filter((w) => (WHO_KINDS as readonly string[]).includes(w))
  const npcs: LifeReachNpc[] = []
  const seen = new Set<string>()
  for (const e of view.kinds[NPC_KIND] ?? []) {
    const top = e.layers[e.layers.length - 1]
    const entry = top && isRecord(top.entry) ? top.entry : {}
    const kind: NpcKind = (NPC_KINDS as readonly unknown[]).includes(entry.kind) ? (entry.kind as NpcKind) : 'citizen'
    const by = all ? [] : whoHits(list, { id: e.id, kind, runner: kind === 'runner' })
    if (!all && by.length === 0) continue
    seen.add(e.id)
    npcs.push({ id: e.id, name: typeof entry.name === 'string' && entry.name.trim() !== '' ? entry.name : e.id, kind, by })
  }
  const missing = all ? [] : list.filter((w) => !classes.includes(w) && !seen.has(w))
  return { all, npcs, classes, missing, runtime: all || classes.length > 0 }
}
