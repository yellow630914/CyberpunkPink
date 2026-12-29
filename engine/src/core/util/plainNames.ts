// L1 純工具：名字本身是平常說話的字詞的人（「大家」「下一位」是流竄 AI 的自稱）。
// 光是話裡出現這幾個字不算提到他，要用引號括起來才算（v0.1.8 甲 11；商品那邊同樣的做法在 shell/ai/rewardFormat.ts 的 COMMON_WORDS）。
// 只列平常說話時常出現、單獨看不出是人名的；其餘的名字照舊比對。全部讀這一份：動態牆的 <names>（social/ai.ts）、話裡提到的人（npcs 的 mentionedIn）、
// 外殼的性別那幾行（shell/ai/people.ts）與名字的驗證（shell/texts.ts、formTask.ts）。純函式。

export const PLAIN_NAMES: ReadonlySet<string> = new Set([
  '大家', '您的', '都可以', '還沒好', '下一位', '再一口', '好多手', '初見', '新刊', '本台', '安可', '借過一下', '這杯我請', '到哪算哪', '今晚幾位', '請低頭', '請入座',
])
const QUOTES: ReadonlyArray<readonly [string, string]> = [['「', '」'], ['『', '』'], ['“', '”'], ['"', '"']]

/** 一個字的名字常常是別的詞的一部分（雷射、零件、路燈、蕾絲）：前後接著這些字的那一處不算提到他。 */
const PART_OF_WORD: Readonly<Record<string, RegExp>> = {
  零: /[歸百千第]零|零[件下號碎食錢售星一二三四五六七八九十]/g, 雷: /[莫地]雷|雷[射達鳥鳴聲電雨管諾]/g, 瑞: /[達葛諾]瑞|瑞[絲士斯]/g, 絲: /[蕾螺粉尼潔瑞鐵一塊色]絲|絲[質巾線襪綢]/g,
  燈: /[夜紅路街步檯吊聚光石車尾頭提海看碼應示告]燈|燈[光塔籠罩泡管海柱號箱牌火具]/g, 霜: /[冰糖風]霜/g, 嵐: /賭嵐/g, 宵: /[元通]宵|宵夜/g, 澄: /澄[清澈]/g, 葵: /向日葵/g,
}
const LATIN = /^[A-Za-z0-9]+$/

/**
 * 這段字提到這個名字嗎：平常說話的字詞要加引號才算；英文數字的名字前後不能接著英文數字（「Min」不認「maxMinutes」）；
 * 一個字的名字是別的詞的一部分時不算（「燈」不認「號碼燈」）；其餘原樣出現就算。任務的對象、話裡提到的人、請求的性別那幾行都用這一份。
 */
export const nameSaid = (text: string, name: string): boolean => {
  if (!text.includes(name)) return false
  if (PLAIN_NAMES.has(name)) return QUOTES.some(([a, b]) => text.includes(`${a}${name}${b}`))
  if (LATIN.test(name)) return new RegExp(`(?<![A-Za-z0-9])${name}(?![A-Za-z0-9])`).test(text)
  const part = PART_OF_WORD[name]
  return part ? text.replace(part, '').includes(name) : true
}

/** 這段字去掉「沒加引號的平常字詞」：之後照名字找人的就不會把「大家都走了」當成提到大家。 */
export const withoutPlain = (text: string): string => [...PLAIN_NAMES].reduce((t, n) => (t.includes(n) && !nameSaid(t, n) ? t.split(n).join('\n') : t), text)
