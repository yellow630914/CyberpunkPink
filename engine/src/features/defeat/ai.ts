// L6 功能 defeat 的 AI 接縫（M7-ai-wiring-a；dev/adr/0027 第三節；AI_TASKS 3.14 前半第 2 步）：戰敗的前半段由 AI 寫。
//   散文槽 defeat_cliffhanger（走寫正文的 defeat_cliffhanger 模式）：defeat.pending（開頭先留著的是 defeat.view）宣告 texts [{ slot, ref: REPORT_SELF }]，回來之後只換那一份的 narration.text；
//          結果那幾行（narration.results）永遠不動，也不給 AI（免得 AI 寫到結果）；AI 關著時那一份沒有正文，畫面顯示模板的字。
//   戰敗事件自己的 event.open 不再宣告 event_open（flow.ts 的 tryLaunch 在 setup 帶 ai_open: false）：戰敗的開頭已經寫過了，不寫兩次。
// 暫定：<report> 只有「開頭」（模板的開頭），不帶勢力、地點。只驗字數（max），不看字的內容。

import type { Kernel } from '../../core'
import { reportProse } from '../../core'
import { OWNER } from './model'

export const CLIFFHANGER_SLOT = 'defeat_cliffhanger'

export function registerDefeatAi(k: Kernel): void {
  k.texts.define(reportProse({
    id: CLIFFHANGER_SLOT, owner: OWNER, name: '戰敗的開頭', mode: 'defeat_cliffhanger', max: 600,
    describe: '戰敗的前半：照模板的開頭寫到對方動手之前，停在那裡。',
    context: (_state, report) => (report.action === 'defeat.pending' || report.action === 'defeat.view' ? { 開頭: report.outcome.summary } : null),
  }))
}
