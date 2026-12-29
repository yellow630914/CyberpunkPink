import { SEGMENT_IDS, SLOT_NAME, sameJson } from '@engine/src'
import type { ContentEntry, DesignerBeat, DesignerOutline, DesignerRow, DesignerNode, SeriesPlanItem } from '@engine/src'

/** 設計面板的字與選單（SD-2；UI 15.2.4）：只把代號換成玩家看得懂的名字，不判斷任何規則。 */
export const BEAT_KIND_NAME: Record<string, string> = { story: '劇情', check: '檢定', choice: '選擇', combat: '戰鬥' }
export const SCENE_WHEN_NAME: Record<string, string> = { '': '沒有', always: '一定發生', success: '成功之後', fail: '失敗之後' }

export interface Opt { id: string; name: string }
/** 下拉的選項：現在的值不在清單裡時也列出來（不替玩家改掉） */
export function optionsWith(rows: ReadonlyArray<Pick<DesignerRow, 'id' | 'name'>>, now: string): Opt[] {
  const list = rows.map(r => ({ id: r.id, name: r.name || r.id }))
  return now === '' || list.some(r => r.id === now) ? list : [{ id: now, name: now }, ...list]
}
export const optionsOf = (ids: readonly string[], names: Readonly<Record<string, string>>): Opt[] => ids.map(id => ({ id, name: names[id] ?? id }))

/** 限哪些時段寫成一串；沒限是空字串 */
export const timesLine = (time: readonly string[] | undefined): string => SEGMENT_IDS.filter(t => time?.includes(t)).map(t => SLOT_NAME[t]).join('、')

export const beatName = (b: DesignerBeat | undefined, i: number): string => (b?.title.trim() ? `${i + 1} ${b.title}` : `第 ${i + 1} 點`)

/** 結果格的名字：end:<結局>、beat:<點>、beat:<點>:<第幾個選項> */
export function slotName(slot: string, outline: DesignerOutline, nodes: readonly DesignerNode[]): string {
  const [kind, key, n] = slot.split(':')
  if (kind === 'end') return `結局：${outline.endings.find(e => e.key === key)?.title || key}`
  const i = outline.beats.findIndex(b => b.key === key)
  const name = beatName(outline.beats[i], i)
  if (n === undefined) return name
  return `${name}：${nodes.find(x => x.key === key)?.options[Number(n) - 1]?.label || `第 ${n} 個選項`}`
}

/** 數字格：打的不是數字就維持原來的值 */
export function intOf(text: string, was: number): number {
  const v = Number(text)
  return text.trim() === '' || !Number.isFinite(v) ? was : Math.trunc(v)
}

// ---- 系列設計（SD-7） ----
export const ITEM_KIND_NAME: Record<string, string> = { quest: '任務', event: '事件' }
export const MOMENT_NAME: Record<string, string> = { street: '在街上', facility: '在店裡', home: '在家裡', lead: '照線索找過去' }
export const ON_NAME: Record<string, string> = { any: '之後', good: '成功之後', bad: '失敗之後' }
export const ITEM_STATUS_NAME: Record<string, string> = { link: '已經有的任務', todo: '還沒寫', partial: '寫到一半', done: '寫好了', failed: '沒寫成' }
export const STALE_NAME: Record<string, string> = { item: '大綱改過', person: '人物改過', before: '前面的任務重寫過' }
export const PACK_KIND_NAME: Record<string, string> = { series: '系列', npc: '人物', quest: '任務', event: '事件', lead: '線索' }
/** 起草的一筆要放進世界包時和包裡的比：new 包裡沒有、update 還是上次放的樣子、same 一模一樣、edited 玩家在編輯器改過 */
export type PackState = 'new' | 'update' | 'same' | 'edited'
export const packState = (now: ContentEntry | undefined, entry: ContentEntry, was: ContentEntry | null | undefined): PackState =>
  (!now ? 'new' : sameJson(now, entry) ? 'same' : was && sameJson(now, was) ? 'update' : 'edited')
export const PACK_STATE_NAME: Record<string, string> = { new: '新增', update: '更新', same: '已經放進去', edited: '你在編輯器改過' }

export const itemName = (items: readonly SeriesPlanItem[], key: string): string => {
  const i = items.findIndex(x => x.key === key)
  return items[i]?.title.trim() || (i >= 0 ? `第 ${i + 1} 件` : '不見的一件')
}
/** 一件什麼時候遇到，寫成一行：「在街上・天井市場・清晨、黃金時段・接在「A」成功之後・好感 20」 */
export function itemLine(x: SeriesPlanItem, items: readonly SeriesPlanItem[], blocks: ReadonlyArray<Pick<DesignerRow, 'id' | 'name'>>): string {
  const block = blocks.find(b => b.id === x.block)?.name ?? x.block
  return [
    MOMENT_NAME[x.moment] ?? '', x.moment === 'home' ? '' : block,
    timesLine(x.time),
    x.after.length > 0 ? `接在${x.after.map(k => `「${itemName(items, k)}」`).join('')}${ON_NAME[x.on] ?? ''}` : '一開始就有',
    x.affinity > 0 ? `好感 ${x.affinity}` : '',
  ].filter(s => s !== '').join('・')
}
