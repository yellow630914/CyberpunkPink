// 暫定預設（M7-engine-followups-4；import-plan T1～T4 的 (c)；dev/adr/0035）。
// 設計書還沒有這一欄的物品、設計圖、零件，先用這些數字進包，**待平衡**：validate 收下沒寫的欄位，存進登錄表的那一份由各種類的 fill 補上（ContentKindDef.fill），
// 功能讀到的一定有值。只補沒寫的鍵；匯出世界包照包裡原樣（studio 的 exportPack 讀包），補的值不會寫回去。
// 數字的來由：等級基準照 ITEMS 1.3 節（I 150、II 500、III 1,600、IV 6,000；V 不賣，這裡暫定 20,000）；大小照 EQUIPMENT 6.1 節的例子；其餘是保守的中間值。
// 合法性不是暫定數字：沒寫的照 ITEMS 1.1 節照等級推（生體件、外皮與服裝的例外、防掃描怎麼認），規則在 legal.ts（M7-small-10，dev/adr/0065；服裝 M7-small-11，dev/adr/0066；原本一律 free）。

import { blueprintDefaultLegal, itemDefaultLegal, partDefaultLegal } from './legal'

/** 等級（沒寫是 I 級） */
export const PROVISIONAL_GRADE = 1
/** 等級基準（ITEMS 1.3 節）：I～V */
export const PROVISIONAL_GRADE_BASE: readonly number[] = [150, 500, 1600, 6000, 20000]
/** 物品的大小（藏匿用，EQUIPMENT 6.1 節）：藥、消耗品、彈藥、零件、設計圖是 0；其餘 1 */
export const PROVISIONAL_ITEM_SIZE: Readonly<Record<string, number>> = { drug: 0, consumable: 0, ammo: 0, part: 0, blueprint: 0 }
export const PROVISIONAL_ITEM_SIZE_OTHER = 1
/** 武器設計圖的大小照武器類（EQUIPMENT 6.1 節：手槍、短刀 1，衝鋒槍 2，步槍、霰彈槍 3，狙擊槍、重武器 4）；查不到的類 1 */
export const PROVISIONAL_WEAPON_SIZE: Readonly<Record<string, number>> = {
  melee: 1, pistol: 1, smg: 2, shotgun: 3, rifle: 3, sniper: 4, lmg: 4, heavy: 4, neural_gun: 1, neural_melee: 1, whip: 1, jam: 1,
}
/** 武器設計圖帶在哪裡照武器類：近戰類 melee、手槍類 side、其餘 main */
export const PROVISIONAL_WEAPON_CARRY: Readonly<Record<string, string>> = {
  melee: 'melee', neural_melee: 'melee', whip: 'melee', pistol: 'side', neural_gun: 'side', jam: 'side',
}
/** 設計圖：武器重 1、護甲大小 2 重 2（示意資料的護甲是 2、2.5）；義體的侵入度 light、沉溺成本 2 */
export const PROVISIONAL_BLUEPRINT = { weapon_weight: 1, armor_size: 2, armor_weight: 2, invasiveness: 'light', sink_cost: 2 } as const
/** 零件：重 0.2、大小 0、新品、沒有數字 */
export const PROVISIONAL_PART = { weight: 0.2, size: 0, state: 'new' } as const

const gradeOf = (e: Record<string, unknown>): number => (typeof e.grade === 'number' && e.grade >= 1 && e.grade <= 5 ? Math.floor(e.grade) : PROVISIONAL_GRADE)
const missing = (e: Record<string, unknown>, key: string): boolean => e[key] === undefined

/** 物品：desc 空字串、等級、大小（照大類）、合法性（服裝自由，其餘照等級；legal.ts）。 */
export function fillItem(e: Record<string, unknown>): void {
  if (missing(e, 'desc')) e.desc = ''
  if (missing(e, 'grade')) e.grade = PROVISIONAL_GRADE
  if (missing(e, 'size')) e.size = PROVISIONAL_ITEM_SIZE[e.category as string] ?? PROVISIONAL_ITEM_SIZE_OTHER
  if (missing(e, 'legal')) e.legal = itemDefaultLegal(e)
}

/** 設計圖：desc 空字串、等級、合法性（槽全是生體的與服裝——護甲設計圖的基礎護甲 0——自由，其餘照等級；legal.ts）、授權價（等級基準 × 2）、可選的槽（空）；武器的大小、重量、帶在哪裡；護甲的大小、重量；義體的侵入度、沉溺成本。 */
export function fillBlueprint(e: Record<string, unknown>): void {
  if (missing(e, 'desc')) e.desc = ''
  if (missing(e, 'grade')) e.grade = PROVISIONAL_GRADE
  if (missing(e, 'legal')) e.legal = blueprintDefaultLegal(e)
  if (missing(e, 'price')) e.price = PROVISIONAL_GRADE_BASE[gradeOf(e) - 1]! * 2
  if (missing(e, 'optional')) e.optional = []
  const cls = typeof e.class === 'string' ? e.class : ''
  if (e.kind === 'weapon') {
    if (missing(e, 'size')) e.size = PROVISIONAL_WEAPON_SIZE[cls] ?? 1
    if (missing(e, 'weight')) e.weight = PROVISIONAL_BLUEPRINT.weapon_weight
    if (missing(e, 'carry')) e.carry = PROVISIONAL_WEAPON_CARRY[cls] ?? 'main'
  } else if (e.kind === 'armor') {
    if (missing(e, 'size')) e.size = PROVISIONAL_BLUEPRINT.armor_size
    if (missing(e, 'weight')) e.weight = PROVISIONAL_BLUEPRINT.armor_weight
  } else if (e.kind === 'cyberware') {
    if (missing(e, 'invasiveness')) e.invasiveness = PROVISIONAL_BLUEPRINT.invasiveness
    if (missing(e, 'sink_cost')) e.sink_cost = PROVISIONAL_BLUEPRINT.sink_cost
  }
}

/** 零件：等級、合法性（生體件與沒帶防掃描的外皮自由，其餘照等級；legal.ts）、目錄價（等級基準）、重量、大小、狀態、數字（空）。 */
export function fillPart(e: Record<string, unknown>): void {
  if (missing(e, 'grade')) e.grade = PROVISIONAL_GRADE
  if (missing(e, 'legal')) e.legal = partDefaultLegal(e)
  if (missing(e, 'price')) e.price = PROVISIONAL_GRADE_BASE[gradeOf(e) - 1]!
  if (missing(e, 'weight')) e.weight = PROVISIONAL_PART.weight
  if (missing(e, 'size')) e.size = PROVISIONAL_PART.size
  if (missing(e, 'state')) e.state = PROVISIONAL_PART.state
  if (missing(e, 'stats')) e.stats = {}
}
