/**
 * 任務設計師的草稿存在瀏覽器（SD-2、SD-7；UI 15.2.4）：和世界包、存檔分開一個資料庫。寫法照 packStore.ts。
 * 兩張表：drafts 是單條任務的稿，一個世界包一份（鍵是包的 id）；series 是系列的稿，一個世界包可以有好幾份（鍵是 [包的 id, 系列稿的 id]）。
 * 第 2 版資料庫才有 series；升級只加表，drafts 原樣留著。
 * 這個檔只管「存取」；存什麼、讀不讀得懂是引擎的（studio/designer 的 packDraft、packSeries……）與 lib/seriesDraft.ts。
 */
export const DESIGN_DB = 'cpp-quest-designs'
export const DESIGN_DB_VERSION = 2
const STORE = 'drafts'
const SERIES = 'series'

export interface SeriesDraftRow { id: string; draft: unknown }

export interface DesignStorage {
  /** 這個世界包的草稿；沒有是 undefined */
  get(pack: string): Promise<unknown>
  put(pack: string, draft: unknown): Promise<void>
  remove(pack: string): Promise<void>
  /** 這個世界包的每一份系列的稿 */
  listSeries(pack: string): Promise<SeriesDraftRow[]>
  putSeries(pack: string, id: string, draft: unknown): Promise<void>
  removeSeries(pack: string, id: string): Promise<void>
  /** 世界包刪掉了：它的系列的稿一起刪 */
  dropSeries(pack: string): Promise<void>
  readonly kind: 'indexeddb' | 'memory'
}

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T

/** 記憶體版：測試與沒有 IndexedDB 的環境用（重新整理就沒了） */
export function memoryDesigns(rows = new Map<string, unknown>(), series = new Map<string, unknown>()): DesignStorage {
  const keysOf = (pack: string): string[] => [...series.keys()].filter(k => k.startsWith(`${pack}/`))
  return {
    kind: 'memory',
    get: async (id) => { const v = rows.get(id); return v === undefined ? undefined : clone(v) },
    put: async (id, draft) => { rows.set(id, clone(draft)) },
    remove: async (id) => { rows.delete(id) },
    listSeries: async pack => keysOf(pack).map(k => ({ id: k.slice(pack.length + 1), draft: clone(series.get(k)) })),
    putSeries: async (pack, id, draft) => { series.set(`${pack}/${id}`, clone(draft)) },
    removeSeries: async (pack, id) => { series.delete(`${pack}/${id}`) },
    dropSeries: async (pack) => { for (const k of keysOf(pack)) series.delete(k) },
  }
}

export function idbDesigns(factory: IDBFactory = indexedDB, name = DESIGN_DB): DesignStorage {
  let dbp: Promise<IDBDatabase> | null = null
  const open = (): Promise<IDBDatabase> => {
    dbp ??= new Promise<IDBDatabase>((ok, no) => {
      const r = factory.open(name, DESIGN_DB_VERSION)
      r.onupgradeneeded = () => { for (const s of [STORE, SERIES]) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s) }
      r.onsuccess = () => {
        // 另一個分頁要升級或刪掉資料庫時讓開，不擋著它；下一次用再打開
        r.result.onversionchange = () => { r.result.close(); dbp = null }
        ok(r.result)
      }
      r.onerror = () => { dbp = null; no(r.error ?? new Error('IndexedDB 打不開')) }
      r.onblocked = () => { dbp = null; no(new Error('IndexedDB 被擋住了')) }
    })
    return dbp
  }
  // 寫入要等交易完成（同 packStore.ts）
  const write = async (table: string, f: (s: IDBObjectStore) => void): Promise<void> => {
    const tx = (await open()).transaction(table, 'readwrite')
    await new Promise<void>((ok, no) => {
      tx.oncomplete = () => ok()
      tx.onerror = () => no(tx.error ?? new Error('IndexedDB 寫不進去'))
      tx.onabort = () => no(tx.error ?? new Error('IndexedDB 寫入中止'))
      f(tx.objectStore(table))
    })
  }
  const done = <T>(r: IDBRequest<T>): Promise<T> => new Promise<T>((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error ?? new Error('IndexedDB 出錯')) })
  /** 一個世界包的全部系列：鍵是 [包, 系列]，陣列鍵排在字串後面 */
  const inPack = (pack: string): IDBKeyRange => IDBKeyRange.bound([pack], [pack, []])
  return {
    kind: 'indexeddb',
    get: async id => done<unknown>((await open()).transaction(STORE, 'readonly').objectStore(STORE).get(id)),
    put: (id, draft) => write(STORE, (s) => { s.put(clone(draft), id) }),
    remove: id => write(STORE, (s) => { s.delete(id) }),
    listSeries: async (pack) => {
      const s = (await open()).transaction(SERIES, 'readonly').objectStore(SERIES)
      const [keys, rows] = await Promise.all([done(s.getAllKeys(inPack(pack))), done<unknown[]>(s.getAll(inPack(pack)))])
      return keys.map((k, i) => ({ id: String((k as string[])[1]), draft: rows[i] }))
    },
    putSeries: (pack, id, draft) => write(SERIES, (s) => { s.put(clone(draft), [pack, id]) }),
    removeSeries: (pack, id) => write(SERIES, (s) => { s.delete([pack, id]) }),
    dropSeries: pack => write(SERIES, (s) => { s.delete(inPack(pack)) }),
  }
}

/** 有 IndexedDB 用 IndexedDB，沒有（或碰一下就丟錯）退回記憶體 */
export function defaultDesigns(): DesignStorage {
  try {
    if (typeof indexedDB !== 'undefined' && indexedDB) return idbDesigns()
  } catch { /* 退回記憶體 */ }
  return memoryDesigns()
}
