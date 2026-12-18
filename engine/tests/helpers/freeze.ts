// 凍結共用的純資料（0kt；dev/test-harness.md 第 8.3 節）。主套件 isolate: false，同一個 worker 的各個測試檔共用模組層級的物件：
// 凍結之後誰去改它就當場丟 TypeError（ESM 是嚴格模式），不會默默污染後面的檔。setup-shared.ts 與 0cs-pack.ts 用。

/** 一般物件或陣列（不是類別的實例、Map、Date……）。 */
function isPlain(v: object): boolean {
  if (Array.isArray(v)) return true
  const proto = Object.getPrototypeOf(v)
  return proto === Object.prototype || proto === null
}

/** 整棵都是純資料（一般物件、陣列、基本值；沒有函式、沒有類別的實例）。memo 記已經判斷過的節點。 */
function pureData(v: unknown, memo: Map<object, boolean>): boolean {
  if (typeof v === 'function') return false
  if (v === null || typeof v !== 'object') return true
  const known = memo.get(v)
  if (known !== undefined) return known
  memo.set(v, true) // 循環參照先當作是
  const ok = isPlain(v) && Object.values(v).every((x) => pureData(x, memo))
  memo.set(v, ok)
  return ok
}

/** 由下往上凍結整棵（根凍結了就表示整棵都凍結了，已經凍結的直接跳過）。回傳同一個物件。 */
export function freezeTree<T>(v: T): T {
  if (v === null || typeof v !== 'object' || Object.isFrozen(v)) return v
  for (const x of Object.values(v)) freezeTree(x)
  return Object.freeze(v)
}

/** 凍結一個模組每一個「整棵都是純資料」的匯出；功能（Feature）、類別、Map 這些不動。 */
export function freezeSharedData(mod: Record<string, unknown>): void {
  const memo = new Map<object, boolean>()
  for (const v of Object.values(mod)) if (v !== null && typeof v === 'object' && !Object.isFrozen(v) && pureData(v, memo)) freezeTree(v)
}
