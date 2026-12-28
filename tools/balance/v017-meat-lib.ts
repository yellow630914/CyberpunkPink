// v0.1.7 現實戰鬥平衡分析的共用程式（只讀引擎；不進測試套件）。
//   makeWorld()      正式世界（engine/data ＋ engine/packs/base），可以用 patch 蓋內容試改數字
//   makeParty()      照路數、等級做出一位主角（真的設計圖、橋、義體、技能容量）與兩位夥伴
//   fight()          打一場；brain：dumb＝引擎內建 AI 代打，smart＝往前看一步的「認真玩家」
//   summary()        勝率（Wilson 95% 區間）、回合、剩餘生命
import { readFileSync } from 'node:fs'
import path from 'node:path'
// @ts-ignore
import { Game } from '@engine/src'
// @ts-ignore
import { RULES_PACK } from '@engine/data'
// @ts-ignore
import { allFeatures } from '@engine/src/features'
// @ts-ignore
import { makeState } from '@engine/src/testkit/factory'
// @ts-ignore
import { BattleRun, advance, aiStep, battleOptions, performAction, setupBattle, pickApplies, BattleBlocked } from '@engine/src/core/battle'
// @ts-ignore
import { scaleEncounter, encounterPoints } from '@engine/src/core/rules/encounter'
// @ts-ignore
import { DIFFICULTY_ENEMY_COEF } from '@engine/src/core/state/saveRules'
// @ts-ignore
import { capacityFor } from '@engine/src/features/abilities/learn'
// @ts-ignore
import { actorOf } from '@engine/src/features/npcs'

export type Any = any
export const PATHS = ['gunner', 'melee', 'pilot', 'fixer', 'socialite', 'medic', 'netrunner'] as const
export const PATH_NAME: Record<string, string> = { gunner: '槍手', melee: '近戰', pilot: '機師', fixer: '掮客', socialite: '名媛', medic: '改造師', netrunner: '潛網者' }
export const TREE_XP = [0, 40, 120, 240, 400]

export function makeWorld(engine: string, patch?: (c: Any) => void): Any {
  const formal = JSON.parse(readFileSync(path.join(engine, 'packs/base/pack.json'), 'utf8'))
  const content = { rules: structuredClone(RULES_PACK.content), base: formal.content }
  patch?.(content)
  return memo(new Game({ features: allFeatures(), content: [{ id: 'rules', content: content.rules }, { id: 'base', content: content.base }] as never, strict: true, ai: { ai: 0 } } as never))
}

/** 一場戰鬥裡遊戲狀態不變：被動效果與衍生數值算一次就記住（只為了快；每場開打前清掉）。 */
let cache = new Map<string, Any>()
function memo(g: Any): Any {
  const wrap = (o: Any, name: string): void => {
    const f = o[name].bind(o)
    o[name] = (state: Any, ...rest: Any[]) => {
      if (!memoOn) return f(state, ...rest)
      const key = `${name}|${JSON.stringify(rest)}`
      if (cache.has(key)) return cache.get(key)
      const v = f(state, ...rest)
      cache.set(key, v)
      return v
    }
  }
  wrap(g.k.passives, 'of'); wrap(g.k.stats, 'stat'); wrap(g.k.stats, 'effectiveAttr')
  return g
}
let memoOn = false

const at = <T>(xs: T[], g: number): T => xs[Math.min(g, xs.length) - 1]!

interface Build { attrs: Record<string, number>; skills: (g: number) => Record<string, number>; tree: string; second: string; main: string[]; side: string[]; armor: string[]; cyber: string[][]; want: string[]; items?: (g: number) => Array<[string, number]> }
const ARMOR = ['arm_body_armor_1', 'arm_tactical_vest_2', 'arm_tactical_vest_3', 'arm_ranger_vest_4']
const PISTOL = ['wpn_m1_issue_pistol', 'wpn_m2_issue_pistol', 'wpn_m3_issue_pistol', 'wpn_m3_issue_pistol']
const SMG = ['wpn_pellet_gun_v1', 'wpn_auto_gun_200', 'wpn_m3_smg', 'wpn_m4_smg']
const SHOTGUN = ['wpn_pump_shotgun_street', 'wpn_m2_shotgun', 'wpn_m3_shotgun', 'wpn_m3_shotgun']
const RIFLE = ['wpn_pellet_gun_v1', 'wpn_m2_rifle', 'wpn_m3_rifle', 'wpn_m4_rifle']
const BLADE = ['wpn_willow_saber_novice', 'wpn_willow_saber_master', 'wpn_long_blade_artisan', 'wpn_long_blade_grandmaster']
const EYE = ['cyb_standard_eye_100', 'cyb_hawk_eye_2', 'cyb_hawk_eye_3', 'cyb_hawk_eye_4']
const SKINARM = ['', 'cyb_subdermal_armor_m2', 'cyb_subdermal_armor_m3', 'cyb_m4_heavy_subdermal']
const LEG = ['cyb_m1_prosthetic_leg', 'cyb_m2_prosthetic_leg', 'cyb_m3_prosthetic_leg', 'cyb_m3_prosthetic_leg']
const ARM = ['cyb_m1_prosthetic_arm', 'cyb_m2_prosthetic_arm', 'cyb_m3_prosthetic_arm', 'cyb_m4_prosthetic_arm']
const DECK = ['cyb_starter_deck_100', 'cyb_starter_deck_200', 'cyb_deepwater_deck_midnight', 'cyb_deepwater_deck_silent_night']
export const BRIDGE = ['cyb_hive_generic_100', 'cyb_hive_generic_200', 'cyb_orihime_standard_300', 'cyb_orihime_standard_400']
const lv = (a: number[]) => (g: number) => at(a, g)
const L1 = lv([3, 4, 4, 5, 6]); const L2 = lv([1, 2, 3, 4, 4])
export const BUILDS: Record<string, Build> = {
  gunner: { attrs: { reflex: 17, resolve: 14, body: 13, tech: 12, intellect: 10, charm: 8 }, skills: (g) => ({ firearms: L1(g), composure: L2(g), athletics: 1 }), tree: 'gunner', second: 'medic', main: RIFLE, side: SHOTGUN, armor: ARMOR, cyber: [EYE],
    want: ['sk_gunner_instinct', 'sk_gunner_aimed_shot', 'sk_gunner_point_shot', 'sk_gunner_burst', 'sk_gunner_hunter_eye', 'sk_gunner_pierce', 'sk_gunner_suppress_stance', 'sk_gunner_kill_rhythm', 'sk_gunner_gun_unity', 'sk_gunner_one_shot', 'sk_gunner_deadline', 'sk_gunner_right_back', 'sk_gunner_watch_me'] },
  melee: { attrs: { body: 17, reflex: 14, resolve: 13, tech: 12, intellect: 10, charm: 8 }, skills: (g) => ({ brawl: L1(g), firearms: L2(g), composure: L2(g), cyberware: 1 }), tree: 'gunner', second: 'medic', main: BLADE, side: PISTOL, armor: ARMOR, cyber: [ARM],
    want: ['sk_gunner_instinct', 'sk_medic_scalpel', 'sk_medic_find_gap', 'sk_medic_short_circuit', 'sk_medic_locksmith', 'sk_gunner_deadline', 'sk_medic_painless', 'sk_gunner_watch_me'] },
  pilot: { attrs: { tech: 17, reflex: 14, resolve: 13, body: 12, intellect: 10, charm: 8 }, skills: (g) => ({ firearms: L2(g), piloting: L1(g), mechanics: L1(g), composure: 1 }), tree: 'pilot', second: 'gunner', main: SMG, side: PISTOL, armor: ARMOR, cyber: [EYE],
    want: ['sk_pilot_formation', 'sk_pilot_good_kid', 'sk_pilot_multitask', 'sk_pilot_one_more', 'sk_pilot_dual_fire', 'sk_pilot_escort', 'sk_pilot_assault', 'sk_pilot_saturation', 'sk_pilot_precision', 'sk_pilot_swarm', 'sk_pilot_intercept', 'sk_gunner_instinct', 'sk_pilot_dome'],
    items: (g) => [[g === 1 ? 'drn_diy_drone_v1' : 'drn_diy_drone_v2', 1]] },
  fixer: { attrs: { charm: 17, reflex: 14, resolve: 13, body: 12, intellect: 10, tech: 8 }, skills: (g) => ({ negotiate: L1(g), firearms: L2(g), composure: L2(g), streetwise: 2 }), tree: 'fixer', second: 'gunner', main: SMG, side: PISTOL, armor: ARMOR, cyber: [EYE],
    want: ['sk_fixer_face', 'sk_fixer_focus_fire', 'sk_fixer_hit_him', 'sk_fixer_talk_down', 'sk_fixer_bribe', 'sk_fixer_lets_talk', 'sk_fixer_all_out', 'sk_fixer_formation', 'sk_fixer_reinforce', 'sk_fixer_hold_the_line', 'sk_gunner_instinct', 'sk_fixer_watch_out'] },
  socialite: { attrs: { charm: 17, reflex: 14, resolve: 13, body: 12, intellect: 10, tech: 8 }, skills: (g) => ({ seduce: L1(g), negotiate: L2(g), firearms: L2(g), composure: L2(g) }), tree: 'socialite', second: 'gunner', main: ['wpn_pellet_gun_v1', 'wpn_shock_whip_200', 'wpn_shock_whip_200', 'wpn_shock_whip_200'], side: PISTOL, armor: ARMOR, cyber: [EYE],
    want: ['sk_socialite_in_character', 'sk_socialite_look_here', 'sk_socialite_poke', 'sk_socialite_stay', 'sk_socialite_charm_pose', 'sk_socialite_dizzy', 'sk_socialite_swoon', 'sk_socialite_silk', 'sk_socialite_stand_in', 'sk_socialite_city_fall', 'sk_socialite_everyone', 'sk_socialite_payback', 'sk_socialite_second_face', 'sk_gunner_instinct'] },
  medic: { attrs: { tech: 17, body: 14, reflex: 13, resolve: 12, intellect: 10, charm: 8 }, skills: (g) => ({ medicine: L1(g), cyberware: L1(g), brawl: L2(g), firearms: L2(g), composure: 1 }), tree: 'medic', second: 'gunner', main: BLADE, side: SHOTGUN, armor: ARMOR, cyber: [EYE],
    want: ['sk_medic_scalpel', 'sk_medic_first_aid', 'sk_medic_find_gap', 'sk_medic_painless', 'sk_medic_short_circuit', 'sk_medic_locksmith', 'sk_medic_dismantle', 'sk_medic_strip_all', 'sk_medic_field_surgery', 'sk_medic_not_sleep_yet', 'sk_medic_suture', 'sk_medic_chief_surgeon', 'sk_medic_overclock', 'sk_gunner_instinct'] },
  netrunner: { attrs: { intellect: 17, reflex: 14, resolve: 13, tech: 12, body: 10, charm: 8 }, skills: (g) => ({ interface: L1(g), firearms: L2(g), composure: L2(g) }), tree: 'netrunner', second: 'gunner', main: SMG, side: PISTOL, armor: ARMOR, cyber: [DECK, EYE],
    want: ['sk_netrunner_master', 'sk_netrunner_bandwidth', 'sk_netrunner_overheat', 'sk_netrunner_loop', 'sk_netrunner_inject', 'sk_netrunner_multitask', 'sk_netrunner_root', 'sk_netrunner_black_ice', 'sk_netrunner_puppet', 'sk_netrunner_seize', 'sk_netrunner_lockdown', 'sk_netrunner_broadcast', 'sk_gunner_instinct'] },
}

let uidN = 0
function product(g: Any, state: Any, bp: string): string {
  const b = g.k.content.get('blueprint', bp)
  if (!b) throw new Error(`沒有設計圖 ${bp}`)
  const uid = `u${++uidN}`
  state.inventory.push({ id: bp, qty: 1, data: { uid, parts: { ...b.stock } } })
  return uid
}
export function costOf(g: Any, bp: string): number { return g.k.content.get('blueprint', bp)?.price ?? g.k.content.get('item', bp)?.price ?? 0 }

/** 把一個人裝備成某一路數、某一級。npc：夥伴（不寫 abilities，用他自己的 paths）。回傳裝備清單。 */
export function outfit(g: Any, state: Any, id: string, path: string, grade: number, o: { npc?: boolean; gels?: number; tier?: number; main?: string; side?: string; noCyber?: boolean; subdermal?: boolean; starter?: boolean } = {}): string[] {
  const b = BUILDS[path]!
  const gg = Math.min(grade, 4)
  const a = state.actors[id]
  // starter：剛開局的樣子（沒有護甲、沒有額外的義體、一階技能、凝膠 1 個）
  if (o.starter) o = { ...o, noCyber: true, tier: 1, gels: 1 }
  const list: string[] = []
  const gear: Any = { worn: {}, acc: {}, carry: {}, quick: [], coat: 'open' }
  const put = (group: string, slot: string, bp: string): void => { list.push(bp); gear[group][slot] = product(g, state, bp) }
  const main = o.main ?? at(b.main, gg); const side = o.side ?? at(b.side, gg)
  const cls = (bp: string): string => g.k.content.get('blueprint', bp).class
  put('carry', cls(main) === 'melee' ? 'melee' : 'main', main)
  put('carry', cls(side) === 'melee' ? 'melee' : cls(side) === 'pistol' ? 'side' : gear.carry.main ? 'side' : 'main', side)
  const armor = at(b.armor, gg)
  list.push(armor)
  const slotDef = g.k.content.get('blueprint', armor)
  if (!o.starter) gear.worn[slotDef.covers?.[0] ?? 'armor'] = product(g, state, armor)
  const pieces: Any[] = []
  const add = (bp: string): void => { if (!bp) return; const d = g.k.content.get('blueprint', bp); const slot = d.slot === 'arm' ? 'arm_r' : d.slot === 'leg' ? 'leg_r' : d.slot; pieces.push({ bp, uid: `c${++uidN}`, slot, sink: 0, at: 0, parts: { ...d.stock } }); list.push(bp) }
  add(at(BRIDGE, gg))
  if (!o.noCyber) for (const c of b.cyber) add(at(c, gg))
  if (o.subdermal) add(at(SKINARM, gg))
  const items = b.items?.(gg) ?? []
  for (const [it, q] of items) { gear.quick.push({ item: it, qty: q }); state.inventory.push({ id: it, qty: q }); list.push(it) }
  const gel = `it_medgel_${gg}`
  // 快取格 2＋背心給的；沒有特別要帶的就放凝膠（gels 是最多幾個，預設塞滿）
  const slots = 2 + (slotDef.quick ?? 0)
  for (let n = Math.min(slots - gear.quick.length, o.gels ?? 9); n > 0; n--) gear.quick.push({ item: gel, qty: 1 })
  state.inventory.push({ id: gel, qty: 8 })
  a.ext.gear = gear
  a.ext.cyber = { pieces }
  if (!a.ext.bridge) a.ext.bridge = { sensitivity: 50, tolerance: 30, craving: 30, docility: 30 }
  if (!o.npc) {
    Object.assign(a.attrs, b.attrs); a.skills = b.skills(grade)
    const tier = o.tier ?? at([3, 5, 5, 5, 5], grade)
    const tier2 = o.starter ? 1 : at([1, 2, 3, 4, 5], grade)
    const tiers: Record<string, number> = { [b.tree]: tier, [b.second]: tier2 }
    if (path === 'melee') { tiers.gunner = tier; tiers.medic = o.starter ? 1 : at([2, 3, 4, 5, 5], grade) }
    const all = (g.k.content.list('ability') as Any[]).filter((x) => !x.enemy && x.meat && !x.meat.pending && tiers[x.path] !== undefined && x.tier <= tiers[x.path]!)
    const ok = new Set(all.map((x) => x.id))
    a.ext.abilities = { xp: 0, learned: [...ok], equipped: [], spent: Object.fromEntries(Object.entries(tiers).map(([p, t]) => [p, TREE_XP[t - 1]])) }
    const order = [...b.want.filter((x) => ok.has(x)), ...all.filter((x) => !b.want.includes(x.id) && x.path === b.tree && path !== 'melee').map((x) => x.id)]
    const eq: string[] = []
    for (const x of order) {
      const cap = capacityFor(g.k, state, id, [...eq, x])
      if (Object.values(cap).every((c: Any) => c.used <= c.max)) eq.push(x)
    }
    a.ext.abilities.equipped = eq
  }
  a.hp = 999
  a.hp = g.k.stats.stat(state, id, 'max_hp')
  a.load = 0; a.afterglow = 0
  return list
}

/** 主角＋（size 3 時）兩位真的夥伴：喬（槍手）與雷（掮客／槍手），拿同級的裝備。 */
export function makeParty(g: Any, path: string, grade: number, size: number, o: { difficulty?: string; gels?: number; subdermal?: boolean; starter?: boolean; mates?: string[]; matePaths?: string[]; main?: string; side?: string; tier?: number } = {}): { state: Any; list: string[] } {
  const state = makeState({ seed: 7 })
  state.location = { district: 'hive', block: 'b_hive_atrium', scene: '' }
  if (o.difficulty) { state.rules.difficulty = o.difficulty; state.rules.enemyCoef = structuredClone(DIFFICULTY_ENEMY_COEF[o.difficulty]) }
  // 名媛主要打感載（快感），看比較危險的那一條軌；其餘的路看生命
  STYLE.track = path === 'socialite' ? 'min' : 'hp'
  const list = outfit(g, state, 'pc', path, grade, o)
  const mates = (o.mates ?? ['npc_jo', 'npc_ray']).slice(0, size - 1)
  mates.forEach((m, i) => {
    g.k.changes.applyAll(state, actorOf(g.k, state, m))
    // 夥伴的階數：開場 2～3 階；進名冊後的成長照等級加（最多 5）
    outfit(g, state, m, o.matePaths?.[i] ?? (i === 0 ? 'gunner' : 'fixer'), grade, { npc: true, gels: o.gels, subdermal: o.subdermal })
    state.actors[m].role = 'companion'
    state.party.push(m)
  })
  return { state, list }
}

// ---- 遭遇：照委託的組合與人數縮減 ----
export const FACTIONS = ['hizakura', 'starbelle', 'nectar', 'kaleido', 'kunlun', 'eden', 'nightingale', 'chrome', 'blackspring', 'orihime', 'rouge', 'nora', 'police', 'sweetheart']
export const ENC: Record<string, string[]> = {
  normal: ['minion', 'minion', 'minion', 'minion'], elite: ['elite', 'elite', 'minion', 'minion'], boss: ['boss', 'minion', 'minion', 'minion'],
  one: ['minion'], two: ['minion', 'minion'], elite1: ['elite'],
}
export function foesOf(kind: string, size: number, grade: number, faction: string, seed: string, scale = true): Any[] {
  const ranks = ENC[kind]!
  const refs = ranks.map((rank, i) => ({ from: 'enemy_pick', faction, grade, rank, seed: `${seed}/${i}`, stable: true }))
  // 這一級、這個位階沒有制式兵種的勢力就換下一個（正式的委託也不會派出來）
  const foes = scale && !['one', 'two', 'elite1'].includes(kind) ? scaleEncounter(refs as never, encounterPoints(ranks as never), size).foes as Any[] : refs
  return foes.map((f, i) => (i === 0 ? { ...f, mates: structuredClone(foes.slice(1)) } : f))
}

// ---- 認真的玩家：每個做得到的選擇各試幾次（骰子換過，不偷看），挑局勢變好最多的 ----
/** 快取（v0.1.8 T2）：打開時，同一步裡看起來一樣的一對（位置、狀態、武器、遮蔽、用過的次數都沒變）只算一次命中。只影響「認真的玩家」怎麼估局勢，不影響真的擲骰；四人隊快好幾倍。 */
export const FAST = { on: false }
const hits = new Map<string, number>()
let coverKey = ''
let faces = new Map<Any, string>()
const face = (u: Any): string => { let f = faces.get(u); if (f === undefined) faces.set(u, f = JSON.stringify([u.id, u.slot, u.wield, u.statuses, u.uses, u.ext, u.wounds])); return f }
function rowsHit(run: Any, u: Any, t: Any, w: Any): number {
  if (!FAST.on) { try { return run.hitChance(u, t, w) / 100 } catch { return 0.5 } }
  const key = `${face(u)}/${face(t)}/${w.id ?? w.name}/${coverKey}`
  let v = hits.get(key)
  if (v === undefined) { try { v = run.hitChance(u, t, w) / 100 } catch { v = 0.5 } hits.set(key, v!) }
  return v!
}
/** 一個人每回合大概打多少（對打得到最好的那個目標） */
function output(run: Any, u: Any, foes: Any[], best: boolean): number {
  if (u.out || !foes.length) return 0
  let top = 0; let total = 0; let n = 0
  for (const t of foes) {
    let v = 0
    for (let i = 0; i < u.weapons.length; i++) {
      if (i !== u.wield && (u.side === 'foe' || !best)) continue
      const w = u.weapons[i]
      const melee = w.traits.includes('melee')
      const d = u.slot + t.slot - 1
      const neural = w.type === 'neural' || w.type === 'pleasure'
      if (neural && !t.load) continue
      const dice = w.far && d > w.far.beyond ? w.far.dice : w.dice
      let raw = dice * 3.5 + w.flat
      raw = neural ? raw * u.dmgMult.load * 0.6 : Math.max(1, (raw - Math.max(0, t.armor - w.pierce)) * u.dmgMult.hp)
      let x = raw * rowsHit(run, u, t, w)
      if (melee && d !== 1) x *= 0.45
      if (w.mag) x *= w.mag.now > 0 ? 0.8 + 0.2 * w.mag.now / w.mag.max : 0.55
      if (i !== u.wield) x *= 0.7
      v = Math.max(v, x)
    }
    top = Math.max(top, v); total += v; n++
  }
  const lost = u.load && u.load.now >= u.load.max ? 0.5 : 1
  return (best ? top : total / n) * lost
}
const loadFrac = (u: Any): number => (u.load ? Math.max(0, ((u.layersMax - u.layers) + 1 - u.load.now / u.load.max) / (u.layersMax + 1)) : 1)
const pool = (u: Any, ally: boolean): number => {
  if (u.out) return 0
  const hp = u.hp ? u.hp.now + u.armor * 1.5 : 30
  const f = !ally && STYLE.track === 'hp' ? 0.75 + 0.25 * loadFrac(u) : loadFrac(u)
  if (!ally && STYLE.track === 'hp' && u.hp) return hp * f
  // 感載那一條軌：快滿就是快輸；兩條軌取比較危險的
  return u.hp ? Math.min(hp, (u.hp.max + u.armor * 1.5) * Math.max(0.05, f) * (ally ? 1.3 : 1)) : 60 * f
}
/** 打法的兩個旋鈕：自己這邊的輸出值多少（太高會一直上增益不開槍）、血多的時候補血打幾折。每一路用校正出來最好的那一組（v017-meat-tune.ts）。 */
export const STYLE = { da: 0.1, top: 0.2, df: 0.3, track: 'hp' as 'min' | 'hp' }
const useful = (u: Any, p: number): number => { const m = pool({ ...u, hp: u.hp ? { now: u.hp.max, max: u.hp.max } : undefined, layers: 0, load: u.load ? { ...u.load, now: 0 } : undefined }, true); const line = m * 0.55; return p <= line ? p : line + (p - line) * STYLE.top }
function value(run: Any): number {
  const b = run.battle
  if (b.result) return b.result.outcome === 'win' ? 20 : -20
  if (FAST.on) { faces = new Map(); coverKey = JSON.stringify([b.cover, b.field, b.overlays, b.round]) }
  const us = Object.values(b.units) as Any[]
  const A = us.filter((u) => u.side === 'ally' && !u.out); const F = us.filter((u) => u.side === 'foe' && !u.out)
  const onA = A.filter((u) => u.slot > 0); const onF = F.filter((u) => u.slot > 0)
  let ha = 0, hf = 0, da = 0, df = 0
  for (const u of A) { ha += useful(u, pool(u, true)); da += output(run, u, onF, true) * (0.8 + 0.2 * (u.hp ? u.hp.now / u.hp.max : 1)) * ((u.ap.now < -0 || u.ap.regen < 3) ? 0.8 : 1) }
  for (const u of F) { const p = pool(u, false); hf += p; df += output(run, u, onA, false) * (0.7 + 0.3 * (u.hp ? u.hp.now / u.hp.max : 1)) * (u.ap.regen < 3 ? 0.7 : 1) * (0.85 + 0.15 * Math.min(1, u.ap.now / Math.max(1, u.ap.max))) * (u.statuses.some((s: Any) => /stun|dizzy|charm|bribed|lost|sleep|subdue|panic/.test(s.id ?? s.status ?? '')) ? 0.6 : 1) }
  for (const o of (b.overlays ?? [])) { if (o.side === 'ally' && o.kind === 'drone') da += 6 }
  return Math.log(ha + 3) - Math.log(hf + 3) + STYLE.da * Math.log(da + 1.5) - STYLE.df * Math.log(df + 1.5)
}
interface Try { def: Any; target: Any; input: Any; ap: number }
function choices(run: Any, state: Any): Try[] {
  state.battle = run.battle
  const o = battleOptions(run.k, state)
  state.battle = null
  const out: Try[] = []
  for (const a of o.actions) {
    if (!a.ok || a.hold || a.id === 'end_turn' || /flee|surrender|escape/.test(a.id)) continue
    const targets = a.target === 'none' ? [null] : a.targets.filter((t: Any) => !t.blocks.length).map((t: Any) => t.target)
    for (const target of targets) {
      let combos: Any[] = [{}]
      for (const p of a.picks) {
        if (p.when && !combos.some((c) => c[p.when.key] === p.when.value)) continue
        const opts = p.options.filter((x: Any) => !x.blocks.length && pickApplies(x, target)).slice(0, 5)
        if (!opts.length) continue
        const next: Any[] = []
        for (const c of combos) {
          if (p.when && c[p.when.key] !== p.when.value) { next.push(c); continue }
          if (!p.required) next.push(c)
          for (const x of opts) next.push({ ...c, [p.key]: x.value })
        }
        combos = next.slice(0, 10)
      }
      for (const pick of combos) out.push({ def: run.k.battle.getAction(a.id), target, input: { action: a.id, ...(target ? { target } : {}), ...(Object.keys(pick).length ? { pick } : {}) }, ap: a.cost.ap })
    }
  }
  return out
}
export const USED = new Map<string, number>()
let peek = 0
export function smartStep(run: Any, u: Any, state: Any, samples = 3): boolean {
  if (u.uses['sim:steps'] >= 9 && u.uses['sim:round'] === run.battle.round) return false
  if (u.uses['sim:round'] !== run.battle.round) { u.uses['sim:round'] = run.battle.round; u.uses['sim:steps'] = 0 }
  u.uses['sim:steps'] += 1
  hits.clear()
  const base = value(run)
  const list: Array<{ c: Try; sum: number; ap: number; n: number }> = []
  const tryOne = (x: { c: Try; sum: number; ap: number; n: number }): boolean => {
    const r = new BattleRun(run.k, run.state, structuredClone(run.battle))
    r.battle.rolls += 100000 + (peek++ % 5000) * 50
    const me = r.unit(u.id)
    const ap0 = me.ap.now
    try { performAction(r, me, x.c.def, x.c.target, structuredClone(x.c.input)); r.settle() } catch { return false }
    x.sum += value(r); x.ap += Math.max(0, ap0 - me.ap.now); x.n++
    return true
  }
  const score = (x: { sum: number; ap: number; n: number }): number => (x.sum / x.n - base) / Math.max(0.6, x.ap / x.n)
  // 先每個各試兩次，再把看起來最好的五個多試幾次
  for (const c of choices(run, state)) { const x = { c, sum: 0, ap: 0, n: 0 }; if (tryOne(x) && tryOne(x)) list.push(x) }
  list.sort((a, b) => score(b) - score(a))
  const short = list.slice(0, 5)
  for (const x of short) for (let i = 0; i < samples; i++) tryOne(x)
  short.sort((a, b) => score(b) - score(a))
  const best = short.length ? { c: short[0]!.c, s: score(short[0]!) } : null
  // 多出來的行動點留得到下一回合（上限內）：沒有好處的不做
  const spare = u.ap.now - Math.max(0, u.ap.max - u.ap.regen)
  if (!best || best.s <= (spare > 0 ? 0.002 : 0.012)) return false
  try { performAction(run, u, best.c.def, best.c.target, best.c.input) } catch { return false }
  USED.set(best.c.def.id, (USED.get(best.c.def.id) ?? 0) + 1)
  return true
}

export interface Result { win: boolean; rounds: number; hp: number; pcHp: number; outcome: string; gels: number; foeActed: number; foeTurns: number; run: Any }
export interface FightOpts { brain?: 'dumb' | 'smart'; seed: number; cover?: string | Any; foes: Any[]; grade: number; samples?: number; maxRounds?: number; order?: string[]; watch?: (run: Any, u: Any, acted: boolean) => void; keepHp?: Record<string, number>; edge?: string; ambush?: string; memo?: boolean }
export function fight(g: Any, state: Any, o: FightOpts): Result {
  const hpBefore = Object.fromEntries(state.party.map((id: string) => [id, state.actors[id].hp]))
  if (o.keepHp) for (const [id, v] of Object.entries(o.keepHp)) state.actors[id].hp = v
  state.rng.seed = o.seed
  state.battle = null
  const allies = (o.order ?? state.party).map((id: string) => ({ from: 'actor', id }))
  cache.clear(); memoOn = o.memo !== false
  const run: Any = setupBattle(g.k, state, { mode: 'meat', grade: o.grade, allies, foes: o.foes, cover: o.cover ?? 'medium', ...(o.edge ? { edge: o.edge } : {}), ...(o.ambush ? { ambush: o.ambush } : {}) } as never)
  let guard = 0; let foeActed = 0; let foeTurns = 0
  let did = false
  while (!run.over && guard++ < 3000 && run.battle.round <= (o.maxRounds ?? 40)) {
    const u = run.current()
    if (!u) break
    const ally = u.side === 'ally'
    const acted = ally && u.control === 'player' && o.brain !== 'dumb' ? smartStep(run, u, state, o.samples ?? 3) : aiStep(run, u)
    o.watch?.(run, u, acted)
    did = did || acted
    run.settle()
    run.beats.length = 0; run.acts.length = 0
    if (!run.over && (!acted || u.out) && run.current()?.id === u.id) {
      if (!ally) { foeTurns++; if (did) foeActed++ }
      did = false
      advance(run)
    }
  }
  memoOn = false
  const mine = (Object.values(run.battle.units) as Any[]).filter((u) => u.side === 'ally' && u.actor && state.party.includes(u.actor))
  const now = mine.reduce((s, u) => s + (u.out ? 0 : u.hp.now), 0); const max = mine.reduce((s, u) => s + u.hp.max, 0)
  const pc = mine.find((u) => u.actor === state.pc)
  for (const id of state.party) state.actors[id].hp = hpBefore[id]
  return { win: run.battle.result?.outcome === 'win', rounds: run.battle.round, hp: now / max, pcHp: pc && !pc.out ? pc.hp.now / pc.hp.max : 0, outcome: run.battle.result?.outcome ?? 'timeout', gels: 0, foeActed, foeTurns, run }
}

export function wilson(k: number, n: number): [number, number] {
  const z = 1.96; const p = k / n; const d = 1 + z * z / n
  const c = p + z * z / (2 * n); const r = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n))
  return [(c - r) / d, (c + r) / d]
}
export const pct = (x: number): string => `${Math.round(x * 100)}%`
export interface Sum { n: number; win: number; lo: number; hi: number; rounds: number; hp: number; hpSe: number; timeout: number }
export function summary(rs: Result[]): Sum {
  const n = rs.length; const w = rs.filter((r) => r.win); const [lo, hi] = wilson(w.length, n)
  const mean = (xs: number[]): number => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0)
  const hp = w.map((r) => r.hp); const m = mean(hp)
  return { n, win: w.length / n, lo, hi, rounds: mean(rs.map((r) => r.rounds)), hp: m, hpSe: Math.sqrt(mean(hp.map((x) => (x - m) ** 2)) / Math.max(1, hp.length)), timeout: rs.filter((r) => r.outcome === 'timeout').length }
}
export const show = (s: Sum): string => `勝 ${pct(s.win)}（${pct(s.lo)}～${pct(s.hi)}）｜${s.rounds.toFixed(1)} 回合｜贏了剩 ${pct(s.hp)}${s.timeout ? `｜打不完 ${s.timeout}` : ''}`
export const args = (argv: string[]): Record<string, string> => Object.fromEntries(argv.map((a) => { const [k, v] = a.replace(/^--/, '').split('='); return [k!, v ?? '1'] }))

/** 第 i 場的敵方勢力：輪流；那個勢力在這一級湊不出這一組時換下一個 */
export function factionFor(g: Any, state: Any, i: number, kind: string, size: number, grade: number): string {
  for (let j = 0; j < FACTIONS.length; j++) {
    const f = FACTIONS[(i + j) % FACTIONS.length]!
    const key = `${f}/${kind}/${grade}`
    if (!BAD.has(key)) {
      try { setupBattle(g.k, state, { mode: 'meat', grade, allies: [{ from: 'actor', id: 'pc' }], foes: foesOf(kind, 4, grade, f, 't'), cover: 'medium' } as never); BAD.set(key, true) } catch { BAD.set(key, false) }
    }
    if (BAD.get(key)) return f
  }
  throw new Error('沒有湊得出的勢力')
}
const BAD = new Map<string, boolean>()
/** 打 n 場同一種遭遇，每場換敵人與骰子。 */
export function many(g: Any, state: Any, o: { kind: string; size: number; grade: number; n: number; brain?: 'dumb' | 'smart'; seed?: number; scale?: boolean } & Partial<FightOpts>): Result[] {
  const out: Result[] = []
  for (let i = 0; i < o.n; i++) {
    const s = (o.seed ?? 1000) + i
    out.push(fight(g, state, { ...o, seed: s, foes: foesOf(o.kind, o.size, o.grade, factionFor(g, state, i, o.kind, o.size, o.grade), `s${s}`, o.scale ?? true) } as FightOpts))
  }
  return out
}
