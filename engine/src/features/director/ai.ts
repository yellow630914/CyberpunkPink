// L6 功能 director 的 AI 接縫（M7-ai-wiring-a；dev/adr/0027 第三節；AI_TASKS 3.12 第 2 步）：事件的開頭由 AI 改寫。
//   散文槽 event_open（走寫正文的 event_open 模式）：event.open 那一份宣告 texts [{ slot, ref: REPORT_SELF }]，回來之後只換那一份的 narration.text；
//          摘要、時間軸、變更都不動；AI 關著或失敗時那一份沒有正文，畫面照舊顯示摘要（模板的字）。
//   setup.ai_open === false 的不宣告（戰敗事件用：戰敗的開頭已經由 defeat_cliffhanger 寫了，不寫兩次；run.ts 的 startEvent）。
// 只驗字數（max），不看字的內容。

import type { Kernel } from '../../core'
import { isRecord, reportProse } from '../../core'
import { OWNER } from './model'

export const EVENT_OPEN_SLOT = 'event_open'

export function registerDirectorAi(k: Kernel): void {
  k.texts.define(reportProse({
    id: EVENT_OPEN_SLOT, owner: OWNER, name: '事件的開頭', mode: 'event_open', max: 600,
    describe: '事件的開頭：把模板寫的開頭寫成一段，停在選項之前，不替主角選。',
    context: (state, report) => {
      if (report.action !== 'event.open') return null
      const beat = report.timeline.find((b) => b.tag === 'event.open')
      const cast = isRecord(beat?.data) && isRecord(beat.data.cast) ? beat.data.cast : {}
      const names = Object.values(cast)
        .map((id) => (typeof id === 'string' ? state.actors[id]?.name : undefined))
        .filter((n): n is string => typeof n === 'string' && n !== '')
      return { 開頭: report.outcome.summary, ...(names.length > 0 ? { 登場的人: names } : {}) }
    },
  }))
}
