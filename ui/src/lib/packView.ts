import type { LoadReport, PackReportRow, SaveCompare } from '@engine/src'

/**
 * 載入報告與世界包清單的整理（UI 15.3）。只把引擎給的欄位換成畫面的字與排序；哪一筆被剔除、為什麼、存檔對不對得上，全是引擎的（loadReport）。
 * 原因句（`problems[]`）原樣顯示，不改寫。
 */
export const STATUS_TEXT: Record<PackReportRow['status'], string> = { ok: '正常', partial: '部分套用', rejected: '整包沒套用' }

/** 這份報告裡被剔除的動作總數（每一包的 excluded 加起來；整包沒套用的不算在裡面） */
export const excludedTotal = (r: LoadReport): number => r.packs.reduce((n, p) => n + p.excluded.length, 0)

/** 玩家的包的列（報告裡內建的在前，這裡拿掉） */
export const playerRows = (r: LoadReport): PackReportRow[] => r.packs.filter(p => p.role === 'player')

/** 開局或換包之後有沒有事要讓玩家看：有被剔除的、整包沒套用的、內容的警告 */
export const needsLook = (r: LoadReport): boolean => r.packs.some(p => p.status !== 'ok') || r.warnings.length > 0

/** 讀檔之後「存檔用過的包和現在對不上」的提醒句（UI 15.3 開局之後的第二條）；nameOf 查得到名字就用名字，查不到用 id */
export function saveNotes(save: SaveCompare | undefined, nameOf: (id: string) => string = id => id): string[] {
  if (!save) return []
  return [
    ...save.missing.map(m => `這份存檔用過的世界包現在沒有：${nameOf(m.id)} v${m.version}`),
    ...save.changed.map(c => `版本變了：${nameOf(c.id)} v${c.from} → v${c.to}`),
  ]
}

/** 一筆被剔除的動作的標題 */
/** 這份報告裡只丟了某一欄的筆數（描述欄位的格式或硬上限；那一筆照套上） */
export const droppedTotal = (r: LoadReport): number => r.packs.reduce((n, p) => n + (p.dropped?.length ?? 0), 0)

export const excludedTitle = (e: { kind: string; id: string; op: string }): string => `${e.kind}/${e.id}（${e.op}）`

/** 清單順序：往上或往下挪一格（到頭就原樣）；回傳新陣列 */
export function moveId(ids: readonly string[], id: string, d: -1 | 1): string[] {
  const i = ids.indexOf(id)
  const j = i + d
  if (i < 0 || j < 0 || j >= ids.length) return [...ids]
  const out = [...ids]
  ;[out[i], out[j]] = [out[j]!, out[i]!]
  return out
}
