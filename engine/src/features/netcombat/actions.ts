// L6 功能 netcombat：內海的行動表（CYBERSPACE 6.3 節；圈與順序照 UI 第 5 節）。每一個都是 modes: ['net']。
//   內環  攻擊 net_attack、近戰 net_melee
//   中環  回填 net_refill、換構裝 net_swap、腳本 net_script
//   外環  打牆 net_hit_wall（N11）、監視 net_watch
//   （技能圈的工具構裝在 tools.ts，換檔在 sync.ts；釘住、拔線、投降是下一張工單）
// 只用核心的基本動作（run.attack、hurtCover、spend…）與唯讀的 BattleView；RAM 的花費由行動的 cost 交給核心扣，行動自己不扣。

import type { BattleActionDef, BattlePick, BattleRun, BattleTarget, BattleTargetOption, BattleUnit, BattleView, ItemEntry, ItemUseDef, Kernel } from '../../core'
import { ALSO_PICK, BATTLE_SLOTS, BattleBlocked, actionCost, aiCoverPlan, areaPick, areaSlots, distance, itemUseFor, otherSide, unitAt, unitTag, unitsOf, weaponFxOf, wielded } from '../../core'
import { JAM_NAME, JAM_SLOTS, MODES, OWNER, brokenOf, constructLabel, isJamSlot, isJammed, netcombatRules } from './model'
import { gearOk, gearShort, jamParams, traitNum } from './construct'
import { traceOf } from './out'

/** 換構裝那個行動的名字（武器構裝破損的原因句也要叫得出它） */
const SWAP_NAME = '換構裝'

const isMelee = (w: { traits: string[] } | undefined): boolean => !!w?.traits.includes('melee')

/** 手上那一把武器構裝現在用不了的原因（沒有武器、被干擾停用、破損）：攻擊、近戰、打牆共用，一條一個條件。 */
function weaponBlocks(u: BattleUnit): string[] {
  const w = wielded(u)
  if (!w) return ['手上沒有武器構裝。']
  const out: string[] = []
  if (isJammed(u, 'weapon') && !w.traits.includes('jam_immune')) out.push('武器構裝被干擾停用了，這個回合不能攻擊。')
  const min = w.traits.find((t) => t.startsWith('min_gear:'))?.slice('min_gear:'.length)
  if (min && !gearOk(u, min)) out.push(`${constructLabel(w.name)}${gearShort(u, min)}。`)
  if (brokenOf(u).includes(w.id)) {
    // 身上還有沒破損的別把武器構裝：同一句裡告訴玩家可以換（0ho③；圓環灰掉的格子只看得到原因，不知道有路可走）
    const spare = u.weapons.some((o, i) => i !== u.wield && !brokenOf(u).includes(o.id))
    out.push(`${constructLabel(w.name)}破損了，戰鬥結束前用不了${spare ? `；身上還有別的武器構裝，可以用「${SWAP_NAME}」換一把` : ''}。`)
  }
  return out
}

/** 一次攻擊花的：行動點（武器自己寫的優先，沒有照規則表）與 RAM（武器的 pool.ram，沒寫 1）。 */
function weaponCost(u: BattleUnit, ap: number, ownAp = true): { ap: number; ram?: number } {
  const w = wielded(u)
  const ram = w ? (w.pool?.ram ?? 1) : 0
  return { ap: ownAp && w?.ap !== undefined ? w.ap : ap, ...(ram > 0 ? { ram } : {}) }
}

/** 攻擊與近戰共用的 AI 分數基準（現實的攻擊，ENEMIES 4.3 節）：命中率低於 35% 時 1，否則 2；打掩體裡的人，霰彈槍與重武器再 +0.5。 */
function attackScore(view: BattleView, u: BattleUnit, t: BattleUnit | null): number | null {
  const w = wielded(u)
  if (!t || !w) return null
  let score = view.hitChance(u, t) < 35 ? 1 : 2
  if (view.coverOf(t) === 2 && (w.class === 'shotgun' || w.class === 'heavy')) score += 0.5
  return score
}

/**
 * 內海掃射的壓制 DC 基準（同現實的 SWEEP_DC，COMBAT_SYSTEM 第 5 節；2026-12-02 使用者裁決 13）：L6 功能之間不互相 import，
 * 這裡照抄一份；武器 fx 的 suppress_dc 另外加上去。改現實的數字時兩邊一起改。
 */
const SWEEP_DC = 13

/** 掃射多花的 RAM（ITEMS 11.2 節洗版機：「攻擊時多花 1 點 RAM」；0km-plan G4）。 */
const SWEEP_RAM = 1

/** 干擾一次停用的幾類構裝各自的 pick 鍵：第一類 jam、第二類 jam2、第三類 jam3（jam_count 1～3；0km-W3）。 */
const JAM_PICK_KEYS = ['jam', 'jam2', 'jam3'] as const

/** 這一把武器干擾一次停用幾類（jam_count，現在生效的幾塊裡取最大；沒寫一類）。 */
const jamCountOf = (view: Pick<BattleView, 'k' | 'battle'>, u: BattleUnit): number => {
  const w = wielded(u)
  return w?.traits.includes('jam') ? Math.min(JAM_PICK_KEYS.length, jamParams(view.k, view.battle, u, w.id).count) : 0
}

/** 干擾的武器停用哪幾類（pick.jam、pick.jam2、pick.jam3；最多 jam_count 類）：沒選（AI、監視）是空的，由 attack.hit 當成武器。 */
function jamPicks(input: { pick?: Record<string, unknown> }, count: number): string[] {
  const out: string[] = []
  for (const key of JAM_PICK_KEYS.slice(0, Math.max(1, count))) {
    const v = input.pick?.[key]
    if (v === undefined) continue
    if (!isJamSlot(v)) throw new BattleBlocked([`沒有「${String(v)}」這一類構裝可以停用（可以選：${JAM_SLOTS.join('、')}）。`])
    out.push(v)
  }
  return out
}

// ---- 攻擊與近戰 ----

const attack: BattleActionDef = {
  id: 'net_attack', owner: OWNER, name: '攻擊', desc: '用手上的武器構裝攻擊一個敵人，花 RAM；狙擊型的構裝一擊要花 3 點行動點。',
  group: 'attack', icon: 'shoot', tags: ['weapon_attack'], order: 1, target: 'foe', modes: MODES,
  // 掃射（pick.sweep）多花 1 點 RAM
  cost: (view, u, input) => {
    const c = weaponCost(u, netcombatRules(view.k).ap.attack)
    return input?.pick?.sweep === true && wielded(u)?.traits.includes('sweep') ? { ...c, ram: (c.ram ?? 0) + SWEEP_RAM } : c
  },
  blocks: (_v, u) => [...weaponBlocks(u), ...(isMelee(wielded(u)) ? ['手上是近戰構裝，要用近戰攻擊。'] : [])],
  targets: (view, u) => [
    ...unitsOf(view.battle, otherSide(u.side)).map((t) => ({ target: { unit: t.id } as BattleTarget, blocks: [] as string[], hint: { chance: view.hitChance(u, t), distance: distance(u, t) } })),
    ...view.battle.overlays.filter((o) => o.side === otherSide(u.side) && !o.down).map((o) => ({ target: { overlay: o.id } as BattleTarget, blocks: [] as string[] })),
  ],
  // 干擾的武器：命中時停用哪一類構裝（武器、防護、工具）由攻擊的人選
  // 範圍（pick.also）：手上的構裝打相鄰兩格時另外波及哪一格；掃射（pick.sweep）：帶 sweep 特性的構裝才列（0km-W3）
  picks: (view, u): BattlePick[] => {
    const w = wielded(u)
    const out: BattlePick[] = []
    if (w?.traits.includes('jam')) {
      const options = JAM_SLOTS.map((s) => ({ value: s, label: `${JAM_NAME[s]}構裝`, blocks: [] as string[] }))
      out.push({ key: 'jam', label: '停用哪一類構裝', kind: 'choice', required: true, options })
      // 一次停用好幾類（jam_count）：第二類、第三類另外選，不選就只停用前面選的
      const count = jamCountOf(view, u)
      for (let i = 1; i < count; i++) out.push({ key: JAM_PICK_KEYS[i]!, label: `再停用哪一類構裝（第 ${i + 1} 類）`, kind: 'choice', required: false, options })
    }
    if (w?.traits.includes('sweep')) {
      const people: BattleTarget[] = unitsOf(view.battle, otherSide(u.side)).map((t) => ({ unit: t.id }))
      out.push({ key: 'sweep', label: '掃射', kind: 'toggle', required: false, options: [{ value: true, label: `掃射：多花 ${SWEEP_RAM} 點 RAM；不管有沒有打中，目標要過定力豁免，沒過就被壓制`, blocks: u.pools.ram && u.pools.ram.now < (weaponCost(u, 0).ram ?? 0) + SWEEP_RAM ? [`掃射要多花 ${SWEEP_RAM} 點 RAM，RAM 不夠。`] : [], for: people }] })
    }
    const also = areaPick(view, u, w)
    if (also) out.push(also)
    return out
  },
  // AI：武器打兩格而目標在中間時自己選 also（不選會被 areaSlots 擋下）——相鄰兩格裡站著敵人的那一格，一樣多選號碼小的；目標在邊上不用給（同現實的射擊，0km-W8a）
  aiPick: (view, u, t) => {
    if (!t || wielded(u)?.area?.cells !== 2 || t.slot < 1 || t.slot === 1 || t.slot === BATTLE_SLOTS) return null
    const crowd = (s: number): number => {
      const v = unitAt(view.battle, t.side, s)
      return v && !v.out ? 1 : 0
    }
    return { also: crowd(t.slot + 1) > crowd(t.slot - 1) ? t.slot + 1 : t.slot - 1 }
  },
  run: (run, u, target, input) => {
    const why = [...weaponBlocks(u), ...(isMelee(wielded(u)) ? ['手上是近戰構裝，要用近戰攻擊。'] : [])]
    if (why.length) throw new BattleBlocked(why)
    if (!target) return
    const w = wielded(u)!
    const jam = w.traits.includes('jam')
    const slots = jamPicks(input, jamCountOf(run, u))
    const sweep = input.pick?.sweep === true
    if (sweep) {
      if ('overlay' in target) throw new BattleBlocked(['掃射只能打人，不能打和人重疊的東西。'])
      if (!w.traits.includes('sweep')) throw new BattleBlocked(['這個構裝不能掃射。'])
    }
    if ('overlay' in target) {
      const o = run.battle.overlays.find((x) => x.id === target.overlay)
      if (o) run.attackOverlay(u, o, { spend: 0 })
      return
    }
    if (!('unit' in target)) return
    const t = run.unit(target.unit)
    // 打相鄰兩、三格的構裝（0km-W3）：另外波及的格子（沒有 area 是空的；pick.also 不合格丟 BattleBlocked）。一擊只擲一顆 d20，被波及的一擊由核心帶 splash 標籤
    const area = areaSlots(w, t.slot, input.pick?.[ALSO_PICK])
    const tags = jam && slots.length ? slots.map((s) => `jam:${s}`) : []
    const hit = { spend: 0, ...(area.length ? { area: { slots: area } } : {}) }
    if (!sweep) {
      run.attack(u, t, { ...hit, ...(tags.length ? { tags } : {}) })
      return
    }
    // 壓制的 DC 看開火的那一把（攻擊之前記下：破損、特殊效果之後 fx 可能不在）。多花的 1 點 RAM 在行動的 cost（input.pick.sweep）裡，核心已經扣了
    const dc = SWEEP_DC + (weaponFxOf(run.k.content, w)?.suppress_dc ?? 0)
    const r = run.attack(u, t, { ...hit, label: '掃射', tags: ['sweep', ...tags] })
    // 這一擊沒有打出去（被取消）就沒有壓制
    if (r.cancelled !== undefined) return
    // 不管有沒有打中，目標還在場上就要過定力豁免，沒過就被壓制（核心的 run.sweepSave；被波及的每一個人各擲一次）
    run.sweepSave(t, dc, u)
    for (const s of r.splash ?? []) run.sweepSave(run.unit(s.unit), dc, u)
  },
  // 監視觸發：不花行動點，RAM 照扣；扣不起（或武器用不了）就繼續等
  auto: (run, u, t) => autoAttack(run, u, t, attack, false),
  aiScore: attackScore,
}

/** 拿近戰構裝的人每往前一格加多少位置分（和釘住同一個數字；要蓋過偏好格 1、掩體最多 1.5 與換位的門檻 1.5）。 */
const MELEE_APPROACH = 4

const melee: BattleActionDef = {
  id: 'net_melee', owner: OWNER, name: '近戰攻擊', desc: '用手上的近戰構裝打一個近身的敵人，雙方都要站在第 1 格；花 RAM。',
  group: 'attack', icon: 'melee', tags: ['weapon_attack'], order: 2, target: 'foe', modes: MODES,
  cost: (view, u) => weaponCost(u, netcombatRules(view.k).ap.melee, false),
  blocks: (_v, u) => [...weaponBlocks(u), ...(wielded(u) && !isMelee(wielded(u)) ? ['手上不是近戰構裝。'] : [])],
  targets: (view, u) => unitsOf(view.battle, otherSide(u.side)).map((t) => ({
    target: { unit: t.id } as BattleTarget,
    blocks: distance(u, t) !== 1 ? ['近戰只能打近身（雙方的第 1 格）。'] : [],
    hint: { chance: view.hitChance(u, t), distance: distance(u, t) },
  })),
  run: (run, u, target) => {
    const why = [...weaponBlocks(u), ...(wielded(u) && !isMelee(wielded(u)) ? ['手上不是近戰構裝。'] : [])]
    if (why.length) throw new BattleBlocked(why)
    if (!target || !('unit' in target)) return
    const jam = wielded(u)!.traits.includes('jam')
    run.attack(u, run.unit(target.unit), { spend: 0, ...(jam ? { tags: ['jam:weapon'] } : {}) })
  },
  auto: (run, u, t) => autoAttack(run, u, t, melee, true),
  aiScore: attackScore,
  // 對方第 1 格有人時，越靠近第 1 格位置分越高：槍構裝破損、只剩近戰而偏好站後排的敵人要自己走上來，不然整場打不到人（換位一次一格，所以每一格都要給）
  aiSlotScore: (view, u, slot) => (isMelee(wielded(u)) && unitsOf(view.battle, otherSide(u.side)).some((t) => t.slot === 1) ? MELEE_APPROACH * (BATTLE_SLOTS - slot) : 0),
}

/** 監視觸發的那一擊：不花行動點，RAM 照常花；武器用不了、RAM 不夠、近戰打不到（不在近身）都不攻擊，監視留著。 */
function autoAttack(run: BattleRun, u: BattleUnit, t: BattleUnit, def: BattleActionDef, wantMelee: boolean): boolean {
  const w = wielded(u)
  if (!w || weaponBlocks(u).length || isMelee(w) !== wantMelee) return false
  if (wantMelee && distance(u, t) !== 1) return false
  const cost = actionCost(run, u, def)
  const ram = cost.ram ?? 0
  if (ram > 0 && (u.pools.ram?.now ?? 0) < ram) return false
  if (ram > 0) run.spend(u, { ram })
  const jam = w.traits.includes('jam')
  run.attack(u, t, { spend: 0, label: wantMelee ? '監視攻擊' : '監視射擊', tags: jam ? ['watch', 'jam:weapon'] : ['watch'] })
  return true
}

// ---- 回填、換構裝、腳本 ----

const ramRoom = (u: BattleUnit): number => (u.pools.ram ? u.pools.ram.max - u.pools.ram.now : 0)

const refill: BattleActionDef = {
  id: 'net_refill', owner: OWNER, name: '回填', desc: '把 RAM 補回 2 點（技能與構裝可以多補）；沒有彈匣，RAM 是內海的能量。',
  group: 'supply', icon: 'refill', order: 1, target: 'none', modes: MODES,
  cost: (view) => ({ ap: netcombatRules(view.k).ap.refill }),
  blocks: (_v, u) => (!u.pools.ram ? ['沒有 RAM 可以補。'] : ramRoom(u) <= 0 ? ['RAM 是滿的。'] : []),
  run: (run, u) => {
    const p = u.pools.ram
    if (!p) throw new BattleBlocked(['沒有 RAM 可以補。'])
    const want = Math.max(0, netcombatRules(run.k).refill + run.mods('refill', u).reduce((s, x) => s + x.value, 0))
    const got = Math.min(p.max - p.now, want)
    p.now += got
    run.say(`${unitTag(u)} 回填：RAM +${got}。`, 'support', { unit: u.id, ram: got }, u)
  },
  // RAM 不夠打一下的時候，回填的分數提高（和現實的換彈一樣：空了 3 分）
  aiScore: (view, u) => {
    const w = wielded(u)
    if (!u.pools.ram || !w) return null
    const need = (actionCost(view, u, attack).ram ?? 0)
    return u.pools.ram.now < need ? 3 : null
  },
}

/** 這一把武器構裝檔位不夠（min_gear）現在拿起來也用不了：換上去之前就擋（0ku-1）。回傳原因句，夠用回 undefined。 */
function gearLockOf(u: BattleUnit, w: { name: string; traits: string[] }): string | undefined {
  const min = w.traits.find((t) => t.startsWith('min_gear:'))?.slice('min_gear:'.length)
  return min && !gearOk(u, min) ? `${constructLabel(w.name)}${gearShort(u, min)}，現在換上去也用不了。` : undefined
}

const swap: BattleActionDef = {
  id: 'net_swap', owner: OWNER, name: SWAP_NAME, desc: '把手上拿的武器構裝換成另一個；不指定的話換到下一個能用的（破損的、檔位不夠的跳過）。',
  group: 'supply', icon: 'swap', order: 2, target: 'none', modes: MODES,
  cost: (view) => ({ ap: netcombatRules(view.k).ap.swap }),
  blocks: (_v, u) => (u.weapons.length < 2 ? ['只有一個武器構裝。'] : u.weapons.every((w, i) => i === u.wield || brokenOf(u).includes(w.id)) ? [u.weapons.length === 2 && !brokenOf(u).includes(wielded(u)?.id ?? '') ? '身上另一個武器構裝破損了，手上這個還能用。' : '其他的武器構裝都破損了。']
    : u.weapons.every((w, i) => i === u.wield || brokenOf(u).includes(w.id) || gearLockOf(u, w)) ? ['其他的武器構裝檔位不夠，現在換不上去（先在技能圈換檔）。'] : []),
  // 身上一共兩個時換過去的只有另一個、沒有東西可選：不出選項，介面直接送出（0i9；按下去要馬上換，不是先停在選單上）。
  // 檔位不夠的構裝算在選項裡（0kx-A：要深檔的審判、懺悔被默默跳過，玩家看不到、也沒有地方指定）：它們灰掉並寫原因，所以有的時候要列出來。
  // 三個以上時手上這一個還能用就列（破損的也算；v0.1.6 S4）：不列的話，換好之後再按一次會不問就換走、白花行動點
  picks: (_v, u): BattlePick[] => (u.weapons.length < 3 || (brokenOf(u).includes(wielded(u)?.id ?? '') && u.weapons.filter((w) => !brokenOf(u).includes(w.id)).length < 2) ? [] : [{
    key: 'weapon', label: '換上哪一個', kind: 'choice', required: false,
    options: u.weapons.map((w, i) => ({ value: i, label: w.name, blocks: i === u.wield ? ['這一個已經拿在手上。'] : brokenOf(u).includes(w.id) ? ['這一個破損了，戰鬥結束前用不了。'] : gearLockOf(u, w) ? [gearLockOf(u, w)!] : [] })),
  }]),
  run: (run, u, _t, input) => {
    const broken = brokenOf(u)
    const want = input.pick?.weapon
    let to: number | undefined
    if (want !== undefined) {
      if (typeof want !== 'number' || !Number.isInteger(want) || want < 0 || want >= u.weapons.length || want === u.wield) throw new BattleBlocked(['沒有這個構裝。'])
      if (broken.includes(u.weapons[want]!.id)) throw new BattleBlocked(['這一個破損了，戰鬥結束前用不了。'])
      const lock = gearLockOf(u, u.weapons[want]!)
      if (lock) throw new BattleBlocked([lock])
      to = want
    } else {
      for (let i = 1; i < u.weapons.length; i++) {
        const at = (u.wield + i) % u.weapons.length
        if (!broken.includes(u.weapons[at]!.id) && !gearLockOf(u, u.weapons[at]!)) {
          to = at
          break
        }
      }
    }
    if (to === undefined) throw new BattleBlocked(['其他的武器構裝都破損了，或檔位不夠。'])
    u.wield = to
    run.say(`${unitTag(u)} 換上${constructLabel(u.weapons[to]!.name)}。`, 'swap', { unit: u.id, weapon: u.weapons[to]!.class }, u)
  },
  // 手上的武器構裝破損了、身上還有沒破損的別的構裝：先換（B023；分數比攻擊 2 高，破損的攻擊本來就灰掉，不換就整場不再出手）
  aiScore: (_view, u) => {
    const w = wielded(u)
    if (!w || !brokenOf(u).includes(w.id)) return null
    return u.weapons.some((x, i) => i !== u.wield && !brokenOf(u).includes(x.id) && !gearLockOf(u, x)) ? 2.5 : null
  },
}

// 腳本：快取格裡帶進來的一次性程式（物品的 use）。做法同現實的使用道具：用掉一支、效果照 use.effects、對誰用看 use.target。
// 用的是這個戰場的那一份（核心的 itemUseFor：use.net 那一層，或沒有那一層時的 use 本身；0km-FU2-net），用不了的不列。
// 單位的快取格有兩個來源：甲板帶的腳本（features/deck），與快取格裡這個戰場用得上的消耗品（features/gear，例：雜訊包，沒有甲板也帶得進來；M6-data-seams）
type Script = { slot: { item: string; qty: number }; entry: ItemEntry; use: ItemUseDef }

export function scriptsOf(view: Pick<BattleView, 'k' | 'battle'>, u: BattleUnit): Script[] {
  const out: Script[] = []
  for (const slot of u.quick) {
    if (slot.qty <= 0) continue
    const entry = view.k.content.get<ItemEntry>('item', slot.item)
    const use = entry ? itemUseFor(view.k.content, entry, view.battle.mode) : undefined
    if (!entry || !use) continue
    out.push({ slot, entry, use })
  }
  return out
}

const cellsOf = (side: 'ally' | 'foe'): BattleTarget[] => Array.from({ length: BATTLE_SLOTS }, (_, i) => ({ side, slot: i + 1 }))

/**
 * 這支腳本和這個目標對不對得上：applies 是這一種目標它用得上（自己用的對自己、隊友用的對我方的人、對敵人用的對敵方的人、放在格子上的對那一方的格子）；
 * why 是用得上、但現在行不通的原因（隊友要相鄰、敵人要在距離裡）。
 */
function scriptAim(view: BattleView, u: BattleUnit, s: Script, t: BattleTarget): { applies: boolean; why: string | null } {
  const aim = scriptAimOf(view, u, s, t)
  // 降追蹤度的腳本與物品（雜訊包、本子橡皮擦；效果 net.trace）：這一場沒有追蹤度（battle.field.trace 不是數字）就灰掉（M6-trace-scope）
  if (aim.applies && aim.why === null && s.use.effects.some((e) => e.op === 'net.trace') && traceOf(view.battle) === undefined) return { applies: true, why: '這裡沒有追蹤度。' }
  return aim
}

function scriptAimOf(view: BattleView, u: BattleUnit, s: Script, t: BattleTarget): { applies: boolean; why: string | null } {
  const use = s.use
  if ('unit' in t) {
    const x = view.battle.units[t.unit]
    if (!x) return { applies: false, why: null }
    if (x.side === u.side) {
      if (use.target === 'self') return { applies: x.id === u.id, why: null }
      if (use.target !== 'ally') return { applies: false, why: null }
      return { applies: true, why: x.id !== u.id && Math.abs(x.slot - u.slot) > 1 ? '要相鄰才用得到。' : null }
    }
    if (use.target !== 'foe') return { applies: false, why: null }
    if (use.range) {
      const d = distance(u, x)
      if (d < use.range[0] || d > use.range[1]) return { applies: true, why: `這支腳本只用得到距離 ${use.range[0] === use.range[1] ? use.range[0] : `${use.range[0]}～${use.range[1]}`} 的敵人，這個人的距離是 ${d}。` }
    }
    return { applies: true, why: null }
  }
  if ('slot' in t) {
    const mine = t.side === u.side
    // slot（煙霧彈）：我方或敵方的格子都可以；ally_slot 只有我方、foe_slot 只有敵方
    return { applies: use.target === 'slot' || (use.target === 'foe_slot' ? !mine : use.target === 'ally_slot' && mine), why: null }
  }
  return { applies: false, why: null }
}

const script: BattleActionDef = {
  id: 'net_script', owner: OWNER, name: '腳本', desc: '從甲板帶來的腳本（或快取格裡網內用得上的消耗品，例如雜訊包）裡用一支：一次性的，用在自己、相鄰的隊友、一個敵人或一格上，用完就沒了；不花 RAM。',
  group: 'supply', icon: 'script', order: 3, target: 'unit', modes: MODES,
  cost: (view) => ({ ap: netcombatRules(view.k).ap.script }),
  blocks: (view, u) => [
    ...(scriptsOf(view, u).length ? [] : ['甲板裡沒有帶腳本，快取格裡也沒有網內用得上的東西。']),
    ...(isJammed(u, 'tool') ? ['工具被干擾停用了，腳本也跑不了。'] : []),
  ],
  // 跑哪一支（pick.item）：只有一種時可以不選
  picks: (view, u): BattlePick[] => {
    const list = scriptsOf(view, u)
    if (!list.length) return []
    return [{
      key: 'item', label: '跑哪一支腳本', kind: 'choice', required: list.length > 1,
      options: list.map((x) => ({ value: x.slot.item, label: `${x.entry.name} ×${x.slot.qty}`, blocks: [] as string[], hint: { qty: x.slot.qty, target: x.use.target } })),
    }]
  },
  targets: (view, u) => {
    const list = scriptsOf(view, u)
    const cand: BattleTarget[] = [
      ...unitsOf(view.battle, u.side).map((t) => ({ unit: t.id })),
      ...unitsOf(view.battle, otherSide(u.side)).map((t) => ({ unit: t.id })),
      ...cellsOf(u.side), ...cellsOf(otherSide(u.side)),
    ]
    const out: BattleTargetOption[] = []
    for (const t of cand) {
      // 每一支各自看這個目標行不行：沒有一支用得上的目標不列；有一支行就行；用得上但都行不通，灰掉、寫出原因
      const asks = list.map((s) => scriptAim(view, u, s, t)).filter((x) => x.applies)
      if (!asks.length) continue
      out.push({ target: t, blocks: asks.some((x) => x.why === null) ? [] : [...new Set(asks.map((x) => x.why!))] })
    }
    return out
  },
  run: (run, u, target, input) => {
    if (isJammed(u, 'tool')) throw new BattleBlocked(['工具被干擾停用了，腳本也跑不了。'])
    const list = scriptsOf(run, u)
    let id = input.pick?.item
    if (id === undefined) {
      if (list.length !== 1) throw new BattleBlocked(['要選跑哪一支腳本。'])
      id = list[0]!.slot.item
    }
    const found = list.find((x) => x.slot.item === id)
    if (!found) throw new BattleBlocked(['甲板裡沒有這支腳本。'])
    if (!target) throw new BattleBlocked(['要選一個目標。'])
    const aim = scriptAim(run, u, found, target)
    if (!aim.applies) throw new BattleBlocked([`${found.entry.name}不是這樣用的。`])
    if (aim.why) throw new BattleBlocked([aim.why])
    const unit = 'unit' in target ? run.unit(target.unit) : undefined
    run.say(`${unitTag(u)} 跑${found.entry.name}${unit && unit.id !== u.id ? `，用在${unitTag(unit)}身上` : ''}。`, 'item', { unit: u.id, item: found.slot.item, target }, u)
    run.effects(found.use.effects, { user: u, target, source: { kind: 'item', id: found.slot.item, name: found.entry.name }, pick: input.pick ?? {} })
    found.slot.qty -= 1
    if (found.slot.qty <= 0) u.quick = u.quick.filter((q) => q.qty > 0)
  },
}

// ---- 打牆、監視 ----

/** 打牆做不到的原因（不看目標）：手上的武器構裝用不了（沒有、被干擾停用、破損）。近戰構裝也打得了（0dd），只是打哪一格有限制（wallReach）。技能也問這一份（abilities/netweapon.ts），這裡不要加別的條件。 */
const wallBlocks = (u: BattleUnit): string[] => weaponBlocks(u)

/** 近戰構裝打牆打不打得到這一格（照現實的打遮蔽，COMBAT_SYSTEM 2.1 節；0dd）：只打得到對方第 1 格，自己也要站在第 1 格。 */
function wallReach(u: BattleUnit, slot: number): string[] {
  if (!isMelee(wielded(u))) return []
  if (slot !== 1) return ['近戰構裝只打得到對方第 1 格的防火牆。']
  if (u.slot !== 1) return ['近戰構裝要站在自己的第 1 格才打得到（近身）。']
  return []
}

const hitWall: BattleActionDef = {
  id: 'net_hit_wall', owner: OWNER, name: '打牆', desc: '不打人，把攻擊打在敵人身前的防火牆節點上，把它打壞；花武器構裝的 RAM。近戰構裝只打得到對方第 1 格，自己也要站在第 1 格。干擾的武器打牆的倍率再 ×2。',
  group: 'tactic', icon: 'cover', order: 2, target: 'foe_slot', modes: MODES,
  cost: (view, u) => weaponCost(u, netcombatRules(view.k).ap.wall, false),
  blocks: (_v, u) => wallBlocks(u),
  targets: (view, u) => view.battle.cover[otherSide(u.side)]
    .map((c, i) => ({ c, slot: i + 1 }))
    .filter(({ c }) => c.level > 0 && !c.soft)
    .map(({ slot }) => ({ target: { side: otherSide(u.side), slot } as BattleTarget, blocks: wallReach(u, slot) })),
  run: (run, u, target) => {
    const why = wallBlocks(u)
    if (why.length) throw new BattleBlocked(why)
    const w = wielded(u)!
    if (!target || !('slot' in target)) return
    const reach = wallReach(u, target.slot)
    if (reach.length) throw new BattleBlocked(reach)
    const rolled = run.d6(w.dice)
    // 槍型：倍率加倍（至少 ×1）；近戰構裝 ×1（照現實的打遮蔽）；干擾的再 ×jam_wall_mult。沒人站的格子由 hurtCover 再加倍
    const mult = (isMelee(w) ? 1 : Math.max(1, w.coverMult * 2)) * (w.traits.includes('jam') ? netcombatRules(run.k).jam_wall_mult : 1) * (traitNum(w.traits, 'wall_mult') ?? 1)
    run.hurtCover(target.side, target.slot, rolled * mult, u)
  },
  // AI（ENEMIES 4.3 節；0dd）：和現實的打遮蔽同一套（核心的 aiCoverPlan）
  aiScore: (view, u) => aiCoverPlan(view, u)?.score ?? null,
  aiTarget: (view, u) => {
    const p = aiCoverPlan(view, u)
    return p ? { side: p.side, slot: p.slot } : null
  },
  aiSlotScore: (view, u, slot) => (slot === 1 && isMelee(wielded(u)) ? aiCoverPlan(view, u, slot)?.score ?? 0 : 0),
}

const watch: BattleActionDef = {
  id: 'net_watch', owner: OWNER, name: '監視', desc: '到你的下一回合開始前，第一次有敵人站上暴露的格子（防火牆被打成暴露也算），就自動攻擊他一次，不另花行動點，RAM 照常花。',
  group: 'tactic', icon: 'watch', order: 3, target: 'none', modes: MODES,
  cost: (view) => ({ ap: netcombatRules(view.k).ap.watch }),
  // 監視是替手上那把武器守著：它破損、被干擾停用時監視也沒有東西可以開火，不列為能按（0lh-C；以前只剩「監視」能按，卻什麼也不會發生）
  blocks: (_v, u) => [...(u.watch ? ['已經在監視了。'] : []), ...(wielded(u) ? weaponBlocks(u) : ['手上沒有武器構裝，沒有東西可以監視。'])],
  run: (run, u) => {
    u.watch = { action: isMelee(wielded(u)) ? melee.id : attack.id }
    run.say(`${unitTag(u)} 進入監視：敵人一站上暴露的格子就攻擊。`, 'watch', { unit: u.id }, u)
  },
  aiScore: (view, u) => {
    // 近戰要貼到第 1 格才打得到：還在後面時不拿剩下的行動點監視（r54；長局第二輪 B25）
    if (!wielded(u) || (isMelee(wielded(u)) && u.slot !== 1)) return null
    const foes = unitsOf(view.battle, otherSide(u.side))
    // 對面全部都已經站在暴露格時等不到人「站上」暴露格（fix-r52 E5；和現實的監視同一條）
    return foes.length > 0 && foes.some((t) => view.coverOf(t) > 0) && foes.every((t) => view.hitChance(u, t) < 35) ? 1.5 : null
  },
}

export const NET_ACTIONS: BattleActionDef[] = [attack, melee, refill, swap, script, hitWall, watch]

export function installActions(k: Kernel): void {
  for (const def of NET_ACTIONS) k.battle.action(def)
}
