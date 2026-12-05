import type { PreviewRow } from '@engine/src'

/**
 * 預覽的分段（M7-context-ui；PROMPTS 2.2）：把引擎排好的列照 `PreviewRow.layer` 分成三段，只整理顯示——
 * 每局（system、成人的 system、輸出格式與尾巴）、場景、每次（其餘）。順序照列原本的順序，相鄰同一段的列放在一起。
 */
export type LayerSection = 'game' | 'scene' | 'request'

export const SECTION_TITLE: Record<LayerSection, string> = { game: '每局（system）', scene: '場景', request: '每次' }

export const sectionOf = (layer: PreviewRow['layer']): LayerSection => (layer === 'scene' ? 'scene' : layer === 'request' ? 'request' : 'game')

export interface SectionView { section: LayerSection; title: string; rows: PreviewRow[] }

export function layerSections(rows: readonly PreviewRow[]): SectionView[] {
  const out: SectionView[] = []
  for (const r of rows) {
    const s = sectionOf(r.layer)
    const last = out.at(-1)
    if (last && last.section === s) last.rows.push(r)
    else out.push({ section: s, title: SECTION_TITLE[s], rows: [r] })
  }
  return out
}

/** 斷點的線上的字：「① 斷點」「② 斷點」「場景斷點」；沒有斷點是 null。 */
export const breakMark = (r: Pick<PreviewRow, 'cache' | 'cacheLabel' | 'cacheNo'>): string | null => (r.cache ? `${r.cacheLabel ?? r.cacheNo ?? ''}${(r.cacheLabel ?? '').length <= 1 ? ' ' : ''}斷點` : null)

/** 場景層的塊標「留著的」或「這一次新加的」。 */
export const sceneMark = (r: Pick<PreviewRow, 'scene'>): string | null => (r.scene === 'kept' ? '留著的' : r.scene === 'new' ? '這一次新加的' : null)

export const REBUILT_NOTE = '這一次會重排（換了場景、或超過上限）'
