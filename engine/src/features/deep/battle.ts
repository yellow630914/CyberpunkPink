// L6 功能 deep 的戰鬥掛點（CYBERSPACE 8.6 節；dev/adr/0021 W67、W68、W70）。只認這一趟開的戰鬥（origin.ext.net.map 是這一趟的地圖）。
//
//   battle.start   在這一場的 origin.ext 記上：deep（這一趟、海域、海況、深度、是不是首領那一場、calm_at、sink_plus）、defeat_event（df_polluted_deep；內容裡沒有那件事件不記）、
//                  habit（海域的習慣標籤）；海況「夢雨」叫一隻浮游的殘夢進場（空格不夠就算了）
//   attack.after   我方單位這一場攻擊過了（uses['deep.attacked']）
//   ai_target_pct  沉溺 ≥ calm_at、這一場還沒攻擊過的我方單位：敵方挑目標的權重 −100（溫和；候選全部都被排除時核心當成沒有這個修正）
//   sink.before    海況「漲潮」：快感傷害給的沉溺每次多 +sink_plus（核心的倍率只能乘：(量 + N) ÷ 量）
//   onEnd          首領那一場打贏：保證擲沉積 2 次（沉積的次數見 sediment.ts）

import type { BattleRun, BattleState, GameState, Kernel, RollPart } from '../../core'
import { isRecord } from '../../core'
import { ATTACKED, DEFEAT_EVENT, DEFEAT_KIND, deepRules, effectsOf, gradeAt, readDeep, seaById } from './model'
import { rollSediment, sedimentChanges, sedimentLine } from './sediment'

/** 這一場戰鬥記著的這一趟的資料（battle.start 寫的）。 */
export interface BattleLink {
  run: string
  sea: string
  state: string
  depth: number
  boss: string
  sheet: string
  node: string
  guard: boolean
  last: boolean
  calm_at: number
  sink_plus: number
}

/** 讀一場戰鬥的 origin.ext.deep（不是這一趟開的是 null）。 */
export function linkOf(battle: Pick<BattleState, 'origin'>): BattleLink | null {
  const v = battle.origin.ext?.deep
  return isRecord(v) && typeof v.run === 'string' && typeof v.calm_at === 'number' ? (v as unknown as BattleLink) : null
}

function netFoe(state: GameState, map: string, sheet: string, node: string): { guard: boolean; last: boolean } {
  const net = state.maps.instances[map]?.ext?.net
  if (!isRecord(net) || !isRecord(net.graph) || !isRecord(net.foes)) return { guard: false, last: false }
  const sheets = Object.keys(net.graph)
  const foes = net.foes as Record<string, Record<string, { gate?: boolean }>>
  return { guard: foes[sheet]?.[node]?.gate === true, last: sheets[sheets.length - 1] === sheet }
}

/** 掛點 battle.start。 */
export function onBattleStart(k: Kernel, run: BattleRun): void {
  const b = run.battle
  const net = b.origin.ext?.net
  const d = readDeep(run.state).run
  if (!d?.map || !isRecord(net) || net.map !== d.map || typeof net.sheet !== 'string' || typeof net.node !== 'string') return
  const rules = deepRules(k)
  const fx = effectsOf(rules, d)
  const { guard, last } = netFoe(run.state, d.map, net.sheet, net.node)
  const ext = (b.origin.ext ??= {})
  const link: BattleLink = {
    run: d.id, sea: d.sea, state: d.state, depth: d.depth, boss: d.boss, sheet: net.sheet, node: net.node, guard, last, calm_at: rules.calm_at, sink_plus: fx.sink_plus ?? 0,
  }
  ext.deep = link
  if (k.content.hasKind(DEFEAT_KIND) && k.content.has(DEFEAT_KIND, DEFEAT_EVENT)) ext.defeat_event = DEFEAT_EVENT
  const habit = seaById(k, d.sea)?.habit
  if (habit) ext.habit = habit
  // 夢雨：每一場遭遇多一隻浮游的殘夢（空格不夠、查不到敵人就算了）
  if (fx.dream_rain === true && k.content.hasKind('enemy') && k.content.has('enemy', rules.dream_foe)) {
    run.callIn('foe', { from: 'enemy', id: rules.dream_foe, grade: Math.min(5, gradeAt(rules, d.depth) + (fx.grade_plus ?? 0)) })
  }
}

/** 掛點 attack.after：我方單位攻擊過了（這一場）。 */
export function onAttack(run: BattleRun, attacker: { side: string; uses: Record<string, number> }): void {
  if (attacker.side !== 'ally' || !linkOf(run.battle)) return
  attacker.uses[ATTACKED] = 1
}

/** 修正 ai_target_pct：沉溺到 calm_at、還沒攻擊過的我方單位不被敵人挑中。 */
export function calmMod(q: { kind: string; unit: { id: string; side: string; sink: number; actor?: string; uses: Record<string, number> }; other?: { side: string }; view: { battle: BattleState; state: GameState } }): RollPart[] {
  if (q.kind !== 'ai_target_pct' || !q.other || q.other.side !== 'foe' || q.unit.side !== 'ally') return []
  const link = linkOf(q.view.battle)
  if (!link || q.unit.uses[ATTACKED]) return []
  const a = q.unit.actor ? q.view.state.actors[q.unit.actor] : undefined
  if (!a || a.sink + q.unit.sink < link.calm_at) return []
  return [{ label: '深海對沉溺深的人溫和', value: -100, source: 'ai' }]
}

/** 掛點 sink.before：漲潮。 */
export function onSinkBefore(run: BattleRun, unit: { side: string }, amount: number, out: { mul(n: number): void }): void {
  const link = linkOf(run.battle)
  if (!link || link.sink_plus <= 0 || unit.side !== 'ally' || !(amount > 0)) return
  out.mul((amount + link.sink_plus) / amount)
}

/** 掛點 k.battle.onEnd：首領那一場打贏，保證沉積。 */
export function bossDrop(k: Kernel, state: GameState, battle: Pick<BattleState, 'origin'>, outcome: string): { changes: ReturnType<typeof sedimentChanges>; lines: string[] } | undefined {
  const link = linkOf(battle)
  const d = readDeep(state).run
  if (!link || !d || link.run !== d.id || outcome !== 'win' || !link.guard || !link.last) return undefined
  const got = rollSediment(k, state, { boss: true, cell: `boss/${link.sheet}/${link.node}` })
  return { changes: sedimentChanges(got.items), lines: [`首領倒下，沉下來一些東西。${sedimentLine(k, got)}`] }
}
