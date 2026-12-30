/**
 * 技能樹與橋的整理：把引擎的內容（路數、技能）與狀態整理成畫面要的樹、卡、列。純函式，只整理與排序。
 * 不判斷能不能學、能不能裝：這些一律由 store 問引擎（stores/engine.ts 的 skills），原因就是引擎回的那一句。
 * 這裡只有名字、顏色、說明文字的對照，以及「現在用掉的加上它的容量」的預覽（只做加法）。
 */
import { usesOf } from '@engine/src/features/abilities'
import type { AbilityEntry, AbilityState, AbilityUse, PathEntry } from '@engine/src/features/abilities'
import { CATEGORIES, CATEGORY_NAME } from '@engine/src/features/abilities'
import type { Category } from '@engine/src/features/abilities'

export { CATEGORIES, CATEGORY_NAME }
export type { Category }

/** 每一類容量的顏色（UI.md 8.3 節：現實淡紫、內海薄荷、社交金、媒體紫），都是設計代幣。 */
export const CAT_COLOR: Record<Category, string> = { meat: 'var(--ink-2)', net: 'var(--ram)', social: 'var(--ap)', media: 'var(--ep)' }

export const KIND_NAME: Record<string, string> = { active: '主動', passive: '被動', reaction: '反應', stance: '姿態', prep: '預備', daily: '日常' }
export const KIND_SHORT: Record<string, string> = { active: '動', passive: '被', reaction: '反', stance: '姿', prep: '備', daily: '常' }
export const DOMAIN_NAME: Record<string, string> = { strong: '強', strong_support: '強（輔助）', mid: '中', weak: '弱', none: '無' }
export const LAYER_NAME: Record<string, string> = { signature: '招牌', front: '前層', back: '後層' }
export const LANES = [
  { key: 'meat', domain: 'meat', label: '現實' },
  { key: 'net', domain: 'net', label: '內海' },
  { key: 'opinion', domain: 'opinion', label: '輿論' },
] as const
/**
 * 技能樹畫面讀的來源：遊戲中是主角（stores/engine.ts 的 skills），名冊上是那位夥伴（skills.sourceOf），建角時是第 8 步的草稿（forget 才有「退掉」）。
 * 能不能學、原因、每棵樹開到幾階都是引擎的答案；畫面只編排。
 */
export interface AbilitySource {
  paths: () => PathEntry[]
  abilities: () => AbilityEntry[]
  mine: () => AbilityState
  tierOf: (path: string) => number
  /** 這棵樹最多開到幾階（夥伴的職能有上限）；沒給是全部 */
  tierMax?: (path: string) => number
  /** 學這個技能要花幾點歷練點；沒給是技能寫的 */
  costOf?: (ab: AbilityEntry) => number
  treeXp: readonly number[]
  resonanceOn: (path: string, tier: number) => boolean
  lock: () => string | null
  learnBlock: (id: string) => string | null
  learn: (id: string) => string | null
  forget?: (id: string) => void
}
export const PENDING_LINE = '還沒有做成機制。'

// ---- 文字 ----

export interface TextSeg { text: string; bold: boolean }
/** 說明文字裡的 **粗體** 轉成片段（畫面用 <b> 畫出來，不印出星號）。 */
export function richText(text: string): TextSeg[] {
  const out: TextSeg[] = []
  const parts = text.split('**')
  parts.forEach((p, i) => {
    if (p !== '') out.push({ text: p, bold: i % 2 === 1 })
  })
  // 星號沒有成對時，最後一段不當粗體（把落單的星號整個丟掉）
  if (parts.length % 2 === 0 && out.length > 0) out[out.length - 1]!.bold = false
  return out
}

/** 一組消耗寫成一句：行動點、RAM（花掉全部）、現金、人情、次數、時段。 */
function useBits(u: AbilityUse): string[] {
  const bits: string[] = []
  if (u.ap !== undefined) bits.push(`${u.ap} 行動點`)
  if (u.ram !== undefined) bits.push(`${u.ram} RAM`)
  if (u.ram_all_min !== undefined) bits.push(`花掉全部 RAM（至少 ${u.ram_all_min} 點）`)
  if (u.cash !== undefined) bits.push(typeof u.cash === 'number' ? `現金 ${u.cash}` : '現金（照等級）')
  if (u.favor !== undefined) bits.push(`${FAVOR_NAME[u.favor] ?? u.favor}人情 1 個`)
  if (u.slot !== undefined) bits.push(`${u.slot} 個時段`)
  if (u.per_turn !== undefined) bits.push(`每回合 ${u.per_turn} 次`)
  if (u.per_fight !== undefined) bits.push(`每場 ${u.per_fight} 次`)
  if (u.per_commission !== undefined) bits.push(`每件委託 ${u.per_commission} 次`)
  // 冷卻數的是自己的回合（不是先攻條的一輪；M7-DD5 GDD5-6）
  if (u.cooldown !== undefined) bits.push(`冷卻 ${u.cooldown}（自己的回合）`)
  if (u.first_round) bits.push('只能在第一回合')
  if (u.not_first_round) bits.push('第一回合不能用')
  if (u.note) bits.push(u.note)
  return bits
}
const FAVOR_NAME: Record<string, string> = { small: '小', mid: '中', big: '大' }
const FIELD_NAME = { meat: '現實', net: '內海', opinion: '輿論' } as const

/**
 * 消耗寫成一句（照 `use`；怎麼分戰場由引擎的 usesOf 說）。直接寫一組的就是那一組；照戰場分的每個戰場各寫一段（「現實：…；內海：…」），
 * 只寫了現實的不標戰場。沒有寫消耗的寫「沒有消耗」。
 */
export function useLine(ab: AbilityEntry): string {
  const groups = usesOf(ab)
  const lines = groups.map((g) => ({ field: g.field, text: useBits(g.use).join('，') })).filter((g) => g.text)
  if (!lines.length) return '沒有消耗'
  if (lines.length === 1 && (lines[0]!.field === null || lines[0]!.field === 'meat')) return lines[0]!.text
  return lines.map((g) => (g.field ? `${FIELD_NAME[g.field]}：${g.text}` : g.text)).join('；')
}

/**
 * 被動技能的機體欄位（hull_hp、hull_turns；M7-drone-tree）寫成一句：機體掛上時的耐久與持續回合加減。數字照內容，不算；沒有這兩欄是空字串。
 */
export function hullLine(v: Record<string, unknown>): string {
  const sign = (n: number): string => (n > 0 ? `+${n}` : `−${Math.abs(n)}`)
  const bits: string[] = []
  if (typeof v.hull_hp === 'number' && v.hull_hp !== 0) bits.push(`機體耐久 ${sign(v.hull_hp)}`)
  if (typeof v.hull_turns === 'number' && v.hull_turns !== 0) bits.push(`持續 ${sign(v.hull_turns)} 回合`)
  return bits.join('／')
}

/**
 * 反應的觸發寫成一句（只有生命低於某個比例的兩種；M7-DD2、GDD5-4）：hp_below 寫「生命第一次低於 X% 時」，pct 沒寫是 50；
 * hp_half 是 hp_below 的簡寫（50）。別的觸發沒有這一句（回 null）。數字讀資料，不算。
 */
export function triggerLine(v: Record<string, unknown>): string | null {
  const t = v.trigger
  if (typeof t !== 'object' || t === null) return null
  const on = (t as { on?: unknown }).on
  if (on === 'hp_half') return '生命第一次低於 50% 時'
  if (on !== 'hp_below') return null
  const pct = (t as { pct?: unknown }).pct
  return `生命第一次低於 ${typeof pct === 'number' ? pct : 50}% 時`
}

/**
 * 「要帶著某類狀態才能用」的條件（needs.status_kind，字串或字串的陣列）寫成一句。受詞由引擎的 statusSelectorPhrase 組
 * （種類寫「任何一種控制類的狀態」，記號 tag:<字> 列出帶著它的狀態名），這裡不自己組；沒有這個條件、或沒給 phrase 是 null。
 */
export function statusNeedLine(v: Record<string, unknown>, phrase?: (sels: readonly string[]) => string): string | null {
  const needs = v.needs
  if (typeof needs !== 'object' || needs === null || !phrase) return null
  const k = (needs as { status_kind?: unknown }).status_kind
  const sels = (typeof k === 'string' ? [k] : Array.isArray(k) ? k : []).filter((x): x is string => typeof x === 'string')
  return sels.length ? `要帶著${phrase(sels)}才能用。` : null
}

export interface LaneView { key: string; label: string; level: string; dim: boolean; pending: boolean; line: string; /** 觸發與條件的句子（反應的觸發、要帶著某類狀態） */ conds: string[] }
/** 三個戰場各一列：值是 null 的變淡；標 pending 的寫「還沒有做成機制」，有說明就接在後面。 */
export function lanesOf(ab: AbilityEntry, path: PathEntry | undefined, phrase?: (sels: readonly string[]) => string): LaneView[] {
  // 準備類的效果寫在 prep，三個戰場都沒有自己的一欄：不列，免得每一列都寫「沒有效果」（hotfix 重驗）
  if (ab.prep && LANES.every((l) => ab[l.key] === null || ab[l.key] === undefined)) return []
  return LANES.map((l) => {
    const v = ab[l.key] as Record<string, unknown> | null
    const level = DOMAIN_NAME[path?.domains[l.domain] ?? 'none'] ?? '—'
    if (v === null || v === undefined) return { key: l.key, label: l.label, level, dim: true, pending: false, line: '沒有效果', conds: [] }
    const pending = v.pending === true
    const text = typeof v.text === 'string' ? v.text : ''
    const hull = ab.kind === 'passive' && !pending ? hullLine(v) : ''
    const conds = pending ? [] : [triggerLine(v), statusNeedLine(v, phrase)].filter((x): x is string => x !== null)
    return { key: l.key, label: l.label, level, dim: false, pending, conds, line: pending ? `${PENDING_LINE}${text ? ` ${text}` : ''}` : hull ? `${text}${text ? '　' : ''}${hull}` : text }
  })
}

// ---- 樹 ----

export interface CardView {
  id: string
  name: string
  kind: string
  kindShort: string
  cap: number
  xp: number
  tier: number
  layer: string
  state: 'learned' | 'can' | 'blocked' | 'locked'
  /** 引擎回的原因（學會了與可以學是 null） */
  why: string | null
  after: string | null
}
export interface TreeView {
  id: string
  name: string
  tree: string
  category: Category
  signature: string
  /** 這棵樹累計花的歷練點 */
  spent: number
  /** 引擎說這棵樹開到第幾階 */
  tier: number
  /** 離下一階還差多少（滿階是 null） */
  toNext: number | null
  /** 一點都沒花、也沒有會的：變淡 */
  dim: boolean
  abilities: AbilityEntry[]
}

/** 內容裡有的樹：沒有任何技能資料的路數不列。 */
export function listTrees(paths: readonly PathEntry[], abilities: readonly AbilityEntry[], mine: AbilityState, tierOf: (path: string) => number, treeXp: readonly number[], tierMax?: (path: string) => number): TreeView[] {
  return paths
    .map((p) => {
      const list = abilities.filter((a) => a.path === p.id)
      const spent = mine.spent[p.id] ?? 0
      const tier = tierOf(p.id)
      return { id: p.id, name: p.name, tree: p.tree, category: p.category, signature: p.signature, spent, tier, toNext: treeXp[tier] === undefined || tier >= (tierMax?.(p.id) ?? treeXp.length) ? null : treeXp[tier]! - spent, dim: spent === 0 && !list.some((a) => mine.learned.includes(a.id)), abilities: list }
    })
    .filter((t) => t.abilities.length > 0)
}

/** 技能卡的狀態：學會了、可以學、條件不夠（引擎的原因）、那一階還沒開。tier 與 open 都是引擎給的數字。 */
export function cardOf(ab: AbilityEntry, mine: AbilityState, openTier: number, why: string | null): CardView {
  const learned = mine.learned.includes(ab.id)
  const locked = !learned && ab.tier > openTier && why !== null
  const state: CardView['state'] = learned ? 'learned' : locked ? 'locked' : why === null ? 'can' : 'blocked'
  return { id: ab.id, name: ab.name, kind: KIND_NAME[ab.kind] ?? ab.kind, kindShort: KIND_SHORT[ab.kind] ?? '', cap: ab.cap, xp: ab.xp, tier: ab.tier, layer: ab.layer, state, why: learned ? null : why, after: ab.after ?? null }
}

export interface TreeGrid {
  columns: number
  signature: AbilityEntry | null
  /** 每一階：前層、後層各一列，每一列每一欄放幾張（同一格有分支時不只一張） */
  tiers: Array<{ tier: number; rows: Array<{ layer: 'front' | 'back'; cells: AbilityEntry[][] }> }>
}

/** 一棵樹的排版：招牌在最上面；三條線照 after 的鏈排（同一條鏈一欄）。 */
export function gridOf(tree: TreeView): TreeGrid {
  const byId = new Map(tree.abilities.map((a) => [a.id, a]))
  const sig = byId.get(tree.signature) ?? null
  const column = new Map<string, number>()
  let next = 0
  const colOf = (a: AbilityEntry): number => {
    const got = column.get(a.id)
    if (got !== undefined) return got
    const parent = a.after ? byId.get(a.after) : undefined
    const c = parent && parent.id !== tree.signature ? colOf(parent) : next++
    column.set(a.id, c)
    return c
  }
  const rest = tree.abilities.filter((a) => a.id !== tree.signature)
  for (const a of rest) colOf(a)
  const columns = Math.max(next, 1)
  const tiers = [1, 2, 3, 4, 5].map((tier) => ({
    tier,
    rows: (['front', 'back'] as const).map((layer) => {
      const cells: AbilityEntry[][] = Array.from({ length: columns }, () => [])
      for (const a of rest) if (a.tier === tier && a.layer === layer) cells[column.get(a.id)!]!.push(a)
      return { layer, cells }
    }),
  }))
  return { columns, signature: sig, tiers }
}

// ---- 橋 ----

export interface BridgeRow {
  id: string
  name: string
  path: string
  treeName: string
  tier: number
  signature: boolean
  kind: string
  category: Category
  cap: number
  text: string
}

/** 橋的清單：只列學會的技能（照內容的順序）。 */
export function bridgeRows(paths: readonly PathEntry[], abilities: readonly AbilityEntry[], mine: AbilityState): BridgeRow[] {
  return abilities
    .filter((a) => mine.learned.includes(a.id))
    .map((a) => {
      const p = paths.find((x) => x.id === a.path)
      return { id: a.id, name: a.name, path: a.path, treeName: p?.name ?? a.path, tier: a.tier, signature: a.layer === 'signature', kind: KIND_NAME[a.kind] ?? a.kind, category: a.category, cap: a.cap, text: a.text }
    })
}

/** 篩選：全部、某一棵樹、只看裝著的（照暫存的清單）。 */
export function filterRows(rows: readonly BridgeRow[], filter: string, draft: readonly string[]): BridgeRow[] {
  if (filter === 'all') return [...rows]
  if (filter === 'on') return rows.filter((r) => draft.includes(r.id))
  return rows.filter((r) => r.path === filter)
}

/** 暫存清單勾選／取消勾選一個（回傳新的清單）。 */
export function toggleDraft(draft: readonly string[], id: string): string[] {
  return draft.includes(id) ? draft.filter((x) => x !== id) : [...draft, id]
}
export const sameList = (a: readonly string[], b: readonly string[]): boolean => a.length === b.length && [...a].sort().join('\n') === [...b].sort().join('\n')

/** 暫存清單用掉的容量：每一類把裝著的技能的容量加起來（只做加法）。 */
export function draftUse(rows: readonly BridgeRow[], draft: readonly string[]): Record<Category, number> {
  const out: Record<Category, number> = { meat: 0, net: 0, social: 0, media: 0 }
  for (const r of rows) if (draft.includes(r.id)) out[r.category] += r.cap
  return out
}

/** 游標指著還沒裝的技能：那一類現在用掉的加上它的容量。已經勾著的沒有預覽。 */
export function previewOf(row: BridgeRow | null, draft: readonly string[], used: Record<Category, number>): { category: Category; after: number } | null {
  if (!row || draft.includes(row.id)) return null
  return { category: row.category, after: used[row.category] + row.cap }
}

export interface CapCell { on: boolean; preview: boolean; over: boolean }
/** 一條容量條的格子：一格一點；實色是用掉的、空心是預覽、超出橋容量的格子加紅框（超出的格數照 max 顯示，不是規則）。 */
export function capCells(max: number, used: number, after: number | null): CapCell[] {
  const total = Math.max(max, used, after ?? 0)
  return Array.from({ length: total }, (_, i) => {
    const on = i < used
    const pv = !on && after !== null && i < after
    return { on, preview: pv, over: i >= max && (on || pv) }
  })
}

// ---- 已學會總表（0lj-B） ----

/** 總表的類型順序（照引擎的 KINDS；名字用 KIND_NAME） */
export const LEARNED_KIND_ORDER = ['active', 'passive', 'reaction', 'stance', 'prep', 'daily'] as const

export interface LearnedRow { id: string; name: string; path: string; treeName: string; kind: string; kindName: string; cap: number; /** 一行效果：內容的說明文字拿掉粗體記號、只取第一行 */ line: string }
export interface LearnedGroup { kind: string; kindName: string; rows: LearnedRow[] }

/** 說明文字的第一行，粗體記號拿掉（不自己寫新說明）。 */
export function effectLine(text: string): string {
  return richText(text.split('\n')[0] ?? '').map((s) => s.text).join('').trim()
}

/**
 * 已學會的技能照類型分組（含開局選的；學會的清單就是引擎的 mine.learned）。沒有技能的類型不列；內容裡沒有的類型接在最後。
 * 只整理與排序，不判斷規則。
 */
export function learnedGroups(paths: readonly PathEntry[], abilities: readonly AbilityEntry[], mine: AbilityState): LearnedGroup[] {
  const rows = abilities.filter((a) => mine.learned.includes(a.id)).map((a): LearnedRow => ({ id: a.id, name: a.name, path: a.path, treeName: paths.find((p) => p.id === a.path)?.name ?? a.path, kind: a.kind, kindName: KIND_NAME[a.kind] ?? a.kind, cap: a.cap, line: effectLine(a.text) }))
  const kinds = [...LEARNED_KIND_ORDER.filter((k) => rows.some((r) => r.kind === k)), ...new Set(rows.map((r) => r.kind).filter((k) => !(LEARNED_KIND_ORDER as readonly string[]).includes(k)))]
  return kinds.map((k) => ({ kind: k, kindName: KIND_NAME[k] ?? k, rows: rows.filter((r) => r.kind === k) }))
}
