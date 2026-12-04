// 欄位表（dev/adr/0024 D3；格式見 engine/schemas/README.md 與 DATA 1.3）：一個內容種類一張，檔名就是種類。
// 只給世界編輯器產生表單與即時提醒；遊戲載入不讀它，validate 照舊是唯一的真相（tests/data/schemas.test.ts 讓兩邊對得上）。
// 新增一張：寫 <kind>.json，在下面 import 並加進 FIELD_TABLES，再把那個種類從 tests/data/schemas.test.ts 的 PENDING 拿掉。
import type { FieldTable } from '../../src/studio'
import area from './area.json'
import auctionBidder from './auction_bidder.json'
import auctionHouse from './auction_house.json'
import auctionLot from './auction_lot.json'
import block from './block.json'
import curtainNight from './curtain_night.json'
import curtainTable from './curtain_table.json'
import deepSea from './deep_sea.json'
import district from './district.json'
import evergleamZone from './evergleam_zone.json'
import facilityType from './facility_type.json'
import faction from './faction.json'
import item from './item.json'
import job from './job.json'
import mazeTable from './maze_table.json'
import netAffix from './net_affix.json'
import netFacility from './net_facility.json'
import netMap from './net_map.json'
import netRegion from './net_region.json'
import netSite from './net_site.json'
import quest from './quest.json'
import residence from './residence.json'
import site from './site.json'
import specialMap from './special_map.json'
import transitLine from './transit_line.json'
import transitRule from './transit_rule.json'
import vehicle from './vehicle.json'

/** JSON 讀進來的型別比 FieldTable 寬（字串不會收窄成字面）：格式由 fieldTableProblems 與一致性測試把關。 */
const table = (raw: unknown): FieldTable => raw as FieldTable

/** 種類 → 欄位表。鍵要和檔名、欄位表的 kind 一樣。 */
export const FIELD_TABLES: Record<string, FieldTable> = {
  area: table(area),
  auction_bidder: table(auctionBidder),
  auction_house: table(auctionHouse),
  auction_lot: table(auctionLot),
  block: table(block),
  curtain_night: table(curtainNight),
  curtain_table: table(curtainTable),
  deep_sea: table(deepSea),
  district: table(district),
  evergleam_zone: table(evergleamZone),
  facility_type: table(facilityType),
  faction: table(faction),
  item: table(item),
  job: table(job),
  maze_table: table(mazeTable),
  net_affix: table(netAffix),
  net_facility: table(netFacility),
  net_map: table(netMap),
  net_region: table(netRegion),
  net_site: table(netSite),
  quest: table(quest),
  residence: table(residence),
  site: table(site),
  special_map: table(specialMap),
  transit_line: table(transitLine),
  transit_rule: table(transitRule),
  vehicle: table(vehicle),
}
