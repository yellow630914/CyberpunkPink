// studio/world：檢查（UI 15.2.3）。
// 單筆：欄位表（schema 的 checkEntry）、年齡（任何深度的 age 低於 18）、試載入（shell/packs.ts 的 loadWorld：validate、refs、ready 的結果）；
// 分「這一件」與「這個世界包的其他地方」。整包：試載入整組包，載入報告的問題照包、kind、id 歸到每一筆。
// 只擋格式錯誤與內容資料的年齡（數值大小不擋）；有錯也可以存，只是這一筆不會在遊戲裡出現。
// 名稱（M7-names）：名稱那一格（nameKeyOf：name，quest 是 title）是空的、與沒寫的 editorRequired 欄位報成提醒（warning），不算錯、不擋存。純函式。
// 試載入要的功能表由呼叫端放在 WorldContext.features（studio 不 import 功能）。

import type { ContentEntry, WorldPack } from '../../core'
import { MIN_AGE, isRecord, underageAt } from '../../core'
import type { LoadReport } from '../../shell/packs'
import { loadWorld, packWarnings } from '../../shell/packs'
import type { FieldTable } from '../schema'
import type { EntryProblem } from '../schema'
import { checkEntry, pathText, resolveNode, valueAt } from '../schema'
import type { PathKey } from '../schema'
import { deadFailWarnings } from './endings'
import { neverHereWarnings } from './eventPlace'
import { plainKindMsg, unreadWarnings } from './questKind'
import { prefixFor, questPrefixes } from './questGroup'
import { isAutoFlag } from './questSteps'
import type { WorldContext, WorldEntry, WorldProblem, WorldView } from './types'
import { buildView, entriesOf, findEntry, kindsOfPack, nameKeyOf, winnerOf, withEntry } from './view'

/**
 * 出身的白給（kit_free）每一項的 id 要是物品（item）或 SKIN（skin）（FIX-wear 0f；dev/adr/0077）：
 * 構裝、義體、設計圖或查不到的 id 報錯（只查格式與引用，不審核內容）。出身有幾筆 kit_free 不同寫法的格式問題由欄位表報，這裡只看長得像 { id } 的那幾項。
 */
function kitFreeProblems(view: WorldView, entry: ContentEntry): WorldProblem[] {
  const kit = (entry as { kit_free?: unknown }).kit_free
  if (!Array.isArray(kit)) return []
  const has = (kind: string, id: string): boolean => (view.kinds[kind] ?? []).some((x) => x.id === id)
  const out: WorldProblem[] = []
  kit.forEach((x, i) => {
    if (!isRecord(x) || typeof x.id !== 'string' || x.id === '') return
    if (has('item', x.id) || has('skin', x.id)) return
    const other = ['blueprint', 'construct', 'quickhack', 'deck', 'part', 'vehicle'].find((kind) => has(kind, x.id as string))
    out.push(errorOf({ source: 'schema', path: `kit_free[${i}].id`, msg: other ? `白給的 ${x.id} 是「${other}」，白給只收物品（item）或 SKIN（skin）。` : `白給的 ${x.id} 查不到：要是物品（item）或 SKIN（skin）的 id。` }))
  })
  return out
}

/**
 * 出身的開局家具（start_furniture：[{ id, room? }]；FIX-start-bed、dev/adr/0083）每一項的 id 要是有 furniture 欄位的物品（item）：
 * 不是物品、物品不是家具、查不到都報錯；格式不對（不是陣列、項目不是 { id }、room 不是字串）也報。只查格式與引用，不審核內容。
 */
function startFurnitureProblems(view: WorldView, entry: ContentEntry): WorldProblem[] {
  const raw = (entry as { start_furniture?: unknown }).start_furniture
  if (raw === undefined) return []
  if (!Array.isArray(raw)) return [errorOf({ source: 'schema', path: 'start_furniture', msg: 'start_furniture 要是 { id, room? } 的陣列。' })]
  const has = (kind: string, id: string): boolean => (view.kinds[kind] ?? []).some((e) => e.id === id)
  const out: WorldProblem[] = []
  raw.forEach((x, i) => {
    if (!isRecord(x) || typeof x.id !== 'string' || x.id === '') {
      out.push(errorOf({ source: 'schema', path: `start_furniture[${i}]`, msg: `start_furniture[${i}] 要是 { id, room? }，id 是家具（有 furniture 欄位的物品）的 id。` }))
      return
    }
    if (x.room !== undefined && (typeof x.room !== 'string' || x.room === '')) out.push(errorOf({ source: 'schema', path: `start_furniture[${i}].room`, msg: `start_furniture[${i}].room 要是房間的字母（版面 zones 的字，沒寫是主室）。` }))
    const item = findEntry(view, 'item', x.id)
    if (item) {
      const winner = item.layers[item.layers.length - 1]?.entry as (ContentEntry & { furniture?: unknown }) | undefined
      if (!isRecord(winner?.furniture)) out.push(errorOf({ source: 'schema', path: `start_furniture[${i}].id`, msg: `開局的家具 ${x.id} 不是家具：物品要有 furniture 欄位。` }))
      return
    }
    const other = ['blueprint', 'skin', 'construct', 'quickhack', 'deck', 'part', 'vehicle'].find((kind) => has(kind, x.id as string))
    out.push(errorOf({ source: 'schema', path: `start_furniture[${i}].id`, msg: other ? `開局的家具 ${x.id} 是「${other}」，要是有 furniture 欄位的物品（item）。` : `開局的家具 ${x.id} 查不到：要是有 furniture 欄位的物品（item）的 id。` }))
  })
  return out
}

/** 問題的索引鍵：`<包>:<種類>/<id>`。 */
export const entryKey = (pack: string, kind: string, id: string): string => `${pack}:${kind}/${id}`

export interface PackCheckRow {
  id: string
  name: string
  builtin: boolean
  /** 內建的包是 builtin；玩家的包照載入報告：ok、partial（有被剔除的筆）、rejected（整包沒套上）；沒有試載入（trial: false 或內建出錯）是 unknown */
  status: 'builtin' | 'ok' | 'partial' | 'rejected' | 'unknown'
  /** 包裡的筆數（content 的每一筆） */
  entries: number
  /** 有錯的筆數（error） */
  errors: number
  /** 整包的問題（manifest、needs、沒套上的原因） */
  problems: string[]
}

export interface WorldCheck {
  view: WorldView
  /** 試載入的載入報告；沒有試載入、或內建的包自己出錯時是 null */
  report: LoadReport | null
  /** 內建的包自己出錯（ContentError、內容的引用斷了）：試載入沒有結果，訊息在這裡 */
  loadError?: string
  /** 全部的問題（平的） */
  problems: WorldProblem[]
  /** 每一筆的問題，鍵是 entryKey(包, 種類, id)；包是寫那一筆的包（被剔除的那一筆照樣記在寫它的包底下） */
  byEntry: Record<string, WorldProblem[]>
  packs: PackCheckRow[]
}

export interface CheckWorldOptions {
  /** 試載入（建 kernel 跑 load、refs、ready）；預設 true。false 只看欄位表與年齡（便宜，打字時用） */
  trial?: boolean
  /** 欄位表與年齡檢查哪些包：true 全部（預設，含內建的）、false 不查、字串陣列是只查這幾個包 */
  schema?: boolean | readonly string[]
}

const errorOf = (p: Omit<WorldProblem, 'level'> & { level?: WorldProblem['level'] }): WorldProblem => ({ level: 'error', ...p })

/**
 * 只照欄位表與年齡檢查一筆（不建 kernel；打字時即時提醒用）。沒有欄位表的種類只查年齡。
 * 另外兩種提醒（level 是 warning、source 是 schema；M7-names）：名稱那一格（nameKeyOf）沒寫或是空白，與沒寫的 editorRequired 欄位；
 * 同一格已經有問題就不再提醒。任務線另外提醒走不到的失敗結局（endings.ts；v0.1.8 S5）與不會發生的結果（questKind.ts）。
 */
export function checkEntryQuick(table: FieldTable | undefined, entry: unknown): WorldProblem[] {
  const out: WorldProblem[] = []
  if (!isRecord(entry)) return [errorOf({ source: 'schema', path: '', msg: '這一筆要是一個物件。' })]
  if (typeof entry.id !== 'string' || entry.id === '') out.push(errorOf({ source: 'schema', path: 'id', msg: 'id 要是不空的文字。' }))
  const soft: EntryProblem[] = []
  if (table) for (const p of checkEntry(table, entry, { soft })) out.push(errorOf({ source: 'schema', path: p.path, msg: p.msg }))
  for (const path of underageAt(entry)) out.push(errorOf({ source: 'age', path, msg: `${path} 不能低於 ${MIN_AGE}：所有人物都是成年人。` }))
  const warn = (path: string, msg: string): void => {
    if (!out.some((p) => p.path === path)) out.push({ level: 'warning', source: 'schema', path, msg })
  }
  const nameKey = nameKeyOf(table)
  const name = nameKey === undefined ? undefined : entry[nameKey]
  if (nameKey !== undefined && !(typeof name === 'string' && name.trim().length > 0)) {
    const node = table!.properties[nameKey]
    const label = node ? resolveNode(table!, node).meta.label : undefined
    warn(nameKey, `這一筆沒有名稱${label ? `（「${label}」）` : ''}：清單、搜尋與引用的地方只能顯示 id。這是提醒，存得進去，遊戲照樣收。`)
  }
  for (const p of soft) warn(p.path, p.msg)
  if (table?.kind === 'quest') out.push(...deadFailWarnings(entry as ContentEntry), ...unreadWarnings(entry as ContentEntry))
  return out
}

/** 試載入的訊息裡年齡那一句（registry.validateEntries）：欄位表那邊的年齡檢查已經報了，不重複。 */
const AGE_DUP = `不能低於 ${MIN_AGE}`

/** 試載入的訊息「種類/id：欄位 說明」指的欄位，欄位表（schema）是不是已經對這一筆同一個欄位報過錯。 */
function alreadyReported(mine: readonly WorldProblem[] | undefined, msg: string): boolean {
  const m = /^[^：]*：\s*([A-Za-z0-9_.[\]]+)/.exec(msg)
  if (!m || !mine) return false
  const field = m[1]!
  return mine.some((p) => p.source === 'schema' && p.level === 'error' && p.path !== '' && p.path === field)
}

/** 訊息開頭的「種類/id：」（種類的 validate 與引用檢查都這樣寫）。 */
const ENTRY_HEAD = /^[a-z0-9_]+\/[^：]*：\s*/
const PATH_HEAD = /^[A-Za-z_][A-Za-z0-9_]*(?:\[\d+\]|\.[A-Za-z_][A-Za-z0-9_]*)*/
/** 「引用了不存在的 npc/x」「勢力 x 不存在」：不存在的是誰 */
const REF_MISSING = /不存在的 [a-z0-9_]+\/([A-Za-z0-9_.:-]+)|([A-Za-z0-9_.:-]+) 不存在/

/** 第一個值剛好是這串字的格子（引用斷掉的是哪一格）；id 自己不算。 */
function leafPath(v: unknown, want: string, at: PathKey[] = []): PathKey[] | undefined {
  if (v === want) return at
  const kids: Array<[PathKey, unknown]> = Array.isArray(v) ? v.map((x, i) => [i, x]) : isRecord(v) ? Object.entries(v) : []
  for (const [key, x] of kids) {
    if (at.length === 0 && key === 'id') continue
    const hit = at.length < 32 ? leafPath(x, want, [...at, key]) : undefined
    if (hit) return hit
  }
  return undefined
}

/**
 * 試載入的訊息說的是哪一格（v0.1.9 E1；編輯器點了錯誤跳過去）：「種類/id：」後面寫的位置、開頭的欄位名，或引用不到的那個 id 所在的格子。
 * 只收這一筆或欄位表裡真的有的欄位，走到有寫的地方為止；拆不出來是 undefined。
 */
export function problemAt(table: FieldTable | undefined, entry: ContentEntry, msg: string): string | undefined {
  const body = msg.replace(ENTRY_HEAD, '')
  const ref = REF_MISSING.exec(body)
  const byRef = ref ? leafPath(entry, (ref[1] ?? ref[2])!) : undefined
  if (byRef) return pathText(byRef)
  const raw = PATH_HEAD.exec(body)?.[0]
  if (raw === undefined) return undefined
  const keys: PathKey[] = [...raw.matchAll(/\[(\d+)\]|[A-Za-z_][A-Za-z0-9_]*/g)].map((m) => (m[1] !== undefined ? Number(m[1]) : m[0]))
  const head = keys[0] as string
  if (entry[head] === undefined && table?.properties?.[head] === undefined) return undefined
  let n = 1
  for (; n < keys.length; n++) {
    const here = valueAt(entry, keys.slice(0, n))
    const next = keys[n]!
    if (typeof next === 'number' ? !(Array.isArray(here) && next < here.length) : !isRecord(here)) break
  }
  return pathText(keys.slice(0, n))
}

/** 任務的代號和分組對不上：寫成編輯器上看得到的分組名字（v0.1.9 H9）。別的訊息原樣。 */
function groupMsg(view: WorldView, tables: WorldContext['tables'], entry: ContentEntry, msg: string): string {
  const kinds = tables.quest?.$defs?.node?.properties?.kind
  if (!/：(?:line：前綴 |id：前綴要登記)/.test(msg)) return plainKindMsg(entry, msg, (kinds && 'x-cpp' in kinds ? (kinds['x-cpp'] as { labels?: Record<string, string> }).labels : undefined) ?? {})
  const node = tables.quest?.properties?.line
  const labels = (node && 'x-cpp' in node ? (node['x-cpp'] as { labels?: Record<string, string> }).labels : undefined) ?? {}
  const prefixes = questPrefixes(view, tables)
  const name = (line: unknown): string => `「${labels[String(line)] ?? String(line)}」`
  const is = /：line：前綴 (\S+) 對的是 (\S+)（/.exec(msg)
  const want = prefixFor(prefixes, entry.line)
  if (is) return `quest/${entry.id}：代號是 ${is[1]} 開頭的任務，分組是${name(is[2])}${entry.line === undefined ? '' : `，不能是${name(entry.line)}`}。`
  return want === undefined ? msg : `quest/${entry.id}：分組是${name(entry.line)}的任務，代號要用 ${want} 開頭。`
}

/**
 * 沒有寫明是哪一筆的提醒（「quirk/x（名字）：…」「要地 x（名字）…」）是在說誰：訊息裡第一個對得上世界內容的 id，同名的先看玩家的包寫的（v0.1.9 E1）。
 * 歸得到，編輯器才分得出是玩家的包的還是內建的。
 */
function warningOwner(byId: ReadonlyMap<string, readonly WorldEntry[]>, msg: string): { kind: string; id: string; pack: string } | undefined {
  for (const [word] of msg.matchAll(/[a-z][a-z0-9_]{2,}/g)) {
    const list = byId.get(word)
    if (!list) continue
    const e = list.find((x) => !winnerOf(x).builtin) ?? list[0]!
    return { kind: e.kind, id: e.id, pack: winnerOf(e).pack }
  }
  return undefined
}

function pushTo(byEntry: Record<string, WorldProblem[]>, all: WorldProblem[], p: WorldProblem): void {
  all.push(p)
  if (p.pack !== undefined && p.kind !== undefined && p.id !== undefined) (byEntry[entryKey(p.pack, p.kind, p.id)] ??= []).push(p)
}

/**
 * 整組世界檢查：每一個包的每一筆照欄位表與年齡（schema 選項），再試載入整組包（trial 選項），載入報告的問題歸到每一筆。
 * 玩家的包被剔除的每一個動作（set 或 remove）、整包沒套上的原因、內容的警告都在裡面。內建的包自己出錯（照舊丟 ContentError）不丟例外，記在 loadError。
 */
export function checkWorld(ctx: WorldContext, opts: CheckWorldOptions = {}): WorldCheck {
  const view = buildView(ctx)
  const problems: WorldProblem[] = []
  const byEntry: Record<string, WorldProblem[]> = {}
  const schema = opts.schema ?? true
  const trial = opts.trial ?? true
  const wanted = (id: string): boolean => (schema === true ? true : schema === false ? false : schema.includes(id))
  const rows: PackCheckRow[] = []

  // 1. 欄位表與年齡
  const eachPack = [...ctx.builtin.map((p) => ({ pack: p, builtin: true })), ...ctx.packs.filter((p) => isRecord(p) && typeof p.id === 'string').map((p) => ({ pack: p as WorldPack, builtin: false }))]
  for (const { pack, builtin } of eachPack) {
    let count = 0
    let errors = 0
    for (const kind of kindsOfPack(pack)) {
      const table = ctx.tables[kind]
      for (const e of entriesOf(pack, kind)) {
        count++
        if (!wanted(pack.id)) continue
        const mine = checkEntryQuick(table, e)
        for (const p of mine) pushTo(byEntry, problems, { ...p, kind, id: e.id, pack: pack.id, op: 'set' })
        if (errorCount(mine) > 0) errors++
      }
    }
    if (wanted(pack.id)) {
      for (const e of entriesOf(pack, 'origin')) {
        const mine = [...kitFreeProblems(view, e), ...startFurnitureProblems(view, e)]
        for (const p of mine) pushTo(byEntry, problems, { ...p, kind: 'origin', id: e.id, pack: pack.id, op: 'set' })
        if (mine.length > 0) errors++
      }
      for (const e of entriesOf(pack, 'event')) for (const p of neverHereWarnings(view, e)) pushTo(byEntry, problems, { ...p, kind: 'event', id: e.id, pack: pack.id, op: 'set' })
    }
    const info = view.packs.find((x) => x.id === pack.id)
    rows.push({ id: pack.id, name: info?.name ?? pack.id, builtin, status: builtin ? 'builtin' : 'unknown', entries: count, errors, problems: [] })
  }

  // 2. 試載入
  let report: LoadReport | null = null
  let loadError: string | undefined
  if (trial) {
    try {
      const w = loadWorld({ features: ctx.features, builtin: ctx.builtin, packs: ctx.packs })
      report = w.report
      for (const row of report.packs) {
        const mine = rows.find((r) => r.id === row.id && !r.builtin)
        if (!mine) continue
        mine.status = row.status
        mine.problems = [...row.problems]
        for (const x of row.excluded) {
          for (const msg of x.problems) {
            if (msg.includes(AGE_DUP) && wanted(row.id) && x.op === 'set') continue
            // 欄位表已經報過同一個欄位的錯（試載入的訊息開頭是「種類/id：欄位 …」）：不再報第二次（0ik⑩：一筆 3 個錯不能算成 6 個）
            if (x.op === 'set' && wanted(row.id) && alreadyReported(byEntry[entryKey(row.id, x.kind, x.id)], msg)) continue
            const e = x.op === 'set' ? findEntry(view, x.kind, x.id)?.layers.find((l) => l.pack === row.id)?.entry : undefined
            const at = e ? problemAt(ctx.tables[x.kind], e, msg) : undefined
            pushTo(byEntry, problems, errorOf({ source: 'load', path: '', ...(at !== undefined ? { at } : {}), msg: e && x.kind === 'quest' ? groupMsg(view, ctx.tables, e, msg) : msg, kind: x.kind, id: x.id, pack: row.id, op: x.op }))
          }
        }
        if (row.status === 'rejected') {
          // 整包沒套上：原因寫在包的問題；包裡每一筆都不會出現在遊戲裡，自己沒有別的錯的筆補一句（每一筆各自被剔除而成「全都沒套上」的，各筆已經有自己的原因）
          const why = row.problems.length > 0 ? row.problems.join('；') : '沒有說明。'
          for (const p of row.problems) problems.push(errorOf({ source: 'pack', path: '', msg: p, pack: row.id }))
          const src = ctx.packs.find((x) => x.id === row.id)
          for (const kind of src ? kindsOfPack(src) : []) {
            for (const e of entriesOf(src!, kind)) {
              if ((byEntry[entryKey(row.id, kind, e.id)] ?? []).some((p) => p.source === 'load' || p.source === 'age' || (p.source === 'schema' && p.level === 'error' && p.op !== 'remove'))) continue
              pushTo(byEntry, problems, errorOf({ source: 'pack', path: '', msg: `這個世界包整個沒有套上，所以這一筆不會出現在遊戲裡：${why}`, kind, id: e.id, pack: row.id, op: 'set' }))
            }
          }
        }
      }
      const byId = new Map<string, WorldEntry[]>()
      for (const list of Object.values(view.kinds)) for (const e of list) byId.set(e.id, [...(byId.get(e.id) ?? []), e])
      for (const w2 of packWarnings(w.k)) {
        const own = w2.pack !== undefined && w2.kind !== undefined && w2.id !== undefined ? { kind: w2.kind, id: w2.id, pack: w2.pack } : warningOwner(byId, w2.msg) ?? {}
        // 編輯器自動取名的「做完這一步」沒有人讀，不是玩家漏寫（v0.1.9 H9）；玩家自己取的照舊提醒
        const unread = /寫了旗標 (\S+?)，但沒有任何條件讀它/.exec(w2.msg)?.[1]
        const { kind, id, pack: from }: Partial<Record<'kind' | 'id' | 'pack', string>> = own
        const layer = unread !== undefined && kind === 'quest' && id !== undefined ? findEntry(view, kind, id)?.layers.find((l) => l.pack === from) : undefined
        if (layer && !layer.builtin && isAutoFlag(layer.entry, unread!)) continue
        pushTo(byEntry, problems, { level: 'warning', source: 'warning', path: '', msg: w2.msg, ...(w2.kind !== undefined ? { kind: w2.kind } : {}), ...own })
      }
    } catch (e) {
      loadError = e instanceof Error ? e.message : String(e)
      problems.push(errorOf({ source: 'world', path: '', msg: `內建的內容載入失敗，沒辦法試載入：${loadError}` }))
    }
  }

  // 3. 每一包有錯的筆數（欄位表、年齡、試載入合起來；同一筆只算一次）
  for (const row of rows) {
    const bad = new Set<string>()
    for (const [key, list] of Object.entries(byEntry)) if (key.startsWith(`${row.id}:`) && list.some((p) => p.level === 'error' && p.op !== 'remove')) bad.add(key)
    row.errors = bad.size
  }
  return { view, report, ...(loadError !== undefined ? { loadError } : {}), problems, byEntry, packs: rows }
}

/** 某個包的某一筆的問題（沒有就是空陣列）。 */
export function problemsOf(check: WorldCheck, pack: string, kind: string, id: string): WorldProblem[] {
  return check.byEntry[entryKey(pack, kind, id)] ?? []
}

/** 這一筆有幾個錯（error；warning 不算）。 */
export const errorCount = (list: readonly WorldProblem[]): number => list.filter((p) => p.level === 'error' && p.op !== 'remove').length

export interface EntryCheck {
  /** 這一件的問題：欄位表、年齡、試載入裡指到這一筆的（含內容的警告） */
  self: WorldProblem[]
  /** 這個世界包的其他地方：同一個包裡別的筆的問題、整包的問題 */
  elsewhere: WorldProblem[]
  /** 這一件有錯（error）：存得下來，但遊戲裡不會出現 */
  hasErrors: boolean
}

export interface CheckEntryOptions {
  /** 試載入（預設 true）；false 只有欄位表與年齡，elsewhere 是空的 */
  trial?: boolean
}

/**
 * 檢查「把這一筆存進 packId 之後」的樣子：這一件（self）與這個包的其他地方（elsewhere）。
 * 試載入時把這一筆放進（或建出）那個玩家的包再整組載入一次，所以改這一筆造成別筆的引用斷掉也會出現在 elsewhere。
 * 包 id 在 ctx.packs 裡找不到就當作一個新的空包。entry 不是物件或沒有字串 id：只回欄位表那一關的問題。
 */
export function checkEntryInPack(ctx: WorldContext, packId: string, kind: string, entry: unknown, opts: CheckEntryOptions = {}): EntryCheck {
  const table = ctx.tables[kind]
  const quick = checkEntryQuick(table, entry)
  const usable = isRecord(entry) && typeof entry.id === 'string' && entry.id !== ''
  if (!(opts.trial ?? true) || !usable) return { self: quick.map((p) => ({ ...p, kind, pack: packId })), elsewhere: [], hasErrors: errorCount(quick) > 0 }
  const e = entry as ContentEntry
  return entryCheckOf(checkWorld(withEntry(ctx, packId, kind, e), { schema: [packId] }), packId, kind, e.id)
}

/** 從一次整組世界檢查挑出某一筆的「這一件」與「這個世界包的其他地方」（已經查過整組的就不用再查一次；v0.1.9 E1）。 */
export function entryCheckOf(w: WorldCheck, packId: string, kind: string, id: string): EntryCheck {
  const isMine = (p: WorldProblem): boolean => p.kind === kind && p.id === id && (p.pack === packId || p.pack === undefined)
  const self = w.problems.filter((p) => isMine(p) && p.op !== 'remove')
  const elsewhere = w.problems.filter((p) => !isMine(p) && (p.pack === packId || (p.pack === undefined && p.kind === undefined)))
  return { self, elsewhere, hasErrors: errorCount(self) > 0 }
}
