// 事件選項的「要付多少」（fix-v016 S7）：不論擲到哪一種成功程度都會扣錢的選項，回傳一定要付的那一筆（各種成功程度裡最少的）；有沒有金額門檻（need 的 money）分開標。
// 只有某幾種結果才扣的（例：失敗才賠）不回傳：那是選之前不該知道的。
import { isRecord } from '../../core'
import type { Degree } from '../../core'
import type { OptionDef } from './body'
import { outcomeList } from './body'

/** loss：沒有金額門檻、直接扣的（畫面寫「現金晶片 −30」）；沒有這個欄位的是要付得起才選得了的（「付 現金晶片 30」）。
 *  up_to：每一種結果都扣、金額不一樣時最多會扣的（畫面寫「付 現金晶片 30～80」；v0.1.7 F19）；金額都一樣就沒有這個欄位 */
export interface OptionPay { wallet: 'cash' | 'cred'; amount: number; up_to?: number; loss?: true }
type PayOption = Pick<OptionDef, 'need' | 'check' | 'outcomes'>

const WALLETS = ['cash', 'cred'] as const
const DEGREES: readonly Degree[] = ['critical', 'success', 'fail', 'fumble']

/** 這一組效果從這個錢包扣掉多少（沒扣是 0） */
const taken = (list: Array<Record<string, unknown>>, wallet: OptionPay['wallet']): number =>
  list.reduce((n, x) => (x.kind === wallet && typeof x.amount === 'number' && x.amount < 0 ? n - x.amount : n), 0)

const gated = (o: PayOption): boolean => [o.need].flat().some((c) => isRecord(c) && c.kind === 'money')

/** 選了這個選項、不論擲到哪一種成功程度都會扣的錢（各種成功程度裡最少的；最多的另寫 up_to）；不是每一種結果都扣的，是空的 */
function always(o: PayOption): OptionPay[] {
  const lists = (o.check !== undefined ? DEGREES : [null]).map((d) => outcomeList(o, d))
  return WALLETS.map((wallet) => {
    const all = lists.map((l) => taken(l, wallet))
    const [amount, most] = [Math.min(...all), Math.max(...all)]
    return { wallet, amount, ...(most > amount ? { up_to: most } : {}) }
  }).filter((p) => p.amount > 0)
}

/**
 * 這一段每個選項要寫出來的錢（順序照 options）：有金額門檻的寫一定要付的那一筆；沒有門檻的標 loss（直接扣，不夠時扣到 0），
 * 而且同一段裡要有別的選項不一定扣同一個錢包的錢才寫：每個選項都一定扣的（被搶光那種）選什麼都躲不掉，不寫。
 */
export function stagePays(options: readonly PayOption[]): OptionPay[][] {
  const all = options.map(always)
  return all.map((mine, i) => (gated(options[i]!) ? mine : mine
    .filter((p) => all.some((other) => !other.some((q) => q.wallet === p.wallet)))
    .map((p) => ({ ...p, loss: true as const }))))
}
