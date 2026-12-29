// L6 功能 mech：敵方機甲的 AI（M6-mech-enemy；ENEMIES 11.3、4.3 節、dev/adr/0021 第二節與 W4、W7）。
// 只管 unit.ext.mech_ready.source 是 'enemy' 的單位（敵方機師），和己方被殘響接手的那一回合（u.autopilot，M6-mech-gaps）、玩家開自動戰鬥的時候（v0.1.9 H2；其餘時候己方由玩家操縱，啟動永遠是機師按的）。核心的 ai.step 掛點每一步之前問：回傳 true 就是這一步做完了，
// 沒做事回傳 false，核心接著用一般的 AI（挑目標、武器攻擊、換彈……）。行動都用 performAction 替單位做（花費、action.done 與玩家自己下的一樣）。
//
//   啟動  精英第 2 輪、首領第 1 輪（單位的 rank）；付不起（行動點）或啟動的條件不成立就不做，下一步／下一輪再問；機體開打前就有傷（mech_ready.durability_now）照樣啟動
//   換檔  （自由動作，每輪最多一次）開場在標準（open_deep 的招牌在啟動時開深，traits.ts）；機體耐久低於一半換深；機師的餘韻到承受層數 −1 時：骨架 brand 是 hizakura（緋櫻）換全、
//         starbelle（星旗）退淺，其餘不動
//   主砲  手上有 charge 特性的武器（沒被打掉）：標出對面相鄰兩格——兩格裡兩個人 4 分、一個人 2.5 分、沒人不充能；分數比武器攻擊的基準（2）高才充能（所以一定充能，除非
//         剛被打掉一隻武裝臂：下一個自己的回合不用）；充能的下一輪開火（mech.fire）。換到主砲用「換武器」（有 combat 的 swap 就花 1 點，沒有就直接換），充能之後換回別的武器，
//         免得一般的攻擊被「要用主砲齊射」擋下
//   逃生艙 機師第二次起每次過載之後擲 mech_rule.eject_chance（預設 50%）：不是契約人（沒有 contract 標籤）而且機甲還掛著時，中了就彈出（dropHull eject）並退出（fled）
//   不撤退 由單位來源給 neverFlee（enemies）

import type { BattleRun, BattleUnit, Kernel, SyncGear } from '../../core'
import { BATTLE_SLOTS, BattleBlocked, actionCost, otherSide, performAction, syncGearIndex, unitTag, unitsOf, wielded } from '../../core'
import { OWNER, frameOf, gearBlocks, gearOf, isMech, mechExt, mechRules, readyOf } from './model'
import { aiExt, peekAi } from './traits'

/** 武器攻擊的基準分（ENEMIES 4.3 節）：主砲的分數要比它高才充能。 */
export const BASELINE_ATTACK_SCORE = 2
/** 主砲的分數（ENEMIES 11.3）：兩格裡兩個人、只有一個人。 */
export const MAIN_GUN_SCORE = { two: 4, one: 2.5 } as const
/** 啟動的輪數：首領第 1 輪、精英第 2 輪（雜兵的機師不存在，照精英）。 */
export const ACTIVATE_ROUND = { boss: 1, elite: 2, minion: 2 } as const

const hasCharge = (w: { traits: string[] } | undefined): boolean => !!w?.traits.includes('charge')

/** 替單位做一個行動：行動存在、has 與 blocks 都過、付得起才做；做成回傳 true。 */
function doAction(run: BattleRun, u: BattleUnit, id: string, input: { pick?: Record<string, unknown> } = {}): boolean {
  const def = run.k.battle.getAction(id)
  if (!def || (def.has && !def.has(run, u)) || def.blocks?.(run, u).length) return false
  const full = { action: id, ...input }
  if (!run.canAfford(u, actionCost(run, u, def, full))) return false
  try {
    performAction(run, u, def, null, full)
  } catch (e) {
    if (e instanceof BattleBlocked) return false
    throw e
  }
  return !u.out
}

/** 手上換成第 index 把武器：有 swap（combat 的換武器）就走它（花 1 點），沒有就直接換（沒有花費）。做成回傳 true。 */
function wieldIndex(run: BattleRun, u: BattleUnit, index: number): boolean {
  if (index < 0 || index >= u.weapons.length || index === u.wield) return false
  if (run.k.battle.getAction('swap')) return doAction(run, u, 'swap', { pick: { weapon: index } })
  u.wield = index
  run.say(`${u.name} 換上${u.weapons[index]!.name}。`, 'swap', { unit: u.id, weapon: u.weapons[index]!.class }, u)
  return true
}

// ---- 啟動 ----

function tryActivate(run: BattleRun, u: BattleUnit): boolean {
  if (run.battle.round < ACTIVATE_ROUND[u.rank]) return false
  return doAction(run, u, 'mech.activate')
}

// ---- 換檔 ----

const GEAR_ORDER: SyncGear[] = ['shallow', 'standard', 'deep', 'full']

/** 這一步想換到哪一檔（沒有就是 null）：餘韻到承受層數 −1 時看牌子（緋櫻全、星旗淺），否則機體耐久低於一半換深（只往上換，不從全或深退回）。 */
function wantedGear(run: BattleRun, u: BattleUnit): SyncGear | null {
  const ready = readyOf(u)
  const frame = ready ? frameOf(run.k, ready.frame) : undefined
  const hull = u.hull!
  const cur = gearOf(u)
  if (u.layers >= u.layersMax - 1) {
    if (frame?.brand === 'hizakura') return cur === 'full' ? null : 'full'
    if (frame?.brand === 'starbelle') return cur === 'shallow' ? null : 'shallow'
  }
  if (hull.hp.now * 2 < hull.hp.max && syncGearIndex(cur) < syncGearIndex('deep')) return 'deep'
  return null
}

function tryShift(run: BattleRun, u: BattleUnit): boolean {
  const want = wantedGear(run, u)
  if (!want || !GEAR_ORDER.includes(want) || gearBlocks(run, u, want).length) return false
  return doAction(run, u, 'mech.shift', { pick: { gear: want } })
}

// ---- 主砲 ----

/** 主砲現在的分數與要標的格（n 是 1～3：第 n、n+1 格）：兩格裡兩個人 4、一個人 2.5、沒人 0。同分取小的 n。 */
export function mainGunScore(run: BattleRun, u: BattleUnit): { score: number; cells?: number } {
  const foes = unitsOf(run.battle, otherSide(u.side)).filter((t) => !t.out && t.slot >= 1)
  let best = { n: 0, count: 0 }
  for (let n = 1; n < BATTLE_SLOTS; n++) {
    const count = foes.filter((t) => t.slot === n || t.slot === n + 1).length
    if (count > best.count) best = { n, count }
  }
  if (best.count >= 2) return { score: MAIN_GUN_SCORE.two, cells: best.n }
  if (best.count === 1) return { score: MAIN_GUN_SCORE.one, cells: best.n }
  return { score: 0 }
}

/** 剛被打掉一隻武裝臂：被打掉那一刻之後的第一個自己的回合不用主砲（ENEMIES 11.3）。 */
const armJustLost = (u: BattleUnit): boolean => {
  const t = peekAi(u).arm_turn
  return t !== undefined && (u.uses.turns ?? 0) <= t + 1
}

/** 手上不是主砲的第一把能用的武器（沒被打掉）的位置；沒有回傳 -1。 */
const otherWeapon = (u: BattleUnit): number => u.weapons.findIndex((w) => !hasCharge(w) && !u.hull!.off?.includes(w.id))

function gunStep(run: BattleRun, u: BattleUnit): boolean {
  const off = u.hull!.off ?? []
  const gun = u.weapons.find((w) => hasCharge(w) && !off.includes(w.id))
  if (!gun) return false
  const ch = mechExt(u)?.charge
  const hand = wielded(u)
  if (ch) {
    const at = u.weapons.findIndex((w) => w.id === ch.weapon)
    if (ch.round >= run.battle.round) {
      // 這一輪才充好：把主砲收起來（下一輪再換回來開火），一般的攻擊才不會被「要用主砲齊射」擋下白花行動點
      const alt = otherWeapon(u)
      return hasCharge(hand) && alt >= 0 ? wieldIndex(run, u, alt) : false
    }
    // 充能的下一輪：換到那一把、開火；開不了（彈匣空了、淺檔）就交給一般的 AI（它會換彈）
    if (hand?.id !== ch.weapon) return wieldIndex(run, u, at)
    return doAction(run, u, 'mech.fire')
  }
  // 沒有充能：分數比武器攻擊的基準高才充能（一定要有彈匣、剛被打掉武裝臂時不用）
  const { score, cells } = mainGunScore(run, u)
  if (score > BASELINE_ATTACK_SCORE && cells !== undefined && !armJustLost(u) && (!gun.mag || gun.mag.now > 0)) {
    if (hand?.id !== gun.id) return wieldIndex(run, u, u.weapons.indexOf(gun))
    return doAction(run, u, 'mech.charge', { pick: { cells } })
  }
  // 不充能：主砲不拿在手上（一般的攻擊會被「要用主砲齊射」擋下）；彈匣空了的留給一般的 AI 換彈
  if (hasCharge(hand) && (!hand!.mag || hand!.mag.now > 0)) {
    const alt = otherWeapon(u)
    if (alt >= 0) return wieldIndex(run, u, alt)
  }
  return false
}

// ---- 掛點 ----

function aiStep(run: BattleRun, u: BattleUnit): boolean {
  if (u.out || run.over) return false
  const ready = readyOf(u)
  // 己方的機甲只在殘響接手的那一回合（u.autopilot；核心的 turn.control 的 auto）由 AI 打；而且只管已經啟動的（啟動永遠是機師按的）
  // 玩家開著自動戰鬥（control 還是 player，由 battleAuto 的 anyone 走到這裡）也一樣：不然手上的主砲只會一直被「要用主砲齊射」擋下（v0.1.9 H2）
  const takenOver = ready?.source === 'own' && (!!u.autopilot || u.control === 'player')
  if (!ready || (ready.source !== 'enemy' && !takenOver)) return false
  if (!u.hull) return takenOver || mechExt(u)?.used ? false : tryActivate(run, u)
  if (!isMech(u)) return false
  return tryShift(run, u) || gunStep(run, u)
}

export function installAi(k: Kernel): void {
  k.battle.on('ai.step', OWNER, ({ run, unit }) => aiStep(run, unit))

  // 逃生艙（W7）：機師第二次起每次過載之後擲一次；不是契約人、機甲還掛著時，中了就彈出（機甲當作損毀）、退出（等於撤退）
  k.battle.on('overload', OWNER, ({ run, unit }) => {
    const ready = readyOf(unit)
    if (!ready || ready.source !== 'enemy' || unit.out) return
    const ai = aiExt(unit)
    ai.overloads = (ai.overloads ?? 0) + 1
    if (ai.overloads < 2 || !isMech(unit) || unit.tags.includes('contract')) return
    if (run.rand() * 100 >= mechRules(run.k).eject_chance) return
    run.say(`${unitTag(unit)} 拉下逃生艙：機師從${unit.hull!.name}彈了出去，丟下機甲逃走。`, 'hull', { target: unit.id, eject: true }, unit)
    run.dropHull(unit, 'eject')
    run.setOut(unit, 'fled')
  })
}
