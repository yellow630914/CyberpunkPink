/**
 * 任務設計師的草稿存在瀏覽器（SD-2；UI 15.2.4）：和世界包、存檔分開一個資料庫，一個世界包一份。寫法照 packStore.ts。
 * 這個檔只管「存取」；存什麼、讀不讀得懂是引擎的（studio/designer/draft.ts 的 packDraft、unpackDraft）。
 */
export const DESIGN_DB = 'cpp-quest-designs'
const STORE = 'drafts'

export interface DesignStorage {
  /** 這個世界包的草稿；沒有是 undefined */
  get(pack: string): Promise<unknown>
  put(pack: string, draft: unknown): Promise<void>
  remove(pack: string): Promise<void>
  readonly kind: 'indexeddb' | 'memory'
}

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T

/** 記憶體版：測試與沒有 IndexedDB 的環境用（重新整理就沒了） */
export function memoryDesigns(rows = new Map<string, unknown>()): DesignStorage {
  return {
    kind: 'memory',
    get: async (id) => { const v = rows.get(id); return v === undefined ? undefined : clone(v) },
    put: async (id, draft) => { rows.set(id, clone(draft)) },
    remove: async (id) => { rows.delete(id) },
  }
}

export function idbDesigns(factory: IDBFactory = indexedDB, name = DESIGN_DB): DesignStorage {
  let dbp: Promise<IDBDatabase> | null = null
  const open = (): Promise<IDBDatabase> => {
    dbp ??= new Promise<IDBDatabase>((ok, no) => {
      const r = factory.open(name, 1)
      r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains(STORE)) r.result.createObjectStore(STORE) }
      r.onsuccess = () => ok(r.result)
      r.onerror = () => { dbp = null; no(r.error ?? new Error('IndexedDB 打不開')) }
      r.onblocked = () => { dbp = null; no(new Error('IndexedDB 被擋住了')) }
    })
    return dbp
  }
  // 寫入要等交易完成（同 packStore.ts）
  const write = async (f: (s: IDBObjectStore) => void): Promise<void> => {
    const tx = (await open()).transaction(STORE, 'readwrite')
    await new Promise<void>((ok, no) => {
      tx.oncomplete = () => ok()
      tx.onerror = () => no(tx.error ?? new Error('IndexedDB 寫不進去'))
      tx.onabort = () => no(tx.error ?? new Error('IndexedDB 寫入中止'))
      f(tx.objectStore(STORE))
    })
  }
  return {
    kind: 'indexeddb',
    get: async (id) => {
      const r = (await open()).transaction(STORE, 'readonly').objectStore(STORE).get(id)
      return new Promise<unknown>((ok, no) => { r.onsuccess = () => ok(r.result as unknown); r.onerror = () => no(r.error ?? new Error('IndexedDB 出錯')) })
    },
    put: (id, draft) => write((s) => { s.put(clone(draft), id) }),
    remove: (id) => write((s) => { s.delete(id) }),
  }
}

/** 有 IndexedDB 用 IndexedDB，沒有（或碰一下就丟錯）退回記憶體 */
export function defaultDesigns(): DesignStorage {
  try {
    if (typeof indexedDB !== 'undefined' && indexedDB) return idbDesigns()
  } catch { /* 退回記憶體 */ }
  return memoryDesigns()
}
