// studio/prompts：連線測試（M7-studio-trial；PROMPTS 2.13 的連線測試那一列、5.11 的 connection_test）。
// 引擎那一半（三項測試的流程、逾時、取消）在 shell/ai/connection.ts（M7-ai-core）：一般文字、結構化輸出、工具調用；不經任務佇列、不算用量、不重試、不換備用；
// 服務商不支援的項目不送（skipped）；每項最多 60 秒（逾時算 timeout）。這裡只把它的報告整理成畫面要的列：✓／✕／不支援、毫秒、錯誤句、實際回答的模型。
// 純函式；不做詞表檢查。

import type { AiErrorKind, ConnectionCheck, ConnectionReport, ConnectionTestOpts, Provider } from '../../shell'
import { aiErrorText, connectionTest } from '../../shell'

export type ConnectionItemId = 'text' | 'structured' | 'tools'

export const CONNECTION_ITEMS: ReadonlyArray<{ id: ConnectionItemId; label: string }> = [
  { id: 'text', label: '一般文字' }, { id: 'structured', label: '結構化輸出' }, { id: 'tools', label: '工具調用' },
]

/** 一項測試的一列。 */
export interface ConnectionRow {
  id: ConnectionItemId
  label: string
  /** ✓ 通過、✕ 失敗、不支援（服務商沒有這個能力，不算失敗） */
  mark: '✓' | '✕' | '不支援'
  ok: boolean
  skipped: boolean
  /** 毫秒；不支援的沒有送，是 null */
  ms: number | null
  /** 失敗的分類與一句話（例：「逾時：超過 60 秒沒有回應」）；通過與不支援沒有 */
  errorKind?: AiErrorKind
  error?: string
}

export interface ConnectionView {
  rows: ConnectionRow[]
  /** 實際回答的模型（伺服器實際用的；和來源寫的不同時代表被換過）；服務商沒給就沒有 */
  model?: string
  /** 三項都沒有失敗（不支援的不算） */
  allOk: boolean
  /** 給畫面的備註（例：Anthropic 的來源提醒不收溫度） */
  notes: string[]
}

const rowOf = (id: ConnectionItemId, label: string, c: ConnectionCheck): ConnectionRow => ({
  id, label, mark: c.skipped ? '不支援' : c.ok ? '✓' : '✕', ok: c.ok, skipped: c.skipped === true, ms: c.skipped ? null : c.ms,
  ...(c.error ? { errorKind: c.error.kind, error: `${aiErrorText(c.error.kind)}：${c.error.message}` } : {}),
})

/** 報告 → 畫面的列。provider 是來源的服務商（anthropic 會加「不收溫度」的備註，PROMPTS 2.13）。 */
export function connectionView(report: ConnectionReport, o: { provider?: string } = {}): ConnectionView {
  const rows = CONNECTION_ITEMS.map((it) => rowOf(it.id, it.label, report[it.id]))
  return {
    rows, ...(report.model ? { model: report.model } : {}), allOk: rows.every((r) => r.ok || r.skipped),
    notes: o.provider === 'anthropic' ? ['這個模型不收溫度，改用 effort。'] : [],
  }
}

/** 跑連線測試並整理（provider 由介面用工廠建好；opts.now 是時鐘，signal 可以取消；每項最多 60 秒）。永遠不丟錯。 */
export async function runConnectionTest(provider: Provider, o: ConnectionTestOpts): Promise<{ report: ConnectionReport; view: ConnectionView }> {
  const report = await connectionTest(provider, o)
  return { report, view: connectionView(report, { provider: provider.source.provider }) }
}
