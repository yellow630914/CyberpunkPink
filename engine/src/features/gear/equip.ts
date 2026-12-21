// L6 裝備：穿上、帶上、脫下（EQUIPMENT 第 2～4 節；dev/work/M1-gear.md 第四節）。不花時間。

import type { Change, ItemEntry, Kernel, GameState, ReportDraft, TimelineBeat, WeaponClassEntry } from '../../core'
import { clone, countItem, itemIsClothing } from '../../core'
import type { Gear, GearGroup } from './model'
import { ACCESSORY_SLOTS, CARRY_NAMES, GENERIC_ACCESSORY_SLOTS, blueprintOf, clothingStack, fitQuick, gearOf, quickCapacity, setSlot, stackOf, sumQty, wearsOnAccessorySlot, wornPieces } from './model'
import { slotsTaken } from './numbers'
import { reachBlock } from './reach'
import { lockBlock, stashedBy, topLockOf } from './wardrobe'

interface Plan {
  block: string | null
  changes: Change[]
  summary: string
  timeline: TimelineBeat[]
}

const blocked = (block: string): Plan => ({ block, changes: [], summary: '', timeline: [] })
const slotChange = (id: string, group: GearGroup, slot: string, item: string | null): Change => ({ op: 'gear.slot', id, group, slot, item })

/**
 * 換了裝備之後快取格可能變少：超出的東西收回背包（只是不再記在快取格上，東西還在背包裡）。
 * 先在 Gear 的複本上預演這一批變更，放不下就多加一筆 gear.quick。
 */
export function withQuickTrim(k: Kernel, state: GameState, actor: string, gear: Gear, changes: Change[]): { changes: Change[]; timeline: TimelineBeat[] } {
  const next = clone(gear)
  for (const c of changes) if (c.op === 'gear.slot') setSlot(next, c.group as GearGroup, c.slot as string, c.item as string | null)
  const cap = quickCapacity(k, state, next)
  if (sumQty(next.quick) <= cap) return { changes, timeline: [] }
  const items = fitQuick(next.quick, cap, (item) => countItem(state.inventory, item))
  return {
    changes: [...changes, { op: 'gear.quick', id: actor, items }],
    timeline: [{ layer: 'meat', actor, text: `快取格只剩 ${cap} 格，放不下的東西收回背包了。` }],
  }
}

/** 這一件成品（uid）現在別人帶著、穿著嗎（夥伴的裝備也記在共用的背包裡；同一件不能兩個人同時拿）。是誰的 id；沒有人是 null。 */
function heldByOther(state: GameState, actor: string, uid: string): string | null {
  for (const id of Object.keys(state.actors)) {
    if (id === actor) continue
    const g = gearOf(state, id)
    if ([...Object.values(g.carry), ...Object.values(g.worn)].includes(uid)) return id
  }
  return null
}

/**
 * 同一個物品 id、沒有 uid 的東西（服裝、飾品）在別人身上各有幾件（0hj：兩件窄管褲，一件在夥伴身上，另一件還是主角的）。
 * 是物品實例的份數，不是 id：每個人穿著、帶著算一件（連身類佔好幾格也只算一件），飾品每戴一格算一件。回 [誰, …]（一件一筆，可重複）。
 */
export function plainHoldersOther(state: GameState, actor: string, id: string): string[] {
  const out: string[] = []
  for (const other of Object.keys(state.actors)) {
    if (other === actor) continue
    const g = gearOf(state, other)
    if ([...Object.values(g.carry), ...Object.values(g.worn)].includes(id)) out.push(other)
    for (const v of Object.values(g.acc)) if (v === id) out.push(other)
  }
  return out
}

/** 他／她（請___卸下）：看角色的性別；不知道用他。 */
const pronounOfActor = (state: GameState, id: string): string => {
  const g = state.actors[id]?.gender as string | undefined
  return g === 'female' || g === 'trans_f' || g === 'futa' ? '她' : '他'
}

/** 擋下的句子：現在在誰身上、要先請誰卸下。多個人一起帶著時全部寫出來。 */
function heldText(state: GameState, name: string, holders: string[]): string {
  const uniq = [...new Set(holders)]
  const names = uniq.map((h) => state.actors[h]?.name ?? h).join('、')
  return `${name}現在在${names}身上，要先請${uniq.length === 1 ? pronounOfActor(state, uniq[0]!) : '對方'}卸下。`
}

function planEquip(k: Kernel, state: GameState, actor: string, what: string, slot?: string): Plan {
  if (!state.actors[actor]) return blocked(`沒有 ${actor} 這個角色。`)
  const away = reachBlock(k, state, actor)
  if (away) return blocked(away)
  const gear = gearOf(state, actor)
  // 成品（uid），或寫了 covers 的服裝物品（物品 id；M7-small-16：當成護甲 0 的設計圖穿，格子裡記物品 id）
  const stack = stackOf(state, what) ?? clothingStack(k, state, what)
  let changes: Change[]
  let summary: string

  if (stack) {
    const bp = blueprintOf(k, stack)
    if (!bp) return blocked('這一件不能穿戴。')
    // 夥伴已經帶著、穿著的這一件：不能再拿（0gq④：空手開局時夥伴的槍在共用的背包裡，主角不能裝上）
    // 同名的服裝是份數：背包裡有 N 件，別人身上占掉幾件，剩下的才輪得到這個人（0hj）；有 uid 的成品一件就是一件
    if (stack.data?.uid === undefined) {
      const others = plainHoldersOther(state, actor, what)
      if (others.length > 0 && stack.qty - others.length < 1) return blocked(heldText(state, bp.name, others))
    } else {
      const holder = heldByOther(state, actor, what)
      if (holder) return blocked(heldText(state, bp.name, [holder]))
    }
    if (bp.kind === 'weapon') {
      const carry = bp.carry!
      if (slot !== undefined && slot !== carry) {
        const cls = k.content.get<WeaponClassEntry>('weapon_class', bp.class ?? '')
        return blocked(`${cls?.name ?? bp.name}要帶在${CARRY_NAMES[carry]}那一格。`)
      }
      // 這一格被別的功能佔著（摺起來背著的機甲佔主武器格）
      const taken = slotsTaken(k, state, actor).find((t) => t.slot === carry)
      if (taken) return blocked(`${CARRY_NAMES[carry]}格背著${taken.name}。`)
      changes = [slotChange(actor, 'carry', carry, what)]
      summary = `帶上${bp.name}。`
    } else {
      const covers = bp.covers ?? []
      const pieces = wornPieces(k, state, gear)
      // 這件穿上去之後，佔著這幾格的東西整件換下來（連身類它佔的每一格都清掉）
      const replaced = pieces.filter((p) => p.slots.some((s) => covers.includes(s)))
      const kept = pieces.filter((p) => !replaced.includes(p))
      if (bp.weight_class === 'heavy' && gear.worn.outer && !covers.includes('outer')) return blocked('穿重甲的時候不能再穿外套，先把外套脫掉。')
      if (covers.includes('outer') && kept.some((p) => p.bp.weight_class === 'heavy')) return blocked('穿著重甲，不能再穿外套。')
      // 被要求穿著鎖住的格不能換（這一件佔的、被它換下來的連身類佔的）；收進收納的那一件不能穿
      const locked = lockBlock(k, state, actor, gear, [...new Set([...covers, ...replaced.flatMap((p) => p.slots)])])
      if (locked) return blocked(locked)
      if (stashedBy(gear, what)) return blocked(`${bp.name}被收起來了，現在不能穿。`)
      const clears = new Set(replaced.flatMap((p) => p.slots).filter((s) => !covers.includes(s)))
      changes = [...[...clears].map((s) => slotChange(actor, 'worn', s, null)), ...covers.map((s) => slotChange(actor, 'worn', s, what))]
      summary = `穿上${bp.name}。`
    }
  } else {
    if (countItem(state.inventory, what) < 1) return blocked('背包裡沒有這一件。')
    const item = k.content.get<ItemEntry>('item', what)
    // 服裝沒寫穿在哪（covers）也不是戴在飾品格的（標籤 acc:leg 這類）：資料缺，講清楚（M7-small-16）
    if (item && itemIsClothing(item) && !wearsOnAccessorySlot(item)) return blocked(`${item.name}的資料沒寫穿在哪一格，還不能穿。`)
    // 飾品，或戴在飾品格的服裝（襪；M7-small-16）
    if (!item || !wearsOnAccessorySlot(item)) return blocked('這一件不能穿戴。')
    const tags = item.tags ?? []
    const target = tags.includes('acc:neck') ? 'neck' : tags.includes('acc:leg') ? 'leg' : GENERIC_ACCESSORY_SLOTS.find((s) => !gear.acc[s] && !topLockOf(gear, s))
    if (!target) return blocked(GENERIC_ACCESSORY_SLOTS.some((s) => topLockOf(gear, s)) ? (lockBlock(k, state, actor, gear, GENERIC_ACCESSORY_SLOTS) ?? '通用的飾品格被鎖住了。') : `通用的飾品格滿了（${GENERIC_ACCESSORY_SLOTS.length} 格）。`)
    const locked = lockBlock(k, state, actor, gear, [target])
    if (locked) return blocked(locked)
    // 頸與腿原本的那個會換下來，所以不算在已經戴著的數量裡；收進收納的那幾個（M6-dress）也不能用
    const worn = ACCESSORY_SLOTS.filter((s) => s !== target && gear.acc[s] === what).length
    const stashed = (gear.stash ?? []).filter((e) => e.item === what && !(e.slot === target)).length
    const others = plainHoldersOther(state, actor, what)
    if (worn + others.length >= countItem(state.inventory, what) - stashed) return blocked(others.length > 0 && worn === 0 ? heldText(state, item.name, others) : '背包裡的這個飾品都已經戴上了。')
    changes = [slotChange(actor, 'acc', target, what)]
    summary = `戴上${item.name}。`
  }

  const trimmed = withQuickTrim(k, state, actor, gear, changes)
  return { block: null, changes: trimmed.changes, summary, timeline: trimmed.timeline }
}

/** 不能穿（帶、戴）的原因；可以就是 null。檢查的順序照工單第四節。 */
export function equipBlock(k: Kernel, state: GameState, actor: string, what: string, slot?: string): string | null {
  return planEquip(k, state, actor, what, slot).block
}

/** 替夥伴換（actor 不是主角）時，日誌那一句前面寫是誰（0hj：「脫下灰西裝白襯衫。」看不出是誰脫的）；主角自己照舊。 */
const summaryFor = (state: GameState, actor: string, summary: string): string => (actor !== state.pc && state.actors[actor] ? `${state.actors[actor]!.name}：${summary}` : summary)

const draft = (state: GameState, actor: string, action: 'gear.equip' | 'gear.unequip', plan: Pick<Plan, 'changes' | 'summary' | 'timeline'>): ReportDraft => ({
  kind: 'action', action, location: clone(state.location), actor, party: [], timeline: plan.timeline, changes: plan.changes, outcome: { result: 'ok', summary: summaryFor(state, actor, plan.summary) },
})

/** 穿上、帶上、戴上。不能穿就丟錯（訊息是 equipBlock 回傳的原因）。what 給成品的 uid，或飾品的物品 id。 */
export function equip(k: Kernel, state: GameState, actor: string, what: string, slot?: string): ReportDraft {
  const plan = planEquip(k, state, actor, what, slot)
  if (plan.block) throw new Error(plan.block)
  return draft(state, actor, 'gear.equip', plan)
}

/**
 * 這一格現在能不能脫下（穿著、帶著、戴著的格；M6 收尾修正批・乙 13）：戰鬥中不能換裝備、這格被要求穿著鎖住的、這一件被收起來的，
 * 回傳給玩家看的原因；可以脫（或這一格本來就空著）是 null。unequip 的脫下流程用的就是這個函式。
 */
export function unequipBlock(k: Kernel, state: GameState, actor: string, slot: string): string | null {
  if (!state.actors[actor]) return `沒有 ${actor} 這個角色。`
  const away = reachBlock(k, state, actor)
  if (away) return away
  if (state.battle) return '戰鬥中不能換裝備，只能用快取格裡的東西。'
  const gear = gearOf(state, actor)
  const locked = lockBlock(k, state, actor, gear, [slot])
  if (locked) return locked
  const uid = (gear.worn as Record<string, string | undefined>)[slot] ?? (gear.carry as Record<string, string | undefined>)[slot] ?? (gear.acc as Record<string, string | undefined>)[slot]
  const stash = uid ? stashedBy(gear, uid) : undefined
  return stash ? '這一件被收起來了，要先拿出來。' : null
}

/** 脫下。what 不在身上就丟錯。飾品同一種戴了好幾個時，先拿最後戴上的那一格。 */
export function unequip(k: Kernel, state: GameState, actor: string, what: string): ReportDraft {
  if (!state.actors[actor]) throw new Error(`沒有 ${actor} 這個角色。`)
  const away = reachBlock(k, state, actor)
  if (away) throw new Error(away)
  const gear = gearOf(state, actor)
  const changes: Change[] = []
  let summary = ''
  const stack = stackOf(state, what)
  const name = (stack ? blueprintOf(k, stack)?.name : undefined) ?? k.content.get<ItemEntry>('item', what)?.name ?? what

  const worn = Object.entries(gear.worn).filter(([, uid]) => uid === what)
  for (const [s] of worn) {
    const why = unequipBlock(k, state, actor, s)
    if (why) throw new Error(why)
  }
  const carried = Object.entries(gear.carry).filter(([, uid]) => uid === what)
  if (worn.length) {
    for (const [s] of worn) changes.push(slotChange(actor, 'worn', s, null))
    summary = `脫下${name}。`
  } else if (carried.length) {
    for (const [s] of carried) changes.push(slotChange(actor, 'carry', s, null))
    summary = `收起${name}。`
  } else {
    const mine = [...ACCESSORY_SLOTS].reverse().filter((s) => gear.acc[s] === what)
    const last = mine.find((s) => unequipBlock(k, state, actor, s) === null)
    if (mine.length > 0 && !last) throw new Error(unequipBlock(k, state, actor, mine[0]!) ?? '這一件被鎖住了。')
    if (last) {
      changes.push(slotChange(actor, 'acc', last, null))
      summary = `摘下${name}。`
    }
  }
  if (!changes.length) throw new Error('這一件不在身上。')
  const trimmed = withQuickTrim(k, state, actor, gear, changes)
  return draft(state, actor, 'gear.unequip', { changes: trimmed.changes, summary, timeline: trimmed.timeline })
}
