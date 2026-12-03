// L6 功能 evergleam 的戰鬥掛點（CYBERSPACE 8.9 節「園區」；dev/adr/0021 W70、W72、W75、W76）。只認這一趟開的戰鬥（origin.ext.net.map 是這一趟的地圖）。
//
//   battle.start   在這一場的 origin.ext 記上：evergleam（這一趟、第幾層、園區、是不是守閘門那一場、層主、calm_at、給與取的數字）、defeat_event（df_polluted_evergleam_plain；
//                  內容裡沒有那件事件不記）；歡迎回來廳：全隊感載 −5；層主那一隻升 rank: boss；湯屋：被照亮的人在 round.start 擲
//   round.start    湯屋：每輪照固定亂數照亮一個人（單位的 uses['evergleam.spot']），其他人清掉
//   attack.after   我方單位這一場攻擊過了（uses['evergleam.attacked']）
//   modifier       hit（被照亮的人 +spotlight）、load_taken_pct（被照亮的人 +spotlight%）、ai_target_pct（沉溺 ≥ calm_at、還沒攻擊過的我方單位 −100：溫和）
//   onEnd          歡迎回來廳：每個還在場上與倒下的人沉溺 +battle_sink；打贏：碎片的沉積（原點擲兩次）、守閘門那一場（層主與接待員）保證沉積 2 次；歡迎回來廳的沉積記成帳；
//                  打輸或投降：記下倒下的人（核心已經替他們加過倒下的沉溺，戰敗被接受時不再重複）
// 戰鬥裡寫不了遊戲狀態：生命回復（歡迎回來廳每場 +10%）在發起這一場的那份報告上做（trip.ts 的 beforeReport），不在這裡。

import type { BattleRun, BattleState, Change, GameState, Kernel, RollPart } from '../../core'
import { deriveRng, isRecord, sinkUpChanges } from '../../core'
import type { EvRun, Zone } from './model'
import { ATTACKED, DEFEAT_KIND, ENEMY_KIND, ORIGIN, SPOT, evRules, evergleamChange, readEvergleam, zoneAtLayer, zoneOf } from './model'
import { layerIndexOf, netOf, placedLord } from './net'
import { lootDrops, rollSediment, sedimentChanges, sedimentLine, withToll } from './sediment'

/** 這一場戰鬥記著的這一趟的資料（battle.start 寫的）。 */
export interface BattleLink {
  run: string
  layer: number
  zone: Zone | null
  sheet: string
  node: string
  guard: boolean
  last: boolean
  lord?: string
  calm_at: number
  load_down: number
  end_sink: number
  spot_hit: number
  spot_load: number
}

/** 讀一場戰鬥的 origin.ext.evergleam（不是這一趟開的是 null）。 */
export function linkOf(battle: Pick<BattleState, 'origin'>): BattleLink | null {
  const v = battle.origin.ext?.evergleam
  return isRecord(v) && typeof v.run === 'string' && typeof v.calm_at === 'number' ? (v as unknown as BattleLink) : null
}

/** 掛點 battle.start。 */
export function onBattleStart(k: Kernel, run: BattleRun): void {
  const b = run.battle
  const net = b.origin.ext?.net
  const ev = readEvergleam(run.state).run
  if (!ev?.map || !isRecord(net) || net.map !== ev.map || typeof net.sheet !== 'string' || typeof net.node !== 'string') return
  const info = netOf(run.state, ev.map)
  const idx = layerIndexOf(info, net.sheet)
  if (!info || idx < 0) return
  const layer = idx + 1
  const zone = zoneAtLayer(ev, layer)
  const z = zoneOf(k, zone)
  const rules = evRules(k)
  const guard = info.foes[net.sheet]?.[net.node]?.gate === true
  const lord = guard && zone ? placedLord(k, info, net.sheet)?.id : undefined
  const link: BattleLink = {
    run: ev.id, layer, zone, sheet: net.sheet, node: net.node, guard, last: idx === info.sheets.length - 1, ...(lord ? { lord } : {}), calm_at: rules.calm_at,
    load_down: Math.max(0, -(z?.give.battle_load ?? 0)), end_sink: z?.take.battle_sink ?? 0, spot_hit: z?.give.spotlight ?? 0, spot_load: z?.take.spotlight ?? 0,
  }
  const ext = (b.origin.ext ??= {})
  ext.evergleam = link
  if (k.content.hasKind(DEFEAT_KIND) && k.content.has(DEFEAT_KIND, rules.defeat.event)) ext.defeat_event = rules.defeat.event
  const bonus = z?.give.battle_load ?? 0
  for (const u of Object.values(b.units)) {
    if (u.side === 'ally' && bonus < 0) run.vent(u, -bonus)
    else if (u.side === 'ally' && bonus > 0 && u.load) {
      u.load.now = Math.min(u.load.max, u.load.now + bonus)
    }
    if (lord && u.side === 'foe' && u.enemy === lord) u.rank = 'boss'
  }
}

/** 掛點 round.start：湯屋，每輪照亮一個人。 */
export function onRoundStart(run: BattleRun, round: number): void {
  const link = linkOf(run.battle)
  if (!link || (link.spot_hit <= 0 && link.spot_load <= 0)) return
  const allies = Object.values(run.battle.units).filter((u) => u.side === 'ally' && !u.out)
  for (const u of allies) delete u.uses[SPOT]
  if (!allies.length) return
  const pick = deriveRng(run.state.rng, `evergleam/${link.run}/spot/${link.sheet}/${link.node}/${round}`).pick(allies)
  pick.uses[SPOT] = 1
}

/** 掛點 attack.after：我方單位攻擊過了（這一場）。 */
export function onAttack(run: BattleRun, attacker: { side: string; uses: Record<string, number> }): void {
  if (attacker.side !== 'ally' || !linkOf(run.battle)) return
  attacker.uses[ATTACKED] = 1
}

/** 修正：被照亮的人 hit、load_taken_pct；沉溺到 calm_at、還沒攻擊過的我方單位 ai_target_pct −100。 */
export function mods(q: { kind: string; unit: { id: string; side: string; sink: number; actor?: string; uses: Record<string, number> }; other?: { side: string }; view: { battle: BattleState; state: GameState } }): RollPart[] {
  if (q.unit.side !== 'ally') return []
  const link = linkOf(q.view.battle)
  if (!link) return []
  if (q.kind === 'hit') return q.unit.uses[SPOT] && link.spot_hit > 0 ? [{ label: '湯屋的聚光', value: link.spot_hit, source: 'zone' }] : []
  if (q.kind === 'load_taken_pct') return q.unit.uses[SPOT] && link.spot_load > 0 ? [{ label: '被聚光照著', value: link.spot_load, source: 'zone' }] : []
  if (q.kind !== 'ai_target_pct' || !q.other || q.other.side !== 'foe' || q.unit.uses[ATTACKED]) return []
  const a = q.unit.actor ? q.view.state.actors[q.unit.actor] : undefined
  if (!a || a.sink + q.unit.sink < link.calm_at) return []
  return [{ label: '永晝園對沉溺深的人溫和', value: -100, source: 'ai' }]
}

/** 戰鬥結束時還在場上與倒下的人（拔線離開、逃走、被帶走的不算）。 */
const STAYED = new Set<string | undefined>([undefined, 'down', 'burnout', 'subdued'])

/** 掛點 k.battle.onEnd。 */
export function onEnd(k: Kernel, state: GameState, battle: BattleState, outcome: string): { changes: Change[]; lines: string[] } | undefined {
  const link = linkOf(battle)
  const s = readEvergleam(state)
  const ev = s.run
  if (!link || !ev || link.run !== ev.id) return undefined
  const changes: Change[] = []
  const lines: string[] = []
  let next: EvRun = ev
  const allies = Object.values(battle.units).filter((u) => u.side === 'ally' && typeof u.actor === 'string' && !!state.actors[u.actor])
  // 取：歡迎回來廳每場結束每個人沉溺 +battle_sink（在 netrun 的 battle 之外）
  if (link.end_sink > 0) {
    const ids = [...new Set(allies.filter((u) => STAYED.has(u.out)).map((u) => u.actor!))]
    for (const id of ids) changes.push(...sinkUpChanges(k, state, id, link.end_sink))
    if (ids.length) lines.push(`沉溺 +${link.end_sink}（${zoneOf(k, link.zone)?.name ?? '園區'}的取）。`)
  }
  if (outcome === 'win') {
    const items: string[] = []
    const key = `${link.sheet}/${link.node}`
    const foes = Object.values(battle.units).filter((u) => u.side === 'foe' && typeof u.enemy === 'string' && k.content.hasKind(ENEMY_KIND)).map((u) => ({ id: u.id, enemy: u.enemy! }))
    items.push(...lootDrops(k, state, ev, key, foes, link.layer === ORIGIN ? 2 : 1))
    if (link.guard && (link.lord || link.last)) {
      const got = rollSediment(k, state, { boss: true, cell: `boss/${key}`, layer: link.layer })
      items.push(...got.items)
      lines.push(`首領倒下，沉下來一些東西。${sedimentLine(k, got)}`)
    }
    if (items.length) {
      changes.push(...sedimentChanges(items))
      next = withToll(k, next, link.layer, items)
    }
  } else if (outcome === 'lose' || outcome === 'surrender') {
    const downed = allies.filter((u) => u.out === 'burnout').map((u) => u.actor!)
    next = { ...next, downed: [...new Set(downed)] }
  }
  if (next !== ev) changes.push(evergleamChange({ ...s, run: next }))
  return changes.length || lines.length ? { changes, lines } : undefined
}
