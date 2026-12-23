/**
 * 義體與裝備的詳細性能與功用（0bb）：把引擎的內容（設計圖、物品、零件）整理成「規格、一直生效的效果、戰鬥裡的行動、道具的用法」幾塊字。
 * 純函式，只整理與排版：數字都是內容上寫的或引擎給的（武器與護甲的合計是引擎的 stockFacts），這裡不判斷、不算規則。
 * 建角、背包、裝備、商店、診所共用同一份（元件 `ItemInfo.vue`）。
 */
import { itemUseLayered, type BattleWeapon, type ItemEntry } from '@engine/src'
import type { BlueprintEntry, PartEntry } from '@engine/src/features/gear'
import type { BattleDef, BridgeCapacity } from '@engine/src/features/cyberware'
import type { PassiveEffect } from '@engine/src'
import { effectText, modName, signed, statName, type EffectNames } from './bodyView'
import { statName as partStatName } from './craftView'
import { CATEGORY_NAMES, legalName, slotName, weaponLines } from './gearView'
import { partStatRows, partTags } from './partsView'
import { fmt } from './price'
import { categoryName } from './displayName'
import { descWithoutAlias, toyAlias } from './toyView'

const BRIDGE_CAT_ORDER = ['meat', 'net', 'social', 'media'] as const
const BRIDGE_CAT_NAME: Record<(typeof BRIDGE_CAT_ORDER)[number], string> = { meat: '肉身', net: '內海', social: '社交', media: '媒體' }

/** 一件東西的內容來源（store 的 gear.info 回的；不管是設計圖、物品還是零件，只會有一個） */
/** 物品標籤給玩家看的字（引擎的格位標籤不給玩家看原字；沒列的照原字；0if：商店裡霓虹網寫「acc:leg」） */
const ITEM_TAG_NAME: Record<string, string> = {
  'acc:leg': '腿部飾品', 'acc:neck': '頸部飾品', medkit: '醫療包', medical: '醫療', throwable: '可投擲', furniture: '家具', script: '腳本',
  // 成人道具的格位標籤（0ik ⑥：背包、商店不露 bondage_gear、collar 這類代號）
  bondage_gear: '束具', collar: '項圈', chastity: '貞操具', remote: '遙控', restraint: '拘束', cosplay: '角色扮演', magical_girl: '魔法少女', maid: '女僕', nurse: '護理師', vtuber: '虛擬主播',
}
/** 標籤給玩家看的字：先查上面的表，再查內容的傾向標籤（tg_bind → 綁縛），都沒有而且長得像程式代號（小寫英文加底線）就不顯示 */
export function itemTagName(tag: string, tendency?: (id: string) => string | undefined): string | null {
  const n = ITEM_TAG_NAME[tag] ?? (tag.startsWith('tg_') ? tendency?.(tag) : undefined)
  if (n) return n
  return /^[a-z0-9_:]+$/i.test(tag) ? null : tag
}

export interface InfoSource {
  blueprint?: BlueprintEntry
  item?: ItemEntry
  part?: PartEntry
  /** 引擎算的原廠組合數字（武器、護甲） */
  facts?: { weapon?: BattleWeapon; armor?: number; product?: { weight: number; price: number; legal?: string } }
  /** 一包用幾次的東西（醫療包、成人道具）：這一包還剩幾次（醫療包是引擎的 kitUses；沒有次數限制是沒有這個欄位；0ih；成人道具是引擎的 toyUses 或 lib/toyView，0ik ⑥） */
  usesLeft?: { left: number; total: number }
  /** 義體的戰鬥欄位（引擎的 readBattle 讀過的） */
  battle?: BattleDef
  /** 不是設計圖、物品、零件的內容（甲板、構裝、SKIN）：只有名字與說明這幾欄 */
  /** 橋的容量（引擎的 capacityOfProduct／bridgeCapacityOf）：還沒裝的橋給原廠組合的，身上的橋給現在的 */
  bridge?: BridgeCapacity
  other?: { kind: string; name: string; desc: string; grade: number; brand?: string; price?: number; legal?: string }
}

export interface InfoNames extends EffectNames {
  /** 狀態名（沒有就退回 id） */
  status(id: string): string | undefined
  /** 牌子名 */
  brand(id: string): string
  /** 內容的名字（武器類型、零件類型……） */
  content(kind: string, id: string): string | undefined
  /** 零件類型的名字 */
  partType(type: string): string
}

export interface InfoRow { key: string; label: string; value: string }
export interface InfoAction { key: string; name: string; cost: string; text: string }

export interface ItemInfo {
  kind: 'blueprint' | 'item' | 'part'
  name: string
  desc: string
  /** 種類的白話（武器、護甲、義體、橋、甲板、飾品、零件……） */
  typeName: string
  grade: number
  rows: InfoRow[]
  tags: string[]
  /** 一直生效的效果（被動）：每條一行 */
  effects: string[]
  /** 設計圖自己寫的效果（結構的；零件、特性換來的效果接上去時要和它合成一行，0ip-M）；只有設計圖有 */
  fx?: PassiveEffect[]
  /** 零件數值鍵換成的效果與特性給的行（withPartStatEffects、withTraitEffects 接上去的；有 fx 時 effects 由三者重排） */
  extraFx?: PassiveEffect[]
  traitLines?: string[]
  /** 戰鬥裡多出來的行動：名字、花費、做什麼 */
  actions: InfoAction[]
  /** 戰鬥裡的開關、隨感載的修正、對特定對手的修正、藥泵 */
  extras: string[]
  /** 道具的用法（戰鬥中從快取格拿出來用）與無人機 */
  uses: string[]
  /** 是橋（畫面在引擎沒帶容量時，用身上那一座的容量補） */
  isBridge: boolean
  /** 都沒有功用可寫（只是穿著或材料）時，畫面說一句 */
  plain: boolean
  /** 成人道具的叫法（晚安 → 眼罩；說明開頭那一句，0ik ⑥）；desc 已拿掉那一句。沒有是 undefined */
  alias?: string
}

export const INVASIVENESS_NAME: Record<string, string> = { surface: '表層', light: '輕度', invasive: '侵入', heavy: '重度', extreme: '極端' }
export const LOCK_NAME: Record<string, string> = { subscription: '訂閱制（斷繳就鎖）', contract: '合約制（違約就鎖）' }
export const USE_TARGET_NAME: Record<string, string> = { self: '自己', ally: '一位盟友', foe: '一個敵人', ally_slot: '盟友的位置', foe_slot: '敵人的位置', slot: '一個位置' }
export const DRONE_NAME: Record<string, string> = { attack: '攻擊型', shield: '護盾型', scout: '偵察型', medic: '醫療型', jammer: '干擾型' }
const GEAR_NAME: Record<string, string> = { shallow: '淺層', standard: '標準', deep: '深層', full: '全開' }
const WEIGHT_CLASS: Record<string, string> = { light: '輕', medium: '中', heavy: '重' }
const OP_NAME: Record<string, string> = {
  attack: '攻擊', strike: '打擊', damage: '傷害', load: '感載', heal: '回復生命', vent: '散熱', afterglow: '餘韻', status: '施加狀態', unstatus: '解除狀態', cleanse: '清除負面狀態',
  steal: '偷走狀態', flip: '翻轉狀態', detonate: '引爆', soft_cover: '丟出煙霧或軟掩護', check: '檢定', shift: '推拉位置', move: '移動', swap: '換位', cover: '掩護', ap: '行動點',
  mag: '彈匣', mag_cap: '彈匣上限', layers_max: '餘韻層數上限', pool: '資源池', implant: '義體開關', revive: '救起', wound: '處理傷勢', out: '退出戰鬥', field: '改變場地', reveal: '揭露',
  order: '下令', treat: '處理傷口', 'hack.check': '快駭檢定', 'net.jam': '停用構裝', 'net.trace': '追蹤度', 'net.ram': 'RAM', 'net.crack': '破解', 'net.delay_reinforce': '延後增援', sink: '沉溺', throw: '投擲', subdue: '制伏', bind: '束縛', decoy: '誘餌', tease: '挑逗', buff: '增益', branch: '分支', one_of: '擇一', drug: '用藥',
}

/**
 * 名字尾巴的「-200」（0ik ⑩）：牌子自己的型號等級叫法（織女 -100～-400），不是價錢也不是數量；玩家看到「通用手槍框-200」會猜是什麼。
 * 只在名字尾巴是「-」加三位數時說一句，等級是物品自己的 grade。
 */
export function modelSuffixNote(name: string, grade: number): string | null {
  const m = /-(\d{3})$/.exec(name)
  const roman = ['', 'I', 'II', 'III', 'IV', 'V'][grade]
  return m && roman ? `名字尾巴的「-${m[1]}」是牌子自己的型號叫法（不是價錢），這一件是 ${roman} 級。` : null
}

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const row = (key: string, label: string, value: string): InfoRow => ({ key, label, value })

/** 橋的容量列（引擎的 BridgeCapacity）：晶片總量，加四類各自的容量與組成（分到、補到下限、零件親和；是 0 的不寫）。數字全是引擎給的 */
export function bridgeCapRows(cap: BridgeCapacity): InfoRow[] {
  const out: InfoRow[] = [row('bridge.chip', '晶片總量', String(cap.chip))]
  for (const c of BRIDGE_CAT_ORDER) {
    const f = cap.from[c]
    const why = [`分到 ${f.share}`, f.floor !== 0 ? `補到下限 ${signed(f.floor)}` : '', f.affinity !== 0 ? `零件親和 ${signed(f.affinity)}` : ''].filter(Boolean).join('、')
    out.push(row(`bridge.${c}`, `橋容量・${BRIDGE_CAT_NAME[c]}`, `${cap.split[c]}（${why}）`))
  }
  return out
}

/** 一個戰鬥效果（item.use 或義體的行動裡的一項）寫成一小句：名字加內容上寫的數字、狀態、回合 */
export function opText(e: Record<string, unknown>, names: Pick<InfoNames, 'status'>): string {
  const op = typeof e.op === 'string' ? e.op : '?'
  const parts: string[] = []
  if (isNum(e.amount)) parts.push(signed(e.amount))
  else if (typeof e.amount === 'string') parts.push(e.amount === 'full' ? '全滿' : e.amount)
  if (isNum(e.hp)) parts.push(`${e.hp} 點`)
  if (isNum(e.layers)) parts.push(`${e.layers} 層`)
  if (isNum(e.levels)) parts.push(`${e.levels} 級`)
  if (typeof e.status === 'string') parts.push(names.status(e.status) ?? e.status)
  if (isNum(e.stacks)) parts.push(`${e.stacks} 層`)
  if (isNum(e.count)) parts.push(`${e.count} 個`)
  if (isNum(e.rounds)) parts.push(`${e.rounds} 回合`)
  if (isNum(e.turns)) parts.push(`${e.turns} 回合`)
  if (isNum(e.n)) parts.push(`${e.n} 格`)
  return `${OP_NAME[op] ?? op}${parts.length ? ` ${parts.join('・')}` : ''}`
}
const opsText = (ops: readonly Record<string, unknown>[] | undefined, names: Pick<InfoNames, 'status'>): string => (ops ?? []).map((o) => opText(o, names)).join('；')

const effectsOf = (list: unknown, names: EffectNames): string[] => (Array.isArray(list) ? (list as PassiveEffect[]).map((e) => effectText(e, names)).filter((t) => t !== '') : [])
/** 數值鍵沒有名字（statName 回鍵本身）的效果：物品自己的 desc 已經用白話寫了，列出來只會露出程式代號（0kx-B：footage_cap +1）。 */
const unnamedStat = (e: PassiveEffect): boolean => 'stat' in e && statName(e.stat) === e.stat
const itemEffectsOf = (list: unknown, names: EffectNames, hasDesc: boolean): { lines: string[]; shown: PassiveEffect[]; hidden: boolean } => {
  const all = Array.isArray(list) ? (list as PassiveEffect[]) : []
  const hide = hasDesc ? all.filter(unnamedStat) : []
  const shown = all.filter((e) => !hide.includes(e))
  return { lines: effectsOf(shown, names), shown, hidden: hide.length > 0 }
}

/**
 * 一件成品的一直生效：設計圖自己的效果（base）加零件、特性換來的效果（extra）。引擎是兩邊都算的（cyberPassives），
 * 所以同一件事（同一個檢定、同一個戰鬥修正、同一個條件）出現兩次就合成一行，寫總數與組成，玩家不用自己猜疊不疊加、一共多少（0ip-M：觸覺皮膚「感知類檢定 +2」與「+2（同類只算最高的一件）」連著列）。
 * 總數的算法照引擎：沒有 best 的相加；帶 best 的正值，同一個 best 只留最大的一筆，負值每筆都算（core/rules/passive.ts 檔頭）。
 * 兩邊都有效果時，沒有合到一起的行前面標「設計圖：」「零件：」，看得出來源。總數是 0 的不列。
 */
export function mergedEffectLines(base: readonly PassiveEffect[], extra: readonly PassiveEffect[], names: EffectNames): string[] {
  type Row = { e: PassiveEffect; from: 'base' | 'extra' }
  const rows: Row[] = [...base.map((e): Row => ({ e, from: 'base' })), ...extra.map((e): Row => ({ e, from: 'extra' }))]
  const both = base.length > 0 && extra.length > 0
  const keyOf = (e: PassiveEffect): string | null => {
    if ('unit_tag' in e || ('per' in e && e.per !== undefined) || typeof (e as { amount?: unknown }).amount !== 'number') return null
    return effectText({ ...e, amount: 0, best: undefined } as PassiveEffect, names)
  }
  const groups = new Map<string, Row[]>()
  const order: Array<string | Row> = []
  for (const r of rows) {
    const k = keyOf(r.e)
    if (k === null) { order.push(r); continue }
    const g = groups.get(k)
    if (g) g.push(r)
    else { groups.set(k, [r]); order.push(k) }
  }
  const isBest = (e: PassiveEffect): boolean => typeof e.best === 'string' && (e as { amount: number }).amount > 0
  /** 一組（同一件事）的總數：沒有 best 的相加；同一個 best 的正值只留最大的 */
  const sum = (g: Row[]): number => {
    const bestMax = new Map<string, number>()
    let n = 0
    for (const { e } of g) {
      const a = (e as { amount: number }).amount
      if (isBest(e)) bestMax.set(e.best!, Math.max(bestMax.get(e.best!) ?? 0, a))
      else n += a
    }
    for (const v of bestMax.values()) n += v
    return n
  }
  const out: string[] = []
  for (const it of order) {
    if (typeof it !== 'string') { const t = effectText(it.e, names); out.push(both ? `${it.from === 'base' ? '設計圖' : '零件'}：${t}` : t); continue }
    const g = groups.get(it)!
    if (g.length === 1) {
      const t = effectText(g[0]!.e, names)
      out.push(both ? `${g[0]!.from === 'base' ? '設計圖' : '零件'}：${t}` : t)
      continue
    }
    const total = sum(g)
    if (total === 0) continue
    const text = effectText({ ...g[0]!.e, amount: total, best: undefined } as PassiveEffect, names)
    const part = (from: 'base' | 'extra'): string => {
      const mine = g.filter((r) => r.from === from)
      return mine.length === 0 ? '' : `${from === 'base' ? '設計圖' : '零件'} ${signed(sum(mine))}`
    }
    const note = both ? [part('base'), part('extra')].filter(Boolean).join('、') : ''
    const bestNote = g.some((r) => isBest(r.e)) ? `${note ? '，' : ''}零件的部分同類只算最高的一件` : ''
    out.push(note || bestNote ? `${text}（${note}${bestNote}）` : text)
  }
  return out
}

function battleLines(b: BattleDef, names: InfoNames): { actions: InfoAction[]; extras: string[] } {
  const actions: InfoAction[] = b.actions.map((a) => ({
    key: a.id, name: a.name,
    cost: [`${a.ap} 點行動點`, a.uses?.turn ? `每回合 ${a.uses.turn} 次` : '', a.uses?.battle ? `每場 ${a.uses.battle} 次` : '', a.jammable ? '斷藥時不能用' : ''].filter(Boolean).join('・'),
    text: opsText(a.do, names),
  }))
  const extras: string[] = []
  if (b.toggle) {
    const up = typeof b.toggle.upkeep === 'number' ? `每回合開始感載 ${signed(b.toggle.upkeep)}` : `每回合開始感載：${Object.entries(b.toggle.upkeep).map(([g, n]) => `${GEAR_NAME[g] ?? g} ${signed(n as number)}`).join('、')}`
    const mods = b.toggle.mods.map((m) => `${modName(m.mod)} ${signed(m.amount)}${m.layer ? `（${m.layer === 'meat' ? '現實' : '內海'}）` : ''}`).join('、')
    extras.push(`開關「${b.toggle.name}」：開著時${up}${b.toggle.levels ? '，開的時候選同步檔位' : ''}${mods ? `；${mods}` : ''}`)
  }
  for (const s of b.scaling) extras.push(`每 ${s.per_load} 點感載：${modName(s.mod)} ${signed(s.amount)}${s.tags?.includes('melee') ? '（拿近戰武器時）' : ''}`)
  for (const v of b.vs) extras.push(`對手帶「${v.other_tags.join('、')}」時：${modName(v.mod)} ${signed(v.amount)}`)
  if (b.pump) extras.push(`藥泵：${b.pump.doses ? `一座放 ${b.pump.doses} 劑` : '一座放規則表的劑數'}`)
  return { actions, extras }
}

function weaponRows(w: BattleWeapon, names: InfoNames, withHit: boolean): InfoRow[] {
  const out: InfoRow[] = []
  const cls = names.content('weapon_class', w.class)
  if (cls) out.push(row('class', '類型', cls))
  // 目錄與商店的命中只含零件給的，不含持有人的屬性與技能（背包裡的是含的）：標明（0hd）
  for (const l of weaponLines(w)) if (withHit || l.label !== '命中') out.push(row(`w.${l.label}`, withHit && l.label === '命中' ? '命中（零件給的）' : l.label, l.value))
  if (w.far) out.push(row('w.far', '遠處', `距離 ${w.far.beyond} 以上 ${w.far.dice}d6`))
  return out
}

/**
 * 設計圖的成品特性給的效果（引擎的 traitEffects：內建錄影 → 錄影等級 +N）接在「一直生效」的後面（0g2）：
 * 錄影寫在零件與設計圖的特性上（0ej），設計圖自己的 effects 是空的，建角與商店的說明才看不出會錄影。
 * 沒有特性效果時原樣交回（不複製）。
 */
export function withTraitEffects(info: ItemInfo, traits: ReadonlyArray<{ stat: string; amount: number }>, names: EffectNames): ItemInfo {
  if (traits.length === 0) return info
  const lines = traits.map((t) => effectText({ stat: t.stat, amount: t.amount } as PassiveEffect, names))
  if (info.fx !== undefined) return rebuilt({ ...info, traitLines: [...new Set([...(info.traitLines ?? []), ...lines])] }, names)
  return { ...info, effects: [...info.effects, ...lines.filter((l) => !info.effects.includes(l))], plain: false }
}

/**
 * 設計圖原廠組合的零件數值鍵換成的效果（0em；引擎的 partStatEffects）接在「一直生效」的後面：
 * 義臂、義眼、外皮的數值寫在零件上（check_body、check_perception、skill_*、tolerance……），設計圖自己的 effects 是空的，建角與商店的說明才讀不到。
 * 沒有效果時原樣交回（同一個物件）；已經有一樣的一行不重複。
 * 設計圖自己也寫了效果（info.fx）時，和零件的效果一起照 mergedEffectLines 重排：同一件事合成一行（0ip-M）；特性換來的行（錄影等級）留在後面。
 */
export function withPartStatEffects(info: ItemInfo, effects: readonly PassiveEffect[], names: EffectNames): ItemInfo {
  if (effects.length === 0) return info
  if (info.fx !== undefined) return rebuilt({ ...info, extraFx: [...effects] }, names)
  const lines = effects.map((e) => effectText(e, names))
  const fresh = lines.filter((l, i) => !info.effects.includes(l) && lines.indexOf(l) === i)
  return { ...info, effects: [...info.effects, ...fresh], plain: false }
}
/** 設計圖效果（fx）、零件換來的效果（extraFx）合成的行，再接特性的行（traitLines） */
const rebuilt = (info: ItemInfo, names: EffectNames): ItemInfo => ({
  ...info, effects: [...mergedEffectLines(info.fx ?? [], info.extraFx ?? [], names), ...(info.traitLines ?? [])], plain: false,
})

/** 一件東西整理成畫面要的資料；內容查不到是 null */
export function itemInfoOf(src: InfoSource, names: InfoNames): ItemInfo | null {
  if (src.blueprint) return blueprintInfo(src, src.blueprint, names)
  if (src.item) return itemInfo(src.item, names, src.usesLeft)
  if (src.part) return partInfo(src.part, names)
  if (src.other) return otherInfo(src.other, names)
  return null
}

function blueprintInfo(src: InfoSource, bp: BlueprintEntry, names: InfoNames): ItemInfo {
  const rows: InfoRow[] = []
  const isBridge = bp.kind === 'cyberware' && bp.slot === 'bridge'
  const typeName = isBridge ? '橋' : bp.kind === 'cyberware' ? (bp.deck ? '甲板' : '義體') : CATEGORY_NAMES[bp.kind] ?? categoryName(bp.kind)
  if (bp.brand) rows.push(row('brand', '牌子', names.brand(bp.brand)))
  // 合法性也以組好的成品為準（0ik⑬）：設計圖寫的是設計時的底，零件裡有登記的件成品就是登記
  rows.push(row('legal', '合法性', legalName(src.facts?.product?.legal ?? bp.legal)))
  if (isNum(bp.size)) rows.push(row('size', '大小', String(bp.size)))
  // 武器與護甲的設計圖數字是「設計圖本身」的底重與底價，裝上零件的成品（背包裡看到的）會不一樣；標明，不讓人以為是同一個數字（0hd）
  // 引擎給了原廠成品的重量與參考價（stockFacts.product；0i3 A）就直接寫成品的，和買回去背包裡看到的一樣，不再標「設計圖底」
  const prod = src.facts?.product
  const baseNote = (bp.kind === 'weapon' || bp.kind === 'armor') && !prod ? '（設計圖底）' : ''
  const weight = prod ? prod.weight : bp.weight
  if (isNum(weight) && weight > 0) rows.push(row('weight', `重量${baseNote}`, String(weight)))
  if (prod && prod.price > 0) rows.push(row('price', `參考價${baseNote}`, fmt(prod.price)))
  else if (isNum(bp.price)) rows.push(row('price', `價錢${baseNote}`, fmt(bp.price)))
  if (bp.kind === 'weapon') {
    if (bp.carry) rows.push(row('carry', '帶在', slotName(bp.carry)))
    if (src.facts?.weapon) rows.push(...weaponRows(src.facts.weapon, names, true))
  }
  if (bp.kind === 'armor') {
    if (src.facts?.armor !== undefined) rows.push(row('armor', '護甲', String(Math.floor(src.facts.armor))))
    if (bp.covers?.length) rows.push(row('covers', '佔格', bp.covers.map(slotName).join('、')))
    if (bp.weight_class) rows.push(row('wclass', '重量級', WEIGHT_CLASS[bp.weight_class] ?? bp.weight_class))
  }
  if (isNum(bp.conceal) && bp.conceal > 0) rows.push(row('conceal', '藏匿量', String(bp.conceal)))
  if (isNum(bp.conceal_add) && bp.conceal_add > 0) rows.push(row('conceal_add', '內藏槽', `+${bp.conceal_add}`))
  if (isNum(bp.quick) && bp.quick > 0) rows.push(row('quick', '快取格', `+${bp.quick}`))
  if (bp.kind === 'cyberware') {
    if (bp.slot) rows.push(row('part', '部位', slotName(bp.slot)))
    if (bp.invasiveness) rows.push(row('invasiveness', '侵入度', INVASIVENESS_NAME[bp.invasiveness] ?? bp.invasiveness))
    // 設計圖的基礎值；實際裝上的成本還要加零件、怪癖給的（身體分頁與建角寫的是算好的那個），所以標明是設計圖的（0hj：橋標題 5、詳細 6）
    if (isNum(bp.sink_cost)) rows.push(row('sink', '設計圖的沉溺成本', String(bp.sink_cost)))
    rows.push(row('needs_bridge', '需要橋', bp.needs_bridge === false ? '不需要' : '需要'))
    if (bp.lock) rows.push(row('lock', '授權鎖', LOCK_NAME[bp.lock] ?? bp.lock))
    if (isNum(bp.upkeep_weekly) && bp.upkeep_weekly > 0) rows.push(row('upkeep', '每週維護', fmt(bp.upkeep_weekly)))
    if (bp.bridge?.tuning_slots !== undefined) rows.push(row('tuning', '調校槽', String(bp.bridge.tuning_slots)))
    if (isBridge && src.bridge) rows.push(...bridgeCapRows(src.bridge))
    if (bp.deck) {
      rows.push(row('deck.slots', '程式槽', String(bp.deck.slots)), row('deck.firewall', '防火牆', String(bp.deck.firewall)))
      if (bp.deck.ram?.max !== undefined) rows.push(row('deck.ram', 'RAM', `${bp.deck.ram.max}${bp.deck.ram.regen !== undefined ? `（每回合回 ${bp.deck.ram.regen}）` : ''}`))
      if (bp.deck.cooling !== undefined) rows.push(row('deck.cooling', '散熱', String(bp.deck.cooling)))
    }
  }
  const b = src.battle ? battleLines(src.battle, names) : { actions: [], extras: [] }
  // 和物品一樣：沒有名字的數值鍵（sleep_recover_pct）說明已經用白話寫了，不列代號
  const { lines: effects, shown: fx, hidden: hiddenEffects } = itemEffectsOf(bp.effects, names, typeof bp.desc === 'string' && bp.desc !== '')
  const need = [...(bp.require ?? []), ...(bp.optional ?? [])]
  const tags: string[] = []
  if (need.length) tags.push(...new Set(need.map((n) => names.partType(n.type))))
  return {
    kind: 'blueprint', name: bp.name, desc: bp.desc ?? '', typeName, grade: bp.grade, rows, tags, effects, fx, actions: b.actions, extras: b.extras, uses: [], isBridge,
    plain: effects.length === 0 && !hiddenEffects && b.actions.length === 0 && b.extras.length === 0 && bp.kind !== 'weapon' && bp.kind !== 'armor' && !bp.deck && !bp.bridge,
  }
}

function itemInfo(it: ItemEntry, names: InfoNames, usesLeft?: { left: number; total: number }): ItemInfo {
  const rows: InfoRow[] = []
  if (usesLeft) rows.push(row('uses_left', '剩下的次數', usesLeft.total > 1 ? `${usesLeft.left}／${usesLeft.total} 次` : '1 次（用完就沒了）'))
  rows.push(row('legal', '合法性', legalName(it.legal)))
  rows.push(row('size', '大小', String(it.size)))
  if (isNum(it.weight) && it.weight > 0) rows.push(row('weight', '重量', String(it.weight)))
  if (isNum(it.price)) rows.push(row('price', '價錢', fmt(it.price)))
  if (it.covers?.length) rows.push(row('covers', '佔格', it.covers.map(slotName).join('、')))
  if (isNum(it.exposure)) rows.push(row('exposure', '曝露度', String(it.exposure)))
  // 衣服的風格值是真的會算進外觀的效果：列出來，說明寫了風格 +N 就不會又說沒有額外的效果（0hj）
  const styleVal = (it as { style?: { value?: unknown } }).style?.value
  if (isNum(styleVal) && styleVal !== 0) rows.push(row('style', '風格', signed(styleVal)))
  if (it.long) rows.push(row('long', '長外套', '是'))
  if (isNum((it as { conceal?: number }).conceal) && (it as { conceal?: number }).conceal! > 0) rows.push(row('conceal', '藏匿量', `+${(it as { conceal?: number }).conceal}`))
  if (it.use) rows.push(row('consumable', '用法', it.consumable === false ? '可重複使用' : '用掉就沒了'))
  else if ((it as { scene?: unknown }).scene !== undefined && !usesLeft && !(it.consumable === true && ((it as { uses?: number }).uses ?? 1) > 1)) rows.push(row('consumable', '用法', it.consumable === true ? '用一次就沒了' : '可重複使用'))
  const { lines: effects, hidden: hiddenEffects } = itemEffectsOf(it.effects, names, typeof it.desc === 'string' && it.desc !== '')
  const uses: string[] = []
  // 現實與內海各寫一份用法的腳本（use.meat、use.net；引擎的 itemUseLayered）兩面分開寫
  if (it.use) {
    const layered = it.use as unknown as { meat?: ItemEntry['use']; net?: ItemEntry['use'] }
    const faces: Array<[string, ItemEntry['use']]> = itemUseLayered(it) ? [['現實', layered.meat], ['內海', layered.net]] : [['', it.use]]
    for (const [face, u] of faces) {
      if (!u) continue
      const tag = face ? `（${face}）` : ''
      uses.push(`戰鬥中從快取格拿出來用${tag}：${u.ap} 點行動點${u.ap_other !== undefined ? `（替旁人用 ${u.ap_other} 點）` : ''}，對象：${USE_TARGET_NAME[u.target] ?? u.target}${u.range ? `，距離 ${u.range[0]}～${u.range[1]}` : ''}`)
      const what = opsText(u.effects, names)
      if (what) uses.push(`效果${tag}：${what}`)
    }
  }
  // 拘束類（束帶、鎖橋器；內容的 tags 有 restraint）：戰鬥的「制伏」會用到它，這是引擎的做法（features/combat/tactics 的 restraints），資料上沒有 effects 可列；
  // 以前說明寫了效果、下面卻又寫「沒有額外的效果」（0ip-B）
  if ((it.tags ?? []).includes('restraint')) uses.push(`放進快取格：戰鬥中的「制伏」用它代替束帶，${it.consumable === false ? '可重複使用，不會用掉' : '用一次就沒了'}`)
  if (it.drone) uses.push(`無人機：${DRONE_NAME[it.drone.kind] ?? it.drone.kind}・${it.drone.grade} 級${it.drone.net ? '（內海的守衛程式）' : ''}${it.drone.ram ? `，RAM ${it.drone.ram}` : ''}`)
  // 成人道具只在成人場景裡用（場景的「道具」）；背包與角色頁沒有另外的「戴上」「掛上」入口（0ku-1：玩家找不到在哪裡掛活尾）
  const sceneDef = (it as { scene?: { mount?: unknown } }).scene
  if (sceneDef !== undefined) {
    uses.push('在成人場景裡用（場景的「道具」選單）；背包與角色頁沒有另外的戴上、掛上。')
    if (sceneDef.mount) uses.push('用在對方身上就掛在他的部位上：場景結束後留在他身上，下一場自動接回。')
  }
  const tags = (it.tags ?? []).map((t) => itemTagName(t, (id) => names.content('tendency_tag', id))).filter((t): t is string => t !== null)
  const toy = (it as { scene?: unknown }).scene !== undefined
  const alias = toyAlias(it)
  return {
    kind: 'item', name: it.name, desc: toy ? descWithoutAlias(it) : it.desc ?? '', ...(alias ? { alias } : {}), typeName: CATEGORY_NAMES[it.category] ?? categoryName(it.category), grade: it.grade, rows, tags, effects, actions: [], extras: [], uses, isBridge: false,
    plain: effects.length === 0 && !hiddenEffects && uses.length === 0 && !toy && !('teaches' in it) && !('drug' in it) && !(isNum(styleVal) && styleVal !== 0),
  }
}

function partInfo(p: PartEntry, names: InfoNames): ItemInfo {
  const rows: InfoRow[] = [row('type', '類型', names.partType(p.type)), row('brand', '牌子', p.brand ? names.brand(p.brand) : '—'), row('legal', '合法性', legalName(p.legal)), row('size', '大小', String(p.size))]
  if (isNum(p.weight) && p.weight > 0) rows.push(row('weight', '重量', String(p.weight)))
  if (isNum(p.price)) rows.push(row('price', '價錢', fmt(p.price)))
  rows.push(row('cells', '格數', String(p.cells)))
  for (const r of partStatRows(p)) rows.push(row(`stat.${r.key}`, r.name, r.text))
  if (isNum(p.bridge?.capacity)) rows.push(row('bridge.capacity', '晶片總容量', String(p.bridge!.capacity)))
  const split = BRIDGE_CAT_ORDER.filter((c) => isNum(p.bridge?.split?.[c]) && p.bridge!.split![c]! > 0).map((c) => `${BRIDGE_CAT_NAME[c]} ${p.bridge!.split![c]}`)
  if (split.length) rows.push(row('bridge.split', '軟體配分', split.join('・')))
  for (const [k, v] of Object.entries(p.drawback ?? {})) if (isNum(v) && v !== 0) rows.push(row(`drawback.${k}`, `代價・${partStatName(k)}`, signed(v)))
  const effects = effectsOf(p.effects, names)
  return { kind: 'part', name: p.name, desc: p.desc ?? '', typeName: `零件・${names.partType(p.type)}`, grade: p.grade, rows, tags: partTags(p), effects, actions: [], extras: [], uses: [], isBridge: false, plain: false }
}

function otherInfo(o: NonNullable<InfoSource['other']>, names: InfoNames): ItemInfo {
  const rows: InfoRow[] = []
  if (o.brand) rows.push(row('brand', '牌子', names.brand(o.brand)))
  if (o.legal) rows.push(row('legal', '合法性', legalName(o.legal)))
  if (isNum(o.price)) rows.push(row('price', '價錢', fmt(o.price)))
  return { kind: 'item', name: o.name, desc: o.desc, typeName: CATEGORY_NAMES[o.kind] ?? categoryName(o.kind), grade: o.grade, rows, tags: [], effects: [], actions: [], extras: [], uses: [], isBridge: false, plain: false }
}

/** 背包裡一疊的「內容 id」：組好的成品（背包用 uid 指它）查它的設計圖 id，其他就是它自己。穿著的格、箱子裡的疊都用它找到要查詳情的 id */
export function infoIdOf(inventory: readonly { id: string; data?: Record<string, unknown> }[], what: string): string {
  return inventory.find((s) => s.data?.uid === what)?.id ?? what
}
