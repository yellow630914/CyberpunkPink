// 酒館預設匯入的 Worker（M7-ui-st）：只收 { file, text, at }、只回 { ok, result }（或 { ok: false, why }）。
// 匯入只轉換、不執行：這裡沒有任何網路、動態載入或把文字當程式跑的東西。
import { importSt } from '@engine/src'
import type { StImportInput } from '@engine/src'

interface WorkerScope {
  onmessage: ((e: { data: StImportInput }) => void) | null
  postMessage(m: unknown): void
}
const scope = self as unknown as WorkerScope

scope.onmessage = (e) => {
  try {
    scope.postMessage({ ok: true, result: importSt(e.data) })
  } catch (err) {
    scope.postMessage({ ok: false, why: String((err as Error)?.message ?? err) })
  }
}
