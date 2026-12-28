// 選哪一件戰敗事件、哪一個版本（ENEMIES 第 6 節；COMBAT_SYSTEM 8.3 節；AI_TASKS 3.14 節第 1 步）。純函式。
//
// 順序（第一個有的就用；用到被關掉的標籤時沿著 fallback 找，找不到就用通用的那一件）：
//   1. 主角有天使急救的資格（旗標 angel_member）而且有 angel 的事件；所在的區 mods.angel_bill 是 0（地下層：沒有急救）時不選（0kq-AN）
//   2. 那一場戰鬥的 origin.ext.defeat_event（副本自訂的）
//   3. 打贏的那一方裡個別敵人寫的（敵人資料的 defeat；字串或字串陣列，好幾個時照骰值挑一個）。
//      寫的是事件 id 或種類 id（M7-engine-followups-5 U11）：先當事件 id 找，找不到找那個種類的事件（勢力對得上的優先，再來沒寫勢力的，再來第一件）。
//      inherit（照同場的主人）自己不提供；none（不打敗人）和白蕾絲一樣不算贏的人；{ event, then } 選到 event 時記下 then；
//      全是斷線（disconnect）時不選事件（winnersOf 的 disconnect，flow 走斷線）
//   4. 贏的那一方的勢力的預設（機器贏了用它所屬的勢力，沒有就用場地的 origin.faction）
//   5. 通用的那一件（標 default: true）
// 同一層有好幾件符合時（0ma，使用者 2026-12-23）照骰值挑一件（among）：勢力層、種類層都是。種類層先看事件的 foes（指名哪些敵人贏了才優先）；
// 勢力層不在內海打輸時不挑標 net 的那幾件（只有內海才說得通）。篩選關掉的那幾件不進抽籤；一件都沒得抽時照舊走第一件的 fallback。
// 標 bridge 的（內容寫的是主角的橋；v0.1.7 校對）：主角沒有橋時每一層都不挑它。
// 內海那一場是被定位而結束的（battle.field.located 是 true；M3-defeat-net）：天使急救 → origin.ext.located_event → 贏的那一方勢力的預設
// （跳過個別敵人寫的 defeat，也不看 defeat_event）→ 通用的。
// 版本：照主角的性別與骰值（pickVersion）。

import type { BattleState, BattleUnit, RulesKernel } from '../../core'
import { districtMods, openVersions, pickVersion, resolveFiltered } from '../../core'
import type { Condition, GameState, VersionId } from '../../core'
import type { DefeatEventEntry, PickTier } from './model'
import { KIND, notFaction } from './model'

export interface PickOpts {
  /** 贏的那一方的勢力 */
  faction?: string
  /** 0～1 的骰值（導出來的：同一個狀態選到同一個版本） */
  roll: number
  /** 副本自訂的戰敗事件（origin.ext.defeat_event） */
  event?: string
  /** 打贏的那一方裡個別敵人寫的戰敗事件 */
  enemies?: string[]
  /** 主角有天使急救的資格；沒給就看旗標 angel_member */
  angel?: boolean
  /** 這一場是被定位而結束的：不看 event 與 enemies，改看 locatedEvent */
  located?: boolean
  /** 副本自訂的「被定位」事件（origin.ext.located_event） */
  locatedEvent?: string
  /** 打贏的那一方裡各敵人的 id（事件寫 foes 的，指名的敵人在裡面才優先） */
  winners?: string[]
  /** 這一場是內海的戰鬥（勢力層只有內海能挑標 net 的事件） */
  net?: boolean
}

export interface Picked {
  entry: DefeatEventEntry
  version: VersionId
  tier: PickTier
  /** tier 是 enemy 時：選到的是個別敵人寫的哪一個（事件或種類的 id；兩段的 then 照它找） */
  from?: string
}

/** 符合的有好幾件時挑哪一件的骰值：和「挑第幾個敵人」「抽哪個版本」錯開。沒有骰值拿第一件。 */
function among<T>(list: readonly T[], roll: number | undefined): T | undefined {
  if (list.length <= 1 || roll === undefined) return list[0]
  const r3 = (Math.min(Math.max(roll, 0), 0.999999) * 104729) % 1
  return list[Math.min(list.length - 1, Math.floor(r3 * list.length))]
}

export interface RefOpts {
  /** 0～1 的骰值；沒給就拿第一件（只問「找不找得到」時用） */
  roll?: number
  /** 打贏的敵人 id（事件的 foes） */
  winners?: readonly string[]
  /** 這一件現在能不能用（內容篩選）；有能用的就只在能用的裡挑 */
  usable?: (e: DefeatEventEntry) => boolean
}

/** 指名的敵人（事件的 foes）：有一個贏了就優先；沒有人指名贏家時，拿沒寫 foes 的（寫空陣列的只用 id 指名）。 */
function byFoes(list: DefeatEventEntry[], winners: readonly string[]): DefeatEventEntry[] {
  const named = list.filter((e) => e.foes?.some((id) => winners.includes(id)))
  if (named.length > 0) return named
  const general = list.filter((e) => e.foes === undefined)
  if (general.length > 0) return general
  const some = list.filter((e) => (e.foes?.length ?? 0) > 0)
  return some.length > 0 ? some : list
}

/**
 * 事件 id 或種類 id 找一件事件（M7-engine-followups-5 U11）：先當 id；再找那個種類的，勢力對得上的優先、再來沒寫勢力的、再來第一件（天使與通用的不算）。
 * 勢力對得上、沒寫勢力的那一批有好幾件時照 foes 與骰值挑一件（0ma）。
 */
export function resolveDefeatRef(k: Pick<RulesKernel, 'content'>, ref: string, faction?: string, o: RefOpts = {}): DefeatEventEntry | undefined {
  const byId = k.content.get<DefeatEventEntry>(KIND, ref)
  if (byId) return byId
  const kind = k.content.list<DefeatEventEntry>(KIND).filter((e) => e.kind === ref && e.angel !== true && e.default !== true)
  const matched = faction !== undefined ? kind.filter((e) => e.factions.includes(faction)) : []
  let pool = matched.length > 0 ? matched : kind.filter((e) => e.factions.length === 0)
  if (pool.length === 0) return kind[0]
  pool = byFoes(pool, o.winners ?? [])
  const open = o.usable ? pool.filter(o.usable) : pool
  return among(open.length > 0 ? open : pool, o.roll)
}

// 正式包由 pth_ripper 的結局寫 `story:angel_member`（任務線旗標都帶 story:；0iq 發現原本只讀不帶前綴的，正式遊戲永遠不成立）；不帶前綴的照舊認
export const hasAngel = (state: Pick<GameState, 'flags'>): boolean => !!(state.flags['story:angel_member'] || state.flags.angel_member)

/** 所在的區的天使急救帳單倍率（區的 mods 與進行中的區域狀態相乘；沒有是 1；0 是沒有急救）。 */
export const angelBillOf = (k: Pick<RulesKernel, 'content' | 'timeRules'>, state: Pick<GameState, 'rng' | 'districts' | 'time' | 'location'>): number => districtMods(k, state).angel_bill

/** 選事件要用的 kernel：問主角有沒有橋（條件 has_bridge）要 conditions 與 stats，沒給就當作有。 */
type ChooseKernel = Pick<RulesKernel, 'content' | 'timeRules'> & Partial<Pick<RulesKernel, 'conditions' | 'stats'>>
type ChooseState = Pick<GameState, 'rules' | 'flags' | 'actors' | 'pc' | 'rng' | 'districts' | 'time' | 'location'>

/** 主角確定沒有橋（has_bridge 沒有人註冊、或沒有主角時當作有）。 */
function noBridge(k: ChooseKernel, state: ChooseState): boolean {
  if (!state.pc || !k.conditions || !k.stats || !k.conditions.kinds().includes('has_bridge')) return false
  return !k.conditions.test({ kind: 'has_bridge' } as Condition, { state: state as GameState, actor: state.pc, stats: k.stats, timeRules: k.timeRules })
}

/** 選事件（還沒挑版本）。沒有任何可用的事件回傳 undefined。 */
export function chooseEntry(k: ChooseKernel, state: ChooseState, o: PickOpts): { entry: DefeatEventEntry; tier: PickTier; from?: string } | undefined {
  const bare = noBridge(k, state)
  const fits = (e: DefeatEventEntry): boolean => !(bare && e.bridge === true)
  const all = k.content.list<DefeatEventEntry>(KIND).filter(fits)
  const get = (id: string) => k.content.get<DefeatEventEntry>(KIND, id)
  const generic = all.find((e) => e.default === true)
  const usableSelf = (e: DefeatEventEntry) => fits(e) && resolveFiltered(state.rules, e, get)?.id === e.id
  const ref = (id: string) => {
    const e = resolveDefeatRef(k, id, o.faction, { roll: o.roll, winners: o.winners ?? [], usable: usableSelf })
    return e && fits(e) ? e : undefined
  }
  const found = (): { entry: DefeatEventEntry; tier: PickTier; from?: string } | undefined => {
    if ((o.angel ?? hasAngel(state)) && angelBillOf(k, state) > 0) {
      const e = all.find((x) => x.angel === true)
      if (e) return { entry: e, tier: 'angel' }
    }
    const custom = o.located ? o.locatedEvent : o.event
    if (custom !== undefined) {
      const e = ref(custom)
      if (e) return { entry: e, tier: 'origin' }
    }
    const own = o.located ? [] : [...new Set(o.enemies ?? [])].filter((id) => ref(id))
    if (own.length > 0) {
      // 第二顆骰值：和版本的骰值錯開，不然「挑第幾件」和「抽哪個版本」連在一起
      const r2 = (Math.min(Math.max(o.roll, 0), 0.999999) * 7919) % 1
      const from = own[Math.min(own.length - 1, Math.floor(r2 * own.length))]!
      return { entry: ref(from)!, tier: 'enemy', from }
    }
    if (o.faction !== undefined) {
      let pool = all.filter((x) => x.factions.includes(o.faction!) && x.angel !== true && x.default !== true)
      if (!o.net) {
        const dry = pool.filter((x) => x.net !== true)
        if (dry.length > 0) pool = dry
      }
      // 指名敵人的（foes）和種類那一層同一個規矩：指名的贏了才用（r54：沒有席次在場也抽到席次的家臣錄）
      pool = byFoes(pool, o.winners ?? [])
      const open = pool.filter(usableSelf)
      const e = among(open.length > 0 ? open : pool, o.roll)
      if (e) return { entry: e, tier: 'faction' }
    }
    return generic ? { entry: generic, tier: 'generic' } : undefined
  }
  const first = found()
  if (!first) return undefined
  const usable = resolveFiltered(state.rules, first.entry, get)
  if (usable) return { entry: usable, tier: first.tier, ...(first.from !== undefined ? { from: first.from } : {}) }
  const fallback = generic && resolveFiltered(state.rules, generic, get)
  return fallback ? { entry: fallback, tier: 'generic' } : undefined
}

export function pick(k: ChooseKernel, state: ChooseState, o: PickOpts): Picked | undefined {
  const c = chooseEntry(k, state, o)
  if (!c) return undefined
  // 只在開得了的版本裡抽：登場角色的性別全被內容篩選關掉的那一版不抽（M7-engine-A GA1，M7-DD3）；一版都開不了照寫了的全部（放寬，事件視窗那邊拿掉 gender）
  const all = Object.keys(c.entry.versions) as VersionId[]
  const open = openVersions(state.rules, c.entry).filter((v): v is VersionId => (all as string[]).includes(v))
  const available = open.length ? open : all
  const gender = state.pc ? state.actors[state.pc]?.gender : undefined
  return { entry: c.entry, tier: c.tier, version: pickVersion(gender, o.roll, { available }), ...(c.from !== undefined ? { from: c.from } : {}) }
}

// ---- 誰贏了 ----

const MACHINE_KINDS = ['machine', 'vehicle']

/** 贏的那一方不算數的單位：白蕾絲只叫人、不會打贏人（ENEMIES 第 9 節；dev/adr/0018 N17）。 */
const NOT_A_WINNER = 'lace:white'

/** 敵人的戰敗欄解開之後（M7-engine-followups-5 U11；格式由 enemies 的內容種類檢查，這裡只照形狀讀：兩個功能只共用資料的寫法）。 */
type Spec =
  | { kind: 'events'; events: string[]; then?: string }
  | { kind: 'inherit' } | { kind: 'none' }
  | { kind: 'disconnect'; sink?: number | [number, number]; deposit?: boolean }
const text = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0
function specOf(v: unknown): Spec | undefined {
  if (v === 'inherit' || v === 'none') return { kind: v }
  if (v === 'disconnect') return { kind: 'disconnect' }
  if (text(v)) return { kind: 'events', events: [v] }
  if (Array.isArray(v)) {
    const list = v.filter(text)
    return list.length ? { kind: 'events', events: list } : undefined
  }
  if (typeof v !== 'object' || v === null) return undefined
  const r = v as Record<string, unknown>
  if (r.disconnect === true) {
    const sink = typeof r.sink === 'number' ? r.sink : Array.isArray(r.sink) && r.sink.length === 2 && r.sink.every((x) => typeof x === 'number') ? [r.sink[0] as number, r.sink[1] as number] as [number, number] : undefined
    return { kind: 'disconnect', ...(sink !== undefined ? { sink } : {}), ...(r.deposit === true ? { deposit: true } : {}) }
  }
  const events = text(r.event) ? [r.event] : Array.isArray(r.event) ? r.event.filter(text) : []
  return events.length ? { kind: 'events', events, ...(text(r.then) ? { then: r.then } : {}) } : undefined
}

/** 戰敗欄裡寫的事件（或種類）的 id：只有寫事件的那幾種才有（入口的 foes 用）。 */
export function defeatRefsOf(v: unknown): string[] {
  const s = specOf(v)
  return s?.kind === 'events' ? [...s.events] : []
}

/** 斷線（M7-engine-followups-5 U11）：沉溺暴漲多少（整數或範圍）、扣不扣押金。 */
export interface DisconnectSpec {
  sink?: number | [number, number]
  deposit?: boolean
}

export interface Winners {
  /** 打贏的那一方裡個別敵人寫的戰敗事件（事件或種類的 id） */
  enemies: string[]
  /** 打贏的那一方裡各敵人的 id（事件的 foes）；沒有敵人資料的不寫 */
  foes?: string[]
  /** 兩段的戰敗：選到 enemies 裡的這一個時，接受之後再演 then（有才帶） */
  then?: Record<string, string>
  /** 贏的人寫的全是斷線（沒有事件）：有才帶 */
  disconnect?: DisconnectSpec
  /** 贏的那一方的勢力 */
  faction?: string
  /** 贏的全是非人形的機器 */
  machines: boolean
}

/** 場地的勢力（origin.faction）；none 與館方的標籤不是勢力，當作沒寫。 */
export const placeFaction = (k: Pick<RulesKernel, 'content'>, battle: Pick<BattleState, 'origin'>): string | undefined =>
  battle.origin.faction !== undefined && !notFaction(k, battle.origin.faction) ? battle.origin.faction : undefined

/**
 * 戰鬥打輸之後，贏的那一方（敵方還站著的人；沒有人站著就看所有敵方）：
 * - 個別敵人寫的戰敗事件（敵人資料的 defeat）；
 * - 帶 lace:white 標籤的單位不算贏的人（不列；只剩牠們站著時，只用場地的勢力）；
 * - 勢力：贏的全是非人形的機器（無人機、砲塔、機械獵犬這類不進成人場景的）用它所屬的勢力，沒有就用場地的 origin.faction；
 *   其餘用場地的 origin.faction（原本的做法），沒有再用站著的人裡第一個有勢力的。none 與館方的標籤不是勢力，當作沒寫。
 */
export function winnersOf(k: Pick<RulesKernel, 'content'>, battle: BattleState): Winners {
  const allFoes: BattleUnit[] = Object.values(battle.units).filter((u) => u.side === 'foe')
  const dataOf = (u: BattleUnit) => (u.enemy ? k.content.get('enemy', u.enemy) : undefined)
  const spec = (u: BattleUnit): Spec | undefined => specOf(dataOf(u)?.defeat)
  // 白蕾絲與寫 defeat: none 的不列：只剩牠們站著時沒有贏的人可以看，勢力用場地的
  const foes = allFoes.filter((u) => !u.tags.includes(NOT_A_WINNER) && spec(u)?.kind !== 'none')
  const standing = foes.filter((u) => !u.out)
  const onlyWhiteStands = standing.length === 0 && allFoes.some((u) => !u.out)
  const side = standing.length > 0 ? standing : onlyWhiteStands ? [] : foes
  const entries = side.map(dataOf).filter((e): e is NonNullable<typeof e> => !!e)
  const enemies: string[] = []
  const then: Record<string, string> = {}
  let dc: DisconnectSpec | undefined
  const collect = (units: BattleUnit[]) => {
    for (const u of units) {
      const s = spec(u)
      if (s?.kind === 'events') {
        enemies.push(...s.events)
        if (s.then !== undefined) for (const id of s.events) then[id] ??= s.then
      } else if (s?.kind === 'disconnect') dc ??= { ...(s.sink !== undefined ? { sink: s.sink } : {}), ...(s.deposit ? { deposit: true } : {}) }
    }
  }
  collect(side)
  // 照同場的主人：贏的人只寫了 inherit 時，看同場其他（倒下的也算）不是 inherit、none 的敵人寫的
  if (enemies.length === 0 && dc === undefined && side.some((u) => spec(u)?.kind === 'inherit')) collect(foes.filter((u) => spec(u)?.kind !== 'inherit'))
  const factionOf = (e: Record<string, unknown> | undefined) => (typeof e?.faction === 'string' && !notFaction(k, e.faction) ? e.faction : undefined)
  const machines = side.length > 0 && side.every((u) => {
    const e = u.enemy ? k.content.get('enemy', u.enemy) : undefined
    return !!e && MACHINE_KINDS.includes(String(e.kind)) && e.humanoid !== true
  })
  const place = placeFaction(k, battle)
  const faction = machines
    ? (factionOf(entries[0]) ?? place)
    : (place ?? entries.map(factionOf).find((f) => f !== undefined))
  const ids = [...new Set(side.map((u) => u.enemy).filter((id): id is string => typeof id === 'string'))]
  return {
    enemies, ...(ids.length > 0 ? { foes: ids } : {}), ...(faction !== undefined ? { faction } : {}), machines,
    ...(Object.keys(then).length > 0 ? { then } : {}), ...(enemies.length === 0 && dc !== undefined ? { disconnect: dc } : {}),
  }
}

export const originEventOf = (battle: BattleState): string | undefined => {
  const e = battle.origin.ext?.defeat_event
  return typeof e === 'string' && e ? e : undefined
}


/** 這一場是被定位而結束的（內海；battle.field.located 倒數到了是 true，倒數中是數字、還不算）。 */
export const locatedOf = (battle: BattleState): boolean => battle.field.located === true

/** 副本自訂的「被定位」事件（origin.ext.located_event）。 */
export const locatedEventOf = (battle: BattleState): string | undefined => {
  const e = battle.origin.ext?.located_event
  return typeof e === 'string' && e ? e : undefined
}
