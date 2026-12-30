// 系列設計師的大綱與稿（規格 dev/work/quest-designer-v2.md 第 4 節）：開一份新的、玩家改大綱、哪些還沒寫、哪些建議重寫、換上玩家改的稿。
// 不跑 AI。都回新的一份、不改傳進來的、不丟錯；玩家的字原樣收下，不檢查也不改寫。
// 稿裡只有代號與內容，接線在 assemble.ts 才算：調先後、改門檻、刪一件都不動別件的稿，只有改到內容的那一件標建議重寫。

import type { GameState } from '../../../core'
import { clone } from '../../../core'
import type { SeriesEventDraft, SeriesPlan, SeriesPlanItem, SeriesSettings } from '../../../shell/ai/seriesDesigner'
import { SERIES_EVENTS_MAX, SERIES_QUESTS_MAX, checkSeriesPlan } from '../../../shell/ai/seriesDesigner'
import type { WorldView } from '../../world/types'
import type { QuestDesign } from '../types'
import { seriesCatalog } from './catalog'
import type { SeriesBlockRow } from './catalog'
import { contentOfItem, hasDraft, isReady, itemOf, itemsOf, linkOf, markStale, own } from './common'
import type { SeriesDesign, SeriesItemStatus, SeriesPlanEdit, SeriesUnused } from './types'
import { SERIES_PLAN_KEY } from './types'

export function startSeries(view: WorldView, settings: SeriesSettings, state: GameState | null = null): SeriesDesign {
  return {
    settings: clone(settings), catalog: seriesCatalog(view, settings, state), person: null, plan: null, links: {}, quests: {}, events: {}, unused: [],
    stale: {}, errors: {}, planErrors: [], problems: [], feedback: {}, ids: null, outcome: 'none', records: [],
  }
}

// ---- 改大綱 ----

/** 不再指到已經有的任務線。放過世界包時記下的 id 是別人的那一條，一起忘掉：不然變回要寫的一件之後會蓋掉它。 */
function unlink(d: SeriesDesign, key: string): void {
  const quest = own(d.links, key)
  if (quest === undefined) return
  if (d.ids && own(d.ids.items, key) === quest) delete d.ids.items[key]
  delete d.links[key]
}

/** 這一件不在大綱裡了：稿收進沒用到的，其他記在它名下的都清掉。放過世界包的 id 留著，加回來時還是同一筆。 */
function retire(d: SeriesDesign, item: SeriesPlanItem): void {
  const quest = own(d.quests, item.key), event = own(d.events, item.key)
  if (quest?.outline) d.unused.push({ item, kind: 'quest', draft: quest })
  if (event) d.unused.push({ item, kind: 'event', draft: event })
  unlink(d, item.key)
  for (const rec of [d.quests, d.events, d.stale, d.errors, d.feedback]) delete rec[item.key]
}

/** 換上一份新的大綱（d 是自己的那一份，直接改）：代號與種類對得上的稿留著，內容變了標建議重寫；對不上的收進沒用到的。 */
export function adoptPlan(d: SeriesDesign, plan: SeriesPlan): void {
  const before = itemsOf(d)
  d.plan = plan
  d.planErrors = []
  delete d.stale[SERIES_PLAN_KEY]
  d.problems = []
  for (const old of before) {
    const now = itemOf(d, old.key)
    if (!now || now.kind !== old.kind) retire(d, old)
    else if (hasDraft(d, old.key) && contentOfItem(now) !== contentOfItem(old)) markStale(d, old.key, 'item')
  }
}

function editOne(d: SeriesDesign, key: string, patch: Partial<SeriesPlanItem>): void {
  const item = itemOf(d, key)
  if (!item) return
  const before = contentOfItem(item)
  // 代號與種類不能改（稿是照它們記的）；沒寫的格子不動
  for (const [k, v] of Object.entries(clone(patch))) if (v !== undefined && k !== 'key' && k !== 'kind') Object.assign(item, { [k]: v })
  if (hasDraft(d, key) && contentOfItem(item) !== before) markStale(d, key, 'item')
}

function removeOne(d: SeriesDesign, plan: SeriesPlan, key: string): void {
  const gone = itemOf(d, key)
  if (!gone) return
  plan.items = plan.items.filter((x) => x !== gone)
  for (const x of plan.items) {
    if (!x.after.includes(key)) continue
    x.after = [...new Set(x.after.flatMap((k) => (k === key ? gone.after : [k])))]
    if (x.after.length === 0) x.on = 'any'
  }
  retire(d, gone)
}

export function editPlan(design: SeriesDesign, edit: SeriesPlanEdit): SeriesDesign {
  const d = clone(design)
  const plan = d.plan
  if (!plan) return d
  d.problems = []
  delete d.stale[SERIES_PLAN_KEY]
  switch (edit.op) {
    case 'meta':
      if (edit.title !== undefined) plan.title = edit.title
      if (edit.summary !== undefined) plan.summary = edit.summary
      break
    case 'item': editOne(d, edit.key, edit.patch); break
    case 'remove': removeOne(d, plan, edit.key); break
    case 'add':
      if (!itemOf(d, edit.item.key)) plan.items.splice(edit.at ?? plan.items.length, 0, clone(edit.item))
      break
    case 'link':
      if (itemOf(d, edit.key)?.kind !== 'quest') break
      unlink(d, edit.key)
      if (edit.quest !== null) d.links[edit.key] = edit.quest
      break
    case 'move': {
      const from = plan.items.findIndex((x) => x.key === edit.key), to = from + edit.by
      if (from >= 0 && to >= 0 && to < plan.items.length) plan.items.splice(to, 0, ...plan.items.splice(from, 1))
      break
    }
  }
  return d
}

// ---- 大綱的問題 ----

/** 檢查寫的欄位名與固定的值換成中文。 */
const PLAIN: Readonly<Record<string, string>> = {
  items: '大綱', title: '標題', summary: '簡介', slug: '系列的代號', key: '代號', kind: '種類', gist: '說明', moment: '時機', block: '街區', facility: '設施',
  time: '時段', after: '前一件', on: '成功或失敗之後', affinity: '好感', who: '登場的人', any: '都可以', good: '成功之後', bad: '失敗之後',
}

/** checkSeriesPlan 的一句寫給玩家看：代號（與「代號（items[0]）」「items[0]」）換成標題，欄位名換成中文；查不到的 id 照留。一次換完，換上去的標題不會再被換。 */
function plainPlanLine(line: string, items: readonly SeriesPlanItem[]): string {
  const name = (i: number): string => (items[i]?.title.trim() ? `「${items[i]!.title}」` : `第 ${i + 1} 件`)
  return line.replace(/(?:[^\s：（）、]+（)?items\[(\d+)\]）?|(?<![A-Za-z0-9_])[a-z][a-z0-9_]*(?![A-Za-z0-9_])/g, (w, i: string | undefined) => {
    const at = i !== undefined ? Number(i) : items.findIndex((x) => x.key === w)
    return at >= 0 ? name(at) : own(PLAIN, w) ?? w
  }).replace(/ 的 |(?<=」)的 /g, '的')
}

/** 時機是街上、卻放在內海的那幾件（手寫的事件由 studio/world/eventPlace.ts 提醒）：內海的街區不發街頭的觸發點，永遠遇不到（系列的事件只在街頭那一組抽）。 */
export function streetInNet(plan: SeriesPlan, catalog: SeriesDesign['catalog']): SeriesPlanItem[] {
  const net = new Set((catalog.blocks as SeriesBlockRow[]).filter((b) => b.net).map((b) => b.id))
  return plan.items.filter((x) => x.kind === 'event' && x.moment === 'street' && net.has(x.block))
}

export function planProblems(design: SeriesDesign): string[] {
  const plan = design.plan
  if (!plan) return ['還沒有大綱。']
  // 玩家自己加的不受「這次要幾件」限制，只看整個系列的上限（那幾格是給 AI 的）
  const settings = { ...design.settings, quests: SERIES_QUESTS_MAX, events: SERIES_EVENTS_MAX }
  const r = checkSeriesPlan(plan, { stage: 'plan', settings, catalog: design.catalog })
  const out = r.ok ? [] : r.errors.map((e) => plainPlanLine(e, plan.items))
  for (const x of streetInNet(plan, design.catalog)) out.push(`「${x.title}」是在街上遇到的，可是那個街區在內海，永遠遇不到：請換一個時機，或換一個街區。`)
  for (const x of plan.items) for (const key of x.after) {
    const prev = itemOf(design, key)
    if (!prev) continue
    const at = `「${x.title}」接在「${prev.title}」`
    if (linkOf(design, prev) !== undefined) {
      if (x.moment === 'lead') out.push(`${at}後面，可是那是已經有的任務線，程式不改它，所以給不了線索：請換一個時機，或接在別件後面。`)
      continue
    }
    if (x.on !== 'bad') continue
    const endings = own(design.quests, key)?.outline?.endings
    if (prev.kind === 'quest' && endings && !endings.some((e) => e.failed)) out.push(`${at}失敗之後，可是那條任務沒有失敗的結局，永遠不會開。`)
    const options = own(design.events, key)?.options
    if (prev.kind === 'event' && options && !options.some((o) => o.check.skill !== '' && !o.later)) out.push(`${at}失敗之後，可是那件事件沒有要檢定的選項，永遠不會開。`)
  }
  return out
}

// ---- 每一件的稿 ----

export function itemStatus(design: SeriesDesign, key: string): SeriesItemStatus {
  const item = itemOf(design, key)
  if (!item) return 'todo'
  if (linkOf(design, item) !== undefined) return 'link'
  if (own(design.errors, key)) return 'failed'
  if (isReady(design, item)) return 'done'
  return own(design.quests, key)?.outline ? 'partial' : 'todo'
}

/** 還沒寫好的：任務在前、事件在後。重寫沒成功、但原本的稿還在的不算（一樣放得進世界包）。 */
export function pendingItems(design: SeriesDesign): string[] {
  return (['quest', 'event'] as const).flatMap((kind) => itemsOf(design).filter((x) => x.kind === kind && !isReady(design, x)).map((x) => x.key))
}

/** 換上一件的稿（d 是自己的那一份）：這一件之前的錯誤、建議重寫、回送的次數都不算了。 */
export function putDraft(d: SeriesDesign, key: string, draft: QuestDesign | SeriesEventDraft): void {
  if ('options' in draft) d.events[key] = { ...draft, key }
  else {
    // 請求紀錄只記在系列那一份，不重複算
    d.records.push(...draft.records)
    d.quests[key] = { ...draft, records: [] }
  }
  for (const rec of [d.stale, d.errors, d.feedback]) delete rec[key]
  d.problems = []
}

const kindOf = (draft: QuestDesign | SeriesEventDraft): SeriesPlanItem['kind'] => ('options' in draft ? 'event' : 'quest')

/** 大綱沒有這一件、或種類不對時原樣回。 */
export function editItem(design: SeriesDesign, key: string, draft: QuestDesign | SeriesEventDraft): SeriesDesign {
  const d = clone(design)
  if (itemOf(d, key)?.kind === kindOf(draft)) putDraft(d, key, clone(draft))
  return d
}

/**
 * 沒用到的稿放回某一件；那一件原本有稿就換到沒用到的那一堆，不會不見。種類不一樣、指到已經有的任務線、查不到的原樣回。
 * 這份稿是照另一個標題、說明或地點寫的，就標建議重寫。
 */
export function restoreDraft(design: SeriesDesign, index: number, key: string): SeriesDesign {
  const d = clone(design)
  const picked = d.unused[index], item = itemOf(d, key)
  if (!picked || !item || picked.kind !== item.kind || linkOf(d, item) !== undefined) return d
  const old = picked.kind === 'quest' ? own(d.quests, key) : own(d.events, key)
  d.unused.splice(index, 1)
  if (old) d.unused.push({ item: clone(item), kind: picked.kind, draft: old } as SeriesUnused)
  putDraft(d, key, picked.draft)
  if (contentOfItem(picked.item) !== contentOfItem(item)) markStale(d, key, 'item')
  return d
}
