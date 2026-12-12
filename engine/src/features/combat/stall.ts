// L6 功能 combat：打不下去的戰鬥要告訴玩家有出路（0in；COMBAT_SYSTEM 8.5 節「玩家可以自己結束一場打不下去的戰鬥」、AI_TASKS 第 4 步「戰鬥本身不因僵持結束」）。
// 內海的武器構裝全破損、現實的槍沒彈又打不到人……雙方都打不動時，以前戰鬥沒有任何提示（溫室首領 261 回合不分勝負），玩家只能自己想到要拔線或投降。
// 規格是「由玩家選」，所以這裡不替他結束戰鬥，只在戰鬥紀錄寫一行提示：每一輪開頭看一眼戰場（單位的生命、感載、餘韻、狀態、遮蔽的耐久、有沒有人退出），
// 跟上一輪一模一樣就算一個沒有進展的回合；連著 STALL_HINT_AT 輪沒有進展寫第一次，之後每 STALL_HINT_EVERY 輪再提醒一次。
// 記在這場戰鬥的 field（stall:sig 上一輪的戰場、stall:n 連著幾輪沒有進展），戰鬥結束就跟著不見，不進存檔以外的任何地方。

import type { BattleRun, Kernel } from '../../core'

const OWNER = 'combat'
/** 連著幾輪沒有進展就提醒（第一次）。 */
export const STALL_HINT_AT = 3
/** 提醒之後每隔幾輪再提醒一次。 */
export const STALL_HINT_EVERY = 10
export const STALL_SIG = 'stall:sig'
export const STALL_N = 'stall:n'
/** 戰鬥紀錄那一行的標籤（run.say 的 tag）。 */
export const STALL_TAG = 'stall'

/** 這一刻的戰場縮成一行字：兩次一樣就是這一輪什麼都沒變。 */
export function fieldSignature(run: BattleRun): string {
  const b = run.battle
  const units = Object.values(b.units).sort((x, y) => (x.id < y.id ? -1 : x.id > y.id ? 1 : 0)).map((u) =>
    [u.id, u.out ? 1 : 0, u.slot, u.hp?.now ?? '-', u.load?.now ?? '-', u.layers, u.statuses.map((s) => s.id).join('+')].join(':'))
  const cover = (['ally', 'foe'] as const).map((side) => b.cover[side].map((c) => `${c.level}.${c.hp}`).join(',')).join('|')
  const overlays = b.overlays.map((o) => `${o.id}:${o.down ? 1 : 0}`).join(',')
  return `${units.join(';')}#${cover}#${overlays}#${b.reserve.ally.length}/${b.reserve.foe.length}`
}

/** 戰鬥紀錄那一行的字（內海的出路叫拔線，現實叫脫離；兩邊都有投降）。 */
export const stallLine = (n: number): string =>
  `雙方已經連著 ${n} 輪沒有任何進展。打不下去的話，可以選「投降」結束這場戰鬥（算戰敗），內海也可以「拔線」、現實也可以「脫離」。`

export function registerStall(k: Kernel): void {
  k.battle.on('round.start', OWNER, ({ run, round }) => {
    const b = run.battle
    const sig = fieldSignature(run)
    const same = b.field[STALL_SIG] === sig
    const n = same ? Number(b.field[STALL_N] ?? 0) + 1 : 0
    b.field[STALL_SIG] = sig
    b.field[STALL_N] = n
    if (n >= STALL_HINT_AT && (n - STALL_HINT_AT) % STALL_HINT_EVERY === 0) run.say(stallLine(n), STALL_TAG, { round, quiet: n })
  })
}
