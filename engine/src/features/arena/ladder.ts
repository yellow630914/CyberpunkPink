// L6 功能 arena 的排名賽（設施種類的 arena.ladder；工單 0cs-5；SITES 13.4 節：排名賽的獎金照名次）。
// 名次：照這座擂台的勝場數（只算贏的，輸了不扣）對 ranks（由高到低）；每個週一 06:00（time.passed）有名次、獎金大於 0、這一週還沒領的，給獎金（現金）。
// 一次時間跳過很多週時，每個週一各結一次（最多 MAX_CATCH_UP 週）；同一週只給一次（paid_week 記著）。最近的報告是回到快照的（rewind）時不結。

import type { Change, ContentEntry, GameState, GameTime, Kernel, ReportDraft, TimelineBeat } from '../../core'
import { clone, formatAmount, toMinutes, weekNumberOf, weeklyCrossings } from '../../core'
import type { ArenaFacility, ArenaLadder, LadderRec } from './model'
import { EXT, FACILITY_TYPE_KIND, arenaValue, facilityFieldProblems, isText, prizeOf, rankOf, readArena } from './model'

export const PRIZE_ACTION = 'arena.prize'
/** 一次最多補結幾週 */
export const MAX_CATCH_UP = 8

type FacilityTypeEntry = ContentEntry & { name?: unknown; arena?: unknown }

/** 設施種類的排名賽設定（格式不對、沒有設施種類、沒寫都是 null）。 */
export function ladderOf(k: Kernel, type: string | undefined): { ladder: ArenaLadder; name: string } | null {
  if (!type || !k.content.hasKind(FACILITY_TYPE_KIND)) return null
  const t = k.content.get<FacilityTypeEntry>(FACILITY_TYPE_KIND, type)
  if (!t || t.arena === undefined || facilityFieldProblems(t.arena).length > 0) return null
  const a = t.arena as ArenaFacility
  return a.ladder ? { ladder: a.ladder, name: isText(t.name) ? t.name : type } : null
}

/** 打完一場之後的排名紀錄（贏了勝場 +1，輸了只是第一次有紀錄）；沒有排名賽是 null。 */
export function ladderAfter(k: Kernel, state: GameState, type: string | undefined, won: boolean): LadderRec | null {
  const cfg = ladderOf(k, type)
  if (!cfg || !type) return null
  const prev = readArena(state).ladder?.[type]
  const wins = (prev?.wins ?? 0) + (won ? 1 : 0)
  return { wins, rank: rankOf(cfg.ladder, wins), paid_week: prev?.paid_week ?? 0 }
}

/** 一個週一的結算：回報告草稿（沒有人要領是 null）；state 要是上一週都套完之後的狀態。 */
function settleWeek(k: Kernel, state: GameState, at: number): ReportDraft | null {
  const rec = readArena(state)
  if (!rec.ladder) return null
  const week = weekNumberOf(at, k.timeRules)
  const ladder: Record<string, LadderRec> = { ...rec.ladder }
  const beats: TimelineBeat[] = []
  const lines: string[] = []
  let total = 0
  for (const type of Object.keys(ladder).sort()) {
    const mine = ladder[type]!
    const cfg = ladderOf(k, type)
    if (!cfg || mine.paid_week === week) continue
    const rank = rankOf(cfg.ladder, mine.wins)
    const prize = prizeOf(cfg.ladder, rank)
    if (prize <= 0) continue
    ladder[type] = { ...mine, rank, paid_week: week }
    total += prize
    const row = cfg.ladder.ranks[rank - 1]
    const line = `${cfg.name}的排名賽這一週你是第 ${rank} 名${row ? `（${row.name}）` : ''}，領到獎金 ${formatAmount(prize)}。`
    lines.push(line)
    beats.push({ layer: 'meat', ...(state.pc ? { actor: state.pc } : {}), text: line, tag: PRIZE_ACTION, data: { facility: type, rank, prize, week } })
  }
  if (total <= 0) return null
  const changes: Change[] = [{ op: 'cash', delta: total }, { op: 'ext', key: EXT, value: arenaValue({ ...rec, ladder }) }]
  const summary = `排名賽的每週獎金：${formatAmount(total)}。`
  return {
    kind: 'downtime', action: PRIZE_ACTION, location: clone(state.location), ...(state.pc ? { actor: state.pc } : {}), party: [], timeline: beats, changes,
    outcome: { result: 'prize', summary }, narration: { results: lines },
  }
}

/** time.passed：from 到 to 跨過的每一個週一各結一次（每週一份報告）。 */
export function weeklyDrafts(k: Kernel, state: GameState, from: GameTime, to: GameTime): ReportDraft[] {
  if (!readArena(state).ladder) return []
  const last = state.reports[state.reports.length - 1]
  if (!last || last.rewind) return []
  const marks = weeklyCrossings(from, to, k.timeRules).map(toMinutes)
  if (marks.length === 0) return []
  const out: ReportDraft[] = []
  let sim = state
  marks.slice(-MAX_CATCH_UP).forEach((m, i, all) => {
    const draft = settleWeek(k, sim, m)
    if (!draft) return
    out.push(draft)
    if (i < all.length - 1) {
      sim = clone(sim)
      k.changes.applyAll(sim, draft.changes)
    }
  })
  return out
}
