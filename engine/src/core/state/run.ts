// L3 狀態核心：這一局的 id（GameState.run；dev/work/M7-image-fix.md 第 3 項、dev/adr/0024「實作補記：M7-image-fix」）。
// 開局時產生、存進存檔；生圖的鍵用它分開不同的局（DATA 第 16 節）。選填、不升存檔版本：舊存檔沒有，讀的人自己退回 String(rng.seed)。
// 不用 Math.random、不看時鐘：開局參數給了合格的 id 就用它（介面自己產生），沒給從種子推（衍生的亂數，不推進 state.rng），
// 所以同一組開局參數一定得到同一個 id（種子重播與冒煙的狀態雜湊不變）。

import type { RngState } from '../types'
import { deriveRng } from '../util/rng'

/** 局的 id 的寫法：英數、底線、連字號，1～64 字（生圖的鍵是 `<run>:…~<毫秒>`，所以不能有 `:` 與 `~`）。 */
export const RUN_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/

export const isRunId = (v: unknown): v is string => typeof v === 'string' && RUN_ID_PATTERN.test(v)

/**
 * 開局的局 id：given 合格就用它；不合格或沒給，從開局的亂數狀態推一個 `g` 開頭的 id（兩次衍生的 32 位元，36 進位）。
 * 不推進 rng 的 cursor。同一個種子、沒給 given 的兩局會拿到同一個 id：要分開由開局的人（介面）給 given。
 */
export function newRunId(rng: Pick<RngState, 'seed' | 'cursor'>, given?: unknown): string {
  if (isRunId(given)) return given
  const r = deriveRng({ seed: rng.seed, cursor: rng.cursor }, 'game.run')
  const part = (): string => Math.floor(r.next() * 0x1_0000_0000).toString(36).padStart(7, '0')
  return `g${part()}${part()}`
}
