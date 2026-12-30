import type { CondKind, CondRow, CondShape, FormField, KindInfo } from '@engine/src'
import { condKinds, conditionKinds, paramIndex, readConds } from '@engine/src'
import { PARAM_TABLE_LIST } from './paramTables'
import { rangeText, recOf, summaryOf, type NameOf } from './formShow'

/** 條件的種類（v0.1.9 E2c）：登錄表在遊戲裡，介面拿參數表的清單（和登錄表一對一，引擎的測試守著）包成登錄表的樣子交給引擎排。整份只算一次 */
let infos: KindInfo[] | null = null
const allInfos = (): KindInfo[] => (infos ??= conditionKinds({ conditions: { list: () => PARAM_TABLE_LIST.filter((t) => t.of === 'condition').map((t) => ({ kind: t.kind, owner: '' })) } }, paramIndex(PARAM_TABLE_LIST)))
const byForm = new Map<CondShape, CondKind[]>()
export function kindsFor(form: CondShape): CondKind[] {
  let list = byForm.get(form)
  if (!list) byForm.set(form, (list = condKinds(form, allInfos())))
  return list
}
/** 這條任務自己的旗標叫什麼（「做完『去看看』」；引擎的 stepFlagNames） */
type FlagNames = ReadonlyArray<{ id: string; name: string }>
/** 旗標那幾種：全部認得就直接寫那幾句，不寫種類 */
function flagsText(row: CondRow, names: FlagNames): string | null {
  if (!row.keyed || !Array.isArray(row.value) || row.value.length === 0 || !['flags', 'flags_any', 'flags_none'].includes(row.kind)) return null
  const said = row.value.map((v) => names.find((n) => n.id === v)?.name)
  return said.every((x) => x !== undefined) ? said.map((x) => (row.kind === 'flags_none' ? `還沒${x}` : x)).join(row.kind === 'flags_any' ? ' 或 ' : '、') : null
}
/** 收起來的一條寫什麼：種類，加上填了的（「親密度 阿蓮 20 以上」「不是：在家裡」） */
export function condText(form: CondShape, row: CondRow, nameOf: NameOf, names: FlagNames = []): string {
  const steps = flagsText(row, names)
  if (steps !== null) return steps
  const not = row.not ? '不成立：' : ''
  const k = kindsFor(form).find((x) => x.kind === row.kind)
  if (!row.keyed && (row.kind === 'all' || row.kind === 'any')) return `${not}（${condsText('group', row.value, nameOf, names)}）`
  if (!k) return `${not}${row.kind || '認不得的條件'}`
  if (k.list) return condsText('list', row.value, nameOf, names)
  if (typeof row.value === 'boolean') return `${not}${k.label}`
  return `${not}${[k.label, k.field ? summaryOf(k.field, row.value, nameOf) : fieldsText(k.fields ?? [], recOf(row.value), nameOf)].filter(Boolean).join(' ')}`
}
function fieldsText(fields: readonly FormField[], v: Record<string, unknown>, nameOf: NameOf): string {
  const parts = fields.filter((f) => v[f.key] !== undefined && !['text', 'min', 'max'].includes(f.key))
    .map((f) => (typeof v[f.key] === 'boolean' ? (v[f.key] ? f.label : `不${f.label}`) : summaryOf(f, v[f.key], nameOf)))
  return [...parts, rangeText(fields.filter((f) => f.key !== 'eq'), v, nameOf)].filter(Boolean).join(' ')
}
/** 一整格收著時的一行；讀不懂是空的 */
export function condsText(form: CondShape, value: unknown, nameOf: NameOf, names: FlagNames = []): string {
  const list = readConds(form, value)
  if (!list) return ''
  const MAX = 4
  const parts = list.rows.slice(0, MAX).map((r) => condText(form, r, nameOf, names))
  return parts.join(list.join === 'any' ? ' 或 ' : '、') + (list.rows.length > MAX ? `…共 ${list.rows.length} 條` : '')
}
