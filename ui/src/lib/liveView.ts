import { DANMAKU_TAGS, NET_DANMAKU_TAGS } from './liveEvents'
import type { LiveEvent } from './liveEvents'

/**
 * 直播的畫面用字與氣氛（M5-ui-live）：只有顯示的名字、顏色、觀看數的起伏與預寫的彈幕句，沒有規則。
 * 熱度、觀看數的中心值、目標有沒有達成、訂閱與打賞、能不能開播，全部讀引擎（stores/engine.ts 的 live）；
 * 彈幕與 ±5% 的起伏只是氣氛，不影響任何數字、不寫回引擎。句子池不進引擎。
 */

// ---- 觀看數的起伏（MEDIA 1.2：畫面每次更新在中心值的 ±5% 裡起伏，不累加） ----

/** 起伏的幅度：中心值的 ±5% */
export const VIEWER_JITTER = 0.05
/** 畫面每隔幾毫秒換一次顯示的觀看數 */
export const VIEWER_TICK_MS = 2400

/** 顯示的觀看數：引擎的中心值乘上 1 ± 5% 之內的倍率（rnd 是 0～1 的亂數）。每次都從中心值算，不看上一次顯示的值，所以不會累加。 */
export function jitterOf(center: number, rnd: () => number = Math.random): number {
  if (!(center > 0)) return 0
  return Math.max(0, Math.round(center * (1 + (rnd() * 2 - 1) * VIEWER_JITTER)))
}

// ---- 級距的顏色與名字（引擎的 tier：cold、hot、blast） ----

export const TIER_COLOR: Record<string, string> = { cold: 'var(--ink-3)', hot: 'var(--ap)', blast: 'var(--a)' }
export const tierColor = (tier: string): string => TIER_COLOR[tier] ?? 'var(--ink-3)'

export const signed = (n: number): string => `${n >= 0 ? '+' : '−'}${Math.abs(n).toLocaleString('en-US')}`

/** 時段直播開播那一擲的結果名字（引擎的 degree：fumble、fail、success、critical） */
export const DEGREE_NAME: Record<string, string> = { fumble: '冷場', fail: '失敗', success: '成功', critical: '大成功' }

/** 掃過的「這一場」說明：活動直播與時段直播 */
export const MODE_NAME: Record<string, string> = { activity: '活動直播', slot: '時段直播' }

// ---- 館（M5-live-houses）：館的名字與開播卡上的條件句子；數字全是引擎給的（house 的欄位），這裡只排字 ----

/** 館的小標：不進頻道的（簾後館的內場直播）寫「內場」，其餘寫館名 */
export const HOUSE_NAME: Record<string, string> = { maze: '迷宮館', curtain: '簾後館' }
export const houseName = (h: { id: string; to_channel: boolean }): string => (h.to_channel ? HOUSE_NAME[h.id] ?? h.id : '內場')

interface HouseNums { id: string; viewers_mult: number; tips_mult: number; to_channel: boolean; cut: number }
const pct = (n: number): string => `${Math.round(n * 1000) / 10}%`
/** 開播卡多出來的館的條件（每條一行）；liveTipsMult 是簾後館館方打賞開過內場直播的倍數（引擎 curtainView.live.tips_mult） */
export function houseLines(h: HouseNums, liveTipsMult: number | null = null): string[] {
  const out: string[] = []
  if (!h.to_channel) out.push('不進頻道：只有館裡的會員看得到，不算頻道的訂閱與公信力。')
  if (h.viewers_mult !== 1) out.push(`觀看數 ×${h.viewers_mult}。`)
  if (h.tips_mult === 0) out.push(`直播自己不給打賞；打賞算在館方照場熱給的那一筆裡${liveTipsMult && liveTipsMult > 1 ? `，開過內場直播的那一趟 ×${liveTipsMult}` : ''}。`)
  else if (h.tips_mult !== 1) out.push(`直播的打賞 ×${h.tips_mult}。`)
  if (h.cut > 0) out.push(`館方抽走打賞的 ${pct(h.cut)}。`)
  return out
}

// ---- 彈幕：預寫的句子（按事件標籤挑；AI 開著的第三波才換成 AI 寫的） ----

type Kind = 'hot' | 'gift'
export interface Fly { text: string; kind?: Kind }

/** 一般的閒聊（直播開著時偶爾飄過一句，純氣氛） */
export const LIVE_CHATTER: string[] = [
  '這是哪一區？', '8888888', '主播不要死啊', '前排佔位', '剛進來，現在什麼狀況', '這槍好準', '鏡頭穩一點～', '夜貓報到', '好帥', '看起來很危險欸',
]
/** 打賞的氣氛句（不寫數字：打賞的數字是引擎的） */
export const LIVE_GIFTS: string[] = ['打賞了！', '請喝蜜醇', '小小心意', '打賞給主播～']

/** 事件標籤對的句子池：good 是對我方有利。沒列的標籤不起鬨。 */
const POOL: Record<string, { good?: string[]; bad?: string[]; kind?: Kind }> = {
  crit: { good: ['要害ｷﾀ━(ﾟ∀ﾟ)━!', '這槍好準', '爆頭啦', '好帥', '神骰'], bad: ['痛痛痛', '主播小心！', '這下吃滿了', '找掩護啊'], kind: 'hot' },
  overload: { good: ['過載了ww', '臉紅了臉紅了', '對面撐不住了', '再來一發！'], bad: ['欸欸欸', '主播臉好紅', '撐住！'] },
  subdue: { good: ['壓住了！！', '逮到', '活捉ww', '這個可以截圖嗎'], kind: 'hot' },
  down: { good: ['下一個', 'GG', '漂亮', '收工收工'], bad: ['不要啊', '倒了倒了', '醫生！', '主播不要死啊'] },
  wound: { good: ['打中了', '見血了'], bad: ['流血了', '這下痛了'] },
  'battle.end': { good: ['GG！', '辛苦了～', '888888', '贏啦'], bad: ['沒事沒事', '下次再來', '主播辛苦了'], kind: 'hot' },
}
/** 這幾種氣氛（內海的幾種與場景、副本）：沒有分好壞，一組句子 */
const FLAT: Record<string, { pool: string[]; kind?: Kind }> = {
  scene_act: { pool: ['哦哦哦', '這樣啊', '看得我臉紅', '節奏好', '8888'] },
  scene_end: { pool: ['辛苦了～', '888888', '下次還要看'], kind: 'hot' },
  stage_done: { pool: ['過關！', '下一段下一段', '穩', '主播好強'], kind: 'hot' },
  branch: { pool: ['走這條嗎？', '賭一把', '有膽'] },
  go: { pool: ['開台了！', '來了來了', '前排前排'], kind: 'hot' },
  goal: { pool: ['直播目標達成！', '目標達成！！', '漂亮'], kind: 'hot' },
}

const pickOf = <T,>(list: T[], rnd: () => number): T => list[Math.min(list.length - 1, Math.floor(rnd() * list.length))]!

/** 一個事件標籤的反應（沒有反應回 null）。 */
export function reactTo(tag: string, good: boolean, rnd: () => number = Math.random): Fly | null {
  const flat = FLAT[tag]
  if (flat) return { text: pickOf(flat.pool, rnd), ...(flat.kind ? { kind: flat.kind } : {}) }
  const r = POOL[tag]
  const list = r ? (good ? r.good : r.bad) : undefined
  if (!r || !list || list.length === 0) return null
  return { text: pickOf(list, rnd), ...(good && r.kind ? { kind: r.kind } : {}) }
}

/** 一份（或幾份）報告整理出來的事件（lib/liveEvents.ts）各放一句預寫的反應。 */
export function reactionsOf(events: LiveEvent[], rnd: () => number = Math.random): Fly[] {
  return events.flatMap((e) => { const f = reactTo(e.tag, e.good, rnd); return f ? [f] : [] })
}

/** 偶爾飄過的閒聊或打賞氣氛句 */
export function chatterFly(rnd: () => number = Math.random): Fly {
  return rnd() < 0.25 ? { text: pickOf(LIVE_GIFTS, rnd), kind: 'gift' } : { text: pickOf(LIVE_CHATTER, rnd) }
}

/**
 * AI 寫的彈幕（引擎的 session.chat：最近的幾句）：有的話用它、沒有回 null（呼叫的人退回預寫的句子池）。
 * 從裡面隨機取一句，kind 是這一句該有的樣子（打賞、熱）；字本身不改。
 */
export function chatFly(chat: readonly string[] | undefined, kind?: Fly['kind'], rnd: () => number = Math.random): Fly | null {
  const lines = (chat ?? []).filter((l) => l !== '')
  if (lines.length === 0) return null
  return { text: pickOf(lines, rnd), ...(kind ? { kind } : {}) }
}

/** 這一次的 chat 裡，上次沒看過的句子（AI 剛寫好的那一批）。seen 會被更新；chat 是空的（收播、換一場）就清空。 */
export function freshChat(chat: readonly string[] | undefined, seen: Set<string>): string[] {
  const lines = (chat ?? []).filter((l) => l !== '')
  if (lines.length === 0) { seen.clear(); return [] }
  const fresh = lines.filter((l) => !seen.has(l))
  for (const l of fresh) seen.add(l)
  return fresh
}

/** 報告的動作對到的場景與副本氣氛（成人場景的行動與結束、副本的階段與分支）；對不到回 null */
export function flatTagOfAction(action: string | undefined): string | null {
  switch (action) {
    case 'scene.act': return 'scene_act'
    case 'scene.end': return 'scene_end'
    case 'commission.milestone': return 'stage_done'
    case 'commission.branch': return 'branch'
    case 'live.go': return 'go'
    default: return null
  }
}

// ---- 內海的彈幕（只是氣氛：照那一拍的 text，沒有直播） ----

/** 彈幕：要害、過載、打倒、制伏、重創（內海另有換檔、干擾、破損、釘住、拔線、管理行動、追蹤度、被定位）各一則，字用那一拍的 text。 */
export function danmakuOf(events: LiveEvent[]): Array<{ text: string; kind?: 'hot' }> {
  const tags: readonly string[] = [...DANMAKU_TAGS, ...NET_DANMAKU_TAGS]
  return events.filter((e) => tags.includes(e.tag)).map((e) => ({ text: e.text, ...(e.good && (e.tag === 'crit' || e.tag === 'subdue' || e.tag === 'pin') ? { kind: 'hot' as const } : {}) }))
}
