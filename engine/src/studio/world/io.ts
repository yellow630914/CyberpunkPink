// studio/world：世界包的匯入與匯出（UI 15.2.1「匯入與匯出」）。這一張只做資料進出；存在瀏覽器裡是介面的事（M7-ui-editor 之後）。
// 匯入：JSON 文字讀進來，格式錯的回結構化的問題、不丟例外。匯入只查「包的形狀」（manifest、content、remove、每一筆是有字串 id 的物件）；
// 每一筆的欄位對不對是檢查的事（有格式錯誤也可以存，只是那一筆不會在遊戲裡出現；匯出時列出來）。
// 匯出：整包寫成 JSON（欄位順序固定、種類照字母排），同時列出有錯的筆。

import type { ContentEntry, WorldPack } from '../../core'
import { NEEDS_NEWER, CONTENT_FORMAT, isId, isRecord, manifestProblems } from '../../core'
import type { WorldCheck } from './check'
import { checkWorld, errorCount, problemsOf } from './check'
import type { WorldContext, WorldProblem } from './types'

export interface ImportProblem {
  /** 在檔案的哪裡（`content.npc[3]`、`role`、整份是空字串） */
  path: string
  /** 給玩家看的完整句子 */
  msg: string
  /** manifest：包的 manifest 錯（整包不能用）；shape：content、remove 的形狀錯（那一筆或那一種被略過）；parse：不是 JSON */
  stage: 'parse' | 'manifest' | 'shape'
}

export interface ImportResult {
  /** 讀進來的包（manifest 合格才有；形狀錯的筆已略過）。ok 為 false 且沒有 pack 表示整份不能用 */
  pack?: WorldPack
  /** 沒有任何問題 */
  ok: boolean
  problems: ImportProblem[]
  /** 因為形狀錯而略過的筆數 */
  dropped: number
}

const fail = (stage: ImportProblem['stage'], path: string, msg: string): ImportResult => ({ ok: false, problems: [{ stage, path, msg }], dropped: 0 })

/**
 * 讀一份世界包的 JSON 文字。玩家的包的 role 要是 player（不是的列成 manifest 的問題）。
 * 不丟例外：不是 JSON、不是物件、manifest 不合格都回結構化的問題。形狀錯的筆（不是物件、沒有字串 id、id 格式不對）略過並列出來。
 */
export function parsePackJson(text: string): ImportResult {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch (e) {
    return fail('parse', '', `這不是合格的 JSON：${e instanceof Error ? e.message : String(e)}`)
  }
  return readPack(raw)
}

/** 讀一個已經是 JS 值的包（parsePackJson 的後半；介面已經 JSON.parse 過時用）。 */
export function readPack(raw: unknown): ImportResult {
  if (!isRecord(raw)) return fail('manifest', '', '世界包要是一個物件。')
  const problems: ImportProblem[] = manifestProblems(raw).map((msg) => ({ stage: 'manifest' as const, path: manifestPath(msg), msg }))
  if (raw.role !== undefined && raw.role !== 'player' && !problems.some((p) => p.path === 'role')) problems.push({ stage: 'manifest', path: 'role', msg: '玩家的包的 role 要是 player。' })
  if (isRecord(raw.needs) && typeof raw.needs.format === 'number' && raw.needs.format > CONTENT_FORMAT) problems.push({ stage: 'manifest', path: 'needs.format', msg: NEEDS_NEWER })
  if (problems.length > 0) return { ok: false, problems, dropped: 0 }

  const src = raw as unknown as WorldPack
  const content: Record<string, ContentEntry[]> = {}
  let dropped = 0
  for (const [kind, list] of Object.entries(src.content)) {
    const keep: ContentEntry[] = []
    ;(list as unknown[]).forEach((e, i) => {
      const at = `content.${kind}[${i}]`
      if (!isRecord(e)) problems.push({ stage: 'shape', path: at, msg: `${at}：要是一個物件，這一筆略過。` })
      else if (!isId(e.id)) problems.push({ stage: 'shape', path: `${at}.id`, msg: `${at}.id：要是小寫英文、數字與底線（拿到 ${JSON.stringify(e.id)}），這一筆略過。` })
      else return void keep.push(e as ContentEntry)
      dropped++
    })
    content[kind] = keep
  }
  const pack: WorldPack = { ...src, content }
  return { pack, ok: problems.length === 0, problems, dropped }
}

/** manifest 的問題句子開頭是欄位名（「id 要是…」「needs.format 要是…」「content.npc 要是…」）：拿來當路徑；讀不出來是空字串。 */
function manifestPath(msg: string): string {
  const m = /^([a-z]+(?:\.[A-Za-z0-9_]+)?)\s/.exec(msg)
  return m ? m[1]! : ''
}

// ---------------------------------------------------------------------------------------------------------------------

/** 匯出時的包：欄位固定的順序（format、id、name、version、role、author、adult、needs、content、remove），內容的種類照字母排；每一筆照原樣。 */
export function packToJson(pack: WorldPack): string {
  const out: Record<string, unknown> = { format: pack.format, id: pack.id, name: pack.name, version: pack.version, role: pack.role }
  if (pack.author !== undefined) out.author = pack.author
  if (pack.adult !== undefined) out.adult = pack.adult
  if (pack.needs !== undefined) out.needs = pack.needs
  out.content = Object.fromEntries(Object.keys(pack.content ?? {}).sort().map((k) => [k, pack.content[k]]))
  if (pack.remove !== undefined && Object.keys(pack.remove).length > 0) out.remove = Object.fromEntries(Object.keys(pack.remove).sort().map((k) => [k, pack.remove![k]]))
  return `${JSON.stringify(out, null, 2)}\n`
}

export interface ExportBad {
  kind: string
  id: string
  /** 有幾個錯 */
  errors: number
  problems: WorldProblem[]
}

export interface ExportResult {
  json: string
  /** 包裡的筆數 */
  count: number
  /** 有錯的筆（匯出時列出來；有錯照樣匯出，只是那幾筆載入時會被剔除）。remove 的動作被剔除的也列 */
  bad: ExportBad[]
  /** 整包的問題（沒有套上的原因） */
  packProblems: string[]
  /** 整包沒有套上（rejected） */
  rejected: boolean
}

/** 匯出一個玩家的包：整包寫成 JSON，並（檢查整組世界之後）列出這個包裡有錯的筆。包不在 ctx.packs 回 null。check 已經算過就傳進來，省一次試載入。 */
export function exportPack(ctx: WorldContext, packId: string, check?: WorldCheck): ExportResult | null {
  const pack = ctx.packs.find((p) => p.id === packId)
  if (!pack) return null
  const c = check ?? checkWorld(ctx)
  const bad: ExportBad[] = []
  let count = 0
  for (const [kind, list] of Object.entries(pack.content ?? {})) {
    for (const e of Array.isArray(list) ? list : []) {
      if (!isRecord(e) || typeof e.id !== 'string') continue
      count++
      const probs = problemsOf(c, packId, kind, e.id).filter((p) => p.op !== 'remove')
      if (errorCount(probs) > 0) bad.push({ kind, id: e.id, errors: errorCount(probs), problems: probs })
    }
  }
  for (const [kind, ids] of Object.entries(pack.remove ?? {})) {
    for (const id of Array.isArray(ids) ? ids : []) {
      const probs = problemsOf(c, packId, kind, id).filter((p) => p.op === 'remove')
      if (probs.length > 0) bad.push({ kind, id, errors: probs.length, problems: probs })
    }
  }
  const row = c.packs.find((r) => r.id === packId)
  return { json: packToJson(pack), count, bad, packProblems: row?.problems ?? [], rejected: row?.status === 'rejected' }
}
