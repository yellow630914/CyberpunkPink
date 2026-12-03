// L6 功能 mech：修正與掛點。
//   修正  hit、save：檔位的檢定加減（只在 hull.owner 是 mech 時算）；hit：感測頭被打中的減值；ap_regen：全檔同步每回合多回的行動點（W5）
//   掛點  attack.before：拿著主砲（charge 特性）的一般射擊擋下（要用主砲齊射）；記下這一擊算不算瞄準過（部位要看）
//         attack.after：推兩格的武器（push2）再推一格
//         overload：機師過載 → 停機（W3）
//         turn.start：機師下一個自己的回合開始 → 恢復（停機與開艙拿掉）；腿與感測頭的持續數過一個回合
//         round.start：電磁（與同步鏈路被打中）升的那一檔，下一輪開始還原（W5）
//         hull.hit：部位（只有瞄準過的攻擊打出要害才算打中；W2）與電磁讓回灌升一檔
//         hull.end：記剩的耐久；損毀時機師感載 +break_load、掛點武器壞一件（COMBAT_SYSTEM 9.4「機體歸零」）
// 機體的掛上、拿下、停機、開艙、溢出與回灌都是核心的 run.mountHull、dropHull、patchHull、damage（dev/adr/0021 第一節）。

import type { BattleRun, BattleUnit, Kernel, RollPart } from '../../core'
import { HULL_FIST_ID, syncRuleOf, unitTag } from '../../core'
import { MAIN_GUN_TAG, OWNER, backlashOf, ensureExt, frameOf, gearOf, isMech, mechExt, mechRules } from './model'

/** 四個部位（W2）與給玩家看的名字。 */
export const HULL_PARTS = [['arm', '武裝臂'], ['leg', '腿'], ['sensor', '感測頭'], ['link', '同步鏈路']] as const
const PART_NAME: Record<string, string> = Object.fromEntries(HULL_PARTS)

/** 啟動時記在機體上的輔助槽零件類型（hull.ext.aux；mech_ready.aux 帶進來的）。 */
const hullAux = (u: BattleUnit): string[] => {
  const a = u.hull?.ext?.aux
  return Array.isArray(a) ? a.filter((x): x is string => typeof x === 'string') : []
}

/** 這一擊算不算瞄準過：attack.before 記下（打在機體上的傷害在同一個 BattleRun 裡馬上跟著來）。 */
const AIMED = new WeakMap<BattleRun, { attacker: string; aimed: boolean }>()

/** 重算這一具的回灌（檔位、電磁升檔、衍生數值都算進去）。 */
function refreshBacklash(run: BattleRun, u: BattleUnit): void {
  const hull = u.hull
  if (!hull || hull.owner !== OWNER) return
  const frame = frameOf(run.k, String(hull.ext?.frame ?? ''))
  if (!frame) return
  run.patchHull(u, { backlash: backlashOf(run, u, frame, gearOf(u), mechExt(u)?.em !== undefined) })
}

/** 電磁（或同步鏈路被打中）讓這一輪的回灌升一檔，下一輪開始還原。 */
function emStep(run: BattleRun, u: BattleUnit, why: string): void {
  const ext = ensureExt(u)
  const first = ext.em !== run.battle.round
  ext.em = run.battle.round
  const before = u.hull!.backlash
  refreshBacklash(run, u)
  if (first) run.say(`${unitTag(u)} 的${u.hull!.name}${why}：這一輪回灌升到 ${Math.round(u.hull!.backlash * 100)}%${u.hull!.backlash === before ? '（已經是上限）' : ''}。`, 'hull', { target: u.id, em: true, backlash: Math.round(u.hull!.backlash * 100) }, u)
}

/** 打中一個部位（W2）：效果與持續；一拍說明打中哪裡。 */
function hitPart(run: BattleRun, u: BattleUnit, part: string): void {
  const hull = u.hull!
  const ext = ensureExt(u)
  const rules = mechRules(run.k)
  const name = PART_NAME[part]!
  const head = `${unitTag(u)} 的${hull.name}被打中${name}`
  const data = { target: u.id, part }
  switch (part) {
    case 'arm': {
      const off = hull.off ?? []
      const live = u.weapons.filter((w) => w.id !== HULL_FIST_ID && !off.includes(w.id))
      if (!live.length) {
        run.say(`${head}，但已經沒有可以打掉的武器。`, 'hull', data, u)
        return
      }
      const w = live[Math.min(live.length - 1, Math.floor(run.rand() * live.length))]!
      run.patchHull(u, { off: [...off, w.id] })
      run.say(`${head}：${w.name}被打掉了，這一場不能用。`, 'hull', { ...data, weapon: w.id }, u)
      return
    }
    case 'leg': {
      // 他的下一個回合沒有行動點的加值：先把加值拿掉，過了持續的回合再還回去
      if (ext.parts.leg) ext.parts.leg.left = Math.max(ext.parts.leg.left, rules.part.leg)
      else ext.parts.leg = { ap: hull.ap ?? 0, left: rules.part.leg }
      run.patchHull(u, { ap: 0 })
      run.say(`${head}：下一個回合沒有行動點的加值。`, 'hull', data, u)
      return
    }
    case 'sensor': {
      ext.parts.sensor = { left: rules.part.sensor }
      run.say(`${head}：命中 ${rules.part.sensor_hit}${rules.part.sensor > 0 ? `，持續 ${rules.part.sensor} 個回合` : '，到這次啟動結束'}。`, 'hull', data, u)
      return
    }
    case 'link': {
      ext.parts.link = run.battle.round
      run.say(`${head}：同步被干擾。`, 'hull', data, u)
      emStep(run, u, '的同步鏈路被打中')
      return
    }
  }
}

export function installHooks(k: Kernel): void {
  // 檢定與行動點的修正：只有穿著這個功能的機甲才算
  k.battle.modifier(OWNER, (q): RollPart[] => {
    const u = q.unit
    if (!u.hull || u.hull.owner !== OWNER || q.view.battle.units[u.id] !== u) return []
    const gear = gearOf(u)
    const rule = syncRuleOf(q.view.k.content).gears[gear]
    const out: RollPart[] = []
    switch (q.kind) {
      case 'hit':
        if (rule.check) out.push({ label: `${rule.name}檔`, value: rule.check, source: 'sync' })
        if (hullAux(u).includes('sensor') && mechRules(q.view.k).aux.sensor_hit) out.push({ label: '感測器', value: mechRules(q.view.k).aux.sensor_hit, source: 'mech' })
        if (mechExt(u)?.parts.sensor) out.push({ label: '感測頭受損', value: mechRules(q.view.k).part.sensor_hit, source: 'mech' })
        break
      case 'save':
        if (rule.check) out.push({ label: `${rule.name}檔`, value: rule.check, source: 'sync' })
        break
      case 'evade':
        if (hullAux(u).includes('actuator') && mechRules(q.view.k).aux.actuator_evade) out.push({ label: '致動器', value: mechRules(q.view.k).aux.actuator_evade, source: 'mech' })
        break
      case 'ap_regen': {
        // 全檔同步的 +1 行動點（和機甲的行動點加值疊著開時回灌 75%）；停機時行動點加值不給
        const full = mechRules(q.view.k).full_ap
        if (gear === 'full' && full > 0 && !u.hull.stalled) out.push({ label: `${rule.name}檔`, value: full, source: 'sync' })
        break
      }
      default:
    }
    return out
  })

  // 拿著主砲的一般射擊擋下（要用「主砲齊射」：先充能、下一個回合才開火）；彈匣在 attack.before 之前已經扣了，這裡還回去
  k.battle.on('attack.before', OWNER, ({ attacker, weapon, opts }) => {
    if (!isMech(attacker) || !weapon.traits.includes('charge') || opts.tags?.includes(MAIN_GUN_TAG)) return
    opts.cancel = '主砲要用「主砲齊射」開火：先充能，下一個自己的回合才能打。'
    opts.cancelData = { mech: 'charge_first' }
    if (weapon.mag) weapon.mag.now = Math.min(weapon.mag.max, weapon.mag.now + (opts.spend ?? 1))
  }, -100)
  // 這一擊算不算瞄準過（讓別的處理函式先把 opts.aimed 設好，所以排在最後）
  k.battle.on('attack.before', OWNER, ({ run, attacker, weapon, opts }) => {
    AIMED.set(run, { attacker: attacker.id, aimed: !!opts.aimed || weapon.traits.includes('aimed') || !!opts.tags?.includes('aimed') })
  }, 1000)

  // 推兩格的武器：核心的 push 推一格，這裡再推一格
  k.battle.on('attack.after', OWNER, ({ run, attacker, target, weapon, result }) => {
    if (!isMech(attacker) || !weapon.traits.includes('push2') || !result.hit || result.aborted || result.dealt <= 0) return
    if (target.out || target.slot < 1 || run.isStandIn(target)) return
    run.shift(target, +1, attacker)
  })

  // 機師過載：機甲停一回合（W3）。發作當下這一回合不算：之後第一個自己的回合開始才恢復
  k.battle.on('overload', OWNER, ({ run, unit }) => {
    if (!isMech(unit) || unit.hull!.stalled || unit.hull!.ext?.ending === true) return
    run.patchHull(unit, { stalled: true })
    ensureExt(unit).stall = unit.uses.turns ?? 0
    run.say(`${unitTag(unit)} 過載，機甲停了一回合。`, 'hull', { target: unit.id, stalled: true }, unit)
  })

  // 自己的回合開始（失去的回合照算）
  k.battle.on('turn.start', OWNER, ({ run, unit }) => {
    if (!isMech(unit)) return
    const ext = ensureExt(unit)
    if (ext.parts.leg && --ext.parts.leg.left <= 0) {
      run.patchHull(unit, { ap: ext.parts.leg.ap })
      delete ext.parts.leg
    }
    if (ext.parts.sensor && ext.parts.sensor.left > 0 && --ext.parts.sensor.left <= 0) delete ext.parts.sensor
    if (unit.hull!.stalled && (unit.uses.turns ?? 0) > (ext.stall ?? -1)) {
      run.patchHull(unit, { stalled: false, open: false })
      delete ext.stall
      run.say(`${unitTag(unit)} 的${unit.hull!.name}恢復運作了。`, 'hull', { target: unit.id, stalled: false }, unit)
    }
  })

  // 下一輪開始：電磁升的那一檔還原
  k.battle.on('round.start', OWNER, ({ run, round }) => {
    for (const u of Object.values(run.battle.units)) {
      const ext = mechExt(u)
      if (!isMech(u) || !ext || ext.em === undefined || ext.em >= round) continue
      delete ext.em
      delete ext.parts.link
      refreshBacklash(run, u)
    }
  })

  // 機體吃到一筆傷害：部位（要害才算）與電磁
  k.battle.on('hull.hit', OWNER, ({ run, unit, by, type, part, crit }) => {
    if (!isMech(unit)) return
    if (crit) {
      const aim = AIMED.get(run)
      // 選了部位就是瞄準過的；沒選的，瞄準過的照固定亂數四選一（W2）；一般的要害不算打中部位
      const chosen = part !== undefined ? part : aim && by && aim.attacker === by.id && aim.aimed ? HULL_PARTS[Math.min(HULL_PARTS.length - 1, Math.floor(run.rand() * HULL_PARTS.length))]![0] : undefined
      if (chosen !== undefined && chosen in PART_NAME) hitPart(run, unit, chosen)
    }
    if (type === 'em' && unit.hull && unit.hull.owner === OWNER) emStep(run, unit, '被電磁打中')
  })

  // 機體下來：記剩的耐久；損毀時感載加、掛點武器壞一件
  k.battle.on('hull.end', OWNER, ({ run, unit, why, hull }) => {
    if (hull.owner !== OWNER) return
    const ext = ensureExt(unit)
    ext.left = why === 'break' ? 0 : hull.hp.now
    delete ext.charge
    delete ext.em
    delete ext.stall
    ext.parts = {}
    if (why !== 'break') return
    const off = hull.off ?? []
    const live = unit.weapons.filter((w) => w.id !== HULL_FIST_ID && !off.includes(w.id))
    if (live.length) {
      const w = live[Math.min(live.length - 1, Math.floor(run.rand() * live.length))]!
      ext.broke = w.id
      run.say(`${unitTag(unit)} 的${w.name}隨著機甲損毀壞掉了，戰後要修。`, 'hull', { target: unit.id, broke: w.id }, unit)
    }
    // 感載加下去可能讓機師過載：機體已經在拿下了，不再停機
    run.patchHull(unit, { ext: { ending: true } })
    run.addLoad(unit, mechRules(run.k).break_load, undefined, { exact: true, label: '機甲損毀' })
  })
}
