import { formatTime, fromMinutes } from '@engine/src'
import type { DialogName } from '../stores/ui'

/**
 * 待處理清單的畫面端對照（UI 3.3 節）：種類的字與色塊、期限的格式、「處理」要開哪一個畫面。
 * 清單本身（誰要處理、擋不擋路、期限、排序）是引擎的 pendingList，這裡一律不推算。
 */
export const PENDING_KIND_NAME: Record<string, string> = { bill: '帳單', favor: '人情', roster: '名冊', channel: '頻道', commission: '委託', defeat: '戰敗', contract: '契約', event: '事件', relation: '關係' }
export const PENDING_KIND_COLOR: Record<string, string> = { bill: 'var(--warn)', favor: 'var(--ep)', roster: 'var(--ram)', channel: 'var(--a-hi)', commission: 'var(--ap)', defeat: 'var(--hp)', contract: 'var(--b)', event: 'var(--a-hi)', relation: 'var(--ep)' }
/** 查不到的種類當「事件」 */
export const pendingKindName = (kind: string): string => PENDING_KIND_NAME[kind] ?? PENDING_KIND_NAME.event!
export const pendingKindColor = (kind: string): string => PENDING_KIND_COLOR[kind] ?? PENDING_KIND_COLOR.event!
/** 期限（總分鐘）用遊戲時間的格式；沒有期限是空字串 */
export const pendingDue = (due: number | null): string => (due === null ? '' : formatTime(fromMinutes(due)))

/** 「處理」開哪裡：對話框（或全頁）。沒有（引擎已經自己開了視窗、或沒有對應的畫面）是 null，不畫「處理」 */
export interface PendingTarget { label: string; dialog?: DialogName; props?: Record<string, unknown>; route?: string }
/**
 * 照回答的功能（owner）與 ref 找畫面：defeat 回戰鬥頁、bills 帳單、roster 名冊、fixer 手上的委託（找得到那件的中間人就開那位）、contract 契約、director 的事件視窗（引擎開著就已經蓋在上面，不用另開）。
 * 列上有 who（引擎的 PendingItem.who，M7-ui-wire-3／8c）就直接開那位中間人的店；沒有才用 jobFixer（引擎的 fixer.job：這件委託的中間人是誰），再找不到就開第一位。
 * `director:deferred:` 開頭的列（排隊的擋住型事件）另外有「叫出來」（pendingCallable／pendingEvent），不走這裡。
 */
export function pendingTarget(p: { owner: string; ref?: string; who?: string }, jobFixer: (job: string) => string | null): PendingTarget | null {
  switch (p.owner) {
    case 'defeat': return { label: '處理', route: '/combat' }
    case 'bills': return { label: '看帳單', dialog: 'bills' }
    case 'roster': return { label: '看名冊', dialog: 'roster' }
    case 'fixer': { const f = p.who ?? (p.ref ? jobFixer(p.ref) : null); return { label: '看委託', dialog: 'fixer', ...(f ? { props: { fixerId: f } } : {}) } }
    case 'contract': return { label: '看契約', dialog: 'contract' }
    // AI 提議的關係標籤：開那個人的關係頁，確認與不要都在那裡（0i7）
    case 'npcs': return { label: '看提議', dialog: 'relations', ...(p.who ? { props: { npcId: p.who } } : {}) }
    default: return null
  }
}

/** 這一列是導演排隊的擋住型事件嗎（id 以 director:deferred: 開頭；ref 是事件 id）：多一顆「叫出來」 */
export const DEFERRED_PREFIX = 'director:deferred:'
export const pendingCallable = (p: { id: string; ref?: string }): boolean => p.id.startsWith(DEFERRED_PREFIX) && typeof p.ref === 'string' && p.ref !== ''
