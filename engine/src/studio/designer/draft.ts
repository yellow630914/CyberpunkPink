// 任務設計師的草稿（SD-2；dev/work/quest-designer-v2.md 第 4 節）：需求那幾格與進行中的設計變成一份可以存的純資料，和讀回來。純函式；存在哪裡是介面的事。
// 只挑要的欄位寫：目錄不存（讀回來時照現在的世界重切）、組好的那一筆與檢查結果不存（要用時再組）、請求紀錄與錯誤的技術細節不存。
// 金鑰從來不進 QuestDesign；技術細節是服務商的原話，不存就不會夾帶。玩家寫的字原樣存，不看內容（最高準則）。

import type { GameState } from '../../core'
import { clone, isRecord } from '../../core'
import type { DesignerSettings, DesignerStage } from '../../shell/ai/questDesigner'
import { DESIGNER_STAGES } from '../../shell/ai/questDesigner'
import type { WorldView } from '../world/types'
import { rewardSlots } from './assemble'
import { designerErrorBrief } from './errors'
import { startDesign } from './run'
import type { DesignerOutcome, DesignerStageStatus, QuestDesign } from './types'

export const DESIGN_DRAFT_VERSION = 1

/** 面板上的那幾格（還沒按「寫大綱」也要留著）：設定加上「成人」有沒有勾。 */
export interface DesignerForm extends DesignerSettings {
  adult: boolean
}

export const emptyDesignerForm = (): DesignerForm => ({ request: '', prefix: 'oth', districts: [], people: [], adult: false, tags: [] })

export type SavedDesign = Pick<QuestDesign, 'settings' | 'outline' | 'nodes' | 'partial' | 'rewards' | 'status' | 'errors' | 'kinds' | 'feedback' | 'outcome'> & { error?: { kind: string; message: string } }

export interface DesignDraft {
  v: typeof DESIGN_DRAFT_VERSION
  form: DesignerForm
  design: SavedDesign | null
}

const settingsOf = (s: DesignerSettings): DesignerSettings => ({ request: s.request, prefix: s.prefix, districts: [...s.districts], people: [...s.people], tags: [...s.tags] })

/** 草稿存成一份純資料。什麼都還沒寫（和空白的一樣）是 null。 */
export function packDraft(form: DesignerForm, design: QuestDesign | null): DesignDraft | null {
  const f: DesignerForm = { ...settingsOf(form), adult: form.adult }
  if (design === null && JSON.stringify(f) === JSON.stringify({ ...settingsOf(emptyDesignerForm()), adult: false })) return null
  if (design === null) return clone({ v: DESIGN_DRAFT_VERSION, form: f, design: null })
  const d = design
  return clone({
    v: DESIGN_DRAFT_VERSION, form: f,
    design: {
      settings: settingsOf(d.settings), outline: d.outline, nodes: d.nodes, ...(d.partial ? { partial: d.partial } : {}), rewards: d.rewards,
      status: d.status, errors: d.errors, ...(d.kinds ? { kinds: d.kinds } : {}), feedback: d.feedback, outcome: d.outcome,
      ...(d.error ? { error: { kind: d.error.kind, message: designerErrorBrief(d.error).head } } : {}),
    },
  })
}

// ---- 讀回來：只看形狀（畫面與組合用得到的格子都在、型別對），不看寫了什麼 ----

export type Shape = string | number | boolean | readonly [Shape] | { readonly [k: string]: Shape }

export function fits(v: unknown, shape: Shape): boolean {
  if (Array.isArray(shape)) return Array.isArray(v) && v.every((x) => fits(x, shape[0] as Shape))
  if (typeof shape === 'object') return isRecord(v) && Object.entries(shape).every(([k, s]) => fits(v[k], s as Shape))
  return typeof v === typeof shape && (typeof v !== 'number' || Number.isFinite(v))
}

const SETTINGS: Shape = { request: '', prefix: '', districts: [''], people: [''], tags: [''] }
const FORM: Shape = { ...(SETTINGS as { readonly [k: string]: Shape }), adult: false }
const PLACE: Shape = { where: '', id: '', facility: '', floor: 0 }
const OUTLINE: Shape = {
  title: '', summary: '', slug: '', start: { kind: '', npc: '', block: '', facility: '', district: '', text: '' },
  beats: [{ key: '', title: '', kind: '', at: PLACE, who: [''], after: [''], gist: '' }], endings: [{ key: '', title: '', summary: '', failed: false }],
}
const SIDE = { text: '', check: { attr: '', skill: '', dc: 0 }, fight: { foes: [{ en: '', n: 0 }], defeat: '' }, success: '', fail: '', ends: '', fail_ends: '' } as const
const NODES: Shape = [{ key: '', ...SIDE, options: [{ label: '', ...SIDE }] }]
export const SCENE: Shape = { when: '', nature: '', role: '', partner: '', partner_gender: '' }
const REWARDS: Shape = [{ slot: '', xp: 0, effects: [{ kind: '', who: '', amount: 0, item: '', qty: 0 }] }]
const LINES: Shape = { outline: [''], nodes: [''], rewards: [''] }
const STATUS: readonly DesignerStageStatus[] = ['todo', 'done', 'failed', 'stale']
export const OUTCOMES: readonly DesignerOutcome[] = ['none', 'done', 'unavailable', 'failed', 'cancelled']

/** 時段（S5 才加；舊的草稿沒有這一格，讀回來照樣用）：有就要是字的陣列。 */
export const timeFits = (v: unknown): boolean => isRecord(v) && (v.time === undefined || fits(v.time, ['']))
const outlineFits = (v: unknown): boolean => fits(v, OUTLINE)
  && (v as { beats: Array<{ need?: unknown }> }).beats.every((b) => timeFits(b) && (b.need === undefined || typeof b.need === 'string'))

/** 任務點與選項的場景是選填的：有就要整個對；能不能再試（F1 才加）舊的草稿沒有。 */
const nodesFit = (v: unknown): boolean => fits(v, NODES)
  && (v as Array<{ scene?: unknown; retry?: unknown; options: Array<{ scene?: unknown; retry?: unknown }> }>).every((n) => [n, ...n.options].every((x) => (x.scene === undefined || fits(x.scene, SCENE)) && (x.retry === undefined || typeof x.retry === 'boolean')))

export function designFits(d: unknown): d is SavedDesign {
  if (!isRecord(d) || !fits(d.settings, SETTINGS) || !fits(d.errors, LINES) || !isRecord(d.status)) return false
  const status = d.status
  const has: Record<DesignerStage, unknown> = { outline: d.outline, nodes: d.nodes, rewards: d.rewards }
  return DESIGNER_STAGES.every((s) => STATUS.includes(status[s] as DesignerStageStatus) && (status[s] !== 'done' || has[s] !== null))
    && (d.outline === null || outlineFits(d.outline)) && (d.nodes === null || nodesFit(d.nodes)) && (d.partial === undefined || nodesFit(d.partial)) && (d.rewards === null || fits(d.rewards, REWARDS))
    && typeof d.feedback === 'number' && OUTCOMES.includes(d.outcome as DesignerOutcome) && (d.kinds === undefined || isRecord(d.kinds)) && (d.error === undefined || fits(d.error, { kind: '', message: '' }))
}

/** 讀回一份草稿，目錄照現在的世界（與進行中那一局）重切。版本不認得、形狀不對是 null（介面讓玩家刪掉它）；永遠不丟錯。 */
export function unpackDraft(view: WorldView, raw: unknown, state: GameState | null = null): { form: DesignerForm; design: QuestDesign | null } | null {
  if (!isRecord(raw) || raw.v !== DESIGN_DRAFT_VERSION || !fits(raw.form, FORM)) return null
  const saved = raw.design
  if (saved !== null && !designFits(saved)) return null
  const form = clone(raw.form) as unknown as DesignerForm
  if (saved === null) return { form, design: null }
  const { settings, error, ...rest } = clone(saved)
  return {
    form,
    design: {
      ...startDesign(view, settings, state), ...rest,
      slots: rest.outline && rest.nodes ? rewardSlots(rest.outline, rest.nodes) : [],
      ...(error ? { error: { ...error, details: [] } as NonNullable<QuestDesign['error']> } : {}),
    },
  }
}
