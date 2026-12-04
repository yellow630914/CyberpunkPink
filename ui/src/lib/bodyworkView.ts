import { BODY_FIELD_IDS, ORGAN_IDS, isBodyField, isOrgan } from '@engine/src'
import type { BodyField, OrganId } from '@engine/src'

/**
 * 身體療程與手術的畫面整理（純函式，不寫規則）：深連結的參數轉成選擇、器官的名字、手術種類的名字。
 * 價錢、天數、原因句、性別都是引擎的（features/bodywork），這裡不算。
 */

/** `bust_size:爆,hip_shape:心形` → 預選的療程格子（認不得的欄位略過）；值對不對由引擎的報價說 */
export function parseCells(raw: string | undefined): Partial<Record<BodyField, string>> {
  const out: Partial<Record<BodyField, string>> = {}
  for (const part of (raw ?? '').split(',')) {
    const [f, v] = part.split(':')
    if (f && v && isBodyField(f)) out[f] = v
  }
  return out
}

/** `penis,vulva` → 預選的器官（排成引擎的順序，陰莖在前）；沒給是 null */
export function parseOrgans(raw: string | undefined): OrganId[] | null {
  if (raw === undefined || raw === '') return null
  const got = raw.split(',').filter(isOrgan)
  return ORGAN_IDS.filter((o) => got.includes(o))
}

/** `vulva:小:花瓣狀` → 新裝器官的大小與類型（可以寫好幾組，用 `;` 分開） */
export function parsePrivate(raw: string | undefined): Partial<Record<OrganId, { size: string; shape: string }>> {
  const out: Partial<Record<OrganId, { size: string; shape: string }>> = {}
  for (const part of (raw ?? '').split(';')) {
    const [o, size, shape] = part.split(':')
    if (o && isOrgan(o) && size && shape) out[o] = { size, shape }
  }
  return out
}

/** 現在的器官（組合）的說法 */
export function organsName(organs: readonly OrganId[]): string {
  const p = organs.includes('penis')
  const v = organs.includes('vulva')
  return p && v ? '兩者都有' : p ? '陰莖' : '陰部'
}

/** 器官組合的鍵（給 data 屬性用） */
export const organsKey = (organs: readonly OrganId[]): string => ORGAN_IDS.filter((o) => organs.includes(o)).join('+')

export const SURGERY_KIND_NAME = { add: '加裝', remove: '拆除', swap: '換' } as const

/** 十四欄的順序（引擎的） */
export const FIELD_ORDER: readonly BodyField[] = BODY_FIELD_IDS
