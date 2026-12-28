// 系列設計師叫 AI 的編排（規格 dev/work/quest-designer-v2.md 第 3.8、3.9 與第 9.2 節）：新的人物、大綱、一件一件寫、整組檢查之後的回送。
// 寫法照 ../run.ts：都回新的一份、不改傳進來的、永遠不丟錯；取消、AI 關著、失敗記在 outcome 與 error，寫好的都留著。AI 交的數字與字原樣收下。
// 系列裡的任務就是第一版的三個階段（runOutline、runRest、runFix），只多帶 series（seriesBrief 組的字）。

import type { GameState } from '../../../core'
import { clone, isRecord } from '../../../core'
import type { Game } from '../../../shell'
import { isAdultDesign } from '../../../shell/ai/questDesigner'
import type { SeriesDesignerInput, SeriesEventsOut, SeriesPerson, SeriesPlan, SeriesPlanItem, SeriesQuestBrief } from '../../../shell/ai/seriesDesigner'
import { SERIES_DESIGNER_CHAIN, SERIES_DESIGNER_TASK, SERIES_EVENT_BATCH, seriesBrief } from '../../../shell/ai/seriesDesigner'
import type { RewriteInput } from '../../../shell/ai/designerParts'
import { usageRecordsOf } from '../../prompts/usage'
import type { WorldContext, WorldView } from '../../world/types'
import { buildView, findEntry, winnerOf } from '../../world/view'
import { designerErrorBrief, isLineError } from '../errors'
import { assembleDesign, designReady, runFix, runOutline, runRest, startDesign } from '../run'
import type { DesignerRunOpts, QuestDesign } from '../types'
import { seriesCatalog } from './catalog'
import { checkSeries, eventFixable } from './check'
import { isReady, itemsOf, linkOf, markStale, own, questSettingsOf, waitsForFail } from './common'
import { ctxWith, takePerson, viewWithout } from './person'
import { adoptPlan, pendingItems, putDraft, streetInNet } from './plan'
import type { SeriesDesign, SeriesRunOpts } from './types'
import { SERIES_FEEDBACK_MAX, SERIES_PERSON_KEY } from './types'

type Failure = NonNullable<SeriesDesign['error']>
type Progress = Parameters<NonNullable<SeriesRunOpts['onProgress']>>[0]

/** 給玩家看的錯誤，一條一句：驗證不過、格式不對是檢查結果；其他（斷網、金鑰……）只有第一句白話，技術細節留在 error.details。 */
const linesOf = (error: Failure): string[] => (isLineError(error.kind) && error.details.length > 0 ? [...error.details] : [designerErrorBrief(error).head])

/** 跑完了：上一次的失敗不算數。 */
function finish(d: SeriesDesign): void {
  d.outcome = 'done'
  delete d.error
}

/** 交一份目前的稿給介面存（這一次還沒跑完：上一次的結果不算數）。 */
function tellDraft(d: SeriesDesign, o: SeriesRunOpts): void {
  if (!o.onDraft) return
  const now: SeriesDesign = { ...clone(d), outcome: 'none' }
  delete now.error
  o.onDraft(now)
}

/**
 * 叫一次 series_designer。成功回交的稿；退路、失敗、取消把結果記在 d 上、回 null，呼叫的人就停。
 */
async function ask<V>(game: Game, d: SeriesDesign, input: SeriesDesignerInput, o: SeriesRunOpts, previousError: readonly string[] = []): Promise<V | null> {
  const stop = (outcome: SeriesDesign['outcome'], error: Failure | undefined): null => {
    d.outcome = outcome
    if (error) d.error = clone(error)
    else delete d.error
    return null
  }
  if (o.signal?.aborted) return stop('cancelled', { kind: 'cancel', message: '取消', details: [] })
  let r
  try {
    r = await game.prompts.run(SERIES_DESIGNER_TASK, input, {
      chain: SERIES_DESIGNER_CHAIN,
      adult: isAdultDesign(d.settings),
      ...(previousError.length > 0 ? { previousError: [...previousError] } : {}),
      ...(o.signal ? { signal: o.signal } : {}),
    })
  } catch (e) {
    return stop('failed', { kind: 'bad_request', message: '這一階段沒有跑成。', details: [e instanceof Error ? e.message : String(e)] })
  }
  d.records.push(...usageRecordsOf(SERIES_DESIGNER_TASK, r, { trial: false, ...(o.save !== undefined ? { save: o.save } : {}) }))
  if (r.status === 'done') return clone(r.value) as V
  if (r.status === 'fallback') return stop('unavailable', r.error)
  const error = r.error ?? { kind: 'validation' as const, message: '沒有拿到合格的稿', details: [] }
  return stop(error.kind === 'cancel' ? 'cancelled' : 'failed', error)
}

/** 已經有稿的是重寫：請求附上一版與玩家想怎麼改。 */
const rewriteOf = (last: unknown, o: SeriesRunOpts): RewriteInput => (last === null || last === undefined ? {} : { last: clone(last), wish: o.wish ?? '' })

// ---- 新的人物 ----

export async function runSeriesPerson(game: Game, view: WorldView, design: SeriesDesign, state: GameState | null = null, o: SeriesRunOpts = {}): Promise<SeriesDesign> {
  const d = clone(design)
  if (!o.signal?.aborted) o.onProgress?.({ step: 'person', keys: [], done: 0, total: 1, feedback: false })
  // 目錄裡沒有他自己：不能寫成認識自己
  const settings = { ...d.settings, person: '' }
  const person = await ask<SeriesPerson>(game, d, { stage: 'person', settings, catalog: seriesCatalog(viewWithout(view, d), settings), ...rewriteOf(d.person, o) }, o)
  if (person === null) {
    if (d.outcome === 'failed' && d.error) d.errors[SERIES_PERSON_KEY] = linesOf(d.error)
    return d
  }
  takePerson(view, d, person, state)
  tellDraft(d, o)
  finish(d)
  return d
}

// ---- 大綱 ----

export async function runSeriesPlan(game: Game, design: SeriesDesign, o: SeriesRunOpts = {}): Promise<SeriesDesign> {
  const d = clone(design)
  if (!o.signal?.aborted) o.onProgress?.({ step: 'plan', keys: [], done: 0, total: 1, feedback: false })
  const plan = await ask<SeriesPlan>(game, d, { stage: 'plan', settings: d.settings, catalog: d.catalog, ...rewriteOf(d.plan, o) }, o)
  if (plan === null) {
    if (d.outcome === 'failed' && d.error) d.planErrors = linesOf(d.error)
    return d
  }
  // 街上的時機放在內海：帶這一份與哪幾件錯再送一次。還是錯就照收，大綱的問題會列給玩家；第二次沒拿到合格的稿，第一份也留著
  const bad = streetInNet(plan, d.catalog)
  let again: SeriesPlan | null = null
  if (bad.length > 0) {
    tellDraft(d, o)
    if (!o.signal?.aborted) o.onProgress?.({ step: 'plan', keys: [], done: 0, total: 1, feedback: true })
    again = await ask<SeriesPlan>(game, d, { stage: 'plan', settings: d.settings, catalog: d.catalog, draft: clone(plan) }, o,
      bad.map((x) => `${x.key} 的 moment：${x.block} 是內海的街區，street 在那裡永遠遇不到；換成 facility 並填 facility，或換一個不在內海的街區。`))
  }
  adoptPlan(d, again ?? plan)
  tellDraft(d, o)
  if (bad.length === 0 || again !== null) finish(d)
  return d
}

// ---- 任務與事件 ----

const strOf = (v: unknown): string => (typeof v === 'string' ? v : '')
const recsOf = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.filter(isRecord) : [])

/** 事件看得到的任務摘要：寫好的照玩家改過的稿組；指到已經有的任務線從世界的那一筆取（查不到就沒有）。 */
function questBriefs(view: WorldView, d: SeriesDesign): SeriesQuestBrief[] {
  return itemsOf(d).filter((x) => x.kind === 'quest' && isReady(d, x)).flatMap((x): SeriesQuestBrief[] => {
    const link = linkOf(d, x)
    if (link !== undefined) {
      const found = findEntry(view, 'quest', link)
      if (!found) return []
      const q = winnerOf(found).entry as Record<string, unknown>
      return [{
        key: x.key, title: strOf(q.title) || link,
        beats: recsOf(q.nodes).map((n) => ({ title: strOf(n.title), result: isRecord(n.success) ? strOf(n.success.text) : '' })),
        endings: recsOf(q.endings).map((e) => ({ title: strOf(e.title), summary: strOf(e.summary), failed: e.failed === true })),
      }]
    }
    const { outline, nodes } = own(d.quests, x.key)!
    return [{
      key: x.key, title: outline!.title,
      beats: outline!.beats.map((b) => ({ title: b.title, result: nodes!.find((n) => n.key === b.key)?.success ?? '' })),
      endings: outline!.endings.map((e) => ({ title: e.title, summary: e.summary, failed: e.failed })),
    }]
  })
}

/** 任務每次跑之前換上系列現在的目錄與大綱（玩家改過之後的）；請求紀錄跑完併到系列那一份。 */
const inSeries = (d: SeriesDesign, key: string, q: QuestDesign): QuestDesign =>
  ({ ...q, catalog: d.catalog, series: seriesBrief(d.plan!, d.catalog, key), needsFail: waitsForFail(d, key), records: [] })

/** 任務寫到一半交一份：請求紀錄接在系列已經有的後面（中途關掉也不少記）。kept 是原本的稿還沒換掉（重寫、回送），只交紀錄。 */
const tellQuest = (d: SeriesDesign, key: string, now: QuestDesign, o: SeriesRunOpts, kept: boolean): void =>
  tellDraft({ ...d, records: [...d.records, ...now.records], ...(kept ? {} : { quests: { ...d.quests, [key]: { ...now, records: [] } } }) }, o)

const questOpts = (o: SeriesRunOpts): DesignerRunOpts => ({ ...(o.signal ? { signal: o.signal } : {}), ...(o.save !== undefined ? { save: o.save } : {}) })

/** 一條任務停住的原因記到系列上：沒拿到合格的稿就記在這一件。 */
function questStopped(d: SeriesDesign, key: string, q: QuestDesign): void {
  d.outcome = q.outcome === 'cancelled' || q.outcome === 'unavailable' ? q.outcome : 'failed'
  if (q.error) d.error = clone(q.error)
  else delete d.error
  if (d.outcome === 'failed') d.errors[key] = [...q.errors.outline, ...q.errors.nodes, ...q.errors.rewards]
}

/** 寫一條任務：沒有稿從大綱寫起，寫到一半從那一階段接；已經寫好的是重寫，三個階段都成功才換掉原本的。成功回 true。 */
async function questStep(game: Game, ctx: WorldContext, packId: string, view: WorldView, d: SeriesDesign, item: SeriesPlanItem, o: SeriesRunOpts, tell: (p: Pick<Progress, 'feedback' | 'quest'>) => void): Promise<boolean> {
  const key = item.key, old = own(d.quests, key)
  const rewrite = old !== undefined && designReady(old)
  // 接著寫的：大綱是上一次寫的，那時候標的建議重寫還算數
  const marks = !rewrite && old?.status.outline === 'done' ? own(d.stale, key) : undefined
  const opts: DesignerRunOpts = {
    ...questOpts(o),
    ...(rewrite ? { rewrite: { wish: o.wish ?? '', last: old } } : o.wish !== undefined ? { rewrite: { wish: o.wish } } : {}),
    onProgress: ({ feedback, ...quest }) => tell({ feedback, quest }),
    onDraft: (now) => tellQuest(d, key, now, o, rewrite),
  }
  let q = inSeries(d, key, old !== undefined && !rewrite ? old : startDesign(view, questSettingsOf(d.settings)))
  if (q.status.outline === 'failed' && q.outline !== null) q = await runFix(game, ctx, packId, q, opts) // 玩家改過之後不合格的大綱：帶著錯誤回送
  else if (q.status.outline !== 'done') q = await runOutline(game, q, opts)
  if (q.status.outline === 'done') q = await runRest(game, ctx, packId, q, { ...opts, ...(q.status.nodes === 'done' ? { only: 'rewards' } : {}) })
  if (!designReady(q)) {
    d.records.push(...q.records)
    if (!rewrite && q.outline !== null) d.quests[key] = { ...q, records: [] }
    questStopped(d, key, q)
    return false
  }
  putDraft(d, key, q)
  if (marks) d.stale[key] = marks
  // 重寫過的：接在它後面、寫好的事件是照舊的結局寫的（這一次也要重寫的，寫成了標記就會拿掉）
  if (rewrite) for (const x of itemsOf(d)) if (x.kind === 'event' && x.after.includes(key) && own(d.events, x.key)) markStale(d, x.key, 'before')
  return true
}

/** 寫一批事件。again 是回送（帶目前的稿與那幾條錯）。成功回 true；沒拿到合格的稿，錯誤記在這一批的每一件。 */
async function eventsStep(game: Game, view: WorldView, d: SeriesDesign, keys: string[], o: SeriesRunOpts, again: { previousError: string[] } | null): Promise<boolean> {
  const written = keys.flatMap((k) => own(d.events, k) ?? [])
  const out = await ask<SeriesEventsOut>(game, d, {
    stage: 'events', settings: d.settings, catalog: d.catalog, plan: d.plan!, keys, quests: questBriefs(view, d),
    ...(again ? { draft: keys.map((k) => d.events[k]!) } : rewriteOf(written.length > 0 ? written : null, o)),
  }, o, again?.previousError)
  if (out === null) {
    if (d.outcome === 'failed' && d.error) for (const k of keys) d.errors[k] = linesOf(d.error)
    return false
  }
  for (const e of out.events) putDraft(d, e.key, e)
  return true
}

export async function runItems(game: Game, ctx: WorldContext, packId: string, design: SeriesDesign, keys?: readonly string[], o: SeriesRunOpts = {}): Promise<SeriesDesign> {
  const d = clone(design)
  if (!d.plan) return d
  const named = new Set(keys ?? pendingItems(d))
  const want = itemsOf(d).filter((x) => named.has(x.key) && linkOf(d, x) === undefined)
  const events = want.filter((x) => x.kind === 'event').map((x) => x.key)
  const view = buildView(ctx), world = ctxWith(ctx, packId, view, d)
  let done = 0
  for (const x of want) {
    if (x.kind !== 'quest') continue
    if (!(await questStep(game, world, packId, view, d, x, o, (p) => o.onProgress?.({ step: 'quest', keys: [x.key], done, total: want.length, ...p })))) return d
    done++
    tellDraft(d, o)
  }
  for (let i = 0; i < events.length; i += SERIES_EVENT_BATCH) {
    const batch = events.slice(i, i + SERIES_EVENT_BATCH)
    if (!o.signal?.aborted) o.onProgress?.({ step: 'events', keys: batch, done, total: want.length, feedback: false })
    if (!(await eventsStep(game, view, d, batch, o, null))) return d
    done += batch.length
    tellDraft(d, o)
  }
  finish(d)
  return d
}

// ---- 整組檢查之後的回送 ----

/** 回送一條任務：錯在任務點或報酬、大綱沒有錯的才送（大綱的錯留給玩家，同第一版）。null 是沒有可送的。 */
async function questFix(game: Game, ctx: WorldContext, packId: string, d: SeriesDesign, key: string, o: SeriesRunOpts, tell: () => void): Promise<boolean | null> {
  const q = assembleDesign(ctx, packId, inSeries(d, key, d.quests[key]!))
  const stages = new Set(q.problems.filter((p) => p.problem.level === 'error').map((p) => p.stage))
  if (stages.has('outline') || !(stages.has('nodes') || stages.has('rewards'))) return null
  if (!o.signal?.aborted) tell()
  const next = await runFix(game, ctx, packId, q, { ...questOpts(o), onDraft: (now) => tellQuest(d, key, now, o, true) })
  if (next.outcome === 'done' && designReady(next)) {
    putDraft(d, key, next)
    return true
  }
  d.records.push(...next.records) // 沒寫成：原本的那一份照舊
  questStopped(d, key, next)
  return false
}

export async function runSeriesFix(game: Game, ctx: WorldContext, packId: string, design: SeriesDesign, o: SeriesRunOpts = {}): Promise<SeriesDesign> {
  let d = checkSeries(ctx, packId, design)
  const problems = d.problems
  const errorsOf = (key: string): SeriesDesign['problems'] => problems.filter((p) => p.key === key && p.problem.level === 'error')
  const bad = itemsOf(d).filter((x) => (own(d.feedback, x.key) ?? 0) < SERIES_FEEDBACK_MAX
    && (x.kind === 'quest' ? errorsOf(x.key).length > 0 : errorsOf(x.key).some(eventFixable)))
  const view = buildView(ctx), world = ctxWith(ctx, packId, view, d)
  let done = 0, changed = false, failure: Pick<SeriesDesign, 'outcome' | 'error'> | null = null
  for (const { key, kind } of bad) {
    const count = (own(d.feedback, key) ?? 0) + 1, marks = own(d.stale, key)
    const tell = (): void => o.onProgress?.({ step: kind === 'quest' ? 'quest' : 'events', keys: [key], done, total: bad.length, feedback: true })
    let ok: boolean | null
    if (kind === 'quest') ok = await questFix(game, world, packId, d, key, o, tell)
    else {
      if (!o.signal?.aborted) tell()
      ok = await eventsStep(game, view, d, [key], o, { previousError: errorsOf(key).filter(eventFixable).map((p) => p.line) })
    }
    done++
    if (ok === null) continue
    if (ok) {
      // 只改了列出來的錯：次數與建議重寫換稿時清掉了，記回來
      d.feedback[key] = count
      if (marks) d.stale[key] = marks
      changed = true
      tellDraft(d, o)
      continue
    }
    failure = { outcome: d.outcome, ...(d.error ? { error: d.error } : {}) }
    // 這一件交不出合格的稿：算送過一次，換下一件；取消、斷線、AI 關著就停，下次從這一件接
    if (d.outcome !== 'failed' || !isLineError(d.error?.kind)) break
    d.feedback[key] = count
  }
  if (bad.length === 0) return d
  if (changed) d = checkSeries(ctx, packId, d)
  else d.problems = problems
  finish(d)
  return failure ? { ...d, ...failure } : d
}
