// studio/world：世界編輯器的引擎那一半（M7-studio-world；dev/work/M7-studio-world.md；UI 15.2；DATA 1.2、1.3、第 15 節）。共用的型別。
// 全部是純函式：不改傳進來的東西、不碰遊戲狀態。要試載入時自己建 kernel（shell/packs.ts 的 loadWorld，每一輪一個新的）。

import type { ContentEntry, ContentPack, Feature, PackOp, WorldPack } from '../../core'
import type { FieldTable } from '../schema'

/**
 * 編輯器看到的世界：欄位表（呼叫端傳入；engine/data/schemas 的 FIELD_TABLES）、試載入要用的功能表（studio 不 import 功能，由呼叫端傳入）、
 * 內建的包（規則包、基本世界，舊的 ContentPack 也行）、玩家的包（照疊的順序）。
 */
export interface WorldContext {
  tables: Readonly<Record<string, FieldTable>>
  features: Feature[]
  builtin: readonly ContentPack[]
  packs: readonly WorldPack[]
}

/** 這一筆在某一個包裡的狀態：builtin 是內建的包寫的；new 是玩家的包新增的；override 是玩家的包蓋掉前面（內建或前面的包）已經有的。 */
export type EntryStatus = 'builtin' | 'new' | 'override'

/** 某一個包寫的那一筆。 */
export interface WorldLayer {
  pack: string
  /** 內建的包（規則包、基本世界） */
  builtin: boolean
  entry: ContentEntry
  status: EntryStatus
}

/** 疊完之後的一筆：layers 照疊的順序，最後一個是生效的（winner）。 */
export interface WorldEntry {
  kind: string
  id: string
  layers: WorldLayer[]
}

export interface WorldPackInfo {
  id: string
  name: string
  builtin: boolean
  role: string
  version: number
}

/** 疊完的世界：每個種類的筆（內建的順序在前，新增的接在後面）、被玩家的包拿掉的、每一包的基本資料。不含錯誤（那是 WorldCheck）。 */
export interface WorldView {
  kinds: Record<string, WorldEntry[]>
  removed: Array<{ kind: string; id: string; pack: string }>
  packs: WorldPackInfo[]
}

/** 問題從哪一關來：schema 欄位表、age 年齡、load 試載入（validate、refs、ready）、pack 整包（manifest、needs、沒套上）、warning 內容的警告、world 世界層級（內建出錯）。 */
export type ProblemSource = 'schema' | 'age' | 'load' | 'pack' | 'warning' | 'world'

export interface WorldProblem {
  /** error 讓這一筆在遊戲裡不出現（可以存）；warning 只提醒 */
  level: 'error' | 'warning'
  source: ProblemSource
  /** 欄位的位置（`traits[1].x`；整筆是空字串；只有欄位表的問題與年齡有） */
  path: string
  /** 試載入的問題照訊息拆出來的位置（problemAt；拆不出來沒有這一欄）。path 照舊是空的，msg 也照舊寫著位置 */
  at?: string
  /** 給玩家看的完整句子 */
  msg: string
  kind?: string
  id?: string
  pack?: string
  op?: PackOp
  /** 要認得出是哪一種的才有：dead_fail 是走不到的失敗結局（endings.ts）、never 是觸發時機和地點對不上的事件（eventPlace.ts）、unread 是寫了卻不會發生的結果（questKind.ts） */
  code?: 'dead_fail' | 'never' | 'unread'
}

/** 清單與搜尋給 UI 的一筆。 */
export interface EntryRef {
  kind: string
  id: string
}
