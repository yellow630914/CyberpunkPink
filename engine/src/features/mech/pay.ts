// L6 功能 mech：以機代酬（M7-economy-gaps；ITEMS 14.6 三、暫定）。回答 fixer 宣告的掛點 fixer.reward（phase offer；寫法照 unreg 的 answerReward）：
//   委託人的勢力在 mech_rule.routes.pay.by 裡、委託等級 ≥ grade_min、現金報酬不少於那台標售價（骨架價 × routes.auction.start_mult）的 ratio、擲過 chance（亂數 mech/pay/<種子>）、
//   主角還沒有機甲（mech_grant 會落空，所以沒有可以綁的機師就不回答，不給「拿來賣掉」的出口）→ 回答 { by: 'mech', label, cash_pct: 0, effects: [mech_grant] }：現金整份換成機體。
//   機體的級 ＝ 委託等級 − 1，最高 grade_cap（III），再夾到骨架的級；給的是已大修的整台（連核心），落在整備坑。by 預設空（內容之後補；不寫死骨架 id）。
// 玩家不能選（機率決定，簡報的報酬欄看得到）；結算時 mech_grant 照 fixer 的做法用內建的來源跑，機師那時已經有機甲就折成錢與武器（grant.ts 檔頭）。

import type { GameState, Kernel } from '../../core'
import { deriveRng } from '../../core'
import { frameOf, mechRules, plainFrameName } from './model'
import { framePrice } from './parts'
import { routePilots } from './routes'

export interface PayAsk {
  state: GameState
  phase: 'offer' | 'payout'
  fixer: string
  commission: { id: string; kind?: string; grade: number; employer?: string; reward?: number }
  seed: string
}

export interface PayAnswer {
  by: string
  label: string
  cash_pct: number
  effects: Array<Record<string, unknown> & { kind: string }>
}

const round = (n: number): number => Math.round(n + 1e-9)

/** 掛點 fixer.reward 的回答；不符合就是 undefined。 */
export function answerPay(k: Kernel, ask: PayAsk): PayAnswer | undefined {
  if (ask.phase !== 'offer') return undefined
  const rules = mechRules(k).routes
  const r = rules.pay
  const employer = ask.commission.employer
  if (employer === undefined || !Object.hasOwn(r.by, employer)) return undefined
  const grade = Math.floor(ask.commission.grade)
  if (!Number.isFinite(grade) || grade < r.grade_min) return undefined
  const frame = frameOf(k, r.by[employer]!)
  if (!frame) return undefined
  const price = round(framePrice(frame) * rules.auction.start_mult)
  const reward = ask.commission.reward
  if (reward === undefined || !(reward >= price * r.ratio)) return undefined
  const pc = ask.state.pc
  if (!pc || !routePilots(k, ask.state).some((p) => p.id === pc)) return undefined
  if (!deriveRng(ask.state.rng, `mech/pay/${ask.seed}`).chance(r.chance)) return undefined
  const out = Math.max(1, Math.min(grade - 1, r.grade_cap, frame.grade))
  return {
    by: 'mech', label: `一台${plainFrameName(frame)}（退役機，${out} 級，連核心，已大修）`, cash_pct: 0,
    effects: [{ kind: 'mech_grant', frame: frame.id, grade: out, pilot: '$pc', where: 'yard', overhauled: true }],
  }
}
