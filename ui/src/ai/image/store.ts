// 存圖（引擎的 ImageStore 的實作；PROMPTS 10.9）：後端可換，瀏覽器用 IndexedDB，測試用記憶體。
// 上限與修剪（最多幾版、總量）是引擎算的（pruneVersions、planStorage）；這裡只管存、取、列、刪。
// 圖（位元組）和 meta 分兩個地方放：列版本只讀 meta，不把整批圖讀進記憶體。

import type { ImageStore, ImageVersionMeta } from '@engine/src'

export interface ImageBackend {
  put(key: string, data: unknown, meta: ImageVersionMeta): Promise<void>
  getData(key: string): Promise<unknown | undefined>
  getMeta(key: string): Promise<ImageVersionMeta | undefined>
  allMeta(): Promise<ImageVersionMeta[]>
  setMeta(key: string, meta: ImageVersionMeta): Promise<void>
  remove(key: string): Promise<void>
}

export function createImageStore(backend: ImageBackend): ImageStore {
  return {
    put: (key, data, meta) => backend.put(key, data, meta),
    async get(key) {
      const meta = await backend.getMeta(key)
      if (!meta) return null
      const data = await backend.getData(key)
      return data === undefined ? null : { data, meta }
    },
    async list(prefix) {
      return (await backend.allMeta()).filter((m) => m.version.startsWith(prefix)).sort((a, b) => a.time - b.time || (a.version < b.version ? -1 : 1))
    },
    remove: (key) => backend.remove(key),
    setMeta: (key, meta) => backend.setMeta(key, meta),
  }
}

/** 測試與沒有 IndexedDB 的環境用。 */
export function memoryImageBackend(): ImageBackend {
  const data = new Map<string, unknown>()
  const metas = new Map<string, ImageVersionMeta>()
  return {
    async put(key, d, meta) { data.set(key, d); metas.set(key, meta) },
    async getData(key) { return data.get(key) },
    async getMeta(key) { return metas.get(key) },
    async allMeta() { return [...metas.values()] },
    async setMeta(key, meta) { if (metas.has(key)) metas.set(key, meta) },
    async remove(key) { data.delete(key); metas.delete(key) },
  }
}

const DATA = 'data'
const META = 'meta'

function wait<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => { r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error) })
}
function done(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => { tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error) })
}

/** 瀏覽器的 IndexedDB。第一次用到時才開（開不了的錯誤在第一次存取時丟出，由引擎的佇列當成這一張失敗）。 */
export function idbImageBackend(idb: IDBFactory, name = 'cpp-images'): ImageBackend {
  let opened: Promise<IDBDatabase> | null = null
  const db = (): Promise<IDBDatabase> => {
    opened ??= new Promise<IDBDatabase>((resolve, reject) => {
      const open = idb.open(name, 1)
      open.onupgradeneeded = () => { open.result.createObjectStore(DATA); open.result.createObjectStore(META) }
      open.onsuccess = () => resolve(open.result)
      open.onerror = () => { opened = null; reject(open.error) }
    })
    return opened
  }
  return {
    async put(key, data, meta) {
      const tx = (await db()).transaction([DATA, META], 'readwrite')
      tx.objectStore(DATA).put(data, key)
      tx.objectStore(META).put(meta, key)
      await done(tx)
    },
    async getData(key) { return wait((await db()).transaction(DATA).objectStore(DATA).get(key)) },
    async getMeta(key) { return wait((await db()).transaction(META).objectStore(META).get(key)) as Promise<ImageVersionMeta | undefined> },
    async allMeta() { return wait((await db()).transaction(META).objectStore(META).getAll()) as Promise<ImageVersionMeta[]> },
    async setMeta(key, meta) {
      const tx = (await db()).transaction(META, 'readwrite')
      tx.objectStore(META).put(meta, key)
      await done(tx)
    },
    async remove(key) {
      const tx = (await db()).transaction([DATA, META], 'readwrite')
      tx.objectStore(DATA).delete(key)
      tx.objectStore(META).delete(key)
      await done(tx)
    },
  }
}

let shared: ImageStore | null = null
/** 這個頁面共用的存放：有 IndexedDB 用它，沒有（測試、私密視窗擋掉）用記憶體。 */
export function defaultImageStore(): ImageStore {
  shared ??= createImageStore(typeof indexedDB !== 'undefined' ? idbImageBackend(indexedDB) : memoryImageBackend())
  return shared
}
