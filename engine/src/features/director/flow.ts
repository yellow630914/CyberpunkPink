// L6 功能 director 的流程：一個回合（或一個每天、每週的時間點）怎麼走一次導演（EVENTS 3.2、3.3、3.4 節）。
//
//   觸發點 ──▶ 每個範圍：冷卻過了、每天上限沒到、擲機率 ──▶ 篩選、依權重抽一件 ──▶ 候選
//   候選 ──▶ 通知：先放排隊的、再放新的，一回合最多 per_turn.notices 則，多的排到下一回合
//        └▶ 擋住型：有活動要開或進行中（副本、放行事件的活動如車上不算）→ 全部延後；否則先放延後的，沒有才在新的候選裡挑一件
//           找上家門的（討債、勢力上門；v0.1.7 F22）：主角不在自己的住處也延後，回去才放；到下一次週結還沒放就作廢
//
// 導演不改狀態：提交由外殼做。這裡回傳報告草稿（通知、開事件視窗的草稿、狀態的更新）。
// 一個「回合」裡可以走好幾次（turn.end 一次；time.passed 每個跨過的每天、每週各一次），它們共用同一個回合的上限：
// 回合的記號是那個行動的報告 id，存在 state.ext.director.turn。

import type { Change, GameState, GameTime, Kernel, Launch, ReportDraft, ReportTrigger } from '../../core'
import { ActionBlocked, clone, deriveRng, effectCtx, fromMinutes, isRecord, segmentDayOf, toMinutes, weeklyCrossings } from '../../core'
import { eventOpenable } from './cast'
import type { DirectorState, EventEntry, EventRules, Queued, Scope } from './model'
import {
  EVENT_KIND, EXT, GUARANTEE_AGAIN_DAYS, answerFlags, atOwnHome, cityBlockingToday, directorOf, eligibleEvents, eventRules, eventWeight, peopleHere, scopeCountToday, scopeOf, scopesOf,
} from './model'
import { poolEvents } from './pool'
import { SAVE_OP, UNSEED_OP } from './seed'
import { dropIdleSeams, fillNames, fillSeam, inheritTags, isSeam, seamEffects } from './seams'
import type { Tokens } from './tokens'
import { effectTokens, settleTokens, tokenNames, tokensOf } from './tokens'
import { isDirective, substitute } from './body'

/** 一次走導演：這一批觸發點，在這一刻。 */
export interface Pass {
  triggers: ReportTrigger[]
  at: GameTime
}

export interface RunOpts {
  /** 這一回合的記號（那個行動的報告 id） */
  turnKey: string
  /** 這一回合的報告帶著要開的活動（launch）：擋住型的事件全部延後 */
  launchPending: boolean
}

interface Candidate {
  scope: Scope
  event: EventEntry
  trigger: string
  /** 「長出來」的事件（效果 event_seed）：略過範圍的機率與冷卻、通知的每回合上限（W42） */
  forced?: boolean
  /** 找上家門的（討債、勢力上門）：主角在自己的住處才放行（F22） */
  home?: true
  /** 排著的那一筆是哪一刻排進去的（總分鐘）；找上家門的用它記「哪一天來過」 */
  since?: number
  /** 觸發點帶來的代號（where 的字串值，例：$faction；見 tokens.ts）；沒有是沒有這個欄位 */
  tokens?: Tokens
}

/** 候選的代號欄位（沒有就是空的，展開進物件用）。 */
/** 觸發點的代號加上長出來那一筆記的代號（後者蓋前者；event_seed 的 tokens，0js-A）。 */
const mergeTokens = (base: Tokens | undefined, extra: Tokens | undefined): Tokens | undefined => (extra ? { ...(base ?? {}), ...extra } : base)

const tokenField = (tokens: Tokens | undefined): { tokens?: Tokens } => (tokens ? { tokens: clone(tokens) } : {})

interface Run {
  k: Kernel
  /** 唯讀的狀態（掛鉤給的） */
  state: GameState
  /** 通知的效果結算用：把前面幾則通知的變更套上去，才不會兩則各自算得過、合起來付不出來 */
  sim: GameState
  rules: EventRules
  d: DirectorState
  /** 副本進行中 */
  commission: boolean
  /** 進行中的副本的 id（活動 commission 的 id）；沒有是 null */
  commissionId: string | null
  /** 副本以外還有活動進行中（戰鬥、場景、事件視窗……） */
  otherActive: boolean
  launchPending: boolean
  changed: boolean
  /** 這一次放行而要從 seeded 拿掉的（只經由 director.unseed 拿，整份寫回時 seeded 不帶，見 seed.ts） */
  unseeded: string[]
  notices: ReportDraft[]
  starts: ReportDraft[]
  /** 掛點 director.pool 的回答（這一次走導演裡同一個範圍與觸發點只問一次） */
  pool: Map<string, EventEntry[]>
}

const minutesOf = (t: GameTime): number => toMinutes(t)

/** 問活動「導演現在能不能開一件事件」用的那一次開活動（origin 只有導演自己，沒有發起它的功能）。 */
const DIRECTOR_LAUNCH: Launch = { kind: 'event', setup: {}, origin: { by: 'director' } }

/**
 * 網內行程的觸發點（netrun 的追蹤度門檻 trace、警戒 pressure）：只有行程還開著（netrun 或委託）才算數（0ik⑨）。
 * 追蹤度在戰鬥裡跨過 60 時事件排進佇列，打完拔線登出之後才放行：玩家已經不在網內，事件的「拔線」選項回「不在網內的行程裡」。
 * 行程收掉之後這兩個觸發點排著的事件作廢（不放行、也不重排）。
 */
const NET_POINTS: readonly string[] = ['trace', 'pressure']
const netGone = (run: Run, point: string): boolean => NET_POINTS.includes(point) && !run.k.activity.active(run.state).some((a) => a.kind === 'netrun' || a.kind === 'commission')

/** 副本進行中只放 in_commission 的範圍（EVENTS 3.4 節）。 */
const allowedHere = (run: Run, scope: Scope | undefined): scope is Scope => !!scope && (!run.commission || scope.in_commission)

function dedupeKey(t: ReportTrigger): string {
  return JSON.stringify([t.point, t.where ?? null])
}

/** 走一遍導演。回傳要提交的報告草稿（沒有事就是空的）。 */
export function runPasses(k: Kernel, state: GameState, passes: Pass[], o: RunOpts): ReportDraft[] {
  const before = directorOf(state)
  // 沒有任何範圍、也沒有排著的東西：不用走
  if (!state.pc) return []
  if (before.deferred.length === 0 && before.notices.length === 0 && passes.every((p) => p.triggers.length === 0)) return []
  const active = k.activity.active(state)
  const run: Run = {
    k, state, sim: clone(state), rules: eventRules(k), d: before,
    commission: active.some((a) => a.kind === 'commission'),
    commissionId: active.find((a) => a.kind === 'commission')?.id ?? null,
    // 副本以外還有活動進行中：放行「導演開事件」的活動不算（車上：擋住型的 transit_stop、wait 事件要在車上跳出來）；
    // 戰敗等待中、事件視窗、成人場景、戰鬥都不放行，照舊算
    otherActive: active.some((a) => a.kind !== 'commission' && !k.activity.permits(state, a.kind, 'event.start', undefined, DIRECTOR_LAUNCH)),
    launchPending: o.launchPending, changed: false, unseeded: [], notices: [], starts: [], pool: new Map(),
  }
  if (run.d.turn.key !== o.turnKey) run.d.turn = { key: o.turnKey, blocking: 0, notices: 0 }
  const scopes = scopesOf(k)
  for (const pass of passes) runPass(run, scopes, pass)
  takeOpen(run)
  const drafts = [...run.notices, ...run.starts]
  if (!run.changed) return drafts
  // 導演自己的整份：seeded 不在裡面（套用時保留現況的，別的功能同一個 time.passed 剛記的才不會被蓋掉）；放行的先拿掉
  const value: Record<string, unknown> = { ...clone(run.d) }
  delete value.seeded
  const save: Change = { op: SAVE_OP, value }
  const unseed = run.unseeded.map((id): Change => ({ op: UNSEED_OP, id }))
  if (drafts.length > 0) {
    drafts[0]!.changes.push(save)
    // 拿掉的放在最後一份：同一次走導演裡先長出來（某則通知的 director.seed）又放行的，才是先記後拿
    drafts[drafts.length - 1]!.changes.push(...unseed)
  } else drafts.push({ kind: 'system', action: 'director.queue', location: clone(state.location), party: [], timeline: [], changes: [...unseed, save], outcome: { result: 'queued', summary: '有一件事排到之後再發生。' } })
  return drafts
}

/**
 * 事件視窗（M2-event-run）開的時候把「開著的事件」寫在 state.ext.director.open，也就是和導演自己的狀態同一個 ext 變更。
 * 導演這一回合還要改自己的部分（冷卻、件數、佇列），最後一筆整份寫回去會把剛開的事件蓋掉：
 * 所以先把開始的報告裡寫給 state.ext.director 的那一筆拆下來，只取 open 併進導演自己的狀態，由最後那一筆一起寫。
 */
function takeOpen(run: Run): void {
  for (const draft of run.starts) {
    draft.changes = draft.changes.filter((c) => {
      if (c.op !== 'ext' || c.key !== EXT) return true
      const open = isRecord(c.value) ? c.value.open : undefined
      if (isRecord(open)) run.d.open = clone(open)
      else delete run.d.open
      run.changed = true
      return false
    })
  }
}

function runPass(run: Run, scopes: Scope[], pass: Pass): void {
  const { d } = run
  const now = minutesOf(pass.at)
  // 到期的作廢（不吃冷卻）
  const alive = (q: Queued): boolean => q.until > now
  if (d.deferred.some((q) => !alive(q)) || d.notices.some((q) => !alive(q))) {
    d.deferred = d.deferred.filter(alive)
    d.notices = d.notices.filter(alive)
    run.changed = true
  }

  const candidates = collect(run, scopes, pass, now)
  const fresh = (blocking: boolean) => candidates.filter((c) => (c.event.blocking !== false) === blocking)
  releaseNotices(run, fresh(false), pass.at)
  releaseBlocking(run, fresh(true), pass.at, now)
}

// ---- 一：每個範圍擲一次，得到候選 ----

/** 掛點 director.pool 對這個範圍、這個觸發點的回答（合成的候選）；同一次走導演只問一次。 */
function pooled(run: Run, scope: Scope, point: string): EventEntry[] {
  const key = `${scope.id}\u0000${point}`
  let got = run.pool.get(key)
  if (!got) {
    got = poolEvents(run.k, run.state, scope, point)
    run.pool.set(key, got)
  }
  return got
}

/** 這個範圍現在擲得了嗎：副本進行中只放 in_commission 的、每天的件數沒滿、沒在冷卻。collect 與 previewScope 共用。 */
function scopeOpen(d: DirectorState, commission: boolean, scope: Scope, at: GameTime): boolean {
  if (commission && !scope.in_commission) return false
  if (scope.daily_cap !== null && scopeCountToday(d, scope.id, at.day) >= scope.daily_cap) return false
  return minutesOf(at) >= (d.scopes[scope.id]?.until ?? 0)
}

/** 這個範圍、這個觸發點的候選與權重（過了內容篩選、重複天數、where、when、requires；權重 0 的拿掉）。collect 與 previewScope 共用。 */
function weightedPool(k: Kernel, state: GameState, scope: Scope, point: string, at: GameTime, where: Record<string, unknown> | undefined, exclude: ReadonlySet<string>, extra: readonly EventEntry[]): Array<{ e: EventEntry; w: number; tokens?: Tokens }> {
  const bound = new Map<string, Tokens>()
  const pool = eligibleEvents(k, state, scope, point, { ...(where ? { where } : {}), at, exclude, ...(extra.length > 0 ? { extra } : {}), bound })
  return pool.map((e) => ({ e, w: eventWeight(k, state, e, bound.get(e.id)), ...(bound.has(e.id) ? { tokens: bound.get(e.id)! } : {}) })).filter((x) => x.w > 0)
}

/** 掛點 director.preview 的回答：照 collect 同一條篩選、不擲骰，這一個範圍的這一個觸發點現在的機率與候選（權重比）。 */
export interface ScopePreview { chance: number; events: Array<{ id: string; name: string; weight_pct: number }> }

export function previewScope(k: Kernel, state: GameState, scopeId: string, point: string, where?: Record<string, unknown>): ScopePreview {
  const none: ScopePreview = { chance: 0, events: [] }
  const scope = scopeOf(k, scopeId)
  const prob = scope?.triggers[point]
  if (!scope || prob === undefined) return none
  const d = directorOf(state)
  const commission = k.activity.active(state).some((a) => a.kind === 'commission')
  if (!scopeOpen(d, commission, scope, state.time)) return none
  const queued = new Set([...d.deferred, ...d.notices].map((q) => q.event))
  const weighted = weightedPool(k, state, scope, point, state.time, where, queued, poolEvents(k, state, scope, point))
  const total = weighted.reduce((n, x) => n + x.w, 0)
  if (total <= 0) return none
  const nameOf = (e: EventEntry): string => (typeof e.name === 'string' && e.name.trim() ? e.name : typeof e.title === 'string' && e.title.trim() ? e.title : typeof e.text === 'string' && e.text.trim() ? e.text : e.id)
  const events = weighted
    .map(({ e, w }) => ({ id: e.id, name: nameOf(e), weight_pct: Math.round((w / total) * 1000) / 10 }))
    .sort((a, b) => b.weight_pct - a.weight_pct || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
  return { chance: prob, events }
}

/**
 * 還欠著保底的事件 id：guarantee_once 而且還沒放行過；或放行過、隔了 GUARANTEE_AGAIN_DAYS 天、它自己的「答過了」旗標還沒立（again；選了「先不要」「做別的」）。
 */
function guaranteeOwed(k: Kernel, state: GameState, d: DirectorState, at: GameTime): { owed: Set<string>; again: Set<string> } {
  const done = d.guaranteed ?? []
  const today = segmentDayOf(at, k.timeRules)
  const owed = new Set<string>(), again = new Set<string>()
  for (const e of k.content.list<EventEntry>(EVENT_KIND)) {
    if (e.guarantee_once !== true) continue
    if (!done.includes(e.id)) { owed.add(e.id); continue }
    if (today - (d.seen[e.id] ?? -Infinity) < GUARANTEE_AGAIN_DAYS) continue
    const flags = answerFlags(e)
    if (flags.length === 0 || flags.some((key) => state.flags[key] === true)) continue
    owed.add(e.id)
    again.add(e.id)
  }
  return { owed, again }
}

/** 帳單結算那一份帶的討債觸發點（features/home 的 debtBefore 發的）。 */
export const isDebt = (t: ReportTrigger): boolean => t.point === 'weekly' && t.where?.debt === true

/** 家的週報告帶的勢力上門（features/home 擲中才發；v0.1.7 F20）。 */
export const isVisit = (t: ReportTrigger): boolean => t.point === 'weekly' && t.where?.visit !== undefined

function collect(run: Run, scopes: Scope[], pass: Pass, now: number): Candidate[] {
  const { k, state, d } = run
  const out: Candidate[] = []
  const got = new Set<string>()
  const seen = new Set<string>()
  const queued = new Set([...d.deferred, ...d.notices].map((q) => q.event))
  for (const trigger of pass.triggers) {
    const key = dedupeKey(trigger)
    if (seen.has(key) || netGone(run, trigger.point)) continue
    seen.add(key)
    const where = trigger.where ? { where: trigger.where } : {}
    // 代號：觸發點 where 的，加上 director.bind 替這一件綁的（M7-engine-H BN14；eligibleEvents 記在 bound）
    const tokens = tokenField(tokensOf(trigger.where))
    // 長出來的事件（event_seed）：它的觸發點出現了就直接放行，不擲範圍的機率、不看冷卻；requires、where、when、內容篩選照查（eligibleEvents）
    for (const row of d.seeded ?? []) {
      if (queued.has(row.id) || out.some((c) => c.event.id === row.id)) continue
      const event = k.content.get<EventEntry>(EVENT_KIND, row.id)
      const scope = event ? scopes.find((s) => s.id === event.scope) : undefined
      if (!event || !allowedHere(run, scope)) continue
      const bound = new Map<string, Tokens>()
      if (eligibleEvents(k, state, scope, trigger.point, { ...where, at: pass.at, exclude: queued, seeded: true, bound }).some((e) => e.id === row.id)) {
        out.push({ scope, event, trigger: trigger.point, forced: true, ...tokenField(mergeTokens(bound.has(row.id) ? bound.get(row.id) : tokens.tokens, row.tokens)) })
      }
    }
    // 保底一次（guarantee_once；0it）：條件第一次全部成立的這個觸發點就放行，不擲範圍的機率與冷卻；放行過的（recordRelease 記）不再保底。
    // 其餘照查（eligibleEvents：內容篩選、repeat_days、where、when、requires），所以條件沒成立、被篩選關掉的這一次不送也不記。
    // 放行過而玩家還沒答的，隔一天再保一次（guaranteeOwed 的 again）
    const { owed, again } = guaranteeOwed(k, state, d, pass.at)
    if (owed.size > 0) {
      for (const scope of scopes) {
        if (!allowedHere(run, scope)) continue
        const bound = new Map<string, Tokens>()
        const taken = out.filter((c) => c.forced)
        const exclude = taken.length > 0 ? new Set([...queued, ...taken.map((c) => c.event.id)]) : queued
        for (const event of eligibleEvents(k, state, scope, trigger.point, { ...where, at: pass.at, exclude, only: owed, again, bound })) {
          out.push({ scope, event, trigger: trigger.point, forced: true, ...(bound.has(event.id) ? tokenField(bound.get(event.id)) : tokens) })
        }
      }
    }
    // 每個週一的討債（weekly 帶 debt）必有一件（使用者 2026-12-02；v0.1.7 F18）：只在寫了 where.debt 的事件裡抽，不看範圍的冷卻與每天上限，手上有事就延後
    const debt = isDebt(trigger)
    // 找上家門的在委託裡也排（之前週報告寫了有人上門、事件卻不見），委託結束回到住處才跳
    // 勢力上門（weekly 帶 visit）機率已經由家擲過，同一個辦法：只在寫了 where.visit 的事件裡抽、一定來。
    // 同一個範圍別的 weekly 事件（有人來搜、討債）今天來過、排著、或這一次就要來，就不疊上去
    const visit = isVisit(trigger)
    const sure = debt ? 'debt' : visit ? 'visit' : null
    for (const scope of scopes) {
      const prob = scope.triggers[trigger.point]
      if (prob === undefined || (got.has(scope.id) && !visit)) continue
      if (sure === null && !scopeOpen(d, run.commission, scope, pass.at)) continue
      if (visit && k.content.list<EventEntry>(EVENT_KIND).some((e) => e.scope === scope.id && e.triggers.includes('weekly')
        && (queued.has(e.id) || d.seen[e.id] === pass.at.day || out.some((c) => c.event.id === e.id)))) continue
      // 所有亂數用「存檔種子＋時間＋觸發點＋範圍」：回退之後重來會得到同樣的結果
      const rng = deriveRng(state.rng, `director/${now}/${trigger.point}/${scope.id}`)
      if (!rng.chance(prob)) continue
      // 篩選後一件都沒有：當作沒發生，不吃冷卻。已經當成「長出來」放行的這一回合不再抽第二次
      const taken = out.filter((c) => c.forced)
      const exclude = taken.length > 0 ? new Set([...queued, ...taken.map((c) => c.event.id)]) : queued
      const weighted = weightedPool(k, state, scope, trigger.point, pass.at, trigger.where, exclude, pooled(run, scope, trigger.point)).filter((x) => sure === null || x.e.where?.[sure] !== undefined)
      if (weighted.length === 0) continue
      const pick = rng.weighted(weighted, (x) => x.w)
      got.add(scope.id)
      out.push({ scope, event: pick.e, trigger: trigger.point, ...(sure !== null ? { forced: true, home: true as const } : {}), ...(pick.tokens ? tokenField(pick.tokens) : tokens) })
    }
  }
  return out
}

// ---- 放行之後記下 ----

function recordRelease(run: Run, c: Candidate, at: GameTime): void {
  const { d, rules } = run
  const now = minutesOf(at)
  const prev = d.scopes[c.scope.id]
  d.scopes[c.scope.id] = { until: now + Math.round(c.scope.cooldown_hours * 60), day: at.day, count: (prev?.day === at.day ? prev.count : 0) + 1 }
  // 找上家門的（F22）：記它排進去的那一天，不是回到家的那一天；不然週四才開門，下個週一的那一件會被 repeat_days 擋掉
  d.seen[c.event.id] = c.home && c.since !== undefined ? fromMinutes(c.since).day : at.day
  // 保底只送一次：放行過（保底或隨機抽到）就記下，之後照原本的機率與 repeat_days（0it）；還沒答過的例外看 guaranteeOwed
  if (c.event.guarantee_once === true && !(d.guaranteed ?? []).includes(c.event.id)) d.guaranteed = [...(d.guaranteed ?? []), c.event.id]
  // 長出來的事件放行一次就拿掉（排隊之後才放行的也算）
  if (d.seeded?.some((x) => x.id === c.event.id)) {
    d.seeded = d.seeded.filter((x) => x.id !== c.event.id)
    if (d.seeded.length === 0) delete d.seeded
    if (!run.unseeded.includes(c.event.id)) run.unseeded.push(c.event.id)
  }
  // 同一件委託不重複：記在這件委託名下；換了一件委託就從頭記
  if (c.scope.unique_in_commission && run.commissionId !== null) {
    d.in_commission = d.in_commission?.id === run.commissionId ? { id: run.commissionId, events: [...d.in_commission.events, c.event.id] } : { id: run.commissionId, events: [c.event.id] }
  }
  if (c.event.category) d.recent = [...d.recent, c.event.category].slice(-Math.max(0, rules.category_recent))
  if (c.event.blocking !== false) {
    if (!c.scope.in_commission) d.city = { day: at.day, blocking: cityBlockingToday(d, at.day) + 1 }
    d.turn.blocking += 1
  } else d.turn.notices += 1
  run.changed = true
}

/** 下一次週結（週一 06:00）的總分鐘。 */
const nextWeek = (k: Kernel, at: GameTime): number => {
  const next = weeklyCrossings(at, { ...at, day: at.day + 7 }, k.timeRules)[0]
  return next ? minutesOf(next) : minutesOf(at) + 7 * 1440
}

const queueOf = (k: Kernel, c: Candidate, at: GameTime): Queued => ({
  event: c.event.id, scope: c.scope.id, trigger: c.trigger, from: minutesOf(at),
  until: c.home ? nextWeek(k, at) : minutesOf(at) + Math.round(c.scope.defer_hours * 60), ...tokenField(c.tokens), ...(c.home ? { home: true as const } : {}),
})

function enqueue(list: Queued[], q: Queued): boolean {
  if (list.some((x) => x.event === q.event)) return false
  list.push(q)
  return true
}

// ---- 二：不擋的事件（通知） ----

function noticeDraft(run: Run, c: Candidate): ReportDraft | null {
  const { k, state, sim } = run
  const e = c.event
  // 不擋的事件：效果當場結算（內建的，照寫的算）。feed、later（DATA 第 4 節）接在後面，沒有人註冊那個效果就略過
  // 觸發點帶來的代號（$faction 等，見 tokens.ts）：換得到的換掉，換不到的效果整筆略過
  const ids: Record<string, string> = { ...effectTokens(k, c.tokens), pc: state.pc ?? 'pc' }
  const names: Record<string, string> = { ...tokenNames(k, c.tokens, state), pc: state.actors[ids.pc!]?.name ?? ids.pc! }
  const written = settleTokens(dropIdleSeams(k, e.effects ?? []).map((x) => (isSeam(x) ? inheritTags(fillSeam(x, ids, names), e.tags) : substitute(x, ids))), isDirective, isSeam)
  const res = k.effects.resolve([...written, ...seamEffects(k, e, ids, names, e.tags)], effectCtx(k, sim, { source: 'builtin' }))
  if (res.errors.length > 0) return null
  // event_seed 是導演專用的變更（director.seed，套用時合併現況），留在這則通知的 changes 裡；這裡先套在 sim 上，後面的通知才看得到
  k.changes.applyAll(sim, res.changes)
  const grown = (directorOf(sim).seeded ?? []).filter((x) => !(run.d.seeded ?? []).some((y) => y.id === x.id) && !run.unseeded.includes(x.id))
  if (grown.length > 0) run.d.seeded = [...(run.d.seeded ?? []), ...grown]
  // 通知的字裡的代號換成名字（M7-tuning-engine Q1，和 eventView 同一套）
  const text = e.text !== undefined ? fillNames(e.text, names) : e.id
  return {
    kind: 'event', action: 'event.notice', location: clone(state.location), party: [],
    timeline: [{ layer: 'meat', text, tag: 'event.notice', data: { event: e.id, scope: c.scope.id, trigger: c.trigger } }],
    changes: res.changes,
    outcome: { result: 'notice', summary: text },
    narration: { results: res.lines.filter((x) => x.length > 0) },
    ...(e.adult === true ? { adult: true } : {}),
  }
}

/** 先放排隊的，再放這一次新的；一回合最多 per_turn.notices 則，多的排到下一回合。 */
function releaseNotices(run: Run, fresh: Candidate[], at: GameTime): void {
  const { k, d, rules } = run
  const limit = rules.per_turn.notices
  const mine: Candidate[] = []
  // 排隊的：副本進行中只收 in_commission 的範圍；內容不見了、標籤現在關掉的就作廢
  const kept: Queued[] = []
  for (const q of d.notices) {
    const scope = scopeOf(k, q.scope)
    // 合成的候選（掛點 director.pool）不在資料裡：再問一次，那個功能現在還要給才放（id 的格式是「功能:…」）
    const event = k.content.get<EventEntry>(EVENT_KIND, q.event) ?? (scope && q.event.includes(':') ? pooled(run, scope, q.trigger).find((x) => x.id === q.event) : undefined)
    if (!event || !scope || !eventOpenable(run.state.rules, event) || netGone(run, q.trigger)) { run.changed = true; continue }
    // 要認識的人現在找不到（0lz）：先留著，不要換陌生人頂上
    if (!allowedHere(run, scope) || !peopleHere(k, run.state, event, q.tokens)) { kept.push(q); continue }
    if (d.turn.notices + mine.length < limit) { mine.push({ scope, event, trigger: q.trigger, ...tokenField(q.tokens) }); run.changed = true } else kept.push(q)
  }
  d.notices = kept
  for (const c of fresh) {
    // 長出來的事件不受每回合的通知上限管（W42）
    if (c.forced || d.turn.notices + mine.length < limit) mine.push(c)
    else if (enqueue(d.notices, queueOf(k, c, at))) run.changed = true
  }
  for (const c of mine) {
    const draft = noticeDraft(run, c)
    if (!draft) continue
    run.notices.push(draft)
    recordRelease(run, c, at)
  }
}

// ---- 三：擋住行動的事件 ----

/** 放行一件擋住型的事件：開事件視窗（沒有人登記 event 這種活動、或活動現在開不成，就排隊）。成功回傳 true。 */
function startEvent(run: Run, c: Candidate, at: GameTime): boolean {
  const { k, state, d } = run
  if (!k.activity.get('event')) return false
  let drafts: ReportDraft[]
  try {
    drafts = k.activity.start(k, state, 'event', { event: c.event.id, ...tokenField(c.tokens) }, { by: 'director', ext: { scope: c.scope.id, trigger: c.trigger } })
  } catch (e) {
    if (e instanceof ActionBlocked) return false
    throw e
  }
  if (drafts.length === 0) return false
  run.starts.push(...drafts)
  d.deferred = d.deferred.filter((q) => q.event !== c.event.id)
  recordRelease(run, c, at)
  return true
}

function releaseBlocking(run: Run, fresh: Candidate[], at: GameTime, now: number): void {
  const { k, d, rules } = run
  const day = at.day
  const defer = (c: Candidate): void => {
    if (enqueue(d.deferred, queueOf(k, c, at))) run.changed = true
  }
  // 沒有人登記事件視窗：全部改成排隊，不丟錯（之後有人登記了，下一個可以放行的回合就放）
  if (!k.activity.get('event')) {
    fresh.forEach(defer)
    return
  }
  // 這一回合有活動要開、或有活動進行中、或擋住型的名額用完：全部延後（不論範圍的 lost）
  if (run.otherActive || run.launchPending || d.turn.blocking >= rules.per_turn.blocking) {
    fresh.forEach(defer)
    return
  }
  // 找上家門的，主角在委託裡、或不在自己的住處：排著等他回去
  const home = !run.commission && atOwnHome(k, run.state)
  if (!home) {
    fresh.filter((c) => c.home).forEach(defer)
    fresh = fresh.filter((c) => !c.home)
  }
  const cityOk = (scope: Scope): boolean => scope.in_commission || cityBlockingToday(d, day) < rules.city_daily_blocking
  const scopeOk = (scope: Scope): boolean => scope.daily_cap === null || scopeCountToday(d, scope.id, day) < scope.daily_cap
  // 長出來的擋住型事件不看範圍每天的上限（其餘照舊：一個事件視窗、城裡每天的上限）
  const candOk = (c: Candidate): boolean => cityOk(c.scope) && (c.forced === true || scopeOk(c.scope))

  // 先放延後的
  let released = false
  for (const q of [...d.deferred]) {
    const event = k.content.get<EventEntry>(EVENT_KIND, q.event)
    const scope = scopeOf(k, q.scope)
    if (!event || !scope || !eventOpenable(run.state.rules, event) || netGone(run, q.trigger)) {
      d.deferred = d.deferred.filter((x) => x !== q && x.event !== q.event)
      run.changed = true
      continue
    }
    if (q.home && !home) continue
    if (q.until <= now || !allowedHere(run, scope) || !cityOk(scope) || !scopeOk(scope) || !peopleHere(k, run.state, event, q.tokens)) continue
    if (startEvent(run, { scope, event, trigger: q.trigger, ...tokenField(q.tokens), ...(q.home ? { home: q.home, since: q.from } : {}) }, at)) {
      released = true
      break
    }
  }

  // 新的候選：沒有放過延後的才挑一件；其餘照 lost 作廢或延後
  const ok = fresh.filter(candOk)
  // 長出來的先（它是「一定會有」的後續）；其餘照原來的挑法
  const pool = ok.some((c) => c.forced) ? ok.filter((c) => c.forced) : ok
  let winner: Candidate | null = null
  if (!released && pool.length > 0) {
    // 有優先序的贏（小的先）；同一級（都沒有優先序也算）隨機留一個
    const rank = (c: Candidate): number => c.scope.priority ?? Infinity
    const best = Math.min(...pool.map(rank))
    const top = pool.filter((c) => rank(c) === best)
    winner = top.length === 1 ? top[0]! : deriveRng(run.state.rng, `director/${now}/pick`).pick(top)
    if (!startEvent(run, winner, at)) {
      defer(winner)
      winner = null
    }
  }
  for (const c of fresh) {
    if (c === winner) continue
    if (c.scope.lost === 'defer') defer(c)
  }
}

// ---- 四：玩家手動叫出排隊的事件（M7-engine-followups-3 第 8 項；待處理清單的「叫出來」） ----

/** 叫出來的那一件：還在排隊（deferred、沒過期）的那一筆；沒有是 undefined。 */
function queuedOf(state: GameState, event: string): Queued | undefined {
  const now = toMinutes(state.time)
  return directorOf(state).deferred.find((q) => q.event === event && q.until > now)
}

/**
 * 現在能不能手動叫出這一件排隊的擋住型事件（null 是可以，字串是原因）：要還在排隊、沒過期；內容還在、題材沒被關；
 * 有人登記事件視窗；委託進行中只叫得出委託裡的範圍；別的活動（戰鬥、場景、開著的事件視窗……）擋著不行。
 * 城裡與範圍每天的上限不管（玩家自己要處理的；導演自己放行時才看）。唯讀。
 */
export function callBlock(k: Kernel, state: GameState, event: string): string | null {
  const q = queuedOf(state, event)
  if (!q) return '這件事已經不在排隊了。'
  const entry = k.content.hasKind(EVENT_KIND) ? k.content.get<EventEntry>(EVENT_KIND, q.event) : undefined
  const scope = scopeOf(k, q.scope)
  if (!entry || !scope || !eventOpenable(state.rules, entry)) return '這件事已經不在了。'
  if (!peopleHere(k, state, entry, q.tokens)) return '要找的人現在不在。'
  if (q.home && !atOwnHome(k, state)) return '要先回到自己的住處。'
  if (!k.activity.get('event')) return '現在沒有辦法打開事件。'
  const active = k.activity.active(state)
  if (active.some((a) => a.kind === 'commission') && !scope.in_commission) return '委託進行中，這件事要等委託結束再處理。'
  const busy = active.find((a) => a.kind !== 'commission' && !k.activity.permits(state, a.kind, 'event.start', undefined, DIRECTOR_LAUNCH))
  if (busy) return k.activity.get(busy.kind)?.reason(state, 'event.start') ?? '現在有別的事在進行，等它結束再處理。'
  return null
}

/**
 * 手動叫出一件排隊的擋住型事件（待處理清單「叫出來」；dev/adr/0033 第八節）：照導演自己放行的同一套開事件視窗（startEvent），
 * 從排隊裡拿掉、記一次放行（冷卻與件數照算）。回傳要提交的報告草稿（交給 Game.commit）。callBlock 不是 null 時丟 ActionBlocked。
 */
export function callDeferred(k: Kernel, state: GameState, event: string): ReportDraft[] {
  const why = callBlock(k, state, event)
  if (why) throw new ActionBlocked(why)
  const q = queuedOf(state, event)!
  const active = k.activity.active(state)
  const run: Run = {
    k, state, sim: clone(state), rules: eventRules(k), d: directorOf(state),
    commission: active.some((a) => a.kind === 'commission'), commissionId: active.find((a) => a.kind === 'commission')?.id ?? null,
    otherActive: false, launchPending: false, changed: false, unseeded: [], notices: [], starts: [], pool: new Map(),
  }
  const entry = k.content.get<EventEntry>(EVENT_KIND, q.event)!
  const scope = scopeOf(k, q.scope)!
  if (!startEvent(run, { scope, event: entry, trigger: q.trigger, ...tokenField(q.tokens), ...(q.home ? { home: q.home, since: q.from } : {}) }, state.time)) throw new ActionBlocked('現在打不開這件事。')
  takeOpen(run)
  const drafts = run.starts
  const value: Record<string, unknown> = { ...clone(run.d) }
  delete value.seeded
  drafts[0]!.changes.push({ op: SAVE_OP, value })
  drafts[drafts.length - 1]!.changes.push(...run.unseeded.map((id): Change => ({ op: UNSEED_OP, id })))
  return drafts
}
