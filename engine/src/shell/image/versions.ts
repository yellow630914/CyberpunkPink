// L7 外殼：圖的鍵與版本（PROMPTS 10.6、10.9 節；dev/work/M7-image-core.md「版本與鍵」）。
// 鍵：`<run>:<subject>`。run 是這一局的 id（GameState.run，開局時產生；M7-image-fix）；舊存檔沒有時退回 String(state.rng.seed)。
//   立繪 `<run>:p:<kind>:<id>`；紀錄插圖 `<run>:r:<reportId>@<stamp>#<n>`（n 是插在第幾段之後）；背景 `<run>:bg:<district>:<block>:<slot>`（留位置）。
// 每一版：`<鍵>~<毫秒>`。版本與圖不進存檔、不改遊戲狀態。

import type { GameState, ImageSubjectRef } from '../../core/types'
import { isRunId } from '../../core/state/run'
import type { ImageRequest, ImageStore, ImageVersionMeta } from './types'

/**
 * 這一局的鍵：GameState.run（開局時產生）；舊存檔沒有（或寫法不合格）時退回 String(state.rng.seed)，舊的圖照舊找得到。
 * 同一個種子、沒給 run 開的兩局 run 相同（newRunId 從種子推）：要分開由介面開局時給 run。
 */
export const runOf = (state: Pick<GameState, 'rng' | 'run'>): string => (isRunId(state.run) ? state.run : String(state.rng.seed))

export const portraitKey = (run: string, s: ImageSubjectRef): string => `${run}:p:${s.kind}:${s.id}`
export const sceneKey = (run: string, reportId: string, stamp: string, n: number): string => `${run}:r:${reportId}@${stamp}#${n}`
/** 背景（M7 先不做，留位置）。 */
export const backgroundKey = (run: string, district: string, block: string, slot: string): string => `${run}:bg:${district}:${block}:${slot}`
/** 附件（遮罩、上傳的參考圖）的鍵：不是任何一張圖的版本。 */
export const attachKey = (run: string, ms: number): string => `${run}:x:${ms}`
export const versionKey = (key: string, ms: number): string => `${key}~${ms}`

export type ParsedImageKey =
  | { run: string; type: 'p'; kind: string; id: string }
  | { run: string; type: 'r'; report: string; stamp: string; n: number }
  | { run: string; type: 'bg'; district: string; block: string; slot: string }
  | { run: string; type: 'x' }

/** 記住的描述（0ek-E，D4；照 ElondiaRPG 的 `<id>!desc`）存在存放裡的鍵：`<立繪的鍵>!desc`。不是版本，parseImageKey 認不得它。 */
export const descKey = (key: string): string => `${key}!desc`
/** 這一筆是一張圖的版本嗎（鍵是 `<key>~<毫秒>`）：記住的描述這類存放裡的別的東西不是。 */
export const isVersionMeta = (m: Pick<ImageVersionMeta, 'version'>): boolean => m.version.includes('~') && !m.version.includes('!')

/** 拆一個鍵（版本的鍵先去掉 `~<毫秒>`）；認不得是 null（帶 `!` 的記住的描述也是 null）。 */
export function parseImageKey(raw: string): ParsedImageKey | null {
  if (raw.includes('!')) return null
  const key = raw.includes('~') ? raw.slice(0, raw.indexOf('~')) : raw
  const i = key.indexOf(':')
  if (i <= 0) return null
  const run = key.slice(0, i), rest = key.slice(i + 1)
  let m = /^p:([^:]+):(.+)$/.exec(rest)
  if (m) return { run, type: 'p', kind: m[1]!, id: m[2]! }
  m = /^r:(.+)@([^@#]+)#(\d+)$/.exec(rest)
  if (m) return { run, type: 'r', report: m[1]!, stamp: m[2]!, n: Number(m[3]) }
  m = /^bg:([^:]+):([^:]+):(.+)$/.exec(rest)
  if (m) return { run, type: 'bg', district: m[1]!, block: m[2]!, slot: m[3]! }
  if (/^x:\d+$/.test(rest)) return { run, type: 'x' }
  return null
}

const byTime = (a: ImageVersionMeta, b: ImageVersionMeta): number => a.time - b.time || (a.version < b.version ? -1 : a.version > b.version ? 1 : 0)

/**
 * 每一張圖最多留 max 版（純函式）：同一個鍵超過 max 時，刪最舊的、不是目前的那幾版。回要刪的版本的鍵。
 * 目前那一版與 keep（剛存進去的那一版）不會被刪（所以可能刪不到 max 以下）。
 */
export function pruneVersions(metas: readonly ImageVersionMeta[], max: number, keep?: string): string[] {
  const groups = new Map<string, ImageVersionMeta[]>()
  for (const m of metas) groups.set(m.key, [...(groups.get(m.key) ?? []), m])
  const out: string[] = []
  for (const list of groups.values()) {
    let over = list.length - Math.max(1, max)
    if (over <= 0) continue
    for (const m of [...list].sort(byTime)) {
      if (over <= 0) break
      if (m.current || m.version === keep) continue
      out.push(m.version)
      over--
    }
  }
  return out
}

/**
 * 總量的上限（純函式；PROMPTS 10.9）：總共超過 capBytes 時，照時間從舊的刪（不刪任何一張的目前那一版，也不刪 keep）。
 * 回要刪的版本、刪完之後的總量；刪完還超過 over 是 true（介面提醒玩家）。
 */
export function planStorage(metas: readonly ImageVersionMeta[], capBytes: number, keep?: string): { remove: string[]; bytes: number; over: boolean } {
  let bytes = metas.reduce((n, m) => n + (Number.isFinite(m.bytes) ? m.bytes : 0), 0)
  const remove: string[] = []
  if (bytes <= capBytes) return { remove, bytes, over: false }
  for (const m of [...metas].sort(byTime)) {
    if (bytes <= capBytes) break
    if (m.current || m.version === keep) continue
    remove.push(m.version)
    bytes -= Number.isFinite(m.bytes) ? m.bytes : 0
  }
  return { remove, bytes, over: bytes > capBytes }
}

/** 一版的請求（重畫、微調、進階模式把那一版的提示詞與參數帶進來改）。 */
export function requestOf(meta: ImageVersionMeta): ImageRequest {
  return {
    positive: meta.positive,
    ...(meta.negative !== undefined ? { negative: meta.negative } : {}),
    params: { ...meta.params },
    adult: meta.adult,
  }
}

/** 只改一版的 meta（換目前的那一版）：存放有 setMeta 就用它，沒有就 get 再 put。 */
export async function updateMeta(store: ImageStore, meta: ImageVersionMeta): Promise<void> {
  if (store.setMeta) return store.setMeta(meta.version, meta)
  const got = await store.get(meta.version)
  if (got) await store.put(meta.version, got.data, meta)
}

/** 同一張圖的存版本一次做一個（每個存放、每個鍵一條）：兩張幾乎同時存好時不會都標成目前、也不會用到同一個版本的鍵。 */
const saving = new WeakMap<ImageStore, Map<string, Promise<unknown>>>()
function inTurn<T>(store: ImageStore, key: string, run: () => Promise<T>): Promise<T> {
  let line = saving.get(store)
  if (!line) saving.set(store, (line = new Map()))
  const next = (line.get(key) ?? Promise.resolve()).then(run)
  line.set(key, next.catch(() => undefined))
  return next
}

export interface AddedVersion {
  meta: ImageVersionMeta
  removed: string[]
  over: boolean
  /** 存的途中不要了（wanted 回 false）：新圖拿掉、目前的那一版沒動 */
  dropped?: boolean
  /** 該換成目前的，但改記號失敗：新圖存著，目前的還是原本那一版 */
  unswitched?: boolean
}

/**
 * 存一版（佇列完成、上傳）：版本的鍵 `<key>~<毫秒>`（同一毫秒已經有就往後推）；這一張原本沒有目前的版本、或 current 是 true，就設成目前；
 * 之後修剪這一張的版本（pruneVersions）與總量（planStorage）。回存好的 meta、刪掉的版本、刪完是否還超過總量。
 * 順序：先確定新圖存進去了，才換掉目前的那一版（存不進去就丟錯，舊圖照舊是目前的）；修剪不刪剛存的這一版，修剪出錯不算存圖失敗。
 * wanted 是「還要不要這一張」（工作在存的途中被取消）；committed 在新圖定案時叫一次（之後不能反悔）。
 */
export function addVersion(
  store: ImageStore,
  o: {
    key: string; data: unknown; meta: Omit<ImageVersionMeta, 'key' | 'version' | 'current' | 'time'>; time: number; current?: boolean; maxVersions: number; capBytes: number
    wanted?: () => boolean; committed?: () => void
  },
): Promise<AddedVersion> {
  return inTurn(store, o.key, async () => {
    const existing = await store.list(`${o.key}~`)
    let t = o.time
    let version = versionKey(o.key, t)
    while (existing.some((m) => m.version === version)) version = versionKey(o.key, ++t)
    const makeCurrent = !existing.some((m) => m.current) || o.current === true
    const replacing = makeCurrent && existing.some((m) => m.current)
    let meta: ImageVersionMeta = { ...o.meta, key: o.key, version, current: makeCurrent && !replacing, time: t }
    await store.put(version, o.data, meta)

    const demoted: ImageVersionMeta[] = []
    const restore = async (): Promise<void> => {
      for (const m of demoted) await updateMeta(store, m).catch(() => undefined)
    }
    const drop = async (): Promise<AddedVersion> => {
      await restore()
      await store.remove(version).catch(() => undefined)
      return { meta, removed: [], over: false, dropped: true }
    }
    if (o.wanted && !o.wanted()) return drop()
    let unswitched = false
    if (replacing) {
      try {
        for (const m of await store.list(`${o.key}~`)) {
          if (!m.current || m.version === version) continue
          demoted.push(m)
          await updateMeta(store, { ...m, current: false })
        }
        await updateMeta(store, { ...meta, current: true })
        meta = { ...meta, current: true }
      } catch {
        unswitched = true
        await restore()
      }
      if (o.wanted && !o.wanted()) return drop()
    }
    o.committed?.()

    const removed: string[] = []
    let over = false
    try {
      for (const v of pruneVersions(await store.list(`${o.key}~`), o.maxVersions, version)) {
        await store.remove(v)
        removed.push(v)
      }
      const plan = planStorage(await store.list(''), o.capBytes, version)
      over = plan.over
      for (const v of plan.remove) {
        await store.remove(v)
        removed.push(v)
      }
    } catch {
      // 舊版刪不掉就留著：新圖已經存好了，下一次存圖時再修剪
    }
    return { meta, removed, over, ...(unswitched ? { unswitched: true } : {}) }
  })
}

/** 換目前的那一版：回 false 是那一版不在。 */
export async function setCurrentVersion(store: ImageStore, key: string, version: string): Promise<boolean> {
  const list = await store.list(`${key}~`)
  if (!list.some((m) => m.version === version)) return false
  for (const m of list) {
    const want = m.version === version
    if (m.current !== want) await updateMeta(store, { ...m, current: want })
  }
  return true
}

/**
 * 刪一版（0ek-E，照 ElondiaRPG 的 removeVersion：目前的那一版不能單獨刪，先換成別張）。回 false 是那一版不在、或它是目前的那一版。
 */
export async function removeVersion(store: ImageStore, key: string, version: string): Promise<boolean> {
  const list = await store.list(`${key}~`)
  const target = list.find((m) => m.version === version)
  if (!target || target.current) return false
  await store.remove(version)
  return true
}

/**
 * 刪目前的那一版（0ek-E，照 ElondiaRPG 立繪的「刪除」）：前一版（時間比它早的最新那一版）變成目前；沒有前一版時換後一版；都沒有就沒有圖了。
 * 回 false 是這一張沒有目前的那一版。回傳新的目前那一版的鍵（沒有是 null）。
 */
export async function removeCurrentVersion(store: ImageStore, key: string): Promise<{ removed: boolean; current: string | null }> {
  const list = [...(await store.list(`${key}~`))].sort(byTime)
  const i = list.findIndex((m) => m.current)
  if (i < 0) return { removed: false, current: null }
  await store.remove(list[i]!.version)
  const next = list[i - 1] ?? list[i + 1]
  if (next) await updateMeta(store, { ...next, current: true })
  return { removed: true, current: next?.version ?? null }
}

/** 這一張不再有目前的那一版（0ek-E，R2：性別變了時目前的圖退成舊版）。回 false 是本來就沒有。 */
export async function clearCurrent(store: ImageStore, key: string): Promise<boolean> {
  const list = await store.list(`${key}~`)
  let any = false
  for (const m of list) if (m.current) { any = true; await updateMeta(store, { ...m, current: false }) }
  return any
}

/** 刪一張圖的全部版本（0ek-E，插圖的「刪除」刪整張；自動分段換掉整則）。回刪了幾版。 */
export async function removeImage(store: ImageStore, key: string): Promise<number> {
  const list = await store.list(`${key}~`)
  for (const m of list) await store.remove(m.version)
  return list.length
}

/** 記憶體裡的存放（測試與沒有注入時用；關掉頁面就沒了）。 */
export class MemoryImageStore implements ImageStore {
  private items = new Map<string, { data: unknown; meta: ImageVersionMeta }>()

  async put(key: string, data: unknown, meta: ImageVersionMeta): Promise<void> {
    this.items.set(key, { data, meta: structuredMeta(meta) })
  }

  async get(key: string): Promise<{ data: unknown; meta: ImageVersionMeta } | null> {
    const got = this.items.get(key)
    return got ? { data: got.data, meta: structuredMeta(got.meta) } : null
  }

  async list(prefix: string): Promise<ImageVersionMeta[]> {
    return [...this.items.entries()].filter(([k]) => k.startsWith(prefix)).map(([, v]) => structuredMeta(v.meta)).sort(byTime)
  }

  async remove(key: string): Promise<void> {
    this.items.delete(key)
  }

  async setMeta(key: string, meta: ImageVersionMeta): Promise<void> {
    const got = this.items.get(key)
    if (got) this.items.set(key, { data: got.data, meta: structuredMeta(meta) })
  }

  /** 測試用：存了幾筆 */
  get size(): number {
    return this.items.size
  }
}

const structuredMeta = (m: ImageVersionMeta): ImageVersionMeta => JSON.parse(JSON.stringify(m)) as ImageVersionMeta
