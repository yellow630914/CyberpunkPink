/**
 * 存檔放在瀏覽器的 IndexedDB（0ke-S；原本放 localStorage，一份存檔約 150 萬字，兩三份就把配額用光，存檔看起來成功、重新整理卻不見）。
 * 這個檔只管「存取」：一筆一份存檔（id 是格子的名字：slot-0..2、auto-0..1、quick、current），整份存檔文字原樣放進去，
 * 不再包第二層 JSON。存檔對不對、讀不讀得進來是引擎與 engineSave 的事，這裡一個字也不判斷。
 * 寫入是原子的（apply 一次一個交易）：一個動作要動兩筆（自動存檔輪替）時要嘛都寫進去、要嘛都沒有。
 * 沒有 IndexedDB（測試、很舊的瀏覽器）時退回記憶體，重新整理就沒了。
 */
export const SAVE_DB_NAME = 'cpp-saves'
const STORE = 'saves'

export interface SaveRow { id: string; label: string; data: string; savedAt?: string }
export type SaveOp = { put: SaveRow } | { remove: string }

export interface SaveStorage {
  getAll(): Promise<SaveRow[]>
  /** 一次交易寫完所有動作；任何一筆失敗整批不算（丟錯） */
  apply(ops: SaveOp[]): Promise<void>
  readonly kind: 'indexeddb' | 'memory'
}

/** 記憶體版：測試與沒有 IndexedDB 的環境用。failWrites 為 true 時所有寫入丟錯（測試用，模擬空間不夠） */
export function memorySaveStorage(): SaveStorage & { failWrites: boolean; rows: Map<string, SaveRow> } {
  const rows = new Map<string, SaveRow>()
  const self = {
    kind: 'memory' as const,
    failWrites: false,
    rows,
    getAll: async () => [...rows.values()].map(r => ({ ...r })),
    apply: async (ops: SaveOp[]) => {
      if (self.failWrites) throw new Error('QuotaExceededError')
      for (const o of ops) { if ('put' in o) rows.set(o.put.id, { ...o.put }); else rows.delete(o.remove) }
    },
  }
  return self
}

/** IndexedDB 版：一個資料庫、一個 store（key 是格子 id）。打不開時每個函式丟錯，由呼叫的人處理 */
export function idbSaveStorage(factory: IDBFactory = indexedDB, name = SAVE_DB_NAME): SaveStorage {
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
  return {
    kind: 'indexeddb',
    getAll: async () => {
      const s = (await open()).transaction(STORE, 'readonly').objectStore(STORE)
      return await new Promise<SaveRow[]>((ok, no) => { const r = s.getAll(); r.onsuccess = () => ok(r.result as SaveRow[]); r.onerror = () => no(r.error ?? new Error('IndexedDB 出錯')) })
    },
    apply: async (ops) => {
      if (ops.length === 0) return
      const tx = (await open()).transaction(STORE, 'readwrite')
      const s = tx.objectStore(STORE)
      // 交易完成才算寫進去（oncomplete）；中途出錯或被中止（空間不夠）就丟錯
      const done = new Promise<void>((ok, no) => {
        tx.oncomplete = () => ok()
        tx.onerror = () => no(tx.error ?? new Error('IndexedDB 出錯'))
        tx.onabort = () => no(tx.error ?? new Error('IndexedDB 中止了'))
      })
      for (const o of ops) { if ('put' in o) s.put(o.put); else s.delete(o.remove) }
      // 動作都送出去了就收尾，不等瀏覽器回報：頁面在這之間被關掉、換掉，沒收尾的交易整批作廢（v0.1.4 L2）
      tx.commit?.()
      await done
    },
  }
}

let memory: ReturnType<typeof memorySaveStorage> | null = null
let current: SaveStorage | null = null

/** 有 IndexedDB 用 IndexedDB，沒有（或碰一下就丟錯）退回記憶體（整個頁面共用同一份） */
export function defaultSaveStorage(): SaveStorage {
  try {
    if (typeof indexedDB !== 'undefined' && indexedDB) return idbSaveStorage()
  } catch { /* 退回記憶體 */ }
  return (memory ??= memorySaveStorage())
}

/** 存檔 store 用的那一份；第一次用到才決定 */
export function saveStorage(): SaveStorage { return (current ??= defaultSaveStorage()) }
/** 測試用：換掉存檔用的儲存（不給就回到預設，記憶體版會清空） */
export function setSaveStorage(s?: SaveStorage): void { memory = null; current = s ?? null }

// ---- 從 localStorage 搬過來（舊版把存檔放在那裡） ----

/** 舊的 localStorage 鍵：手動 3 格一個陣列、自動 2 份一個陣列、快速與最近一局各一個物件 */
export const LEGACY_KEYS = { slots: 'cpp-engine-saves-v1', autos: 'cpp-engine-autosaves-v1', quick: 'cpp-engine-quicksave-v1', current: 'cpp-engine-current-v1' } as const
export const slotId = (i: number) => `slot-${i}`
export const autoId = (i: number) => `auto-${i}`

const rowOf = (id: string, v: unknown): SaveRow | null => {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null
  const o = v as Record<string, unknown>
  if (typeof o.data !== 'string') return null
  return { id, label: String(o.label ?? ''), data: o.data, ...(typeof o.savedAt === 'string' ? { savedAt: o.savedAt } : {}) }
}

/**
 * 第一次啟動：把 localStorage 那四個鍵搬進 IndexedDB，寫成功了才刪掉 localStorage 的鍵。
 * 讀不出來（壞掉的 JSON）的鍵不動也不搬；IndexedDB 裡已經有的格子不覆蓋（新的比舊的準）。回傳搬了幾份。
 * 沒有 localStorage 或碰了丟錯就當沒有舊資料。
 */
export async function migrateLegacy(storage: SaveStorage, ls: Pick<Storage, 'getItem' | 'removeItem'> | undefined = safeLocalStorage()): Promise<number> {
  if (!ls) return 0
  const found: Array<{ key: string; rows: SaveRow[] }> = []
  for (const [kind, key] of Object.entries(LEGACY_KEYS)) {
    let v: unknown
    try { const raw = ls.getItem(key); if (raw === null) continue; v = JSON.parse(raw) } catch { continue }
    const rows: SaveRow[] = []
    if (kind === 'slots' || kind === 'autos') {
      if (!Array.isArray(v)) continue
      v.forEach((x, i) => { const r = rowOf(kind === 'slots' ? slotId(i) : autoId(i), x); if (r) rows.push(r) })
    } else {
      const r = rowOf(kind, v)
      if (r) rows.push(r)
    }
    found.push({ key, rows })
  }
  if (found.length === 0) return 0
  let have: Set<string>
  try { have = new Set((await storage.getAll()).map(r => r.id)) } catch { return 0 }
  let moved = 0
  for (const f of found) {
    const ops: SaveOp[] = f.rows.filter(r => !have.has(r.id)).map(r => ({ put: r }))
    try {
      await storage.apply(ops)
      moved += ops.length
      try { ls.removeItem(f.key) } catch { /* 刪不掉就留著，下次啟動不會重複搬（格子已經有了） */ }
    } catch { /* 寫不進去：舊的留在 localStorage，下次啟動再試 */ }
  }
  return moved
}

function safeLocalStorage(): Storage | undefined {
  try { return typeof localStorage === 'undefined' ? undefined : localStorage } catch { return undefined }
}
