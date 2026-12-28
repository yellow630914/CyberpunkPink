// L1 純工具：名字本身是平常說話的字詞的人（「大家」「下一位」是流竄 AI 的自稱）。
// 光是話裡出現這幾個字不算提到他，要用引號括起來才算（v0.1.8 甲 11；商品那邊同樣的做法在 shell/ai/rewardFormat.ts 的 COMMON_WORDS）。
// 只列平常說話時常出現、單獨看不出是人名的；其餘的名字照舊比對。全部讀這一份：動態牆的 <names>（social/ai.ts）、話裡提到的人（npcs 的 mentionedIn）、
// 外殼的性別那幾行（shell/ai/people.ts）與名字的驗證（shell/texts.ts、formTask.ts）。純函式。

export const PLAIN_NAMES: ReadonlySet<string> = new Set([
  '大家', '您的', '都可以', '還沒好', '下一位', '再一口', '好多手', '初見', '新刊', '本台', '安可', '借過一下', '這杯我請', '到哪算哪', '今晚幾位', '請低頭', '請入座',
])
const QUOTES: ReadonlyArray<readonly [string, string]> = [['「', '」'], ['『', '』'], ['“', '”'], ['"', '"']]

/** 這段字提到這個名字嗎：平常說話的字詞要加引號才算，其餘原樣出現就算。 */
export const nameSaid = (text: string, name: string): boolean =>
  text.includes(name) && (!PLAIN_NAMES.has(name) || QUOTES.some(([a, b]) => text.includes(`${a}${name}${b}`)))

/** 這段字去掉「沒加引號的平常字詞」：之後照名字找人的就不會把「大家都走了」當成提到大家。 */
export const withoutPlain = (text: string): string => [...PLAIN_NAMES].reduce((t, n) => (t.includes(n) && !nameSaid(t, n) ? t.split(n).join('\n') : t), text)
