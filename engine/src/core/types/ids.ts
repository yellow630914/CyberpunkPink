// L0 型別：屬性、基本功與各種 id。只有型別與常數，不匯入任何東西。

/** 六屬性的 id（DATA 第 1 節）。 */
export const ATTR_IDS = ['body', 'reflex', 'tech', 'intellect', 'resolve', 'charm'] as const
export type AttrId = (typeof ATTR_IDS)[number]

/** 基本功的 id。清單是資料（data/rules/skills.json），核心不寫死。 */
export type SkillId = string

/** 等級 I～V，寫成 1～5（DATA 第 1 節）。 */
export type Grade = 1 | 2 | 3 | 4 | 5

export type ActorId = string
export type ReportId = string

/** 性別的五個值（DATA 第 1 節；CHARACTER 1.1 節）。TS 只有男跨女一種，id 是 trans_f（2026-11-22 定案：拿掉 trans_m）。 */
export const GENDER_IDS = ['female', 'male', 'femboy', 'trans_f', 'futa'] as const
export type GenderId = (typeof GENDER_IDS)[number]

/**
 * NPC 的身分類（NPC_SYSTEM 第 1 節：街坊、行者、職員）。npcs 的 NPC_KINDS 就是這一份；
 * 放在核心是為了掛點 npc.spawn 的 gen 能在核心驗格式（M7-small-6；dev/adr/0062）。
 */
export const NPC_KIND_IDS = ['citizen', 'runner', 'staff'] as const
export type NpcKindId = (typeof NPC_KIND_IDS)[number]
