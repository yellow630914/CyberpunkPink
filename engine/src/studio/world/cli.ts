// studio/world：命令列的世界包檢查（IMP-1-cli；dev/work/import-plan.md 3.3、3.5、第 5 節第 1 步；dev/work/IMP-1-cli.md）。
// 純函式：不讀檔、不碰 process；檔案的讀取、參數、退出碼在 engine/scripts/check-pack.ts。
// 只查格式與引用，不查內容（最高準則：玩家匯入的東西不做任何審核；唯一的年齡規則是內容資料 age 不能低於 18，由種類的 validate 與 checkWorld 照舊處理，這裡不新增）。
// 兩種模式（import-plan 3.3）：
// - base：每個包當 role base（或 rules）放進 builtin，疊在 stack（內建的包，呼叫端決定；預設是規則包）之後；內建的包載入出錯整批丟（內建的規矩），所以回報成 world 錯。
// - player：每個包包成 role player、needs.packs 預設 ['rules']，疊在 stack 上；和編輯器匯入走同一條路（readPack、逐筆剔除）。
//   id 是 core、rules、base 的包（玩家的包不能用）加上 chk_ 前綴，並在 notes 說明。
// 可以一次給多個包，照順序疊。
// fillLegacy（只在 base 模式）：輸入的包沒有寫的內容種類，從暫定的基本世界（呼叫端給的 legacyBase）補上。給還沒做完的正式包用：
// 規則包會引用基本世界的種類（例：action_kind 引用 skill），少了那個種類整個 builtin 載不進來，所以半成品與空殼要補才查得到自己的問題。
// 補的是整個種類（輸入有寫的種類不補，一筆都不混），補了哪些種類寫在 filled；最後的整合（第 12 步）不補。
// 規則包不自給自足（使用者 2026-12-05，import-plan I7 (b)；IMP-8-check-pack）：規則表的預設值指名了基本世界的內容（勢力 4、物品 7、敵人 3），規則包單獨載入不是支援的用法。
// 所以 base 模式檢查正式基本世界時，規則包永遠疊在下面一起看（命令列預設的 stack 就是規則包）；規則包指名的內容不在這個基本世界裡，
// 報告直接講「哪條規則（種類＋id＋欄位）要哪個 id」，並提示「正式基本世界一定要帶它，或用自己的包蓋掉這條規則」；--fill-legacy 只是轉換期的權宜做法。

import type { ContentEntry, ContentPack, Feature, PackRef, WorldPack } from '../../core'
import { ContentError, NEEDS_NEWER, CONTENT_FORMAT, RESERVED_PACK_IDS, createKernel, isId, isRecord, manifestProblems, parseProblem, readyFeatures } from '../../core'
import type { LoadReport } from '../../shell/packs'
import { previewWorld } from '../../shell/packs'
import type { FieldTable } from '../schema'
import { checkWorld } from './check'
import { readPack } from './io'
import type { ProblemSource } from './types'

export const PACK_CHECK_FORMAT = 'cpp-packcheck'
export const PACK_CHECK_VERSION = 1

export type PackCheckMode = 'base' | 'player'

/** 一個要檢查的包：檔案的文字、已經讀好的值，或是讀不到檔的原因（路徑只用來在報告裡指出是哪一個）。 */
export type PackInput = { path: string } & ({ text: string } | { value: unknown } | { readError: string })

export interface PackCheckEnv {
  tables: Readonly<Record<string, FieldTable>>
  features: Feature[]
  /** 暫定的基本世界（engine/data 的 BASE_PACK）；fillLegacy 要補種類時用 */
  legacyBase?: WorldPack
}

export interface PackCheckOptions {
  /** 疊在輸入前面的內建的包（role 要是 rules 或 base），照順序；預設的組合由呼叫端決定 */
  stack: readonly PackInput[]
  /** base 模式：輸入沒有寫的內容種類從 env.legacyBase 補（見檔頭） */
  fillLegacy?: boolean
}

/** 補缺的包的 id。 */
export const FILL_PACK_ID = 'legacy_fill'

export interface PackCheckProblem {
  level: 'error' | 'warning'
  /** 問題從哪一關來：studio 的 ProblemSource，加上 file（讀不到、不是 JSON）、import（包的形狀與 manifest） */
  source: ProblemSource | 'file' | 'import'
  /** 輸入的路徑（找得出是哪一個輸入才有） */
  file?: string
  /** 欄位的位置（`content.npc[3].id`、`traits[1].x`；整筆或整包是空字串） */
  path: string
  msg: string
  pack?: string
  kind?: string
  id?: string
  op?: string
}

export interface PackCheckInputRow {
  path: string
  /** 檔案裡的包 id、名字、role（讀不出來是 undefined） */
  id?: string
  name?: string
  role?: string
  /** 這次檢查實際用的 id 與 role（包過的和原本不同） */
  appliedId?: string
  appliedRole?: string
  /** 為了這個模式改過 role、id 或 needs（改了什麼在 notes） */
  wrapped: boolean
  /** 能不能載入檢查（讀得到、是 JSON、manifest 合格） */
  usable: boolean
  /** 包裡的筆數（content 的每一筆；形狀錯而略過的不算） */
  entries: number
  /** remove 的筆數 */
  removes: number
  /** 因為形狀錯而略過的筆數 */
  dropped: number
}

export interface PackCheckCounts {
  entries: number
  /** 每種內容的筆數 */
  kinds: Record<string, number>
}

export interface PackCheckReport {
  format: typeof PACK_CHECK_FORMAT
  version: number
  mode: PackCheckMode
  /** 沒有任何錯（warning 不算）；退出碼是 ok ? 0 : 1 */
  ok: boolean
  errorCount: number
  warningCount: number
  /** 疊在前面的內建的包（id；有補缺的最後一個是 legacy_fill） */
  stackedOn: string[]
  /** 疊在前面的內建的包的輸入列（不算進 counts） */
  stack: PackCheckInputRow[]
  /** fillLegacy 從暫定的基本世界補了哪些內容種類 */
  filled: string[]
  inputs: PackCheckInputRow[]
  /** 每個包的筆數，與全部合計 */
  counts: { packs: Record<string, PackCheckCounts>; total: PackCheckCounts }
  errors: PackCheckProblem[]
  warnings: PackCheckProblem[]
  /** 載入報告（previewWorld）；有輸入不能用、沒有跑試載入時是 null */
  load: { rounds: number; packs: LoadReport['packs']; applied: PackRef[] } | null
  /** 為了這個模式動過的地方、沒有跑試載入的原因之類的說明 */
  notes: string[]
}

const err = (source: PackCheckProblem['source'], msg: string, extra: Partial<PackCheckProblem> = {}): PackCheckProblem => ({ level: 'error', source, path: '', msg, ...extra })

/** 包 id 是保留的：玩家的包不能用，包成玩家的包時加這個前綴。 */
export const PLAYER_ID_PREFIX = 'chk_'

interface Prepared {
  row: PackCheckInputRow
  /** 載入用的包（沒有就是這個輸入不能用） */
  pack?: WorldPack
}

function readRaw(input: PackInput, problems: PackCheckProblem[]): unknown {
  if ('readError' in input) {
    problems.push(err('file', `讀不到這個檔案：${input.readError}`, { file: input.path }))
    return undefined
  }
  if ('value' in input) return input.value
  try {
    return JSON.parse(input.text)
  } catch (e) {
    problems.push(err('file', `這不是合格的 JSON：${e instanceof Error ? e.message : String(e)}`, { file: input.path }))
    return undefined
  }
}

const countOf = (content: Record<string, ContentEntry[]>): PackCheckCounts => {
  const kinds: Record<string, number> = {}
  let entries = 0
  for (const kind of Object.keys(content).sort()) {
    const n = content[kind]!.length
    if (n > 0) kinds[kind] = n
    entries += n
  }
  return { entries, kinds }
}

const removeCount = (raw: unknown): number => {
  if (!isRecord(raw) || !isRecord(raw.remove)) return 0
  return Object.values(raw.remove).reduce<number>((n, l) => n + (Array.isArray(l) ? l.length : 0), 0)
}

/** base 模式的形狀檢查：manifest、內建的包不能 remove、每一筆是有 id 的物件（形狀錯的略過並列出來，和 readPack 同一套規矩）。 */
function readBase(raw: Record<string, unknown>, file: string, problems: PackCheckProblem[]): { pack?: WorldPack; dropped: number } {
  const bad = manifestProblems(raw)
  if (bad.length === 0 && raw.role !== 'rules' && raw.role !== 'base') bad.push('內建的包的 role 要是 rules 或 base。')
  if (bad.length === 0 && Object.values(raw.remove ?? {}).some((ids) => Array.isArray(ids) && ids.length > 0)) bad.push('內建的包不能 remove。')
  if (bad.length === 0 && isRecord(raw.needs) && typeof raw.needs.format === 'number' && raw.needs.format > CONTENT_FORMAT) bad.push(NEEDS_NEWER)
  if (bad.length > 0) {
    for (const msg of bad) problems.push(err('import', msg, { file, path: pathOfManifestMsg(msg) }))
    return { dropped: 0 }
  }
  const content: Record<string, ContentEntry[]> = {}
  let dropped = 0
  for (const [kind, list] of Object.entries(raw.content as Record<string, unknown[]>)) {
    const keep: ContentEntry[] = []
    list.forEach((e, i) => {
      const at = `content.${kind}[${i}]`
      if (!isRecord(e)) problems.push(err('import', `${at}：要是一個物件，這一筆略過。`, { file, path: at }))
      else if (!isId(e.id)) problems.push(err('import', `${at}.id：要是小寫英文、數字與底線（拿到 ${JSON.stringify(e.id)}），這一筆略過。`, { file, path: `${at}.id` }))
      else return void keep.push(e as ContentEntry)
      dropped++
    })
    content[kind] = keep
  }
  return { pack: { ...(raw as unknown as WorldPack), content }, dropped }
}

const pathOfManifestMsg = (msg: string): string => /^([a-z]+(?:\.[A-Za-z0-9_]+)?)\s/.exec(msg)?.[1] ?? ''

/**
 * 內建的包載入失敗時列出每一條問題。引擎丟出來的訊息只留前幾條（格式錯誤 20 條、引用斷了 5 條、ready 只丟第一個功能的），匯入一整包時一次只看得到幾條太慢，
 * 所以這裡自己照同樣的順序（一個包一個包 loadPack、再 checkRefs、再各功能的 ready）建一個用完就丟的 kernel，把全部的列出來。引用斷了的歸到「引用別人的那一筆」最後寫它的包。
 */
function enumerateBuiltinProblems(features: Feature[], builtin: readonly ContentPack[]): Array<{ msg: string; pack?: string }> {
  const k = createKernel(features)
  for (const pack of builtin) {
    try {
      k.content.loadPack(pack)
    } catch (e) {
      return e instanceof ContentError ? e.problems.map((msg) => ({ msg, pack: pack.id })) : [{ msg: e instanceof Error ? e.message : String(e), pack: pack.id }]
    }
  }
  const originOf = (msg: string): { pack?: string } => {
    const { kind, id } = parseProblem(msg)
    const pack = kind !== undefined && id !== undefined ? k.content.originOf(kind, id) : undefined
    return pack !== undefined ? { pack } : {}
  }
  const refs = k.content.checkRefs()
  if (refs.length > 0) return refs.map((msg) => ({ msg, ...originOf(msg) }))
  // 引用都在才進功能的 ready（引擎的順序：load、refs、ready）
  return readyFeatures(k, { collect: true }).map((p) => ({ msg: p.msg, ...originOf(p.msg) }))
}

/** 引用斷了的那幾種訊息（查不到、不在內容裡、引用了不存在的、某某 X 不存在）。 */
const REF_MSG = /引用了不存在的|查不到|不在內容裡|不存在/
const REF_NOUN: Record<string, string> = { 勢力: 'faction', 物品: 'item', 敵人: 'enemy' }

interface MissingRef {
  /** 哪一筆（種類／id）引用的 */
  from: { kind: string; id: string }
  /** 哪個欄位（`therapy.favor`、`sediment[3]`、`bosses.whale`；訊息沒寫是空字串） */
  field: string
  /** 要什麼：名稱（勢力、物品、敵人，或別的種類名）與 id */
  noun: string
  want: string
  /** 內容種類（認得的才有） */
  wantKind?: string
}

/** 把「引用斷了」的訊息拆成：誰（種類＋id）、哪個欄位、要哪個種類的哪個 id。認不得的形狀回 undefined（照原訊息報）。 */
function parseMissingRef(msg: string): MissingRef | undefined {
  if (!REF_MSG.test(msg)) return undefined
  const { kind, id } = parseProblem(msg)
  if (kind === undefined || id === undefined) return undefined
  const generic = /：引用了不存在的 (\S+?)\/(\S+)$/.exec(msg)
  if (generic) return { from: { kind, id }, field: '', noun: generic[1]!, want: generic[2]!, wantKind: generic[1]! }
  const m = /：(\S*?)\s*的(\S+?) (\S+) (?:查不到|不在內容裡)/.exec(msg)
  if (!m) return undefined
  const r: MissingRef = { from: { kind, id }, field: m[1]!, noun: m[2]!, want: m[3]! }
  const wantKind = REF_NOUN[m[2]!]
  if (wantKind !== undefined) r.wantKind = wantKind
  return r
}

/** 規則包指名了、這個基本世界裡沒有的內容：一條一條講清楚。 */
const missingForRules = (r: MissingRef): string => {
  const what = r.wantKind !== undefined && r.wantKind !== r.noun ? `${r.noun}（${r.wantKind}）` : r.noun
  return `規則包的 ${r.from.kind}/${r.from.id}${r.field ? `（欄位 ${r.field}）` : ''}要${what} ${r.want}，這個基本世界（含前面疊的包）裡沒有它。正式基本世界一定要帶它，或用自己的包蓋掉這條規則。`
}

/** 內建的包（stack）：照原樣讀，不改 role；role 要是 rules 或 base。 */
function prepareStack(input: PackInput, problems: PackCheckProblem[]): Prepared {
  const row: PackCheckInputRow = { path: input.path, wrapped: false, usable: false, entries: 0, removes: 0, dropped: 0 }
  const raw = readRaw(input, problems)
  if (raw === undefined) return { row }
  if (!isRecord(raw)) {
    problems.push(err('import', '世界包要是一個物件。', { file: input.path }))
    return { row }
  }
  if (typeof raw.id === 'string') row.id = row.appliedId = raw.id
  if (typeof raw.name === 'string') row.name = raw.name
  if (typeof raw.role === 'string') row.role = row.appliedRole = raw.role
  row.removes = removeCount(raw)
  const r = readBase(raw, input.path, problems)
  row.dropped = r.dropped
  if (r.pack) {
    row.usable = true
    row.entries = countOf(r.pack.content).entries
  }
  return r.pack ? { row, pack: r.pack } : { row }
}

function prepare(input: PackInput, mode: PackCheckMode, hasRules: boolean, problems: PackCheckProblem[], notes: string[]): Prepared {
  const row: PackCheckInputRow = { path: input.path, wrapped: false, usable: false, entries: 0, removes: 0, dropped: 0 }
  const raw = readRaw(input, problems)
  if (raw === undefined) return { row }
  if (!isRecord(raw)) {
    problems.push(err('import', '世界包要是一個物件。', { file: input.path }))
    return { row }
  }
  if (typeof raw.id === 'string') row.id = raw.id
  if (typeof raw.name === 'string') row.name = raw.name
  if (typeof raw.role === 'string') row.role = raw.role
  row.removes = removeCount(raw)

  // 照模式包成要的樣子（只改 manifest 的 role、id、needs；內容一筆不動）
  const norm: Record<string, unknown> = { ...raw }
  const said: string[] = []
  if (mode === 'base') {
    if (raw.role === undefined || raw.role === 'player') {
      norm.role = 'base'
      said.push(`role ${String(raw.role ?? '（沒寫）')} 當成 base`)
    }
  } else {
    if (raw.role !== 'player') {
      norm.role = 'player'
      said.push(`role ${String(raw.role ?? '（沒寫）')} 包成 player`)
    }
    if (typeof raw.id === 'string' && (RESERVED_PACK_IDS as readonly string[]).includes(raw.id)) {
      norm.id = `${PLAYER_ID_PREFIX}${raw.id}`
      said.push(`id ${raw.id} 是保留給內建的，改成 ${String(norm.id)}`)
    }
    const needs = isRecord(raw.needs) ? raw.needs : undefined
    if (hasRules && (needs === undefined || needs.packs === undefined)) {
      norm.needs = { ...(needs ?? {}), packs: ['rules'] }
      said.push('needs.packs 補上 [rules]')
    }
  }
  row.wrapped = said.length > 0
  if (said.length > 0) notes.push(`${input.path}：${said.join('；')}。`)
  if (typeof norm.id === 'string') row.appliedId = norm.id
  if (typeof norm.role === 'string') row.appliedRole = norm.role

  let pack: WorldPack | undefined
  if (mode === 'base') {
    const r = readBase(norm, input.path, problems)
    pack = r.pack
    row.dropped = r.dropped
  } else {
    const r = readPack(norm)
    for (const p of r.problems) problems.push(err('import', p.msg, { file: input.path, path: p.path }))
    pack = r.pack
    row.dropped = r.dropped
  }
  if (pack) {
    row.usable = true
    row.entries = countOf(pack.content).entries
  }
  return pack ? { row, pack } : { row }
}

/**
 * 檢查一個或幾個世界包：讀成包、照模式放進 builtin 或疊成玩家的包，跑 checkWorld（欄位表、年齡、試載入）與 previewWorld（載入報告）。
 * 不丟例外：讀不到、不是 JSON、manifest 不合格、內建的包載入失敗，都寫成報告裡的錯。
 */
export function runPackCheck(env: PackCheckEnv, inputs: readonly PackInput[], mode: PackCheckMode, opts: PackCheckOptions): PackCheckReport {
  const problems: PackCheckProblem[] = []
  const notes: string[] = []
  const stack = opts.stack.map((i) => prepareStack(i, problems))
  const hasRules = stack.some((p) => p.pack && (p.pack.id === 'rules' || p.pack.id === 'core'))
  if (mode === 'base' && !stack.some((p) => p.pack?.role === 'rules')) {
    notes.push('提示：疊在前面的內建的包裡沒有規則包（role rules）。規則包不自給自足，檢查正式基本世界時規則包要疊在下面一起看（預設的 --stack 就是 @rules）。')
  }
  const prepared = inputs.map((i) => prepare(i, mode, hasRules, problems, notes))
  const packs = prepared.flatMap((p) => (p.pack ? [p.pack] : []))
  const stackPacks: WorldPack[] = stack.flatMap((p) => (p.pack ? [p.pack] : []))
  const fileOf = new Map<string, string>()
  for (const p of [...stack, ...prepared]) if (p.pack) fileOf.set(p.pack.id, p.row.path)

  // base 模式的包是內建的，引擎載入內建的包時不比 id；玩家的包在 loadWorld 比（和內建的、前面的重複就整包不套）
  if (mode === 'base') {
    const seen = new Set(stackPacks.map((p) => p.id))
    for (const p of prepared) {
      if (!p.pack) continue
      if (seen.has(p.pack.id)) problems.push(err('pack', `已經有一個 id 是 ${p.pack.id} 的包疊在前面了。`, { file: p.row.path, pack: p.pack.id }))
      seen.add(p.pack.id)
    }
  }

  const counts: PackCheckReport['counts'] = { packs: {}, total: { entries: 0, kinds: {} } }
  for (const p of packs) {
    const c = countOf(p.content)
    counts.packs[p.id] = c
    counts.total.entries += c.entries
    for (const [k, n] of Object.entries(c.kinds)) counts.total.kinds[k] = (counts.total.kinds[k] ?? 0) + n
  }
  counts.total.kinds = Object.fromEntries(Object.keys(counts.total.kinds).sort().map((k) => [k, counts.total.kinds[k]!]))

  // 補缺：輸入與內建的包都沒有寫的內容種類，從暫定的基本世界補（只在 base 模式）
  let fill: WorldPack | undefined
  const filled: string[] = []
  if (opts.fillLegacy) {
    if (mode !== 'base') notes.push('--fill-legacy 只在 base 模式有用，這次沒有補。')
    else if (!env.legacyBase) notes.push('沒有暫定的基本世界可以補，這次沒有補。')
    else {
      const have = new Set([...stackPacks, ...packs].flatMap((p) => Object.keys(p.content).filter((k) => p.content[k]!.length > 0)))
      const content: Record<string, ContentEntry[]> = {}
      for (const [kind, list] of Object.entries(env.legacyBase.content)) if (!have.has(kind) && list.length > 0) content[kind] = list
      filled.push(...Object.keys(content).sort())
      fill = { format: env.legacyBase.format, id: FILL_PACK_ID, name: '暫定基本世界（補缺）', version: 1, role: 'base', content }
      notes.push(`補缺：${filled.length} 個內容種類從暫定的基本世界補上（${filled.join('、') || '沒有要補的'}）。這只是讓還沒做完的包查得到自己的問題；正式的整合不補。`)
    }
  }

  let load: PackCheckReport['load'] = null
  const unusable = prepared.some((p) => !p.pack) || stack.some((p) => !p.pack)
  if (inputs.length === 0) {
    problems.push(err('file', '沒有給任何包。'))
  } else if (unusable) {
    notes.push('有輸入讀不進來（見 errors），所以沒有跑欄位表與試載入：只靠剩下的包檢查會讓引用全斷，反而看不出真正的問題。')
  } else {
    const ctx = {
      tables: env.tables, features: env.features,
      builtin: [...stackPacks, ...(fill ? [fill] : []), ...(mode === 'base' ? packs : [])] as ContentPack[],
      packs: mode === 'player' ? packs : [],
    }
    const check = checkWorld(ctx, { schema: packs.map((p) => p.id), trial: true })
    for (const p of check.problems) {
      const mine: PackCheckProblem = { level: p.level, source: p.source, path: p.path, msg: p.msg }
      if (p.pack !== undefined) mine.pack = p.pack
      if (p.kind !== undefined) mine.kind = p.kind
      if (p.id !== undefined) mine.id = p.id
      if (p.op !== undefined) mine.op = p.op
      const file = p.pack !== undefined ? fileOf.get(p.pack) : undefined
      if (file !== undefined) mine.file = file
      problems.push(mine)
    }
    const rulesIds = new Set(stackPacks.filter((p) => p.role === 'rules').map((p) => p.id))
    const missing: MissingRef[] = []
    let otherBroken = 0
    if (check.loadError !== undefined) {
      // 內建的包載入失敗：把引擎只留前幾條的訊息換成完整的一條一條
      const all = enumerateBuiltinProblems(env.features, ctx.builtin)
      if (all.length > 0) {
        const at = problems.findIndex((p) => p.source === 'world')
        if (at >= 0) problems.splice(at, 1)
        for (const a of all) {
          const { kind, id } = parseProblem(a.msg)
          const mine: PackCheckProblem = { level: 'error', source: 'load', path: '', msg: a.msg }
          if (a.pack !== undefined) mine.pack = a.pack
          if (kind !== undefined) mine.kind = kind
          if (id !== undefined) mine.id = id
          const f = a.pack !== undefined ? fileOf.get(a.pack) : undefined
          if (f !== undefined) mine.file = f
          // 規則包指名的內容不在這個基本世界裡：換成「哪條規則要哪個 id」（不改載入規則，只改報告怎麼講）
          const ref = a.pack !== undefined && rulesIds.has(a.pack) ? parseMissingRef(a.msg) : undefined
          if (ref) {
            mine.msg = missingForRules(ref)
            mine.kind = ref.from.kind
            mine.id = ref.from.id
            if (ref.field) mine.path = ref.field
            missing.push(ref)
          } else if (REF_MSG.test(a.msg)) otherBroken++
          problems.push(mine)
        }
      }
    }
    if (mode === 'base' && !fill && (missing.length > 0 || otherBroken > 0)) {
      if (missing.length > 0) {
        const byKind = new Map<string, Set<string>>()
        for (const r of missing) byKind.set(r.wantKind ?? r.noun, (byKind.get(r.wantKind ?? r.noun) ?? new Set()).add(r.want))
        const list = [...byKind].map(([k, ids]) => `${k} ${ids.size} 個（${[...ids].sort().join('、')}）`).join('；')
        notes.push(`提示：規則包不自給自足——它的規則表指名了基本世界的內容，共 ${missing.length} 條，要的 ${list}，這個基本世界裡都沒有。正式基本世界一定要帶這些 id，或用自己的包蓋掉那幾條規則。規則包單獨載入不是支援的用法，檢查正式基本世界時規則包要疊在下面一起看（預設就是）。`)
      }
      notes.push('提示：還沒做完的包（空殼、半成品）可以加 --fill-legacy，沒寫的內容種類從暫定的基本世界補。這只是轉換期的權宜做法，最後的整合不補。')
    }
    try {
      const w = previewWorld(ctx.packs, { features: env.features, content: ctx.builtin })
      load = { rounds: w.report.rounds, packs: w.report.packs, applied: w.applied }
    } catch (e) {
      // 內建的包載入失敗：checkWorld 已經記在 loadError，同一句不報兩次
      if (check.loadError === undefined) problems.push(err('world', `內建的內容載入失敗，沒辦法載入：${e instanceof Error ? e.message : String(e)}`))
    }
  }

  const errors = problems.filter((p) => p.level === 'error')
  const warnings = problems.filter((p) => p.level === 'warning')
  return {
    format: PACK_CHECK_FORMAT, version: PACK_CHECK_VERSION, mode,
    ok: errors.length === 0, errorCount: errors.length, warningCount: warnings.length,
    stackedOn: [...stackPacks.map((p) => p.id), ...(fill ? [fill.id] : [])],
    stack: stack.map((p) => p.row), filled,
    inputs: prepared.map((p) => p.row), counts, errors, warnings, load, notes,
  }
}
