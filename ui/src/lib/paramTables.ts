// 參數表（效果、戰鬥效果、條件各一種一張；engine/schemas/README.md「參數表」）給世界編輯器的子編輯器畫表單。
// B043：引擎沒有公開的匯出口（參數表的索引檔是引擎內部檔案，ui 不能直接 import；問題 UIF2-1），
// 所以這裡用資料夾 glob 讀 JSON；引擎補了公開出口之後換成它、刪掉這個檔。
import type { ParamTable } from '@engine/src'

const files = import.meta.glob('@engine/data/schemas/params/{effect,battle,condition,outcome}/*.json', { eager: true, import: 'default' }) as Record<string, ParamTable>

/** 照路徑排序的全部參數表（和引擎的 PARAM_TABLES 同一批檔案） */
export const PARAM_TABLE_LIST: ParamTable[] = Object.keys(files).sort().map((p) => files[p]!)
