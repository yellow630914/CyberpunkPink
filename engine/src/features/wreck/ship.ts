// L6 功能 wreck 的沉船帶（CYBERSPACE 8.5 節的最小版：貼牆的「無名的船」；NETRUNNING 7.1 節；dev/adr/0021 W58～W63）。
//
// 一趟沉船帶就是一趟 netrun（活動 netrun，origin.by 是 wreck；區的規則整筆放在 setup.region）。netrun 本身的東西（圖、遭遇、殘骸、拔線表、安全點的免檢定登出）都是它的；
// 這個功能只補四件事，全部經 netrun 宣告的掛點與共用的資料慣例（不 import）：
//   遭遇  netrun.foe_ref：每一場遭遇的敵人照 wreck_rule.ship 貼牆那一欄挑（雜兵、精英、首領）；最後一層守閘門的那一場裡的首領位階換成船魂或蕾絲的巢
//   追蹤度  往下一層 +15（report.before 看 netrun.descend）；錨點（netrun 的安全點）第一次走上去追蹤度回到起點，用過就斷（k.grid.onMark 'b'）
//   大件  撈到的大件的東西記在 state.ext.wreck.big（report.before 看這一趟的物品變更）；登出、拔線、被定位、倒下時（netrun.close）丟掉，只有走回程才帶得出去
//   首領  k.battle.onEnd：贏了有首領的那一場，必掉一件大潮崩之前的構裝（wreck_rule.ship.drop）
// 接縫（W62）：船心的「人節點」（區的 handled: ['p']，只有最後一層放一個）。站上去列「穿過接縫」；牆是全隊的（8.6 節的「沉溺到 50 的人，牆讓他過去」，見回報）：
//   全隊每個人的沉溺都到了 wall.sink_min 而且有人登記了活動 deep → 這一趟以 done 收掉（netrun.finish_request；追蹤度就地結算、不算登出、沒有敵對值），
//   第一次立 story:wall_crossed、貞網局的敵對值下限 +10（W63），接著 launch 牆邊的群落「渡口」{ kind: 'colony', setup: { from: 'wall' } }（M6-wall-colony：內容裡有渡口、而且有人登記活動 colony 時）；
//   沒有渡口（或沒有群落功能）就退回直接 launch { kind: 'deep', setup: { from: 'wall' } }；否則（有人不到、或 deep 沒裝）是一段固定的事件，醒在船心的錨點，這一趟繼續。

import type { ActivityEndReturn, ActorId, BattleEndExtra, BattleState, Change, Effect, GameState, GridCtx, GridEffect, GridUse, Kernel, MarkerDef, Origin, Report, ReportDraft, UnitRef } from '../../core'
import { ActionBlocked, deriveRng, gridHere, instanceDef, isNetMapKind, isRecord, meterOf } from '../../core'
import { carriedBig } from './reef'
import type { Ship, WreckRules, WreckState } from './model'
import { ACTIONS, ACT_COLONY, ACT_DEEP, ACT_REEF, FLAG_WALL, ORIGIN_BY, OWNER, SITE_KIND, TRACE, VORTEX_EFFECT, isBigItem, partyIds, readWreck, wreckAfter, wreckChange, wreckRules, nameOf } from './model'
import { draftOf, resolveEffects } from './util'

/** 這一趟的地圖（netrun 開出來的那份實例）上，現在站的位置是這個功能的沉船帶嗎。 */
const shipHere = (state: GameState, at?: { map: string } | null): { w: WreckState; ship: Ship } | null => {
  const w = readWreck(state)
  const pos = at ?? state.maps.at
  return w.ship?.map && pos && pos.map === w.ship.map ? { w, ship: w.ship } : null
}

// ---- 遭遇：netrun.foe_ref ----

interface FoeRefPayload {
  state: GameState
  origin: Origin
  setup: Record<string, unknown>
  layer: number
  sheet: string
  node: string
  guard: boolean
  last: boolean
  index: number
  ranks: string[]
  ref: UnitRef
}

/** 每一場遭遇的敵人：照 wreck_rule.ship 貼牆那一欄挑（固定亂數：這一趟的 seed、圖、節點、第幾隻）。 */
export function foeRefOf(k: Kernel, p: FoeRefPayload): Partial<UnitRef> | undefined {
  if (p.origin.by !== ORIGIN_BY) return undefined
  const ship = wreckRules(k).ship
  const rank = String(p.ref.rank ?? 'minion')
  const list = rank === 'boss' ? ship.boss : rank === 'elite' ? ship.elite : ship.minion
  if (!list.length) return undefined
  const seed = typeof p.setup.seed === 'number' ? p.setup.seed : 0
  const id = deriveRng({ seed, cursor: 0 }, `wreck/foe/${p.sheet}/${p.node}/${p.index}/${rank}`).pick(list)
  return { from: 'enemy', id, ...(p.ref.grade !== undefined ? { grade: p.ref.grade } : {}) }
}

// ---- 首領的必掉 ----

/** 贏了有首領（船魂或蕾絲的巢）的那一場：必掉一件大潮崩之前的構裝。 */
export function bossDrop(k: Kernel, state: GameState, battle: BattleState, outcome: string): BattleEndExtra | undefined {
  const ship = readWreck(state).ship
  const link = battle.origin.ext?.net
  if (!ship?.run || outcome !== 'win' || !isRecord(link) || link.run !== ship.run) return undefined
  const rules = wreckRules(k)
  if (!Object.values(battle.units).some((u) => u.side === 'foe' && u.enemy !== undefined && rules.ship.boss.includes(u.enemy)) || !rules.ship.drop.length) return undefined
  const row = deriveRng(state.rng, `wreck/${ship.run}/drop`).weighted(rules.ship.drop, (r) => r.weight ?? 1)
  const got = resolveEffects(k, state, [{ kind: 'item', id: row.item, qty: row.qty ?? 1 }])
  if (!got.changes.length) return undefined
  return { changes: got.changes, lines: [`船心裡掉出一件大潮崩之前的構裝：${String(k.content.get('item', row.item)?.name ?? row.item)}。`] }
}

// ---- 快感漩渦的碎片：追蹤度 +10（M6-trace-scope） ----

/**
 * 效果 wreck_vortex（ai: false，只有內建的來源收；事件與殘骸表的資料寫它）：碰到快感漩渦的碎片，沉船帶這一趟的追蹤度 +wreck_rule.trace.vortex_trace（預設 10）。
 * 不在這個功能的沉船帶上、或沒有追蹤度量表的時候什麼都不做（回傳空的變更）。感載與沉溺是事件自己寫的，不在這裡。
 */
export function registerVortex(k: Kernel): void {
  k.effects.register<Effect>({
    kind: VORTEX_EFFECT, owner: OWNER, ai: false,
    validate: (raw) => Object.keys(raw).filter((f) => f !== 'kind' && f !== 'asked').map((f) => `${f}：沒有這個欄位（這個效果不帶欄位）`),
    toChanges(_e, ctx) {
      const here = shipHere(ctx.state)
      const add = wreckRules(k).trace.vortex_trace
      return here && add > 0 && k.meters.has(TRACE) ? [{ op: 'meter', kind: TRACE, key: here.ship.map!, delta: add }] : []
    },
    describe: () => `碰到快感漩渦的碎片：追蹤度 +${wreckRules(k).trace.vortex_trace}`,
  })
}

// ---- 報告之前：往下一層追蹤度 +15、撈到的東西記下來 ----

/** 掛點 report.before：往下一層的追蹤度上升；這一趟撈到的物品記進 haul（大件另記進 big）。 */
export function beforeReport(k: Kernel, state: GameState, draft: ReportDraft): Change[] | undefined {
  const here = shipHere(state)
  if (!here || !draft.action || draft.action.startsWith('reef.') || draft.action.startsWith('wreck.')) return undefined
  const out: Change[] = []
  const rules = wreckRules(k)
  if (draft.action === 'netrun.descend' && rules.trace.descend > 0 && k.meters.has(TRACE)) out.push({ op: 'meter', kind: TRACE, key: here.ship.map!, delta: rules.trace.descend })
  const w = wreckAfter(state, draft.changes)
  if (!w.ship) return out.length ? out : undefined
  let moved = false
  for (const c of draft.changes) {
    if (c.op !== 'item' || typeof c.id !== 'string' || typeof c.qty !== 'number' || !(c.qty > 0)) continue
    for (let i = 0; i < c.qty && i < 20; i++) {
      w.haul.push(c.id)
      if (isBigItem(k, c.id, rules)) w.big.push(c.id)
      moved = true
    }
  }
  if (moved) out.push(wreckChange(w))
  return out.length ? out : undefined
}

// ---- 進了沉船帶：記下這一趟的地圖與接縫 ----

/** 掛點 report.after：netrun.enter（這個功能開的那一趟）之後發 wreck.enter，記地圖與 netrun 的 id、找出接縫在哪。 */
export function afterReport(k: Kernel, state: GameState, report: Report): ReportDraft[] | undefined {
  if (report.action !== 'netrun.enter' || report.rewind) return undefined
  const w = readWreck(state)
  if (!w.ship?.pending) return undefined
  const ch = report.changes.find((c) => c.op === 'ext' && c.key === 'netrun')
  const run = ch && isRecord(ch.value) ? ch.value : null
  if (!run || !isRecord(run.origin) || run.origin.by !== ORIGIN_BY || typeof run.id !== 'string' || typeof run.map !== 'string') return undefined
  const ship: Ship = { ...w.ship, map: run.map, run: run.id }
  delete ship.pending
  const layers = Array.isArray(run.layers) ? run.layers.filter((x): x is string => typeof x === 'string') : []
  const inst = state.maps.instances[run.map]
  const last = layers[layers.length - 1]
  const seam = inst && last ? instanceDef(k, inst).sheets.find((s) => s.id === last)?.cells?.find((m) => m.mark === 'p') : undefined
  if (seam && last) ship.seam = { sheet: last, id: seam.id }
  const next: WreckState = { ...w, ship }
  const lines = [`水道的盡頭是${wreckRules(k).ship.name}。追蹤度從 ${ship.trace} 起算，沒有人在追，但越往下，外面越接不到。`]
  return [draftOf(state, ACTIONS.enter, 'enter', lines.join(''), [wreckChange(next)], { lines })]
}

// ---- 錨點 ----

/** 站上這一格的錨點之後的變更：追蹤度回到起點、這一個錨點記成斷了。沒有要做的是 null（不在沉船帶、斷了的、追蹤度本來就沒超過起點）。 */
export function anchorChanges(k: Kernel, state: GameState, sheet: string, marker: Pick<MarkerDef, 'id' | 'mark'>): { changes: Change[]; line: string } | null {
  const here = shipHere(state)
  if (!here || marker.mark !== 'b' || !k.meters.has(TRACE)) return null
  const key = `${sheet}/${marker.id}`
  if (here.ship.used.includes(key)) return null
  const trace = meterOf(k, state, TRACE, here.ship.map!)
  if (trace <= here.ship.trace) return null
  const w = here.w
  w.ship!.used.push(key)
  return { changes: [{ op: 'meter', kind: TRACE, key: here.ship.map!, set: here.ship.trace }, wreckChange(w)], line: `錨點接上了外面：追蹤度從 ${trace} 回到 ${here.ship.trace}。這一個錨點用過就斷了。` }
}

/** k.grid.onMark('b')：走上錨點。 */
export function anchorMark(k: Kernel, ctx: GridCtx, marker: MarkerDef): GridEffect | void {
  const r = anchorChanges(k, ctx.state, ctx.at.sheet, marker)
  if (!r) return undefined
  return { changes: r.changes, line: r.line, stop: true }
}

// ---- 接縫與回程：站在格子上能做的事 ----

const sheetsOf = (ctx: Pick<GridCtx, 'map'>): string[] => ctx.map.sheets.map((s) => s.id)

/** 站在標記上能做的事：船心的接縫「穿過接縫」；錨點與船的入口「走回程」。 */
export function usesOf(_k: Kernel, ctx: GridCtx, marker: MarkerDef): GridUse[] {
  const here = shipHere(ctx.state, ctx.at)
  if (!here || !isNetMapKind(ctx.map.kind)) return []
  const sheets = sheetsOf(ctx)
  const out: GridUse[] = []
  if (marker.mark === 'p' && ctx.at.sheet === sheets[sheets.length - 1]) out.push({ id: 'wreck.seam', name: '穿過接縫', block: seamBlock(ctx.state) })
  if (marker.mark === 'b' || (marker.mark === 'E' && ctx.at.sheet === sheets[0])) out.push({ id: 'wreck.back', name: '走回程', block: backBlock(ctx.state) })
  return out
}

const busyBlock = (state: GameState): string | null => (state.battle ? '正在戰鬥，先把這一場打完。' : readWreck(state).ship?.leaving ? '這一趟正在收尾。' : null)
export const seamBlock = busyBlock
export const backBlock = busyBlock

/** 隊上沉溺不到門檻的人。 */
export function lackingOf(k: Kernel, state: GameState): ActorId[] {
  const min = wreckRules(k).wall.sink_min
  return partyIds(state).filter((id) => (state.actors[id]?.sink ?? 0) < min)
}

/** 現在站的地方：必須是這個功能的沉船帶上、帶指定標記的那一格（接縫 p、錨點 b 或入口 E）。 */
function standing(k: Kernel, state: GameState, marks: readonly string[], what: string): { ship: Ship; w: WreckState; ctx: NonNullable<ReturnType<typeof gridHere>>; marker: MarkerDef } {
  const here = shipHere(state)
  const g = gridHere(k, state)
  if (!here || !g) throw new ActionBlocked('現在不在沉船帶裡。')
  const marker = g.sheet.markerAt(g.at.x, g.at.y)
  const sheets = sheetsOf(g)
  const ok = marker && marks.includes(marker.mark) && (marker.mark !== 'p' || g.at.sheet === sheets[sheets.length - 1]) && (marker.mark !== 'E' || g.at.sheet === sheets[0])
  if (!ok || !marker) throw new ActionBlocked(`要站在${what}上。`)
  return { ship: here.ship, w: here.w, ctx: g, marker }
}

/** 穿過接縫（報告 wreck.wall）：全隊都到了 → 過牆（這一趟收掉、接著開深海）；否則牆勸回頭，醒在船心的錨點。不成立丟 ActionBlocked。 */
export function seamDraft(k: Kernel, state: GameState): ReportDraft {
  const block = seamBlock(state)
  if (block) throw new ActionBlocked(block)
  const { w, ctx } = standing(k, state, ['p'], '船心的接縫')
  const rules = wreckRules(k)
  const lacking = lackingOf(k, state)
  if (!lacking.length && k.activity.get(ACT_DEEP)) return crossDraft(k, state, w, rules)
  // 牆勸回頭：一段固定的事件（沒有戰鬥）；醒在船心的錨點，這一趟繼續
  const lines = [lacking.length
    ? `你們把手按上接縫。牆很溫柔地回答：還不是現在。${lacking.map((id) => nameOf(state, id)).join('、')}想著想著就累了，醒來的時候人已經在船心的錨點上，不太記得自己為什麼想過去。`
    : '你們把手按上接縫。牆那一邊什麼也沒有回答，只有一種很遠的溫度。醒來的時候人已經在船心的錨點上，不太記得自己為什麼想過去。']
  const changes: Change[] = []
  const anchor = ctx.sheet.def.cells?.find((m) => m.mark === 'b')
  if (anchor) {
    changes.push({ op: 'map.at', to: { map: ctx.at.map, sheet: ctx.at.sheet, x: anchor.at[0], y: anchor.at[1] } })
    const reset = anchorChanges(k, state, ctx.at.sheet, anchor)
    if (reset) {
      changes.push(...reset.changes)
      lines.push(reset.line)
    }
  }
  return draftOf(state, ACTIONS.wall, 'turn_back', lines.join(''), changes, { lines })
}

function crossDraft(k: Kernel, state: GameState, w: WreckState, rules: WreckRules): ReportDraft {
  const changes: Change[] = []
  const lines = ['你們把手按上接縫。牆讓開了：每個人都夠深，牆認得這種重量。']
  if (state.flags[FLAG_WALL] !== true) {
    changes.push({ op: 'flag', key: FLAG_WALL, value: true })
    const floor = resolveEffects(k, state, [{ kind: 'hostility_floor', key: rules.wall.faction, amount: rules.wall.floor }])
    changes.push(...floor.changes)
    lines.push('這是你們第一次越過牆：貞網局會記住。')
  }
  w.ship!.leaving = 'wall'
  return draftOf(state, ACTIONS.wall, 'cross', lines.join(''), [...changes, wreckChange(w)], { lines })
}

/** 走回程（報告 wreck.back）：這一趟收掉，接著開暗礁的回程（DC −2；身上有大件 +2），走完才算把大件帶出去。不成立丟 ActionBlocked。 */
export function backDraft(k: Kernel, state: GameState): ReportDraft {
  const block = backBlock(state)
  if (block) throw new ActionBlocked(block)
  const { w } = standing(k, state, ['b', 'E'], '錨點或船的入口')
  w.ship!.leaving = 'back'
  const big = carriedBig(state, w)
  const lines = [`你們決定走回程：${big.length ? '大件的東西要一起帶回暗礁，水道要多費一點力氣。' : '沒有大件的東西，回程比去程輕鬆。'}`]
  return draftOf(state, ACTIONS.back, 'start', lines.join(''), [wreckChange(w)], { lines })
}

/** 站在標記上做這個功能的事：id 是 wreck.seam、wreck.back。 */
export function useWreck(k: Kernel, state: GameState, id: string): ReportDraft {
  if (id === 'wreck.seam') return seamDraft(k, state)
  if (id === 'wreck.back') return backDraft(k, state)
  throw new ActionBlocked(`沒有「${id}」這件事。`)
}

// ---- 收掉這一趟 ----

/** 掛點 netrun.finish_request：走回程、過牆時要求 netrun 以 done 收掉這一趟。 */
export function finishRequest(state: GameState, run: { map: string; origin: { by: string } }): true | undefined {
  const ship = readWreck(state).ship
  return run.origin.by === ORIGIN_BY && ship?.leaving && ship.map === run.map ? true : undefined
}

interface ClosePayload {
  state: GameState
  run: { origin: { by: string } }
  outcome: string
  lost?: Array<{ kind: string; id?: string; qty: number }>
}

/** 掛點 netrun.close：不是走回程、過牆收的（登出、拔線、被定位、倒下），身上的大件丟掉（W60）。netrun 自己丟掉的（帶出去才算數）不重複扣。 */
export function closeHook(k: Kernel, p: ClosePayload): { changes: Change[]; lines: string[] } | undefined {
  if (p.run.origin.by !== ORIGIN_BY) return undefined
  const w = readWreck(p.state)
  if (p.outcome === 'done' && w.ship?.leaving) return undefined
  const gone = carriedBig(p.state, w)
  if (!gone.length) return undefined
  const already = new Map<string, number>()
  for (const e of p.lost ?? []) if (e.kind === 'item' && e.id) already.set(e.id, (already.get(e.id) ?? 0) + e.qty)
  const changes: Change[] = []
  for (const id of new Set(gone)) {
    const n = Math.max(0, gone.filter((g) => g === id).length - (already.get(id) ?? 0))
    if (n > 0) changes.push({ op: 'item', id, qty: -n })
  }
  return { changes, lines: [`${[...new Set(gone)].map((id) => String(k.content.get('item', id)?.name ?? id)).join('、')}是大件的東西，帶不過橋的熔斷器，丟在水裡了。想帶出去要走回程。`] }
}

/** 這一趟的帳清掉（沉船帶、撈到的東西）。 */
const cleared = (w: WreckState): WreckState => {
  const out: WreckState = { ...w, big: [], haul: [] }
  delete out.ship
  return out
}

/** 內容裡有渡口（net_site 有 colony.wall: true）而且有人登記活動 colony：過牆之後先到渡口；否則直接進深海（沒有渡口的內容、沒有群落功能）。 */
export function ferryOpen(k: Pick<Kernel, 'content' | 'activity'>): boolean {
  if (!k.activity.get(ACT_COLONY) || !k.content.hasKind(SITE_KIND)) return false
  return k.content.list<{ id: string; colony?: unknown }>(SITE_KIND).some((e) => isRecord(e.colony) && e.colony.wall === true)
}

/** 掛點 activity.end：這一趟（netrun，origin.by 是 wreck）收掉了，或這一趟的戰敗被接受了：過牆接渡口（沒有渡口就接深海）、走回程接暗礁的回程；其餘一律清掉這一趟的帳。 */
export function netrunEnd(k: Kernel, state: GameState, kind: string, origin: Origin, outcome: string): ActivityEndReturn | undefined {
  const w = readWreck(state)
  const ship = w.ship
  if (!ship) return undefined
  if (kind === 'defeat') {
    const net = isRecord(origin.ext) ? origin.ext.net : undefined
    if (!isRecord(net) || net.run !== ship.run) return undefined
    return { changes: [wreckChange(cleared(w))] }
  }
  if (kind !== 'netrun' || origin.by !== ORIGIN_BY) return undefined
  if (outcome === 'done' && ship.leaving === 'wall') {
    delete w.ship
    const next = ferryOpen(k) ? ACT_COLONY : ACT_DEEP
    return { changes: [wreckChange(w)], lines: ['穿過了牆。'], launch: [{ kind: next, setup: { from: 'wall' }, origin: { by: OWNER, ref: 'wall' } }] }
  }
  if (outcome === 'done' && ship.leaving === 'back') {
    delete w.ship
    return { changes: [wreckChange(w)], launch: [{ kind: ACT_REEF, setup: { back: true, grade: ship.grade }, origin: { by: OWNER, ref: 'back' } }] }
  }
  return { changes: [wreckChange(cleared(w))] }
}
