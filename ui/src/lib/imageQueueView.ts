import { parseImageKey } from '@engine/src'
import { clipChars } from './displayName'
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
/**
 * 這一列的按鈕。分鏡（scenes）失敗或取消時沒有「重新預處理」：它還沒走到預處理，重試本來就是重新整理分鏡（0g3 J6）；
 * 預處理的結果是展開之後每一張自己才有的。kind 沒給時照狀態（舊的呼叫）。
 */
export const actionsOf = (status: ImageJobStatus, kind?: ImageJobKind): QueueAction[] => (kind === 'scenes' ? ACTIONS[status].filter((a) => a !== 'retryFresh') : ACTIONS[status])

/** 能拖曳調順序的：還沒開始的（排隊、暫停）。 */
export const draggable = (status: ImageJobStatus): boolean => status === 'queued' || status === 'paused'

export const isFinished = (status: ImageJobStatus): boolean => status === 'done' || status === 'failed' || status === 'canceled'

export const ACTION_TEXT: Record<QueueAction, string> = { cancel: '取消', pause: '暫停', resume: '繼續', retry: '重試', retryFresh: '重新預處理', confirm: '確認送出' }

/** 一則紀錄給玩家認的樣子：時間、地點、摘要的開頭（不露內部的 id，0g3 J5）。 */
export function reportLabel(e: { time: string; place: string; summary?: string }): string {
  const sum = (e.summary ?? '').replace(/\s+/g, ' ').trim()
  const head = Array.from(sum).length > 16 ? `${clipChars(sum, 16)}…` : sum
  return [e.time, e.place].filter(Boolean).join(' ') + (head ? `「${head}」` : '')
}

/**
 * 一列的標題：種類加上畫的是誰（立繪）或哪一則紀錄（插圖）。名字與紀錄的樣子由呼叫的人查（引擎的狀態）。
 * 查不到時不寫內部的 id：人物寫「這個人物」，紀錄寫「一則紀錄」（0g3 J5）。
 */
export function jobTitle(
  j: Pick<ImageJobView, 'kind' | 'subject' | 'report'> & { key?: string },
  nameOf: (kind: string, id: string) => string | undefined,
  reportOf?: (id: string) => string | undefined,
): string {
  // 微調、進階沒有 subject 與 report，只有目標的鍵：照鍵認是誰的圖
  const k = j.key ? parseImageKey(j.key) : null
  const subject = j.subject ?? (k?.type === 'p' ? { kind: k.kind, id: k.id } : undefined)
  const report = j.report ?? (k?.type === 'r' ? k.report : undefined)
  const who = subject ? nameOf(subject.kind, subject.id) ?? '這個人物' : report ? reportOf?.(report) ?? '一則紀錄' : ''
  return who ? `${KIND_TEXT[j.kind]}・${who}` : KIND_TEXT[j.kind]
}

/** 還沒做完（狀態列圖示的數字） */
export const unfinished = (jobs: readonly ImageJobView[]): number => jobs.filter((j) => !isFinished(j.status)).length

/** 全部丟掉要逐張取消的那幾張（引擎沒有專用的操作，UI.md 15.4）。 */
export const toDiscard = (jobs: readonly ImageJobView[]): string[] => jobs.filter((j) => !isFinished(j.status)).map((j) => j.id)
