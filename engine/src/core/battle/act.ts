// L5 戰鬥：做一個行動（玩家的一步、AI 選的一步、功能替單位做的一步都走這裡）。
// 單獨一個檔：step.ts（對外的函式）與 ai.ts（敵人 AI）都要用它，放在這裡兩邊才不會互相 import。

import type { BattleInput, BattleTarget, BattleUnit } from '../types'
import { poolShort, wielded } from './field'
import type { BattleActionDef } from './registry'
import { actionCost, actionIcon, actionTags, flashBlock, hullBlock, noTagsBlock } from './registry'
import { STATUS_BREAK_ATTACK } from './rules'
import type { BattleRun } from './run'

/** 這一步做不成：原因一條一條列（給玩家看的句子）。狀態不變。 */
export class BattleBlocked extends Error {
  constructor(public readonly reasons: string[]) {
    super(reasons.join(' '))
    this.name = 'BattleBlocked'
  }
}

/**
 * 讓一個單位做一個行動：扣花費 → 行動本身 → 行動做完的掛點（action.done）。
 * 功能在掛點裡替單位做一個行動（招牌行動、劇本）也用它：花費的修正與「用掉幾次」才會和玩家自己做的一致。
 * 條件與目標合不合由呼叫的人先檢查；不夠付在這裡丟 BattleBlocked。收尾（監視、補位、結果：run.settle）由呼叫的人做。
 */
export function performAction(run: BattleRun, unit: BattleUnit, def: BattleActionDef, target: BattleTarget | null, input: BattleInput): void {
  // 花費可以看這一步選了什麼（替別人用道具比較貴）：照這一步實際的花費再檢查一次
  const cost = actionCost(run, unit, def, input)
  const flash = flashBlock(run, unit, cost)
  if (flash) throw new BattleBlocked([flash])
  // 機體的武器不能開火（停機、被打掉）：用武器攻擊一次的行動做不了（M6-core-hull）
  const jam = hullBlock(unit, def)
  if (jam) throw new BattleBlocked([jam])
  // 狀態不准做的行動（no_tags；0km-W1 G6-c）
  const banned = noTagsBlock(run, unit, def, input)
  if (banned) throw new BattleBlocked([banned])
  if (!run.canAfford(unit, cost)) {
    // 哪一池不夠就說哪一池（M7-skill-keys K2：用法各有價錢時，錢不夠也會走到這裡）
    const short = [
      ...(cost.ap > unit.ap.now ? [`行動點不夠（要 ${cost.ap} 點，現在 ${unit.ap.now} 點）。`] : []),
      ...Object.entries(cost).filter(([pool, v]) => pool !== 'ap' && v > (unit.pools[pool]?.now ?? 0)).map(([pool, v]) => poolShort(pool, v, unit.pools[pool]?.now ?? 0)),
    ]
    throw new BattleBlocked(short.length ? short : [`行動點不夠（要 ${cost.ap} 點，現在 ${unit.ap.now} 點）。`])
  }
  const base = def.cost(run, unit, input)
  // 標籤帶上行動自己的 costTags（用的是哪一類道具：item:medical），和問花費時的標籤一致；要在 def.run 之前問：用掉道具之後快取格可能空了
  const tags = actionTags(unit, def, input, run)
  // 行動開始時手上那一把（換武器會把它換掉；掛點要的是「這一步用的那一把」）
  const weapon = wielded(unit)
  run.spend(unit, cost)
  // 行動開始之前就帶著的狀態：做完之後 breaks_on 對到這個行動的標籤的結束（M7-DD7；這個行動自己給的不算）
  const carried = new Set(unit.statuses)
  // 行動本身與做完的掛點都帶著行動的標籤（這一下讓誰過載時，overload 的 tags 就是它們；M7-skill-keys K13）
  const from = run.beats.length
  run.withActing(unit, tags, () => {
    def.run(run, unit, target, input)
    run.k.battle.emit('action.done', { run, unit, action: def.id, tags, target, input, cost, base, ...(weapon ? { weapon } : {}) })
  })
  // 這個行動做出來的那幾拍（fx-1；Report.acts）：特效照行動的圖示分動作類型。只是紀錄，規則不看
  if (run.beats.length > from) run.acts.push({ unit: unit.id, action: def.id, icon: actionIcon(def), from, to: run.beats.length })
  // 「打出一擊」（STATUS_BREAK_ATTACK）在攻擊結算時就處理了：這裡只對行動的標籤
  if (!unit.out && !run.over) run.breakStatuses(unit, tags.filter((t) => t !== STATUS_BREAK_ATTACK), carried)
}
