/**
 * 存檔的打包與讀回（UI 第 15 節）。純函式。
 * - 存檔是一份 JSON：{ format, version, meta, state }。v1 的格式（沒有 format，欄位直接在最外層）照樣讀得回來。
 * - 第 3 版：state 多了家園（home）與子網（subnet）兩個 store 的狀態。v2 的存檔讀進來時照 migrateSave 補上空的欄位（讀的時候保留現在的家園與子網）。
 * - 匯入時有低於 18 的年齡，整筆拒絕，不自動改成 18（UI 第 14 節）。
 */
export const SAVE_FORMAT = 'cyberpunkpink-save'
export const SAVE_VERSION = 4

export interface SaveMeta { label: string; day: number; time: string; place: string; savedAt: string; kind?: '手動' | '自動' | '快照' }
export interface SaveFile<S = Record<string, unknown>> { format: string; version: number; meta: SaveMeta; state: S }

export function packSave<S>(state: S, meta: SaveMeta): string {
  return JSON.stringify({ format: SAVE_FORMAT, version: SAVE_VERSION, meta, state } satisfies SaveFile<S>)
}

export type Unpacked<S> = { ok: true; file: SaveFile<Partial<S>> } | { ok: false; error: string }

/** 找出所有的年齡欄位（任何深度的 age），回傳低於 18 的那幾個的位置。 */
export function underageAt(v: unknown, path = ''): string[] {
  if (Array.isArray(v)) return v.flatMap((x, i) => underageAt(x, `${path}[${i}]`))
  if (v && typeof v === 'object') {
    const out: string[] = []
    for (const [k, x] of Object.entries(v)) {
      if (k === 'age' && typeof x === 'number' && x < 18) out.push(path ? `${path}.age` : 'age')
      else out.push(...underageAt(x, path ? `${path}.${k}` : k))
    }
    return out
  }
  return []
}

export function unpackSave<S>(raw: string): Unpacked<S> {
  let d: unknown
  try { d = JSON.parse(raw) } catch { return { ok: false, error: '這不是存檔：JSON 讀不出來。' } }
  if (!d || typeof d !== 'object') return { ok: false, error: '這不是存檔。' }
  const o = d as Record<string, unknown>
  let file: SaveFile<Partial<S>>
  if (o.format === SAVE_FORMAT) {
    if (typeof o.version !== 'number' || o.version > SAVE_VERSION) return { ok: false, error: `存檔格式 ${String(o.version)} 比這個版本新，讀不了。` }
    if (!o.state || typeof o.state !== 'object') return { ok: false, error: '存檔裡沒有狀態。' }
    file = o as unknown as SaveFile<Partial<S>>
  } else if ('day' in o && 'minutes' in o) {
    // v1：設定頁存的假存檔，欄位在最外層
    file = { format: SAVE_FORMAT, version: 1, meta: { label: `第 ${String(o.day)} 天`, day: Number(o.day), time: '', place: '', savedAt: '' }, state: o as Partial<S> }
  } else return { ok: false, error: '這不是存檔：缺了格式標記。' }
  file = migrateSave(file)
  const young = underageAt(file.state)
  if (young.length) return { ok: false, error: `存檔裡有低於 18 的年齡（${young.slice(0, 3).join('、')}）：所有角色都是成年人，整筆不讀。` }
  return { ok: true, file }
}

/**
 * 舊版的存檔升到現在的版本。v1 → v2 欄位相同（少的欄位讀的時候保留現在的值）；
 * v2 → v3 補上 home 與 subnet（null：讀的時候不動現在的家園與子網）；v3 → v4 補上空的染色表 dyes。
 */
export function migrateSave<S>(file: SaveFile<Partial<S>>): SaveFile<Partial<S>> {
  const out = { ...file, state: { ...file.state } as Record<string, unknown> }
  if (out.version < 3) {
    if (!('home' in out.state)) out.state.home = null
    if (!('subnet' in out.state)) out.state.subnet = null
    out.version = 3
  }
  if (out.version < 4) {
    if (!('dyes' in out.state)) out.state.dyes = {}
    out.version = 4
  }
  return out as SaveFile<Partial<S>>
}
