/**
 * 玩家換的檔（Q42）：存在這台機器的 IndexedDB，不進存檔、不進匯出的世界包。
 * 最高準則：任何檔名、任何型別都收，不讀內容、不檢查。只有合計上限（override_cap_mb）由畫面在存之前問 overrideFits。
 * 寫法照 lib/packStore.ts。
 */
export interface StoredSound { slot: string; name: string; type: string; bytes: number; savedAt: string }
export interface SoundOverrides {
  readonly kind: 'indexeddb' | 'memory'
  /** 不回傳檔的內容 */
  list(): Promise<StoredSound[]>
  get(slot: string): Promise<Blob | null>
  put(slot: string, file: { name: string; type: string; data: Blob }): Promise<void>
  remove(slot: string): Promise<void>
}

type Row = StoredSound & { data: Blob }
const meta = ({ data: _data, ...m }: Row): StoredSound => m
const bySlot = (a: StoredSound, b: StoredSound): number => a.slot.localeCompare(b.slot)

export function memoryOverrides(): SoundOverrides {
  const rows = new Map<string, Row>()
  return {
    kind: 'memory',
    list: async () => [...rows.values()].map(meta).sort(bySlot),
    get: async (slot) => rows.get(slot)?.data ?? null,
    put: async (slot, f) => { rows.set(slot, { slot, name: f.name, type: f.type, bytes: f.data.size, savedAt: new Date().toISOString(), data: f.data }) },
    remove: async (slot) => { rows.delete(slot) },
  }
}

export const OVERRIDES_DB = 'cpp-audio-overrides'
const STORE = 'sounds'
const req = <T>(r: IDBRequest<T>): Promise<T> => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error ?? new Error('IndexedDB 出錯')) })

/** IndexedDB 版：key 是槽的 id。打不開時每個函式丟錯，由呼叫的人處理。 */
export function idbOverrides(factory: IDBFactory = indexedDB, name = OVERRIDES_DB): SoundOverrides {
  let dbp: Promise<IDBDatabase> | null = null
  const open = (): Promise<IDBDatabase> => {
    dbp ??= new Promise<IDBDatabase>((ok, no) => {
      const r = factory.open(name, 1)
      r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains(STORE)) r.result.createObjectStore(STORE, { keyPath: 'slot' }) }
      r.onsuccess = () => {
        const db = r.result
        // 瀏覽器自己關掉連線、別的分頁要升版：下次用的時候重開
        db.onclose = () => { dbp = null }
        db.onversionchange = () => { db.close(); dbp = null }
        ok(db)
      }
      r.onerror = () => { dbp = null; no(r.error ?? new Error('IndexedDB 打不開')) }
      r.onblocked = () => { dbp = null; no(new Error('IndexedDB 被擋住了')) }
    })
    return dbp
  }
  /** 開一筆交易；連線已經被關掉（沒收到通知的那種）就重開一次 */
  const begin = async (mode: IDBTransactionMode): Promise<IDBTransaction> => {
    const db = await open()
    try { return db.transaction(STORE, mode) } catch (e) {
      if ((e as { name?: string }).name !== 'InvalidStateError') throw e
      dbp = null
      return (await open()).transaction(STORE, mode)
    }
  }
  const store = async (mode: IDBTransactionMode): Promise<IDBObjectStore> => (await begin(mode)).objectStore(STORE)
  /** 寫入等整筆交易完成：空間滿了時瀏覽器常常在請求成功之後、交易提交時才失敗 */
  const write = async (go: (s: IDBObjectStore) => IDBRequest): Promise<void> => {
    const tx = await begin('readwrite')
    await new Promise<void>((ok, no) => {
      const fail = (): void => no(tx.error ?? new Error('IndexedDB 寫不進去'))
      tx.oncomplete = () => ok()
      tx.onerror = fail
      tx.onabort = fail
      go(tx.objectStore(STORE))
    })
  }
  return {
    kind: 'indexeddb',
    list: async () => ((await req((await store('readonly')).getAll())) as Row[]).map(meta).sort(bySlot),
    get: async (slot) => ((await req((await store('readonly')).get(slot))) as Row | undefined)?.data ?? null,
    put: (slot, f) => write((s) => s.put({ slot, name: f.name, type: f.type, bytes: f.data.size, savedAt: new Date().toISOString(), data: f.data } satisfies Row)),
    remove: (slot) => write((s) => s.delete(slot)),
  }
}

/** 有 IndexedDB 用 IndexedDB，沒有（或碰一下就丟錯）退回記憶體 */
export function defaultOverrides(): SoundOverrides {
  try { if (typeof indexedDB !== 'undefined' && indexedDB) return idbOverrides() } catch { /* 退回記憶體 */ }
  return memoryOverrides()
}

/** 放得下嗎：同一槽舊的不算、加上新的合計不超過 capMb（MB）。放得下回 null，否則一句原因。 */
export function overrideFits(rows: ReadonlyArray<{ slot: string; bytes: number }>, slot: string, bytes: number, capMb: number): string | null {
  const total = rows.filter((r) => r.slot !== slot).reduce((n, r) => n + r.bytes, 0) + bytes
  return total > capMb * 1024 * 1024 ? `合計會超過 ${capMb} MB 的上限。` : null
}

/** 玩家換的「網址」存成一列：型別是 URI_TYPE、內容是網址的文字（不檢查網址指到哪；最高準則） */
export const URI_TYPE = 'text/uri-list'
export const isUrlRow = (r: { type: string }): boolean => r.type === URI_TYPE
export function urlFile(url: string): { name: string; type: string; data: Blob } {
  const u = url.trim()
  return { name: u, type: URI_TYPE, data: new Blob([u], { type: URI_TYPE }) }
}
/** 讀出網址列的網址 */
export function readUrlBlob(b: Blob): Promise<string> {
  if (typeof b.text === 'function') return b.text().then((t) => t.trim())
  return new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).trim()); r.onerror = () => no(r.error); r.readAsText(b) })
}
