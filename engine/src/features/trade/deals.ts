// L6 功能 trade 的 AI 接縫：今天的優惠 flavor_shop（M7-ai-wiring-c；dev/adr/0027 第一、七節；TRADE 第 10 節；AI_TASKS 3.19、4.4 節；PROMPTS 5.8 節）。
//   填表 flavor_shop：介面進店時 Game.fillForms('flavor_shop', [店])（背景跑）；AI 從這種店的商品池（候選，最多 20 樣）挑 1～3 樣，各給 0～20% 的折扣、短標題與一句話。
//   只往上加：每一筆另外有 1 個，不換掉也不扣架上的貨（今天的清單、件數、賣掉幾個都照舊）；優惠存在 state.ext.trade.deals（跨日清掉；model.ts）。
//   買優惠：購物車那一列寫 deal: true（checkout.ts 的 dealBlock、planCheckout、checkout）；價錢只寫一處：model.ts 的 dealPrice。
// 暫定（等使用者決定；dev/work/M7-ai-wiring-c.md 第五節、dev/adr/0027 第九節題 E）：
//   - 只做「從目錄挑貨 ＋ 打折 ＋ 一句話」；TRADE 第 10 節的其他交易形式（付時間、付人情、拿零件、傳聞、旗標）還沒接。
//   - 每間店每天幾筆（DEALS_MAX）、折扣上限（DEAL_OFF_MAX）、候選幾個（DEAL_CANDIDATES）是程式常數，之後改成資料。
//   - AI 關著（或這張表被關掉）時今天沒有優惠：沒有模板的優惠（fallback 是 null）。
// 只驗格式與範圍，不看字的內容、不比對詞表。表是純函式（不改狀態、不推進亂數）。

import type { Change, FormFields, FormOut, GameState, IntentOption, Kernel } from '../../core'
import { hash32, isRecord } from '../../core'
import { blackVisible } from './black'
import { shopBlock } from './checkout'
import type { DealRow, ShopEntry, TradeItem } from './model'
import {
  OWNER, candidatesOf, categoryName, itemOf, marketMult, marketOf, quote, shopEntry, shopTypeOf, tradeChange, tradeOf, tradeRules, dealsToday,
} from './model'

/** 表的 id。 */
export const DEALS_FORM = 'flavor_shop'
/** 每間店每天最多幾筆（暫定；TRADE 第 10 節寫同人攤、黑市 5 筆，之後改成資料）。 */
export const DEALS_MAX = 3
/** 最多打幾折，單位是 %：價錢不會低於一般買價的 80%（暫定）。 */
export const DEAL_OFF_MAX = 20
/** 最多給 AI 幾個候選（暫定）。 */
export const DEAL_CANDIDATES = 20
export const DEAL_TITLE_MAX = 16
export const DEAL_LINE_MAX = 40

/**
 * 給 AI 的候選：這種店的商品池，只留（黑市照信譽）看得到的，照 hash32(存檔種子, 'trade/deals', 店, 第幾天, 物品 id) 由小到大（同值照 id），取前 DEAL_CANDIDATES 個。
 * 店查不到、種類查不到是空的。純函式。
 */
export function dealCandidates(k: Kernel, state: GameState, shop: string | ShopEntry): Array<TradeItem & { price: number }> {
  const entry = shopEntry(k, shop)
  const type = entry ? shopTypeOf(k, entry) : undefined
  if (!entry || !type) return []
  const seed = state.rng.seed
  const key = (it: TradeItem): number => hash32(seed, 'trade/deals', entry.id, state.time.day, it.id)
  return candidatesOf(k, type, entry.brand)
    .filter((it) => blackVisible(k, state, entry, it))
    .map((it) => ({ it, h: key(it) }))
    .sort((a, b) => a.h - b.h || (a.it.id < b.it.id ? -1 : a.it.id > b.it.id ? 1 : 0))
    .slice(0, DEAL_CANDIDATES)
    .map((x) => x.it)
}

const shopOf = (k: Kernel, ctx: unknown): ShopEntry | undefined => (isRecord(ctx) && typeof ctx.ref === 'string' ? shopEntry(k, ctx.ref) : undefined)

/** 店主叫什麼（沒有指定店主是 null）。 */
function keeperName(k: Kernel, shop: ShopEntry): string | null {
  if (!shop.owner) return null
  return k.content.get<{ id: string; name?: string }>('npc', shop.owner)?.name ?? shop.owner
}

export function registerDeals(k: Kernel): void {
  k.forms.define({
    id: DEALS_FORM, owner: OWNER, name: '今天的優惠', group: 'on_demand', size: 'S', submit: 'submit_deals', numbers: true,
    describe: '你替一間店決定今天的優惠：從 <candidates> 挑一到三樣，各給一個折扣（0～20%）、一個短標題與店主口吻的一句話。',
    rules: [
      '只能挑 <candidates> 裡的。',
      '同一樣只能一筆。',
      '照 <shop> 的店主與行情決定給多少折扣。',
      '一句話寫為什麼今天有、為什麼這個價。',
      '標題與一句話不要寫折扣的數字（幾折、減幾成、百分比）：折扣欄的數字由畫面顯示，兩邊寫得不一樣玩家會看不懂。',
    ],
    fields: (state, ctx): FormFields => {
      const shop = shopOf(k, ctx)
      const from: IntentOption[] = shop ? dealCandidates(k, state, shop).map((it) => ({ id: it.id, name: it.name })) : []
      return {
        deals: {
          type: 'rows', name: '今天的優惠', min: 1, max: DEALS_MAX,
          of: {
            item: { type: 'pick', name: '貨', from, min: 1, max: 1 },
            off: { type: 'int', name: '折扣（%）', min: 0, max: DEAL_OFF_MAX },
            title: { type: 'text', name: '標題', max: DEAL_TITLE_MAX },
            line: { type: 'text', name: '一句話', max: DEAL_LINE_MAX },
          },
        },
      }
    },
    input: (state, ctx) => {
      const shop = shopOf(k, ctx)
      if (!shop) return null
      // 今天不做你的生意、今天已經有優惠、沒有候選：問不了
      if (shopBlock(k, state, shop) !== null) return null
      if (dealsToday(state, shop.id).length > 0) return null
      const cands = dealCandidates(k, state, shop)
      if (cands.length === 0) return null
      const type = shopTypeOf(k, shop)!
      const rules = tradeRules(k)
      const district = k.content.get<{ id: string; name?: string }>('district', shop.district)?.name ?? shop.district
      const keeper = keeperName(k, shop)
      const market = Object.keys(marketOf(k, shop.district)).filter((c) => c in rules.categories).sort()
        .map((c) => `${categoryName(k, c)} ×${marketMult(k, shop.district, c)}`)
      return {
        sections: [
          ['shop', `${shop.name}（${type.name}，${district}）\n店主：${keeper ?? '沒有'}\n今天的行情：${market.length > 0 ? market.join('、') : '平常'}`],
          ['candidates', cands.map((it) => `${it.id}：${it.name}，一般價 ${quote(k, state, shop, it.id, 'buy').price}`).join('\n')],
        ],
        ...(shop.owner && state.actors[shop.owner] ? { who: [shop.owner] } : {}),
      }
    },
    // AI 不可用時今天沒有優惠（暫定：沒有模板的優惠）
    fallback: () => null,
    // 結構上的檢查：同一樣貨只能一筆
    refine: (_state, _ctx, out): string[] => {
      const rows = Array.isArray(out.deals) ? (out.deals as FormOut[]) : []
      const seen = new Set<string>()
      const dup = new Set<string>()
      for (const r of rows) {
        const id = Array.isArray(r.item) ? r.item[0] : undefined
        if (typeof id !== 'string') continue
        if (seen.has(id)) dup.add(id)
        seen.add(id)
      }
      return [...dup].map((id) => `「${itemOf(k, id)?.name ?? id}」只能有一筆優惠。`)
    },
    apply: (state, ref, out): Change[] => {
      const shop = shopEntry(k, ref)
      if (!shop) return []
      // 今天已經有優惠（又填了一次）：不蓋掉
      if (dealsToday(state, shop.id).length > 0) return []
      const rows: DealRow[] = []
      for (const r of Array.isArray(out.deals) ? (out.deals as FormOut[]) : []) {
        const item = Array.isArray(r.item) ? r.item[0] : undefined
        if (typeof item !== 'string' || typeof r.title !== 'string' || typeof r.line !== 'string' || typeof r.off !== 'number') continue
        rows.push({ item, off: Math.min(DEAL_OFF_MAX, Math.max(0, Math.round(r.off))), title: r.title, line: r.line, sold: false })
      }
      if (rows.length === 0) return []
      const trade = tradeOf(state)
      trade.deals = { ...trade.deals, [shop.id]: { day: state.time.day, rows } }
      return [tradeChange(state, trade, tradeRules(k).decay_recover)]
    },
  })
}
