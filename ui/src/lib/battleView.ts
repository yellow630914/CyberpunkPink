import type { BattleActionOption, BattleOptions, BattleState, BattleUnit } from '@engine/src'
import type { BattleMode } from '@engine/src'
import type { BattleToken } from '@engine/src'
import { STATUS_KIND_NAMES, coverHpFor, cutUntil } from '@engine/src'
import type { MechView } from '@engine/src/features/mech'
import { cooldownOf } from '@engine/src/features/abilities'

/** 單位身上這個技能的冷卻：直接用引擎的 cooldownOf（M7-DD2、UIF-1 (a)），介面不自己讀 uses 的鍵 */
export { cooldownOf }

/**
 * 把戰鬥狀態整理成畫面要的模型（純函式，不寫規則，COMBAT_SYSTEM 第 10 節）。
 * 能不能做、為什麼不能、命中率、花幾點、誰先動，一律讀 battleOptions 與 state.battle；這裡只排版。
 */

export interface SlotPos { side: 'ally' | 'foe'; slot: number; row: number; col: number }

/** 八格在畫面上的位置（row、col 從 1 起算，給 CSS grid 用）。桌面一列八格；手機敵上我下，兩排的第 1 格都在左邊。 */
export function slotLayout(mode: 'desktop' | 'mobile'): SlotPos[] {
  const slots = [1, 2, 3, 4]
  if (mode === 'desktop') {
    return [
      ...[4, 3, 2, 1].map((slot, i): SlotPos => ({ side: 'ally', slot, row: 1, col: 1 + i })),
      ...slots.map((slot, i): SlotPos => ({ side: 'foe', slot, row: 1, col: 5 + i })),
    ]
  }
  return [
    ...slots.map((slot): SlotPos => ({ side: 'foe', slot, row: 1, col: slot })),
    ...slots.map((slot): SlotPos => ({ side: 'ally', slot, row: 2, col: slot })),
  ]
}

/** 單位身上的機體（機甲、內海的構裝體；引擎的 BattleUnit.hull）：條上的數字都是引擎的欄位，這裡只換成畫面的形狀。 */
export interface CellHull {
  name: string
  hp: { now: number; max: number }
  armor: number
  /** 回灌（引擎存 0～1，這裡轉成百分數顯示） */
  backlashPct: number
  /** 還剩幾個自己的回合；不倒數的是 undefined */
  turns?: number
  /** hp 是現實的機甲、load 是內海的構裝體（吃感載：條的顏色照感載） */
  track: 'hp' | 'load'
  stalled: boolean
  open: boolean
  /** 機體的武器；被打掉的標 off（畫面劃掉） */
  weapons: Array<{ id: string; name: string; off: boolean }>
}

/** 一個狀態的小牌子 */
export interface StatusChip {
  id: string
  name: string
  stacks: number
  /** 這一層還能發動幾次（狀態資料有 charges 才有；剩的次數＝charges − used） */
  charges: number | null
  /** 哪個來源的代幣（引擎的 BattleToken.source：status 是戰鬥狀態、buff 是技能的增益減益） */
  source: string
  /** 種類（引擎的 BattleToken.kind：control、debuff、buff、wound、mark）：牌子的顏色照它 */
  kind: string
  /** 算持續傷害（引擎推的 BattleToken.dot）：牌子上標記號 */
  dot: boolean
  /** 反轉過的 buff（引擎的 BattleToken.flipped；名字前面引擎已經加了「反」，kind 已經互換） */
  flipped: boolean
  /** 目標規則的旗標（引擎的 BattleToken.flags：guard 護衛、taunt 嘲諷、stealth 潛行）：牌子上畫圖示；沒有是空的 */
  flags: string[]
  /** 可以被反轉成什麼（引擎的 BattleToken.flipTo）；反轉不了是 null */
  flipTo: string | null
  /** 副標：感載持續傷害是哪一招（dose.label）；沒有是 null */
  sub: string | null
  /** 畫在牌子上的字：「流血 ×2」「反擊架式（剩 1 次）」 */
  text: string
  /** 滑過去的提示：現在幾層、還能發動幾次、狀態自己的說明 */
  title: string
}
/** 查狀態資料用（戰鬥狀態的規則）；沒給就只顯示層數 */
export type StatusRuleOf = (id: string) => { kind?: string; charges?: number; stacksMax?: number; desc?: string; flags?: string[] } | undefined

export interface CellUnit {
  id: string
  name: string
  side: 'ally' | 'foe'
  rank: string
  hp?: { now: number; max: number }
  load?: { now: number; max: number }
  layers: number
  layersMax: number
  ap: { now: number; max: number }
  weapon: string
  mag?: { now: number; max: number }
  /** RAM（沒有這個池的單位沒有；內海用分格畫） */
  ram?: { now: number; max: number }
  /** 狀態的名字（查得到內容就用名字，查不到用 id） */
  statuses: string[]
  /** 狀態的 id（和 statuses 同一個順序）：畫面挑標記用 */
  statusIds: string[]
  /**
   * 狀態的小牌子（M7-DD1、DD2）：名字、層數、還能發動幾次、滑過去的提示。和 statuses 同一個順序；
   * 層數讀引擎的 BattleStatus.stacks（沒寫是 1），次數是狀態資料的 charges 減已經用掉的 used。
   */
  statusChips: StatusChip[]
  /** 身上有帶潛行旗標的狀態（引擎的 BattleToken.flags）：畫面半透明；只讀旗標，不判斷誰指定得到 */
  stealth?: true
  out?: string
  control: 'player' | 'ai'
  hull?: CellHull
  /**
   * 對你藏起來的單位（引擎的 Game.battleShown，M7-ui-wire-3／EA）：hp、load、hull.hp 的 now 是 0～100 的比例（max 是 100），只畫條、不寫數字；
   * 重創、姿態、監視、buff、機體的護甲回灌與部位狀態都不畫；狀態只畫引擎留下的那幾筆（我方放的，0kw）。只讀引擎給的 hidden 與 statuses，這裡不判斷誰該藏。
   */
  hidden?: true
}
/** 退出戰鬥的方式（引擎的 BattleUnit.out）怎麼叫；沒列的一律「已經退出」 */
const OUT_NAMES: Record<string, string> = { down: '倒下', burnout: '倒下', subdued: '被制伏', pinned: '被釘住', jacked_out: '已拔線' }
/** 退出了、人還留在原地的幾種：格子上留一張變暗的卡片。逃走、拔線、被帶走、沒上場的人不在那裡，不畫 */
const STAY_OUT: readonly string[] = ['down', 'burnout', 'subdued', 'pinned']

/** 退出戰鬥的人（倒下、被釘住、拔線）：先攻條與留在格子上的卡片寫的字 */
export function outLabel(out: string | undefined): string | undefined {
  return out ? OUT_NAMES[out] ?? '已經退出' : undefined
}
/** 留在格子上的人的一行資料：名字、怎麼退出的、退出時的生命、感載、餘韻；blur 是生命不寫數字（痛覺編輯器） */
export function fallenText(u: CellUnit, blur = false): string {
  const at = (m: { now: number; max: number }): string => `${m.now}／${m.max}`
  return `${u.name}：${[outLabel(u.out), u.hp && !blur ? `生命 ${at(u.hp)}` : '', u.load ? `感載 ${at(u.load)}` : '', `餘韻 ${u.layers}／${u.layersMax}`].filter(Boolean).join('・')}`
}

/** 主砲充能標出來的格：誰充的、是不是已經能開火（下一個他的回合） */
export interface CellCharge { by: string; byName: string; bySide: 'ally' | 'foe'; ready: boolean }
export interface BattleCell {
  side: 'ally' | 'foe'
  slot: number
  cover: { level: 0 | 1 | 2; name: string; hp: number; max: number; soft?: string }
  unit: CellUnit | null
  /** 留在這一格的隊友（倒下、被制伏、被釘住；STAY_OUT）：不佔格，別人站得上來，這時和 unit 一起在。敵方倒下就空出來，不留 */
  fallen: CellUnit[]
  overlays: Array<{ id: string; name: string; kind: string; hp: { now: number; max: number }; hidden?: true }>
  /** 這一格被斷路（引擎的 battle.field 的 cut:<方>:<格>，field.ts 的 cutUntil）：until 是到第幾輪結束為止；沒被斷路沒有這個欄位。畫面那一份沒藏這個鍵，雙方放的都畫 */
  cut?: { until: number }
  /** 這一格被主砲標出來（引擎的 mechView.charge；開火之後引擎清掉，標記就消失） */
  charges: CellCharge[]
}
export interface BattleViewModel {
  round: number
  cells: BattleCell[]
  order: Array<{ id: string; name: string; side: 'ally' | 'foe'; now: boolean; out?: string; delayed?: true }>
  distances: Array<{ id: string; name: string; distance: number }>
  field: { dark: boolean }
  nodes: Array<{ id: string; name: string; taken: boolean; used: boolean }>
}

/** 單位身上的代幣（store 的 tokensOf：引擎 k.battle.tokensOf） */
export type TokensOf = (u: BattleUnit) => BattleToken[]

/** 查名字用（狀態的 id → 名字）；沒給就顯示 id。 */
export type NameOf = (kind: string, id: string) => string | undefined

/** 旗標的名字（牌子的提示用；字是這裡的標籤，旗標本身與規則是引擎的） */
export const FLAG_NAMES: Record<string, string> = { guard: '護衛', taunt: '嘲諷', stealth: '潛行' }

/** 一個狀態的小牌子（純整理：層數與用掉的次數都是引擎記的，這裡只排字） */
export function statusChip(s: BattleUnit['statuses'][number], name: string, rule?: ReturnType<StatusRuleOf>): StatusChip {
  const stacks = s.stacks ?? 1
  const charges = rule?.charges ? Math.max(0, rule.charges - (s.used ?? 0)) : null
  const text = `${name}${stacks >= 2 ? ` ×${stacks}` : ''}${charges !== null ? `（剩 ${charges} 次）` : ''}`
  const bits: string[] = []
  if (stacks >= 2 || (rule?.stacksMax ?? 1) > 1) bits.push(`現在 ${stacks} 層${rule?.stacksMax && rule.stacksMax > 1 ? `（最多 ${rule.stacksMax} 層）` : ''}`)
  if (charges !== null) bits.push(`這一層還能發動 ${charges} 次`)
  if (rule?.desc) bits.push(rule.desc)
  return { id: s.id, name, stacks, charges, source: 'status', kind: rule?.kind ?? '', dot: false, flipped: false, flags: [], flipTo: null, sub: s.dose?.label ?? null, text, title: bits.join('\n') }
}

/**
 * 單位身上的小牌子（UI-BATTLE-TOKEN-1）：照引擎的代幣登錄表 tokensOf（戰鬥狀態與技能 buff 一起，順序是引擎的）。
 * 名字、種類、層數、持續傷害、可反轉成什麼都是 BattleToken；戰鬥狀態另外查規則表補「剩幾次」與說明，buff 沒有。
 */
export function tokenChips(u: BattleUnit, tokens: readonly BattleToken[], ruleOf?: StatusRuleOf): StatusChip[] {
  return tokens.map((t): StatusChip => {
    const st = t.source === 'status' ? u.statuses.find((x) => x.id === t.id) : undefined
    const base = st ? statusChip(st, t.name, ruleOf?.(t.id)) : undefined
    const isFlipped = t.flipped === true
    const flags = t.flags ?? []
    const stacks = t.stacks
    const bits = base?.title ? base.title.split('\n') : stacks >= 2 ? [`現在 ${stacks} 層`] : []
    const kindName = STATUS_KIND_NAMES[t.kind as keyof typeof STATUS_KIND_NAMES]
    const head = [flags.map((f) => FLAG_NAMES[f] ?? f).join('・'), kindName ? `${kindName}${t.dot ? '・持續傷害' : ''}` : '', isFlipped ? '被反轉過' : ''].filter(Boolean).join('・')
    const tail = t.flipTo ? [`可被反轉成「${t.flipTo}」`] : []
    return {
      id: t.id, name: t.name, stacks, charges: base?.charges ?? null, source: t.source, kind: t.kind, dot: t.dot, flipped: isFlipped, flags: [...flags], flipTo: t.flipTo ?? null,
      sub: st?.dose?.label ?? null,
      text: `${t.name}${stacks >= 2 ? ` ×${stacks}` : ''}${base?.charges != null ? `（剩 ${base.charges} 次）` : ''}`,
      title: [head, ...bits, ...tail].filter(Boolean).join('\n'),
    }
  })
}

function cellUnit(u: BattleUnit, nameOf?: NameOf, ruleOf?: StatusRuleOf, tokensOf?: TokensOf): CellUnit {
  const w = u.weapons[u.wield]
  const hidden = (u as { hidden?: true }).hidden === true
  const out: CellUnit = {
    id: u.id, name: u.name, side: u.side, rank: u.rank, layers: u.layers, layersMax: u.layersMax,
    ap: { now: u.ap.now, max: u.ap.max }, weapon: w?.name ?? '', control: u.control,
    statuses: u.statuses.map((s) => nameOf?.('battle_status', s.id) ?? s.id),
    statusIds: u.statuses.map((s) => s.id),
    // 藏起來的單位只畫引擎留下的戰鬥狀態（Game.battleShown 已經篩成「我方放的」，0kw），不問代幣登錄表（buff 與功能的代幣不畫）；
    // 其餘走代幣登錄表（沒給 tokensOf 的舊呼叫只畫戰鬥狀態）
    statusChips: hidden || !tokensOf ? u.statuses.map((s) => statusChip(s, nameOf?.('battle_status', s.id) ?? s.id, ruleOf?.(s.id))) : tokenChips(u, tokensOf(u), ruleOf),
    ...(hidden ? { hidden: true as const } : {}),
  }
  if (out.statusChips.some((c) => c.flags.includes('stealth'))) out.stealth = true
  const ram = u.pools.ram
  if (ram) out.ram = { now: ram.now, max: ram.max }
  if (u.hp) out.hp = { now: u.hp.now, max: u.hp.max }
  if (u.load) out.load = { now: u.load.now, max: u.load.max }
  if (w?.mag) out.mag = { now: w.mag.now, max: w.mag.max }
  if (u.out) out.out = u.out
  const h = u.hull
  if (h) {
    const off = new Set(h.off ?? [])
    out.hull = {
      name: h.name, hp: { now: h.hp.now, max: h.hp.max }, armor: h.armor, backlashPct: Math.round(h.backlash * 100),
      ...(h.turns !== undefined ? { turns: h.turns } : {}), track: h.track === 'load' ? 'load' : 'hp',
      // 藏起來的機體只給名字與比例（護甲、回灌、倒數、停機、開艙、被打掉的武器都是狀態與數字，不畫）
      stalled: hidden ? false : !!h.stalled, open: hidden ? false : !!h.open,
      weapons: u.weapons.map((x) => ({ id: x.id, name: x.name, off: hidden ? false : off.has(x.id) })),
    }
  }
  return out
}

/**
 * mode 是這個戰場的規則（store 的 battleMode()：遮蔽的名字與上限的算式照這一局的內容，不用預設值）。
 * 距離讀射擊的每個目標帶的 hint.distance（引擎算），沒有射擊這個行動就不顯示。
 */
export function battleView(battle: BattleState, options: BattleOptions, mode: BattleMode, nameOf?: NameOf, mechOf?: (unit: string) => MechView | null, ruleOf?: StatusRuleOf, tokensOf?: TokensOf): BattleViewModel {
  const names = mode.coverNames
  const onField = (u: BattleUnit): boolean => !u.out && u.slot > 0
  const cells: BattleCell[] = slotLayout('desktop').map(({ side, slot }) => {
    const c = battle.cover[side][slot - 1]!
    const level = c.level
    const unit = Object.values(battle.units).find((u) => u.side === side && u.slot === slot && onField(u))
    const max = level === 0 ? 0 : (c.max?.[level - 1] ?? coverHpFor(mode.numbers, level, battle.grade))
    return {
      side, slot,
      cover: { level, name: names[level], hp: c.hp, max, ...(c.soft ? { soft: c.soft.kind } : {}) },
      unit: unit ? cellUnit(unit, nameOf, ruleOf, tokensOf) : null,
      fallen: side === 'foe' ? [] : Object.values(battle.units).filter((u) => u.side === side && u.slot === slot && STAY_OUT.includes(u.out ?? '')).map((u) => cellUnit(u, nameOf, ruleOf, tokensOf)),
      charges: [],
      ...(cutUntil(battle, side, slot) !== undefined ? { cut: { until: cutUntil(battle, side, slot)! } } : {}),
      overlays: battle.overlays.filter((o) => !o.down && o.side === side && o.slot === slot).map((o) => ({ id: o.id, name: o.name, kind: o.kind, hp: { now: o.hp.now, max: o.hp.max }, ...((o as { hidden?: true }).hidden ? { hidden: true as const } : {}) })),
    }
  })
  // 主砲的充能（引擎的 mechView.charge）：標在它要打的那兩格上，到開火之後引擎清掉
  if (mechOf) {
    for (const u of Object.values(battle.units)) {
      if (!u.hull || u.out) continue
      const ch = mechOf(u.id)?.charge
      if (!ch) continue
      for (const slot of ch.cells) cells.find((c) => c.side === ch.side && c.slot === slot)?.charges.push({ by: u.id, byName: u.name, bySide: u.side, ready: ch.ready })
    }
  }
  const order = battle.order.map((id) => {
    const u = battle.units[id]!
    // 延後中（M7-DD5 GDD5-5）：battle.delayed 裡 round 是這一輪的；下一輪才排到最後的這一輪照常，不標
    const delayed = (battle.delayed ?? []).some((d) => d.unit === id && d.round === battle.round)
    return { id, name: u.name, side: u.side, now: id === options.current, ...(u.out ? { out: u.out } : {}), ...(delayed ? { delayed: true as const } : {}) }
  })
  const distances: BattleViewModel['distances'] = []
  if (options.waiting === 'player') {
    // 現實是射擊、內海是攻擊（net_attack）：看有的那一個
    const shooter = options.actions.find((a) => a.id === 'shoot') ?? options.actions.find((a) => a.id === 'net_attack')
    for (const t of shooter?.targets ?? []) {
      const d = t.hint?.distance
      const u = 'unit' in t.target ? battle.units[t.target.unit] : undefined
      if (typeof d === 'number' && u) distances.push({ id: u.id, name: u.name, distance: d })
    }
  }
  return {
    round: battle.round, cells, order, distances,
    field: { dark: battle.field.dark === true },
    nodes: battle.nodes.map((n) => ({ id: n.id, name: n.name, taken: n.taken, used: n.used })),
  }
}

/** 技能按鈕上的冷卻倒數（引擎的 cooldownOf：left 是自己的回合還要再結束幾次；skip 是剛在這一回合用過）；不在冷卻是 null。灰掉的原因句在行動的 blocks 裡（引擎寫好的）。 */
export function cooldownTag(cd: { left: number; skip: boolean } | null): { text: string; title: string } | null {
  if (!cd) return null
  return { text: `冷卻 ${cd.left}`, title: `自己的回合還要再結束 ${cd.left} 次才能用${cd.skip ? '（這一回合的結束不算）' : ''}。` }
}

export type RingGroup = 'skill' | 'attack' | 'supply' | 'tactic' | 'system'

/** 把行動照引擎給的分圈分成五組，組內保持引擎給的順序。system 是圓環外面那一列；hold 的要長按。 */
export function ringOf(options: BattleOptions): Record<RingGroup, BattleActionOption[]> {
  const out: Record<RingGroup, BattleActionOption[]> = { skill: [], attack: [], supply: [], tactic: [], system: [] }
  for (const a of options.actions) out[a.group].push(a)
  return out
}

/** 數字鍵 1～9 對到哪個行動：內環（攻擊）、中環（補充與切換）、外環（戰術）照順序，最多九個。 */
export function RING_KEYS(options: BattleOptions): string[] {
  const r = ringOf(options)
  return [...r.attack, ...r.supply, ...r.tactic].slice(0, 9).map((a) => a.id)
}

/**
 * 灰掉的原因：行動自己的 blocks 一條一行；沒有的話，每個目標都選不了時把目標的原因（去掉重複的）一條一行；能做回傳 null。
 * 引擎給幾條就寫幾條，不自己湊字。
 */
export function disabledReason(a: Pick<BattleActionOption, 'ok' | 'blocks' | 'targets'>): string | null {
  if (a.ok) return null
  if (a.blocks.length > 0) return a.blocks.join('\n')
  const all = [...new Set(a.targets.flatMap((t) => t.blocks))]
  return all.length > 0 ? all.join('\n') : null
}
