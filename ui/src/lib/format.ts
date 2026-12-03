/**
 * 畫面上的數字格式（只排字，不算規則）：百分比與帶正負號的數字。
 * 負號一律用 −（U+2212），不用連字號 -。以前每個 view 檔各寫一份，符號還不一致。
 */

/** 機率或比例（0～1）→ 百分比，四捨五入到整數：0.456 → "46%" */
export const pct = (ratio: number): string => `${Math.round(ratio * 100)}%`

/** 機率或比例（0～1）→ 百分比，留一位小數：0.4567 → "45.7%" */
export const pct1 = (ratio: number): string => `${Math.round(ratio * 1000) / 10}%`

/** 已經是百分數的數字（引擎給 45 就是 45%）→ "45%"，四捨五入到整數 */
export const pctOf = (percent: number): string => `${Math.round(percent)}%`

/** 帶正負號的整數：3 → "+3"、-3 → "−3"、0 → "0"；千分位用逗號 */
export const signed = (n: number): string => (n > 0 ? `+${n.toLocaleString('en-US')}` : n < 0 ? `−${Math.abs(n).toLocaleString('en-US')}` : '0')
