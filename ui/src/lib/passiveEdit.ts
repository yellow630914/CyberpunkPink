import type { FormField } from '@engine/src'
import { ATTR_IDS, MOD_KINDS, PASSIVE_KEYS, PASSIVE_LAYERS, PASSIVE_TRACKS, STAT_NAMES, modName } from '@engine/src'
import { FIELD_TABLES } from '@engine/data/schemas'

/**
 * 被動效果（特質、義體、藥……的 effects）的表單整理（M7-perk-stats；dev/adr/0041；core/rules/passive.ts）。
 * 一筆剛好是七種的其中一種（attr、stat、check、mod、unit_tag、battle_status、affinity；後兩種是 0km-W1 G10），數字寫 amount 或 per（依軌道值），可再帶 if 與 label。
 * 這裡只做「換一種」「換寫法」「拆字串」這些表單的整理；格式對不對、種類有沒有、數字能不能是 0 都是引擎的檢查（perkProblems／passiveProblems）。
 */
export type PassiveKind = (typeof PASSIVE_KEYS)[number]
export type Row = Record<string, unknown>

export const PASSIVE_KIND_NAME: Record<PassiveKind, string> = { attr: '屬性加減', stat: '衍生數值加減', check: '檢定修正', mod: '戰鬥修正', unit_tag: '戰鬥單位標籤', battle_status: '開打時掛的戰鬥狀態', affinity: '親和' }
/** 親和的四類（引擎的 AFFINITY_KEYS）。 */
export const AFFINITY_NAME: Record<string, string> = { meat: '現實', net: '內海', social: '社交', media: '媒體' }
export const LAYER_NAME: Record<string, string> = { meat: '只在現實', net: '只在內海' }
export const TRACK_NAME: Record<string, string> = { hp: '生命', load: '感載', sink: '沉溺', afterglow: '餘韻' }
export const ATTRS: readonly string[] = ATTR_IDS
export const MODS: readonly string[] = MOD_KINDS
/** 選單：代號與名字（v0.1.9 E2d；名字是引擎的表，情境標籤用特質欄位表的那一份） */
const named = (ids: readonly string[], name: (id: string) => string) => ids.map((id) => ({ id, name: name(id) }))
const ATTR_LABELS = FIELD_TABLES.district!.properties!.mods!.properties!.checks!.items!.properties!.attrs!.items!['x-cpp']!.labels!
export const ATTR_OPTS = named(ATTR_IDS, (a) => ATTR_LABELS[a] ?? a)
export const MOD_OPTS = named(MOD_KINDS, modName)
export const STAT_OPTS = Object.entries(STAT_NAMES).map(([id, name]) => ({ id, name }))
const listOf = (label: string, more: Partial<FormField>): FormField => {
  const node = { type: 'array', items: { type: 'string' } } as FormField['node']
  const base = { path: label, required: false, readonly: false, order: 0 }
  return { ...base, key: label, label, widget: 'tags', node, item: { ...base, key: '[]', label, widget: 'text', node: node.items!, ...more } }
}
export const SKILL_FIELD = listOf('基本功', { ref: ['skill'] })
export const ATTR_FIELD = listOf('屬性', { extra: ATTR_OPTS.map((o) => ({ value: o.id, label: o.name })) })
export const TAG_FIELD = listOf('情境標籤', { extra: Object.entries(FIELD_TABLES.perk!.properties!.checks!.properties!.tags!.items!['x-cpp']!.extra ?? {}).map(([value, label]) => ({ value, label })) })
export const LAYERS: readonly string[] = PASSIVE_LAYERS
export const TRACKS: readonly string[] = PASSIVE_TRACKS

/** 這一筆是哪一種（照引擎的五個鍵；認不得回 null，介面原樣留著）。 */
export function kindOfPassive(r: Row): PassiveKind | null {
  return PASSIVE_KEYS.find((k) => Object.hasOwn(r, k)) ?? null
}

/** 換一種：留下 if、label、數字，其餘的鍵換成新種類的空白值。 */
export function withKind(r: Row, to: PassiveKind): Row {
  const keep: Row = {}
  for (const k of ['if', 'label']) if (r[k] !== undefined) keep[k] = r[k]
  if (to === 'unit_tag') return { unit_tag: '', ...keep }
  if (to === 'battle_status') return { battle_status: '', ...keep }
  const num: Row = r.per !== undefined ? { per: r.per } : { amount: typeof r.amount === 'number' ? r.amount : 1 }
  switch (to) {
    case 'attr': return { attr: ATTR_IDS[0] ?? '', ...num, ...keep }
    case 'stat': return { stat: '', ...num, ...keep }
    case 'check': return { check: { tags: [] }, ...num, ...keep }
    case 'mod': return { mod: 'hit', ...num, ...keep }
    case 'affinity': return { affinity: 'social', ...num, ...keep }
  }
}

/** 空白的一筆（預設是戰鬥修正：命中 +1）。 */
export const blankPassive = (): Row => ({ mod: 'hit', amount: 1 })

/** 數字的寫法：寫 per 的是依軌道值，其餘是固定的 amount。 */
export const amountModeOf = (r: Row): 'amount' | 'per' => (r.per !== undefined ? 'per' : 'amount')

/** 換數字的寫法（amount ↔ per）。 */
export function withAmountMode(r: Row, to: 'amount' | 'per'): Row {
  const { amount, per, ...rest } = r
  void amount; void per
  return to === 'per' ? { ...rest, per: { track: TRACKS[0] ?? 'load', every: 10, amount: 1 } } : { ...rest, amount: 1 }
}

/** 逗號、頓號或換行分開的字串拆成清單（空的拿掉）。 */
export const splitList = (raw: string): string[] => raw.split(/[,，、\n]/).map((x) => x.trim()).filter(Boolean)
export const joinList = (v: unknown): string => (Array.isArray(v) ? v.map(String).join('、') : '')

/** 改一個鍵：值是 undefined、空字串、空陣列就拿掉。 */
export function patchRow(r: Row, key: string, v: unknown): Row {
  const o: Row = { ...r }
  if (v === undefined || v === '' || (Array.isArray(v) && v.length === 0)) delete o[key]
  else o[key] = v
  return o
}

/** 這一格是不是「被動效果」清單（欄位表的 label；義體、特質、零件、怪癖、狀態的 effects 都是）。欄位表沒有專用的 widget 時靠這個認。 */
export const isPassiveField = (f: Pick<FormField, 'key' | 'widget' | 'label'>, depth: number): boolean => depth === 1 && f.key === 'effects' && (f.widget === 'json' || f.widget === 'list') && f.label === '被動效果'
/** 特質的「取得時的效果」（grant）。 */
export const isGrantField = (f: Pick<FormField, 'key' | 'widget'>, kind: string, depth: number): boolean => depth === 1 && kind === 'perk' && f.key === 'grant' && (f.widget === 'json' || f.widget === 'list')
