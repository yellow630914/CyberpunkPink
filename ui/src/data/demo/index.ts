import type { ContentEntry, ContentPack, Feature, GridKernel } from '@engine/src'
import { CORE_PACK } from '@engine/data'
import { planArrive } from '@engine/src/features/world'
import { demoStart, legacyFacilityAt, blockIdOf, stationMarkerOf, worldContent } from './world'
import { transitContent } from './transit'
import { eventContent } from './events'
import { commissionContent, demoCommissionFeature } from './commission'
import { sceneContent } from './scene'
import { lifeContent } from './life'
import { peopleContent } from './people'
import { netContent } from './net'
import { bodyContent } from './body'
import { craftContent } from './craft'
import { creationContent, withDemoLooks } from './creation'
import { contractContent } from './contract'
import { curtainContent, CURTAIN_BLOCK, CURTAIN_DISTRICT } from './curtain'
import { partsContent } from './parts'
import { auctionContent } from './auction'
import { mediaContent } from './media'
import { channelContent } from './channel'
import { liveContent } from './live'
import { opinionContent, demoOpinionFeature } from './opinion'
import { homeContent } from './home'
import { mechContent } from './mech'
import { questContent } from './quest'
import { sitesContent } from './sites'
import { outsideContent, OUTSIDE_BLOCKS, OUTSIDE_DISTRICT } from './outside'
import { evergleamContent } from './evergleam'
import { vehiclesContent } from './vehicles'
import { abilityContent } from './abilities'
import { loreContent } from './lore'

/**
 * 示意世界包（dev/work/M2-plan.md 使用者定案第 5 項）：引擎不再匯入內容，畫面接上引擎之後城市是空的，
 * 所以介面把自己的假資料整理成一份內容包，開新局時由 stores/engine.ts 載入。**不放進 engine/data**；
 * 正式內容匯入時整包換掉。測試不用它（測試自帶最小假資料）。
 *
 * 格式：就是引擎的 ContentPack（區、街區與版面、設施、路線、事件與範圍），一種內容一個檔：
 *   world.ts 區、街區、版面、設施種類　　transit.ts 路線與計程車的規則　　events.ts 事件的範圍與事件
 *   commission.ts 中間人與委託的類型　　life.ts 商店與貨、打工、住處（M2-ui-life）　　market.ts 區的行情　　scene.ts 成人場景的體位、夜課技能、道具、標籤與兩場示範的場景
 * net.ts 甲板、構裝、SKIN、腳本與開局送的那一份（M3-ui-deck）。
 * people.ts 固定 NPC（用 engine/data 已有的 id）、每區的生成規則與名字池、開局的名冊與候選人（M2-ui-people）。
 * body.ts 義體（橋、七件義體與零件、怪癖）、藥、開局的身體（M4-ui-body）。
 * craft.ts 設計圖、零件、怪癖、授權書與三種做的地方（M4-ui-craft）。
 * creation.ts 生命軌跡的條目與傾向標籤、出身白給的（withDemoOrigins）、買得到的橋與衣服、建角第 6 與第 9 步的清單（M4-ui-creation）。
 * contract.ts 阿音、範圍 contract 的觸發點與幾件示意事件、「主角是持約人」的開局 demoHolderChanges（M4-contract-holder）；
 *   M4-ui-contract 補：「主角是契約人」的開局 demoBoundChanges、三件指令事件、流竄 AI 與兩件蠱惑事件、牠的吻、調校靜水與聚光、可以請教的老何。
 * curtain.ts 簾後館：簾口設施與去處、兩個夜（兩種文化）、雙形象的敵人與層主、三張表、落幕的戰敗事件（M4-ui-curtain）。
 * parts.ts 未登錄零件：一張小規則表、六筆預設清單、三筆怪癖、委託台的設施種類、教機械的 NPC、開局的好感與大人情（M4-ui-parts）。
 * auction.ts 拍賣行：白槌、十件拍品、五位競標者、寫推薦函的常客、設施種類（M4-ui-auction）。
 * media.ts 媒體：內建錄影的義眼設計圖、一場小戰鬥；開局選項「錄影的義眼」（M5-ui-media）。
 * channel.ts 頻道：兩件帶 studio 欄位的設備、一件會給贊助的事件；開局選項「頻道」（M5-ui-channel）。
 * live.ts 直播：五條直播目標（stream_goal）；三個模板用引擎的預設（M5-ui-live）。
 * home.ts 家園：四號塔的單位一級與二級兩張版面（special_map，kind home）、十幾件家具（item.furniture）；開局選項「開好的家」（M5-ui-home）。
 * mech.ts 機甲：女武神的骨架、三把機甲武器、機師的敵人與一場「徒步小隊對女武神」的遭遇；開局選項「機甲的示範戰鬥」（M6-ui-mech）。
 * opinion.ts 輿論：一個議題、兩個公關對手、一件三階段主面是輿論的委託（M5-ui-opinion）。
 * quest.ts 任務線：何伯的鑰匙（npc 開頭、check、choice＋combat、互斥、dress、mech_grant 結局）、阿蓮的訂貨、牆報的零工；開局選項「示意任務線」（M6-ui-quest）。
 * sites.ts 垃圾滑道（任務區域，三層、黑、離開後重擺）、四號塔的設備層（要地，兩層、兩個入口：一個要旗標）、一張兩層的固定子網與它的潛網點（M6-ui-sites）。
 * outside.ts 牆外：網內的蚌殼市與暗礁的水道口（兩個網內街區）、沉船帶／深海要的物品與規則表點名但 engine/data 還沒有的敵人（海域、暗礁的事件、渡口 ns_wall_ferry 用 engine/data 的）、一個關係群落（門町）；wreck_rule、deep_rule 以 engine/data 的 default 為底只填物品；開局選項「示意：沉溺 65」（M6-ui-outside、M6-ui-evergleam）。
 * evergleam.ts 永晝園：前庭的看門人、兩筆示意碎片（歡迎回來廳與湯屋的層主，各帶雙形象）、原點的接待員、沉積用的物品、戰敗事件（純文字版）、一份只改前庭與沉積的規則表；門町的園門在 outside.ts；開局選項「示意：沉溺 65」讓園門開（M6-ui-evergleam）。
 * vehicles.ts 載具：一台街車（示意模式開局給）、一台轎車、兩個改裝、薔薇驛修車廠的車店、只改「哪種設施修得了車」的規則表（M7-gaps-ui）。
 * abilities.ts 示意技能：偽裝（戰鬥外也能開的姿態；引擎還沒有正式的偽裝與入戲內容；M7-deferred-entry）。
 * lore.ts 世界書：七條示意條目（lore_entry；舊的假資料 LORE_DEFAULTS 搬進世界包，M7-ui-workshop-b）。
 * 之後的介面工單往這裡加自己的檔。
 */
export const DEMO_PACK_ID = 'demo_world'

export function demoPack(): ContentPack {
  // 規則表（事件範圍 street 與 transit、計程車的規則 transit_rule……）和引擎的核心包（CORE_PACK）同一個 id 時，後載入的取代前面的
  // （內容種類的 overridable，dev/adr/0017）：示意包放在核心包後面，用自己的機率與公里數表
  // 同一種內容在好幾個檔裡有（物品：成人場景的道具與商店的貨）：把每個檔的接起來，不互相蓋掉
  const merged: Record<string, unknown[]> = {}
  for (const part of [worldContent(), transitContent(), eventContent(), commissionContent(), sceneContent(), lifeContent(), peopleContent(), netContent(), bodyContent(), craftContent(), creationContent(), contractContent(), curtainContent(), partsContent(CORE_PACK.content?.unreg_rule as ContentEntry[] | undefined), auctionContent(), mediaContent(), channelContent(), liveContent(), opinionContent(), homeContent(), mechContent(), questContent(), sitesContent(), outsideContent(), evergleamContent(), vehiclesContent(), abilityContent(), loreContent()] as Array<Record<string, unknown[]>>) {
    for (const [kind, list] of Object.entries(part)) merged[kind] = [...(merged[kind] ?? []), ...list]
  }
  // 外露的義體與風格寫在設計圖與物品自己的欄位上（引擎的建角外觀讀它們）
  withDemoLooks(merged)
  // 簾口的街區放在「地下層」底下（區的內容是整筆的，這裡把它的街區清單接上一塊）
  merged.district = (merged.district ?? []).map(d => ((d as { id?: string }).id === CURTAIN_DISTRICT ? { ...(d as object), blocks: [...(((d as { blocks?: string[] }).blocks) ?? []), CURTAIN_BLOCK, ...(CURTAIN_DISTRICT === OUTSIDE_DISTRICT ? OUTSIDE_BLOCKS : [])] } : d))
  return { id: DEMO_PACK_ID, content: merged as unknown as ContentPack['content'] }
}

/**
 * 開新局站在哪：四號塔的屋頂晾衣場。用 game.new 掛點給變更（開局那一份報告裡），不另外開一份「到了」的報告。
 * 這是介面端的小功能，只用引擎公開的 planArrive；測試不裝它。
 */
export function demoStartFeature(): Feature {
  return {
    id: 'demo_start',
    install(kernel) {
      demoCommissionFeature().install(kernel)
      demoOpinionFeature().install(kernel)
      const k = kernel as unknown as GridKernel
      k.hooks.on('game.new', 'demo_start', ({ state }) => {
        const start = demoStart()
        return planArrive(k, state, start.block, start.at).changes
      })
    },
  }
}

export { demoPeopleChanges } from './people'
export { demoHolderChanges, demoBoundChanges, DEMO_HOLDER_NPC, DEMO_TEACHER_NPC, DEMO_AI, DEMO_STILL } from './contract'
export { demoNetChanges, DEMO_DECK, DEMO_DECK_UID, DEMO_SCRIPT } from './net'
export { demoBodyChanges, DEMO_START_SINK } from './body'
export { demoCraftChanges } from './craft'
export { DEMO_STREAM_GOALS } from './live'
export { withDemoOrigins, withDemoLooks, BLUEPRINT_LOOK, ITEM_STYLE, SUGGESTED, DAILY_WEAR } from './creation'
export type { CyberLook } from './creation'
export { DEMO_SCENES, demoSceneChanges } from './scene'
export { CURTAIN_BLOCK, CURTAIN_SITE, CURTAIN_NIGHTS, CURTAIN_CULTURES, demoCurtainChanges } from './curtain'
export { demoPartsChanges, DEMO_TUTOR_NPC, DEMO_WINDOW_FACTION } from './parts'
export { demoChannelChanges, DEMO_MIC, DEMO_LIGHT, DEMO_SPONSOR, DEMO_SPONSOR_EVENT } from './channel'
export { demoMediaChanges, DEMO_REC_EYE, DEMO_REC_EYE_UID, DEMO_REC_ENCOUNTER, DEMO_FOOTAGE_FACTION } from './media'
export { demoAuctionChanges, demoAuctionRefEffect, AUCTION_HOUSE, AUCTION_REF_NPC } from './auction'
export type { DemoScene } from './scene'
export { demoStart, legacyFacilityAt, blockIdOf, stationMarkerOf }
export { DEMO_MECH_ENCOUNTER, DEMO_MECH_FRAME, DEMO_OWN_FRAME, demoMechOwnChanges } from './mech'
export { demoHomeChanges, HOME_RESIDENCE } from './home'
export { demoVehicleChanges, DEMO_STREET, DEMO_SEDAN, DEMO_VEHICLE_SHOP } from './vehicles'
export { DEMO_OP_OFFER, DEMO_TOPIC, DEMO_FOES, DEMO_OP_COMMISSION } from './opinion'
export { EVERGLEAM_DEMO_FOES } from './evergleam'
export { demoSinkChanges, DEMO_WALL_SINK, DEMO_DOOR_SINK, CLAM_SITE, REEF_SITE, FERRY_SITE, COLONY_SITE, CLAM_BLOCK, REEF_BLOCK } from './outside'
export { CHUTE_AREA, PLANT_SITE, PLANT_KEY_FLAG, VAULT_NET, VAULT_NET_SITE, DEMO_LIGHT_ITEMS } from './sites'
export { demoQuestChanges, DEMO_QUEST_ON, DEMO_QUEST_HEBO, DEMO_QUEST_LIAN, DEMO_QUEST_BOARD, DEMO_SCARF } from './quest'
