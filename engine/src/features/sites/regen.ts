// L6 功能 sites：任務區域整張重新生成（M7-world-gaps；SITES 第 11 節、DISTRICTS 1.3「只有骨場是隨機生成的」；refresh.mode: regen）。
// 用核心的生成器（generateSheet）照每一層的 spec 挖出新的版面，再把遭遇、陷阱、藏貨的鍵照亂數從區的資料裡挑。純函式：亂數由呼叫的人給（同一個 rand 生出來一樣）。
//
// 地圖本身（special_map，kind area）當「樣板」：層數、每一層的 id、名字、大小、暗不暗、視野都照它，版面、標記、連接格換成生成的。
// 所以載入檢查、任務點的 floor 對層的寫法都不變；生成的圖保證：第 1 層恰好一個入口 E、其餘層沒有 E、每層至少一個安全點 R、
// 樓梯 < 與 > 成對（links）、M／P／L 的 kind 都是區資料裡的鍵、通過 sheetProblems。
//
// 暫定（工單 M7-world-gaps）：預設 carve [25, 40]、R [1,1]、M [1,3]、P [0,1]、L [1,2]（SITES 沒寫數字）；一層放不下時換下一次亂數重生，仍失敗（極少）退回樣板的版面（重擺 M、L）。

import type { CellKind, GenSpec, MarkerDef, SheetDef, SpecialMapEntry } from '../../core'
import { clone, generateSheet, markersInLayout } from '../../core'
import type { AreaEntity } from './areas'
import { refreshMap } from './refresh'

type Marks = 'M' | 'P' | 'L' | 'R'
const DEFAULT_CARVE: [number, number] = [25, 40]
const DEFAULT_COUNTS: Record<Marks, [number, number]> = { R: [1, 1], M: [1, 3], P: [0, 1], L: [1, 2] }
const KIND_OF: Record<Marks, CellKind> = { M: 'lurk', P: 'snare', L: 'cache', R: 'rest_spot' }
const NAME_OF: Record<Marks, string> = { M: '遭遇', P: '陷阱', L: '藏貨', R: '安全點' }
/** 生成器的出口要是標記（樓梯不是標記）：先放一格 X，生成之後換成往下的樓梯 '>' */
const EXIT_NAME = '往下的樓梯'
const TABLE_OF = { M: 'encounters', P: 'traps', L: 'caches' } as const

/** 這一個區有幾把鍵可以給這種記號（R 不需要鍵）。 */
const keysOf = (area: Pick<AreaEntity, 'encounters' | 'traps' | 'caches'>, mark: Marks): string[] => (mark === 'R' ? [] : Object.keys(area[TABLE_OF[mark]] ?? {}))

/** 第 index 層（共 count 層）的生成 spec：沒有對應的鍵的記號不放。 */
export function genSpecOf(area: Pick<AreaEntity, 'encounters' | 'traps' | 'caches' | 'gen'>, sheet: Pick<SheetDef, 'id' | 'name' | 'size' | 'sight'>, index: number, count: number): GenSpec {
  const counts = { ...DEFAULT_COUNTS, ...(area.gen?.counts ?? {}) }
  const place = (mark: Marks, where: 'any' | 'dead_end' | 'far_half', extra: { trap?: boolean } = {}) => {
    const range = mark === 'R' || keysOf(area, mark).length > 0 ? counts[mark] : ([0, 0] as [number, number])
    return { kind: KIND_OF[mark], count: range, where, name: NAME_OF[mark], ...extra }
  }
  return {
    id: sheet.id, name: sheet.name, size: [sheet.size[0], sheet.size[1]], carve: area.gen?.carve ?? DEFAULT_CARVE,
    ...(index < count - 1 ? { exit: { kind: 'extract' as CellKind, name: EXIT_NAME } } : {}),
    places: [place('R', 'any'), place('L', 'dead_end'), place('M', 'far_half'), place('P', 'any', { trap: true })],
    ...(sheet.sight !== undefined ? { sight: sheet.sight } : {}),
  }
}

/** 一層：生成、把入口換成上樓的樓梯（第 2 層起）、重編標記、給 M／P／L 挑 kind、接上連接格。 */
function regenSheet(area: AreaEntity, tpl: SheetDef, index: number, ids: string[], rand: () => number): SheetDef {
  const res = generateSheet(genSpecOf(area, tpl, index, ids.length), rand)
  const grid = res.sheet.layout.map((row) => [...row])
  const names = new Map<string, string>((res.sheet.cells ?? []).map((m) => [`${m.at[0]},${m.at[1]}`, m.name]))
  for (const m of res.sheet.cells ?? []) {
    if (m.mark === 'X') grid[m.at[1]]![m.at[0]] = '>'
    else if (m.mark === 'E' && index > 0) grid[m.at[1]]![m.at[0]] = '<'
  }
  const find = (ch: string): Array<[number, number]> => grid.flatMap((row, y) => row.flatMap((c, x) => (c === ch ? [[x, y] as [number, number]] : [])))
  const base = { id: tpl.id, name: tpl.name, size: [tpl.size[0], tpl.size[1]] as [number, number], layout: grid.map((r) => r.join('')), ...(tpl.dark ? { dark: true } : {}), ...(tpl.sight !== undefined ? { sight: tpl.sight } : {}) } as SheetDef
  const cells: MarkerDef[] = markersInLayout(base).filter((m) => m.mark !== '!').map((m) => {
    const name = names.get(`${m.at[0]},${m.at[1]}`) ?? (m.mark === 'E' ? `${area.name}入口` : m.mark)
    const group = TABLE_OF[m.mark as 'M']
    if (!group) return { id: m.id, at: m.at, mark: m.mark, name }
    const keys = keysOf(area, m.mark as Marks)
    return { id: m.id, at: m.at, mark: m.mark, name, kind: keys[Math.min(keys.length - 1, Math.floor(rand() * keys.length))]! }
  })
  const links: NonNullable<SheetDef['links']> = [
    ...(index > 0 ? [{ at: find('<'), to: ids[index - 1]! }] : []),
    ...(index < ids.length - 1 ? [{ at: find('>'), to: ids[index + 1]! }] : []),
  ]
  return { ...base, cells, ...(links.length ? { links } : {}) }
}

/**
 * 整張重新生成：樣板 map 的每一層換成生成的版面。rand 是 [0, 1) 的亂數；同一個 rand 生出來一樣。不改傳進來的東西。
 * 某一層生不出來（極少）就整份退回樣板的版面（遭遇與藏貨照 keepAway 重擺）。
 */
export function regenMap(area: AreaEntity, map: SpecialMapEntry, rand: () => number, keepAway: number): SpecialMapEntry {
  const ids = map.sheets.map((s) => s.id)
  try {
    return { ...clone(map), sheets: map.sheets.map((tpl, i) => regenSheet(area, tpl, i, ids, rand)) }
  } catch {
    return refreshMap(map, rand, keepAway)
  }
}
