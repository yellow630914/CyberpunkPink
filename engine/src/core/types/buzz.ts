// L0 型別：閒話在存檔裡的樣子（MEDIA 13.3 節；dev/adr/0026 第七節；dev/work/M7-post-core.md）。
//
// 閒話是城裡在傳的一句話：只有字，沒有持續的數值效果（使用者 2026-12-04 題 4）。放在核心的 state.buzz，
// 社交、NPC、導演、偶像、事件的條件都經由 core/rules/buzz.ts 的 buzzList 讀，功能之間不互相 import。
// 傳到哪裡、還在不在傳都照時間現算（不每天寫存檔）。全部暫定（使用者 2026-12-04；dev/adr/0026）。

/** 熱度：1 只在產生的那一區；2 滿 24 小時之後全城；3 當下就全城。 */
export type BuzzHeat = 1 | 2 | 3

/** 關於誰：至少一個。 */
export interface BuzzAbout {
  /** 關於主角 */
  pc?: true
  /** 人（npc 內容的 id，或存檔裡角色的 id） */
  people: string[]
  /** 勢力的 id */
  factions: string[]
}

/** 一則閒話。時間是總分鐘數（第 1 天 00:00 是 0）。 */
export interface BuzzEntry {
  /** b<seq>：套用 buzz.add 時發號，同一份存檔裡不重複 */
  key: string
  /** 產生的時刻 */
  at: number
  /** 產生的區；沒有是全城 */
  district?: string
  heat: BuzzHeat
  about: BuzzAbout
  /** 1～80 字 */
  text: string
  /** 素材是偽造的就是 false。這一版只記，留給之後的事件讀 */
  fact: boolean
  /** 從哪裡來：post（發文）、event（事件與任務的效果）、ai（AI 寫的效果）……；非空文字，給畫面分組，不影響規則 */
  source: string
  /** 來源（發文是那一篇的 sp<n>）；只有內建的來源寫 */
  ref?: string
  /** 成人標記 */
  adult?: true
  /** 內容標籤（最多 8 個）：畫面與 AI 的讀法略過被玩家關掉的標籤 */
  tags?: string[]
}

/** state.buzz：沒有這個欄位等於空的（舊存檔、從來沒有閒話）。 */
export interface BuzzLog {
  /** 最後發出去的流水號（下一則是 b<seq + 1>） */
  seq: number
  list: BuzzEntry[]
}

/** buzzList 的查詢：寫了的條件都要對上；都沒寫是「還在傳的每一則」。 */
export interface BuzzQuery {
  /** 傳到主角所在的那一區（主角不在任何一區時只算全城的） */
  here?: boolean
  /** 傳到這一區；null 只算已經全城的；沒寫（undefined）是不看地方 */
  district?: string | null
  /** 關於這個人 */
  npc?: string
  /** 關於這個勢力 */
  faction?: string
  /** 關於主角 */
  pc?: boolean
  /** 熱度到這個數 */
  min_heat?: number
  /** 真假相同 */
  fact?: boolean
  /** 照這個時刻算（總分鐘）；沒寫是現在 */
  at?: number
  /** 取前幾則（排序之後） */
  limit?: number
}
