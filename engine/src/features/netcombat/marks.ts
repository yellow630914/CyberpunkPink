// L6 功能 netcombat：碎片的六個效果記號（M6-evergleam-foes；CYBERSPACE 8.7 節記號表；dev/adr/0021 第十一節、W79；數字在規則表 mark_rule，model.ts）。
//
// 記號寫在敵人的構裝上（constructs[].marks）；enemies 組單位時放進那一件武器的 ext.marks，這裡命中時讀它（兩個功能只約定這個鍵與值的格式；不 import enemies）。
// 只在內海、敵人用帶記號的構裝命中人的時候做事；多個記號都各自套。順序：attack.hit（傷害骰之前：挑、灌、疊先記下）→ 傷害 → attack.after（縛、挑、範、染）。
//
//   縛 bind   給目標戰鬥狀態 mark_bind（資料：mods.ap_regen −1、no_move: true、until: battle_end；規則表 battle_status 要有）。打倒（退出）綁他的那個敵人就全部鬆開；
//             或隊友花 1 行動點（行動 net.unbind）替相鄰的被綁的隊友解開。不是釘住，不影響拔線與戰鬥結果。
//   灌 pour   這一擊的感載 ×1.5：修正 load_dealt_pct 加 +50（加算在餘韻等加成上；沒有別的加成時就是 ×1.5）。
//   挑 tease  這一擊的傷害骰結果 −2、結算之後感載不到 1 就補到 1；目標得到狀態 mark_tease（資料：mods.hit −1、until: next_attack，到他下一次攻擊）。
//   疊 stack  這一擊把目標灌到過載時多疊一層餘韻（不超過他的承受層數）。聽 overload 掛點。
//   範 area   對方每個還站著的人各加 3 點感載（各自結算：敏感度、同步檔位的加成照各人的）。命中才做；打中的那個人在這之外另有他挨的那一擊。
//   染 taint  只在地圖實例的 ext.taint 是 true 的戰鬥（永晝園）：命中的人沉溺 +1，走 run.gainSink（吃 sink.before 的倍率與夾值）。
// 狀態的資料（mark_bind、mark_tease）由 M6-data-rules 放；沒有那個狀態時那一個記號不做事（功能的 warnings 會列出來）。

import type { BattleActionDef, BattleRun, BattleUnit, BattleView, Kernel, RollPart } from '../../core'
import { AREA_SPLASH_TAG, BattleBlocked, isRecord, statusRuleOf, unitTag, unitsOf } from '../../core'
import { MARK_RULE_KIND, OWNER, markRuleProblems, markRules } from './model'

/** 六個記號（和 enemies 的 MARKS 同一份名字；兩個功能只約定名字）。 */
export const MARK_IDS = ['bind', 'pour', 'tease', 'stack', 'area', 'taint'] as const
export type MarkId = (typeof MARK_IDS)[number]
/** 戰鬥狀態的 id（資料放在 battle_status）。 */
export const MARK_BIND = 'mark_bind'
export const MARK_TEASE = 'mark_tease'
/** 替隊友解開〔縛〕的行動。 */
export const NET_UNBIND = 'net.unbind'

/** 這一件武器帶的記號（武器的 ext.marks；壞的資料當成沒有）。 */
export function marksOf(w: { ext?: Record<string, unknown> } | undefined): MarkId[] {
  const m = w?.ext?.marks
  return Array.isArray(m) ? m.filter((x): x is MarkId => (MARK_IDS as readonly unknown[]).includes(x)) : []
}

/** 這個單位現在被〔縛〕著嗎。 */
export const isMarkBound = (u: { statuses: ReadonlyArray<{ id: string }> }): boolean => u.statuses.some((s) => s.id === MARK_BIND)

/** 這一場是不是在帶 taint 的地圖實例裡（開戰的人在 origin.ext.net.map 給地圖實例的 id；實例的 ext.taint 是 true）。 */
export function tainted(run: Pick<BattleRun, 'battle' | 'state'>): boolean {
  const link = run.battle.origin.ext?.net
  const id = isRecord(link) && typeof link.map === 'string' ? link.map : undefined
  return id !== undefined && run.state.maps.instances[id]?.ext?.taint === true
}

/** 這一擊正在算的東西：灌（修正要讀）與疊（過載掛點要讀）。照單位物件記，attack.after 一定清掉。 */
const pouring = new WeakSet<BattleUnit>()
const stacking = new WeakSet<BattleUnit>()

const mates = (view: Pick<BattleView, 'battle'>, u: { id: string; side: 'ally' | 'foe' }): BattleUnit[] => unitsOf(view.battle, u.side).filter((x) => x.id !== u.id)
const adjacent = (a: BattleUnit, b: BattleUnit): boolean => Math.abs(a.slot - b.slot) <= 1

const unbindAction: BattleActionDef = {
  id: NET_UNBIND, owner: OWNER, name: '解開束縛', group: 'tactic', icon: 'unbind', modes: ['net'], order: 21, target: 'ally',
  desc: '花 1 點行動點，替相鄰的一個被綁住（〔縛〕）的隊友解開束縛（行動點回復與換位恢復）。',
  cost: (view) => ({ ap: markRules(view.k).bind.unbind_ap }),
  has: (view, u) => mates(view, u).some(isMarkBound),
  targets: (view, u) => mates(view, u).map((t) => ({
    target: { unit: t.id },
    blocks: [...(isMarkBound(t) ? [] : [`${t.name}沒有被綁住。`]), ...(adjacent(u, t) ? [] : [`${t.name}不在相鄰的格子，要相鄰才解得開。`])],
  })),
  run(run, u, target) {
    const t = target && 'unit' in target ? run.battle.units[target.unit] : undefined
    if (!t || t.side !== u.side || t.id === u.id || t.out) throw new BattleBlocked(['沒有這個隊友。'])
    const why = [...(isMarkBound(t) ? [] : [`${t.name}沒有被綁住。`]), ...(adjacent(u, t) ? [] : [`${t.name}不在相鄰的格子，要相鄰才解得開。`])]
    if (why.length) throw new BattleBlocked(why)
    run.say(`${unitTag(u)} 替 ${unitTag(t)} 解開了束縛。`, 'status.end', { unit: u.id, target: t.id, unbind: true }, u)
    run.removeStatus(t, MARK_BIND, true)
  },
}

/** 多疊的餘韻（不超過承受層數）；和 enemies 的 overload_extra 同一個算法，兩邊各寫一份（功能之間不互相 import）。 */
function addLayers(run: BattleRun, unit: BattleUnit, by: BattleUnit, want: number): void {
  if (unit.out || run.isStandIn(unit)) return
  const layers = Math.min(unit.layersMax, unit.layers + want)
  const delta = layers - unit.layers
  if (delta <= 0) return
  unit.layers = layers
  run.say(`${unitTag(unit)} 餘韻再疊 ${delta} 層（共 ${unit.layers} 層）。`, 'overload', { target: unit.id, layers: delta, extra: true, by: by.id, mark: 'stack' }, by)
}

export function installMarks(k: Kernel): void {
  k.content.defineKind({ kind: MARK_RULE_KIND, owner: OWNER, overridable: true, validate: markRuleProblems })
  k.battle.action(unbindAction)

  // 這一擊開始：上一擊留下的記號清掉（正常 attack.after 都會清；被取消、攻擊的人倒下的沒有）
  k.battle.on('attack.before', OWNER, ({ attacker }) => {
    pouring.delete(attacker)
    stacking.delete(attacker)
  })

  // 命中確定、傷害還沒算：挑（傷害骰結果 −2）、灌（修正）、疊（過載掛點）先記下來
  k.battle.on('attack.hit', OWNER, ({ run, attacker, target, weapon, opts }) => {
    if (run.mode.layer !== 'net' || run.isStandIn(attacker) || run.isStandIn(target) || attacker.side === target.side) return
    const marks = marksOf(weapon)
    if (!marks.length) return
    const rules = markRules(run.k)
    if (marks.includes('pour')) pouring.add(attacker)
    if (marks.includes('stack')) stacking.add(attacker)
    if (marks.includes('tease') && rules.tease.load > 0) opts.damage = (opts.damage ?? 0) - rules.tease.load
  })

  // 灌：這一擊的感載 ×mult（修正 load_dealt_pct 加 (mult − 1) × 100 %）
  k.battle.modifier(OWNER, (q): RollPart[] => {
    if (q.kind !== 'load_dealt_pct' || !pouring.has(q.unit)) return []
    const pct = Math.round((markRules(q.view.k).pour.mult - 1) * 100)
    return pct ? [{ label: '灌注', value: pct, source: 'mark' }] : []
  })

  // 疊：這一擊把目標灌到過載，多疊 layers 層餘韻
  k.battle.on('overload', OWNER, ({ run, unit, by }) => {
    if (!by || !stacking.has(by) || by.side === unit.side || run.mode.layer !== 'net') return
    addLayers(run, unit, by, markRules(run.k).stack.layers)
  })

  // 傷害算完：縛、挑（最少 1 與分心）、範、染
  k.battle.on('attack.after', OWNER, ({ run, attacker, target, weapon, result, opts }) => {
    pouring.delete(attacker)
    stacking.delete(attacker)
    if (run.mode.layer !== 'net' || !result.hit || result.aborted || result.negated || result.redirected) return
    if (run.isStandIn(attacker) || run.isStandIn(target) || attacker.side === target.side) return
    const marks = marksOf(weapon)
    if (!marks.length) return
    const rules = markRules(run.k)
    const type = weapon.type
    // 範：對方每個還站著的人各一次（各自結算）。範的人先，免得被打倒的目標讓後面的人少吃一次
    // 0km-W3：範圍的一擊裡被波及的那一擊（AREA_SPLASH_TAG）不再範一次——一槍只算一次；縛、挑、染是每個挨打的人各一次，照舊
    if (marks.includes('area') && rules.area.load > 0 && !opts?.tags?.includes(AREA_SPLASH_TAG)) {
      for (const u of unitsOf(run.battle, target.side)) {
        if (u.out || run.isStandIn(u)) continue
        run.addLoad(u, rules.area.load, attacker, { label: '範圍' })
      }
    }
    if (target.out) return
    // 縛：行動點 −1、不能換位（狀態的資料），綁他的人退出或隊友解開才恢復
    if (marks.includes('bind') && statusRuleOf(run.k.content, MARK_BIND)) run.applyStatus(target, MARK_BIND, { by: attacker, until: 'battle_end' })
    // 挑：這一擊的感載最少 1；目標下一次命中 −1
    if (marks.includes('tease')) {
      const got = result.track === 'load' ? result.dealt : 0
      if (got < rules.tease.min && target.load) run.addLoad(target, rules.tease.min - got, attacker, { exact: true, label: '挑逗' })
      if (!target.out && statusRuleOf(run.k.content, MARK_TEASE)) run.applyStatus(target, MARK_TEASE, { by: attacker, until: 'next_attack' })
    }
    // 染：只在帶 taint 的地圖實例；走 gainSink（sink.before 的倍率與夾值照算）
    if (marks.includes('taint') && rules.taint.sink > 0 && tainted(run)) run.gainSink(target, rules.taint.sink, { type, by: attacker })
  })

  // 綁他的人退出戰鬥（倒下、被制伏、逃走……）：他綁的都鬆開
  k.battle.on('out', OWNER, ({ run, unit }) => {
    for (const holder of Object.values(run.battle.units)) {
      for (const s of [...holder.statuses]) if (s.id === MARK_BIND && s.by === unit.id) run.removeStatus(holder, MARK_BIND, !!holder.out)
    }
  })
}

/** 資料檢查的警告：敵人的構裝用了記號、但 battle_status 裡沒有對應的狀態（縛要 mark_bind、挑要 mark_tease）：那一個記號不會做事。 */
export function markWarnings(k: Pick<Kernel, 'content'>): string[] {
  if (!k.content.hasKind('enemy')) return []
  const need: Record<string, string> = { bind: MARK_BIND, tease: MARK_TEASE }
  const out: string[] = []
  for (const e of k.content.list<{ id: string; constructs?: unknown }>('enemy')) {
    if (!Array.isArray(e.constructs)) continue
    for (const c of e.constructs) {
      if (!isRecord(c) || !Array.isArray(c.marks)) continue
      for (const m of c.marks) {
        const status = typeof m === 'string' ? need[m] : undefined
        if (status && !statusRuleOf(k.content, status)) out.push(`敵人 ${e.id} 的構裝 ${String(c.id)} 帶了 ${String(m)} 記號，但 battle_status 裡沒有 ${status}：這個記號不會做事。`)
      }
    }
  }
  return [...new Set(out)]
}
