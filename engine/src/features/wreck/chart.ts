// L6 功能 wreck 的水道圖（CYBERSPACE 8.4 節「找水道」；最小版只有蚌殼市買一個來源）：
//   效果 reef_chart { reach, days }（ai: false，只有內建的來源收）：拿到一張水道圖，存在 state.ext.wreck.chart，到期失效。
//   商品是資料：設施種類（world 的 facility_type）多讀 reef_chart: { price, reach }；站在那一種設施上列「買水道圖」（條件 at_facility 問，城市的功能登記的；沒有人登記就沒有商店）。

import type { ContentEntry, Effect, GameState, Kernel, ReportDraft } from '../../core'
import { ActionBlocked, formatAmount } from '../../core'
import { ACTIONS, CHART_EFFECT, DAY_MINUTES, FACILITY_TYPE_KIND, OWNER, chartValid, isInt, isText, nowOf, readWreck, reefRules, wreckChange } from './model'
import { draftOf, resolveEffects } from './util'

interface ChartEffect extends Effect { reach: string; days: number }

/** 設施種類多讀的欄位。 */
export interface ChartDef {
  price: number
  reach: 'wall'
}

export function chartDefProblems(v: unknown): string[] {
  if (!(typeof v === 'object' && v !== null && !Array.isArray(v))) return ['reef_chart 要是 { price, reach }']
  const o = v as Record<string, unknown>
  const p: string[] = []
  if (!(isInt(o.price) && o.price >= 0)) p.push('reef_chart.price 要是 0 以上的整數（現金）')
  if (o.reach !== 'wall') p.push("reef_chart.reach 這一版只有 'wall'（貼牆）")
  for (const key of Object.keys(o)) if (key !== 'price' && key !== 'reach') p.push(`reef_chart.${key} 不是這個欄位（price、reach）`)
  return p
}

export function registerChart(k: Kernel): void {
  k.effects.register<ChartEffect>({
    kind: CHART_EFFECT, owner: OWNER, ai: false,
    validate: (raw) => [
      ...(raw.reach === 'wall' ? [] : ["reach 這一版只有 'wall'（貼牆）"]),
      ...(isInt(raw.days) && raw.days >= 1 && raw.days <= 30 ? [] : ['days 要是 1～30 的整數']),
      ...Object.keys(raw).filter((f) => f !== 'kind' && f !== 'asked' && f !== 'reach' && f !== 'days').map((f) => `${f}：沒有這個欄位（可以寫：reach、days）`),
    ],
    toChanges(e, ctx) {
      const w = readWreck(ctx.state)
      // 手上已經有一張還有效的：到期取兩者較晚的，短的不蓋掉長的
      const until = nowOf(ctx.state) + e.days * DAY_MINUTES
      w.chart = { reach: 'wall', until: chartValid(ctx.state, w) ? Math.max(w.chart!.until, until) : until }
      return [wreckChange(w)]
    },
    describe: (e) => `拿到一張水道圖：${e.days} 天內有效`,
  })
}

export interface ChartShop {
  type: string
  name: string
  price: number
  reach: 'wall'
}

/** 現在站的設施賣不賣水道圖（設施種類的 reef_chart；用條件 at_facility 問）。 */
export function chartShopHere(k: Kernel, state: GameState): ChartShop | null {
  if (!k.conditions.kinds().includes('at_facility') || !k.content.hasKind(FACILITY_TYPE_KIND)) return null
  const ctx = { state, stats: k.stats, timeRules: k.timeRules }
  for (const t of k.content.list<ContentEntry & { name?: unknown; reef_chart?: unknown }>(FACILITY_TYPE_KIND)) {
    if (t.reef_chart === undefined || chartDefProblems(t.reef_chart).length) continue
    if (!k.conditions.test({ kind: 'at_facility', types: [t.id] }, ctx)) continue
    const def = t.reef_chart as ChartDef
    return { type: t.id, name: isText(t.name) ? t.name : t.id, price: def.price, reach: def.reach }
  }
  return null
}

/** 現在買不買得了水道圖；能是 null。 */
export function buyBlock(k: Kernel, state: GameState): string | null {
  const shop = chartShopHere(k, state)
  if (!shop) return '這裡不賣水道圖（要站在蚌殼市的水道圖攤位上）。'
  const doing = k.activity.blockOf(state, `commit:${ACTIONS.buy}`)
  if (doing) return doing
  if (chartValid(state)) return '你手上已經有一張有效的水道圖了。'
  if (state.money.cash < shop.price) return `現金不夠：水道圖要 ${formatAmount(shop.price)}。`
  return null
}

/** 買水道圖（報告 reef.buy）：付現金、拿到 reef_chart 效果（三天）。不成立丟 ActionBlocked。 */
export function buyDraft(k: Kernel, state: GameState): ReportDraft {
  const block = buyBlock(k, state)
  const shop = chartShopHere(k, state)
  if (block || !shop) throw new ActionBlocked(block ?? '現在買不了水道圖。')
  const days = reefRules(k).chart_days
  const got = resolveEffects(k, state, [{ kind: CHART_EFFECT, reach: shop.reach, days }])
  if (!got.changes.length) throw new ActionBlocked(`水道圖給不出來：${got.skipped.join('、') || '沒有人登記 reef_chart'}`)
  const lines = [`你在${shop.name}買了一張貼牆的水道圖，${days} 天內有效。`]
  return draftOf(state, ACTIONS.buy, 'bought', `買了一張水道圖（${formatAmount(shop.price)}，${days} 天內有效）。`, [{ op: 'cash', delta: -shop.price }, ...got.changes], { lines })
}
