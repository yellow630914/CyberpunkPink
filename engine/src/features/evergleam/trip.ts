// L6 功能 evergleam 的一趟：走進去、四層、給與取的帳、留一會兒、出口鈴、收尾（CYBERSPACE 8.9 節；dev/adr/0021 W71～W77）。
//
// 一趟由 state.ext.evergleam.run 表示。進園開一次 netrun（活動 netrun，origin.by 是 evergleam，origin.ext.evergleam 帶這一趟的 id 與 [園區 A, 園區 B]：遭遇、戰鬥、收尾都認它）。
// 四層就是 netrun 的四層（前庭、園區 A、園區 B、原點）；netrun 本身的東西（圖、遭遇、檔案庫、閘門、拔線與 lock、安全點的位置）都是它的；這個功能補：
//   進園        報告 evergleam.enter：記 run、launch netrun；netrun.enter 那份報告（report.before）給地圖實例記 no_live 與 taint
//   往下一層    netrun.descend（report.before）：記第幾層、層主的標籤、這一層探索回合的起點
//   帳          歡迎回來廳這一層拿到的每一件沉積一筆帳（run.toll）：在閘門那一格逐筆結清（evergleam.toll:item 交出那一件、evergleam.toll:sink 沉溺 +N）
//   湯屋        短休生命回滿（netrun.use rest 的那份報告 report.before 補）、每 3 個探索回合沉溺 +1（netrun.round）、探索回合不消退感載（衍生數值 net_load_decay，index.ts）
//   開戰        歡迎回來廳：發起戰鬥的那份報告 report.before 補全隊生命 +10%（戰鬥裡內海的單位沒有生命值）；其餘在 battle.ts
//   休息室      區的 rest 是 netrun 的；多一個「留一會兒」（evergleam.stay）：生命全滿、清一個負面狀況、沉溺 +2、這一軸的傾向經驗 +1；每一層一次
//   出口鈴      區的 handled: ['b']：netrun 不列安全點的用途，這裡列「敲出口鈴」（層 1、2）：站上去免檢定登出，東西全帶（evergleam.bell；要求 netrun 以 done 收掉）
//   收尾        出口鈴、通關（打贏接待員：散場）、拔線登出、戰敗被接受：清掉 run、記 last；run 清掉的那一份報告之後接一份 evergleam.end（通關）或 evergleam.close
//   戰敗        每人沉溺 +1d4＋4（固定亂數）＋倒下的 2（核心已經替倒下的人加過就不重複）、主角帶回 habit:<層主的標籤>（14 天）；倒下丟東西 d6 1～4（netrun.close 補 loss 範圍裡 netrun 沒丟的）
// 和別的功能的交界只認名字與格式：活動 colony 與 netrun、地圖實例的 owner 與 ext.net、enemy 的 fragment 欄位、效果 tendency、條件 tendency_tag。

import type { ActivityEndReturn, Change, GameState, GridCtx, GridUse, Kernel, MarkerDef, Origin, Report, ReportDraft } from '../../core'
import { ActionBlocked, clone, countItem, deriveRng, effectCtx, gridHere, isRecord, sinkUpChanges, toMinutes } from '../../core'
import { doorUses, enterBlock as doorEnterBlock } from './doors'
import type { EndHow, EvItemRow, EvLast, EvRun, EvState, Zone } from './model'
import {
  ACTIONS, ACT_NETRUN, BUSY, DAY_MINUTES, ORIGIN, OWNER, TAG_KIND, TENDENCY_EFFECT, TOLL_BLOCK, USES, YARD, axisOf, conditionId, evAfter, evRules, evergleamChange, isZone, itemName,
  nameOf, partyIds, readEvergleam, zoneAtLayer, zoneAxis, zoneName, zoneOf,
} from './model'
import { guardsDone, layerIndexOf, netOf, placedLord } from './net'
import { tagsOf } from './foes'
import { draftOf, rngStep } from './util'
import { layerNow, zoneLine } from './view'

// ---- 站在哪 ----

interface Here {
  ev: EvRun
  g: NonNullable<ReturnType<typeof gridHere>>
  marker: MarkerDef | undefined
}

function hereOf(k: Kernel, state: GameState): Here | null {
  const ev = readEvergleam(state).run
  const g = gridHere(k, state)
  if (!ev?.map || !g || g.at.map !== ev.map) return null
  return { ev, g, marker: g.sheet.markerAt(g.at.x, g.at.y) }
}

/** 現在站的位置是第幾層的哪個園區。 */
const layerOfHere = (state: GameState, ev: EvRun): number => layerNow(state, ev)

// ---- 進園 ----

/** 進園的設定交給 netrun：整筆區放在 setup.region、四層（名字是園區的名字）、每層的密度（出口鈴放在 bells 的層）、等級照第一層、固定亂數。 */
export function netrunSetup(k: Kernel, run: Pick<EvRun, 'zones' | 'seed' | 'bells'>): Record<string, unknown> {
  const rules = evRules(k)
  const names = [rules.layers[0]!.name, zoneName(k, run.zones[0]), zoneName(k, run.zones[1]), rules.layers[3]!.name]
  return {
    region: clone(rules.region), grade: rules.layers[0]!.grade, seed: run.seed, layers: names,
    // 每一層的等級（拔線前的 lock 檢定的 DC 照現在這一層的等級；netrun 的 setup.layer_grades）
    layer_grades: rules.layers.map((l) => l.grade),
    layer_counts: names.map((_, i) => ({ ...(i === 0 ? { foe: [1, 2], archive: [1, 1] } : {}), safe: run.bells.includes(i + 1) ? [1, 1] : [0, 0] })),
  }
}

/** 走進去：記一趟、發 netrun。不成立丟 ActionBlocked。 */
export function enterDraft(k: Kernel, state: GameState, zone: Zone): ReportDraft {
  const why = doorEnterBlock(k, state, zone)
  if (why) throw new ActionBlocked(why)
  const rules = evRules(k)
  const pair = rules.doors[zone]!
  const s = readEvergleam(state)
  const id = `e${s.seq + 1}`
  const seed = deriveRng(state.rng, `evergleam/${id}/seed`).int(1, 2_000_000_000)
  // 散場結算要的：進場那一刻（推開園門之前，netrun.enter 的沉溺還沒加）全隊每個人的沉溺
  const sink0 = Object.fromEntries(partyIds(state).map((pid) => [pid, state.actors[pid]!.sink]))
  const run: EvRun = { id, door: zone, zones: [pair[0], pair[1]], layer: 1, bells: [...rules.bells], seed, sink0, max_layer: 1 }
  const lines = [`你推開${zoneName(k, zone)}的門，走進永晝園。園區 A 是${zoneName(k, pair[0])}，園區 B 是${zoneName(k, pair[1])}。`]
  return draftOf(state, ACTIONS.enter, 'enter', lines.join(''), [evergleamChange({ seq: s.seq + 1, run }), rngStep], {
    lines,
    launch: [{ kind: ACT_NETRUN, setup: netrunSetup(k, run), origin: { by: OWNER, ref: id, ext: { evergleam: { run: id, door: zone, zones: [...pair] } } } }],
  })
}

// ---- 格子上的項目 ----

const tollName = (k: Kernel, item: string): string => itemName(k, item)

/** 站在這一層的出口鈴上現在能不能敲；能是 null。 */
export function bellBlock(state: GameState, h: Pick<Here, 'ev'>): string | null {
  if (state.battle) return BUSY
  if (h.ev.leaving) return '這一趟正在收尾。'
  if (!h.ev.bells.includes(layerOfHere(state, h.ev))) return '這一層沒有出口鈴。'
  return null
}

/** 這一層的休息室現在能不能留一會兒；能是 null。 */
export function stayBlock(state: GameState, h: Pick<Here, 'ev'>): string | null {
  if (state.battle) return BUSY
  if (h.ev.leaving) return '這一趟正在收尾。'
  if (h.ev.stayed?.includes(layerOfHere(state, h.ev))) return '這一層已經留過一會兒了。'
  return null
}

/** 帳的第一筆現在能不能用「交出那一件」結清；能是 null。 */
export function tollItemBlock(k: Kernel, state: GameState, ev: EvRun): string | null {
  const line = ev.toll?.[0]
  if (!line) return '這一層沒有帳要結。'
  if (state.battle) return BUSY
  return countItem(state.inventory, line.item) > 0 ? null : `身上已經沒有${tollName(k, line.item)}了，只能用沉溺抵。`
}

/** k.grid.usesOf：園門（走進去）、出口鈴（敲出口鈴）、休息室（留一會兒）、閘門（結帳）。 */
export function usesOf(k: Kernel, ctx: GridCtx, marker: MarkerDef): GridUse[] {
  const state = ctx.state
  const door = doorUses(k, state, ctx, marker)
  if (door.length) return door
  const ev = readEvergleam(state).run
  if (!ev?.map || ev.map !== ctx.at.map) return []
  const h: Here = { ev, g: ctx as never, marker }
  if (marker.mark === 'b') return [{ id: USES.bell, name: '敲出口鈴', block: bellBlock(state, h) }]
  if (marker.mark === 'r') return [{ id: USES.stay, name: '留一會兒', block: stayBlock(state, h) }]
  if (marker.mark === 'g' && ev.toll?.length) {
    const toll = zoneOf(k, zoneAtLayer(ev, layerOfHere(state, ev)))?.take.leave_toll ?? 0
    return [
      { id: `${USES.toll}:item`, name: `交出${tollName(k, ev.toll[0]!.item)}`, block: tollItemBlock(k, state, ev) },
      { id: `${USES.toll}:sink`, name: `沉溺 +${toll}`, block: state.battle ? BUSY : null },
    ]
  }
  return []
}

// ---- 出口鈴 ----

/** 敲出口鈴（報告 evergleam.bell）：免檢定登出，東西全帶（要求 netrun 以 done 收掉這一趟）。 */
export function bellDraft(k: Kernel, state: GameState): ReportDraft {
  const h = hereOf(k, state)
  if (!h || h.marker?.mark !== 'b') throw new ActionBlocked('要站在出口鈴上。')
  const block = bellBlock(state, h)
  if (block) throw new ActionBlocked(block)
  const lines = ['你敲響出口鈴，不必檢定：鈴聲把你們一起送出去，東西都帶著。']
  return draftOf(state, ACTIONS.bell, 'bell', lines.join(''), [evergleamChange({ ...readEvergleam(state), run: { ...h.ev, leaving: 'bell' } })], { lines })
}

// ---- 留一會兒 ----

/** 一個人在這一層的園區那一軸的傾向經驗 +1（效果 tendency，有人註冊才給）：他已經有的標籤優先、其次層主的標籤、再其次這一軸的第一個標籤。 */
function tendencyChanges(k: Kernel, state: GameState, id: string, ev: EvRun, zone: Zone | null): Change[] {
  if (!zone || !k.effects.has(TENDENCY_EFFECT) || !k.content.hasKind(TAG_KIND)) return []
  const axis = zoneAxis(k, zone)
  const onAxis = k.content.list<{ id: string; name?: unknown; axis?: unknown }>(TAG_KIND).filter((t) => axisOf(t.axis) === axis)
  if (!onAxis.length) return []
  const owned = tagsOf(k, state, id).find((t) => t.axis === axis)
  const lord = ev.boss_tag ? onAxis.find((t) => t.id === ev.boss_tag || t.name === ev.boss_tag) : undefined
  const tag = owned?.id ?? lord?.id ?? onAxis[0]!.id
  const fx = [{ kind: TENDENCY_EFFECT, tag }]
  const ctx = effectCtx(k, state, { source: 'builtin', actor: id })
  if (k.effects.validate(fx, ctx).length) return []
  const res = k.effects.resolve(fx, ctx)
  return res.errors.length ? [] : res.changes
}

/** 留一會兒（報告 evergleam.stay）：每個人生命全滿、清掉一個負面狀況（不含 habit:）、沉溺 +N、這一軸的傾向經驗 +1；每一層一次。報告帶觸發點 evergleam_rest（where：layer、zone；EVENTS 3.1）。 */
export function stayDraft(k: Kernel, state: GameState): ReportDraft {
  const h = hereOf(k, state)
  if (!h || h.marker?.mark !== 'r') throw new ActionBlocked('要站在休息室才能留一會兒。')
  const block = stayBlock(state, h)
  if (block) throw new ActionBlocked(block)
  const rules = evRules(k)
  const layer = layerOfHere(state, h.ev)
  const zone = zoneAtLayer(h.ev, layer)
  const changes: Change[] = []
  const lines: string[] = ['你在休息室多留了一會兒。']
  for (const id of partyIds(state)) {
    const a = state.actors[id]!
    const name = nameOf(state, id)
    const part: string[] = []
    const max = k.stats.hasStat('max_hp') ? k.stats.stat(state, id, 'max_hp') : a.hp
    if (max > a.hp) {
      changes.push({ op: 'actor.track', id, track: 'hp', delta: max - a.hp })
      part.push('生命全滿')
    }
    const bad = a.conditions.find((c) => !c.id.startsWith('habit:') && rules.stay.clear.some((p) => c.id.startsWith(p)))
    if (bad) {
      changes.push({ op: 'actor.condition', id, condition: bad.id, remove: true })
      part.push('一個負面狀況散了')
    }
    if (rules.stay.sink > 0) {
      changes.push(...sinkUpChanges(k, state, id, rules.stay.sink))
      part.push(`沉溺 +${rules.stay.sink}`)
    }
    if (rules.stay.tendency > 0) {
      const t = tendencyChanges(k, state, id, h.ev, zone)
      if (t.length) {
        changes.push(...t)
        part.push('傾向長了一點')
      }
    }
    if (part.length) lines.push(`${name}：${part.join('、')}。`)
  }
  changes.push(evergleamChange({ ...readEvergleam(state), run: { ...h.ev, stayed: [...(h.ev.stayed ?? []), layer] } }))
  return draftOf(state, ACTIONS.stay, 'stay', lines.join(''), changes, { lines, triggers: [{ point: 'evergleam_rest', where: { layer, ...(zone ? { zone } : {}) } }] })
}

// ---- 帳 ----

/** 結清帳的第一筆（報告 evergleam.toll）：item 交出那一件、sink 全隊沉溺 +N。 */
export function tollDraft(k: Kernel, state: GameState, how: 'item' | 'sink'): ReportDraft {
  const h = hereOf(k, state)
  if (!h || h.marker?.mark !== 'g') throw new ActionBlocked('要走到閘門上才能結帳。')
  const line = h.ev.toll?.[0]
  if (!line) throw new ActionBlocked('這一層沒有帳要結。')
  if (state.battle) throw new ActionBlocked(BUSY)
  const zone = zoneAtLayer(h.ev, layerOfHere(state, h.ev))
  const amount = zoneOf(k, zone)?.take.leave_toll ?? 2
  const changes: Change[] = []
  let text: string
  if (how === 'item') {
    const block = tollItemBlock(k, state, h.ev)
    if (block) throw new ActionBlocked(block)
    changes.push({ op: 'item', id: line.item, qty: -1 })
    text = `你把${tollName(k, line.item)}交了出去。`
  } else {
    for (const id of partyIds(state)) changes.push(...sinkUpChanges(k, state, id, amount))
    text = `你沒有交出${tollName(k, line.item)}，這一筆記在自己身上：沉溺 +${amount}。`
  }
  const rest = (h.ev.toll ?? []).slice(1)
  const run: EvRun = { ...h.ev }
  if (rest.length) run.toll = rest
  else delete run.toll
  changes.push(evergleamChange({ ...readEvergleam(state), run }))
  const tail = rest.length ? `還有 ${rest.length} 筆帳。` : '這一層的帳都結清了。'
  return draftOf(state, ACTIONS.toll, how, `${text}${tail}`, changes, { lines: [text, tail] })
}

// ---- 做這個功能的行動 ----

/** 做一個格子上的項目（id 是 usesOf 列出來的）。不認得的丟 ActionBlocked；灰掉的照原因丟。 */
export function useHere(k: Kernel, state: GameState, id: string): ReportDraft {
  const cut = id.indexOf(':')
  const kind = cut < 0 ? id : id.slice(0, cut)
  const arg = cut < 0 ? '' : id.slice(cut + 1)
  if (kind === USES.enter && isZone(arg)) return enterDraft(k, state, arg)
  if (id === USES.bell) return bellDraft(k, state)
  if (id === USES.stay) return stayDraft(k, state)
  if (kind === USES.toll && (arg === 'item' || arg === 'sink')) return tollDraft(k, state, arg)
  throw new ActionBlocked(`這裡沒有「${id}」可以做。`)
}

// ---- 報告之前 ----

/** 草稿裡最後一筆 netrun 的 ext 變更的值（網內的一趟的新狀態）；沒有是 null。 */
function netrunValue(draft: ReportDraft): Record<string, unknown> | null {
  const net = [...draft.changes].reverse().find((c) => c.op === 'ext' && c.key === 'netrun')
  return net && isRecord(net.value) ? net.value : null
}

/** 全隊補生命（pct 是 max_hp 的百分比，不寫是補滿）；回傳變更。 */
function healChanges(k: Kernel, state: GameState, pct?: number): Change[] {
  const out: Change[] = []
  for (const id of partyIds(state)) {
    const a = state.actors[id]!
    if (!k.stats.hasStat('max_hp')) continue
    const max = k.stats.stat(state, id, 'max_hp')
    const want = pct === undefined ? max - a.hp : Math.max(1, Math.round((max * pct) / 100))
    const delta = Math.min(want, max - a.hp)
    if (delta > 0) out.push({ op: 'actor.track', id, track: 'hp', delta })
  }
  return out
}

/**
 * 掛點 netrun.descend_block（netrun 宣告；M6-people 寅）：這一層的帳沒結清不能往下一層（CYBERSPACE 8.9）。只管這個功能自己開的那一趟（origin 是永晝園、ref 是這一次的 id）。
 * 取代原本在 report.before 丟 TOLL_BLOCK：格子上的「往下一層」現在直接灰掉並寫這句，不必按下去才知道。
 */
export function descendHold(state: GameState, netRun: { origin?: { by?: unknown; ref?: unknown } }): string | null {
  const ev = readEvergleam(state).run
  if (!ev || netRun.origin?.by !== OWNER || netRun.origin.ref !== ev.id) return null
  return ev.toll?.length ? TOLL_BLOCK : null
}

/**
 * 掛點 report.before：
 *   netrun.enter（這一趟開的）：記地圖與 netrun 的 id；地圖實例的 ext 補 no_live、taint（資料慣例：live 與 netcombat 讀）。
 *   netrun.descend（這一趟開的）：記第幾層、層主的標籤、這一層探索回合的起點。
 *   netrun.use 的休息（湯屋）：生命回滿。
 *   發起戰鬥的那份報告（歡迎回來廳）：全隊生命 +10%（上限內）。
 */
export function beforeReport(k: Kernel, state: GameState, draft: ReportDraft): { changes: Change[]; lines: string[] } | undefined {
  const s = evAfter(state, draft.changes)
  const run = s.run
  if (!run) return undefined
  const nv = netrunValue(draft)
  const mine = !!nv && isRecord(nv.origin) && nv.origin.by === OWNER && nv.origin.ref === run.id
  const out: Change[] = []
  const lines: string[] = []
  if (draft.action === 'netrun.enter' && mine && typeof nv!.map === 'string' && typeof nv!.id === 'string') {
    const open = draft.changes.find((c) => c.op === 'map.open') as { instance?: { id?: string; ext?: Record<string, unknown> } } | undefined
    const inst = open?.instance
    if (inst && typeof inst.id === 'string') out.push({ op: 'map.ext', map: inst.id, value: { ...(inst.ext ?? {}), no_live: true, taint: true } })
    out.push(evergleamChange({ ...s, run: { ...run, map: nv!.map as string, net: nv!.id as string, layer: 1, steps0: 0 } }))
    return { changes: out, lines }
  }
  if (draft.action === 'netrun.descend' && mine && typeof nv!.layer === 'number') {
    const layer = (nv!.layer as number) + 1
    const net = run.map ? netOf(state, run.map) : null
    const lord = net ? placedLord(k, net, net.sheets[nv!.layer as number] ?? '') : null
    const sink = isRecord(nv!.sink) && typeof nv!.sink.steps === 'number' ? (nv!.sink.steps as number) : (run.steps0 ?? 0)
    const next: EvRun = { ...run, layer, steps0: sink, max_layer: Math.max(run.max_layer ?? run.layer, layer) }
    if (lord?.tag) next.boss_tag = lord.tag
    out.push(evergleamChange({ ...s, run: next }))
    return { changes: out, lines }
  }
  if (!run.map) return undefined
  if (draft.action === 'netrun.use' && draft.outcome.result === 'rest') {
    const at = state.maps.at
    const idx = at && at.map === run.map ? layerIndexOf(netOf(state, run.map), at.sheet) : -1
    const zone = idx >= 0 ? zoneAtLayer(run, idx + 1) : null
    if (zoneOf(k, zone)?.give.rest_full_hp) {
      const heal = healChanges(k, state)
      if (heal.length) {
        out.push(...heal)
        lines.push(`${zoneName(k, zone!)}的水把傷口都合上了：生命回滿。`)
      }
    }
  }
  const launch = draft.launch?.find((l) => l.kind === 'battle')
  const link = launch && isRecord(launch.origin) && isRecord(launch.origin.ext) && isRecord(launch.origin.ext.net) ? launch.origin.ext.net : null
  if (link && link.run === run.net && link.map === run.map && typeof link.sheet === 'string') {
    const idx = layerIndexOf(netOf(state, run.map), link.sheet)
    const zone = idx >= 0 ? zoneAtLayer(run, idx + 1) : null
    const pct = zoneOf(k, zone)?.give.battle_hp_pct
    if (pct) {
      const heal = healChanges(k, state, pct)
      if (heal.length) {
        out.push(...heal)
        lines.push(`${zoneName(k, zone!)}給的：全隊生命 +${pct}%。`)
      }
    }
  }
  return out.length || lines.length ? { changes: out, lines } : undefined
}

// ---- 探索回合（湯屋的取）----

/** 掛點 netrun.round：這一層的園區有 step_sink（湯屋）：進這一層以後每累計 every 個探索回合，每個人沉溺 +add。 */
export function roundSink(k: Kernel, state: GameState, run: { origin: Origin; layer: number; sink?: { steps?: unknown } }): Change[] | undefined {
  if (run.origin.by !== OWNER) return undefined
  const ev = readEvergleam(state).run
  if (!ev) return undefined
  const step = zoneOf(k, zoneAtLayer(ev, run.layer + 1))?.take.step_sink
  const steps = typeof run.sink?.steps === 'number' ? run.sink.steps : null
  if (!step || steps === null) return undefined
  const n = steps - (ev.steps0 ?? 0)
  if (n <= 0 || n % step.every !== 0) return undefined
  const out: Change[] = []
  for (const id of partyIds(state)) out.push(...sinkUpChanges(k, state, id, step.add))
  return out
}

// ---- 收尾 ----

/** 掛點 netrun.finish_request：站上出口鈴之後、或打贏接待員（原點守閘門的都處理完了），要求 netrun 以 done 收掉這一趟。 */
export function finishRequest(state: GameState, run: { map: string; layer: number; origin: { by: string } }): true | undefined {
  if (run.origin.by !== OWNER) return undefined
  const ev = readEvergleam(state).run
  if (!ev || ev.map !== run.map) return undefined
  if (ev.leaving === 'bell') return true
  const net = netOf(state, run.map)
  if (!net) return undefined
  const last = net.sheets.length - 1
  return run.layer === last && last >= 0 && guardsDone(net, net.sheets[last]!) ? true : undefined
}

/**
 * 一趟結束時要寫的變更：清掉 run、記 last（M7-gaps-feature 第 5 項）。這時候 sink 的 to 先記現在的沉溺、got 與 lost 先空著：
 * 收尾的那一份報告套用之後（report.after，afterReport）才知道最後的沉溺與這一趟帶走、丟掉的，由 evergleam.end／evergleam.close 補完。
 */
function endChanges(state: GameState, s: EvState, how: EndHow): Change[] {
  const run = s.run
  if (!run) return [evergleamChange({ seq: s.seq })]
  const sink = sinkRows(state, run)
  return [evergleamChange({ seq: s.seq, last: { how, layer: run.layer, max_layer: Math.max(run.max_layer ?? run.layer, run.layer), sink, got: [], lost: [] } })]
}

/** 每個人的沉溺從進場到現在（照現在的隊伍；進場時沒記的人與舊存檔沒有 sink0 的不列）。 */
function sinkRows(state: GameState, run: Pick<EvRun, 'sink0'>): EvLast['sink'] {
  const from = run.sink0
  if (!from) return []
  return partyIds(state).filter((id) => from[id] !== undefined).map((id) => ({ id, name: nameOf(state, id), from: from[id]!, to: state.actors[id]!.sink }))
}

const END_LINE: Record<EndHow, string> = {
  bell: '出口鈴響了：你們出來了，東西都帶著。',
  clear: '接待員為你們散場：出口自動打開，東西都帶著。',
  logout: '你們登出了：這一趟永晝園到這裡為止。',
  defeat: '你們倒在園裡：這一趟永晝園到這裡為止。',
}

/** 這一趟層主那一位的傾向標籤：記著的優先，否則這一趟放在園區那一層守閘門的層主（站在哪一層的先看）。 */
function lordTagOf(k: Kernel, state: GameState, ev: EvRun): { tag: string | null; source: string | null } | null {
  if (ev.boss_tag) return { tag: ev.boss_tag, source: null }
  const net = ev.map ? netOf(state, ev.map) : null
  if (!net) return null
  const here = layerNow(state, ev) - 1
  for (const i of [here, 1, 2]) {
    const lord = net.sheets[i] && i >= 1 && i <= 2 ? placedLord(k, net, net.sheets[i]!) : null
    if (lord) return { tag: lord.tag, source: lord.source }
  }
  return null
}

/** 戰敗的習慣：狀況 habit:<標籤>；標籤不是合格的 id（寫成中文名字）就找同名的傾向標籤的 id，再不行用層主的流竄 AI。 */
function habitCondition(k: Kernel, tag: string | null, source: string | null): string | null {
  if (tag) {
    const direct = conditionId(tag)
    if (direct) return direct
    if (k.content.hasKind(TAG_KIND)) {
      const named = k.content.list<{ id: string; name?: unknown }>(TAG_KIND).find((t) => t.name === tag)
      if (named && conditionId(named.id)) return conditionId(named.id)
    }
  }
  return source ? conditionId(source) : null
}

/**
 * 掛點 activity.end：
 *   netrun（origin 是這一趟）收掉了：done 且是出口鈴 → 出口鈴；done 其餘（打贏接待員、通過出口）→ 通關（散場）；拔線登出 → 結束。
 *   defeat 被接受（那一場戰鬥是這一趟開的）→ 每人沉溺 +1d4＋4＋倒下的 2（核心已經加過的不重複）、主角帶回習慣（habit:<標籤> habit_days 天）、結束。netrun 自己把地圖關掉。
 */
export function onActivityEnd(k: Kernel, state: GameState, kind: string, origin: Origin, outcome: string): ActivityEndReturn | undefined {
  const s = readEvergleam(state)
  const run = s.run
  if (!run) return undefined
  if (kind === ACT_NETRUN) {
    if (origin.by !== OWNER || origin.ref !== run.id) return undefined
    const how: EndHow = outcome === 'done' ? (run.leaving === 'bell' ? 'bell' : 'clear') : 'logout'
    return { changes: endChanges(state, s, how), lines: [END_LINE[how]] }
  }
  if (kind === 'defeat') {
    if (outcome !== 'accept') return undefined
    const link = isRecord(origin.ext) && isRecord(origin.ext.evergleam) ? origin.ext.evergleam : undefined
    if (!link || link.run !== run.id) return undefined
    const rules = evRules(k)
    const [count, sides, plus] = rules.defeat.sink
    const changes: Change[] = []
    const lines = [END_LINE.defeat]
    for (const id of partyIds(state)) {
      const rng = deriveRng(state.rng, `evergleam/${run.id}/defeat/${id}`)
      let roll = plus
      for (let i = 0; i < count; i++) roll += rng.int(1, sides)
      const down = run.downed?.includes(id) ? 0 : rules.defeat.down
      changes.push(...sinkUpChanges(k, state, id, roll + down))
      lines.push(`${nameOf(state, id)}沉溺 +${roll + down}${down === 0 ? `（含倒下的 ${rules.defeat.down}）` : ''}。`)
    }
    const lord = lordTagOf(k, state, run)
    const habit = lord ? habitCondition(k, lord.tag, lord.source) : null
    if (habit && state.pc) {
      changes.push({ op: 'actor.condition', id: state.pc, condition: habit, until: toMinutes(state.time) + rules.defeat.habit_days * DAY_MINUTES })
      lines.push(`帶回了一段不是自己的習慣（${habit.slice('habit:'.length)}），${rules.defeat.habit_days} 天。`)
    }
    return { changes: [...changes, ...endChanges(state, s, 'defeat')], lines }
  }
  return undefined
}

/** 一份報告套用之後（掛點 report.after）：下一層的那份報告後面接一份 evergleam.layer 說這一層的給與取；run 被清掉的那一份後面接 evergleam.end（通關）或 evergleam.close。 */
export function afterReport(k: Kernel, state: GameState, report: Report): ReportDraft[] | undefined {
  if (report.rewind || report.action === ACTIONS.end || report.action === ACTIONS.close || report.action === ACTIONS.layer) return undefined
  const ch = [...report.changes].reverse().find((c) => c.op === 'ext' && c.key === 'evergleam')
  const now = readEvergleam(state)
  if (report.action === 'netrun.descend' && now.run?.map) {
    const layer = layerNow(state, now.run)
    const zone = zoneAtLayer(now.run, layer)
    const rules = evRules(k)
    const name = zone ? zoneName(k, zone) : (rules.layers[layer - 1]?.name ?? `第 ${layer} 層`)
    const lines = [`第 ${layer} 層：${name}。${zone ? (zoneLine(k, zone) ?? '') : ''}${layer === YARD ? '' : layer === ORIGIN ? '原點：只有接待員在等。' : ''}`]
    return [draftOf(state, ACTIONS.layer, 'layer', lines.join(''), [], { lines })]
  }
  if (!ch || !isRecord(ch.value) || ch.value.run !== undefined) return undefined
  const last = readEvergleam({ ext: { evergleam: ch.value } }).last
  if (!last) return undefined
  // 結算（M7-gaps-feature 第 5 項）：最後的沉溺、帶走的、丟掉的；補完之後寫回 last，報告的 data 與 lines 讀同一份
  const done: EvLast = {
    ...last, sink: last.sink.map((x) => ({ ...x, to: state.actors[x.id]?.sink ?? x.to })),
    got: tripGot(k, state, report), lost: reportLost(k, report),
  }
  const lines = [`${END_LINE[last.how]}走到第 ${last.layer} 層。`, ...settleLines(done)]
  const action = last.how === 'clear' ? ACTIONS.end : ACTIONS.close
  const d = draftOf(state, action, last.how, lines.join(''), [evergleamChange({ ...now, last: done })], {
    lines, data: { how: done.how, layer: done.layer, max_layer: done.max_layer, sink: done.sink, got: done.got, lost: done.lost },
  })
  return [d]
}

/** 結算的三句：沒有的那一句不寫。 */
function settleLines(l: Pick<EvLast, 'sink' | 'got' | 'lost'>): string[] {
  const rows = (list: EvItemRow[]): string => list.map((r) => `${r.name}${r.qty > 1 ? ` ×${r.qty}` : ''}`).join('、')
  return [
    ...(l.sink.length ? [`沉溺：${l.sink.map((x) => `${x.name} ${x.from} → ${x.to}`).join('、')}。`] : []),
    ...(l.got.length ? [`帶走：${rows(l.got)}。`] : []),
    ...(l.lost.length ? [`丟掉：${rows(l.lost)}。`] : []),
  ]
}

const rowsOf = (k: Kernel, m: Map<string, number>): EvItemRow[] => [...m.entries()].filter(([, qty]) => qty > 0).sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)).map(([item, qty]) => ({ item, name: itemName(k, item), qty }))

/**
 * 這一趟帶走的：從進園（最近一份 evergleam.enter）到收尾這份報告之間的每一份報告（evergleam.*、netrun.*，以及這一趟裡打的戰鬥的 battle.end：遭遇的戰利品在那裡加進背包）
 * 裡 item 變更的合計（加進背包的減掉交出去、用掉、丟掉的），而且散場時背包裡還有那麼多的。進園之後網內的行程是活動，這一段裡不會有這一趟以外的報告，所以不另外認報告的種類（暫定讀法）。
 */
function tripGot(k: Kernel, state: GameState, ending: Report): EvItemRow[] {
  const reports = state.reports
  let from = -1
  reports.forEach((r, i) => { if (r.action === ACTIONS.enter && !r.retracted) from = i })
  const mine = (from < 0 ? [] : reports.slice(from)).filter((r) => !r.retracted && !r.rewind)
  if (!mine.some((r) => r.id === ending.id)) mine.push(ending)
  const net = new Map<string, number>()
  for (const r of mine) {
    for (const c of r.changes) if (c.op === 'item' && typeof c.id === 'string' && typeof c.qty === 'number') net.set(c.id, (net.get(c.id) ?? 0) + c.qty)
  }
  for (const [id, qty] of net) net.set(id, Math.min(qty, countItem(state.inventory, id)))
  return rowsOf(k, net)
}

/** 收尾這份報告丟掉的：報告裡 item 變更的負數（netrun 戰敗丟的、closeLoss 補丟的都在同一份報告裡）。 */
function reportLost(k: Kernel, report: Report): EvItemRow[] {
  const gone = new Map<string, number>()
  for (const c of report.changes) if (c.op === 'item' && typeof c.id === 'string' && typeof c.qty === 'number' && c.qty < 0) gone.set(c.id, (gone.get(c.id) ?? 0) - c.qty)
  return rowsOf(k, gone)
}

// ---- 戰敗丟東西 ----

interface LootLite {
  kind: string
  id?: string
  qty: number
  name?: string
  goal?: boolean
}

/**
 * 掛點 netrun.close（戰敗）：倒下丟東西 d6 擲到 defeat.loss（預設 1～4）。netrun 自己照 lose_max（預設 1～3）丟、而且帶出來的那一件（goal）一定丟；這裡用 netrun 同一個固定亂數鍵
 * （netrun/<id>/lose/<第幾件>）看每一件的骰面：netrun 丟掉的那幾件（從它回報的 lost 的件數反推它的上限，不比對內容，因為兩件一模一樣的東西分不出哪一件）不再丟，
 * 其餘落在 loss 範圍裡的補丟（背包裡沒有那麼多就拿走剩下的，把 netrun 已經拿走的算進去）。其餘結局不管。
 */
export function closeLoss(k: Kernel, p: { state: GameState; run: { id: string; origin: Origin; loot: unknown[] }; outcome: string; lost?: unknown[] }): { changes: Change[]; lines: string[] } | undefined {
  if (p.outcome !== 'defeat' || p.run.origin.by !== OWNER) return undefined
  const { state } = p
  const rules = evRules(k)
  const loot = p.run.loot.filter(isRecord) as unknown as LootLite[]
  const rolls = loot.map((_, i) => deriveRng(state.rng, `netrun/${p.run.id}/lose/${i}`).int(1, 6))
  const lostN = Array.isArray(p.lost) ? p.lost.length : 0
  // netrun 的丟法：goal 一定丟、其餘擲到不大於它的上限（預設 3）丟；從回報的件數反推上限（沒有符合的當預設）
  const droppedAt = (max: number): boolean[] => loot.map((e, i) => e.goal === true || rolls[i]! <= max)
  let max = 3
  for (let m = 0; m <= 6; m++) {
    if (droppedAt(m).filter(Boolean).length === lostN) {
      max = m
      break
    }
  }
  const byNetrun = droppedAt(max)
  const items = new Map<string, number>()
  let cred = state.money.cred
  let cash = state.money.cash
  const changes: Change[] = []
  const gone = new Map<string, { kind: string; name: string; qty: number }>()
  const take = (e: LootLite, emit: boolean): void => {
    if (e.kind === 'item' && e.id) {
      const have = items.get(e.id) ?? countItem(state.inventory, e.id)
      const n = Math.min(e.qty, have)
      items.set(e.id, have - n)
      if (emit && n > 0) changes.push({ op: 'item', id: e.id, qty: -n })
    } else if (e.kind === 'cred') {
      const n = Math.min(e.qty, cred)
      cred -= n
      if (emit && n > 0) changes.push({ op: 'cred', delta: -n })
    } else if (e.kind === 'cash') {
      const n = Math.min(e.qty, cash)
      cash -= n
      if (emit && n > 0) changes.push({ op: 'cash', delta: -n })
    }
  }
  const [lo, hi] = rules.defeat.loss
  loot.forEach((e, i) => {
    if (byNetrun[i]) {
      take(e, false)
      return
    }
    if (rolls[i]! < lo || rolls[i]! > hi) return
    take(e, true)
    const name = e.kind === 'item' ? (e.name ?? e.id ?? '') : (e.name ?? e.kind)
    const row = gone.get(`${e.kind}:${name}`) ?? { kind: e.kind, name, qty: 0 }
    row.qty += e.qty
    gone.set(`${e.kind}:${name}`, row)
  })
  const text = [...gone.values()].map((r) => (r.kind === 'item' ? `${r.name}${r.qty > 1 ? ` ×${r.qty}` : ''}` : `${r.name}（${r.qty}）`))
  return gone.size ? { changes, lines: [`永晝園的水退得很快，又沖走了：${text.join('、')}。`] } : undefined
}

