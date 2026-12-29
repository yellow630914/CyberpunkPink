/**
 * 裝備分頁與背包的整理：把引擎的狀態（身上四層、背包、內容）整理成畫面要的列。純函式，只整理與排序。
 * 不判斷能不能穿、不算護甲、不算藏匿量、不算快取格的格數：這些一律由 store 問引擎（stores/engine.ts 的 gear）。
 * 這裡的表只有「名字」「圖標」「分類」這類顯示用的對照。
 */
import type { ItemEntry, ItemStack } from '@engine/src'
import { partTypeName } from '@engine/src'
import type { BattleWeapon } from '@engine/src'
import type { BlueprintEntry, Gear, PartEntry } from '@engine/src/features/gear'
import { ACCESSORY_SLOTS, CARRY_SLOTS, WEAR_SLOTS } from '@engine/src/features/gear'
import type { Grade } from '../data/types'
import { brandName, categoryName, plainName } from './displayName'
import { nameWithAlias } from './toyView'
import { partIcon } from './craftView'

/** 物品格要的最小資料（ItemSlot 讀這幾個欄位）。 */
export interface SlotItem {
  id: string
  name: string
  grade: Grade
  icon?: string
  l2?: string
  unique?: boolean
  legality?: string
}

/** 查內容用的介面（store 提供；測試也可以自己給）。 */
export interface GearLookup {
  blueprint(id: string): BlueprintEntry | undefined
  item(id: string): ItemEntry | undefined
  part(id: string): PartEntry | undefined
  /** 背包裡這一疊是哪個零件（引擎的 stackPart：內嵌的未登錄零件、帶二手狀態的拆下來的件）；沒給就只查 part(id) */
  stackPart?(stack: ItemStack): PartEntry | undefined
  /** 這一件能不能放進快取格：不能就是引擎的原因（一句話），能是 null。規則在引擎（features/gear 的 quickBlock），這裡不留表 */
  quickBlock(id: string): string | null
  /** 外套扣上時被蓋住的穿著格（引擎的 styleOf 說看不到的那幾格；沒給就是沒有被蓋住的） */
  covered?(): readonly string[]
  /** 風格標籤的名字（引擎內容的傾向標籤；沒給就顯示標籤 id） */
  styleName?(id: string): string
  /** 背包裡不是物品、設計圖、零件的疊（SKIN、構裝、快駭、甲板）：是哪一種與名字；沒給或不是就是 undefined（FIX-wear 0f） */
  other?(id: string): { kind: OtherKind; name: string; grade?: Grade; legal?: string } | undefined
}

/** 引擎裡「背包種類」但不是物品的幾種：各有自己的畫面（內海分頁的 SKIN 與構裝、甲板）。 */
export type OtherKind = 'skin' | 'construct' | 'quickhack' | 'deck'
const OTHER_KINDS: readonly OtherKind[] = ['skin', 'construct', 'quickhack', 'deck']

/**
 * 給查內容的介面補上「其他背包種類」的名字（SKIN、構裝、快駭、甲板；用 store 的 contentName 查，不寫規則）。
 * 背包與裝備分頁用它：SKIN 不列在背包裡（它是內海分頁的 SKIN 收藏），構裝等顯示成名字，不再是代碼。
 */
export function withOtherKinds(look: GearLookup, nameOf: (kind: string, id: string) => string | undefined, constructOf?: (id: string) => { grade?: number; legal?: string } | undefined): GearLookup {
  return {
    ...look,
    other: (id) => {
      for (const kind of OTHER_KINDS) {
        let name: string | undefined
        try { name = nameOf(kind, id) } catch { name = undefined }
        if (!name) continue
        // 構裝的等級與合法性是內容上寫的（0ip-B：背包裡不再一律 I 級、自由）；其他種類沒有
        const c = kind === 'construct' || kind === 'quickhack' ? constructOf?.(id) : undefined
        return { kind, name, ...(c?.grade !== undefined ? { grade: clampGrade(c.grade) } : {}), ...(c?.legal !== undefined ? { legal: c.legal } : {}) }
      }
      return undefined
    },
  }
}

/**
 * 一個內容 id 的等級（背包與商店同一個來源）：物品、零件、設計圖、構裝（withOtherKinds 補的）照內容寫的；查不到是 undefined。
 * 0ir：商店「賣」分頁的構裝一律寫 I，是因為只查了物品表。
 */
export function gradeOfId(look: GearLookup, id: string): number | undefined {
  const g = look.item(id)?.grade ?? look.part(id)?.grade ?? look.blueprint(id)?.grade ?? look.other?.(id)?.grade
  return typeof g === 'number' ? clampGrade(g) : undefined
}

/** 背包裡看得到的疊：SKIN 另外收在內海分頁的 SKIN 收藏，不列在背包。 */
const inBag = (look: GearLookup, stack: ItemStack): boolean => look.other?.(stack.id)?.kind !== 'skin'

/**
 * 這件物品能穿在哪裡（只看內容上寫的）：寫了 covers 的服裝穿在穿著格；標籤 acc:leg、acc:neck 的服裝（襪）和飾品戴在飾品格。
 * 能不能穿、為什麼不能由引擎回答（equipBlock）；這裡只決定它屬於哪一組格子（FIX-wear 0g）。
 */
export function wearGroupOf(item: ItemEntry | undefined): 'worn' | 'acc' | null {
  if (!item) return null
  if (item.category === 'accessory') return 'acc'
  // 攝影臂（工具、camera: 'arm'）戴在飾品的通用格（引擎的 wearsOnAccessorySlot；0ih：以前這裡沒算它，通用格選不到、背包也沒有「穿上」）
  if ((item as { camera?: unknown }).camera === 'arm') return 'acc'
  if (item.category !== 'clothing') return null
  if (Array.isArray(item.covers) && item.covers.length > 0) return 'worn'
  return (item.tags ?? []).some((t) => t === 'acc:leg' || t === 'acc:neck') ? 'acc' : null
}

/** 背包裡那一疊的風格（實例資料 data.style 一個、data.styles 多個）；沒有是空的 */
export function stackStyles(stack: ItemStack): string[] {
  const d = stack.data as Record<string, unknown> | undefined
  if (Array.isArray(d?.styles)) return d.styles.filter((x): x is string => typeof x === 'string')
  return typeof d?.style === 'string' ? [d.style] : []
}
/** 名字後面接風格：一夜限定（女僕）；多個用、隔開 */
export function styledName(look: GearLookup, name: string, stack: ItemStack): string {
  const st = stackStyles(stack)
  return st.length ? `${name}（${st.map((x) => look.styleName?.(x) ?? x).join('、')}）` : name
}

export type GearGroupId = 'worn' | 'acc' | 'carry'

const clampGrade = (n: unknown): Grade => (typeof n === 'number' && n >= 1 && n <= 5 ? (Math.floor(n) as Grade) : 1)

/** 合法性的名字（引擎給的是 free、register、permit、banned）。 */
export const LEGAL_NAMES: Record<string, string> = { free: '自由', register: '登記', permit: '許可', banned: '違禁' }
export const legalName = (legal: string | undefined): string => LEGAL_NAMES[legal ?? ''] ?? '自由'

// ---- 欄位 ----

export interface SlotMeta { name: string; icon: string }
/** 欄位的名字與通用圖標（空格用）。 */
export const SLOT_META: Record<string, SlotMeta> = {
  head: { name: '頭部', icon: 'ic-slot_head' }, face: { name: '面部', icon: 'ic-slot_face' },
  upper: { name: '上身', icon: 'ic-slot_top' }, lower: { name: '下身', icon: 'ic-slot_bottom' },
  outer: { name: '外套', icon: 'ic-slot_coat' }, armor: { name: '護甲', icon: 'ic-slot_armor' },
  hands: { name: '手', icon: 'ic-slot_hands' }, shoes: { name: '鞋', icon: 'ic-slot_shoes' },
  underwear_top: { name: '內衣', icon: 'ic-slot_bra' }, underwear_bottom: { name: '內褲', icon: 'ic-slot_panties' },
  neck: { name: '頸', icon: 'ic-acc_neck' }, leg: { name: '腿', icon: 'ic-acc_leg' },
  any1: { name: '通用', icon: 'ic-acc_ring' }, any2: { name: '通用', icon: 'ic-acc_ring' }, any3: { name: '通用', icon: 'ic-acc_ring' },
  main: { name: '主武器', icon: 'ic-carry_main' }, side: { name: '副武器', icon: 'ic-carry_side' }, melee: { name: '近戰', icon: 'ic-carry_melee' },
}
/** 義體的部位（blueprint.slot） */
const BODY_SLOT_NAMES: Record<string, string> = { bridge: '橋', brain: '腦', eye: '眼', ear_throat: '耳喉', torso: '軀幹', skin: '外皮', arm: '手臂', leg: '腿', intimate: '私處',
  // 建角「身上已經有的」列的是義體裝在哪個部位（cyberware 的 PartId：左右分開），不是設計圖的槽（0ih：寫成「義體・未命名」）
  arm_l: '左臂', arm_r: '右臂', leg_l: '左腿', leg_r: '右腿' }
export const slotName = (slot: string): string => SLOT_META[slot]?.name ?? plainName(slot, BODY_SLOT_NAMES)

export const GROUP_TITLES: Record<GearGroupId, string> = { worn: '穿著', acc: '飾品', carry: '攜帶' }
const GROUP_SLOT_IDS: Record<GearGroupId, readonly string[]> = { worn: WEAR_SLOTS, acc: ACCESSORY_SLOTS, carry: CARRY_SLOTS }

// ---- 物品的樣子 ----

const ACC_ICON: Record<string, string> = { neck: 'ic-acc_neck', leg: 'ic-acc_leg' }

/** 名字尾巴的等級記號（「急救凝膠 I」）和等級徽章重複時拿掉，只留徽章 */
export function withoutGradeMark(name: string, grade: number | undefined): string {
  const roman = ['', 'I', 'II', 'III', 'IV', 'V'][grade ?? 0]
  if (!roman) return name
  const m = name.match(/^(.*\S)\s+(I|II|III|IV|V)$/)
  return m && m[2] === roman ? m[1]! : name
}
/** 資料的類別不準時（類別是「消耗品」但不是吃用的東西）逐件指定圖標；顯示用，資料修正後可以拿掉（0ao 報告） */
const ITEM_ICON: Readonly<Record<string, string>> = {
  it_burner_phone: 'ic-tool', it_lifesize_standee: 'ic-tool', it_noise_pack: 'ic-net_tool', it_honey_elixir_can: 'ic-fac_gas',
  it_scout_drone_paper_crane_1: 'ic-fac_construct', it_scout_drone_paper_crane_2: 'ic-fac_construct',
  it_smoke_1: 'ic-ammo', it_smoke_2: 'ic-ammo', it_smoke_3: 'ic-ammo',
  // 證件與文件用寫了字的那張圖，錄下來的紀錄用帶子
  it_fake_id: 'ic-part_skin', it_quest_service_sheet_copy: 'ic-part_skin', it_quest_admin_credential: 'ic-net_hack', it_quest_oldnet_map: 'ic-bp',
  it_quest_cockpit_log: 'ic-footage', it_quest_b2_culture_log: 'ic-footage',
}
/** 照標籤指定的（類別只寫「消耗品」「工具」「雜物」、但看得出是什麼的東西） */
const TAG_ICON: ReadonlyArray<readonly [string, string]> = [
  ['drone', 'ic-fac_construct'], ['key', 'ic-net_hack'], ['throwable', 'ic-ammo'], ['script', 'ic-net_tool'], ['restraint', 'ic-tool'], ['light', 'ic-tool'],
  ['license', 'ic-part_skin'], ['medkit', 'ic-consumable'], ['food', 'ic-fac_food'],
]

/** 一件東西的第 2 層圖標（引擎的內容沒有第 3 層圖標，退回第 2 層）。 */
function iconOf(kind: string, bp?: BlueprintEntry, item?: ItemEntry): string {
  if (item && ITEM_ICON[item.id]) return ITEM_ICON[item.id]!
  if (bp?.kind === 'weapon') return SLOT_META[bp.carry ?? '']?.icon ?? 'ic-carry_side'
  if (bp?.kind === 'armor') return SLOT_META[bp.covers?.[0] ?? '']?.icon ?? 'ic-slot_armor'
  if (bp?.kind === 'cyberware' && bp.slot) return `ic-cw_${bp.slot.replace('_', '')}`   // ear_throat 的圖叫 ic-cw_earthroat
  if (kind === 'blueprint') return 'ic-bp'
  if (kind === 'accessory' || kind === 'clothing') {
    const t = item?.tags?.find((x) => x.startsWith('acc:'))?.slice(4) ?? ''
    // 服裝：依部位（寫了 covers 的取第一格；連身的衣服用上身）。襪沒有 covers，戴在腿的飾品格
    if (kind === 'clothing') return ACC_ICON[t] ?? SLOT_META[item?.covers?.[0] ?? '']?.icon ?? 'ic-slot_top'
    return ACC_ICON[t] ?? 'ic-acc_ring'
  }
  if (kind === 'consumable' || kind === 'tool' || kind === 'misc') {
    const byTag = TAG_ICON.find(([t]) => item?.tags?.includes(t))
    if (byTag) return byTag[1]
  }
  const furniture = (item as { furniture?: { function?: string | string[] } } | undefined)?.furniture
  if (furniture) return [furniture.function].flat().includes('bed') ? 'ic-fac_hotel' : 'ic-fac_furniture'
  if (kind === 'tool') return 'ic-tool'
  if (kind === 'ammo') return 'ic-ammo'
  if (kind === 'toy') return 'ic-adult'
  if (kind === 'drug') return 'ic-drug'
  if (kind === 'skin') return 'ic-skin'
  if (kind === 'construct' || kind === 'quickhack') return 'ic-net_tool'
  if (kind === 'deck') return 'ic-cw_brain'
  if (kind === 'cargo') return 'ic-cargo'
  // 吃的喝的（汽水、咖啡、便當；貿易類別 food）用餐點圖，不用急救箱的消耗品圖（0hd）
  if (kind === 'consumable' && (item as { trade_category?: unknown } | undefined)?.trade_category === 'food') return 'ic-fac_food'
  if (kind === 'consumable') return 'ic-consumable'
  return 'ic-unknown'
}

/** 設計圖成品（武器、護甲、義體）的第 2 層圖標（背包與商店同一個來源） */
export const productIcon = (bp: BlueprintEntry): string => iconOf(bp.kind, bp)

/** 物品的第 2 層圖標（背包與商店同一個來源）；沒有對應的回 undefined */
export function itemIcon(item: ItemEntry): string | undefined {
  const icon = iconOf(item.category, undefined, item)
  return icon === 'ic-unknown' ? undefined : icon
}

export type BagFilterId = 'all' | 'gear' | 'cyberware' | 'part' | 'blueprint' | 'consumable' | 'material' | 'cargo' | 'misc'
export const BAG_FILTERS: Array<{ id: BagFilterId; name: string }> = [
  { id: 'all', name: '全部' }, { id: 'gear', name: '裝備' }, { id: 'cyberware', name: '義體' }, { id: 'part', name: '零件' }, { id: 'blueprint', name: '設計圖' },
  { id: 'consumable', name: '消耗品' }, { id: 'material', name: '素材' }, { id: 'cargo', name: '貨物' }, { id: 'misc', name: '雜物' },
]
/** 現在還沒有東西的篩選（M4 之前）。 */
export const EMPTY_FILTERS: readonly BagFilterId[] = ['material']

const CATEGORY_FILTER: Record<string, BagFilterId> = {
  weapon: 'gear', armor: 'gear', clothing: 'gear', accessory: 'gear', part: 'part', blueprint: 'blueprint',
  consumable: 'consumable', drug: 'consumable', ammo: 'consumable', cargo: 'cargo', tool: 'misc', toy: 'misc', misc: 'misc',
}
export const CATEGORY_NAMES: Record<string, string> = {
  weapon: '武器', armor: '護甲', clothing: '衣服', accessory: '飾品', part: '零件', blueprint: '設計圖',
  consumable: '消耗品', ammo: '彈藥', cargo: '貨物', tool: '工具', toy: '成人道具', misc: '雜物',
  skin: 'SKIN', construct: '構裝', quickhack: '快駭程式', deck: '甲板',
}
/** 背包裡的一格（一疊）整理後的樣子。 */
export interface BagEntry {
  /** 選取用的鍵：組好的成品用 data.uid，其他用物品的 id */
  key: string
  /** 穿脫時交給引擎的編號：組好的成品是 uid，飾品是物品的 id；其他沒有 */
  what: string | null
  stack: ItemStack
  qty: number
  /** 引擎的種類：weapon、armor、accessory、part、blueprint、consumable…… */
  category: string
  filter: BagFilterId
  /** 白話的類別 */
  type: string
  name: string
  grade: Grade
  brand?: string
  legal: string
  size?: number
  /** 武器與護甲：組好的成品 */
  crafted: boolean
  /** 零件那一疊的零件資料（內嵌的未登錄零件帶名字、說明、怪癖；二手件帶 state）；不是零件是 undefined */
  part?: PartEntry
  /** 能放進快取格嗎（問引擎；不能的原因在 quickWhy） */
  quickable: boolean
  /** 不能放進快取格的原因（引擎的那一句）；能放是 null */
  quickWhy: string | null
  slotItem: SlotItem
}

/** 問引擎這一疊能不能放進快取格。 */
const quick = (look: GearLookup, stack: ItemStack): { quickable: boolean; quickWhy: string | null } => {
  const quickWhy = look.quickBlock(stack.id)
  return { quickable: quickWhy === null, quickWhy }
}

/** 整理背包裡的一疊。查不到內容的當成雜物（名字用 id）。 */
export function bagEntry(look: GearLookup, stack: ItemStack): BagEntry {
  const uid = typeof stack.data?.uid === 'string' ? stack.data.uid : null
  const bp = uid ? look.blueprint(stack.id) : undefined
  if (bp && uid) {
    const legal = legalName(bp.legal)
    return {
      key: uid, what: bp.kind === 'cyberware' ? null : uid, stack, qty: stack.qty, category: bp.kind, filter: bp.kind === 'cyberware' ? 'cyberware' : 'gear', type: CATEGORY_NAMES[bp.kind] ?? categoryName(bp.kind), name: bp.name, grade: clampGrade(bp.grade), brand: bp.brand ? brandName(bp.brand) : undefined, legal, size: bp.size, crafted: true, ...quick(look, stack),
      slotItem: { id: uid, name: bp.name, grade: clampGrade(bp.grade), icon: iconOf(bp.kind, bp), legality: legal },
    }
  }
  const item = look.item(stack.id)
  if (item) {
    const legal = legalName(item.legal)
    const nm = nameWithAlias(styledName(look, withoutGradeMark(item.name, item.grade), stack), item)
    return {
      key: stack.id, what: wearGroupOf(item) !== null ? stack.id : null, stack, qty: stack.qty, category: item.category, filter: CATEGORY_FILTER[item.category] ?? 'misc', type: CATEGORY_NAMES[item.category] ?? categoryName(item.category),
      name: nm, grade: clampGrade(item.grade), legal, size: item.size, crafted: false, ...quick(look, stack),
      slotItem: { id: stack.id, name: nm, grade: clampGrade(item.grade), icon: iconOf(item.category, undefined, item), legality: legal },
    }
  }
  const part = look.stackPart?.(stack) ?? look.part(stack.id)
  if (part) {
    const legal = legalName(part.legal)
    const key = typeof stack.data?.uid === 'string' ? stack.data.uid : stack.id
    return {
      key, what: null, stack, qty: stack.qty, category: 'part', filter: 'part', type: `零件・${part.unreg ? '未登錄・' : ''}${partTypeName(part.type)}`, name: part.name, grade: clampGrade(part.grade), brand: part.brand ? brandName(part.brand) : undefined, legal, size: part.size, crafted: false, part, ...quick(look, stack),
      slotItem: { id: key, name: part.name, grade: clampGrade(part.grade), icon: partIcon(part.type), legality: legal, ...(part.unreg ? { unique: true } : {}) },
    }
  }
  const sheet = look.blueprint(stack.id)
  if (sheet) {
    const legal = legalName(sheet.legal)
    return {
      key: stack.id, what: null, stack, qty: stack.qty, category: 'blueprint', filter: 'blueprint', type: '設計圖', name: sheet.name, grade: clampGrade(sheet.grade), brand: sheet.brand ? brandName(sheet.brand) : undefined, legal, size: sheet.size, crafted: false, ...quick(look, stack),
      slotItem: { id: stack.id, name: sheet.name, grade: clampGrade(sheet.grade), icon: iconOf('blueprint'), legality: legal },
    }
  }
  const other = look.other?.(stack.id)
  if (other) {
    return {
      key: stack.id, what: null, stack, qty: stack.qty, category: other.kind, filter: 'misc', type: CATEGORY_NAMES[other.kind] ?? categoryName(other.kind), name: other.name, grade: other.grade ?? 1, legal: legalName(other.legal), crafted: false, ...quick(look, stack),
      slotItem: { id: stack.id, name: other.name, grade: other.grade ?? 1, icon: iconOf(other.kind), legality: legalName(other.legal) },
    }
  }
  return { key: stack.id, what: null, stack, qty: stack.qty, category: 'misc', filter: 'misc', type: '雜物', name: stack.id, grade: 1, legal: '自由', crafted: false, ...quick(look, stack), slotItem: { id: stack.id, name: stack.id, grade: 1, icon: 'ic-unknown' } }
}

const byGradeName = (a: BagEntry, b: BagEntry): number => b.grade - a.grade || a.name.localeCompare(b.name, 'zh-Hant') || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0)

/** 背包整理成清單：等級高的在前、同級照名字；filter 不是 all 時只留那一類。 */
export function bagEntries(look: GearLookup, inventory: readonly ItemStack[], filter: BagFilterId = 'all'): BagEntry[] {
  return inventory.filter((s) => s.qty > 0 && inBag(look, s)).map((s) => bagEntry(look, s)).filter((e) => filter === 'all' || e.filter === filter).sort(byGradeName)
}

/**
 * 武器的提醒（0fu；K15）：攜帶格沒有武器時說一句。背包裡有武器、只是沒拿在手上：叫玩家帶上；背包裡也沒有：說明戰鬥會空手、去槍店買。
 * 有武器拿在手上是 null。只看「攜帶格裡的東西是不是武器」「背包裡有沒有組好的武器」，不寫規則；買得到的店名由建角時的引擎提醒給（weaponShopLine）。
 */
export function weaponHint(look: GearLookup, inventory: readonly ItemStack[], gear: Gear, canEquip: (what: string) => boolean = () => true, taken: ReadonlyArray<{ slot: string; name: string }> = []): { kind: 'none' | 'in_bag'; text: string } | null {
  const carry = (gear.carry ?? {}) as Record<string, string | undefined>
  // 被機甲佔著的格不算拿著（引擎的 dressView.taken）
  const armed = Object.entries(carry).some(([slot, ref]) => ref && !taken.some((t) => t.slot === slot) && carriedItem(look, inventory, 'carry', ref)?.category === 'weapon')
  if (armed) return null
  // canEquip 是引擎的 equipBlock 是不是 null：夥伴手上的槍在共用的背包裡，但主角帶不了，不算「背包裡有武器」（0gq④）
  if (taken.length) return { kind: 'in_bag', text: `背著${taken.map((t) => t.name).join('、')}，佔著${taken.map((t) => slotName(t.slot)).join('、')}格：沒有別的武器在手上，機甲沒啟動時戰鬥裡是空手。帶上副武器或近戰，或先把機甲放下。` }
  const inBag = bagEntries(look, inventory).some((e) => e.category === 'weapon' && e.what !== null && canEquip(e.what))
  return inBag
    ? { kind: 'in_bag', text: '背包裡有武器，但攜帶格是空的：選一個攜帶格，把它帶上。不然戰鬥裡是空手。' }
    : { kind: 'none', text: '手上沒有武器：戰鬥裡會空手，只能打近身、傷害很低。到槍店買一把（城市地圖找有「槍店」的街區；開局身上是現金晶片，要找收現金的店），買好回這裡拿到攜帶格。' }
}

/** 成品的組成（零件的類型、名字、等級）。 */
export function compositionOf(look: GearLookup, stack: ItemStack): Array<{ type: string; typeName: string; name: string; grade: Grade }> {
  const raw = stack.data?.parts
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return []
  const out: Array<{ type: string; typeName: string; name: string; grade: Grade }> = []
  for (const [type, v] of Object.entries(raw as Record<string, unknown>)) {
    for (const id of Array.isArray(v) ? v : [v]) {
      const part = typeof id === 'string' ? look.part(id) : undefined
      if (part) out.push({ type, typeName: partTypeName(type), name: part.name, grade: clampGrade(part.grade) })
    }
  }
  return out
}

/** 武器給畫面看的數字（照引擎 weaponOf 回的物件）。 */
export function weaponLines(w: BattleWeapon): Array<{ label: string; value: string }> {
  const lines = [
    { label: '命中', value: `${w.hit >= 0 ? '+' : ''}${w.hit}` },
    { label: '骰數', value: `${w.dice}d6${w.flat ? `${w.flat > 0 ? '+' : ''}${w.flat}` : ''}` },
    { label: '射程', value: `${w.range[0]}～${w.range[1]}` },
  ]
  if (w.pierce) lines.push({ label: '穿透', value: String(w.pierce) })
  if (w.mag) lines.push({ label: '彈匣', value: String(w.mag.max) })
  return lines
}

// ---- 裝備分頁 ----

export interface GearCell {
  group: GearGroupId
  slot: string
  label: string
  icon: string
  uid: string | null
  item: SlotItem | null
  /** 外套扣上、這一格被蓋住 */
  covered: boolean
  /** 這一格被別的東西佔著（引擎的 dressView.taken：摺起來背著的機甲）的名字；沒有是 null。佔著時格子裡的武器留在背包、戰鬥裡不帶 */
  taken: string | null
}
export interface GearGroupRow { id: GearGroupId; title: string; cells: GearCell[] }

const stackByUid = (inventory: readonly ItemStack[], uid: string): ItemStack | undefined => inventory.find((s) => s.data?.uid === uid)

/** 身上的一個編號對應的物品格資料：成品用 uid，飾品用物品的 id；找不到是 null。 */
export function carriedItem(look: GearLookup, inventory: readonly ItemStack[], group: GearGroupId, ref: string): BagEntry | null {
  if (group === 'acc') {
    const s = inventory.find((x) => x.id === ref && !x.data?.uid) ?? { id: ref, qty: 1 }
    return look.item(ref) ? bagEntry(look, s) : null
  }
  // 成品記 uid；服裝物品（M7-small-16）記物品 id，背包裡沒有 uid 的那一疊
  const stack = stackByUid(inventory, ref) ?? (group === 'worn' && look.item(ref) ? inventory.find((x) => x.id === ref && !x.data?.uid && x.qty > 0) : undefined)
  return stack ? bagEntry(look, stack) : null
}

/** 穿著、飾品、攜帶三組格子。連身的衣服佔著的每一格都顯示它。 */
export function gearGroups(look: GearLookup, inventory: readonly ItemStack[], gear: Gear, taken: ReadonlyArray<{ slot: string; name: string }> = []): GearGroupRow[] {
  const covered = look.covered?.() ?? []
  return (['worn', 'acc', 'carry'] as const).map((group) => ({
    id: group,
    title: GROUP_TITLES[group],
    cells: GROUP_SLOT_IDS[group].map((slot) => {
      const ref = (gear[group] as Record<string, string | undefined>)[slot] ?? null
      const entry = ref ? carriedItem(look, inventory, group, ref) : null
      return {
        group, slot, label: slotName(slot), icon: SLOT_META[slot]?.icon ?? 'ic-unknown', uid: entry ? ref : null, item: entry?.slotItem ?? null,
        covered: group === 'worn' && !!entry && covered.includes(slot),
        taken: group === 'carry' ? taken.find((t) => t.slot === slot)?.name ?? null : null,
      }
    }),
  }))
}

/** 一格有關的候選：背包裡放得進這一格的東西（只看內容上這件東西屬於哪一格；能不能穿、為什麼不能，由呼叫的人去問引擎）。 */
export function slotCandidates(look: GearLookup, inventory: readonly ItemStack[], group: GearGroupId, slot: string): BagEntry[] {
  const out: BagEntry[] = []
  for (const stack of inventory) {
    const e = bagEntry(look, stack)
    if (e.what === null) continue
    const item = e.crafted ? undefined : look.item(stack.id)
    if (group === 'acc') {
      // 飾品，或戴在飾品格的服裝（襪：標籤 acc:leg；ADR 0073）
      if (wearGroupOf(item) !== 'acc') continue
      const tags = item?.tags ?? []
      const special = ['neck', 'leg'].find((t) => tags.includes(`acc:${t}`))
      if (slot === 'neck' || slot === 'leg' ? special !== slot : !!special) continue
    } else if (group === 'worn' && item) {
      // 服裝物品（category clothing）：寫了 covers 的、covers 含這一格的（M7-small-16；ADR 0072）
      if (wearGroupOf(item) !== 'worn' || !item.covers?.includes(slot as never)) continue
    } else {
      const bp = look.blueprint(stack.id)
      if (!bp || !e.crafted) continue
      if (group === 'carry' ? !(bp.kind === 'weapon' && bp.carry === slot) : !(bp.kind === 'armor' && bp.covers?.includes(slot as never))) continue
    }
    out.push(e)
  }
  return out.sort(byGradeName)
}

// ---- 快取格 ----

export interface QuickCell { index: number; itemId: string | null; item: SlotItem | null }

/** 快取格一格一件：把「某物 × 幾個」攤開；cap 是引擎給的格數，不夠的補空格。 */
export function quickUnits(gear: Gear): string[] {
  return gear.quick.flatMap((q) => Array.from({ length: q.qty }, () => q.item))
}
export function quickCells(look: GearLookup, gear: Gear, cap: number): QuickCell[] {
  const units = quickUnits(gear)
  const n = Math.max(cap, units.length)
  return Array.from({ length: n }, (_, index) => {
    const itemId = units[index] ?? null
    const entry = itemId ? look.item(itemId) : undefined
    return { index, itemId, item: itemId ? { id: itemId, name: entry?.name ?? itemId, grade: clampGrade(entry?.grade), icon: iconOf(entry?.category ?? 'consumable', undefined, entry), legality: legalName(entry?.legal) } : null }
  })
}

const regroup = (units: string[]): Array<{ item: string; qty: number }> => {
  const order: string[] = []
  const count = new Map<string, number>()
  for (const u of units) {
    if (!count.has(u)) order.push(u)
    count.set(u, (count.get(u) ?? 0) + 1)
  }
  return order.map((item) => ({ item, qty: count.get(item)! }))
}
/** 把 itemId 放進第 index 格（那一格有東西就換掉它，超過現有的就接在最後）。結果交給引擎的 gear.quick。 */
export function quickPut(gear: Gear, index: number, itemId: string): Array<{ item: string; qty: number }> {
  const units = quickUnits(gear)
  if (index < units.length) units[index] = itemId
  else units.push(itemId)
  return regroup(units)
}
/** 清空第 index 格。 */
export function quickClear(gear: Gear, index: number): Array<{ item: string; qty: number }> {
  const units = quickUnits(gear)
  units.splice(index, 1)
  return regroup(units)
}
