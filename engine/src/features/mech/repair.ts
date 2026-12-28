// L6 功能 mech：修理、大修、緊急處理（CRAFTING 15.2、15.3、15.5；COMBAT_SYSTEM 9.4「戰鬥之外」；dev/adr/0021 第三節、W17、W83；工單 M6-mech-garage）。
//
//   修理 repairDraft { id, points?, service?, by?, pay? }：只修一部分也行。地方照設施種類的 mech_service（W17）：
//         rack（家裡的整備架）：修理費 ×0.5、每 20 點 8 小時、機械檢定 DC ＝ 10 ＋ 級 × 2（每 20 點擲一次；失敗多花 8 小時、零件照扣，修理照做）；
//         shop（修車廠）、yard（整備坑）：×1、每 20 點 4 小時、不擲；factory（原廠整備庫）：×1.5、每 20 點 2 小時、不擲，只收登記在案（registered）的那一具。
//         每 20 點（不滿也算）一件板材（等級至少是骨架的級減一；授權鎖的牌子只吃同牌子）；每點的錢 ＝ repair_base[級] × 0.08 × 修理係數 × 地方倍率。
//   大修 overhaulDraft：損毀（wrecked）或沒大修過（overhauled: false）的那一具。錢 ＝ 修滿的修理費 × 2（自己修照 ×0.5 減半）＋ 壞掉的武器價的 20%；
//         零件：致動器、電源、機械神經元各一件（等級至少是骨架的級減一）＋ 修滿要的板材；一件機甲殘件抵兩件；時間：shop／yard／factory 3 天、自己 7 天
//         （自己修擲一次，失敗多花 8 小時）。做完 overhauled: true、完好、耐久滿、壞掉的武器修好。
//   緊急處理 patchDraft：不在戰鬥中（委託副本裡兩個階段之間放行：k.activity.allow('commission', 'commit:mech.patch')）；1 小時、一件板材、機械檢定，成功回 10 點；
//         每次休息一次（rest.done 清除）；損毀的修不了。
//   預覽 repairQuote、overhaulQuote：自己修與送修兩欄（錢、板材、時間、DC 與成功率、現在做不到的原因）。
// 報告（kind action）：mech.repair、mech.overhaul、mech.patch。骰子用 deriveRng（用途 mech.repair/<id>/<第幾次>）；擲過的報告多一筆 { op: 'rng', advance: 1 }。

import type { ActorId, Change, CheckRoll, GameState, Kernel, ReportDraft, TimelineBeat } from '../../core'
import { ActionBlocked, DEGREE_NAME, clone, formatAmount, formatDuration, entryWho } from '../../core'
import type { CheckPlan, Pool } from './garage_common'
import { checkDc, gradeIndex, moneyBlock, passed, payPool, planCheck, rollOnce, servicesHere } from './garage_common'
import type { Service } from './garage_rules'
import { SERVICE_NAME } from './garage_rules'
import { OWNER, frameOf, frameWord, mechRules } from './model'
import type { MechUnit } from './own'
import { CLEAR, mechOf, mechsOf, seizedText, stateFor } from './own'
import { hullMax } from './ownview'
import type { Filled, Need } from './parts'
import { brandLock, fillNeeds, missingText, repairCoef, weaponPrice } from './parts'
import { partShops } from './sources'

export const REPAIR_ACTION = 'mech.repair'
export const OVERHAUL_ACTION = 'mech.overhaul'
export const PATCH_ACTION = 'mech.patch'

const MINUTES_PER_HOUR = 60
const round = (n: number): number => Math.round(n + 1e-9)

/** 一欄估價：自己修（rack）或送修（shop、yard、factory）。 */
export interface RepairColumn {
  how: 'self' | 'shop'
  /** 這一欄用的是哪一種地方（送修那一欄：現在站的那種，沒有就是修車廠） */
  service: Service
  /** 要修幾點 */
  points: number
  money: number
  /** 板材幾件、有沒有湊齊 */
  plates: number
  parts: Filled[]
  minutes: number
  /** 自己修才有：每 20 點擲一次 */
  check: (CheckPlan & { rolls: number }) | null
  /** 現在做不到的原因（一句一條件的第一條）；做得到是 null */
  block: string | null
}

export interface RepairQuote {
  id: string
  /** 修到滿還差幾點 */
  missing: number
  points: number
  self: RepairColumn
  shop: RepairColumn
}

const inParty = (state: GameState, who: ActorId): boolean => !!state.actors[who] && (who === state.pc || state.party.includes(who))

/** 不管哪一種地方都一樣的擋：戰鬥中、活動不放行、機甲不在、人手。 */
function commonBlock(k: Kernel, state: GameState, id: string, action: string, by?: ActorId): { unit: MechUnit } | { why: string } {
  if (state.battle) return { why: '戰鬥中不能整備。' }
  const doing = k.activity.blockOf(state, `commit:${action}`)
  if (doing) return { why: doing }
  const unit = mechOf(state, id)
  if (!unit) return { why: `沒有 ${id} 這具機甲。` }
  if (unit.where === 'seized') return { why: `這具機甲${seizedText(k, unit)}，拿不到。` }
  if (by !== undefined && !inParty(state, by)) return { why: '動手的人要是主角或隊上的人。' }
  return { unit }
}

/** 修一點耐久要多少錢（照地方倍率；不含四捨五入）。 */
function perPoint(k: Kernel, m: MechUnit, mult: number): number {
  const rules = mechRules(k)
  return rules.repair_base[gradeIndex(m.grade)]! * rules.repair_per * repairCoef(frameOf(k, m.frame)) * mult
}

function multOf(k: Kernel, service: Service): { mult: number; hours: number } {
  const r = mechRules(k)
  switch (service) {
    case 'rack': return { mult: r.rack_mult, hours: r.hours_per_20.rack }
    case 'factory': return { mult: r.factory_mult, hours: r.hours_per_20.factory }
    default: return { mult: r.shop_mult, hours: r.hours_per_20.shop }
  }
}

/** 一次要的板材（每 20 點、不滿也算一件）。 */
function platesFor(k: Kernel, m: MechUnit, points: number): Need[] {
  const frame = frameOf(k, m.frame)
  const lock = brandLock(k, frame)
  return Array.from({ length: Math.ceil(points / 20) }, (_, i) => ({ type: 'plate', grade: Math.max(1, m.grade - 1), ...(lock ? { brand: lock } : {}), label: `板材（第 ${i + 1} 件）` }))
}

/** 這個地方能不能做這件事：回傳原因；做得到是 null。 */
function placeBlock(m: MechUnit, service: Service, here: Service[]): string | null {
  if (!here.includes(service)) {
    return service === 'rack' ? '自己修要在家裡的整備架（住處有一間房是車庫）。' : service === 'factory' ? '要在原廠的整備庫。' : '要到修車廠或整備坑。'
  }
  if (service === 'factory' && m.registered !== true) return '原廠的整備庫只修登記在案的機甲。'
  return null
}

/** 站在哪裡就用哪一種：整備架 > 修車廠 > 整備坑 > 原廠。 */
const SERVICE_ORDER: Service[] = ['rack', 'shop', 'yard', 'factory']

function pickService(here: Service[], want?: Service): Service | null {
  if (want) return want
  return SERVICE_ORDER.find((s) => here.includes(s)) ?? null
}

const missingOf = (k: Kernel, state: GameState, m: MechUnit): number => Math.max(0, hullMax(k, state, m) - m.durability_now)

/** 修理要先大修過的原因；可以修是 null。 */
function needsOverhaul(m: MechUnit): string | null {
  if (m.state === 'wrecked' || m.durability_now <= 0) return '機甲損毀了，要先大修。'
  if (!m.overhauled) return '骨架還沒大修，要先大修。'
  return null
}

function column(k: Kernel, state: GameState, m: MechUnit, how: 'self' | 'shop', service: Service, points: number, by: ActorId, pay: Pool | undefined, here: Service[], pre: string | null): RepairColumn {
  const { mult, hours } = multOf(k, service)
  const money = round(points * perPoint(k, m, mult))
  const chunks = Math.ceil(points / 20)
  const needs = platesFor(k, m, points)
  const filled = fillNeeds(k, state, needs)
  const check = how === 'self' && points > 0 ? planCheck(k, state, by, 'mechanics', checkDc(k, state, m.grade), ['repair']) : null
  const minutes = chunks * hours * MINUTES_PER_HOUR
  const block = pre ?? placeBlock(m, service, here) ?? moneyBlock(state, money, pay, '修理費') ?? (filled.missing.length ? missingText(filled.missing) : null)
  return { how, service, points, money, plates: needs.length, parts: filled.filled, minutes, check: check ? { ...check, rolls: chunks } : null, block }
}

export interface RepairOpts {
  id: string
  /** 修幾點（預設修到滿；不能比差的多） */
  points?: number
  /** 在哪一種地方修（預設照現在站的地方） */
  service?: Service
  /** 動手的人（只有自己修看它；預設主角） */
  by?: ActorId
  pay?: Pool
}

/** 預覽：修 points 點（預設修到滿）的兩欄。機甲不存在回傳 null。 */
export function repairQuote(k: Kernel, state: GameState, id: string, points?: number, by: ActorId | undefined = state.pc ?? undefined, pay?: Pool): RepairQuote | null {
  const m = mechOf(state, id)
  if (!m || !by) return null
  const missing = missingOf(k, state, m)
  const n = Math.max(0, Math.min(missing, points === undefined ? missing : Math.floor(points)))
  const here = servicesHere(k, state).map((s) => s.service)
  const pre = commonBlock(k, state, id, REPAIR_ACTION, by)
  const base = 'why' in pre ? pre.why : needsOverhaul(m) ?? (missing <= 0 ? '機體已經是滿的。' : n <= 0 ? '要修的點數要至少 1。' : null)
  const shopService = (['shop', 'yard', 'factory'] as Service[]).find((s) => here.includes(s) && !(s === 'factory' && m.registered !== true)) ?? (['shop', 'yard', 'factory'] as Service[]).find((s) => here.includes(s)) ?? 'shop'
  return { id, missing, points: n, self: column(k, state, m, 'self', 'rack', n, by, pay, here, base), shop: column(k, state, m, 'shop', shopService, n, by, pay, here, base) }
}

interface RepairPlan { m: MechUnit; by: ActorId; service: Service | null; points: number; col: RepairColumn | null; pre: string | null }

/** 修理的計畫：機甲、動手的人、哪一種地方、修幾點、那一欄的估價與（沒有地方、機甲不在這種）先擋的原因。 */
function planRepair(k: Kernel, state: GameState, o: RepairOpts): RepairPlan | { why: string } {
  const by = o.by ?? state.pc
  const m = mechOf(state, o.id)
  if (!m) return { why: `沒有 ${o.id} 這具機甲。` }
  if (!by) return { why: '還沒有主角。' }
  const here = servicesHere(k, state).map((s) => s.service)
  const service = pickService(here, o.service)
  const missing = missingOf(k, state, m)
  const points = Math.max(0, Math.min(missing, o.points === undefined ? missing : Math.floor(o.points)))
  const c = commonBlock(k, state, o.id, REPAIR_ACTION, by)
  const pre = 'why' in c ? c.why : needsOverhaul(m) ?? (missing <= 0 ? '機體已經是滿的。' : points <= 0 ? '要修的點數要至少 1。' : null)
  if (!service) return { m, by, service, points, col: null, pre: pre ?? '要在整備架、修車廠或整備坑才能修。' }
  return { m, by, service, points, pre, col: column(k, state, m, service === 'rack' ? 'self' : 'shop', service, points, by, o.pay, here, pre) }
}

/** 現在修得了嗎：回傳原因；修得了是 null。 */
export function repairBlock(k: Kernel, state: GameState, o: RepairOpts): string | null {
  const p = planRepair(k, state, o)
  if ('why' in p) return p.why
  return p.col ? p.col.block : p.pre
}

/** 修一次。不成立丟 ActionBlocked。報告 mech.repair。 */
export function repairDraft(k: Kernel, state: GameState, o: RepairOpts): ReportDraft {
  const p = planRepair(k, state, o)
  if ('why' in p) throw new ActionBlocked(p.why)
  const { m, by, service, points, col } = p
  if (!col || !service) throw new ActionBlocked(p.pre ?? '現在修不了。')
  if (col.block) throw new ActionBlocked(col.block)
  const how = col.how
  const rules = mechRules(k)
  const { hours } = multOf(k, service)
  const chunks = Math.ceil(points / 20)
  const filled = fillNeeds(k, state, platesFor(k, m, points))
  const changes: Change[] = [...filled.changes]
  let minutes = chunks * hours * MINUTES_PER_HOUR
  const rolls: CheckRoll[] = []
  let failed = 0
  if (how === 'self') {
    const dc = checkDc(k, state, m.grade)
    for (let i = 0; i < chunks; i++) {
      const r = rollOnce(k, state, by, 'mechanics', dc, `${REPAIR_ACTION}/${m.id}/${i}`, ['repair'])
      rolls.push(r)
      if (!passed(r)) { failed++; minutes += rules.fail_hours * MINUTES_PER_HOUR }
    }
    changes.push({ op: 'rng', advance: 1 })
  }
  changes.push({ op: 'time', minutes })
  if (col.money > 0) changes.push({ op: payPool(state.money, col.money, o.pay)!, delta: -col.money })
  const max = hullMax(k, state, m)
  const now = Math.min(max, m.durability_now + points)
  changes.push({ op: 'mech.patch', id: m.id, patch: { durability_now: now, state: stateFor(now, max) } })
  const name = frameWord(k, m)
  const where = how === 'self' ? `${entryWho(state, by)}在自己的整備架` : `${entryWho(state, m.pilot)}的${name}送進${SERVICE_NAME[service]}`
  const text = how === 'self'
    ? `${where}修${name}：修了 ${points} 點，用掉 ${chunks} 件板材、材料 C$${formatAmount(col.money)}，花了 ${formatDuration(minutes)}${failed ? `（${failed} 次沒擲過，多花了時間）` : ''}。`
    : `${where}，修了 ${points} 點，用掉 ${chunks} 件板材、C$${formatAmount(col.money)}，${formatDuration(minutes)}。`
  const remain = max - now
  const lines = [text, remain > 0 ? `${name}還差 ${remain} 點才滿。` : `${name}修滿了。`]
  const beats: TimelineBeat[] = [{ layer: 'meat', actor: by, text: lines[0]!, tag: REPAIR_ACTION, data: { id: m.id, points, service, money: col.money, plates: chunks, minutes, failed } }]
  for (const roll of rolls) beats.push({ layer: 'meat', actor: by, text: `機械：${DEGREE_NAME[roll.degree]}（骰 ${roll.natural}，合計 ${roll.total}，對 DC ${roll.dc}）`, roll, tag: 'mech.roll', data: { degree: roll.degree } })
  beats.push({ layer: 'meat', actor: m.pilot, text: lines[1]!, tag: 'mech.note' })
  return { kind: 'action', action: REPAIR_ACTION, location: clone(state.location), actor: by, party: [], timeline: beats, changes, outcome: { result: 'repaired', summary: lines.join('') }, narration: { results: lines } }
}

// ===================================================================================================================
// 大修

export interface OverhaulColumn {
  how: 'self' | 'shop'
  service: Service
  /** 修滿的點數 */
  points: number
  /** 修理費（修滿 × 倍率 × 地方倍率） */
  repair: number
  /** 壞掉的武器的修理費（武器價的 20%） */
  weapons: number
  money: number
  parts: Filled[]
  /** 殘件用掉幾件 */
  scraps: number
  minutes: number
  check: CheckPlan | null
  block: string | null
}

export interface OverhaulQuote {
  id: string
  /** 背包裡缺的零件（兩欄一樣）哪裡有賣：店名帶地點，最多三處；不缺、或內容沒有這種店是空的（fix-v017 F14） */
  buy_at: string[]
  self: OverhaulColumn
  shop: OverhaulColumn
}

/** 大修的需求：致動器、電源、機械神經元各一件（overhaul.parts），加上修滿要的板材。 */
function overhaulNeeds(k: Kernel, m: MechUnit, points: number): Need[] {
  const frame = frameOf(k, m.frame)
  const lock = brandLock(k, frame)
  const rules = mechRules(k)
  const grade = Math.max(1, m.grade - 1)
  return [
    ...rules.overhaul.parts.map((type): Need => ({ type, grade, ...(lock ? { brand: lock } : {}), label: partTypeLabel(type) })),
    ...platesFor(k, m, points),
  ]
}

const TYPE_LABEL: Record<string, string> = { actuator: '致動器', power: '電源', neuron: '機械神經元', plate: '板材', sensor: '感測器' }
const partTypeLabel = (type: string): string => TYPE_LABEL[type] ?? type

/** 要不要大修（不需要大修的原因；需要是 null）。 */
const overhaulWhy = (m: MechUnit): string | null => (m.state === 'wrecked' || m.durability_now <= 0 || !m.overhauled ? null : '這具機甲不用大修。')

function overhaulColumn(k: Kernel, state: GameState, m: MechUnit, how: 'self' | 'shop', service: Service, by: ActorId, pay: Pool | undefined, here: Service[], pre: string | null): OverhaulColumn {
  const rules = mechRules(k)
  const { mult } = multOf(k, service)
  const points = Math.max(0, hullMax(k, state, m) - Math.max(0, m.state === 'wrecked' ? 0 : m.durability_now))
  const repair = round(points * perPoint(k, m, mult) * rules.overhaul.mult)
  const weapons = m.broken.reduce((s, id) => s + round(weaponPrice(k, id) * rules.overhaul.weapon_pct), 0)
  const money = repair + weapons
  const filled = fillNeeds(k, state, overhaulNeeds(k, m, points))
  const days = how === 'self' ? rules.overhaul.days_self : rules.overhaul.days_shop
  const check = how === 'self' ? planCheck(k, state, by, 'mechanics', checkDc(k, state, m.grade), ['repair', 'overhaul']) : null
  const block = pre ?? placeBlock(m, service, here) ?? moneyBlock(state, money, pay, '大修費') ?? (filled.missing.length ? missingText(filled.missing) : null)
  return { how, service, points, repair, weapons, money, parts: filled.filled, scraps: filled.scraps, minutes: days * 1440, check, block }
}

/** 還沒買下的殘骸送修大修要多少錢（給備援路線的清單；零件不算在內）。 */
export function overhaulCost(k: Kernel, state: GameState, m: MechUnit, service: 'yard' | 'shop'): number {
  return overhaulColumn(k, state, m, 'shop', service, m.pilot, undefined, [service], '還沒買下。').money
}

/** 還沒買下的殘骸大修要幾件零件、照最便宜的買齊約多少（不看背包；查不到價的那幾件不算）。 */
export function overhaulParts(k: Kernel, state: GameState, m: MechUnit): { count: number; price: number } {
  const needs = overhaulNeeds(k, m, hullMax(k, state, m))
  return { count: needs.length, price: fillNeeds(k, { inventory: [] }, needs).filled.reduce((n, f) => n + (f.price ?? 0), 0) }
}

export interface OverhaulOpts {
  id: string
  service?: Service
  by?: ActorId
  pay?: Pool
}

export function overhaulQuote(k: Kernel, state: GameState, id: string, by: ActorId | undefined = state.pc ?? undefined, pay?: Pool): OverhaulQuote | null {
  const m = mechOf(state, id)
  if (!m || !by) return null
  const here = servicesHere(k, state).map((s) => s.service)
  const c = commonBlock(k, state, id, OVERHAUL_ACTION, by)
  const pre = 'why' in c ? c.why : overhaulWhy(m)
  const shopService = (['shop', 'yard', 'factory'] as Service[]).find((s) => here.includes(s) && !(s === 'factory' && m.registered !== true)) ?? (['shop', 'yard', 'factory'] as Service[]).find((s) => here.includes(s)) ?? 'shop'
  const shop = overhaulColumn(k, state, m, 'shop', shopService, by, pay, here, pre)
  return { id, buy_at: partShops(k, shop.parts.filter((p) => p.by === null).map((p) => p.need)), self: overhaulColumn(k, state, m, 'self', 'rack', by, pay, here, pre), shop }
}

/** 大修一具。不成立丟 ActionBlocked。報告 mech.overhaul。 */
export function overhaulDraft(k: Kernel, state: GameState, o: OverhaulOpts): ReportDraft {
  const by = o.by ?? state.pc
  const m = mechOf(state, o.id)
  if (!m || !by) throw new ActionBlocked(m ? '還沒有主角。' : `沒有 ${o.id} 這具機甲。`)
  const here = servicesHere(k, state).map((s) => s.service)
  const service = pickService(here, o.service)
  const c = commonBlock(k, state, o.id, OVERHAUL_ACTION, by)
  const pre = 'why' in c ? c.why : overhaulWhy(m)
  if (!service) throw new ActionBlocked(pre ?? '要在整備架、修車廠或整備坑才能大修。')
  const how = service === 'rack' ? 'self' : 'shop'
  const col = overhaulColumn(k, state, m, how, service, by, o.pay, here, pre)
  if (col.block) throw new ActionBlocked(col.block)
  const rules = mechRules(k)
  const filled = fillNeeds(k, state, overhaulNeeds(k, m, col.points))
  const changes: Change[] = [...filled.changes]
  let minutes = col.minutes
  const rolls: CheckRoll[] = []
  if (how === 'self') {
    const r = rollOnce(k, state, by, 'mechanics', checkDc(k, state, m.grade), `${OVERHAUL_ACTION}/${m.id}`, ['repair', 'overhaul'])
    rolls.push(r)
    if (!passed(r)) minutes += rules.fail_hours * MINUTES_PER_HOUR
    changes.push({ op: 'rng', advance: 1 })
  }
  changes.push({ op: 'time', minutes })
  if (col.money > 0) changes.push({ op: payPool(state.money, col.money, o.pay)!, delta: -col.money })
  const max = hullMax(k, state, m)
  changes.push({ op: 'mech.patch', id: m.id, patch: { overhauled: true, durability_now: max, state: 'intact', broken: [] } })
  const name = frameWord(k, m)
  const where = how === 'self' ? '在自己的整備架' : `送進${SERVICE_NAME[service]}`
  const text = `${entryWho(state, m.pilot)}的${name}${where}大修：修理 C$${formatAmount(col.repair)}${col.weapons > 0 ? `、武器 C$${formatAmount(col.weapons)}` : ''}，用掉 ${filled.filled.filter((f) => f.by).length} 件零件${col.scraps > 0 ? `（其中 ${col.scraps} 件機甲殘件）` : ''}，${formatDuration(minutes)}。`
  const lines = [text, `${name}大修完了，耐久 ${max}／${max}，可以啟動。`]
  const beats: TimelineBeat[] = [{ layer: 'meat', actor: by, text: lines[0]!, tag: OVERHAUL_ACTION, data: { id: m.id, service, money: col.money, minutes, scraps: col.scraps } }]
  for (const roll of rolls) beats.push({ layer: 'meat', actor: by, text: `機械：${DEGREE_NAME[roll.degree]}（骰 ${roll.natural}，合計 ${roll.total}，對 DC ${roll.dc}）`, roll, tag: 'mech.roll', data: { degree: roll.degree } })
  beats.push({ layer: 'meat', actor: m.pilot, text: lines[1]!, tag: 'mech.note' })
  return { kind: 'action', action: OVERHAUL_ACTION, location: clone(state.location), actor: by, party: [], timeline: beats, changes, outcome: { result: 'overhauled', summary: lines.join('') }, narration: { results: lines } }
}

// ===================================================================================================================
// 緊急處理

export interface PatchOpts {
  id: string
  by?: ActorId
}

/** 現在能不能緊急處理：回傳原因；能是 null。 */
export function patchBlock(k: Kernel, state: GameState, o: PatchOpts): string | null {
  const by = o.by ?? state.pc ?? undefined
  if (!by) return '還沒有主角。'
  const c = commonBlock(k, state, o.id, PATCH_ACTION, by)
  if ('why' in c) return c.why
  const m = c.unit
  if (m.state === 'wrecked' || m.durability_now <= 0) return '損毀的機甲緊急處理修不了，要大修。'
  if (m.patched === true) return '這一次休息已經緊急處理過了，要等下一次休息。'
  if (missingOf(k, state, m) <= 0) return '機體已經是滿的。'
  const filled = fillNeeds(k, state, platesFor(k, m, 1))
  if (filled.missing.length) return missingText(filled.missing)
  return null
}

/** 緊急處理：一件板材、1 小時、機械檢定，成功回 patch.hp 點；每次休息一次（成功失敗都算一次）。報告 mech.patch。 */
export function patchDraft(k: Kernel, state: GameState, o: PatchOpts): ReportDraft {
  const why = patchBlock(k, state, o)
  if (why) throw new ActionBlocked(why)
  const by = o.by ?? state.pc!
  const m = mechOf(state, o.id)!
  const rules = mechRules(k)
  const filled = fillNeeds(k, state, platesFor(k, m, 1))
  const roll = rollOnce(k, state, by, 'mechanics', checkDc(k, state, m.grade), `${PATCH_ACTION}/${m.id}`, ['repair', 'patch'])
  const ok = passed(roll)
  const max = hullMax(k, state, m)
  const gain = ok ? Math.min(rules.patch.hp, max - m.durability_now) : 0
  const now = m.durability_now + gain
  const changes: Change[] = [
    ...filled.changes, { op: 'rng', advance: 1 }, { op: 'time', minutes: rules.patch.minutes },
    { op: 'mech.patch', id: m.id, patch: { durability_now: now, state: stateFor(now, max), patched: true } },
  ]
  const name = frameWord(k, m)
  const text = ok ? `${entryWho(state, by)}替${name}緊急處理，回了 ${gain} 點（${now}／${max}）。` : `${entryWho(state, by)}替${name}緊急處理，沒弄好，板材白用了。`
  const beats: TimelineBeat[] = [
    { layer: 'meat', actor: by, text, tag: PATCH_ACTION, data: { id: m.id, gain, ok } },
    { layer: 'meat', actor: by, text: `機械：${DEGREE_NAME[roll.degree]}（骰 ${roll.natural}，合計 ${roll.total}，對 DC ${roll.dc}）`, roll, tag: 'mech.roll', data: { degree: roll.degree } },
  ]
  return { kind: 'action', action: PATCH_ACTION, location: clone(state.location), actor: by, party: [], timeline: beats, changes, outcome: { result: ok ? 'patched' : 'failed', summary: text }, narration: { results: [text] } }
}

/** 掛點：休息做完（喘口氣、睡一覺、副本裡階段之間）→ 每一具的緊急處理次數歸零；委託進行中放行緊急處理。 */
export function installRepair(k: Kernel): void {
  k.hooks.on('rest.done', OWNER, ({ state }) => {
    const changes: Change[] = mechsOf(state).filter((m) => m.patched === true).map((m) => ({ op: 'mech.patch', id: m.id, patch: { patched: CLEAR } }))
    return changes.length ? changes : undefined
  })
  // 副本裡兩個階段之間、野外都能緊急處理：委託進行中放行（戰鬥中由 patchBlock 自己擋）
  k.activity.allow('commission', `commit:${PATCH_ACTION}`, OWNER)
}
