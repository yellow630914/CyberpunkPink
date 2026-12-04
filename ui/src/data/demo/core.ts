import { CORE_PACK } from '@engine/data'

/**
 * 示意包用的「複製引擎資料再改要改的鍵」（M6-fix-ui 己 3、9）：
 * 規則表與固定 NPC 在 engine/data 有同 id 的一筆時，示意包不整筆蓋掉（蓋掉會讓資料檔的調整在示意局被無聲忽略），
 * 而是複製那一筆、只放示意要改的鍵。測試 tests/fixui/M6-fix-ui-demo.test.ts 掃示意包每一筆與核心同 id 的資料，不在列的鍵一律要等於 engine/data。
 */
export type Row = Record<string, unknown>

/** engine/data 的一筆內容（深複製）；找不到是只有 id 的空筆 */
export function coreRow(kind: string, id = 'default'): Row {
  const list = (CORE_PACK.content as Record<string, unknown[]> | undefined)?.[kind] as Row[] | undefined
  const hit = list?.find((x) => x.id === id)
  return JSON.parse(JSON.stringify(hit ?? { id })) as Row
}

/** 複製 engine/data 的那一筆，只換 patch 裡有的鍵 */
export const patchCore = (kind: string, id: string, patch: Row): Row => ({ ...coreRow(kind, id), ...patch })
