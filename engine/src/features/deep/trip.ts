// L6 功能 deep 的一趟潛水：開始、進一個海域、海域的最後（三選一）、浮點、收尾（CYBERSPACE 8.6 節；dev/adr/0021 W64）。
//
// 一趟潛水由 state.ext.deep.run 表示（有它活動 deep 就進行中）。每個海域開一次 netrun（活動 netrun，origin.by 是 deep，origin.ref 是這一趟的 id，
// origin.ext.deep 帶海域、海況、深度、首領：遭遇、戰鬥、收尾都認它）。netrun 本身的東西（圖、遭遇、檔案庫、閘門、拔線、安全點的位置）都是它的；這個功能補：
//   進一個海域  報告 deep.sea（開始）、deep.choice（跟著海流）：擲海域 d8、海況 d8、首領 d6，記進 run，帶觸發點 deep_sea，launch netrun
//   浮點        區的 handled: ['b']：netrun 不列安全點的用途，由這裡列「從浮點上浮」（k.grid.usesOf）；站上去報告 deep.surface，要求 netrun 以 done 收掉（netrun.finish_request）
//               第二層的浮點在首領之後才接得上外面（守閘門的那一場還沒處理完時列出來但擋下）
//   海域的最後  第二層的閘門過了 = 海流：netrun 以 done 收掉，run.pending 記 'current'；三選一（上浮、跟著海流、去群落、回渡口、往更深處）是 deepView.options 與 useDeep（不在格子上）
//               往更深處（0ct；SPEC-0cl-sea 決定 9）：內容有無燈海（net_site 的 colony.deep）、主角沉溺到 colony_rule.deep_sink（預設 100）才列（隊友不看）；launch colony { deep: true, back: 'deep' }，回來還在三選一
//   收尾        上浮（浮點或三選一的上浮）、拔線登出、戰敗被接受、三選一的「回渡口」（colony；人不登出，launch 渡口 { from: 'deep' }）：清掉 run、記 last；run 清掉的那一份報告之後接一份 deep.end
// 和別的功能的交界只認名字與格式：活動 colony（沒有人登記就不列「去群落」「回渡口」「往更深處」）、net_site 的 colony.axis、colony.wall 與 colony.deep、colony_rule 的 deep_sink、netrun 的活動與掛點、地圖實例的 ext.net。

import type { ActivityEndReturn, Change, GameState, GridCtx, GridUse, Kernel, MarkerDef, Origin, Report, ReportDraft } from '../../core'
import { ActionBlocked, gridHere, isRecord, sinkUpChanges, entryWho } from '../../core'
import type { DeepLast, DeepRun, DeepState, EndHow } from './model'
import {
  ACTIONS, ACT_COLONY, ACT_DIVE, ACT_NETRUN, COLONY_RULE_KIND, DAY_MINUTES, DEFAULT_DEEPER_SINK, EXT, FLAG_WALL, ORIGIN_BY, SITE_KIND, TRIGGER_SEA, USES,
  axisOf, deepAfter, deepChange, deepRules, effectsOf, isInt, nowOf, partyIds, readDeep, seaById,
} from './model'
import { netrunLaunch, rollSea, seasLeft } from './seas'
import type { SeaRoll } from './seas'
import { terrainBefore } from './terrain'
import { draftOf, rngStep } from './util'

/** 一趟潛水進行中放行的 doing 前綴：這個功能自己的報告、網內的一趟與走格子、群落（去群落的入口）、戰鬥與戰鬥結束的結算、事件、戰敗的選擇、成人場景、自由行動。 */
export const DEEP_ALLOW: readonly string[] = [
  'commit:deep.', 'commit:netrun.', 'netrun.start', 'colony.start', 'commit:colony.', 'grid.', 'commit:grid.',
  'battle.', 'commit:battle.', 'chain:battle_end', 'battle.retry', 'event.start', 'commit:event.', 'commit:defeat.', 'scene.start', 'commit:scene.', 'chain:free_action',
]

const BUSY = '正在戰鬥，先把這一場打完。'

/** 地圖實例的 ext.net 裡這個功能讀的那幾塊（netrun 寫、只讀格式）：每層的圖（順序）與每層的遭遇節點。 */
function netOf(state: GameState, map: string): { sheets: string[]; foes: Record<string, Record<string, { gate?: boolean; done?: boolean }>> } | null {
  const net = state.maps.instances[map]?.ext?.net
  if (!isRecord(net) || !isRecord(net.graph) || !isRecord(net.foes)) return null
  return { sheets: Object.keys(net.graph), foes: net.foes as Record<string, Record<string, { gate?: boolean; done?: boolean }>> }
}

/** 站的這一層的守閘門的那一場（首領）還沒處理完。 */
export function bossAlive(state: GameState, map: string, sheet: string): boolean {
  const net = netOf(state, map)
  if (!net) return false
  return Object.values(net.foes[sheet] ?? {}).some((f) => f.gate === true && f.done !== true)
}

/** 這一層是海域的最後一層。 */
export function isLastSheet(state: GameState, map: string, sheet: string): boolean {
  const net = netOf(state, map)
  return !!net && net.sheets[net.sheets.length - 1] === sheet
}

/** 現在是第幾層（從 1 數）：站在這一趟的地圖上就看圖的順序，否則是記著的。 */
export function layerOf(state: GameState, run: DeepRun): number {
  const at = state.maps.at
  const net = run.map && at && at.map === run.map ? netOf(state, run.map) : null
  const i = net && at ? net.sheets.indexOf(at.sheet) : -1
  return i >= 0 ? i + 1 : run.layer
}

// ---- 一個海域的報告 ----

/** 進一個海域的說明句。 */
function seaLines(k: Kernel, run: DeepRun, roll: SeaRoll): string[] {
  const fx = roll.state.effects
  const lines = [`第 ${run.depth} 個海域：${roll.sea.name}。海況：${roll.state.name ?? roll.state.id}。`]
  if (fx.event) lines.push('有一個流竄 AI 從海域旁邊路過；牠不是敵人。')
  if (fx.person) lines.push('第一層多了一個人：另一個潛水的人。')
  if (fx.boss) lines.push('鯨在遠處唱歌：這個海域的首領固定是鯨落。')
  if (fx.dream_rain) lines.push('夢雨下著：每一場遭遇多一隻浮游的殘夢，每個沉積多一份夢的樣本。')
  if (fx.float_first) lines.push('潮間：第一層一定有浮點。')
  if (fx.grade_plus) lines.push('牆在震：這個海域裡的敵人強了一級，首領多掉一件。')
  if (fx.sink_plus || fx.sediment_plus) lines.push(`漲潮：事件與快感給的沉溺多 +${fx.sink_plus ?? 0}，每個沉積多擲 ${fx.sediment_plus ?? 0} 次。`)
  void k
  return lines
}

/** 把一個海域寫進 run（從頭開始或跟著海流）：回傳新的 run。base 是舊的 run（跟著海流時；它的欄位原樣留著，地形的記錄由八個海域那一張管）。 */
function runFor(roll: SeaRoll, o: { id: string; since: number; depth: number; seas: readonly string[]; base?: DeepRun }): DeepRun {
  const base = { ...(o.base ?? {}) } as DeepRun
  delete base.pending
  delete base.leaving
  delete base.map
  delete base.net
  return {
    ...base, id: o.id, since: o.since, depth: o.depth, seas: [...o.seas, roll.sea.id], sea: roll.sea.id, state: roll.state.id, layer: 1,
    boss: roll.boss, float1: roll.float1, seed: roll.seed,
  }
}

function seaReport(k: Kernel, state: GameState, d: DeepState, run: DeepRun, roll: SeaRoll, action: string, result: string, head: string[], extra: Change[]): ReportDraft {
  const rules = deepRules(k)
  const lines = [...head, ...seaLines(k, run, roll)]
  return draftOf(state, action, result, lines.join(''), [...extra, deepChange({ ...d, run }), rngStep], {
    lines, launch: [netrunLaunch(rules, run, roll.sea)],
    triggers: [{ point: TRIGGER_SEA, where: { face: 'net', region: String(rules.region.id ?? 'deep'), sea: run.sea, state: run.state, depth: run.depth, ...(roll.state.effects.event ? { passing_ai: true } : {}) } }],
  })
}

// ---- 開始：活動 deep ----

/** 活動 deep 的 start：setup { from: 'wall' }（沒有渡口的內容時，過牆直接進來）或 { from: 'colony' }（從渡口潛入：新的一趟，深度 1）。開一趟、擲第一個海域、發 netrun。 */
export function startTrip(k: Kernel, state: GameState, setup: unknown, _origin: Origin): ReportDraft[] {
  const s = isRecord(setup) ? setup : {}
  if (s.from !== 'wall' && s.from !== 'colony') throw new ActionBlocked("深海現在只從牆或渡口進來（setup.from 要是 'wall' 或 'colony'）。")
  const d = readDeep(state)
  if (d.run) throw new ActionBlocked('你已經在深海裡了。')
  if (state.battle) throw new ActionBlocked(BUSY)
  const rules = deepRules(k)
  const id = `d${d.seq + 1}`
  const roll = rollSea(k, state, rules, id, 1, [])
  if (!roll) throw new ActionBlocked('深海裡沒有可以去的海域（內容裡沒有海域，或對應的流竄 AI 都被內容篩選關掉了）。')
  const run = runFor(roll, { id, since: nowOf(state), depth: 1, seas: [] })
  const changes: Change[] = []
  const head = [s.from === 'colony' ? '你們從渡口潛進深海。' : '你們穿過了牆，落進深海。']
  // 過牆的標記：wreck 已經立了；直接 launch 進來的（測試、之後的入口）補立
  if (state.flags[FLAG_WALL] !== true) changes.push({ op: 'flag', key: FLAG_WALL, value: true })
  const next: DeepState = { seq: d.seq + 1 }
  return [seaReport(k, state, next, run, roll, ACTIONS.sea, 'enter', head, changes)]
}

// ---- 三選一 ----

export type ChoiceId = 'surface' | 'current' | 'colony' | 'ferry' | 'deeper'

export interface ChoiceOption {
  id: ChoiceId
  /** 對應的行動 id（USES） */
  use: string
  name: string
  block: string | null
}

/** 這個海域那一軸有沒有群落（net_site 有 colony.axis 對得上；沒有 net_site 這個種類當沒有）。 */
export function colonySite(k: Pick<Kernel, 'content'>, axis: string): string | null {
  const want = axisOf(axis)
  if (want === null || !k.content.hasKind(SITE_KIND)) return null
  for (const e of k.content.list<{ id: string; colony?: unknown }>(SITE_KIND)) {
    if (isRecord(e.colony) && axisOf(e.colony.axis) === want) return e.id
  }
  return null
}

/** 有沒有渡口（net_site 有 colony.wall: true；沒有 net_site 這個種類當沒有）。 */
export function ferrySite(k: Pick<Kernel, 'content'>): string | null {
  if (!k.content.hasKind(SITE_KIND)) return null
  for (const e of k.content.list<{ id: string; colony?: unknown }>(SITE_KIND)) if (isRecord(e.colony) && e.colony.wall === true) return e.id
  return null
}

/** 有沒有無燈海（net_site 有 colony.deep: true；沒有 net_site 這個種類當沒有；0ct）。 */
export function deeperSite(k: Pick<Kernel, 'content'>): string | null {
  if (!k.content.hasKind(SITE_KIND)) return null
  for (const e of k.content.list<{ id: string; colony?: unknown }>(SITE_KIND)) if (isRecord(e.colony) && e.colony.deep === true && e.colony.wall !== true) return e.id
  return null
}

/** 「往更深處」要的沉溺：colony_rule/default 的 deep_sink（群落那邊開門時查的同一個數字）；沒寫或格式不對是 100。 */
export function deeperSink(k: Pick<Kernel, 'content'>): number {
  const e = k.content.hasKind(COLONY_RULE_KIND) ? k.content.get<{ id: string; deep_sink?: unknown }>(COLONY_RULE_KIND, 'default') : undefined
  return e && isInt(e.deep_sink) && e.deep_sink >= 0 && e.deep_sink <= 100 ? e.deep_sink : DEFAULT_DEEPER_SINK
}

/**
 * 現在的三選一（海域走完、等著選才有；其他時候是空的）。去群落：沒有人登記活動 colony、或這一軸沒有群落，就不列。
 * 回渡口：有登記活動 colony 而且內容裡有渡口時，每個海域都列、不看軸、不查沉溺（過牆時查過了）。
 * 往更深處：有登記活動 colony、內容裡有無燈海，而且主角的沉溺到 deeperSink 時才列（SPEC-0cl-sea 決定 9；隊友不看：夥伴到 100 會離隊，v0.1.7 決定 8；不到的時候不列、不灰掉）。
 */
export function optionsOf(k: Kernel, state: GameState): ChoiceOption[] {
  const run = readDeep(state).run
  if (!run || run.pending !== 'current') return []
  const rules = deepRules(k)
  const busy = state.battle ? BUSY : null
  const left = seasLeft(k, state, run.seas)
  const out: ChoiceOption[] = [
    { id: 'surface', use: USES.surface, name: '上浮', block: busy },
    { id: 'current', use: USES.current, name: '跟著海流往下', block: busy ?? (left.length ? null : `八個海域你們都走過了：海流只通往更深的地方，要你自己的沉溺到 ${deeperSink(k)} 才走得進去。`) },
  ]
  const sea = seaById(k, run.sea)
  if (k.activity.get(ACT_COLONY) && sea && colonySite(k, sea.axis)) {
    const lacking = partyIds(state).filter((id) => (state.actors[id]?.sink ?? 0) < rules.colony_sink)
    out.push({ id: 'colony', use: USES.colony, name: '去群落', block: busy ?? (lacking.length ? `沉溺要到 ${rules.colony_sink}：${lacking.map((id) => entryWho(state, id)).join('、')}還不夠。` : null) })
  }
  if (k.activity.get(ACT_COLONY) && ferrySite(k)) out.push({ id: 'ferry', use: USES.ferry, name: '回渡口', block: busy })
  if (k.activity.get(ACT_COLONY) && deeperSite(k)) {
    const min = deeperSink(k)
    const who = state.pc ? [state.pc] : partyIds(state)   // 和群落開門時查的同一個人（colony/visit.ts 的 lackingOf）
    if (who.every((id) => (state.actors[id]?.sink ?? 0) >= min)) out.push({ id: 'deeper', use: USES.deeper, name: '往更深處', block: busy })
  }
  return out
}

/** 做三選一（報告 deep.choice）。不成立丟 ActionBlocked。 */
export function choiceDraft(k: Kernel, state: GameState, id: ChoiceId): ReportDraft {
  const d = readDeep(state)
  const run = d.run
  if (!run) throw new ActionBlocked('現在不在深海裡。')
  if (run.pending !== 'current') throw new ActionBlocked('這個海域還沒走完：要走到最後一層的閘門、過了海流才能選。')
  const opt = optionsOf(k, state).find((o) => o.id === id)
  if (!opt) throw new ActionBlocked(id === 'colony' ? '這裡沒有通往群落的路。' : id === 'ferry' ? '這裡沒有通往渡口的路。' : id === 'deeper' ? '海流底下沒有你們走得進去的路。' : `沒有「${id}」這個選擇。`)
  if (opt.block) throw new ActionBlocked(opt.block)
  const rules = deepRules(k)
  if (id === 'surface') {
    const lines = ['你們沒有再往下，抓住上浮的纜，水面在頭頂亮起來：東西都帶著。']
    return draftOf(state, ACTIONS.choice, 'surface', lines.join(''), endChanges(state, d, 'surface'), { lines })
  }
  if (id === 'ferry') {
    const lines = ['你們沿著海流旁的路走回渡口：這一趟潛水在這裡收尾，東西都帶在身上。']
    return draftOf(state, ACTIONS.choice, 'ferry', lines.join(''), endChanges(state, d, 'colony'), {
      lines, launch: [{ kind: ACT_COLONY, setup: { from: 'deep' }, origin: { by: ORIGIN_BY, ref: run.id } }],
    })
  }
  if (id === 'deeper') {
    const lines = ['你們鬆開海流，往它底下更暗的地方沉下去。']
    return draftOf(state, ACTIONS.choice, 'deeper', lines.join(''), [], {
      lines, launch: [{ kind: ACT_COLONY, setup: { deep: true, back: 'deep' }, origin: { by: ORIGIN_BY, ref: run.id } }],
    })
  }
  if (id === 'colony') {
    const sea = seaById(k, run.sea)!
    const lines = [`你們走進海流旁邊那條固定的路，通往${sea.name}那一軸的群落。`]
    return draftOf(state, ACTIONS.choice, 'colony', lines.join(''), [], {
      lines, launch: [{ kind: ACT_COLONY, setup: { axis: axisOf(sea.axis), back: 'deep' }, origin: { by: ORIGIN_BY, ref: run.id } }],
    })
  }
  const roll = rollSea(k, state, rules, run.id, run.depth + 1, run.seas)
  if (!roll) throw new ActionBlocked('沒有下一個海域可以去。')
  const next = runFor(roll, { id: run.id, since: run.since, depth: run.depth + 1, seas: run.seas, base: run })
  return seaReport(k, state, d, next, roll, ACTIONS.choice, 'current', ['你們跟著海流往下。'], [])
}

// ---- 浮點 ----

/** 站在浮點上現在能不能上浮；能是 null。 */
export function floatBlock(state: GameState, sheet?: string): string | null {
  const run = readDeep(state).run
  if (!run) return '現在不在深海裡。'
  if (state.battle) return BUSY
  if (run.leaving) return '這一趟正在收尾。'
  if (run.pending || !run.map) return '這個海域已經走完了。'
  const at = sheet ?? state.maps.at?.sheet
  if (at && isLastSheet(state, run.map, at) && bossAlive(state, run.map, at)) return '這個海域的首領還在：要先打倒它，浮點才接得上外面。'
  return null
}

/** 站上浮點上浮（報告 deep.surface）：要求 netrun 以 done 收掉這一趟（免檢定登出，東西全帶）。不成立丟 ActionBlocked。 */
export function floatDraft(k: Kernel, state: GameState): ReportDraft {
  const d = readDeep(state)
  const g = gridHere(k, state)
  const run = d.run
  const marker = g?.sheet.markerAt(g.at.x, g.at.y)
  if (!run || !run.map || !g || g.at.map !== run.map || !marker || marker.mark !== 'b') throw new ActionBlocked('要站在浮點上。')
  const block = floatBlock(state, g.at.sheet)
  if (block) throw new ActionBlocked(block)
  const lines = ['你站上浮點，不必檢定：纜把你們一起往上拉，東西都帶著。']
  return draftOf(state, ACTIONS.surface, 'float', lines.join(''), [deepChange({ ...d, run: { ...run, leaving: 'surface' } })], { lines })
}

/** k.grid.usesOf：站在這一趟的地圖的浮點（標記 b）上，列「從浮點上浮」。 */
export function usesOf(_k: Kernel, ctx: GridCtx, marker: MarkerDef): GridUse[] {
  if (marker.mark !== 'b') return []
  const run = readDeep(ctx.state).run
  if (!run?.map || run.map !== ctx.at.map) return []
  return [{ id: USES.surface, name: '從浮點上浮', block: floatBlock(ctx.state, ctx.at.sheet) }]
}

/** 做這個功能的行動：id 是 deep.surface（站在浮點上）、deep.current、deep.colony、deep.ferry、deep.deeper（三選一；三選一的上浮是 deep.choice，id 也用 deep.surface）。 */
export function useDeep(k: Kernel, state: GameState, id: string): ReportDraft {
  const run = readDeep(state).run
  if (id === USES.surface) return run?.pending === 'current' ? choiceDraft(k, state, 'surface') : floatDraft(k, state)
  if (id === USES.current) return choiceDraft(k, state, 'current')
  if (id === USES.colony) return choiceDraft(k, state, 'colony')
  if (id === USES.ferry) return choiceDraft(k, state, 'ferry')
  if (id === USES.deeper) return choiceDraft(k, state, 'deeper')
  throw new ActionBlocked(`沒有「${id}」這件事。`)
}

// ---- 收尾 ----

/** 一趟結束時要寫的變更：清掉 run、記 last。 */
export function endChanges(state: GameState, d: DeepState, how: EndHow): Change[] {
  const run = d.run
  const next: DeepState = { seq: d.seq, ...(d.marks ? { marks: d.marks } : {}) }
  if (run) next.last = { how, depth: run.depth, seas: [...run.seas], since: run.since }
  void state
  return [deepChange(next)]
}

const END_LINE: Record<EndHow, string> = {
  surface: '你們上浮了：這一趟潛水結束，東西都帶出來了。',
  logout: '你們離開了深海：這一趟潛水結束。',
  defeat: '你們倒在深海裡：這一趟潛水到這裡為止。',
  colony: '你們回到了渡口：這一趟潛水到這裡收尾，東西都帶在身上，人沒有登出。',
}

/** 掛點 netrun.finish_request：站上浮點之後，要求 netrun 以 done 收掉這一趟。 */
export function finishRequest(state: GameState, run: { map: string; origin: { by: string } }): true | undefined {
  const r = readDeep(state).run
  return run.origin.by === ORIGIN_BY && r?.leaving === 'surface' && r.map === run.map ? true : undefined
}

/**
 * 掛點 activity.end：
 *   netrun（origin 是這一趟）收掉了：站上浮點收的 → 上浮；走完最後一層的閘門 → 海流，等著三選一；其餘（拔線、登出）→ 結束。
 *   defeat 被接受（那一場戰鬥是這一趟開的）→ 每個人沉溺 +down_sink、主角帶回一段習慣（habit:<標籤> habit_days 天）、結束。netrun 自己把地圖關掉。
 *   colony（從群落回來）→ 還在三選一。
 */
export function onActivityEnd(k: Kernel, state: GameState, kind: string, origin: Origin, outcome: string): ActivityEndReturn | undefined {
  const d = readDeep(state)
  const run = d.run
  if (!run) return undefined
  if (kind === ACT_NETRUN) {
    if (origin.by !== ORIGIN_BY || origin.ref !== run.id) return undefined
    if (outcome === 'done' && run.leaving === 'surface') return { changes: endChanges(state, d, 'surface'), lines: [END_LINE.surface] }
    if (outcome === 'done') {
      const next = { ...run, pending: 'current' as const, layer: 2 }
      delete next.map
      delete next.net
      delete next.leaving
      const lines = ['穿過了最後的閘門：海流在這裡分岔。']
      return { changes: [deepChange({ ...d, run: next })], lines }
    }
    return { changes: endChanges(state, d, 'logout'), lines: [END_LINE.logout] }
  }
  if (kind === 'defeat') {
    if (outcome !== 'accept') return undefined
    const link = isRecord(origin.ext) && isRecord(origin.ext.deep) ? origin.ext.deep : undefined
    if (!link || link.run !== run.id) return undefined
    const rules = deepRules(k)
    const changes: Change[] = []
    // 因過載倒下的人，核心的戰後結算已經替他們加過 +2（run.downed）：不再加 down_sink（照永晝園的寫法；裁決 1）；其餘的人照 down_sink，不受 hit_cap 管（戰敗結算）
    const added: Record<string, number> = {}
    for (const id of partyIds(state)) {
      const n = run.downed?.includes(id) ? 0 : rules.down_sink
      added[id] = n
      if (n > 0) changes.push(...sinkUpChanges(k, state, id, n))
    }
    const habit = isRecord(origin.ext) && typeof origin.ext.habit === 'string' ? origin.ext.habit : seaById(k, run.sea)?.habit
    const lines = [END_LINE.defeat, ...(Object.values(added).some((n) => n > 0) ? [`沉溺 +${rules.down_sink}${run.downed?.length ? '（已經因過載倒下的人不重複加）' : ''}。`] : [])]
    if (habit && state.pc) {
      changes.push({ op: 'actor.condition', id: state.pc, condition: `habit:${habit}`, until: nowOf(state) + rules.habit_days * DAY_MINUTES })
      lines.push(`帶回了一段不是自己的習慣（${habit}），${rules.habit_days} 天。`)
    }
    return { changes: [...changes, ...endChanges(state, d, 'defeat')], lines }
  }
  if (kind === ACT_COLONY && origin.by === ORIGIN_BY && origin.ref === run.id) {
    return { changes: [], lines: ['你們從群落回到了海流旁：上浮、往下、再去一次，還是這三個選擇。'] }
  }
  return undefined
}

/** 一份報告套用之後（掛點 report.after）：run 被清掉的那一份（上浮、登出、戰敗）後面接一份 deep.end，說這一趟走到哪。 */
export function afterReport(state: GameState, report: Report): ReportDraft[] | undefined {
  if (report.rewind || report.action === ACTIONS.end) return undefined
  const ch = [...report.changes].reverse().find((c) => c.op === 'ext' && c.key === EXT)
  if (!ch || !isRecord(ch.value) || ch.value.run !== undefined) return undefined
  const parsed = readDeep({ ext: { [EXT]: ch.value } })
  const last: DeepLast | undefined = parsed.last
  // 這一份 last 已經發過 deep.end：別的報告原樣帶著它寫 ext.deep（SKIN 店重設化身、換回）不再接一份假的
  if (!last || last.reported) return undefined
  const lines = [`${END_LINE[last.how]}深度 ${last.depth}，走過 ${last.seas.length} 個海域。`]
  return [draftOf(state, ACTIONS.end, last.how, lines.join(''), [deepChange({ ...readDeep(state), last: { ...last, reported: true } })], { lines })]
}

// ---- 報告之前 ----

/**
 * 掛點 report.before：
 *   netrun.enter（這一趟開的）：記地圖與 netrun 的 id；netrun.descend：記第幾層。
 *   （海況「漲潮」的 sink_plus 不在這裡：事件給的沉溺每一筆多 +N 改由 netrun.event_sink 回答，netrun 先加再夾在 hit_cap；快感傷害的那一份在戰鬥裡，battle.ts。）
 */
function ownBefore(state: GameState, draft: ReportDraft): { changes: Change[]; lines: string[] } | undefined {
  const d = deepAfter(state, draft.changes)
  const run = d.run
  if (!run) return undefined
  const out: Change[] = []
  const lines: string[] = []
  const net = [...draft.changes].reverse().find((c) => c.op === 'ext' && c.key === 'netrun')
  const nv = net && isRecord(net.value) ? net.value : null
  const mine = !!nv && isRecord(nv.origin) && nv.origin.by === ORIGIN_BY && nv.origin.ref === run.id
  if (draft.action === 'netrun.enter' && mine && typeof nv!.map === 'string' && typeof nv!.id === 'string') {
    out.push(deepChange({ ...d, run: { ...run, map: nv!.map, net: nv!.id, layer: 1 } }))
  } else if (draft.action === 'netrun.descend' && mine && typeof nv!.layer === 'number') {
    out.push(deepChange({ ...d, run: { ...run, layer: nv!.layer + 1 } }))
  }
  return out.length ? { changes: out, lines } : undefined
}

/** 掛點 netrun.event_sink：這一趟有海況「漲潮」（sink_plus）時，事件給的沉溺每一筆多 +N（netrun 把總和夾在 hit_cap）。 */
export function eventSinkPlus(k: Kernel, state: GameState): { plus: number; label: string } | undefined {
  const run = readDeep(state).run
  const plus = run ? (effectsOf(deepRules(k), run).sink_plus ?? 0) : 0
  return plus > 0 ? { plus, label: '漲潮' } : undefined
}

/**
 * 掛點 report.before：deep 自己的（記地圖與第幾層、漲潮）和八種地形的（terrain.ts）。
 * 同一個掛點的處理函式彼此看不到對方回的變更（核心先全部跑完才接上），而兩邊都要寫 state.ext.deep，所以合成一個處理函式：
 * 地形看的是接上 deep 自己的變更之後的草稿，它寫的那一筆 ext.deep 是最後一筆、帶著 deep 自己的改動。
 */
export function beforeReport(k: Kernel, state: GameState, draft: ReportDraft): { changes: Change[]; lines: string[] } | undefined {
  const own = ownBefore(state, draft)
  const terrain = terrainBefore(k, state, own ? { ...draft, changes: [...draft.changes, ...own.changes] } : draft)
  if (!own && !terrain) return undefined
  return { changes: [...(own?.changes ?? []), ...(terrain?.changes ?? [])], lines: [...(own?.lines ?? []), ...(terrain?.lines ?? [])] }
}

export { ACT_DIVE }
