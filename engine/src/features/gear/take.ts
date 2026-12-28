// L6 裝備：拿走身上的裝備（效果 gear_take；戰敗事件「被拆、被改」的那一類：COMBAT_SYSTEM 8.3 節）。
// 內建的來源才收（ai: false）：AI 與玩家要的結果給不出這個效果。寫法 { kind: 'gear_take', group?, slot?, uid? }：
//   uid    成品的 uid（飾品是物品的 id）；group 是 worn、acc、carry；slot 是那一組的格。至少要寫一個；寫了幾個就是同時符合的那些。
//   one: true  只拿一件（事件寫「一件」「一樣」的用它；戰敗的搶光不寫）：符合的裡面先拿背包裡沒裝備在任何人身上的，沒有才拿裝備著的，主武器最後。
//   tag、legal 物品標籤、合法性（和條件 has_item 同一種寫法）：只能和 one 一起用，拿的是那一種東西裡的一件（無人機、違禁品）；group、slot、uid 可以不寫。
//   拿走的是那一件整件：從身上（連身類佔著的每一格都清掉）也從背包拿走；戴著的飾品一格拿一個。
// 同時回答掛點 defeat.gear（存檔規則「戰敗時拿走義體與裝備」關著時，戰敗事件裡的這個效果拿掉）。

import type { Change, Effect, EffectCtx, GameState, ItemEntry, ItemStack, Kernel } from '../../core'
import { isRecord, legalListOf, liveProblems, stackLegal, stackOf } from '../../core'
import { withQuickTrim } from './equip'
import type { Gear, GearGroup } from './model'
import { CARRY_SLOTS, GROUP_SLOTS, LENT_ACC_PREFIX, OWNER, blueprintOf, clothingStack, gearOf, isLentUid } from './model'
import { pieceName, stashedCount } from './wardrobe'

export const TAKE_KIND = 'gear_take'

interface TakeEffect extends Effect {
  group?: GearGroup
  slot?: string
  uid?: string
  one?: boolean
  tag?: string
  legal?: string | string[]
}

interface Taken {
  group: GearGroup
  slot: string
  id: string
}

/** 符合的格（還沒展開連身類）。 */
function matches(gear: Gear, e: TakeEffect): Taken[] {
  const out: Taken[] = []
  for (const group of Object.keys(GROUP_SLOTS) as GearGroup[]) {
    if (e.group !== undefined && e.group !== group) continue
    for (const [slot, id] of Object.entries(gear[group] as Record<string, string | undefined>)) {
      if (!id || (e.slot !== undefined && e.slot !== slot) || (e.uid !== undefined && e.uid !== id)) continue
      out.push({ group, slot, id })
    }
  }
  return out
}

/** 拿走的格（連身類佔著的每一格都算）與背包要減的東西。借來的衣物與飾品（事件給的、不是主角的）略過並記一行（M6-dress、W53）。 */
function plan(k: Kernel, state: GameState, actor: string, e: TakeEffect): { changes: Change[]; names: string[]; skipped: string[] } {
  const gear = gearOf(state, actor)
  const lentAcc = new Set((gear.locks ?? []).flatMap((l) => l.lent.filter((u) => u.startsWith(LENT_ACC_PREFIX)).map((u) => u.split('#')[1]!)))
  const all = matches(gear, e)
  const skipped = [
    ...new Set([
      ...all.filter((t) => t.group !== 'acc' && isLentUid(t.id)).map((t) => pieceName(k, state, t.id)),
      ...all.filter((t) => t.group === 'acc' && lentAcc.has(t.slot)).map((t) => pieceName(k, state, t.id)),
    ]),
  ]
  const hit = all.filter((t) => (t.group === 'acc' ? !lentAcc.has(t.slot) : !isLentUid(t.id)))
  // 成品（worn、carry）整件：同一個 uid 佔著的每一格
  const products = new Set(hit.filter((t) => t.group !== 'acc').map((t) => t.id))
  const slots: Taken[] = [
    ...hit.filter((t) => t.group === 'acc'),
    ...(['worn', 'carry'] as const).flatMap((group) =>
      Object.entries(gear[group] as Record<string, string | undefined>).filter(([, id]) => id && products.has(id)).map(([slot, id]) => ({ group, slot, id: id! }))),
  ]
  const changes: Change[] = slots.map((t) => ({ op: 'gear.slot', id: actor, group: t.group, slot: t.slot, item: null }))
  const names: string[] = []
  for (const uid of products) {
    const stack = stackOf(state, uid)
    if (stack) {
      changes.push({ op: 'item', id: stack.id, qty: -1, data: { uid } })
      names.push(blueprintOf(k, stack)?.name ?? stack.id)
      continue
    }
    // 穿著的服裝物品（格子裡記物品 id；M7-small-16）：背包裡那一疊拿走一件
    const plain = clothingStack(k, state, uid)
    if (plain) {
      changes.push({ op: 'item', id: plain.id, qty: -1 })
      names.push(blueprintOf(k, plain)?.name ?? plain.id)
    }
  }
  const acc = new Map<string, number>()
  for (const t of hit.filter((x) => x.group === 'acc')) acc.set(t.id, (acc.get(t.id) ?? 0) + 1)
  for (const [id, qty] of acc) {
    // 收起來的原本的飾品拿不到：背包裡的份數要扣掉收納的
    const stashed = state.actors[actor] ? stashedCount(state, id) : 0
    const have = state.inventory.filter((s) => s.id === id && s.data === undefined).reduce((n, s) => n + s.qty, 0) - stashed
    if (have > 0) changes.push({ op: 'item', id, qty: -Math.min(qty, have) })
    names.push(k.content.get<ItemEntry>('item', id)?.name ?? id)
  }
  // 換了裝備之後快取格可能變少：超出的收回
  return { changes: slots.length ? withQuickTrim(k, state, actor, gear, changes).changes : changes, names, skipped }
}

/** 主武器最後：副武器、近戰先拿。 */
const CARRY_LAST: readonly string[] = [...CARRY_SLOTS].reverse()

/** 裝備在任何人身上（或被要求換裝時收起來）的東西：成品記 uid，飾品與服裝物品記 id → 佔了幾件。 */
function wornCounts(state: GameState): Map<string, number> {
  const n = new Map<string, number>()
  const add = (id: string): void => void n.set(id, (n.get(id) ?? 0) + 1)
  for (const id of Object.keys(state.actors)) {
    const g = gearOf(state, id)
    for (const x of new Set([...Object.values(g.worn), ...Object.values(g.carry)])) if (x) add(x)
    for (const x of Object.values(g.acc)) if (x) add(x)
    for (const x of new Set((g.stash ?? []).map((s) => s.item))) add(x)
  }
  return n
}

/** 只拿一件（one）：背包裡沒裝備的那一件，或裝備著的那一件的 uid；沒有符合的是 null。 */
function pickOne(k: Kernel, state: GameState, actor: string, e: TakeEffect): { loose: ItemStack } | { uid: string } | null {
  const uidOf = (s: ItemStack): string | undefined => (isRecord(s.data) && typeof s.data.uid === 'string' ? s.data.uid : undefined)
  const legals = e.legal === undefined ? undefined : legalListOf(e.legal) ?? []
  const kindOk = (s: ItemStack): boolean => {
    if (e.tag !== undefined) {
      const tags = (['item', 'blueprint'] as const).flatMap((kind) => (k.content.get(kind, s.id) as { tags?: string[] } | undefined)?.tags ?? [])
      if (!tags.includes(e.tag)) return false
    }
    const legal = legals ? stackLegal(k.content, s) : undefined
    return !legals || (legal !== undefined && legals.includes(legal))
  }
  // 沒裝備的：指名種類的什麼都算；只寫 group: carry 的算武器（帶在身上的那三格放的東西）
  const byKind = e.tag !== undefined || legals !== undefined
  const worn = wornCounts(state)
  const looseOk = (s: ItemStack): boolean =>
    s.qty > (worn.get(uidOf(s) ?? s.id) ?? 0) && (e.uid === undefined || e.uid === uidOf(s) || e.uid === s.id) && e.slot === undefined &&
    (byKind ? e.group === undefined && kindOk(s) : (e.group === undefined || e.group === 'carry') && uidOf(s) !== undefined && blueprintOf(k, s)?.kind === 'weapon')
  const loose = state.inventory.find(looseOk)
  if (loose) return { loose }
  const rank = (t: Taken): number => (t.group === 'carry' ? CARRY_LAST.indexOf(t.slot) : -1)
  const held = matches(gearOf(state, actor), e).filter((t) => !isLentUid(t.id)).sort((a, b) => rank(a) - rank(b))
    .find((t) => { const s = stackOf(state, t.id) ?? state.inventory.find((x) => x.id === t.id); return s !== undefined && kindOk(s) })
  return held ? { uid: held.id } : null
}

/** 這個效果拿走什麼：one 先挑出那一件，其他照原本（符合的全拿）。 */
function planTake(k: Kernel, state: GameState, actor: string, e: TakeEffect): { changes: Change[]; names: string[]; skipped: string[] } {
  if (e.one !== true) return plan(k, state, actor, e)
  const hit = pickOne(k, state, actor, e)
  if (!hit) return { changes: [], names: [], skipped: [] }
  if ('uid' in hit) return plan(k, state, actor, { kind: e.kind, ...(e.group ? { group: e.group } : {}), uid: hit.uid })
  const s = hit.loose
  const uid = isRecord(s.data) && typeof s.data.uid === 'string' ? s.data.uid : undefined
  return { changes: [{ op: 'item', id: s.id, qty: -1, ...(uid !== undefined ? { data: { uid } } : {}) } as Change], names: [k.content.stackName(s.id) ?? s.id], skipped: [] }
}

export function installTake(k: Kernel): void {
  k.effects.register<TakeEffect>({
    kind: TAKE_KIND, owner: OWNER, ai: false,
    validate(raw, ctx: EffectCtx) {
      const p: string[] = []
      if (raw.group !== undefined && !(typeof raw.group === 'string' && raw.group in GROUP_SLOTS)) p.push('group 只能是 worn、acc、carry')
      else if (raw.slot !== undefined && !(typeof raw.slot === 'string' && (raw.group === undefined ? Object.values(GROUP_SLOTS).some((s) => s.includes(raw.slot as string)) : GROUP_SLOTS[raw.group as GearGroup].includes(raw.slot as string)))) p.push('slot 要是那一組裡有的格')
      if (raw.uid !== undefined && !(typeof raw.uid === 'string' && raw.uid)) p.push('uid 要是成品的 uid（飾品是物品的 id）')
      if (raw.one !== undefined && typeof raw.one !== 'boolean') p.push('one 要是 true 或 false')
      if (raw.tag !== undefined && !(typeof raw.tag === 'string' && raw.tag)) p.push('tag 要是物品標籤')
      if (raw.legal !== undefined && !legalListOf(raw.legal)) p.push('legal 要是合法性其中一個，或它們的陣列（至少一個）')
      const byKind = raw.tag !== undefined || raw.legal !== undefined
      if (byKind && raw.one !== true) p.push('tag、legal 只能和 one: true 一起用')
      if (raw.group === undefined && raw.slot === undefined && raw.uid === undefined && !byKind) p.push('group、slot、uid 至少要寫一個（不然不知道要拿走什麼）')
      // 角色在不在要看當下（只驗格式時不查；M7-engine-H BO10）
      p.push(...liveProblems(ctx, () => (ctx.state.actors[ctx.actor] ? [] : [`沒有 ${ctx.actor} 這個角色。`])))
      return p
    },
    toChanges: (e, ctx) => planTake(k, ctx.state, ctx.actor, e).changes,
    describe(e, ctx) {
      const { names, skipped } = planTake(k, ctx.state, ctx.actor, e)
      const tail = skipped.length > 0 ? `（${skipped.join('、')}是借給你穿的，沒有被拿走。）` : ''
      return names.length > 0 ? `被拿走：${names.join('、')}${tail}` : `${skipped.length > 0 ? '' : '身上沒有可以被拿走的東西。'}${tail}`
    },
  })

  // 掛點 defeat.gear 是 features/defeat 宣告的：這裡只認名字（照 features/maze 掛 netrun.round 的做法）
  const on = k.hooks.on.bind(k.hooks) as unknown as (name: string, owner: string, fn: (payload: never) => unknown) => void
  on('defeat.gear', OWNER, (({ effect }: { effect: Effect }) => (effect.kind === TAKE_KIND ? true : undefined)) as never)
}
