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
import blueprint from './blueprint.json'
import cityCard from './city_card.json'
import commission from './commission.json'
import commissionLink from './commission_link.json'
import commissionModifier from './commission_modifier.json'
import commissionType from './commission_type.json'
import construct from './construct.json'
import counter from './counter.json'
import curtainNight from './curtain_night.json'
import curtainTable from './curtain_table.json'
import deck from './deck.json'
import deepSea from './deep_sea.json'
import defeatEvent from './defeat_event.json'
import district from './district.json'
import encounter from './encounter.json'
import enemy from './enemy.json'
import enemyTrait from './enemy_trait.json'
import event from './event.json'
import eventScope from './event_scope.json'
import evergleamZone from './evergleam_zone.json'
import facilityType from './facility_type.json'
import faction from './faction.json'
import fixer from './fixer.json'
import footageAngle from './footage_angle.json'
import item from './item.json'
import job from './job.json'
import lifepathEntry from './lifepath_entry.json'
import malware from './malware.json'
import mazeTable from './maze_table.json'
import mechFrame from './mech_frame.json'
import mechWeapon from './mech_weapon.json'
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
import opinionCard from './opinion_card.json'
import origin from './origin.json'
import part from './part.json'
import path from './path.json'
import perk from './perk.json'
import position from './position.json'
import prOpponent from './pr_opponent.json'
import quest from './quest.json'
import quickhack from './quickhack.json'
import quirk from './quirk.json'
import relTag from './rel_tag.json'
import residence from './residence.json'
import rogueAi from './rogue_ai.json'
import shop from './shop.json'
import show from './show.json'
import site from './site.json'
import skill from './skill.json'
import skin from './skin.json'
import soloPose from './solo_pose.json'
import specialMap from './special_map.json'
import streamGoal from './stream_goal.json'
import streamTemplate from './stream_template.json'
import tendencyTag from './tendency_tag.json'
import topic from './topic.json'
import transitLine from './transit_line.json'
import transitRule from './transit_rule.json'
import tuning from './tuning.json'
import unregPreset from './unreg_preset.json'
import vehicle from './vehicle.json'
import vehicleMod from './vehicle_mod.json'
import vehicleShop from './vehicle_shop.json'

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
  blueprint: table(blueprint),
  city_card: table(cityCard),
  commission: table(commission),
  commission_link: table(commissionLink),
  commission_modifier: table(commissionModifier),
  commission_type: table(commissionType),
  construct: table(construct),
  counter: table(counter),
  curtain_night: table(curtainNight),
  curtain_table: table(curtainTable),
  deck: table(deck),
  deep_sea: table(deepSea),
  defeat_event: table(defeatEvent),
  district: table(district),
  encounter: table(encounter),
  enemy: table(enemy),
  enemy_trait: table(enemyTrait),
  event: table(event),
  event_scope: table(eventScope),
  evergleam_zone: table(evergleamZone),
  facility_type: table(facilityType),
  faction: table(faction),
  fixer: table(fixer),
  footage_angle: table(footageAngle),
  item: table(item),
  job: table(job),
  lifepath_entry: table(lifepathEntry),
  malware: table(malware),
  maze_table: table(mazeTable),
  mech_frame: table(mechFrame),
  mech_weapon: table(mechWeapon),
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
  opinion_card: table(opinionCard),
  origin: table(origin),
  part: table(part),
  path: table(path),
  perk: table(perk),
  position: table(position),
  pr_opponent: table(prOpponent),
  quest: table(quest),
  quickhack: table(quickhack),
  quirk: table(quirk),
  rel_tag: table(relTag),
  residence: table(residence),
  rogue_ai: table(rogueAi),
  shop: table(shop),
  show: table(show),
  site: table(site),
  skill: table(skill),
  skin: table(skin),
  solo_pose: table(soloPose),
  special_map: table(specialMap),
  stream_goal: table(streamGoal),
  stream_template: table(streamTemplate),
  tendency_tag: table(tendencyTag),
  topic: table(topic),
  transit_line: table(transitLine),
  transit_rule: table(transitRule),
  tuning: table(tuning),
  unreg_preset: table(unregPreset),
  vehicle: table(vehicle),
  vehicle_mod: table(vehicleMod),
  vehicle_shop: table(vehicleShop),
}
