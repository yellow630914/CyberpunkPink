// M0 的規則數值包（工單 dev/work/M0-data.md）。JSON 不能寫註解，所以每一種資料的出處寫在 SOURCES。
// 內容類（world/ 的勢力、NPC、敵人、遭遇、戰敗事件、地圖；rules/ 的技能、路數、道具）是暫定示意資料（docs/plan/PLAN.md 第 1 節）：
// 只給測試與冒煙用，不在這裡修文字；潤色之後經世界編輯器的匯入路徑整批換掉。不要再往這裡加新的內容。
import type { ContentEntry, ContentPack, WorldPack } from '../src'
import attributes from './rules/attributes.json'
import skills from './rules/skills.json'
import perks from './rules/perks.json'
import origins from './rules/origins.json'
import creation from './rules/creation.json'
import effectCaps from './rules/effect_caps.json'
import actions from './rules/actions.json'
import battleModes from './rules/battle_modes.json'
import damageTypes from './rules/damage_types.json'
import battleStatuses from './rules/battle_statuses.json'
import weaponClasses from './rules/weapon_classes.json'
import items from './rules/items.json'
import paths from './rules/paths.json'
import abilities from './rules/abilities.json'
import eventRules from './rules/event_rules.json'
import eventScopes from './rules/event_scopes.json'
import securityRules from './rules/security_rules.json'
import commissionRules from './rules/commission_rules.json'
import exploreRules from './rules/explore_rules.json'
import leadRules from './rules/lead_rules.json'
import fixerRules from './rules/fixer_rules.json'
import tradeRules from './rules/trade_rules.json'
import shopTypes from './rules/shop_types.json'
import billRules from './rules/bill_rules.json'
import restRules from './rules/rest_rules.json'
import workRules from './rules/work_rules.json'
import sceneRules from './rules/scene_rules.json'
import lewdRules from './rules/lewd_rules.json'
import npcInteractRules from './rules/npc_interact_rules.json'
import rosterRules from './rules/roster_rules.json'
import favorRules from './rules/favor_rules.json'
import npcRules from './rules/npc_rules.json'
import npcLifeRules from './rules/npc_life_rules.json'
import npcStreetRules from './rules/npc_street_rules.json'
import transitRules from './rules/transit_rules.json'
import abilityRules from './rules/ability_rules.json'
import facilityTypes from './rules/facility_types.json'
import scanLevels from './rules/scan_levels.json'
import syncRules from './rules/sync_rules.json'
import deckRules from './rules/deck_rules.json'
import netcombatRules from './rules/netcombat_rules.json'
import netrunRules from './rules/netrun_rules.json'
import netRegions from './rules/net_regions.json'
import netFacilities from './rules/net_facilities.json'
import netEnemyRules from './rules/net_enemy_rules.json'
import mazeRules from './rules/maze_rules.json'
import mazeTables from './rules/maze_tables.json'
import cyberRules from './rules/cyber_rules.json'
import craftRules from './rules/craft_rules.json'
import medicalRules from './rules/medical_rules.json'
import drugRules from './rules/drug_rules.json'
import sinkRules from './rules/sink_rules.json'
import lureRules from './rules/lure_rules.json'
import malwareRules from './rules/malware_rules.json'
import tuningRules from './rules/tuning_rules.json'
import contractRules from './rules/contract_rules.json'
import nightRules from './rules/night_rules.json'
import arenaRules from './rules/arena_rules.json'
import curtainRules from './rules/curtain_rules.json'
import gearRules from './rules/gear_rules.json'
import unregRules from './rules/unreg_rules.json'
import auctionRules from './rules/auction_rules.json'
import mediaRules from './rules/media_rules.json'
import footageAngles from './rules/footage_angles.json'
import channelRules from './rules/channel_rules.json'
import shows from './rules/shows.json'
import liveRules from './rules/live_rules.json'
import streamTemplates from './rules/stream_templates.json'
import socialRules from './rules/social_rules.json'
import opinionRules from './rules/opinion_rules.json'
import topicKinds from './rules/topic_kinds.json'
import prActions from './rules/pr_actions.json'
import opinionCards from './rules/opinion_cards.json'
import cityCards from './rules/city_cards.json'
import idolRules from './rules/idol_rules.json'
import awayRules from './rules/away_rules.json'
import awayJobs from './rules/away_jobs.json'
import homeRules from './rules/home_rules.json'
import homeMods from './rules/home_mods.json'
import staffJobs from './rules/staff_jobs.json'
import shopKinds from './rules/shop_kinds.json'
import constructs from './rules/constructs.json'
import mechRules from './rules/mech_rules.json'
import storyRules from './rules/story_rules.json'
import counters from './rules/counters.json'
import laterRules from './rules/later_rules.json'
import relTags from './rules/rel_tags.json'
import reefRules from './rules/reef_rules.json'
import wreckRules from './rules/wreck_rules.json'
import deepRules from './rules/deep_rules.json'
import colonyRules from './rules/colony_rules.json'
import evergleamRules from './rules/evergleam_rules.json'
import evergleamZones from './rules/evergleam_zones.json'
import markRules from './rules/mark_rules.json'
import areaRules from './rules/area_rules.json'
import districtStates from './rules/district_states.json'
import districtStateRules from './rules/district_state_rules.json'
import maps from './world/maps.json'
import factions from './world/factions.json'
import npcs from './world/npcs.json'
import enemies from './world/enemies.json'
import encounters from './world/encounters.json'
import defeatEvents from './world/defeat_events.json'
import npcLife from './world/npc_life.json'
import events from './world/events.json'
import netSites from './world/net_sites.json'
import deepSeas from './world/deep_sea.json'
import areas from './world/areas.json'
import arenaFoes from './world/arena_foes.json'
import vehicleRules from './rules/vehicle_rules.json'
import vehicles from './world/vehicles.json'
import vehicleMods from './world/vehicle_mods.json'
import vehicleShops from './world/vehicle_shops.json'
import loreEntries from './world/lore_entries.json'
import mechFrames from './world/mech_frames.json'
import bodyworkRules from './rules/bodywork.json'
import bodyworkEvents from './world/bodywork_events.json'
import audioAssets from './rules/audio_assets.json'
import audioRules from './rules/audio_rules.json'
import conditionDefs from './rules/condition_defs.json'
import styleTags from './rules/style_tags.json'

/** 還沒有任何功能收的規則表（沒有內容種類，接進 CORE_PACK 會載入失敗）：只放檔案，等有功能認得再接。 */
export const UNWIRED: Record<string, unknown[]> = { scan_level: scanLevels }

/**
 * 垃圾滑道的區域條目（M6 收尾修正批，裁決 16；出處與暫定見 SOURCES_M6_FIX['area/ar_chute']）。
 * **不在 CORE_PACK 裡**：sites 的載入檢查要求區域的 district、entrance.block、entrance.facility 查得到，而 engine/data 沒有任何街區（district、block 是介面示意包與測試自帶的），
 * 放進 CORE_PACK 整包載不進去（「district hive 查不到」）。要用的世界（有街區的）把這一包一起載入；之後街區進了 engine/data 就併進 CORE_PACK。
 */
export const AREA_PACK: ContentPack = { id: 'm6_fix_areas', content: { area: areas } }

const CORE_CONTENT: Record<string, ContentEntry[]> = {
  attribute: attributes, skill: skills, perk: perks, faction: factions, npc: npcs, origin: origins, creation_rule: creation, effect_cap: effectCaps, action_kind: actions,
  battle_mode: battleModes, damage_type: damageTypes, battle_status: battleStatuses, weapon_class: weaponClasses, item: items, special_map: maps,
  enemy: enemies, encounter: encounters, defeat_event: defeatEvents,
  // M6 的內容（dev/work/M6-data-rules.md 總指揮補充）：渡口的潛網點、事件、深海八個海域、NPC 自己的日子（nl_poached）。
  // 深海與日子原本另放在 M6_PACK（測試世界載不起來）；M6-data-seams 讓 deep 的規則表問題指得到是哪一筆、testkit 的 worldFor 認「種類/id.欄位：」之後併回來
  net_site: netSites, event: [...events, ...bodyworkEvents], deep_sea: deepSeas, npc_life: npcLife,
  path: paths, ability: abilities,
  // M2 的規則表（dev/work/M2-data-rules.md）：只有數字與種類表，不含內容；每一張的數字等於那個功能匯出的 DEFAULT_…
  event_rule: eventRules, event_scope: eventScopes, security_rule: securityRules, commission_rule: commissionRules, fixer_rule: fixerRules,
  trade_rule: tradeRules, shop_type: shopTypes, bill_rule: billRules, rest_rule: restRules, work_rule: workRules, scene_rule: sceneRules,
  lewd_rule: lewdRules, npc_interact_rule: npcInteractRules, roster_rule: rosterRules, favor_rule: favorRules, npc_rule: npcRules,
  npc_life_rule: npcLifeRules, npc_street_rule: npcStreetRules, transit_rule: transitRules, ability_rule: abilityRules, facility_type: facilityTypes,
  // M3 的規則表（dev/work/M3-data-rules.md）：只有數字與種類表；每一張的數字等於那個功能匯出的 DEFAULT_…，全部標暫定（見 PROVISIONAL_M3）
  sync_rule: syncRules, deck_rule: deckRules, netcombat_rule: netcombatRules, netrun_rule: netrunRules, net_region: netRegions, net_facility: netFacilities,
  net_enemy_rule: netEnemyRules, maze_rule: mazeRules, maze_table: mazeTables,
  // M4 的規則表（dev/work/M4-data-rules.md）：只有數字與種類表，不含內容；每一張的數字等於那個功能匯出的 DEFAULT_…，暫定的格子見 PROVISIONAL_M4
  cyber_rule: cyberRules, craft_rule: craftRules, medical_rule: medicalRules, drug_rule: drugRules, sink_rule: sinkRules, lure_rule: lureRules,
  malware_rule: malwareRules, tuning_rule: tuningRules, contract_rule: contractRules, night_rule: nightRules, arena_rule: arenaRules,
  // M7：擂台的常客（dev/work/M7-arena-foes.md；名單暫定）
  arena_foe: arenaFoes,
  curtain_rule: curtainRules, gear_rule: gearRules, unreg_rule: unregRules, auction_rule: auctionRules,
  // M5 的規則表（dev/work/M5-data-rules.md）：只有數字與種類表，不含內容（議題、公關對手、直播目標、住處、家具、具名的牌、店面的事件都不在）；每一張的數字等於那個功能匯出的 DEFAULT_…，暫定的格子見 PROVISIONAL_M5
  media_rule: mediaRules, footage_angle: footageAngles, channel_rule: channelRules, show: shows, live_rule: liveRules, stream_template: streamTemplates, social_rule: socialRules,
  opinion_rule: opinionRules, topic_kind: topicKinds, pr_action: prActions, opinion_card: opinionCards, city_card: cityCards, idol_rule: idolRules,
  away_rule: awayRules, away_job: awayJobs, home_rule: homeRules, home_mod: homeMods, staff_job: staffJobs, shop_kind: shopKinds,
  // M6 的規則表（dev/work/M6-data-rules.md）：只有數字與種類表；每一張的數字等於那個功能匯出的 DEFAULT_…，出處見 SOURCES_M6
  mech_rule: mechRules, story_rule: storyRules, counter: counters, later_rule: laterRules, rel_tag: relTags, wreck_rule: wreckRules,
  reef_rule: reefRules, deep_rule: deepRules, construct: constructs, colony_rule: colonyRules, evergleam_rule: evergleamRules, evergleam_zone: evergleamZones, mark_rule: markRules, area_rule: areaRules,
  // M7 區域狀態（dev/work/M7-district-data.md）
  district_state: districtStates, district_state_rule: districtStateRules,
  // M7 載具、世界書、崑崙骨架（dev/work/M7-data-rules.md）；出處與暫定見 SOURCES_M7_RULES、PROVISIONAL_M7_RULES
  vehicle: vehicles, vehicle_mod: vehicleMods, vehicle_shop: vehicleShops, vehicle_rule: vehicleRules, lore_entry: loreEntries, mech_frame: mechFrames,
  // M7 身體療程與生殖器手術（dev/work/M7-ts-data.md）：規則表 bodywork_rule；事件併在 event 裡（bodywork_events.json）；出處與暫定見 SOURCES_M7_TS、PROVISIONAL_M7_TS
  bodywork_rule: bodyworkRules,
  // M7 聲音（dev/work/M7-audio-data.md）：介面音與音效全部是合成音，音樂與環境音不寫（Q41）
  audio_asset: audioAssets, audio_rule: audioRules,
  // M7 暫時狀態（dev/work/M7-engine-B.md；EVENTS 2.4.1 節的 66 個名字加 habit）：出處與近似見 SOURCES_M7_CONDITION 與每一列的 approx
  condition_def: conditionDefs,
  // M7-small-7 風格表（dev/work/M7-small-7.md、dev/adr/0063）：LEWD_SYSTEM 第 2 節的 23 個風格；出處見 SOURCES_M7_STYLE
  style_tag: styleTags,
  // 0ew-4：守衛的視線（DATA 9.5 節；數字等於核心的 GUARD_SIGHT；規則表由 features/explore 登記種類）
  explore_rule: exploreRules,
  // 0cs-2：線索池的規則（dev/work/0cs-2-leads.md 2A；features/leads 登記種類；出處見 SOURCES_0CS）
  lead_rule: leadRules,
}

/**
 * 基本世界（role base）收的種類：不可蓋的種類（isOverridable 為否；含 maze_table、construct 兩張不可蓋的表），加上可蓋、但帶的是世界清單內容的三種
 * （npc、deep_sea、npc_life；DATA 1.2「可蓋不等於規則表」）。arena_foe（擂台的常客，不可蓋）屬於前者。其餘（可蓋的規則表）在規則包。
 * **例外（IMP-6-rules-kinds；import-plan D10，使用者 2026-12-05 裁決 (a)）：不可蓋的 attribute、skill 屬於規則（import-plan D9），放規則包（RULES_PACK_FIXED），不在這裡。**
 * 規則表（action_kind 等）引用 skill，所以規則包要自給自足；它們仍是不可蓋的種類（種類定義的 overridable 為否，和放哪一包無關），玩家的包與基本世界照樣不能蓋。
 * 出處：M7-data-packs 的檔頭（engine/tests/data/M7-data-packs.test.ts）；dev/adr/0024 D2；DATA 15.1（Q9 暫定）。一個種類只在一個包，每一種的筆與原 CORE_PACK 一模一樣。
 */
const BASE_KINDS: ReadonlySet<string> = new Set([
  'perk', 'faction', 'origin', 'item', 'special_map', 'enemy', 'encounter', 'defeat_event', 'net_site', 'event', 'path', 'ability',
  'maze_table', 'construct', 'npc', 'deep_sea', 'npc_life', 'arena_foe',
  'vehicle', 'vehicle_mod', 'vehicle_shop', 'lore_entry', 'mech_frame', 'lead', 'series',
])
/** 不可蓋、但屬於規則、放規則包的種類（D10）：規則表引用它們，規則包單獨載入才不會有斷掉的引用。 */
export const RULES_PACK_FIXED: readonly string[] = ['attribute', 'skill']
const pick = (base: boolean): Record<string, ContentEntry[]> => Object.fromEntries(Object.entries(CORE_CONTENT).filter(([kind]) => BASE_KINDS.has(kind) === base))

/** 規則包：可蓋的規則表（數字與種類表），加上不可蓋的規則種類 attribute、skill（RULES_PACK_FIXED；D10）。 */
export const RULES_PACK: WorldPack = { format: 'cpp-worldpack', id: 'rules', name: '規則包', version: 1, role: 'rules', content: pick(false) }
/** 基本世界：不可蓋的內容類（attribute、skill 除外，它們在規則包），加上帶世界清單內容的 npc、deep_sea、npc_life。暫定示意資料（見檔頭）。 */
export const BASE_PACK: WorldPack = { format: 'cpp-worldpack', id: 'base', name: '基本世界', version: 1, role: 'base', content: pick(true) }

/** 兩包合併的別名（id 照舊 core；玩家的包寫 needs.packs: ['base'] 或 ['rules'] 時疊它也算有，core/content/pack.ts 的 PACK_ALIASES）。舊的測試與測試套件照舊用它。 */
export const CORE_PACK: ContentPack = { id: 'core', content: CORE_CONTENT }

/** 每一種資料的出處（文件與節） */
export const SOURCES: Record<string, string> = {
  attribute: 'CORE_RULES 第 1 節；DATA 第 1 節（id）',
  skill: 'CORE_RULES 第 2 節；英文 id 照 DATA 1.1 節',
  perk: 'CHARACTER 第 4、5.2、5.3、6 節（smooth_talker 在第 6 節）；其餘 provisional 的借自 ui/src/data/creation.ts 的 TRAITS 與 ORIGINS[].trait（dev/adr/0004 第 5 項）',
  origin: 'CHARACTER 第 2 節；勢力與 NPC 用 DATA 1.1 節 id 表的 id（好感的勢力引用 faction、名冊引用 npc）',
  faction: 'DATA 1.1 節的勢力表（id 照 FACTIONS 第 1 節；全名、短名、類）',
  npc: 'DATA 1.1 節的具名 NPC 表與流竄 AI 表（只有 id 與名字；流竄 AI 標 rogue_ai 與原本的產品名）。完整的 NPC 格式（DATA 第 8 節）在 M2 補',
  creation_rule: 'CHARACTER 第 5.1、5.3、5.4、5.6 節',
  effect_cap: 'EVENTS 第 2.4 節 cred、cash 那一列',
  action_kind: 'AI_TASKS 3.1 節的行動種類表（殺價、打工、日常直播等那三個系統搬進來再加）',
  battle_mode: 'COMBAT_SYSTEM 第 1.2、2.1、2.5、3、4、5、6、7 節；ENEMIES 1.5 節（位階的傷害倍率）；現實與內海兩筆（內海 net 照 CYBERSPACE 6.1 節的對照表與核心的預設，逐欄相同，M3-data-rules）。aiMaxSteps、decayBase、pierceOverflow 的出處見 dev/adr/0013',
  damage_type: 'COMBAT_SYSTEM 第 5 節「傷害類型」的表',
  battle_status: 'COMBAT_SYSTEM 第 5 節（壓制）、第 6 節（重創輕的一級）、第 5 節傷害類型（燃燒、失效）、第 7 節（失去回合）、標記的 +2 見 COMBAT_SYSTEM 9.1 節（偵察型）與 ITEMS 5.2 節（紙鶴），期限（到標記者的下一回合開始前）取工單；EVENTS 2.4.1 節（被壓住）；M1b-data-rules（dev/work/M1b-data-rules.md）：SKILL_TREES 改造師「拆解」「超頻」兩列（off_*、boost_*）、ITEMS 5.1 節電磁彈與 5.2 節閃光彈、一次性偵察機紙鶴（ap_minus_1、see_dark）、COMBAT_SYSTEM 2.5 節黑暗（see_dark）、dev/adr/0015 第二、三節（untargeted 與修正種類）；M3-data-rules：CYBERSPACE 6.2 節（閃斷）、6.5 節（干擾三類停用 jam_*）、SKILL_TREES 名媛／掮客／主播／偶像（focused 被集火、pacified 安撫、drowsy 誘惑）；M7-skill-netrunner-meat：held_still（定住，SKILL_TREES 潛網者「傀儡」現實欄「也可以改成定住他：到他的下一回合結束，他不能換位」）',
  weapon_class: 'COMBAT_SYSTEM 第 5 節的武器表；範圍寫法（神經武器骰數、彈匣、重武器）取驗收測試的值',
  item: 'ITEMS 5.2 節的消耗品表與日用品表（束帶、鎖橋器、急救凝膠、冷卻劑、止血針、醒腦針、煙霧彈 I～II）；size 0 照 EQUIPMENT 6.1 節',
  enemy: 'ENEMY_ROSTER 第一到第五部分（現實的制式兵種）；ENEMIES 1.5、1.6 節',
  encounter: 'dev/work/M1-data-enemies.md（基準，M2 換成委託模板與二十九種戰敗事件）',
  defeat_event: 'dev/work/M1-data-enemies.md（基準，M2 換成委託模板與二十九種戰敗事件）',
  path: 'SKILL_TREES 槍手、掮客；SKILLS 1.3、1.9、1.10 節；M7-skill-net-data：共鳴槍手 3、4、掮客 2（tags_any）、4（輿論 opinion.mods）照 SKILL_TREES 與 dev/work/skill-gaps.md、engine/tests/fixtures/skills/gunner.ts、broker.ts，其餘待引擎補接口的保留 pending',
  ability: 'SKILL_TREES 槍手、掮客；SKILLS 1.3、1.9、1.10 節；M7-skill-net-data（dev/work/M7-skill-net-data.md）：槍手、掮客的內海欄（SKILL_TREES 各技能的「內海」欄）與掮客的輿論欄（「輿論」欄）照 engine/tests/fixtures/skills/gunner.ts、broker.ts 搬入（M3-skill-net-a/b、M5-skill-opinion-b 逐筆翻好的），擋、代理、全城欠我三筆內海欄照 dev/work/skill-gaps.md 最後一節（使用者 2026-12-05 裁決）；M7-skill-netrunner-meat（dev/work/M7-skill-netrunner-meat.md）：潛網者 24 筆的現實欄（meat 與 use.meat）照 SKILL_TREES「潛網者：主控」各技能的「現實（中）」欄與消耗欄、NETRUNNING 第 2 節（快駭的類別），翻自 engine/tests/features/M1b-hack.test.ts 的潛網者樹現實欄（舊版逐筆對過現在的原文）；缺的部分見測試 M7-skill-netrunner-meat 的 APPROX',
  special_map: 'DATA 9.3 節（小辦公室樣本）、COMMISSION_MAPS 第 1、2 節（小辦公室）與第 8 節、1.6 節樣本（俱樂部）；C 的 cells 照第 2、8 節的控制區表補',
  // ---- M2 的規則表（dev/work/M2-data-rules.md）----
  event_rule: 'EVENTS 3.4 節（每回合一件擋住的加兩則通知；城裡每天 8 件）、3.5 節（最近 6 件、×0.35）、第 7 節（設定的樣子）',
  event_scope: 'EVENTS 3.3 節的表（機率、冷卻、不重複、每天上限）、3.4 節（優先序、延後 6 小時）、第 7 節的樣本（street、transit、contract、mascot 的欄位）；3.3 節的十種範圍加 transit（4.10 節）。登入與登出的觸發點名字、壓力條 15%、「每個階段最多一件」、契約與成人事件與流竄 AI 的機率設計書沒有單一數字，沒寫（見回報）',
  security_rule: 'FACTIONS 5.1 節（好感五段）、6.1 節（敵對值六段）、6.3 節（每週 −5、沒有新的 −10、收買每點 50、一次最多 −20）；found_banned、found_permit、caught_hostility 設計書沒寫數字（暫定）；dev/adr/0016 G17（fake_dc_*：暫定）',
  scan_level: 'EQUIPMENT 6.3 節「掃描的強度」表（0～3 四級）。沒有功能收這一種（掃描強度是 scan 活動的輸入，說明文字寫在 security 的程式裡），所以只放在 UNWIRED，不接進 CORE_PACK',
  commission_rule: 'COMMISSIONS 2.3 節（小 20、中 35、大 60 點）、6.2 節（每階段 2 小時）、6.4 節（DC 10 ＋ 等級 × 2、失敗壓力 +10、強 +4／中 +2／弱 0、撤一個階段）、第 8 節與 FACTIONS 6.2 節（路線的敵對值 +5～15）；ENEMIES 第 13 節（遭遇組合：一般 4 點＝四個雜兵、首領戰 8 點＝一個首領加三個雜兵；I 級沒有首領：兩個精英加兩個雜兵）、COMMISSION_TEMPLATES（報酬範圍＝基準 × 小 0.6 到大 1.8）；dev/adr/0016 G2、G9、G16（暫定）。生成的三個欄位（reward_range、scales_by_tier、encounters）和 commission 的欄位在同一筆。M3 加內海的八個欄位（net_alert、net_alert_at、net_hostility_step、net_hostility_max、net_located_hostility、net_watchers、net_watcher_hostility、rating_trace_peak）：COMMISSIONS 與 CYBERSPACE 6.8 節、NETRUNNING 第 5 節、FACTIONS 6.1 節；數字取 DEFAULT_NET_RULES（暫定，見 PROVISIONAL_M3）',
  fixer_rule: 'FIXER 第 2 節（付法：全額、85%、70%；踩點一個時段 4 小時、第 4 次起 +1）、LIFE 1.1 節（匯進帳戶敵對值 +2）、COMMISSIONS 6.5 節（借人出場費 ×1.5）、NPC_SYSTEM 10.5 節（分紅）；dev/adr/0016 G16、G18（暫定）。M3 加三個內海欄位（trace_start、net_layers、net_branch_skills）：NETRUNNING 第 5 節（起始值 15／30）、COMMISSIONS 內海階段的層、dev/adr/0018 N16；取 DEFAULT_FIXER_NET_RULES（暫定）',
  trade_rule: 'TRADE 3.2 節（收購 40%、區倍率 ×0.25、遞減 3%／50%／5 件）、4.1 節（十三個貿易類別）、4.2 節（行情夾 0.5～2.5）、4.3 節（貨物 90%）、第 5 節（殺價 DC 13、親密度 ÷25、結果表）、第 9 節（好感折扣、親密度 0.2%、敵對值加價、上限 30%）、第 2 節最後一條（上架件數）',
  shop_type: 'TRADE 第 2 節的表（只寫了每一格都有寫的四種：市場攤販、原廠直營、骨場、冷庫；其餘見回報）；店家倍率與店的脾氣照 3.2 節、第 5 節。賣與收的物品類別是照詞義對到 item 的類別（暫定）',
  bill_rule: 'DOWNTIME 5.1 節（利息第 5 項：胭脂堂收現金、伊甸園扣帳戶；新項目第 7 項）、5.2 節（第 3 週併成債、伊甸園敵對值 +10）；EVENTS 2.4 節（寬限 7 天、一半）；週利率 5% 設計書沒寫（暫定）',
  rest_rule: 'DOWNTIME 2.1 節（回 2 ＋ 體格、最少 1、前兩次）、2.2 節（16 小時、一半）、2.3 節（露宿 10%、自己的據點一級 55%、二三級 60%）、7.2 節（押金、鎖）、5.1 節（房租第 1 項）',
  work_rule: 'DOWNTIME 4.1、4.2 節（2、4、6、8 小時；升階看累計時數 30、72，在每份工作的 stages[].need.hours）、4.2 節（成功程度 1.5、1、0.5、0；大失敗 −3）；階段的倍率 1、1.5、2.5 是每份工作的 stages[].mult（4.1a 節），不在這張規則表',
  scene_rule: 'LEWD_SYSTEM 3.5 節（主動權、行動表、契合、評價表、體悟）；數字沒寫死的照 dev/adr/0016 G6、G11（暫定）；time（場景花的時間：每回合 5 分鐘、最少 15 分鐘）是使用者 2026-12-11 定的（LEWD_SYSTEM 3.4 節）',
  lewd_rule: 'CORE_RULES 4.2 節（耐受每 40 點）、LEWD_SYSTEM 第 1 節（慾求 60）；dev/adr/0016 G10、G14（暫定）；band_size、gear_cap、over_scale、axis_* 取自 ElondiaRPG 的做法與 M2-lewd 工單（暫定）',
  npc_interact_rule: 'NPC_SYSTEM 6.1 節（選單）、6.2 節（基準 DC 與修正）、6.3 節（送禮與偷竊）、6.4 節（讀橋：防護階街坊 0、行者 1、職員 2、帶旗標 manager 或 guard 的企業主管與保全 3）；設計書沒寫的數字（財富倍率中間的值、偷到的錢、大成功的親密度）暫定',
  roster_rule: 'NPC_SYSTEM 10.0（隊伍 4、同行 2）、10.2 節（招募 DC 16）、10.3 節（信任旗標 trust：親密度 20＋一起做完委託，13 位夥伴的旗標照 QUESTS「夥伴線」；0iq-B）、10.4 節（忠誠）、10.5 節（出場費）、10.7 節（起始忠誠）；FIXER 第 6 節（名冊容量）',
  favor_rule: 'TRADE 4.4 節（小 300、中 1,500）、FIXER 第 8 節（拒絕被討：信譽大跌，數字沒寫：暫定 −3）；答應還人情的時間：使用者 2026-12-24',
  npc_rule: 'NPC_SYSTEM 第 3、4 節（名單與生成）；數字沒寫的暫定',
  npc_life_rule: 'NPC_SYSTEM 3.2 節（每 3 天 25%）、第 8、9 節（共同記憶、NPC 自己的日子）；數字沒寫的暫定',
  npc_street_rule: 'NPC_SYSTEM 5.2 節（走路時人不動、走動）、5.3 節（活動小字）；dev/adr/0023；dev/work/M7-npc-gaps.md（路人的樣式、字句、時段人數、走動的數字全是暫定示意）',
  transit_rule: 'DISTRICTS 1.2.1 節（浮空計程車起跳 25、每公里 4、10 分鐘；暫定值）',
  ability_rule: 'dev/adr/0016 G1（換配置半小時：暫定）；SKILLS 1.7 節；CORE_RULES 7.1 節（留家三成）；使用者定案 2026-11-23（M2-plan）',
  facility_type: 'SITES 第 16 節的設施總表（功能的說法對到 DATA 第 12 節的 functions）、DOWNTIME 2.3 節（睡處 sleep：潛艙店 20%、旅館 25%、診所病床 60%）；營業時段、districts、shop、jobs、train 沒有轉寫（見回報）',
  // ---- M3 的規則表（dev/work/M3-data-rules.md）；數字照設計書與各功能內建的預設，全部暫定（dev/adr/0018 第十四節 N1～N35） ----
  sync_rule: 'CORE_RULES 第 5 節、CYBERSPACE 6.4 節（四檔：−2／×0.5、0／×1、+2／×1.5、+4／×2.5；深檔要同步 3 級與敏感度 40、全檔 5 級與 70，數字取核心預設）；沉溺 60 以上上限 +1 級（CORE_RULES 4.3 節）',
  deck_rule: 'ITEMS 11.1 節（構裝等級的加值：II +1 命中、III 再多 1 顆骰、IV +2 與多 2 顆）、5.2 節（腳本最多「甲板等級 ＋1」支）、NETRUNNING 第 1 節（RAM 回復 2）；換裝 1 分鐘、V 級照 IV 暫定；cap_construct_grade 照使用者 2026-11-24 定案（照甲板）',
  netcombat_rule: 'CYBERSPACE 6.3 節（回填 +2 RAM）、6.5 節（干擾打牆 ×2）、6.6 節（管理行動七種）、6.8 節（戰鬥每回合追蹤度 +3、管理行動 +1、失敗 +5、白蕾絲 +5、門檻 30／60／90、定位後 3 回合）、6.7 節（倒下後 60 分鐘不能再潛入）、6.5 節（重創的構裝付錢修：構裝價的 10%，M3 白箱修正批）；各行動的行動點、換檔次數、換檔分界 0.6、管理行動的 RAM 與數字取功能預設（暫定）',
  netrun_rule: 'CYBERSPACE 8.1 節（探索回合感載消退 2、巡邏每 3 個節點走一步、下載 2～4 回合）、8.3 節（追蹤度在子網：警報 +10、下載每回合 +2、管理行動 +1／失敗 +5、30 起閘門 DC +2、巡邏 +1；七天內再進去一半起算、被定位多一個雜兵、後門一半機率清掉）、ENEMIES 第 13 節（遭遇 4／6／8 點）、BALANCE 2.1 節（等級倍率 1、1.22、1.49、1.82、2.22）；其餘取功能預設（暫定）',
  net_region: 'CYBERSPACE 8.1 節（每一層的密度表、DC 照等級、壓力條表）、8.2 節（迷宮館 9×7、18～24、機關 1）、8.3 節（一般子網 11×9、30～40、遭遇 2～3）、8.5 節（沉船帶）、8.6 節（深海）。subnet 與 maze 兩筆等於功能的預設；wreck 與 deep 只照密度表與壓力條寫（程式現在還沒有人讀，sight、cover 沒寫）',
  net_facility: 'CYBERSPACE 8.3 節「設施類型」d6 表的層與隔離區（機房 III 級以上）。每層控制節點的個數設計書只寫了種類沒寫數量，沒有寫 controls；控制節點的種類與檔案庫的偏向是內容，不在這裡。id 的數字前綴是 d6 的點數（自己去挖擲設施類型時照 id 排序取）',
  net_enemy_rule: 'ENEMIES 第 9 節（憑證）；憑證是哪一件物品是內容，這裡只放空的 default，等內容匯入再補 credential_item',
  maze_rule: 'CYBERSPACE 8.2 節（報名三組與押金獎金、三層與標準回合數 12／15／10、評價 S1.5／A1.2／B1／C0.7、機關失敗感載 +8、寶箱怪一成、籌碼 C$10、休息點感載 −10、最多四人）；評價的回合比例與倒下人數、解機關的辦法與守閘門的組合取功能預設（暫定）',
  maze_table: 'CYBERSPACE 8.2 節「寶箱」與「獎品表」d6：只寫得出籌碼與「再擲獎品表」的列（籌碼 3～8、10～15、30 枚）；要物品、構裝、SKIN 的列是內容，沒寫，所以權重只是示意（暫定）',
  arena_foe: 'LEWD_SYSTEM 第 6 節（感官擂台）；M7-engine-followups-2 第 2 項（今天的對手）；M7-arena-foes 工單。名單與名字、介紹是暫定；每一筆的 tags 照對手的性別掛（對手沒有性別欄，照敵人 desc 的「他」「她」判斷；擂台本身不掛題材標籤，使用者 2026-12-04）',
}

/** 每一種資料裡「設計書沒有寫死、暫定」的欄位（dev/adr/0016 第八節與各功能的註解）。 */
export const PROVISIONAL: Record<string, string[]> = {
  security_rule: ['found_banned', 'found_permit', 'caught_hostility', 'fake_dc_base', 'fake_dc_per_strength', 'fake_recorded_bonus'],
  commission_rule: ['stage_minutes', 'stealth_fail_alert', 'check_fail_alert', 'reinforce_count', 'hard_alert', 'hard_grade_up', 'aux_injured_days', 'aux_skills', 'rating_links', 'rating_alert', 'rating_peak', 'scales_by_tier'],
  fixer_rule: ['haggle_dc_base', 'haggle_success', 'haggle_critical', 'rating_bonus', 'rep_same', 'rep_higher', 'rep_lower', 'rep_top', 'rep_failed', 'rep_abandon', 'rep_abandon_early', 'bond_dc_base', 'bond_affinity_step', 'bond_loyalty', 'trip_affinity', 'trip_loyalty'],
  trade_rule: ['dirty_hostility', 'list_size'],
  bill_rule: ['debt_rate'],
  scene_rule: ['bands', 'skip', 'skip_goal', 'goal_done_at', 'goal_stall_per_round', 'goal_please_per_climax', 'goal_footage_per_climax', 'partner_weights'],
  lewd_rule: ['craving_divisor', 'fame_step', 'fame_penalty', 'default_bridge', 'band_size', 'gear_cap', 'over_scale', 'axis_max', 'axis_threshold'],
  npc_interact_rule: ['gift.wealth_mult', 'gift.critical', 'seduce.critical', 'steal.cash'],
  favor_rule: ['refuse_rep'],
  roster_rule: ['recruit_think_margin', 'reliability_min', 'reliability_max'],
  ability_rule: ['loadout_minutes'],
  transit_rule: ['taxi_base', 'taxi_per_km', 'taxi_minutes'],
  shop_type: ['catalog', 'buys'],
  facility_type: ['sleep.cost（旅館 20～40 取下限）'],
}

/**
 * M3 規則表裡暫定的格子（dev/work/M3-data-rules.md）：M3 的每一張規則表數字都是功能內建的預設，設計書沒有逐格寫死，一律暫定（平衡在另一個工作階段做）；
 * 這裡只列「設計書完全沒寫、或功能自己挑的」欄位。鍵是種類，或「種類/id」（net_region 沒有 default）。
 */
export const PROVISIONAL_M3: Record<string, string[]> = {
  sync_rule: ['sink_bonus_at', 'gears.deep.need_sensitivity', 'gears.full.need_sensitivity'],
  deck_rule: ['swap_minutes', 'cap_construct_grade', 'grade_bonus.5'],
  netcombat_rule: ['ap', 'sync_shifts', 'shift_split', 'admin_full', 'burn_minutes', 'admin'],
  netrun_rule: ['gate_t1_dc', 'unpinned_rounds', 'sneak_skills', 'encounter', 'download_turns', 'plant_turns', 'wipe', 'patrol', 'patrol_route', 'patrol_t1', 'lose_max', 'master_path', 'talk_skills', 'admin_skills', 'hack_skills',
    'round_minutes', 'keep_days', 'revisit_trace', 'located_foe_plus', 'leave_hostility', 'leave_hostility_max', 'located_hostility', 'backdoor_clear', 'dig_archive_plus'],
  'net_region/subnet': ['sight', 'cover', 'commission'],
  'net_region/maze': ['sight', 'cover', 'trap'],
  'net_region/wreck': ['size', 'carve', 'layer.safe', 'pressure'],
  'net_region/deep': ['size', 'carve', 'layer.safe', 'layer.trap', 'pressure'],
  net_facility: ['controls'],
  maze_rule: ['rating', 'solve', 'mimic_foes', 'brackets.rookie.guard', 'brackets.open.guard', 'load_mult'],
  maze_table: ['mzt_chest', 'mzt_prize'],
  commission_rule: ['net_alert', 'net_alert_at', 'net_hostility_step', 'net_hostility_max', 'net_located_hostility', 'net_watchers', 'net_watcher_hostility', 'rating_trace_peak'],
  fixer_rule: ['trace_start', 'net_layers', 'net_branch_skills'],
  battle_status: ['jam_weapon', 'jam_defense', 'jam_tool', 'focused', 'pacified', 'drowsy'],
}

/** M4 新增與補欄位的規則表的出處（dev/work/M4-data-rules.md）。每一張的數字等於那個功能匯出的 DEFAULT_…；設計書沒逐格寫死的見 PROVISIONAL_M4。 */
export const SOURCES_M4: Record<string, string> = {
  cyber_rule: 'CYBERWARE 2.1 節（手術費 ×0.5／×0.3／×0.4、併發症 10%／15%、正規診所沉溺 −10%、休養 0／4 小時／1 天／2 天／4 天、生體 ×3、混裝一半）、7.3 節（換橋 ×2、3 天）、第 5 節（訂閱 3%）；TRADE 3.4 節（拆 ×0.5）；dev/adr/0019 P1～P12、P51',
  craft_rule: 'CRAFTING 10.1 節（標準 DC I 10～V 22、牌子與接面、超規每件 3、橋 +3）、10.3、10.4 節（換零件、拆解）；TRADE 3.4 節（組裝工錢、同人社團代工）；dev/adr/0019 P16；M4-followups-2 第 4 項',
  medical_rule: 'DOWNTIME 3.1 節（急救、診所治療每點 8／4／5、每 10 點 1 小時）；COMBAT_SYSTEM 第 6 節（重創）；TRADE 3.4 節；dev/adr/0019 P46',
  drug_rule: 'ITEMS 4.1 節（成癮與戒斷）；DOWNTIME 3.4、3.5 節（戒斷療程成癮 −40、3 天、600；抑制劑）；CYBERWARE 第 2 節（抑制劑下限 −10、停藥 +15 兩週）；dev/adr/0019 P13、P20',
  sink_rule: 'CORE_RULES 4.3 節（沉溺分段）；DOWNTIME 3.2、3.3 節（心理治療 −5／1,000／4 小時、斷線靜修 −6／3 天、每週自然下降）；NPCS 8.3 節（藏）；dev/adr/0019 P17～P21',
  lure_rule: 'EVENTS 4.8 節；LURE_EVENTS 開頭到「一、蠱惑」（權重 3、傾向相合 ×(1＋軸等級 ×0.2)、深 ×1.5）；CORE_RULES 4.3 節；dev/adr/0019 P22～P24',
  malware_rule: 'CYBERWARE 第 5 節；TRADE 3.4 節（清除 500 × 階段）；DOWNTIME 3.1 節（診所 2 小時）；dev/adr/0019 P25、P26',
  tuning_rule: 'LEWD_SYSTEM 第 1、4 節（調校、靜室）；dev/adr/0019 P48、P49、P65',
  contract_rule: 'LEWD_SYSTEM 7.1～7.4、7.6、7.8 節；LIFE 3.4 節；EVENTS 4.5 節（佇列最多 3 條、每種持約人的機率）；DOWNTIME 4.2 節；dev/adr/0019 P27～P30',
  night_rule: 'LEWD_SYSTEM 第 10 節；NIGHT_LESSONS「共通」的開階表（次數 8／20／40／80 或對象 5／8／12／20 人，換算成門檻）；dev/adr/0019 P31、P32',
  arena_rule: 'LEWD_SYSTEM 第 6 節（感官擂台）；dev/adr/0019 P62',
  curtain_rule: 'CYBERSPACE 8.8 節（簾後館：席次、保證金、會費、四幕、場熱、賞箱、落幕）；dev/adr/0018 第六、十三節；dev/adr/0019 P56～P60',
  gear_rule: 'EQUIPMENT 第 5 節（風格一致四件以上）、第 7 節（超重迴避 −2、換位 +1 行動點）、第 9 節（店家代染每色 C$20、10 分鐘）；ElondiaRPG lewd.json（曝露度）',
  unreg_rule: 'CRAFTING 2.1、2.2 節（十二種零件、有沒有生體版、用在哪幾種成品）、5.5 節（份量 0.5／1／1.5／2、條數 1／2／2／3、每種零件能帶什麼、I～II 級板材與纖維護甲最多 +1）、11.1 節；CORE_RULES 7.4 節（一格等於）；dev/adr/0019 P66～P75',
  auction_rule: 'LEWD_SYSTEM 6.2 節（拍賣行「白槌」：底價 50%、佣金 10%、預展、仿品 15%／DC 16）；dev/adr/0019 P76～P84',
}

/** M4 補在既有規則表上的欄位的出處（接在 SOURCES 同一種類的出處後面看）。 */
export const SOURCES_M4_SUPPLEMENT: Record<string, string> = {
  scene_rule: 'M4：多人（cost.move_circle、call、multi_dice_minus、other_circle；LEWD_SYSTEM 3.5 節、P33～P37）、單人（solo、cost.faster、cost.slower；P38～P40）、脫換衣服（cost.dress）、結算（sink、deep_chance、tendency_per_axis、relate_range；CORE_RULES 4.3 節、P43、P44）',
  ability_rule: 'M4：升基本功與洗點（skill_xp_per_level、skill_free_max、respec_*；SKILLS 1.7 節、CORE_RULES 7.1 節）、向人請教與上課（teach；CORE_RULES 7.3 節）、向 NPC 學工藝（tutor；CRAFTING 11.2 節、P85）',
  creation_rule: 'M4：義體與裝備點數的算法與可以買的類別（CHARACTER 2.1、5.4 節；P52）：cyber_point_price 500、cyber_install_mult 1.5、gear_point_price 250、gear_grade_max 2、gear_kinds',
  security_rule: 'M4：掃橋讀義體、沉溺、契約（readers 留空等內容、sink_notice／sink_stop／sink_hostility、sink_see、cyber_fine、cyber_lock_hours、cyber_hostility；EQUIPMENT 6.3 節、NPCS 8.3 節、P21）',
  net_enemy_rule: 'M4：form_b_chance 0.6（CYBERSPACE 8.7 節「雙形象擲 60%」）',
  event_scope: 'M4：rogue_ai 的 login 0.15、enter_floor 0.10、rest 0.15（P22）與 kiss_choose；contract 的 order、holder_order；adult 的 arena_result、foe_sunk、impulse；street 的 auction_done（機率都是暫定，見 PROVISIONAL_M4）',
  battle_status: 'M4：縛的兩種 bind_ap、bind_move（CYBERSPACE 8.8 節〔縛〕、P61）、分心 distracted（〔挑〕下一次命中 −1）、斷藥 pump_jam（ITEMS 11.5 節、M4-core-gaps 第 5 項）',
  facility_type: 'M4：clinic.grade（含新增的無照診所、黑診所兩種；SITES 16.2 節、TRADE 3.4 節）、tuning、therapy（DOWNTIME 3.3 節）、detox（DOWNTIME 3.5 節）、craft、dye、arena、unreg_desk（SITES 16.1、13.5 節；CRAFTING 11.1 節）',
}

/**
 * M4 規則表裡設計書沒有逐格寫死、暫定的格子（平衡在另一個工作階段做）：種類 → { 欄位（點號是裡面一層）: 對到 dev/adr/0019 的哪一個 P 編號（或哪一張工單的回報） }。
 * 數字都是功能內建的預設（DEFAULT_…）；這裡只列「設計書完全沒寫、或功能自己挑的」。
 */
export const PROVISIONAL_M4: Record<string, Record<string, string>> = {
  cyber_rule: {
    slots: 'P1', 'surgeons.clinic.sink_pct': 'P4', 'surgeons.unlicensed.complication': 'P5', 'surgeons.black.complication': 'P5', recovery_minutes: 'P6', surgery_minutes: 'P3',
    self_dc: 'P5', bridge_swap_sink: 'P7', cap_min: 'P8', deck_sink_default: 'P51', pump_doses: 'M4-cyber-battle（暫定 3）', subscription_rate: 'P11', used_malware: 'P12',
    crack_dc_bonus: 'M4-cyber-lock（暫定）', crack_hostility: 'M4-cyber-lock（暫定）', unlock_bonus: 'M4-cyber-lock（暫定）',
    repair_fee: 'M4-cyber-lock（暫定）', repair_dc: 'M4-cyber-lock（暫定）', repair_home_level: 'M4-cyber-lock（暫定）', forge_dc_bonus: 'M4-followups-2（暫定）', forge_fee: 'M4-cyber-lock（暫定，成品價的三成）',
  },
  craft_rule: {
    dc: 'P16', brand_step: 'P16', seam_step: 'P16', overspec_step: 'P16', bridge_step: 'P16', reject_sink: 'M4-followups-2 第 4 項（暫定 1）', minutes: 'M4-craft（暫定）', self_home_level: 'M4-craft（暫定）',
    workshop_bonus: 'M4-craft（暫定）', 'makers.shop.fee_per_grade': 'M4-craft（暫定）', 'makers.doujin.fee_per_grade': 'M4-craft（暫定）', 'makers.doujin.dc_mod': 'M4-followups-2 第 4 項（暫定 −4）',
    'makers.doujin.quirk_chance': 'M4-craft（暫定）', 'makers.factory.fee_per_grade': 'M4-craft 回報（原廠工錢暫定）', salvage_base: 'M4-craft-salvage（暫定）', salvage_per_skill: 'M4-craft-salvage（暫定）',
    salvage_max: 'M4-craft-salvage（暫定）', salvage_minutes: 'M4-craft-salvage（暫定）', swap_minutes: 'M4-craft（暫定：一個時段）', swap_shop_ratio: 'M4-craft（暫定：一半）',
  },
  medical_rule: {
    aid: 'M4-medical（暫定）', wound_price: 'P46', wound_recovery_minutes: 'P46', wound_effects: 'P46', recovery_effects: 'P46', treated_minutes: 'M4-medical（暫定：一天）',
    surgery_minutes: 'M4-medical（暫定）', self_minutes: 'M4-medical（暫定）',
  },
  drug_rule: {
    weekly_decay: 'P13', depend_at: 'M4-drugs（暫定）', depend_days: 'M4-drugs（暫定）', heavy_at: 'M4-drugs（暫定）', heavy_days: 'M4-drugs（暫定）', prebattle_minutes: 'M4-drugs（暫定）',
    'suppressant.shown': 'P20', 'suppressant.price': 'P20', 'suppressant.rebound_days': 'P20',
  },
  sink_rule: {
    bands: 'P17', over_step: 'P18', decay: 'P19', watchers: 'P17（勢力的清單是內容，留空）', hide_step: 'P21', afterglow_carry: 'M4-sink（暫定）', 'therapy.counsel.per_week': 'M4-sink（暫定）',
  },
  lure_rule: {
    open_sink: 'P24', clue_at: 'P24', kiss_from: 'M4-lure（暫定）', kiss_chance: 'M4-lure（暫定）', service_sink: 'M4-lure（暫定）', weight: 'P23', axis_step: 'P23', deep_mult: 'P23',
  },
  malware_rule: {
    clean_price: 'P25', clean_minutes: 'P25', self_minutes: 'P26', self_fail_sink: 'P26', push_days: 'P25',
  },
  tuning_rule: {
    slots: 'P48', install: 'P48', remove: 'P48', quiet: 'P48', hp_to_load_pct: 'P65',
  },
  contract_rule: {
    kind_weights: 'P27', person_weights: 'P27', deadline_hours: 'P27（暫定）', resist: 'P28', satisfaction: 'P28', docility_every: 'P28', overdue: 'P28（暫定）', income_keep: 'P28（暫定）',
    debt_monthly: 'P29（暫定）', buyout: 'P29', crossed_out_mult: 'P27（EVENTS 4.5 節：權重減半）', keep_records: 'M4-contract（暫定）', holder: 'M4-contract-holder（暫定）',
  },
  night_rule: {
    insight_per_tier: 'P31', axis_of: 'P31',
  },
  arena_rule: {
    weapon: 'P62', odds: 'P62', fee: 'P62',
  },
  curtain_rule: {
    heat: 'P57', tips: 'M4-curtain-run（暫定）', stub_value: 'M4-curtain-run（暫定）', encore: 'M4-curtain-run（暫定）', clause: 'M4-curtain-run（暫定）', shortcut: 'M4-curtain-run（暫定）',
    order_stubs: 'M4-curtain-run（暫定）', book: 'P60', fall: 'P59、P60（補演、記帳、母帶）', culture_own: 'P58', region: 'P56', fee_grace_weeks: 'P60', invite_days: 'P56', interview_retry_days: 'P56',
  },
  gear_rule: {
    carry_base: 'M4-gear-m4（暫定）', carry_per_body: 'M4-gear-m4（暫定）', carry_per_level: 'EQUIPMENT 第 7 節（0em 暫定 2：ITEMS 2.13 節沒寫一級多少）', over_move_ap: 'EQUIPMENT 第 7 節', unified_bonus: 'M4-gear-m4（暫定 2）', underwear_visible: 'M4-gear-m4（取自 ElondiaRPG）',
    naked: 'M4-gear-m4（取自 ElondiaRPG）',
  },
  unreg_rule: {
    options: 'P66', price: 'P68', legal: 'P68', shape: 'P68', 'types.chip.kinds': 'P67', refund: 'P67', sources: 'P69～P73', text: 'P74',
  },
  auction_rule: {
    grades: 'P76', step_pct: 'P78', step_min: 'P78', budget: 'P77', fake: 'P79', preview: 'P77', ref: 'P81', ban_days: 'P81', rounds_max: 'P78', raise_max: 'P78', interest: 'P78', fee_pct: 'P82',
    min_minutes: 'P80', cred_dirty: 'P82（勢力清單是內容，留空）',
  },
  event_scope: {
    'adult.arena_result': 'M4-data-rules 工單（機率先給 1）', 'adult.foe_sunk': 'M4-data-rules 工單（機率先給 0.5）', 'adult.impulse': 'M4-data-rules 工單（機率先給 0.3）',
    'street.auction_done': 'M4-data-rules 工單（機率先給 0.3）', 'rogue_ai.kiss_choose': 'P22（直接觸發，機率先給 1）', 'contract.order': 'M4-data-rules 工單（有人發就挑）',
    'contract.holder_order': 'M4-data-rules 工單（有人發就挑）',
  },
  battle_status: { distracted: 'P61（狀態 id 與「下一次命中 −1」照 M4-enemies-m4 回報，id 是這一批挑的）', pump_jam: 'M4-core-gaps 第 5 項（持續兩回合；III 級三回合由效果給）' },
  net_enemy_rule: { form_b_chance: 'CYBERSPACE 8.7 節暫定 60%' },
  scene_rule: {
    solo: 'P38～P40', multi_dice_minus: 'P35', other_circle: 'P35', sink: 'P43', deep_chance: 'P44', tendency_per_axis: 'P44', relate_range: 'M4-scene-close（暫定）',
  },
  ability_rule: { skill_xp_per_level: 'M4-abilities-m4（暫定）', skill_free_max: 'M4-abilities-m4（暫定）', respec_price_per_xp: 'M4-abilities-m4（暫定）', respec_minutes: 'M4-abilities-m4（暫定）', teach: 'M4-training（暫定）', tutor: 'P85' },
  security_rule: { sink_notice: 'P17（暫定）', sink_stop: 'P17（暫定）', sink_hostility: 'P17（暫定）', sink_see: 'P21', cyber_fine: 'M4-security-m4（暫定）', cyber_lock_hours: 'M4-security-m4（暫定）', cyber_hostility: 'M4-security-m4（暫定）' },
}

/**
 * M5 新增的規則表的出處（dev/work/M5-data-rules.md）。每一張的數字等於那個功能匯出的 DEFAULT_…（以功能的預設為準，設計書的數字已同步過）；
 * 設計書沒有逐格寫死的見 PROVISIONAL_M5。只有數字與種類表，不含內容（議題、公關對手、直播目標、住處、家具、具名的牌、店面的事件都不在）。
 */
export const SOURCES_M5: Record<string, string> = {
  media_rule: 'MEDIA 1.1 節（來源對類型的預設）、第 2、2.1 節（品質、舊貨、新鮮度、三次）、第 3 節（剪的三個數字：看點、可信、風險；剪片 240 分鐘）、第 5 節（上架、賣斷、談判、保命符、偽造）；dev/adr/0020 V2、V4～V11、V53、V64',
  footage_angle: 'MEDIA 第 3 節的兩張表（七種角度：適用的類型、看點／可信／風險的修正）；OPINION 4.3a 節（進牌庫是哪一種：說法、料、燃料、不能當牌）；dev/adr/0020 V9（上架的範本）',
  channel_rule: 'MEDIA 4.1～4.6、4.8 節（訂閱從 100 起算、流失 2%／5%、成人檔三段、評價表四列、廣告與打賞、料的加成、設備上限、薪水）；dev/adr/0020 V12～V19',
  show: 'MEDIA 4.3 節（現場、專題、八卦、雜談）、4.3a 節（公演、獨家）；每集的檢定與評價 4.4 節',
  live_rule: 'MEDIA 1.2 節（每點熱度 6 個訂閱、打賞 8）、1.3 節（時段直播的四種、難度 10／13／16／19、熱度 +0／+1／+3／+6、最高 12、方向三種）、第 6 節（第一人稱）；dev/adr/0020 V24、V25、V27、V28、V66',
  stream_template: 'MEDIA 1.2 節的表（戰鬥、副本、成人三筆）；DATA 第 11 節；第三波的迷宮館與簾後館（內場直播）兩筆照 M5-live-houses',
  social_rule: 'MEDIA 第 13 節（發文的算式：互動分、名聲指數、頻道指數、觸及、愛心 10%、留言 15%、新追蹤 20%；每週 3%；動態牆的基數與來源對照）；dev/adr/0020 V29、V30',
  opinion_rule: 'OPINION 第 3～6、9 節（回合、手牌、編輯點、防守 2 與 3、範圍、結果的門檻、等級的加成、拆穿、找上門、收買、外包、後果、格子的加成）；dev/adr/0020 V33～V41',
  topic_kind: 'OPINION 3.2 節（五種議題的開場與勝利條件）、5.1 節（四列預設分數：大眾、小眾、街頭、偶像；每列九格、0～3、總分 10～12）',
  pr_action: 'OPINION 5.2 節（對手的九種行動與公關點）；另外六個鏡像對手用的行動（OPINION 5.4 節的另一個主播）；公關點 = 強度 × 2 在 opinion_rule 以外的 foe.ts 算',
  opinion_card: 'OPINION 4.3 節（基本牌與手段牌）；dev/adr/0020 V33、V34（內幕牌）。素材與片轉成的牌不是這張表（4.3a 節）',
  city_card: 'OPINION 5.3 節（六張城市事件）；dev/adr/0020 V34',
  idol_rule: 'MEDIA 第 9 節（親衛隊的門檻 20／40／60／80 與次數、做過頭、握手會、人氣的漲跌）；dev/adr/0020 V42、V43',
  away_rule: 'FIXER 第 7 節（派工的算式、錢的表、出事）；dev/adr/0020 V44、V45（第二波）',
  away_job: 'FIXER 第 7 節（派工的五種：小差事、打工、踩點、收帳、場地）（第二波）',
  home_rule: 'DOWNTIME 第 7 節（買斷、押金、搬家、升級、上限、用途、舒適度三段、套組、同居與訪客的 DC、上門的式子）、7.11 節與 4.1b 節（home_rule.shop：營運費、DC、四級倍率、每班加成）；dev/adr/0020 V46～V51、V61、V62（第二波）。deposit_weeks、lock_weeks、rent_order 三個鍵從 rest_rule 搬來',
  home_mod: 'DOWNTIME 7.2 節的改裝五種（暗格、屏蔽、電力、門、監視器）（第二波）',
  staff_job: 'DOWNTIME 7.8 節的家務六種（女僕、家用機娘、廚子、看門的、店長、店員）（第二波）',
  shop_kind: 'DOWNTIME 7.11 節與 4.1b 節的店面五種（酒吧、診所、小型人偶館、轉播站、同人工坊：裝潢、每週基礎營收、經營的檢定、每班的獎勵）；dev/adr/0020 V51、V61（第二波）。districts 沒有寫（見回報）',
}

/** M5 補在既有規則表上的欄位的出處（接在 SOURCES 與 SOURCES_M4 同一種類的出處後面看）。 */
export const SOURCES_M5_SUPPLEMENT: Record<string, string> = {
  netcombat_rule: 'M5：crowd（群眾：召集與圍觀的場地效果；M5-crowd、dev/adr/0020 第十三節）',
  maze_rule: 'M5：live（迷宮館直播：觀看數級距的門檻；M5-live-houses）',
  curtain_rule: 'M5：heat.live、live_tips_mult（內場直播；V56）與 board（檔期榜；V60、M5-curtain-board）',
  cyber_rule: 'M5：home_surgery_max（家裡的診療室能裝的侵入度上限；M5-home-links）',
  craft_rule: 'M5：home_workshop（家裡的工作間；DOWNTIME 7.5 節、M5-home-furnish）',
  sink_rule: 'M5：decay.snug（舒適度「安穩」每週沉溺自然下降再 −1；DOWNTIME 7.6 節）',
  commission_rule: 'M5：op_lost_alert、op_lost_hostility、op_enemy_hostility、op_bribe_favor（輿論面；M5-commission-opinion、V38）',
  fixer_rule: 'M5：opinion（生成帶輿論面的委託：強度、分數列、議題類型的素材、踩點的開場、直播目標；M5-fixer-opinion、OPINION 3.2、5.1 節）',
  event_rule: 'M5：startable（指示 start 可以開的活動；M5-opinion-desk）',
  event_scope: 'M5：live（EVENTS 3.3 節直播那一列：live_mid 35%；V16 的 channel：episode 20%、channel_week 30%；home 補 weekly 與 shop_trouble）',
  facility_type: 'M5：studio 的 edit（剪輯設備；MEDIA 第 3 節）、theater、basement、livehouse 的 stage（公演的舞台大小；MEDIA 4.3a 節、V20；後兩種是 fix-v016 補的）。示範值',
  rest_rule: 'M5：deposit_weeks、lock_weeks、rent_order 搬到 home_rule（DOWNTIME 7.2、5.1 節）；睡一覺的回復率（home_rates）留在這裡',
}

/**
 * M5 規則表裡設計書沒有逐格寫死、暫定的格子（平衡在另一個工作階段做）：種類 → { 欄位（點號是裡面一層）: 對到 dev/adr/0020 的哪一個 V 編號（或哪一張工單） }。
 * 數字都是功能內建的預設（DEFAULT_…）；這裡只列「設計書完全沒寫、或功能自己挑的」。event_scope 的鍵是「範圍.觸發點」。
 */
export const PROVISIONAL_M5: Record<string, Record<string, string>> = {
  media_rule: {
    source_type: 'V2、V4', quality: 'V5', trust: 'V5（MEDIA 第 3 節的暫定算式）', risk: 'V8', old_days: 'V5', fresh_days: 'V5', forge: 'V7', upload: 'V9', sell: 'V10', deal: 'V10', keep: 'V11',
    pov: 'V64（M5-media-pov）', cam: 'M5-media-cam（暫定）', 'upload.house_tip': 'V53（M5-live-houses）', 'upload.public_mult': 'V53（M5-live-houses）',
  },
  channel_rule: {
    churn: 'V12', reco_growth: 'V13', over_step: 'M5-channel（暫定）', quota_pct: 'M5-channel（暫定）', flow_cred: 'M5-channel（暫定）', ai_subs: '0020 第十三節（暫定）', wage: 'V15', gear: 'V17', plug_cred: 'V19',
    expose: 'M5-channel-shows（暫定）', source: 'M5-channel-shows（暫定）', slot_minutes: 'M5-channel-shows（暫定）', ad: 'MEDIA 4.4 節（暫定）', material: 'MEDIA 4.4 節與 M5-channel-shows（暫定）',
  },
  live_rule: {
    heat_subs: 'V25', heat_tips: 'V25', views_div: 'V25', viewers: 'M5-live（暫定）', tiers: 'M5-live（暫定）', adult_cap: 'V24', consent: 'V24', fame_step: 'V24', exposure_step: 'V24',
    highlight_keep: 'M5-live（暫定）', log_keep: 'M5-live（暫定）', first_person: 'MEDIA 第 6 節（待平衡）', trace_round: 'MEDIA 第 6 節（暫定 1）', adult_scene: 'V66', adult_rounds_per_hour: 'V66', scene_heat: 'V66',
    'slot.text_max': 'V28（暫定 200 字）', 'slot.custom': 'V28', 'slot.pop_div': 'V27', 'slot.gear_cap': 'V27',
  },
  social_rule: { minutes: 'V29', e: 'V29（MEDIA 13.1 暫定算法）', reach: 'V29', weekly: 'V29', feed: 'V30', ai_followers: '0020 第十三節（暫定）', posts_keep: 'V29（暫定）', max_catch_up: 'V29（暫定）' },
  opinion_rule: {
    big_gap: 'V33', grade_fuel: 'V33', line_cred: 'V34', army: 'V34', fake: 'V34', mute: 'V34', shift: 'V34', sweeps: 'V39', pr_by_difficulty: 'V39', ep_paths: 'V40', ep_cap_max: 'V40', bring_max: 'V34',
    deck: 'V34', fame: 'V40', self: 'V34', visit: 'V35', bribe: 'V36', outsource: 'V35（外包，暫定）', after: 'V37、V38、V41', cells: 'V41', generic: 'V39',
  },
  idol_rule: { tiers: 'V42', uses_per_tier: 'V42', far: 'V42', handshake: 'V43', live: 'V43', weekly: 'V43', open: 'V42', army: 'V42', concert_bonus: 'V43', sing: 'V43', ask: 'V42' },
  away_rule: { dc_base: 'V44', dc_per_grade: 'V44', money: 'V44', gig: 'V44', work: 'V44', collect_per_grade: 'V44', reliability_low: 'V44', reliability_default: 'V44', trouble: 'V45', face: 'V44', pool: 'V44', order: 'V44' },
  home_rule: {
    move_hired_hours: 'M5-home-base（暫定 4 小時）', safe_max: 'V46', conceal_max: 'V50', fake_id_conceal: 'V50', upgrades: 'V47', limits: 'V47', hidden_slots: 'V49',
    people: 'V50', 'people.visit_base': 'V50', 'people.visit_conceal': 'V50', 'people.visit_double': 'V50', 'people.burgle_dc': 'V49', shop: 'V51、V61',
  },
  shop_kind: { relay: 'V51（轉播站的每班獎勵與階段）', doll: 'V51', bar: 'V51', clinic: 'V51', workshop: 'V51' },
  curtain_rule: { 'heat.live': 'V56', live_tips_mult: 'V56', board: 'V60' },
  maze_rule: { live: 'M5-live-houses（暫定）' },
  netcombat_rule: { crowd: 'M5-crowd（暫定）' },
  commission_rule: { op_lost_alert: 'V38', op_lost_hostility: 'V38', op_enemy_hostility: 'V38', op_bribe_favor: 'V36' },
  fixer_rule: { opinion: 'M5-fixer-opinion（暫定：強度、分數列、議題素材、踩點的開場）' },
  event_scope: {
    'live.live_mid': 'EVENTS 3.3 節（35%；擦邊與挑釁標籤 +10% 沒有地方寫，見回報）', 'channel.episode': 'V16（20%）', 'channel.channel_week': 'V16（30%）',
    'home.weekly': 'M5-data-rules（機率先給 1：上門與討債的那一擲引擎已經擲過）', 'home.shop_trouble': 'M5-data-rules（機率先給 1：大失敗那一週引擎才發）',
  },
}

/**
 * M6 新增的規則表的出處（dev/work/M6-data-rules.md 與「總指揮補充（2026-12-03）」）。每一張的數字等於那個功能匯出的 DEFAULT_…（以功能的預設為準）；只轉寫，不改數值。
 */
export const SOURCES_M6: Record<string, string> = {
  mech_rule: 'DATA 第 10 節（機制規則）；M6-data-rules 補充清單',
  story_rule: 'DATA 第 10 節（劇情規則）；M6-data-rules 補充清單',
  counter: 'DATA 第 10 節（計數器）',
  later_rule: 'DATA 第 10 節（稍後再做的規則）；M6-data-rules 補充清單',
  rel_tag: 'DATA 第 10 節（關係標籤）；NPCS 第 8 節',
  reef_rule: 'CYBERSPACE 8.4 節（礁區）；M6-reef-wreck',
  wreck_rule: 'CYBERSPACE 8.5 節（沉船）；M6-reef-wreck',
  deep_rule: 'CYBERSPACE 8.7 節（深海）；DATA 第 10 節 deep_rule；M6-deep',
  construct: 'ITEMS（拖把 cs_mop_1..4；掛在 hack 類的 admin.wipe）；M6-data-rules 補充清單',
  colony_rule: 'CYBERSPACE 8.6 節（群落與渡口）；DATA 第 10 節 colony_rule（wall_ais、rest_minutes）；M6-wall-colony',
  evergleam_rule: 'CYBERSPACE 8.9 節（永晝園）；DATA 第 6.2、10 節；M6-evergleam',
  evergleam_zone: 'CYBERSPACE 8.9 節（永晝園的區）；DATA 第 6.2 節；M6-evergleam',
  mark_rule: 'NPCS 第 8 節（標記）；DATA 第 10 節 mark_rule；M6-data-rules 補充清單',
  area_rule: 'DATA 第 10 節（地圖區域規則：溜滑梯等）；M6-data-rules 補充清單',
}

/** M6 補的內容（world/）的出處（dev/work/M6-data-rules.md 總指揮補充）。數字與招式暫定；格式與規則見各節。 */
export const SOURCES_M6_CONTENT: Record<string, string> = {
  deep_sea: 'CYBERSPACE 8.6 節「海域」表（名字、軸、地形、住著的生物；id 為 sea_1..sea_8，照 d8 的順序）；DATA 第 10 節「deep_sea」。沉積物品與習慣標籤 id 規格沒寫，先不填（見回報）',
  net_site: 'CYBERSPACE 8.6 節「牆邊的群落：渡口」；DATA 第 10 節（net_site 的 colony 欄位）；dev/work/M6-wall-colony.md（地圖：入口 E、3 個 rogue_spot、1 個 colony_rest、1 個 colony_stall）。ns_wall_ferry 的 setup.region 與 grade 為暫定',
  'special_map/map_wall_ferry': 'CYBERSPACE 8.6 節「牆邊的群落：渡口」；版面是示意',
  'enemy/en_deep_*': 'ENEMY_ROSTER「深海的生物——IV～V」；攻擊的名稱與效果記號照 CYBERSPACE 8.6 節「深海的生物的攻擊」表；數字暫定',
  'enemy/en_ev_*': 'DATA 6.2 節示意五筆（原樣）；其餘七筆照 CYBERSPACE 8.9 節「敵人：流竄 AI 的碎片」對照表（雙形象的名稱、外觀、攻擊名、記號）；數字（類、RAM、mods、站位、掉落機率）照 DATA 6.2 節示意五筆的同位階筆，暫定',
  npc_life: 'NPC_SYSTEM 9.1 節「擲什麼」被挖走那一列（忠誠 30 以下 10%，離開名冊）；M6-npc-life。原本放在 M6_PACK，M6-data-seams 併回 CORE_PACK',
}

/**
 * M6 收尾修正批・資料（dev/work/M6-fix-data.md；使用者 2026-12-04「M6 收尾裁決」，docs/DECISIONS.md）補的資料的出處。全部標暫定。
 * 鍵是「種類」或「種類/id」。物品一律用 engine/data 現有的（裁決 7：不新增物品），所以「對得上名字」的地方多半只是占位，換成正式物品是內容匯入的事。
 */
export const SOURCES_M6_FIX: Record<string, string> = {
  'deep_rule.sediment': '暫定（M6 收尾，裁決 7）：CYBERSPACE 8.6 節「沉積」第 3～6 列（牆外的構裝、夢的樣本、牆外的 SKIN、印記或名字）；物品用現有的占位：構裝＝本子橡皮擦 III／IV、夢的樣本＝醒腦針與冷卻劑 II、SKIN＝煙霧彈 I／II、印記＝鎖橋器',
  'deep_rule.habit_days': 'CYBERSPACE 8.6 節（習慣七天）；裁決 6：已經是 7，確認',
  'deep_sea.sediment': '暫定（M6 收尾，裁決 7）：CYBERSPACE 8.6 節海域表「這裡特有的沉積」（繫線、回聲、溫度、無聲、活珊瑚、種子、牆外的 SKIN、鏡片）；物品用現有的占位，一海域一件',
  'deep_sea.habit': '暫定（M6 收尾，裁決 7）：CYBERSPACE 8.6 節海域表「戰敗時帶回的習慣」的中文敘述各取一個英文標籤（傾向標籤 id 沒有資料可對，所以自取）：text_someone、turn_at_call、flinch_at_cold、close_eyes_in_quiet、miss_something_in_mirror、warm_spot、uneasy_in_own_clothes、seek_self_in_others',
  'evergleam_rule.sediment': '暫定（M6 收尾，裁決 7）：CYBERSPACE 8.9 節「沉積」與「這裡特有的沉積」（四個園區各兩件零件、牆外的構裝、夢的樣本、舊平台的 SKIN、舊母帶）；物品用現有的占位',
  'evergleam_rule.defeat.habit_days': '裁決 6：習慣 7 天（原 14，與 CYBERSPACE 8.9 節「戰敗」「習慣」兩處的十四天不一致，設計書要跟著改）',
  'wreck_rule.ship.debris': '暫定（M6 收尾，裁決 7）：CYBERSPACE 8.5 節「殘骸」d6 第 3～6 列（構裝、設計圖、印記、船上特有的）；物品用現有的占位，格式照第 1、2 列（give 是效果）',
  'wreck_rule.ship.drop': '暫定（M6 收尾，裁決 7）：CYBERSPACE 8.5 節「V 級」船心首領必掉的構裝；現有物品（本子橡皮擦 IV／III）占位。ship.big 不填：大件另有規則',
  'item.size': 'ITEMS 1341～1342 行：雜訊包 2、本子橡皮擦 2／3／4／6。it_script_eraser_4 的 6 超過核心物品格式的上限（size 0～4），所以維持 0，回報待定',
  'npc_life/nl_relation': '暫定（裁決 10）：NPC_SYSTEM 9.1「有了一段關係」：p 0.05；intimate（專情的門檻就是 npcLifeIntimate 預設的親密度 60，到了就不擲）；tags 規格沒寫，不填。近況一句話暫定',
  'event/nt_atoll_*': '暫定（裁決 15）：EVENTS_CITY「被遺忘的員工憑證」「白蕾絲的巡邏」「粉蕾絲在勸降」「檔案庫裡多一個資料夾」；四件都加 where { face: net, fixed: true }（只在網內固定子網；netrun 帶 fixed 的觸發點是丁組第 13 項，之前這四件不會觸發）。nt_atoll_credential、nt_atoll_archive 的觸發點是 open，目前沒有人發 open，這兩件不會觸發。補的效果：粉蕾絲「不聽她」失敗 afterglow 1、檔案庫成功的素材一段（footage scandal）、情報兩則（用 memory 暫代）；員工憑證物品、開打先手寫不出來（見回報）',
  'event/nt_wreck_vortex': '暫定（M6 收尾）：EVENTS_CITY「快感漩渦的碎片」：立刻脫離多一個定力 DC 16 的選項；隔開要有橋（has_bridge）；硬撐與隔開給物品（現有物品 it_script_eraser_4 占位，「快感漩渦的碎片」物品不存在）',
  'area/ar_chute': '暫定（裁決 16）：SITES 第 15 節「垃圾滑道」；地圖 map_chute 已有（照 M6-areas 測試的 chuteMap）；區域條目的 district、entrance（hive、b_hive_2、F7，照 ui/src/data/demo/sites.ts 示意包）、敵人（en_orihime_patrol、en_strp_picker）、陷阱 hp −6、藏貨 C$25 都是暫定範例，街區地圖沒有在 engine/data',
  'enemy/en_ghost_*, en_lace_wild_*, en_whisper_salvager, en_whisper_navigator': 'ENEMY_ROSTER「遺魂」「野生蕾絲」與牆語者的打撈手、領航人（規則表 wreck_rule、reef_rule 點名、engine/data 原本沒有的 11 隻）；形狀照 en_deep_*；數值暫定。蕾絲的巢的顏色（白、粉、黑混在一起）不寫 color',
  'net_site/ns_wall_ferry.when': '暫定（M6 收尾）：渡口不出現在潛網點清單。dive 列清單看 when，過牆（wreck）、回渡口（deep）、colony 找渡口都只看 colony.wall、不看 when，所以給一個永遠不成立的旗標條件（寫法照示意包 NEVER）',
}
export { IMAGE_DEFAULTS } from './image'
export { PROMPT_DEFAULTS, PROMPT_HISTORY, PROMPT_SAMPLES } from './prompts'

/**
 * M7 區域狀態（dev/work/M7-district-data.md；DOWNTIME 第 6 節；dev/adr/0025）。數字照 DOWNTIME 6.2 節，規格只寫「+」「−」的由 ADR 0025 定，全部標暫定。
 */
export const SOURCES_M7_DISTRICT: Record<string, string> = {
  'district_state/blockade': '暫定：DOWNTIME 6.2 節狀態表；數字依 ADR 0025 與 M7-district-data 的表',
  'district_state/checkpoint': '暫定：DOWNTIME 6.2 節狀態表；數字依 ADR 0025 與 M7-district-data 的表',
  'district_state/martial_law': '暫定：DOWNTIME 6.2 節狀態表；數字依 ADR 0025 與 M7-district-data 的表',
  'district_state/gang_war': '暫定：DOWNTIME 6.2 節狀態表；數字依 ADR 0025 與 M7-district-data 的表',
  'district_state/protest': '暫定：DOWNTIME 6.2 節狀態表；數字依 ADR 0025 與 M7-district-data 的表；vars.faction 為 factions.json 中 class 為 corp 的 12 家（照 id 排序）',
  'district_state/blackout': '暫定：DOWNTIME 6.2 節狀態表；數字依 ADR 0025 與 M7-district-data 的表',
  'district_state/flood': '暫定：DOWNTIME 6.2 節狀態表；數字依 ADR 0025 與 M7-district-data 的表',
  'district_state/sandstorm': '暫定：DOWNTIME 6.2 節狀態表；數字依 ADR 0025 與 M7-district-data 的表',
  'district_state/festival': '暫定：DOWNTIME 6.2 節狀態表；數字依 ADR 0025 與 M7-district-data 的表',
  'district_state/shipment': '暫定：DOWNTIME 6.2 節狀態表；數字依 ADR 0025 與 M7-district-data 的表',
  'district_state/shortage': '暫定：DOWNTIME 6.2 節狀態表；數字依 ADR 0025 與 M7-district-data 的表；vars.category 為 trade_rules.json 的 13 個類別',
  'district_state/clearance': '暫定：DOWNTIME 6.2 節狀態表；數字依 ADR 0025 與 M7-district-data 的表；vars.category 同斷貨',
  'district_state/worm_tide': '暫定：DOWNTIME 6.2 節狀態表；數字依 ADR 0025 與 M7-district-data 的表',
  'district_state/throttle': '暫定：DOWNTIME 6.2 節狀態表；數字依 ADR 0025 與 M7-district-data 的表',
  'district_state/sink_sweep': '暫定：DOWNTIME 6.2 節狀態表；數字依 ADR 0025 與 M7-district-data 的表',
  'district_state/raid': '暫定：DOWNTIME 6.2 節狀態表；數字依 ADR 0025 與 M7-district-data 的表',
  district_state_rule: '暫定：DOWNTIME 6.1 節；ADR 0025 第十節（counts [2,5,3]、ai_max_hours 72）；M7-district-data',
}

/**
 * M7 載具、世界書、崑崙骨架（dev/work/M7-data-rules.md）。每一批的出處與暫定的格子；規格沒寫的值在工單「規格沒寫或對不上的」列出，由使用者裁決。
 */
export const SOURCES_M7_RULES: Record<string, string> = {
  vehicle: 'ITEMS 14.3（型號表：七款、II～III 各一筆；價格公式「載具基準 × 牌子係數」；牌子 id 照 ITEMS 1.2）；DATA 7.6；M7-vehicles。二手四筆（vh_*_used）的數字表上沒有，暫定算法見 PROVISIONAL_M7_RULES',
  vehicle_mod: '欄位表 schemas/vehicle_mod.json 的四個例子；ITEMS 14.3 只定機制（詞綴、每台最多 3 個、三種效果），沒有清單，所以名字與價錢暫定；DATA 7.6',
  vehicle_shop: 'DATA 7.6（vehicle_shop 的 id 就是設施種類的 id）；SITES 薔薇驛一列（加油站、修車廠、載具改裝）與 16.1 節；哪一款在哪一家賣的分法 ITEMS 沒寫，暫定',
  vehicle_rule: 'DATA 7.6 與 M7-vehicles 的預設（DEFAULT_VEHICLE_RULE）；mod_discounts 的折扣：QUESTS「到哪算哪」結局表「走一趟」（rg_roam_end_ride）與野薔薇「一家人」（fc_rose_end_family），STORY_QUESTS 野薔薇一列，改裝費 ×0.8（暫定）；district_mult 與 no_drive 規格只有例子，不寫',
  'facility_type/used_car_lot': 'ITEMS 14.3（二手車行是另一家店）、M7-plan 第 9 節 Q11；SITES 16.1 沒有這一種，由 M7-data-rules 補一列；functions 暫定',
  'facility_type/vehicle_mod_shop': 'SITES 薔薇驛一列的「載具改裝」、ITEMS 14.3（改裝在做改裝的店裝）；SITES 16.1 沒有這一種，由 M7-data-rules 補一列；functions 暫定',
  lore_entry: 'PROMPTS 9.1～9.6、13.1；WORLD 第 1、3 節、LIFE 5.5（燒蜜醇與車）。六筆示範條目，內容是這個專案自己寫的散文，只示範每一種注入方式與變體；正式條目等拆 world/ 文件時匯入',
  mech_frame: 'ITEMS 14.2「御劍」一列（崑崙，III 級）、14.1「回灌」（照標準 10／20／30／50）、CRAFTING 15.2（器靈訂閱）；M7-plan 第 9 節 Q13（暫照建議 (a)：示意包加一筆崑崙骨架）。repair_coef 1.1 是 ITEMS 1.2 崑崙的牌子係數（ITEMS 14.2 寫「其他照 1.2 節的牌子係數」）',
}

export const PROVISIONAL_M7_RULES: Record<string, string[]> = {
  vehicle: ['vh_street_used（同款是街車 I：3,040 → 1,820）', 'vh_yozakura_used', 'vh_howl_used', 'vh_mule_used（級 1、價 ×0.6 捨入到 10、trip_min +2、cover_hp −5，表上沒有二手的數字）'],
  vehicle_mod: ['vm_turbo', 'vm_rack_big', 'vm_trunk', 'vm_plate（名字、價錢與效果都是欄位表例子）'],
  vehicle_shop: ['gas_garage（賣的 10 筆新車的分法）', 'used_car_lot', 'vehicle_mod_shop'],
  vehicle_rule: ['mod_discounts（兩個旗標任一個成立、×0.8）'],
  mech_frame: ['mf_sword_3（Q13 暫照建議；沒寫 stock）'],
}

/**
 * M7 身體療程與生殖器手術（dev/work/M7-ts-data.md，第 43 張）。每一批的出處與暫定的格子；規格沒寫的值在工單「規格沒寫或對不上的」列出。
 */
export const SOURCES_M7_TS: Record<string, string> = {
  bodywork_rule: 'CHARACTER 1.4 節（數字）；DATA 第 8 節末「身體療程與生殖器手術」（樣本與載入檢查）；LEWD_SYSTEM 第 9 節（手術要「身體的私密描寫」與「性別流動」都開著）；等於 features/bodywork 的 DEFAULT_BODYWORK_RULE，只有 surgery.requires_tags 多「性別流動」的標籤 tendency:性別流動（照 BOND_QUESTS、LURE_EVENTS、QUESTS「篩選」的 tendency:<標籤> 寫法）',
  'facility_type/sanatorium': 'CHARACTER 1.4 節（蜜腺療養院）；DATA 第 12 節 bodywork 欄位（現在是空物件 {}）',
  'event_scope/bodywork': 'EVENTS 3.1 節（body_change、bodywork_day）；M7-plan 9.4 U（機率 30～50%）；其餘欄位（repeat_days、daily_cap、lost）規格沒寫，暫定',
  event: 'EVENTS 3.1 節（body_change 與 bodywork_day 的 where）；CHARACTER 1.2 節（十四欄的可選值與級數順序）、1.4 節（每一級的身體感覺、手術、每日事件）。ev_bw_ 開頭的 36 筆是這個專案自己寫的短句，只寫身體的感覺與結果',
}

/** M7 聲音（dev/work/M7-audio-data.md；docs/art/AUDIO.md 第 5 節）。 */
export const SOURCES_M7_AUDIO: Record<string, string> = {
  audio_asset: '暫定：docs/art/AUDIO.md 第 5 節的表；M7 只有合成音（Q41），之後換成真的音檔時要寫授權',
  audio_rule: '暫定：DEFAULT_AUDIO_RULE（M7-audio-core）；音量照 Q43，其餘數字暫定',
}

/** M7 暫時狀態（dev/work/M7-engine-B.md；dev/adr/0038）。 */
export const SOURCES_M7_CONDITION: Record<string, string> = {
  condition_def: 'EVENTS 2.4.1 節的狀態一覽（66 個名字；text 是效果欄原文）與 2.4 節 habit:<傾向> 那一行；效果寫不出來的那一半用近似（每一列的 approx；對照表見 dev/work/M7-engine-B.md 第 7 節）',
  'battle_status/weak_spot': 'EVENTS 2.4.1 節（知道弱點：下一場戰鬥的第一次攻擊命中 +2）；M7-engine-B',
}

/** DATA-1（dev/work/DATA-1.md）：護衛、嘲諷、潛行三個戰鬥狀態與曝光的接線。數字照欄位表（engine/data/schemas/battle_status.json）的示範，平衡另做。 */
export const SOURCES_DATA1: Record<string, string> = {
  'battle_status/bodyguard': 'COMBAT_SYSTEM 第 4 節「護衛、嘲諷、潛行」；DATA 第 2 節「M7-DD7 加的」；dev/adr/0055；欄位表示範原樣（until source_turn_start、charges 2）；AUDIT-dd2 DD7 格價「護衛一回合 2 格」',
  'battle_status/taunting': 'COMBAT_SYSTEM 第 4 節；DATA 第 2 節；dev/adr/0055；欄位表示範原樣（opposite cloaked）；AUDIT-dd2 DD7 格價「嘲諷一回合 2 格」',
  'battle_status/cloaked': 'COMBAT_SYSTEM 第 4 節；DATA 第 2 節；dev/adr/0055；欄位表示範原樣（breaks_on attack、group:item）；AUDIT-dd2 DD7 格價「潛行一回合 3 格」；M7-DD7「之後要接的」',
  'ability/sk_streamer_expose': 'SKILL_TREES 主播「曝光」：「隱形的敵人被標記之後，也可以被選為目標」→ net.do 在 focused 之前多一筆 unstatus cloaked（DATA-1 DA1）',
}

/** M7-small-7 風格表（dev/work/M7-small-7.md；dev/adr/0063）。 */
export const SOURCES_M7_STYLE: Record<string, string> = {
  style_tag: 'LEWD_SYSTEM 第 2 節的風格表（23 列；id 與名字照表，括號裡的子款寫進 desc；ronin 的名字照表寫「半機娘」）；tendency 照 1.1 節「扮相直接用服裝的風格標籤」與第 2 節「帶流竄 AI 的風格可以成為傾向」：有自己扮相流竄 AI 的 14 個（女僕長……Ａ子）寫 true，ronin 的「鏘！」是身體軸半機娘（tg_cyborg）那一隻，不算。desc 是我們補的一句（原文沒有），只寫個大概',
}

/** 0ew-4：探索規則表（守衛的視線）。 */
export const SOURCES_0EW: Record<string, string> = {
  explore_rule: 'DATA 9.5 節（explore_rule：站崗 3、巡邏 2、黑暗減 1）、SITES 12.5 節「守衛」「被看到」；dev/adr/0111；使用者 2026-12-10（0ew）。數字等於核心 GUARD_SIGHT；safe_loot：SITES 12.5 節（v0.1.7 F2）',
}

/** 0cs-2：線索規則表（線索池）。 */
export const SOURCES_0CS: Record<string, string> = {
  lead_rule: 'dev/work/0cs-2-leads.md「二、格式」「2A 引擎」、SERIES 5 節、DATA 1.2.1；數字（6 格、空 30%、牆報 40%、中間人 150、打聽每天 1、線人 30%、讀橋 20%）都是暫定，等實測調',
}

export const PROVISIONAL_M7_TS: Record<string, string[]> = {
  bodywork_rule: ['surgery.requires_tags 的 tendency:性別流動（標籤 id 這張定）'],
  event_scope: ['bodywork（body_change 0.5、bodywork_day 0.3；repeat_days 1、daily_cap 2、lost drop）'],
  event: ['ev_bw_*（句子都是暫定；形狀類四欄沒有往上往下，各一句；每日事件第 1～35 天分六段）'],
}
