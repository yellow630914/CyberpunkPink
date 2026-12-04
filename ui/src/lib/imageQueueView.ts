import type { ImageJobKind, ImageJobStatus, ImageJobView } from '@engine/src'

/**
 * 生圖佇列面板的整理（PROMPTS 10.5、UI 15.4）：只決定每一種狀態「畫哪幾顆按鈕」「拖不拖得動」。
 * 這只是畫面的呈現：做不做得到永遠是引擎的答案（操作回 false 就說「現在做不到」），這裡不判斷。
 */
export type QueueAction = 'cancel' | 'pause' | 'resume' | 'retry' | 'retryFresh' | 'confirm'

export const KIND_TEXT: Record<ImageJobKind, string> = { portrait: '立繪', scenes: '插圖（分鏡）', scene: '插圖', tweak: '微調', studio: '進階' }

const ACTIONS: Record<ImageJobStatus, QueueAction[]> = {
  queued: ['pause', 'cancel'],
  preprocess: ['pause', 'cancel'],
  review: ['confirm', 'pause', 'cancel'],
  waiting: ['pause', 'cancel'],
  render: ['cancel'],
  done: [],
  failed: ['retry', 'retryFresh'],
  canceled: ['retry', 'retryFresh'],
  paused: ['resume', 'cancel'],
}
export const actionsOf = (status: ImageJobStatus): QueueAction[] => ACTIONS[status]

/** 能拖曳調順序的：還沒開始的（排隊、暫停）。 */
export const draggable = (status: ImageJobStatus): boolean => status === 'queued' || status === 'paused'

export const isFinished = (status: ImageJobStatus): boolean => status === 'done' || status === 'failed' || status === 'canceled'

export const ACTION_TEXT: Record<QueueAction, string> = { cancel: '取消', pause: '暫停', resume: '繼續', retry: '重試', retryFresh: '重新預處理', confirm: '確認送出' }

/** 一列的標題：種類加上畫的是誰（立繪）或哪一則紀錄（插圖）。名字由呼叫的人查（引擎的狀態）。 */
export function jobTitle(j: Pick<ImageJobView, 'kind' | 'subject' | 'report'>, nameOf: (kind: string, id: string) => string | undefined): string {
  const who = j.subject ? nameOf(j.subject.kind, j.subject.id) ?? j.subject.id : j.report ? `紀錄 ${j.report}` : ''
  return who ? `${KIND_TEXT[j.kind]}・${who}` : KIND_TEXT[j.kind]
}

/** 還沒做完（狀態列圖示的數字） */
export const unfinished = (jobs: readonly ImageJobView[]): number => jobs.filter((j) => !isFinished(j.status)).length

/** 全部丟掉要逐張取消的那幾張（引擎沒有專用的操作，UI.md 15.4）。 */
export const toDiscard = (jobs: readonly ImageJobView[]): string[] => jobs.filter((j) => !isFinished(j.status)).map((j) => j.id)
