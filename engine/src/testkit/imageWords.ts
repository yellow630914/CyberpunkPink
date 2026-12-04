// 測試基礎建設：生圖預設的用詞檢查（dev/work/M7-image-fix.md 第 2 項；DECISIONS 2026-12-04「生圖的負面提示詞」與「M7 第二批裁決」第 6 條）。
// 只給測試用：檢查**我們自己寫的預設**（程式裡的 DEFAULT_IMAGE_PROMPTS、engine/data/image/ 的 IMAGE_DEFAULTS）每一個字串值，
// 不寫年齡類（含未成年類）的詞、負面提示詞不寫血腥類的詞。
// 這不是送出前的詞表檢查：引擎不做（第二批裁決第 5 條），玩家的提示詞組與預處理的結果都不經過這裡。
// 清單只放一般的字典詞；寫在這裡是為了擋住它們出現在預設裡，不是給任何提示詞用的。

/** 年齡類的詞（英文照整個字比，不分大小寫；中文照字串比）。單獨的 girl、boy 也算；人數標籤（1girl、2girls、1boy、multiple girls 這類）可以用（使用者 2026-12-04 放寬）。 */
export const AGE_WORDS = /\b(?:ages?|aged|ageless|years?[- ]old|adults?|mature|young(?:er)?|youth(?:ful)?|old(?:er)?|elderly|child(?:ren|like)?|kids?|teen(?:s|age|ager)?|minors?|juvenile|underage|(?<!multiple )girls?|(?<!multiple )boys?|bab(?:y|ies)|infant|toddler|petite)\b|歲|年齡|年紀|年輕|年幼|年長|年老|老年|成年|成熟|幼|少女|少年|小孩|孩子|兒童|嬰/i

/** 血腥類的詞（負面提示詞的預設不放：第二批裁決第 6 條；H16 也不寫血腥的標籤）。 */
export const GORE_WORDS = /\b(?:blood(?:y)?|gore|gory|guro|wounds?|injur(?:y|ies|ed)|corpses?|dismember\w*|decapitat\w*)\b|血|傷口|屍/i

/** 一個值裡每一個字串（不看物件的鍵）碰到 re 的地方：`路徑：碰到的字`。空的就是沒有。 */
export function wordHits(value: unknown, re: RegExp, path = ''): string[] {
  if (typeof value === 'string') {
    const m = new RegExp(re.source, re.flags.replace('g', '')).exec(value)
    return m ? [`${path || '(root)'}：${m[0]}`] : []
  }
  if (Array.isArray(value)) return value.flatMap((v, i) => wordHits(v, re, `${path}[${i}]`))
  if (value && typeof value === 'object') return Object.entries(value as Record<string, unknown>).flatMap(([k, v]) => wordHits(v, re, path ? `${path}.${k}` : k))
  return []
}
