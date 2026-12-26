// 把一筆敵人資料變成單位的數字：目標表 × 兵種的修正 × 難度 × 強度係數（ENEMIES 1.5、第 13 節；ENEMY_ROSTER 開頭；BALANCE 7.2）。
// dev/work/M1-enemies.md 第四、五節。

import type { BattleMode, BattleOverlayInit, BattleSetup, BattleUnitInit, BattleWeapon, ContentRegistry, GameState, Grade, SyncGear, UnitRank, UnitRef, WeaponClassEntry } from '../../core'
import { ATTR_IDS, areaGrade, attrMod, battleAttr, enemyCoefFor, gradeDice, modeOf, weaponFromClass } from '../../core'
import type { Kernel } from '../../core'
import { DEFAULT_SYNC, ENEMY_CURVE, NET_CURVE, OVERLAY_POINTS, SHIFT_GEAR, SINK_EDGE, sinkLayers } from './curve'
import type { EncounterEntry, EncounterFoe, EnemyAttached, EnemyEntry } from './kinds'
import { isWreck, mechReadyOf, pilotMultipliers } from './mech'
import { isRec } from './unitdata'
import { NET_ONLY_KINDS, UNBRIDGED_KINDS, attachedProblems, enemyMode, netCapable, resolveEnemy, unitMode } from './kinds'

type Cx = Pick<Kernel, 'content'>

/** 掛在格上的東西的迴避加成（COMBAT_SYSTEM 9.1 節：迴避 13 = 目標表 + 3）。 */
const OVERLAY_EVADE = 3

export interface EnemyStats {
  grade: Grade
  rank: UnitRank
  hp: number
  /** 沒有橋的沒有感載這一條 */
  load?: number
  armor: number
  evade: number
  attack: number
  ap: number
  layers: number
  sensitivity: number
  dmgMult: { hp: number; load: number }
}

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))
const asGrade = (n: number) => clamp(Math.floor(n), 1, 5) as Grade
/** 強度係數最高 ×2（ENEMIES 第 13 節：傳奇人物）；資料與遭遇寫了更大的（格式檢查擋得到，程式裡直接給的）也夾在 2。 */
const STRENGTH_MAX = 2
const capStrength = (s: number) => Math.min(STRENGTH_MAX, s)

/** 沒寫等級時用場景的等級，夾在這個兵種的 grades 範圍裡（兵種不出現的等級照最近的那一級，不擋）。 */
export function gradeIn(e: EnemyEntry, sceneGrade: number): Grade {
  return asGrade(clamp(Math.floor(sceneGrade), e.grades[0], e.grades[1]))
}

/** 強度係數（雜兵一律 1；我方 4 人以上照資料或具名的 ×1.3；少於 4 人是對決的修正，各自的生命與傷害倍數）。 */
function strengthOf(e: EnemyEntry, allies: number, override?: number): { hp: number; dmg: number } {
  if (e.rank === 'minion') return { hp: 1, dmg: 1 }
  if (allies >= 4) {
    const s = capStrength(override ?? e.strength ?? (e.named ? 1.3 : 1))
    return { hp: s, dmg: s }
  }
  // 對決（ENEMIES 第 13 節）：不看具名的係數，也不看遭遇自己指定的
  if (e.rank === 'elite') return allies <= 1 ? { hp: 0.8, dmg: 0.8 } : { hp: 1, dmg: 1 }
  if (allies <= 1) return { hp: 0.35, dmg: 0.5 }
  if (allies === 2) return { hp: 0.8, dmg: 0.8 }
  return { hp: 1, dmg: 1 }
}

function statsOf(state: GameState, e: EnemyEntry, grade: Grade, allies: number, override?: number): EnemyStats {
  const g = grade - 1
  const m = e.mods ?? {}
  const c = enemyCoefFor(state.rules, grade, e.rank === 'boss')
  const s = strengthOf(e, allies, override)
  const bridged = !UNBRIDGED_KINDS.includes(e.kind)
  return {
    grade, rank: e.rank,
    hp: Math.round(ENEMY_CURVE.hp[e.rank][g]! * (m.hp ?? 1) * c.hp * s.hp),
    ...(bridged ? { load: Math.round(ENEMY_CURVE.load[e.rank][g]! * (m.load ?? 1) * c.load) } : {}),
    // 兵種的修正加減之後，護甲最少 0、行動點最少 1（ENEMIES 第 2 節 mods）
    armor: Math.max(0, ENEMY_CURVE.armor[g]! + (m.armor ?? 0)),
    evade: ENEMY_CURVE.evade[g]! + (m.evade ?? 0),
    attack: ENEMY_CURVE.attack[g]! + (m.attack ?? 0),
    ap: Math.max(1, ENEMY_CURVE.ap[e.rank] + (e.rank !== 'minion' && grade >= 4 ? 1 : 0) + (m.ap ?? 0)),
    layers: Math.max(1, ENEMY_CURVE.layers[e.rank] + (m.layers ?? 0) + sinkLayers(m.sink)),
    sensitivity: m.sensitivity ?? 50,
    dmgMult: { hp: ENEMY_CURVE.rankDamage[e.rank] * c.dmg * s.dmg, load: c.dmg * s.dmg },
  }
}

/** 一個兵種在這個等級、這個人數、這個強度下的數字。找不到敵人就丟錯。 */
export function enemyStats(k: Cx, state: GameState, id: string, o: { grade?: number; allies?: number; strength?: number } = {}): EnemyStats {
  const e = resolveEnemy(k.content, id)
  const grade = o.grade !== undefined ? asGrade(o.grade) : gradeIn(e, areaGradeOf(k, state))
  return statsOf(state, e, grade, o.allies ?? 4, o.strength)
}

// enemyStats 只需要內容；場景的等級要用核心的區等級（沒有等級可問時是 I 級）
function areaGradeOf(k: Cx, state: GameState): number {
  try { return areaGrade(k as unknown as Parameters<typeof areaGrade>[0], state) } catch { return 1 }
}

function buildWeapons(content: ContentRegistry, e: EnemyEntry, grade: Grade, attack: number): BattleWeapon[] {
  // 沒寫 weapons 當沒有武器（只有 constructs 的網內單位在現實開戰時不該走到這裡；防護，不丟 TypeError）
  return (e.weapons ?? []).map((w) => {
    const cls = content.get<WeaponClassEntry>('weapon_class', w.class)
    if (!cls) throw new Error(`沒有 ${w.class} 這種武器的類型`)
    const type = (w.type ?? cls.type) as string
    // 打感載的神經武器：打法是 capture 或 neural 的敵人，雜兵 4d6、精英 6d6、首領 11d6，再加同一條等級骰
    const hitsLoad = (type === 'neural' || type === 'pleasure') && (unitMode(e) === 'capture' || unitMode(e) === 'neural')
    const extraDice = hitsLoad ? ENEMY_CURVE.captureDice[e.rank] + gradeDice(grade) - cls.dice : gradeDice(grade)
    const weapon = weaponFromClass(content, w.class, {
      hit: attack, extraDice,
      ...(w.name !== undefined ? { name: w.name } : {}), ...(w.type !== undefined ? { type: w.type as BattleWeapon['type'] } : {}),
      ...(w.traits !== undefined ? { traits: w.traits } : {}),
      // 資料寫的是這一把最後的穿甲；weaponFromClass 的 pierce 是加在類型的穿甲上的
      pierce: w.pierce !== undefined ? w.pierce - cls.pierce : 0,
      ...(w.range !== undefined ? { range: w.range } : {}), ...(w.mag !== undefined ? { mag: w.mag } : {}),
    })
    // 武器的附帶效果（燃燒、義體失效、卡彈、炸膛……）：複製到 ext.fx，features/combat 的 fx 才讀得到（格式在載入時由 combat 查）
    if (w.fx !== undefined) weapon.ext = { ...(weapon.ext ?? {}), fx: structuredClone(w.fx) }
    return weapon
  })
}

/**
 * 這個單位開打時帶的附屬單位：UnitRef 寫了 attached 就用它蓋掉兵種自己的（寫空陣列就是不帶），沒寫照兵種的。
 * 蓋的那一份照同一套格式檢查，每一筆的 enemy 要查得到、而且是掛在格上的兵種；不對就丟錯（訊息寫出是哪一筆）。
 */
function attachedOf(k: Cx, e: EnemyEntry, ref: Record<string, unknown>): EnemyAttached[] | undefined {
  if (ref.attached === undefined) return e.attached
  const bad = attachedProblems(ref.attached, 'attached')
  if (bad.length) throw new Error(`${e.name}的附屬單位（UnitRef.attached）格式不對：${bad.join('；')}`)
  const list = ref.attached as EnemyAttached[]
  list.forEach((a, i) => {
    if (!k.content.has('enemy', a.enemy)) throw new Error(`${e.name}的附屬單位 attached[${i}]：沒有 ${a.enemy} 這個敵人`)
    const o = resolveEnemy(k.content, a.enemy)
    if (!isOverlay(o)) throw new Error(`${e.name}的附屬單位 attached[${i}]：${o.name}（${a.enemy}）不是掛在格上的兵種（position.size 要是 'overlay'）`)
  })
  return list
}

/** 「誰上場」的 enemy 來源：ref 是 { from: 'enemy', id, grade?, strength?, name?, attached? }。 */
export function enemyUnit(k: Cx, state: GameState, ref: Record<string, unknown>, ctx: { grade: number; allyCount: number; mode?: string }): BattleUnitInit {
  const id = typeof ref.id === 'string' ? ref.id : ''
  const e = resolveEnemy(k.content, id)
  if (isOverlay(e)) throw new Error(`${e.name}（${id}）是掛在格上的一台，不是一個單位：放進遭遇的 foes 由 setupFromEncounter 掛上去，或直接寫在 origin.ext.enemies.overlays`)
  // 戰場：內海的戰場照內海的表組（net），其餘都是現實（沒給戰場也是）。放錯戰場的兵種整步不成立
  const mode = ctx.mode === undefined ? undefined : modeOf(k.content, ctx.mode)
  const net = mode?.layer === 'net'
  wrongField(e, id, net, mode?.name ?? ctx.mode ?? '現實')
  const grade = typeof ref.grade === 'number' ? asGrade(ref.grade) : gradeIn(e, ctx.grade)
  if (net) return netUnit(k, state, ref, e, id, grade, ctx.allyCount, mode!)
  const st = statsOf(state, e, grade, ctx.allyCount, typeof ref.strength === 'number' ? ref.strength : undefined)
  const attrs = Object.fromEntries(ATTR_IDS.map((a) => [a, e.attrs?.[a] ?? 10])) as BattleUnitInit['attrs']
  // 墳場的殘骸沒有機師：沒有橋（標籤 unbridged），沒有感載這一條
  const wreck = isWreck(e)
  // 機師（kind: mech 且寫了 mech）：本人的生命與傷害照規則表 mech_rule.pilot（ENEMIES 11.1：×0.7、×0.8），並且不撤退（11.3）；機甲的資料放進 mech_ready，AI 在 features/mech
  const mechReady = e.kind === 'mech' && !wreck ? mechReadyOf(k.content, e, grade) : undefined
  // 外接鏈路的機甲（聖騎士；ENEMIES 11.4）：機師用頭盔接同步、不經過橋——他沒有橋（沒有感載），神經類打不到他
  const noBridge = Array.isArray(mechReady?.traits) && (mechReady!.traits as string[]).includes('external_link')
  const bridged = st.load !== undefined && !wreck && !noBridge
  const pilot = mechReady ? pilotMultipliers(k.content) : undefined
  const hpMax = pilot ? Math.max(1, Math.round(st.hp * pilot.hp)) : st.hp
  const dmgMult = pilot ? { hp: st.dmgMult.hp * pilot.dmg, load: st.dmgMult.load * pilot.dmg } : st.dmgMult
  const sink = e.mods?.sink
  const tags = [...new Set<string>([e.kind, ...(bridged ? [] : ['unbridged']), ...(e.traits ?? []), ...(e.tags ?? []), ...(sink !== undefined && sink >= SINK_EDGE ? ['sink_edge'] : [])])]
  // 招牌行動：技能的 id 放進 unit.ext.abilities.equipped（技能那一邊本來就認）；還沒轉的敘述 { name, text } 收下、不做效果
  const signature = (e.signature ?? []).filter((x): x is string => typeof x === 'string')
  const angel = e.angel !== undefined && e.angel !== 'none' ? e.angel : undefined
  const attached = attachedOf(k, e, ref)
  const mine: Record<string, unknown> = {
    ...(e.traits?.length ? { traits: [...e.traits] } : {}),
    ...(sink !== undefined ? { sink } : {}),
    ...(angel ? { angel } : {}),
    // 跟著主人的附屬單位：開打時（battle.start）由 overlays.ts 掛上去
    ...(attached?.length ? { attached: attached.map((a) => ({ ...a })) } : {}),
    ...pickedExt(ref),
  }
  const cyber = e.cyber?.length ? e.cyber.map((c) => ({ kind: c.kind, name: c.name, ...(c.contract ? { contract: true } : {}) })) : undefined
  return {
    name: typeof ref.name === 'string' ? ref.name : e.name, enemy: id, control: 'ai', grade, rank: e.rank,
    attrs, skills: e.skills ? { ...e.skills } : { composure: e.rank === 'minion' ? 0 : 2 },
    hp: { now: hpMax, max: hpMax }, armor: st.armor,
    ...(bridged ? { load: { now: 0, max: st.load! } } : {}),
    layers: 0, layersMax: st.layers, sensitivity: st.sensitivity, sink: 0,
    ap: { now: st.ap, max: st.ap, regen: 3 }, pools: {},
    weapons: buildWeapons(k.content, e, grade, st.attack), wield: 0,
    evade: st.evade, initBonus: attrMod(attrs.reflex), statuses: [], dmgMult, tags,
    // 要活的敵人白給兩條束帶：只在現實（內海是釘住，不用束帶）。資料明寫的 quick 照給
    quick: e.quick ? e.quick.map((q) => ({ ...q })) : unitMode(e) === 'capture' && (ctx.mode === undefined || modeOf(k.content, ctx.mode)?.layer === 'meat') ? [{ item: 'it_zip_tie', qty: 2 }] : [],
    uses: {}, wounds: {},
    ...(cyber ? { implants: cyber, cyber: cyber.length } : {}),
    ext: {
      ...(signature.length ? { abilities: { equipped: [...signature], tiers: {} } } : {}),
      ...(e.deck ? { deck: structuredClone(e.deck) } : {}),
      ...(mechReady ? { mech_ready: mechReady } : {}),
      ...(Object.keys(mine).length ? { enemies: mine } : {}),
    },
    ai: {
      focus: e.ai.focus, floor: e.ai.floor ?? 1, ...(e.ai.prefer !== undefined ? { prefer: e.ai.prefer } : {}), mode: unitMode(e), fleeBelow: e.ai.flee_below ?? 0, ...preferByTag(e),
      ...(mechReady ? { neverFlee: true } : e.ai.never_flee !== undefined ? { neverFlee: e.ai.never_flee } : {}),
      prefer_slots: [...e.position.prefer], coverUse: e.position.cover_use ?? 0.5,
    },
  }
}

// ---- 內海（M3-lace；ENEMIES 1.5 節的內海表、第 2 節、第 9 節；dev/adr/0018 第四節與 N18、N19） ----

/** 換色的蕾絲（X7）：ai.prefer_by_color 換成核心認的 ai.prefer_by_tag（標籤 lace:<顏色>）。 */
const preferByTag = (e: EnemyEntry): { prefer_by_tag?: Record<string, string> } => {
  const by = e.ai.prefer_by_color
  if (!by) return {}
  const out = Object.fromEntries(Object.entries(by).filter(([, v]) => typeof v === 'string').map(([c, v]) => [`lace:${c}`, v as string]))
  return Object.keys(out).length ? { prefer_by_tag: out } : {}
}

/** UnitRef 帶的 color、layer（enemy_pick 的選填欄位）：原樣放到 ext.enemies，不影響數字。 */
function pickedExt(ref: Record<string, unknown>): Record<string, unknown> {
  const layer = ref.layer
  return {
    ...(typeof ref.color === 'string' ? { color: ref.color } : {}),
    ...(typeof layer === 'string' || (typeof layer === 'number' && Number.isFinite(layer)) ? { layer } : {}),
  }
}

/** 放錯戰場的兵種：蕾絲與網內的程式不能進現實；沒有構裝（也不是蕾絲、程式）的不能進內海。訊息寫出兵種與戰場。 */
function wrongField(e: EnemyEntry, id: string, net: boolean, fieldName: string): void {
  if (!net && NET_ONLY_KINDS.includes(e.kind)) throw new Error(`${e.name}（${id}，${e.kind}）是網內的兵種，不能放進現實的戰鬥（戰場：${fieldName}）`)
  if (net && !netCapable(e)) throw new Error(`${e.name}（${id}，${e.kind}）沒有 constructs，也不是蕾絲或程式，不能放進內海的戰鬥（戰場：${fieldName}）`)
}

export interface NetStats {
  grade: Grade
  rank: UnitRank
  load: number
  guard: number
  ram: number
  ramRegen: number
  firewall: number
  attack: number
  ap: number
  layers: number
  sensitivity: number
  dmgMult: { hp: number; load: number }
}

/** 內海首領的感載照進網的人數縮（ENEMIES 第 13 節的對決表；fix-v017 F2）：一個人 ×0.35、兩個人 ×0.5，三人以上不變。精英與雜兵不縮。 */
const netLoadScale = (rank: EnemyEntry['rank'], allies: number): number => (rank !== 'boss' ? 1 : allies <= 1 ? 0.35 : allies === 2 ? 0.5 : 1)

/** 內海的數字：內海表 × 兵種的修正 × 難度 × 強度係數。位階的傷害倍率在內海不用（hp 倍率是 1，感載照難度與強度）。 */
function netStatsOf(state: GameState, e: EnemyEntry, grade: Grade, allies: number, override?: number): NetStats {
  const g = grade - 1
  const m = e.mods ?? {}
  const c = enemyCoefFor(state.rules, grade, e.rank === 'boss')
  const s = strengthOf(e, allies, override)
  return {
    grade, rank: e.rank,
    load: Math.round(ENEMY_CURVE.load[e.rank][g]! * (m.load ?? 1) * c.load * netLoadScale(e.rank, allies)),
    guard: Math.max(0, NET_CURVE.guard[g]! + (m.guard ?? 0)),
    ram: Math.max(1, NET_CURVE.ram[e.rank][g]! + (m.ram ?? 0)),
    ramRegen: NET_CURVE.ramRegen[g]!,
    firewall: NET_CURVE.firewall + grade + (m.evade ?? 0),
    attack: NET_CURVE.attack[g]! + (m.attack ?? 0),
    ap: Math.max(1, ENEMY_CURVE.ap[e.rank] + (e.rank !== 'minion' && grade >= 4 ? 1 : 0) + (m.ap ?? 0)),
    layers: Math.max(1, ENEMY_CURVE.layers[e.rank] + (m.layers ?? 0) + sinkLayers(m.sink)),
    sensitivity: m.sensitivity ?? 50,
    dmgMult: { hp: 1, load: c.dmg * s.dmg },
  }
}

/** 內海的武器構裝：武器類型只決定距離、遮蔽倍率與特性；骰數照位階（雜兵 4、精英 5、首領 6）加等級骰；花 RAM、沒有彈匣；預設神經。id 是構裝的 id。 */
function buildConstructs(k: Cx, e: EnemyEntry, grade: Grade, attack: number, mode: BattleMode): BattleWeapon[] {
  return (e.constructs ?? []).map((c) => {
    const cls = k.content.get<WeaponClassEntry>('weapon_class', c.class)
    if (!cls) throw new Error(`沒有 ${c.class} 這種武器的類型（${e.name}的構裝 ${c.id}）`)
    const w = weaponFromClass(k.content, c.class, {
      id: c.id, name: c.name ?? cls.name, hit: attack,
      // 總骰數 = 位階的骰數 ＋ 等級骰（類型自己的骰數換掉）
      extraDice: NET_CURVE.dice[e.rank] + gradeDice(grade) - cls.dice,
      type: (c.type ?? (cls.type === 'pleasure' ? 'pleasure' : 'neural')) as BattleWeapon['type'],
      ...(c.traits !== undefined ? { traits: c.traits } : {}), ...(c.range !== undefined ? { range: c.range } : {}),
    })
    delete w.mag
    w.attr = battleAttr(mode, cls.attr)
    w.pool = { ram: c.ram ?? 1 }
    // 效果記號（M6-evergleam-foes）：放在武器的 ext.marks，netcombat 的 marks.ts 命中時讀（兩個功能只約定這個鍵與值的格式）
    if (Array.isArray(c.marks) && c.marks.length) w.ext = { ...(w.ext ?? {}), marks: [...c.marks] }
    return w
  })
}

/** 固定的檔位、上限與會不會換檔：沒寫是雜兵標準、精英深、首領 shift；shift 先開深檔（上限深檔），自己的回合開始時照感載換（netcombat，N25）。 */
function syncOf(e: EnemyEntry): { sync: SyncGear; max: SyncGear; shift: boolean } {
  const want = e.sync ?? DEFAULT_SYNC[e.rank]
  if (want === 'shift') return { sync: SHIFT_GEAR, max: SHIFT_GEAR, shift: true }
  return { sync: want, max: want, shift: false }
}

/** 內海的單位：沒有生命、防護、RAM、武器構裝、固定的同步檔位、蕾絲的顏色、管理行動的次數。 */
function netUnit(k: Cx, state: GameState, ref: Record<string, unknown>, e: EnemyEntry, id: string, grade: Grade, allyCount: number, mode: BattleMode): BattleUnitInit {
  const st = netStatsOf(state, e, grade, allyCount, typeof ref.strength === 'number' ? ref.strength : undefined)
  const attrs = Object.fromEntries(ATTR_IDS.map((a) => [a, e.attrs?.[a] ?? 10])) as BattleUnitInit['attrs']
  const { sync, max, shift } = syncOf(e)
  const admin = typeof e.admin === 'number' && e.admin > 0 ? e.admin : 0
  const lace = e.kind === 'lace'
  const sink = e.mods?.sink
  const tags = [...new Set<string>([
    e.kind, ...(lace && e.color ? ['lace', `lace:${e.color}`] : []), ...(lace && e.color === 'pink') || admin > 0 ? ['tether'] : [],
    ...(admin > 0 ? ['admin', 'netrunner'] : []), ...(e.persona ? ['persona'] : []), `sync:${sync}`,
    ...(e.traits ?? []), ...(e.tags ?? []), ...(sink !== undefined && sink >= SINK_EDGE ? ['sink_edge'] : []),
    // 碎片（M6-evergleam-foes）：標籤 fragment；標「主」的另帶 fragment:lord
    ...(isRec(e.fragment) ? ['fragment', ...(e.fragment.lord === true ? ['fragment:lord'] : [])] : []),
  ])]
  const signature = (e.signature ?? []).filter((x): x is string => typeof x === 'string')
  const attached = attachedOf(k, e, ref)
  const mine: Record<string, unknown> = {
    ...(e.traits?.length ? { traits: [...e.traits] } : {}),
    ...(sink !== undefined ? { sink } : {}),
    ...(attached?.length ? { attached: attached.map((a) => ({ ...a })) } : {}),
    ...(e.color ? { color: e.color } : {}),
    ...pickedExt(ref),
  }
  const constructs = buildConstructs(k, e, grade, st.attack, mode)
  const deck = e.deck
  return {
    name: typeof ref.name === 'string' ? ref.name : e.name, enemy: id, control: 'ai', grade, rank: e.rank,
    attrs, skills: e.skills ? { ...e.skills } : { composure: e.rank === 'minion' ? 0 : 2 },
    armor: st.guard,
    load: { now: 0, max: st.load },
    layers: 0, layersMax: st.layers, sensitivity: st.sensitivity, sink: 0,
    ap: { now: st.ap, max: st.ap, regen: 3 }, pools: { ram: { now: st.ram, max: st.ram, regen: st.ramRegen } },
    weapons: constructs, wield: 0,
    evade: st.firewall, initBonus: attrMod(attrs.reflex), statuses: [], dmgMult: st.dmgMult, tags,
    quick: e.quick ? e.quick.map((q) => ({ ...q })) : [],
    uses: {}, wounds: {},
    ext: {
      ...(signature.length ? { abilities: { equipped: [...signature], tiers: {} } } : {}),
      net: { sync, sync_max: max, ...(shift ? { shift: true } : {}), ...(admin > 0 ? { admin } : {}) },
      // 讓破損與駭入程式的讀法和角色一樣（netcombat、hack 讀 unit.ext.deck）
      deck: {
        grade: deck?.grade ?? Math.min(4, grade), firewall: deck?.firewall ?? st.firewall, slots: deck ? [...deck.slots] : [], ...(deck?.tree ? { tree: deck.tree } : {}),
        constructs: (e.constructs ?? []).map((c) => ({ id: c.id, class: 'weapon', grade })),
      },
      ...(Object.keys(mine).length ? { enemies: mine } : {}),
    },
    ai: {
      focus: e.ai.focus, floor: e.ai.floor ?? 1, ...(e.ai.prefer !== undefined ? { prefer: e.ai.prefer } : {}),
      // 內海的單位沒有生命：lethal 一律改看感載
      mode: enemyMode(e) === 'capture' ? 'capture' : 'neural', fleeBelow: e.ai.flee_below ?? 0, ...preferByTag(e),
      ...(e.ai.never_flee !== undefined ? { neverFlee: e.ai.never_flee } : {}),
      prefer_slots: [...e.position.prefer], coverUse: e.position.cover_use ?? 0.5,
      ...(e.ai.prefer_deep_sync === true ? { ext: { preferDeepSync: true } } : {}),
    },
  }
}

// ---- 掛在格上的一台（ENEMIES 第 10 節） ----

/** 這個兵種是不是掛在格上的一台（position.size: 'overlay'）。 */
export const isOverlay = (e: EnemyEntry): boolean => e.position.size === 'overlay'

/**
 * 一台掛在格上的敵人（ENEMIES 第 10 節）：耐久 = 生命（目標表 × 修正 × 難度）、護甲照表加修正、迴避 = 目標表的迴避 + 3 + 修正；
 * 武器是 weapons 的第一把（命中照目標表）；傷害倍率照位階與難度（ext.dmgMult）。side、slot、owner 由呼叫的人補。
 * 沒有操作者的（巡邏用的、砲塔）auto；跟著主人的 autonomous——兩個旗標也由呼叫的人給。
 * attached：跟著主人的，等級最多照主人的（主人借到低一級的委託時，帶的那一台跟著降；fix-v017 F2）。
 */
export function overlayInit(k: Cx, state: GameState, id: string, o: { grade: number; allyCount: number; strength?: number; attached?: boolean }): Omit<BattleOverlayInit, 'side' | 'slot'> {
  const e = resolveEnemy(k.content, id)
  if (!isOverlay(e) || !e.overlay) throw new Error(`${e.name}（${id}）不是掛在格上的兵種（position.size 要是 'overlay'）`)
  const grade = o.attached ? asGrade(Math.min(e.grades[1], Math.floor(o.grade))) : gradeIn(e, o.grade)
  const st = statsOf(state, e, grade, o.allyCount, o.strength)
  const weapon = buildWeapons(k.content, e, grade, st.attack)[0]
  return {
    kind: e.overlay.kind, name: e.name,
    hp: { now: st.hp, max: st.hp }, armor: st.armor, evade: st.evade + OVERLAY_EVADE,
    ...(weapon ? { weapon } : {}),
    ext: { enemy: id, grade, dmgMult: st.dmgMult, ...(e.overlay.fixed || e.overlay.kind === 'turret' ? { fixed: true } : {}) },
  }
}

// ---- 遭遇 ----

const RANK_ORDER: Record<string, number> = { minion: 0, elite: 1, boss: 2 }

/** 遭遇的點數：每個敵人 points[rank]；高一級以上 ×1.75；強度係數（雜兵不乘）也乘上去。 */
export function encounterPoints(k: Cx, foes: EncounterFoe[], grade: number): number {
  let total = 0
  for (const f of foes) {
    const e = resolveEnemy(k.content, f.enemy)
    const fg = f.grade !== undefined ? f.grade : gradeIn(e, grade)
    // 掛在格上的小型無人機與砲塔每一台 0.5 點（附屬單位不另外算：它們不在遭遇的 foes 裡）
    if (isOverlay(e)) {
      total += OVERLAY_POINTS * (fg >= grade + 1 ? 1.75 : 1)
      continue
    }
    const s = e.rank === 'minion' ? 1 : capStrength(f.strength ?? e.strength ?? (e.named ? 1.3 : 1))
    total += ENEMY_CURVE.points[e.rank] * (fg >= grade + 1 ? 1.75 : 1) * s
  }
  return total
}

/** 照遭遇的資料組出開打的設定。找不到就丟錯。 */
export function setupFromEncounter(k: Cx, _state: GameState, encounterId: string, o: { allies: UnitRef[]; mode?: string }): BattleSetup {
  const enc = k.content.get<EncounterEntry>('encounter', encounterId)
  if (!enc) throw new Error(`沒有 ${encounterId} 這個遭遇`)
  // 沒寫勢力時用位階最高的那個敵人的（一樣高取前面的；none 就不寫）
  let faction = enc.faction
  if (faction === undefined) {
    let best: EnemyEntry | undefined
    for (const f of enc.foes) {
      const e = resolveEnemy(k.content, f.enemy)
      if (!best || RANK_ORDER[e.rank]! > RANK_ORDER[best.rank]!) best = e
    }
    faction = best?.faction
  }
  // 掛在格上的兵種不是一個單位：放進 origin.ext.enemies.overlays，開打時（battle.start）掛上去；其餘的是上場的人
  const foes: UnitRef[] = []
  const overlays: Array<{ enemy: string; slot?: number; grade?: number }> = []
  for (const f of enc.foes) {
    if (isOverlay(resolveEnemy(k.content, f.enemy))) {
      overlays.push({ enemy: f.enemy, ...(f.slot !== undefined ? { slot: f.slot } : {}), ...(f.grade !== undefined ? { grade: f.grade } : {}) })
      continue
    }
    foes.push({
      from: 'enemy', id: f.enemy,
      ...(f.grade !== undefined ? { grade: f.grade } : {}), ...(f.slot !== undefined ? { slot: f.slot } : {}), ...(f.strength !== undefined ? { strength: f.strength } : {}),
    })
  }
  if (!foes.length) throw new Error(`遭遇 ${encounterId} 的敵人都是掛在格上的一台：要有至少一個佔格的敵人`)
  const ext = { ...(enc.traits === false ? { traits: false } : {}), ...(overlays.length ? { enemies: { overlays } } : {}) }
  return {
    mode: o.mode ?? 'meat', grade: enc.grade as Grade, cover: enc.cover, allies: o.allies, foes,
    // 開戰時擲特徵（E10）：遭遇寫 traits: false 就不擲（基準遭遇在資料裡寫）；掛在格上的敵人放 ext.enemies.overlays
    origin: {
      encounter: encounterId, escapable: enc.escapable ?? true, place: enc.name, ...(faction && faction !== 'none' ? { faction } : {}),
      ...(Object.keys(ext).length ? { ext } : {}),
    },
    ...(enc.ambush ? { ambush: enc.ambush } : {}), ...(enc.field ? { field: enc.field } : {}), ...(enc.nodes ? { nodes: enc.nodes } : {}),
  }
}
