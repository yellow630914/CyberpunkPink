// L4 規則核心：遭遇的點數與照出戰人數縮減（ENEMIES 第 13 節；dev/adr/0075、0090）。
// 現實面（委託副本開一個階段的地圖，features/commission）與內海面（一趟網內的行程生成遭遇，features/netrun）共用這一份：
// 功能之間不互相 import，所以點數表與縮減的算法放在核心，兩邊各自決定「出戰人數」怎麼數、哪幾場要縮。
//
//   點數        雜兵 1、精英 2.5、首領 5（和 features/enemies/curve.ts 的 ENEMY_CURVE.points 同一張表；測試會比對）
//   預算        模板寫的那一組自己的點數 − 1.5 × 少的人數（不足四人才扣；四人以上不加敵人）
//   縮減        從尾巴往前砍，砍到總點數不超過預算為止；至少留一個；keep 標了的不砍

import type { UnitRank } from '../types'

/** 遭遇的點數（ENEMIES 第 13 節：雜兵 1、精英 2.5、首領 5）。 */
export const RANK_POINTS: Readonly<Record<UnitRank, number>> = { minion: 1, elite: 2.5, boss: 5 }
/** 預算是對幾個人的面算的 */
export const SQUAD_FULL = 4
/** 每少一個人，預算少幾點 */
export const SQUAD_POINTS_PER_MISSING = 1.5

/** 一組位階的點數合計。 */
export const encounterPoints = (ranks: readonly UnitRank[]): number => ranks.reduce((s, r) => s + RANK_POINTS[r], 0)

/** 出戰人數少於四人時，這一組遭遇的預算（base 是模板寫的點數）：每少一人 −1.5；四人以上不變（不加敵人）。可以是負的（至少留一個由縮減那邊保證）。 */
export const squadBudget = (base: number, squad: number): number => base - SQUAD_POINTS_PER_MISSING * Math.max(0, SQUAD_FULL - squad)

/**
 * 遭遇照人數縮減（執行時；不改模板）：從尾巴往前砍，砍到總點數不超過預算為止；至少留一個；不足四人才砍（四人以上原樣回傳）。
 * keep 標了的敵人（決定性的、模板指定一定要在的）不砍，只砍沒標的；全部都是必留的就停下。
 * 回傳留下來的（保持原本的順序）與預算。
 */
export function scaleEncounter<T extends { rank: UnitRank }>(foes: readonly T[], base: number, squad: number, keep?: (foe: T, index: number) => boolean): { foes: T[]; budget: number } {
  const budget = squadBudget(base, squad)
  const out = foes.map((foe, index) => ({ foe, index }))
  if (squad >= SQUAD_FULL) return { foes: [...foes], budget }
  let total = out.reduce((s, x) => s + RANK_POINTS[x.foe.rank], 0)
  for (let i = out.length - 1; i >= 0 && total > budget && out.length > 1; i--) {
    const x = out[i]!
    if (keep?.(x.foe, x.index)) continue
    total -= RANK_POINTS[x.foe.rank]
    out.splice(i, 1)
  }
  return { foes: out.map((x) => x.foe), budget }
}
