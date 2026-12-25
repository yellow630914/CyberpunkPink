// 引擎擋下的原因要不要換一句再給玩家看（fix-v017）。
// 引擎「開戰」丟的例外（放錯戰場的敵人、挑不到人、遭遇點寫了不存在的敵人……）包成「這場戰鬥開不起來（<例外的原文>）。」，括號裡是給寫資料的人看的：
// 帶著兵種的 id 與欄位名。玩家看不懂也做不了什麼，畫面換成一句話；原文記到 console（查問題用）。其他原因是引擎寫給玩家的，照原樣。

/** 戰鬥開不起來時給玩家看的一句 */
export const FIGHT_BROKEN = '這場戰鬥出了問題，現在打不了，先放著吧。'
/** 不是引擎擋下、是程式出錯時給玩家看的一句 */
export const STEP_BROKEN = '這一步出了問題，沒有做成。'

const FIGHT_RAW = /^這(?:場|裡的)戰鬥開不起來（[\s\S]*）。$/

/** 給玩家看的原因：戰鬥開不起來的換成 FIGHT_BROKEN（原文記到 console），其他照原樣。 */
export function playerReason(reason: string): string {
  if (!FIGHT_RAW.test(reason)) return reason
  console.error(reason)
  return FIGHT_BROKEN
}
