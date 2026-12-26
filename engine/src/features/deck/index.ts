// L6 功能：甲板、構裝、SKIN、腳本（工單 M3-deck；dev/adr/0018 第三節）。
// 甲板在 M3 是一件成品（內容種類 deck：等級、構裝槽、防火牆、RAM 的加值、散熱、選填的 sink_cost 與 invasiveness）：背包裡有那一副才裝得上、裝上不經手術。
// M4-cyber-deck：甲板是腦部的義體。宣告掛點 deck.source（features/cyberware 回答腦裡那一件的數字）；有人掛它時，deckOf 的來源是 租來的 → 掛點的回答（source: implant）
// （沒有背包那一條路），equipDraft 一律回「甲板是腦部的義體，要動手術才裝得上。」、deckView 不再列背包裡的甲板；沒有人掛時行為和 M3 一樣。
//
// 接上核心的地方：
//   內容   deck、construct、skin、deck_rule（id: default，規則的數字：構裝等級的加值、腳本的上限、換一件幾分鐘、RAM 回復的基本值；可以被後載入的包取代）
//   衍生數值 deck_grade、deck_slots、deck_firewall、deck_slots_reserved（基本 0，招牌能力的專屬構裝佔槽，別的功能加 provider）、net_guard、ram_regen（基本 2）；
//         ram_max 與 ram_regen 加甲板的 ram。沒有甲板時前四個是 0（deckOf 說沒有、槽數 0）
//   戰鬥   loadout（內海：武器構裝變成武器、腳本當快取格）、unit.ready（兩個戰場：unit.ext.deck；沒有甲板的人沒有 RAM）、modifier（被動工具的 mods）、onEnd（用掉的腳本）
//   掛點   creation.step（features/creation 宣告）：建角第 9 步的構裝、SKIN、快駭程式與出身白給的那幾類（creation.ts）；report.before：建角那一份報告給的構裝直接裝進槽（0e0，start.ts）
//   效果   deck_rental、deck_kit、deck_script_use、deck_unslot（0km-FU2：別的功能用掉背包裡最後一件構裝時清掉槽上那一格）；都只有內建的來源能給
//   狀態   actor.ext.deck：{ uid?, rental?: { deck }, slots: string[], skin?, scripts: [{ item, qty }], wrecked?: string[] }（只經由報告裡的 actor.ext 變更寫）
// M7-netrun-ext 第一節「帶潛」（lend.ts）：有甲板的人把自己甲板上裝著的幾件構裝借給沒有甲板的隊友（actor.ext.deck.lend = { to, ids }；規則表 carry_slots，暫定 2 槽；報告 deck.lend）。
//   被帶的人的 deckOf 回 source: 'borrowed'（from 是帶的人）：等級、防火牆、RAM 加值照帶的人那一副（一份複本），槽數就是借的槽數，裝著借來的那幾件，不能帶腳本與快駭程式；
//   帶的人自己的 equipped 少借出去的那幾件、capacity 少借出去的槽數。衍生數值（deck_grade、deck_firewall、ram_max）與戰鬥的 unit.ext.deck 都經過 rawDeck／deckOf。
// 0dn「一場的帶潛」（escort.ts；dev/adr/0099）：開戰設定的 origin.ext.escort（核心 BattleEscort）寫了借來的位置時，unit.ready 把它裝到被帶的人（自己沒有甲板）的單位上，
//   只在這一場（actor.ext.deck 不動）；條件 has_deck（現在用得了一副甲板：自己的、租的、腦部的、借的都算）。
// 讀的：k.stats、k.content、k.activity.active（戰鬥、face.net、netrun、dive 進行中不能換）、背包。不 import 別的功能：快駭程式只認內容種類 quickhack 的 id，沒有人定義那個種類時不收。
// 報告（kind action）：deck.equip、deck.install、deck.remove、deck.skin、deck.scripts。
// M4-scene-net：化身的身體（avatar.ts；actor.ext.deck.avatar、報告 deck.avatar、掛點 scene.body 在內海那一層回答化身開著的部位；部位 id 是 addon、tail、tentacle，
//   舊存檔的 extra 由 save.loaded 改寫成 addon，M7-small-2）與 SKIN 的風格與曝露度（skin.ts；
//   衍生數值 skin_exposure、skin_style_value，條件 skin_style、skin_exposure）。改化身要在接入點，潛入中放行（k.activity.allow('dive', 'commit:deck.avatar')）。
// 設施種類多讀一個欄位 avatar（布林；站在 avatar: true 的設施才能改化身的詞條，ready 檢查格式）。
// ready 另外暫時擋只寫分層 use（{ meat, net }）的腳本（0km-FU2：內海的戰鬥還直接讀 use 本身；工單 0km-FU2-net 拿掉）。
// M6-construct：構裝體（class: body；格式 durability、guard_bonus、weapon、needs、repair_fee、repair_coef、traits 四款，佔 2 槽；model.ts）。打爛的記號 actor.ext.deck.wrecked（戰鬥結束時 onEnd 寫，
//   開打時單位的 ext.deck.constructs 那一件多帶 wrecked: true；battle.ts）；修復 deck.body_repair（送修、自己修；站在設施種類帶 construct_shop: true 的地方；原廠修：設施種類帶 construct_factory 的牌子陣列，表價 × factory_mult、當場修好、記 ext.deck.registered；body.ts；規則 deck_rule 的 body_repair）。
// 對外：deckOf、lendDraft／lendBlock、equipDraft／installDraft／removeDraft／skinDraft／scriptsDraft（以及各自的 …Block）、deckView、avatarOf／avatarDraft／avatarBlock、bodyRepairDraft／bodyRepairBlock。

import type { Feature } from '../../core'
import { ContentError } from '../../core'
import { AVATAR_ACTION, avatarBody, avatarFieldProblems, migrateAvatarParts } from './avatar'
import { constructFactoryFieldProblems, constructShopFieldProblems, installBody } from './body'
import { installBattle } from './battle'
import { answerCreation } from './creation'
import { deckKitAfterJoin, npcDeckKit, repairDeckKit } from './npcKit'
import { startSlots } from './start'
import { installEffects } from './effects'
import { installEscort } from './escort'
import { installKinds } from './kinds'
import { answerSubject } from './subject'
import { OWNER } from './model'
import { installSkinLook } from './skin'
import { carryTags } from './lend'
import { installStats } from './stats'

export { IMPLANT_ONLY, equipBlock, equipDraft, installBlock, installDraft, removeBlock, removeDraft, scriptsBlock, scriptsDraft, skinBlock, skinDraft } from './ops'
export { DEFAULT_DECK_RULES, deckRules, extOf as deckExtOf } from './model'
export { UNSLOT_EFFECT as DECK_UNSLOT_EFFECT } from './effects'
export type { ConstructEntry, DeckEntry, DeckExt, DeckRules, DeckSource, ScriptEntry, SkinEntry } from './model'
export { AVATAR_ACTION, AVATAR_FACILITY_FIELD, AVATAR_GENDERS, AVATAR_PARTS, AVATAR_PART_NAME, AVATAR_SAVES_MAX, AVATAR_TEXT_MAX, LEGACY_AVATAR_PARTS, atAccessPoint, atAvatarFacility, avatarBlock, avatarFieldProblems, avatarBody, avatarDraft, avatarOf, migrateAvatarParts, readAvatar } from './avatar'
export type { Avatar, AvatarLook, AvatarOpts, AvatarPart, SavedAvatar } from './avatar'
export { skinExposureOf, skinStyleOf, skinStyleValue, wornSkin } from './skin'
export { deckOf, pieceKind } from './state'
export { lendBlock, lendDraft, lentTo } from './lend'
export type { DeckInfo, Lent, Piece, PieceKind } from './state'
export { BODY_REPAIR_ACTION, CONSTRUCT_FACTORY_FIELD, CONSTRUCT_SHOP_FIELD, atConstructShop, bodyRepairBlock, bodyRepairDraft, bodyRepairPrice, bodyRepairRows, bodySelfDc, bodySelfPrice, constructFactoryFieldProblems, constructShopFieldProblems, factoryHere, wreckedOf } from './body'
export type { BodyRepairRow, RepairHow } from './body'
export { BODY_NEEDS_PATTERN, BODY_SLOTS, BODY_TRAITS, DEFAULT_BODY_REPAIR, bodyRepairProblems, bodyRepairRules } from './model'
export type { BodyRepairRules, BodyTrait, BodyWeaponDef } from './model'
export { deckView } from './view'
export type { DeckCandidate, DeckCell, DeckView } from './view'

/** 掛點 creation.step（features/creation 宣告）與 scene.body（features/scene 宣告）：這裡只認名字與格式，不 import。 */
type AnyHook = (name: string, owner: string, fn: (payload: never) => unknown) => void

export const deckFeature: Feature = {
  id: OWNER,
  install(k) {
    installKinds(k)
    installStats(k)
    installBattle(k)
    installEscort(k)
    installEffects(k)
    installSkinLook(k)
    k.stats.addCheckTags(OWNER, (state, actor, ctx) => carryTags(k, state, actor, ctx), { late: true }) // carry：帶潛中、人在內海（lend.ts；M7-tuning-engine）
    installBody(k)
    // 改化身：潛入中放行（接入點的限制在 avatarBlock；網內的行程與戰鬥由各自的活動擋）
    k.activity.allow('dive', `commit:${AVATAR_ACTION}`, OWNER)
    // 成人場景問身體（M4-scene-net）：內海那一層回答化身開著的部位（不給敏感度的修正，P42）；現實那一層不回答
    ;(k.hooks.on.bind(k.hooks) as unknown as AnyHook)('scene.body', OWNER, (({ state, actor, layer }: { state: Parameters<typeof avatarBody>[0]; actor: string; layer: string }) => avatarBody(state, actor, layer)) as never)
    // 舊存檔（M7-small-2 SM1）：化身的加裝原本寫 extra，讀檔時改寫成 addon
    k.hooks.on('save.loaded', OWNER, ({ state }) => migrateAvatarParts(state))
    // 生圖的人物資料（M7-image-subjects）：有化身的人一條
    k.hooks.on('image.subject', 'deck', ({ state, subject }) => answerSubject(state, subject))
    // 建角的第 9 步（M4-creation-body）：構裝、SKIN、快駭程式（掛點 creation.step 由 features/creation 宣告，這裡只認名字）
    ;(k.hooks.on.bind(k.hooks) as unknown as AnyHook)('creation.step', OWNER, ((p: Parameters<typeof answerCreation>[1]) => answerCreation(k, p)) as never)
    // 0e0：開局給的構裝直接裝進甲板的槽（建角那一份報告送出之前；start.ts）
    k.hooks.on('report.before', OWNER, ({ state, draft }) => startSlots(k, state, draft))
    // 夥伴進名冊時帶著的構裝（npc.kit；npcKit.ts）
    k.hooks.on('report.before', OWNER, ({ state, draft }) => npcDeckKit(k, state, draft))
    k.hooks.on('report.after', OWNER, ({ state, report }) => deckKitAfterJoin(k, state, report.changes))
    k.hooks.on('save.loaded', OWNER, ({ state }) => repairDeckKit(k, state))
  },

  // 設施種類多讀一個欄位 avatar（布林）：站在 avatar: true 的設施（SKIN 店）才能改化身的詞條（M6-fix-carry W90）；格式不對載入時擋下
  ready(k) {
    const problems = [...avatarFieldProblems(k), ...constructShopFieldProblems(k), ...constructFactoryFieldProblems(k)]
    if (problems.length > 0) throw new ContentError(problems)
  },
}
