/**
 * 系列設計的一份稿（SD-7）：需求那幾格、停在哪一步、進行中的設計、上次放進世界包的樣子。存進瀏覽器與讀回來的外殼在這裡；
 * 設計本身存什麼、讀不讀得懂是引擎的（packSeries、unpackSeries）。玩家寫的字原樣存，不看內容。
 */
import { SERIES_EVENTS_DEFAULT, SERIES_QUESTS_DEFAULT, packSeries, unpackSeries } from '@engine/src'
import type { ContentEntry, SeriesDesign, SeriesSettings, WorldView } from '@engine/src'

/** 第一步的那幾格：設定加上「成人」有沒有勾 */
export interface SeriesForm extends SeriesSettings { adult: boolean }
export type SeriesStep = 1 | 2 | 3 | 4 | 5
export interface SeriesRow {
  id: string
  /** 屬於哪個世界包 */
  pack: string
  /** 最後改的時間（毫秒） */
  at: number
  step: SeriesStep
  form: SeriesForm
  design: SeriesDesign | null
  /** 上次放進世界包的每一筆（種類/id → 內容）：再放一次之前比對玩家有沒有在編輯器改過 */
  placed: Record<string, ContentEntry>
  /** 第五步取消勾選的（大綱的代號） */
  off: string[]
}

export const emptySeriesForm = (): SeriesForm => ({ request: '', districts: [], person: '', quests: SERIES_QUESTS_DEFAULT, events: SERIES_EVENTS_DEFAULT, adult: false, tags: [] })
export const blankRow = (pack: string, id: string): SeriesRow => ({ id, pack, at: Date.now(), step: 1, form: emptySeriesForm(), design: null, placed: {}, off: [] })
export const isBlankRow = (r: SeriesRow): boolean => r.design === null && JSON.stringify(r.form) === JSON.stringify(emptySeriesForm())

/** 需求那幾格換成引擎的設定。沒勾成人時 tags 一定是空的（請求裡就沒有成人的字） */
export const settingsOf = (f: SeriesForm): SeriesSettings => {
  const { adult, ...s } = f
  return { ...s, districts: [...s.districts], tags: adult ? [...s.tags] : [] }
}

export const rowName = (r: SeriesRow): string => r.design?.plan?.title.trim() || r.form.request.trim().slice(0, 16) || '新的系列'

const VERSION = 1
export const packRow = (r: SeriesRow): unknown => ({ v: VERSION, at: r.at, step: r.step, form: r.form, design: r.design && packSeries(r.design), placed: r.placed, off: r.off })

const isObj = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v)
const isTexts = (v: unknown): boolean => Array.isArray(v) && v.every(x => typeof x === 'string')
/** 讀回一份；版本不認得、形狀不對是 null（畫面讓玩家刪掉它） */
export function unpackRow(view: WorldView, pack: string, id: string, raw: unknown): SeriesRow | null {
  if (!isObj(raw) || raw.v !== VERSION || !isObj(raw.form) || !isObj(raw.placed) || !isTexts(raw.off) || typeof raw.at !== 'number' || ![1, 2, 3, 4, 5].includes(raw.step as number)) return null
  const was = raw.form
  if (Object.entries(emptySeriesForm()).some(([k, v]) => (Array.isArray(v) ? !isTexts(was[k]) : typeof was[k] !== typeof v))) return null
  const design = raw.design === null ? null : unpackSeries(view, raw.design)
  if (raw.design !== null && design === null) return null
  return { id, pack, at: raw.at, step: raw.step as SeriesStep, form: was as unknown as SeriesForm, design, placed: raw.placed as Record<string, ContentEntry>, off: raw.off as string[] }
}
