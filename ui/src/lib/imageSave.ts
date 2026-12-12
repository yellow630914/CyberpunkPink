import { runOf } from '@engine/src'

/**
 * 清掉沒用到的圖（0ek-U：F6）：圖庫裡每一張圖的鍵以「這一局的 id（run）」開頭；不屬於任何存檔、也不是現在這一局的圖可以刪（引擎的 pruneRuns）。
 * 這裡只負責從存檔的文字讀出它是哪一局（引擎的 runOf：存檔記的 run，舊存檔退回種子）；不看存檔的其他內容。讀不出來的略過。
 */
export function runOfSaveText(engineText: string): string | null {
  try {
    const d = JSON.parse(engineText) as { state?: { run?: unknown; rng?: { seed?: unknown } } } | null
    const st = d?.state
    if (!st || typeof st !== 'object' || !st.rng || typeof st.rng !== 'object') return null
    return runOf(st as Parameters<typeof runOf>[0])
  } catch { return null }
}
