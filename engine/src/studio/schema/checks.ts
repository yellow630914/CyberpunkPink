// studio：檢定那一格的模型（v0.1.9 E2a；工單 dev/work/v019-plan.md「減量方案」2）：基本功、屬性、難度三格。
// 兩種寫法（欄位表的 x-cpp.check）：tuple 是事件與戰敗事件的 `[基本功, 屬性, 難度]`、`[基本功, 難度]`；object 是任務、打工的 `{ skill, attr, dc, … }`。
// 介面拿 FormField.check 畫三格，讀寫用 readCheck、writeCheck；讀不懂的寫法回 null，留給 JSON 格。純函式。

import { ATTR_IDS, DC_TIERS, isRecord } from '../../core'
import type { FormField } from './form'
import type { CheckForm, FieldNode } from './types'

/** 難度階梯的名字（CORE_RULES 第 3 節）。 */
const DC_NAMES: Readonly<Record<keyof typeof DC_TIERS, string>> = { easy: '容易', normal: '普通', hard: '困難', extreme: '極難', legendary: '傳說', mythic: '超凡' }
const ATTR_LABELS: Readonly<Record<string, string>> = { body: '體格', reflex: '反應', tech: '技術', intellect: '智識', resolve: '意志', charm: '魅力' }

/** tuple 寫法的三格（object 寫法用它自己的欄位）。 */
export const TUPLE_CHECK_NODE: FieldNode = {
  type: 'object',
  properties: {
    skill: { type: 'string', pattern: '\\S', 'x-cpp': { label: '基本功', ref: 'skill' } },
    attr: { type: 'string', enum: [...ATTR_IDS], 'x-cpp': { label: '屬性', labels: { ...ATTR_LABELS }, help: '沒選就用這項基本功自己的屬性。' } },
    dc: { type: ['string', 'integer'], minimum: 1, maximum: 40, 'x-cpp': { label: '難度' } },
  },
  required: ['skill', 'dc'],
}

export interface DcOption {
  /** 寫進內容的值：收名字的寫 `normal`，只收數字的寫 13 */
  value: string | number
  label: string
  dc: number
}

export interface CheckModel {
  form: CheckForm
  /** 基本功、屬性、難度三格，照這個順序（難度另外看 dcs：選單之外也可以直接填數字） */
  fields: [skill: FormField, attr: FormField, dc: FormField]
  dcs: DcOption[]
}

/** 三格的值；沒寫的不在裡面。 */
export interface CheckValue {
  skill?: string
  attr?: string
  dc?: string | number
}

/** 難度的選單；named 是這一格收不收階梯的名字。 */
export function dcOptions(named: boolean): DcOption[] {
  return (Object.keys(DC_TIERS) as Array<keyof typeof DC_TIERS>).map((id) => ({ value: named ? id : DC_TIERS[id], label: DC_NAMES[id], dc: DC_TIERS[id] }))
}

const isDc = (v: unknown): v is string | number => typeof v === 'number' || (typeof v === 'string' && v in DC_TIERS)

/** 讀成三格；沒寫是空的 `{}`；讀不懂（長度、型別不對）是 null，介面留 JSON 格。 */
export function readCheck(form: CheckForm, value: unknown): CheckValue | null {
  if (value === undefined) return {}
  if (form === 'tuple') {
    if (!Array.isArray(value) || (value.length !== 2 && value.length !== 3)) return null
    const [skill, attr] = value.length === 3 ? [value[0], value[1]] : [value[0], undefined]
    const dc: unknown = value[value.length - 1]
    if (typeof skill !== 'string' || (attr !== undefined && typeof attr !== 'string') || !isDc(dc)) return null
    return { skill, ...(attr !== undefined ? { attr } : {}), dc }
  }
  if (!isRecord(value)) return null
  const { skill, attr, dc } = value
  if ((skill !== undefined && typeof skill !== 'string') || (attr !== undefined && typeof attr !== 'string') || (dc !== undefined && !isDc(dc))) return null
  return { ...(skill !== undefined ? { skill } : {}), ...(attr !== undefined ? { attr } : {}), ...(dc !== undefined ? { dc } : {}) }
}

/**
 * 三格寫回內容。基本功與屬性都沒選就是不擲（undefined）；難度沒選寫「普通」。object 寫法其餘的欄位（有條件的 DC、走第三種結果）照留。
 * named 是難度收不收階梯的名字（CheckModel.dcs 的第一筆是字串就是收）。
 */
export function writeCheck(model: Pick<CheckModel, 'form' | 'dcs'>, next: CheckValue, prev?: unknown): unknown {
  const skill = next.skill === '' ? undefined : next.skill
  const attr = next.attr === '' ? undefined : next.attr
  if (skill === undefined && attr === undefined) return undefined
  const dc = next.dc === undefined || next.dc === '' ? model.dcs.find((d) => d.dc === DC_TIERS.normal)!.value : next.dc
  if (model.form === 'tuple') return attr === undefined ? [skill, dc] : [skill ?? '', attr, dc]
  const out: Record<string, unknown> = { ...(isRecord(prev) ? prev : {}), dc }
  if (skill === undefined) delete out.skill
  else out.skill = skill
  if (attr === undefined) delete out.attr
  else out.attr = attr
  return out
}
