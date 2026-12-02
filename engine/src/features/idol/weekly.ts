// L6 功能 idol 的每週（MEDIA 9.2「太久沒露面」、9.3；dev/adr/0020 V42、V43；dev/work/M5-idol.md「要做的」1、4）。
// 週一 06:00（time.passed，順序 11：帳單 10 之後）：
//   這個偶像這一週沒有露過面（沒開過公演、節目或直播：shown 沒記）而且人氣不是 0：人氣 −1（weekly.unseen；不低於 0）。
//   每個人這一週動用親衛隊的次數、公演爆多的次數、露面的記號歸零（做過頭的累計不歸零）。
// 自己出一份報告 idol.weekly（kind downtime）；沒有人要扣、也沒有東西要歸零就不出報告。
// 一次時間跳過很多週時，每個週一各結一次（最多 MAX_CATCH_UP 週）：第一週用記著的露面，其餘各週都是「沒露面」（和 social 一樣）。
// 不是偶像的人（路數沒有偶像）人氣不會自己掉。

import type { Change, GameState, GameTime, Kernel, ReportDraft, TimelineBeat } from '../../core'
import { clone, toMinutes, weeklyCrossings } from '../../core'
import { POPULARITY, WEEKLY_ACTION, actorName, idolRules, isIdol, popularityOf, readIdol, shownThisWeek } from './model'

/** 一次最多補結幾週。 */
export const MAX_CATCH_UP = 8

/** 一個週一的結算：回報告草稿（沒有事可做是 null）；state 要是上一週都套完之後的狀態。 */
export function settleWeek(k: Kernel, state: GameState, at: number): ReportDraft | null {
  const rules = idolRules(k)
  const idol = readIdol(state)
  const changes: Change[] = []
  const beats: TimelineBeat[] = []
  const lines: string[] = []
  const dropped: Array<{ who: string; from: number; to: number }> = []
  if (k.meters.has(POPULARITY) && rules.weekly.unseen < 0) {
    for (const who of Object.keys(state.actors)) {
      if (!isIdol(k, state, who) || shownThisWeek(idol, who)) continue
      const pop = popularityOf(k, state, who)
      if (pop <= 0) continue
      const delta = Math.max(rules.weekly.unseen, -pop)
      changes.push({ op: 'meter', kind: POPULARITY, key: who, delta })
      dropped.push({ who, from: pop, to: pop + delta })
      const line = `${actorName(state, who)}這一週沒有露面，人氣掉了一點。`
      lines.push(line)
      beats.push({ layer: 'meat', actor: who, text: line, tag: 'idol.unseen', data: { who, from: pop, to: pop + delta } })
    }
  }
  const dirty = Object.values(idol.guard).some((g) => g.used > 0 || g.bonus > 0) || Object.keys(idol.week).length > 0
  if (dropped.length === 0 && !dirty) return null
  changes.push({ op: 'idol.week', reset: true })
  const summary = dropped.length > 0 ? `偶像的每週結算：${dropped.map((d) => `${actorName(state, d.who)}人氣 ${d.from} → ${d.to}`).join('，')}。` : '偶像的每週結算：親衛隊的次數歸零了。'
  if (beats.length === 0) beats.push({ layer: 'meat', ...(state.pc ? { actor: state.pc } : {}), text: summary, tag: WEEKLY_ACTION, data: { at } })
  return {
    kind: 'downtime', action: WEEKLY_ACTION, location: clone(state.location), ...(state.pc ? { actor: state.pc } : {}), party: [], timeline: beats, changes,
    outcome: { result: 'weekly', summary }, ...(lines.length > 0 ? { narration: { results: lines } } : {}),
  }
}

/**
 * time.passed（順序 11）：from 到 to 跨過的每一個週一各結一次（每週一份報告，最多補 MAX_CATCH_UP 週）。
 * 最近的一份報告是回到快照的（rewind）時不結：那一刻時間往回走，不是時間過去。
 */
export function weeklyDrafts(k: Kernel, state: GameState, from: GameTime, to: GameTime): ReportDraft[] {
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
