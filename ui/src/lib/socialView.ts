import type { FeedSource } from '@engine/src/features/social'
import { signed } from './format'
/** 帶正負號的一項分數（互動分的各項；格式統一在 lib/format.ts） */
export const signedPart = signed

/**
 * 社群的畫面用字與排列（M5-ui-social）：只有顯示的名字與「多久以前」的寫法，沒有規則——
 * 觸及、愛心、留言、新追蹤、豔名、動態牆的氛圍數字、能不能發都讀引擎（stores/engine.ts 的 social）。
 */

/** 動態牆每一則的小標（引擎的 source）；顏色用設計代幣 */
export const FEED_SOURCE_NAME: Record<FeedSource, string> = { acquaintance: '熟人', celebrity: '名人', witness: '路人', rumor: '傳聞', party: '當事人' }
export const FEED_SOURCE_COLOR: Record<FeedSource, string> = { acquaintance: 'var(--a)', celebrity: 'var(--ep)', witness: 'var(--ink-3)', rumor: 'var(--warn)', party: 'var(--ram)' }

export const FEED_NOTE = '這裡看到的只是城裡的聲音，不算你知道了什麼。'
export const FEED_EMPTY = '現在城裡沒有什麼新鮮的聲音。'
export const POSTS_EMPTY = '還沒有發過文。'

/** 「多久以前」：現在與貼文的總分鐘相差多少（引擎給兩個時間，這裡只換寫法） */
export function agoText(now: number, at: number): string {
  const d = Math.max(0, now - at)
  if (d < 1) return '剛剛'
  if (d < 60) return `${d} 分鐘前`
  if (d < 1440) return `${Math.floor(d / 60)} 小時前`
  return `${Math.floor(d / 1440)} 天前`
}

/** 數字加千分位 */
export const num = (n: number): string => n.toLocaleString('en-US')
/** 指數寫兩位小數（名聲指數、頻道指數；各項也是） */
export const idx = (n: number): string => n.toFixed(2)
