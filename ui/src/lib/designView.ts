import type { DesignerBeat, DesignerOutline, DesignerRow, DesignerNode } from '@engine/src'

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
