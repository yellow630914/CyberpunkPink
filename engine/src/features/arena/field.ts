// L6 功能 arena 的場地（內容種類 arena_field；工單 0cs-5；CYBERSPACE 3.3 節「固定的幾張場地」）。
// 一張場地是一場比賽的場地配置：掩體、場地效果、網內的節點與軟掩體，帶進開戰的設定（BattleSetup）。
// 報名時從候選裡抽一張：候選是 mode 對得上擂台、facilities 沒寫或含這種擂台、grades 沒寫或含這一場的等級、題材沒被關掉；
// 擂台寫了 arena.fields 就只在那幾張裡挑。抽法照權重，用「種子＋設施種類＋日子＋第幾場（wins + losses）」的固定亂數（不動 state.rng）；沒有候選就是空場。

import type { BattleSetup, ContentEntry, GameState, Kernel } from '../../core'
import { clone, deriveRng, isRecord, isSafeInt, tagsAllowed } from '../../core'
import type { ArenaFacility } from './model'
import { ARENA_MODE_KINDS, isText, readArena } from './model'

export const FIELD_KIND = 'arena_field'

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const isTextList = (v: unknown): v is string[] => Array.isArray(v) && v.every(isText)
const isGrade = (g: unknown): g is number => isSafeInt(g) && g >= 1 && g <= 5

/** 競技場的場地（內容種類 arena_field）。 */
export interface ArenaFieldEntry extends ContentEntry {
  name: string
  /** 一兩句，報名時顯示 */
  text: string
  /** meat（現實）或 net（網內）：和擂台的 mode 一樣才抽得到 */
  mode: 'meat' | 'net'
  /** 具名配置或 { ally, foe }（照 BattleSetup.cover） */
  cover?: BattleSetup['cover']
  /** 場地效果（照 BattleSetup.field；safe 由擂台自己加） */
  field?: Record<string, boolean | number | string>
  /** 網內的節點（照 BattleSetup.nodes） */
  nodes?: NonNullable<BattleSetup['nodes']>
  /** 打不破的遮蔽（照 BattleSetup.soft） */
  soft?: NonNullable<BattleSetup['soft']>
  /** 哪幾種擂台（設施種類）用這張；沒寫是所有同 mode 的擂台 */
  facilities?: string[]
  /** 哪幾個等級的場次抽得到 */
  grades?: number[]
  /** 抽的權重（大於 0，預設 1） */
  weight?: number
  tags?: string[]
}

const COVER_NAMES: readonly string[] = ['dense', 'medium', 'sparse', 'one_sided']

const coverProblems = (c: unknown): string[] => {
  if (typeof c === 'string') return COVER_NAMES.includes(c) ? [] : [`cover 的名字只能是 ${COVER_NAMES.join('、')}`]
  if (!isRecord(c)) return ['cover 要是配置的名字，或 { ally: 數字陣列, foe: 數字陣列 }']
  const row = (v: unknown): boolean => Array.isArray(v) && v.every((x) => isSafeInt(x) && x >= 0 && x <= 2)
  return row(c.ally) && row(c.foe) ? [] : ['cover 的 ally、foe 要是 0～2 的整數陣列']
}

/** arena_field 的格式（validate；引用的設施種類在 ready 時只警告）。 */
export function fieldProblems(e: Record<string, unknown>): string[] {
  const p: string[] = []
  if (!isText(e.name)) p.push('name 要是一段文字（場地的名字）')
  if (!isText(e.text)) p.push('text 要是一段文字（報名時顯示的一兩句）')
  if (!(typeof e.mode === 'string' && ARENA_MODE_KINDS.includes(e.mode))) p.push(`mode 要是 meat 或 net（現在是 ${String(e.mode)}）`)
  if (e.cover !== undefined) p.push(...coverProblems(e.cover))
  if (e.field !== undefined && !(isRecord(e.field) && Object.values(e.field).every((v) => ['boolean', 'number', 'string'].includes(typeof v)))) p.push('field 要是 { 名字: 布林、數字或字串 }')
  if (e.nodes !== undefined && !(Array.isArray(e.nodes) && e.nodes.every((n) => isRecord(n) && isText(n.kind) && (n.name === undefined || isText(n.name))))) p.push('nodes 要是 [{ kind, name? }]')
  if (e.soft !== undefined && !(Array.isArray(e.soft) && e.soft.every((s) => isRecord(s) && (s.side === 'ally' || s.side === 'foe') && isSafeInt(s.slot) && isText(s.kind) && (s.rounds === undefined || isSafeInt(s.rounds))))) p.push('soft 要是 [{ side: ally 或 foe, slot, kind, rounds? }]')
  if (e.facilities !== undefined && !(isTextList(e.facilities) && e.facilities.length > 0)) p.push('facilities 要是設施種類 id 的陣列（至少一個）')
  if (e.grades !== undefined && !(Array.isArray(e.grades) && e.grades.length > 0 && e.grades.every(isGrade))) p.push('grades 要是 1～5 的整數陣列（至少一個）')
  if (e.weight !== undefined && !(isNum(e.weight) && e.weight > 0)) p.push('weight 要是大於 0 的數字')
  if (e.tags !== undefined && !isTextList(e.tags)) p.push('tags 要是題材標籤 id 的陣列')
  return p
}

/**
 * 這一場抽到的場地：候選照 id 排序、照權重抽；沒有這個種類、沒有候選就是 null（空場，和沒有場地的時候一樣）。純函式：同一個種子、設施、日子、第幾場抽到同一張。
 */
export function fieldFor(k: Kernel, state: GameState, type: string, facility: ArenaFacility, grade: number): ArenaFieldEntry | null {
  if (!k.content.hasKind(FIELD_KIND)) return null
  const mode = facility.mode ?? 'meat'
  const pool = k.content.list<ArenaFieldEntry>(FIELD_KIND)
    .filter((f) => fieldProblems(f as unknown as Record<string, unknown>).length === 0)
    .filter((f) => f.mode === mode)
    .filter((f) => facility.fields === undefined || facility.fields.includes(f.id))
    .filter((f) => f.facilities === undefined || f.facilities.includes(type))
    .filter((f) => f.grades === undefined || f.grades.includes(grade))
    .filter((f) => tagsAllowed(state.rules, f.tags))
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
  if (pool.length === 0) return null
  const rec = readArena(state)
  const rng = deriveRng({ seed: state.rng.seed, cursor: 0 }, `arena/field/${type}/${rec.wins + rec.losses}`, state.time.day)
  const total = pool.reduce((sum, f) => sum + (f.weight ?? 1), 0)
  let roll = rng.next() * total
  for (const f of pool) {
    roll -= f.weight ?? 1
    if (roll < 0) return clone(f)
  }
  return clone(pool[pool.length - 1]!)
}

/** 擂台寫的 fields 要都找得到（ready 時查）：回傳問題。 */
export function missingFields(k: Kernel, type: string, fields: readonly string[]): string[] {
  const have = new Set(k.content.hasKind(FIELD_KIND) ? k.content.list<ArenaFieldEntry>(FIELD_KIND).map((f) => f.id) : [])
  return fields.filter((id) => !have.has(id)).map((id) => `facility_type/${type}：arena.fields 的 ${id} 不是場地（arena_field）`)
}
