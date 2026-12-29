// L6 功能 hack：快駭程式變成行動。每一支裝在 deck.slots 裡的程式是一個行動（group: skill、modes: meat、標籤 hack 與 hack:<類>）。
// 兩個戰場都能用（現實 meat、內海 net；內海加追蹤度、現實被發現加敵對值在 trace.ts）。誰有：有 quickhack 標籤、而且 deck.slots 裡有它。跑幾級：主控的樹階對照與甲板的等級取低的，程式沒有那一級就用它有的最高一級。
// 花費：ram 與 ap（支援類 0 點行動點、每回合一次、不必檢定）。檢定與效果清單由 hack.check 與 do 做（run.effects）。

import type { BattleActionDef, BattleInput, BattleOverlay, BattlePick, ItemEntry, BattleTarget, BattleTargetOption, BattleUnit, BattleView, Kernel } from '../../core'
import { ALSO_PICK, BATTLE_SLOTS, BattleBlocked, adjacentSlot, areaPick, isRecord, otherSide, overlayAt, statusRuleOf, unitsOf, wielded } from '../../core'
import { CLASS_NAME, OWNER, ROMAN, canHack, cyberCount, deckOf, levelOfTier, runLevel, treeTier } from './deck'
import type { HackClass } from './deck'
import type { QuickhackEntry } from './kinds'
import type { MechOp } from './mech'
import { mechOpOf, mechPicks, mechPreflight, mechTargetBlocks, missingMechStatuses } from './mech'

/** 支援類每回合一次（用掉幾次記在單位的 uses，回合開始時核心清掉 turn: 開頭的鍵）。 */
const SUPPORT_USED = 'turn:hack.support'

/** 這支程式現在照哪一級跑：沒有那一級就用它有的最高一級；樹階或甲板不到它最低的一級是 null。 */
export function gradeFor(e: QuickhackEntry, level: number): number | null {
  const ok = e.grades.filter((g) => g <= level)
  return ok.length ? Math.max(...ok) : null
}

/** 這一級的樣子：欄位被 by_grade 蓋掉之後的 ram、ap、do、額外的檢定加值。 */
export function shapeAt(e: QuickhackEntry, grade: number): { ram: number; ap: number; do: Array<Record<string, unknown>>; bonus: number | string } {
  const o = e.by_grade?.[String(grade)]
  const ap = e.class === 'support' ? 0 : (o?.ap ?? e.ap ?? 1)
  return { ram: o?.ram ?? e.ram, ap, do: o?.do ?? e.do, bonus: o?.bonus ?? e.bonus ?? 0 }
}

/** 樹階或甲板不夠跑這支程式：每一條一句原因。 */
function levelBlocks(u: BattleUnit, e: QuickhackEntry): string[] {
  const min = Math.min(...e.grades)
  const deck = deckOf(u)
  if (!deck) return ['沒有甲板，跑不了快駭程式。']
  const tier = treeTier(u)
  if (levelOfTier(tier) < min) return [`${e.name}最低要跑 ${ROMAN[min]} 級，主控的樹階只到 ${tier} 階（跑得動 ${ROMAN[levelOfTier(tier)]} 級）。`]
  if (deck.grade < min) return [`${e.name}最低要跑 ${ROMAN[min]} 級，甲板只有 ${ROMAN[deck.grade]} 級。`]
  return []
}

const hasOp = (list: Array<Record<string, unknown>>, op: string): boolean => list.some((x) => x.op === op)
/** 效果清單裡有沒有寫 who: 'area'（打目標那一格加上相鄰的一格；範圍的 pick.also，0km-W6）。 */
const hasArea = (list: Array<Record<string, unknown>>): boolean => list.some((x) => x.who === 'area')
/** 範圍的一格（cells 2）：核心的 areaPick 只看武器的 area。 */
const AREA_TWO = { area: { cells: 2 } } as const

/** 這一支程式對目標的條件：類別預設的加上 needs 寫的（寫 false 是例外）。 */
function needsOf(e: QuickhackEntry): { bridged: boolean; cyber: boolean; marked: boolean; machine: boolean; explosive: boolean; smartgun: boolean; implantKinds: string[] } {
  const n = e.needs ?? {}
  const all = [e.do, ...Object.values(e.by_grade ?? {}).map((o) => o.do ?? [])].flat()
  return {
    bridged: n.bridged ?? e.class === 'neural',
    cyber: n.cyber ?? e.class === 'cyberware',
    marked: n.marked ?? e.class === 'control',
    machine: n.machine ?? false,
    explosive: n.explosive ?? hasOp(all, 'hack.detonate'),
    smartgun: n.smartgun ?? false,
    implantKinds: all.filter((x) => x.op === 'implant' && typeof x.kind === 'string').map((x) => x.kind as string),
  }
}

/** 算「有標記」的狀態：支援類「標記」放的（hack_mark、hack_mark_3；0km-W6）與網內管理行動、技能放的 marked。 */
export const MARK_STATUSES: readonly string[] = ['marked', 'hack_mark', 'hack_mark_3']
/** 武器特性：智慧武器（鎖槍打得到）、不能被駭（星旗的制式槍；0km-W6，設計圖 traits 與敵人武器 traits 都可以寫）。 */
export const SMART_TRAIT = 'smart'
export const UNHACKABLE_TRAIT = 'unhackable'

/** 目標手上的武器不是「智慧武器、而且能被駭」的原因（空的就是打得到）。 */
function smartgunBlocks(t: BattleUnit): string[] {
  const w = wielded(t)
  if (!w) return [`${t.name}手上沒有拿武器。`]
  if (w.traits.includes(UNHACKABLE_TRAIT)) return [`${t.name}手上的${w.name}不能被駭。`]
  if (!w.traits.includes(SMART_TRAIT)) return [`${t.name}手上的${w.name}不是智慧武器。`]
  return []
}

/** 一個敵人（或我方的人）不能被這支程式打的原因，一條一個條件。 */
function unitBlocks(view: BattleView, e: QuickhackEntry, t: BattleUnit): string[] {
  const n = needsOf(e)
  const out: string[] = []
  // 對付機甲的程式（M6-mech-counter）：目標要開著機甲、機體駭得了；鎖槍另要有器靈與可以鎖的武器
  const mech = mechOpOf(e)
  if (mech) return mechTargetBlocks(mech, t)
  // 機器（無人機、砲塔、機器的單位）只吃裝置與控制類
  if (t.tags.includes('machine') && e.class !== 'device' && e.class !== 'control') out.push(`${t.name}是機器，只吃裝置與控制類的快駭。`)
  if (n.machine && !t.tags.includes('machine')) out.push(`${e.name}只打得到機器，${t.name}不是機器。`)
  if (n.bridged && !t.load) out.push(`${t.name}沒有橋，神經類的快駭對他無效。`)
  // 橋被關掉（鎖橋器；0km-W12）：狀態帶 bridge_off 標籤的人，要走橋的快駭（神經類、耳語）都打不到
  if (n.bridged && t.statuses.some((s) => statusRuleOf(view.k.content, s.id)?.tags?.includes('bridge_off'))) out.push('他的橋被關掉了。')
  if (n.cyber && cyberCount(t) < 1) out.push(`${t.name}身上沒有義體可以打。`)
  if (n.cyber) {
    for (const kind of n.implantKinds) if (cyberCount(t) > 0 && !(t.implants ?? []).some((i) => i.kind === kind)) out.push(`${t.name}身上沒有${kind}類的義體。`)
  }
  if (n.smartgun) out.push(...smartgunBlocks(t))
  if (n.marked && !t.statuses.some((s) => MARK_STATUSES.includes(s.id))) out.push(`${t.name}身上還沒有標記：${CLASS_NAME[e.class as HackClass]}類的快駭要先標記他。`)
  if (n.explosive && !t.quick.some((q) => q.qty > 0 && isExplosive(view, q.item))) out.push(`${t.name}的快取格裡沒有爆裂物可以引爆。`)
  return out
}

/** 快取格裡的這件道具是不是爆裂物（內容的 tags 有 explosive）。 */
export const isExplosive = (view: Pick<BattleView, 'k'>, item: string): boolean => !!view.k.content.get<ItemEntry>('item', item)?.tags?.includes('explosive')

function overlayBlocks(view: BattleView, u: BattleUnit, e: QuickhackEntry, o: BattleOverlay): string[] {
  const out: string[] = []
  // 無人機與砲塔是機器：只吃裝置與控制類
  if (e.class !== 'device' && e.class !== 'control') out.push(`${o.name}是機器，只吃裝置與控制類的快駭。`)
  // 接管（不是改寫）要把它掛到我方同一格：那一格不能已經掛著別台
  const all = [e.do, ...Object.values(e.by_grade ?? {}).map((x) => x.do ?? [])].flat()
  if (all.some((x) => x.op === 'hack.takeover' && x.mode !== 'rewrite') && overlayAt(view.battle, u.side, o.slot)) out.push(`我方第 ${o.slot} 格已經掛著一台了，接管來的${o.name}沒有地方放。`)
  return out
}

const TARGET_KIND = { foe: 'foe', ally: 'ally', self: 'none', foe_overlay: 'overlay', node: 'node' } as const

function targetsOf(view: BattleView, u: BattleUnit, e: QuickhackEntry): BattleTargetOption[] {
  const b = view.battle
  switch (e.target) {
    case 'foe': return unitsOf(b, otherSide(u.side)).map((t) => ({ target: { unit: t.id }, blocks: unitBlocks(view, e, t) }))
    case 'ally': return unitsOf(b, u.side).filter((t) => t.id !== u.id).map((t) => ({ target: { unit: t.id }, blocks: [] }))
    case 'foe_overlay': return b.overlays.filter((o) => !o.down && o.side !== u.side).map((o) => ({ target: { overlay: o.id }, blocks: overlayBlocks(view, u, e, o) }))
    case 'node': {
      const takes = [e.do, ...Object.values(e.by_grade ?? {}).map((x) => x.do ?? [])].flat().some((x) => x.op === 'hack.node')
      return b.nodes.map((n) => ({ target: { node: n.id }, blocks: takes && n.taken ? [`${n.name}已經拿下了。`] : [] }))
    }
    default: return []
  }
}

/** 一支程式的行動。 */
function programAction(e: QuickhackEntry, order: number): BattleActionDef {
  const id = `hack.${e.id}`
  const mechOp = mechOpOf(e)
  const shownGrade = (u: BattleUnit): number => gradeFor(e, runLevel(u)) ?? Math.min(...e.grades)
  const def: BattleActionDef = {
    id, owner: OWNER, name: e.name, desc: e.desc, group: 'skill', icon: 'hack', modes: mechOp ? ['meat'] : ['meat', 'net'], tags: ['hack', `hack:${e.class}`],
    target: TARGET_KIND[e.target], order,
    has: (_v, u) => canHack(u) && deckOf(u)!.slots.includes(e.id),
    cost: (_v, u) => {
      const s = shapeAt(e, shownGrade(u))
      return { ap: s.ap, ...(s.ram > 0 ? { ram: s.ram } : {}) }
    },
    blocks: (_v, u) => [...levelBlocks(u, e), ...(e.class === 'support' && (u.uses[SUPPORT_USED] ?? 0) >= 1 ? ['支援類的快駭每回合只能用一次。'] : [])],
    run: (run, u, target, input) => runProgram(run, u, e, target, input),
  }
  if (e.target !== 'self') def.targets = (v, u) => targetsOf(v, u, e)
  // 對付機甲的程式要玩家選模式或武器（picks 宣告；選項用 for 對到目標）
  if (mechOp) def.picks = (v, u) => mechPicks(mechOp, v, u)
  // AI（敵方的潛網者、玩家開自動戰鬥時）：要選的東西挑第一個對這個目標成立的；不給的話這一步會被 preflightMech 擋下（v0.1.9 H2）
  if (mechOp && e.target === 'foe') {
    def.aiPick = (v, u, t) => {
      const p = t ? mechPicks(mechOp, v, u)[0] : undefined
      const o = p?.options.find((x) => !x.blocks.length && (!x.for || x.for.some((y) => 'unit' in y && y.unit === t!.id)))
      return p && o ? { [p.key]: o.value } : null
    }
  }
  // 敵方的潛網者：2.4 ＋ 目標的義體數 × 0.3（ENEMIES 4.3 節）。只有對一個敵人用的程式列
  if (e.target === 'foe') def.aiScore = (_v, _u, t) => (t ? 2.4 + cyberCount(t) * 0.3 : null)
  // 範圍的程式（現形 IV：who: 'area'；0km-W6）：現在跑的這一級用到範圍才列「波及哪一格」（pick.also；目標在邊上不用選、在中間要選）
  const everyDo = [e.do, ...Object.values(e.by_grade ?? {}).map((o) => o.do ?? [])].flat()
  if (!mechOp && hasArea(everyDo) && (e.target === 'foe' || e.target === 'ally' || e.target === 'foe_overlay')) {
    const sideOf = (u: BattleUnit) => (e.target === 'ally' ? u.side : otherSide(u.side))
    const areaNow = (u: BattleUnit): boolean => hasArea(shapeAt(e, shownGrade(u)).do)
    def.picks = (v, u): BattlePick[] => {
      const p = areaNow(u) ? areaPick(v, u, AREA_TWO, sideOf(u)) : null
      return p ? [p] : []
    }
    // AI：目標在中間時自己挑相鄰兩格裡站著比較多人的那一格（和重武器同一個做法）；在邊上不用給
    if (e.target === 'foe') {
      def.aiPick = (v, u, t) => {
        if (!t || t.slot < 1 || !areaNow(u) || t.slot === 1 || t.slot === BATTLE_SLOTS) return null
        const crowd = (slot: number): number => (unitsOf(v.battle, t.side).some((x) => x.slot === slot && !x.out) ? 1 : 0)
        return { [ALSO_PICK]: crowd(t.slot + 1) > crowd(t.slot - 1) ? t.slot + 1 : t.slot - 1 }
      }
    }
  }
  return def
}

function runProgram(run: Parameters<BattleActionDef['run']>[0], u: BattleUnit, e: QuickhackEntry, target: BattleTarget | null, input: BattleInput): void {
  const level = runLevel(u)
  const grade = gradeFor(e, level)
  if (grade === null) throw new BattleBlocked(levelBlocks(u, e))
  const s = shapeAt(e, grade)
  // 對付機甲的程式：目標與選的東西不成立就在花費之前擋下（行動點與 RAM 已經扣了的話，回合的交易整筆退回）
  const mech = mechOpOf(e)
  if (mech) preflightMech(run, mech, target, input.pick ?? {})
  // 這一次的檢定結果從頭記（trace.ts 在行動做完時看）
  if (isRecord(u.ext.hack)) delete u.ext.hack.checks
  if (e.class === 'support') u.uses[SUPPORT_USED] = (u.uses[SUPPORT_USED] ?? 0) + 1
  run.say(`${u.name} 跑${e.name}（${ROMAN[grade]}級）。`, 'skill', { unit: u.id, hack: e.id, grade, class: e.class }, u)
  const t = e.target === 'self' ? ({ unit: u.id } as BattleTarget) : target
  // 這一級有範圍的效果（who: 'area'）：沒選相鄰的一格時，目標在邊上自動用唯一的那一格，在中間要選（不合格丟 BattleBlocked，行動的交易整筆退回）
  let pick = input.pick ?? {}
  if (hasArea(s.do) && t) {
    const slot = 'unit' in t ? run.battle.units[t.unit]?.slot : 'overlay' in t ? run.battle.overlays.find((x) => x.id === t.overlay)?.slot : 'slot' in t ? t.slot : undefined
    if (slot !== undefined && slot >= 1) pick = { ...pick, [ALSO_PICK]: adjacentSlot(pick[ALSO_PICK], slot) }
  }
  // 對敵人（或敵方的東西、控制節點）的程式先檢定：沒過就沒有效果（RAM 照扣）；支援類與對自己、隊友用的不必檢定
  const roll = e.class !== 'support' && (e.target === 'foe' || e.target === 'foe_overlay' || e.target === 'node')
  // 檢定的格式（等級、額外加值、對機甲的防火牆）；資料的 do 已經自己寫了 hack.check 的（ITEMS 11.9 的效果碼），就補在它身上、不再多擲一次（0km-W6）
  const checkOf = (more: Record<string, unknown> = {}): Record<string, unknown> => ({ op: 'hack.check', class: e.class, ...more, grade: more.grade ?? grade, ...(s.bonus && more.bonus === undefined ? { bonus: s.bonus } : {}), ...(e.mech_firewall !== undefined && more.mech_dc === undefined ? { mech_dc: e.mech_firewall } : {}), stop: more.stop ?? true })
  const written = hasOp(s.do, 'hack.check')
  const list: Array<Record<string, unknown>> = written
    ? s.do.map((x) => (x.op === 'hack.check' ? checkOf(x) : x))
    : [...(roll ? [checkOf()] : []), ...s.do]
  const tier = treeTier(u)
  run.effects(list, { user: u, target: t, source: { kind: 'hack', id: e.id, name: e.name }, pick, n: { tier }, last: {} })
}

/** 對付機甲的程式：對象與選的東西不成立丟 BattleBlocked。 */
function preflightMech(run: Parameters<BattleActionDef['run']>[0], op: MechOp, target: BattleTarget | null, pick: Record<string, unknown>): void {
  const t = target && 'unit' in target ? run.battle.units[target.unit] : undefined
  if (!t) throw new BattleBlocked(['要選一個開著機甲的敵人。'])
  const why = mechPreflight(op, t, pick)
  if (why.length) throw new BattleBlocked(why)
}

/**
 * 有主控、有甲板，可是構裝槽裡沒有裝任何快駭程式的我方：現實戰鬥只會看到一個灰掉的「快駭」，原因寫清楚（0ku-1：
 * 學了主控、戰鬥選單卻什麼都沒有，玩家不知道是缺程式）。裝了程式之後各支程式自己的行動出現，這一個就不再列。
 */
const noProgram: BattleActionDef = {
  id: 'hack.none', owner: OWNER, name: '快駭', desc: '對視線內的目標丟一支快駭程式：程式要先裝進甲板的構裝槽。', group: 'skill', icon: 'hack', modes: ['meat'], tags: ['hack'],
  target: 'none', order: 999,
  has: (view, u) => u.side === 'ally' && canHack(u) && !deckOf(u)!.slots.some((id) => view.k.content.has('quickhack', id)),
  cost: () => ({ ap: 1 }),
  blocks: () => ['甲板的構裝槽裡沒有裝快駭程式：有了「主控」還要有快駭程式，裝進構裝槽（背包的甲板）才能用。'],
  run: () => { throw new BattleBlocked(['甲板的構裝槽裡沒有裝快駭程式。']) },
}

/** 內容載入之後：照內容註冊每一支程式的行動。用到對付機甲的效果的程式，規則表（battle_status）要有它放的狀態。 */
export function registerActions(k: Kernel): void {
  k.content.list<QuickhackEntry>('quickhack').forEach((e, i) => {
    const mech = mechOpOf(e)
    if (mech) {
      const missing = missingMechStatuses(mech, (id) => k.content.has('battle_status', id))
      if (missing.length) throw new Error(`快駭「${e.id}」要用狀態 ${missing.join('、')}，規則表（battle_status）還沒有：先補上`)
    }
    k.battle.action(programAction(e, i))
  })
  k.battle.action(noProgram)
}

