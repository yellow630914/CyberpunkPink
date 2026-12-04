// L6 功能 mech：每週的整備費（CRAFTING 15.2；COMBAT_SYSTEM 9.4「整備費」；ITEMS 14.6；dev/adr/0021 第三節、W84、W85；工單 M6-mech-garage）。
//
//   bill.collect  每一具各一行（id mech_upkeep:<機甲 id>）：<機甲名>整備（機師是主角）或 <人名>的<機甲名>整備（夥伴；W85），金額 ＝ 那一級每週的固定開銷 × 0.25 × 修理係數；
//                 取得（since）之後的第一個週一不收、第二個起收（W84）；機師是夥伴、而且不在名冊上時不收（離隊後不付、回隊不追溯補算）。
//                 被扣押（where: seized）的那一具不收。
//   器靈訂閱（崑崙）是 spirit.ts，掛在這同一組掛點的後面。
//   bill.settled  付了的（沒欠）upkeep_owed 歸 0；沒付成的 +1，最多 owed_max ÷ owed_cut 週（預設 3）；玩家停掉的與寬限中的不算欠、不動。
// 掛點 bill.collect、bill.settled 是 features/bills 宣告的：這裡只認名字與格式，不 import。

import type { Change, GameState, Kernel } from '../../core'
import { billableAt, frameName, mondayOf, nameOf, upkeepAmount } from './garage_common'
import { spiritLines, spiritSettled } from './spirit'
import { frameOf, mechRules, OWNER } from './model'
import { mechsOf } from './own'
import { mechStateOf, hullMax } from './ownview'
import type { MechUnit } from './own'

export const UPKEEP_PREFIX = 'mech_upkeep:'
export const upkeepId = (unit: string): string => `${UPKEEP_PREFIX}${unit}`

interface UpkeepLine {
  id: string
  owner: string
  name: string
  kind: 'due'
  amount: number
  order: number
  pay: 'cred'
  detail: string
}

interface SettledLine {
  id: string
  owner: string
  kind: string
  paid: number
  unpaid: number
  skipped?: true
  why?: string
}

/** 這一週（bills 的 week：第 week 個週一）要收的整備費：每一具一行。 */
export function upkeepLines(k: Kernel, state: GameState, week: number): UpkeepLine[] {
  const rules = mechRules(k)
  const monday = mondayOf(k, week)
  const out: UpkeepLine[] = []
  for (const m of mechsOf(state)) {
    // 機師不在、被扣押（M6-mech-gaps）、取得之後的第一個週一（W84）、夥伴離隊（W85）都不收：和器靈訂閱共用 billableAt
    if (!billableAt(k, state, m, monday)) continue
    const amount = upkeepAmount(k, m)
    if (amount <= 0) continue
    const name = frameName(k, m)
    const coef = frameOf(k, m.frame)?.repair_coef ?? 1
    out.push({
      id: upkeepId(m.id), owner: OWNER, name: m.pilot === state.pc ? `${name}整備` : `${nameOf(state, m.pilot)}的${name}整備`, kind: 'due', amount, order: rules.upkeep_order, pay: 'cred',
      detail: `${m.grade} 級每週的固定開銷 ${rules.upkeep_base[Math.max(0, Math.min(4, m.grade - 1))]} × ${rules.upkeep_rate} × 修理係數 ${coef}`,
    })
  }
  return out
}

/** 帳單結完：付了的歸 0、沒付成的欠一週（上限 owed_max ÷ owed_cut）。 */
export function upkeepSettled(k: Kernel, state: GameState, lines: SettledLine[]): Change[] {
  const rules = mechRules(k)
  const cap = rules.owed_cut > 0 ? Math.max(0, Math.floor(rules.owed_max / rules.owed_cut)) : 0
  const out: Change[] = []
  for (const l of lines) {
    if (l.owner !== OWNER || l.kind !== 'due' || !l.id.startsWith(UPKEEP_PREFIX) || l.skipped) continue
    const m = mechsOf(state).find((u: MechUnit) => upkeepId(u.id) === l.id)
    if (!m) continue
    const owed = l.unpaid > 0 ? Math.min(cap, m.upkeep_owed + 1) : 0
    if (owed === m.upkeep_owed) continue
    // 欠費改了上限：同一筆一起寫夾過的耐久與照新上限現算的狀態（ADR 0022 F2；B091）
    const next = { ...m, upkeep_owed: owed }
    const max = hullMax(k, state, next)
    const now = m.state === 'wrecked' || !m.overhauled ? m.durability_now : Math.min(m.durability_now, max)
    out.push({ op: 'mech.patch', id: m.id, patch: { upkeep_owed: owed, durability_now: now, state: mechStateOf(k, state, { ...next, durability_now: now }) } })
  }
  return out
}

/** 下個週一要付多少（給畫面的「每週的帳」）：取得那一週免的那一具回 0。week 是下一個週一。 */
export function upkeepDue(k: Kernel, state: GameState, m: MechUnit, week: number): number {
  return upkeepLines(k, state, week).find((l) => l.id === upkeepId(m.id))?.amount ?? 0
}

type AnyHook = (name: string, owner: string, fn: (payload: never) => unknown) => void

export function installUpkeep(k: Kernel): void {
  const on = k.hooks.on.bind(k.hooks) as unknown as AnyHook
  on('bill.collect', OWNER, (({ state, week }: { state: GameState; week: number }) => {
    // 整備費之後接器靈訂閱（spirit.ts）
    const lines = [...upkeepLines(k, state, week), ...spiritLines(k, state, week)]
    return lines.length > 0 ? lines : undefined
  }) as never)
  on('bill.settled', OWNER, (({ state, lines }: { state: GameState; lines: SettledLine[] }) => {
    const changes = [...upkeepSettled(k, state, lines), ...spiritSettled(state, lines)]
    return changes.length > 0 ? changes : undefined
  }) as never)
}
