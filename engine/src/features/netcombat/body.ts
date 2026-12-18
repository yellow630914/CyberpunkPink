// L6 功能 netcombat：內海的構裝體（M6-construct；ITEMS 11.6 節；CYBERSPACE 4.2、第 5 節的機師列、6.4 節；SKILL_TREES 機師「編隊」的內海欄；DATA 7.3 節；dev/adr/0021 第二節末、W14）。
// 構裝體是 class: body 的構裝（格式在 features/deck）：機師的大型化身，規則和現實的機甲相同，但走 netcombat 與 deck，不經 features/mech（兩邊不 import；核心的機體容器是共用的那一半）。
//
// 行動 net_body「啟動構裝體」（3 點、每場一次、modes: ['net']）：核心的 run.mountHull，track: 'load'（感載類的傷害先打構裝體）、hp ＝ 構裝體的耐久、armor ＝ 構裝體的防護加值（guard_bonus；
//   停機與開艙時核心不算它）、ap 每回合多回 2、turns ＝ 2＋同步（lasting_plus_1 再 +1）、武器換成構裝體的那一件、backlash ＝ 20% × 同步檔位的倍率（淺 10、標準 20、深 30、全 50；換檔後 setGear 重算）。
//   條件（一條一個原因）：甲板上裝著一件構裝體、要有它 needs 的專屬構裝（沒寫是 unique:cockpit 駕駛艙）；那一件沒打爛；同步（基本功）≥ 構裝體的級；學了「編隊」（條件 ability；沒有人註冊就當作有）；
//   這一場還沒啟動過。特性：deep_only 深檔以下開不了、no_move 啟動期間不能換位（狀態 body_heavy，規則表 battle_status 要有）、gate_trace_5 啟動時追蹤度 +5（有 trace 量表才加）、lasting_plus_1、
//   backlash_plus_10 回灌另外 +10 個百分點（天使像沒有安全限制；M7-net-gaps 第 9 項：記在機體的 ext.backlash_plus，啟動與換檔重算都加）。
// 停機：機師過載 → 停機一回合（和 features/mech 同一條：核心的 stalled；他下一個自己的回合開始恢復，停的那一回合不倒數、不給行動點加值、武器不能用「構裝體停機了，武器不能用。」）。
// 打爛：hull.end 的 break → 機師感載 +15（exact）、單位的 ext.net.body 記 { id, used, wrecked: true }（戰鬥結束時 features/deck 的 onEnd 讀它，把那一件記進 ext.deck.wrecked）；其餘原因照常結束、只記剩的耐久。
// W14：打在構裝體上的感載不加沉溺、不乘機師的敏感度（核心做；這裡不處理）。
// 0km-W15：打穿時溢出的感載照舊丟掉、不打機師；機師學了共鳴駕駛時，溢出的一半分給相鄰的一名隊友（分擔；features/abilities/hull.ts 聽核心的 hull.hit 做，這裡不處理；dev/adr/0127）。
// 單位的資料：unit.ext.deck.constructs（features/deck 放：{ id, class, grade, wrecked? }）、unit.skills（同步）、unit.ext.net.body（這裡寫）。不 import 別的功能。
// 0km-W2：構裝體（和它的武器）可以寫 area；構裝體的 on_activate 在啟動時做；構裝體武器的 do 與構裝體的 on_attack 在 construct.ts 的 attack.after。
// 對外：BODY_ACTION、BODY_STATUS、bodyBlocks、mountBody、refreshBodyBacklash、isBody。

import type { AttrId, BattleActionDef, BattleRun, BattleUnit, BattleView, BattleWeapon, Kernel, SyncGear } from '../../core'
import { BattleBlocked, attrMod, battleAttr, isRecord, statusRuleOf, syncRuleOf, unitTag, weaponFromClass } from '../../core'
import { bodyArea, runActivate } from './construct'
import type { ConstructInfo } from './model'
import { MODES, OWNER, bodyRules, constructEntry, ensureNet, gearIdx, gearOf, isText } from './model'
import { addTrace, traceOf } from './out'

export const BODY_ACTION = 'net_body'
/** no_move 特性的狀態（規則表 battle_status 要有：no_move: true、until: battle_end、kind: debuff）。 */
export const BODY_STATUS = 'body_heavy'
/** 構裝體沒寫 needs 時要的專屬構裝（ITEMS 11.6 節：要有專屬構裝「駕駛艙」才能啟動）。 */
const DEFAULT_NEEDS = ['unique:cockpit']
/** 專屬構裝查不到名字時的叫法。 */
const UNIQUE_NAME: Record<string, string> = { cockpit: '駕駛艙' }

const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v)

/** 構裝體的內容（只讀；格式由 features/deck 定義，這裡只認用到的欄位）。 */
interface BodyInfo extends ConstructInfo {
  durability?: number | number[]
  guard_bonus?: number
  weapon?: string | Record<string, unknown>
  needs?: string[]
  traits?: string[]
  series?: string
}

/** 單位甲板上裝著的一件構裝體。 */
interface BodyPick {
  id: string
  entry: BodyInfo
  /** 實際照幾級算（unit.ext.deck.constructs 的 grade：甲板夾過的） */
  level: number
  wrecked: boolean
}

/** 甲板上裝著的構裝體（照槽的順序）：unit.ext.deck.constructs 裡 class 是 body 的。class 沒寫的照內容補。 */
function bodiesOf(k: Pick<Kernel, 'content'>, u: BattleUnit): BodyPick[] {
  const d = u.ext.deck
  if (!isRecord(d) || !Array.isArray(d.constructs)) return []
  const out: BodyPick[] = []
  for (const c of d.constructs) {
    if (!isRecord(c) || !isText(c.id)) continue
    const entry = constructEntry(k, c.id) as BodyInfo | undefined
    const cls = isText(c.class) ? c.class : entry?.class
    if (cls !== 'body' || !entry) continue
    out.push({ id: c.id, entry, level: isInt(c.grade) ? c.grade : entry.grade ?? 1, wrecked: c.wrecked === true })
  }
  return out
}

/** 要啟動的那一件：第一件沒打爛的；都打爛了就是第一件。沒有構裝體是 undefined。 */
const pickBody = (k: Pick<Kernel, 'content'>, u: BattleUnit): BodyPick | undefined => {
  const list = bodiesOf(k, u)
  return list.find((b) => !b.wrecked) ?? list[0]
}

/** 這個單位有沒有可以啟動的構裝體（甲板上裝著；打爛的也算有，按鈕灰著寫原因）。 */
export const hasBody = (k: Pick<Kernel, 'content'>, u: BattleUnit): boolean => bodiesOf(k, u).length > 0

/** 構裝體的特性（封閉的鍵，沒寫是沒有）。 */
const traitsOf = (e: BodyInfo): string[] => (Array.isArray(e.traits) ? e.traits.filter(isText) : [])

/** 耐久：數字就是它；陣列照等級取（第 1 項是 I 級，比陣列長的取最後一項，比 I 級低取第 1 項）。查不到是 undefined。 */
export function durabilityOf(e: BodyInfo, level: number): number | undefined {
  const d = e.durability
  if (isInt(d) && d >= 1) return d
  if (Array.isArray(d) && d.length > 0 && d.every((n) => isInt(n) && n >= 1)) return d[Math.max(0, Math.min(d.length - 1, Math.floor(level) - 1))]
  return undefined
}

/** 這個單位現在是不是穿著構裝體（核心的機體：owner 是 netcombat、ext.body 記著構裝體的 id）。 */
export const isBody = (u: BattleUnit): boolean => !!u.hull && u.hull.owner === OWNER && typeof u.hull.ext?.body === 'string'

/** 單位的 ext.net.body：這一場啟動過沒有（used）、打爛了沒有（wrecked）、機體下來時剩多少耐久（left）。 */
interface BodyMark {
  id: string
  used: boolean
  wrecked?: boolean
  left?: number
}
const markOf = (u: BattleUnit): BodyMark | undefined => {
  const n = u.ext.net
  const b = isRecord(n) && isRecord(n.body) ? n.body : undefined
  return b && isText(b.id) ? ({ id: b.id, used: b.used === true, ...(b.wrecked === true ? { wrecked: true } : {}), ...(isInt(b.left) ? { left: b.left } : {}) }) : undefined
}
const writeMark = (u: BattleUnit, m: BodyMark): void => {
  ensureNet(u).body = m
}

// ---- 啟動的條件 ----

/** 單位的同步等級（基本功「同步」；沒有是 0）。 */
const syncLevel = (view: Pick<BattleView, 'k'>, u: BattleUnit): number => u.skills[syncRuleOf(view.k.content).skill] ?? 0

/** needs 的一條 unique:<名字>：單位甲板上有 class 是 unique、id 或系列叫這個名字的構裝，或單位帶標籤 unique:<名字>（招牌能力給專屬構裝時用）。回傳要寫在原因裡的名字；有了是 null。 */
function uniqueMissing(k: Pick<Kernel, 'content'>, u: BattleUnit, name: string): string | null {
  if (u.tags.includes(`unique:${name}`)) return null
  const d = u.ext.deck
  const list = isRecord(d) && Array.isArray(d.constructs) ? d.constructs : []
  let shown = UNIQUE_NAME[name] ?? name
  for (const c of list) {
    if (!isRecord(c) || !isText(c.id)) continue
    const e = constructEntry(k, c.id) as BodyInfo | undefined
    const cls = isText(c.class) ? c.class : e?.class
    if (cls === 'unique' && (c.id === name || e?.series === name)) return null
  }
  // 名字：內容裡 id 或系列叫這個名字的專屬構裝
  if (k.content.hasKind('construct')) {
    const found = k.content.list<BodyInfo>('construct').find((e) => e.class === 'unique' && (e.id === name || e.series === name))
    if (found) shown = found.name
  }
  return shown
}

/** 學了「編隊」嗎：條件 ability 有人註冊才問；沒有人註冊、或單位不是角色，當作有。 */
function learned(view: BattleView, u: BattleUnit): boolean {
  const rules = bodyRules(view.k)
  if (!u.actor || !view.state.actors[u.actor] || !view.k.conditions.kinds().includes('ability')) return true
  return view.k.conditions.test({ kind: 'ability', id: rules.ability, who: u.actor }, { state: view.state, actor: u.actor, stats: view.k.stats, timeRules: view.k.timeRules })
}

/** 這個單位啟動不了構裝體的原因，一條一個條件；空的就是啟動得了。 */
export function bodyBlocks(view: BattleView, u: BattleUnit): string[] {
  const pick = pickBody(view.k, u)
  if (!pick) return ['甲板上沒有裝構裝體。']
  const e = pick.entry
  const out: string[] = []
  // 1. 專屬構裝（駕駛艙）
  const needs = Array.isArray(e.needs) ? e.needs : DEFAULT_NEEDS
  let needSync = e.grade ?? pick.level
  for (const need of needs) {
    if (need.startsWith('unique:')) {
      const missing = uniqueMissing(view.k, u, need.slice('unique:'.length))
      if (missing !== null) out.push(`沒有裝專屬構裝「${missing}」：${e.name}要有它才能啟動。`)
    } else if (need.startsWith('sync>=')) needSync = Math.max(needSync, Number(need.slice('sync>='.length)) || 0)
  }
  // 2. 打爛了
  if (pick.wrecked) out.push('構裝體還沒修好。')
  // 資料不完整
  if (durabilityOf(e, pick.level) === undefined || !weaponRaw(view.k, e)) out.push(`查不到${e.name}的耐久或武器：資料不完整。`)
  // 3. 同步
  const sync = syncLevel(view, u)
  if (sync < needSync) out.push(`同步不夠：要 ${needSync}，你是 ${sync}。`)
  // 4. 編隊
  if (!learned(view, u)) out.push(`還沒學會「${bodyRules(view.k).ability_name}」，不能啟動構裝體。`)
  // 5. 這一場只能一次
  if (markOf(u)?.used) out.push('這一場已經啟動過了。')
  else if (u.hull) out.push('身上已經有機體了。')
  // 特性：deep_only
  if (traitsOf(e).includes('deep_only') && gearIdx(gearOf(u) ?? 'standard') < gearIdx('deep')) out.push(`${e.name}只有深檔以上能啟動（現在是${gearLabel(view, gearOf(u) ?? 'standard')}）。`)
  return out
}

const gearLabel = (view: Pick<BattleView, 'k'>, gear: SyncGear): string => `${syncRuleOf(view.k.content).gears[gear].name}檔`

// ---- 構裝體的武器 ----

const diceOf = (v: unknown): number | undefined => (isInt(v) && v >= 1 ? v : typeof v === 'string' && /^[1-9]\d*d6$/.test(v) ? Number(v.slice(0, -2)) : undefined)

/** 武器的那一筆：寫 id 的要指到 class 是 weapon 的構裝（B130：指到別的 class 是資料不完整，條件要擋），內嵌的就是那一筆；解不出來是 undefined。 */
function weaponRaw(k: Pick<Kernel, 'content'>, e: BodyInfo): Record<string, unknown> | undefined {
  if (typeof e.weapon === 'string') {
    const ref = constructEntry(k, e.weapon) as (BodyInfo & Record<string, unknown>) | undefined
    return ref && ref.class === 'weapon' ? ref : undefined
  }
  return isRecord(e.weapon) ? e.weapon : undefined
}

/** 構裝體的武器：weapon 寫 id 的是那件武器構裝（class: weapon）的資料，內嵌的就是那一筆；命中與固定傷害的屬性照戰場代替過的（內海：體格由意志代替；傷害一律是魅力）。 */
function bodyWeapon(run: BattleRun, u: BattleUnit, e: BodyInfo): BattleWeapon | null {
  const raw = weaponRaw(run.k, e)
  if (!raw) return null
  const dice = diceOf(raw.dice)
  const archetype = isText(raw.archetype) && run.k.content.has('weapon_class', raw.archetype) ? raw.archetype : undefined
  const melee = Array.isArray(raw.traits) && raw.traits.includes('melee')
  const jam = raw.type === 'jam'
  const type = raw.type === 'pleasure' ? 'pleasure' : 'neural'
  const traits = [...(Array.isArray(raw.traits) ? raw.traits.filter(isText) : []), ...(jam ? ['jam'] : [])]
  const range = Array.isArray(raw.range) && raw.range.length === 2 ? ([Number(raw.range[0]), Number(raw.range[1])] as [number, number]) : undefined
  const flatAttr = battleAttr(run.mode, 'charm')
  const flat = attrMod(u.attrs[flatAttr] ?? 10)
  const id = typeof e.weapon === 'string' ? e.weapon : `${e.id}:weapon`
  const name = isText(raw.name) ? raw.name : e.name
  let w: BattleWeapon
  if (archetype) {
    const cls = run.k.content.require<{ id: string; attr: AttrId; skill: string }>('weapon_class', archetype)
    const hitAttr = battleAttr(run.mode, cls.attr)
    w = weaponFromClass(run.k.content, archetype, { id, name, hit: attrMod(u.attrs[hitAttr] ?? 10) + (u.skills[cls.skill] ?? 0), flat, type, ...(range ? { range } : {}), ...(traits.length ? { traits } : {}) })
    w.attr = hitAttr
  } else {
    const attr = battleAttr(run.mode, melee ? 'body' : 'reflex')
    const skill = melee ? 'brawl' : 'firearms'
    w = {
      id, name, class: melee ? 'neural_melee' : 'neural_gun', dice: dice ?? 1, flat, type, range: range ?? [1, 5], pierce: 0,
      hit: attrMod(u.attrs[attr] ?? 10) + (u.skills[skill] ?? 0), attr, skill, coverMult: 0.5, traits,
    }
  }
  if (dice !== undefined) w.dice = dice
  if (typeof raw.cover_mult === 'number' && Number.isFinite(raw.cover_mult) && raw.cover_mult >= 0) w.coverMult = raw.cover_mult
  // 內海的武器構裝沒有彈匣，每次攻擊從 RAM 花
  delete w.mag
  w.pool = { ram: isInt(raw.ram) ? raw.ram : 1 }
  // 範圍攻擊：構裝體武器自己寫的 area，與構裝體（及進階、終極）寫的 area，取大的（0km-W2）。refs 的武器構裝本身的 area 由 weaponFromClass 與它自己的資料決定
  const area = bodyArea(e, u, raw)
  const refArea = isRecord(raw.area) ? Number((raw.area as Record<string, unknown>).cells) : 0
  if (area) w.area = { cells: Math.max(area.cells, w.area?.cells ?? 0, refArea) as 2 | 3 }
  return w
}

// ---- 回灌 ----

/** 回灌的比例（0～1）：基本百分比 × 同步檔位的倍率（loadPct ÷ 100），再加 plus（特性 backlash_plus_10 是 0.1；M7-net-gaps 第 9 項）。 */
export function bodyBacklash(view: Pick<BattleView, 'k'>, gear: SyncGear, plus = 0): number {
  const pct = (bodyRules(view.k).backlash_pct * syncRuleOf(view.k.content).gears[gear].loadPct) / 100
  return Math.max(0, Math.min(1, pct / 100 + plus))
}

/** 特性 backlash_plus_10：回灌另外加的比例。 */
const BACKLASH_PLUS = 0.1

/** 機體上記的回灌加成（hull.ext.backlash_plus；數字才算）。 */
const backlashPlusOf = (u: BattleUnit): number => {
  const v = u.hull?.ext?.backlash_plus
  return typeof v === 'number' && Number.isFinite(v) ? v : 0
}

/** 換檔之後重算這一具的回灌（setGear 呼叫；不是構裝體什麼都不做）。 */
export function refreshBodyBacklash(run: BattleRun, u: BattleUnit): void {
  if (!isBody(u)) return
  const gear = gearOf(u)
  if (!gear) return
  const before = u.hull!.backlash
  run.patchHull(u, { backlash: bodyBacklash(run, gear, backlashPlusOf(u)) })
  if (u.hull!.backlash !== before) run.say(`${unitTag(u)} 的${u.hull!.name}回灌 ${Math.round(u.hull!.backlash * 100)}%。`, 'hull', { target: u.id, backlash: Math.round(u.hull!.backlash * 100) }, u)
}

// ---- 啟動 ----

/** 啟動：把構裝體穿在機師身上（條件由呼叫的人先查）。 */
export function mountBody(run: BattleRun, u: BattleUnit): void {
  const pick = pickBody(run.k, u)
  const hp = pick ? durabilityOf(pick.entry, pick.level) : undefined
  const weapon = pick ? bodyWeapon(run, u, pick.entry) : null
  if (!pick || hp === undefined || !weapon) throw new Error(`${u.name} 沒有可以啟動的構裝體`)
  const e = pick.entry
  const rules = bodyRules(run.k)
  const traits = traitsOf(e)
  const turns = Math.max(1, rules.turns_base + syncLevel(run, u) + (traits.includes('lasting_plus_1') ? 1 : 0))
  const gear = gearOf(u) ?? 'standard'
  const plus = traits.includes('backlash_plus_10') ? BACKLASH_PLUS : 0
  run.mountHull(u, {
    id: e.id, name: e.name, hp: { now: hp, max: hp }, armor: isInt(e.guard_bonus) && e.guard_bonus > 0 ? e.guard_bonus : 0, backlash: bodyBacklash(run, gear, plus),
    ap: rules.hull_ap, turns, track: 'load', owner: OWNER, weapons: [weapon], ext: { body: e.id, grade: pick.level, ...(plus > 0 ? { backlash_plus: plus } : {}) },
  })
  writeMark(u, { id: e.id, used: true })
  // 重：啟動期間不能換位
  if (traits.includes('no_move') && statusRuleOf(run.k.content, BODY_STATUS)) run.applyStatus(u, BODY_STATUS, { force: true, quiet: true })
  // 回報後門：這一趟的追蹤度 +5（沒有追蹤度量表的戰鬥不加）
  if (traits.includes('gate_trace_5') && traceOf(run.battle) !== undefined) addTrace(run, rules.gate_trace)
  // 啟動時做的事（on_activate；進階、終極照檔位）
  runActivate(run, u, e)
}

const activate: BattleActionDef = {
  id: BODY_ACTION, owner: OWNER, name: '啟動構裝體', desc: '把構裝體穿在身上：它有自己的耐久，感載類的傷害先打在它上面；每回合多回行動點、換成它的武器。每場一次，持續「2＋同步」回合；耐久歸零就打爛。',
  group: 'system', icon: 'body', order: 6, target: 'none', modes: MODES,
  has: (view, u) => hasBody(view.k, u),
  cost: (view) => ({ ap: bodyRules(view.k).activate_ap }),
  blocks: (view, u) => bodyBlocks(view, u),
  run: (run, u) => {
    const why = bodyBlocks(run, u)
    if (why.length) throw new BattleBlocked(why)
    mountBody(run, u)
  },
}

export function installBody(k: Kernel): void {
  k.battle.action(activate)

  // 機師過載：構裝體停一回合（和現實的機甲同一條）。發作當下這一回合不算：之後第一個自己的回合開始才恢復
  k.battle.on('overload', OWNER, ({ run, unit }) => {
    if (!isBody(unit) || unit.hull!.stalled || unit.hull!.ext?.ending === true) return
    run.patchHull(unit, { stalled: true, ext: { stall: unit.uses.turns ?? 0 } })
    run.say(`${unitTag(unit)} 過載，${unit.hull!.name}停了一回合。`, 'hull', { target: unit.id, stalled: true }, unit)
  })

  // 自己的回合開始（失去的回合照算）：停機的恢復
  k.battle.on('turn.start', OWNER, ({ run, unit }) => {
    if (!isBody(unit) || !unit.hull!.stalled) return
    const stall = unit.hull!.ext?.stall
    if ((unit.uses.turns ?? 0) > (typeof stall === 'number' ? stall : -1)) {
      run.patchHull(unit, { stalled: false, ext: { stall: undefined } })
      run.say(`${unitTag(unit)} 的${unit.hull!.name}恢復運作了。`, 'hull', { target: unit.id, stalled: false }, unit)
    }
  })

  // 構裝體下來：記剩的耐久；打爛時機師感載 +break_load、記 wrecked（戰後 features/deck 寫進角色）
  k.battle.on('hull.end', OWNER, ({ run, unit, why, hull }) => {
    if (hull.owner !== OWNER || typeof hull.ext?.body !== 'string') return
    const id = hull.ext.body
    if (unit.statuses.some((s) => s.id === BODY_STATUS)) run.removeStatus(unit, BODY_STATUS, true)
    writeMark(unit, { id, used: true, left: why === 'break' ? 0 : hull.hp.now, ...(why === 'break' ? { wrecked: true } : {}) })
    if (why !== 'break') return
    // 感載加下去可能讓機師過載：構裝體已經在拿下了，不再停機
    run.patchHull(unit, { ext: { ending: true } })
    run.addLoad(unit, bodyRules(run.k).break_load, undefined, { exact: true, label: '構裝體打爛' })
  })
}
