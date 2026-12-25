// 功能寫給玩家看的規則說明裡，AI 用不到的那一句：副本的守備照人數縮減（features/commission/run.ts、features/netrun/start.ts）。
// 它接在摘要與結果裡，畫面與紀錄照舊；只有組請求時拿掉（L9 ⑤j：正文不會寫「預算 5 點」）。只認這兩句的寫法，別的字不動。
// 「守備只剩 N 個。」（連動或潛行扣掉幾組）也一樣：N 連監視器都算，正文照著寫成三個人（r56）。

const HEADCOUNT_CUT = /隊伍只有 \d+ 人，[^。]*照人數縮減[^。]*。|守備只剩 \d+ 個。/g

/** 拿掉守備照人數縮減的那一句；沒有這一句時原樣回傳。 */
export const withoutCutNote = (text: string): string => text.replace(HEADCOUNT_CUT, '')

/** 送進 <results> 的那幾行，n 是它在原本結果裡的行號（1 起算）：整行都是那一句的不送。 */
export const sentResults = (results: readonly string[]): Array<{ n: number; text: string }> =>
  results.flatMap((r, i) => {
    const text = withoutCutNote(r)
    return text === r || text.trim() !== '' ? [{ n: i + 1, text }] : []
  })
