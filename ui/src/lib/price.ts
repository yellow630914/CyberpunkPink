/** 錢的顯示：千分位。價格的算法、拆解與收購價全在引擎的 features/trade（畫面看 stores/engine.ts 的 trade）。 */
export function fmt(n: number): string {
  return Math.round(n).toLocaleString('en-US')
}

/** 價差提示要的欄位（引擎的 RoutesHint 的子集） */
export interface RoutesLineIn { categoryName: string; best: { buy: { district: string; price: number }; sell: { district: string; price: number }; margin: number } | null }

/**
 * 商店的「價差」一行（0ip-M）。差價是引擎算的（賣價 − 買價）：
 * 大於 0 才寫「在 A 最便宜（買價），B 賣最好（賣價）」；等於 0（成人道具：最便宜 70、賣最好也 70）寫了兩個一樣的數字，「賣最好」沒有意義，改說沒有價差；小於 0 是搬了就虧，照實寫。
 * 括號裡的數字是各區的行情，不是這家店的標價（不含這家店的倍率與折扣），所以寫明「照各區行情」（fix-v016）。沒有最好的買處與賣處是 null（不寫）。
 */
export function routesLine(r: RoutesLineIn, districtName: (id: string) => string): string | null {
  const b = r.best
  if (!b) return null
  const cheap = `${districtName(b.buy.district)}最便宜（${fmt(b.buy.price)}）`
  const dear = `${districtName(b.sell.district)}賣最好（${fmt(b.sell.price)}）`
  if (b.margin > 0) return `價差（照各區行情）：${r.categoryName}在${cheap}，${dear}。`
  if (b.margin === 0) return `價差（照各區行情）：${r.categoryName}各區買進與賣出都差不多（${cheap.replace('最便宜', '買進最低')}、${dear.replace('賣最好', '賣出最高')}），搬去別區賣賺不到差價。`
  return `價差（照各區行情）：${r.categoryName}在${cheap}，${dear}；賣出的價錢比買進低，搬去賣是虧的。`
}
