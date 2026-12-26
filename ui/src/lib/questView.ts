import type { QuestLogEntry, QuestLogGroup, QuestMarker } from '@engine/src/features/quest'

/**
 * 任務線的畫面整理（M6-ui-quest）：把引擎的 questMarkers、questLog 交出來的東西排成畫面要的樣子。
 * 只做對位與分組：標記的狀態、順序（開啟點在前、回報點在後、再照 since 新的在上）、期限緊不緊（urgent）、能不能做都是引擎給的，這裡不自己算。
 */

/** 這一塊街區的任務標記（store 只問引擎一次、不帶設施；設施上的點也在 block 裡，位置是它的 at）：boards 是牆報板設施的標記 */
export interface QuestMarkerSet { block: QuestMarker[]; boards: string[] }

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

/** store 問出來的一組標記攤成一串（引擎只問一次，順序照引擎） */
export const markersOf = (set: QuestMarkerSet): QuestMarker[] => [...set.block]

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

/**
 * 還沒看過的格子上的任務標記（使用者 2026-12-23：沒去過的地方，任務目的地可以在地圖上顯示）：只給進行中任務的目的地，
 * 還沒接的開頭照舊要走到看得見才標；那一格是什麼（設施、人）不說。沒有目的地是 null。
 */
export function foggedGoal(g: MarkerGroup): { kind: 'void'; quest: { icon: 'report'; count: number; urgent: boolean }; title: string } | null {
  const items = g.items.filter(m => m.role === 'report')
  if (items.length === 0) return null
  return { kind: 'void', quest: { icon: 'report', count: items.length, urgent: items.some(m => m.status === 'urgent') }, title: [...items.map(m => markerText(m)), '（還沒看過的地方）'].join('\n') }
}

/** 一個標記的一行字：「開頭：標題」「接著：標題」（任務開頭以外的每一步，0lb） */
/** 標題的整理（拿掉 id 括號、巢狀引號，0ao）由呼叫的元件傳 displayName 的 tidyTitle 進來：這個 lib 只有型別匯入 */
/**
 * 點一個任務標記（不在這一格、也不在對話裡開）時說的那一句（0ll-C；r45：「在小麥。（平常：……）」讀不通）：
 * 地點是人（where.kind 'npc'）時寫「找<名字>」，不寫「在<名字>」；沒有名字（空地點）就只說提示，沒有提示也沒有名字就說「還沒有固定的地方」。
 * hint 由呼叫的人轉成顯示用的字（hintShown）。
 */
export function markerToast(m: Pick<QuestMarker, 'role' | 'where'>, hint: (h: string) => string = (h) => h): string {
  const name = (m.where.name ?? '').replace(/^跟著 /, '').trim()
  const tail = m.where.hint ? hint(m.where.hint) : ''
  const start = m.role === 'start'
  if (name === '') return tail !== '' ? `${start ? '可以開始：' : ''}${tail}。` : '這一步還沒有固定的地方。'
  if (m.where.kind === 'board') return `到${name}的牆報板，按「看牆報」就能接。`
  const head = m.where.kind === 'npc' ? (start ? `找${name}可以開始。` : `找${name}。`) : (start ? `在${name}可以開始。` : `在${name}。`)
  return `${head}${tail !== '' ? `（${tail}）` : ''}`
}

export const markerText = (m: QuestMarker, tidy: (t: string) => string = (t) => t): string => `${m.role === 'start' ? '開頭' : '接著'}：${tidy(m.title)}`

// ---- 日誌 ----

export type JournalSection = 'active' | 'done' | 'closed'
export const SECTION_NAME: Record<JournalSection, string> = { active: '進行中', done: '已完成', closed: '已停住' }

/** 一條線的日誌分三段（引擎已經把進行中的排在前）：每段照原順序 */
export function journalSections(group: QuestLogGroup): Array<{ section: JournalSection; name: string; quests: QuestLogEntry[] }> {
  return (['active', 'done', 'closed'] as const)
    .map(section => ({ section, name: SECTION_NAME[section], quests: group.quests.filter(q => q.status === section) }))
    .filter(s => s.quests.length > 0)
}
