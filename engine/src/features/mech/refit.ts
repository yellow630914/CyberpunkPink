// L6 功能 mech：換裝、升級骨架、換骨架（CRAFTING 15.3、15.4；ITEMS 14.6「第二具」；dev/adr/0021 第三節；工單 M6-mech-garage）。
//
//   換裝 refitDraft { id, slot: weapons | plates | aux, index, item | null }：只在整備架（rack）、修車廠（shop）、整備坑（yard）；武器 2 小時、板材與輔助 1 小時；不用檢定；
//         拆下來的回背包。板材加耐久（plate_hp：板材 I～IV 級 3／4／5／6），連同骨架不超過同級精英生命 × cap_mult；加進來的耐久同時加在現在的耐久上。
//         零件的級不能高過骨架的級（帶「過頭」招牌的骨架，拼裝機與試作零號，可以高一級）。輔助槽四種零件的效果見 aux：感測器命中 +1、致動器迴避 +1（mech_ready.aux，啟動時進機體）、
//         電源持續 +1 回合（衍生數值 mech_turns_bonus）、機械神經元回灌 −5%（mech_backlash_pct，和回灌緩衝疊起來最低 10%）。同一種零件只算一件。
//   升級 upgradeDraft：同系列（series，沒寫看 id 去掉尾巴的級數）的下一級：錢 ＝ 下一級的骨架價 × 3，零件板材、致動器、電源各一件（下一級）；shop／yard 3 天、rack 7 天（擲一次，DC 照新的級；失敗多花 8 小時）。
//         耐久差距不變（新的骨架多出來的耐久算進現在的耐久）。獨特機甲、沒大修的、損毀的不能升級。
//   換骨架 reframeDraft { id, frame }：核心接到另一副骨架（買新骨架照骨架價、舊的賣回一半）：機師同步檢定 DC ＝ 10 ＋ 新的級 × 2，成功：骨架換了、掛件回背包、新骨架是損毀的、要大修；
//         失敗：什麼都不變，那一天不能再試（retry.reframe）。獨特機甲不能換。
// 報告（kind action）：mech.refit、mech.upgrade、mech.reframe。

import type { ActorId, Change, CheckRoll, GameState, Kernel, ReportDraft, TimelineBeat } from '../../core'
import { ActionBlocked, DEGREE_NAME, clone, formatAmount, formatDuration, entryWho } from '../../core'
import type { Pool } from './garage_common'
import { checkDc, moneyBlock, passed, payPool, planCheck, planSync, rollOnce, rollSync, servicesHere } from './garage_common'
import type { Service } from './garage_rules'
import { SERVICE_NAME } from './garage_rules'
import { pilotSync } from './loadout'
import type { MechFrame } from './model'
import { FRAME_KIND, OWNER, frameOf, frameWord, mechRules, plainFrameName } from './model'
import type { MechMounts, MechUnit } from './own'
import { CLEAR, mechOf, pilotMech, stateFor } from './own'
import { hullMaxWith, hullMax } from './ownview'
import type { GarageView } from './garage'
import { garageView } from './garage'
import type { Filled, Need } from './parts'
import { bagCount, brandLock, fillNeeds, framePrice, hasTrait, isAuxType, missingText, partInfo, plateBonus } from './parts'

export const REFIT_ACTION = 'mech.refit'
export const UPGRADE_ACTION = 'mech.upgrade'
export const REFRAME_ACTION = 'mech.reframe'

const round = (n: number): number => Math.round(n + 1e-9)
const SLOTS = ['weapons', 'plates', 'aux'] as const
export type RefitSlot = (typeof SLOTS)[number]
const SLOT_NAME: Record<RefitSlot, string> = { weapons: '武器掛點', plates: '板槽', aux: '輔助槽' }
const inParty = (state: GameState, who: ActorId): boolean => !!state.actors[who] && (who === state.pc || state.party.includes(who))

/** 共同的擋：戰鬥中、活動不放行、機甲不存在。 */
function commonBlock(k: Kernel, state: GameState, id: string, action: string): { unit: MechUnit } | { why: string } {
  if (state.battle) return { why: '戰鬥中不能整備。' }
  const doing = k.activity.blockOf(state, `commit:${action}`)
  if (doing) return { why: doing }
  const unit = mechOf(state, id)
  return unit ? { unit } : { why: `沒有 ${id} 這具機甲。` }
}

/** 換裝、升級、換骨架能做的地方：整備架、修車廠、整備坑（原廠的整備庫只修理）。 */
function workPlace(k: Kernel, state: GameState): Service | null {
  const here = servicesHere(k, state).map((s) => s.service)
  return (['rack', 'shop', 'yard'] as Service[]).find((s) => here.includes(s)) ?? null
}
const PLACE_WHY = '要在自己的整備架、修車廠或整備坑才能做。'

// ===================================================================================================================
// 換裝

export interface RefitOpts {
  id: string
  slot: RefitSlot
  /** 第幾格（從 0 起） */
  index: number
  /** 換上去的東西（武器是機甲武器的 id、板材與輔助是零件的 id）；null 是拆下來 */
  item: string | null
}

interface RefitPlan {
  unit: MechUnit
  frame: MechFrame
  /** 這一格現在裝的 */
  old: string | null
  /** 換完的掛件 */
  mounts: MechMounts
  /** 拆下來的東西要不要回背包（壞掉的武器換掉就沒了） */
  returns: boolean
  minutes: number
  /** 板材加的耐久，換之前與換之後 */
  plates: { before: number; after: number }
  maxBefore: number
  maxAfter: number
}

const slotCount = (frame: MechFrame, slot: RefitSlot): number => frame.hardpoints[SLOTS.indexOf(slot)]!

function planRefit(k: Kernel, state: GameState, o: RefitOpts): RefitPlan | { why: string } {
  const c = commonBlock(k, state, o.id, REFIT_ACTION)
  if ('why' in c) return c
  const m = c.unit
  if (!workPlace(k, state)) return { why: PLACE_WHY }
  const frame = frameOf(k, m.frame)
  if (!frame) return { why: `查不到這具機甲的骨架（${m.frame}）。` }
  if (!(SLOTS as readonly unknown[]).includes(o.slot)) return { why: `沒有「${String(o.slot)}」這種槽（${SLOTS.join('、')}）。` }
  const count = slotCount(frame, o.slot)
  if (!Number.isInteger(o.index) || o.index < 0 || o.index >= count) return { why: `${frame.name}的${SLOT_NAME[o.slot]}只有 ${count} 格。` }
  const list = [...m.mounts[o.slot]]
  while (list.length < count) list.push(null)
  const old = list[o.index] ?? null
  if (o.item === null && old === null) return { why: `這一格本來就是空的。` }
  if (o.item !== null) {
    if (o.item === old) return { why: '這一格已經裝著這一件了。' }
    if (bagCount(state, o.item) < 1) return { why: `背包裡沒有 ${o.item}。` }
    if (o.slot === 'weapons') {
      if (!k.content.hasKind('mech_weapon') || !k.content.has('mech_weapon', o.item)) return { why: `${o.item} 不是機甲武器。` }
    } else {
      const part = partInfo(k, o.item)
      if (!part) return { why: `${o.item} 不是零件。` }
      if (o.slot === 'plates' && part.type !== 'plate') return { why: `${part.name}不是板材，板槽只收板材。` }
      if (o.slot === 'aux' && !isAuxType(part.type)) return { why: `${part.name}放不進輔助槽（只收感測器、電源、致動器、機械神經元、器靈晶片）。` }
      const cap = m.grade + (hasTrait(frame, mechRules(k).overspec_trait) ? 1 : 0)
      if (part.grade > cap) return { why: `${part.name}是 ${part.grade} 級，高過這具機甲的 ${m.grade} 級。` }
    }
  }
  const wasBroken = o.slot === 'weapons' && old !== null && m.broken.includes(old)
  list[o.index] = o.item
  const mounts: MechMounts = { ...clone(m.mounts), [o.slot]: list }
  const rules = mechRules(k)
  const kind = o.slot === 'weapons' ? 'weapon' : o.slot === 'plates' ? 'plate' : 'aux'
  const before = plateBonus(k, m)
  const after = plateBonus(k, { ...m, mounts })
  return {
    unit: m, frame, old, mounts, returns: !wasBroken, minutes: rules.refit_minutes[kind],
    plates: { before, after }, maxBefore: hullMax(k, state, m), maxAfter: hullMaxWith(k, state, m, { ...m, mounts }),
  }
}

/** 現在換不了的原因；換得了是 null。 */
export function refitBlock(k: Kernel, state: GameState, o: RefitOpts): string | null {
  const p = planRefit(k, state, o)
  return 'why' in p ? p.why : null
}

/** 背包裡的一件可以放進這一格的候選（放不進去的帶原因：和 refitBlock 同一句）。 */
export interface RefitOption {
  /** 零件（板材、輔助）或機甲武器的 id */
  part: string
  name: string
  qty: number
  /** 零件或武器的級；查不到是 null */
  grade: number | null
  block: string | null
}

/**
 * 換裝的候選（給畫面挑）：背包裡每一件這種槽收的東西（武器槽看機甲武器、板槽與輔助槽看零件；板材放不進輔助槽這種種類不對的不列），
 * 一件一列，放不進這一格的帶原因，句子就是 refitBlock 的回答（畫面不必另外知道槽位的規則）。
 */
export function refitOptions(k: Kernel, state: GameState, id: string, slot: RefitSlot, index: number): RefitOption[] {
  const out: RefitOption[] = []
  for (const st of state.inventory) {
    if (st.qty <= 0) continue
    let name: string
    let grade: number | null
    if (slot === 'weapons') {
      if (!k.content.hasKind('mech_weapon') || !k.content.has('mech_weapon', st.id)) continue
      const w = k.content.get<{ id: string; name?: string; grade?: number }>('mech_weapon', st.id)
      name = w?.name ?? st.id
      grade = typeof w?.grade === 'number' ? w.grade : null
    } else {
      const part = partInfo(k, st.id)
      if (!part) continue
      if (slot === 'plates' ? part.type !== 'plate' : !isAuxType(part.type)) continue
      name = part.name
      grade = part.grade
    }
    out.push({ part: st.id, name, qty: st.qty, grade, block: refitBlock(k, state, { id, slot, index, item: st.id }) })
  }
  return out
}

/**
 * 換上去（或拆下來）之後的整備視圖（不改狀態）：把 refitDraft 的變更套在一份複本上再問 garageView，
 * 所以耐久上限、護甲、持續、回灌、輔助效果和實際換上之後完全一樣。換不成（refitBlock 有原因）回傳 null。
 */
export function refitPreview(k: Kernel, state: GameState, o: RefitOpts): GarageView | null {
  if (refitBlock(k, state, o) !== null) return null
  const draft = refitDraft(k, state, o)
  const sim = clone(state)
  k.changes.applyAll(sim, draft.changes)
  return garageView(k, sim, o.id)
}

/** 換裝：把 index 那一格換成 item（null 是拆下來）。不成立丟 ActionBlocked。報告 mech.refit。 */
export function refitDraft(k: Kernel, state: GameState, o: RefitOpts): ReportDraft {
  const p = planRefit(k, state, o)
  if ('why' in p) throw new ActionBlocked(p.why)
  const m = p.unit
  const by = state.pc ?? m.pilot
  const changes: Change[] = []
  if (o.item !== null) changes.push({ op: 'item', id: o.item, qty: -1 })
  if (p.old !== null && p.returns) changes.push({ op: 'item', id: p.old, qty: 1 })
  changes.push({ op: 'time', minutes: p.minutes })
  const broken = p.old !== null && !p.returns ? (() => { const b = [...m.broken]; b.splice(b.indexOf(p.old!), 1); return b })() : m.broken
  // 板材的耐久：多出來的同時加在現在的耐久上（損毀的不動）；少了的夾在新的上限
  let now = m.durability_now
  if (m.state !== 'wrecked' && now > 0) now = Math.max(1, Math.min(p.maxAfter, now + Math.max(0, p.maxAfter - p.maxBefore)))
  changes.push({ op: 'mech.patch', id: m.id, patch: { mounts: p.mounts, broken, durability_now: now, state: m.state === 'wrecked' ? 'wrecked' : stateFor(now, p.maxAfter) } })
  const name = frameWord(k, m)
  const itemName = (id: string): string => partInfo(k, id)?.name ?? (k.content.hasKind('mech_weapon') ? ((k.content.get('mech_weapon', id) as { name?: string } | undefined)?.name ?? id) : id)
  const text = o.item === null ? `${name}的${SLOT_NAME[o.slot]}第 ${o.index + 1} 格拆下${itemName(p.old!)}，收回背包（${formatDuration(p.minutes)}）。`
    : p.old === null ? `${name}的${SLOT_NAME[o.slot]}第 ${o.index + 1} 格裝上${itemName(o.item)}（${formatDuration(p.minutes)}）。`
      : `${name}的${SLOT_NAME[o.slot]}第 ${o.index + 1} 格把${itemName(p.old)}換成${itemName(o.item)}（${formatDuration(p.minutes)}）。`
  const lines = [text]
  if (o.slot === 'plates' && p.plates.after !== p.plates.before) lines.push(`板材加的耐久 ${p.plates.before} → ${p.plates.after}，機體耐久上限 ${p.maxBefore} → ${p.maxAfter}。`)
  const beats: TimelineBeat[] = [{ layer: 'meat', actor: by, text, tag: REFIT_ACTION, data: { id: m.id, slot: o.slot, index: o.index, item: o.item, old: p.old, minutes: p.minutes } }]
  for (const extra of lines.slice(1)) beats.push({ layer: 'meat', actor: by, text: extra, tag: 'mech.note' })
  return { kind: 'action', action: REFIT_ACTION, location: clone(state.location), actor: by, party: [], timeline: beats, changes, outcome: { result: 'refit', summary: lines.join('') }, narration: { results: lines } }
}

// ===================================================================================================================
// 升級

/** 同一個系列的 id：骨架寫了 series 用它，沒寫是 id 去掉尾巴的 _級數。 */
export const seriesOf = (f: Pick<MechFrame, 'id' | 'series'>): string => f.series ?? f.id.replace(/_\d+$/, '')

/** 同系列的下一級（沒有是 undefined）。 */
export function nextFrame(k: Pick<Kernel, 'content'>, m: Pick<MechUnit, 'frame' | 'grade'>): MechFrame | undefined {
  const cur = frameOf(k, m.frame)
  if (!cur || !k.content.hasKind(FRAME_KIND)) return undefined
  const series = seriesOf(cur)
  return k.content.list<MechFrame>(FRAME_KIND).find((f) => seriesOf(f) === series && f.grade === m.grade + 1)
}

export interface UpgradeColumn {
  how: 'self' | 'shop'
  service: Service
  money: number
  parts: Filled[]
  minutes: number
  check: ReturnType<typeof planCheck>
  block: string | null
}

export interface UpgradeQuote {
  id: string
  from: { id: string; name: string; grade: number }
  to: { id: string; name: string; grade: number; durability: number }
  /** 升上去要的同步（等於新的級） */
  sync_need: number
  self: UpgradeColumn
  shop: UpgradeColumn
}

function upgradeNeeds(k: Kernel, next: MechFrame): Need[] {
  const lock = brandLock(k, next)
  return mechRules(k).upgrade.parts.map((type): Need => ({ type, grade: next.grade, ...(lock ? { brand: lock } : {}), label: ({ plate: '板材', actuator: '致動器', power: '電源', neuron: '機械神經元', sensor: '感測器' } as Record<string, string>)[type] ?? type }))
}

function upgradePre(m: MechUnit, next: MechFrame | undefined): string | null {
  if (m.unique === true) return '獨特機甲不能升級。'
  if (!next) return '這個系列沒有更高的一級了。'
  if (m.state === 'wrecked' || m.durability_now <= 0 || !m.overhauled) return '損毀或還沒大修的機甲要先大修，才能升級。'
  return null
}

function upgradeColumn(k: Kernel, state: GameState, next: MechFrame | undefined, how: 'self' | 'shop', service: Service, by: ActorId, pay: Pool | undefined, here: Service[], pre: string | null): UpgradeColumn {
  const rules = mechRules(k)
  const money = next ? round(framePrice(next) * rules.upgrade.mult) : 0
  const filled = next ? fillNeeds(k, state, upgradeNeeds(k, next)) : { filled: [], missing: [] as Need[] }
  const minutes = (how === 'self' ? rules.upgrade.days_self : rules.upgrade.days_shop) * 1440
  const check = how === 'self' && next ? planCheck(k, state, by, 'mechanics', checkDc(k, state, next.grade), ['repair', 'upgrade']) : null
  const place = here.includes(service) ? null : service === 'rack' ? '自己升級要在家裡的整備架。' : '要到修車廠或整備坑。'
  const block = pre ?? place ?? moneyBlock(state, money, pay, '升級費') ?? (filled.missing.length ? missingText(filled.missing) : null)
  return { how, service, money, parts: filled.filled, minutes, check, block }
}

export interface UpgradeOpts {
  id: string
  service?: Service
  by?: ActorId
  pay?: Pool
}

export function upgradeQuote(k: Kernel, state: GameState, id: string, by: ActorId | undefined = state.pc ?? undefined, pay?: Pool): UpgradeQuote | null {
  const m = mechOf(state, id)
  const cur = m ? frameOf(k, m.frame) : undefined
  const next = m ? nextFrame(k, m) : undefined
  if (!m || !cur || !next || !by) return null
  const c = commonBlock(k, state, id, UPGRADE_ACTION)
  const pre = 'why' in c ? c.why : upgradePre(m, next)
  const here = servicesHere(k, state).map((s) => s.service)
  const shop: Service = (['shop', 'yard'] as Service[]).find((s) => here.includes(s)) ?? 'shop'
  return {
    id, from: { id: cur.id, name: cur.name, grade: m.grade }, to: { id: next.id, name: next.name, grade: next.grade, durability: next.durability }, sync_need: next.grade,
    self: upgradeColumn(k, state, next, 'self', 'rack', by, pay, here, pre), shop: upgradeColumn(k, state, next, 'shop', shop, by, pay, here, pre),
  }
}

function planUpgrade(k: Kernel, state: GameState, o: UpgradeOpts): { m: MechUnit; next: MechFrame; by: ActorId; service: Service; col: UpgradeColumn } | { why: string } {
  const m = mechOf(state, o.id)
  if (!m) return { why: `沒有 ${o.id} 這具機甲。` }
  const by = o.by ?? state.pc
  if (!by) return { why: '還沒有主角。' }
  if (!inParty(state, by)) return { why: '動手的人要是主角或隊上的人。' }
  const next = nextFrame(k, m)
  const c = commonBlock(k, state, o.id, UPGRADE_ACTION)
  const pre = 'why' in c ? c.why : upgradePre(m, next)
  if (pre || !next) return { why: pre ?? '這個系列沒有更高的一級了。' }
  const here = servicesHere(k, state).map((s) => s.service)
  const service = o.service ?? (['rack', 'shop', 'yard'] as Service[]).find((s) => here.includes(s))
  if (!service) return { why: PLACE_WHY }
  const how = service === 'rack' ? 'self' : 'shop'
  const col = upgradeColumn(k, state, next, how, service, by, o.pay, here, null)
  return col.block ? { why: col.block } : { m, next, by, service, col }
}

export function upgradeBlock(k: Kernel, state: GameState, o: UpgradeOpts): string | null {
  const p = planUpgrade(k, state, o)
  return 'why' in p ? p.why : null
}

/** 升級到同系列的下一級。不成立丟 ActionBlocked。報告 mech.upgrade。 */
export function upgradeDraft(k: Kernel, state: GameState, o: UpgradeOpts): ReportDraft {
  const p = planUpgrade(k, state, o)
  if ('why' in p) throw new ActionBlocked(p.why)
  const { m, next, by, service, col } = p
  const rules = mechRules(k)
  const filled = fillNeeds(k, state, upgradeNeeds(k, next))
  const changes: Change[] = [...filled.changes]
  let minutes = col.minutes
  const rolls: CheckRoll[] = []
  if (col.how === 'self') {
    const r = rollOnce(k, state, by, 'mechanics', checkDc(k, state, next.grade), `${UPGRADE_ACTION}/${m.id}`, ['repair', 'upgrade'])
    rolls.push(r)
    if (!passed(r)) minutes += rules.fail_hours * 60
    changes.push({ op: 'rng', advance: 1 })
  }
  changes.push({ op: 'time', minutes })
  if (col.money > 0) changes.push({ op: payPool(state.money, col.money, o.pay)!, delta: -col.money })
  // 掛點的格數照新的骨架（多的補空格；少的拆下來回背包）
  const resized = resizeMounts(m.mounts, next)
  for (const id of resized.dropped) changes.push({ op: 'item', id, qty: 1 })
  const trial: MechUnit = { ...m, frame: next.id, grade: next.grade, mounts: resized.mounts }
  const deficit = Math.max(0, hullMax(k, state, m) - m.durability_now)
  const max = hullMaxWith(k, state, m, trial)
  const now = Math.max(1, max - deficit)
  changes.push({ op: 'mech.patch', id: m.id, patch: { frame: next.id, grade: next.grade, mounts: resized.mounts, durability_now: now, state: stateFor(now, max) } })
  const name = frameWord(k, m)
  const text = `${entryWho(state, m.pilot)}的${name}在${SERVICE_NAME[service]}升級成${plainFrameName(next)}（${next.grade} 級）：C$${formatAmount(col.money)}，用掉 ${filled.filled.length} 件零件，${formatDuration(minutes)}。`
  const lines = [text, `升上去之後要同步 ${next.grade} 級才開得動。`]
  const beats: TimelineBeat[] = [{ layer: 'meat', actor: by, text: lines[0]!, tag: UPGRADE_ACTION, data: { id: m.id, from: m.frame, to: next.id, money: col.money, minutes } }]
  for (const roll of rolls) beats.push({ layer: 'meat', actor: by, text: `機械：${DEGREE_NAME[roll.degree]}（骰 ${roll.natural}，合計 ${roll.total}，對 DC ${roll.dc}）`, roll, tag: 'mech.roll', data: { degree: roll.degree } })
  beats.push({ layer: 'meat', actor: m.pilot, text: lines[1]!, tag: 'mech.note' })
  return { kind: 'action', action: UPGRADE_ACTION, location: clone(state.location), actor: by, party: [], timeline: beats, changes, outcome: { result: 'upgraded', summary: lines.join('') }, narration: { results: lines } }
}

/** 掛點照新的骨架調整格數：不夠的補 null，多出來的拆下來（回傳掉出來的零件與武器的 id）。 */
function resizeMounts(mounts: MechMounts, frame: MechFrame): { mounts: MechMounts; dropped: string[] } {
  const dropped: string[] = []
  const fit = (list: Array<string | null>, n: number): Array<string | null> => {
    const out = list.slice(0, n)
    for (const x of list.slice(n)) if (x) dropped.push(x)
    while (out.length < n) out.push(null)
    return out
  }
  return { mounts: { weapons: fit(mounts.weapons, frame.hardpoints[0]), plates: fit(mounts.plates, frame.hardpoints[1]), aux: fit(mounts.aux, frame.hardpoints[2]) }, dropped }
}

// ===================================================================================================================
// 換骨架

export interface ReframeOpts {
  id: string
  /** 新的骨架（mech_frame 的 id） */
  frame: string
  pay?: Pool
}

export interface ReframeQuote {
  id: string
  to: { id: string; name: string; grade: number }
  /** 新骨架的價、舊骨架賣回的價、實際要付的（可以是負的：賣的比買的多，補你錢） */
  buy: number
  sell: number
  net: number
  dc: number
  chance: number | null
  block: string | null
}

function planReframe(k: Kernel, state: GameState, o: ReframeOpts): { m: MechUnit; next: MechFrame; cur: MechFrame; buy: number; sell: number; dc: number } | { why: string; quote?: Partial<ReframeQuote> } {
  const c = commonBlock(k, state, o.id, REFRAME_ACTION)
  if ('why' in c) return c
  const m = c.unit
  if (m.unique === true) return { why: '獨特機甲的核心只認這一具，不能換骨架。' }
  const cur = frameOf(k, m.frame)
  const next = frameOf(k, o.frame)
  if (!cur) return { why: `查不到這具機甲的骨架（${m.frame}）。` }
  if (!next) return { why: `查不到骨架「${o.frame}」。` }
  if (next.id === cur.id) return { why: '已經是這副骨架了。' }
  if (m.core === undefined) return { why: '這具機甲沒有接著核心，沒有東西可以接過去。' }
  if (!workPlace(k, state)) return { why: PLACE_WHY }
  if (m.retry?.reframe === state.time.day) return { why: '今天已經試過換骨架了，明天才能再試。' }
  const rules = mechRules(k)
  const buy = framePrice(next)
  const sell = round(framePrice(cur) * rules.reframe_sell)
  const dc = checkDc(k, state, next.grade)
  const net = buy - sell
  const why = moneyBlock(state, net, o.pay, '新骨架')
  if (why) return { why }
  return { m, next, cur, buy, sell, dc }
}

export function reframeBlock(k: Kernel, state: GameState, o: ReframeOpts): string | null {
  const p = planReframe(k, state, o)
  return 'why' in p ? p.why : null
}

/** 預覽（不擲）：價錢、DC 與成功率。查不到機甲或骨架回傳 null。 */
export function reframeQuote(k: Kernel, state: GameState, o: ReframeOpts): ReframeQuote | null {
  const m = mechOf(state, o.id)
  const next = frameOf(k, o.frame)
  const cur = m ? frameOf(k, m.frame) : undefined
  if (!m || !next || !cur) return null
  const rules = mechRules(k)
  const buy = framePrice(next)
  const sell = round(framePrice(cur) * rules.reframe_sell)
  const dc = checkDc(k, state, next.grade)
  const check = planSync(k, state, m.pilot, dc, ['sync'], pilotSync(k, state, m.pilot))
  return { id: o.id, to: { id: next.id, name: next.name, grade: next.grade }, buy, sell, net: buy - sell, dc, chance: check ? check.chance : null, block: reframeBlock(k, state, o) }
}

/** 換骨架的候選：內容裡每一副骨架（這一具現在的除外）各一列，帶價、DC、成功率與現在不行的原因（block）。 */
export function reframeOptions(k: Kernel, state: GameState, id: string): ReframeQuote[] {
  const cur = mechOf(state, id)?.frame
  if (!k.content.hasKind(FRAME_KIND)) return []
  return k.content.list<MechFrame>(FRAME_KIND).filter((f) => f.id !== cur).map((f) => reframeQuote(k, state, { id, frame: f.id })).filter((q): q is ReframeQuote => q !== null)
}

/** 換骨架。擲同步檢定：成功才換（舊骨架賣一半、新骨架是損毀的、掛件回背包）；失敗什麼都不變、當天不能再試。報告 mech.reframe（outcome.result：reframed 或 failed）。 */
export function reframeDraft(k: Kernel, state: GameState, o: ReframeOpts): ReportDraft {
  const p = planReframe(k, state, o)
  if ('why' in p) throw new ActionBlocked(p.why)
  const { m, next, cur, buy, sell, dc } = p
  const rules = mechRules(k)
  const roll = rollSync(k, state, m.pilot, dc, `${REFRAME_ACTION}/${m.id}`, pilotSync(k, state, m.pilot))
  const ok = passed(roll)
  const changes: Change[] = [{ op: 'rng', advance: 1 }, { op: 'time', minutes: rules.reframe_minutes }]
  const who = entryWho(state, m.pilot)
  const lines: string[] = []
  if (ok) {
    const net = buy - sell
    if (net > 0) changes.push({ op: payPool(state.money, net, o.pay)!, delta: -net })
    else if (net < 0) changes.push({ op: 'cred', delta: -net })
    // 掛件回背包（壞掉的武器不退）：新骨架是空的
    const broken = [...m.broken]
    for (const list of [m.mounts.weapons, m.mounts.plates, m.mounts.aux]) {
      for (const id of list) {
        if (!id) continue
        const at = broken.indexOf(id)
        if (at >= 0) broken.splice(at, 1)
        else changes.push({ op: 'item', id, qty: 1 })
      }
    }
    const empty: MechMounts = { weapons: Array(next.hardpoints[0]).fill(null), plates: Array(next.hardpoints[1]).fill(null), aux: Array(next.hardpoints[2]).fill(null) }
    changes.push({ op: 'mech.patch', id: m.id, patch: { frame: next.id, grade: next.grade, mounts: empty, broken: [], overhauled: false, durability_now: 0, state: 'wrecked', registered: CLEAR, echo: CLEAR, retry: CLEAR } })
    lines.push(`${who}把核心接到新的骨架上：${plainFrameName(cur)}賣回 C$${formatAmount(sell)}，買下${plainFrameName(next)}（${next.grade} 級）C$${formatAmount(buy)}，同步接上了。新骨架是損毀的，要大修一次才能啟動。`)
  } else {
    changes.push({ op: 'mech.patch', id: m.id, patch: { retry: { ...(m.retry ?? {}), reframe: state.time.day } } })
    lines.push(`${who}試著把核心接到${next.name}上，同步沒接穩，核心退了回來。今天不能再試。`)
  }
  const beats: TimelineBeat[] = [
    { layer: 'meat', actor: m.pilot, text: lines[0]!, tag: REFRAME_ACTION, data: { id: m.id, from: cur.id, to: next.id, ok } },
    { layer: 'meat', actor: m.pilot, text: `同步：${DEGREE_NAME[roll.degree]}（骰 ${roll.natural}，合計 ${roll.total}，對 DC ${roll.dc}）`, roll, tag: 'mech.roll', data: { degree: roll.degree } },
  ]
  return { kind: 'action', action: REFRAME_ACTION, location: clone(state.location), actor: m.pilot, party: [], timeline: beats, changes, outcome: { result: ok ? 'reframed' : 'failed', summary: lines.join('') }, narration: { results: lines } }
}

// ===================================================================================================================
// 衍生數值的來源：板材的耐久、電源的持續、機械神經元的回灌（機師接著核心的那一具）

export function installRefit(k: Kernel): void {
  k.stats.addStatProvider('mech_hull_bonus', OWNER, (state, actor) => {
    const m = pilotMech(state, actor)
    const v = m ? plateBonus(k, m) : 0
    return v !== 0 ? [{ label: '板材', value: v, source: 'mech' }] : []
  })
  k.stats.addStatProvider('mech_turns_bonus', OWNER, (state, actor) => {
    const m = pilotMech(state, actor)
    const v = m && m.mounts.aux.some((id) => partInfo(k, id)?.type === 'power') ? mechRules(k).aux.power_turns : 0
    return v !== 0 ? [{ label: '電源', value: v, source: 'mech' }] : []
  })
  k.stats.addStatProvider('mech_backlash_pct', OWNER, (state, actor) => {
    const m = pilotMech(state, actor)
    const v = m && m.mounts.aux.some((id) => partInfo(k, id)?.type === 'neuron') ? -mechRules(k).aux.neuron_backlash : 0
    return v !== 0 ? [{ label: '機械神經元', value: v, source: 'mech' }] : []
  })
}
