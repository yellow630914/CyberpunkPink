// L6 功能 combat：制伏、脫離、投降。COMBAT_SYSTEM 1.3 節、第 7 節、8.5 節。
// 制伏灰掉時，每一個缺的條件各寫一句（PLAN 5.5 第一項）。

import type { BattleActionDef, BattleEffectCtx, BattleKernel, BattlePick, BattleRun, BattleUnit, BattleView, ItemEntry, Kernel, RollPart } from '../../core'
import { losingTurn, otherSide, unitTag, unitsOf } from '../../core'

const OWNER = 'combat'
const MODES = ['meat']

/** 束帶或鎖橋器：快取格裡數量大於 0、內容的 tags 包含 restraint。 */
function restraints(k: BattleKernel, u: BattleUnit): Array<{ slot: { item: string; qty: number }; entry: ItemEntry }> {
  const out = []
  for (const slot of u.quick) {
    if (slot.qty <= 0) continue
    const entry = k.content.get<ItemEntry>('item', slot.item)
    if (entry?.tags?.includes('restraint')) out.push({ slot, entry })
  }
  return out
}

const subdueDc = (view: BattleView, t: BattleUnit): number => {
  const d = view.n.subdueDc
  return d.base + t.grade * d.perGrade + (t.rank === 'elite' ? d.elite : t.rank === 'boss' ? d.boss : 0)
}

/** 制伏在 ENEMIES 4.3 節的行動分；站在制伏得到人的那一格，位置分也加這麼多（dev/adr/0014）。 */
const SUBDUE_SCORE = 4

/**
 * 這個人從 slot 那一格制伏不了 t 的原因，一條一個條件（COMBAT_SYSTEM 第 7 節）；空的就是制伏得了。
 * 畫面的灰掉原因（targets）與 AI 的位置分（aiSlotScore）共用。
 */
function subdueBlocks(slot: number, t: BattleUnit, waive: readonly SubdueWaive[] = []): string[] {
  const blocks: string[] = []
  if (!waive.includes('lose_turn') && !losingTurn(t)) blocks.push('對方沒有在過載、失去回合。')
  if (slot !== 1 || t.slot !== 1) blocks.push('要在近身：雙方都站在第 1 格。')
  if (t.rank !== 'minion' && t.layers < t.layersMax) blocks.push(`精英與首領要餘韻疊滿才制伏得了（現在 ${t.layers}／${t.layersMax} 層）。`)
  return blocks
}

const subdue: BattleActionDef = {
  id: 'subdue', owner: OWNER, name: '制伏', desc: '用束帶或鎖橋器綁住一個過載、失去回合的近身敵人，讓他退出戰鬥；要先過一次格鬥檢定。',
  group: 'tactic', icon: 'subdue', order: 4, target: 'foe', modes: MODES,
  cost: () => ({ ap: 2 }),
  blocks: (view, u) => (restraints(view.k, u).length ? [] : ['快取格裡沒有束帶或鎖橋器。']),
  targets: (view, u) => unitsOf(view.battle, otherSide(u.side)).map((t) => ({ target: { unit: t.id }, blocks: subdueBlocks(u.slot, t), hint: { dc: subdueDc(view, t) } })),
  // 用哪一種限制器（pick.restraint；0km-W12）：帶了兩種以上（束帶、鎖橋器）才列，不選就照老規矩（有束帶先用束帶）
  picks: (view, u): BattlePick[] => {
    const have = restraints(view.k, u)
    if (new Set(have.map((x) => x.slot.item)).size < 2) return []
    return [{
      key: 'restraint', label: '用哪一種限制器', kind: 'choice', required: false,
      options: [...new Set(have.map((x) => x.slot.item))].map((id) => {
        const e = have.find((x) => x.slot.item === id)!
        return { value: id, label: e.entry.name, blocks: [] as string[], hint: { qty: e.slot.qty, ...(subdueFx(e.entry).length ? { on_subdue: true } : {}) } }
      }),
    }]
  },
  run: (run, u, target, input) => {
    if (!target || !('unit' in target)) return
    const want = input.pick?.restraint
    trySubdue(run, u, run.unit(target.unit), [], typeof want === 'string' ? want : undefined)
  },
  // 要活的敵人（打法 capture）優先制伏（ENEMIES 4.1、4.3 節：分數 4，和別的行動一起平方加權抽）
  aiScore: (_v, u, t) => (t && u.ai?.mode === 'capture' ? SUBDUE_SCORE : null),
  // AI 挑的目標制伏不了、但場上有制伏得了的人：改對那個人動手（選第一個；第 1 格只會有一個人）
  aiTarget: (view, u, t) => {
    const ok = unitsOf(view.battle, otherSide(u.side)).filter((x) => subdueBlocks(u.slot, x).length === 0)
    const pick = t && ok.some((x) => x.id === t.id) ? t : ok[0]
    return pick ? { unit: pick.id } : t ? { unit: t.id } : null
  },
  // 站在那一格就制伏得到人：位置分加上制伏的分數，要抓人的敵人才不會先換位走開（核心的 AI 先算位置、再挑行動）
  aiSlotScore: (view, u, slot) => (u.ai?.mode === 'capture' && unitsOf(view.battle, otherSide(u.side)).some((t) => subdueBlocks(slot, t).length === 0) ? SUBDUE_SCORE : 0),
}

/**
 * 制伏的檢定與結果（行動 subdue 與效果 subdue 共用）：格鬥檢定過了，用掉一條束帶（鎖橋器不消耗），他退出戰鬥（subdued）。回傳過了沒。
 * 對他擲的（M7-skill-mech-a K10）：帶 other，修正的 when.other_*（牽著走：這一場過載過的敵人）讀得到他，他那一邊的抵抗與反應也算。extra 是這一下多的加值
 */
export function trySubdue(run: BattleRun, u: BattleUnit, t: BattleUnit, extra: RollPart[] = [], prefer?: string): boolean {
  const { ok } = run.save(u, 'body', 'brawl', subdueDc(run, t), '制伏', extra, ['subdue'], t)
  if (!ok) return false
  // 玩家選了哪一種就用那一種（prefer）；沒選：有束帶先用束帶；鎖橋器不消耗（內容的 consumable 寫 false）
  const have = restraints(run.k, u)
  const use = have.find((x) => x.slot.item === prefer) ?? have.find((x) => x.entry.consumable !== false) ?? have[0]
  if (use && use.entry.consumable !== false) {
    use.slot.qty -= 1
    if (use.slot.qty <= 0) u.quick = u.quick.filter((q) => q.qty > 0)
  }
  // 限制器自己的附帶效果（on_subdue；0km-W12 鎖橋器「關掉對方的橋」）：要在他退出之前做（退出的人給不上狀態）
  const fx = use ? subdueFx(use.entry) : []
  if (fx.length) run.effects(fx, { user: u, target: { unit: t.id }, source: { kind: 'item', id: use!.slot.item, name: use!.entry.name }, pick: {} })
  run.setOut(t, 'subdued', u)
  return true
}

/** 限制器的 on_subdue（物品的欄位；格式在 items.ts 的 checkItems 查）。 */
const subdueFx = (e: ItemEntry): Array<Record<string, unknown>> => {
  const v = (e as ItemEntry & { on_subdue?: unknown }).on_subdue
  return Array.isArray(v) ? v.filter((x): x is Record<string, unknown> => typeof x === 'object' && x !== null) : []
}

/**
 * 效果 subdue 的 waive 能放掉的條件（M7-tuning-core MA9；dev/adr/0061 第五節）：lose_turn 是「對方過載、失去回合」那一條
 * （牽著走「近身、這一場已經過載過的敵人」：過載的那一回合之外也制伏得了；「這一場過載過」由技能的 needs.overloaded 擋）。
 * 寫成清單，之後別的技能要放掉別的條件（例：近身）時加一個值。
 */
export const SUBDUE_WAIVES = ['lose_turn'] as const
export type SubdueWaive = (typeof SUBDUE_WAIVES)[number]

/**
 * 效果 subdue { bonus?, waive? }（M7-skill-mech-a K10，牽著走「制伏檢定 +4」；DATA 3.1 的範例）：做的人對落在的人做一次制伏，條件照行動（要有束帶或鎖橋器、
 * 對方過載失去回合、雙方都在第 1 格、精英與首領餘韻疊滿）；不符合的記一拍、不擲（last.ok 是 false）。bonus 是這一次檢定的加值（整數）。
 * waive（M7-tuning-core MA9）：放掉的條件（SUBDUE_WAIVES；lose_turn 是「對方過載、失去回合」）。束帶、近身、精英與首領的餘韻照舊。
 * 只在現實的戰場（內海的釘住是 netcombat 的 net.pin）
 */
function subdueEffect(ctx: BattleEffectCtx, e: Record<string, unknown>): void {
  const { run, user } = ctx
  const t = ctx.unit
  if (!t || t.out || run.isStandIn(t) || t.side === user.side || run.mode.layer !== 'meat') return
  const waive = Array.isArray(e.waive) ? e.waive.filter((w): w is SubdueWaive => (SUBDUE_WAIVES as readonly unknown[]).includes(w)) : []
  const why = [...(restraints(run.k, user).length ? [] : ['快取格裡沒有束帶或鎖橋器。']), ...subdueBlocks(user.slot, t, waive)]
  if (why.length) {
    run.say(`${user.name} 制伏不了 ${t.name}：${why.join('')}`, undefined, { unit: user.id, target: t.id, blocked: why }, user)
    ctx.last.ok = false
    return
  }
  const bonus = typeof e.bonus === 'number' ? e.bonus : 0
  ctx.last.ok = trySubdue(run, user, t, bonus ? [{ label: ctx.source.name, value: bonus, source: 'skill' }] : [])
}

/** 登記效果 subdue（M7-skill-mech-a）。 */
export function registerSubdueEffect(k: Kernel): void {
  k.battle.effect('subdue', OWNER, subdueEffect, {
    problems: (e) => {
      const p = Object.keys(e).filter((key) => !['op', 'who', 'if', 'bonus', 'waive'].includes(key)).map((key) => `${key}：不認得的欄位（可以寫：bonus、waive）`)
      if (e.bonus !== undefined && !(Number.isInteger(e.bonus) && (e.bonus as number) !== 0)) p.push('bonus：要是不是 0 的整數（這一次制伏檢定的加值）')
      if (e.waive !== undefined) {
        const w = e.waive
        if (!Array.isArray(w) || w.length === 0) p.push(`waive：要是放掉的條件的清單（可以寫：${SUBDUE_WAIVES.join('、')}）`)
        else {
          for (const x of w) if (!(SUBDUE_WAIVES as readonly unknown[]).includes(x)) p.push(`waive：「${String(x)}」不是放得掉的條件（可以寫：${SUBDUE_WAIVES.join('、')}；lose_turn 是「對方過載、失去回合」）`)
          if (new Set(w).size !== w.length) p.push('waive：同一個條件寫了兩次')
        }
      }
      return p
    },
  })
}

const flee: BattleActionDef = {
  id: 'flee', owner: OWNER, name: '脫離', desc: '全隊一起離開這場戰鬥，由隊上運動或隱匿最好的人擲檢定；失敗只是白花了行動點。',
  group: 'system', icon: 'flee', order: 1, target: 'none', hold: true, modes: MODES,
  cost: () => ({ ap: 2 }),
  blocks: (view) => (view.battle.origin.escapable ? [] : ['副本裡的戰鬥不能脫離，只能撤退。']),
  run: (run, u) => {
    const team = unitsOf(run.battle, u.side)
    const score = (x: BattleUnit) => Math.max(x.skills.athletics ?? 0, x.skills.stealth ?? 0)
    let best = team[0]
    for (const x of team) if (!best || score(x) > score(best)) best = x
    if (!best) return
    const useAthletics = (best.skills.athletics ?? 0) >= (best.skills.stealth ?? 0)
    const top = Math.max(0, ...unitsOf(run.battle, otherSide(u.side)).map((f) => f.grade))
    const dc = run.n.fleeDc.base + top * run.n.fleeDc.perGrade
    const { ok } = useAthletics ? run.save(best, 'body', 'athletics', dc, '脫離', [], ['flee']) : run.save(best, 'reflex', 'stealth', dc, '脫離', [], ['flee'])
    if (ok) {
      run.say(`${best.name} 帶著全隊脫離了戰鬥。`, 'flee', { unit: best.id }, best)
      run.finish('fled', '全隊脫離了這場戰鬥，敵人還在原地。')
    } else {
      run.say(`${best.name} 沒能甩開敵人，脫離失敗。`, 'flee.fail', { unit: best.id }, best)
    }
  },
}

const surrender: BattleActionDef = {
  id: 'surrender', owner: OWNER, name: '投降', desc: '放下武器認輸，戰鬥立刻結束，算戰敗；不花行動點，一定成功。',
  group: 'system', icon: 'surrender', order: 2, target: 'none', hold: true, modes: MODES,
  cost: () => ({ ap: 0 }),
  run: (run, u) => {
    run.say(`${unitTag(u)} 舉起手投降了。`, 'surrender', { unit: u.id }, u)
    run.finish('surrender', '投降：戰鬥結束，算戰敗。')
  },
}

export const TACTIC_ACTIONS: BattleActionDef[] = [subdue, flee, surrender]
