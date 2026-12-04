import { intentOn, sanitizeAiSettings, textOn } from '@engine/src'
import { aiSettingsFromUi } from './engineView'
import type { UiAiFields } from './engineView'

/**
 * 設定的「AI 開關」分頁：判讀與文字槽逐個一列（M5-ai-media）。
 * 一列的開關開不開、是引擎的 intentOn／textOn 說了算（有舊背景開關的三槽：背景開關與該槽的開關兩邊都開才算開）；這裡只列清單、把按下去的結果寫回設定。
 */
export interface AiSwitchRow {
  kind: 'intent' | 'text'
  /** 引擎的判讀或文字槽 id */
  id: string
  name: string
  hint: string
  /** 有舊背景開關的槽：AI 工坊的「用 AI／照規則」那一格的鍵（aiRecord） */
  bg?: string
}

export const AI_SWITCH_ROWS: readonly AiSwitchRow[] = [
  { kind: 'intent', id: 'live_plan', name: '時段直播：判讀你寫的描述', hint: '按「開播」時，把你寫的描述判成標籤與方向（給你確認）；關掉時照你自己選的。' },
  { kind: 'intent', id: 'cut_angle', name: '剪片：判讀「你想怎麼講這個故事」', hint: '把你寫的一句話判成這一組素材選得了的角度；關掉時這一欄不出現，自己選角度。' },
  { kind: 'intent', id: 'pr_move', name: '輿論戰：對手這一回合怎麼走', hint: '結束回合之前請 AI 替對手排這一回合的行動與想佔的格子（每一步仍由程式驗花費與規則）；關掉時照對手的性格表。' },
  { kind: 'intent', id: 'post_take', name: '發文：判讀這一篇的後果', hint: '發文前請 AI 判斷這一篇對被提到的人與勢力的影響（數字仍照規則夾住）；關掉時照素材種類的固定表。' },
  { kind: 'text', id: 'footage_caption', name: '素材的標題與說明', hint: '做成素材之後，標題與一句說明交給 AI 寫；回來之前顯示原本的字。', bg: 'footageTitle' },
  { kind: 'text', id: 'clip_caption', name: '片的標題與簡介', hint: '剪片時兩格都空著，才交給 AI 補；你自己寫過的不動。' },
  { kind: 'text', id: 'stream_goal', name: '直播目標的說法', hint: '開播時每個目標的一句說法；目標的種類與數字永遠是程式的。', bg: 'streamGoal' },
  { kind: 'text', id: 'stream_chat', name: '直播的彈幕', hint: '直播有亮點時，彈幕用 AI 寫的句子；關掉時用預寫的句子池。', bg: 'danmaku' },
  { kind: 'text', id: 'post_text', name: '貼文的正文與留言', hint: '發文之後，貼文的正文與網友的留言交給 AI 寫；觸及、愛心、追蹤都是程式的。' },
  { kind: 'text', id: 'feed_text', name: '動態牆的貼文', hint: '打開動態牆時，替還沒有字的貼文補 AI 寫的字。' },
  { kind: 'text', id: 'pr_line', name: '輿論戰：對手的公關說法', hint: '對手每一回合做完事，多一句對外的說法。' },
  { kind: 'text', id: 'auction_cert', name: '拍賣：拍品的鑑定書', hint: '每件拍品一句鑑定書；仿品的記號、競標者的預算永遠不給 AI。' },
  { kind: 'text', id: 'auction_patter', name: '拍賣：主持人的口白', hint: '主持人每一回合的一句口白；喊價與落槌都是程式的。' },
]

type Fields = Partial<UiAiFields>

/** 這一列現在開不開（不含 AI 總開關：總開關另外顯示）。引擎說了算。 */
export function rowOn(s: Fields, r: AiSwitchRow): boolean {
  const raw = sanitizeAiSettings(aiSettingsFromUi(s))
  return r.kind === 'intent' ? intentOn(raw, r.id) : textOn(raw, r.id)
}

/** 按下去：這一列的開關改成 on（開的時候，有舊背景開關的槽也一併打開，不然按了還是開不起來）。 */
export function setRow(s: Fields & { aiIntents: Record<string, boolean>; aiTexts: Record<string, boolean>; aiRecord: Record<string, boolean> }, r: AiSwitchRow, on: boolean): void {
  if (r.kind === 'intent') s.aiIntents = { ...s.aiIntents, [r.id]: on }
  else s.aiTexts = { ...s.aiTexts, [r.id]: on }
  if (on && r.bg && s.aiRecord[r.bg] === false) s.aiRecord = { ...s.aiRecord, [r.bg]: true }
}
