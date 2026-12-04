import type { UsageRecord } from '@engine/src'

/**
 * 用量紀錄存在瀏覽器（PROMPTS 2.11：每一次請求一筆，和存檔分開、不進存檔；保留 30 天是引擎的 pruneUsage）。比照 promptStore.ts：
 * 這個檔只管「存取」；一筆紀錄代表什麼、怎麼彙整全是引擎的（studio/prompts/usage.ts）。兩邊都用 try/catch 包著：私密視窗讀不到、寫不進去時退回記憶體。
 */
export const USAGE_DB = 'cpp-usage'
const STORE = 'records'

export interface UsageStorage {
  /** 全部的紀錄（時間由舊到新） */
  list(): Promise<UsageRecord[]>
  add(rows: readonly UsageRecord[]): Promise<void>
  /** 換成這一份（修掉舊的之後整批寫回） */
  replace(rows: readonly UsageRecord[]): Promise<void>
  readonly kind: 'indexeddb' | 'memory'
}

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T
const byTime = (a: UsageRecord, b: UsageRecord): number => a.at - b.at

export function memoryUsage(): UsageStorage {
  let rows: UsageRecord[] = []
  return {
    kind: 'memory',
    list: async () => clone(rows).sort(byTime),
    add: async (r) => { rows = [...rows, ...clone([...r])] },
    replace: async (r) => { rows = clone([...r]) },
  }
}

const req = <T>(r: IDBRequest<T>): Promise<T> => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error ?? new Error('IndexedDB 出錯')) })
const done = (tx: IDBTransaction): Promise<void> => new Promise((ok, no) => { tx.oncomplete = () => ok(); tx.onerror = () => no(tx.error ?? new Error('IndexedDB 出錯')); tx.onabort = () => no(tx.error ?? new Error('IndexedDB 中止')) })

export function idbUsage(factory: IDBFactory = indexedDB, name = USAGE_DB): UsageStorage {
  let dbp: Promise<IDBDatabase> | null = null
  const open = (): Promise<IDBDatabase> => {
    dbp ??= new Promise<IDBDatabase>((ok, no) => {
      const r = factory.open(name, 1)
      r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains(STORE)) r.result.createObjectStore(STORE, { autoIncrement: true }) }
      r.onsuccess = () => ok(r.result)
      r.onerror = () => { dbp = null; no(r.error ?? new Error('IndexedDB 打不開')) }
      r.onblocked = () => { dbp = null; no(new Error('IndexedDB 被擋住了')) }
    })
    return dbp
  }
  return {
    kind: 'indexeddb',
    list: async () => {
      const db = await open()
      return ((await req(db.transaction(STORE, 'readonly').objectStore(STORE).getAll())) as UsageRecord[]).sort(byTime)
    },
    add: async (rows) => {
      const db = await open()
      const tx = db.transaction(STORE, 'readwrite')
      for (const r of rows) tx.objectStore(STORE).add(clone(r))
      await done(tx)
    },
    replace: async (rows) => {
      const db = await open()
      const tx = db.transaction(STORE, 'readwrite')
      tx.objectStore(STORE).clear()
      for (const r of rows) tx.objectStore(STORE).add(clone(r))
      await done(tx)
    },
  }
}

export function defaultUsage(): UsageStorage {
  try {
    if (typeof indexedDB !== 'undefined' && indexedDB) return idbUsage()
  } catch { /* 退回記憶體 */ }
  return memoryUsage()
}
