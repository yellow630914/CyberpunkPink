// L6 功能 colony：渡口（牆邊的群落；CYBERSPACE 8.6 節「牆邊的群落：渡口」；DATA 第 10 節 colony.wall 與 colony_rule；NPCS 8.3 節；dev/work/M6-wall-colony.md）。
//
// 渡口是一個有 colony.wall: true 的 net_site，不屬於任何一軸；過牆（wreck launch { from: 'wall' }）或從深海三選一的「回渡口」（deep launch { from: 'deep' }）走進來，
// 兩條都不查沉溺。不戰鬥、沒有遭遇。這個檔案放渡口獨有的：
//   進入    抽 colony_rule.wall_ais 位流竄 AI（居民，排除五位中間人；篩選關掉的不抽；可重現的亂數；名單記在 visit.ais，離開再進才重抽）；觸發點 colony { site, wall, ais }
//   格子    rogue_spot 搭話（觸發點 colony_ai { site, rogue }）、colony_rest 睡一覺（報告 colony.rest；一次一個）、colony_stall 看看攤子（觸發點 colony_stall { site }；沒有事件回應時灰掉）、
//           入口 E 的「潛入深海」（launch deep { from: 'colony' }）與「拔線」
//   離開    只有潛入深海與拔線；沒有「回到海流」
// 全部是純函式：讀狀態、回傳報告草稿。不 import 別的功能：深海只用活動名字 deep 與 launch；事件只讀內容種類 event 的格式；拔線的數字讀區（net_region）的 sink.unplug。

import type { ActorId, Change, ContentEntry, GameState, GridCtx, GridSheetCtx, GridUse, Kernel, MarkerDef, Origin, Presence, ReportDraft, TimelineBeat } from '../../core'
import { ActionBlocked, DEGREE_NAME, NEAR_RANGE, attachActivityEnd, chebyshev, clone, closeMap, deriveRng, endActivity, farUseBlock, isRecord, openMap, rollCheck, sinkUpChanges, tagsAllowed, toMinutes, entryWho } from '../../core'
import { draftOf, isEntrance, markFlag, standing } from './common'
import type { Standing } from './common'
import { markersOf, mapOfColony } from './doors'
import type { ColonySite, Visit } from './model'
import {
  ACTIONS, ACTIVITY, ACT_DEEP, BUSY, EVENT_KIND, MARK_REST, MARK_SPOT, MARK_STALL, MIDDLEMEN_IDS, MIDDLEMEN_NAMES, OWNER, REGION_KIND, ROGUE_KIND, SITE_KIND, TRIGGER, TRIGGER_AI, TRIGGER_STALL,
  USES, colonyChange, colonyRules, isText, maxHpOf, partyIds, readColony, readVisit, wallColony,
} from './model'

export const NO_SEA = '海還沒有開。'
export const NO_STALL = '攤子上今天什麼也沒有。'
export const SLEPT = '這次已經睡過了。'
export const NO_WALL = '這裡沒有渡口。'
export const NO_LEAVE = '渡口沒有回到海流的路：要潛入深海，或拔線。'
export const UNPLUG_SPENT = '這一次拔線沒有成功，不能再拔：只能潛入深海。'

const rngStep: Change = { op: 'rng', advance: 1 }

// ---- 走進渡口 ----

/** setup 是渡口的寫法（有 from）：回 from；不是回 null（四軸的群落寫 axis 與 back）。 */
export const ferryFrom = (raw: unknown): unknown => (isRecord(raw) && raw.from !== undefined ? raw.from : null)

/** 現在走得進渡口嗎：擋住的原因（一句完整的話）；走得進是 null。不查沉溺。 */
export function ferryBlock(k: Kernel, state: GameState): string | null {
  if (readVisit(state)) return '你已經在群落裡了。'
  if (state.battle) return BUSY
  if (!wallColony(k)) return NO_WALL
  return null
}

type RogueLite = ContentEntry & { name?: unknown; filter?: unknown; tag?: unknown }

/** 是五位中間人之一（自稱或 id 對得上 NPCS 8.2 節的名單）。 */
export const isMiddleman = (a: Pick<RogueLite, 'id' | 'name'>): boolean => MIDDLEMEN_IDS.includes(a.id) || (isText(a.name) && MIDDLEMEN_NAMES.includes(a.name))

/** 這一次抽得到的居民：每一位流竄 AI（rogue_ai）去掉中間人、去掉被內容篩選關掉的（filter、tag 任一個），照 id 排。沒有 rogue_ai 這個內容種類是空的。 */
export function residentPool(k: Pick<Kernel, 'content'>, state: Pick<GameState, 'rules'>): string[] {
  if (!k.content.hasKind(ROGUE_KIND)) return []
  return k.content.list<RogueLite>(ROGUE_KIND)
    .filter((a) => !isMiddleman(a) && tagsAllowed(state.rules, [a.filter, a.tag].filter(isText)))
    .map((a) => a.id)
    .sort()
}

/** 抽 n 位（不重複、不夠就有幾位放幾位）：亂數由存檔的種子、游標與這一次造訪的 id 導出，同一份狀態抽出來的一定一樣。 */
export function drawAis(k: Pick<Kernel, 'content'>, state: GameState, visitId: string, n: number): string[] {
  const pool = residentPool(k, state)
  const rng = deriveRng(state.rng, `colony/ferry/${visitId}`)
  const out: string[] = []
  while (out.length < n && pool.length) out.push(pool.splice(rng.int(0, pool.length - 1), 1)[0]!)
  return out
}

/** 活動 colony 的開始（渡口）：setup { from: 'wall' | 'deep' }。開渡口的地圖、站在入口、記 visit（含這次的名單）、發觸發點 colony。不成立丟 ActionBlocked。 */
export function ferryStart(k: Kernel, state: GameState, raw: unknown, origin: Origin): ReportDraft {
  const from = ferryFrom(raw)
  if (from !== 'wall' && from !== 'deep') throw new ActionBlocked("渡口只從牆或深海走進來（setup.from 要是 'wall' 或 'deep'）。")
  const why = ferryBlock(k, state)
  if (why) throw new ActionBlocked(why)
  const site = wallColony(k)!
  const map = mapOfColony(k, site)
  if (!map) throw new ActionBlocked(`${site.colony.name}的地圖現在打不開。`)
  let opened: ReturnType<typeof openMap>
  try {
    opened = openMap(k, state, map.id, { owner: `${OWNER}:${site.id}`, place: { where: 'net', id: site.id } })
  } catch (e) {
    throw new ActionBlocked(`${site.colony.name}的地圖現在打不開（${(e as Error).message}）。`)
  }
  const seq = readColony(state).seq + 1
  const id = `c${seq}`
  const ais = drawAis(k, state, id, colonyRules(k).wall_ais)
  const visit: Visit = { id, site: site.id, wall: true, ais, map: opened.id, origin: clone(origin), since: toMinutes(state.time) }
  const summary = from === 'wall' ? `你們穿過了牆，來到${site.colony.name}。` : `你們回到了${site.colony.name}。`
  return draftOf(state, ACTIONS.enter, 'entered', summary, [...opened.changes, colonyChange({ seq, visit }), rngStep], {
    triggers: [{ point: TRIGGER, where: { site: site.id, wall: true, ais } }],
  })
}

// ---- 地圖上的標記 ----

/** 這個渡口的地圖上每一個 rogue_spot（照圖的順序）。抽到的第 i 位站第 i 個。 */
export function spotsOf(k: Pick<Kernel, 'content'>, site: ColonySite): Array<{ marker: MarkerDef; sheet: string }> {
  const map = mapOfColony(k, site)
  return map ? markersOf(map).filter((m) => markFlag(m.marker, MARK_SPOT)) : []
}

/** 這一格 rogue_spot 上的流竄 AI（不是 rogue_spot 或這個位子沒有人是 null）。marker 在現在站的這一張圖上。 */
function aiAt(k: Kernel, st: Standing, marker: MarkerDef | undefined): string | null {
  if (!markFlag(marker, MARK_SPOT)) return null
  const i = spotsOf(k, st.site).findIndex((s) => s.marker.id === marker!.id && s.sheet === st.ctx.at.sheet)
  return i >= 0 ? (st.visit.ais?.[i] ?? null) : null
}

const rogueName = (k: Pick<Kernel, 'content'>, id: string): string => (k.content.hasKind(ROGUE_KIND) ? (k.content.get<RogueLite>(ROGUE_KIND, id)?.name as string | undefined) ?? id : id)

/** 站在渡口的這一格，要有渡口的 visit。 */
function ferryStanding(k: Kernel, state: GameState): Standing {
  const st = standing(k, state)
  if (!st || !st.visit.wall) throw new ActionBlocked('現在不在渡口。')
  if (state.battle) throw new ActionBlocked(BUSY)
  return st
}

// ---- 搭話 ----

/**
 * 搭話（報告 colony.talk）：發觸發點 colony_ai { site, rogue }，由那位的任務線與事件回答；渡口自己不寫對話。
 * 流竄 AI 是站在格子上的人（k.grid.peopleOn；dev/adr/0023 P13、不變式 1342）：at 是 rogue_spot 的標記 id，相鄰（切比雪夫 ≤ NEAR_RANGE，含斜角與同一格）就能搭話，
 * 兩格外丟核心給不在旁邊的人的那句原因；沒寫 at 是現在站的這一格。rogue 有寫（舊的 `colony.talk:<id>` 寫法）時要和那一格的人對得上。
 */
export function talkDraft(k: Kernel, state: GameState, rogue?: string, at?: string): ReportDraft {
  const st = ferryStanding(k, state)
  const spot = at === undefined ? st.marker : st.ctx.sheet.marker(at)
  const here = aiAt(k, st, spot)
  if (!here || (rogue !== undefined && here !== rogue)) throw new ActionBlocked('這裡沒有人可以搭話。')
  if (chebyshev(spot!.at, [st.ctx.at.x, st.ctx.at.y]) > NEAR_RANGE) throw new ActionBlocked(farUseBlock(rogueName(k, here)))
  const summary = `你走向${rogueName(k, rogue ?? here)}，搭了話。`
  return draftOf(state, ACTIONS.talk, 'talk', summary, [], { triggers: [{ point: TRIGGER_AI, where: { site: st.site.id, rogue: here } }] })
}

// ---- 長休格 ----

/** 睡一覺現在不行的原因（站在長休格上才問）；行是 null。 */
export function restBlock(state: GameState): string | null {
  const v = readVisit(state)
  if (v?.slept) return SLEPT
  if (state.battle) return BUSY
  return null
}

/**
 * 睡一覺（報告 colony.rest）：花 rest_minutes；全隊生命值全滿、感載歸零、餘韻全消；RAM 回滿（RAM 只在戰鬥裡有，每一場開打時本來就是滿的，這裡沒有東西要寫）；不動沉溺。
 * 每次走進渡口一次（visit.slept）。不是現實的長休：不發 rest 的報告（沒有夢、不清待確認的關係標籤、不重設上次長休的時間）。
 */
export function restDraft(k: Kernel, state: GameState): ReportDraft {
  const st = ferryStanding(k, state)
  if (!markFlag(st.marker, MARK_REST)) throw new ActionBlocked('要站在長休格上。')
  const why = restBlock(state)
  if (why) throw new ActionBlocked(why)
  const minutes = colonyRules(k).rest_minutes
  const changes: Change[] = []
  if (minutes > 0) changes.push({ op: 'time', minutes })
  for (const id of partyIds(state)) {
    const a = state.actors[id]!
    const heal = maxHpOf(k, state, id) - a.hp
    if (heal > 0) changes.push({ op: 'actor.track', id, track: 'hp', delta: heal })
    if (a.load > 0) changes.push({ op: 'actor.track', id, track: 'load', delta: -a.load })
    if (a.afterglow > 0) changes.push({ op: 'actor.track', id, track: 'afterglow', delta: -a.afterglow })
  }
  const prev = readColony(state)
  changes.push(colonyChange({ ...prev, visit: { ...st.visit, slept: true } }))
  const hours = minutes % 60 === 0 ? `${minutes / 60} 小時` : `${minutes} 分鐘`
  // 感載與餘韻本來就是 0 的人睡醒，不寫「退了」（待修 0bi #28：AI 會把它寫成前幾天殘留的感覺）
  const gone = [...(changes.some((c) => c.op === 'actor.track' && c.track === 'load') ? ['感載'] : []), ...(changes.some((c) => c.op === 'actor.track' && c.track === 'afterglow') ? ['餘韻'] : [])]
  const summary = `你們在渡口的長休格睡了一覺（${hours}）：傷口都好了，${gone.length > 0 ? `${gone.join('與')}${gone.length > 1 ? '都' : ''}退了，` : ''}下一場戰鬥的 RAM 是滿的。沉溺沒有動。`
  return draftOf(state, ACTIONS.rest, 'rested', summary, changes)
}

// ---- 攤子 ----

/** 有沒有事件會回答這個渡口的 colony_stall：內容種類 event 裡有事件的 triggers 寫了它、過了內容篩選、where.site 對得上（沒寫就是任何渡口）、requires 現在成立。 */
export function stallResponds(k: Kernel, state: GameState, site: string): boolean {
  if (!k.content.hasKind(EVENT_KIND)) return false
  const ctx = { state, stats: k.stats, timeRules: k.timeRules }
  return k.content.list<ContentEntry & Record<string, unknown>>(EVENT_KIND).some((e) => {
    if (!Array.isArray(e.triggers) || !e.triggers.includes(TRIGGER_STALL)) return false
    if (!tagsAllowed(state.rules, Array.isArray(e.tags) ? e.tags.filter(isText) : [])) return false
    const want = isRecord(e.where) ? e.where.site : undefined
    if (want !== undefined && !(Array.isArray(want) ? want.includes(site) : want === site)) return false
    if (e.requires !== undefined) {
      const cond = { kind: 'all', of: Array.isArray(e.requires) ? e.requires : [e.requires] }
      if (!k.conditions.test(cond as never, ctx)) return false
    }
    return true
  })
}

/** 看看攤子現在不行的原因；行是 null。 */
export function stallBlock(k: Kernel, state: GameState, site: string): string | null {
  if (state.battle) return BUSY
  return stallResponds(k, state, site) ? null : NO_STALL
}

/** 看看攤子（報告 colony.stall）：發觸發點 colony_stall { site }，由事件回答。 */
export function stallDraft(k: Kernel, state: GameState): ReportDraft {
  const st = ferryStanding(k, state)
  if (!markFlag(st.marker, MARK_STALL)) throw new ActionBlocked('要站在攤子前面。')
  const why = stallBlock(k, state, st.site.id)
  if (why) throw new ActionBlocked(why)
  return draftOf(state, ACTIONS.stall, 'stall', '你在攤子前看了看。', [], { triggers: [{ point: TRIGGER_STALL, where: { site: st.site.id } }] })
}

// ---- 入口：潛入深海 ----

/** 潛入深海現在不行的原因；行是 null。沒有人登記活動 deep 是「海還沒有開。」。 */
export function diveBlock(k: Kernel, state: GameState): string | null {
  if (state.battle) return BUSY
  return k.activity.get(ACT_DEEP) ? null : NO_SEA
}

/**
 * 潛入深海（報告 colony.dive）：關掉渡口的地圖、清 visit、交回發起的人（activity.end kind colony，outcome dive），帶 launch 開新的一趟深海
 * （setup { from: 'colony' }，origin { by: colony, ref: 渡口的 id }；深度從 1 起算）。
 */
export function diveDraft(k: Kernel, state: GameState): ReportDraft {
  const st = ferryStanding(k, state)
  if (!isEntrance(st.ctx, st.marker)) throw new ActionBlocked('要走到渡口的入口才能潛入深海。')
  const why = diveBlock(k, state)
  if (why) throw new ActionBlocked(why)
  const { visit, site } = st
  const changes: Change[] = [...closeMap(state, visit.map), colonyChange({ seq: readColony(state).seq })]
  const end = endActivity(k, { state, kind: ACTIVITY, id: visit.id, origin: visit.origin, outcome: 'dive', result: { site: visit.site, wall: true } })
  const d = draftOf(state, ACTIONS.dive, 'dive', `你們從${site.colony.name}的入口潛進深海。${end.lines.join('')}`, [...changes, ...end.changes], {
    launch: [{ kind: ACT_DEEP, setup: { from: 'colony' }, origin: { by: OWNER, ref: site.id } }],
  })
  return attachActivityEnd(d, end)
}

// ---- 入口：拔線 ----

interface UnplugRule { base: number; div: number; cap: number; fail: number }

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

/** 拔線的數字：渡口的 net_site 的 setup.region 指到的區（net_region）的 sink.unplug（照深海的沉溺區寫法）；查不到是 null（拔線不用檢定）。 */
function unplugRule(k: Kernel, site: ColonySite): UnplugRule | null {
  if (!k.content.hasKind(SITE_KIND) || !k.content.hasKind(REGION_KIND)) return null
  const setup = k.content.get<ContentEntry & { setup?: unknown }>(SITE_KIND, site.id)?.setup
  const id = isRecord(setup) ? setup.region : undefined
  const region = isText(id) ? k.content.get<ContentEntry & { sink?: unknown }>(REGION_KIND, id) : undefined
  const u = isRecord(region?.sink) ? region!.sink.unplug : undefined
  if (!isRecord(u) || !isNum(u.base) || !isNum(u.div) || u.div <= 0 || !isNum(u.cap) || !isNum(u.fail)) return null
  return { base: u.base, div: u.div, cap: u.cap, fail: u.fail }
}

/** 一個人拔線的難度：base ＋ 沉溺 ÷ div（捨去），最高 cap。 */
const unplugDc = (r: UnplugRule, sink: number): number => Math.min(r.cap, r.base + Math.floor(Math.max(0, sink) / r.div))

/** 拔線現在不行的原因；行是 null。 */
export function unplugBlock(state: GameState): string | null {
  if (state.battle) return BUSY
  return readVisit(state)?.unplugFailed ? UNPLUG_SPENT : null
}

/**
 * 拔線（報告 colony.unplug）：照深海的沉溺拔線規則——每個人過一次意志檢定，DC ＝ base ＋ 沉溺 ÷ div（最高 cap）；只要有一個人過了就全隊拔線成功（使用者 2026-12-04 裁決）；每個人都沒過才是沒拔成：每個人沉溺 +fail，
 * 渡口這一次不能再拔（只能潛入深海）。過了（或查不到數字，不用檢定）：關掉渡口、清 visit、交回發起的人（outcome unplug）；人還在潛入裡，之後從潛入登出。
 * 這不是安全登出：要把東西安全帶回去，要在深海走到浮點或三選一的上浮。
 */
export function unplugDraft(k: Kernel, state: GameState): ReportDraft {
  const st = ferryStanding(k, state)
  if (!isEntrance(st.ctx, st.marker)) throw new ActionBlocked('要走到渡口的入口才能拔線。')
  const why = unplugBlock(state)
  if (why) throw new ActionBlocked(why)
  const { visit, site } = st
  const rule = unplugRule(k, site)
  const beats: TimelineBeat[] = []
  const failed: ActorId[] = []
  const changes: Change[] = []
  if (rule) {
    for (const id of partyIds(state)) {
      const dc = unplugDc(rule, state.actors[id]?.sink ?? 0)
      const roll = rollCheck(k.stats, state, { actor: id, attr: 'resolve', dc, purpose: `colony/${visit.id}/unplug/${id}`, tags: ['colony', 'unplug'] })
      beats.push({
        layer: 'net', actor: id, tag: ACTIONS.unplug, roll, data: { dc },
        text: `${entryWho(state, id)}拔線：${DEGREE_NAME[roll.degree]}（骰 ${roll.natural}，合計 ${roll.total}，對 DC ${roll.dc}）`,
      })
      if (roll.degree !== 'critical' && roll.degree !== 'success') failed.push(id)
    }
    changes.push(rngStep)
  }
  if (rule && failed.length > 0 && failed.length === partyIds(state).length) {
    for (const id of failed) changes.push(...sinkUpChanges(k, state, id, rule.fail))
    const prev = readColony(state)
    changes.push(colonyChange({ ...prev, visit: { ...visit, unplugFailed: true } }))
    const names = failed.map((id) => entryWho(state, id)).join('、')
    const summary = `${names}不想走：拔線沒有成功（沉溺 +${rule!.fail}）。渡口這一次不能再拔線，只能潛入深海。`
    return draftOf(state, ACTIONS.unplug, 'unplug_fail', summary, changes, { timeline: [...beats, { layer: 'net', ...(state.pc ? { actor: state.pc } : {}), text: summary, tag: ACTIONS.unplug }] })
  }
  changes.push(...closeMap(state, visit.map), colonyChange({ seq: readColony(state).seq }))
  const end = endActivity(k, { state, kind: ACTIVITY, id: visit.id, origin: visit.origin, outcome: 'unplug', result: { site: visit.site, wall: true } })
  const summary = `你們從${site.colony.name}拔了線。${end.lines.join('')}`
  const d = draftOf(state, ACTIONS.unplug, 'unplugged', summary, [...changes, ...end.changes], { timeline: [...beats, { layer: 'net', ...(state.pc ? { actor: state.pc } : {}), text: summary, tag: ACTIONS.unplug }] })
  return attachActivityEnd(d, end)
}

// ---- 格子上列的項目 ----

/** 站在渡口的這一格列的項目（渡口以外的群落回空的）：入口的潛入深海與拔線、長休格的睡一覺、攤子的看看攤子。流竄 AI 的搭話不從這裡列：他是站在格子上的人（ferryPeople）。 */
export function ferryUses(k: Kernel, ctx: GridCtx, marker: MarkerDef): GridUse[] {
  const st = standing(k, ctx.state)
  if (!st || !st.visit.wall || st.ctx.at.map !== ctx.at.map) return []
  const out: GridUse[] = []
  if (isEntrance(ctx, marker)) {
    out.push({ id: USES.dive, name: '潛入深海', block: diveBlock(k, ctx.state) })
    out.push({ id: USES.unplug, name: '拔線', block: unplugBlock(ctx.state) })
  }
  if (markFlag(marker, MARK_REST)) out.push({ id: USES.rest, name: '睡一覺', block: restBlock(ctx.state) })
  if (markFlag(marker, MARK_STALL)) out.push({ id: USES.stall, name: '看看攤子', block: stallBlock(k, ctx.state, st.site.id) })
  return out
}

/**
 * 渡口這一張圖上站著的流竄 AI（k.grid.peopleOn 的回答；dev/adr/0023 P13、不變式 1342）：第 i 位站第 i 個 rogue_spot，
 * 回 { id 流竄 AI 的 id、name、at 那個標記的格子、role rogue、ref 標記 id、uses 搭話 }。名單比格子少時多的格子沒有人。
 * 居民的門（rogue_door）不動（敲門由 quest 回答）；渡口以外的群落沒有站在格子上的流竄 AI。
 */
export function ferryPeople(k: Kernel, ctx: GridSheetCtx): Presence[] {
  const st = standing(k, ctx.state)
  if (!st || !st.visit.wall) return []
  const out: Presence[] = []
  spotsOf(k, st.site).forEach((s, i) => {
    const rogue = st.visit.ais?.[i]
    if (!rogue || s.sheet !== ctx.at.sheet) return
    out.push({ id: rogue, name: rogueName(k, rogue), at: [s.marker.at[0], s.marker.at[1]], role: 'rogue', ref: s.marker.id, uses: [{ id: USES.talk, name: '搭話', block: ctx.state.battle ? BUSY : null }] })
  })
  return out
}
