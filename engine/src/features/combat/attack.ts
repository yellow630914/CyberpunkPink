// L6 功能 combat：攻擊類的行動（射擊、近戰、換彈、換武器、打遮蔽、監視）。COMBAT_SYSTEM 1.3 節與第 5 節。
// 只用核心的基本動作與唯讀的 BattleView；不碰 GameState。

import type { BattleActionDef, BattlePick, BattleTarget, BattleUnit, BattleView, BattleWeapon } from '../../core'
import { AI_SWAP_SCORE, BATTLE_SLOTS, BattleBlocked, aiCoverPlan, aiSwapTo, areaPick, areaSlots, distance, hostileSide, hostiles, hullWeaponBlock, otherSide, unitAt, unitTag, unitsOf, weaponFxOf, weaponHarms, wielded } from '../../core'
import type { AmmoItem } from './fx'
import { clearJam, isJammed } from './fx'

/**
 * 輕機槍掃射的壓制檢定 DC（COMBAT_SYSTEM 第 5 節；2026-12-02 使用者裁決 14 → 13）。武器 fx 的 suppress_dc（零件的「壓制 DC」、特殊彈）加在上面（M7-DD3，GD2）
 */
export const SWEEP_DC = 13

const OWNER = 'combat'
const MODES = ['meat']

const isMelee = (w: BattleWeapon | undefined): boolean => !!w?.traits.includes('melee')
const magEmpty = (w: BattleWeapon): boolean => !!w.mag && w.mag.now <= 0
/** 彈匣空了的原因（卡彈了要另外說）。 */
const emptyWhy = (w: BattleWeapon): string => (isJammed(w) ? '卡彈了，要先換彈。' : '彈匣空了，要先換彈。')

/**
 * 反應裡的一擊打不打得到（M7-DD4，GDD2-2 (b)；效果 attack 在 run.reacting 時問）：兩個人都要在場上；近戰武器要近身（距離 1，和近戰攻擊、監視同一條）；
 * 要花彈藥的（spend 沒寫或大於 0）彈匣要有（卡彈時彈匣已經清空，原因另外說）。射程是軟的（遠了只是命中變差，COMBAT_SYSTEM 2.2 節），不擋。
 * 打得到回傳 null，打不到回傳一句短的原因（紀錄那一拍括號裡的字）。
 */
export function reachBlock(u: BattleUnit, t: BattleUnit, w: BattleWeapon, spend?: number): string | null {
  if (u.out || u.slot < 1 || t.out || t.slot < 1) return '不在場上'
  if (isMelee(w)) return distance(u, t) !== 1 ? '近戰只能打近身' : null
  if ((spend === undefined || spend > 0) && magEmpty(w)) return isJammed(w) ? '卡彈了' : '彈匣空了'
  return null
}

/** 射擊與近戰共用的 AI 分數基準（ENEMIES 4.3 節）：命中率低於 35% 時 1，否則 2；打掩體裡的人，霰彈槍與重武器再 +0.5。 */
function attackScore(view: BattleView, u: BattleUnit, t: BattleUnit | null): number | null {
  const w = wielded(u)
  if (!t || !w) return null
  let score = view.hitChance(u, t) < 35 ? 1 : 2
  if (view.coverOf(t) === 2 && (w.class === 'shotgun' || w.class === 'heavy')) score += 0.5
  return score
}

/** 掃射做不到的原因（輕機槍才有；COMBAT_SYSTEM 第 5 節）：宣告（picks）與行動本身（run）共用。 */
const sweepBlocks = (w: BattleWeapon | undefined): string[] => (!w?.traits.includes('sweep') ? ['這把武器不能掃射。'] : w.mag && w.mag.now < 2 ? ['掃射要彈匣裡有 2 格。'] : [])

/** 瞄準過的射擊打帶機體的目標時可以指定的部位（M6-mech，W2；ENEMIES 11.1 節的四個）：id 與名字。 */
export const HULL_PART_IDS = [['arm', '武裝臂'], ['leg', '腿'], ['sensor', '感測頭'], ['link', '同步鏈路']] as const

/** pick.hull_part 的宣告：場上有帶機體（現實的機甲）的敵人才出現；選項只對那幾個目標適用，目標沒有機體時不用選。核心不解讀，由 mech 在 hull.hit 回答。 */
export function hullPartPick(view: BattleView, u: BattleUnit): BattlePick | null {
  const hulls = hostiles(view.battle, u).filter((t) => t.hull && (t.hull.track ?? 'hp') === 'hp')
  const targets: BattleTarget[] = hulls.map((t) => ({ unit: t.id }))
  if (!targets.length) return null
  // 部位的說明：讀第一個目標的機體寫的 parts（掛機體的功能寫；沒寫或找不到就沒有 hint）
  const parts = hulls[0]!.hull!.parts
  return {
    key: 'hull_part', label: '瞄準機甲的哪個部位', kind: 'choice', required: false,
    options: HULL_PART_IDS.map(([value, label]) => {
      const desc = parts?.find((p) => p.id === value)?.desc
      return { value, label, blocks: [], for: targets, ...(desc !== undefined ? { hint: { desc } } : {}) }
    }),
  }
}

/** run 讀的 pick.hull_part：認得的部位才收。 */
export const hullPartOf = (pick: Record<string, unknown> | undefined): string | undefined => HULL_PART_IDS.find(([id]) => id === pick?.hull_part)?.[0]

const shoot: BattleActionDef = {
  id: 'shoot', owner: OWNER, name: '射擊', desc: '用手上的槍打一個敵人，每打一槍消耗彈匣一格；狙擊槍的一槍要花 3 點行動點。',
  group: 'attack', icon: 'shoot', tags: ['weapon_attack'], order: 1, target: 'foe', modes: MODES,
  cost: (_v, u) => ({ ap: wielded(u)?.ap ?? 2 }),
  blocks: (_v, u) => {
    const w = wielded(u)
    if (!w) return ['手上沒有武器。']
    if (isMelee(w)) return ['手上是近戰武器，不能射擊。']
    if (magEmpty(w)) return [emptyWhy(w)]
    return []
  },
  targets: (view, u) => [
    // 這個回合被遠端操控的人（掛點 turn.control）打的是自己這一方的別人（hostiles）；平常就是對面
    ...hostiles(view.battle, u).map((t) => ({ target: { unit: t.id }, blocks: [] as string[], hint: { chance: view.hitChance(u, t), distance: distance(u, t) } })),
    ...view.battle.overlays.filter((o) => !u.puppet && o.side === otherSide(u.side) && !o.down).map((o) => ({ target: { overlay: o.id }, blocks: [] as string[] })),
  ],
  // 掃射（pick.sweep）：手上的武器能掃射才列出來；只能打人
  picks: (view, u): BattlePick[] => {
    const w = wielded(u)
    const out: BattlePick[] = []
    if (w?.traits.includes('sweep')) {
      const people: BattleTarget[] = hostiles(view.battle, u).map((t) => ({ unit: t.id }))
      out.push({ key: 'sweep', label: '掃射', kind: 'toggle', required: false, options: [{ value: true, label: '掃射：花彈匣 2 格；不管有沒有打中，目標要過定力豁免，沒過就被壓制', blocks: sweepBlocks(w), for: people }] })
    }
    // 每一槍都算瞄準過的武器（狙擊槍）：打機甲時可以指定部位
    const part = w?.traits.includes('aimed') ? hullPartPick(view, u) : null
    if (part) out.push(part)
    // 打相鄰兩格的武器（重武器原型；0km-W8a）：另外波及哪一格（pick.also）；目標在邊上不用選，在中間要選
    const also = areaPick(view, u, w, hostileSide(u))
    if (also) out.push(also)
    return out
  },
  // AI：武器打兩格而目標在中間時自己選 also（不選會被 areaSlots 擋下）——相鄰兩格裡站著敵人的那一格，一樣多選號碼小的；目標在邊上不用給
  aiPick: (view, u, t) => {
    const w = wielded(u)
    if (!t || w?.area?.cells !== 2 || t.slot < 1) return null
    if (t.slot === 1 || t.slot === BATTLE_SLOTS) return null
    const crowd = (s: number): number => {
      const v = unitAt(view.battle, t.side, s)
      return v && !v.out ? 1 : 0
    }
    return { also: crowd(t.slot + 1) > crowd(t.slot - 1) ? t.slot + 1 : t.slot - 1 }
  },
  run: (run, u, target, input) => {
    if (!target) return
    const sweep = input.pick?.sweep === true
    if (sweep) {
      if ('overlay' in target) throw new BattleBlocked(['掃射只能打人，不能打和人重疊的東西。'])
      const why = sweepBlocks(wielded(u))
      if (why.length) throw new BattleBlocked(why)
    }
    // 卡彈與炸膛（fx.on_use）、武器的附帶效果與特殊彈的欄位都在核心的 attack.before 掛點裡（打人與打掛著的東西一樣）
    if ('overlay' in target) {
      const o = run.battle.overlays.find((x) => x.id === target.overlay)
      if (o) run.attackOverlay(u, o)
      return
    }
    if (!('unit' in target)) return
    const t = run.unit(target.unit)
    const hullPart = hullPartOf(input.pick)
    // 打相鄰兩格的武器（0km-W8a）：另外波及的格子（沒有 area 是空的；pick.also 不合格丟 BattleBlocked）
    const slots = areaSlots(wielded(u), t.slot, input.pick?.also)
    const area = slots.length ? { area: { slots } } : {}
    if (!sweep) {
      run.attack(u, t, { ...(hullPart ? { hullPart } : {}), ...area })
      return
    }
    // 壓制的 DC 看開火的那一把（攻擊之前記下：卡彈、炸膛之後 fx 還在，但特殊彈打空會清掉）
    const gun = wielded(u)
    const dc = SWEEP_DC + (gun ? weaponFxOf(run.k.content, gun)?.suppress_dc ?? 0 : 0)
    const r = run.attack(u, t, { spend: 2, label: '掃射', tags: ['sweep'], ...(hullPart ? { hullPart } : {}), ...area })
    // 卡彈或炸膛：這一擊沒有打出去，也就沒有壓制
    if (r.cancelled !== undefined) return
    // 不管有沒有打中，目標還在場上就要過定力豁免，沒過就被壓制（核心的 run.sweepSave；內海的掃射也叫它，0km-W1 G4）；被波及的每一個人各擲一次
    run.sweepSave(t, dc, u)
    for (const s of r.splash ?? []) run.sweepSave(run.unit(s.unit), dc, u)
  },
  auto: (run, u, t) => {
    const w = wielded(u)
    if (!w || isMelee(w) || magEmpty(w)) return false
    run.attack(u, t, { label: '監視射擊', tags: ['watch'] })
    return true
  },
  aiScore: attackScore,
}

const melee: BattleActionDef = {
  id: 'melee', owner: OWNER, name: '近戰攻擊', desc: '用手上的近戰武器打一個近身的敵人，雙方都要站在第 1 格。',
  group: 'attack', icon: 'melee', tags: ['weapon_attack'], order: 2, target: 'foe', modes: MODES,
  cost: () => ({ ap: 2 }),
  blocks: (_v, u) => (isMelee(wielded(u)) ? [] : ['手上不是近戰武器。']),
  targets: (view, u) => hostiles(view.battle, u).map((t) => ({
    target: { unit: t.id },
    blocks: distance(u, t) !== 1 ? ['近戰只能打近身（雙方的第 1 格）。'] : [],
    hint: { chance: view.hitChance(u, t), distance: distance(u, t) },
  })),
  run: (run, u, target) => {
    if (!target || !('unit' in target)) return
    run.attack(u, run.unit(target.unit))
  },
  auto: (run, u, t) => {
    if (!isMelee(wielded(u)) || distance(u, t) !== 1) return false
    run.attack(u, t, { label: '監視攻擊', tags: ['watch'] })
    return true
  },
  aiScore: attackScore,
}

/** 快取格裡裝得進這把武器的特殊彈（物品有 ammo 欄位、fits 包含這把的類型、數量大於 0）。 */
function fittingAmmo(view: Pick<BattleView, 'k'>, u: BattleUnit, w: BattleWeapon): Array<{ id: string; qty: number; item: AmmoItem }> {
  const out = []
  for (const q of u.quick) {
    if (q.qty <= 0) continue
    const item = view.k.content.get<AmmoItem>('item', q.item)
    if (item?.ammo?.fits.includes(w.class)) out.push({ id: q.item, qty: q.qty, item })
  }
  return out
}

/** 快取格裡有、但裝不進這把武器的特殊彈（fits 不含這把的類型）。 */
function misfitAmmo(view: Pick<BattleView, 'k'>, u: BattleUnit, w: BattleWeapon): Array<{ id: string; qty: number; item: AmmoItem }> {
  const out = []
  for (const q of u.quick) {
    if (q.qty <= 0) continue
    const item = view.k.content.get<AmmoItem>('item', q.item)
    if (item?.ammo && !item.ammo.fits.includes(w.class)) out.push({ id: q.item, qty: q.qty, item })
  }
  return out
}

/** 這種彈裝不進這把武器的原因：寫出這種彈能用在哪些武器。 */
function misfitWhy(view: Pick<BattleView, 'k'>, w: BattleWeapon, item: AmmoItem): string {
  const names = (item.ammo?.fits ?? []).map((c) => view.k.content.get<{ id: string; name?: string }>('weapon_class', c)?.name ?? c)
  return `${item.name}裝不進${w.name}（只能用在${names.join('、')}）。`
}

const reload: BattleActionDef = {
  id: 'reload', owner: OWNER, name: '換彈', desc: '把手上這把武器的彈匣補滿；可以選快取格裡的一匣特殊彈，沒選就裝普通彈。',
  group: 'supply', icon: 'reload', order: 1, target: 'none', modes: MODES,
  cost: () => ({ ap: 1 }),
  // 換彈的標籤：讓「每回合第一次換彈不花行動點」這類減免（器靈）認得出來，不必認得行動的 id
  costTags: () => ['reload'],
  blocks: (view, u) => {
    const w = wielded(u)
    if (!w?.mag) return ['這把武器不用換彈。']
    // 彈匣是滿的：裝著特殊彈（可以換回普通彈）或快取格裡有合用的特殊彈（可以換彈種）時還是可以換
    return w.mag.now >= w.mag.max && !w.ammo && fittingAmmo(view, u, w).length === 0 ? ['彈匣是滿的。'] : []
  },
  // 裝哪一種彈（pick.ammo）：快取格裡 fits 包含手上這一把的類型的彈才列；可以不選（裝普通彈）
  picks: (view, u): BattlePick[] => {
    const w = wielded(u)
    if (!w?.mag) return []
    const list = fittingAmmo(view, u, w)
    // 快取格裡裝不進這把武器的特殊彈也列出來、灰掉寫原因（0ku-1：燃燒彈不能用在衝鋒槍，玩家只看到選單少一種）
    const others = misfitAmmo(view, u, w)
    if (!list.length && !others.length) return []
    return [{
      key: 'ammo', label: '裝哪一種彈', kind: 'choice', required: false,
      options: [
        ...list.map((x) => ({
          value: x.id, label: `${x.item.name} ×${x.qty}`,
          blocks: w.ammo === x.id && w.mag!.now >= w.mag!.max ? ['彈匣裡已經是這種彈，而且是滿的。'] : [],
          hint: { qty: x.qty },
        })),
        ...others.map((x) => ({
          value: x.id, label: `${x.item.name} ×${x.qty}`,
          blocks: [misfitWhy(view, w, x.item)],
          hint: { qty: x.qty },
        })),
      ],
    }]
  },
  run: (run, u, _t, input) => {
    const w = wielded(u)
    if (!w?.mag) return
    const want = input.pick?.ammo
    if (want === undefined) {
      if (w.mag.now >= w.mag.max && !w.ammo) throw new BattleBlocked(['彈匣是滿的。'])
      // 沒選：裝普通彈，原本裝著的特殊彈剩下的格數作廢
      w.mag.now = w.mag.max
      delete w.ammo
      clearJam(w)
      run.say(`${unitTag(u)} 換彈。`, 'reload', { unit: u.id }, u)
      return
    }
    const found = typeof want === 'string' ? fittingAmmo(run, u, w).find((x) => x.id === want) : undefined
    if (!found) throw new BattleBlocked(['快取格裡沒有裝得進這把武器的這種彈。'])
    if (w.ammo === found.id && w.mag.now >= w.mag.max) throw new BattleBlocked(['彈匣裡已經是這種彈，而且是滿的。'])
    // 用掉一件，彈匣裝滿；原本裝著的特殊彈剩下的格數作廢
    const slot = u.quick.find((q) => q.item === found.id)!
    slot.qty -= 1
    if (slot.qty <= 0) u.quick = u.quick.filter((q) => q.qty > 0)
    w.mag.now = w.mag.max
    w.ammo = found.id
    clearJam(w)
    run.say(`${unitTag(u)} 換彈，裝上${found.item.name}。`, 'reload', { unit: u.id, ammo: found.id }, u)
  },
  aiScore: (_v, u) => {
    const w = wielded(u)
    return !w?.mag ? null : w.mag.now === 0 ? 3 : w.mag.now === 1 && w.mag.max > 1 ? 1 : null
  },
}

/** 備用的武器（武器特性；fix-r52 E5）：內建的人類敵人只有打不傷無橋的人的武器時，資料在最後面補的那一把近戰。 */
const BACKUP_TRAIT = 'backup'

/**
 * AI 換上哪一把：核心的 aiSwapTo（手上這一把對每個人都打不出傷害）；另外，手上是備用的、原本的又有人打得傷了（有橋的人被救起來），換回原本的（fix-r52 E5）。
 */
function swapTo(view: BattleView, u: BattleUnit): number | null {
  if (wielded(u)?.traits.includes(BACKUP_TRAIT)) {
    const foes = hostiles(view.battle, u)
    const own = u.weapons.findIndex((w) => !w.traits.includes(BACKUP_TRAIT) && !hullWeaponBlock(u, w) && foes.some((t) => weaponHarms(view, w, t)))
    if (own >= 0) return own
  }
  return aiSwapTo(view, u)
}

const swap: BattleActionDef = {
  id: 'swap', owner: OWNER, name: '換武器', desc: '把手上的武器換成另一把；不指定的話換到下一把。',
  // AI（ENEMIES 4.3 節；0dd）：手上這一把對場上每個人都打不出傷害、身上另一把打得出時，換上那一把（swapTo）
  aiScore: (view, u) => (swapTo(view, u) === null ? null : AI_SWAP_SCORE),
  aiPick: (view, u) => {
    const to = swapTo(view, u)
    return to === null ? null : { weapon: to }
  },
  group: 'supply', icon: 'swap', order: 2, target: 'none', modes: MODES,
  cost: () => ({ ap: 1 }),
  // 手上只有「空手」（沒帶武器）時說清楚怎麼辦（0fu）：先去槍店買、到角色的「裝備」頁帶上；有一把武器時照舊
  blocks: (_v, u) => (u.weapons.length < 2 ? [(u.weapons.length === 1 && u.weapons[0]!.id === 'unarmed') ? '手上沒有武器，只能空手。戰鬥外到槍店買一把，再到角色的「裝備」頁帶上。' : '只有一把武器。'] : []),
  // 換上哪一把（pick.weapon：武器的位置）；不選就換到下一把
  picks: (_v, u): BattlePick[] => (u.weapons.length < 2 ? [] : [{
    key: 'weapon', label: '換上哪一把', kind: 'choice', required: false,
    options: u.weapons.map((w, i) => ({ value: i, label: w.name, blocks: i === u.wield ? ['這一把已經拿在手上。'] : [] })),
  }]),
  run: (run, u, _t, input) => {
    const want = input.pick?.weapon
    let to = (u.wield + 1) % u.weapons.length
    if (want !== undefined) {
      if (typeof want !== 'number' || !Number.isInteger(want) || want < 0 || want >= u.weapons.length || want === u.wield) throw new BattleBlocked(['沒有這把武器。'])
      to = want
    }
    u.wield = to
    const name = u.weapons[to]!.name
    run.say(`${unitTag(u)} ${name === '空手' ? '改用' : '換上'}${name}。`, 'swap', { unit: u.id, weapon: u.weapons[to]!.class }, u)
  },
}

/**
 * 近戰打遮蔽打不打得到這一格（COMBAT_SYSTEM 2.1 節；0dd）：只打得到對方第 1 格，而且自己要站在第 1 格（近身，和近戰攻擊一樣）。
 * 打得到回傳空的；槍不受這一條限制（射程是軟的）。
 */
function meleeCoverBlocks(u: BattleUnit, w: BattleWeapon, slot: number): string[] {
  if (!isMelee(w)) return []
  if (slot !== 1) return ['近戰只打得到對方第 1 格的遮蔽。']
  if (u.slot !== 1) return ['近戰要站在自己的第 1 格才打得到（近身）。']
  return []
}

/** 打遮蔽做不到的原因（不看目標）。機體停機、這一把被打掉也算（和用武器攻擊一樣）；近戰不看彈匣。 */
function hitCoverBlocks(u: BattleUnit): string[] {
  const w = wielded(u)
  if (!w) return ['手上沒有武器。']
  const hull = hullWeaponBlock(u, w)
  if (hull) return [hull]
  if (!isMelee(w) && magEmpty(w)) return [emptyWhy(w)]
  return []
}

const hitCover: BattleActionDef = {
  id: 'hit_cover', owner: OWNER, name: '打遮蔽', desc: '不打人，把攻擊打在敵人身前的遮蔽上，把它打壞。槍每一次花彈匣一格；近戰不花彈匣，只打得到對方第 1 格，自己也要站在第 1 格。',
  group: 'tactic', icon: 'cover', order: 2, target: 'foe_slot', modes: MODES,
  cost: () => ({ ap: 2 }),
  blocks: (_v, u) => hitCoverBlocks(u),
  targets: (view, u) => {
    const w = wielded(u)
    return view.battle.cover[otherSide(u.side)]
      .map((c, i) => ({ c, slot: i + 1 }))
      .filter(({ c }) => c.level > 0 && !c.soft)
      .map(({ slot }) => ({ target: { side: otherSide(u.side), slot }, blocks: w ? meleeCoverBlocks(u, w, slot) : [] }))
  },
  run: (run, u, target) => {
    const w = wielded(u)
    if (!w || !target || !('slot' in target)) return
    const reach = meleeCoverBlocks(u, w, target.slot)
    if (reach.length) throw new BattleBlocked(reach)
    // 槍：花彈匣一格，倍率加倍（至少 ×1）；近戰：不花彈匣，倍率 ×1。沒人站的格子由 hurtCover 再加倍
    if (!isMelee(w) && w.mag) w.mag.now = Math.max(0, w.mag.now - 1)
    const rolled = run.d6(w.dice)
    run.hurtCover(target.side, target.slot, rolled * (isMelee(w) ? 1 : Math.max(1, w.coverMult * 2)), u)
  },
  // AI（ENEMIES 4.3 節；0dd）：打不到任何人、對方第 1 格空著有遮蔽時 2.5；打得到的人命中率都低於 35% 時打命中率最高那個人那一格，2。挑法在核心的 aiCoverPlan
  aiScore: (view, u) => aiCoverPlan(view, u)?.score ?? null,
  aiTarget: (view, u) => {
    const p = aiCoverPlan(view, u)
    return p ? { side: p.side, slot: p.slot } : null
  },
  // 近戰站到第 1 格才打得到：那一格有遮蔽可打（第一種情形）時，位置分加上這一項，把他往前推（和制伏的 aiSlotScore 同一個做法）
  aiSlotScore: (view, u, slot) => (slot === 1 && isMelee(wielded(u)) ? aiCoverPlan(view, u, slot)?.score ?? 0 : 0),
}

const watch: BattleActionDef = {
  id: 'watch', owner: OWNER, name: '監視', desc: '到你的下一回合開始前，第一次有敵人站上暴露的格子，就自動朝他攻擊一次。',
  group: 'tactic', icon: 'watch', order: 3, target: 'none', modes: MODES,
  cost: () => ({ ap: 2 }),
  blocks: (_v, u) => (u.watch ? ['已經在監視了。'] : []),
  run: (run, u) => {
    u.watch = { action: isMelee(wielded(u)) ? 'melee' : 'shoot' }
    run.say(`${unitTag(u)} 進入監視：敵人一站上暴露的格子就攻擊。`, 'watch', { unit: u.id }, u)
  },
  aiScore: (view, u) => {
    if (!wielded(u)) return null
    const foes = unitsOf(view.battle, otherSide(u.side))
    // 監視等的是「有人站上暴露的格子」：對面全部都已經站在暴露格時等不到（fix-r52 E5），至少要有一個人現在有遮蔽才列入選項
    return foes.length > 0 && foes.some((t) => view.coverOf(t) > 0) && foes.every((t) => view.hitChance(u, t) < 35) ? 1.5 : null
  },
}

export const ATTACK_ACTIONS: BattleActionDef[] = [shoot, melee, reload, swap, hitCover, watch]
