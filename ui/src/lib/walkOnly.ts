import type { Report } from '@engine/src'

/** 走一格會動到的東西：看過的格子、站的位置、時間、走了幾步、腳下的店。走路時碰到別的（警戒、旗標、錢、人……）就不只是走路 */
const WALK_OPS: ReadonlySet<string> = new Set(['map.sheet', 'map.at', 'time', 'world.steps', 'location'])

/**
 * 這一次提交只是走路嗎（v0.1.5 Q6）：每一份都是走路（grid.move）、只動上面那幾樣，沒有開出別的事、沒有等著寫的字。
 * 進出店、換街區、碰上事件都另有自己的報告，不算只走路。說不準的（沒有報告）也不算。
 */
export const walkOnly = (reports: readonly Report[]): boolean => reports.length > 0 && reports.every((r) => (
  r.action === 'grid.move' && r.changes.every((c) => WALK_OPS.has(c.op))
  && !r.launch?.length && !r.rewind && !r.texts?.length && !r.forms?.length && !r.narration?.text))
