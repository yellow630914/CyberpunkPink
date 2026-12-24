import type { ConditionViewRow } from '@engine/src/features/condition'
import { leftText } from './contractView'

/**
 * 身上的暫時狀態那一列（UI-BATTLE-TOKEN-2；引擎的 conditionView）：純整理，不寫規則。
 * 名字、說明、「這一次的時間怎麼寫」、剩幾分鐘、只對誰（vs）全是引擎給的；這裡只排字。
 */
export interface ConditionRow {
  id: string
  name: string
  text: string
  /** 時間：還有多久；沒有 until 的寫引擎的 ends（「到下次長休」） */
  when: string
  /** 只對這個人的檢定（角色 id）；對誰都有效是 null */
  vs: string | null
  /** 「只對某某」：沒有 vs 是 null */
  vsText: string | null
  used: boolean
}

/** 引擎檢定修正裡重傷那一項的名字（character/stats 的 addCheckModifier） */
export const WOUND_LABEL = '重傷'
/** 重傷那一列：value 是引擎的檢定修正（−2）；沒有重傷是 null */
export function woundRow(value: number | null): ConditionRow | null {
  return value === null ? null : { id: 'wounded', name: WOUND_LABEL, text: `檢定 −${Math.abs(value)}。`, when: '生命回到一半以上為止', vs: null, vsText: null, used: false }
}

export function conditionRows(list: readonly ConditionViewRow[], nameOf: (id: string) => string): ConditionRow[] {
  return list.map((r) => ({
    id: r.id, name: r.name, text: r.text,
    when: r.left !== undefined ? `還有 ${leftText(r.left)}` : r.ends,
    vs: r.vs ?? null, vsText: r.vs !== undefined ? `只對${nameOf(r.vs)}` : null,
    used: r.used,
  }))
}
