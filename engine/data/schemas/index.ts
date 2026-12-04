// 欄位表（dev/adr/0024 D3；格式見 engine/schemas/README.md 與 DATA 1.3）：一個內容種類一張，檔名就是種類。
// 只給世界編輯器產生表單與即時提醒；遊戲載入不讀它，validate 照舊是唯一的真相（tests/data/schemas.test.ts 讓兩邊對得上）。
// 新增一張：寫 <kind>.json，在下面 import 並加進 FIELD_TABLES，再把那個種類從 tests/data/schemas.test.ts 的 PENDING 拿掉。
import type { FieldTable } from '../../src/studio'
import block from './block.json'
import district from './district.json'
import facilityType from './facility_type.json'
import faction from './faction.json'
import item from './item.json'
import quest from './quest.json'
import vehicle from './vehicle.json'

/** JSON 讀進來的型別比 FieldTable 寬（字串不會收窄成字面）：格式由 fieldTableProblems 與一致性測試把關。 */
const table = (raw: unknown): FieldTable => raw as FieldTable

/** 種類 → 欄位表。鍵要和檔名、欄位表的 kind 一樣。 */
export const FIELD_TABLES: Record<string, FieldTable> = {
  block: table(block),
  district: table(district),
  facility_type: table(facilityType),
  faction: table(faction),
  item: table(item),
  quest: table(quest),
  vehicle: table(vehicle),
}
