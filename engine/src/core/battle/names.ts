// L5 戰鬥：同名敵人的編號（0ky-B；dev/adr/0132）。
// 同一場戰鬥裡名字（編號前）相同的敵人有兩個以上時，每一個都接上編號：「保全 甲」「保全 乙」……（BattleUnit.nameMark，name 的結尾接「 甲」），
// 紀錄、敵卡、選項的按鈕都讀 name，就分得出是哪一個。單位只在兩個地方進戰鬥：開打（setup.ts）與戰鬥中叫人（run.callIn），兩邊各在 unit.ready 之後叫一次 markSameNames；
// 功能在 unit.ready 換掉的名字（敵人的雙形象）算進去。
//   - 編號照單位 id 的順序（f1、f2……）發；增援進來時，場上（含倒下、退出的）已經有一個同名、還沒編號的人，那一個補上「甲」，新來的接著編。
//   - 編了就不再改，也不收回：讀檔不重編（存檔裡的名字原樣），同一份戰鬥再叫一次 markSameNames 什麼都不變。
//   - 只編敵方：我方是角色（名字各不相同）。

import type { BattleState, BattleUnit } from '../types'
import { compareNatural } from '../util/compare'

/** 編號（天干）；超過十個的接著用數字（11、12……）。 */
export const NAME_MARKS = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸'] as const

const markAt = (i: number): string => NAME_MARKS[i] ?? String(i + 1)

/** 名字接上這個單位的編號（功能換掉單位顯示的名字時用，例：雙形象的敵人換成另一個形象的名字）。沒有編號原樣回傳。 */
export function markedName(u: Pick<BattleUnit, 'nameMark'>, name: string): string {
  return u.nameMark ? `${name} ${u.nameMark}` : name
}

/** 單位編號前的名字（沒有編號、或名字已經被換成不帶編號的，就是 name）。 */
export function unitBaseName(u: Pick<BattleUnit, 'name' | 'nameMark'>): string {
  const tail = u.nameMark ? ` ${u.nameMark}` : ''
  return tail && u.name.endsWith(tail) ? u.name.slice(0, -tail.length) : u.name
}

const idOrder = (a: BattleUnit, b: BattleUnit): number => compareNatural(a.id, b.id)

/**
 * 同名的敵人加編號（見檔頭）：照編號前的名字分組，兩個以上的那一組裡還沒有編號的人，照 id 的順序拿還沒用過的最前面的編號。
 * 已經有編號的不動（同一組裡兩個人帶著同一個編號時，id 後面的那個重編）；只有一個的不編。
 * 直接改 battle 裡的單位（開打與叫人都在提交報告之前，改的是這一步的戰鬥狀態）。
 */
export function markSameNames(battle: Pick<BattleState, 'units'>): void {
  const groups = new Map<string, BattleUnit[]>()
  for (const u of Object.values(battle.units)) {
    if (u.side !== 'foe') continue
    const base = unitBaseName(u)
    groups.set(base, [...(groups.get(base) ?? []), u])
  }
  for (const [base, list] of groups) {
    if (list.length < 2) continue
    const used = new Set<string>()
    const todo: BattleUnit[] = []
    for (const u of [...list].sort(idOrder)) {
      if (u.nameMark && !used.has(u.nameMark)) used.add(u.nameMark)
      else todo.push(u)
    }
    let next = 0
    for (const u of todo) {
      while (used.has(markAt(next))) next += 1
      u.nameMark = markAt(next)
      used.add(u.nameMark)
      u.name = markedName(u, base)
    }
  }
}
