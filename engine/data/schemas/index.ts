// 欄位表（dev/adr/0024 D3；格式見 engine/schemas/README.md 與 DATA 1.3）：一個內容種類一張，檔名就是種類。
// 只給世界編輯器產生表單與即時提醒；遊戲載入不讀它，validate 照舊是唯一的真相（tests/data/schemas.test.ts 讓兩邊對得上）。
// 新增一張：寫 <kind>.json，在下面 import 並加進 FIELD_TABLES，再把那個種類從 tests/data/schemas.test.ts 的 PENDING 拿掉。
import type { FieldTable } from '../../src/studio'
import ability from './ability.json'
import abilityRule from './ability_rule.json'
import actionKind from './action_kind.json'
import affinityTemplate from './affinity_template.json'
import area from './area.json'
import areaRule from './area_rule.json'
import arenaField from './arena_field.json'
import arenaFoe from './arena_foe.json'
import arenaRule from './arena_rule.json'
import attribute from './attribute.json'
import auctionBidder from './auction_bidder.json'
import auctionHouse from './auction_house.json'
import auctionLot from './auction_lot.json'
import auctionRule from './auction_rule.json'
import audioAsset from './audio_asset.json'
import audioRule from './audio_rule.json'
import awayJob from './away_job.json'
import awayRule from './away_rule.json'
import battleMode from './battle_mode.json'
import battleStatus from './battle_status.json'
import billRule from './bill_rule.json'
import bodyworkRule from './bodywork_rule.json'
import block from './block.json'
import blueprint from './blueprint.json'
import channelRule from './channel_rule.json'
import callExample from './call_example.json'
import cityCard from './city_card.json'
import cityEvent from './city_event.json'
import colonyRule from './colony_rule.json'
import commission from './commission.json'
import commissionLink from './commission_link.json'
import commissionModifier from './commission_modifier.json'
import commissionRule from './commission_rule.json'
import commissionType from './commission_type.json'
import conditionDef from './condition_def.json'
import construct from './construct.json'
import contractRule from './contract_rule.json'
import counter from './counter.json'
import craftRule from './craft_rule.json'
import creationRule from './creation_rule.json'
import curtainNight from './curtain_night.json'
import curtainRule from './curtain_rule.json'
import curtainTable from './curtain_table.json'
import cyberRule from './cyber_rule.json'
import damageType from './damage_type.json'
import deck from './deck.json'
import deckRule from './deck_rule.json'
import deepRule from './deep_rule.json'
import deepSea from './deep_sea.json'
import defeatEvent from './defeat_event.json'
import district from './district.json'
import districtState from './district_state.json'
import districtStateRule from './district_state_rule.json'
import drugRule from './drug_rule.json'
import effectCap from './effect_cap.json'
import encounter from './encounter.json'
import enemy from './enemy.json'
import enemyTrait from './enemy_trait.json'
import event from './event.json'
import eventRule from './event_rule.json'
import eventScope from './event_scope.json'
import evergleamRule from './evergleam_rule.json'
import evergleamZone from './evergleam_zone.json'
import exploreRule from './explore_rule.json'
import facilityType from './facility_type.json'
import faction from './faction.json'
import favorRule from './favor_rule.json'
import feedTemplate from './feed_template.json'
import fixer from './fixer.json'
import fixerRule from './fixer_rule.json'
import footageAngle from './footage_angle.json'
import gearRule from './gear_rule.json'
import guide from './guide.json'
import homeMod from './home_mod.json'
import homeRule from './home_rule.json'
import idolRule from './idol_rule.json'
import item from './item.json'
import lead from './lead.json'
import leadRule from './lead_rule.json'
import series from './series.json'
import job from './job.json'
import laterRule from './later_rule.json'
import lewdRule from './lewd_rule.json'
import lifepathEntry from './lifepath_entry.json'
import liveRule from './live_rule.json'
import loreEntry from './lore_entry.json'
import lureRule from './lure_rule.json'
import malware from './malware.json'
import malwareRule from './malware_rule.json'
import markRule from './mark_rule.json'
import mazeRule from './maze_rule.json'
import mazeTable from './maze_table.json'
import mechFrame from './mech_frame.json'
import mechRule from './mech_rule.json'
import mechWeapon from './mech_weapon.json'
import mediaRule from './media_rule.json'
import medicalRule from './medical_rule.json'
import namePool from './name_pool.json'
import netAffix from './net_affix.json'
import netEnemyRule from './net_enemy_rule.json'
import netFacility from './net_facility.json'
import netMap from './net_map.json'
import netRegion from './net_region.json'
import netSite from './net_site.json'
import netcombatRule from './netcombat_rule.json'
import netrunRule from './netrun_rule.json'
import nightResonance from './night_resonance.json'
import nightRule from './night_rule.json'
import nightSkill from './night_skill.json'
import npc from './npc.json'
import npcGen from './npc_gen.json'
import npcInteractRule from './npc_interact_rule.json'
import npcLife from './npc_life.json'
import npcLifeRule from './npc_life_rule.json'
import npcStreetRule from './npc_street_rule.json'
import npcRule from './npc_rule.json'
import opinionCard from './opinion_card.json'
import opinionRule from './opinion_rule.json'
import origin from './origin.json'
import part from './part.json'
import path from './path.json'
import perk from './perk.json'
import position from './position.json'
import prAction from './pr_action.json'
import prOpponent from './pr_opponent.json'
import quest from './quest.json'
import quickhack from './quickhack.json'
import quirk from './quirk.json'
import reefRule from './reef_rule.json'
import relTag from './rel_tag.json'
import residence from './residence.json'
import restRule from './rest_rule.json'
import rogueAi from './rogue_ai.json'
import rosterRule from './roster_rule.json'
import sceneRule from './scene_rule.json'
import securityRule from './security_rule.json'
import shop from './shop.json'
import shopKind from './shop_kind.json'
import shopType from './shop_type.json'
import show from './show.json'
import sinkRule from './sink_rule.json'
import site from './site.json'
import skill from './skill.json'
import skin from './skin.json'
import socialRule from './social_rule.json'
import soloPose from './solo_pose.json'
import specialMap from './special_map.json'
import staffJob from './staff_job.json'
import storyRule from './story_rule.json'
import streamGoal from './stream_goal.json'
import streamTemplate from './stream_template.json'
import styleTag from './style_tag.json'
import syncRule from './sync_rule.json'
import tendencyTag from './tendency_tag.json'
import topic from './topic.json'
import topicKind from './topic_kind.json'
import tradeRule from './trade_rule.json'
import transitLine from './transit_line.json'
import transitRule from './transit_rule.json'
import tuning from './tuning.json'
import tuningRule from './tuning_rule.json'
import unregPreset from './unreg_preset.json'
import unregRule from './unreg_rule.json'
import vehicle from './vehicle.json'
import vehicleMod from './vehicle_mod.json'
import vehicleRule from './vehicle_rule.json'
import vehicleShop from './vehicle_shop.json'
import weaponClass from './weapon_class.json'
import workRule from './work_rule.json'
import wreckRule from './wreck_rule.json'

/** JSON 讀進來的型別比 FieldTable 寬（字串不會收窄成字面）：格式由 fieldTableProblems 與一致性測試把關。 */
const table = (raw: unknown): FieldTable => raw as FieldTable

/** 種類 → 欄位表。鍵要和檔名、欄位表的 kind 一樣。 */
export const FIELD_TABLES: Record<string, FieldTable> = {
  ability: table(ability),
  ability_rule: table(abilityRule),
  action_kind: table(actionKind),
  affinity_template: table(affinityTemplate),
  area: table(area),
  area_rule: table(areaRule),
  arena_field: table(arenaField),
  arena_foe: table(arenaFoe),
  arena_rule: table(arenaRule),
  attribute: table(attribute),
  auction_bidder: table(auctionBidder),
  auction_house: table(auctionHouse),
  auction_lot: table(auctionLot),
  auction_rule: table(auctionRule),
  audio_asset: table(audioAsset),
  audio_rule: table(audioRule),
  away_job: table(awayJob),
  away_rule: table(awayRule),
  battle_mode: table(battleMode),
  battle_status: table(battleStatus),
  bill_rule: table(billRule),
  bodywork_rule: table(bodyworkRule),
  block: table(block),
  blueprint: table(blueprint),
  channel_rule: table(channelRule),
  call_example: table(callExample),
  city_card: table(cityCard),
  city_event: table(cityEvent),
  colony_rule: table(colonyRule),
  commission: table(commission),
  commission_link: table(commissionLink),
  commission_modifier: table(commissionModifier),
  commission_rule: table(commissionRule),
  commission_type: table(commissionType),
  condition_def: table(conditionDef),
  construct: table(construct),
  contract_rule: table(contractRule),
  counter: table(counter),
  craft_rule: table(craftRule),
  creation_rule: table(creationRule),
  curtain_night: table(curtainNight),
  curtain_rule: table(curtainRule),
  curtain_table: table(curtainTable),
  cyber_rule: table(cyberRule),
  damage_type: table(damageType),
  deck: table(deck),
  deck_rule: table(deckRule),
  deep_rule: table(deepRule),
  deep_sea: table(deepSea),
  defeat_event: table(defeatEvent),
  district: table(district),
  district_state: table(districtState),
  district_state_rule: table(districtStateRule),
  drug_rule: table(drugRule),
  effect_cap: table(effectCap),
  encounter: table(encounter),
  enemy: table(enemy),
  enemy_trait: table(enemyTrait),
  event: table(event),
  event_rule: table(eventRule),
  event_scope: table(eventScope),
  evergleam_rule: table(evergleamRule),
  evergleam_zone: table(evergleamZone),
  explore_rule: table(exploreRule),
  lead: table(lead),
  lead_rule: table(leadRule),
  series: table(series),
  facility_type: table(facilityType),
  faction: table(faction),
  favor_rule: table(favorRule),
  feed_template: table(feedTemplate),
  fixer: table(fixer),
  fixer_rule: table(fixerRule),
  footage_angle: table(footageAngle),
  gear_rule: table(gearRule),
  guide: table(guide),
  home_mod: table(homeMod),
  home_rule: table(homeRule),
  idol_rule: table(idolRule),
  item: table(item),
  job: table(job),
  later_rule: table(laterRule),
  lewd_rule: table(lewdRule),
  lifepath_entry: table(lifepathEntry),
  live_rule: table(liveRule),
  lore_entry: table(loreEntry),
  lure_rule: table(lureRule),
  malware: table(malware),
  malware_rule: table(malwareRule),
  mark_rule: table(markRule),
  maze_rule: table(mazeRule),
  maze_table: table(mazeTable),
  mech_frame: table(mechFrame),
  mech_rule: table(mechRule),
  mech_weapon: table(mechWeapon),
  media_rule: table(mediaRule),
  medical_rule: table(medicalRule),
  name_pool: table(namePool),
  net_affix: table(netAffix),
  net_enemy_rule: table(netEnemyRule),
  net_facility: table(netFacility),
  net_map: table(netMap),
  net_region: table(netRegion),
  net_site: table(netSite),
  netcombat_rule: table(netcombatRule),
  netrun_rule: table(netrunRule),
  night_resonance: table(nightResonance),
  night_rule: table(nightRule),
  night_skill: table(nightSkill),
  npc: table(npc),
  npc_gen: table(npcGen),
  npc_interact_rule: table(npcInteractRule),
  npc_life: table(npcLife),
  npc_life_rule: table(npcLifeRule),
  npc_street_rule: table(npcStreetRule),
  npc_rule: table(npcRule),
  opinion_card: table(opinionCard),
  opinion_rule: table(opinionRule),
  origin: table(origin),
  part: table(part),
  path: table(path),
  perk: table(perk),
  position: table(position),
  pr_action: table(prAction),
  pr_opponent: table(prOpponent),
  quest: table(quest),
  quickhack: table(quickhack),
  quirk: table(quirk),
  reef_rule: table(reefRule),
  rel_tag: table(relTag),
  residence: table(residence),
  rest_rule: table(restRule),
  rogue_ai: table(rogueAi),
  roster_rule: table(rosterRule),
  scene_rule: table(sceneRule),
  security_rule: table(securityRule),
  shop: table(shop),
  shop_kind: table(shopKind),
  shop_type: table(shopType),
  show: table(show),
  sink_rule: table(sinkRule),
  site: table(site),
  skill: table(skill),
  skin: table(skin),
  social_rule: table(socialRule),
  solo_pose: table(soloPose),
  special_map: table(specialMap),
  staff_job: table(staffJob),
  story_rule: table(storyRule),
  stream_goal: table(streamGoal),
  stream_template: table(streamTemplate),
  style_tag: table(styleTag),
  sync_rule: table(syncRule),
  tendency_tag: table(tendencyTag),
  topic: table(topic),
  topic_kind: table(topicKind),
  trade_rule: table(tradeRule),
  transit_line: table(transitLine),
  transit_rule: table(transitRule),
  tuning: table(tuning),
  tuning_rule: table(tuningRule),
  unreg_preset: table(unregPreset),
  unreg_rule: table(unregRule),
  vehicle: table(vehicle),
  vehicle_mod: table(vehicleMod),
  vehicle_rule: table(vehicleRule),
  vehicle_shop: table(vehicleShop),
  weapon_class: table(weaponClass),
  work_rule: table(workRule),
  wreck_rule: table(wreckRule),
}
