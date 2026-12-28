// 系列設計師各檔共用的小工具（不從 index.ts 匯出）：大綱的一件、它有沒有稿、建議重寫的標記。
// 代號是 AI 或玩家寫的字，查表一律用 own：不會查到物件自己帶的東西（例如代號剛好是 constructor）。

import { isRecord } from '../../../core'
import type { DesignerSettings } from '../../../shell/ai/questDesigner'
import type { SeriesPlanItem, SeriesSettings } from '../../../shell/ai/seriesDesigner'
import { designReady } from '../run'
import type { SeriesDesign, SeriesStale } from './types'

export const own = <T>(rec: Readonly<Record<string, T>>, key: string): T | undefined => (Object.hasOwn(rec, key) ? rec[key] : undefined)

export const itemsOf = (d: Pick<SeriesDesign, 'plan'>): SeriesPlanItem[] => d.plan?.items ?? []
export const itemOf = (d: Pick<SeriesDesign, 'plan'>, key: string): SeriesPlanItem | undefined => itemsOf(d).find((x) => x.key === key)

/** 這一件任務指到的已經有的任務線；沒有指、或是事件就是 undefined。 */
export const linkOf = (d: SeriesDesign, x: SeriesPlanItem): string | undefined => (x.kind === 'quest' ? own(d.links, x.key) : undefined)

/** 這一件組得起來了嗎：指到已經有的任務線、任務三個階段都寫好、事件有稿。 */
export function isReady(d: SeriesDesign, x: SeriesPlanItem): boolean {
  if (x.kind === 'event') return own(d.events, x.key) !== undefined
  const q = own(d.quests, x.key)
  return linkOf(d, x) !== undefined || (q !== undefined && designReady(q))
}

/** 這一件有沒有稿（寫到一半的也算）：改大綱時只有有稿的才標建議重寫。 */
export const hasDraft = (d: SeriesDesign, key: string): boolean => own(d.quests, key) !== undefined || own(d.events, key) !== undefined

/** 有沒有哪一件接在這條任務失敗之後：有的話，失敗的結局一定要走得到。 */
export const waitsForFail = (d: Pick<SeriesDesign, 'plan'>, key: string): boolean => itemsOf(d).some((x) => x.on === 'bad' && x.after.includes(key))

/** 標一條建議重寫的理由（d 是自己的那一份，直接改）。 */
export function markStale(d: SeriesDesign, key: string, why: SeriesStale): void {
  const now = own(d.stale, key) ?? []
  if (!now.includes(why)) d.stale[key] = [...now, why]
}

/** 整份純資料裡剛好等於 from 的字換成 to（稿裡的 id 換人）；換完重複的只留一個。寫在句子裡的不動。 */
export function swapId<T>(v: T, from: string, to: string): T {
  const go = (x: unknown): unknown => {
    if (x === from) return to
    if (Array.isArray(x)) return x.includes(from) ? [...new Set(x.map(go))] : x.map(go)
    return isRecord(x) ? Object.fromEntries(Object.entries(x).map(([k, y]) => [k, go(y)])) : x
  }
  return go(v) as T
}

/** 大綱裡這一件改了會讓寫好的稿對不上的那幾格（先後、成敗、好感不算：接線時才用）。 */
export const contentOfItem = (x: SeriesPlanItem): string => JSON.stringify([x.title, x.gist, x.moment, x.block, x.facility, x.time ?? [], x.who])

/** 系列的設定換成第一版任務設計師的：線一律是 oth（其他），點名的是主要人物。 */
export const questSettingsOf = (s: SeriesSettings): DesignerSettings =>
  ({ request: s.request, prefix: 'oth', districts: [...s.districts], people: s.person !== '' ? [s.person] : [], tags: [...s.tags] })
