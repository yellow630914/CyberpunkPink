import type { WorldView } from '@engine/src/features/world'
import type { QuestLogEntry, QuestLogGroup, QuestMarker } from '@engine/src/features/quest'

/**
 * 任務線的畫面整理（M6-ui-quest）：把引擎的 questMarkers、questLog 交出來的東西排成畫面要的樣子。
 * 只做對位與分組：標記的狀態、順序（開啟點在前、回報點在後、再照 since 新的在上）、期限緊不緊（urgent）、能不能做都是引擎給的，這裡不自己算。
 */

/** 這一塊街區的任務標記（store 問引擎的結果）：block 是不指定設施的、byFacility 是指定在某個設施標記上的（鍵是設施的標記 id）、boards 是牆報板設施的標記 */
export interface QuestMarkerSet { block: QuestMarker[]; byFacility: Record<string, QuestMarker[]>; boards: string[] }

/** 同一格上的任務標記：一個圖示加數字角標；items 照引擎的順序 */
export interface MarkerGroup {
  x: number
  y: number
  /** 圖示：這一格有開啟點就是 start，其餘 report */
  icon: 'start' | 'report'
  urgent: boolean
  count: number
  items: QuestMarker[]
}

export interface MarkerLayout {
  /** 鍵是 "x,y" */
  cells: Record<string, MarkerGroup>
  /** 沒有格子可標的（人、整個街區、流竄 AI 的門、其他地點）：畫在地圖上方的一條 */
  unplaced: QuestMarker[]
}

const rank = (m: QuestMarker): number => (m.role === 'start' ? 0 : 1)

/** 把標記放到格子上：指定設施的放在那個設施的格子、牆報貼文放在牆報板的格子（沒有牆報板就退到上方一條）。 */
export function markerLayout(set: QuestMarkerSet, world: Pick<WorldView, 'facilities'>): MarkerLayout {
  const at = (marker: string): [number, number] | null => world.facilities.find(f => f.marker === marker)?.at ?? null
  const buckets = new Map<string, QuestMarker[]>()
  const unplaced: QuestMarker[] = []
  const put = (cell: [number, number], list: QuestMarker[]): void => {
    const key = `${cell[0]},${cell[1]}`
    buckets.set(key, [...(buckets.get(key) ?? []), ...list])
  }
  for (const [marker, list] of Object.entries(set.byFacility)) {
    const cell = at(marker)
    if (cell) put(cell, list)
    else unplaced.push(...list)
  }
  for (const m of set.block) {
    const board = m.where.kind === 'board' ? set.boards.map(at).find(c => c !== null) ?? null : null
    if (board) put(board, [m])
    else unplaced.push(m)
  }
  const cells: Record<string, MarkerGroup> = {}
  for (const [key, list] of buckets) {
    const [x, y] = key.split(',').map(Number) as [number, number]
    // 同一格合併了不同來源的清單：開啟點在前（穩定排序，同類保持引擎給的順序）
    const items = [...list].sort((a, b) => rank(a) - rank(b))
    cells[key] = { x, y, icon: items.some(m => m.role === 'start') ? 'start' : 'report', urgent: items.some(m => m.status === 'urgent'), count: items.length, items }
  }
  return { cells, unplaced: [...unplaced].sort((a, b) => rank(a) - rank(b)) }
}

/** 一個標記的一行字：「開頭：標題」「回報：標題」 */
export const markerText = (m: QuestMarker): string => `${m.role === 'start' ? '開頭' : '回報'}：${m.title}`

// ---- 日誌 ----

export type JournalSection = 'active' | 'done' | 'closed'
export const SECTION_NAME: Record<JournalSection, string> = { active: '進行中', done: '已完成', closed: '已停住' }

/** 一條線的日誌分三段（引擎已經把進行中的排在前）：每段照原順序 */
export function journalSections(group: QuestLogGroup): Array<{ section: JournalSection; name: string; quests: QuestLogEntry[] }> {
  return (['active', 'done', 'closed'] as const)
    .map(section => ({ section, name: SECTION_NAME[section], quests: group.quests.filter(q => q.status === section) }))
    .filter(s => s.quests.length > 0)
}

/** 日誌一條線的「看過了嗎」簽名：進度有變就和上次看過的不同（引擎沒有把日誌條目標成看過的入口，紅點的消去在畫面端記） */
export function journalSignature(q: QuestLogEntry): string {
  return [q.status, q.open.map(n => n.node).join(','), q.done.length, q.missed.length].join('|')
}
