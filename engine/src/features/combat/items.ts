// L6 功能 combat：使用道具（只能用快取格裡的）。道具的效果是效果登錄表上的 op（ops.ts）。COMBAT_SYSTEM 1.3 節；ITEMS 5.2 節。

import type { BattleActionDef, BattleInput, BattleKernel, BattlePick, BattleSide, BattleTarget, BattleUnit, BattleView, ItemEntry, Kernel } from '../../core'
import { BATTLE_SLOTS, BattleBlocked, ContentError, ITEM_USE_TARGETS, distance, isRecord, modeOf, otherSide, overlayAt, partFxContentProblems, sameTarget, unitsOf } from '../../core'
import { ammoProblems, fxProblems } from './fx'
import { throwBlock } from './throw'

const OWNER = 'combat'

type Use = NonNullable<ItemEntry['use']>
/** 道具 use 多出來的鍵：tag_required（腳本當成快駭用要有的標籤）、needs（目標要符合的條件；0km-W12）。 */
interface UseExtra { tag_required?: unknown; needs?: unknown }

/**
 * 這件道具在這個戰場的用法（0km-W12 G11：用法分層）。use 照戰場的層分：
 *   - `use.meat`、`use.net` 是那一層自己的用法（一件物品現實、內海各一份效果，例：腳本的現實一半），整份蓋過 use 本身寫的；
 *   - 沒有這一層的分法，用 use 本身（ap、target、effects 都寫在上面），照舊看 use.modes 包不包含這個戰場；
 *   - use 本身沒有 ap（整個 use 只寫了 { meat, net }）而這一層沒寫，這一層用不了。
 * 核心的 item 種類現在只認 use 本身的寫法（kinds.ts 的檢查），所以載入得進來的是「use 本身＋meat／net 覆蓋」；只有 { meat, net } 的寫法等核心放寬。
 */
export function useOf(k: Pick<BattleKernel, 'content'>, entry: ItemEntry, modeId: string): Use | undefined {
  const raw = entry.use as (Partial<Use> & Record<string, unknown>) | undefined
  if (!isRecord(raw)) return undefined
  const layer = modeOf(k.content, modeId)?.layer
  const alt = layer ? raw[layer] : undefined
  if (isRecord(alt) && Array.isArray(alt.effects)) return alt as unknown as Use
  if (typeof raw.ap !== 'number') return undefined
  if (raw.modes && !raw.modes.includes(modeId)) return undefined
  return raw as Use
}

/** 快取格裡「能用的道具」：數量大於 0、內容裡有這個戰場的用法（useOf）。束帶與鎖橋器沒有 use，不算。use 是這個戰場用的那一份。 */
export function usableItems(k: BattleKernel, u: BattleUnit, mode: string): Array<{ slot: { item: string; qty: number }; entry: ItemEntry; use: Use }> {
  const out = []
  for (const slot of u.quick) {
    if (slot.qty <= 0) continue
    const entry = k.content.get<ItemEntry>('item', slot.item)
    if (!entry) continue
    const use = useOf(k, entry, mode)
    if (!use) continue
    out.push({ slot, entry, use })
  }
  return out
}

/** 這一步選的是哪個道具：pick.item 有寫就用它；沒寫而能用的只有一種就用那一種；否則是 null。 */
function chosen(view: BattleView, u: BattleUnit, input?: BattleInput) {
  const list = usableItems(view.k, u, view.battle.mode)
  const id = input?.pick?.item
  if (id !== undefined) return list.find((x) => x.slot.item === id)
  return list.length === 1 ? list[0] : undefined
}

const isSlotUse = (t: string): boolean => t === 'slot' || t === 'ally_slot' || t === 'foe_slot'

/** 這個道具的標籤（內容的 tags：medical、throwable……）；查不到是空的。 */
export const tagsOf = (k: BattleKernel, id: string | undefined): string[] => (id ? (k.content.get<ItemEntry>('item', id)?.tags ?? []) : [])

/** 這件道具要用的人帶著哪個標籤（use.tag_required：腳本當成快駭用要有 quickhack）；沒寫是不限。 */
const tagRequired = (use: Use): string | undefined => {
  const t = (use as UseExtra).tag_required
  return typeof t === 'string' && t ? t : undefined
}
/** 這個人用不用得了這件道具（標籤）：不行的回傳原因（一句完整的話）；行的是空的。 */
const tagBlocks = (u: BattleUnit, entry: { name: string }, use: Use): string[] => {
  const t = tagRequired(use)
  return t && !u.tags.includes(t) ? [`${entry.name}要有「${t}」才用得了，這個人沒有。`] : []
}
const ops = (use: Use): Array<Record<string, unknown>> => use.effects.filter((e): e is Record<string, unknown> => isRecord(e))

/**
 * 目標要符合的條件（use.needs；0km-W12，諦聽「對失去回合的人用」）：`{ status: [狀態 id…] }`，目標帶著其中一個狀態才用得了。
 * 只看人（target 是 ally 或 foe 的）。被制伏的人已經退出戰鬥、給不上狀態（核心的 applyStatus 不給退出的人），所以「被制伏」寫不進來。
 */
export function needStatuses(use: Use): string[] {
  const n = (use as UseExtra).needs
  return isRecord(n) && Array.isArray(n.status) ? n.status.filter((s): s is string => typeof s === 'string' && s !== '') : []
}
/** 這個目標不符合 use.needs 的原因（一句）；符合、沒寫條件是 null。*/
function needBlock(k: Pick<BattleKernel, 'content'>, use: Use, t: BattleUnit): string | null {
  const want = needStatuses(use)
  if (!want.length || want.some((id) => t.statuses.some((s) => s.id === id))) return null
  const names = want.map((id) => (k.content.get<{ id: string; name?: string }>('battle_status', id)?.name ?? id))
  return `對方要帶著${names.map((n) => `「${n}」`).join('或')}才用得了。`
}
const needsAlso = (use: Use): boolean => ops(use).some((e) => e.op === 'throw' || (e.op === 'soft_cover' && e.also === true))
const isDecoy = (use: Use): boolean => ops(use).some((e) => e.op === 'decoy')
const cellsOf = (side: BattleSide): BattleTarget[] => Array.from({ length: BATTLE_SLOTS }, (_, i) => ({ side, slot: i + 1 }))

/** 這個道具可以用在哪些目標上（行動列的目標裡挑）：自己用的只有自己，給隊友的是我方每一個人，對一個敵人用的是場上每一個敵人，放在格子上的是我方四格，丟出去的是敵方四格。 */
function itemTargets(view: BattleView, u: BattleUnit, use: { target: string }): { for: BattleTarget[]; blocks: string[] } {
  if (use.target === 'self') return { for: [{ unit: u.id }], blocks: [] }
  if (use.target === 'ally') return { for: unitsOf(view.battle, u.side).map((t) => ({ unit: t.id })), blocks: [] }
  if (use.target === 'foe') return { for: unitsOf(view.battle, otherSide(u.side)).map((t) => ({ unit: t.id })), blocks: [] }
  if (use.target === 'foe_slot') return { for: cellsOf(otherSide(u.side)), blocks: [] }
  // slot：我方或敵方的一格都可以（煙霧彈，ITEMS 的煙霧彈 I～III）
  if (use.target === 'slot') return { for: [...cellsOf(u.side), ...cellsOf(otherSide(u.side))], blocks: [] }
  return { for: cellsOf(u.side), blocks: [] }
}

/** 這個道具的格子目標會落在哪幾方：foe_slot 只有敵方、slot 雙方都可以、其餘只有我方。 */
function slotSides(u: BattleUnit, use: Use): BattleSide[] {
  if (use.target === 'foe_slot') return [otherSide(u.side)]
  return use.target === 'slot' ? [u.side, otherSide(u.side)] : [u.side]
}

/** 對一個敵人用的道具（target: foe）打不到這個人的原因（use.range 是 [近, 遠]，量的是雙方站位的距離）；沒寫 range、在範圍裡回傳 null。 */
function rangeBlock(u: BattleUnit, use: Use, foe: { slot: number }): string | null {
  if (!use.range) return null
  const d = distance(u, foe)
  const [near, far] = use.range
  return d < near || d > far ? `這個道具只用得到距離 ${near === far ? near : `${near}～${far}`} 的敵人，這個人的距離是 ${d}。` : null
}

/** 這個道具放在這一格現在行不行（一格一格灰掉、寫出原因）：投擲物看距離，立牌看那一格有沒有掛著東西。 */
function cellBlocks(view: BattleView, u: BattleUnit, use: Use, cell: { side: BattleSide; slot: number }): string[] {
  if (use.target === 'foe_slot') {
    const far = throwBlock(u, cell.slot)
    return far ? [far] : []
  }
  if (isDecoy(use) && cell.side !== u.side) return ['立牌要放在我方的一格上。']
  if (isDecoy(use) && overlayAt(view.battle, cell.side, cell.slot)) return ['那一格已經掛著東西了。']
  return []
}

/** 相鄰的一格（pick.also）：用得到的道具各自要選哪一方的格；選項只適用於「緊鄰它」的目標那一格（目標在第 1 或第 4 格時只有一個選項）。 */
function alsoPick(view: BattleView, u: BattleUnit): BattlePick | null {
  const sides = new Set<BattleSide>()
  for (const x of usableItems(view.k, u, view.battle.mode)) if (needsAlso(x.use)) for (const side of slotSides(u, x.use)) sides.add(side)
  if (!sides.size) return null
  const options = [...sides].flatMap((side) => Array.from({ length: BATTLE_SLOTS }, (_, i) => i + 1).map((slot) => ({
    value: slot, label: `第 ${slot} 格`, blocks: [] as string[], at: { side, slot } as BattleTarget,
    for: [slot - 1, slot + 1].filter((s) => s >= 1 && s <= BATTLE_SLOTS).map((s) => ({ side, slot: s }) as BattleTarget),
  })))
  // 不一定要選：目標在邊上時只有一個相鄰的格，就用它；在中間而沒選，行動會擋下
  return { key: 'also', label: '相鄰的一格', kind: sides.has(otherSide(u.side)) ? 'foe_slot' : 'ally_slot', required: false, options }
}

// ---- 一包可以用幾次（item.uses；0km-W12，醫療包「一包 5 次」） ----
// 戰鬥中每用一劑，在單位的 uses['dose:<物品>'] 記一次（這一場、我方每個人加起來）；加上背包計數器已經用掉的劑數，整除一包的次數就用完一包（快取格少一包）。
// 戰後（features/gear 的 onEnd）把這一場用掉的劑數寫回計數器。計數器的鍵：醫療包（標籤 medkit）和 features/medical 的急救共用 kit_use:<物品>，其餘是 use:<物品>（同成人道具）。
const DOSE = 'dose:'

/** 一包可以用幾次（item.uses，2～99）；沒寫或不是這個範圍是 1（用一次就沒了）。 */
export const usesOf = (entry: ItemEntry): number => {
  const n = (entry as ItemEntry & { uses?: unknown }).uses
  return typeof n === 'number' && Number.isInteger(n) && n >= 2 && n <= 99 ? n : 1
}
/** 這一包已經用掉幾劑的計數器的鍵（背包裡的；戰鬥外急救與戰鬥中用的同一個）。 */
export const doseCounterKey = (entry: Pick<ItemEntry, 'id' | 'tags'>): string => `${entry.tags?.includes('medkit') ? 'kit_use:' : 'use:'}${entry.id}`
const dosesBase = (view: Pick<BattleView, 'state'>, entry: ItemEntry): number => view.state.counters[doseCounterKey(entry)] ?? 0
/** 這一場我方（所有的人）已經用掉這件東西幾劑。 */
const dosesSpent = (view: Pick<BattleView, 'battle'>, side: BattleSide, id: string): number =>
  Object.values(view.battle.units).reduce((n, x) => (x.side === side ? n + (x.uses[`${DOSE}${id}`] ?? 0) : n), 0)
/** 現在這一包還剩幾劑（沒寫 uses 的是 null）。 */
function dosesLeft(view: BattleView, u: BattleUnit, entry: ItemEntry): number | null {
  const total = usesOf(entry)
  if (total <= 1) return null
  return total - ((dosesBase(view, entry) + dosesSpent(view, u.side, entry.id)) % total)
}

const item: BattleActionDef = {
  id: 'item', owner: OWNER, name: '使用道具', desc: '從快取格裡拿出一件道具來用：用在自己、相鄰的隊友或一個敵人身上，或是放在、丟在某一格上。',
  group: 'supply', icon: 'item', order: 3, target: 'unit', modes: ['meat'],
  // 用哪一個道具（pick.item）：快取格裡能用的才列（束帶、鎖橋器不是這樣用的，不列）；只有一種時可以不選
  picks: (view, u): BattlePick[] => {
    const list = usableItems(view.k, u, view.battle.mode)
    if (!list.length) return []
    const also = alsoPick(view, u)
    return [{
      key: 'item', label: '用哪一個道具', kind: 'choice', required: list.length > 1,
      options: list.map((x) => {
        const t = itemTargets(view, u, x.use)
        const doses = dosesLeft(view, u, x.entry)
        return { value: x.slot.item, label: `${x.entry.name} ×${x.slot.qty}`, blocks: [...t.blocks, ...tagBlocks(u, x.entry, x.use)], for: t.for, hint: { ap: x.use.ap, ap_other: x.use.ap_other ?? x.use.ap, qty: x.slot.qty, ...(doses !== null ? { left: doses } : {}), ...(needsAlso(x.use) ? { also: true } : {}) } }
      }),
    }, ...(also ? [also] : [])]
  },
  cost: (view, u, input) => {
    if (!input) return { ap: 1 }
    const found = chosen(view, u, input)
    if (!found) return { ap: 1 }
    const t = input.target
    // 替相鄰的隊友用才算「替別人用」（ap_other）；對敵人用照 ap
    const mate = t && 'unit' in t ? view.battle.units[t.unit] : undefined
    const other = !!mate && mate.id !== u.id && mate.side === u.side
    return { ap: other ? (found.use.ap_other ?? found.use.ap) : found.use.ap }
  },
  // 用的是哪一類道具：['item', …物品的標籤各加 item: 前綴]，花費的減免才認得出「用醫療道具」（item:medical）
  costTags: (view, u, input) => ['item', ...tagsOf(view.k, chosen(view, u, input)?.entry.id).map((t) => `item:${t}`)],
  blocks: (view, u) => {
    const list = usableItems(view.k, u, view.battle.mode)
    if (!list.length) return ['快取格裡沒有能用的道具。']
    // 每一件都要有某個標籤而這個人都沒有：整個行動灰掉，寫出原因
    return list.some((x) => tagBlocks(u, x.entry, x.use).length === 0) ? [] : [...new Set(list.flatMap((x) => tagBlocks(u, x.entry, x.use)))]
  },
  targets: (view, u) => {
    // 每一種能用的道具各自用得到的目標；一個目標沒有任何一種用得上，就灰掉、寫出原因
    const reach = usableItems(view.k, u, view.battle.mode).flatMap((x) => itemTargets(view, u, x.use).for)
    const usable = (t: BattleTarget) => reach.some((r) => sameTarget(r, t))
    const out: Array<{ target: BattleTarget; blocks: string[] }> = unitsOf(view.battle, u.side).map((t) => {
      const target: BattleTarget = { unit: t.id }
      return { target, blocks: [...(Math.abs(t.slot - u.slot) > 1 ? ['要相鄰才用得到。'] : []), ...(usable(target) ? [] : [t.id === u.id ? '快取格裡沒有可以用在自己身上的道具。' : '快取格裡沒有可以用在別人身上的道具。'])] }
    })
    // 敵人：每一種對一個敵人用的道具各自看這個人行不行（距離）；有一種行就行，都不行就灰掉、寫出原因
    const foeItems = usableItems(view.k, u, view.battle.mode).filter((x) => x.use.target === 'foe')
    if (foeItems.length) {
      for (const t of unitsOf(view.battle, otherSide(u.side))) {
        const asks = foeItems.map((x) => rangeBlock(u, x.use, t) ?? needBlock(view.k, x.use, t))
        out.push({ target: { unit: t.id }, blocks: asks.some((why) => why === null) ? [] : [...new Set(asks as string[])] })
      }
    }
    // 一格一格：每一種用得到這一格的道具各自看這一格行不行（距離、有沒有掛著東西）；有一種行就行，都不行就灰掉、寫出原因
    const cells: Array<{ side: BattleSide; slot: number }> = []
    for (const r of reach) if ('slot' in r && !cells.some((c) => c.side === r.side && c.slot === r.slot)) cells.push(r)
    for (const cell of cells) {
      const asks = usableItems(view.k, u, view.battle.mode)
        .filter((x) => itemTargets(view, u, x.use).for.some((r) => 'slot' in r && r.side === cell.side && r.slot === cell.slot))
        .map((x) => cellBlocks(view, u, x.use, cell))
      out.push({ target: { side: cell.side, slot: cell.slot }, blocks: asks.some((b) => b.length === 0) ? [] : [...new Set(asks.flat())] })
    }
    return out
  },
  run: (run, u, target, input) => {
    const list = usableItems(run.k, u, run.battle.mode)
    let id = input.pick?.item
    if (id === undefined) {
      if (list.length !== 1) throw new BattleBlocked(['要選用哪一個道具。'])
      id = list[0]!.slot.item
    }
    const found = list.find((x) => x.slot.item === id)
    if (!found) throw new BattleBlocked(['快取格裡沒有這個道具。'])
    const use = found.use
    const noTag = tagBlocks(u, found.entry, use)
    if (noTag.length) throw new BattleBlocked(noTag)
    if (!target) throw new BattleBlocked(['要選一個目標。'])
    const onUnit = 'unit' in target
    if (use.target === 'self') {
      if (onUnit && target.unit !== u.id) throw new BattleBlocked(['這個道具只能自己用。'])
      if (!onUnit) throw new BattleBlocked(['這個道具不是這樣用的。'])
    } else if (use.target === 'ally') {
      if (!onUnit) throw new BattleBlocked(['這個道具不是這樣用的。'])
    } else if (isSlotUse(use.target)) {
      if (onUnit || !('slot' in target)) throw new BattleBlocked(['這個道具不是這樣用的。'])
      if (use.target === 'foe_slot') {
        if (target.side === u.side) throw new BattleBlocked(['這個道具要丟在敵方的一格上。'])
        const far = throwBlock(u, target.slot)
        if (far) throw new BattleBlocked([far])
      } else if (use.target === 'ally_slot' && target.side !== u.side) throw new BattleBlocked(['這個道具只能放在我方的一格上。'])
    } else if (use.target === 'foe') {
      // 對一個敵人用：在場上的敵人，距離要在 use.range 裡
      const foeUnit = onUnit ? run.unit(target.unit) : undefined
      if (!foeUnit || foeUnit.side === u.side) throw new BattleBlocked(['這個道具要用在一個敵人身上。'])
      if (foeUnit.out || foeUnit.slot < 1) throw new BattleBlocked(['這個敵人已經不在場上了。'])
      const far = rangeBlock(u, use, foeUnit)
      if (far) throw new BattleBlocked([far])
    }
    // 目標要符合的條件（use.needs；對一個敵人或一個隊友用的）
    if (onUnit && (use.target === 'foe' || use.target === 'ally')) {
      const why = needBlock(run.k, use, run.unit(target.unit))
      if (why) throw new BattleBlocked([why])
    }
    const unit = onUnit ? run.unit(target.unit) : undefined
    run.say(`${u.name} 使用${found.entry.name}${unit && unit.id !== u.id ? `，用在${unit.name}身上` : ''}。`, 'item', { unit: u.id, item: found.slot.item, target }, u)
    run.effects(use.effects, { user: u, target, source: { kind: 'item', id: found.slot.item, name: found.entry.name }, pick: input.pick ?? {} })
    // 一包可以用幾次（item.uses；0km-W12）：每用一次記一劑，用滿一包才少一包；沒寫 uses 的用一次就少一件
    const total = usesOf(found.entry)
    if (total > 1) {
      const key = `${DOSE}${found.slot.item}`
      const spent = dosesSpent(run, u.side, found.slot.item)
      u.uses[key] = (u.uses[key] ?? 0) + 1
      if ((dosesBase(run, found.entry) + spent + 1) % total !== 0) return
    }
    found.slot.qty -= 1
    if (found.slot.qty <= 0) u.quick = u.quick.filter((q) => q.qty > 0)
  },
}

export const ITEM_ACTIONS: BattleActionDef[] = [item]

/**
 * 內容裡的道具與敵人的武器格式不對：載入時擋下（格式錯誤）。道具：用了沒有人註冊的效果（或欄位不對）、ammo 欄位、投擲物與立牌的 use；
 * 敵人：weapons[].fx（效果由敵人的功能帶進單位，格式在這裡查）；零件：fx 的 on_hit（M7-engine-D）。
 */
export function checkItems(k: Kernel): void {
  for (const e of k.content.list<ItemEntry>('item')) {
    const problems = [...ammoProblems(k, e), ...useProblems(k, e), ...subdueProblems(k, e), ...usesProblems(e)]
    if (problems.length) throw new Error(`item/${e.id}：${problems.join('；')}`)
  }
  for (const e of k.content.list('enemy')) {
    const weapons = Array.isArray(e.weapons) ? e.weapons : []
    weapons.forEach((w, i) => {
      if (!isRecord(w) || w.fx === undefined) return
      const problems = fxProblems(k, w.fx)
      if (problems.length) throw new Error(`enemy/${e.id}：weapons[${i}].fx：${problems.join('；')}`)
    })
  }
  // 零件的 fx（M7-engine-D）：格式在載入時查過，這裡查 on_hit 的每一筆效果（效果由戰鬥的功能註冊）
  const parts = partFxContentProblems(k.content, (list) => k.battle.effectProblems(list))
  if (parts.length) throw new ContentError(parts)
}

/** 一件道具的每一份用法（use 本身，與分層的 use.meat、use.net），連同它們在資料裡的位置。 */
function useLayers(e: ItemEntry): Array<{ at: string; use: Record<string, unknown>; alt: boolean }> {
  const raw = e.use as unknown
  if (!isRecord(raw)) return []
  const out: Array<{ at: string; use: Record<string, unknown>; alt: boolean }> = []
  if (typeof raw.ap === 'number' || Array.isArray(raw.effects)) out.push({ at: 'use', use: raw, alt: false })
  for (const layer of LAYERS) if (raw[layer] !== undefined) out.push({ at: `use.${layer}`, use: isRecord(raw[layer]) ? (raw[layer] as Record<string, unknown>) : {}, alt: true })
  return out
}
const LAYERS = ['meat', 'net'] as const
const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v)

/**
 * 投擲物（throw）要丟在敵方的一格、2 點行動點；立牌（decoy）放在我方的一格。
 * 分層的用法（use.meat、use.net；0km-W12）核心的檢查不會看，這裡補：ap、target、range、effects 的格式與 use 本身一樣的規矩；
 * tag_required、needs（目標要帶著的狀態）也在這裡查。
 */
function useProblems(k: Kernel, e: ItemEntry): string[] {
  const out: string[] = []
  for (const { at, use, alt } of useLayers(e)) {
    if (alt) {
      if (!isInt(use.ap) || use.ap < 0 || use.ap > 3) out.push(`${at}.ap 要是 0～3 的整數`)
      if (!(ITEM_USE_TARGETS as readonly unknown[]).includes(use.target)) out.push(`${at}.target 只能是 ${ITEM_USE_TARGETS.join('、')}`)
      if (use.ap_other !== undefined && !(isInt(use.ap_other) && use.ap_other >= 0 && use.ap_other <= 3)) out.push(`${at}.ap_other 要是 0～3 的整數`)
      if (use.range !== undefined && !(Array.isArray(use.range) && use.range.length === 2 && use.range.every(isInt) && (use.range[0] as number) >= 1 && (use.range[0] as number) <= (use.range[1] as number))) out.push(`${at}.range 要是 [近, 遠]：兩個整數，近至少 1、不超過遠`)
      if (use.range !== undefined && use.target !== 'foe') out.push(`${at}.range 只有對一個敵人用的道具（target: foe）才能寫`)
      if (use.modes !== undefined) out.push(`${at}.modes：分層的用法由層決定哪個戰場用，不用寫 modes`)
    }
    if (!Array.isArray(use.effects) || !use.effects.length || !use.effects.every((x) => isRecord(x) && typeof x.op === 'string')) {
      if (alt) out.push(`${at}.effects 要是 { op, ... } 的陣列（至少一筆）`)
      continue
    }
    out.push(...k.battle.effectProblems(use.effects as Array<Record<string, unknown>>).map((m) => (alt ? `${at}：${m}` : m)))
    const tag = use.tag_required
    if (tag !== undefined && !(typeof tag === 'string' && tag.trim())) out.push(`${at}.tag_required：要是標籤（字串，不能是空的）`)
    if (use.needs !== undefined) {
      const n = use.needs
      if (!isRecord(n)) out.push(`${at}.needs 要是 { status: [狀態 id…] }（目標要帶著其中一個）`)
      else {
        for (const key of Object.keys(n)) if (key !== 'status') out.push(`${at}.needs.${key}：沒有這個條件（現在只有 status）`)
        if (!(Array.isArray(n.status) && n.status.length > 0 && n.status.every((x) => typeof x === 'string' && x.trim()))) out.push(`${at}.needs.status 要是狀態 id 的陣列（至少一個）`)
        if (use.target !== 'foe' && use.target !== 'ally') out.push(`${at}.needs 只有對一個敵人或一個隊友用的道具（target: foe、ally）才能寫`)
      }
    }
    const effects = use.effects as unknown[]
    const has = (op: string): boolean => effects.some((x) => isRecord(x) && x.op === op)
    if (has('throw') && use.target !== 'foe_slot') out.push(`${at}.target：投擲物（throw）要寫 foe_slot，不是 ${String(use.target)}`)
    if (has('throw') && use.ap !== 2) out.push(`${at}.ap：投擲物（throw）要花 2 點行動點，不是 ${String(use.ap)}`)
    if (has('decoy') && use.target !== 'ally_slot' && use.target !== 'slot') out.push(`${at}.target：立牌（decoy）要放在我方的一格，寫 ally_slot，不是 ${String(use.target)}`)
  }
  return out
}

/**
 * 限制器的 on_subdue（0km-W12 鎖橋器；寫在帶 restraint 標籤的物品上）：制伏成功、對方退出之前，對被制伏的人做的一串戰鬥效果（例 [{ op: 'status', status: 'bridge_off' }]）。
 * 只有 restraint 標籤的物品能寫；效果照一般的戰鬥效果查。
 */
export const SUBDUE_FX = 'on_subdue'
function subdueProblems(k: Kernel, e: ItemEntry): string[] {
  const v = (e as ItemEntry & Record<string, unknown>)[SUBDUE_FX]
  if (v === undefined) return []
  if (!Array.isArray(v) || !v.length || !v.every((x) => isRecord(x) && typeof x.op === 'string')) return [`${SUBDUE_FX} 要是 { op, ... } 的陣列（至少一筆）`]
  return [
    ...(e.tags?.includes('restraint') ? [] : [`${SUBDUE_FX} 只有束帶、鎖橋器這類（標籤 restraint）的物品能寫`]),
    ...k.battle.effectProblems(v as Array<Record<string, unknown>>).map((m) => `${SUBDUE_FX}：${m}`),
  ]
}

/** 一包可以用幾次（uses）：2～99 的整數。（成人道具的 uses 另外有 features/scene 查；這裡不看 scene。） */
function usesProblems(e: ItemEntry): string[] {
  const n = (e as ItemEntry & { uses?: unknown }).uses
  return n === undefined || (typeof n === 'number' && Number.isInteger(n) && n >= 2 && n <= 99) ? [] : ['uses 要是 2～99 的整數（一包可以用幾次）']
}
