// 事件選項的「要付多少」（fix-v016 S7）：選項有金額門檻（need 的 money），而且不論擲到哪一種成功程度都會扣錢時，回傳一定要付的那一筆（各種成功程度裡最少的）。
// 只有某幾種結果才扣的（例：失敗才賠）不回傳：那是選之前不該知道的。
import { isRecord } from '../../core'
import type { Degree } from '../../core'
import type { OptionDef } from './body'
import { outcomeList } from './body'

export interface OptionPay { wallet: 'cash' | 'cred'; amount: number }

const WALLETS = ['cash', 'cred'] as const
const DEGREES: readonly Degree[] = ['critical', 'success', 'fail', 'fumble']

/** 這一組效果從這個錢包扣掉多少（沒扣是 0） */
const taken = (list: Array<Record<string, unknown>>, wallet: OptionPay['wallet']): number =>
  list.reduce((n, x) => (x.kind === wallet && typeof x.amount === 'number' && x.amount < 0 ? n - x.amount : n), 0)

/** 選了這個選項一定要付的錢；沒有金額門檻、或不是每一種結果都扣的，是空的 */
export function optionPay(o: Pick<OptionDef, 'need' | 'check' | 'outcomes'>): OptionPay[] {
  const gated = [o.need].flat().some((c) => isRecord(c) && c.kind === 'money')
  if (!gated) return []
  const lists = (o.check !== undefined ? DEGREES : [null]).map((d) => outcomeList(o, d))
  return WALLETS.map((wallet) => ({ wallet, amount: Math.min(...lists.map((l) => taken(l, wallet))) })).filter((p) => p.amount > 0)
}
