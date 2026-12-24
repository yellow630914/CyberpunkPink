// L6 功能 deep 的八種地形（M6-deep-seas；CYBERSPACE 8.6 節「地形與危險」；dev/adr/0021 W66；dev/work/M6-deep-seas.md）。
//
// 地形是 deep_sea.terrain 的八個鍵（值是 true）；每一種只在那個海域的兩層生效，離開海域時清掉那個海域記的東西（塑形的累計除外）。
// 數字在 deep_rule.terrain（TerrainRules，資料蓋在預設上）。這個檔不 import 別的功能：
//   一層開始／結束、離開海域  report.before（trip.ts 的 beforeReport 合在 deep 自己的後面一起回）看這一份報告（netrun.enter、netrun.descend 是這一趟自己的 netrun；run 變了海域、被清掉、去群落＝離開）
//   戰鬥                      掛點 battle.start／round.start／moved、修正 hit／decay、k.battle.onEnd；只認這一趟開的戰鬥（origin.ext.net.map 是這一趟的地圖）
//   檢定                      k.stats.addCheckModifier（換裝的表演與社交）
//   走格子                    k.grid.onEnter（鏡面：走過鏡面的鏈路擲 d6，多一場倒影；用 GridEffect.launch 開一場戰鬥，origin.ext.net 照 netrun 開戰的格式）
//   視野                      netrunSetup 的 region.sight（seas.ts）
// 狀態（state.ext.deep；只經由報告的 ext 變更寫）：
//   run.tether    [甲, 乙]：這一層繫在一起的兩個人（角色 id）
//   run.call      { ids }：這一層被聲音帶走的人（第一場戰鬥不在場）
//   run.costume   { 角色 id: { style, value } }：臨時外觀（只在這個迴廊；甲板的 SKIN 不動）
//   run.mirror    { 圖的 id: [[甲端節點, 乙端節點], …] }：鏡面的鏈路
//   run.left      離開海域的效果已經做過了（去群落之後再離開不再做第二次）
//   marks         { 角色 id: [每一處外觀的文字] }：塑形的累計（DeepState.marks，一趟結束也留著）
// 入口（匯出純函式，回傳報告草稿；不成立丟 ActionBlocked）：resetShapeDraft（deep.reset_shape，SKIN 店）、changeBackDraft（deep.change_back）。

import type { ActorId, BattleRun, BattleState, BattleUnit, Change, GameState, GridEffect, Kernel, Launch, ModQuery, ReportDraft, RollPart } from '../../core'
import { ActionBlocked, clone, deriveRng, distance, isRecord, onField, rollCheck, sinkUpChanges, spendExplore, entryWho } from '../../core'
import type { DeepRun, DeepState, TerrainKey, TerrainRules } from './model'
import { ACTIONS, ORIGIN_BY, OWNER, deepAfter, deepChange, deepRules, effectsOf, gradeAt, isInt, isText, mirrorFoeAt, partyIds, readDeep, seaById, terrainKeys } from './model'
import { draftOf, rngStep } from './util'

const BUSY = '正在戰鬥，先把這一場打完。'
/** 地形記在 run 上的欄位：離開海域時清掉。 */
export const TERRAIN_RUN_FIELDS = ['tether', 'call', 'costume', 'mirror', 'left'] as const
export const TERRAIN_ACTIONS = { reset: 'deep.reset_shape', back: 'deep.change_back' } as const
/** 戰鬥的 origin.ext 記「這一場有人被呼名帶走了」的鍵（戰鬥結束時清掉 run.call）。 */
const CALLED_KEY = 'deep_terrain'
const SOURCE = 'deep'

// ---- 讀 ----

/** 這個海域有哪幾種地形。 */
export const terrainOf = (k: Pick<Kernel, 'content'>, run: Pick<DeepRun, 'sea'> | null | undefined): TerrainKey[] => (run ? terrainKeys(seaById(k, run.sea)) : [])

/** run 的任意欄位（DeepRun 的地形欄位是 [field: string]: unknown）。 */
type Fields = { [field: string]: unknown }

const strs = (v: unknown): string[] => (Array.isArray(v) ? v.filter(isText) : [])

/** 這一層繫在一起的兩個人（沒有是 null）。 */
export function tetherOf(run: Fields | null | undefined): [ActorId, ActorId] | null {
  const t = strs(run?.tether)
  return t.length === 2 && t[0] !== t[1] ? [t[0]!, t[1]!] : null
}

/** 這一層被聲音帶走、第一場戰鬥不在場的人。 */
export const calledOf = (run: Fields | null | undefined): ActorId[] => (isRecord(run?.call) ? strs(run!.call.ids) : [])

export interface Costume {
  style: string
  value: number
}
/** 一個人身上這一層的臨時外觀（沒有是 null）。 */
export function costumeOf(run: Fields | null | undefined, actor: string): Costume | null {
  const c = isRecord(run?.costume) ? run!.costume[actor] : undefined
  return isRecord(c) && isText(c.style) && isInt(c.value) ? { style: c.style, value: c.value } : null
}

/** 鏡面的鏈路：圖的 id → 每一條的兩端節點 id。 */
export function mirrorOf(run: Fields | null | undefined): Record<string, Array<[string, string]>> {
  const out: Record<string, Array<[string, string]>> = {}
  if (!isRecord(run?.mirror)) return out
  for (const [sheet, list] of Object.entries(run!.mirror)) {
    if (!Array.isArray(list)) continue
    const pairs = list.filter((p): p is [string, string] => Array.isArray(p) && p.length === 2 && isText(p[0]) && isText(p[1]))
    if (pairs.length) out[sheet] = pairs
  }
  return out
}

const gradeOf = (k: Kernel, run: DeepRun): number => {
  const rules = deepRules(k)
  return Math.min(5, gradeAt(rules, run.depth) + (effectsOf(rules, run).grade_plus ?? 0))
}

/** 這一趟現在這個等級的 DC（檢定的「DC 照等級」：區的 dc 表，I～V）。 */
export function terrainDc(k: Kernel, run: DeepRun): number {
  const dc = deepRules(k).region.dc
  const table = Array.isArray(dc) && dc.length > 0 && dc.every(isInt) ? (dc as number[]) : [10, 13, 16, 19, 22]
  return table[Math.min(table.length, Math.max(1, gradeOf(k, run))) - 1]!
}

// ---- 這一趟開的戰鬥 ----

interface Fight {
  d: DeepRun
  keys: TerrainKey[]
}

/** 這一場是這一趟開的、而且這個海域有地形（origin.ext.net.map 是這一趟的地圖）。 */
function fightOf(k: Kernel, state: GameState, battle: Pick<BattleState, 'origin'>): Fight | null {
  const d = readDeep(state).run
  const net = battle.origin.ext?.net
  if (!d?.map || !isRecord(net) || net.map !== d.map) return null
  const keys = terrainOf(k, d)
  return keys.length ? { d, keys } : null
}

const allies = (battle: BattleState): BattleUnit[] => Object.values(battle.units).filter((u) => u.side === 'ally' && u.actor !== undefined)
const standingAllies = (battle: BattleState): BattleUnit[] => allies(battle).filter(onField)

/** 繫線的搭檔現在在場上、而且和他相鄰（格子差 1）。 */
function tetherMate(battle: BattleState, unit: BattleUnit, pair: [ActorId, ActorId]): BattleUnit | null {
  if (unit.side !== 'ally' || unit.actor === undefined || !pair.includes(unit.actor)) return null
  const mateId = pair[0] === unit.actor ? pair[1] : pair[0]
  return allies(battle).find((u) => u.actor === mateId && onField(u)) ?? null
}

/** 修正：hit（繫線相鄰協助、無聲帶遠距離）、decay（溫水：冷卻類的每回合消退減半）。 */
function terrainMods(k: Kernel, q: ModQuery): RollPart[] {
  if (q.kind !== 'hit' && q.kind !== 'decay') return []
  const f = fightOf(k, q.view.state, q.view.battle)
  if (!f) return []
  const t = deepRules(k).terrain
  const out: RollPart[] = []
  if (q.kind === 'hit') {
    const pair = f.keys.includes('tether') ? tetherOf(f.d) : null
    const mate = pair ? tetherMate(q.view.battle, q.unit, pair) : null
    if (mate && onField(q.unit) && Math.abs(mate.slot - q.unit.slot) === 1 && t.tether_hit > 0) out.push({ label: '繫線的協助', value: t.tether_hit, source: SOURCE })
    if (f.keys.includes('silent') && q.other && distance(q.unit, q.other) >= t.silent_far && t.silent_hit > 0) out.push({ label: '無聲帶：太遠了', value: -t.silent_hit, source: SOURCE })
  } else if (f.keys.includes('warm')) {
    // 冷卻類（甲板的散熱與技能、藥、狀態給的每回合消退）減掉 warm_cooling_pct％（進位）
    const cut = Math.ceil(((q.unit.decay ?? 0) * t.warm_cooling_pct) / 100)
    if (cut > 0) out.push({ label: '溫水：散熱變差', value: -cut, source: SOURCE })
  }
  return out
}

/** 掛點 battle.start：呼名（被帶走的人這一場不在場）、花粉（意志檢定）。 */
function onBattleStart(k: Kernel, run: BattleRun): void {
  const f = fightOf(k, run.state, run.battle)
  if (!f) return
  const b = run.battle
  if (f.keys.includes('call')) {
    const called = calledOf(f.d)
    const standing = standingAllies(b)
    const pulled = standing.filter((u) => called.includes(u.actor!))
    if (pulled.length) {
      ;(b.origin.ext ??= {})[CALLED_KEY] = { called: pulled.map((u) => u.actor) }
      // 全隊都被叫走時總得有人在場：照隊伍的順序，第一個留下
      const keep = pulled.length >= standing.length ? pulled[0]! : null
      for (const u of pulled) {
        if (u === keep) {
          run.say(`聲音沒能把所有的人都帶走：${u.name} 一個人留在場上。`, 'deep.call', { unit: u.id, kept: true })
          continue
        }
        // 開戰時留在場外（核心的 sitOut：沒打這一場，三條軌不寫回、不算進全隊拔線；dev/adr/0028 第一節）
        run.sitOut(u, `${u.name} 被聲音帶走了，這一場不在場。`, { why: 'deep.call' })
      }
    }
  }
  if (f.keys.includes('pollen')) {
    const dc = terrainDc(k, f.d)
    for (const u of standingAllies(b)) {
      const { ok } = run.save(u, 'resolve', undefined, dc, '意志', [], ['deep.pollen'])
      if (ok) continue
      const layers = Math.min(u.layersMax, u.layers + 1)
      if (layers !== u.layers) {
        u.layers = layers
        run.say(`${u.name} 吸進了花粉：開場就疊了一層餘韻。`, 'deep.pollen', { unit: u.id, layers: 1 })
      }
    }
  }
}

/** 掛點 round.start：溫水（雙方每個人加感載）。 */
function onRoundStart(k: Kernel, run: BattleRun): void {
  const f = fightOf(k, run.state, run.battle)
  if (!f?.keys.includes('warm')) return
  const t = deepRules(k).terrain
  if (t.warm_load <= 0) return
  for (const u of Object.values(run.battle.units)) if (onField(u)) run.addLoad(u, t.warm_load, undefined, { exact: true, label: '溫水' })
}

/** 掛點 moved：繫線（一人用行動換位，另一人跟著移到他相鄰的格；推拉不帶）。 */
function onMoved(k: Kernel, run: BattleRun, unit: BattleUnit, by: 'action' | 'forced'): void {
  if (by !== 'action') return
  const f = fightOf(k, run.state, run.battle)
  const pair = f?.keys.includes('tether') ? tetherOf(f.d) : null
  const mate = pair ? tetherMate(run.battle, unit, pair) : null
  if (!mate || Math.abs(mate.slot - unit.slot) === 1) return
  // 相鄰的兩格（他的前一格、後一格）：挑離搭檔現在比較近的那一格
  const slots = [unit.slot - 1, unit.slot + 1].filter((s) => s >= 1 && s <= 4).sort((a, b) => Math.abs(a - mate.slot) - Math.abs(b - mate.slot) || a - b)
  for (const slot of slots) {
    if (run.move(mate, slot)) {
      run.say(`繫線把 ${mate.name} 一起拉到 ${unit.name} 的旁邊。`, 'deep.tether', { unit: mate.id, to: slot })
      return
    }
  }
}

/**
 * k.battle.onEnd：換裝的人每場結束沉溺 +N；這一場呼名帶走過人，這一層的「第一場」用掉了；
 * 打輸或投降的這一場，因過載倒下的人記進 run.downed（戰敗被接受時 down_sink 不再重複加給他們：核心的戰後結算已經替過載的人加過 +2；trip.ts）。
 * 同一場戰鬥結束時寫 state.ext.deep 的只有這一處（同一個掛點的回答彼此看不到，分開寫會互相蓋掉），所以 downed 也在這裡記——沒有地形的海域也一樣。
 */
function onBattleEnd(k: Kernel, state: GameState, battle: BattleState, outcome: string): { changes: Change[]; lines: string[] } | undefined {
  const d = readDeep(state)
  const net = battle.origin.ext?.net
  if (!d.run?.map || !isRecord(net) || net.map !== d.run.map) return undefined
  const keys = terrainOf(k, d.run)
  const changes: Change[] = []
  const lines: string[] = []
  const run: DeepRun = { ...d.run }
  let downedNow = false
  if (outcome === 'lose' || outcome === 'surrender') {
    run.downed = [...new Set(allies(battle).filter((u) => u.out === 'burnout').map((u) => u.actor!))]
    downedNow = true
  }
  const f = { d: d.run, keys }
  if (f.keys.includes('wardrobe')) {
    const t = deepRules(k).terrain
    const seen = new Set<string>()
    for (const u of allies(battle)) {
      if (seen.has(u.actor!) || !costumeOf(run, u.actor!) || !state.actors[u.actor!]) continue
      seen.add(u.actor!)
      changes.push(...sinkUpChanges(k, state, u.actor!, t.wardrobe_sink))
      lines.push(`${entryWho(state, u.actor!)}身上的衣服還沒脫：沉溺 +${t.wardrobe_sink}。`)
    }
  }
  const used = isRecord(battle.origin.ext?.[CALLED_KEY])
  if (used && run.call !== undefined) delete run.call
  if (!changes.length && !used && !downedNow) return undefined
  if (used || downedNow) changes.push(deepChange({ ...d, run }))
  return { changes, lines }
}

// ---- 一層開始、一層結束、離開海域（掛點 report.before） ----

interface GraphLite {
  nodes: Array<{ id: string; at: [number, number] }>
  edges: Array<{ a: string; b: string; cells: Array<[number, number]> }>
}

const isPoint = (v: unknown): v is [number, number] => Array.isArray(v) && v.length === 2 && isInt(v[0]) && isInt(v[1])

/** 地圖實例的 ext.net.graph（netrun 寫、只讀格式）：圖的 id → { nodes, edges }。格式不對的圖略過。 */
function graphsOf(inst: unknown): Record<string, GraphLite> {
  const out: Record<string, GraphLite> = {}
  const net = isRecord(inst) && isRecord(inst.ext) ? inst.ext.net : undefined
  if (!isRecord(net) || !isRecord(net.graph)) return out
  for (const [sheet, g] of Object.entries(net.graph)) {
    if (!isRecord(g) || !Array.isArray(g.nodes) || !Array.isArray(g.edges)) continue
    const nodes = g.nodes.filter((n): n is { id: string; at: [number, number] } => isRecord(n) && isText(n.id) && isPoint(n.at))
    const edges = g.edges.filter((e): e is GraphLite['edges'][number] => isRecord(e) && isText(e.a) && isText(e.b) && Array.isArray(e.cells) && e.cells.every(isPoint))
    out[sheet] = { nodes, edges }
  }
  return out
}

/** 這一份報告帶的地圖實例（netrun.enter 的 map.open），沒有就是狀態裡的。 */
function instanceOf(state: GameState, changes: readonly Change[], map: string): unknown {
  for (const c of [...changes].reverse()) {
    const inst = c.op === 'map.open' ? (c as { instance?: unknown }).instance : undefined
    if (isRecord(inst) && inst.id === map) return inst
  }
  return state.maps.instances[map]
}

/** 鏡潮：一半的鏈路是鏡面（進位），照固定亂數挑；記兩端節點的 id。 */
function pickMirrors(state: GameState, run: DeepRun, t: TerrainRules, graphs: Record<string, GraphLite>): Record<string, Array<[string, string]>> {
  const out: Record<string, Array<[string, string]>> = {}
  for (const [sheet, g] of Object.entries(graphs)) {
    const want = Math.min(g.edges.length, Math.ceil(g.edges.length * t.mirror_share))
    if (want <= 0) continue
    const scored = g.edges.map((e, i) => ({ e, i, score: deriveRng(state.rng, `deep/terrain/${run.id}/${run.depth}/mirror/${sheet}/${i}`).next() }))
    const chosen = scored.sort((x, y) => x.score - y.score || x.i - y.i).slice(0, want).sort((x, y) => x.i - y.i)
    out[sheet] = chosen.map(({ e }) => [e.a, e.b])
  }
  return out
}

/** 把地形記在 run 上的東西清掉。 */
function stripTerrain(run: DeepRun): DeepRun {
  const out = { ...run }
  for (const field of TERRAIN_RUN_FIELDS) delete out[field]
  return out
}

/** 一份報告裡 netrun 寫的那一筆 ext.netrun（沒有是 null）。 */
function netValue(draft: ReportDraft): Record<string, unknown> | null {
  const c = [...draft.changes].reverse().find((x) => x.op === 'ext' && x.key === 'netrun')
  return c && isRecord(c.value) ? c.value : null
}

const passed = (degree: string): boolean => degree === 'success' || degree === 'critical'

/**
 * 掛點 report.before：
 *   離開海域（run 被清掉、換了海域、去群落）：無聲帶每個人感載 +N；清掉這個海域記的東西（塑形的累計除外）
 *   一層開始（這一趟自己的 netrun.enter、netrun.descend）：繫線擲兩人、呼名過定力、換裝記一套衣服；鏡面在海域開始時挑好
 *   一層結束（netrun.descend、第二層走完）：塑形每個人記一處外觀，累到三處沉溺 +2 並歸零
 * 全部合成一筆 ext.deep 變更（接在 deep 自己的變更後面）。
 */
export function terrainBefore(k: Kernel, state: GameState, draft: ReportDraft): { changes: Change[]; lines: string[] } | undefined {
  const before = readDeep(state).run
  if (!before) return undefined
  const after = deepAfter(state, draft.changes)
  const t = deepRules(k).terrain
  const party = partyIds(state)
  const changes: Change[] = []
  const lines: string[] = []
  let run: DeepRun | undefined = after.run ? { ...after.run } : undefined
  const marks: Record<string, string[]> = Object.fromEntries(Object.entries(after.marks ?? {}).map(([id, list]) => [id, [...list]]))
  let write = false
  let rolled = false

  // 離開海域
  const seaChanged = !after.run || after.run.sea !== before.sea
  const toColony = draft.action === ACTIONS.choice && (draft.outcome.result === 'colony' || draft.outcome.result === 'deeper')
  if (seaChanged || toColony) {
    if (before.left !== true && terrainOf(k, before).includes('silent')) {
      for (const id of party) changes.push({ op: 'actor.track', id, track: 'load', delta: t.silent_exit_load })
      lines.push(`離開無聲帶：聽見的第一個聲音讓每個人的感載 +${t.silent_exit_load}。`)
    }
    if (run) {
      run = stripTerrain(run)
      if (toColony && !seaChanged) run.left = true
      write = true
    }
  }

  const net = netValue(draft)
  const mine = !!run && !!net && isRecord(net.origin) && net.origin.by === ORIGIN_BY && net.origin.ref === run.id
  if (run && !seaChanged && mine && net) {
    const keys = terrainOf(k, run)
    const enter = draft.action === 'netrun.enter'
    const descend = draft.action === 'netrun.descend' && typeof net.layer === 'number'
    // 第一層結束（往第二層）：塑形
    if (descend && keys.includes('shape')) shapeEnd(k, state, run, t, party, marks, (net.layer as number), changes, lines)
    if (enter || descend) {
      const layerNo = enter ? 1 : (net.layer as number) + 1
      const at = `deep/terrain/${run.id}/${run.depth}/${layerNo}`
      write = true
      if (keys.includes('tether')) {
        if (party.length >= 2) {
          const rng = deriveRng(state.rng, `${at}/tether`)
          const first = rng.pick(party)
          const second = rng.pick(party.filter((id) => id !== first))
          run.tether = [first, second]
          lines.push(`繫泊林：${entryWho(state, first)}和${entryWho(state, second)}被繫在一起，這一層相鄰時互相協助，一人換位另一人跟著走。`)
        } else delete run.tether
      }
      if (keys.includes('call')) {
        const dc = terrainDc(k, run)
        const failed: string[] = []
        for (const id of party) {
          const roll = rollCheck(k.stats, state, { actor: id, attr: 'resolve', skill: 'composure', dc, purpose: `${at}/call/${id}`, tags: ['deep.call'] })
          rolled = true
          if (!passed(roll.degree)) failed.push(id)
        }
        if (failed.length) {
          run.call = { ids: failed }
          lines.push(`回聲廳：${failed.map((id) => entryWho(state, id)).join('、')}定力沒過，被聲音帶走了：這一層的第一場戰鬥他不在場。`)
        } else {
          delete run.call
          lines.push('回聲廳：每個人都定住了，沒有人被聲音帶走。')
        }
      }
      if (keys.includes('wardrobe') && party.length) {
        const costume: Record<string, Costume> = {}
        for (const id of party) costume[id] = { style: deriveRng(state.rng, `${at}/costume/${id}`).pick(t.wardrobe_styles), value: t.wardrobe_value }
        run.costume = costume
        lines.push(`千衣迴廊：${party.map((id) => `${entryWho(state, id)}穿上了「${costume[id]!.style}」`).join('、')}（臨時的，甲板上的 SKIN 沒動）。`)
      }
      if (keys.includes('mirror') && enter && typeof net.map === 'string') {
        const mirror = pickMirrors(state, run, t, graphsOf(instanceOf(state, draft.changes, net.map)))
        run.mirror = mirror
        const n = Object.values(mirror).reduce((s, list) => s + list.length, 0)
        if (n) lines.push(`鏡潮：這個海域有 ${n} 條鏈路是鏡面。`)
      }
    }
  }
  // 第二層走完（海域走完、等著三選一）：塑形
  if (run && !seaChanged && after.run?.pending === 'current' && before.pending !== 'current' && terrainOf(k, run).includes('shape')) {
    shapeEnd(k, state, run, t, party, marks, 2, changes, lines)
    write = true
  }

  if (!write && !changes.length && !lines.length) return undefined
  if (write) {
    const next: DeepState = { ...after }
    if (run) next.run = run
    if (Object.keys(marks).length) next.marks = marks
    else delete next.marks
    changes.push(deepChange(next))
  }
  if (rolled) changes.push(rngStep)
  return { changes, lines }
}

/** 塑形：這一層結束，每個人的化身多一處外觀的變化；累到 shape_limit 處沉溺 +N 並歸零。 */
function shapeEnd(k: Kernel, state: GameState, run: DeepRun, t: TerrainRules, party: ActorId[], marks: Record<string, string[]>, layerNo: number, changes: Change[], lines: string[]): void {
  for (const id of party) {
    const text = deriveRng(state.rng, `deep/terrain/${run.id}/${run.depth}/${layerNo}/shape/${id}`).pick(t.shape_marks)
    const list = [...(marks[id] ?? []), text]
    if (list.length >= t.shape_limit) {
      changes.push(...sinkUpChanges(k, state, id, t.shape_sink))
      delete marks[id]
      lines.push(`${entryWho(state, id)}的化身又多了一處：${text}。累積到 ${t.shape_limit} 處，沉溺 +${t.shape_sink}，累計歸零。`)
    } else {
      marks[id] = list
      lines.push(`${entryWho(state, id)}的化身多了一處變化：${text}（${list.length}／${t.shape_limit}）。`)
    }
  }
}

// ---- 鏡面：走過鏡面的鏈路擲 d6 ----

/** 鏈路靠著 node 的那一端的格子（兩端節點相鄰、中間沒有格子時是另一端節點的位置）。 */
function endCell(g: GraphLite, e: GraphLite['edges'][number], node: string): [number, number] | null {
  const posOf = (id: string): [number, number] | null => g.nodes.find((n) => n.id === id)?.at ?? null
  if (e.b === node) return e.cells.length ? e.cells[e.cells.length - 1]! : posOf(e.a)
  if (e.a === node) return e.cells.length ? e.cells[0]! : posOf(e.b)
  return null
}

/** 走過鏡面的鏈路擲 d6：1～mirror_roll 時，倒影從另一邊走出來（一場戰鬥）。純函式：同一個狀態、同一條鏈路同一顆骰。 */
export function mirrorRoll(state: GameState, run: Pick<DeepRun, 'id'>, sheet: string, edge: readonly [string, string]): number {
  return deriveRng(state.rng, `deep/mirror/${run.id}/${sheet}/${edge[0]}/${edge[1]}`).int(1, 6)
}

/** 倒影的一場戰鬥（照 netrun 開戰的格式：origin.ext.net 帶這一趟的 run、map、sheet、node；node 用一個不是標記的名字，打贏不會動到任何格子）。 */
function mirrorBattle(k: Kernel, state: GameState, d: DeepRun, sheet: string, edge: readonly [string, string]): Launch | null {
  const t = deepRules(k).terrain
  // 倒影照這一趟現在的深度挑（mirror_foe 寫陣列時；AP1）
  const foe = mirrorFoeAt(t, d.depth)
  if (!d.map || !d.net || !k.content.hasKind('enemy') || !k.content.has('enemy', foe)) return null
  const rules = deepRules(k)
  const grade = gradeOf(k, d)
  const sea = seaById(k, d.sea)
  const inst = state.maps.instances[d.map]
  const net = inst?.ext?.net
  return {
    kind: 'battle',
    setup: {
      mode: 'net', grade: grade as never, cover: clone(rules.region.cover ?? 'medium') as never, field: {},
      allies: partyIds(state).map((id) => ({ from: 'actor', id })), foes: [{ from: 'enemy', id: foe, grade }],
      origin: { escapable: true, place: `${sea?.name ?? '海域'}・鏡面的倒影` },
    },
    origin: {
      by: 'netrun', ref: d.net,
      ext: { net: { run: d.net, map: d.map, sheet, node: `mirror:${edge[0]}:${edge[1]}`, region: String(rules.region.id ?? 'deep'), ...(isRecord(net) && typeof net.dc === 'number' ? { dc: net.dc } : {}), reinforce: {} } },
    },
  }
}

/** 掛點 grid.onEnter 用的記憶：這一段路上一格站在哪、從哪個節點出發（一段路好幾格時 state 都是這一段路開始之前的）。 */
interface Walk {
  state: GameState
  at: [number, number]
  origin: string | null
}

function installMirror(k: Kernel, owner: string): void {
  let walk: Walk | null = null
  k.grid.onEnter(owner, (ctx): GridEffect | void => {
    const d = readDeep(ctx.state).run
    if (!d?.map || ctx.at.map !== d.map || !terrainOf(k, d).includes('mirror')) {
      walk = null
      return
    }
    const graph = graphsOf(ctx.state.maps.instances[d.map])[ctx.at.sheet]
    const mirrors = mirrorOf(d)[ctx.at.sheet]
    const here: [number, number] = [ctx.at.x, ctx.at.y]
    const nodeAt = (p: [number, number] | null): string | null => (p && graph?.nodes.find((n) => n.at[0] === p[0] && n.at[1] === p[1])?.id) || null
    // 這一步從哪裡來：一段路的第一步是走之前站的格子，之後是上一格
    const fresh = ctx.step <= 1 || !walk || walk.state !== ctx.state
    const sat = ctx.state.maps.at
    const from: [number, number] | null = fresh ? (sat && sat.map === ctx.at.map && sat.sheet === ctx.at.sheet ? [sat.x, sat.y] : null) : walk!.at
    const origin = fresh ? nodeAt(from) : walk!.origin
    const node = nodeAt(here)
    walk = { state: ctx.state, at: here, origin: node ?? origin }
    if (!graph || !mirrors?.length || !node || !from) return
    const hit = graph.edges.find((e) => {
      const other = e.a === node ? e.b : e.b === node ? e.a : null
      if (other === null || other === node || (origin !== null && other !== origin)) return false
      const cell = endCell(graph, e, node)
      return !!cell && cell[0] === from[0] && cell[1] === from[1] && mirrors.some((m) => (m[0] === e.a && m[1] === e.b) || (m[0] === e.b && m[1] === e.a))
    })
    if (!hit) return
    const edge: [string, string] = [hit.a, hit.b]
    const roll = mirrorRoll(ctx.state, d, ctx.at.sheet, edge)
    const t = deepRules(k).terrain
    if (roll > t.mirror_roll) return { changes: [rngStep] }
    const launch = mirrorBattle(k, ctx.state, d, ctx.at.sheet, edge)
    if (!launch) return { changes: [rngStep] }
    return { changes: [rngStep], launch: [launch], line: `走過鏡面的鏈路（d6：${roll}）：自己的倒影從另一邊走了出來。` }
  })
}

// ---- 入口 ----

/** 現在站的設施種類帶 avatar: true（SKIN 店這一類；W90 的同一種設施）。條件 at_facility 沒有人登記就沒有這一條路。 */
function atAvatarFacility(k: Kernel, state: GameState): boolean {
  if (!k.conditions.kinds().includes('at_facility') || !k.content.hasKind('facility_type')) return false
  const ctx = { state, stats: k.stats, timeRules: k.timeRules }
  return k.content
    .list<{ id: string } & Record<string, unknown>>('facility_type')
    .some((e) => e.avatar === true && k.conditions.test({ kind: 'at_facility', types: [e.id] }, ctx))
}

/** 身上有塑形變化的人（在現實的店裡改，不看有沒有橋：舊存檔裡沒有橋的隊友也可能有）。 */
const markedIds = (state: GameState, d: Pick<DeepState, 'marks'>): ActorId[] => state.party.filter((id) => !!state.actors[id] && (d.marks?.[id]?.length ?? 0) > 0)

/** 重設塑形的外觀變化（SKIN 店）：現在做不到的原因（做得到是 null）。 */
export function resetShapeBlock(k: Kernel, state: GameState): string | null {
  const d = readDeep(state)
  if (d.run) return '你還在深海裡，要先上浮。'
  if (state.battle) return BUSY
  if (!atAvatarFacility(k, state)) return '化身的樣子要到 SKIN 店改。'
  if (!markedIds(state, d).length) return '身上沒有被軟珊瑚改過的地方。'
  return null
}

/** 在 SKIN 店把每個人累積的外觀變化重設（報告 deep.reset_shape）。不成立丟 ActionBlocked。 */
export function resetShapeDraft(k: Kernel, state: GameState): ReportDraft {
  const block = resetShapeBlock(k, state)
  if (block) throw new ActionBlocked(block)
  const d = readDeep(state)
  const who = markedIds(state, d)
  const marks = { ...(d.marks ?? {}) }
  for (const id of who) delete marks[id]
  const next: DeepState = { ...d }
  if (Object.keys(marks).length) next.marks = marks
  else delete next.marks
  const lines = [`${who.map((id) => entryWho(state, id)).join('、')}的化身在 SKIN 店重設了：軟珊瑚留下的變化都回到原樣，累計歸零。`]
  return draftOf(state, TERRAIN_ACTIONS.reset, 'reset', lines.join(''), [deepChange(next)], { lines })
}

/** 換回衣服花的探索回合（CYBERSPACE 8.6 節「千衣迴廊」）。 */
const CHANGE_BACK_ROUNDS = 1
const changeBackSpend = { rounds: CHANGE_BACK_ROUNDS, why: '換回自己的衣服', by: OWNER } as const

/**
 * 換回自己的衣服（千衣迴廊）：現在做不到的原因（做得到是 null）。
 * 給了 k 也問探索回合花不花得掉（掛點 explore.spend；netrun 回答：不在地圖上、正在收尾）。
 */
export function changeBackBlock(state: GameState, k?: Kernel): string | null {
  const run = readDeep(state).run
  if (!run) return '現在不在深海裡。'
  if (state.battle) return BUSY
  if (!run.map || run.pending) return '要在海域裡才換得回來。'
  if (!partyIds(state).some((id) => costumeOf(run, id))) return '身上穿的已經是自己的衣服。'
  if (k) {
    const spent = spendExplore(k, state, changeBackSpend)
    if (typeof spent === 'string') return spent
  }
  return null
}

/**
 * 換回自己的衣服（報告 deep.change_back）：全隊臨時的外觀都拿掉；甲板的 SKIN 本來就沒動。花一個探索回合（M7-net-gaps 第 2 項；dev/adr/0028 第三節）：
 * 給了 k 就問掛點 explore.spend（netrun 回答：回合數、沉溺區的累計、定位倒數、感載消退、巡邏照回合走、撞上巡邏開戰），回答的變更、句子、拍子、開戰併進這一份。
 * 沒給 k（舊的呼叫）或沒有人回答（現在沒有探索在跑）只換回、不花回合。
 */
export function changeBackDraft(state: GameState, k?: Kernel): ReportDraft {
  const block = changeBackBlock(state, k)
  if (block) throw new ActionBlocked(block)
  const d = readDeep(state)
  const run = { ...d.run! }
  delete run.costume
  const spent = k ? spendExplore(k, state, changeBackSpend) : null
  if (typeof spent === 'string') throw new ActionBlocked(spent)
  const lines = [`你們換回了自己的衣服：千衣迴廊給的臨時外觀沒了，表演與社交的加成也沒了${spent ? `（花了 ${CHANGE_BACK_ROUNDS} 個探索回合）` : ''}。`, ...(spent?.lines ?? [])]
  return draftOf(state, TERRAIN_ACTIONS.back, 'back', lines.join(''), [deepChange({ ...d, run }), ...(spent?.changes ?? [])], {
    lines, ...(spent?.beats?.length ? { timeline: spent.beats } : {}), ...(spent?.launch?.length ? { launch: spent.launch } : {}),
  })
}

// ---- 安裝 ----

/** 在 deep 的 install 最後呼叫：地形用到的戰鬥掛點、修正、檢定修正、走格子。報告之前（terrainBefore）由 trip.ts 的 beforeReport 接在 deep 自己的後面一起回。 */
export function installTerrain(k: Kernel, owner: string): void {
  k.battle.on('battle.start', owner, ({ run }) => onBattleStart(k, run))
  k.battle.on('round.start', owner, ({ run }) => onRoundStart(k, run))
  k.battle.on('moved', owner, ({ run, unit, by }) => onMoved(k, run, unit, by))
  k.battle.modifier(owner, (q) => terrainMods(k, q))
  k.battle.onEnd(owner, ({ state, battle, outcome }) => onBattleEnd(k, state, battle, outcome))
  k.stats.addCheckModifier(owner, (state, actor, ctx) => {
    const run = readDeep(state).run
    const c = costumeOf(run, actor)
    if (!c) return []
    const t = deepRules(k).terrain
    const hit = (ctx.skill !== undefined && t.wardrobe_skills.includes(ctx.skill)) || ctx.tags.some((x) => t.wardrobe_tags.includes(x))
    return hit && t.wardrobe_check > 0 ? [{ label: '千衣迴廊的衣服', value: t.wardrobe_check, source: SOURCE }] : []
  })
  installMirror(k, owner)
}
