// 系列設計師的草稿（規格 dev/work/quest-designer-v2.md 第 4 節）：進行中的系列變成一份可以存的純資料，和讀回來。寫法照 ../draft.ts；存在哪裡是介面的事。
// 只挑要的欄位寫：目錄（讀回來照現在的世界重切）、請求紀錄、整組檢查的結果、錯誤的技術細節都不存。玩家寫的字原樣存，不看內容（最高準則）。

import type { GameState } from '../../../core'
import { clone, isRecord } from '../../../core'
import type { SeriesPlan } from '../../../shell/ai/seriesDesigner'
import type { WorldView } from '../../world/types'
import { rewardSlots } from '../assemble'
import type { SavedDesign, Shape } from '../draft'
import { OUTCOMES, SCENE, designFits, emptyDesignerForm, fits, packDraft, timeFits } from '../draft'
import { designerErrorBrief } from '../errors'
import type { DesignerOutcome, QuestDesign } from '../types'
import { catalogOf } from './person'
import { startSeries } from './plan'
import type { SeriesDesign, SeriesStale, SeriesUnused } from './types'

export const SERIES_DRAFT_VERSION = 1

type Kept = Pick<SeriesDesign, 'settings' | 'person' | 'plan' | 'links' | 'events' | 'stale' | 'errors' | 'planErrors' | 'feedback' | 'ids' | 'outcome'>
type SavedUnused = Exclude<SeriesUnused, { kind: 'quest' }> | (Omit<Extract<SeriesUnused, { kind: 'quest' }>, 'draft'> & { draft: SavedDesign })

interface SeriesDraft extends Kept {
  v: typeof SERIES_DRAFT_VERSION
  quests: Record<string, SavedDesign>
  unused: SavedUnused[]
  error?: { kind: string; message: string }
}

const mapValues = <A, B>(rec: Readonly<Record<string, A>>, f: (v: A) => B): Record<string, B> => Object.fromEntries(Object.entries(rec).map(([k, v]) => [k, f(v)]))

/** 一條任務的稿：存的欄位和第一版的草稿一樣。 */
const saveQuest = (q: QuestDesign): SavedDesign => packDraft(emptyDesignerForm(), q)!.design!

export function packSeries(design: SeriesDesign): unknown {
  const d = design
  const draft: SeriesDraft = {
    v: SERIES_DRAFT_VERSION, settings: d.settings, person: d.person, plan: d.plan, links: d.links, quests: mapValues(d.quests, saveQuest), events: d.events,
    unused: d.unused.map((u): SavedUnused => (u.kind === 'quest' ? { ...u, draft: saveQuest(u.draft) } : u)),
    stale: d.stale, errors: d.errors, planErrors: d.planErrors, feedback: d.feedback, ids: d.ids, outcome: d.outcome,
    ...(d.error ? { error: { kind: d.error.kind, message: designerErrorBrief(d.error).head } } : {}),
  }
  return clone(draft)
}

// ---- 讀回來：只看形狀，不看寫了什麼；代號不在大綱裡的稿照樣收 ----

const SETTINGS: Shape = { request: '', districts: [''], person: '', quests: 0, events: 0, tags: [''] }
const ITEM: Shape = { key: '', kind: '', title: '', gist: '', moment: '', block: '', facility: '', after: [''], on: '', affinity: 0, who: [''] }
const PLAN: Shape = { title: '', summary: '', slug: '', items: [ITEM] }
const EFFECTS: Shape = [{ kind: '', who: '', amount: 0, item: '', qty: 0 }]
const EVENT: Shape = { key: '', text: '', hint: '', options: [{ text: '', check: { skill: '', dc: 0 }, success: EFFECTS, fail: EFFECTS }] }
const PERSON: Shape = {
  slug: '', name: '', gender: '', age: 0, occupation: '', note: '', home: '', paths: [''], haunts: [{ block: '', facility: '', time: [''] }], kit: [''], appearance: '', outfit: '',
  personality: '', background: '', work: '', wants: '', fears: '', leanings: '', hook: '', lines: [''], knows: [{ npc: '', rel: '' }],
}
const STALE: readonly SeriesStale[] = ['item', 'person', 'before']

const recordOf = (v: unknown, ok: (x: unknown) => boolean): boolean => isRecord(v) && Object.values(v).every(ok)
const isLines = (v: unknown): boolean => fits(v, [''])
/** S5 才加的格子（時段、先不要）：舊的草稿沒有，讀回來照樣用 */
const itemFits = (v: unknown): boolean => fits(v, ITEM) && timeFits(v)
const isText = (v: unknown): boolean => typeof v === 'string'
/** 場景是選填的：有就要整個對。 */
const eventFits = (v: unknown): boolean => fits(v, EVENT) && (v as { options: Array<{ scene?: unknown; later?: unknown }> }).options
  .every((o) => (o.scene === undefined || fits(o.scene, SCENE)) && (o.later === undefined || typeof o.later === 'boolean'))
const unusedFits = (v: unknown): boolean => isRecord(v) && itemFits(v.item) && (v.kind === 'quest' ? designFits(v.draft) : v.kind === 'event' && eventFits(v.draft))

function draftFits(raw: unknown): raw is SeriesDraft {
  return isRecord(raw) && raw.v === SERIES_DRAFT_VERSION && fits(raw.settings, SETTINGS)
    && (raw.person === null || fits(raw.person, PERSON)) && (raw.plan === null || (fits(raw.plan, PLAN) && (raw.plan as SeriesPlan).items.every(itemFits)))
    && recordOf(raw.links, isText) && recordOf(raw.quests, designFits) && recordOf(raw.events, eventFits) && Array.isArray(raw.unused) && raw.unused.every(unusedFits)
    && recordOf(raw.stale, (x) => Array.isArray(x) && x.every((w) => STALE.includes(w as SeriesStale))) && recordOf(raw.errors, isLines) && isLines(raw.planErrors)
    && recordOf(raw.feedback, (x) => typeof x === 'number' && Number.isFinite(x))
    && (raw.ids === null || (isRecord(raw.ids) && isText(raw.ids.series) && recordOf(raw.ids.items, isText) && recordOf(raw.ids.leads, isText)
      && (raw.ids.person === undefined || isText(raw.ids.person))))
    && OUTCOMES.includes(raw.outcome as DesignerOutcome) && (raw.error === undefined || fits(raw.error, { kind: '', message: '' }))
}

export function unpackSeries(view: WorldView, raw: unknown, state: GameState | null = null): SeriesDesign | null {
  if (!draftFits(raw)) return null
  const { v: _v, settings, quests, unused, error, ...rest } = clone(raw)
  const base = { ...startSeries(view, settings, state), catalog: catalogOf(view, { settings, person: rest.person, ids: rest.ids }, state) }
  const readQuest = ({ error: failed, ...q }: SavedDesign): QuestDesign => ({
    ...q, catalog: base.catalog, slots: q.outline && q.nodes ? rewardSlots(q.outline, q.nodes) : [], quest: null, problems: [], records: [],
    ...(failed ? { error: { ...failed, details: [] } as NonNullable<QuestDesign['error']> } : {}),
  })
  return {
    ...base, ...rest, quests: mapValues(quests, readQuest),
    unused: unused.map((u): SeriesUnused => (u.kind === 'quest' ? { ...u, draft: readQuest(u.draft) } : u)),
    ...(error ? { error: { ...error, details: [] } as NonNullable<SeriesDesign['error']> } : {}),
  }
}
