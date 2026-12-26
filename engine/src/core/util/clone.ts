// L1 純工具：複製、比較與差異。狀態是純 JSON（沒有函式、Map、Date），所以用 JSON 的語意比較。

/**
 * JSON 的複製：結果和 `JSON.parse(JSON.stringify(v))` 完全一樣（undefined 照舊回 undefined）。注意：NaN 與 Infinity 會變成 null（JSON 寫不出來），
 * 所以進狀態之前要先用 nonFiniteAt 擋掉。
 * 0cc：狀態與報告都是純資料，先用逐層複製（plainCopy，約快三、四倍）；碰到任何 JSON 會另外處理的東西（toJSON、Date、Map、類別的實例、BigInt、
 * 太深或循環）整個改走 JSON 來回，所以結果與丟的錯都和以前一樣。
 */
export function clone<T>(v: T): T {
  if (v === undefined) return v
  try {
    return plainCopy(v, 0) as T
  } catch (e) {
    if (e !== NOT_PLAIN && !(e instanceof RangeError)) throw e
  }
  return JSON.parse(JSON.stringify(v)) as T
}

/**
 * 整份狀態裡共用、不逐筆複製的那幾塊（v0.1.7 E-13：日誌的封存 state.logArchive、日誌裡的每一份報告 state.reports[]）：shareFrozen 登記過、每一層都凍結的物件。
 * clone 與 structuredCopy 複製一個物件時，它往下 SHARED_DEPTH 層以內的值若登記過就放同一份（整份狀態怎麼複製都帶到；直接複製那一塊本身的還是得到可以改的新物件）。
 * 內容不會變（凍結了，想原地改會丟 TypeError），所以複製出來的結果、存成的文字和逐筆複製的一樣。
 */
const SHARED = new WeakSet<object>()
/** 從複製的那個物件往下看幾層：state.logArchive 是第 1 層、state.reports[i] 是第 2 層 */
const SHARED_DEPTH = 2

/** 凍結（每一層）並登記成共用：之後複製帶著它的那一份狀態時不再逐筆複製。回傳同一個物件。只給「寫好之後不再改、要改就整份換新的」的資料用。 */
export function shareFrozen<T extends object>(v: T): T {
  if (!SHARED.has(v)) SHARED.add(deepFreeze(v))
  return v
}

/** 登記過共用的（凍結、內容不會再變）。 */
export const isShared = (v: unknown): boolean => typeof v === 'object' && v !== null && SHARED.has(v)

/** plainCopy 遇到它處理不了的東西時丟的記號（clone 接住，改走 JSON 來回）。 */
const NOT_PLAIN: unique symbol = Symbol('not-plain')
/** 超過這個深度就當成可能有循環，改走 JSON 來回（循環照 JSON 丟 TypeError；真的這麼深的資料照 JSON 的方式複製） */
const PLAIN_DEPTH = 1000

/** 放一個鍵：`__proto__` 照 JSON.parse 一樣變成自己的屬性（一般的指定會改到原型）。 */
function put(out: Record<string, unknown>, key: string, value: unknown): void {
  if (key === '__proto__') Object.defineProperty(out, key, { value, writable: true, enumerable: true, configurable: true })
  else out[key] = value
}

/** 純物件：原型是 Object.prototype 或 null，而且沒有 toJSON（JSON.stringify 會先叫它）。 */
const isPlainObject = (v: object): boolean => {
  const p = Object.getPrototypeOf(v)
  return (p === Object.prototype || p === null) && typeof (v as { toJSON?: unknown }).toJSON !== 'function'
}

/**
 * JSON 來回的逐層版（只處理純資料；其他丟 NOT_PLAIN）：
 * - 字串、布林、null 原樣；數字：有限的照抄（-0 變 0，JSON 寫成 "0"），NaN 與 ±Infinity 變 null。
 * - 純陣列（原型是 Array.prototype、沒有 toJSON）：照索引 0～length-1，undefined、函式、symbol、空洞變 null；陣列上的其他鍵不帶（同 JSON）。
 * - 純物件：Object.keys 的順序，值是 undefined、函式、symbol 的鍵拿掉。
 * - 頂層的函式、symbol、BigInt 與任何深度的 BigInt：交給 JSON（它會丟錯或回 undefined 再被 JSON.parse 丟錯，和以前一樣）。
 */
function plainCopy(v: unknown, depth: number): unknown {
  switch (typeof v) {
    case 'string':
    case 'boolean':
      return v
    case 'number':
      return Number.isFinite(v) ? (v === 0 ? 0 : v) : null
    case 'object':
      break
    default:
      throw NOT_PLAIN
  }
  if (v === null) return null
  if (depth > 0 && depth <= SHARED_DEPTH && SHARED.has(v)) return v
  if (depth > PLAIN_DEPTH) throw NOT_PLAIN
  if (Array.isArray(v)) {
    if (Object.getPrototypeOf(v) !== Array.prototype || typeof (v as { toJSON?: unknown }).toJSON === 'function') throw NOT_PLAIN
    const n = v.length
    const out: unknown[] = []
    for (let i = 0; i < n; i++) {
      const x: unknown = v[i]
      const t = typeof x
      out.push(x === undefined || t === 'function' || t === 'symbol' ? null : plainCopy(x, depth + 1))
    }
    return out
  }
  if (!isPlainObject(v)) throw NOT_PLAIN
  const src = v as Record<string, unknown>
  const out: Record<string, unknown> = {}
  for (const key of Object.keys(src)) {
    const x = src[key]
    const t = typeof x
    if (x === undefined || t === 'function' || t === 'symbol') continue
    put(out, key, plainCopy(x, depth + 1))
  }
  return out
}

/**
 * 結構化的複製：結果和 `structuredClone(v)` 一樣（0cc；畫面每次刷新的狀態快照用）。和 clone 不同：undefined 值的鍵、NaN、±Infinity、-0 都保留。
 * 只處理純資料的樹（字串、數字、布林、null、undefined、純物件、沒有空洞的純陣列）；碰到其他東西（函式與 symbol 照 structuredClone 丟錯、
 * Date、Map、類別的實例、BigInt、稀疏陣列、陣列上的其他鍵、同一個物件出現兩次（共用的參照或循環）、太深）整個改走 structuredClone，
 * 所以共用與循環的結構、丟的錯都和 structuredClone 一樣。
 */
export function structuredCopy<T>(v: T): T {
  try {
    return treeCopy(v, new Set(), 0) as T
  } catch (e) {
    if (e !== NOT_PLAIN && !(e instanceof RangeError)) throw e
  }
  return structuredClone(v)
}

/**
 * 唯讀的共用複本（0dj）：structuredCopy 一份，再每一層都 Object.freeze。給「照內容那一筆的物件身分快取」的規則表讀取用（0bh 的作法）：
 * 快取的那一份之後每次問都回同一個物件，所以它和內容那一筆、內建的預設不共用任何一層（凍結不會凍到它們），而且是唯讀的（改它會丟 TypeError）。
 * 內容和 structuredCopy 的結果一樣（undefined 值的鍵、NaN、-0 都保留）；函式、symbol 照 structuredClone 丟錯（規則表是純資料）。
 */
export function frozenCopy<T>(v: T): T {
  return deepFreeze(structuredCopy(v))
}

function deepFreeze<T>(v: T): T {
  if (v !== null && typeof v === 'object' && !Object.isFrozen(v)) {
    Object.freeze(v)
    for (const x of Object.values(v)) deepFreeze(x)
  }
  return v
}

function treeCopy(v: unknown, seen: Set<object>, depth: number): unknown {
  switch (typeof v) {
    case 'string':
    case 'boolean':
    case 'number':
    case 'undefined':
      return v
    case 'object':
      break
    default:
      throw NOT_PLAIN
  }
  if (v === null) return null
  if (depth > 0 && depth <= SHARED_DEPTH && SHARED.has(v)) return v
  if (depth > PLAIN_DEPTH || seen.has(v)) throw NOT_PLAIN
  seen.add(v)
  if (Array.isArray(v)) {
    if (Object.getPrototypeOf(v) !== Array.prototype) throw NOT_PLAIN
    const n = v.length
    const out: unknown[] = []
    for (let i = 0; i < n; i++) {
      if (!(i in v)) throw NOT_PLAIN
      out.push(treeCopy(v[i], seen, depth + 1))
    }
    // 陣列上除了索引之外還有別的鍵（structuredClone 會帶過去）：交給 structuredClone
    if (Object.keys(v).length !== n) throw NOT_PLAIN
    return out
  }
  const p = Object.getPrototypeOf(v)
  if (p !== Object.prototype && p !== null) throw NOT_PLAIN
  const src = v as Record<string, unknown>
  const out: Record<string, unknown> = {}
  for (const key of Object.keys(src)) put(out, key, treeCopy(src[key], seen, depth + 1))
  return out
}

/** 任何深度裡不是有限的數字（NaN、Infinity）的位置。這種數字存不進 JSON：存檔會把它寫成 null。 */
export function nonFiniteAt(v: unknown, path = ''): string[] {
  if (typeof v === 'number') return Number.isFinite(v) ? [] : [path || '(root)']
  if (Array.isArray(v)) return v.flatMap((x, i) => nonFiniteAt(x, `${path}[${i}]`))
  if (v && typeof v === 'object') return Object.entries(v as Record<string, unknown>).flatMap(([k, x]) => nonFiniteAt(x, path ? `${path}.${k}` : k))
  return []
}

export function deepEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b) || a === b) return true
  if (typeof a !== typeof b || a === null || b === null || typeof a !== 'object') return false
  if (Array.isArray(a) !== Array.isArray(b)) return false
  if (Array.isArray(a)) {
    const bb = b as unknown[]
    return a.length === bb.length && a.every((x, i) => deepEqual(x, bb[i]))
  }
  const ao = a as Record<string, unknown>, bo = b as Record<string, unknown>
  const ka = Object.keys(ao).filter((k) => ao[k] !== undefined), kb = Object.keys(bo).filter((k) => bo[k] !== undefined)
  return ka.length === kb.length && ka.every((k) => deepEqual(ao[k], bo[k]))
}

/**
 * 嚴格模式的「這一段只讀」守門（掛鉤、回答者、判讀的 fields）：先記下這份資料的 JSON，之後叫回傳的函式拿到改過的路徑（沒改是空陣列）。
 * 比的是 JSON（存檔的語意：NaN、Infinity 寫成 null；鍵的順序不算）：用 clone 留底再 deepEqual 會把「本來就是 NaN 的壞值」
 * 誤判成被改成 null（clone 走 JSON），讀檔、手改、白箱塞進來的壞值原封不動也會丟「直接改了狀態」（M6 收尾甲二；M2-ext-corrupt 白箱）。
 */
export function readGuard(v: unknown): () => string[] {
  const before = JSON.stringify(v)
  return () => {
    const after = JSON.stringify(v)
    if (after === before) return []
    const parse = (s: string | undefined): unknown => (s === undefined ? undefined : JSON.parse(s))
    return diffPaths(parse(before), parse(after))
  }
}

/** 兩份狀態不一樣的路徑（測試與探針用）。最多列 max 條。 */
export function diffPaths(a: unknown, b: unknown, path = '', out: string[] = [], max = 50): string[] {
  if (out.length >= max || deepEqual(a, b)) return out
  const ra = a && typeof a === 'object', rb = b && typeof b === 'object'
  if (!ra || !rb || Array.isArray(a) !== Array.isArray(b)) {
    out.push(path || '(root)')
    return out
  }
  const ao = a as Record<string, unknown>, bo = b as Record<string, unknown>
  for (const k of new Set([...Object.keys(ao), ...Object.keys(bo)])) diffPaths(ao[k], bo[k], path ? `${path}.${k}` : k, out, max)
  return out
}

/** 把 src 的內容搬進 target（保留 target 這個物件本身，介面拿著的參考不會斷）。 */
export function replaceInPlace<T extends object>(target: T, src: T): T {
  const t = target as Record<string, unknown>
  for (const k of Object.keys(t)) delete t[k]
  Object.assign(t, src)
  return target
}
