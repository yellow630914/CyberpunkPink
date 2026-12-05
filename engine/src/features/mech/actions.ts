// L6 功能 mech：行動（現實戰場）——啟動、換檔、手動解除、主砲充能與齊射、開艙。
// COMBAT_SYSTEM 9.3、9.4 節；ENEMIES 11.1、11.2 節；dev/adr/0021 第二節、W3～W6、W13、W83；dev/adr/0014（icon、picks）。
// 灰掉的原因一條一個條件（完整的句子）。啟動的機體用核心的 run.mountHull 掛上（武器換成機甲的、拿下換回原本的都是核心做）。

import type { AttrId, BattleActionDef, BattlePick, BattleRun, BattleTarget, BattleUnit, BattleView, BattleWeapon, SyncGear } from '../../core'
import { AREA_TAG, BATTLE_SLOTS, BattleBlocked, SYNC_GEARS, distance, hostiles, otherSide, syncRuleOf, unitTag, unitsOf, wielded } from '../../core'
import {
  JAM_REASON, MAIN_GUN_TAG, MODES, OWNER, advancedBlock, backlashOf, durationOf, ensureExt, fistWeapon, frameOf, gearBlocks, gearOf, hullGrade, isJammed, isMech, mechExt, mechRules, readyOf,
  statOf, toBattleWeapon, weaponDefOf,
} from './model'
import type { MechExt, MechFrame, MechWeaponDef } from './model'
import { ownBlocks } from './loadout'
import { HULL_PARTS, hullPartDesc } from './hooks'

const NUM = ['零', '一', '兩', '三', '四']
const numWord = (n: number): string => NUM[n] ?? String(n)

/** 這場戰鬥的戰場標了「窄」：戰場（mode）或開打的 origin.ext 有 narrow: true（要地、副本裡的窄格）。 */
const isNarrow = (view: BattleView): boolean => (view.mode as unknown as { narrow?: unknown }).narrow === true || view.battle.origin.ext?.narrow === true

/** 場上現在啟動中的己方機甲（只算 side: ally 的；敵方不受名額管）。 */
const alliedMechs = (view: BattleView): number => Object.values(view.battle.units).filter((x) => x.side === 'ally' && !x.out && isMech(x)).length

/** 這個單位啟動不了的原因，一條一個條件（COMBAT_SYSTEM 9.4 節五項、W6）；空的就是啟動得了。 */
export function activateBlocks(view: BattleView, u: BattleUnit): string[] {
  const ready = readyOf(u)
  if (!ready) return ['沒有準備好的機甲。']
  const rules = mechRules(view.k)
  const out: string[] = []
  if (mechExt(u)?.used) out.push('這一場已經啟動過了。')
  else if (u.hull) out.push('身上已經有機體了。')
  const frame = frameOf(view.k, ready.frame)
  if (!frame) out.push(`查不到這具機甲的骨架（${ready.frame}）。`)
  if (ready.sync < ready.grade) out.push(`同步不夠：要 ${ready.grade}，你是 ${ready.sync}。`)
  // 己方的另外兩項：編隊、放在載具上的要先叫車（M6-mech-own）
  out.push(...ownBlocks(view, u, ready))
  if (ready.durability_now === 0) out.push('機甲損毀了，要大修。')
  if (u.side === 'ally' && alliedMechs(view) >= rules.ally_max) out.push(`場上已有${numWord(rules.ally_max)}具己方機甲。`)
  if (isNarrow(view)) out.push('這裡太窄，機甲進不來。')
  if (frame) for (const id of weaponIds(ready.weapons, frame)) if (!weaponDefOf(view.k, id)) out.push(`查不到機甲武器「${id}」。`)
  return out
}

/** 這一具掛的武器 id：mech_ready.weapons（沒寫用骨架的 stock），最多武器掛點那麼多件。 */
function weaponIds(weapons: string[] | undefined, frame: MechFrame): string[] {
  return (weapons ?? frame.stock ?? []).slice(0, frame.hardpoints[0])
}

/** 啟動：把機甲掛在機師身上（條件由呼叫的人先查）。 */
export function mountMech(run: BattleRun, u: BattleUnit): void {
  const ready = readyOf(u)
  const frame = ready ? frameOf(run.k, ready.frame) : undefined
  if (!ready || !frame) throw new Error(`${u.name} 沒有可以啟動的機甲`)
  const rules = mechRules(run.k)
  // 機體耐久（W83、ADR 0022 F2）：base ＝ 骨架耐久 ＋ 負的上限修正 ＋ 永久的加值 mech_hull_bonus（＝車庫的 hullMax）；
  // battle ＝ 只在這一場有效的加值 mech_hull_battle（機師「整備」的預備）。上限 ＝ base ＋ battle，現在 ＝ min(base, 存檔的耐久) ＋ battle（多出來的點數同時加在現在與上限上）
  const base = Math.max(1, frame.durability + (ready.max_cut ?? 0) + statOf(run, u, 'mech_hull_bonus'))
  const battle = statOf(run, u, 'mech_hull_battle')
  const max = Math.max(1, base + battle)
  const now = Math.max(1, Math.min(max, Math.min(base, ready.durability_now ?? base) + battle))
  const heavy = now * 2 < max
  const turns = Math.max(1, durationOf(frame.duration, ready.sync) + statOf(run, u, 'mech_turns_bonus') + (heavy ? rules.heavy_turns : 0))
  const armor = Math.max(0, Math.min(frame.armor_bonus, rules.armor_cap - u.armor))
  const seen = new Map<string, number>()
  const weapons: BattleWeapon[] = weaponIds(ready.weapons, frame).flatMap((id) => {
    const def = weaponDefOf(run.k, id) as MechWeaponDef | undefined
    if (!def) return []
    const n = (seen.get(id) ?? 0) + 1
    seen.set(id, n)
    return [toBattleWeapon(def, u, n > 1 ? `${id}@${n}` : id)]
  })
  const ext = ensureExt(u)
  for (const key of ['charge', 'em', 'stall', 'left', 'broke', 'shifted_round'] as const) delete ext[key]
  ext.parts = {}
  if (ready.source === 'own') ext.base = base
  ext.gear = 'standard'
  run.mountHull(u, {
    id: frame.id, name: frame.name, hp: { now, max }, armor, backlash: backlashOf(run, u, frame, 'standard', false), ap: frame.ap_bonus, turns,
    tags: ['machine', 'hull'], links: frame.links ?? 2, owner: OWNER, weapons: weapons.length ? weapons : [fistWeapon(rules, u)],
    ext: { gear: 'standard', grade: ready.grade, frame: frame.id, ...(ready.aux?.length ? { aux: [...ready.aux] } : {}) },
    // 四個部位的說明（畫面挑部位時看；combat 的 hullPartPick 讀第一個目標的 parts）
    parts: HULL_PARTS.map(([id, name]) => ({ id, name, desc: hullPartDesc(run.k, id) ?? '' })),
  })
  ext.used = true
}

/** 把機體的檔位換成這一檔，重算回灌（換檔與之後的反制共用；不檢查條件）。 */
export function setGear(run: BattleRun, u: BattleUnit, gear: SyncGear, o: { text?: string } = {}): void {
  const hull = u.hull
  if (!hull || hull.owner !== OWNER) return
  const frame = frameOf(run.k, String(hull.ext?.frame ?? ''))
  const from = gearOf(u)
  const ext = ensureExt(u)
  ext.gear = gear
  run.patchHull(u, { ext: { gear }, ...(frame ? { backlash: backlashOf(run, u, frame, gear, ext.em !== undefined) } : {}) })
  const rule = syncRuleOf(run.k.content).gears[gear]
  const pct = Math.round(hull.backlash * 100)
  run.say(o.text ?? `${unitTag(u)} 換到${rule.name}檔（回灌 ${pct}%）。`, 'hull', { target: u.id, gear, from, backlash: pct }, u)
}

const advanced = (view: BattleView, u: BattleUnit, id: string): string[] => {
  const why = advancedBlock(view, u, id)
  return why ? [why] : []
}

// ---- 啟動 ----

const activate: BattleActionDef = {
  id: 'mech.activate', owner: OWNER, name: '啟動機甲', desc: '把機甲穿在身上：多一條機體耐久，傷害先打在它上面；護甲加值、每回合多回行動點、換成機甲的武器。每場一次，持續「2＋同步」回合；機體歸零就損毀。',
  group: 'system', icon: 'mech', order: 6, target: 'none', modes: MODES,
  has: (_v, u) => readyOf(u) !== null,
  cost: (view) => ({ ap: mechRules(view.k).activate_ap }),
  blocks: (view, u) => activateBlocks(view, u),
  run: (run, u) => {
    const why = activateBlocks(run, u)
    if (why.length) throw new BattleBlocked(why)
    mountMech(run, u)
  },
}

// ---- 換檔 ----

const shiftedThisRound = (view: BattleView, u: BattleUnit): boolean => mechExt(u)?.shifted_round === view.battle.round

const shift: BattleActionDef = {
  id: 'mech.shift', owner: OWNER, name: '機甲換檔', desc: '換機甲的同步檔位：淺、標準、深、全。不花行動點，每輪一次，只能在自己的回合換；檔位決定檢定的加減與回灌的比例。',
  group: 'system', icon: 'mech_shift', order: 7, target: 'none', modes: MODES,
  has: (_v, u) => isMech(u),
  cost: () => ({ ap: 0 }),
  blocks: (view, u) => [...(isJammed(u) ? [JAM_REASON] : []), ...(shiftedThisRound(view, u) ? ['這個回合已經換過檔了。'] : [])],
  picks: (view, u): BattlePick[] => {
    const rule = syncRuleOf(view.k.content)
    return [{
      key: 'gear', label: '換到哪一檔', kind: 'choice', required: true,
      options: SYNC_GEARS.map((g) => ({ value: g, label: `${rule.gears[g].name}檔`, blocks: gearBlocks(view, u, g), hint: { check: rule.gears[g].check } })),
    }]
  },
  run: (run, u, _t, input) => {
    const want = input.pick?.gear
    if (typeof want !== 'string' || !(SYNC_GEARS as readonly string[]).includes(want)) throw new BattleBlocked(['要選換到哪一檔。'])
    const why = [...(shiftedThisRound(run, u) ? ['這個回合已經換過檔了。'] : []), ...gearBlocks(run, u, want as SyncGear)]
    if (why.length) throw new BattleBlocked(why)
    ensureExt(u).shifted_round = run.battle.round
    setGear(run, u, want as SyncGear)
  },
}

/**
 * 技能叫的換檔（M6-mech-skills，女武神：同步立刻換到最高檔）：不算這個回合的換檔次數、不花行動點；沒有人能自己選它（has 一律不成立），只有功能替單位做一步時從行動表上查來用。
 * 能不能換到那一檔照樣看 gearBlocks（同步等級、敏感度、骨架的上限、淺檔與干擾）。
 */
const shiftFree: BattleActionDef = {
  id: 'mech.shift_free', owner: OWNER, name: '機甲換檔（技能）', desc: '技能替機甲換檔：不算這個回合的換檔、不花行動點。玩家不能自己選它。',
  group: 'system', icon: 'mech_shift', order: 7, target: 'none', modes: MODES,
  has: () => false,
  cost: () => ({ ap: 0 }),
  blocks: (_view, u) => (isMech(u) ? [] : ['機甲還沒有啟動。']),
  run: (run, u, _t, input) => {
    const want = input.pick?.gear
    if (typeof want !== 'string' || !(SYNC_GEARS as readonly string[]).includes(want)) throw new BattleBlocked(['要選換到哪一檔。'])
    const why = gearBlocks(run, u, want as SyncGear)
    if (why.length) throw new BattleBlocked(why)
    setGear(run, u, want as SyncGear)
  },
}

// ---- 手動解除 ----

const release: BattleActionDef = {
  id: 'mech.release', owner: OWNER, name: '解除機甲', desc: '自己解除機甲：剩下的機體耐久保留，不算損毀（不用大修）；這一場不能再啟動。用來在機體快打爛時保住它。',
  group: 'system', icon: 'mech_release', order: 8, target: 'none', modes: MODES,
  has: (_v, u) => isMech(u),
  cost: (view) => ({ ap: mechRules(view.k).release_ap }),
  run: (run, u) => run.dropHull(u, 'manual'),
}

// ---- 主砲：充能與齊射 ----

const hasCharge = (w: BattleWeapon | undefined): w is BattleWeapon => !!w?.traits.includes('charge')
const isOff = (u: BattleUnit, w: BattleWeapon): boolean => !!u.hull?.off?.includes(w.id)

/** 充能的格：對面的相鄰兩格（第 n、n+1 格，n 是 1～3）。 */
const cellOptions = (): number[] => Array.from({ length: BATTLE_SLOTS - 1 }, (_, i) => i + 1)

const charge: BattleActionDef = {
  id: 'mech.charge', owner: OWNER, name: '主砲充能', desc: '替主砲充能一回合：標出對面相鄰的兩格，敵人看得到；下一個自己的回合才能開火，打的就是那兩格，人換走了就落空。',
  group: 'tactic', icon: 'mech_charge', order: 9, target: 'none', modes: MODES,
  has: (_v, u) => isMech(u) && u.weapons.some(hasCharge),
  cost: (view) => ({ ap: mechRules(view.k).charge_ap }),
  blocks: (view, u) => {
    const w = wielded(u)
    const out = [...advanced(view, u, 'mech.charge')]
    if (!hasCharge(w)) out.push('手上拿的不是主砲。')
    else {
      if (u.hull?.stalled) out.push('機甲停機了，武器不能用。')
      if (isOff(u, w)) out.push('這一件被打掉了。')
      if (mechExt(u)?.charge) out.push('主砲已經充能了。')
    }
    return out
  },
  picks: (_view, u): BattlePick[] => [{
    key: 'cells', label: '標出哪兩格', kind: 'choice', required: true,
    options: cellOptions().map((n) => ({ value: n, label: `${otherSide(u.side) === 'foe' ? '敵方' : '我方'}第 ${n}、${n + 1} 格`, blocks: [] })),
  }],
  run: (run, u, _t, input) => {
    const n = input.pick?.cells
    if (typeof n !== 'number' || !cellOptions().includes(n)) throw new BattleBlocked(['要選相鄰的兩格。'])
    const why = charge.blocks!(run, u)
    if (why.length) throw new BattleBlocked(why)
    const w = wielded(u)!
    const side = otherSide(u.side)
    ensureExt(u).charge = { side, cells: [n, n + 1], round: run.battle.round, weapon: w.id }
    run.say(`${unitTag(u)} 替${w.name}充能：${side === 'foe' ? '敵方' : '我方'}第 ${n}、${n + 1} 格被標出來了。`, 'hull', { target: u.id, charge: { side, cells: [n, n + 1] } }, u)
  },
}

/** 主砲現在開不了火的原因；空的就是開得了火。 */
function fireBlocks(view: BattleView, u: BattleUnit): string[] {
  const w = wielded(u)
  const out = [...advanced(view, u, 'mech.fire')]
  const ch: MechExt['charge'] = mechExt(u)?.charge
  if (!hasCharge(w)) return [...out, '手上拿的不是主砲。']
  if (!ch) out.push('主砲還沒有充能。')
  else if (ch.weapon !== w.id) out.push('充能的是另一把武器。')
  else if (ch.round >= view.battle.round) out.push('主砲充能中，要等到下一個自己的回合才能開火。')
  if (w.mag && w.mag.now <= 0) out.push('彈匣空了，要先換彈。')
  return out
}

const fire: BattleActionDef = {
  id: 'mech.fire', owner: OWNER, name: '主砲齊射', desc: '主砲對充能時標出的兩格開火，兩格裡的每個人各打一次；人已經換走了就落空。開火之後充能清掉。',
  group: 'attack', icon: 'mech_fire', tags: ['weapon_attack'], order: 3, target: 'none', modes: MODES,
  has: (_v, u) => isMech(u) && hasCharge(wielded(u)),
  cost: (_v, u) => ({ ap: wielded(u)?.ap ?? 2 }),
  blocks: (view, u) => fireBlocks(view, u),
  run: (run, u) => {
    const why = fireBlocks(run, u)
    if (why.length) throw new BattleBlocked(why)
    const w = wielded(u)!
    const ch = mechExt(u)!.charge!
    // 標出的格子裡現在站著的人（先抓好，打的時候有人被推走也照這一份打）
    const victims = unitsOf(run.battle, ch.side).filter((t) => ch.cells.includes(t.slot) && !t.out)
    delete mechExt(u)!.charge
    if (!victims.length) {
      if (w.mag) w.mag.now = Math.max(0, w.mag.now - 1)
      run.say(`${unitTag(u)} 的${w.name}打在空地上：標出的兩格已經沒有人了。`, 'hull', { target: u.id, fire: { side: ch.side, cells: ch.cells, hit: 0 } }, u)
      return
    }
    run.say(`${unitTag(u)} 的${w.name}對第 ${ch.cells[0]}、${ch.cells[1]} 格齊射！`, 'hull', { target: u.id, fire: { side: ch.side, cells: ch.cells, hit: victims.length } }, u)
    victims.forEach((t, i) => {
      if (u.out || t.out || t.slot < 1) return
      run.attack(u, t, { label: '主砲', spend: i === 0 ? 1 : 0, tags: [MAIN_GUN_TAG, 'blast', AREA_TAG] })
    })
  },
}

// ---- 開艙 ----

/** 這個人從現在的位置開不了這一具機甲的艙的原因，一條一個條件（W3）。 */
export function hatchBlocks(u: BattleUnit, t: BattleUnit): string[] {
  const out: string[] = []
  if (!isMech(t)) out.push('對方沒有穿機甲。')
  else {
    if (!t.hull!.stalled) out.push('對方的機甲沒有停機。')
    if (t.hull!.open) out.push('艙已經開了。')
  }
  if (distance(u, t) !== 1) out.push('要在近身：雙方都站第 1 格。')
  return out
}

const hatch: BattleActionDef = {
  id: 'mech.hatch', owner: OWNER, name: '開艙', desc: '撬開停機中機甲的艙蓋：要在近身，機械檢定對機甲等級的標準 DC；開了之後，傷害直接打在機師身上，直到機甲恢復。',
  group: 'tactic', icon: 'mech_hatch', order: 10, target: 'foe', modes: MODES,
  has: (view, u) => hostiles(view.battle, u).some(isMech),
  cost: (view) => ({ ap: mechRules(view.k).hatch_ap }),
  targets: (view, u) => hostiles(view.battle, u).filter(isMech).map((t) => ({
    target: { unit: t.id }, blocks: hatchBlocks(u, t), hint: { dc: mechRules(view.k).hatch_dc[hullGrade(t) - 1] },
  })),
  run: (run, u, target: BattleTarget | null) => {
    if (!target || !('unit' in target)) return
    const t = run.unit(target.unit)
    const why = hatchBlocks(u, t)
    if (why.length) throw new BattleBlocked(why)
    const skill = 'mechanics'
    const attr = ((run.k.content.get('skill', skill)?.attr as AttrId | undefined) ?? 'tech') as AttrId
    const { ok } = run.save(u, attr, skill, mechRules(run.k).hatch_dc[hullGrade(t) - 1]!, '開艙', [], ['hatch'])
    if (!ok) return
    run.patchHull(t, { open: true })
    run.say(`${unitTag(u)} 撬開了 ${unitTag(t)} 的${t.hull!.name}艙蓋：機師暴露了。`, 'hull', { target: t.id, open: true, by: u.id }, u)
  },
}

export const MECH_ACTIONS: BattleActionDef[] = [activate, shift, shiftFree, release, charge, fire, hatch]
