// L6 裝備：戴著的飾品與背包裡的工具的戰鬥動作（item.battle_use；0km-W12 G11、dev/work/0km-plan.md 3.24）。
// 費洛蒙項圈、電擊戒指（戴著的飾品）：一場一次、對一個敵人用；手持掃描器（背包裡的工具）：每回合一次、0 點行動點、給目標掛 scanned。
// 這些東西不是消耗品，不進快取格，所以不走 features/combat 的「使用道具」；這裡另外給一個行動 gear_use（圓環上的補給圈，圖示 item）。
//
// 格式（寫在物品上，飾品與工具都能寫）：
//   battle_use: { ap: 0～3, target?: 'self' | 'ally' | 'foe'（沒寫是 foe）, range?: [近, 遠]（只有 foe）, per_battle?: 一場最多幾次, per_turn?: 每回合最多幾次,
//                 needs?: { status: [狀態 id…] }（目標要帶著其中一個）, name?: 行動列上的名字（沒寫用物品的名字）, do: [戰鬥效果…] }
// 次數：每個單位的 uses['bu:<物品>'] 記這一場用了幾次、uses['turn:bu:<物品>'] 記這一回合用了幾次（turn: 開頭的核心每回合清掉）；
//   戴著的飾品算他自己一個人的次數；背包的工具隊伍共用，這一場的次數是我方每個人加起來。
// 用法：戴著的飾品（身上飾品格）或背包裡有的工具（category tool，數量 ≥ 1）才有；只在現實的戰場；有角色的單位才有（召喚物沒有身上的東西）。

import type { BattleActionDef, BattleInput, BattlePick, BattleRun, BattleTarget, BattleUnit, BattleView, ItemEntry, Kernel } from '../../core'
import { BattleBlocked, countItem, distance, isRecord, otherSide, unitsOf } from '../../core'
import { gearOf } from './model'

/** 次數記在單位 uses 的鍵前綴。 */
const BU = 'bu:'
export const BATTLE_USE_TARGETS = ['self', 'ally', 'foe'] as const

interface BattleUse {
  ap: number
  target: (typeof BATTLE_USE_TARGETS)[number]
  range?: [number, number]
  per_battle?: number
  per_turn?: number
  needs?: { status: string[] }
  name?: string
  do: Array<Record<string, unknown>>
}

const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v)

/** 物品上的 battle_use（格式對的才回；格式錯誤在載入時就擋下了，這裡再保險一次）。 */
export function battleUseOf(e: ItemEntry | undefined): BattleUse | undefined {
  const raw = (e as (ItemEntry & { battle_use?: unknown }) | undefined)?.battle_use
  if (!isRecord(raw) || !isInt(raw.ap) || !Array.isArray(raw.do)) return undefined
  const target = raw.target === undefined ? 'foe' : raw.target
  if (!(BATTLE_USE_TARGETS as readonly unknown[]).includes(target)) return undefined
  return { ...(raw as unknown as BattleUse), target: target as BattleUse['target'] }
}

/** battle_use 的格式問題（物品的 ready 檢查用）。 */
export function battleUseProblems(k: Kernel, e: ItemEntry): string[] {
  const raw = (e as ItemEntry & { battle_use?: unknown }).battle_use
  if (raw === undefined) return []
  const at = 'battle_use'
  if (!isRecord(raw)) return [`${at} 要是 { ap, do, … }`]
  const out: string[] = []
  const known = ['ap', 'target', 'range', 'per_battle', 'per_turn', 'needs', 'name', 'do']
  for (const key of Object.keys(raw)) if (!known.includes(key)) out.push(`${at}.${key}：沒有這個欄位（可以寫：${known.join('、')}）`)
  if (e.category !== 'accessory' && e.category !== 'tool') out.push(`${at} 只有飾品（戴著）與工具（放在背包裡）能寫`)
  if (!isInt(raw.ap) || raw.ap < 0 || raw.ap > 3) out.push(`${at}.ap 要是 0～3 的整數`)
  if (raw.target !== undefined && !(BATTLE_USE_TARGETS as readonly unknown[]).includes(raw.target)) out.push(`${at}.target 只能是 ${BATTLE_USE_TARGETS.join('、')}`)
  const range = raw.range
  if (range !== undefined) {
    if (!(Array.isArray(range) && range.length === 2 && range.every(isInt) && (range[0] as number) >= 1 && (range[0] as number) <= (range[1] as number))) out.push(`${at}.range 要是 [近, 遠]：兩個整數，近至少 1、不超過遠`)
    if ((raw.target ?? 'foe') !== 'foe') out.push(`${at}.range 只有對一個敵人用的（target: foe）才能寫`)
  }
  for (const f of ['per_battle', 'per_turn'] as const) if (raw[f] !== undefined && !(isInt(raw[f]) && (raw[f] as number) >= 1 && (raw[f] as number) <= 99)) out.push(`${at}.${f} 要是 1～99 的整數`)
  if (raw.name !== undefined && !(typeof raw.name === 'string' && raw.name.trim())) out.push(`${at}.name 要是字串（不能是空的）`)
  if (raw.needs !== undefined) {
    const n = raw.needs
    if (!isRecord(n)) out.push(`${at}.needs 要是 { status: [狀態 id…] }`)
    else {
      for (const key of Object.keys(n)) if (key !== 'status') out.push(`${at}.needs.${key}：沒有這個條件（現在只有 status）`)
      if (!(Array.isArray(n.status) && n.status.length > 0 && n.status.every((x) => typeof x === 'string' && x.trim()))) out.push(`${at}.needs.status 要是狀態 id 的陣列（至少一個）`)
      if ((raw.target ?? 'foe') === 'self') out.push(`${at}.needs 只有對一個敵人或隊友用的才能寫`)
    }
  }
  if (!Array.isArray(raw.do) || !raw.do.length || !raw.do.every((x) => isRecord(x) && typeof x.op === 'string')) out.push(`${at}.do 要是 { op, ... } 的陣列（至少一筆）`)
  else out.push(...k.battle.effectProblems(raw.do as Array<Record<string, unknown>>).map((m) => `${at}.do：${m}`))
  return out
}

interface Source { id: string; entry: ItemEntry; use: BattleUse; worn: boolean }

/** 這個人現在有哪些戰鬥用得上的東西：身上戴著的飾品、背包裡有的工具（寫了 battle_use 的）。 */
function sourcesOf(view: Pick<BattleView, 'k' | 'state'>, u: BattleUnit): Source[] {
  if (!u.actor || !view.state.actors[u.actor]) return []
  const out: Source[] = []
  const seen = new Set<string>()
  const add = (id: string, worn: boolean): void => {
    if (seen.has(id)) return
    const entry = view.k.content.get<ItemEntry>('item', id)
    const use = battleUseOf(entry)
    if (!entry || !use) return
    seen.add(id)
    out.push({ id, entry, use, worn })
  }
  for (const id of Object.values(gearOf(view.state, u.actor).acc)) if (id) add(id, true)
  for (const e of view.k.content.list<ItemEntry>('item')) if (e.category === 'tool' && countItem(view.state.inventory, e.id) > 0) add(e.id, false)
  return out
}

const spentBattle = (view: Pick<BattleView, 'battle'>, u: BattleUnit, s: Source): number =>
  s.worn ? (u.uses[`${BU}${s.id}`] ?? 0) : Object.values(view.battle.units).reduce((n, x) => (x.side === u.side ? n + (x.uses[`${BU}${s.id}`] ?? 0) : n), 0)

/** 這一件現在不能用的原因（次數用完了）。 */
function spentBlock(view: Pick<BattleView, 'battle'>, u: BattleUnit, s: Source): string | null {
  const pb = s.use.per_battle
  if (pb !== undefined && spentBattle(view, u, s) >= pb) return `${s.entry.name}這一場已經用了 ${pb} 次。`
  const pt = s.use.per_turn
  if (pt !== undefined && (u.uses[`turn:${BU}${s.id}`] ?? 0) >= pt) return `${s.entry.name}這一回合已經用過了。`
  return null
}

/** 這一件用在這個目標上行不行（種類、距離、條件）；行是 null。 */
function targetBlock(view: Pick<BattleView, 'k'>, u: BattleUnit, s: Source, t: BattleUnit): string | null {
  const use = s.use
  if (use.target === 'self') return t.id === u.id ? null : `${s.entry.name}只能自己用。`
  if (use.target === 'ally') {
    if (t.side !== u.side) return `${s.entry.name}要用在我方的人身上。`
  } else {
    if (t.side === u.side) return `${s.entry.name}要用在一個敵人身上。`
    if (use.range) {
      const d = distance(u, t)
      const [near, far] = use.range
      if (d < near || d > far) return `${s.entry.name}只用得到距離 ${near === far ? near : `${near}～${far}`} 的敵人，這個人的距離是 ${d}。`
    }
  }
  const want = use.needs?.status ?? []
  if (want.length && !want.some((id) => t.statuses.some((x) => x.id === id))) {
    const names = want.map((id) => view.k.content.get<{ id: string; name?: string }>('battle_status', id)?.name ?? id)
    return `對方要帶著${names.map((n) => `「${n}」`).join('或')}才用得了。`
  }
  return null
}

const usable = (view: BattleView, u: BattleUnit): Source[] => sourcesOf(view, u).filter((s) => spentBlock(view, u, s) === null)

function chosen(view: BattleView, u: BattleUnit, input?: BattleInput): Source | undefined {
  const list = sourcesOf(view, u)
  const id = input?.pick?.item
  if (id !== undefined) return list.find((s) => s.id === id)
  return list.length === 1 ? list[0] : undefined
}

const gearUse: BattleActionDef = {
  id: 'gear_use', owner: 'gear', name: '用身上的東西', desc: '用戴著的飾品或背包裡的工具：項圈、戒指、掃描器這一類，不是消耗品，用的次數有限制。',
  group: 'supply', icon: 'item', order: 3.5, target: 'unit', modes: ['meat'],
  has: (view, u) => sourcesOf(view, u).length > 0,
  picks: (view, u): BattlePick[] => {
    const list = sourcesOf(view, u)
    if (!list.length) return []
    return [{
      key: 'item', label: '用哪一個', kind: 'choice', required: list.length > 1,
      options: list.map((s) => ({
        value: s.id, label: s.use.name ?? s.entry.name,
        blocks: spentBlock(view, u, s) ? [spentBlock(view, u, s)!] : [],
        for: unitsOf(view.battle, s.use.target === 'foe' ? otherSide(u.side) : u.side).filter((t) => targetBlock(view, u, s, t) === null).map((t): BattleTarget => ({ unit: t.id })),
        hint: { ap: s.use.ap, ...(s.use.per_battle !== undefined ? { left: Math.max(0, s.use.per_battle - spentBattle(view, u, s)) } : {}) },
      })),
    }]
  },
  cost: (view, u, input) => {
    const s = chosen(view, u, input)
    if (s) return { ap: s.use.ap }
    const list = sourcesOf(view, u)
    return { ap: list.length ? Math.min(...list.map((x) => x.use.ap)) : 1 }
  },
  costTags: (view, u, input) => {
    const s = chosen(view, u, input)
    return s ? ['gear_use', ...(s.entry.tags ?? []).map((t) => `item:${t}`)] : ['gear_use']
  },
  blocks: (view, u) => {
    const list = sourcesOf(view, u)
    if (!list.length) return ['身上沒有可以在戰鬥中用的飾品或工具。']
    return usable(view, u).length ? [] : [...new Set(list.map((s) => spentBlock(view, u, s)!).filter(Boolean))]
  },
  targets: (view, u) => {
    const list = usable(view, u)
    const out: Array<{ target: BattleTarget; blocks: string[] }> = []
    for (const t of [...unitsOf(view.battle, u.side), ...unitsOf(view.battle, otherSide(u.side))]) {
      const asks = list.map((s) => targetBlock(view, u, s, t))
      out.push({ target: { unit: t.id }, blocks: asks.some((w) => w === null) ? [] : [...new Set(asks as string[])] })
    }
    return out
  },
  run: (run: BattleRun, u, target, input) => {
    const list = sourcesOf(run, u)
    let id = input.pick?.item
    if (id === undefined) {
      const open = list.filter((s) => spentBlock(run, u, s) === null)
      if (open.length !== 1) throw new BattleBlocked(['要選用哪一個。'])
      id = open[0]!.id
    }
    const s = list.find((x) => x.id === id)
    if (!s) throw new BattleBlocked(['身上沒有這個東西。'])
    const used = spentBlock(run, u, s)
    if (used) throw new BattleBlocked([used])
    if (!target || !('unit' in target)) throw new BattleBlocked(['要選一個目標。'])
    const t = run.unit(target.unit)
    if (t.out || t.slot < 1) throw new BattleBlocked(['這個人已經不在場上了。'])
    const why = targetBlock(run, u, s, t)
    if (why) throw new BattleBlocked([why])
    run.say(`${u.name} 用${s.use.name ?? s.entry.name}${t.id !== u.id ? `，對${t.name}` : ''}。`, 'item', { unit: u.id, item: s.id, target }, u)
    u.uses[`${BU}${s.id}`] = (u.uses[`${BU}${s.id}`] ?? 0) + 1
    u.uses[`turn:${BU}${s.id}`] = (u.uses[`turn:${BU}${s.id}`] ?? 0) + 1
    run.effects(s.use.do, { user: u, target, source: { kind: 'item', id: s.id, name: s.entry.name }, pick: input.pick ?? {} })
  },
}

export function installBattleUse(k: Kernel): void {
  k.battle.action(gearUse)
}
