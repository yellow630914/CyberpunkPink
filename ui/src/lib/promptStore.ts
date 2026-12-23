import type { Promptset } from '@engine/src'
import { clipChars } from './displayName'

/**
 * 提示詞組存在瀏覽器（PROMPTS 2.6：存在 IndexedDB，所有存檔共用，不進存檔；存檔只記用的是哪一組）。比照 lib/packStore.ts：
 * 這個檔只管「存取」，一組一筆。內容對不對是引擎的事（sanitizePromptset），這裡一個字也不判斷。
 * 偏好（正在用哪一組）放 localStorage；兩邊都用 try/catch 包著：私密視窗或擋掉網站資料時讀不到、寫不進去，畫面照樣能用（只是不會留下來）。
 */
export const DB_NAME = 'cpp-promptsets'
const STORE = 'sets'
const PREF_KEY = 'cpp-promptset-prefs-v1'

/** 存起來的一筆：id 是這個瀏覽器裡的鍵（和提示詞組的 name 無關，改名不換 id）。 */
export interface StoredPromptset {
  id: string
  set: Promptset
  /** 最後一次存的時間（ISO） */
  savedAt: string
}

export interface PromptsetStorage {
  list(): Promise<StoredPromptset[]>
  put(id: string, set: Promptset): Promise<void>
  remove(id: string): Promise<void>
  /** 目前用的是哪一種（畫面可以說「這個瀏覽器存不了」） */
  readonly kind: 'indexeddb' | 'memory'
}

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T
const byTime = (a: StoredPromptset, b: StoredPromptset): number => a.savedAt.localeCompare(b.savedAt) || a.id.localeCompare(b.id)

/** 記憶體版：測試與沒有 IndexedDB 的環境用（重新整理就沒了） */
export function memoryPromptsets(): PromptsetStorage {
  const rows = new Map<string, StoredPromptset>()
  let tick = 0
  return {
    kind: 'memory',
    list: async () => [...rows.values()].map(clone).sort(byTime),
    // 時間戳相同時照存入的先後排，所以每一筆多加一個遞增的毫秒
    put: async (id, set) => { rows.set(id, { id, set: clone(set), savedAt: new Date(Date.now() + tick++).toISOString() }) },
    remove: async (id) => { rows.delete(id) },
  }
}

const req = <T>(r: IDBRequest<T>): Promise<T> => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error ?? new Error('IndexedDB 出錯')) })

/** IndexedDB 版：一個資料庫、一個 store（key 是 id）。打不開（私密視窗等）時每個函式丟錯，由呼叫的人處理 */
export function idbPromptsets(factory: IDBFactory = indexedDB, name = DB_NAME): PromptsetStorage {
  let dbp: Promise<IDBDatabase> | null = null
  const open = (): Promise<IDBDatabase> => {
    dbp ??= new Promise<IDBDatabase>((ok, no) => {
      const r = factory.open(name, 1)
      r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains(STORE)) r.result.createObjectStore(STORE, { keyPath: 'id' }) }
      r.onsuccess = () => ok(r.result)
      r.onerror = () => { dbp = null; no(r.error ?? new Error('IndexedDB 打不開')) }
      r.onblocked = () => { dbp = null; no(new Error('IndexedDB 被擋住了')) }
    })
    return dbp
  }
  const store = async (mode: IDBTransactionMode): Promise<IDBObjectStore> => (await open()).transaction(STORE, mode).objectStore(STORE)
  // 寫入要等交易完成：請求成功之後交易還可能中止（空間不夠），那時資料沒有寫進去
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
    list: async () => ((await req((await store('readonly')).getAll())) as StoredPromptset[]).sort(byTime),
    put: (id, set) => write((s) => { s.put({ id, set: clone(set), savedAt: new Date().toISOString() } satisfies StoredPromptset) }),
    remove: (id) => write((s) => { s.delete(id) }),
  }
}

/** 有 IndexedDB 用 IndexedDB，沒有（或碰一下就丟錯）退回記憶體 */
export function defaultPromptsets(): PromptsetStorage {
  try {
    if (typeof indexedDB !== 'undefined' && indexedDB) return idbPromptsets()
  } catch { /* 退回記憶體 */ }
  return memoryPromptsets()
}

// ---- 偏好（localStorage，只放小東西） ----

export function readActive(): string | null {
  try {
    const raw = localStorage.getItem(PREF_KEY)
    if (!raw) return null
    const v: unknown = JSON.parse(raw)
    const a = v !== null && typeof v === 'object' ? (v as Record<string, unknown>).active : undefined
    return typeof a === 'string' ? a : null
  } catch { return null }
}

export function writeActive(id: string): void {
  try { localStorage.setItem(PREF_KEY, JSON.stringify({ active: id })) } catch { /* 存不了就算了 */ }
}

/** 做一個新組的 id（和已經有的不撞）。 */
export function freshSetId(taken: ReadonlySet<string>): string {
  for (let n = taken.size + 1; ; n++) { const id = `set_${n}`; if (!taken.has(id)) return id }
}

/** 做一個新名字：撞到就加「 (2)」。 */
export function freshSetName(taken: readonly string[], base: string): string {
  const stem = clipChars(base.trim(), 70) || '未命名'
  if (!taken.includes(stem)) return stem
  for (let n = 2; ; n++) { const name = `${stem} (${n})`; if (!taken.includes(name)) return name }
}
