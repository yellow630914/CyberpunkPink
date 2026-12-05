// L4 規則核心：M7-tuning-engine 新認得的幾個標籤（dev/adr/0059；LEWD_SYSTEM 第 4 節的十一條；CHARACTER 4.5 節的標籤表）。
// 放在一起是因為它們都是「功能之間只用名字接」的約定：發的人與讀的人各自 import 這裡的常數，不互相 import。
//
// 檢定的情境標籤（被動效果 { check: { tags } } 對得上；k.stats.addCheckTags 發，或檢定自己帶）：
//   watched            有人在看（核心照掛點 audience 發；成人場景、直播、戰鬥的圍觀……；core/rules/audience.ts）
//   audience:1／audience:2   觀眾的級距 1、2 以上（累加式：級距 2 同時發兩個；core/rules/audience.ts 的 audienceTags）
//   carry              借槽中的帶潛與被帶潛、人在內海（features/deck 發）
//   mech               開著機甲（features/mech 發，戰鬥裡）
// 抵抗的標籤（RESIST_TAGS 那一套，見 core/battle/rules.ts；被打的人的抵抗加減）：
//   resist_lure        抵抗誘惑與勸降（沉溺的分段、冰后）：勸降 persuade 由核心的 RESIST_TAGS 對；誘惑攻擊 tease 先由 features/combat 對（mech-a 做完後搬進 RESIST_TAGS）
//   resist_lace        抵抗粉蕾絲（冰后）：對手帶 lace:pink 時，自己擲的豁免（core/kernel.ts）與它對你防守值的檢定（features/combat）帶
// 單位標籤（被動效果 { unit_tag } 給；開打時加到戰鬥單位上，戰鬥外由讀的人問 k.passives.unitTags）：
//   no_intimacy_anchor 成人場景結算的沉溺變化是負的就改成 0（features/scene 的 planSink 讀）
//   afterglow_none     餘韻的正面效果一律不算（優先於 afterglow_double；features/tuning 的戰鬥修正先抵掉，之後搬進核心的 afterglowPer）

export const WATCHED_TAG = 'watched'
/** 觀眾級距的標籤前綴：audience:1、audience:2。 */
export const AUDIENCE_TAG_PREFIX = 'audience:'
export const CARRY_TAG = 'carry'
export const MECH_TAG = 'mech'
export const RESIST_LURE = 'resist_lure'
export const RESIST_LACE = 'resist_lace'
/** 粉蕾絲（ENEMIES 4.5 節）：戰鬥單位帶這個標籤。 */
export const LACE_PINK_TAG = 'lace:pink'
/** 誘惑攻擊的檢定帶的標籤（features/abilities 的 tease）。 */
export const TEASE_TAG = 'tease'
export const NO_INTIMACY_ANCHOR = 'no_intimacy_anchor'
export const AFTERGLOW_NONE = 'afterglow_none'
