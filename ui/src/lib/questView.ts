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
  /** 放不上這張圖的（引擎沒給 at：人、整個街區；或 at 在別張圖、別層）：畫在地圖上方的一條 */
  unplaced: QuestMarker[]
}

const rank = (m: QuestMarker): number => (m.role === 'start' ? 0 : 1)

/** 同一個任務點的標記是同一個：身分是 開頭／回報、線、點（問街區與問設施各回一次時只留一次） */
const sameMarker = (a: QuestMarker, b: QuestMarker): boolean => a === b || (a.role === b.role && a.quest === b.quest && (a.node ?? '') === (b.node ?? ''))

/** store 問出來的一組標記攤成一串（同一個任務點只留一次：照 role、quest、node 去重，先到的留下，順序照引擎） */
export function markersOf(set: QuestMarkerSet): QuestMarker[] {
  const out: QuestMarker[] = []
  for (const m of [...set.block, ...Object.values(set.byFacility).flat()]) if (!out.some(o => sameMarker(o, m))) out.push(m)
  return out
}

/**
 * 把標記放到這張圖的格子上：位置是引擎給的 QuestMarker.at（地圖、層、格子），這裡只照 at 對位，不自己找設施、牆報板、第一個 E。
 * 開啟點或回報點在人身上（where.kind 是 npc）：那個人在引擎給的 people（gridView().people，看得到的人）裡，就放在他的格子（任務圖示蓋過人的圖示，
 * 人退到格子說明與「附近的人」）；找不到（不在這張圖、看不到）照舊：有 at 放 at，沒有的列在 unplaced。
 * 沒有 at、或 at 在別張圖別層的列在 unplaced。同一格：開啟點在前（穩定排序，同類保持引擎給的順序）。街區、要地、區域、固定子網共用。
 */
export function markerLayout(markers: QuestMarker[], here: { map: string; sheet: string } | null, people: ReadonlyArray<{ id: string; at: readonly [number, number] }> = []): MarkerLayout {
  const buckets = new Map<string, QuestMarker[]>()
  const unplaced: QuestMarker[] = []
  for (const m of markers) {
    let cell: { x: number; y: number } | null = null
    if (here) {
      const person = m.where.kind === 'npc' ? people.find(p => p.id === m.where.id) : undefined
      if (person) cell = { x: person.at[0], y: person.at[1] }
      else if (m.at && m.at.map === here.map && m.at.sheet === here.sheet) cell = { x: m.at.x, y: m.at.y }
    }
    if (!cell) { unplaced.push(m); continue }
    const key = `${cell.x},${cell.y}`
    buckets.set(key, [...(buckets.get(key) ?? []), m])
  }
  const cells: Record<string, MarkerGroup> = {}
  for (const [key, list] of buckets) {
    const [x, y] = key.split(',').map(Number) as [number, number]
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
