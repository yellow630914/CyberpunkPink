/**
 * 結果寫進主畫面日誌的視窗，做完就關回主畫面（0be；UI.md 1.1 節「做完寫了日誌就關」）。
 *
 * 只整理，不判斷規則：「做成了」就是引擎這一步提交了日誌看得到的報告（失敗引擎不提交報告，原因照舊 toast，視窗留著）。
 * 每個對話框關不關寫在 CLOSE_RULES 一張表：
 * - close：做成就關；keep：永遠不關（視窗本身顯示正文或結果、或只是在整理東西）；
 * - { keep }：這幾種報告不關（視窗自己顯示結果或只是調整），其餘的關。
 * 時間流逝順帶產生的報告（帳單、事件、NPC 生活……AMBIENT）不算「這一步寫的日誌」。
 * 不在這裡寫任何遊戲規則；DialogHost 看引擎的 feed 呼叫 ui.closeOnLog。
 */
import type { DialogName } from '../stores/ui'
import { LOG_HIDDEN_ACTIONS } from './engineView'

export type CloseRule = 'close' | 'keep' | { keep: RegExp }

/** 順帶出現的報告（時間過了、週一結算、事件開窗、NPC 的日子）：不算玩家這一步寫進日誌的那一則 */
export const AMBIENT = /^(bill\.(settle|notice)|event\.|director\.|later\.|npc\.(life|life_rules)$|security\.decay|quest\.skip|contract\.order|character\.afterglow|explore\.loop|defeat\.pending)/

export const CLOSE_RULES: Record<DialogName, CloseRule> = {
  // 做完一件事就走的：結果在日誌
  board: 'close', bodyrepair: 'close', repair: 'close', city: 'close', clinic: 'close', dive: 'close', dye: 'close',
  lesson: 'close', partorder: 'close', pending: 'close', reef: 'close', social: 'close', transit: 'close', work: 'close', arena: 'close',
  // 有一兩種步驟視窗自己顯示結果或只是調整：這幾種不關
  bag: { keep: /^gear\./ },
  shop: { keep: /^(bargain|trade\.(long|launder))$/ },
  // 交涉的結果寫在接案那一欄，談完接著決定接不接（v0.1.4 L2）
  fixer: { keep: /^fixer\.haggle$/ },
  rest: { keep: /^rest\.(sleep|breath)$/ },
  contract: { keep: /^contract\.(trigger|refuse)$/ },
  garage: { keep: /^vehicle\.(stash|pick)/ },
  mech: { keep: /^mech\.shift/ },
  // 名冊裡替夥伴脫、換衣服（gear.equip／unequip）還要接著整理別件，不關（0hj）；升基本功、學技能也接著看下一項（fix-v018 G6、G10）
  roster: { keep: /^(away\.|roster\.muster|gear\.|ability\.(skill_up|learn)$)/ },
  // 視窗本身接正文或結果，或只是整理、設定、瀏覽
  auction: 'keep', craft: 'keep', curtain: 'keep', live: 'keep', cut: 'keep', talk: 'keep', relations: 'keep', character: 'keep', skills: 'keep',
  channel: 'keep', bills: 'keep', settings: 'keep', saves: 'keep', memo: 'keep', guide: 'keep', difficulty: 'keep', packs: 'keep', imagequeue: 'keep', scenesplit: 'keep',
}

/** 日誌看得到的報告（排除隱藏的與順帶的） */
export const visibleActions = (reports: ReadonlyArray<{ action?: string }>): string[] =>
  reports.map((r) => r.action ?? '').filter((a) => !LOG_HIDDEN_ACTIONS.has(a) && !AMBIENT.test(a))

/** 這一批報告提交之後，這個對話框要不要關 */
export function closesOnLog(name: DialogName, reports: ReadonlyArray<{ action?: string }>): boolean {
  const seen = visibleActions(reports)
  if (seen.length === 0) return false
  const rule = CLOSE_RULES[name]
  if (rule === 'close') return true
  if (rule === 'keep') return false
  return seen.some((a) => !rule.keep.test(a))
}

/**
 * 等 AI 的時候先回主畫面（0bk；UI.md 1.1 節「等 AI 先回主畫面」）：按下去之後引擎要先問 AI（判定、算獎勵、算關係、進不進場景）才提交，
 * 這段時間日誌還沒有報告，closeOnLog 要等到 AI 跑完才關，視窗就鎖在原頁等。同一張表的規則，判定一開始（judging 跑到套用之前的 AI 步驟）就先判一次：
 * - close：玩家在這個視窗已經沒有下一步，馬上關回主畫面（日誌先顯示判定卡，AI 完成再補）；
 * - keep：視窗自己顯示這一步的正文或結果（對話的回覆、拍賣、直播……），留著；等的時候畫面上一定有「取消」與「回主畫面」（AiWaitBar）；
 * - { keep }：視窗裡有幾種步驟自己顯示結果，其餘的關。要知道這一步是哪一種：action 是引擎在跑的那一步的行動名（store 的 waitingAction）；
 *   不知道（null）就留著，等報告提交時 closeOnLog 照舊關。
 * 失敗：這一層只在 AI 真的開始判定之後才動；引擎一開始就擋下的（沒有判定）不關、照舊 toast。
 */
export function closesOnWait(name: DialogName, action: string | null): boolean {
  const rule = CLOSE_RULES[name]
  if (rule === 'close') return true
  if (rule === 'keep') return false
  return action !== null && !rule.keep.test(action)
}
