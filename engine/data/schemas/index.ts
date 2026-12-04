// 欄位表（dev/adr/0024 D3；格式見 engine/schemas/README.md 與 DATA 1.3）：一個內容種類一張，檔名就是種類。
// 只給世界編輯器產生表單與即時提醒；遊戲載入不讀它，validate 照舊是唯一的真相（tests/data/schemas.test.ts 讓兩邊對得上）。
// 新增一張：寫 <kind>.json，在下面 import 並加進 FIELD_TABLES，再把那個種類從 tests/data/schemas.test.ts 的 PENDING 拿掉。
import type { FieldTable } from '../../src/studio'
import ability from './ability.json'
import affinityTemplate from './affinity_template.json'
import area from './area.json'
import attribute from './attribute.json'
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
import lifepathEntry from './lifepath_entry.json'
import mazeTable from './maze_table.json'
import namePool from './name_pool.json'
import netAffix from './net_affix.json'
import netFacility from './net_facility.json'
import netMap from './net_map.json'
import netRegion from './net_region.json'
import netSite from './net_site.json'
import nightResonance from './night_resonance.json'
import nightSkill from './night_skill.json'
import npc from './npc.json'
import npcGen from './npc_gen.json'
import npcLife from './npc_life.json'
import origin from './origin.json'
import path from './path.json'
import perk from './perk.json'
import position from './position.json'
import quest from './quest.json'
import relTag from './rel_tag.json'
import residence from './residence.json'
import rogueAi from './rogue_ai.json'
import site from './site.json'
import skill from './skill.json'
import soloPose from './solo_pose.json'
import specialMap from './special_map.json'
import tendencyTag from './tendency_tag.json'
import transitLine from './transit_line.json'
import transitRule from './transit_rule.json'
import vehicle from './vehicle.json'

/** JSON 讀進來的型別比 FieldTable 寬（字串不會收窄成字面）：格式由 fieldTableProblems 與一致性測試把關。 */
const table = (raw: unknown): FieldTable => raw as FieldTable

/** 種類 → 欄位表。鍵要和檔名、欄位表的 kind 一樣。 */
export const FIELD_TABLES: Record<string, FieldTable> = {
  ability: table(ability),
  affinity_template: table(affinityTemplate),
  area: table(area),
  attribute: table(attribute),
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
  lifepath_entry: table(lifepathEntry),
  maze_table: table(mazeTable),
  name_pool: table(namePool),
  net_affix: table(netAffix),
  net_facility: table(netFacility),
  net_map: table(netMap),
  net_region: table(netRegion),
  net_site: table(netSite),
  night_resonance: table(nightResonance),
  night_skill: table(nightSkill),
  npc: table(npc),
  npc_gen: table(npcGen),
  npc_life: table(npcLife),
  origin: table(origin),
  path: table(path),
  perk: table(perk),
  position: table(position),
  quest: table(quest),
  rel_tag: table(relTag),
  residence: table(residence),
  rogue_ai: table(rogueAi),
  site: table(site),
  skill: table(skill),
  solo_pose: table(soloPose),
  special_map: table(specialMap),
  tendency_tag: table(tendencyTag),
  transit_line: table(transitLine),
  transit_rule: table(transitRule),
  vehicle: table(vehicle),
}
