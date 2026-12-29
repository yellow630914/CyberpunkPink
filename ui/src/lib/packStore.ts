import type { WorldPack } from '@engine/src'

/**
 * 玩家的世界包存在瀏覽器（UI 15.3、DATA 15.5：世界包存在 IndexedDB，和存檔分開，不進存檔）。
 * 這個檔只管「存取」：一筆一個包。包對不對、疊不疊得上是引擎的事（parsePackJson、載入報告），這裡一個字也不判斷。
 * 另有一份小小的偏好放在 localStorage（正在編哪一個包、開新局勾了哪些包與順序）；兩邊都要用 try/catch 包著：私密視窗或擋掉網站資料時
 * 讀不到、寫不進去，畫面照樣能用（只是不會留下來）。
 */
export const DB_NAME = 'cpp-world-packs'
const STORE = 'packs'
const PREF_KEY = 'cpp-world-pack-prefs-v1'

/** 存起來的一筆：包本身加上清單用的幾個欄位 */
export interface StoredPack {
  id: string
  /** 包的 JSON 值（已經過 readPack；寫錯的筆還在裡面，載入時才逐筆剔除） */
  pack: WorldPack
  /** 最後一次存的時間（ISO） */
  savedAt: string
}

export interface PackStorage {
  list(): Promise<StoredPack[]>
  put(pack: WorldPack): Promise<void>
  remove(id: string): Promise<void>
  /** 目前用的是哪一種（畫面可以說「這個瀏覽器存不了」） */
  readonly kind: 'indexeddb' | 'memory'
}

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T

/** 記憶體版：測試與沒有 IndexedDB 的環境用（重新整理就沒了） */
export function memoryStorage(): PackStorage {
  const rows = new Map<string, StoredPack>()
  return {
    kind: 'memory',
    list: async () => [...rows.values()].map(clone).sort((a, b) => a.savedAt.localeCompare(b.savedAt) || a.id.localeCompare(b.id)),
    put: async (pack) => { rows.set(pack.id, { id: pack.id, pack: clone(pack), savedAt: new Date().toISOString() }) },
    remove: async (id) => { rows.delete(id) },
  }
}

const req = <T>(r: IDBRequest<T>): Promise<T> => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error ?? new Error('IndexedDB 出錯')) })

/** IndexedDB 版：一個資料庫、一個 store（key 是包的 id）。打不開（私密視窗等）時每個函式丟錯，由呼叫的人處理 */
export function idbStorage(factory: IDBFactory = indexedDB, name = DB_NAME): PackStorage {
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
    list: async () => {
      const all = (await req((await store('readonly')).getAll())) as StoredPack[]
      return all.sort((a, b) => a.savedAt.localeCompare(b.savedAt) || a.id.localeCompare(b.id))
    },
    put: (pack) => write((s) => { s.put({ id: pack.id, pack: clone(pack), savedAt: new Date().toISOString() } satisfies StoredPack) }),
    remove: (id) => write((s) => { s.delete(id) }),
  }
}

/** 有 IndexedDB 用 IndexedDB，沒有（或碰一下就丟錯）退回記憶體 */
export function defaultStorage(): PackStorage {
  try {
    if (typeof indexedDB !== 'undefined' && indexedDB) return idbStorage()
  } catch { /* 退回記憶體 */ }
  return memoryStorage()
}

// ---- 偏好（localStorage，只放小東西） ----

export interface PackPrefs {
  /** 世界編輯器正在編的包 */
  active?: string
  /** 開新局勾了哪些包，照疊的順序（只存 id） */
  selected?: string[]
  /** 世界編輯器上次看的種類 */
  kind?: string
}

export function readPrefs(): PackPrefs {
  try {
    const raw = localStorage.getItem(PREF_KEY)
    if (!raw) return {}
    const v: unknown = JSON.parse(raw)
    if (v === null || typeof v !== 'object') return {}
    const o = v as Record<string, unknown>
    return {
      ...(typeof o.active === 'string' ? { active: o.active } : {}),
      ...(typeof o.kind === 'string' ? { kind: o.kind } : {}),
      ...(Array.isArray(o.selected) ? { selected: o.selected.filter((x): x is string => typeof x === 'string') } : {}),
    }
  } catch { return {} }
}

export function writePrefs(patch: PackPrefs): void {
  try { localStorage.setItem(PREF_KEY, JSON.stringify({ ...readPrefs(), ...patch })) } catch { /* 存不了就算了 */ }
}

/** 做一個新包的 id：小寫英文、數字與底線（引擎的 isId），不和已經有的撞 */
export function freshPackId(taken: ReadonlySet<string>, base = 'pack'): string {
  const stem = base.toLowerCase().replace(/[^a-z0-9_]+/g, '_').replace(/^_+|_+$/g, '') || 'pack'
  const start = /^[a-z]/.test(stem) ? stem : `p_${stem}`
  if (!taken.has(start)) return start
  for (let n = 2; ; n++) { const id = `${start}_${n}`; if (!taken.has(id)) return id }
}
