/**
 * 等 AI 的判定（0bk）：只整理引擎給的判定卡（Game.judging 的複本），不判斷任何規則。
 * 「真的在等 AI」＝最新一條鏈跑著，而且正在跑的是套用之前的步驟（判定、算獎勵、算關係、進不進場景）；
 * 套用之後才寫的正文（after）在背景，不算：玩家可以接著做下一件事。
 */
export interface WaitView {
  status: 'running' | 'paused'
  run: string
  steps: ReadonlyArray<{ status: string; after: boolean }>
}

/** 這一刻引擎是不是在等 AI 的結果才能提交 */
export function waitingOnAi(j: WaitView | null | undefined): boolean {
  return !!j && j.status === 'running' && j.steps.some((s) => s.status === 'running' && !s.after)
}

/** 這一次等待的記號（鏈的 id）；沒有在等是空字串。畫面靠它知道「新的一次等待開始了」 */
export function waitKey(j: WaitView | null | undefined): string {
  return waitingOnAi(j) ? j!.run : ''
}

/** 等超過這麼多秒，加一句「可能卡住了」的提示（取消與回主畫面一直都在） */
export const WAIT_SLOW_SECONDS = 20

/**
 * 判定條要不要另外畫：主畫面沒有對話框時，日誌裡已經有判定卡（JudgingCard）；
 * 其餘（別的全頁、疊在上面的對話框、停在半路時回頭蓋住日誌的事件與任務視窗）看不到日誌，就畫一條。
 */
export function needsWaitBar(o: { hasJudging: boolean; status: 'running' | 'paused' | null; onMain: boolean; dialogs: number; modal: boolean }): boolean {
  if (!o.hasJudging) return false
  if (!o.onMain || o.dialogs > 0) return true
  // 主畫面沒有對話框：事件與任務視窗在判定中會先收起來（看得到日誌的判定卡），停在半路時它們回來蓋住日誌，這時要有一條
  return o.modal && o.status === 'paused'
}
