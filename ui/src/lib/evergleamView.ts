import type { GridUse, GridView } from '@engine/src'
import type { EvergleamView } from '@engine/src/features/evergleam'
import type { HereOption } from './here'

/**
 * 永晝園的檢視整理（M6-ui-evergleam）：把引擎的 evergleamView 與格子上的項目排成畫面要的樣子。
 * 只做排版與排序：層、園區、給與取的句子、帳、出口鈴、沉溺、能不能做與灰掉的原因全是引擎給的；這裡沒有沉溺與帳的算式。
 */

export const EVERGLEAM_LAYERS = 4

export interface EvergleamHead {
  /** 「第 2／4 層」 */
  layer: string
  name: string
  /** 這一層的給與取（引擎的一句）；前庭與原點是它們自己的一句 */
  line: string | null
  bell: boolean
  /** 層主那一位的傾向標籤（進了園區那一層才有） */
  boss: string | null
  /** 還沒結清的帳：交出哪一件的名字 */
  toll: string[]
  origin: boolean
}

export function evergleamHead(v: EvergleamView): EvergleamHead | null {
  if (!v.active || v.layer === null) return null
  return {
    layer: `第 ${v.layer}／${EVERGLEAM_LAYERS} 層`, name: v.layerName ?? '', line: v.line, bell: v.bell, boss: v.boss_tag, toll: v.toll.map((t) => t.name), origin: v.layer === EVERGLEAM_LAYERS,
  }
}

/** 帳還沒結清時「往下一層」灰掉的原因（引擎在往下的那一刻擋下並丟的就是這一句；view 沒有欄位給它，這裡照抄，已回報） */
export const TOLL_BLOCK = '這一層的帳還沒結清：每一筆都要交出那一件，或用沉溺抵，才能往下一層。'

/** 網內的選項裡「往下一層」：這一層還有帳就灰掉（有沒有帳是引擎的 view.toll；其他原因照 netrun 給的） */
export function withTollGate(opts: HereOption[], v: Pick<EvergleamView, 'toll'>): HereOption[] {
  if (!v.toll.length) return opts
  return opts.map((o) => (o.id === 'descend' && !o.reason ? { ...o, reason: TOLL_BLOCK } : o))
}

/** 永晝園在格子上列的事（evergleam. 開頭：進園、留一會兒、結帳、敲出口鈴）；順序與灰掉的原因是引擎的 */
export function evergleamUses(grid: Pick<GridView, 'here'> | null): GridUse[] {
  return (grid?.here.uses ?? []).filter((u) => u.id.startsWith('evergleam.'))
}

/** 留一會兒的代價句：數字是引擎規則表的 stay（沉溺加幾） */
export function stayCost(rule: { sink: number }): string {
  return `每個人生命全滿、散掉一個負面狀況，代價是沉溺 +${rule.sink}（每一層一次）`
}

export function evergleamOptions(uses: GridUse[], rule: { sink: number }, run: (id: string) => void): HereOption[] {
  return uses.map((u) => ({ id: u.id, name: u.name, reason: u.block, run: () => run(u.id), ...(u.id === 'evergleam.stay' ? { sub: stayCost(rule) } : {}) }))
}

/** 這一趟收尾那一份報告的句子（evergleam.end、evergleam.close）：最後一份報告是它才有 */
export function endLineOf(reports: ReadonlyArray<{ action?: string; outcome: { summary?: string } }>): string | null {
  const last = [...reports].reverse().find((r) => (r.action ?? '').startsWith('evergleam.'))
  return last && (last.action === 'evergleam.end' || last.action === 'evergleam.close') ? (last.outcome.summary ?? null) : null
}
