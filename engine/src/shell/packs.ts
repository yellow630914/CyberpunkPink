// L7 外殼：疊世界包、逐筆剔除、載入報告（dev/adr/0024 D2、D10；DATA 第 15 節；dev/work/M7-core-pack.md 第 5、6 項）。
//
// 疊的順序：內建的包（規則包 → 基本世界；舊的 ContentPack 當規則包）→ 玩家的包（照玩家排的順序）。
// - 內建的包出錯照舊整批丟出（ContentError，訊息和以前一樣）；內建內容自己的引用斷掉照舊丟「內容的引用斷了」。
// - 玩家的包逐筆剔除：每一輪用新的 kernel（功能的 ready 只能跑一次）套上玩家的包，收集 load、refs、ready 三段的問題，
//   歸到某個包的某個動作（core/content/pack.ts 的 attributeProblems），剔除之後再來一輪，直到沒有問題。被剔除的那一筆回到前面的版本（內建有就是內建的）。
// - 沒有玩家的包（或全部都沒套上）時和以前完全一樣：loadPack → checkRefs → readyFeatures，有錯丟出。

import type { ContentPack } from '../core/content/registry'
import { ContentError } from '../core/content/registry'
import type { ContentProblem, PackOp } from '../core/content/problems'
import { parseProblem } from '../core/content/problems'
import type { ExcludedOp, PackExclusions, PackRole, WorldPack } from '../core/content/pack'
import {
  CONTENT_FORMAT, NEEDS_NEWER, NOTHING_APPLIED, applyPlayerPacks, breaksBuiltinMsg, attributeProblems, emptyExclusions, manifestProblems, mergeExclusions, packInfo, packOpCount,
} from '../core/content/pack'
import type { Feature, Kernel } from '../core/kernel'
import { contentWarnings, createKernel, readyFeatures } from '../core/kernel'
import { Probe } from '../core/state/probe'
import { isRecord } from '../core/util/sanitize'
import type { PackRef } from '../core/types'

/** 載入報告的一包。 */
export interface PackReportRow {
  id: string
  name: string
  version: number
  role: PackRole
  /** ok：全部套上；partial：有被剔除的筆，或有筆只丟了某幾欄（dropped）；rejected：整包沒套（manifest、needs、id 重複、讓內建出錯、每一筆都沒套上） */
  status: 'ok' | 'partial' | 'rejected'
  /** 套上了幾個動作（set 與 remove）；整包沒套是 0 */
  applied: number
  /** 剔除的每一個動作：哪一筆、什麼動作、原因 */
  excluded: Array<{ kind: string; id: string; op: PackOp; problems: string[] }>
  /** 整包的問題 */
  problems: string[]
  /** 只丟了那一欄的筆（描述欄位的格式或硬上限；M7-context-core W10）：那一筆照套上了，拿掉了這一欄。沒有就沒有這個鍵 */
  dropped?: Array<{ kind: string; id: string; field: string; msg: string }>
  author?: string
  adult?: boolean
}

/** 內容的一條警告（Feature.warnings），加上它指到的那一筆與最後寫它的包（originOf；指不到筆的沒有）。 */
export interface PackWarning {
  msg: string
  kind?: string
  id?: string
  pack?: string
}

/** 讀檔時存檔記的包和現在套上的比對（只提醒，不擋）。 */
export interface SaveCompare {
  /** 存檔記的包現在沒有套上 */
  missing: PackRef[]
  /** 版本不同 */
  changed: Array<{ id: string; from: number; to: number }>
}

/** Game.loadReport（DATA 15.5）。 */
export interface LoadReport {
  /** 每包一列：內建的在前，玩家的照排的順序 */
  packs: PackReportRow[]
  /** 內容的警告，每一條帶是哪個包造成的 */
  warnings: PackWarning[]
  /** 讀檔（或換包）之後才有 */
  save?: SaveCompare
  /** 逐筆剔除跑了幾輪（沒有玩家的包是 1） */
  rounds: number
}

/** buildKernel 的結果：這一輪的 kernel、問題、每個玩家的包套了幾筆、因 needs 沒套的包。 */
export interface BuiltKernel {
  k: Kernel
  problems: ContentProblem[]
  applied: Map<string, number>
  skipped: Map<string, string[]>
  /** 這一輪玩家的包動過的筆 [kind, id]（連鎖剔除找嫌疑用） */
  touched: Array<[string, string]>
  /** 只丟了那一欄的問題（PlayerApply.dropped；不算進 problems） */
  dropped: ContentProblem[]
}

/**
 * 建一個 kernel、疊上內建的包與玩家的包（照排除清單），收集 load、refs、ready 三段的問題（dev/work/M7-core-pack 第 5 項）。
 * 內建的包出錯照舊丟出（ContentError、「內容的引用斷了」）。玩家的包這一輪什麼都沒套上、也沒有 load 的問題時，ready 照舊丟出（沒有玩家的包時和以前一樣）。
 * 玩家的包有 load 的問題、卻什麼都沒套上：不跑 ready（這一輪一定要重來，內建自己的 ready 錯留到下一輪照舊丟出）。
 */
export function buildKernel(features: Feature[], builtin: readonly ContentPack[], packs: readonly WorldPack[], excluded: PackExclusions, opts: { probe?: Probe } = {}): BuiltKernel {
  const k = createKernel(features, opts.probe ? { probe: opts.probe } : {})
  for (const pack of builtin) k.content.loadPack(pack)
  const dangling = k.content.checkRefs()
  if (dangling.length) throw new Error(`內容的引用斷了：${dangling.slice(0, 5).join('；')}`)
  const run = applyPlayerPacks(k.content, packs, excluded, builtin.map((p) => p.id))
  const out: BuiltKernel = { k, problems: [...run.problems], applied: run.applied, skipped: run.skipped, touched: run.touched, dropped: run.dropped }
  if (run.total === 0) {
    if (run.problems.length === 0) readyFeatures(k)
    return out
  }
  out.problems.push(...k.content.refProblems())
  out.problems.push(...readyFeatures(k, { collect: true }))
  return out
}

export interface LoadWorldOptions {
  features: Feature[]
  /** 內建的包（規則包、基本世界、舊的 ContentPack），照順序 */
  builtin: readonly ContentPack[]
  /** 玩家的包，照玩家排的順序（還沒驗過：manifest 錯的整包不套） */
  packs: readonly unknown[]
  /** 共用的探針：每一輪的 kernel 都用它，最後的 kernel 也是 */
  probe?: Probe
}

export interface LoadedWorld {
  k: Kernel
  /** 載入報告（warnings 是空的：要用時才算，見 packWarnings） */
  report: LoadReport
  /** 實際套上（ok 或 partial）的玩家的包，照順序：存檔記這個 */
  applied: PackRef[]
}

/**
 * 疊世界包、逐筆剔除，回傳最後的 kernel 與載入報告（DATA 15.2、15.3）。
 * 輪數的上限是玩家的包的動作數加包數；超過就把玩家的包全部不套，探針留一條 packs.limit。
 * 探針（shell/game）：每一輪 packs.round（輪數、問題數、這一輪新剔除幾樣），最後 packs.loaded（每包的狀態與剔除了幾筆）。
 */
export function loadWorld(o: LoadWorldOptions): LoadedWorld {
  const probe = o.probe ?? new Probe()
  const builtin = o.builtin.map((p) => checkBuiltin(p))
  const rows: PackReportRow[] = builtin.map((p) => ({ ...packInfo(p), ...metaOf(p), status: 'ok', applied: countEntries(p), excluded: [], problems: [] }))
  const builtinIds = new Set(builtin.map((p) => p.id))
  // 玩家的包：manifest、角色、格式版本、id 重複，有問題的整包不套（之後每一輪都不套）
  const valid: WorldPack[] = []
  const playerRows: PackReportRow[] = []
  o.packs.forEach((raw, i) => {
    const r = raw as Partial<WorldPack> | null
    const id = typeof r?.id === 'string' ? r.id : `#${i + 1}`
    const row: PackReportRow = {
      id, name: typeof r?.name === 'string' && r.name ? r.name : id, version: typeof r?.version === 'number' ? r.version : 0, role: r?.role === 'rules' || r?.role === 'base' ? r.role : 'player',
      status: 'ok', applied: 0, excluded: [], problems: [], ...metaOf(r ?? {}),
    }
    playerRows.push(row)
    const bad = manifestProblems(raw)
    if (bad.length === 0 && r!.role !== 'player') bad.push('玩家的包的 role 要是 player。')
    if (bad.length === 0 && (r!.needs?.format ?? 1) > CONTENT_FORMAT) bad.push(NEEDS_NEWER)
    if (bad.length === 0 && (builtinIds.has(id) || valid.some((p) => p.id === id))) bad.push(`已經有一個 id 是 ${id} 的包疊在前面了。`)
    if (bad.length > 0) {
      row.status = 'rejected'
      row.problems = bad
      return
    }
    valid.push(raw as WorldPack)
  })
  const ids = valid.map((p) => p.id)
  const ex = emptyExclusions()
  const limit = valid.reduce((n, p) => n + packOpCount(p), 0) + valid.length
  let built: BuiltKernel
  let rounds = 0
  for (;;) {
    rounds++
    built = buildKernel(o.features, builtin, valid, ex, { probe })
    if (built.problems.length === 0) {
      probe.emit('shell/game', 'packs.round', { round: rounds, problems: 0, excluded: 0 })
      break
    }
    const before = ex.ops.size + ex.packs.size
    const att = attributeProblems(built.k.content, built.problems, ids, built.touched, built.applied)
    if (!mergeExclusions(ex, att)) {
      // 保險：這一輪什麼都沒剔除（理論上不會），剔除最後一個還有套上東西的包；連那個都沒有就全部不套
      const b = built
      const last = [...ids].reverse().find((id) => !ex.packs.has(id) && (b.applied.get(id) ?? 0) > 0)
      for (const id of last ? [last] : ids) if (!ex.packs.has(id)) ex.packs.set(id, b.problems.map((p) => breaksBuiltinMsg(p.msg)))
    }
    probe.emit('shell/game', 'packs.round', { round: rounds, problems: built.problems.length, excluded: ex.ops.size + ex.packs.size - before })
    if (rounds > limit) {
      probe.emit('shell/game', 'packs.limit', { rounds, limit, warning: `逐筆剔除超過 ${limit} 輪還沒停，玩家的包全部不套。` })
      for (const id of ids) ex.packs.set(id, [`逐筆剔除超過 ${limit} 輪還沒停，這個包沒有套用。`])
    }
  }
  // 報告：照最後一輪的結果
  const applied: PackRef[] = []
  for (const row of playerRows) {
    const pack = valid.find((p) => p.id === row.id)
    if (!pack || row.status === 'rejected') continue
    row.excluded = [...ex.ops.values()].filter((o) => o.pack === row.id).map(excludedRow)
    const dropped = built.dropped.filter((p) => p.pack === row.id).map((p) => ({ kind: p.kind ?? '', id: p.id ?? '', field: p.field ?? '', msg: p.msg }))
    const whole = ex.packs.get(row.id) ?? built.skipped.get(row.id)
    row.applied = built.applied.get(row.id) ?? 0
    if (whole) {
      row.status = 'rejected'
      row.problems = [...whole]
      row.applied = 0
    } else if (row.excluded.length > 0 && row.applied === 0) {
      row.status = 'rejected'
      row.problems = [NOTHING_APPLIED]
    } else {
      row.status = row.excluded.length > 0 || dropped.length > 0 ? 'partial' : 'ok'
      if (dropped.length > 0) row.dropped = dropped
      applied.push({ id: pack.id, version: pack.version })
    }
  }
  rows.push(...playerRows)
  probe.emit('shell/game', 'packs.loaded', { rounds, packs: rows.map((r) => ({ id: r.id, status: r.status, applied: r.applied, excluded: r.excluded.length })) })
  return { k: built.k, report: { packs: rows, warnings: [], rounds }, applied }
}

/** previewWorld 的結果。 */
export interface WorldPreview {
  /** 載入報告：每包一列（內建的在前）、內容的警告（已經算好）；給了 saved 才有 save 的比對 */
  report: LoadReport
  /** 會套上（ok 或 partial）的玩家的包，照疊的順序（開局後存檔記的就是這個） */
  applied: PackRef[]
}

export interface PreviewWorldOptions {
  /** 功能表：和建 Game 時的 GameOptions.features 同一組 */
  features?: Feature[]
  /** 內建的包：和 GameOptions.content 同一組（規則包、基本世界；舊的 ContentPack 當規則包） */
  content?: ReadonlyArray<ContentPack | WorldPack>
  /** 存檔記的包（讀檔前想先看對不對得上時給）：report.save 是比對的結果 */
  saved?: readonly PackRef[]
}

/**
 * 不建 Game 試載入一組玩家的世界包（M7-engine-followups 第 6 項；DATA 15.5）：照 Game 的疊法（內建的在前、玩家的照順序、逐筆剔除）
 * 建一個用完就丟的 kernel，回傳載入報告與會套上的包。開新局的「世界」頁、世界包對話框用；不動進行中的局、不碰 AI、生圖與存檔。
 * 內建的包出錯照舊丟 ContentError（和 new Game 一樣）；玩家的包怎麼錯都不丟（寫在報告裡）。
 */
export function previewWorld(packs: readonly unknown[], o: PreviewWorldOptions = {}): WorldPreview {
  const w = loadWorld({ features: o.features ?? [], builtin: (o.content ?? []) as readonly ContentPack[], packs })
  const report: LoadReport = { ...w.report, warnings: packWarnings(w.k), ...(o.saved !== undefined ? { save: compareSavePacks(o.saved, w.applied) } : {}) }
  return { report, applied: w.applied }
}

/** 內容的警告，每一條照開頭的「<kind>/<id>：」查最後寫它的包。 */
export function packWarnings(k: Kernel): PackWarning[] {
  return contentWarnings(k).map((msg) => {
    const { kind, id } = parseProblem(msg)
    const pack = kind !== undefined && id !== undefined ? k.content.originOf(kind, id) : undefined
    return { msg, ...(kind !== undefined ? { kind } : {}), ...(id !== undefined ? { id } : {}), ...(pack !== undefined ? { pack } : {}) }
  })
}

/** 存檔記的包和現在套上的比對。 */
export function compareSavePacks(saved: readonly PackRef[] | undefined, now: readonly PackRef[]): SaveCompare {
  const missing: PackRef[] = []
  const changed: SaveCompare['changed'] = []
  for (const s of saved ?? []) {
    const cur = now.find((p) => p.id === s.id)
    if (!cur) missing.push({ id: s.id, version: s.version })
    else if (cur.version !== s.version) changed.push({ id: s.id, from: s.version, to: cur.version })
  }
  return { missing, changed }
}

/**
 * 讀檔之後狀態記的包（0jh；dev/adr/0121）：照存檔記的順序，現在套上的記現在的版本，現在沒套上的（找不到、或整包沒套上）原樣留在原位；
 * 現在套上、存檔沒記的接在後面（照疊的順序）。同一個 id 只留第一筆。
 * 玩家刪了包再讀檔、再存，存檔照樣記得它；之後把包匯回來再讀，介面照存檔記的包套得回去（0jc）。每次讀這份存檔，compareSavePacks 都會再列它一次。
 * 只有讀檔用；開新局與換包（setPacks）是玩家選了這一局的世界，只記現在套上的。
 */
export function packsAfterLoad(saved: readonly PackRef[] | undefined, now: readonly PackRef[]): PackRef[] {
  const out: PackRef[] = []
  const seen = new Set<string>()
  for (const s of saved ?? []) {
    if (seen.has(s.id)) continue
    seen.add(s.id)
    const cur = now.find((p) => p.id === s.id)
    out.push(cur ? { id: cur.id, version: cur.version } : { id: s.id, version: s.version })
  }
  for (const p of now) {
    if (seen.has(p.id)) continue
    seen.add(p.id)
    out.push({ id: p.id, version: p.version })
  }
  return out
}

const excludedRow = (o: ExcludedOp): PackReportRow['excluded'][number] => ({ kind: o.kind, id: o.id, op: o.op, problems: [...o.problems] })

const countEntries = (p: ContentPack): number => Object.values(p.content).reduce((n, list) => n + (Array.isArray(list) ? list.length : 0), 0)

const metaOf = (p: Partial<WorldPack>): Pick<PackReportRow, 'author' | 'adult'> => ({
  ...(typeof p.author === 'string' ? { author: p.author } : {}), ...(typeof p.adult === 'boolean' ? { adult: p.adult } : {}),
})

/**
 * 內建的包的檢查：寫成世界包格式的（有 format）manifest 要合格、角色要是 rules 或 base、不能 remove；舊的 ContentPack 照收。
 * 有問題丟 ContentError（內建的錯是我們的錯，整批擋下）。
 */
function checkBuiltin(pack: ContentPack | WorldPack): ContentPack {
  if (!isRecord(pack) || !('format' in pack)) return pack
  const p = manifestProblems(pack)
  if (p.length === 0 && pack.role === 'player') p.push('內建的包的 role 要是 rules 或 base（玩家的包放 GameOptions.packs）。')
  if (p.length === 0 && Object.values(pack.remove ?? {}).some((ids) => ids.length > 0)) p.push('內建的包不能 remove。')
  if (p.length > 0) throw new ContentError(p.map((m) => `世界包 ${String(pack.id)}：${m}`))
  return pack
}
