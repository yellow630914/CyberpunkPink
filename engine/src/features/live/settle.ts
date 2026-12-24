// L6 功能 live 的收播（MEDIA 1.2 節；dev/adr/0020 第三節、V25、V26；dev/work/M5-live.md 要做的 6）。
// 收播的算法只有一套（settleSession）：宿主結束（activity.end）、提早收播（cutLive）、回到快照時還在播的那一場（rewind.ts）都走它：
//   目標逐條照 counts 檢查（每條 +熱度與打賞）→ 訂閱 = 熱度 × 6 ＋ 觀看數 ÷ 400、打賞 = 熱度 × 8 ＋ 達成的目標各自的打賞（時段直播再乘時數的倍率）→ 請 media 記一則（media.record；沒裝就沒有）
//   → 發 activity.end（種類 live；頻道把它記成一集）→ 記進 log、清掉 session。
// 宿主結束時收播不出自己的報告：結算併在宿主結束的那一份裡（changes 與句子；結果在 live.close 那一筆的 entry 與 live.end 那一拍——提早收播的報告才有那一拍）。
// 沒有頻道（量表 subs 沒人定義、或這一場不進頻道）就沒有訂閱，只有打賞；沒有 media 就沒有紀錄。

import type { ActivityEndReturn, Change, GameState, Kernel, ReportDraft, TimelineBeat } from '../../core'
import { ActionBlocked, clone, endActivity, incomeMult, meterOf, toMinutes } from '../../core'
import type { GoalRow, HostKind, Session, Settled, Viewers } from './model'
import { CUT_ACTION, HOST_NAME, LOST_OUTCOMES, OWNER, RECORD_QUALITY_STAT, capOnly, goalMet, liveRules, liveSession, partyMax, subsOfHeat, templateById, viewersFrom, viewsMultOf } from './model'
import { SLOT_KIND_NAME, hourTips } from './slotrules'
import { isAdultSession } from './camera'
import { buzzChanges, buzzOfSettle } from './buzz'
import { sceneStart } from './open'

// media 的掛點用字串名字問（media 已經用 declare module 宣告了型別，這裡不 import 別的功能、也不重複宣告）
type AnyHook = (name: string, payload: unknown) => Array<{ owner: string; result: unknown }>
const askHook = (k: Kernel, name: string, payload: unknown): Array<{ owner: string; result: unknown }> => (k.hooks.run as unknown as AnyHook).call(k.hooks, name, payload)
const hookOwners = (k: Kernel, name: string): string[] => (k.hooks.owners as unknown as (n: string) => string[]).call(k.hooks, name)

export interface SettleOpts {
  /** 宿主怎麼收場（activity.end 的 outcome）；提早收播與回到快照各自寫 cut、rewind */
  outcome: string
  /** 提早收播：只有「最多幾次」的目標還沒到終點，不算達成 */
  early: boolean
  /** 宿主輸了（紀錄標戰敗的畫面） */
  lost: boolean
  /** 算訂閱與時間用的狀態；沒給就是 state（回到快照時 state 是回去之後的、這個是回去之前的） */
  numbers?: GameState
  /** 宿主結束時已經知道的場景對象（activity.end 的 result.with、result.pairs；M7-media-followups H）：和開場那一拍的對象合起來 */
  scenePeople?: string[]
}

export interface Settlement {
  entry: Settled
  /** 訂閱、打賞、紀錄、別人聽 activity.end 回的變更（不含 live.close） */
  changes: Change[]
  /** 收掉這一場的那一筆變更 */
  close: Change
  lines: string[]
  /** activity.end（種類 live）發出去的 result */
  result: Record<string, unknown>
  viewers: Viewers
  goals: Array<{ id: string; text: string; heat: number; tip: number; done: boolean }>
}

const TYPE_OF_HOST: Record<HostKind, string> = { battle: 'battle', scene: 'intimate', commission: 'battle', netrun: 'battle' }

/**
 * 這一場直播的帶子拍到了誰（M7-media-followups H；MEDIA 2.3、ADR 0026 6.3）：宿主是場景就是場景的對象（開場那一拍加上結束時的 with、pairs；單人沒有），
 * 宿主是戰鬥就是敵方單位裡有 actor 的人；其餘（副本、網內的行程、時段直播）沒有資料，不帶。不含主角；隊伍裡的人由 media 當成一起拍的。
 */
export function tapePeople(state: GameState, s: Pick<Session, 'host'>, extra: readonly string[] = []): string[] {
  const kind = s.host?.kind
  const out: string[] = []
  if (kind === 'scene') {
    const st = sceneStart(state)
    if (!st.solo) out.push(...st.people, ...extra)
  } else if (kind === 'battle') {
    for (const u of Object.values(state.battle?.units ?? {})) if (u.side === 'foe' && typeof u.actor === 'string' && u.actor !== '') out.push(u.actor)
  }
  return [...new Set(out)].filter((id) => id !== state.pc)
}

/**
 * 一場直播換成多少打賞：（熱度 × 8 ＋ 目標的打賞）× 時數（只有時段直播）× 館的倍率 × 館方抽成之後 × 主角在場合 live 的收入加成（M7-perk-stats；上鏡、怕鏡頭）。
 * 收播、進行中的「現在收播」與時段直播的預覽都用這一個。內場的館倍率是 0：內場的打賞只有館方照場熱算的那一筆（V56）。
 */
export function tipsOf(k: Kernel, state: GameState, s: Pick<Session, 'mode' | 'hours' | 'house'>, heat: number, goalTips = 0): number {
  const rules = liveRules(k)
  const hours = s.mode === 'slot' ? hourTips(rules.slot, s.hours) : 1
  return Math.floor((heat * rules.heat_tips + goalTips) * hours * (s.house?.tips_mult ?? 1) * (1 - (s.house?.cut ?? 0)) * incomeMult(k.stats, state, state.pc, ['live']) + 1e-9)
}

/** 收一場直播：純函式，回傳要併進報告的變更與句子。 */
export function settleSession(k: Kernel, state: GameState, s: Session, o: SettleOpts): Settlement {
  const rules = liveRules(k)
  const num = o.numbers ?? state
  const goals = s.goals.map((g): GoalRow => ({ ...g, done: goalMet(g.check, s.counts, s.peak) && !(o.early && capOnly(g.check)) }))
  const done = goals.filter((g) => g.done)
  const heat = s.heat + done.reduce((n, g) => n + g.heat, 0)
  const goalTips = done.reduce((n, g) => n + g.tip, 0)
  const viewers = viewersFrom(rules, meterOf(k, num, 'subs'), heat, viewsMultOf(s))
  const toChannel = s.house?.to_channel !== false
  // 冷門題材（時段直播的方向 niche）：訂閱換算 ×subs_mult
  const nicheMult = s.mode === 'slot' && s.plan?.direction === 'niche' ? rules.slot.niche.subs_mult : 1
  // 第一人稱直播（主角自己的錄影義體）：一般內容收播的訂閱 ×first_person.subs_mult（成人的是熱度 +1，開播時已經加了）
  const fpMult = s.camera?.first_person === true && !isAdultSession(s) ? rules.first_person.subs_mult : 1
  const subs = toChannel && k.meters.has('subs') ? Math.floor(subsOfHeat(rules, heat, viewers.viewers) * nicheMult * fpMult + 1e-9) : 0
  const tips = tipsOf(k, num, s, heat, goalTips)

  const changes: Change[] = []
  if (subs !== 0) changes.push({ op: 'meter', kind: 'subs', key: '_', delta: subs })
  if (tips > 0) changes.push({ op: 'cred', delta: tips })

  // 時段直播：成人種類記親密、其餘記日常（MEDIA 1.3；內容篩選的標籤跟著那一種的規則走）；紀錄與收播的閒話共用
  const slotTags = [...(s.mode === 'slot' && s.kind ? rules.slot.kinds[s.kind].tags : []), ...(s.house?.tags ?? [])]
  // 請 media 記一則（高品質、直播、宿主輸了帶戰敗的畫面）。live_record_quality 放在 hint 的 quality（media 讀它，加在這一則轉成素材的品質上、被鏡頭等級夾住；0km-W19）
  let recorded = false
  if (hookOwners(k, 'media.record').length > 0) {
    const tpl = templateById(k, s.template)
    const kind = s.host?.kind
    const quality = partyMax(k, num, RECORD_QUALITY_STAT)
    // 拍到了誰（偷播時 media 把他們記成沒有同意的人；非偷播是 aware）
    const people = tapePeople(num, s, o.scenePeople)
    const hint = {
      live: true, hq: true, consent: s.secret ? 'covert' : 'aware', ...(o.lost ? { lost: true } : {}), ...(kind ? { type: TYPE_OF_HOST[kind] } : {}), ...(kind === 'scene' ? { adult: true } : {}),
      ...(s.mode === 'slot' ? (s.kind === 'adult' ? { type: 'intimate', adult: true } : { type: 'daily' }) : {}), ...(slotTags.length > 0 ? { tags: [...slotTags] } : {}),
      ...(s.faction || people.length > 0 ? { involves: { ...(s.faction ? { factions: [s.faction] } : {}), ...(people.length > 0 ? { people } : {}) } } : {}), ...(quality > 0 ? { quality } : {}),
      // 開播時選的鏡頭：這一則紀錄的視角、拍的人與等級（media 讀 pov、by、grade）
      ...(s.camera ? { pov: { ...s.camera.pov }, by: s.camera.by, grade: s.camera.grade } : {}),
    }
    const label = s.mode === 'slot' && s.kind ? `${SLOT_KIND_NAME[s.kind]}時段直播` : `${tpl?.name ?? '直播'}${kind && kind !== 'netrun' ? `（${HOST_NAME[kind]}）` : ''}`
    for (const a of askHook(k, 'media.record', { state, source: { kind: 'live', ref: s.id }, label, hint })) {
      if (Array.isArray(a.result) && a.result.length > 0) { changes.push(...(clone(a.result) as Change[])); recorded = true }
    }
  }

  // 收播放一則關於主角的閒話（M7-media-followups CR；冷清與不進頻道的不放）。效果 buzz 沒有人註冊、驗不過就沒有，不擋收播
  const buzzed = buzzOfSettle(k, state, { tier: viewers.tier, toChannel, by: s.by, where: s.where, adult: isAdultSession(s), tags: slotTags })
  const buzzMade = buzzed ? buzzChanges(k, state, buzzed) : []
  if (buzzMade.length > 0) changes.push(...buzzMade)

  const entry: Settled = {
    id: s.id, at: toMinutes(num.time), mode: s.mode, template: s.template, heat, subs, tips, goals_done: done.length,
    goals: goals.map((g) => ({ text: g.text, done: g.done })),
    ...(recorded ? { record: true as const } : {}), ...(buzzed && buzzMade.length > 0 ? { buzz: buzzed } : {}), ...(o.lost ? { lost: true as const } : {}),
    viewers: viewers.viewers, tier: viewers.tier, ...(s.grade !== undefined ? { grade: s.grade } : {}), ...(toChannel ? {} : { off_channel: true as const }),
  }
  const result: Record<string, unknown> = {
    mode: s.mode, template: s.template, heat, viewers: viewers.viewers, subs, tips, goals_done: done.length, to_channel: toChannel,
    ...(s.host ? { host: { kind: s.host.kind, id: s.host.id } } : {}), ...(s.house ? { house: s.house.id } : {}), ...(s.kind ? { kind: s.kind } : {}), ...(s.hours ? { hours: s.hours } : {}), tier: viewers.tier, ...(s.grade !== undefined ? { grade: s.grade } : {}),
    ...(o.lost ? { lost: true } : {}), ...(s.secret ? { secret: true } : {}),
  }
  const end = endActivity(k, { state, kind: 'live', id: s.id, origin: { by: OWNER, ...(s.host ? { ref: s.host.id } : {}) }, outcome: o.early ? 'cut' : o.lost ? 'lost' : 'done', result })
  changes.push(...end.changes)

  // 結果的句子不帶機制數字（數字在變更與 live.end 那一拍的 data）
  const lines = ['直播收播了。']
  if (done.length > 0) lines.push('直播目標達成了。')
  if (subs > 0 && tips > 0) lines.push('訂閱漲了，打賞也入了帳。')
  else if (subs > 0) lines.push('訂閱漲了。')
  else if (tips > 0) lines.push('收到了一些打賞。')
  if (buzzMade.length > 0) lines.push('直播的事在城裡傳開了。')
  lines.push(...end.lines)

  return {
    entry, changes, close: { op: 'live.close', entry }, lines, result, viewers,
    goals: goals.map((g) => ({ id: g.id, text: g.text, heat: g.heat, tip: g.tip, done: g.done })),
  }
}

/** 場景結束換成熱度的加減（M5-live-houses；規則 scene_heat）：節奏到 best_min 加 best、不到 worst_below 加 worst，其餘不加不減。 */
export const sceneHeatDelta = (rules: { scene_heat: { best_min: number; best: number; worst_below: number; worst: number } }, pace: number): number =>
  pace >= rules.scene_heat.best_min ? rules.scene_heat.best : pace < rules.scene_heat.worst_below ? rules.scene_heat.worst : 0

type EndPayload = { state: GameState; kind: string; id: string; outcome: string; origin?: { by: string; ref?: string }; result?: Record<string, unknown> }

/**
 * 成人時段直播開的那一場單人場景結束了（activity.end，種類 scene、origin 是 live 與這一場的 id）：評價換成熱度的加減（夾在 0～這一場的上限），
 * 這一場的 scene 記成 done；之後照常收播（slotEnd）。沒有開在這一場上的場景（或不是 on）不處理。
 */
function onSceneEnd(k: Kernel, p: EndPayload, s: Session): ActivityEndReturn | undefined {
  if (p.kind !== 'scene' || s.mode !== 'slot' || s.scene !== 'on' || p.origin?.by !== OWNER || p.origin.ref !== s.id) return undefined
  const rules = liveRules(k)
  const pace = typeof p.result?.pace === 'number' && Number.isFinite(p.result.pace) ? p.result.pace : 0
  const delta = sceneHeatDelta(rules, pace)
  const before = s.heat
  const after = Math.min(s.cap ?? Infinity, Math.max(0, before + delta))
  const changes: Change[] = []
  if (after !== before) changes.push({ op: 'live.heat', delta: after - before })
  changes.push({ op: 'live.scene', state: 'done' })
  const lines = ['表演結束了。']
  if (after > before) lines.push('場子被你帶熱了一點。')
  else if (after < before) lines.push('這一場有點冷，熱度掉了。')
  return { changes, lines }
}

/** 收播那一拍（tag live.end）：這一場的數字。提早收播與宿主結束收播共用。 */
function endBeat(state: GameState, st: Settlement, early: boolean): TimelineBeat {
  const e = st.entry
  const text = early
    ? `你提早收了直播：熱度 ${e.heat}，觀看 ${st.viewers.viewers}，訂閱 ${e.subs >= 0 ? '+' : '−'}${Math.abs(e.subs)}，打賞 ${e.tips}。`
    : `直播收播了：熱度 ${e.heat}，觀看 ${st.viewers.viewers}，訂閱 ${e.subs >= 0 ? '+' : '−'}${Math.abs(e.subs)}，打賞 ${e.tips}。`
  return {
    layer: 'meat', ...(state.pc ? { actor: state.pc } : {}), text, tag: 'live.end',
    data: { id: e.id, mode: e.mode, heat: e.heat, goals: st.goals.filter((g) => g.done).map((g) => g.id), goals_done: e.goals_done, viewers: st.viewers.viewers, subs: e.subs, tips: e.tips, ...(early ? { early: true } : {}) },
  }
}

/** 掛鉤 activity.end：宿主（種類與 id 對得上）結束，就把這一場收掉，結算併進宿主結束的那一份。成人時段直播的單人場景結束換成熱度。 */
export function onActivityEnd(k: Kernel, p: EndPayload): ActivityEndReturn | undefined {
  const s = liveSession(p.state)
  if (s?.mode === 'slot') return onSceneEnd(k, p, s)
  if (!s || s.mode !== 'activity' || !s.host || s.host.kind !== p.kind || s.host.id !== p.id) return undefined
  // 場景結束時 result 帶的對象（with、pairs）也算拍到的人
  const r = p.result ?? {}
  const scenePeople = p.kind === 'scene' ? [...(typeof r.with === 'string' ? [r.with] : []), ...Object.keys(typeof r.pairs === 'object' && r.pairs !== null ? (r.pairs as Record<string, unknown>) : {})] : []
  const st = settleSession(k, p.state, s, { outcome: p.outcome, early: false, lost: LOST_OUTCOMES.includes(p.outcome), scenePeople })
  // 收播那一拍（live.end）：宿主結束時收播併在宿主結束的那一份裡，畫面與事件靠這一拍認得這一場的數字（和提早收播同一個格式）
  return { changes: [...st.changes, st.close], lines: st.lines, beats: [endBeat(p.state, st, false)] }
}

// ---- 提早收播 ----

/** 現在能不能提早收播：不能回傳完整的原因。 */
export function cutBlock(k: Kernel, state: GameState): string | null {
  const s = liveSession(state)
  if (!s) return '現在沒有在直播。'
  if (s.mode !== 'activity') return '時段直播要照時段的流程收播。'
  return k.activity.blockOf(state, `commit:${CUT_ACTION}`)
}

/**
 * 提早收播（活動直播）：和宿主結束時同一套結算，出自己的一份報告（live.cut，kind broadcast；那一拍 live.end 帶這一場的數字）。
 * 沒打完的時候只有「最多幾次」的目標還不算達成（還沒到終點，不然一開播就收等於白拿）。
 */
export function cutLive(k: Kernel, state: GameState): ReportDraft {
  const block = cutBlock(k, state)
  if (block) throw new ActionBlocked(block)
  const s = liveSession(state)!
  const st = settleSession(k, state, s, { outcome: 'cut', early: true, lost: false })
  const e = st.entry
  const text = `你提早收了直播：熱度 ${e.heat}，觀看 ${st.viewers.viewers}，訂閱 ${e.subs >= 0 ? '+' : '−'}${Math.abs(e.subs)}，打賞 ${e.tips}。`
  return {
    kind: 'broadcast', action: CUT_ACTION, location: clone(state.location), ...(state.pc ? { actor: state.pc } : {}), party: [],
    timeline: [{
      layer: 'meat', ...(state.pc ? { actor: state.pc } : {}), text, tag: 'live.end',
      data: { id: e.id, mode: e.mode, heat: e.heat, goals: st.goals.filter((g) => g.done).map((g) => g.id), goals_done: e.goals_done, viewers: st.viewers.viewers, subs: e.subs, tips: e.tips, early: true },
    }],
    changes: [...st.changes, st.close],
    outcome: { result: 'cut', summary: text },
    narration: { results: st.lines },
  }
}
