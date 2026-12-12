/**
 * 生圖提示詞的編輯（PROMPTS 10.1）：玩家改的格子寫進提示詞組的 image 那一塊，**只寫和預設不一樣的格子**
 * （引擎的規矩：一格是一整格，沒寫的格子用預設；預設改版時沒改過的跟著新預設）。
 * 純資料的搬動，不判斷內容：格子的值對不對、年齡段收不收是引擎的 sanitizeImagePrompts 的事。
 */
export type ImageCell =
  | 'style' | 'styles' | 'tags.facts' | 'tags.age' | 'tags.body' | 'tags.pov' | 'tags.places' | 'tags.place'
  | 'negative.general' | 'negative.adult' | 'tweaks' | 'sizes.portrait' | 'sizes.scene' | 'template' | 'writings'

type Rec = Record<string, unknown>
const isRec = (v: unknown): v is Rec => typeof v === 'object' && v !== null && !Array.isArray(v)
const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b)
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T

function read(obj: unknown, path: string[]): unknown {
  let cur: unknown = obj
  for (const k of path) { if (!isRec(cur)) return undefined; cur = cur[k] }
  return cur
}

/** 玩家的這一格有沒有寫（寫了就是「改過」） */
export const hasCell = (raw: unknown, cell: ImageCell): boolean => read(raw, cell.split('.')) !== undefined

/**
 * 把一格換成 value；和預設一樣就是沒改，把這一格拿掉（連空的上一層一起）。回新的 image 那一塊；全空回 undefined。
 * defaults 是引擎清過的預設（ImagePrompts）。
 */
export function patchCell(raw: unknown, defaults: unknown, cell: ImageCell, value: unknown): Rec | undefined {
  const root: Rec = isRec(raw) ? clone(raw) : {}
  const path = cell.split('.')
  const dflt = read(defaults, path)
  const chain: Rec[] = [root]
  for (const k of path.slice(0, -1)) {
    const next = chain[chain.length - 1]![k]
    chain.push(isRec(next) ? next : (chain[chain.length - 1]![k] = {}) as Rec)
  }
  const last = path[path.length - 1]!
  if (same(value, dflt)) delete chain[chain.length - 1]![last]
  else chain[chain.length - 1]![last] = clone(value)
  for (let i = path.length - 1; i > 0; i--) {
    const parent = chain[i - 1]!
    if (Object.keys(chain[i]!).length === 0) delete parent[path[i - 1]!]
  }
  return Object.keys(root).length ? root : undefined
}

/** 全部格子都恢復預設（rules 是任務頁管的，留著） */
export function resetCells(raw: unknown): Rec | undefined {
  const rules = isRec(raw) ? raw.rules : undefined
  return rules !== undefined ? { rules: clone(rules) } : undefined
}

/** 改過的格子有哪些（頁面上標「改過」） */
export const CELLS: ImageCell[] = ['style', 'styles', 'tags.facts', 'tags.age', 'tags.body', 'tags.pov', 'tags.places', 'tags.place', 'negative.general', 'negative.adult', 'tweaks', 'sizes.portrait', 'sizes.scene', 'template', 'writings']
export const changedCells = (raw: unknown): ImageCell[] => CELLS.filter((c) => hasCell(raw, c))
