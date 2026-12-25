// 內海裡用手上那一把武器構裝打的技能（要害射擊、逼退、破冰、原樣奉還……）：武器用不了（破損、被干擾停用、檔位不夠）時技能也用不了。
// 用不了的原因只有一份，在 features/netcombat（攻擊、近戰、打牆、監視共用）；L6 的功能不互相 import，這裡問行動表上的「打牆」——
// 它的 blocks 就是「手上那一把用不了的原因」，不加別的條件。沒有裝 netcombat 的遊戲沒有這個行動，就沒有原因。

import type { BattleUnit, BattleView } from '../../core'
import { wielded } from '../../core'
import { layerOf } from './column'
import type { MeatDef } from './types'

const ASK = 'net_hit_wall'

/** 效果清單裡有沒有用手上那一把打的一擊；先把自己換檔的不算（檔位要換完才知道夠不夠）。 */
function swings(list: ReadonlyArray<Record<string, unknown>> | undefined): boolean {
  for (const e of list ?? []) {
    if (e.op === 'net.sync' && e.who === 'self') return false
    if (e.op === 'attack') return true
  }
  return false
}

/** 這一欄要用手上那一把武器構裝打，而那一把現在用不了的原因；用得了、不靠武器、不在內海是空的。 */
export function netWeaponBlocks(view: BattleView, u: BattleUnit, m: Pick<MeatDef, 'attack' | 'do' | 'choose'>): string[] {
  if (layerOf(view) !== 'net' || !wielded(u)) return []
  if (!(m.attack || swings(m.do) || m.choose?.some((c) => swings(c.do)))) return []
  return view.k.battle.getAction(ASK)?.blocks?.(view, u) ?? []
}
