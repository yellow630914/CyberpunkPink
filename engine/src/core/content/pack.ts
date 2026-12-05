// L2 內容：世界包的格式、玩家的包怎麼逐筆套上、問題怎麼歸屬到「某個包的某一個動作」（dev/adr/0024 D2、D10；DATA 第 15 節）。
//
// - 世界包 = manifest ＋ content ＋ remove?（WorldPack）。疊的順序：規則包 → 基本世界 → 玩家的包（照玩家排的順序）。
// - 內建的包（role 是 rules 或 base；舊的 ContentPack 當作 rules）照 registry.loadPack：規則表後載入的取代前面的，內容類 id 重複整批擋下。
// - 玩家的包（role 是 player）逐筆套：同一個 id 整筆取代（內容類與規則表都一樣），新的 id 加進去，remove 拿掉；寫錯的那一筆不套（逐筆剔除）。
// - 這裡只管「一輪」：照排除清單套上玩家的包、把這一輪的問題歸到包的動作上。整個迴圈（每一輪用新的 kernel、功能的 ready 只跑一次）在外殼 shell/packs.ts。

import { isId, isRecord } from '../util/sanitize'
import type { ContentEntry, ContentPack, ContentRegistry } from './registry'
import type { ContentProblem, PackOp } from './problems'

/** 世界包的格式標記。 */
export const WORLDPACK_FORMAT = 'cpp-worldpack'
/** 內容的格式版本：manifest 的 needs.format 比它新的包整包不套。 */
export const CONTENT_FORMAT = 1
/** 保留給內建的包 id：玩家的包不能用。 */
export const RESERVED_PACK_IDS = ['core', 'rules', 'base'] as const
/**
 * 內建包 id 的別名：舊的 CORE_PACK（id core）是規則包加基本世界的合併，所以玩家的包寫 needs.packs: ['base'] 或 ['rules'] 時，疊了 core 也算有
 * （DATA 15.7 的樣本寫 base；M7-data-packs 拆開之前內建只有 core 一包。暫定）。
 */
export const PACK_ALIASES: Readonly<Record<string, readonly string[]>> = { core: ['rules', 'base'] }

export type PackRole = 'rules' | 'base' | 'player'
export const PACK_ROLES: readonly PackRole[] = ['rules', 'base', 'player']

export interface PackManifest {
  format: typeof WORLDPACK_FORMAT
  /** 小寫英文、數字、底線；core、rules、base 保留給內建 */
  id: string
  name: string
  /** 包自己的版本（正整數）；存檔記它 */
  version: number
  role: PackRole
  author?: string
  /** 這個包有成人內容：只給介面提醒，每一筆的成人旗標與篩選照舊 */
  adult?: boolean
  /** format：要的內容格式版本；packs：要先疊上哪幾個包（id） */
  needs?: { format?: number; packs?: string[] }
}

export interface WorldPack extends PackManifest {
  content: Record<string, ContentEntry[]>
  /** 要拿掉的 id（只有玩家的包用得到） */
  remove?: Record<string, string[]>
}

/** 包 id 的格式（DATA 15.1：小寫英文、數字、底線；比內容的 isId 嚴，不收「.」「:」「-」）。 */
const PACK_ID = /^[a-z0-9][a-z0-9_]{0,79}$/
const isPackId = (v: unknown): v is string => typeof v === 'string' && PACK_ID.test(v)
const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0
const isPosInt = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v > 0

/**
 * manifest（與 content、remove 的骨架）的問題，一條一句完整的話；空的就是合格。manifest 有錯的包整包不套。
 * 只查格式，不查內容（每一筆的格式是 load 階段的事）。不認得的欄位不管（之後的版本多出來的欄位照讀）。
 */
export function manifestProblems(raw: unknown): string[] {
  if (!isRecord(raw)) return ['世界包要是一個物件。']
  const p: string[] = []
  if (raw.format !== WORLDPACK_FORMAT) p.push(`format 要是 ${WORLDPACK_FORMAT}。`)
  if (!isPackId(raw.id)) p.push('id 要是小寫英文、數字與底線。')
  else if (raw.role === 'player' && (RESERVED_PACK_IDS as readonly string[]).includes(raw.id)) p.push(`id 不能用 ${RESERVED_PACK_IDS.join('、')}：這幾個保留給內建的包。`)
  if (!isText(raw.name)) p.push('name 要是不空的文字。')
  if (!isPosInt(raw.version)) p.push('version 要是正整數。')
  if (!(PACK_ROLES as readonly unknown[]).includes(raw.role)) p.push(`role 要是 ${PACK_ROLES.join('、')} 之一。`)
  if (raw.author !== undefined && typeof raw.author !== 'string') p.push('author 要是文字。')
  if (raw.adult !== undefined && typeof raw.adult !== 'boolean') p.push('adult 要是 true 或 false。')
  if (raw.needs !== undefined) {
    if (!isRecord(raw.needs)) p.push('needs 要是 { format?, packs? }。')
    else {
      if (raw.needs.format !== undefined && !isPosInt(raw.needs.format)) p.push('needs.format 要是正整數。')
      if (raw.needs.packs !== undefined && !(Array.isArray(raw.needs.packs) && raw.needs.packs.every(isPackId))) p.push('needs.packs 要是包 id 的陣列。')
    }
  }
  if (!isRecord(raw.content)) p.push('content 要是 { 種類: 筆的陣列 }。')
  else for (const [kind, list] of Object.entries(raw.content)) if (!Array.isArray(list)) p.push(`content.${kind} 要是一個陣列。`)
  if (raw.remove !== undefined) {
    if (!isRecord(raw.remove)) p.push('remove 要是 { 種類: id 的陣列 }。')
    else for (const [kind, list] of Object.entries(raw.remove)) if (!(Array.isArray(list) && list.every(isId))) p.push(`remove.${kind} 要是 id 的陣列。`)
  }
  return p
}

/** 是一個合格的世界包（manifest 沒有問題）。舊的 ContentPack 沒有 format，不算。 */
export function isWorldPack(raw: unknown): raw is WorldPack {
  return manifestProblems(raw).length === 0
}

/** 載入報告的一列要的：id、名字、版本、角色。舊的 ContentPack 名字是 id、版本沒寫是 1、角色是 rules。 */
export function packInfo(pack: ContentPack | WorldPack): { id: string; name: string; version: number; role: PackRole } {
  const w = pack as Partial<WorldPack>
  return { id: pack.id, name: typeof w.name === 'string' ? w.name : pack.id, version: isPosInt(pack.version) ? pack.version : 1, role: w.role ?? 'rules' }
}

/** 這個包要較新的遊戲版本（needs.format 比 CONTENT_FORMAT 新）的原因句。 */
export const NEEDS_NEWER = '這個世界包要較新的遊戲版本。'
/** needs.packs 沒滿足的原因句。 */
export const needsPacksMsg = (names: string[]): string => `這個世界包要先疊上：${names.join('、')}。`
/** 這一個包的每一筆都沒有套上（全部被剔除）。 */
export const NOTHING_APPLIED = '這個包的每一筆都沒有套上。'
/** 歸屬不了的問題（DATA 15.3 第 4 條）：整包剔除的原因。 */
export const breaksBuiltinMsg = (msg: string): string => `這個包讓內建的內容出錯：${msg}`

// ---- 逐筆剔除 ----

/** 被剔除的一個動作（載入報告的 excluded 一筆）。id 不合格或不是物件的那一筆，id 寫成「[第幾筆]」。 */
export interface ExcludedOp {
  pack: string
  kind: string
  id: string
  op: PackOp
  problems: string[]
}

/** 排除清單：逐筆的（鍵是 opKey）與整包的（包 id → 原因）。每一輪只會變多。 */
export interface PackExclusions {
  ops: Map<string, ExcludedOp>
  packs: Map<string, string[]>
}

export const emptyExclusions = (): PackExclusions => ({ ops: new Map(), packs: new Map() })
export const opKey = (pack: string, kind: string, id: string, op: PackOp): string => `${pack}\u0000${kind}\u0000${id}\u0000${op}`

/** 一筆 set 的鍵：合格的 id 用 id，不合格的用「[第幾筆]」（同一個包、同一種、同一個位置，每一輪都一樣）。 */
const entryKey = (e: unknown, i: number): string => (isRecord(e) && isId(e.id) ? e.id : `[${i}]`)

/** 一輪套用玩家的包的結果。 */
export interface PlayerApply {
  /** 每個這一輪有套的包套上了幾個動作（整包不套、needs 沒滿足的不在裡面） */
  applied: Map<string, number>
  /** 這一輪因為 needs.packs 沒滿足而整包沒套的包 → 原因 */
  skipped: Map<string, string[]>
  /** load 階段的問題（pack、op、kind、id 都有）：寫錯的那一筆這一輪就沒有套 */
  problems: ContentProblem[]
  /** 這一輪玩家的包寫了或拿掉的每一筆 [kind, id]（連鎖剔除找嫌疑用） */
  touched: Array<[string, string]>
  /** 這一輪實際套上的動作總數 */
  total: number
  /**
   * 只丟了那一欄的問題（內容種類的 fieldProblems，描述欄位；M7-context-core W10）：那一筆照套上了、拿掉了這幾欄。
   * 不進 problems（不歸屬、不剔除、不重來一輪），載入報告另外列（shell/packs.ts 的 PackReportRow.dropped）。
   */
  dropped: ContentProblem[]
}

/**
 * 照排除清單，把玩家的包一個一個套上（內建的包已經載入好）。builtin 是已經疊上的內建包 id（needs.packs 用）。
 * 每個包：先做 remove、再做 content 的 set（同一個包又拿掉又寫同一筆：寫的算數）。寫錯的那一筆不套、記一筆 load 的問題；
 * 拿不掉的（沒有這個種類、沒有這一筆）也是。一個包的動作全部都沒套上（而且有被剔除的）時，它不算疊上了：之後的包的 needs.packs 不認它。
 */
export function applyPlayerPacks(reg: ContentRegistry, packs: readonly WorldPack[], ex: PackExclusions, builtin: readonly string[]): PlayerApply {
  const out: PlayerApply = { applied: new Map(), skipped: new Map(), problems: [], touched: [], total: 0, dropped: [] }
  const loaded = new Set<string>()
  for (const id of builtin) {
    loaded.add(id)
    for (const alias of PACK_ALIASES[id] ?? []) loaded.add(alias)
  }
  const nameOf = (id: string): string => packs.find((p) => p.id === id)?.name ?? id
  for (const pack of packs) {
    if (ex.packs.has(pack.id)) continue
    const missing = (pack.needs?.packs ?? []).filter((id) => !loaded.has(id))
    if (missing.length > 0) {
      out.skipped.set(pack.id, [needsPacksMsg(missing.map(nameOf))])
      continue
    }
    let applied = 0
    let failed = 0
    const fail = (kind: string, id: string, op: PackOp, msg: string): void => {
      failed++
      out.problems.push({ stage: 'load', msg, kind, id, pack: pack.id, op })
    }
    for (const [kind, ids] of Object.entries(pack.remove ?? {})) {
      for (const id of ids) {
        if (ex.ops.has(opKey(pack.id, kind, id, 'remove'))) {
          failed++
          continue
        }
        if (!reg.hasKind(kind)) fail(kind, id, 'remove', `${kind}：沒有這個內容種類`)
        else if (!reg.removeEntry(kind, id, pack.id)) fail(kind, id, 'remove', `${kind}/${id}：沒有這一筆，拿不掉。`)
        else {
          applied++
          out.touched.push([kind, id])
        }
      }
    }
    for (const [kind, entries] of Object.entries(pack.content)) {
      // 每一筆的問題：有 id 的照 id、沒有的照訊息開頭的「種類[第幾筆]」對回那一筆
      const byKey = new Map<string, ContentProblem[]>()
      for (const p of reg.validateEntries(kind, entries, pack.id)) {
        const at = /^[^[：]*\[(\d+)\]/.exec(p.msg)
        const key = p.id ?? (at ? `[${at[1]}]` : '')
        byKey.set(key, [...(byKey.get(key) ?? []), p])
      }
      const kindLevel = byKey.get('') // 沒有這個種類、不是陣列：每一筆都算這個問題
      entries.forEach((e, i) => {
        const key = entryKey(e, i)
        if (ex.ops.has(opKey(pack.id, kind, key, 'set'))) {
          failed++
          return
        }
        const found = kindLevel ?? byKey.get(key) ?? []
        // 只有「只丟那一欄」的問題（W10）：這一筆照收、拿掉那幾欄，問題另外記；有任何一個整筆的問題就照舊整筆不套
        const whole = found.filter((p) => p.field === undefined)
        if (whole.length > 0) {
          failed++
          for (const p of found) out.problems.push({ stage: 'load', msg: p.msg, kind, id: key, pack: pack.id, op: 'set' })
          return
        }
        let entry = e
        if (found.length > 0) {
          const kept: Record<string, unknown> = {}
          const drop = new Set(found.map((p) => p.field))
          for (const [k2, v] of Object.entries(e)) if (!drop.has(k2)) kept[k2] = v
          entry = kept as typeof e
          for (const p of found) out.dropped.push({ stage: 'load', msg: p.msg, kind, id: key, pack: pack.id, op: 'set', field: p.field! })
        }
        reg.setEntry(kind, entry, pack.id)
        applied++
        out.touched.push([kind, key])
      })
    }
    out.applied.set(pack.id, applied)
    out.total += applied
    if (applied > 0 || failed === 0) loaded.add(pack.id)
  }
  return out
}

/** 這一輪的歸屬結果：要剔除的動作與要整包剔除的包（都是新的；已經在排除清單裡的不會再出現）。 */
export interface Attribution {
  ops: ExcludedOp[]
  packs: Array<{ pack: string; problems: string[] }>
}

/**
 * 把這一輪的問題歸到「某個包的某一個動作」上（DATA 15.3 第 2 條），照順序：
 * 0. load 階段的問題：套用時就知道是哪個包的哪個動作。
 * 1. 有 kind、id（規則表只寫 kind 的，那一種裡只有一筆是玩家的包寫的時就是那一筆），最後寫它的是玩家的包：剔除那個 set。
 * 2. refs 的問題、引用的那一筆被玩家的包拿掉了：剔除那個 remove。
 * 3. 有 kind、id，最後寫它的是內建包：它引用的東西（問題的 ref、種類的 refs、訊息裡提到的、這一輪玩家的包動過的 id）是玩家的包改的或拿掉的 → 剔除那個 set 或 remove（連鎖）。
 * 4. 都歸屬不了：剔除最後一個這一輪有套上東西的玩家的包整包。**只在這一輪沒有任何逐筆剔除時才做**（逐筆剔除之後歸屬不了的問題常常跟著消失；暫定）。
 * player 是玩家的包 id（照疊的順序），touched 是這一輪玩家的包動過的筆，applied 是這一輪每個包套上了幾個動作。
 */
export function attributeProblems(
  reg: ContentRegistry, problems: readonly ContentProblem[], player: readonly string[], touched: ReadonlyArray<[string, string]>, applied: ReadonlyMap<string, number>,
): Attribution {
  const isPlayer = (p: string | undefined): p is string => p !== undefined && player.includes(p)
  const ops = new Map<string, ExcludedOp>()
  const add = (pack: string, kind: string, id: string, op: PackOp, msg: string): void => {
    const key = opKey(pack, kind, id, op)
    const row = ops.get(key)
    if (!row) ops.set(key, { pack, kind, id, op, problems: [msg] })
    else if (!row.problems.includes(msg)) row.problems.push(msg)
  }
  const touchedIds = new Map<string, string[]>()
  for (const [kind, id] of touched) touchedIds.set(id, [...(touchedIds.get(id) ?? []), kind])
  const unattributed: string[] = []
  for (const p of problems) {
    if (p.stage === 'load' && isPlayer(p.pack) && p.kind !== undefined && p.id !== undefined && p.op) {
      add(p.pack, p.kind, p.id, p.op, p.msg)
      continue
    }
    const kind = p.kind
    const id = p.id ?? (kind !== undefined ? soleOfKind(reg, kind, isPlayer) : undefined)
    if (kind !== undefined && id !== undefined) {
      const origin = reg.originOf(kind, id)
      if (isPlayer(origin)) {
        add(origin, kind, id, 'set', p.msg)
        continue
      }
    }
    if (p.stage === 'refs' && p.ref) {
      const by = reg.removedBy(p.ref[0], p.ref[1])
      if (isPlayer(by)) {
        add(by, p.ref[0], p.ref[1], 'remove', p.msg)
        continue
      }
    }
    if (kind !== undefined && id !== undefined) {
      const suspects: Array<[string, string]> = [...(p.ref ? [p.ref] : []), ...reg.refsOf(kind, id)]
      // 訊息裡提到、這一輪被玩家的包動過的 id（功能的 ready 自己查引用、種類沒寫 refs 的：quest 的 npc、敵人……）。只認含底線的 id，避開 default 這類通用的字
      for (const word of p.msg.match(/[a-z0-9][a-z0-9_:-]*/g) ?? []) {
        if (word === id || !word.includes('_')) continue
        for (const k of touchedIds.get(word) ?? []) suspects.push([k, word])
      }
      let hit = false
      for (const [rk, rid] of suspects) {
        const origin = reg.originOf(rk, rid)
        const by = reg.removedBy(rk, rid)
        if (isPlayer(origin)) add(origin, rk, rid, 'set', p.msg)
        else if (isPlayer(by)) add(by, rk, rid, 'remove', p.msg)
        else continue
        hit = true
      }
      if (hit) continue
    }
    unattributed.push(p.msg)
  }
  const out: Attribution = { ops: [...ops.values()], packs: [] }
  if (out.ops.length === 0 && unattributed.length > 0) {
    const last = [...player].reverse().find((id) => (applied.get(id) ?? 0) > 0)
    if (last) out.packs.push({ pack: last, problems: unattributed.map(breaksBuiltinMsg) })
  }
  return out
}

/** 問題只寫了種類（規則表的寫法「evergleam_rule：…」）：那一種裡只有一筆是玩家的包寫的，就是那一筆。 */
function soleOfKind(reg: ContentRegistry, kind: string, isPlayer: (p: string | undefined) => boolean): string | undefined {
  if (!reg.hasKind(kind) || !reg.isOverridable(kind)) return undefined
  const mine = reg.list(kind).filter((e) => isPlayer(reg.originOf(kind, e.id)))
  return mine.length === 1 ? mine[0]!.id : undefined
}

/** 把一輪的歸屬併進排除清單；回傳有沒有新的東西（沒有就表示這一輪什麼都沒剔除）。 */
export function mergeExclusions(ex: PackExclusions, att: Attribution): boolean {
  let fresh = false
  for (const o of att.ops) {
    const key = opKey(o.pack, o.kind, o.id, o.op)
    if (ex.ops.has(key)) continue
    ex.ops.set(key, o)
    fresh = true
  }
  for (const w of att.packs) {
    if (ex.packs.has(w.pack)) continue
    ex.packs.set(w.pack, w.problems)
    fresh = true
  }
  return fresh
}

/** 玩家的包的動作數（content 的筆數加 remove 的 id 數）：逐筆剔除的輪數上限是全部玩家的包的動作數加包數。 */
export function packOpCount(pack: WorldPack): number {
  let n = 0
  for (const list of Object.values(pack.content)) n += list.length
  for (const list of Object.values(pack.remove ?? {})) n += list.length
  return n
}
