// L2 內容：結構化的內容問題（dev/adr/0024 D10；DATA 15.3）。載入分四段，每一段的問題是一筆 ContentProblem：
//   manifest  世界包的 manifest（core/content/pack.ts 的 manifestProblems、needs、id 重複）
//   load      種類的 validate（只查寫法與格式）；世界包的 remove 拿不掉
//   refs      引用的東西查不查得到（ContentKindDef.refs）
//   ready     功能在全部登記後才查的（Feature.ready 丟的 ContentError、被動效果的整體檢查）
// 舊的程式與測試用字串（registry.validate、checkRefs、ContentError.problems）；結構的版本只是多帶了是哪一筆、哪個包、引用了誰。
// 字串的訊息照舊以「<kind>/<id>：」開頭指名是哪一筆（DATA 14.12），parseProblem 從字串讀回 kind 與 id。

/** 一個內容問題的階段。 */
export type ProblemStage = 'manifest' | 'load' | 'refs' | 'ready'

/** 世界包對一筆內容做的動作：寫進去（新增或整筆取代）或拿掉。 */
export type PackOp = 'set' | 'remove'

export interface ContentProblem {
  stage: ProblemStage
  /** 給人看的完整訊息（和舊的字串版本一樣） */
  msg: string
  kind?: string
  id?: string
  /** 哪個包造成的（load 階段由套用的地方填；其餘由歸屬時照來源索引補） */
  pack?: string
  /** refs 階段：引用不到的那一筆 [kind, id] */
  ref?: [string, string]
  /** 玩家的包的哪一個動作（load 階段由套用的地方填） */
  op?: PackOp
  /** load 階段：只丟這一欄的問題（內容種類的 fieldProblems；描述欄位，M7-context-core W10）。玩家的包這一筆照收、拿掉這一欄 */
  field?: string
}

/**
 * 「<kind>/<id>：」「<kind>/<id>.欄位…：」「<kind>/<id>[…]…：」開頭的訊息指到的那一筆；只有「<kind>：」或「<kind>.欄位…：」「<kind>[…]：」開頭的只有 kind。
 * id 讀到第一個「.」「[」「：」為止（id 本身含「.」的讀不完整，歸屬不了，照整包處理）。都不是時是空物件。
 */
const ENTRY_PREFIX = /^([a-z0-9][a-z0-9_]*)\/([a-z0-9][a-z0-9_:-]*)(?:[.[][^：]*)?：/
const KIND_PREFIX = /^([a-z0-9][a-z0-9_]*)(?:[.[][^：]*)?：/
/** 任務線功能的警告用白話字頭「任務線 <id>：」（features/quest/check.ts 的 questWarnings），歸到 quest 那一筆（UI 15.2.3）。 */
const QUEST_WARNING_PREFIX = /^任務線 ([a-z0-9][a-z0-9_:-]*)：/

export function parseProblem(msg: string): { kind?: string; id?: string } {
  const m = ENTRY_PREFIX.exec(msg)
  if (m) return { kind: m[1]!, id: m[2]! }
  const q = QUEST_WARNING_PREFIX.exec(msg)
  if (q) return { kind: 'quest', id: q[1]! }
  const k = KIND_PREFIX.exec(msg)
  return k ? { kind: k[1]! } : {}
}

/** 一句舊格式的訊息變成一筆問題：kind、id 照 parseProblem 讀。 */
export function problemOf(stage: ProblemStage, msg: string, extra: Partial<ContentProblem> = {}): ContentProblem {
  return { stage, msg, ...parseProblem(msg), ...extra }
}
