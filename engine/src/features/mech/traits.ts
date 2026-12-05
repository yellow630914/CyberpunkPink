// L6 功能 mech：型號的招牌（M6-mech-enemy；ENEMIES 11.4、ITEMS 14.2、dev/adr/0021 第二節與 W9、W10；工單 M6-mech-enemy 的「新的格式與鍵」）。
// 招牌是骨架的 traits（字串、{ id, ...參數 }，或 { 鍵: true }），封閉的鍵在這裡解讀；沒有認得的鍵略過（己方型號另有別的招牌，那是別張工單的事）。
// 啟動（hull.mount）時把這一具的招牌 id 記在機體的 ext.traits（反制那一邊讀：unhackable_frame 的機體駭不了、spirit 的武器可以被鎖槍）。
//
//   tough          耐操：每場 per_battle 次（預設 1），瞄準過的打出要害（本來會打中部位的重創）改成一次普通的命中。回灌每檔少 5% 寫在骨架的 backlash（5／15／25），這裡不再減
//   resonance      共鳴（W9）：同一方兩台以上帶共鳴，一台換檔，其餘帶共鳴的跟著換到同一檔，不算它們這一輪的換檔
//   show           公演（W10）：條件 live_on 有人註冊而且成立時，命中與豁免 +2；沒人註冊就不加
//   spirit         器靈：機甲武器命中 +1（可以被鎖槍：lockable 的武器，鎖槍在反制那一邊）
//   external_link  外接鏈路：回灌固定 10%、只開淺與標準（修正 sync_cap）、單位標籤 external_link
//   unstable       不穩：回灌固定 35%；機甲武器擲出自然 1，那一件進 off（炸掉，這一場不能用）；每次啟動機師沉溺 +2（只給己方，敵人不加）
//   echo_takeover  回收者的殘響：啟動時擲 d6，1 殘響接手第一回合（記號 ext.mech_ai.takeover，敵人本來就是 AI，己方由 M6-mech-own 讀）、6 持續 +1 回合
//   open_deep      開場深檔：啟動的那一回合直接開深檔，不算換檔（只替敵方機師做；己方由駕駛的介面決定）
//   unhackable_frame 機體駭不了（標記，反制那一邊讀 hull.ext.traits）
//
// 另外一條不是招牌、是機甲武器的特性（M6-mech 留下的）：blast 的非主砲武器（野馬的火箭莢艙：「打相鄰的兩格」）。主砲（charge）的兩格在充能時標出、齊射時各打一次（actions.ts）；
// 一般射擊的 blast 沒有標格子——暫定讀法：打中（或打偏）目標之後，目標後面一格（沒人就是前面一格）站著的人再被打一次（不另外花彈匣、不再擴散）。
//
// 單位上這個功能自己的敵方資料：unit.ext.mech_ai（tough 用掉幾次、機師過載幾次、最近一次被打掉武裝臂的回合、主砲的武器數、殘響接手）。

import type { BattleRun, BattleUnit, Kernel, RollPart } from '../../core'
import { AREA_TAG, HULL_FIST_ID, isRecord, syncGearIndex, unitTag, unitsOf } from '../../core'
import { MAIN_GUN_TAG, OWNER, frameOf, gearBlocks, gearOf, isMech, pilotCapIndex, readyOf } from './model'
import type { MechFrame } from './model'
import { setGear } from './actions'

export const MECH_TRAITS = ['tough', 'resonance', 'show', 'spirit', 'external_link', 'unstable', 'echo_takeover', 'open_deep', 'unhackable_frame'] as const
export type MechTraitId = (typeof MECH_TRAITS)[number]

/** 招牌的預設參數：耐操每場一次、外接鏈路回灌固定 10%、不穩固定 35%、公演與器靈的檢定加值。 */
export const TRAIT_DEFAULTS = { tough: { per_battle: 1 }, external_link: { backlash: 10 }, unstable: { backlash: 35, sink: 2 }, show: { bonus: 2 }, spirit: { bonus: 1 } } as const

/** 骨架的招牌換成 id 的陣列（和 enemies 寫進 mech_ready.traits 的同一個規則）。 */
export function traitIds(traits: unknown): string[] {
  if (!Array.isArray(traits)) return []
  const out: string[] = []
  for (const t of traits) {
    if (typeof t === 'string' && t.trim()) out.push(t)
    else if (isRecord(t)) {
      if (typeof t.id === 'string' && t.id.trim()) out.push(t.id)
      else for (const [key, v] of Object.entries(t)) if (v === true) out.push(key)
    }
  }
  return [...new Set(out)]
}

/** 骨架上某個招牌的參數（物件寫法的其餘欄位）；沒有這個招牌回傳 undefined，字串或 { id: true } 寫法回傳空物件。 */
export function traitParams(frame: Pick<MechFrame, 'traits'> | undefined, id: string): Record<string, unknown> | undefined {
  for (const t of frame?.traits ?? []) {
    if (t === id) return {}
    if (isRecord(t)) {
      if (t.id === id) return { ...t }
      if (t[id] === true) return {}
    }
  }
  return undefined
}

/** 這一具機甲現在帶著的招牌 id：機體的 ext.traits（啟動時記的）。 */
export function hullTraits(u: Pick<BattleUnit, 'hull'>): string[] {
  const t = u.hull?.ext?.traits
  return Array.isArray(t) ? t.filter((x): x is string => typeof x === 'string') : []
}
const has = (u: Pick<BattleUnit, 'hull'>, id: MechTraitId): boolean => isMech(u) && hullTraits(u).includes(id)

const num = (v: unknown, d: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : d)

/** 這一具的招牌參數（骨架查得到才有；沒有骨架的用預設）。 */
function paramOf(run: Pick<BattleRun, 'k'>, u: BattleUnit, id: MechTraitId): Record<string, unknown> {
  const fid = typeof u.hull?.ext?.frame === 'string' ? u.hull.ext.frame : readyOf(u)?.frame
  return traitParams(fid ? frameOf(run.k, fid) : undefined, id) ?? {}
}

// ---- unit.ext.mech_ai ----

export interface MechAiExt {
  /** 耐操用掉幾次（這一場） */
  tough?: number
  /** 機師過載幾次（逃生艙：第二次起擲） */
  overloads?: number
  /** 最近一次被打掉武裝臂時他已經開始過幾個自己的回合（u.uses.turns）：下一個自己的回合不用主砲 */
  arm_turn?: number
  /** 記下的 hull.off 長度：變長了就是被打掉了一件 */
  off_seen?: number
  /** 殘響接手（啟動時擲 1）：記啟動的輪數。己方是機師的下一個回合由 AI 打（turn.control 答 auto），敵方本來就是 AI */
  takeover?: number
  /** 己方的接手已經用掉了（只一回合） */
  takeover_used?: boolean
}

/** 取（沒有就建）這個單位的 ext.mech_ai。 */
export function aiExt(u: Pick<BattleUnit, 'ext'>): MechAiExt {
  if (!isRecord(u.ext.mech_ai)) u.ext.mech_ai = {}
  return u.ext.mech_ai as MechAiExt
}
/** 只讀。 */
export const peekAi = (u: Pick<BattleUnit, 'ext'>): MechAiExt => (isRecord(u.ext.mech_ai) ? (u.ext.mech_ai as MechAiExt) : {})

/** 直播中嗎：條件 live_on 有人註冊而且成立（沒裝 live 就是 false；W10）。 */
const liveOn = (k: BattleRun['k'], state: BattleRun['state']): boolean =>
  k.conditions.kinds().includes('live_on') && k.conditions.test({ kind: 'live_on' }, { state, stats: k.stats, timeRules: k.timeRules })

/** 固定的回灌（外接鏈路 10%、不穩 35%）；兩個都有取高的；沒有固定的回傳 undefined。 */
function fixedBacklash(run: BattleRun, u: BattleUnit): number | undefined {
  const picks: number[] = []
  if (has(u, 'external_link')) picks.push(num(paramOf(run, u, 'external_link').backlash, TRAIT_DEFAULTS.external_link.backlash))
  if (has(u, 'unstable')) picks.push(num(paramOf(run, u, 'unstable').backlash, TRAIT_DEFAULTS.unstable.backlash))
  return picks.length ? Math.max(...picks) / 100 : undefined
}
/** 把這一具的回灌釘在固定的比例（不看檔位、電磁、衍生數值）。 */
function enforceFixed(run: BattleRun, u: BattleUnit): void {
  const want = fixedBacklash(run, u)
  if (want !== undefined && u.hull && u.hull.backlash !== want) run.patchHull(u, { backlash: want })
}

/** 打這一擊算不算瞄準過、會不會打中部位（和 hooks.ts 同一個讀法：選了部位，或瞄準過的要害）。 */
const wouldHitPart = (opts: { hullPart?: string; aimed?: boolean; tags?: string[] }, weapon: { traits: string[] }, crit: boolean): boolean =>
  crit && (opts.hullPart !== undefined || !!opts.aimed || weapon.traits.includes('aimed') || !!opts.tags?.includes('aimed'))

/** 範圍武器波及的那一擊帶的標籤（不再擴散）。 */
export const SPLASH_TAG = 'mech_blast_splash'

/** 耐操擋下的這一擊：打中機體時把部位取消（run → 機體單位的 id）；這一擊結算完（attack.after）就清掉。 */
const TOUGH = new WeakMap<BattleRun, string>()

export function installTraits(k: Kernel): void {
  // ---- 修正：公演（命中、豁免 +2）、器靈（命中 +1）、外接鏈路（檔位上限壓到標準） ----
  let capBusy = false
  k.battle.modifier(`${OWNER}.traits`, (q): RollPart[] => {
    const u = q.unit
    if (!u.hull || u.hull.owner !== OWNER || q.view.battle.units[u.id] !== u) return []
    const out: RollPart[] = []
    switch (q.kind) {
      case 'hit':
        if (has(u, 'spirit')) out.push({ label: '器靈', value: num(TRAIT_DEFAULTS.spirit.bonus, 1), source: 'mech' })
        if (has(u, 'show') && liveOn(q.view.k, q.view.state)) out.push({ label: '公演', value: TRAIT_DEFAULTS.show.bonus, source: 'mech' })
        break
      case 'save':
        if (has(u, 'show') && liveOn(q.view.k, q.view.state)) out.push({ label: '公演', value: TRAIT_DEFAULTS.show.bonus, source: 'mech' })
        break
      case 'sync_cap': {
        // 只開淺與標準：把機師能開的最高檔壓到標準（問機師的上限時不重複問自己）
        if (capBusy || !has(u, 'external_link')) break
        capBusy = true
        try {
          const over = pilotCapIndex(q.view, u, readyOf(u)) - syncGearIndex('standard')
          if (over > 0) out.push({ label: '外接鏈路', value: -over, source: 'mech' })
        } finally {
          capBusy = false
        }
        break
      }
      default:
    }
    return out
  })

  // ---- 啟動（hull.mount）：記招牌、外接鏈路的標籤、開場深檔、殘響的 d6、不穩的沉溺 ----
  k.battle.on('hull.mount', OWNER, ({ run, unit, hull }) => {
    if (hull.owner !== OWNER || typeof hull.ext?.frame !== 'string') return
    const ready = readyOf(unit)
    const frame = frameOf(run.k, hull.ext.frame)
    // 器靈訂閱沒付（己方 ready.mute 寫了 spirit）：器靈不說話，命中加值與鎖槍的對象都沒有
    const ids = [...new Set([...traitIds(frame?.traits), ...(ready?.traits ?? [])])].filter((id) => !(ready?.mute ?? []).includes(id))
    run.patchHull(unit, { ext: { traits: ids } })
    aiExt(unit).off_seen = hull.off?.length ?? 0
    if (ids.includes('external_link') && !unit.tags.includes('external_link')) unit.tags.push('external_link')
    // 開場深檔：只替敵方機師做，不算這一輪的換檔（setGear 不記 shifted_round）；開不了的（骨架沒有深檔、機師太低）就留在標準
    if (ids.includes('open_deep') && ready?.source === 'enemy' && !gearBlocks(run, unit, 'deep').length) {
      setGear(run, unit, 'deep', { text: `${unitTag(unit)} 開場直接開到深檔（回灌 ${Math.round(unit.hull!.backlash * 100)}%）。` })
    }
    // 回收者：殘響接手一回合（1；己方是下一個屬於機師的回合，turn.control 在下面答）、持續 +1 回合（6）
    if (ids.includes('echo_takeover')) {
      const d = run.d6(1)
      if (d === 1) {
        aiExt(unit).takeover = run.battle.round
        run.say(`${unitTag(unit)} 的殘響接手了這一回合：機甲自己打最近的敵人，不聽機師的。`, 'hull', { target: unit.id, echo: 'takeover', d6: d }, unit)
      } else if (d === 6 && unit.hull!.turns !== undefined) {
        run.patchHull(unit, { turns: unit.hull!.turns + 1 })
        run.say(`${unitTag(unit)} 的殘響撐住了核心：機甲持續 +1 回合。`, 'hull', { target: unit.id, echo: 'extend', d6: d }, unit)
      }
    }
    // 不穩：每次啟動機師沉溺 +2——只給己方（敵人不加）
    if (ids.includes('unstable') && ready?.source !== 'enemy') run.gainSink(unit, num(paramOf(run, unit, 'unstable').sink, TRAIT_DEFAULTS.unstable.sink))
    enforceFixed(run, unit)
  })

  // ---- 固定的回灌：換檔、電磁、輪的開始之後都釘回去；吃傷害的那一下（hull.hit）在回灌被讀之前再釘一次 ----
  k.battle.on('hull.hit', OWNER, ({ run, unit }) => { if (isMech(unit)) enforceFixed(run, unit) }, 100)
  k.battle.on('round.start', OWNER, ({ run }) => { for (const u of Object.values(run.battle.units)) if (isMech(u)) enforceFixed(run, u) }, 100)
  k.battle.on('action.done', OWNER, ({ run, unit }) => { if (isMech(unit)) enforceFixed(run, unit) }, 100)

  // ---- 耐操：瞄準過的要害（本來會打中部位）改成普通的命中，每場 per_battle 次 ----
  k.battle.on('attack.hit', OWNER, ({ run, attacker, target, weapon, opts, roll, out }) => {
    if (!isMech(target) || target.hull!.open || !has(target, 'tough') || !wouldHitPart(opts, weapon, roll.crit)) return
    const per = Math.max(0, Math.floor(num(paramOf(run, target, 'tough').per_battle, TRAIT_DEFAULTS.tough.per_battle)))
    const ai = aiExt(target)
    if ((ai.tough ?? 0) >= per) return
    ai.tough = (ai.tough ?? 0) + 1
    if (roll.wound) out.wound = false
    TOUGH.set(run, target.id)
    run.say(`${unitTag(target)} 的${target.hull!.name}耐操：${unitTag(attacker)} 這一擊本來要打中要害，只算一次普通的命中。`, 'hull', { target: target.id, tough: true, left: per - ai.tough }, target)
  })
  // 在 hooks.ts 的處理函式之前（預設 0）把部位拿掉：它讀的是同一個 payload
  k.battle.on('hull.hit', OWNER, (p) => {
    if (TOUGH.get(p.run) !== p.unit.id) return
    p.crit = false
    delete p.part
  }, -10)
  k.battle.on('attack.after', OWNER, ({ run }) => void TOUGH.delete(run), 1000)

  // ---- 共鳴（W9）：同一方帶共鳴的有兩台以上，一台換檔，其餘跟著換到同一檔，不算它們這一輪的換檔 ----
  k.battle.on('action.done', OWNER, ({ run, unit, action }) => {
    if (action !== 'mech.shift' || !has(unit, 'resonance')) return
    const gear = gearOf(unit)
    for (const other of Object.values(run.battle.units)) {
      if (other === unit || other.side !== unit.side || other.out || !has(other, 'resonance') || gearOf(other) === gear || gearBlocks(run, other, gear).length) continue
      setGear(run, other, gear, { text: `${unitTag(other)} 跟著共鳴換到${gear === 'shallow' ? '淺' : gear === 'standard' ? '標準' : gear === 'deep' ? '深' : '全'}檔（不算這一輪的換檔）。` })
    }
  })

  // ---- 不穩：機甲武器擲出自然 1，那一件炸掉（進 off）；拳頭沒有 ----
  k.battle.on('attack.after', OWNER, ({ run, attacker, weapon, result }) => {
    if (!isMech(attacker) || !has(attacker, 'unstable') || result.natural !== 1 || result.aborted || weapon.id === HULL_FIST_ID) return
    const off = attacker.hull!.off ?? []
    if (off.includes(weapon.id) || !attacker.weapons.some((w) => w.id === weapon.id)) return
    run.patchHull(attacker, { off: [...off, weapon.id] })
    aiExt(attacker).off_seen = attacker.hull!.off?.length ?? 0
    run.say(`${unitTag(attacker)} 的${weapon.name}炸掉了（自然 1）：這一場不能用。`, 'hull', { target: attacker.id, weapon: weapon.id, blown: true }, attacker)
  })

  // ---- blast 的非主砲武器：目標旁邊（後面一格，沒人就前面一格）的人也被打一次（暫定讀法；機甲武器才算，徒步的 blast 是別的功能的事） ----
  k.battle.on('attack.after', OWNER, ({ run, attacker, target, weapon, opts, result }) => {
    if (!isMech(attacker) || attacker.out || result.aborted || typeof weapon.ext?.mech_weapon !== 'string') return
    if (!weapon.traits.includes('blast') || weapon.traits.includes('charge') || opts.tags?.includes(MAIN_GUN_TAG) || opts.tags?.includes(SPLASH_TAG)) return
    if (run.isStandIn(target) || target.slot < 1) return
    const mates = unitsOf(run.battle, target.side).filter((t) => !t.out && t.slot >= 1)
    const near = mates.find((t) => t.slot === target.slot + 1) ?? mates.find((t) => t.slot === target.slot - 1)
    if (!near) return
    run.say(`${unitTag(attacker)} 的${weapon.name}炸開了：${unitTag(near)} 也在範圍裡。`, 'hull', { target: near.id, blast: true, by: attacker.id }, attacker)
    run.attack(attacker, near, { label: '範圍', spend: 0, tags: [SPLASH_TAG, 'blast', AREA_TAG] })
  })

  // ---- 武裝臂被打掉的回合：主砲的 AI 要看（ai.ts 讀 arm_turn） ----
  k.battle.on('hull.hit', OWNER, ({ unit }) => {
    if (!isMech(unit)) return
    const ai = aiExt(unit)
    const now = unit.hull!.off?.length ?? 0
    if (ai.off_seen !== undefined && now > ai.off_seen) ai.arm_turn = unit.uses.turns ?? 0
    ai.off_seen = now
  }, 200)

  // ---- 己方的殘響接手（W106）：啟動時擲到 1 之後，機師的下一個回合由 AI 替他打（核心的 turn.control 答 auto，敵我不變）；只一回合 ----
  // 啟動那一刻已經是這個單位自己的回合（核心在回合開始時才問），所以接手的是之後第一個屬於他的回合。敵方本來就是 AI，不答；傀儡（puppet）優先，已經是傀儡就不用掉。
  k.battle.on('turn.control', OWNER, ({ unit, out }) => {
    const ai = peekAi(unit)
    if (ai.takeover === undefined || ai.takeover_used || !isMech(unit) || unit.out || unit.control === 'ai' || out.puppet) return
    if (readyOf(unit)?.source === 'enemy') return
    aiExt(unit).takeover_used = true
    out.auto = true
    out.why = '的機甲由殘響接手了這一回合'
  })
}

