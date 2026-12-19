// L6 功能 netcombat：工具構裝變成行動（CYBERSPACE 6.3 節的「工具構裝」那一列；ITEMS 11.4 節）。
// 每個裝著、不是被動的工具構裝是一個行動 net_tool:<構裝 id>（技能那一圈、modes: ['net']）：行動點與 RAM 照構裝寫的，
// 對誰用看構裝的 target，效果是構裝的 do（深檔以上接上 advanced.do、全檔再接上 ultimate.do；do 的 op 都是效果登錄表上的，這個功能不寫任何一件具體構裝的效果）。
// 被干擾停用（工具）或破損的那一件做不了。行動照內容載入之後有哪些工具構裝註冊（和快駭程式變成行動同一個做法），誰有看 unit.ext.deck.constructs。

import type { BattleActionDef, BattleInput, BattleRun, BattleTarget, BattleTargetOption, BattleUnit, BattleView, Kernel } from '../../core'
import { BATTLE_SLOTS, BattleBlocked, distance, otherSide, unitTag, unitsOf } from '../../core'
import { blocksAt, gearOk, gearShort, runBlock, sourceOf, subnetOk, vsOk } from './construct'
import type { ConstructInfo } from './model'
import { CONSTRUCT_KIND, MODES, OWNER, brokenOf, constructLabel, constructsOf, gearOf, isJammed } from './model'

// ally_self（自己或隊友）、ally_pinned（被釘住的隊友）、other（自己以外的任何單位）是 0km-FU3 的寫法：核心的目標種類還是 ally，可以選的人由 targets 列
const TARGET_KIND = { none: 'none', self: 'none', foe: 'foe', ally: 'ally', ally_self: 'ally', ally_pinned: 'ally', other: 'unit', unit: 'unit', foe_slot: 'foe_slot', ally_slot: 'ally_slot', overlay: 'overlay', node: 'node', mixed: 'mixed' } as const
type ToolTarget = keyof typeof TARGET_KIND

const kindOf = (e: ConstructInfo): ToolTarget => (e.target && e.target in TARGET_KIND ? (e.target as ToolTarget) : 'none')

const cells = (side: 'ally' | 'foe'): BattleTargetOption[] => Array.from({ length: BATTLE_SLOTS }, (_, i) => ({ target: { side, slot: i + 1 } as BattleTarget, blocks: [] as string[] }))
const people = (list: BattleUnit[]): BattleTargetOption[] => list.map((t) => ({ target: { unit: t.id } as BattleTarget, blocks: [] as string[] }))

/**
 * adjacent：目標要在相鄰的一格（0km-FU3）：同一邊是站位差 1，對面是距離（我的格＋他的格−1）不超過 2；自己不算相鄰（target 可以選自己的種類，自己不受這一條限制）。
 * 被釘住的人退出了戰鬥、沒有站位，不看這一條。
 */
export function isAdjacent(u: Pick<BattleUnit, 'side' | 'slot' | 'id'>, t: Pick<BattleUnit, 'side' | 'slot' | 'id'>): boolean {
  if (u.id === t.id || u.slot < 1 || t.slot < 1) return false
  return u.side === t.side ? Math.abs(u.slot - t.slot) === 1 : distance(u, t) <= 2
}

/** 這個工具構裝可以選的目標（行動的 target 種類決定；一格、一台、一個節點照場上現有的）。adjacent 時不相鄰的人照列，但灰掉寫原因。 */
function toolTargets(view: BattleView, u: BattleUnit, kind: ToolTarget, adjacent: boolean): BattleTargetOption[] {
  const b = view.battle
  const foe = otherSide(u.side)
  const near = (list: BattleUnit[]): BattleTargetOption[] =>
    list.map((t) => ({ target: { unit: t.id } as BattleTarget, blocks: adjacent && t.id !== u.id && !isAdjacent(u, t) ? [`${t.name}不在相鄰的一格。`] : [] }))
  switch (kind) {
    case 'foe': return near(unitsOf(b, foe))
    case 'ally': return near(unitsOf(b, u.side).filter((t) => t.id !== u.id))
    case 'ally_self': return near(unitsOf(b, u.side))
    // 被釘住的隊友：退出戰鬥、沒有站位（不看 adjacent）；拆釘鉗用
    case 'ally_pinned': return people(Object.values(b.units).filter((t) => t.side === u.side && t.out === 'pinned'))
    case 'other': return near([...unitsOf(b, u.side).filter((t) => t.id !== u.id), ...unitsOf(b, foe)])
    case 'unit': return near([...unitsOf(b, u.side), ...unitsOf(b, foe)])
    case 'foe_slot': return cells(foe)
    case 'ally_slot': return cells(u.side)
    case 'overlay': return b.overlays.filter((o) => !o.down && o.side !== u.side).map((o) => ({ target: { overlay: o.id } as BattleTarget, blocks: [] as string[] }))
    case 'node': return b.nodes.map((n) => ({ target: { node: n.id } as BattleTarget, blocks: [] as string[] }))
    case 'mixed': return [...near(unitsOf(b, foe)), ...near(unitsOf(b, u.side).filter((t) => t.id !== u.id)), ...cells(foe), ...cells(u.side)]
    default: return []
  }
}

/** 這個工具構裝現在用不了的原因，一條一個條件。 */
function toolBlocks(u: BattleUnit, e: ConstructInfo): string[] {
  return [
    ...(isJammed(u, 'tool') ? ['工具被干擾停用了，這個回合用不了工具構裝。'] : []),
    ...(brokenOf(u).includes(e.id) ? [`${constructLabel(e.name)}破損了，戰鬥結束前用不了。`] : []),
    ...(e.min_gear && !gearOk(u, e.min_gear) ? [`${constructLabel(e.name)}${gearShort(u, e.min_gear)}。`] : []),
  ]
}

/**
 * 這個構裝在這個人現在的檔位會跑的效果：do，深檔以上接 advanced.do、全檔再接 ultimate.do。
 * 一塊自己的 subnet、vs（對目標這個人）不合的整塊不算（效果自己多帶的 vs、subnet 在 runBlock 裡看）。
 */
export function toolEffects(e: ConstructInfo, u: BattleUnit, run?: Pick<BattleRun, 'battle'>, target?: BattleUnit): Array<Record<string, unknown>> {
  return blocksAt(e, gearOf(u))
    .filter((x) => (!run || subnetOk(run.battle, x.b.subnet)) && vsOk(x.b.vs, target))
    .flatMap((x) => x.b.do ?? [])
}

function toolAction(e: ConstructInfo, order: number): BattleActionDef {
  const kind = kindOf(e)
  const def: BattleActionDef = {
    id: `net_tool:${e.id}`, owner: OWNER, name: e.name, desc: e.desc ?? `${e.name}。`, group: 'skill', icon: 'tool', tags: ['net_tool'], modes: MODES,
    target: TARGET_KIND[kind], order,
    has: (view, u) => constructsOf(view.k, u).some((c) => c.id === e.id),
    cost: () => ({ ap: e.ap ?? 1, ...((e.ram ?? 0) > 0 ? { ram: e.ram! } : {}) }),
    blocks: (_v, u) => toolBlocks(u, e),
    run: (run, u, target: BattleTarget | null, input: BattleInput) => {
      const why = toolBlocks(u, e)
      if (why.length) throw new BattleBlocked(why)
      const t = kind === 'self' ? ({ unit: u.id } as BattleTarget) : target
      run.say(`${unitTag(u)} 使用${constructLabel(e.name)}。`, 'skill', { unit: u.id, construct: e.id }, u)
      const foe = t && 'unit' in t ? run.unit(t.unit) : undefined
      runBlock(run, toolEffects(e, u, run, foe), { user: u, target: t, source: sourceOf(e), pick: input.pick ?? {} }, foe ? { vs: foe } : {})
    },
  }
  if (kind !== 'none' && kind !== 'self') {
    def.targets = (view, u) => toolTargets(view, u, kind, e.adjacent === true)
  }
  return def
}

/** 內容載入之後：照內容註冊每一個工具構裝的行動（被動的不註冊：裝上就有效，它的 mods 是 features/deck 與這個功能的修正）。 */
export function registerToolActions(k: Kernel): void {
  if (!k.content.hasKind(CONSTRUCT_KIND)) return
  let i = 0
  for (const e of k.content.list<ConstructInfo>(CONSTRUCT_KIND)) {
    if (e.class !== 'tool' || e.passive === true) continue
    k.battle.action(toolAction(e, i++))
  }
}
