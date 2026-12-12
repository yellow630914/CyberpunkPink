// L6 功能 lewd：生圖的人物資料的氣質（核心掛點 image.subject 的 allure；0ek-8，照 ElondiaRPG 的 narrator/imageInfo.ts 的 portraitAllure）。
// 主角（subject.kind 是 'player'）在目前這一區的豔名（量表 fame）到了門檻，換成一句英文的氣質描述給預處理（模板的 {allure}）：
// 取到達的最高一句（ALLURE_ROWS，門檻與句子照 Elondia data/rules/lewd.json 的 portrait.lewdness）。豔名是名聲、不是身體的事實，
// 不標成人；不給事實（facts 是空的），只給 allure，人物資料的指紋不變。NPC 沒有豔名，不回答。只讀狀態。

import type { GameState, ImageSubjectPart, ImageSubjectRef, Kernel } from '../../core'
import { meterOf } from '../../core'
import { OWNER } from './model'

/** 豔名的門檻 → 氣質的一句（由低到高）。 */
export const ALLURE_ROWS: readonly (readonly [number, string])[] = [
  [40, 'a hint of allure in the eyes'],
  [60, 'seductive gaze, faintly flushed cheeks'],
  [80, 'openly sultry expression, flushed cheeks, inviting pose'],
]

/** 豔名換成氣質：到達的最高一句；都沒到是空字串。 */
export function allureOf(fame: number): string {
  return [...ALLURE_ROWS].reverse().find(([min]) => fame >= min)?.[1] ?? ''
}

/** 掛點 image.subject 的回答：主角、而且豔名到了第一個門檻才有。 */
export function answerSubject(k: Kernel, state: GameState, subject: ImageSubjectRef): ImageSubjectPart | undefined {
  if (subject.kind !== 'player' || subject.id !== state.pc) return undefined
  const allure = allureOf(meterOf(k, state, 'fame'))
  return allure ? { from: OWNER, facts: [], allure } : undefined
}
