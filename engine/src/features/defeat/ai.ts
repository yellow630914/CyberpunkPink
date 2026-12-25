// L6 功能 defeat 的 AI 接縫（M7-ai-wiring-a；dev/adr/0027 第三節；AI_TASKS 3.14 前半第 2 步）：戰敗的前半段由 AI 寫。
//   散文槽 defeat_cliffhanger（走寫正文的 defeat_cliffhanger 模式）：defeat.pending（開頭先留著的是 defeat.view）宣告 texts [{ slot, ref: REPORT_SELF }]，回來之後只換那一份的 narration.text；
//          結果那幾行（narration.results）永遠不動，也不給 AI（免得 AI 寫到結果）；AI 關著時那一份沒有正文，畫面顯示模板的字。
//   戰敗事件自己的 event.open 不再宣告 event_open（flow.ts 的 tryLaunch 在 setup 帶 ai_open: false）：戰敗的開頭已經寫過了，不寫兩次。
// 暫定：<report> 有「開頭」（模板的開頭）與「經過」（投降還是打輸：開頭兩種共用，不寫的話 AI 會把投降寫成倒下再醒來；r53 甲 3），不帶勢力、地點。只驗字數（max），不看字的內容。

import type { GameState, Kernel, Report } from '../../core'
import { isRecord, reportProse } from '../../core'
import { OWNER, defeatOf } from './model'

export const CLIFFHANGER_SLOT = 'defeat_cliffhanger'

/** 怎麼輸的：投降、打到全隊倒下、被定位斷線。從入口進來的（沒有打）與已經處理完的不寫。 */
function howOf(state: GameState): string | null {
  const p = defeatOf(state)
  if (!p || p.entry) return null
  if (p.outcome === 'surrender') return '玩家投降認輸：隊上的人沒有被打倒，意識清楚。'
  return p.located ? '被定位，強制斷線。' : '打輸了，全隊倒下。'
}

/** 這一次戰敗事件的登場的人（id 與名字，外觀在場景層）：跟在這一份後面打開的事件視窗那一份（event.open）的時間軸寫的 cast；事件還沒打開是空的（r56：正文自己編了兩個人）。 */
function castAfter(state: GameState, report: Report): Array<{ id: string; name: string }> {
  const at = state.reports.findIndex((r) => r.id === report.id)
  const beat = at < 0 ? undefined : state.reports.slice(at + 1).find((r) => r.action === 'event.open' && !r.retracted)?.timeline.find((b) => b.tag === 'event.open')
  const cast = isRecord(beat?.data) && isRecord(beat.data.cast) ? beat.data.cast : {}
  return Object.values(cast).flatMap((id) => {
    const name = typeof id === 'string' ? state.actors[id]?.name : undefined
    return typeof id === 'string' && name ? [{ id, name }] : []
  })
}

export function registerDefeatAi(k: Kernel): void {
  k.texts.define(reportProse({
    id: CLIFFHANGER_SLOT, owner: OWNER, name: '戰敗的開頭', mode: 'defeat_cliffhanger', max: 600,
    describe: '戰敗的前半：照模板的開頭寫到對方動手之前，停在那裡。',
    context: (state, report) => {
      if (report.action !== 'defeat.pending' && report.action !== 'defeat.view') return null
      const how = howOf(state)
      const people = castAfter(state, report)
      return { ...(how ? { 經過: how } : {}), 開頭: report.outcome.summary, ...(people.length > 0 ? { people } : {}) }
    },
  }))
}
